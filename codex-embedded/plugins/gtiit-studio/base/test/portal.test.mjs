import test from 'node:test'
import assert from 'node:assert/strict'
import {
  PORTAL_API_BASE,
  PORTAL_CLIENT_ID,
  PORTAL_CREDENTIAL_KEY,
  PORTAL_SCOPE,
  PORTAL_TENANT_ID,
  PortalDataError,
  createPortalService,
  extractAttendanceWeeks,
  normalizeAttendance,
  normalizeEnrollments,
  normalizePortalProfile,
  safeVerificationUri,
  selectCurrentTerm,
} from '../lib/portal.js'
import { HttpError } from '../lib/core.js'

const AUTHORITY = `https://login.microsoftonline.com/${PORTAL_TENANT_ID}/oauth2/v2.0`
const DEVICE_URL = `${AUTHORITY}/devicecode`
const TOKEN_URL = `${AUTHORITY}/token`
const API_PATH = new URL(PORTAL_API_BASE).pathname
const BASE = 1_800_000_000_000

const DEVICE_START = {
  device_code: 'device-secret',
  user_code: 'ABCD-1234',
  verification_uri: 'https://microsoft.com/devicelogin',
  expires_in: 600,
  interval: 5,
  extra_secret: 'RAW_START_SECRET',
}

const PROFILE_RAW = {
  success: true,
  data: {
    gpa: '3.5',
    rank: '12',
    successRate: '88.5%',
    percentageRank: 0,
    accumulatedCreditPoints: '100',
    rankAt: '2026-12-01',
    firstName: ' Wei ',
    lastName: 'Li',
    studentCode: 'S001',
    programName: 'Software Engineering',
    semesterName: 'Fall 2026',
    email: 'private@example.test',
    accessToken: 'RAW_PROFILE_SECRET',
  },
}

const ENROLLMENTS_RAW = {
  data: [
    {
      courseCode: 'CS101',
      courseName: 'Intro to CS',
      credits: 4,
      semesterTechnion: '202601',
      semesterName: 'Fall 2026',
      isCurrent: true,
      grade: 'A',
      note: 'RAW_ENROLLMENT_NOTE',
    },
    {
      courseCode: 'MA101',
      courseName: 'Calculus I',
      credits: '3',
      semesterTechnion: '202501',
      semesterName: 'Fall 2025',
      isCurrent: false,
    },
  ],
}

const SEMESTER_RAW = { data: { semesterTechnion: '202601', semesterName: 'Fall 2026' } }
const WEEKS_RAW = { data: { weeks: [1, 2] } }
const WEEKLY_RAW = {
  1: {
    data: {
      courses: [
        { courseCode: 'CS101', courseName: 'Intro to CS', actualAttendances: 4, requiredAttendances: 4, teacher: 'RAW_TEACHER' },
        { courseCode: 'MA101', courseName: 'Calculus I', actualAttendances: 2, requiredAttendances: 4 },
      ],
    },
  },
  2: {
    data: {
      courses: [
        { courseCode: 'CS101', courseName: 'Intro to CS', actualAttendances: 2, requiredAttendances: 4 },
        { courseCode: 'MA101', courseName: 'Calculus I', actualAttendances: '3', requiredAttendances: '4' },
      ],
    },
  },
}

const EXPECTED_PROFILE = {
  gpa: 3.5,
  rank: 12,
  successRate: 88.5,
  percentageRank: 0,
  accumulatedCreditPoints: 100,
  rankAt: '2026-12-01',
  firstName: 'Wei',
  lastName: 'Li',
  displayName: 'Wei Li',
  studentCode: 'S001',
  programName: 'Software Engineering',
  semesterName: 'Fall 2026',
}

const EXPECTED_ENROLLMENTS = [
  { courseCode: 'CS101', courseName: 'Intro to CS', credits: 4, semesterTechnion: '202601', semesterName: 'Fall 2026', isCurrent: true },
  { courseCode: 'MA101', courseName: 'Calculus I', credits: 3, semesterTechnion: '202501', semesterName: 'Fall 2025', isCurrent: false },
]

const EXPECTED_ATTENDANCE = {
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
}

function jsonResponse(body, status = 200) {
  return new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json' } })
}

function http(status, body) {
  return { __http: true, status, body }
}

async function reply(spec) {
  spec = await spec
  if (spec instanceof Error) throw spec
  if (spec instanceof Response) return spec
  if (spec && spec.__http) return jsonResponse(spec.body, spec.status)
  return jsonResponse(spec)
}

function makeCredentials(initialRecord = null) {
  const store = new Map()
  const calls = { read: 0, modify: 0, delete: 0 }
  if (initialRecord) store.set(PORTAL_CREDENTIAL_KEY, initialRecord)
  const credentials = {
    async readRecord(key) {
      calls.read += 1
      return store.has(key) ? store.get(key) : null
    },
    async modifyRecord(key, updater) {
      calls.modify += 1
      const next = await updater(store.get(key))
      if (next === undefined) store.delete(key)
      else store.set(key, next)
      return next
    },
    async deleteRecord(key) {
      calls.delete += 1
      store.delete(key)
    },
  }
  return { credentials, store, calls, record: () => store.get(PORTAL_CREDENTIAL_KEY) ?? null }
}

function credentialPayload(overrides = {}) {
  return {
    accessToken: 'access-old',
    refreshToken: 'refresh-old',
    expiresAt: BASE + 3_600_000,
    scope: PORTAL_SCOPE,
    accountId: 'student-existing',
    displayName: 'Existing Student',
    ...overrides,
  }
}

function oauthRecord(overrides = {}) {
  return { kind: 'oauth', payload: credentialPayload(overrides) }
}

function apiFrom(specs = {}, reports = WEEKLY_RAW) {
  const base = {
    profile: PROFILE_RAW,
    enrollments: ENROLLMENTS_RAW,
    currentsemester: SEMESTER_RAW,
    'attendance/weeks': WEEKS_RAW,
    ...specs,
  }
  return async (entry) => {
    const key = entry.path.slice(API_PATH.length + 1)
    if (key === 'attendance/weeklyreport') {
      if (Object.hasOwn(specs, 'weekly')) {
        const handler = specs.weekly
        return typeof handler === 'function' ? await handler(entry) : handler
      }
      return Object.hasOwn(reports, entry.query.week) ? reports[entry.query.week] : http(404, { error: 'not_found' })
    }
    const spec = base[key]
    if (spec === undefined) return http(404, { error: 'not_found' })
    return typeof spec === 'function' ? await spec(entry) : spec
  }
}

