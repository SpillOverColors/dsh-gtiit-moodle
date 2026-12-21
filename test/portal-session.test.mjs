import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { HttpError } from '../lib/core.js'
import {
  PORTAL_API_BASE,
  PORTAL_CREDENTIAL_KEY,
} from '../lib/portal.js'
import {
  PORTAL_SESSION_MESSAGES,
  PORTAL_SNAPSHOT_VERSION,
  cleanPortalSnapshot,
  createPortalService,
  currentAttendanceWeek,
  elapsedAttendanceWeekDates,
  extractAttendanceWeekDates,
  validatePortalSession,
} from '../lib/portal-session.js'

const NOW = 1_800_000_000_000
const WEEK_DATES = ['2026-11-22', '2026-11-29', '2026-12-06']
const API_PATH = new URL(PORTAL_API_BASE).pathname

function makeToken(expiresAtMs, extra = {}) {
  const header = Buffer.from(JSON.stringify({ alg: 'none', typ: 'JWT' })).toString('base64url')
  const payload = Buffer.from(JSON.stringify({ exp: Math.floor(expiresAtMs / 1000), ...extra })).toString('base64url')
  return `${header}.${payload}.${'s'.repeat(96)}`
}

const PROFILE = {
  studentId: 'PRIVATE_STUDENT_ID',
  idnumber: 'PRIVATE_ID_NUMBER',
  email: 'private@example.test',
  gender: 'MALE',
  chineseName: '测试姓名',
  pinyinName: 'TEST STUDENT',
  programName: 'EnvE',
  gpa: null,
  accumulatedCreditPoints: null,
  rank: null,
  percentageRank: null,
  rankTimeStamp: null,
  successRate: null,
}

const ENROLLMENTS = [
  { courseCode: 'CS101', courseName: 'Intro to CS', credit: '4', semesterTechnion: '202601', semesterName: 'WINTER 2026-27' },
  { courseCode: 'MA101', courseName: 'Calculus I', credit: '2.5', semesterTechnion: '202601', semesterName: 'WINTER 2026-27' },
]

const SEMESTERS = [
  { semesterTechnion: '202502', semesterName: 'SPRING 2025-26', isCurrent: false },
  { semesterTechnion: '202601', semesterName: 'WINTER 2026-27', isCurrent: true },
  { semesterTechnion: '202602', semesterName: 'SPRING 2026-27', isCurrent: false },
]

const WEEKS = { firstWeek: '2026-11-22T00:00:00', lastWeek: '2026-12-06T00:00:00' }
const REPORTS = {
  '2026-11-22': [
    { courseCode: 'CS101', courseName: 'Intro to CS', type: 'L', actualAttendances: 4, requiredAttendances: 4, teacher: 'PRIVATE_TEACHER' },
    { courseCode: 'MA101', courseName: 'Calculus I', type: 'L', actualAttendances: 2, requiredAttendances: 4 },
  ],
  '2026-11-29': { data: [
    { courseCode: 'CS101', courseName: 'Intro to CS', actualAttendances: '2', requiredAttendances: '4' },
    { courseCode: 'MA101', courseName: 'Calculus I', actualAttendances: 3, requiredAttendances: 4 },
  ] },
  '2026-12-06': [
    { courseCode: 'CS101', courseName: 'Intro to CS', actualAttendances: 3, requiredAttendances: 4 },
  ],
}

function json(body, status = 200) {
  return new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json' } })
}

function makeApi(overrides = {}) {
  const calls = []
  const fetchImpl = async (url, options) => {
    const parsed = new URL(url)
    const path = parsed.pathname.slice(API_PATH.length + 1)
    const week = parsed.searchParams.get('week')
    calls.push({ url: parsed, path, week, options })
    if (overrides.fetchImpl) return overrides.fetchImpl({ parsed, path, week, options })
    if (path === 'profile') return json(PROFILE)
    if (path === 'enrollments') return json(ENROLLMENTS)
    if (path === 'currentsemester') return json(SEMESTERS)
    if (path === 'attendance/weeks') return json(WEEKS)
    if (path === 'attendance/weeklyreport') return json(REPORTS[week] ?? [])
    return json({ error: 'not found' }, 404)
  }
  return { fetchImpl, calls }
}

