import test from 'node:test'
import assert from 'node:assert/strict'
import { createHash } from 'node:crypto'
import { existsSync, mkdtempSync, readFileSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { Readable } from 'node:stream'
import { workspace, ingestWebworkRows } from './plugins/gtiit-studio/host/backend.mjs'
import { html } from './plugins/gtiit-studio/host/embed.mjs'
import { webworkDue, mergeWebworkRows, webworkCourseCode } from './plugins/gtiit-studio/host/dates.mjs'
import { createSessionStore } from './plugins/gtiit-studio/host/session-store.mjs'
import { protocolRegistration } from './plugins/gtiit-studio/host/win-protocol.mjs'
import { serve } from './plugins/gtiit-studio/server.mjs'

const SITE = 'https://moodle.gtiit.edu.cn/moodle'
const FIXTURE_TOKEN = 'fixture-token-0123456789abcdef'
const temp = (prefix) => mkdtempSync(join(tmpdir(), prefix))

function callbackUrlFor(passport, token = FIXTURE_TOKEN) {
  const siteId = createHash('md5').update(SITE + passport, 'utf8').digest('hex')
  const bundle = [siteId, token, 'fixture-private-token'].join(':::')
  return 'gtiit-studio://token=' + Buffer.from(bundle, 'utf8').toString('base64')
}

function fakeMoodleFetch(realFetch) {
  return async (input, init) => {
    const url = String(input)
    if (url.startsWith('http://127.0.0.1:')) return realFetch(input, init)
    const body = init && init.body ? new URLSearchParams(String(init.body)) : null
    if (body && body.get('wsfunction') === 'core_webservice_get_site_info') {
      return Response.json({ userid: 1234, fullname: 'Example Student', username: 'example', sitename: 'GTIIT Moodle' })
    }
    if (body && body.get('wsfunction') === 'core_enrol_get_users_courses') return Response.json([])
    if (body && body.get('wsfunction') === 'core_calendar_get_action_events_by_timesort') return Response.json({ events: [] })
    if (body && body.get('wsfunction') === 'core_calendar_get_calendar_events') return Response.json({ events: [] })
    throw Error('unexpected network request in offline test')
  }
}

async function validCallback(authDir, passport) {
  const pending = JSON.parse(readFileSync(join(authDir, 'pending.json'), 'utf8'))
  const response = await fetch(pending.callbackUrl, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ url: callbackUrlFor(passport) }),
  })
  return { response, pending }
}

function verifyFixtureToken(token) {
  if (token === FIXTURE_TOKEN) return { userid: 1234, fullname: 'Example Student', username: 'example', sitename: 'GTIIT Moodle' }
  throw Object.assign(Error('invalid token'), { status: 401, moodleCode: 'invalidtoken' })
}

test('Embedded manifest and resource use in-panel SSO, no localhost form or standalone process', async () => {
  const messages = ['initialize', 'notifications/initialized', 'tools/list', 'resources/list', 'tools/call']
    .map((method, i) => JSON.stringify({ jsonrpc: '2.0', method, id: i === 1 ? undefined : i, params: { protocolVersion: '2025-11-25', name: 'open_gtiit', arguments: { tab: 'schedule' } } }) + '\n')
  const replies = []
  await serve({ input: Readable.from(messages.map((m) => Buffer.from(m))), output: { write: (s) => replies.push(JSON.parse(s).result) }, workspaceOptions: {} })
  assert.equal(replies[1].tools[0]._meta.ui.resourceUri, replies[2].resources[0].uri)
  assert.equal(replies.at(-1).structuredContent.tab, 'schedule')
  assert.doesNotMatch(replies.at(-1).content[0].text, /复制|localhost|本机登录页/)
  assert.match(replies[1].tools[0].description, /external browser/i)
  const page = html()
  assert.doesNotMatch(page, /electron\.exe|type: 'password'|排课功能开发中|复制登录地址|打开本机登录页|gtiitOpenLogin|gtiit-login-url|http:\/\/127[.]0[.]0[.]1/)
  assert.match(page, /moodle\/open/)
  assert.match(page, /刷新 WeBWorK/)
  assert.doesNotMatch(page, /ui\/message|ui\/open-link|gtiitRequestWebworkSync/)
})