function makeHarness({
  credential = null,
  api = apiFrom(),
  token = null,
  device = null,
  nowValue = BASE,
  randomUUID = () => 'flow-test',
} = {}) {
  let current = nowValue
  const store = makeCredentials(credential)
  const calls = []
  const fetchImpl = async (url, init = {}) => {
    const target = new URL(String(url))
    const headers = init?.headers ?? {}
    const entry = {
      url: target,
      href: target.href,
      path: target.pathname,
      query: Object.fromEntries(target.searchParams),
      method: init?.method ?? 'GET',
      headers,
      body: typeof init?.body === 'string' ? new URLSearchParams(init.body) : null,
      authorization: headers.Authorization ?? headers.authorization,
    }
    calls.push(entry)
    if (target.href === TOKEN_URL) {
      const spec = typeof token === 'function' ? await token(entry, calls) : token
      return reply(spec ?? http(500, { error: 'unexpected_token_call' }))
    }
    if (target.href === DEVICE_URL) {
      const spec = typeof device === 'function' ? await device(entry, calls) : device
      return reply(spec ?? DEVICE_START)
    }
    if (target.pathname.startsWith(`${API_PATH}/`)) return reply(await api(entry, calls))
    throw new Error(`Unexpected fetch URL: ${target.href}`)
  }
  const service = createPortalService({
    credentials: store.credentials,
    fetchImpl,
    now: () => current,
    randomUUID,
  })
  return {
    service,
    store,
    calls,
    getNow: () => current,
    setNow: (value) => { current = value },
    advance: (delta) => { current += delta },
    tokenCalls: () => calls.filter((call) => call.href === TOKEN_URL),
    apiCalls: () => calls.filter((call) => call.path.startsWith(`${API_PATH}/`)),
  }
}

function base64UrlJson(value) {
  return Buffer.from(JSON.stringify(value)).toString('base64url')
}

function makeIdToken(claims) {
  return `${base64UrlJson({ alg: 'none', typ: 'JWT' })}.${base64UrlJson(claims)}.signature`
}

test('portal constants match the configured GTIIT registration', () => {
  assert.equal(PORTAL_CREDENTIAL_KEY, 'dsh-gtiit/students-portal')
  assert.equal(PORTAL_CLIENT_ID, 'ef3d4313-1876-4ee9-a215-1174b71cea0b')
  assert.equal(PORTAL_TENANT_ID, '28f285d8-5c78-4d60-9c7f-993071841cbd')
  assert.equal(PORTAL_SCOPE, 'api://83480fcf-9411-4da2-83a2-a201a9fae0e0/consume-slcm-api-scope offline_access openid profile')
  assert.equal(PORTAL_API_BASE, 'https://slcm-rp.gtiit.edu.cn/UGDBrestApi/api/Students')
})

test('safeVerificationUri only accepts canonical HTTPS Microsoft login hosts', () => {
  assert.equal(safeVerificationUri('https://microsoft.com/devicelogin'), 'https://microsoft.com/devicelogin')
  assert.equal(safeVerificationUri(' https://login.microsoftonline.com/common/oauth2/deviceauth '), 'https://login.microsoftonline.com/common/oauth2/deviceauth')
  assert.equal(safeVerificationUri('https://www.microsoft.com/link'), 'https://www.microsoft.com/link')
  assert.equal(safeVerificationUri('HTTPS://LOGIN.MICROSOFT.COM/devicelogin'), 'https://login.microsoft.com/devicelogin')
  const rejected = [
    'http://microsoft.com/devicelogin',
    'https://evil.example/devicelogin',
    'https://login.microsoftonline.com.evil.example/devicelogin',
    'https://login.microsoftonline.com@evil.example/devicelogin',
    'https://user:pass@microsoft.com/devicelogin',
    'https://microsoft.com:444/devicelogin',
    'javascript:alert(1)',
    'not a url',
    '',
    null,
    `https://microsoft.com/${'a'.repeat(2100)}`,
  ]
  for (const value of rejected) assert.equal(safeVerificationUri(value), null, String(value))
})

test('normalizePortalProfile returns a flat whitelist and keeps legitimate zero values', () => {
  const raw = {
    success: true,
    data: {
      profile: {
        GPA: '3.42',
        rank: 0,
        successRate: '92.5%',
        percentageRank: 0,
        accumulatedCreditPoints: 0,
        rankAt: 0,
        firstName: ' Wei ',
        lastName: 'Li',
        studentCode: 12345,
        programName: { name: 'Software Engineering' },
        semesterName: { semesterName: '2026 Fall' },
        email: 'private@example.test',
        token: 'RAW_PROFILE_SECRET',
      },
    },
  }
  const profile = normalizePortalProfile(raw)
  assert.deepEqual(profile, {
    gpa: 3.42,
    rank: 0,
    successRate: 92.5,
    percentageRank: 0,
    accumulatedCreditPoints: 0,
    rankAt: 0,
    firstName: 'Wei',
    lastName: 'Li',
    displayName: 'Wei Li',
    studentCode: '12345',
    programName: 'Software Engineering',
    semesterName: '2026 Fall',
  })
  assert.deepEqual(Object.keys(profile).sort(), [
    'accumulatedCreditPoints', 'displayName', 'firstName', 'gpa', 'lastName',
    'percentageRank', 'programName', 'rank', 'rankAt', 'semesterName', 'studentCode', 'successRate',
  ].sort())
  assert.equal(JSON.stringify(profile).includes('RAW_PROFILE_SECRET'), false)
  assert.equal(JSON.stringify(profile).includes('private@example.test'), false)
})

test('normalizePortalProfile fills missing or invalid fields with null', () => {
  for (const empty of [{}, { data: {} }, [{ lastName: null }]]) {
    assert.deepEqual(normalizePortalProfile(empty), {
      gpa: null,
      rank: null,
      successRate: null,
      percentageRank: null,
      accumulatedCreditPoints: null,
      rankAt: null,
      firstName: null,
      lastName: null,
      displayName: null,
      studentCode: null,
      programName: null,
      semesterName: null,
    })
  }
  const partial = normalizePortalProfile([{
    gpa: '0',
    rank: 'not-a-number',
    successRate: 'N/A',
    percentageRank: '0%',
    accumulatedCreditPoints: null,
    rankAt: false,
    firstName: 'Ada',
    lastName: 'Lovelace',
    displayName: 'Ada L.',
    email: 'ignored@example.test',
  }])
  assert.equal(partial.gpa, 0)
  assert.equal(partial.rank, null)
  assert.equal(partial.successRate, null)
  assert.equal(partial.percentageRank, 0)
  assert.equal(partial.accumulatedCreditPoints, null)
  assert.equal(partial.rankAt, null)
  assert.equal(partial.displayName, 'Ada L.')
  assert.equal(Object.hasOwn(partial, 'email'), false)
})

test('profile normalizers reject API error envelopes and invalid inputs', () => {
  for (const bad of [
    null,
    undefined,
    'gpa=4.0',
    4,
    { success: false, error: 'RAW_UPSTREAM_ERROR', data: { gpa: 4 } },
    { data: { error: { code: 'RAW_CODE' }, gpa: 4 } },
    { data: null },
    [null],
  ]) {
    assert.throws(() => normalizePortalProfile(bad), PortalDataError)
  }
})

