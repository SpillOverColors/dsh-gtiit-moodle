import assert from 'node:assert/strict'
import test from 'node:test'
import { mkdtempSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { tmpdir } from 'node:os'
import { pathToFileURL } from 'node:url'
import { HttpError } from '../lib/core.js'
import { collectSchedule, isWebworkDeadline, linkWebworkEvents, mergeScheduleEvents, webworkEntry } from '../lib/schedule.js'
import { createService } from '../index.js'

const NOW = 1_800_000_000
const actionApi = 'core_calendar_get_action_events_by_timesort'
const calendarApi = 'core_calendar_get_calendar_events'
const event = (id, name, extra = {}) => ({ id, courseid: 2, name, timestart: NOW + id, ...extra })
const run = ({
  actions = [],
  calendar = [],
  mode = '',
  webworkEntries,
  siteUrl,
  actionWarnings,
  calendarWarnings,
} = {}) => collectSchedule({
  nowSeconds: NOW, toSeconds: NOW + 1000, session: { token: 'fixture' },
  courses: [{ id: 2, fullname: 'Calculus' }], mode, webworkEntries,
  connection: { siteUrl, async call(fn, params) {
    assert.ok([actionApi, calendarApi].includes(fn))
    if (fn === calendarApi) {
      assert.deepEqual(params['events[courseids]'], [2])
      assert.equal(params['options[siteevents]'], 0)
      assert.equal(params['options[timeend]'], NOW + 1000)
    }
    const value = fn === calendarApi ? calendar : actions
    if (value instanceof Error) throw value
    const warnings = fn === calendarApi ? calendarWarnings : actionWarnings
    return warnings ? { events: value, warnings } : { events: value }
  } },
})

test('empty working timeline is supplemented only by actual WeBWorK deadlines', async () => {
  const calendar = [
    event(1, 'WeBWorK Set 1 is due'), event(2, 'Calculus Set 2', { modulename: 'webwork', eventtype: 'due' }),
    event(3, 'WeBWorK Set 3 opens'), event(4, 'Other assignment is due'), event(5, 'WeBWorK walkthrough'),
    event(6, 'WeBWorK deadline', { eventtype: 'open' }), event(7, 'WeBWorK: not due'), event(8, 'WeBWorK_8 截止'),
    event(9, 'WeBWorK extension due to weather'), event(10, 'WeBWorK close reading'),
    event(11, 'WeBWorK deadline discussion'), event(12, 'WeBWorK: meeting about deadline'),
  ]
  const result = await run({ calendar })
  assert.equal(result.mode, 'action')
  assert.deepEqual(result.events.map(x => [x.id, x.kind, x.course, x.timesort]), [1, 2, 8].map(id =>
    ['calendar-' + id, 'assignment', 'Calculus', NOW + id]))
})
test('same event on two endpoints keeps its action ID; separate sets with similar titles survive', async () => {
  const record = event(11, 'WeBWorK Set 1 is due')
  const result = await run({ actions: [{ ...record, timesort: NOW + 11, action: {name: 'Open'} }],
    calendar: [record, event(12, 'WeBWorK Set 10 is due'), event(12, 'WeBWorK Set 10 is due')] })
  assert.deepEqual(result.events.map(x => x.id), ['action-11', 'calendar-12'])
})
test('calendar fallback keeps non-deadline events as calendar events', async () => {
  const result = await run({ actions: new Error('action endpoint unavailable'),
    calendar: [event(1, 'WeBWorK set closes'), event(2, 'Reading group')] })
  assert.equal(result.mode, 'calendar')
  assert.deepEqual(result.events.map(x => x.kind), ['assignment', 'calendar'])
})
test('optional calendar failure preserves timeline, including service-specific access denial', async () => {
  for (const error of [new HttpError(503, 'disabled'), Object.assign(new HttpError(401, 'denied'), {moodleCode: 'accessexception'})]) {
    const result = await run({actions: [{id: 7, name: 'Quiz', timesort: NOW}], calendar: error})
    assert.deepEqual(result.events.map(x => x.id), ['action-7'])
    assert.match(result.diagnostics.webworkCalendar, /^error:/)
  }
})
test('invalid login on either endpoint propagates', async () => {
  const invalid = Object.assign(new HttpError(401, 'invalid token'), {moodleCode: 'invalidtoken'})
  await assert.rejects(run({ actions: invalid }), invalid)
  await assert.rejects(run({ calendar: invalid }), invalid)
})
const browserSource = readFileSync(new URL('../client.js', import.meta.url), 'utf8')
const wwSlice = browserSource.slice(browserSource.indexOf('    function webworkDue('), browserSource.indexOf('    const ww ='))
const { webworkDue, mergeWebworkRows } = new Function(wwSlice + ';return {webworkDue,mergeWebworkRows}')()
test('calendar actions keep ICS, remove Codex JSON, and offer the in-app browser', () => {
  assert.match(browserSource, /导出 \.ics/)
  assert.doesNotMatch(browserSource, /导出给 Codex|buildDeadlineSnapshot|gtiit-deadlines\.json/)
  assert.match(browserSource, /bridge\.acquire\(browserWorkspaceKey\(\)\)/)
  assert.doesNotMatch(browserSource, /外部浏览器|openDshPortalBrowser\(entry.url\)/)
  assert.doesNotMatch(wwSlice, /cookie|sessionStorage|localStorage|\.href|innerHTML|\.value\b/i)
})
const today = Date.parse('2026-12-21T00:00:00Z') / 1000
const expected = Date.parse('2026-12-27T15:59:00Z') / 1000
test('WeBWorK table and list deadlines use China time and explicit offsets', () => {
  for (const status of ['Open, closes 12/27/2026 at 11:59pm CST.', 'Open. Due Dec 27, 2026 at 11:59 PM.',
    'Due Sunday, December 27 at 11:59pm', 'Due 2026-12-27T15:59:00Z', '截止时间：2026年12月27日 23:59',
    'Open, due 12/27/26 at 23:59 +0800', 'Due 2026-12-27 17:59 UTC+02:00']) {
    assert.equal(webworkDue(status, today), expected, status)
  }
  assert.equal(webworkDue('Due Jan 1 at 12:00 AM', today), Date.parse('2026-12-31T16:00Z') / 1000)
})
test('WeBWorK ignores opening, invalid, past and unsupported deadlines', () => {
  for (const status of ['Opens Dec 27, 2026 at 11:59 PM', 'Due 2026-12-27', 'Past due 12/27/26 at 23:59',
    'Due 2026-12-15 23:59', 'Due 2027-02-30 22:00', 'Open, closes 12/27/26 at 23:59 EST',
    'Due 12/27/26 25:00', 'Due 2026-12-25 10:00 has passed.']) assert.equal(webworkDue(status, today), 0, status)
})
test('session merge preserves course identity and filters duplicates, ignored and completed sets', () => {
  const entry = {url: 'https://moodle.gtiit.edu.cn/moodle/mod/lti/view.php?id=10', courseId: 4, cmid: 10, course: 'Math'}
  const rows = ['Set 1', 'Set 10', 'Set 2', 'Set 3'].map(name => ({name, timesort: expected, completed: name === 'Set 3'}))
  const snapshots = new Map([[entry.url, rows]])
  const original = { name:'WeBWorK Set 1 is due', courseId:4, kind:'assignment', timesort:expected }
  const result = mergeWebworkRows([original, {...original, courseId:5}], [entry], snapshots, [{...original, name:'Set 2'}])
  assert.equal(result.length, 3)
  assert.equal(result[2].name, 'WeBWorK · Set 10')
  assert.equal(result[2].url, entry.url)
  assert.equal(mergeWebworkRows([], [], snapshots, []).length, 0)
})
test('use the enrolled course activity, never a generic tool URL, including when two courses share a platform', async () => {
  const site = 'https://moodle.example/moodle'
  const module = { id: 123, instance: 1, name: 'WeBWorK', modname: 'lti', url: 'https://example.org/external/launch' }
  const first = webworkEntry(module, {id: 2, fullname: 'Calculus'}, site)
  const other = webworkEntry({...module, id: 456}, {id: 3, fullname: 'Algebra'}, site)
  assert.equal(first.url, site + '/mod/lti/view.php?id=123')
  assert.equal(other.url, site + '/mod/lti/view.php?id=456')
  const result = await run({ calendar: [event(1, 'WeBWorK due', {modulename: 'lti', instance: 1, url: module.url})] })
  const linked = linkWebworkEvents(result.events, [other, first])
  assert.equal(linked[0].url, first.url)
  assert.equal(linkWebworkEvents(result.events, [other])[0].url, '')
  assert.equal(linkWebworkEvents(result.events, [{...first, instance: 99}])[0].url, '')
})
test('unknown, hidden or unidentifiable activities create no launch entry', () => {
  const course = {id: 2, fullname: 'Calculus'}
  for (const change of [{id: 0}, {modname: 'forum'}, {name: 'eBook'}, {uservisible: false}, {visible: 0}]) {
    assert.equal(webworkEntry({id: 1, name: 'WeBWorK', modname: 'url', ...change}, course, 'https://moodle.example'), null)
  }
  const module = {id: 2, name: 'WeBWorK set', modname: 'url'}
  const first = webworkEntry(module, course, 'https://moodle.example')
  const other = webworkEntry({...module, id: 3}, course, 'https://moodle.example')
  assert.equal(linkWebworkEvents([{webwork: {courseId: 2}, url: 'https://external.example'}], [first, other])[0].url, '')
})

test('WeBWorK action times without due evidence are ordinary events, not DDL exports', async () => {
  const actions = ['WeBWorK set opens', 'WeBWorK orientation', 'WeBWorK assignment', 'WeBWorK Set 2 due']
    .map((name, i) => ({ id: i+1, timesort: NOW+i, name, action: {name: 'Go to assignment'} }))
  const result = await run({ actions })
  assert.deepEqual(result.events.map(item => item.kind), ['calendar', 'calendar', 'calendar', 'assignment'])
})
test('restoring ignored work does not revive external or unverified WeBWorK links', async t => {
  const temp = mkdtempSync(join(tmpdir(), 'gtiit-ignored-'))
  t.after(() => rmSync(temp, {recursive: true, force: true}))
  const settingsFile = join(temp, 'settings.json')
  const siteUrl = 'https://moodle.example/moodle'
  const old = [
    { id: 'one', name: 'WeBWorK', url: 'https://external.example/launch', timesort: NOW },
    { id: 'two', name: 'Set 2', url: 'https://external.example/launch', timesort: NOW },
    { id: 'three', name: 'WeBWorK Set', url: siteUrl + '/mod/lti/view.php?id=1', timesort: NOW },
    { id: 'four', name: 'Ordinary quiz', url: siteUrl + '/mod/quiz/view.php?id=2&other=private#fragment', timesort: NOW },
  ]
  writeFileSync(settingsFile, JSON.stringify({ignoredEvents: old.map(x => x.id), ignoredSnapshots: old}))
  const service = createService({config: {siteUrl}, settingsFile, credentials: {readRecord: async () => undefined}})
  let restored
  await service.handle({method: 'GET', url: '/gtiit/api/ignored-events'}, {
    writeHead(status) { assert.equal(status, 200) }, end(body) { restored = JSON.parse(body) },
  })
  assert.deepEqual(restored.events.map(x => x.url), ['', '', '', siteUrl + '/mod/quiz/view.php?id=2'])
})

test('course launch survives denied grades and partial contents without duplicate reads of available contents', async t => {
  const temp = mkdtempSync(join(tmpdir(), 'gtiit-denied-grades-'))
  t.after(() => rmSync(temp, {recursive: true, force: true}))
  const siteUrl = 'https://moodle.example/moodle'
  const now = Date.parse('2026-12-21T06:00:00Z')
  const calls = []
  const service = createService({config: {siteUrl}, nowMs: () => now, settingsFile: join(temp, 'state.json'),
    credentials: {readRecord: async () => ({kind: 'grant', payload: {token: 'fixture', siteUrl, profile: {userid: 1}}})},
    fetchImpl: async (url, request) => {
      assert.equal(String(url), siteUrl + '/webservice/rest/server.php')
      const fn = request.body.get('wsfunction')
      const courseId = request.body.get('courseid')
      calls.push([fn, courseId])
      const denied = {exception:'moodle_exception', errorcode:'accessexception'}
      let data
      switch (fn) {
      case 'core_enrol_get_users_courses':
        data = [{id: 2, fullname: 'A - Winter 2026'}, {id: 3, fullname: 'B - Winter 2026'}]; break
      case 'core_calendar_get_action_events_by_timesort': data = {events: []}; break
      case 'core_calendar_get_calendar_events':
        data = {events:[event(9, 'WeBWorK Set 1 due', {timestart: now/1000+3600})]}; break
      case 'core_course_get_contents':
        data = courseId === '2' ? [{modules:[{id: 101, modname: 'lti', name:'WeBWorK'}]}] : denied; break
      case 'gradereport_user_get_grade_items': data = denied; break
      case 'mod_assign_get_assignments': data = {courses:[]}; break
      case 'mod_quiz_get_quizzes_by_courses': data = {quizzes:[]}; break
      default: throw new Error('unexpected test endpoint: ' + fn)
      }
      return new Response(JSON.stringify(data))
    },
  })
  const result = await service.events(new URL('https://local.example/events'))
  assert.equal(result.webworkEntries.length, 1)
  assert.equal(result.events[0].url, siteUrl + '/mod/lti/view.php?id=101')
  assert.equal(calls.filter(([fn,id]) => fn === 'core_course_get_contents' && id === '2').length, 1)
  assert.ok(calls.some(([fn]) => fn === 'gradereport_user_get_grade_items'))
})


test('course calendar deadline matched by LTI module instance links to its exact activity', async () => {
  const site = 'https://moodle.example/moodle'
  const entry = webworkEntry({ id: 501, instance: 71, name: 'WeBWorK', modname: 'lti' }, { id: 2, fullname: 'Calculus' }, site)
  const result = await run({
    actions: [{ id: 1, name: 'Reading assignment', timesort: NOW + 10, modulename: 'assign', courseid: 2 }],
    calendar: [
      event(21, 'Problem Set 3', { modulename: 'lti', instance: 71, eventtype: 'due', timestart: NOW + 3000 }),
      event(22, 'Problem Set 4', { modulename: 'lti', instance: 71, eventtype: 'open', timestart: NOW + 4000 }),
    ],
    webworkEntries: [entry],
  })
  const deadline = result.events.find((item) => item.id === 'calendar-21')
  assert.ok(deadline)
  assert.equal(deadline.kind, 'assignment')
  assert.equal(deadline.url, entry.url)
  assert.equal(deadline.courseId, 2)
  assert.equal(deadline.course, 'Calculus')
  assert.deepEqual(deadline.webwork, { courseId: 2, type: 'lti', instance: 71, cmid: 501 })
  assert.equal(result.events.some((item) => item.id === 'calendar-22'), false)
})

test('matched WeBWorK events without due evidence stay normal calendar events', async () => {
  const site = 'https://moodle.example/moodle'
  const entry = webworkEntry({ id: 502, instance: 72, name: 'WeBWorK', modname: 'lti' }, { id: 2, fullname: 'Calculus' }, site)
  const result = await run({
    actions: new Error('timeline unavailable'),
    calendar: [
      event(31, 'Problem Set 5', { modulename: 'lti', instance: 72, eventtype: '', timestart: NOW + 5000 }),
      event(32, 'Problem Set 6', { modulename: 'lti', instance: 72, eventtype: 'open', timestart: NOW + 6000 }),
      event(33, 'Problem Set 7', { modulename: 'lti', instance: 72, eventtype: 'due', timestart: NOW + 7000 }),
    ],
    webworkEntries: [entry],
  })
  assert.deepEqual(result.events.map((item) => [item.id, item.kind, item.url]), [
    ['calendar-31', 'calendar', entry.url],
    ['calendar-32', 'calendar', entry.url],
    ['calendar-33', 'assignment', entry.url],
  ])
})

test('calendar fallback deduplicates repeated Moodle event ids', async () => {
  const result = await run({
    actions: new Error('timeline unavailable'),
    calendar: [
      event(41, 'WeBWorK Set 1 opens', { eventtype: 'open' }),
      event(41, 'WeBWorK Set 1 opens', { eventtype: 'open' }),
      event(42, 'WeBWorK Set 1 is due'),
    ],
  })
  assert.deepEqual(result.events.map((item) => [item.id, item.kind]), [
    ['calendar-41', 'calendar'],
    ['calendar-42', 'assignment'],
  ])
})

test('linking distinguishes same-named courses and assignments by course id and module identity', () => {
  const site = 'https://moodle.example/moodle'
  const calc = { id: 2, fullname: 'Calculus' }
  const algebra = { id: 3, fullname: 'Calculus' }
  const calc1 = webworkEntry({ id: 101, instance: 1, name: 'WeBWorK Set 1', modname: 'lti' }, calc, site)
  const calc2 = webworkEntry({ id: 102, instance: 2, name: 'WeBWorK Set 2', modname: 'lti' }, calc, site)
  const alg1 = webworkEntry({ id: 201, instance: 1, name: 'WeBWorK Set 1', modname: 'lti' }, algebra, site)
  const linked = linkWebworkEvents([
    { id: 'a', name: 'WeBWorK Set 1 is due', courseId: 2, course: 'Calculus', moodleModule: { courseId: 2, type: 'lti', instance: 1 } },
    { id: 'b', name: 'WeBWorK Set 1 is due', courseId: 3, course: 'Calculus', moodleModule: { courseId: 3, type: 'lti', instance: 1 } },
    { id: 'c', name: 'WeBWorK Set 2 is due', courseId: 2, course: 'Calculus' },
    { id: 'd', name: 'WeBWorK is due', courseId: 2, course: 'Calculus' },
    { id: 'e', name: 'WeBWorK Set 1 is due', courseId: 2, course: 'Calculus', moodleModule: { courseId: 2, type: 'lti', instance: 99 } },
  ], [calc1, calc2, alg1])
  assert.equal(linked[0].url, calc1.url)
  assert.equal(linked[1].url, alg1.url)
  assert.equal(linked[2].url, calc2.url)
  assert.equal(linked[3].url, '')
  assert.equal(linked[4].url, '')
})

test('Moodle module URL cmid links to canonical course entry and drops launch parameters', async () => {
  const site = 'https://moodle.example/moodle'
  const entry = webworkEntry({ id: 456, instance: 7, name: 'WeBWorK', modname: 'lti' }, { id: 2, fullname: 'Calculus' }, site)
  const result = await run({
    actions: new Error('timeline unavailable'),
    calendar: [
      event(51, 'WeBWorK Set 1 is due', {
        modulename: 'lti',
        url: site + '/mod/lti/view.php?id=456&forceview=1',
        timestart: NOW + 5100,
      }),
    ],
    webworkEntries: [entry],
    siteUrl: site,
  })
  assert.equal(result.events[0].url, site + '/mod/lti/view.php?id=456')
  assert.equal(result.events[0].url.includes('forceview'), false)
})

test('same-name deadline merge is exact and keeps different tasks in the same course', () => {
  const calendar = [
    { id: 'cal-1', name: 'WeBWorK Set 1 is due', courseId: 2, course: 'Calculus', timesort: NOW, kind: 'assignment' },
    { id: 'cal-2', name: 'WeBWorK Set 1 is due', courseId: 2, course: 'Calculus', timesort: NOW + 5 * 3600, kind: 'assignment' },
    { id: 'cal-10', name: 'WeBWorK Set 10 is due', courseId: 2, course: 'Calculus', timesort: NOW, kind: 'assignment' },
    { id: 'cal-other', name: 'WeBWorK Set 1 is due', courseId: 3, course: 'Calculus', timesort: NOW, kind: 'assignment' },
  ]
  const activities = [
    { id: 'act-1', name: 'WeBWorK Set 1', courseId: 2, course: 'Calculus', timesort: NOW + 3600, kind: 'assignment' },
    { id: 'act-10', name: 'WeBWorK Set 10', courseId: 2, course: 'Calculus', timesort: NOW, kind: 'assignment' },
  ]
  const merged = mergeScheduleEvents(calendar, activities, [], [])
  assert.deepEqual(merged.map((item) => item.id).sort(), ['cal-1', 'cal-10', 'cal-2', 'cal-other'].sort())
  const distinct = mergeScheduleEvents(
    [{ id: 'cal', name: 'WeBWorK Set 1 is due', courseId: 2, course: 'Calculus', timesort: NOW, kind: 'assignment' }],
    [{ id: 'act', name: 'WeBWorK Set 10', courseId: 2, course: 'Calculus', timesort: NOW, kind: 'assignment' }],
    [],
    [],
  )
  assert.deepEqual(distinct.map((item) => item.id).sort(), ['act', 'cal'])
})

test('Moodle partial warnings are recorded instead of treating the calendar as complete', async () => {
  const actionPartial = await run({
    actions: [{ id: 61, name: 'Quiz 1', timesort: NOW + 10, modulename: 'quiz' }],
    actionWarnings: [{ warningcode: 'partial', message: 'one course hidden' }],
  })
  assert.equal(actionPartial.diagnostics.calendar, 'partial')
  const calendarPartial = await run({
    actions: [{ id: 62, name: 'Quiz 2', timesort: NOW + 20, modulename: 'quiz' }],
    calendarWarnings: [{ warningcode: 'partial', message: 'one course hidden' }],
  })
  assert.equal(calendarPartial.diagnostics.webworkCalendar, 'partial')
})

test('WeBWorK due classification accepts explicit deadline labels and rejects open or vague events', () => {
  for (const sample of [
    { name: 'WeBWorK Set 1 (due)' },
    { name: 'WeBWorK Set 1 closes on Oct 10' },
    { name: 'WeBWorK 第1次作业截止时间' },
  ]) assert.equal(isWebworkDeadline(sample), true)
  assert.equal(isWebworkDeadline({ name: 'Problem Set 1', eventtype: 'close' }, { knownWebwork: true }), true)
  for (const sample of [
    { name: 'WeBWorK Set 1 due', eventtype: 'open' },
    { name: 'WeBWorK set opens' },
    { name: 'WeBWorK deadline overview' },
    { name: 'WeBWorK opening discussion' },
    { name: 'WeBWorK deadline meeting' },
  ]) assert.equal(isWebworkDeadline(sample), false)
  assert.equal(isWebworkDeadline({ name: 'Problem Set 1', eventtype: '' }, { knownWebwork: true }), false)
})

test('official LTI metadata identifies a generic-named WeBWorK activity without exposing toolurl', async t => {
  const temp = mkdtempSync(join(tmpdir(), 'gtiit-lti-discovery-'))
  t.after(() => rmSync(temp, { recursive: true, force: true }))
  const siteUrl = 'https://moodle.example/moodle'
  const now = Date.parse('2026-12-21T06:00:00Z')
  const calls = []
  const service = createService({ config: { siteUrl }, nowMs: () => now, settingsFile: join(temp, 'state.json'),
    credentials: { readRecord: async () => ({ kind: 'grant', payload: { token: 'fixture', siteUrl, profile: { userid: 1 } } }) },
    fetchImpl: async (url, request) => {
      assert.equal(String(url), siteUrl + '/webservice/rest/server.php')
      const fn = request.body.get('wsfunction')
      calls.push(fn)
      const denied = { exception: 'moodle_exception', errorcode: 'accessexception' }
      let data
      switch (fn) {
      case 'core_enrol_get_users_courses':
        data = [{ id: 2, fullname: 'Calculus - Winter 2026' }]; break
      case 'core_calendar_get_action_events_by_timesort': data = { events: [] }; break
      case 'core_calendar_get_calendar_events': data = { events: [] }; break
      case 'core_course_get_contents':
        data = [{ id: 1, name: 'Week 1', modules: [{
          id: 101, modname: 'lti', name: 'Online Homework', instance: 55, visible: 1, uservisible: true, contents: [],
        }] }]; break
      case 'mod_lti_get_ltis_by_courses':
        data = { ltis: [{
          id: 55, coursemodule: 101, course: 2, name: 'Online Homework',
          toolurl: 'https://webwork.example.edu/webwork2/CALC101/?launch_token=SHOULD_NOT_LEAK',
        }], warnings: [] }; break
      case 'gradereport_user_get_grade_items': data = denied; break
      case 'mod_assign_get_assignments': data = { courses: [] }; break
      case 'mod_quiz_get_quizzes_by_courses': data = { quizzes: [] }; break
      default: throw new Error('unexpected test endpoint: ' + fn)
      }
      return new Response(JSON.stringify(data))
    },
  })
  const result = await service.events(new URL('https://local.example/events'))
  assert.equal(result.webworkEntries.length, 1)
  const entry = result.webworkEntries[0]
  assert.equal(entry.courseId, 2)
  assert.equal(entry.type, 'lti')
  assert.equal(entry.instance, 55)
  assert.equal(entry.cmid, 101)
  assert.equal(entry.url, siteUrl + '/mod/lti/view.php?id=101')
  assert.equal(result.sources.webworkEntries, 'ok')
  const serialized = JSON.stringify(result)
  assert.equal(serialized.includes('SHOULD_NOT_LEAK'), false)
  assert.equal(serialized.includes('webwork.example.edu'), false)
  assert.equal(serialized.includes('toolurl'), false)
  assert.equal(calls.filter((fn) => fn === 'mod_lti_get_ltis_by_courses').length, 1)
})

test('denied LTI metadata keeps contents-known WeBWorK entries and reports a partial source', async t => {
  const temp = mkdtempSync(join(tmpdir(), 'gtiit-lti-denied-'))
  t.after(() => rmSync(temp, { recursive: true, force: true }))
  const siteUrl = 'https://moodle.example/moodle'
  const now = Date.parse('2026-12-21T06:00:00Z')
  const service = createService({ config: { siteUrl }, nowMs: () => now, settingsFile: join(temp, 'state.json'),
    credentials: { readRecord: async () => ({ kind: 'grant', payload: { token: 'fixture', siteUrl, profile: { userid: 1 } } }) },
    fetchImpl: async (url, request) => {
      assert.equal(String(url), siteUrl + '/webservice/rest/server.php')
      const fn = request.body.get('wsfunction')
      const denied = { exception: 'moodle_exception', errorcode: 'accessexception' }
      let data
      switch (fn) {
      case 'core_enrol_get_users_courses': data = [{ id: 2, fullname: 'Calculus - Winter 2026' }]; break
      case 'core_calendar_get_action_events_by_timesort': data = { events: [] }; break
      case 'core_calendar_get_calendar_events':
        data = { events: [{ id: 9, courseid: 2, name: 'WeBWorK Set 1 is due', timestart: now / 1000 + 3600, modulename: 'lti', instance: 55 }] }; break
      case 'core_course_get_contents':
        data = [{ id: 1, name: 'Week 1', modules: [
          { id: 101, modname: 'lti', name: 'WeBWorK', instance: 55, visible: 1, uservisible: true, contents: [] },
          { id: 102, modname: 'lti', name: 'Online Homework', instance: 56, visible: 1, uservisible: true, contents: [] },
        ] }]; break
      case 'mod_lti_get_ltis_by_courses': data = denied; break
      case 'gradereport_user_get_grade_items': data = denied; break
      case 'mod_assign_get_assignments': data = { courses: [] }; break
      case 'mod_quiz_get_quizzes_by_courses': data = { quizzes: [] }; break
      default: throw new Error('unexpected test endpoint: ' + fn)
      }
      return new Response(JSON.stringify(data))
    },
  })
  const result = await service.events(new URL('https://local.example/events'))
  assert.equal(result.webworkEntries.length, 1)
  assert.equal(result.webworkEntries[0].cmid, 101)
  assert.equal(result.events[0].url, siteUrl + '/mod/lti/view.php?id=101')
  assert.equal(result.sources.webworkEntries, 'partial')
})

test('client schedule filter uses course ids and surfaces incomplete WeBWorK entry discovery', () => {
  const source = readFileSync(new URL('../client.js', import.meta.url), 'utf8')
  assert.ok(source.includes("if (Number.isSafeInteger(id) && id > 0) return 'c:' + id;"))
  assert.ok(source.includes("entriesIncomplete: webworkEntriesState !== '' && webworkEntriesState !== 'ok'"))
  assert.ok(source.includes("left.label.localeCompare(right.label, 'zh-CN') || left.value.localeCompare(right.value)"))
})

test('generic LTI action events are not promoted to deadlines without due metadata', async () => {
  const result = await run({
    actions: [
      { id: 71, courseid: 2, name: 'Problem Set 3', timesort: NOW + 1, modulename: 'lti', instance: 8, eventtype: '' },
      { id: 72, courseid: 2, name: 'Problem Set 4', timesort: NOW + 2, modulename: 'lti', instance: 8, eventtype: 'open' },
      { id: 73, courseid: 2, name: 'Problem Set 5', timesort: NOW + 3, modulename: 'lti', instance: 8, eventtype: 'due' },
      { id: 74, courseid: 2, name: 'Quiz 3', timesort: NOW + 4, modulename: 'quiz', eventtype: 'due' },
    ],
  })
  assert.deepEqual(result.events.map((item) => [item.id, item.kind]), [
    ['action-71', 'calendar'],
    ['action-72', 'calendar'],
    ['action-73', 'assignment'],
    ['action-74', 'quiz'],
  ])
})

test('action events inherit course identity from the enrolled scope', async () => {
  const result = await run({
    actions: [{ id: 81, courseid: 2, name: 'Lab assignment', timesort: NOW + 9, modulename: 'assign' }],
  })
  assert.equal(result.events[0].courseId, 2)
  assert.equal(result.events[0].course, 'Calculus')
})

test('deadline epoch seconds pass through unchanged for UTC+8 rendering', async () => {
  const instant = Math.floor(Date.parse('2026-10-15T15:59:00Z') / 1000)
  const result = await run({
    actions: new Error('timeline unavailable'),
    calendar: [event(82, 'WeBWorK Set 8 is due', { timestart: instant })],
  })
  assert.equal(result.events[0].timesort, instant)
  assert.equal(new Date(result.events[0].timesort * 1000).toISOString(), '2026-10-15T15:59:00.000Z')
})

test('automatic WeBWorK sync matches school course, merges once and refreshes on demand', async () => {
  const code = browserSource.slice(browserSource.indexOf('    function webworkDue('), browserSource.indexOf('    function SchoolPanel('))
  const api = new Function(code + ';return {ww,resetWebwork,openWebwork,nextWebworkEntry}')()
  const entry = {url:'https://moodle.gtiit.edu.cn/moodle/mod/lti/view.php?id=10',course:'01040041 - Math',courseId:2,cmid:10}
  api.resetWebwork(1)
  assert.doesNotMatch(browserSource, /确认并在日程显示|内置浏览器登录并识别/)
  assert.equal(api.nextWebworkEntry([entry], new Set(), false), entry)
  for (const courseCode of ['01040042','01040041']) {
    await api.openWebwork(entry, 1)
    api.ww.task.view = {executeJavaScript: async () => ({courseCode, items:[{name:'Ch8',timesort:expected}]})}
    api.ww.task.scan()
    await Promise.resolve()
    assert.equal(api.ww.snapshots.size, courseCode === '01040041' ? 1 : 0)
  }
  assert.equal(api.ww.task, null)
  assert.equal(api.nextWebworkEntry([entry], new Set(), false), undefined)
  assert.equal(api.nextWebworkEntry([entry], new Set(), true), entry)
  assert.equal(api.nextWebworkEntry([entry], new Set([entry.url]), true), undefined)
  api.resetWebwork(2)
  assert.equal(api.ww.snapshots.size, 0)
})

test('split browser mounts and releases the DSH guest without switching conversations', async () => {
  const code = browserSource.slice(browserSource.indexOf('    let workspaceList ='), browserSource.indexOf('    function nextWebworkEntry('))
  const released = [], loaded = [], callbacks = {}, attrs = {}
  let disposed, scanned = 0
  const view = {
    setAttribute: (key, value) => { attrs[key] = value }, style: {},
    addEventListener: (type, fn) => { callbacks[type] = fn },
    loadURL: async url => { loaded.push(url) }, remove() {},
  }
  const bridge = {
    acquire: async () => ({ lease: 'example', partition: 'fixture' }),
    release: lease => released.push(lease), onOpenRequested: () => () => {},
  }
  const React = {
    useRef: () => ({ current: { appendChild: el => assert.equal(el, view) } }),
    useEffect: fn => { disposed = fn() }, useState: value => [value, () => {}],
  }
  const h = (type, props, ...children) => ({ type, props, children })
  const api = new Function('globalThis','React','h','document','getDshSessionId','cancelWebwork','cleanText','REMINDER_KINDS',
    code + ';return {BrowserPane,InlineBrowserPane,deadlineTitle}')({dshDesktop:{protocolVersion:1,browser:bridge}},React,h,
      {createElement: () => view}, () => 'test', () => {}, String, new Set(['assignment']))
  for (const id of [42, 43]) {
    const task = {url: 'https://moodle.gtiit.edu.cn/moodle/mod/lti/view.php?id=' + id, scan: () => scanned++}
    api.BrowserPane({task})
    await Promise.resolve()
    assert.equal(task.view, view)
    assert.equal(attrs.src, 'about:blank#example')
    callbacks['dom-ready']()
    assert.equal(loaded.at(-1), task.url)
    disposed()
    assert.equal(task.view, null)
  }
  assert.equal(scanned, 2)
  assert.equal(released.length, 2)
  api.InlineBrowserPane({ url: 'https://students.gtiit.edu.cn/', title: '学生门户登录', close() {} })
  await Promise.resolve()
  callbacks['dom-ready']()
  assert.equal(loaded.at(-1), 'https://students.gtiit.edu.cn/')
  disposed()
  assert.equal(released.length, 3)
  const event = {id:'ww:1',kind:'assignment',name:'Ch8 W2026'}
  assert.equal(api.deadlineTitle(event).props.style.background, '#ffef62')
  assert.equal(api.deadlineTitle({...event,id:2}), 'Ch8 W2026')
})