function makeLegacyCredentials() {
  const calls = { deleteRecord: [], modifyRecord: [] }
  return {
    calls,
    credentials: {
      async readRecord() {
        throw new Error('session mode must not read legacy credentials')
      },
      async modifyRecord(...args) {
        calls.modifyRecord.push(args)
        throw new Error('session mode must not save a token')
      },
      async deleteRecord(key) {
        calls.deleteRecord.push(key)
      },
    },
  }
}

test('extractAttendanceWeekDates expands the portal Sunday range defensively', () => {
  assert.deepEqual(extractAttendanceWeekDates(WEEKS), WEEK_DATES)
  assert.deepEqual(extractAttendanceWeekDates({ data: WEEKS }), WEEK_DATES)
  assert.deepEqual(extractAttendanceWeekDates({ firstWeek: '2026-11-22', lastWeek: '2026-11-22' }), ['2026-11-22'])
  assert.deepEqual(extractAttendanceWeekDates({ firstWeek: '2026-11-23T00:00:00', lastWeek: '2026-11-29' }), [])
  assert.deepEqual(extractAttendanceWeekDates({ firstWeek: 'not-a-date', lastWeek: '2026-12-06' }), [])
  assert.deepEqual(extractAttendanceWeekDates({ firstWeek: '2026-12-06', lastWeek: '2026-11-22' }), [])
  assert.deepEqual(extractAttendanceWeekDates({ firstWeek: '2026-01-04', lastWeek: '2027-02-07' }), [])
  assert.deepEqual(extractAttendanceWeekDates({ firstWeek: '2026-02-30', lastWeek: '2026-03-08' }), [])
  assert.deepEqual(extractAttendanceWeekDates(null), [])
  assert.deepEqual(extractAttendanceWeekDates([]), [])
})

test('currentAttendanceWeek picks the Sunday containing Shanghai local time and clamps to term range', () => {
  assert.equal(currentAttendanceWeek(WEEK_DATES, Date.parse('2026-12-02T03:00:00+08:00')), '2026-11-29')
  assert.equal(currentAttendanceWeek(WEEK_DATES, Date.parse('2026-11-29T23:59:00+08:00')), '2026-11-29')
  assert.equal(currentAttendanceWeek(WEEK_DATES, Date.parse('2026-11-30T00:01:00+08:00')), '2026-11-29')
  assert.equal(currentAttendanceWeek(WEEK_DATES, Date.parse('2026-11-30T00:01:00Z')), '2026-11-29')
  assert.equal(currentAttendanceWeek(WEEK_DATES, Date.parse('2026-01-01T00:00:00Z')), '2026-11-22')
  assert.equal(currentAttendanceWeek(WEEK_DATES, Date.parse('2027-06-01T00:00:00Z')), '2026-12-06')
  assert.equal(currentAttendanceWeek([], NOW), null)
})

test('elapsedAttendanceWeekDates excludes future weeks using the Shanghai calendar date', () => {
  assert.deepEqual(elapsedAttendanceWeekDates(WEEK_DATES, Date.parse('2026-11-30T00:01:00+08:00')), ['2026-11-22', '2026-11-29'])
  assert.deepEqual(elapsedAttendanceWeekDates(WEEK_DATES, Date.parse('2026-12-05T23:59:00+08:00')), ['2026-11-22', '2026-11-29'])
  assert.deepEqual(elapsedAttendanceWeekDates(WEEK_DATES, Date.parse('2026-12-05T16:01:00Z')), WEEK_DATES)
  assert.deepEqual(elapsedAttendanceWeekDates(WEEK_DATES, Date.parse('2026-11-21T23:59:00+08:00')), [])
  assert.deepEqual(elapsedAttendanceWeekDates(['not-a-date', '2026-11-22'], Date.parse('2026-12-06T12:00:00+08:00')), ['2026-11-22'])
  assert.deepEqual(elapsedAttendanceWeekDates(null, NOW), [])
})

