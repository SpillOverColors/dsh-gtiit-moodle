import { cleanText } from './core.js'

// GTIIT is in Shantou and observes China Standard Time all year (no DST).
const SHANGHAI_OFFSET_MS = 8 * 60 * 60 * 1000

export const UNKNOWN_TERM = Object.freeze({
  key: 'unknown',
  label: '未识别学期',
  sort: -1,
})

function shanghaiDateParts(epochSeconds) {
  const date = new Date(epochSeconds * 1000 + SHANGHAI_OFFSET_MS)
  return { year: date.getUTCFullYear(), month: date.getUTCMonth() + 1, day: date.getUTCDate() }
}

/** The GTIIT academic term containing the supplied instant (Shanghai time). */
export function currentTerm(nowMs = Date.now()) {
  const date = new Date(Number(nowMs) + SHANGHAI_OFFSET_MS)
  return termFromYearMonth(date.getUTCFullYear(), date.getUTCMonth() + 1) || UNKNOWN_TERM
}

/**
 * Only current-term credit courses are returned to the panel, analytics, and
 * sync. GTIIT titles such as "… - Winter 2026" are authoritative: their
 * Moodle startdate can fall before August, so a date-only rule puts them in
 * the previous academic year. Open-ended service/administrative spaces have
 * no explicit term title; they are kept only when they have a real end date.
 */
export function filterCurrentTerm(courses, nowMs = Date.now()) {
  const term = currentTerm(nowMs)
  const seconds = nowMs / 1000
  return (Array.isArray(courses) ? courses : []).filter((course) => {
    if (!course || course.termKey !== term.key) return false
    if (course.termExplicit === true) return true
    const enddate = Number(course.enddate) || 0
    return enddate > seconds
  })
}

/**
 * Expand the subscription/history scope. Only recognised teaching terms take
 * part; open-ended service spaces are not history courses. "lastN" counts the
 * current term plus the N-1 academic terms immediately before it.
 */
export function filterCoursesBySemesterScope(courses, scope = 'current', nowMs = Date.now()) {
  const list = Array.isArray(courses) ? courses : []
  const choice = ['current', 'last2', 'last4', 'all'].includes(scope) ? scope : 'current'
  if (choice === 'current') return filterCurrentTerm(list, nowMs)
  const recognised = list.filter((course) => course && course.termKey !== UNKNOWN_TERM.key && Number(course.termSort) >= 0)
  if (choice === 'all') return recognised
  const current = currentTerm(nowMs)
  if (current === UNKNOWN_TERM) return []
  let earliest = current.sort
  const count = choice === 'last2' ? 2 : 4
  for (let step = 1; step < count; step += 1) {
    const sequence = earliest % 10
    const academicStart = Math.floor(earliest / 10)
    earliest = sequence === 1 ? ((academicStart - 1) * 10 + 2) : (academicStart * 10 + 1)
  }
  return recognised.filter((course) => Number(course.termSort) <= current.sort && Number(course.termSort) >= earliest)
}

function termFromYearMonth(year, month) {
  if (!Number.isInteger(year) || !Number.isInteger(month) || month < 1 || month > 12) return null
  if (year < 2000 || year > 2099) return null

  // Aug-Jan is the first half of an academic year; Feb-Jul is the second.
  // These neutral labels avoid guessing the registrar's official term names.
  let academicStart
  let sequence
  if (month >= 8) {
    academicStart = year
    sequence = 1
  } else if (month === 1) {
    academicStart = year - 1
    sequence = 1
  } else {
    academicStart = year - 1
    sequence = 2
  }
  const endShort = String((academicStart + 1) % 100).padStart(2, '0')
  return {
    key: academicStart + '-' + (academicStart + 1) + '-' + sequence,
    label: academicStart + '–' + endShort + ' 学年第 ' + sequence + ' 学期',
    sort: academicStart * 10 + sequence,
  }
}