test('normalizeEnrollments returns whitelisted rows through wrappers', () => {
  const raw = {
    success: true,
    data: {
      enrollments: [
        {
          courseCode: 'CS101',
          courseName: 'Intro to CS',
          credits: '4',
          semesterTechnion: 202601,
          semesterName: 'Fall 2026',
          isCurrent: 1,
          grade: 'A',
          instructor: 'RAW_INSTRUCTOR',
        },
        {
          courseCode: 7,
          courseName: 'Lab',
          credits: 0.5,
          semesterTechnion: '202601',
          isCurrent: 'false',
        },
      ],
    },
  }
  const result = normalizeEnrollments(raw)
  assert.deepEqual(result, [
    { courseCode: 'CS101', courseName: 'Intro to CS', credits: 4, semesterTechnion: '202601', semesterName: 'Fall 2026', isCurrent: true },
    { courseCode: '7', courseName: 'Lab', credits: 0.5, semesterTechnion: '202601', semesterName: null, isCurrent: false },
  ])
  assert.deepEqual(Object.keys(result[0]), ['courseCode', 'courseName', 'credits', 'semesterTechnion', 'semesterName', 'isCurrent'])
  assert.equal(JSON.stringify(result).includes('RAW_INSTRUCTOR'), false)
  assert.equal(JSON.stringify(result).includes('grade'), false)
  assert.deepEqual(normalizeEnrollments([{ courseCode: 'ONLY' }]), [
    { courseCode: 'ONLY', courseName: null, credits: null, semesterTechnion: null, semesterName: null, isCurrent: false },
  ])
  assert.deepEqual(normalizeEnrollments({ data: [] }), [])
  assert.deepEqual(normalizeEnrollments({ data: { items: [] } }), [])
  assert.deepEqual(normalizeEnrollments({ data: { data: [] } }), [])
})

test('enrollment normalizers reject errors, non-list payloads and non-object rows', () => {
  for (const bad of [
    null,
    '[]',
    { success: false, error: 'RAW_ERROR', data: [{ courseCode: 'CS101' }] },
    { data: [{ success: false, error: 'RAW_ROW' }] },
    { data: [null] },
    { data: 'not-a-list' },
    { data: { unknown: [] } },
    { data: null },
  ]) {
    assert.throws(() => normalizeEnrollments(bad), PortalDataError)
  }
})

test('selectCurrentTerm handles direct, nested and flagged semester shapes', () => {
  assert.deepEqual(selectCurrentTerm({ data: { semesterTechnion: 202601, semesterName: 'Fall 2026' } }, []), { code: '202601', name: 'Fall 2026' })
  assert.deepEqual(selectCurrentTerm({ data: { currentSemester: { semesterCode: 'S1', semesterTitle: 'Spring' } } }, []), { code: 'S1', name: 'Spring' })
  assert.deepEqual(selectCurrentTerm({
    data: [
      { semesterTechnion: 'OLD', semesterName: 'Old', isCurrent: false },
      { semesterTechnion: 'NEW', semesterName: 'New', isCurrent: true },
    ],
  }, []), { code: 'NEW', name: 'New' })
  assert.deepEqual(selectCurrentTerm({ data: { currentSemester: { code: 'C1', name: 'Generic' } } }, []), { code: 'C1', name: 'Generic' })
  assert.equal(selectCurrentTerm({ data: { currentSemester: null } }, []), null)
  assert.equal(selectCurrentTerm({}, []), null)
})

test('selectCurrentTerm falls back to current enrollments and fills missing fields', () => {
  const enrollments = [
    { courseCode: 'A', semesterTechnion: 'S1', semesterName: 'One', isCurrent: false },
    { courseCode: 'B', semesterTechnion: 'S2', semesterName: 'Two', isCurrent: true },
  ]
  assert.deepEqual(selectCurrentTerm(null, enrollments), { code: 'S2', name: 'Two' })
  assert.deepEqual(selectCurrentTerm({ data: [] }, enrollments), { code: 'S2', name: 'Two' })
  assert.deepEqual(selectCurrentTerm({ data: { semesterTechnion: 'S2' } }, enrollments), { code: 'S2', name: 'Two' })
  assert.deepEqual(selectCurrentTerm({ data: { semesterName: 'One' } }, enrollments), { code: 'S1', name: 'One' })
  assert.deepEqual(selectCurrentTerm({ data: { semesterTechnion: 'UNKNOWN' } }, enrollments), { code: 'UNKNOWN', name: null })
  assert.equal(selectCurrentTerm(null, []), null)
})

test('selectCurrentTerm rejects malformed input and API errors', () => {
  for (const fn of [
    () => selectCurrentTerm('202601', []),
    () => selectCurrentTerm({ success: false, error: 'RAW_ERROR' }, []),
    () => selectCurrentTerm(null, [null]),
  ]) {
    assert.throws(fn, PortalDataError)
  }
})

test('normalizeAttendance aggregates weighted rows across wrappers and ignores duplicate references', () => {
  const shared = { courseCode: 'CS101', courseName: 'Algorithms', actualAttendances: '8', requiredAttendances: '10' }
  const report1 = {
    data: {
      records: [
        shared,
        { courseCode: 'CS101', courseName: 'Algorithms', actualAttendances: 6, requiredAttendances: 10 },
        { courseCode: 'MA101', courseName: 'Calculus', actualAttendances: '2', requiredAttendances: '4' },
        { courseCode: 'ZERO', courseName: 'Lab', actualAttendances: '0', requiredAttendances: 0 },
      ],
    },
  }
  const report2 = {
    data: {
      courses: [
        { courseCode: 'CS101', courseName: 'Algorithms', actualAttendances: 12, requiredAttendances: 15 },
        shared,
        { courseCode: 'MA101', courseName: 'Calculus', actualAttendances: 4, requiredAttendances: 4 },
      ],
    },
  }
  assert.deepEqual(normalizeAttendance([report1, report2]), {
    rate: 74.4,
    actual: 32,
    required: 43,
    absences: 11,
    courses: [
      { courseCode: 'CS101', courseName: 'Algorithms', actual: 26, required: 35, absences: 9, rate: 74.3 },
      { courseCode: 'MA101', courseName: 'Calculus', actual: 6, required: 8, absences: 2, rate: 75 },
    ],
    weeksRead: 2,
    weeksExpected: 2,
    partial: false,
  })
})

test('normalizeAttendance counts only leaf rows under per-course summaries', () => {
  const tree = {
    data: {
      courses: [
        {
          courseCode: 'CS101',
          courseName: 'Algorithms',
          actualAttendances: '999',
          requiredAttendances: '999',
          weeks: [
            { actualAttendances: '3', requiredAttendances: '4' },
            { actualAttendances: 4, requiredAttendances: 4 },
          ],
        },
        {
          courseCode: 'CS102',
          courseName: 'Empty',
          actualAttendances: 0,
          requiredAttendances: 0,
          weeks: [{ actualAttendances: 5, requiredAttendances: 0 }],
        },
      ],
    },
  }
  assert.deepEqual(normalizeAttendance(tree), {
    rate: 87.5,
    actual: 7,
    required: 8,
    absences: 1,
    courses: [
      { courseCode: 'CS101', courseName: 'Algorithms', actual: 7, required: 8, absences: 1, rate: 87.5 },
    ],
    weeksRead: 1,
    weeksExpected: 1,
    partial: false,
  })
})