test('session attendance excludes future portal weeks from totals and requests', async () => {
  const midTerm = Date.parse('2026-11-30T00:01:00+08:00')
  const api = makeApi()
  const service = createPortalService({ fetchImpl: api.fetchImpl, now: () => midTerm, randomUUID: () => 'id' })
  const result = (await service.createSession({ accessToken: makeToken(midTerm + 600_000) })).data

  assert.deepEqual(api.calls.filter((call) => call.path === 'attendance/weeklyreport').map((call) => call.week).sort(), ['2026-11-22', '2026-11-29'])
  assert.deepEqual(result.attendance, {
    rate: 68.8,
    actual: 11,
    required: 16,
    absences: 5,
    courses: [
      { courseCode: 'CS101', courseName: 'Intro to CS', actual: 6, required: 8, absences: 2, rate: 75 },
      { courseCode: 'MA101', courseName: 'Calculus I', actual: 5, required: 8, absences: 3, rate: 62.5 },
    ],
    weeksRead: 2,
    weeksExpected: 2,
    partial: false,
  })
})

test('validatePortalSession accepts a sufficiently long unexpired token and rejects unsafe or expired ones', () => {
  const token = makeToken(NOW + 600_000)
  assert.deepEqual(validatePortalSession({ accessToken: `  ${token}  `, expiresAt: NOW + 900_000 }, NOW), {
    accessToken: token,
    expiresAt: NOW + 600_000,
  })
  assert.equal(validatePortalSession({ accessToken: token, expiresAt: NOW + 500_000 }, NOW).expiresAt, NOW + 500_000)
  for (const input of [null, {}, { accessToken: 'short' }, { accessToken: 'x'.repeat(33000) }]) {
    assert.throws(() => validatePortalSession(input, NOW), (error) => error instanceof HttpError && error.status === 400)
  }
  const expired = makeToken(NOW - 1000)
  assert.throws(() => validatePortalSession({ accessToken: expired }, NOW), (error) => error instanceof HttpError && error.status === 401)
  const soon = makeToken(NOW + 4000)
  assert.throws(() => validatePortalSession({ accessToken: soon }, NOW), (error) => error.status === 401)
  const opaque = 'a'.repeat(100)
  assert.throws(() => validatePortalSession({ accessToken: opaque }, NOW), (error) => error.status === 401)
  assert.equal(validatePortalSession({ accessToken: opaque, expiresAt: NOW + 60_000 }, NOW).accessToken, opaque)
})

