import { randomUUID as generateUUID } from 'node:crypto'
import { HttpError } from './core.js'

export const PORTAL_CREDENTIAL_KEY = 'dsh-gtiit/students-portal'
export const PORTAL_CLIENT_ID = 'ef3d4313-1876-4ee9-a215-1174b71cea0b'
export const PORTAL_TENANT_ID = '28f285d8-5c78-4d60-9c7f-993071841cbd'
export const PORTAL_SCOPE = 'api://83480fcf-9411-4da2-83a2-a201a9fae0e0/consume-slcm-api-scope offline_access openid profile'
export const PORTAL_API_BASE = 'https://slcm-rp.gtiit.edu.cn/UGDBrestApi/api/Students'

const AUTHORITY = `https://login.microsoftonline.com/${PORTAL_TENANT_ID}/oauth2/v2.0`
const DEVICE_CODE_URL = `${AUTHORITY}/devicecode`
const TOKEN_URL = `${AUTHORITY}/token`
const VERIFICATION_HOSTS = new Set([
  'login.microsoftonline.com',
  'login.microsoft.com',
  'microsoft.com',
  'www.microsoft.com',
])

const REQUEST_TIMEOUT_MS = 15_000
const REFRESH_BEFORE_MS = 60_000
const DASHBOARD_TTL_MS = 5 * 60_000
const MAX_PENDING_FLOWS = 10
const MAX_ATTENDANCE_WEEKS = 30
const ATTENDANCE_CONCURRENCY = 3
const MAX_RESPONSE_CHARS = 4 * 1024 * 1024
const UNNAMED_COURSE = '未命名课程'

const MESSAGES = Object.freeze({
  profile: '暂时无法获取成绩概况',
  enrollments: '暂时无法获取课程列表',
  term: '暂时无法获取学期信息',
  attendance: '暂时无法获取考勤信息',
  attendancePartial: '部分考勤数据暂时无法获取',
  expired: '学生门户登录已过期，请重新连接',
  refreshUnavailable: '暂时无法刷新学生门户登录，请稍后重试',
  network: '网络异常，请稍后重试',
  loginUnavailable: '学生门户登录服务暂时不可用，请稍后重试',
  loginInvalid: '学生门户登录服务返回了无效响应，请稍后重试',
  saveFailed: '无法保存学生门户登录信息，请稍后重试',
  serviceUnavailable: '学生门户暂时无法连接，请稍后重试',
})

export class PortalDataError extends Error {
  constructor(message = '学生门户返回的数据格式异常') {
    super(message)
    this.name = 'PortalDataError'
  }
}

class PortalTransportError extends Error {}
class PortalRefreshError extends Error {}
class PortalAuthError extends Error {}
class PortalHttpError extends Error {
  constructor(status, code = '') {
    super('portal http error')
    this.name = 'PortalHttpError'
    this.status = status
    this.code = code
  }
}

function isPlainObject(value) {
  return value !== null && typeof value === 'object' && !Array.isArray(value)
}

function findLooseEntry(object, key) {
  if (!isPlainObject(object)) return [false, undefined]
  if (Object.hasOwn(object, key)) return [true, object[key]]
  const lower = key.toLowerCase()
  for (const candidate of Object.keys(object)) {
    if (candidate.toLowerCase() === lower) return [true, object[candidate]]
  }
  return [false, undefined]
}

function findAnyEntry(object, keys) {
  for (const key of keys) {
    const entry = findLooseEntry(object, key)
    if (entry[0]) return entry
  }
  return [false, undefined]
}

function pickLoose(object, keys) {
  return findAnyEntry(object, keys)[1]
}

function numericOrNull(value, { allowPercent = false } = {}) {
  if (typeof value === 'number') return Number.isFinite(value) ? value : null
  if (typeof value !== 'string') return null
  let text = value.trim()
  if (text === '') return null
  if (allowPercent && text.endsWith('%')) text = text.slice(0, -1).trim()
  if (!/^[+-]?(?:\d+\.?\d*|\.\d+)(?:[eE][+-]?\d+)?$/.test(text)) return null
  const number = Number(text)
  return Number.isFinite(number) ? number : null
}

function tokenString(value, maxLength = 32_768) {
  if (typeof value !== 'string') return null
  const text = value.trim()
  return text !== '' && text.length <= maxLength ? text : null
}

function stringOrNull(value, maxLength = 240) {
  if (typeof value !== 'string') return null
  const text = value.trim()
  if (text === '') return null
  return text.length > maxLength ? text.slice(0, maxLength) : text
}

function identifierOrNull(value, maxLength = 160) {
  if (typeof value === 'number' && Number.isFinite(value)) value = String(value)
  if (typeof value !== 'string') return null
  const text = value.trim()
  if (text === '') return null
  return text.length > maxLength ? text.slice(0, maxLength) : text
}

function scalarOrNull(value) {
  if (typeof value === 'number') return Number.isFinite(value) ? value : null
  return stringOrNull(value, 240)
}

function booleanish(value) {
  if (typeof value === 'boolean') return value
  if (typeof value === 'number') return value === 1
  if (typeof value === 'string') {
    const text = value.trim().toLowerCase()
    return text === 'true' || text === '1' || text === 'yes'
  }
  return false
}