test('Moodle SSO uses official launch URL, loopback callback, auto-ready and logout (simulated token)', async (t) => {
  const root = temp('gtiit-sso-')
  const authDir = join(root, 'auth')
  const realFetch = globalThis.fetch
  globalThis.fetch = fakeMoodleFetch(realFetch)
  let registrations = 0
  const opened = []
  const ws = workspace({ browser: { open: async url => opened.push(url), close() {} }, authDir, protocolRegistrar: async () => { registrations += 1 }, verifyToken: async (token) => verifyFixtureToken(token) })
  t.after(() => { ws.stop(); globalThis.fetch = realFetch; rmSync(root, { recursive: true, force: true }) })

  await assert.rejects(ws.request({ path: '/login', body: {} }))
  const [first, second] = await Promise.all([ws.request({ path: '/connect' }), ws.request({ path: '/connect' })])
  assert.equal(registrations, 1)
  await ws.request({path:'/moodle/open', body:{url:'https://example.org/'}})
  assert.deepEqual(opened,[first.data.url])
  const launch = new URL(first.data.url)
  assert.equal(second.data.url, first.data.url)
  assert.equal(launch.origin, 'https://moodle.gtiit.edu.cn')
  assert.equal(launch.pathname, '/moodle/admin/tool/mobile/launch.php')
  assert.equal(launch.searchParams.get('service'), 'moodle_mobile_app')
  assert.equal(launch.searchParams.get('urlscheme'), 'gtiit-studio')
  assert.equal(launch.searchParams.get('confirmed'), '1')
  assert.match(launch.searchParams.get('passport'), /^[a-f0-9]{48}$/)
  assert.ok(first.data.expiresAt > Date.now())
  assert.equal(JSON.stringify(first.data).includes(FIXTURE_TOKEN), false)
  assert.equal((await ws.request({ path: '/version' })).data.auth.state, 'pending')
  assert.equal((await ws.request({ path: '/status' })).data.loggedIn, false)

  const pendingText = readFileSync(join(authDir, 'pending.json'), 'utf8')
  assert.equal(pendingText.includes(FIXTURE_TOKEN), false)
  const callback = new URL(JSON.parse(pendingText).callbackUrl)
  assert.equal(callback.hostname, '127.0.0.1')
  assert.equal((await fetch(callback, { method: 'GET' })).status, 403)
  assert.equal((await fetch(callback, { method: 'POST', headers: { origin: 'https://evil.example' } })).status, 415)

  const { response } = await validCallback(authDir, launch.searchParams.get('passport'))
  assert.equal(response.status, 204)
  assert.equal((await ws.request({ path: '/version' })).data.ready, true)
  const status = (await ws.request({ path: '/status' })).data
  assert.equal(status.loggedIn, true)
  assert.equal(status.profile.userid, 1234)
  assert.equal(JSON.stringify(status).includes(FIXTURE_TOKEN), false)
  assert.equal(existsSync(join(authDir, 'pending.json')), false)
  assert.equal((await ws.request({ path: '/connect' })).data.ready, true)

  await ws.request({ path: '/logout', body: {} })
  assert.equal((await ws.request({ path: '/status' })).data.loggedIn, false)
})

test('Cancellation and invalid callbacks terminate without leaking tokens or infinite waits', async (t) => {
  const root = temp('gtiit-auth-fail-')
  const authDir = join(root, 'auth')
  const ws = workspace({ authDir, protocolRegistrar: async () => {}, verifyToken: async (token) => verifyFixtureToken(token) })
  t.after(() => { ws.stop(); rmSync(root, { recursive: true, force: true }) })
  const first = (await ws.request({ path: '/connect' })).data
  const passport = new URL(first.url).searchParams.get('passport')
  const pending = JSON.parse(readFileSync(join(authDir, 'pending.json'), 'utf8'))
  const wrong = 'gtiit-studio://token=' + Buffer.from(createHash('md5').update(SITE + '0'.repeat(48)).digest('hex') + ':::' + FIXTURE_TOKEN, 'utf8').toString('base64')
  const bad = await fetch(pending.callbackUrl, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ url: wrong }) })
  assert.equal(bad.status, 422)
  const failed = (await ws.request({ path: '/version' })).data
  assert.equal(failed.ready, false)
  assert.equal(failed.auth.state, 'failed')
  assert.ok(failed.auth.error)
  assert.equal(JSON.stringify(failed).includes(FIXTURE_TOKEN), false)
  assert.equal(existsSync(join(authDir, 'pending.json')), false)
  assert.equal((await ws.request({ path: '/connect/cancel', body: {} })).data.state, 'idle')
  const restarted = (await ws.request({ path: '/connect' })).data
  assert.equal(restarted.pending, true)
  assert.notEqual(new URL(restarted.url).searchParams.get('passport'), passport)
  await ws.request({ path: '/connect/cancel', body: {} })
  assert.equal((await ws.request({ path: '/version' })).data.auth.state, 'idle')
})