test('createSession fetches only official read-only endpoints, normalizes data, and never returns private fields', async () => {
  const api = makeApi()
  const legacy = makeLegacyCredentials()
  const uuids = [{ v: 0 }]
  const service = createPortalService({
    credentials: legacy.credentials,
    fetchImpl: api.fetchImpl,
    now: () => NOW,
    randomUUID: () => `00000000-0000-4000-8000-${String(uuids[0].v++).padStart(12, '0')}`,
  })
  const token = makeToken(NOW + 600_000)
  const saved = await service.createSession({ accessToken: token, expiresAt: NOW + 600_000 })
  const result = saved.data

  assert.equal(result.connected, true)
  assert.equal(result.partial, false)
  assert.deepEqual(result.profile, {
    gpa: null,
    rank: null,
    successRate: null,
    percentageRank: null,
    accumulatedCreditPoints: null,
    rankAt: null,
    firstName: null,
    lastName: null,
    displayName: 'TEST STUDENT',
    studentCode: null,
    programName: 'EnvE',
    semesterName: null,
  })
  assert.deepEqual(result.enrollments, [
    { courseCode: 'CS101', courseName: 'Intro to CS', credits: 4, semesterTechnion: '202601', semesterName: 'WINTER 2026-27', isCurrent: false },
    { courseCode: 'MA101', courseName: 'Calculus I', credits: 2.5, semesterTechnion: '202601', semesterName: 'WINTER 2026-27', isCurrent: false },
  ])
  assert.deepEqual(result.term, { code: '202601', name: 'WINTER 2026-27' })
  assert.deepEqual(result.attendance, {
    rate: 70,
    actual: 14,
    required: 20,
    absences: 6,
    courses: [
      { courseCode: 'CS101', courseName: 'Intro to CS', actual: 9, required: 12, absences: 3, rate: 75 },
      { courseCode: 'MA101', courseName: 'Calculus I', actual: 5, required: 8, absences: 3, rate: 62.5 },
    ],
    weeksRead: 3,
    weeksExpected: 3,
    partial: false,
  })

  const text = JSON.stringify(saved)
  for (const secret of ['PRIVATE_STUDENT_ID', 'PRIVATE_ID_NUMBER', 'private@example.test', 'PRIVATE_TEACHER', token]) {
    assert.ok(!text.includes(secret), 'private data leaked into dashboard: ' + secret)
  }
  assert.deepEqual(legacy.calls.deleteRecord, [PORTAL_CREDENTIAL_KEY])
  assert.equal(legacy.calls.modifyRecord.length, 0)
  assert.deepEqual(api.calls.map((call) => call.path).sort(), [
    'attendance/weeklyreport', 'attendance/weeklyreport', 'attendance/weeklyreport',
    'attendance/weeks', 'currentsemester', 'enrollments', 'profile',
  ])
  for (const call of api.calls) {
    assert.equal(call.options.method, 'GET')
    assert.equal(call.options.headers.Authorization, `Bearer ${token}`)
    assert.equal(call.options.headers.Accept, 'application/json')
    assert.match(call.options.headers['Correlation-ID'], /^00000000-0000-4000-8000-/)
    assert.equal(call.options.headers.Origin, 'https://students.gtiit.edu.cn')
  }
  for (const call of api.calls.filter((item) => item.path.startsWith('attendance/'))) {
    assert.equal(call.url.searchParams.get('semesterTechnion'), '202601')
  }
  assert.deepEqual(api.calls.filter((call) => call.path === 'attendance/weeklyreport').map((call) => call.week).sort(), WEEK_DATES)
  assert.equal(await service.getStatus().then((status) => status.connected), true)
})

test('dashboard is cached for five minutes, force bypasses cache, and disconnect only clears live session memory', async () => {
  let clock = NOW
  const api = makeApi()
  const service = createPortalService({ fetchImpl: api.fetchImpl, now: () => clock, randomUUID: () => 'id' })
  await service.createSession({ accessToken: makeToken(NOW + 30 * 60_000) })
  const initialCalls = api.calls.length
  const cached = await service.getDashboard()
  assert.equal(cached.connected, true)
  assert.equal(cached.data.fetchedAt, new Date(NOW).toISOString())
  assert.equal(api.calls.length, initialCalls)
  const forced = await service.getDashboard({ force: true })
  assert.equal(api.calls.length, initialCalls * 2)
  assert.equal(forced.connected, true)
  clock = NOW + 5 * 60_000
  await service.getDashboard()
  assert.equal(api.calls.length, initialCalls * 3)
  const disconnected = await service.disconnect()
  assert.equal(disconnected.connected, false)
  assert.equal(disconnected.stale, true)
  assert.equal(disconnected.data.fetchedAt, new Date(NOW + 5 * 60_000).toISOString())
  assert.equal(disconnected.data.profile.displayName, 'TEST STUDENT')
  const afterDisconnect = api.calls.length
  assert.deepEqual(await service.getDashboard(), disconnected)
  assert.equal(api.calls.length, afterDisconnect)
  assert.equal((await service.getStatus()).connected, false)
})