function isApiErrorEnvelope(object) {
  if (!isPlainObject(object)) return false
  if (object.success === false || object.isSuccess === false || object.ok === false || object.isOk === false) return true
  if (object.error === true || object.isError === true || object.hasError === true) return true
  if (Object.hasOwn(object, 'error')) {
    const error = object.error
    if (typeof error === 'string' && error.trim() !== '') return true
    if (Array.isArray(error) && error.length > 0) return true
    if (isPlainObject(error) && Object.keys(error).length > 0) return true
  }
  if (typeof object.errorMessage === 'string' && object.errorMessage.trim() !== ''
    && object.success !== true && object.isSuccess !== true) return true
  const status = numericOrNull(object.statusCode) ?? (typeof object.status === 'number' ? object.status : null)
  if (status !== null && status >= 400) return true
  if (typeof object.status === 'string' && /^(?:error|failed|fail)$/i.test(object.status.trim())) return true
  const errorCode = numericOrNull(object.errorCode)
  if (errorCode !== null && errorCode !== 0 && object.success !== true && object.isSuccess !== true && object.ok !== true) return true
  return false
}

function throwIfApiError(object) {
  if (isApiErrorEnvelope(object)) throw new PortalDataError()
}

/** Peel nested `{data: ...}` success envelopes. Error envelopes reject with a static message. */
function unwrapData(input) {
  let value = input
  for (let depth = 0; depth < 8; depth++) {
    if (!isPlainObject(value)) break
    throwIfApiError(value)
    if (!Object.hasOwn(value, 'data')) break
    value = value.data
  }
  return value
}

const PROFILE_ALIASES = {
  gpa: ['gpa', 'gradePointAverage', 'avgGpa'],
  rank: ['rank', 'ranking', 'classRank', 'rankNumber'],
  successRate: ['successRate', 'successPercentage', 'successPercent'],
  percentageRank: ['percentageRank', 'percentileRank', 'percentageRanking', 'percentRank'],
  accumulatedCreditPoints: ['accumulatedCreditPoints', 'accumulatedCredits', 'accumulatedCredit', 'totalCreditPoints', 'creditPoints'],
  rankAt: ['rankAt', 'rankedAt', 'rankDate', 'rankingDate', 'rankTimeStamp'],
  firstName: ['firstName', 'givenName', 'firstname'],
  lastName: ['lastName', 'familyName', 'surname', 'lastname'],
  displayName: ['displayName', 'fullName', 'studentName', 'preferredName', 'pinyinName', 'chineseName', 'name'],
  studentCode: ['studentCode', 'studentNumber', 'studentNo'],
  programName: ['programName', 'programTitle', 'studyProgram', 'program', 'facultyName', 'departmentName'],
  semesterName: ['semesterName', 'currentSemesterName', 'semester'],
}
const PROFILE_KEYS = Object.values(PROFILE_ALIASES).flat()

function pickProfileRecord(input) {
  let value = input
  for (let depth = 0; depth < 8; depth++) {
    if (isPlainObject(value)) {
      throwIfApiError(value)
      if (Object.hasOwn(value, 'data')) {
        value = value.data
        continue
      }
      if (PROFILE_KEYS.some((key) => findLooseEntry(value, key)[0])) return value
      let moved = false
      for (const key of ['profile', 'studentProfile', 'student', 'user', 'result', 'record', 'item']) {
        const [found, child] = findLooseEntry(value, key)
        if (found && (isPlainObject(child) || Array.isArray(child))) {
          value = child
          moved = true
          break
        }
      }
      if (moved) continue
      return value
    }
    if (Array.isArray(value)) {
      const next = value.find((item) => isPlainObject(item) || Array.isArray(item))
      if (next === undefined) throw new PortalDataError()
      value = next
      continue
    }
    break
  }
  throw new PortalDataError()
}

function nestedName(value, keys) {
  if (!isPlainObject(value)) return null
  return stringOrNull(pickLoose(value, keys), 240)
}

/**
 * Normalize the profile endpoint to a whitelist-only, flat object.
 * Every key is always present; unavailable values are null. A display name is
 * derived from the two name parts only when the API did not provide one.
 */
export function normalizePortalProfile(input) {
  const record = pickProfileRecord(input)
  const read = (field) => pickLoose(record, PROFILE_ALIASES[field])
  const firstName = stringOrNull(read('firstName'), 120)
  const lastName = stringOrNull(read('lastName'), 120)
  let displayName = stringOrNull(read('displayName'), 200)
  if (displayName === null) {
    const joined = [firstName, lastName].filter((part) => part !== null).join(' ').trim()
    displayName = joined === '' ? null : joined
  }
  const programRaw = read('programName')
  let programName = stringOrNull(programRaw, 240)
  if (programName === null) programName = nestedName(programRaw, ['programName', 'name', 'title'])
  const semesterRaw = read('semesterName')
  let semesterName = stringOrNull(semesterRaw, 200)
  if (semesterName === null) semesterName = nestedName(semesterRaw, ['semesterName', 'name', 'title'])

  return {
    gpa: numericOrNull(read('gpa')),
    rank: numericOrNull(read('rank')),
    successRate: numericOrNull(read('successRate'), { allowPercent: true }),
    percentageRank: numericOrNull(read('percentageRank'), { allowPercent: true }),
    accumulatedCreditPoints: numericOrNull(read('accumulatedCreditPoints')),
    rankAt: scalarOrNull(read('rankAt')),
    firstName,
    lastName,
    displayName,
    studentCode: identifierOrNull(read('studentCode'), 120),
    programName,
    semesterName,
  }
}

const ENROLLMENT_LIST_KEYS = ['enrollments', 'enrolments', 'items', 'records', 'rows', 'results', 'courses', 'list', 'data']

function extractList(input, keys) {
  let value = unwrapData(input)
  for (let depth = 0; depth < 8; depth++) {
    if (Array.isArray(value)) return value
    if (!isPlainObject(value)) break
    throwIfApiError(value)
    let moved = false
    for (const key of keys) {
      const [found, child] = findLooseEntry(value, key)
      if (!found || child === null || typeof child !== 'object') continue
      if (Array.isArray(child)) return child
      value = child
      moved = true
      break
    }
    if (!moved) break
  }
  throw new PortalDataError()
}