test('Encrypted session store reuses a valid token across server restarts without passwords or cookies', async (t) => {
  const root = temp('gtiit-store-')
  const realFetch = globalThis.fetch
  globalThis.fetch = fakeMoodleFetch(realFetch)
  const memory = { payload: null, saves: 0, clears: 0 }
  const store = {
    async load() { return memory.payload },
    async save(payload) { memory.payload = payload; memory.saves += 1 },
    async clear() { memory.payload = null; memory.clears += 1 },
  }
  t.after(() => { globalThis.fetch = realFetch; rmSync(root, { recursive: true, force: true }) })
  const ws1 = workspace({ authDir: join(root, 'a1'), protocolRegistrar: async () => {}, verifyToken: async (token) => verifyFixtureToken(token), sessionStore: store })
  const launch = (await ws1.request({ path: '/connect' })).data
  assert.equal((await validCallback(join(root, 'a1'), new URL(launch.url).searchParams.get('passport'))).response.status, 204)
  assert.equal(memory.saves, 1)
  assert.equal(memory.payload.token, FIXTURE_TOKEN)
  assert.equal(memory.payload.password, undefined)
  assert.equal(memory.payload.cookie, undefined)
  ws1.stop()

  const ws2 = workspace({ authDir: join(root, 'a2'), protocolRegistrar: async () => {}, verifyToken: async (token) => verifyFixtureToken(token), sessionStore: store })
  t.after(() => ws2.stop())
  assert.equal((await ws2.request({ path: '/version' })).data.ready, true)
  assert.equal((await ws2.request({ path: '/status' })).data.loggedIn, true)
  await ws2.request({ path: '/logout', body: {} })
  assert.equal(memory.payload, null)
  assert.ok(memory.clears >= 1)
})

test('Windows DPAPI secure store roundtrip uses real OS protection on a synthetic payload', async (t) => {
  if (process.platform !== 'win32') { t.skip('Windows DPAPI only'); return }
  const root = temp('gtiit-dpapi-')
  t.after(() => rmSync(root, { recursive: true, force: true }))
  const file = join(root, 'session.dat')
  const store = createSessionStore({ file })
  const payload = { token: FIXTURE_TOKEN, profile: { userid: 1234, fullname: 'Example Student', sitename: 'GTIIT Moodle', username: 'example' } }
  assert.equal(await store.save(payload), true)
  const raw = readFileSync(file, 'utf8')
  assert.equal(raw.includes(FIXTURE_TOKEN), false)
  assert.deepEqual(await store.load(), payload)
  await store.clear()
  assert.equal(existsSync(file), false)
})

test('Windows protocol registration is per-user HKCU and quoted for %1', () => {
  const rows = protocolRegistration({ scheme: 'gtiit-studio', nodePath: 'C:\\Program Files\\nodejs\\node.exe', scriptPath: 'C:\\plugin\\auth-callback.mjs' })
  assert.equal(rows[0][1], 'HKCU\\Software\\Classes\\gtiit-studio')
  assert.equal(rows[1][3], 'URL Protocol')
  const command = rows[2][rows[2].indexOf('/d') + 1]
  assert.equal(command, '"C:\\Program Files\\nodejs\\node.exe" "C:\\plugin\\auth-callback.mjs" "%1"')
})

test('External browser actions require a pending flow or an authenticated workspace', async t => {
  const ws = workspace()
  t.after(() => ws.stop())
  for (const path of ['/moodle/open','/moodle/link','/webwork/sync']) {
    assert.ok((await ws.request({path, body:{url:'https://example.org/'}})).status >= 400)
  }
})