test('a runtime 401 clears the session and asks for a fresh browser login without leaking the token', async () => {
  const api = makeApi({ fetchImpl: ({ path }) => {
    if (path === 'profile') return json({ error: 'expired' }, 401)
    if (path === 'enrollments') return json(ENROLLMENTS)
    if (path === 'currentsemester') return json(SEMESTERS)
    return json(WEEKS)
  } })
  const service = createPortalService({ fetchImpl: api.fetchImpl, now: () => NOW, randomUUID: () => 'id' })
  const token = makeToken(NOW + 600_000)
  const result = await service.createSession({ accessToken: token })
  assert.deepEqual(result, { connected: false, stale: false, data: null, needsReconnect: true, error: PORTAL_SESSION_MESSAGES.expired })
  assert.ok(!JSON.stringify(result).includes(token))
  assert.equal((await service.getStatus()).connected, false)
  const callsAfter = api.calls.length
  assert.deepEqual(await service.getDashboard(), { connected: false, stale: false, data: null })
  assert.equal(api.calls.length, callsAfter)
})

test('expired in-memory session produces reconnect state before making network requests', async () => {
  let clock = NOW
  const api = makeApi()
  const service = createPortalService({ fetchImpl: api.fetchImpl, now: () => clock, randomUUID: () => 'id' })
  await service.createSession({ accessToken: makeToken(NOW + 10_000) })
  const before = api.calls.length
  clock = NOW + 20_000
  const expired = await service.getDashboard()
  assert.equal(expired.connected, false)
  assert.equal(expired.stale, true)
  assert.equal(expired.needsReconnect, true)
  assert.equal(expired.error, PORTAL_SESSION_MESSAGES.expired)
  assert.equal(expired.data.fetchedAt, new Date(NOW).toISOString())
  assert.equal(expired.data.profile.displayName, 'TEST STUDENT')
  assert.equal(api.calls.length, before)
  assert.equal((await service.getStatus()).connected, false)
})

test('partial portal failures retain successful official data and report partial attendance', async () => {
  const api = makeApi({ fetchImpl: ({ path, week }) => {
    if (path === 'profile') return json({ error: 'upstream' }, 503)
    if (path === 'enrollments') return json(ENROLLMENTS)
    if (path === 'currentsemester') return json(SEMESTERS)
    if (path === 'attendance/weeks') return json(WEEKS)
    if (path === 'attendance/weeklyreport') return week === '2026-11-29' ? json({ error: 'temporarily down' }, 500) : json(REPORTS[week])
    return json({}, 404)
  } })
  const service = createPortalService({ fetchImpl: api.fetchImpl, now: () => NOW, randomUUID: () => 'id' })
  const result = (await service.createSession({ accessToken: makeToken(NOW + 600_000) })).data
  assert.equal(result.connected, true)
  assert.equal(result.partial, true)
  assert.equal(result.profile, null)
  assert.equal(result.profileError, PORTAL_SESSION_MESSAGES.profile)
  assert.equal(result.enrollments.length, 2)
  assert.equal(result.term.code, '202601')
  assert.equal(result.attendanceError, PORTAL_SESSION_MESSAGES.attendancePartial)
  assert.equal(result.attendance.weeksRead, 2)
  assert.equal(result.attendance.weeksExpected, 3)
  assert.equal(result.attendance.partial, true)
  assert.equal(result.attendance.actual, 9)
  assert.equal(result.attendance.required, 12)
  assert.equal(result.attendance.rate, 75)
})

test('transport and fully malformed official responses fail safely with static errors', async () => {
  const offline = createPortalService({ fetchImpl: async () => { throw new Error('socket details PRIVATE_TOKEN') }, now: () => NOW, randomUUID: () => 'id' })
  await assert.rejects(
    offline.createSession({ accessToken: makeToken(NOW + 600_000) }),
    (error) => error instanceof HttpError && error.status === 502 && error.message === PORTAL_SESSION_MESSAGES.serviceUnavailable,
  )
  const invalidJson = createPortalService({
    fetchImpl: async () => new Response('<html>not json</html>', { status: 200 }),
    now: () => NOW,
    randomUUID: () => 'id',
  })
  await assert.rejects(
    invalidJson.createSession({ accessToken: makeToken(NOW + 600_000) }),
    (error) => error instanceof HttpError && error.status === 502,
  )
})