/**
 * Normalize an enrollment list. Rows are returned in API order with only the
 * whitelisted fields; malformed rows reject the section rather than looking
 * like a valid empty semester.
 */
export function normalizeEnrollments(input) {
  const rows = extractList(input, ENROLLMENT_LIST_KEYS)
  return rows.map((row) => {
    if (!isPlainObject(row)) throw new PortalDataError()
    throwIfApiError(row)
    const current = pickLoose(row, ['isCurrent', 'isCurrentSemester', 'isCurrentTerm', 'current'])
    return {
      courseCode: identifierOrNull(pickLoose(row, ['courseCode', 'course_code', 'subjectCode', 'courseId']), 160),
      courseName: stringOrNull(pickLoose(row, ['courseName', 'course_name', 'subjectName', 'courseTitle']), 300),
      credits: numericOrNull(pickLoose(row, ['credits', 'credit', 'courseCredits', 'creditHours', 'creditsNumber'])),
      semesterTechnion: identifierOrNull(pickLoose(row, ['semesterTechnion', 'semesterCode', 'semesterId', 'termCode']), 120),
      semesterName: stringOrNull(pickLoose(row, ['semesterName', 'semesterTitle', 'termName']), 200),
      isCurrent: current === undefined ? false : booleanish(current),
    }
  })
}

function readTermSpecific(object) {
  if (!isPlainObject(object)) return null
  const code = identifierOrNull(pickLoose(object, ['semesterTechnion', 'semesterCode', 'semesterId', 'termCode']), 120)
  const name = stringOrNull(pickLoose(object, ['semesterName', 'semesterTitle', 'termName']), 200)
  return code === null && name === null ? null : { code, name }
}

function readTermGeneric(object) {
  if (!isPlainObject(object)) return null
  const code = identifierOrNull(pickLoose(object, ['code']), 120)
  const name = stringOrNull(pickLoose(object, ['name', 'title']), 200)
  return code === null && name === null ? null : { code, name }
}

function isCurrentTermObject(object) {
  for (const key of ['isCurrent', 'current', 'isCurrentTerm', 'isSelected', 'selected', 'active', 'isActive']) {
    const [found, value] = findLooseEntry(object, key)
    if (found && booleanish(value)) return true
  }
  return false
}

function selectFlaggedTerm(list) {
  let code = null
  let name = null
  let any = false
  for (const item of list) {
    if (!isPlainObject(item)) continue
    throwIfApiError(item)
    if (!isCurrentTermObject(item)) continue
    const term = readTermSpecific(item) ?? readTermGeneric(item)
    if (!term) continue
    any = true
    if (code === null && term.code !== null) code = term.code
    if (name === null && term.name !== null) name = term.name
    if (code !== null && name !== null) break
  }
  return any && (code !== null || name !== null) ? { code, name } : null
}

function findTermValue(value, depth = 0) {
  if (depth > 8 || value === null || value === undefined) return null
  if (Array.isArray(value)) return selectFlaggedTerm(value)
  if (!isPlainObject(value)) return null
  throwIfApiError(value)

  const direct = readTermSpecific(value)
  if (direct) return direct

  for (const key of ['currentSemester', 'currentSemesterInfo', 'semester', 'current', 'term', 'currentTerm']) {
    const [found, child] = findLooseEntry(value, key)
    if (!found || child === null || typeof child !== 'object') continue
    const term = findTermValue(child, depth + 1)
    if (term) return term
  }
  for (const key of ['semesters', 'terms', 'items', 'records', 'rows', 'results', 'list']) {
    const [found, child] = findLooseEntry(value, key)
    if (!found || child === null || typeof child !== 'object') continue
    if (Array.isArray(child)) {
      const flagged = selectFlaggedTerm(child)
      if (flagged) return flagged
      if (child.length === 1) {
        const single = findTermValue(child[0], depth + 1)
        if (single) return single
      }
    } else if (isPlainObject(child)) {
      const nested = findTermValue(child, depth + 1)
      if (nested) return nested
    }
  }
  if (Object.hasOwn(value, 'data')) {
    const nested = findTermValue(value.data, depth + 1)
    if (nested) return nested
  }
  return readTermGeneric(value)
}

function fillTerm(candidate, enrollments) {
  if (!candidate) return null
  let { code, name } = candidate
  if (code !== null && name === null) {
    const match = enrollments.find((entry) => entry.semesterTechnion === code && entry.semesterName !== null)
    if (match) name = match.semesterName
  } else if (name !== null && code === null) {
    const match = enrollments.find((entry) => entry.semesterName === name && entry.semesterTechnion !== null)
    if (match) code = match.semesterTechnion
  }
  if (code === null && name === null) return null
  return { code, name }
}

/**
 * Select the current `{code, name}` term from a current-semester response,
 * falling back to rows flagged `isCurrent` in enrollments. A `code` is the
 * `semesterTechnion` value used for attendance queries; it can be null when
 * the API supplied only a display name.
 */
export function selectCurrentTerm(currentSemesterInput, enrollments) {
  const list = enrollments === null || enrollments === undefined ? [] : normalizeEnrollments(enrollments)
  let candidate = null
  if (currentSemesterInput !== null && currentSemesterInput !== undefined) {
    const value = unwrapData(currentSemesterInput)
    if (value !== null && value !== undefined && !isPlainObject(value) && !Array.isArray(value)) throw new PortalDataError()
    candidate = findTermValue(value)
  }
  const filled = fillTerm(candidate, list)
  if (filled) return filled
  const current = list.find((entry) => entry.isCurrent && (entry.semesterTechnion !== null || entry.semesterName !== null))
  if (!current) return null
  return fillTerm({ code: current.semesterTechnion, name: current.semesterName }, list)
}

