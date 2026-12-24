import test from 'node:test'
import assert from 'node:assert/strict'
import { parseStudentPage, matchWeeklyReport } from '../lib/student-browser.js'
import { createPortalService } from '../lib/portal-session.js'

const overview = {
  labels: ['OVERALL GPA---', 'SUCCESS RATE 0%', 'ACCUMULATED CREDITS 17.5', 'COHORT RANK 6'],
  total: 'My Courses (Total of 3.5 Credit Points)',
  courses: ['01234567 Test Course 1 3.5 Credit', '01234567 Test Course 1 3.5 Credit'],
}
test('Student shows published values only and preserves course codes and digits in titles', () => {
  const data = parseStudentPage(overview)
  assert.equal(data.profile.gpa, null)
  assert.equal(data.profile.successRate, 0)
  assert.equal(data.profile.accumulatedCreditPoints, 17.5)
  assert.equal(data.profile.rank, 6)
  assert.deepEqual(data.enrollments, [{courseName:'Test Course 1',courseCode:'01234567',credits:3.5}])
  assert.equal(data.total, 3.5)
  assert.equal(parseStudentPage({}), null)
  assert.equal(parseStudentPage({...overview,courses:[]}), null)
  assert.deepEqual(parseStudentPage({...overview,total:'My Courses (Total of 0 Credit Points)',courses:[]}).enrollments, [])
})
test('Student waits for a real dashboard, coalesces polls, expires, and disconnects', async () => {
  let clock = 0, reads = 0
  const service = createPortalService({now:()=>clock, readStudent:async()=>++reads === 1 ? null : overview})
  const {flowId, expiresAt}=service.connectStart()
  assert.equal(service.connectStart().pending,true)
  assert.equal((await service.connectPoll(flowId)).status,'pending')
  clock+=5000
  const [first]=await Promise.all([service.connectPoll(flowId), service.connectPoll(flowId)])
  assert.equal(reads,2)
  assert.equal(first.status,'connected')
  assert.equal((await service.getDashboard()).data.total,3.5)
  assert.equal((await service.connectPoll(flowId)).status,'expired')
  await service.disconnect()
  assert.equal((await service.getDashboard()).data,null)
  const other=service.connectStart()
  clock+=expiresAt
  assert.equal((await service.connectPoll(other.flowId)).status,'expired')
  assert.equal(reads,2)
})
test('Student disconnect discards a late browser result',async()=>{
  let finish
  const service=createPortalService({readStudent:()=>new Promise(resolve=>{finish=resolve})})
  const flow=service.connectStart()
  const poll=service.connectPoll(flow.flowId)
  await service.disconnect()
  finish(overview)
  assert.equal((await poll).status,'expired')
  assert.equal((await service.getDashboard()).data,null)
})
test('attendance is scoped to selected week and matched by course number',async()=>{
  const service=createPortalService({readStudent:async weekly=>weekly ?
    {week:'2026-12-20',rows:['75%Test Course 101234567LT3/4','90%Other 00000001LT9/10']} : overview})
  const flow=service.connectStart()
  await service.connectPoll(flow.flowId)
  const report=service.connectStart(true)
  await service.connectPoll(report.flowId)
  const {data}=await service.getDashboard()
  assert.equal(data.week,'2026-12-20')
  assert.equal(data.enrollments[0].weekRate,75)
  assert.equal(data.enrollments.length,1)
})

test('a cancelled poll cannot read the browser and exceptions stay local', async () => {
  let reads = 0
  const service = createPortalService({readStudent:async()=>{reads++; throw Error('private diagnostic')}})
  const flow = service.connectStart()
  service.cancelConnect(flow.flowId)
  assert.equal((await service.connectPoll(flow.flowId)).status,'expired')
  assert.equal(reads,0)
  const result = await service.connectPoll(service.connectStart().flowId)
  assert.equal(result.status,'error')
  assert.doesNotMatch(result.message,/private/)
})