test('normalizeAttendance groups by name when code is missing, clamps rates and names unknown courses', () => {
  const result = normalizeAttendance({
    data: {
      items: [
        { courseName: 'Art', actualAttendances: 1, requiredAttendances: 2 },
        { courseCode: 'ART1', courseName: 'Art', actualAttendances: 3, requiredAttendances: 2 },
        { actualAttendances: '5', requiredAttendances: '3' },
        { courseName: 'Art', actualAttendances: 1, requiredAttendances: 2 },
      ],
    },
  })
  assert.deepEqual(result, {
    rate: 100,
    actual: 10,
    required: 9,
    absences: 2,
    courses: [
      { courseCode: null, courseName: 'Art', actual: 2, required: 4, absences: 2, rate: 50 },
      { courseCode: 'ART1', courseName: 'Art', actual: 3, required: 2, absences: 0, rate: 100 },
      { courseCode: null, courseName: '未命名课程', actual: 5, required: 3, absences: 0, rate: 100 },
    ],
    weeksRead: 1,
    weeksExpected: 1,
    partial: false,
  })
})

test('normalizeAttendance returns an empty state when there is no required attendance', () => {
  const zero = {
    rate: null,
    actual: 0,
    required: 0,
    absences: 0,
    courses: [],
    weeksRead: 0,
    weeksExpected: 0,
    partial: false,
  }
  assert.deepEqual(normalizeAttendance([]), zero)
  assert.deepEqual(normalizeAttendance(null), zero)
  assert.deepEqual(normalizeAttendance({ data: [] }), zero)
  assert.deepEqual(normalizeAttendance({ data: { courses: [] } }, { weeksRead: 0, weeksExpected: 0 }), zero)
  assert.deepEqual(normalizeAttendance([
    { courseCode: 'X', actualAttendances: 5, requiredAttendances: 0 },
    { courseCode: 'Y', actualAttendances: 3 },
  ]), { ...zero, weeksRead: 1, weeksExpected: 1 })
})

test('normalizeAttendance reports partial weeks from options', () => {
  const reports = [{ data: { courses: [{ courseCode: 'CS101', actualAttendances: 3, requiredAttendances: 4 }] } }]
  const explicit = normalizeAttendance(reports, { weeksRead: 1, weeksExpected: 3, partial: true })
  assert.equal(explicit.weeksRead, 1)
  assert.equal(explicit.weeksExpected, 3)
  assert.equal(explicit.partial, true)
  assert.equal(explicit.rate, 75)
  const inferred = normalizeAttendance(reports, { weeksRead: 1, weeksExpected: 3 })
  assert.equal(inferred.partial, true)
})

test('normalizeAttendance rejects malformed inputs and API error envelopes', () => {
  for (const bad of [
    'not json',
    42,
    { success: false, error: 'RAW_ERROR', data: [{ actualAttendances: 4, requiredAttendances: 4 }] },
    { data: { error: 'RAW_ERROR', records: [{ actualAttendances: 4, requiredAttendances: 4 }] } },
  ]) {
    assert.throws(() => normalizeAttendance(bad), PortalDataError)
  }
})

test('extractAttendanceWeeks reads common list and object shapes defensively', () => {
  assert.deepEqual(extractAttendanceWeeks({
    data: { weeks: [1, '2', ' 3 ', { weekNumber: '4' }, { week: 5 }, { weekNumber: 0 }, { weekNumber: 'x' }, 4] },
  }), [1, 2, 3, 4, 5])
  assert.deepEqual(extractAttendanceWeeks([{ week: 7 }, { weekNumber: 8 }, 9, '10']), [7, 8, 9, 10])
  assert.deepEqual(extractAttendanceWeeks({ data: { weeks: { 1: true, 3: true } } }), [1, 3])
  assert.deepEqual(extractAttendanceWeeks({ data: { list: ['01', '3'] } }), [1, 3])
  assert.deepEqual(extractAttendanceWeeks('7'), [7])
  for (const empty of [null, undefined, [], {}, { data: {} }, { data: [] }, { data: { weeks: [] } }]) {
    assert.deepEqual(extractAttendanceWeeks(empty), [])
  }
  assert.throws(() => extractAttendanceWeeks({ success: false, error: 'RAW_ERROR' }), PortalDataError)
})

test('device flow: pending, slow_down, connected, safe response and stored credential', async () => {
  const idToken = makeIdToken({ oid: 'student-oid', name: 'Portal Student' })
  const responses = [
    http(400, { error: 'authorization_pending', error_description: 'RAW_PENDING' }),
    http(400, { error: 'slow_down', error_description: 'RAW_SLOW' }),
    {
      access_token: 'access-1',
      refresh_token: 'refresh-1',
      id_token: idToken,
      expires_in: 3600,
      scope: 'Portal.Scope offline_access',
      token_type: 'Bearer',
      extra_secret: 'RAW_TOKEN_SECRET',
    },
  ]
  const harness = makeHarness({
    device: DEVICE_START,
    token: () => responses.shift() ?? http(500, { error: 'unexpected' }),
    nowValue: BASE,
    randomUUID: () => 'flow-1',
  })
  const { service, store } = harness
  const started = await service.connectStart()
  assert.deepEqual(Object.keys(started).sort(), ['expiresAt', 'flowId', 'intervalSeconds', 'userCode', 'verificationUri'])
  assert.deepEqual(started, {
    flowId: 'flow-1',
    userCode: 'ABCD-1234',
    verificationUri: 'https://microsoft.com/devicelogin',
    expiresAt: BASE + 600_000,
    intervalSeconds: 5,
  })
  const startCall = harness.calls[0]
  assert.equal(startCall.href, DEVICE_URL)
  assert.equal(startCall.method, 'POST')
  assert.equal(startCall.body.get('client_id'), PORTAL_CLIENT_ID)
  assert.equal(startCall.body.get('scope'), PORTAL_SCOPE)
  assert.equal(JSON.stringify(started).includes('device-secret'), false)

  const pending = await service.connectPoll('flow-1')
  assert.deepEqual(pending, { status: 'pending', retryAfterSeconds: 5 })
  assert.equal(harness.tokenCalls().length, 1)
  const firstTokenCall = harness.tokenCalls()[0]
  assert.equal(firstTokenCall.method, 'POST')
  assert.equal(firstTokenCall.body.get('grant_type'), 'urn:ietf:params:oauth:grant-type:device_code')
  assert.equal(firstTokenCall.body.get('client_id'), PORTAL_CLIENT_ID)
  assert.equal(firstTokenCall.body.get('device_code'), 'device-secret')

  harness.advance(1000)
  assert.deepEqual(await service.connectPoll('flow-1'), { status: 'pending', retryAfterSeconds: 4 })
  assert.equal(harness.tokenCalls().length, 1)

  harness.advance(4000)
  assert.deepEqual(await service.connectPoll('flow-1'), { status: 'pending', retryAfterSeconds: 10 })
  assert.equal(harness.tokenCalls().length, 2)
  assert.equal(store.record(), null)

  harness.advance(9999)
  assert.deepEqual(await service.connectPoll('flow-1'), { status: 'pending', retryAfterSeconds: 1 })
  assert.equal(harness.tokenCalls().length, 2)
  harness.advance(1)
  const connected = await service.connectPoll('flow-1')
  assert.deepEqual(connected, { status: 'connected' })
  assert.equal(harness.tokenCalls().length, 3)
  assert.deepEqual(store.record(), {
    kind: 'oauth',
    payload: {
      accessToken: 'access-1',
      refreshToken: 'refresh-1',
      expiresAt: harness.getNow() + 3_600_000,
      scope: 'Portal.Scope offline_access',
      accountId: 'student-oid',
      displayName: 'Portal Student',
    },
  })
  assert.equal(store.calls.modify, 1)
  const serialized = JSON.stringify([started, pending, connected])
  for (const secret of ['device-secret', 'access-1', 'refresh-1', idToken, 'RAW_START_SECRET', 'RAW_TOKEN_SECRET', 'RAW_PENDING', 'RAW_SLOW']) {
    assert.equal(serialized.includes(secret), false)
  }
  assert.deepEqual(await service.connectPoll('flow-1'), { status: 'expired' })
  assert.deepEqual(await service.connectPoll('missing-flow'), { status: 'expired' })
  assert.deepEqual(await service.connectPoll(null), { status: 'expired' })
  assert.equal(harness.tokenCalls().length, 3)
  assert.deepEqual(await service.getStatus(), { connected: true, pendingFlows: 0 })
})