function rateFor(actual, required) {
  if (!(required > 0)) return null
  const ratio = Math.min(1, Math.max(0, actual / required))
  return Math.min(100, Math.max(0, Math.round(ratio * 1000) / 10))
}

function countOrNull(value) {
  const number = numericOrNull(value)
  return number !== null && number >= 0 ? number : null
}

function readAttendancePair(node) {
  const actualEntry = findAnyEntry(node, ['actualAttendances', 'actualAttendance'])
  const requiredEntry = findAnyEntry(node, ['requiredAttendances', 'requiredAttendance'])
  if (!actualEntry[0] || !requiredEntry[0]) return { hasKeys: false, actual: null, required: null }
  return {
    hasKeys: true,
    actual: countOrNull(actualEntry[1]),
    required: countOrNull(requiredEntry[1]),
  }
}

function courseFromObject(object, inherited = { code: null, name: null }) {
  const directCode = identifierOrNull(pickLoose(object, ['courseCode', 'course_code', 'subjectCode', 'courseId', 'subjectId']), 160)
  const directName = stringOrNull(pickLoose(object, ['courseName', 'course_name', 'subjectName', 'courseTitle']), 300)
  let nestedCode = null
  let nestedName = null
  for (const key of ['course', 'subject']) {
    const [found, nested] = findLooseEntry(object, key)
    if (!found || !isPlainObject(nested)) continue
    nestedCode ??= identifierOrNull(pickLoose(nested, ['code', 'courseCode', 'id']), 160)
    nestedName ??= stringOrNull(pickLoose(nested, ['name', 'courseName', 'title']), 300)
  }
  return {
    code: directCode ?? nestedCode ?? inherited.code ?? null,
    name: directName ?? nestedName ?? inherited.name ?? null,
  }
}

function collectAttendanceRows(root) {
  const rows = []
  const seen = new WeakSet()
  const context = { code: null, name: null }

  function visit(node, inherited, depth, output) {
    if (node === null || typeof node !== 'object' || depth > 60 || seen.has(node)) return
    seen.add(node)
    if (Array.isArray(node)) {
      for (const item of node) visit(item, inherited, depth + 1, output)
      return
    }
    if (!isPlainObject(node)) return

    const pair = readAttendancePair(node)
    if (pair.hasKeys) {
      const ownContext = courseFromObject(node, inherited)
      const nested = []
      for (const value of Object.values(node)) {
        if (value !== null && typeof value === 'object') visit(value, ownContext, depth + 1, nested)
      }
      // A parent carrying both totals and child rows is treated as a summary;
      // only its leaf rows are counted.
      if (nested.length > 0) {
        output.push(...nested)
        return
      }
      if (pair.actual === null || pair.required === null || pair.required <= 0) return
      if (pair.required > 0) {
        output.push({
          courseCode: ownContext.code,
          courseName: ownContext.name,
          actual: pair.actual,
          required: pair.required,
        })
      }
      return
    }

    throwIfApiError(node)
    const nextContext = courseFromObject(node, inherited)
    for (const value of Object.values(node)) {
      if (value !== null && typeof value === 'object') visit(value, nextContext, depth + 1, output)
    }
  }

  if (root !== null && root !== undefined && typeof root === 'object') {
    visit(root, context, 0, rows)
  }
  return rows
}

function inferWeeksRead(root) {
  if (root === null || root === undefined || typeof root !== 'object') return 0
  if (Array.isArray(root)) {
    if (root.length === 0) return 0
    const hasDirectRows = root.some((item) => isPlainObject(item) && readAttendancePair(item).hasKeys)
    if (hasDirectRows) return 1
    return root.filter((item) => item !== null && typeof item === 'object').length
  }
  return 1
}

function optionInteger(value) {
  return typeof value === 'number' && Number.isInteger(value) && value >= 0 ? value : null
}

/**
 * Aggregate weekly attendance into a weighted percentage across all leaf rows.
 * The recursive scan accepts `{data: ...}` wrappers, nested per-course arrays,
 * and flat rows. Rows with requiredAttendances <= 0 are ignored; duplicate
 * object references are counted once. Options `{weeksRead, weeksExpected,
 * partial}` let the service describe partial week loading; without them the
 * number of report containers in the input is used as both counts.
 */
export function normalizeAttendance(reports, options = {}) {
  if (reports !== null && reports !== undefined && typeof reports !== 'object') throw new PortalDataError()
  const root = reports === null || reports === undefined ? null : unwrapData(reports)
  const rows = collectAttendanceRows(root)

  const groups = new Map()
  let totalActual = 0
  let totalRequired = 0
  let totalAbsences = 0
  for (const row of rows) {
    const code = row.courseCode
    const name = row.courseName ?? UNNAMED_COURSE
    const key = code !== null ? `code:${code}` : `name:${name}`
    let group = groups.get(key)
    if (!group) {
      group = { courseCode: code, courseName: name, actual: 0, required: 0, absences: 0 }
      groups.set(key, group)
    } else if (group.courseName === UNNAMED_COURSE && name !== UNNAMED_COURSE) {
      group.courseName = name
    }
    const absent = Math.max(0, row.required - row.actual)
    group.actual += row.actual
    group.required += row.required
    group.absences += absent
    totalActual += row.actual
    totalRequired += row.required
    totalAbsences += absent
  }

  const courses = Array.from(groups.values(), (group) => ({
    ...group,
    rate: rateFor(group.actual, group.required),
  }))
  const inferred = inferWeeksRead(root)
  const weeksRead = optionInteger(options?.weeksRead) ?? inferred
  const weeksExpected = optionInteger(options?.weeksExpected) ?? weeksRead
  const partial = typeof options?.partial === 'boolean' ? options.partial : weeksRead < weeksExpected

  return {
    rate: rateFor(totalActual, totalRequired),
    actual: totalActual,
    required: totalRequired,
    absences: totalAbsences,
    courses,
    weeksRead,
    weeksExpected,
    partial,
  }
}