function termFromTitle(value) {
  if (typeof value !== 'string' || value === '') return null
  const season = '(winter|spring|summer|fall|autumn)'
  // GTIIT's teaching timetable uses, for example, "Winter 2026" for the first
  // half of the 2026–27 academic year even though Moodle starts that course
  // in June. Prefer this explicit title information over the raw startdate.
  let match = new RegExp('(^|[^0-9a-z])' + season + '[\\s-]+(20\\d{2})(?![0-9])', 'i').exec(value)
  if (match) {
    const kind = match[2].toLowerCase()
    const year = Number(match[3])
    return termFromYearMonth(year, kind === 'spring' || kind === 'summer' ? 3 : 10)
  }
  // The student portal writes terms like "2026-27 WINTER".
  match = new RegExp('(^|[^0-9])(20\\d{2})\\s*[\\/\\-–]\\s*(\\d{2})\\s+' + season + '(?![0-9a-z])', 'i').exec(value)
  if (match) {
    const startYear = Number(match[2])
    if ((startYear + 1) % 100 === Number(match[3])) {
      const kind = match[4].toLowerCase()
      return termFromYearMonth(startYear, kind === 'spring' || kind === 'summer' ? 3 : 10)
    }
  }
  // Only explicit, separated year-month forms qualify as a fallback. Compact
  // digit runs are too easy to confuse with course codes.
  match = /(^|[^0-9])(20\d{2})[\/\-._](0?[1-9]|1[0-2])(?![0-9])/.exec(value)
  if (match) return termFromYearMonth(Number(match[2]), Number(match[3]))
  match = /(^|[^0-9])(0?[1-9]|1[0-2])[\/\-._](20\d{2})(?![0-9])/.exec(value)
  if (match) return termFromYearMonth(Number(match[3]), Number(match[2]))
  return null
}

/** Infer a stable term bucket from Moodle metadata, with a conservative title fallback. */
export function termForCourse(course) {
  const title = cleanText(course && course.fullname) + ' ' + cleanText(course && course.shortname)
  const fromTitle = termFromTitle(title)
  if (fromTitle) return fromTitle
  const startdate = Number(course && course.startdate)
  if (Number.isFinite(startdate) && startdate > 0) {
    const parts = shanghaiDateParts(startdate)
    const calculated = termFromYearMonth(parts.year, parts.month)
    if (calculated) return calculated
  }
  return UNKNOWN_TERM
}

/** Map Moodle course records to the small DTO the browser is allowed to see. */
function cc(value) {
  const match = cleanText(value).match(/(?:^|\D)(\d{8})(?:\D|$)/)
  return match ? match[1] : ''
}

export function enrichCourses(rawCourses) {
  const list = Array.isArray(rawCourses) ? rawCourses : []
  const output = []
  for (const course of list) {
    if (!course || typeof course !== 'object') continue
    const id = Number(course.id)
    if (!Number.isFinite(id) || id <= 0) continue
    const term = termForCourse(course)
    const title = cleanText(course.fullname) + ' ' + cleanText(course.shortname)
    output.push({
      id,
      fullname: cleanText(course.fullname) || cleanText(course.shortname) || '课程 ' + id,
      shortname: cleanText(course.shortname),
      courseCode: cc(course.idnumber) || cc(course.fullname) || cc(course.shortname),
      visible: course.visible === undefined ? true : Boolean(Number(course.visible)),
      enddate: Number(course.enddate) || 0,
      termKey: term.key,
      termLabel: term.label,
      termSort: term.sort,
      termExplicit: Boolean(title && term !== UNKNOWN_TERM && /\b(?:winter|spring|summer|fall|autumn)\b/i.test(title) && termFromTitle(title) !== null),
    })
  }
  output.sort((left, right) => {
    if (right.termSort !== left.termSort) return right.termSort - left.termSort
    return left.fullname.localeCompare(right.fullname, 'en', { sensitivity: 'base' })
  })
  return output
}
