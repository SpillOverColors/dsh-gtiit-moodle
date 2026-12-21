import { randomUUID as generateUUID } from 'node:crypto'
import { HttpError } from './core.js'
import {
  PORTAL_API_BASE,
  PORTAL_CREDENTIAL_KEY,
  PortalDataError,
  normalizeAttendance,
  normalizeEnrollments,
  normalizePortalProfile,
  selectCurrentTerm,
} from './portal.js'

const PORTAL_WEB_ORIGIN = 'https://students.gtiit.edu.cn'
const REQUEST_TIMEOUT_MS = 15_000
const DASHBOARD_TTL_MS = 5 * 60_000
const MAX_ATTENDANCE_WEEKS = 30
const ATTENDANCE_CONCURRENCY = 3
const MAX_RESPONSE_CHARS = 4 * 1024 * 1024
const MAX_TOKEN_CHARS = 32_768
const DAY_MS = 86_400_000

export const PORTAL_SESSION_MESSAGES = Object.freeze({
  profile: '暂时无法获取成绩概况',
  enrollments: '暂时无法获取课程列表',
  term: '暂时无法获取学期信息',
  attendance: '暂时无法获取考勤信息',
  attendancePartial: '部分考勤数据暂时无法获取',
  expired: '学生门户登录已过期，请在 DSH 内置浏览器重新打开并登录学生门户',
  invalidSession: '学生门户登录信息无效，请在 DSH 内置浏览器重新登录后再试',
  serviceUnavailable: '学生门户暂时无法连接，请稍后重试',
  disconnected: '尚未读取到 DSH 浏览器中的学生门户登录态',
})

class PortalTransportError extends Error {}
class PortalAuthError extends Error {}
class PortalHttpError extends Error {
  constructor(status) {
    super('portal http error')
    this.name = 'PortalHttpError'
    this.status = status
  }
}

function isPlainObject(value) {
  return value !== null && typeof value === 'object' && !Array.isArray(value)
}

function findLoose(object, key) {
  if (!isPlainObject(object)) return undefined
  const wanted = key.toLowerCase()
  const found = Object.keys(object).find((candidate) => candidate.toLowerCase() === wanted)
  return found === undefined ? undefined : object[found]
}

function isoDay(ms) {
  return new Date(ms).toISOString().slice(0, 10)
}

function portalDateMs(value) {
  if (typeof value !== 'string') return null
  const match = /^(\d{4})-(\d{2})-(\d{2})(?:[T\s].*)?$/.exec(value.trim())
  if (!match) return null
  const year = Number(match[1])
  const month = Number(match[2])
  const day = Number(match[3])
  const ms = Date.UTC(year, month - 1, day)
  const date = new Date(ms)
  if (date.getUTCFullYear() !== year || date.getUTCMonth() !== month - 1 || date.getUTCDate() !== day) return null
  return ms
}

/**
 * The live portal returns `{ firstWeek, lastWeek }` (Sunday timestamps), while
 * `week` on the weekly-report endpoint is a YYYY-MM-DD Sunday date. Expand the
 * closed range into those dates. Unknown shapes safely yield an empty list.
 */
export function extractAttendanceWeekDates(input) {
  let root = input
  for (let depth = 0; depth < 4; depth++) {
    if (!isPlainObject(root)) break
    const hasBoundary = findLoose(root, 'firstWeek') !== undefined || findLoose(root, 'lastWeek') !== undefined
    if (hasBoundary || !isPlainObject(root.data)) break
    root = root.data
  }
  if (!isPlainObject(root)) return []
  const first = portalDateMs(findLoose(root, 'firstWeek') ?? findLoose(root, 'firstweek'))
  const last = portalDateMs(findLoose(root, 'lastWeek') ?? findLoose(root, 'lastweek'))
  if (first === null || last === null || first > last || last - first > 53 * 7 * DAY_MS) return []
  if (new Date(first).getUTCDay() !== 0 || new Date(last).getUTCDay() !== 0) return []
  const dates = []
  for (let cursor = first; cursor <= last; cursor += 7 * DAY_MS) dates.push(isoDay(cursor))
  return dates
}