test('invalid new session keeps the previous memory session intact', async () => {
  const api = makeApi()
  const service = createPortalService({ fetchImpl: api.fetchImpl, now: () => NOW, randomUUID: () => 'id' })
  const valid = makeToken(NOW + 600_000)
  await service.createSession({ accessToken: valid })
  await assert.rejects(service.createSession({ accessToken: 'bad' }), (error) => error.status === 400)
  assert.equal((await service.getStatus()).connected, true)
  assert.equal((await service.getDashboard()).connected, true)
})

const EXPECTED_SNAPSHOT = {
  version: PORTAL_SNAPSHOT_VERSION,
  fetchedAt: new Date(NOW).toISOString(),
  profile: {
    displayName: 'TEST STUDENT',
    gpa: null,
    rank: null,
    successRate: null,
    percentageRank: null,
    accumulatedCreditPoints: null,
  },
  enrollments: [
    { courseCode: 'CS101', courseName: 'Intro to CS', credits: 4, semesterTechnion: '202601', semesterName: 'WINTER 2026-27', isCurrent: false },
    { courseCode: 'MA101', courseName: 'Calculus I', credits: 2.5, semesterTechnion: '202601', semesterName: 'WINTER 2026-27', isCurrent: false },
  ],
  term: { code: '202601', name: 'WINTER 2026-27' },
  attendance: {
    rate: 70,
    actual: 14,
    required: 20,
    absences: 6,
    courses: [
      { courseCode: 'CS101', courseName: 'Intro to CS', actual: 9, required: 12, absences: 3, rate: 75 },
      { courseCode: 'MA101', courseName: 'Calculus I', actual: 5, required: 8, absences: 3, rate: 62.5 },
    ],
    weeksRead: 3,
    weeksExpected: 3,
    partial: false,
  },
}

function expectedSnapshot() {
  return structuredClone(EXPECTED_SNAPSHOT)
}

test('cleanPortalSnapshot accepts only the versioned display whitelist and rejects damaged or partial cache data', () => {
  const dirty = {
    ...expectedSnapshot(),
    accessToken: 'PRIVATE_TOKEN',
    cookie: 'PRIVATE_COOKIE',
    studentId: 'PRIVATE_STUDENT_ID',
    profile: { ...expectedSnapshot().profile, studentId: 'PRIVATE_STUDENT_ID', idnumber: 'PRIVATE_ID_NUMBER', email: 'private@example.test', chineseName: '测试姓名' },
    enrollments: expectedSnapshot().enrollments.map((row) => ({ ...row, studentId: 'PRIVATE_STUDENT_ID', teacher: 'PRIVATE_TEACHER' })),
    term: { ...expectedSnapshot().term, raw: 'PRIVATE_RAW' },
    attendance: { ...expectedSnapshot().attendance, raw: 'PRIVATE_RAW', courses: expectedSnapshot().attendance.courses.map((row) => ({ ...row, studentId: 'PRIVATE_STUDENT_ID' })) },
  }
  const cleaned = cleanPortalSnapshot(dirty)
  assert.deepEqual(cleaned, expectedSnapshot())
  const serialized = JSON.stringify(cleaned)
  for (const secret of ['PRIVATE_STUDENT_ID', 'PRIVATE_ID_NUMBER', 'private@example.test', 'PRIVATE_TEACHER', 'PRIVATE_TOKEN', 'PRIVATE_COOKIE', 'PRIVATE_RAW', '测试姓名']) {
    assert.ok(!serialized.includes(secret), 'snapshot kept a non-display field: ' + secret)
  }

  for (const invalid of [
    null,
    [],
    { ...expectedSnapshot(), version: 2 },
    { ...expectedSnapshot(), fetchedAt: 'not-a-date' },
    { version: 1, fetchedAt: new Date(NOW).toISOString() },
    { ...expectedSnapshot(), enrollments: 'not-an-array' },
    { ...expectedSnapshot(), attendance: { ...expectedSnapshot().attendance, partial: true } },
    { ...expectedSnapshot(), attendance: { ...expectedSnapshot().attendance, rate: Number.NaN } },
    { ...expectedSnapshot(), attendance: { ...expectedSnapshot().attendance, actual: -1 } },
    { ...expectedSnapshot(), profile: { ...expectedSnapshot().profile, gpa: '3.5' } },
    { ...expectedSnapshot(), accessToken: 'PRIVATE_TOKEN' },
  ]) {
    if (invalid && typeof invalid === 'object' && !Array.isArray(invalid) && invalid.accessToken) {
      // Extra unknown fields are ignored; only an otherwise valid whitelist survives.
      assert.deepEqual(cleanPortalSnapshot(invalid), expectedSnapshot())
    } else {
      assert.equal(cleanPortalSnapshot(invalid), null)
    }
  }
})