test('WeBWorK time conversion handles China time and explicit offsets', () => {
  const now = Date.parse('2026-12-21T00:00:00Z') / 1000
  const expected = Date.parse('2026-12-27T15:59:00Z') / 1000
  for (const status of [
    'Open, closes 12/27/2026 at 11:59pm CST.',
    'Open. Due Dec 27, 2026 at 11:59 PM.',
    'Due Sunday, December 27 at 11:59pm',
    'Due 2026-12-27T15:59:00Z',
    '截止时间：2026年12月27日 23:59',
    'Open, due 12/27/26 at 23:59 +0800',
    'Due 2026-12-27 17:59 UTC+02:00',
  ]) assert.equal(webworkDue(status, now), expected, status)
  assert.equal(webworkDue('Due Jan 1 at 12:00 AM', now), Date.parse('2026-12-31T16:00Z') / 1000)
  for (const status of ['Opens Dec 27, 2026 at 11:59 PM', 'Due 2026-12-27', 'Past due 12/27/26 at 23:59', 'Completed due 12/27/26 23:59', 'Due 2026-12-15 23:59', 'Due 2027-02-30 22:00', 'Open, closes 12/27/26 at 23:59 EST', 'Due 12/27/26 25:00', 'Due 2026-12-25 10:00 has passed.']) {
    assert.equal(webworkDue(status, now), 0, status)
  }
})

test('WeBWorK ingestion enforces exact course match, future deadlines, de-duplication and yellow merge', () => {
  const now = Date.parse('2026-12-21T00:00:00Z') / 1000
  const expected = Date.parse('2026-12-27T15:59:00Z') / 1000
  const entry = { cmid: 10, url: 'https://moodle.gtiit.edu.cn/moodle/mod/lti/view.php?id=10', course: '01040041 - Calculus', courseId: 2, courseCode: '01040041' }
  const entries = [entry]
  const snapshots = new Map()
  assert.equal(webworkCourseCode(entry), '01040041')
  assert.equal(webworkCourseCode({ course: '01040041 / 01040042' }), '')
  assert.throws(() => ingestWebworkRows(entries, snapshots, { cmid: 11, coursePath: '/webwork2/GTIIT_01040041_W2026/', rows: [] }, now))
  assert.throws(() => ingestWebworkRows(entries, snapshots, { cmid: 10, coursePath: '/webwork2/GTIIT_01040042_W2026/', rows: [] }, now))
  assert.throws(() => ingestWebworkRows(entries, snapshots, { cmid: 10, coursePath: '/webwork2/GTIIT_01040041_W2026/?key=secret', rows: [] }, now))
  assert.throws(() => ingestWebworkRows(entries, snapshots, { cmid: 10, coursePath: '/webwork2/GTIIT_01040041_W2026/', rows: [{ name: 'Set https://evil', due: 'Due Dec 27 2026 11:59 PM' }] }, now))
  const result = ingestWebworkRows(entries, snapshots, { cmid: 10, coursePath: '/webwork2/GTIIT_01040041_W2026/', rows: [
    { name: 'Set 1', due: 'Open, due Dec 27, 2026 at 11:59 PM CST' },
    { name: 'Set 1', due: 'Due December 27, 2026, 11:59 PM' },
    { name: 'Set 2', due: 'Past due 12/27/26 at 11:59pm' },
    { name: 'Set 3', due: 'Due 2027-01-15 at 23:59' },
  ] }, now)
  assert.equal(result.count, 2)
  assert.equal(result.skipped, 1)
  assert.equal(snapshots.get(entry.url).items.length, 2)
  const calendarEvent = { id: 'calendar-1', name: 'Set 1 is due', courseId: 2, kind: 'assignment', timesort: expected }
  const merged = mergeWebworkRows([calendarEvent], entries, snapshots, [])
  assert.equal(merged.filter((item) => /Set 1/.test(item.name)).length, 1)
  assert.equal(merged.find((item) => item.name === 'WeBWorK · Set 1'), undefined)
  assert.equal(merged.find((item) => item.name === 'WeBWorK · Set 3').url, entry.url)
  assert.equal(mergeWebworkRows(merged, entries, snapshots, []).length, merged.length)
  const clientSource = readFileSync(new URL('./plugins/gtiit-studio/base/client.js', import.meta.url), 'utf8')
  assert.match(clientSource, /background: '#ffef62'/)
  assert.match(clientSource, /webwork\/sync/)
})