function shanghaiDayMs(nowMs) {
  const parts = new Intl.DateTimeFormat('en-US', {
    timeZone: 'Asia/Shanghai',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).formatToParts(new Date(nowMs))
  const value = (type) => Number(parts.find((part) => part.type === type).value)
  return Date.UTC(value('year'), value('month') - 1, value('day'))
}

/** Select the Sunday (Asia/Shanghai) containing `nowMs`, clamped to the semester range. */
export function currentAttendanceWeek(dates, nowMs = Date.now()) {
  if (!Array.isArray(dates) || dates.length === 0) return null
  const day = shanghaiDayMs(nowMs)
  const sunday = day - new Date(day).getUTCDay() * DAY_MS
  const wanted = isoDay(sunday)
  if (wanted <= dates[0]) return dates[0]
  if (wanted >= dates[dates.length - 1]) return dates[dates.length - 1]
  let selected = dates[0]
  for (const date of dates) {
    if (date <= wanted) selected = date
    else break
  }
  return selected
}

/**
 * Keep only weeks that have already started in Asia/Shanghai. The portal can
 * report the whole semester, including scheduled classes for future weeks;
 * those must not count as absences before they have taken place.
 */
export function elapsedAttendanceWeekDates(dates, nowMs = Date.now()) {
  if (!Array.isArray(dates)) return []
  const today = isoDay(shanghaiDayMs(nowMs))
  return dates.filter((date) => typeof date === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(date) && date <= today)
}

function decodeJwtPayload(token) {
  const parts = token.split('.')
  if (parts.length !== 3 || parts.some((part) => !/^[A-Za-z0-9_-]+$/.test(part))) return null
  try {
    const payload = JSON.parse(Buffer.from(parts[1], 'base64url').toString('utf8'))
    return isPlainObject(payload) ? payload : null
  } catch {
    return null
  }
}

/** Validate an imported access token without returning or logging its contents. */
export function validatePortalSession(input, nowMs = Date.now()) {
  if (!isPlainObject(input) || typeof input.accessToken !== 'string') {
    throw new HttpError(400, PORTAL_SESSION_MESSAGES.invalidSession)
  }
  const accessToken = input.accessToken.trim()
  if (accessToken.length < 64 || accessToken.length > MAX_TOKEN_CHARS) {
    throw new HttpError(400, PORTAL_SESSION_MESSAGES.invalidSession)
  }
  const payload = decodeJwtPayload(accessToken)
  const tokenExpiry = payload && typeof payload.exp === 'number' && Number.isFinite(payload.exp)
    ? payload.exp * 1000
    : null
  const suppliedExpiry = typeof input.expiresAt === 'number' && Number.isFinite(input.expiresAt) && input.expiresAt > 0
    ? input.expiresAt
    : null
  let expiresAt = tokenExpiry !== null ? tokenExpiry : suppliedExpiry
  if (tokenExpiry !== null && suppliedExpiry !== null) expiresAt = Math.min(tokenExpiry, suppliedExpiry)
  if (expiresAt === null || !(expiresAt > nowMs + 5_000)) {
    throw new HttpError(401, PORTAL_SESSION_MESSAGES.expired)
  }
  return { accessToken, expiresAt }
}

export const PORTAL_SNAPSHOT_VERSION = 1
const MAX_SNAPSHOT_ROWS = 2_000

function snapshotText(value, maxLength) {
  if (value === null || value === undefined) return null
  if (typeof value !== 'string') return undefined
  return value.trim().slice(0, maxLength) || null
}

function snapshotNumber(value) {
  if (value === null || value === undefined) return null
  return typeof value === 'number' && Number.isFinite(value) ? value : undefined
}

function snapshotCount(value) {
  if (value === null || value === undefined) return null
  return typeof value === 'number' && Number.isSafeInteger(value) && value >= 0 ? value : undefined
}

function snapshotRate(value) {
  if (value === null || value === undefined) return null
  return typeof value === 'number' && Number.isFinite(value) && value >= 0 && value <= 100 ? value : undefined
}

/**
 * Keep only the display data needed by the cached overview. This is also the
 * validation gate for data read from disk: raw portal responses, identity
 * numbers, credentials, cookies, and tokens are never part of a snapshot.
 */
export function cleanPortalSnapshot(input) {
  if (!isPlainObject(input) || input.version !== PORTAL_SNAPSHOT_VERSION) return null
  if (typeof input.fetchedAt !== 'string') return null
  const fetchedMs = Date.parse(input.fetchedAt)
  if (!Number.isFinite(fetchedMs)) return null

  let profile = null
  if (input.profile !== null && input.profile !== undefined) {
    if (!isPlainObject(input.profile)) return null
    const fields = {
      displayName: snapshotText(input.profile.displayName, 200),
      gpa: snapshotNumber(input.profile.gpa),
      rank: snapshotNumber(input.profile.rank),
      successRate: snapshotNumber(input.profile.successRate),
      percentageRank: snapshotNumber(input.profile.percentageRank),
      accumulatedCreditPoints: snapshotNumber(input.profile.accumulatedCreditPoints),
    }
    if (Object.values(fields).includes(undefined)) return null
    profile = fields
  }

  let enrollments = []
  if (input.enrollments !== null && input.enrollments !== undefined) {
    if (!Array.isArray(input.enrollments) || input.enrollments.length > MAX_SNAPSHOT_ROWS) return null
    for (const row of input.enrollments) {
      if (!isPlainObject(row)) return null
      const entry = {
        courseCode: snapshotText(row.courseCode, 160),
        courseName: snapshotText(row.courseName, 300),
        credits: snapshotNumber(row.credits),
        semesterTechnion: snapshotText(row.semesterTechnion, 120),
        semesterName: snapshotText(row.semesterName, 200),
        isCurrent: row.isCurrent === true,
      }
      if (Object.values(entry).includes(undefined)) return null
      enrollments.push(entry)
    }
  }

  let term = null
  if (input.term !== null && input.term !== undefined) {
    if (!isPlainObject(input.term)) return null
    const code = snapshotText(input.term.code, 120)
    const name = snapshotText(input.term.name, 200)
    if (code === undefined || name === undefined) return null
    term = code === null && name === null ? null : { code, name }
  }

  let attendance = null
  if (input.attendance !== null && input.attendance !== undefined) {
    const source = input.attendance
    if (!isPlainObject(source) || !Array.isArray(source.courses) || source.courses.length > MAX_SNAPSHOT_ROWS) return null
    if (source.partial === true) return null
    const rate = snapshotRate(source.rate)
    const actual = snapshotCount(source.actual)
    const required = snapshotCount(source.required)
    const absences = snapshotCount(source.absences)
    const weeksRead = snapshotCount(source.weeksRead)
    const weeksExpected = snapshotCount(source.weeksExpected)
    if ([rate, actual, required, absences, weeksRead, weeksExpected].includes(undefined)) return null
    const courses = []
    for (const row of source.courses) {
      if (!isPlainObject(row)) return null
      const entry = {
        courseCode: snapshotText(row.courseCode, 160),
        courseName: snapshotText(row.courseName, 300),
        actual: snapshotCount(row.actual),
        required: snapshotCount(row.required),
        absences: snapshotCount(row.absences),
        rate: snapshotRate(row.rate),
      }
      if (Object.values(entry).includes(undefined)) return null
      courses.push(entry)
    }
    attendance = { rate, actual, required, absences, courses, weeksRead, weeksExpected, partial: false }
  }

  if (profile === null && enrollments.length === 0 && attendance === null) return null
  return { version: PORTAL_SNAPSHOT_VERSION, fetchedAt: new Date(fetchedMs).toISOString(), profile, enrollments, term, attendance }
}

function snapshotFromDashboard(result) {
  return cleanPortalSnapshot({
    version: PORTAL_SNAPSHOT_VERSION,
    fetchedAt: result.fetchedAt,
    profile: result.profile,
    enrollments: result.enrollments,
    term: result.term,
    attendance: result.attendance,
  })
}

function createTimeoutSignal() {
  if (typeof AbortSignal !== 'undefined' && typeof AbortSignal.timeout === 'function') {
    return { signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS), cleanup: () => {} }
  }
  const controller = new AbortController()
  const timer = setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS)
  if (typeof timer.unref === 'function') timer.unref()
  return { signal: controller.signal, cleanup: () => clearTimeout(timer) }
}