test('device start rejects missing fields, unsafe verification URLs and network failures safely', async () => {
  const cases = [
    [{ ...DEVICE_START, user_code: undefined }, '学生门户登录服务返回了无效响应，请稍后重试'],
    [{ ...DEVICE_START, verification_uri: 'https://evil.example/device' }, '学生门户登录服务返回了无效响应，请稍后重试'],
    [{ ...DEVICE_START, verification_uri: 'http://microsoft.com/devicelogin' }, '学生门户登录服务返回了无效响应，请稍后重试'],
    [{ ...DEVICE_START, interval: 0 }, '学生门户登录服务返回了无效响应，请稍后重试'],
    [{ ...DEVICE_START, expires_in: -1 }, '学生门户登录服务返回了无效响应，请稍后重试'],
    [new Error('RAW_DEVICE_NETWORK'), '网络异常，请稍后重试'],
    [http(500, { error: 'server_error', error_description: 'RAW_DEVICE_500', access_token: 'RAW_DEVICE_TOKEN' }), '学生门户登录服务暂时不可用，请稍后重试'],
  ]
  for (const [device, message] of cases) {
    const harness = makeHarness({ device })
    await assert.rejects(harness.service.connectStart(), (error) => {
      assert.ok(error instanceof HttpError)
      assert.equal(error.status, 502)
      assert.equal(error.message, message)
      assert.equal(error.message.includes('RAW_'), false)
      return true
    })
    assert.equal(harness.tokenCalls().length, 0)
    assert.deepEqual(await harness.service.getStatus(), { connected: false, pendingFlows: 0 })
  }
})

test('device poll maps denial and invalid device codes to terminal states without leaking bodies', async (t) => {
  await t.test('authorization_declined', async () => {
    const harness = makeHarness({ token: http(400, { error: 'authorization_declined', error_description: 'RAW_DECLINED' }) })
    const started = await harness.service.connectStart()
    const result = await harness.service.connectPoll(started.flowId)
    assert.deepEqual(result, { status: 'denied' })
    assert.equal(JSON.stringify(result).includes('RAW_DECLINED'), false)
    assert.equal(harness.store.record(), null)
    assert.deepEqual(await harness.service.connectPoll(started.flowId), { status: 'expired' })
    assert.equal(harness.tokenCalls().length, 1)
  })
  for (const errorCode of ['expired_token', 'bad_verification_code']) {
    await t.test(errorCode, async () => {
      const harness = makeHarness({ token: http(400, { error: errorCode, error_description: 'RAW_EXPIRED' }) })
      const started = await harness.service.connectStart()
      assert.deepEqual(await harness.service.connectPoll(started.flowId), { status: 'expired' })
      assert.equal(harness.store.record(), null)
      assert.deepEqual(await harness.service.connectPoll(started.flowId), { status: 'expired' })
      assert.equal(harness.tokenCalls().length, 1)
      assert.deepEqual(await harness.service.getStatus(), { connected: false, pendingFlows: 0 })
    })
  }
})

test('device poll keeps flows for retryable safe errors and handles expiry', async (t) => {
  await t.test('invalid_client', async () => {
    const harness = makeHarness({
      token: http(400, { error: 'invalid_client', error_description: 'RAW_CLIENT_SECRET', access_token: 'RAW_ACCESS_TOKEN' }),
    })
    const started = await harness.service.connectStart()
    const result = await harness.service.connectPoll(started.flowId)
    assert.deepEqual(result, { status: 'error', message: '学生门户登录服务暂时不可用，请稍后重试' })
    assert.equal(JSON.stringify(result).includes('RAW_'), false)
    assert.equal(harness.store.record(), null)
    assert.deepEqual(await harness.service.connectPoll(started.flowId), { status: 'pending', retryAfterSeconds: 5 })
    assert.equal(harness.tokenCalls().length, 1)
  })
  await t.test('network exception', async () => {
    const harness = makeHarness({ token: new Error('RAW_NETWORK_SECRET') })
    const started = await harness.service.connectStart()
    const result = await harness.service.connectPoll(started.flowId)
    assert.deepEqual(result, { status: 'error', message: '网络异常，请稍后重试' })
    assert.equal(JSON.stringify(result).includes('RAW_NETWORK_SECRET'), false)
    assert.equal(harness.store.record(), null)
    assert.deepEqual(await harness.service.connectPoll(started.flowId), { status: 'pending', retryAfterSeconds: 5 })
    assert.equal(harness.tokenCalls().length, 1)
  })
  await t.test('invalid success payload', async () => {
    const harness = makeHarness({ token: { access_token: '', expires_in: 3600 } })
    const started = await harness.service.connectStart()
    const result = await harness.service.connectPoll(started.flowId)
    assert.deepEqual(result, { status: 'error', message: '学生门户登录服务返回了无效响应，请稍后重试' })
    assert.equal(harness.store.record(), null)
    assert.deepEqual(await harness.service.connectPoll(started.flowId), { status: 'expired' })
    assert.equal(harness.tokenCalls().length, 1)
  })
  await t.test('flow expires before the next poll', async () => {
    const harness = makeHarness({ device: { ...DEVICE_START, expires_in: 10, interval: 5 } })
    const started = await harness.service.connectStart()
    assert.equal(started.expiresAt, BASE + 10_000)
    harness.advance(10_000)
    assert.deepEqual(await harness.service.connectPoll(started.flowId), { status: 'expired' })
    assert.equal(harness.tokenCalls().length, 0)
    assert.deepEqual(await harness.service.getStatus(), { connected: false, pendingFlows: 0 })
  })
})