test('Schedule observes accepted WeBWorK updates and empty lists without a manual refresh', async (t) => {
  const realFetch = globalThis.fetch
  const fake = fakeMoodleFetch(realFetch)
  let courseReads = 0
  const home = temp('gtiit-calendar-')
  const previous = process.env.LOCALAPPDATA
  process.env.LOCALAPPDATA = home
  t.after(() => {
    if (previous === undefined) delete process.env.LOCALAPPDATA
    else process.env.LOCALAPPDATA = previous
    rmSync(home, { recursive: true, force: true })
  })
  globalThis.fetch = async (url, init) => {
    const fn = new URLSearchParams(String(init?.body)).get('wsfunction')
    if (fn === 'core_enrol_get_users_courses') courseReads++
    if (fn === 'core_enrol_get_users_courses') return Response.json([{
      id: 2, fullname: '01040041 Calculus', startdate: Date.now() / 1000 - 3600, enddate: Date.now() / 1000 + 86400,
    }])
    if (fn === 'core_course_get_contents') return Response.json([{ id: 4, modules: [
      { id: 10, instance: 1, modname: 'lti', name: 'WeBWorK Link' },
    ] }])
    return fake(url, init)
  }
  let calls = 0, finish
  const browser = { close() {}, read: async entry => {
    calls++
    assert.equal(entry.courseCode, '01040041')
    return new Promise(resolve => { finish = resolve })
  }}
  const ws = workspace({ browser, sessionStore: { clear: async () => {}, load: async () => ({ token: FIXTURE_TOKEN, profile: verifyFixtureToken(FIXTURE_TOKEN) }) } })
  t.after(() => { ws.stop(); globalThis.fetch = realFetch })
  await ws.request({ path: '/courses' })
  assert.equal((await ws.targets())[0]?.courseCode, '01040041')
  const read = async (path) => (await ws.request({ path })).data
  const manual = { id: 'manual-1', name: 'Fixture', timesort: Math.floor(Date.now() / 1000) + 3600 }
  await ws.request({ path: '/manual-events', body: { events: [manual] } })
  const initial = await read('/events')
  assert.equal(initial.manualEvents[0]?.name, manual.name)
  assert.equal(courseReads, 1)
  assert.deepEqual(initial.manualEvents, (await read('/manual-events')).events)
  assert.deepEqual(initial.ignoredIds, (await read('/ignored-events')).ids)
  assert.deepEqual(initial.ignored, (await read('/ignored-events')).events)
  await read('/events?refresh=1')
  assert.equal(courseReads, 2)
  const args = { cmid: 10, coursePath: '/webwork2/GTIIT_01040041_W2026/', rows: [] }
  const due = new Date(Date.now() + 86400000).toISOString().slice(0, 19) + 'Z'
  ws.ingest({ ...args, rows: [{ name: 'Set 1', due: 'Due ' + due }] })
  const updated = await read('/version')
  assert.ok(updated.version > initial.version)
  const events = await read('/events')
  assert.equal(events.version, updated.version)
  assert.deepEqual(events.webworkSynced, [10])
  assert.ok(events.events.some(e => e.name === 'WeBWorK · Set 1'))
  ws.ingest(args)
  assert.ok((await read('/version')).version > updated.version)
  assert.deepEqual((await read('/events')).events.map(e => e.id), [manual.id])
  assert.equal(calls, 0)
  await read('/courses?launch=1')
  assert.equal((await read('/events')).webworkSync.status, 'requested')
  await read('/events')
  await read('/webwork/sync')
  assert.equal(calls, 1)
  finish({...args, rows:[{name:'Auto',due:'Due '+due}]})
  await new Promise(setImmediate)
  assert.equal((await read('/version')).webworkSync.status, 'done')
  assert.ok((await read('/events')).events.some(e => e.name === 'WeBWorK · Auto'))
  await read('/webwork/sync')
  assert.equal(calls, 2)
  finish({...args, coursePath:'/webwork2/GTIIT_01999999_W2026/'})
  await new Promise(setImmediate)
  assert.equal((await read('/version')).webworkSync.status, 'error')
  assert.ok((await read('/events')).events.some(e => e.name === 'WeBWorK · Auto'))
  await read('/webwork/sync')
  await read('/logout')
  finish(args)
  await new Promise(setImmediate)
  assert.equal((await read('/version')).webworkSync.status, 'idle')
})

test('Conflicting course identifiers and ambiguous Moodle links are excluded', () => {
  assert.equal(webworkCourseCode({ course: '01040041 / 01040042', courseCode: '01040041' }), '')
  assert.equal(webworkCourseCode({ course: '01040042 Calculus', courseCode: '01040041' }), '')
})

