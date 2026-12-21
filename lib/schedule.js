import { cleanText, HttpError } from './core.js'

export const DAY_SECONDS = 86_400
export const EVENT_HISTORY_SECONDS = 14 * DAY_SECONDS
const SHANGHAI_OFFSET_SECONDS = 8 * 60 * 60
const MONTHS = {
  jan: 1, feb: 2, mar: 3, apr: 4, may: 5, jun: 6,
  jul: 7, aug: 8, sep: 9, oct: 10, nov: 11, dec: 12,
}
const MONTH_PATTERN = '(jan(?:uary)?|feb(?:ruary)?|mar(?:ch)?|apr(?:il)?|may|jun(?:e)?|jul(?:y)?|aug(?:ust)?|sep(?:t(?:ember)?)?|oct(?:ober)?|nov(?:ember)?|dec(?:ember)?)'

function shanghaiParts(epochSeconds) {
  const date = new Date(epochSeconds * 1000 + SHANGHAI_OFFSET_SECONDS * 1000)
  return { year: date.getUTCFullYear(), month: date.getUTCMonth() + 1, day: date.getUTCDate() }
}

/** Midnight in Shantou, expressed as Unix seconds. Invalid calendar dates return 0. */
export function shanghaiDateStamp(year, month, day) {
  if (!Number.isInteger(year) || !Number.isInteger(month) || !Number.isInteger(day)) return 0
  if (year < 2000 || year > 2099 || month < 1 || month > 12 || day < 1 || day > 31) return 0
  const utc = new Date(Date.UTC(year, month - 1, day))
  if (utc.getUTCFullYear() !== year || utc.getUTCMonth() !== month - 1 || utc.getUTCDate() !== day) return 0
  return utc.getTime() / 1000 - SHANGHAI_OFFSET_SECONDS
}

function monthFromToken(token) {
  return MONTHS[String(token || '').slice(0, 3).toLowerCase()] || 0
}

function numericMonthDay(first, second) {
  // GTIIT announcements are normally day-first; an unmistakable US-style date
  // is still accepted when only one field can be the month.
  if (first <= 12 && second > 12) return { month: first, day: second }
  return { month: second, day: first }
}

/**
 * Find calendar dates mentioned in plain announcement text. Results are
 * midnight in GTIIT's timezone. This is deliberately a heuristic: the UI marks
 * these candidates as announcement-derived and lets the reader ignore them.
 */
export function parseDatesIn(text, nowSeconds) {
  const source = String(text || '')
  const now = Number(nowSeconds)
  const currentYear = shanghaiParts(now).year
  const found = new Set()

  const push = (year, month, day, hadYear) => {
    if (!Number.isInteger(year) || !Number.isInteger(month) || !Number.isInteger(day)) return
    let stamp = shanghaiDateStamp(year, month, day)
    if (stamp === 0) return
    if (!hadYear && stamp < now - 60 * DAY_SECONDS) stamp = shanghaiDateStamp(year + 1, month, day)
    if (stamp > 0) found.add(stamp)
  }

  for (const match of source.matchAll(/\b(20\d{2})[\/.\-](\d{1,2})[\/.\-](\d{1,2})\b/g)) {
    push(Number(match[1]), Number(match[2]), Number(match[3]), true)
  }

  for (const match of source.matchAll(/\b(\d{1,2})[\/.\-](\d{1,2})[\/.\-](\d{2,4})\b/g)) {
    let year = Number(match[3])
    if (year < 100) year += 2000
    const { month, day } = numericMonthDay(Number(match[1]), Number(match[2]))
    push(year, month, day, true)
  }

  // Bare slash dates use the current year and day-first order. A lookbehind
  // prevents the tail of 2026-10-15 from being counted as another date.
  for (const match of source.matchAll(/(?<![\d\/])(\d{1,2})\/(\d{1,2})\b(?!\s*\/\s*\d)/g)) {
    const { month, day } = numericMonthDay(Number(match[1]), Number(match[2]))
    push(currentYear, month, day, false)
  }

  const dayFirst = new RegExp('\\b(\\d{1,2})(?:st|nd|rd|th)?\\s+(?:of\\s+)?' + MONTH_PATTERN + '\\b\\.?,?\\s*(20\\d{2})?', 'gi')
  for (const match of source.matchAll(dayFirst)) {
    push(match[3] ? Number(match[3]) : currentYear, monthFromToken(match[2]), Number(match[1]), Boolean(match[3]))
  }

  const monthFirst = new RegExp('\\b' + MONTH_PATTERN + '\\b\\.?\\s+(\\d{1,2})(?!\\d)(?:st|nd|rd|th)?,?\\s*(20\\d{2})?', 'gi')
  for (const match of source.matchAll(monthFirst)) {
    push(match[3] ? Number(match[3]) : currentYear, monthFromToken(match[1]), Number(match[2]), Boolean(match[3]))
  }

  for (const match of source.matchAll(/(20\d{2})\s*年\s*(\d{1,2})\s*月\s*(\d{1,2})\s*日?/g)) {
    push(Number(match[1]), Number(match[2]), Number(match[3]), true)
  }
  for (const match of source.matchAll(/(?<![\d年])(\d{1,2})\s*月\s*(\d{1,2})\s*日?/g)) {
    push(currentYear, Number(match[1]), Number(match[2]), false)
  }

  return Array.from(found).sort((left, right) => left - right)
}