test('device start caps pending flows and evicts the oldest', async () => {
  let counter = 0
  const harness = makeHarness({
    device: DEVICE_START,
    token: () => http(400, { error: 'authorization_pending' }),
    randomUUID: () => `flow-${++counter}`,
  })
  const ids = []
  for (let index = 0; index < 11; index++) {
    const started = await harness.service.connectStart()
    ids.push(started.flowId)
  }
  assert.equal(ids[0], 'flow-1')
  assert.equal(ids[10], 'flow-11')
  assert.deepEqual(await harness.service.getStatus(), { connected: false, pendingFlows: 10 })
  assert.deepEqual(await harness.service.connectPoll(ids[0]), { status: 'expired' })
  assert.equal(harness.tokenCalls().length, 0)
  assert.deepEqual(await harness.service.connectPoll(ids[1]), { status: 'pending', retryAfterSeconds: 5 })
  assert.equal(harness.tokenCalls().length, 1)
  assert.deepEqual(await harness.service.connectPoll(ids[2]), { status: 'pending', retryAfterSeconds: 5 })
  assert.equal(harness.tokenCalls().length, 2)
})

test('getDashboard fetches all sections, maps queries and returns only normalized data', async () => {
  const harness = makeHarness({ credential: oauthRecord(), api: apiFrom() })
  const result = await harness.service.getDashboard()
  assert.deepEqual(result, {
    connected: true,
    fetchedAt: new Date(BASE).toISOString(),
    profile: EXPECTED_PROFILE,
    enrollments: EXPECTED_ENROLLMENTS,
    term: { code: '202601', name: 'Fall 2026' },
    attendance: EXPECTED_ATTENDANCE,
    partial: false,
  })
  assert.deepEqual(Object.keys(result).sort(), ['attendance', 'connected', 'enrollments', 'fetchedAt', 'partial', 'profile', 'term'])
  assert.equal(harness.tokenCalls().length, 0)
  const apiCalls = harness.apiCalls()
  assert.equal(apiCalls.length, 6)
  for (const call of apiCalls) {
    assert.equal(call.method, 'GET')
    assert.equal(call.authorization, 'Bearer access-old')
  }
  const profileCall = apiCalls.find((call) => call.path.endsWith('/profile'))
  const enrollmentsCall = apiCalls.find((call) => call.path.endsWith('/enrollments'))
  const semesterCall = apiCalls.find((call) => call.path.endsWith('/currentsemester'))
  const weeksCall = apiCalls.find((call) => call.path.endsWith('/attendance/weeks'))
  assert.deepEqual(profileCall.query, {})
  assert.deepEqual(enrollmentsCall.query, {})
  assert.deepEqual(semesterCall.query, {})
  assert.deepEqual(weeksCall.query, { semesterTechnion: '202601' })
  const weeklyCalls = apiCalls.filter((call) => call.path.endsWith('/attendance/weeklyreport'))
  assert.deepEqual(weeklyCalls.map((call) => call.query.week).sort(), ['1', '2'])
  for (const call of weeklyCalls) {
    assert.deepEqual(call.query, { semesterTechnion: '202601', week: call.query.week })
  }
  const serialized = JSON.stringify(result)
  for (const secret of ['RAW_PROFILE_SECRET', 'RAW_ENROLLMENT_NOTE', 'RAW_TEACHER', 'private@example.test', 'access-old', 'refresh-old']) {
    assert.equal(serialized.includes(secret), false)
  }
})

test('getDashboard caches for five minutes, bypasses cache on force and expires deterministically', async () => {
  const harness = makeHarness({ credential: oauthRecord(), api: apiFrom() })
  const first = await harness.service.getDashboard()
  assert.equal(harness.apiCalls().length, 6)
  harness.advance(60_000)
  const cached = await harness.service.getDashboard()
  assert.strictEqual(cached, first)
  assert.equal(harness.apiCalls().length, 6)
  assert.equal(harness.tokenCalls().length, 0)
  const forced = await harness.service.getDashboard({ force: true })
  assert.notStrictEqual(forced, first)
  assert.equal(harness.apiCalls().length, 12)
  assert.equal(forced.fetchedAt, new Date(BASE + 60_000).toISOString())
  harness.advance(5 * 60_000)
  const refreshed = await harness.service.getDashboard()
  assert.notStrictEqual(refreshed, forced)
  assert.equal(harness.apiCalls().length, 18)
  assert.equal(refreshed.fetchedAt, new Date(BASE + 360_000).toISOString())
})

test('getDashboard coalesces concurrent calls including forced calls', async () => {
  let release
  const gate = new Promise((resolve) => { release = resolve })
  const baseApi = apiFrom()
  const harness = makeHarness({
    credential: oauthRecord(),
    api: async (entry) => {
      await gate
      return baseApi(entry)
    },
  })
  const first = harness.service.getDashboard()
  const second = harness.service.getDashboard()
  const forced = harness.service.getDashboard({ force: true })
  await new Promise((resolve) => setImmediate(resolve))
  assert.equal(harness.apiCalls().length, 3)
  release()
  const [a, b, c] = await Promise.all([first, second, forced])
  assert.strictEqual(a, b)
  assert.strictEqual(a, c)
  assert.equal(a.connected, true)
  assert.equal(a.partial, false)
  assert.equal(harness.apiCalls().length, 6)
})

test('getDashboard returns disconnected without credentials and does not fetch', async () => {
  const harness = makeHarness({ credential: null })
  assert.deepEqual(await harness.service.getDashboard(), { connected: false })
  assert.equal(harness.calls.length, 0)
})

test('getDashboard isolates a profile failure and keeps the other sections', async () => {
  const harness = makeHarness({
    credential: oauthRecord(),
    api: apiFrom({ profile: http(500, { error: 'server_error', error_description: 'RAW_INTERNAL', access_token: 'RAW_TOKEN' }) }),
  })
  const result = await harness.service.getDashboard()
  assert.equal(result.connected, true)
  assert.equal(result.profile, null)
  assert.equal(result.profileError, '暂时无法获取成绩概况')
  assert.deepEqual(result.enrollments, EXPECTED_ENROLLMENTS)
  assert.deepEqual(result.term, { code: '202601', name: 'Fall 2026' })
  assert.deepEqual(result.attendance, EXPECTED_ATTENDANCE)
  assert.equal(result.partial, true)
  assert.equal(result.fetchedAt, new Date(BASE).toISOString())
  for (const key of ['enrollmentsError', 'termError', 'attendanceError']) assert.equal(Object.hasOwn(result, key), false)
  assert.equal(JSON.stringify(result).includes('RAW_'), false)
  assert.equal(harness.apiCalls().length, 6)
  assert.equal(harness.tokenCalls().length, 0)
})

test('getDashboard reports enrollment failure while a successful semester still enables attendance', async () => {
  const harness = makeHarness({
    credential: oauthRecord(),
    api: apiFrom({ enrollments: http(500, { error: 'server_error', error_description: 'RAW_ENROLLMENT' }) }),
  })
  const result = await harness.service.getDashboard()
  assert.equal(result.connected, true)
  assert.deepEqual(result.profile, EXPECTED_PROFILE)
  assert.deepEqual(result.enrollments, [])
  assert.equal(result.enrollmentsError, '暂时无法获取课程列表')
  assert.deepEqual(result.term, { code: '202601', name: 'Fall 2026' })
  assert.deepEqual(result.attendance, EXPECTED_ATTENDANCE)
  assert.equal(result.partial, true)
  for (const key of ['profileError', 'termError', 'attendanceError']) assert.equal(Object.hasOwn(result, key), false)
  assert.equal(harness.apiCalls().length, 6)
})