test('Panel links never request system browsing', () => {
  const client = readFileSync(new URL('./plugins/gtiit-studio/base/client.js', import.meta.url), 'utf8')
  assert.equal(/target:\s*['"]_blank/.test(client), false)
})

test('Only a pending panel login exposes the official launch URL, and expiry permits retry', async (t) => {
  const authDir = temp('gtiit-expiry-')
  let now = Date.now()
  const ws = workspace({ authDir, nowMs: () => now })
  t.after(() => { ws.stop(); rmSync(authDir, { recursive: true, force: true }) })
  assert.equal(ws.loginUrl(), null)
  const first = (await ws.request({ path: '/connect' })).data
  assert.equal(ws.loginUrl(), first.url)
  now = first.expiresAt + 1
  assert.equal(ws.loginUrl(), null)
  assert.equal((await ws.request({ path: '/version' })).data.auth.state, 'expired')
  assert.equal(existsSync(join(authDir, 'pending.json')), false)
  const second = (await ws.request({ path: '/connect' })).data
  assert.notEqual(second.url, first.url)
  await ws.request({ path: '/connect/cancel' })
  assert.equal(ws.loginUrl(), null)
})

test('A revoked saved session is discarded and the panel can reconnect', async (t) => {
  const authDir = temp('gtiit-revoke-')
  let cleared = false
  const realFetch = globalThis.fetch
  globalThis.fetch = async () => Response.json({ errorcode: 'invalidtoken' })
  const ws = workspace({ authDir, sessionStore: {
    load: async () => ({ token: FIXTURE_TOKEN, profile: verifyFixtureToken(FIXTURE_TOKEN) }),
    clear: async () => { cleared = true },
  } })
  t.after(() => { ws.stop(); globalThis.fetch = realFetch; rmSync(authDir, { recursive: true, force: true }) })
  assert.equal((await ws.request({ path: '/status' })).data.loggedIn, false)
  assert.ok(cleared)
  assert.equal((await ws.request({ path: '/connect' })).data.pending, true)
  await ws.request({ path: '/connect/cancel' })
})

test('each Moodle launch reloads courses and calendar once, Student stays local',async t=>{
  const home=temp('gtiit-launch-')
  const previous=process.env.LOCALAPPDATA
  process.env.LOCALAPPDATA=home
  const realFetch=globalThis.fetch
  const calls=[]
  const fake=fakeMoodleFetch(realFetch)
  globalThis.fetch=async(input,init)=>{
    calls.push(new URLSearchParams(init?.body).get('wsfunction'))
    return fake(input,init)
  }
  const ws=workspace({sessionStore:{load:async()=>({token:FIXTURE_TOKEN,profile:verifyFixtureToken(FIXTURE_TOKEN)})}})
  t.after(()=>{
    ws.stop()
    globalThis.fetch=realFetch
    if(previous===undefined) delete process.env.LOCALAPPDATA
    else process.env.LOCALAPPDATA=previous
    rmSync(home,{recursive:true,force:true})
  })
  const count=fn=>calls.filter(x=>x===fn).length
  const course='core_enrol_get_users_courses'
  const calendar='core_calendar_get_action_events_by_timesort'
  for(let launch=1;launch<=2;launch++){
    assert.equal((await ws.request({path:'/courses?launch=1'})).status,200)
    assert.equal((await ws.request({path:'/courses'})).status,200)
    assert.equal((await ws.request({path:'/events'})).status,200)
    assert.equal(count(course),launch)
    assert.equal(count(calendar),launch)
    const n=calls.length
    await ws.request({path:'/portal/dashboard'})
    assert.equal(calls.length,n)
  }
})

test('Codex marketplace resolves an independent plugin with no DSH installation step', () => {
  const read = path => JSON.parse(readFileSync(new URL(path, import.meta.url), 'utf8'))
  const market = read('./.agents/plugins/marketplace.json')
  assert.equal(market.plugins.length, 1)
  const [entry] = market.plugins
  assert.equal(entry.source.path, './plugins/gtiit-studio')
  const root = entry.source.path
  const manifest = read(root + '/.codex-plugin/plugin.json')
  assert.equal(manifest.name, entry.name)
  const server = read(root + '/' + manifest.mcpServers).mcpServers[entry.name]
  assert.equal(server.command, 'node')
  assert.deepEqual(server.args, ['./server.mjs'])
  assert.equal(read(root + '/base/package.json').private, true)
  for (const file of ['install.mjs', 'cordis.patch.yml', 'base/install.mjs', 'base/cordis.patch.yml']) {
    assert.equal(existsSync(new URL(root + '/' + file, import.meta.url)), false)
  }
})