/** Seconds since midnight from the first explicit time in the prose, or -1. */
export function parseTimeOfDay(text) {
  const source = String(text || '')
  const ampm = /(?:^|[^\d])(\d{1,2})(?::(\d{2}))?\s*(am|pm)\b/i.exec(source)
  if (ampm) {
    const minute = ampm[2] ? Number(ampm[2]) : 0
    const rawHour = Number(ampm[1])
    if (rawHour >= 1 && rawHour <= 12 && minute <= 59) {
      let hour = rawHour % 12
      if (/pm/i.test(ampm[3])) hour += 12
      return hour * 3600 + minute * 60
    }
  }
  const clock = /(?:^|[^\d])([01]?\d|2[0-3]):([0-5]\d)(?!\d)/.exec(source)
  if (clock) return Number(clock[1]) * 3600 + Number(clock[2]) * 60
  return -1
}

export function normalizeEventName(value) {
  return String(value || '')
    .toLowerCase()
    .replace(/\s+is due\b[\s\S]*$/, '')
    .replace(/[^a-z0-9\u4e00-\u9fff]+/g, '')
}

function sameDeadline(existing, candidate) {
  if (existing.course !== candidate.course) return false
  if (Math.abs(Number(existing.timesort) - Number(candidate.timesort)) >= DAY_SECONDS) return false
  const key = normalizeEventName(candidate.name)
  const other = normalizeEventName(existing.name)
  if (key === '' || other === '') return false
  return other.includes(key) || key.includes(other)
}

/**
 * Calendar events and activity deadlines with the same title/day are one item.
 * Announcement guesses and manual entries are always retained independently.
 */
export function mergeScheduleEvents(calendar, activities, announcements, manual) {
  const result = (Array.isArray(calendar) ? calendar : []).map((event) => ({
    ...event,
    kind: event.kind || 'calendar',
  }))
  for (const activity of Array.isArray(activities) ? activities : []) {
    const matching = result.find((existing) => sameDeadline(existing, activity))
    if (matching) {
      // A Moodle calendar entry and the assignment deadline are the same task.
      // Carry the authoritative completion flag onto the visible calendar item
      // so ignored-task tracking can stop reminding once work is submitted.
      if (activity.completed === true) {
        matching.completed = true
        matching.state = activity.state || matching.state || ''
      }
    } else {
      result.push(activity)
    }
  }
  for (const announcement of Array.isArray(announcements) ? announcements : []) result.push(announcement)
  for (const item of Array.isArray(manual) ? manual : []) result.push(item)
  return result.sort((left, right) => Number(left.timesort) - Number(right.timesort) || String(left.id).localeCompare(String(right.id)))
}

/** Keep recently finished and current courses, excluding old enrolments. */
export function isActiveCourse(course, nowSeconds) {
  const end = Number(course && course.enddate) || 0
  if (end === 0) return true
  return end >= nowSeconds - 30 * DAY_SECONDS
}

function diagnosticError(error) {
  if (error instanceof HttpError) return 'error:' + error.status
  return 'error'
}

function numericId(value, fallback) {
  const id = Number(value)
  return Number.isFinite(id) && id > 0 ? id : fallback
}

function safeEventUrl(value) {
  try {
    const url = new URL(String(value || ''))
    return url.protocol === 'https:' || url.protocol === 'http:' ? url.toString() : ''
  } catch {
    return ''
  }
}