test('getDashboard falls back to enrollments when the current semester request fails', async () => {
  const harness = makeHarness({
    credential: oauthRecord(),
    api: apiFrom({ currentsemester: http(503, { error: 'server_error', error_description: 'RAW_TERM' }) }),
  })
  const result = await harness.service.getDashboard()
  assert.equal(result.connected, true)
  assert.deepEqual(result.profile, EXPECTED_PROFILE)
  assert.deepEqual(result.enrollments, EXPECTED_ENROLLMENTS)
  assert.deepEqual(result.term, { code: '202601', name: 'Fall 2026' })
  assert.equal(result.termError, '暂时无法获取学期信息')
  assert.deepEqual(result.attendance, EXPECTED_ATTENDANCE)
  assert.equal(result.partial, true)
  for (const key of ['profileError', 'enrollmentsError', 'attendanceError']) assert.equal(Object.hasOwn(result, key), false)
  const weeksCall = harness.apiCalls().find((call) => call.path.endsWith('/attendance/weeks'))
  assert.deepEqual(weeksCall.query, { semesterTechnion: '202601' })
  assert.equal(harness.apiCalls().length, 6)
})

test('getDashboard marks attendance partial and aggregates only successful weekly reports', async () => {
  const reports = {
    1: WEEKLY_RAW[1],
    2: http(500, { error: 'server_error', error_description: 'RAW_WEEK_FAILED' }),
    3: {
      data: {
        courses: [
          { courseCode: 'CS101', courseName: 'Intro to CS', actualAttendances: 2, requiredAttendances: 4 },
          { courseCode: 'MA101', courseName: 'Calculus I', actualAttendances: 4, requiredAttendances: 4 },
        ],
      },
    },
  }
  const harness = makeHarness({
    credential: oauthRecord(),
    api: apiFrom({ 'attendance/weeks': { data: { weeks: [1, 2, 3] } } }, reports),
  })
  const result = await harness.service.getDashboard()
  assert.equal(result.connected, true)
  assert.equal(result.partial, true)
  assert.equal(result.attendanceError, '部分考勤数据暂时无法获取')
  assert.deepEqual(result.attendance, {
    rate: 75,
    actual: 12,
    required: 16,
    absences: 4,
    courses: [
      { courseCode: 'CS101', courseName: 'Intro to CS', actual: 6, required: 8, absences: 2, rate: 75 },
      { courseCode: 'MA101', courseName: 'Calculus I', actual: 6, required: 8, absences: 2, rate: 75 },
    ],
    weeksRead: 2,
    weeksExpected: 3,
    partial: true,
  })
  assert.deepEqual(result.profile, EXPECTED_PROFILE)
  assert.deepEqual(result.enrollments, EXPECTED_ENROLLMENTS)
  assert.deepEqual(result.term, { code: '202601', name: 'Fall 2026' })
  assert.equal(JSON.stringify(result).includes('RAW_WEEK_FAILED'), false)
  assert.equal(harness.apiCalls().length, 7)
  const weekCalls = harness.apiCalls().filter((call) => call.path.endsWith('/attendance/weeklyreport'))
  assert.deepEqual(weekCalls.map((call) => call.query.week).sort(), ['1', '2', '3'])
  assert.equal(harness.tokenCalls().length, 0)
})

test('getDashboard reports attendanceError when all weekly reports fail', async () => {
  const harness = makeHarness({
    credential: oauthRecord(),
    api: apiFrom({
      'attendance/weeks': { data: { weeks: [1, 2] } },
      weekly: () => http(500, { error: 'server_error', error_description: 'RAW_WEEK_FAIL' }),
    }),
  })
  const result = await harness.service.getDashboard()
  assert.equal(result.connected, true)
  assert.equal(result.partial, true)
  assert.equal(result.attendance, null)
  assert.equal(result.attendanceError, '暂时无法获取考勤信息')
  assert.deepEqual(result.profile, EXPECTED_PROFILE)
  assert.deepEqual(result.enrollments, EXPECTED_ENROLLMENTS)
  assert.deepEqual(result.term, { code: '202601', name: 'Fall 2026' })
  for (const key of ['profileError', 'enrollmentsError', 'termError']) assert.equal(Object.hasOwn(result, key), false)
  assert.equal(JSON.stringify(result).includes('RAW_WEEK_FAIL'), false)
  assert.equal(harness.apiCalls().length, 6)
})

test('getDashboard treats an attendance weeks 403 as attendanceError and handles empty weeks', async (t) => {
  await t.test('403 weeks endpoint', async () => {
    const harness = makeHarness({
      credential: oauthRecord(),
      api: apiFrom({ 'attendance/weeks': http(403, { error: 'forbidden', error_description: 'RAW_WEEKS' }) }),
    })
    const result = await harness.service.getDashboard()
    assert.equal(result.connected, true)
    assert.equal(result.partial, true)
    assert.equal(result.attendance, null)
    assert.equal(result.attendanceError, '暂时无法获取考勤信息')
    assert.deepEqual(result.profile, EXPECTED_PROFILE)
    assert.equal(JSON.stringify(result).includes('RAW_WEEKS'), false)
    assert.equal(harness.apiCalls().length, 4)
  })
  await t.test('empty weeks list', async () => {
    const harness = makeHarness({
      credential: oauthRecord(),
      api: apiFrom({ 'attendance/weeks': { data: [] } }),
    })
    const result = await harness.service.getDashboard()
    assert.equal(result.connected, true)
    assert.equal(result.partial, false)
    assert.equal(result.attendanceError, undefined)
    assert.deepEqual(result.attendance, {
      rate: null,
      actual: 0,
      required: 0,
      absences: 0,
      courses: [],
      weeksRead: 0,
      weeksExpected: 0,
      partial: false,
    })
    assert.equal(harness.apiCalls().length, 4)
  })
})