function portalUrl(path, query = null) {
  const url = new URL(`${PORTAL_API_BASE}/${path}`)
  if (query) {
    for (const [key, value] of Object.entries(query)) {
      if (value !== undefined && value !== null) url.searchParams.set(key, String(value))
    }
  }
  return url.toString()
}

async function mapWithConcurrency(items, limit, worker) {
  const results = new Array(items.length)
  let cursor = 0
  async function runWorker() {
    for (;;) {
      const index = cursor++
      if (index >= items.length) return
      const [settled] = await Promise.allSettled([Promise.resolve().then(() => worker(items[index], index))])
      results[index] = settled
    }
  }
  await Promise.all(Array.from({ length: Math.min(limit, items.length) }, () => runWorker()))
  return results
}

/**
 * Create the browser-session-backed, read-only student-portal service.
 * The access token lives only in this instance's memory. `credentials` is
 * optional and used solely to remove a legacy record left by old versions.
 */
export function createPortalService({
  credentials,
  fetchImpl = globalThis.fetch,
  now = () => Date.now(),
  randomUUID = generateUUID,
  initialSnapshot = null,
  onSnapshotSaved = null,
  onSnapshotCleared = null,
} = {}) {
  if (typeof fetchImpl !== 'function') throw new Error('fetchImpl must be a function')
  if (typeof now !== 'function') throw new Error('now must be a function')
  if (typeof randomUUID !== 'function') throw new Error('randomUUID must be a function')

  let session = null
  let cache = null
  let inflight = null
  let generation = 0
  let snapshot = cleanPortalSnapshot(initialSnapshot)
  let snapshotGeneration = 0
  const offlineView = (extra = {}) => ({ connected: false, stale: snapshot !== null, data: snapshot, ...extra })
  const liveView = (data) => ({ connected: true, stale: false, data })

  async function rememberSnapshot(result, startedAt) {
    const next = snapshotFromDashboard(result)
    if (!next || startedAt !== snapshotGeneration) return
    snapshot = next
    if (typeof onSnapshotSaved !== 'function') return
    try {
      await onSnapshotSaved(snapshot)
    } catch {
      // The live overview still works if local cache persistence fails.
    }
  }

  async function removeLegacyCredential() {
    if (!credentials || typeof credentials.deleteRecord !== 'function') return
    try {
      await credentials.deleteRecord(PORTAL_CREDENTIAL_KEY)
    } catch {
      // A leftover legacy record is not an access token for this in-memory flow.
    }
  }

  async function requestJson(url, accessToken) {
    const { signal, cleanup } = createTimeoutSignal()
    let response
    try {
      try {
        response = await fetchImpl(url, {
          method: 'GET',
          signal,
          headers: {
            Authorization: `Bearer ${accessToken}`,
            Accept: 'application/json',
            'Correlation-ID': String(randomUUID()),
            Origin: PORTAL_WEB_ORIGIN,
            Referer: PORTAL_WEB_ORIGIN + '/',
          },
        })
      } catch {
        throw new PortalTransportError()
      }
      const status = typeof response?.status === 'number' ? response.status : 0
      if (status === 401) throw new PortalAuthError()
      if (status < 200 || status >= 300) throw new PortalHttpError(status)
      let text
      try {
        if (typeof response?.text === 'function') text = await response.text()
        else if (typeof response?.json === 'function') return await response.json()
        else throw new PortalDataError()
      } catch (error) {
        if (error instanceof PortalDataError) throw error
        throw new PortalDataError()
      }
      if (typeof text !== 'string' || text.length > MAX_RESPONSE_CHARS) throw new PortalDataError()
      try {
        return JSON.parse(text.replace(/^\uFEFF/, ''))
      } catch {
        throw new PortalDataError()
      }
    } finally {
      cleanup()
    }
  }

  async function apiGet(auth, path, query = null) {
    return requestJson(portalUrl(path, query), auth.accessToken)
  }

  async function buildDashboard(auth, runGeneration) {
    const settled = await Promise.allSettled([
      apiGet(auth, 'profile').then(normalizePortalProfile),
      apiGet(auth, 'enrollments').then(normalizeEnrollments),
      apiGet(auth, 'currentsemester'),
    ])
    for (const result of settled) {
      if (result.status === 'rejected' && result.reason instanceof PortalAuthError) throw result.reason
    }
    if (settled.every((result) => result.status === 'rejected')) {
      const failure = settled[0].reason
      if (failure instanceof HttpError) throw failure
      throw new PortalTransportError()
    }

    let profile = null
    let profileError
    if (settled[0].status === 'fulfilled') profile = settled[0].value
    else profileError = PORTAL_SESSION_MESSAGES.profile

    let enrollments = []
    let enrollmentsError
    if (settled[1].status === 'fulfilled') enrollments = settled[1].value
    else enrollmentsError = PORTAL_SESSION_MESSAGES.enrollments

    let term = null
    let termError
    if (settled[2].status === 'rejected') {
      termError = PORTAL_SESSION_MESSAGES.term
    } else {
      try {
        term = selectCurrentTerm(settled[2].value, enrollments)
      } catch {
        termError = PORTAL_SESSION_MESSAGES.term
      }
    }
    if (!term) {
      try {
        term = selectCurrentTerm(null, enrollments)
      } catch {
        term = null
      }
    }

    let attendance = null
    let attendanceError
    if (term && term.code !== null) {
      try {
        const weeksValue = await apiGet(auth, 'attendance/weeks', { semesterTechnion: term.code })
        const dates = elapsedAttendanceWeekDates(
          extractAttendanceWeekDates(weeksValue).slice(0, MAX_ATTENDANCE_WEEKS),
          now(),
        )
        if (dates.length === 0) {
          attendance = normalizeAttendance([], { weeksRead: 0, weeksExpected: 0 })
        } else {
          const reportResults = await mapWithConcurrency(dates, ATTENDANCE_CONCURRENCY, (week) => (
            apiGet(auth, 'attendance/weeklyreport', { semesterTechnion: term.code, week })
          ))
          for (const result of reportResults) {
            if (result.status === 'rejected' && result.reason instanceof PortalAuthError) throw result.reason
          }
          const reports = []
          for (const result of reportResults) {
            if (result.status !== 'fulfilled') continue
            try {
              normalizeAttendance([result.value], { weeksRead: 1, weeksExpected: 1 })
              reports.push(result.value)
            } catch {
              // One malformed week is omitted and reported as partial below.
            }
          }
          if (reports.length === 0) throw new PortalDataError()
          attendance = normalizeAttendance(reports, {
            weeksRead: reports.length,
            weeksExpected: dates.length,
          })
          if (reports.length < dates.length) attendanceError = PORTAL_SESSION_MESSAGES.attendancePartial
        }
      } catch (error) {
        if (error instanceof PortalAuthError) throw error
        attendance = null
        attendanceError = PORTAL_SESSION_MESSAGES.attendance
      }
    } else if (term && term.code === null) {
      attendanceError = PORTAL_SESSION_MESSAGES.attendance
    }

    if (runGeneration !== generation) return offlineView()
    const partial = Boolean(profileError || enrollmentsError || termError || attendanceError || attendance?.partial)
    const result = {
      connected: true,
      fetchedAt: new Date(now()).toISOString(),
      profile,
      enrollments,
      term,
      attendance,
      partial,
    }
    if (profileError) result.profileError = profileError
    if (enrollmentsError) result.enrollmentsError = enrollmentsError
    if (termError) result.termError = termError
    if (attendanceError) result.attendanceError = attendanceError
    return result
  }

  function clearForGeneration(runGeneration) {
    if (runGeneration !== generation) return
    session = null
    cache = null
  }

  async function executeDashboard(auth, runGeneration) {
    try {
      return await buildDashboard(auth, runGeneration)
    } catch (error) {
      if (error instanceof PortalAuthError) {
        clearForGeneration(runGeneration)
        return offlineView({ needsReconnect: true, error: PORTAL_SESSION_MESSAGES.expired })
      }
      if (error instanceof HttpError) throw error
      throw new HttpError(502, PORTAL_SESSION_MESSAGES.serviceUnavailable)
    }
  }

  async function getDashboard({ force = false } = {}) {
    if (inflight) return inflight
    if (!session) return offlineView()
    if (session.expiresAt <= now()) {
      session = null
      cache = null
      return offlineView({ needsReconnect: true, error: PORTAL_SESSION_MESSAGES.expired })
    }
    if (!force && cache && now() < cache.expiresAt) return cache.value
    const runGeneration = generation
    const runSnapshotGeneration = snapshotGeneration
    const auth = session
    const task = executeDashboard(auth, runGeneration).then(async (result) => {
      if (runGeneration !== generation) return offlineView()
      if (!result || !result.connected) {
        cache = null
        return result
      }
      const response = liveView(result)
      cache = { expiresAt: now() + DASHBOARD_TTL_MS, value: response }
      if (!result.partial && runSnapshotGeneration === snapshotGeneration) {
        await rememberSnapshot(result, runSnapshotGeneration)
      }
      return response
    }).finally(() => {
      if (inflight === task) inflight = null
    })
    inflight = task
    return task
  }

  async function createSession(input) {
    const next = validatePortalSession(input, now())
    generation += 1
    session = next
    cache = null
    inflight = null
    await removeLegacyCredential()
    return getDashboard({ force: true })
  }

  async function disconnect() {
    generation += 1
    session = null
    cache = null
    inflight = null
    await removeLegacyCredential()
    return offlineView()
  }

  async function clearSnapshot() {
    snapshotGeneration += 1
    snapshot = null
    if (typeof onSnapshotCleared === 'function') {
      try {
        await onSnapshotCleared()
      } catch {
        // Clearing the in-memory view still takes effect if disk cleanup fails.
      }
    }
    return getDashboard()
  }

  function resetForTests() {
    generation += 1
    snapshotGeneration += 1
    session = null
    cache = null
    inflight = null
    snapshot = null
  }

  async function getStatus() {
    const connected = Boolean(session && session.expiresAt > now())
    return { connected }
  }

  return { createSession, getDashboard, disconnect, clearSnapshot, resetForTests, getStatus }
}