function weekNumber(value) {
  if (typeof value === 'number') return Number.isInteger(value) && value > 0 && Number.isSafeInteger(value) ? value : null
  if (typeof value === 'string' && /^\d+$/.test(value.trim())) {
    const number = Number(value.trim())
    return Number.isSafeInteger(number) && number > 0 ? number : null
  }
  return null
}

const WEEK_CONTAINER_KEYS = ['weeks', 'attendanceWeeks', 'weekNumbers', 'weeklyReports', 'items', 'records', 'rows', 'results', 'list', 'data']
const WEEK_DIRECT_KEYS = ['week', 'weekNumber', 'weekNo', 'week_number', 'weekNum']

/**
 * Extract unique, sorted, positive week numbers from common list and wrapper
 * shapes. Missing or unrecognized list data yields an empty array.
 */
export function extractAttendanceWeeks(input) {
  const weeks = new Set()
  const add = (value) => {
    const number = weekNumber(value)
    if (number !== null) weeks.add(number)
  }
  if (input === null || input === undefined) return []
  let root
  try {
    root = unwrapData(input)
  } catch (error) {
    throw error
  }
  if (typeof root === 'number' || typeof root === 'string') {
    add(root)
    return Array.from(weeks).sort((left, right) => left - right)
  }

  const visit = (node, depth) => {
    if (node === null || node === undefined || depth > 12) return
    if (typeof node === 'number' || typeof node === 'string') {
      add(node)
      return
    }
    if (Array.isArray(node)) {
      for (const item of node) visit(item, depth + 1)
      return
    }
    if (!isPlainObject(node)) return
    throwIfApiError(node)
    let direct = false
    for (const key of WEEK_DIRECT_KEYS) {
      const [found, value] = findLooseEntry(node, key)
      if (!found) continue
      direct = true
      add(value)
    }
    if (direct) return
    for (const key of WEEK_CONTAINER_KEYS) {
      const [found, child] = findLooseEntry(node, key)
      if (found && child !== null && typeof child === 'object') visit(child, depth + 1)
    }
    const keys = Object.keys(node)
    if (keys.length > 0 && keys.every((key) => /^\d+$/.test(key))) {
      for (const key of keys) add(key)
    }
  }
  visit(root, 0)
  return Array.from(weeks).sort((left, right) => left - right)
}

/**
 * Validate a device-login verification URL and return its canonical form, or
 * null. Only HTTPS on Microsoft-owned login hosts is accepted; embedded
 * credentials and non-default ports are rejected.
 */
export function safeVerificationUri(value) {
  if (typeof value !== 'string') return null
  const raw = value.trim()
  if (raw === '' || raw.length > 2048) return null
  let url
  try {
    url = new URL(raw)
  } catch {
    return null
  }
  if (url.protocol !== 'https:' || url.username !== '' || url.password !== '' || url.port !== '') return null
  const host = url.hostname.toLowerCase().replace(/\.$/, '')
  if (!VERIFICATION_HOSTS.has(host)) return null
  const normalized = url.toString()
  return normalized.length <= 2048 ? normalized : null
}

function oauthErrorCode(payload) {
  if (!isPlainObject(payload) || typeof payload.error !== 'string') return ''
  const code = payload.error.trim().toLowerCase()
  return /^[a-z0-9_]{1,64}$/.test(code) ? code : ''
}

function createTimeoutSignal() {
  if (typeof AbortSignal !== 'undefined' && typeof AbortSignal.timeout === 'function') {
    return { signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS), cleanup: () => {} }
  }
  const controller = new AbortController()
  const timer = setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS)
  if (typeof timer.unref === 'function') timer.unref()
  return {
    signal: controller.signal,
    cleanup: () => clearTimeout(timer),
  }
}

function formRequest(params) {
  return {
    method: 'POST',
    headers: {
      'Content-Type': 'application/x-www-form-urlencoded',
      'Accept': 'application/json',
    },
    body: new URLSearchParams(params).toString(),
  }
}

async function requestJson(fetchImpl, url, init = {}) {
  const { signal, cleanup } = createTimeoutSignal()
  let response
  let payload = null
  let rawText
  try {
    try {
      response = await fetchImpl(url, { ...init, signal })
    } catch {
      throw new PortalTransportError()
    }
    const ok = typeof response?.ok === 'boolean'
      ? response.ok
      : (typeof response?.status === 'number' ? response.status >= 200 && response.status < 300 : true)
    let bodyReadFailed = false
    try {
      if (typeof response?.text === 'function') rawText = await response.text()
      else if (typeof response?.json === 'function') payload = await response.json()
      else bodyReadFailed = true
    } catch (error) {
      if (error instanceof PortalDataError) throw error
      if (error && (error.name === 'AbortError' || error.name === 'TimeoutError')) throw new PortalTransportError()
      if (ok) throw new PortalDataError()
      bodyReadFailed = true
    }
    if (typeof rawText === 'string') {
      if (rawText.length > MAX_RESPONSE_CHARS) {
        if (ok) throw new PortalDataError()
        payload = null
      } else if (rawText.trim() === '') {
        payload = null
      } else {
        try {
          payload = JSON.parse(rawText)
        } catch {
          if (ok) throw new PortalDataError()
          payload = null
        }
      }
    }
    if (!ok) {
      throw new PortalHttpError(typeof response?.status === 'number' ? response.status : 0, oauthErrorCode(payload))
    }
    if (bodyReadFailed && payload === null) throw new PortalDataError()
    return payload
  } finally {
    cleanup()
  }
}