test('dashboard refreshes an expiring credential, rotates tokens and retries with the new access token', async () => {
  const harness = makeHarness({
    credential: oauthRecord({ expiresAt: BASE + 60_000 }),
    api: apiFrom(),
    nowValue: BASE,
    token: {
      access_token: 'access-new',
      refresh_token: 'refresh-new',
      expires_in: 3600,
      scope: 'Portal.New offline_access',
      id_token: makeIdToken({ oid: 'student-new', name: 'New Student' }),
      extra_secret: 'RAW_TOKEN_SECRET',
    },
  })
  const result = await harness.service.getDashboard()
  assert.equal(result.connected, true)
  assert.equal(result.partial, false)
  assert.deepEqual(result.profile, EXPECTED_PROFILE)
  assert.deepEqual(result.attendance, EXPECTED_ATTENDANCE)
  assert.equal(result.fetchedAt, new Date(BASE).toISOString())
  assert.equal(harness.tokenCalls().length, 1)
  const tokenCall = harness.tokenCalls()[0]
  assert.equal(tokenCall.href, TOKEN_URL)
  assert.equal(tokenCall.method, 'POST')
  assert.equal(tokenCall.body.get('grant_type'), 'refresh_token')
  assert.equal(tokenCall.body.get('client_id'), PORTAL_CLIENT_ID)
  assert.equal(tokenCall.body.get('refresh_token'), 'refresh-old')
  assert.equal(tokenCall.body.get('scope'), PORTAL_SCOPE)
  assert.deepEqual(harness.store.record(), {
    kind: 'oauth',
    payload: {
      accessToken: 'access-new',
      refreshToken: 'refresh-new',
      expiresAt: BASE + 3_600_000,
      scope: 'Portal.New offline_access',
      accountId: 'student-new',
      displayName: 'New Student',
    },
  })
  assert.equal(harness.store.calls.modify, 1)
  assert.equal(harness.apiCalls().length, 6)
  for (const call of harness.apiCalls()) assert.equal(call.authorization, 'Bearer access-new')
  const serialized = JSON.stringify(result)
  for (const secret of ['RAW_TOKEN_SECRET', 'access-new', 'refresh-new', 'RAW_TOKEN_SECRET']) assert.equal(serialized.includes(secret), false)
})

test('dashboard shares a refresh after API 401 and keeps the old refresh token when rotation is omitted', async () => {
  const baseApi = apiFrom()
  const harness = makeHarness({
    credential: oauthRecord(),
    nowValue: BASE,
    api: async (entry) => (entry.authorization === 'Bearer access-new'
      ? baseApi(entry)
      : http(401, { error: 'invalid_token', error_description: 'RAW_401' })),
    token: { access_token: 'access-new', expires_in: 1800 },
  })
  const result = await harness.service.getDashboard()
  assert.equal(result.connected, true)
  assert.equal(result.partial, false)
  assert.equal(harness.tokenCalls().length, 1)
  const tokenCall = harness.tokenCalls()[0]
  assert.equal(tokenCall.body.get('grant_type'), 'refresh_token')
  assert.equal(tokenCall.body.get('refresh_token'), 'refresh-old')
  assert.equal(tokenCall.body.get('scope'), PORTAL_SCOPE)
  assert.deepEqual(harness.store.record(), {
    kind: 'oauth',
    payload: {
      accessToken: 'access-new',
      refreshToken: 'refresh-old',
      expiresAt: BASE + 1_800_000,
      scope: PORTAL_SCOPE,
      accountId: 'student-existing',
      displayName: 'Existing Student',
    },
  })
  const apiCalls = harness.apiCalls()
  assert.equal(apiCalls.length, 9)
  assert.equal(apiCalls.filter((call) => call.authorization === 'Bearer access-old').length, 3)
  assert.equal(apiCalls.filter((call) => call.authorization === 'Bearer access-new').length, 6)
  assert.equal(JSON.stringify(result).includes('RAW_401'), false)
})

test('dashboard deletes a rejected credential on invalid_grant and returns a safe reconnect state', async () => {
  const harness = makeHarness({
    credential: oauthRecord({ expiresAt: BASE - 1 }),
    api: apiFrom(),
    nowValue: BASE,
    token: http(400, {
      error: 'invalid_grant',
      error_description: 'RAW_AADSTS_GRANT',
      access_token: 'RAW_SHOULD_NOT_STORE',
      refresh_token: 'RAW_SHOULD_NOT_STORE_REFRESH',
    }),
  })
  const result = await harness.service.getDashboard()
  assert.deepEqual(result, {
    connected: false,
    needsReconnect: true,
    error: '学生门户登录已过期，请重新连接',
  })
  assert.equal(harness.tokenCalls().length, 1)
  assert.equal(harness.apiCalls().length, 0)
  assert.equal(harness.store.record(), null)
  assert.equal(harness.store.calls.delete, 1)
  assert.equal(JSON.stringify(result).includes('RAW_'), false)
  assert.deepEqual(await harness.service.getDashboard(), { connected: false })
  assert.equal(harness.tokenCalls().length, 1)
  assert.equal(harness.apiCalls().length, 0)
  assert.equal(harness.store.calls.delete, 1)
})

test('dashboard clears credentials when a runtime 401 refresh is rejected with invalid_grant', async () => {
  const harness = makeHarness({
    credential: oauthRecord(),
    nowValue: BASE,
    api: async () => http(401, { error: 'invalid_token', error_description: 'RAW_401' }),
    token: http(400, { error: 'invalid_grant', error_description: 'RAW_GRANT' }),
  })
  const result = await harness.service.getDashboard()
  assert.deepEqual(result, {
    connected: false,
    needsReconnect: true,
    error: '学生门户登录已过期，请重新连接',
  })
  assert.equal(harness.tokenCalls().length, 1)
  assert.equal(harness.apiCalls().length, 3)
  assert.equal(harness.store.record(), null)
  assert.equal(harness.store.calls.delete, 1)
  assert.equal(JSON.stringify(result).includes('RAW_'), false)
})

test('a transient refresh failure becomes a static 503 and keeps the stored credential', async () => {
  const original = oauthRecord({ expiresAt: BASE - 1000 })
  const harness = makeHarness({
    credential: original,
    api: apiFrom(),
    token: new Error('RAW_NETWORK_REFRESH_SECRET'),
    nowValue: BASE,
  })
  await assert.rejects(harness.service.getDashboard(), (error) => {
    assert.ok(error instanceof HttpError)
    assert.equal(error.status, 503)
    assert.equal(error.message, '暂时无法刷新学生门户登录，请稍后重试')
    assert.equal(error.message.includes('RAW_'), false)
    return true
  })
  assert.deepEqual(harness.store.record(), original)
  assert.equal(harness.tokenCalls().length, 1)
  assert.equal(harness.apiCalls().length, 0)
  assert.equal(harness.store.calls.delete, 0)
})

test('disconnect deletes credentials, clears pending flows and invalidates the dashboard cache', async () => {
  const harness = makeHarness({
    credential: oauthRecord(),
    api: apiFrom(),
    device: DEVICE_START,
    nowValue: BASE,
  })
  const first = await harness.service.getDashboard()
  assert.equal(first.connected, true)
  assert.equal(harness.apiCalls().length, 6)
  const started = await harness.service.connectStart()
  assert.equal(typeof started.flowId, 'string')
  assert.deepEqual(await harness.service.getStatus(), { connected: true, pendingFlows: 1 })
  assert.deepEqual(await harness.service.disconnect(), { connected: false })
  assert.equal(harness.store.record(), null)
  assert.equal(harness.store.calls.delete, 1)
  assert.deepEqual(await harness.service.getStatus(), { connected: false, pendingFlows: 0 })
  assert.deepEqual(await harness.service.connectPoll(started.flowId), { status: 'expired' })
  assert.equal(harness.tokenCalls().length, 0)
  assert.deepEqual(await harness.service.getDashboard(), { connected: false })
  assert.equal(harness.apiCalls().length, 6)
  assert.equal(harness.calls.length, 7)
})