function mapActionEvents(data) {
  const list = data && Array.isArray(data.events) ? data.events : []
  return list.filter((event) => event && Number(event.timesort) > 0).map((event, index) => {
    const name = cleanText(event.name)
    const module = cleanText(event.modulename || event.module || '').toLowerCase()
    const search = (name + ' ' + cleanText(event.action && event.action.name)).toLowerCase()
    let kind = 'deadline'
    if (module === 'assign' || module === 'assignment' || /\bassignment\b/.test(search) || /作业/.test(search)) kind = 'assignment'
    else if (module === 'quiz' || /quiz\b|测验|小测/.test(search)) kind = 'quiz'
    else if (/exam|midterm|mid-term|final\b|考试|期中|期末/.test(search)) kind = 'exam'
    return {
      id: 'action-' + numericId(event.id, index + 1),
      name,
      description: '',
      timesort: Number(event.timesort),
      course: event.course && event.course.fullname ? cleanText(event.course.fullname) : '',
      action: event.action && event.action.name ? cleanText(event.action.name) : '',
      url: safeEventUrl(event.url || (event.action && event.action.url) || ''),
      kind,
    }
  })
}

function mapCalendarEvents(data, courses) {
  const byId = new Map()
  for (const course of courses) byId.set(Number(course.id), cleanText(course.fullname))
  const list = data && Array.isArray(data.events) ? data.events : []
  return list.filter((event) => event && Number(event.timestart) > 0).map((event, index) => ({
    id: 'calendar-' + numericId(event.id, index + 1),
    name: cleanText(event.name),
    description: '',
    timesort: Number(event.timestart),
    course: byId.get(Number(event.courseid)) || (event.course && event.course.fullname ? cleanText(event.course.fullname) : ''),
    action: '',
    url: safeEventUrl(event.url || event.viewurl || ''),
    kind: 'calendar',
  }))
}

/**
 * Run the schedule scan against an authenticated connection. A failed optional
 * Moodle module contributes a diagnostic, not a blank page; only auth failures
 * and a wholly unavailable connection escape this function.
 */
export async function collectSchedule({ connection, session, courses, nowSeconds, toSeconds, mode }) {
  const rawCourses = Array.isArray(courses) ? courses : []
  const sameCourses = rawCourses
  const diagnostics = {}
  const call = (fn, params) => connection.call(fn, params, session.token)
  const fromSeconds = nowSeconds - EVENT_HISTORY_SECONDS
  const courseids = sameCourses.map((course) => Number(course.id)).filter((id) => id > 0)
  let primary = null
  let resolvedMode = mode || ''
  if (resolvedMode !== 'calendar') {
    try {
      primary = mapActionEvents(await call('core_calendar_get_action_events_by_timesort', {
        timesortfrom: fromSeconds,
        timesortto: toSeconds,
        // Moodle Timeline's API rejects limits above 50.
        limitnum: 50,
      }))
      resolvedMode = 'action'
      diagnostics.calendar = 'ok'
    } catch (error) {
      if (error instanceof HttpError && error.status === 401) throw error
      resolvedMode = 'calendar'
      diagnostics.calendar = 'action-fallback'
    }
  }
  if (primary === null) {
    try {
      primary = mapCalendarEvents(await call('core_calendar_get_calendar_events', {
        'events[courseids]': sameCourses.map((course) => Number(course.id)).filter((id) => id > 0),
        'options[userevents]': 1,
        'options[siteevents]': 0,
        'options[timestart]': fromSeconds,
        'options[timeend]': toSeconds,
      }), sameCourses)
      resolvedMode = 'calendar'
      diagnostics.calendar = diagnostics.calendar === 'action-fallback' ? 'action-fallback+ok' : 'ok'
    } catch (error) {
      if (error instanceof HttpError && error.status === 401) throw error
      primary = []
      resolvedMode = ''
      diagnostics.calendar = diagnostics.calendar === 'action-fallback' ? 'failed' : 'action-failed+calendar-failed'
    }
  }

  return {
    mode: resolvedMode,
    diagnostics,
    // Read the same action timeline Moodle shows on its own site. Do not infer
    // extra deadlines from forum posts or module APIs; those produced dates the
    // student never saw in Moodle's Timeline.
    events: mergeScheduleEvents(primary, [], [], []),
  }
}