test('semester attendance weights actual counts, excludes future weeks and marks gaps', async () => {
  const weeks=['2026-12-06','2026-12-13','2026-12-20','2026-12-27']
  const page={week:weeks[2],rows:['50%Test Course 101234567LT1/2'], weeks}
  const counts = [[8,8], null, [1,2]]
  const calls=[]
  const browser={read:async weekly=>weekly?page:overview, report:async date=>{
    calls.push(date)
    const pair=counts[weeks.indexOf(date)]
    return pair && [{courseCode:'01234567',courseName:'Test Course 1',type:'T',actualAttendances:pair[0],requiredAttendances:pair[1]}]
  }}
  const service=createPortalService({browser,now:()=>Date.parse('2026-12-23T00:00:00Z')})
  await service.connectPoll(service.connectStart().flowId)
  const f=service.connectStart(true)
  let response
  for(let i=0;i<5;i++) {
    response=await service.connectPoll(f.flowId)
    if(response.status!=='pending')break
  }
  assert.equal(response.status,'connected')
  const {data}=response.dashboard
  assert.deepEqual(calls,[weeks[2],weeks[0],weeks[1]])
  assert.equal(data.attendance.rate,90)
  assert.equal(data.attendance.partial,true)
  assert.equal(data.attendance.weeksRead,2)
  assert.equal(data.enrollments[0].termRate,90)
  assert.deepEqual(data.enrollments[0].weeks.map(w=>[w.week,w.types[0].type,w.types[0].requiredAttendances]),[[weeks[2],'T',2],[weeks[0],'T',8]])
  assert.equal(data.enrollments[0].weekRate,50)
})

test('a stale week, stale counts, hidden courses or a loading indicator cannot confirm a report',()=>{
  const report=[{courseCode:'123456',courseName:'Test Course 1',type:'L',actualAttendances:1,requiredAttendances:2}]
  const date='2026-12-20'
  const shown={week:date,rows:['50% Test Course 1 01234567 L 1 / 2']}
  assert.equal(matchWeeklyReport({...shown,week:'2026-12-13'},date,report),null)
  assert.equal(matchWeeklyReport({...shown,loading:true},date,report),null)
  assert.equal(matchWeeklyReport({...shown,rows:[]},date,report),null)
  assert.equal(matchWeeklyReport({...shown,rows:['50% Test Course 1 01234567 L 2 / 4']},date,report),null)
  assert.equal(matchWeeklyReport(shown,date,report)[0].courseCode,'01234567')
})
test('a missing week stops further changes and keeps the confirmed result',async()=>{
  const weeks=['2026-12-06','2026-12-13','2026-12-20']
  const calls=[]
  const browser={read:async weekly=>weekly?{weeks,week:weeks[2],rows:['50%Test Course 101234567LT1/2']}:overview,
    report:async date=>{calls.push(date);return date===weeks[2]?[{courseCode:'01234567',actualAttendances:1,requiredAttendances:2}]:null}}
  const service=createPortalService({browser,now:()=>Date.parse('2026-12-23T00:00:00Z')})
  await service.connectPoll(service.connectStart().flowId)
  const f=service.connectStart(true)
  await service.connectPoll(f.flowId)
  const result=await service.connectPoll(f.flowId)
  assert.equal(result.status,'connected')
  assert.deepEqual(calls,[weeks[2],weeks[0]])
  assert.equal(result.dashboard.data.attendance.partial,true)
  assert.equal(result.dashboard.data.attendance.stoppedAt,weeks[0])
})