function identityFromIdToken(idToken) {
  const token = tokenString(idToken)
  if (!token) return {}
  const parts = token.split('.')
  if (parts.length < 2) return {}
  try {
    const claims = JSON.parse(Buffer.from(parts[1], 'base64url').toString('utf8'))
    if (!isPlainObject(claims)) return {}
    return {
      accountId: identifierOrNull(claims.oid ?? claims.sub, 200),
      displayName: stringOrNull(claims.name ?? claims.preferred_username, 200),
    }
  } catch {
    return {}
  }
}

function credentialFromTokenResponse(data, prior, now) {
  if (!isPlainObject(data)) throw new PortalDataError()
  const accessToken = tokenString(data.access_token)
  const expiresIn = numericOrNull(data.expires_in)
  if (!accessToken || expiresIn === null || !(expiresIn > 0)) throw new PortalDataError()
  const expiresAt = now() + expiresIn * 1000
  if (!Number.isFinite(expiresAt)) throw new PortalDataError()
  const refreshToken = tokenString(data.refresh_token) ?? prior?.refreshToken ?? ''
  const scope = stringOrNull(data.scope, 2000) ?? prior?.scope ?? PORTAL_SCOPE
  const identity = identityFromIdToken(data.id_token)
  const accountId = identity.accountId ?? prior?.accountId ?? null
  const displayName = identity.displayName ?? prior?.displayName ?? null
  const payload = { accessToken, refreshToken, expiresAt, scope }
  if (accountId) payload.accountId = accountId
  if (displayName) payload.displayName = displayName
  return payload
}

function sanitizeCredential(payload) {
  if (!isPlainObject(payload)) return null
  const accessToken = tokenString(payload.accessToken)
  if (!accessToken) return null
  const expires = numericOrNull(payload.expiresAt)
  const scope = stringOrNull(payload.scope, 2000) ?? PORTAL_SCOPE
  const clean = {
    accessToken,
    refreshToken: tokenString(payload.refreshToken) ?? '',
    expiresAt: expires !== null && Number.isFinite(expires) ? expires : 0,
    scope,
  }
  const accountId = identifierOrNull(payload.accountId, 200)
  const displayName = stringOrNull(payload.displayName, 200)
  if (accountId) clean.accountId = accountId
  if (displayName) clean.displayName = displayName
  return clean
}