test('a complete sync saves the sanitized snapshot and disconnect keeps it for offline overview', async () => {
  const saved = []
  const api = makeApi()
  const service = createPortalService({
    fetchImpl: api.fetchImpl,
    now: () => NOW,
    randomUUID: () => 'id',
    onSnapshotSaved: async (snapshot) => { saved.push(snapshot) },
  })
  const live = await service.createSession({ accessToken: makeToken(NOW + 600_000) })
  assert.equal(live.connected, true)
  assert.equal(live.stale, false)
  assert.equal(live.data.connected, true)
  assert.deepEqual(saved, [expectedSnapshot()])
  assert.ok(!JSON.stringify(saved).includes('PRIVATE_'))
  assert.ok(!JSON.stringify(saved).includes(makeToken(NOW + 600_000)))

  const callsBefore = api.calls.length
  const offline = await service.disconnect()
  assert.deepEqual(offline, { connected: false, stale: true, data: expectedSnapshot() })
  assert.equal(api.calls.length, callsBefore)
  assert.deepEqual(await service.getDashboard(), offline)
  assert.equal(api.calls.length, callsBefore)
  assert.equal((await service.getStatus()).connected, false)
})

test('an initial snapshot is shown while disconnected and a partial refresh never overwrites it', async () => {
  const persisted = expectedSnapshot()
  const saved = []
  const initialService = createPortalService({ initialSnapshot: persisted, onSnapshotSaved: async (snapshot) => { saved.push(snapshot) }, now: () => NOW })
  assert.deepEqual(await initialService.getDashboard(), { connected: false, stale: true, data: expectedSnapshot() })

  const api = makeApi({ fetchImpl: ({ path, week }) => {
    if (path === 'profile') return json({ error: 'upstream' }, 503)
    if (path === 'enrollments') return json(ENROLLMENTS)
    if (path === 'currentsemester') return json(SEMESTERS)
    if (path === 'attendance/weeks') return json(WEEKS)
    if (path === 'attendance/weeklyreport') return json(REPORTS[week] ?? [])
    return json({}, 404)
  } })
  const partialService = createPortalService({
    fetchImpl: api.fetchImpl,
    now: () => NOW,
    randomUUID: () => 'id',
    initialSnapshot: persisted,
    onSnapshotSaved: async (snapshot) => { saved.push(snapshot) },
  })
  const partial = await partialService.createSession({ accessToken: makeToken(NOW + 600_000) })
  assert.equal(partial.connected, true)
  assert.equal(partial.data.partial, true)
  assert.equal(partial.data.profile, null)
  assert.deepEqual(saved, [])
  assert.deepEqual(await partialService.disconnect(), { connected: false, stale: true, data: expectedSnapshot() })
})