test('only the types taught for each course this week are required and each count must agree',()=>{
  const week='2026-12-20'
  const report=[
    {courseCode:'123456',courseName:'Test Course 1',type:'L',actualAttendances:1,requiredAttendances:1},
    {courseCode:'123456',courseName:'Test Course 1',type:'T',actualAttendances:0,requiredAttendances:1},
    {courseCode:'123457',courseName:'Test Course 2',type:'Lab',actualAttendances:1,requiredAttendances:2},
    {courseCode:'123457',courseName:'Test Course 2',type:'Workshop',actualAttendances:1,requiredAttendances:1},
  ]
  const row='67% Test Course 2 01234568 Lab Workshop 1/2 1/1'
  const check=text=>matchWeeklyReport({week,rows:[text,row]},week,report)
  assert.equal(check('50% Test Course 1 01234567 L T 0/1 1/1'),null)
  assert.equal(check('50% Test Course 1 01234567 L 1/2'),null)
  assert.equal(check('50% Test Course 1 01234567 L T 1/1'),null)
  assert.equal(check('50% Test Course 1 01234567 L Lab 1/1 0/1'),null)
  const rows=check('50% Test Course 1 01234567 L T 1/1 0/1')
  assert.deepEqual(rows.map(r=>[r.type,r.actualAttendances,r.requiredAttendances]),[['L',1,1],['T',0,1],['Lab',1,2],['Workshop',1,1]])
})

test('rate limiting pauses the same week and does not skip or double count it',async()=>{
  let now=Date.parse('2026-12-23T00:00:00Z')
  const weeks=['2026-12-13','2026-12-20']
  const calls=[]
  const browser={read:async weekly=>weekly?{weeks,week:weeks[1],rows:['50%Test Course 101234567LT1/2']}:overview,
    report:async date=>{
      calls.push(date)
      if(calls.length===2)throw Object.assign(new Error('HTTP 429'),{retryMs:65000})
      return [{courseCode:'01234567',type:'T',actualAttendances:1,requiredAttendances:2}]
    }}
  const service=createPortalService({browser,now:()=>now})
  await service.connectPoll(service.connectStart().flowId)
  const {flowId}=service.connectStart(true)
  await service.connectPoll(flowId)
  const wait=await service.connectPoll(flowId)
  assert.equal(wait.delayMs,65000)
  assert.equal((await service.connectPoll(flowId)).status,'pending')
  assert.equal(calls.length,2)
  now+=wait.delayMs
  const final=await service.connectPoll(flowId)
  assert.deepEqual(calls,[weeks[1],weeks[0],weeks[0]])
  assert.equal(final.dashboard.data.attendance.required,4)
  assert.equal(final.dashboard.data.attendance.partial,false)
})

test('Student disk cache survives a cold start and a failed refresh without contacting the site',async()=>{
  let disk=null, writes=0, reads=0
  const store={save:async data=>{disk=structuredClone(data);writes++;return true},load:async()=>structuredClone(disk)}
  const week='2026-12-20'
  const browser={close:async()=>{},read:async weekly=>{
    reads++
    return weekly ? {week,weeks:[week],rows:['50%Test Course 101234567L1/2']} : overview
  },report:async()=>[{courseCode:'01234567',type:'L',actualAttendances:1,requiredAttendances:2}]}
  const make=()=>createPortalService({studentStore:store,browser,now:()=>Date.parse('2026-12-23T00:00:00Z')})
  const first=make()
  await first.connectPoll(first.connectStart().flowId)
  assert.equal(writes,0)
  await first.connectPoll(first.connectStart(true).flowId)
  assert.equal(writes,1)
  await first.disconnect()
  const cold=make()
  const cached=await cold.getDashboard({force:true})
  assert.equal(cached.local,true)
  assert.equal(cached.data.enrollments[0].weeks[0].types[0].type,'L')
  assert.equal(reads,2)
  browser.report=async()=>null
  await cold.connectPoll(cold.connectStart().flowId)
  const partial=await cold.connectPoll(cold.connectStart(true).flowId)
  assert.equal(partial.dashboard.local,true)
  assert.equal(partial.dashboard.data.attendance.rate,50)
  assert.equal(writes,1)
  assert.equal((await make().getDashboard()).data.attendance.rate,50)
})