function isRefreshAuthFailure(error) {
  if (!(error instanceof PortalHttpError)) return false
  if (error.status === 401) return true
  if (error.status !== 400) return false
  return new Set([
    'invalid_grant',
    'interaction_required',
    'consent_required',
    'login_required',
    'invalid_token',
    'authorization_declined',
    'access_denied',
  ]).has(error.code)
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

function portalUrl(path, query = null) {
  const url = new URL(`${PORTAL_API_BASE}/${path}`)
  if (query) {
    for (const [key, value] of Object.entries(query)) {
      if (value !== undefined && value !== null) url.searchParams.set(key, String(value))
    }
  }
  return url.toString()
}

/**
 * Create the injectable student-portal backend service.
 *
 * Required options: `credentials` with `readRecord` and `modifyRecord`
 * (DSH's credential service). `deleteRecord` is used when available.
 * Optional: `fetchImpl`, `now` (milliseconds), `randomUUID`. Dashboard data
 * and pending device flows live in this instance's memory only.
 */
export function createPortalService({
  credentials,
  settingsStore: _settingsStore,
  fetchImpl = globalThis.fetch,
  now = () => Date.now(),
  randomUUID = generateUUID,
} = {}) {
  if (!credentials || typeof credentials.readRecord !== 'function' || typeof credentials.modifyRecord !== 'function') {
    throw new Error('credentials service with readRecord and modifyRecord is required')
  }
  if (typeof fetchImpl !== 'function') throw new Error('fetchImpl must be a function')
  if (typeof now !== 'function') throw new Error('now must be a function')
  if (typeof randomUUID !== 'function') throw new Error('randomUUID must be a function')

  const flows = new Map()
  let cache = null
  let inflight = null
  let generation = 0

  async function readCredential() {
    let record
    try {
      record = await credentials.readRecord(PORTAL_CREDENTIAL_KEY)
    } catch {
      return null
    }
    if (!record || record.kind !== 'oauth' || !isPlainObject(record.payload)) return null
    return sanitizeCredential(record.payload)
  }

  async function saveCredential(payload) {
    await credentials.modifyRecord(PORTAL_CREDENTIAL_KEY, async () => ({ kind: 'oauth', payload }))
  }

  async function refreshAuth(auth) {
    if (auth.refreshPromise) return auth.refreshPromise
    const promise = (async () => {
      const previous = auth.payload
      if (!tokenString(previous.refreshToken)) throw new PortalAuthError()
      let data
      try {
        data = await requestJson(fetchImpl, TOKEN_URL, formRequest({
          grant_type: 'refresh_token',
          client_id: PORTAL_CLIENT_ID,
          refresh_token: previous.refreshToken,
          scope: previous.scope || PORTAL_SCOPE,
        }))
      } catch (error) {
        if (error instanceof PortalHttpError && isRefreshAuthFailure(error)) throw new PortalAuthError()
        throw new PortalRefreshError()
      }
      let next
      try {
        next = credentialFromTokenResponse(data, previous, now)
      } catch {
        throw new PortalRefreshError()
      }
      try {
        await saveCredential(next)
      } catch {
        throw new PortalRefreshError()
      }
      auth.payload = next
      return next
    })()
    auth.refreshPromise = promise
    const clear = () => {
      if (auth.refreshPromise === promise) auth.refreshPromise = null
    }
    promise.then(clear, clear)
    return promise
  }

  async function apiGet(path, query, auth) {
    const url = portalUrl(path, query)
    const call = () => requestJson(fetchImpl, url, {
      method: 'GET',
      headers: {
        Authorization: `Bearer ${auth.payload.accessToken}`,
        Accept: 'application/json',
      },
    })
    try {
      return await call()
    } catch (error) {
      if (!(error instanceof PortalHttpError) || error.status !== 401) throw error
      await refreshAuth(auth)
      try {
        return await call()
      } catch (retryError) {
        if (retryError instanceof PortalHttpError && retryError.status === 401) throw new PortalAuthError()
        throw retryError
      }
    }
  }

  async function expireCredential(runGeneration) {
    if (runGeneration !== generation) return { connected: false }
    cache = null
    try {
      if (typeof credentials.deleteRecord === 'function') await credentials.deleteRecord(PORTAL_CREDENTIAL_KEY)
    } catch {
      // Even a failed delete should not leak a raw credential-store error.
    }
    if (runGeneration !== generation) return { connected: false }
    return { connected: false, needsReconnect: true, error: MESSAGES.expired }
  }

  async function buildDashboard(runGeneration) {
    const stored = await readCredential()
    if (!stored) return { connected: false }
    if (runGeneration !== generation) return { connected: false }

    const auth = { payload: stored, refreshPromise: null }
    if (auth.payload.expiresAt <= now() + REFRESH_BEFORE_MS) await refreshAuth(auth)

    const settled = await Promise.allSettled([
      apiGet('profile', null, auth).then(normalizePortalProfile),
      apiGet('enrollments', null, auth).then(normalizeEnrollments),
      apiGet('currentsemester', null, auth),
    ])
    for (const result of settled) {
      if (result.status === 'rejected'
        && (result.reason instanceof PortalAuthError || result.reason instanceof PortalRefreshError)) {
        throw result.reason
      }
    }

    let profile = null
    let profileError
    if (settled[0].status === 'fulfilled') profile = settled[0].value
    else profileError = MESSAGES.profile

    let enrollments = []
    let enrollmentsError
    if (settled[1].status === 'fulfilled') enrollments = settled[1].value
    else enrollmentsError = MESSAGES.enrollments

    let term = null
    let termError
    if (settled[2].status === 'rejected') {
      termError = MESSAGES.term
    } else {
      try {
        term = selectCurrentTerm(settled[2].value, enrollments)
      } catch {
        termError = MESSAGES.term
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
        const weeksValue = await apiGet('attendance/weeks', { semesterTechnion: term.code }, auth)
        const weeks = extractAttendanceWeeks(weeksValue).slice(0, MAX_ATTENDANCE_WEEKS)
        if (weeks.length === 0) {
          attendance = normalizeAttendance([], { weeksRead: 0, weeksExpected: 0 })
        } else {
          const reportResults = await mapWithConcurrency(weeks, ATTENDANCE_CONCURRENCY, (week) => (
            apiGet('attendance/weeklyreport', { semesterTechnion: term.code, week }, auth)
          ))
          for (const result of reportResults) {
            if (result.status === 'rejected'
              && (result.reason instanceof PortalAuthError || result.reason instanceof PortalRefreshError)) {
              throw result.reason
            }
          }
          const reports = []
          for (const result of reportResults) {
            if (result.status === 'fulfilled') reports.push(result.value)
          }
          if (reports.length === 0) throw new PortalDataError()
          attendance = normalizeAttendance(reports, {
            weeksRead: reports.length,
            weeksExpected: weeks.length,
          })
          if (reports.length < weeks.length) attendanceError = MESSAGES.attendancePartial
        }
      } catch (error) {
        if (error instanceof PortalAuthError || error instanceof PortalRefreshError) throw error
        attendance = null
        attendanceError = MESSAGES.attendance
      }
    } else if (term && term.code === null) {
      attendanceError = MESSAGES.attendance
    }

    if (runGeneration !== generation) return { connected: false }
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

  async function executeDashboard(runGeneration) {
    try {
      return await buildDashboard(runGeneration)
    } catch (error) {
      if (error instanceof PortalAuthError) return expireCredential(runGeneration)
      if (error instanceof PortalRefreshError) throw new HttpError(503, MESSAGES.refreshUnavailable)
      if (error instanceof HttpError) throw error
      throw new HttpError(502, MESSAGES.serviceUnavailable)
    }
  }

  async function getDashboard({ force = false } = {}) {
    if (inflight) return inflight
    if (!force && cache && now() < cache.expiresAt) return cache.value
    const runGeneration = generation
    const task = executeDashboard(runGeneration).then((result) => {
      if (runGeneration !== generation) return { connected: false }
      if (result && result.connected) {
        cache = { expiresAt: now() + DASHBOARD_TTL_MS, value: result }
      } else {
        cache = null
      }
      return result
    }).finally(() => {
      if (inflight === task) inflight = null
    })
    inflight = task
    return task
  }

  async function connectStart() {
    const startedAt = now()
    let data
    try {
      data = await requestJson(fetchImpl, DEVICE_CODE_URL, formRequest({
        client_id: PORTAL_CLIENT_ID,
        scope: PORTAL_SCOPE,
      }))
    } catch (error) {
      if (error instanceof PortalTransportError) throw new HttpError(502, MESSAGES.network)
      if (error instanceof PortalDataError) throw new HttpError(502, MESSAGES.loginInvalid)
      throw new HttpError(502, MESSAGES.loginUnavailable)
    }
    if (!isPlainObject(data)) throw new HttpError(502, MESSAGES.loginInvalid)
    const deviceCode = tokenString(data.device_code, 8192)
    const userCode = stringOrNull(data.user_code, 100)
    const verificationUri = safeVerificationUri(data.verification_uri ?? data.verification_url)
    const expiresIn = numericOrNull(data.expires_in)
    const interval = numericOrNull(data.interval)
    if (!deviceCode || !userCode || !verificationUri
      || expiresIn === null || !(expiresIn > 0) || !Number.isFinite(expiresIn)
      || interval === null || !(interval > 0) || !Number.isFinite(interval)) {
      throw new HttpError(502, MESSAGES.loginInvalid)
    }

    for (const [id, flow] of flows) {
      if (flow.expiresAt <= startedAt) flows.delete(id)
    }
    while (flows.size >= MAX_PENDING_FLOWS) {
      flows.delete(flows.keys().next().value)
    }
    let flowId = ''
    for (let attempt = 0; attempt < 5; attempt++) {
      const candidate = tokenString(randomUUID(), 200)
      if (candidate && !flows.has(candidate)) {
        flowId = candidate
        break
      }
    }
    if (!flowId) throw new HttpError(500, MESSAGES.serviceUnavailable)

    const expiresAt = startedAt + expiresIn * 1000
    if (!Number.isFinite(expiresAt) || expiresAt <= startedAt) throw new HttpError(502, MESSAGES.loginInvalid)
    const intervalSec = Math.max(1, Math.ceil(interval))
    flows.set(flowId, {
      deviceCode,
      expiresAt,
      intervalSec,
      nextPollAt: startedAt,
    })
    return { flowId, userCode, verificationUri, expiresAt, intervalSeconds: intervalSec }
  }

  async function connectPoll(flowId) {
    if (typeof flowId !== 'string' || flowId === '') return { status: 'expired' }
    const flow = flows.get(flowId)
    if (!flow) return { status: 'expired' }
    const initialNow = now()
    if (initialNow >= flow.expiresAt) {
      flows.delete(flowId)
      return { status: 'expired' }
    }
    if (initialNow < flow.nextPollAt) {
      return {
        status: 'pending',
        retryAfterSeconds: Math.max(1, Math.ceil((flow.nextPollAt - initialNow) / 1000)),
      }
    }
    // Reserve this poll before awaiting so a simultaneous second call cannot
    // hit the token endpoint too.
    flow.nextPollAt = initialNow + flow.intervalSec * 1000

    let data
    try {
      data = await requestJson(fetchImpl, TOKEN_URL, formRequest({
        grant_type: 'urn:ietf:params:oauth:grant-type:device_code',
        client_id: PORTAL_CLIENT_ID,
        device_code: flow.deviceCode,
      }))
    } catch (error) {
      if (error instanceof PortalHttpError) {
        if (error.code === 'authorization_pending') {
          if (flows.get(flowId) !== flow) return { status: 'expired' }
          flow.nextPollAt = now() + flow.intervalSec * 1000
          return { status: 'pending', retryAfterSeconds: flow.intervalSec }
        }
        if (error.code === 'slow_down') {
          if (flows.get(flowId) !== flow) return { status: 'expired' }
          flow.intervalSec += 5
          flow.nextPollAt = now() + flow.intervalSec * 1000
          return { status: 'pending', retryAfterSeconds: flow.intervalSec }
        }
        if (error.code === 'expired_token' || error.code === 'bad_verification_code') {
          flows.delete(flowId)
          return { status: 'expired' }
        }
        if (error.code === 'authorization_declined' || error.code === 'access_denied') {
          flows.delete(flowId)
          return { status: 'denied' }
        }
        return { status: 'error', message: MESSAGES.loginUnavailable }
      }
      if (error instanceof PortalTransportError) return { status: 'error', message: MESSAGES.network }
      return { status: 'error', message: MESSAGES.loginUnavailable }
    }

    if (flows.get(flowId) !== flow) return { status: 'expired' }
    if (now() >= flow.expiresAt) {
      flows.delete(flowId)
      return { status: 'expired' }
    }
    let payload
    try {
      payload = credentialFromTokenResponse(data, null, now)
    } catch {
      flows.delete(flowId)
      return { status: 'error', message: MESSAGES.loginInvalid }
    }
    try {
      await saveCredential(payload)
    } catch {
      if (flows.get(flowId) === flow) flows.delete(flowId)
      return { status: 'error', message: MESSAGES.saveFailed }
    }
    if (flows.get(flowId) !== flow) return { status: 'expired' }
    flows.clear()
    generation += 1
    cache = null
    inflight = null
    return { status: 'connected' }
  }

  async function disconnect() {
    flows.clear()
    generation += 1
    cache = null
    inflight = null
    if (typeof credentials.deleteRecord === 'function') await credentials.deleteRecord(PORTAL_CREDENTIAL_KEY)
    return { connected: false }
  }

  function resetForTests() {
    flows.clear()
    generation += 1
    cache = null
    inflight = null
  }

  async function getStatus() {
    const credential = await readCredential()
    return { connected: Boolean(credential), pendingFlows: flows.size }
  }

  return { connectStart, connectPoll, getDashboard, disconnect, resetForTests, getStatus }
}