test('clearSnapshot removes the persistent snapshot and a concurrent in-flight result cannot silently recreate it', async () => {
  let cleared = 0
  const clearedService = createPortalService({
    initialSnapshot: expectedSnapshot(),
    onSnapshotCleared: async () => { cleared += 1 },
    now: () => NOW,
  })
  assert.equal((await clearedService.getDashboard()).stale, true)
  assert.deepEqual(await clearedService.clearSnapshot(), { connected: false, stale: false, data: null })
  assert.equal(cleared, 1)
  assert.deepEqual(await clearedService.getDashboard(), { connected: false, stale: false, data: null })

  const api = makeApi()
  const original = api.fetchImpl
  let release
  const gate = new Promise((resolve) => { release = resolve })
  let markStarted
  const started = new Promise((resolve) => { markStarted = resolve })
  const saved = []
  const service = createPortalService({
    initialSnapshot: expectedSnapshot(),
    fetchImpl: async (url, options) => {
      if (String(url).endsWith('/profile')) {
        markStarted()
        await gate
      }
      return original(url, options)
    },
    now: () => NOW,
    randomUUID: () => 'id',
    onSnapshotSaved: async (snapshot) => { saved.push(snapshot) },
    onSnapshotCleared: async () => { cleared += 1 },
  })
  const pending = service.createSession({ accessToken: makeToken(NOW + 600_000) })
  await started
  const clearing = service.clearSnapshot()
  release()
  const live = await pending
  await clearing
  assert.equal(live.connected, true)
  assert.deepEqual(saved, [])
  assert.equal(cleared, 2)
  assert.deepEqual(await service.disconnect(), { connected: false, stale: false, data: null })
})

test('browser-session UI uses webview scope tokens through host memory instead of the removed OAuth form', () => {
  const client = readFileSync(new URL('../client.js', import.meta.url), 'utf8')
  const index = readFileSync(new URL('../index.js', import.meta.url), 'utf8')
  assert.match(index, /API_PREFIX \+ '\/portal\/session'/)
  assert.match(index, /studentsPortal = createPortalService\(\{\s+credentials,\s+fetchImpl,\s+now: nowMs,\s+initialSnapshot: state\.portalSnapshot,\s+onSnapshotSaved: async \(snapshot\) => \{ await commitState\(\{ portalSnapshot: snapshot \}\) \},\s+onSnapshotCleared: async \(\) => \{ await commitState\(\{ portalSnapshot: null \}\) \},\s+\}\)/)
  assert.match(index, /API_PREFIX \+ '\/portal\/snapshot\/clear'/)
  assert.match(index, /await studentsPortal\.clearSnapshot\(\)/)
  assert.ok(!index.includes("'/portal/connect/poll'"))
  assert.ok(!index.includes("'/portal/connect'"))
  assert.match(client, /target\.includes\('consume-slcm-api-scope'\)/)
  assert.match(client, /callApi\('\/portal\/session', \{ accessToken: credential\.accessToken, expiresAt: credential\.expiresAt \}\)/)
  assert.match(client, /读取最新门户数据/)
  assert.match(client, /连接门户/)
  assert.match(client, /portalAutoTried = React\.useRef\(false\)/)
  assert.match(client, /function portalCourseNameKey\(value\)/)
  assert.match(client, /tokens\.length >= 2 \? tokens\.sort\(\)\.join\(' '\) : ''/)
  // Course matching cards were removed from the overview by design. Portal
  // completeness is still surfaced by the official values and attendance.
  assert.ok(!client.includes('我的课程与门户学分'))
  assert.ok(!client.includes('renderCourseMatches'))
  assert.match(client, /仅统计截至今天已开始的周次/)
  assert.ok(!client.includes('portalFlow'))
  assert.ok(!client.includes('verificationUri'))
  assert.ok(!/localStorage.*portal|document\.cookie|setItem\(.*accessToken/i.test(client))
  assert.match(client, /let openDshPortalBrowser = null;/)
  assert.match(client, /scope\.sidebarRight\.openTab\('browser', \{ params: \{ url: 'https:\/\/students\.gtiit\.edu\.cn\/' \} \}\)/)
  assert.match(client, /if \(typeof openDshConversation !== 'function' \|\| !\(await openDshConversation\(\)\)\) throw failure/)
  assert.match(client, /onClick: openPortalForLogin/)
  assert.match(client, /offlineNotice,/)
  assert.match(client, /上次同步/)
  assert.match(client, /清除已保存的门户概览快照/)
  assert.ok(!client.includes('importPortalSession(true)'))
  assert.ok(!/importPortalSession\(false/.test(client))
  assert.ok(!/autoImport|autoReadPortal/i.test(client))
  assert.ok(!client.includes("target: '_blank', rel: 'noopener noreferrer' }, '打开 GTIIT 学生门户'"))
})
