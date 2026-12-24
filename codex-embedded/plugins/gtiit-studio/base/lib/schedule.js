import { cleanText, HttpError, normalizeSiteUrl } from './core.js'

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

const WEBWORK_MODULE_TYPES = new Set(['lti', 'url', 'webwork'])
const MERGE_DEADLINE_TOLERANCE_SECONDS = 2 * 60 * 60
const WEBWORK_BRAND = /(?:^|[^a-z0-9])webwork2?(?=$|[^a-z0-9])/i
const DEADLINE_TAIL_PUNCTUATION = /[\s.!。！?？:：,，;；)）\]】]+$/g

function normalizeModuleType(value) {
  return String(value || '').trim().toLowerCase().replace(/^mod_/, '')
}

function positiveInt(value) {
  const number = Number(value)
  return Number.isSafeInteger(number) && number > 0 ? number : 0
}

function hasWebworkToolUrl(value) {
  if (typeof value !== 'string' || value.trim() === '') return false
  let url
  try {
    url = new URL(value.trim())
  } catch {
    return false
  }
  if (url.protocol !== 'https:' && url.protocol !== 'http:') return false
  if (url.username || url.password) return false
  // Inspect only the host and path. Query strings and fragments can carry
  // launch tokens or course identifiers and must not be logged or returned.
  return WEBWORK_BRAND.test(url.hostname.toLowerCase()) ||
    WEBWORK_BRAND.test(url.pathname.toLowerCase())
}

function stripDeadlineWords(value) {
  return String(value || '')
    .toLowerCase()
    .replace(/(?:[\s:：\-—–(（]+)(?:is\s+|are\s+)?(?:due|deadline|closes?)(?:\s+(?:on|at|by)\b.*)?[\s.!。！?？:：,，;；)）\]】]*$/i, '')
    .replace(/(?:[\s:：\-—–(（]*)(?:截止(?:时间|日期|時間|日期)?|到期)[\s.!。！?？:：,，;；)）\]】]*$/i, '')
}

export function normalizeEventName(value) {
  return stripDeadlineWords(cleanText(value)).replace(/[^a-z0-9\u4e00-\u9fff]+/g, '')
}

function normalizeCourseName(value) {
  return cleanText(value).toLowerCase().replace(/\s+/g, ' ').trim()
}

function sameDeadline(existing, candidate) {
  const existingCourseId = positiveInt(existing && existing.courseId)
  const candidateCourseId = positiveInt(candidate && candidate.courseId)
  if (existingCourseId > 0 && candidateCourseId > 0) {
    if (existingCourseId !== candidateCourseId) return false
  } else {
    const existingCourse = normalizeCourseName(existing && existing.course)
    const candidateCourse = normalizeCourseName(candidate && candidate.course)
    if (!existingCourse || !candidateCourse || existingCourse !== candidateCourse) return false
  }
  const existingTime = Number(existing && existing.timesort)
  const candidateTime = Number(candidate && candidate.timesort)
  if (!Number.isFinite(existingTime) || !Number.isFinite(candidateTime) ||
      Math.abs(existingTime - candidateTime) > MERGE_DEADLINE_TOLERANCE_SECONDS) return false
  // Require the whole normalized title to match. Substring matching merged
  // distinct tasks such as "Set 1" and "Set 10" in the same course.
  const key = normalizeEventName(candidate && candidate.name)
  const other = normalizeEventName(existing && existing.name)
  return key !== '' && key === other
}

/**
 * Calendar events and activity deadlines with the exact same normalized title,
 * course identity and nearby time are one item. Announcement guesses and manual
 * entries are always retained independently.
 */
export function mergeScheduleEvents(calendar, activities, announcements, manual) {
  const result = []
  const seenCalendarIds = new Set()
  for (const event of Array.isArray(calendar) ? calendar : []) {
    if (!event || typeof event !== 'object') continue
    if (event.id !== undefined && event.id !== null) {
      const id = String(event.id)
      if (seenCalendarIds.has(id)) continue
      seenCalendarIds.add(id)
    }
    result.push({ ...event, kind: event.kind || 'calendar' })
  }
  for (const activity of Array.isArray(activities) ? activities : []) {
    if (!activity || typeof activity !== 'object') continue
    const matching = result.find((existing) => sameDeadline(existing, activity))
    if (matching) {
      // A Moodle calendar entry and the assignment deadline are the same task.
      // Carry the authoritative completion flag onto the visible calendar item
      // so ignored-task tracking can stop reminding once work is submitted.
      if (activity.completed === true) {
        matching.completed = true
        matching.state = activity.state || matching.state || ''
      }
      if (!matching.url && activity.url) matching.url = activity.url
      if (!matching.action && activity.action) matching.action = activity.action
      if (!positiveInt(matching.courseId) && positiveInt(activity.courseId)) matching.courseId = activity.courseId
    } else {
      result.push(activity)
    }
  }
  for (const announcement of Array.isArray(announcements) ? announcements : []) if (announcement) result.push(announcement)
  for (const item of Array.isArray(manual) ? manual : []) if (item) result.push(item)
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

function safeEventUrl(value, siteUrl) {
  const raw = String(value || '').trim()
  if (raw === '' || /^\/\//.test(raw)) return ''
  try {
    let base
    if (siteUrl) {
      try {
        base = normalizeSiteUrl(siteUrl) + '/'
      } catch {
        base = undefined
      }
    }
    const url = base ? new URL(raw, base) : new URL(raw)
    if (url.protocol !== 'https:' && url.protocol !== 'http:') return ''
    if (url.username || url.password) return ''
    return url.toString()
  } catch {
    return ''
  }
}

function moodleCmidFromUrl(value) {
  const raw = String(value || '').trim()
  if (raw === '') return null
  let parsed
  try {
    // A fixed dummy base also accepts Moodle's relative module URLs while only
    // the pathname and numeric id are inspected.
    parsed = new URL(raw, 'https://moodle.invalid/')
  } catch {
    return null
  }
  const match = /\/mod\/([a-z0-9_]+)\/view\.php\/?$/i.exec(parsed.pathname)
  if (!match) return null
  const cmid = positiveInt(parsed.searchParams.get('id'))
  if (!cmid) return null
  return { type: normalizeModuleType(match[1]), cmid }
}

function eventModuleIdentity(event) {
  if (!event || typeof event !== 'object') return null
  const courseId = positiveInt(event.courseid || (event.course && event.course.id))
  const type = normalizeModuleType(event.modulename || event.module || event.modname || '')
  const instance = positiveInt(event.instance)
  let fromUrl = null
  for (const candidate of [event.url, event.viewurl, event.action && event.action.url]) {
    const extracted = moodleCmidFromUrl(candidate)
    if (!extracted) continue
    if (!type || extracted.type === type) {
      fromUrl = extracted
      break
    }
  }
  const cmid = positiveInt(event.coursemodule || event.cmid) || (fromUrl ? fromUrl.cmid : 0)
  const eventType = cleanText(event.eventtype || '').toLowerCase()
  if (!courseId && !type && !instance && !cmid && !eventType) return null
  return { courseId, type, instance, cmid, eventType }
}

export function isWebwork(event) {
  if (!event || typeof event !== 'object') return false
  if (event.webwork) return true
  const module = normalizeModuleType(
    event.modulename || event.modname || event.module || event.type ||
    (event.moodleModule && event.moodleModule.type) || ''
  )
  if (module === 'webwork') return true
  if (WEBWORK_BRAND.test(cleanText(event.name))) return true
  return hasWebworkToolUrl(event.toolurl || event.toolUrl)
}

// Build only from module metadata returned *inside that enrolled course*.
// An LTI launch URL, session ticket, set ID or external origin is never used
// as the jump target; toolurl is inspected only to identify the official tool.
export function webworkEntry(module, course, siteUrl) {
  if (!module || !isWebwork(module)) return null
  if (module.visible === false || Number(module.visible) === 0) return null
  if (module.uservisible === false || Number(module.uservisible) === 0) return null
  const type = normalizeModuleType(module.modname || module.module || module.type || (module.coursemodule ? 'lti' : ''))
  if (!WEBWORK_MODULE_TYPES.has(type)) return null
  const cmid = positiveInt(module.coursemodule || module.cmid || module.id)
  const courseId = positiveInt(course && course.id)
  if (!cmid || !courseId) return null
  let instance = positiveInt(module.instance)
  if (!instance && module.coursemodule) instance = positiveInt(module.id)
  let base
  try {
    base = normalizeSiteUrl(siteUrl)
  } catch {
    return null
  }
  const rawCode = cleanText(course && course.courseCode)
  const codeMatch = rawCode.match(/^\d{8}$/) || cleanText(course && course.fullname).match(/(?:^|\D)(\d{8})(?:\D|$)/)
  return {
    name: cleanText(module.name) || 'WeBWorK',
    courseCode: codeMatch ? (codeMatch[1] || codeMatch[0]) : '',
    course: cleanText(course && (course.fullname || course.shortname)) || ('课程 ' + courseId),
    courseId,
    type,
    instance,
    cmid,
    url: base + '/mod/' + type + '/view.php?id=' + cmid,
  }
}

function webworkOrigin(event) {
  if (!isWebwork(event)) return {}
  const module = eventModuleIdentity(event) || {}
  return {
    webwork: {
      courseId: module.courseId || 0,
      type: module.type || '',
      instance: module.instance || 0,
      cmid: module.cmid || 0,
    },
  }
}

// An LTI activity name alone (or the time it opens) isn't a due date.
// Only use timestamps published by Moodle as due/close events, never dates
// guessed from announcements, availability restrictions or an external login.
export function isWebworkDeadline(event, { knownWebwork = false } = {}) {
  if (!event || (!knownWebwork && !isWebwork(event))) return false
  const eventType = cleanText(event.eventtype || event.moodleEventType || '').toLowerCase()
  if (/^(due|close|closes|deadline)$/.test(eventType)) return true
  if (/^(open|opens|start|starts|opening)$/.test(eventType)) return false
  const name = cleanText(event.name)
  if (name === '') return false
  const trimmed = name.replace(DEADLINE_TAIL_PUNCTUATION, '')
  const negative = /\b(?:opens?|starts?|opened|started|extension|extended|no\s+deadline|not\s+due|discuss(?:ion|ions)?|meeting|about|walkthrough|orientation|reminder|preview|overview)\b|开放|開放|开始|開始|延期|延长|延長|取消|讨论|討論|会议|會議/i
  if (negative.test(trimmed)) return false
  const englishSuffix = /(?:^|[\s:：\-—–(（])(?:is\s+|are\s+)?(?:due|deadline|closes?)(?:\s+(?:on|at|by)\b.*)?$/i
  const chineseSuffix = /(?:截止(?:时间|日期|時間|日期)?|到期)$/
  return englishSuffix.test(trimmed) || chineseSuffix.test(trimmed)
}

function courseLookup(courses) {
  const byId = new Map()
  for (const course of Array.isArray(courses) ? courses : []) {
    const id = positiveInt(course && course.id)
    if (!id) continue
    byId.set(id, {
      fullname: cleanText(course && course.fullname),
      shortname: cleanText(course && course.shortname),
    })
  }
  return byId
}

function mapActionEvents(data, courses, siteUrl) {
  const list = data && Array.isArray(data.events) ? data.events : []
  const byId = courseLookup(courses)
  const mapped = []
  const seen = new Set()
  for (let index = 0; index < list.length; index++) {
    const event = list[index]
    if (!event) continue
    const rawId = positiveInt(event.id)
    if (rawId > 0) {
      if (seen.has(rawId)) continue
      seen.add(rawId)
    }
    const timesort = Number(event.timesort) || Number(event.timestart) || 0
    if (!(timesort > 0)) continue
    const name = cleanText(event.name)
    const module = normalizeModuleType(event.modulename || event.module || event.modname || '')
    const eventType = cleanText(event.eventtype || '').toLowerCase()
    const search = (name + ' ' + cleanText(event.action && event.action.name)).toLowerCase()
    // An external-tool/URL action without a due marker is not automatically a
    // deadline; only Moodle's explicit due/close metadata or module semantics
    // can promote it to DDL.
    let kind = (module === 'lti' || module === 'url' || module === 'webwork') ? 'calendar' : 'deadline'
    if (/^(open|opens|start|starts|opening)$/.test(eventType)) kind = 'calendar'
    else if (isWebwork(event)) {
      if (module === 'assign' || module === 'assignment') kind = 'assignment'
      else if (module === 'quiz') kind = 'quiz'
      else kind = isWebworkDeadline(event) ? 'assignment' : 'calendar'
    } else if (module === 'quiz' || /quiz\b|测验|小测/.test(search)) kind = 'quiz'
    else if (module === 'assign' || module === 'assignment' || /\bassignment\b/.test(search) || /作业/.test(search)) kind = 'assignment'
    else if (/^(due|close|closes|deadline)$/.test(eventType)) kind = 'assignment'
    else if (/exam|midterm|mid-term|final\b|考试|期中|期末/.test(search)) kind = 'exam'
    const moduleIdentity = eventModuleIdentity(event)
    const courseId = moduleIdentity ? moduleIdentity.courseId : positiveInt(event.courseid || (event.course && event.course.id))
    const courseInfo = byId.get(courseId)
    const course = cleanText(event.course && (event.course.fullname || event.course.shortname)) ||
      (courseInfo && (courseInfo.fullname || courseInfo.shortname)) || ''
    mapped.push({
      ...webworkOrigin(event),
      ...(moduleIdentity ? { moodleModule: moduleIdentity } : {}),
      id: 'action-' + numericId(event.id, 'row-' + (index + 1)),
      moodleEventId: rawId,
      name,
      description: '',
      timesort,
      courseId,
      course,
      action: event.action && event.action.name ? cleanText(event.action.name) : '',
      url: safeEventUrl(event.url || (event.action && event.action.url) || '', siteUrl),
      kind,
    })
  }
  return mapped
}

function mapCalendarEvents(data, courses, siteUrl) {
  const list = data && Array.isArray(data.events) ? data.events : []
  const byId = courseLookup(courses)
  const mapped = []
  const seen = new Set()
  for (let index = 0; index < list.length; index++) {
    const event = list[index]
    if (!event) continue
    const rawId = positiveInt(event.id)
    if (rawId > 0) {
      if (seen.has(rawId)) continue
      seen.add(rawId)
    }
    const timesort = Number(event.timestart) || Number(event.timesort) || 0
    if (!(timesort > 0)) continue
    const moduleIdentity = eventModuleIdentity(event)
    const courseId = moduleIdentity ? moduleIdentity.courseId : positiveInt(event.courseid || (event.course && event.course.id))
    const courseInfo = byId.get(courseId)
    const course = (courseInfo && (courseInfo.fullname || courseInfo.shortname)) ||
      cleanText(event.course && (event.course.fullname || event.course.shortname)) || ''
    mapped.push({
      ...webworkOrigin(event),
      ...(moduleIdentity ? { moodleModule: moduleIdentity } : {}),
      id: 'calendar-' + numericId(event.id, 'row-' + (index + 1)),
      moodleEventId: rawId,
      name: cleanText(event.name),
      description: '',
      timesort,
      courseId,
      course,
      action: '',
      url: safeEventUrl(event.url || event.viewurl || '', siteUrl),
      kind: isWebworkDeadline(event) ? 'assignment' : 'calendar',
    })
  }
  return mapped
}

function normalizedWebworkEntries(entries) {
  const output = []
  const seen = new Set()
  for (const raw of Array.isArray(entries) ? entries : []) {
    if (!raw || typeof raw !== 'object') continue
    const courseId = positiveInt(raw.courseId)
    const url = safeEventUrl(raw.url)
    if (!courseId || !url) continue
    const fromUrl = moodleCmidFromUrl(url)
    const type = normalizeModuleType(raw.type || (fromUrl && fromUrl.type) || '')
    const cmid = positiveInt(raw.cmid) || (fromUrl && (!type || fromUrl.type === type) ? fromUrl.cmid : 0)
    const key = courseId + '|' + (cmid || url)
    if (seen.has(key)) continue
    seen.add(key)
    output.push({
      ...raw,
      name: cleanText(raw.name) || 'WeBWorK',
      course: cleanText(raw.course),
      courseId,
      type,
      instance: positiveInt(raw.instance),
      cmid,
      url,
    })
  }
  return output
}

function linkTitleVariants(value) {
  const base = stripDeadlineWords(cleanText(value)).replace(/[^a-z0-9\u4e00-\u9fff]+/g, '')
  if (!base) return []
  const variants = new Set([base])
  for (const brand of ['webwork2', 'webwork']) {
    if (base.startsWith(brand) && base.length > brand.length) variants.add(base.slice(brand.length))
    if (base.endsWith(brand) && base.length > brand.length) variants.add(base.slice(0, -brand.length))
  }
  return Array.from(variants)
}

function uniqueWorkTitleMatch(name, entries) {
  const wanted = new Set(linkTitleVariants(name))
  if (wanted.size === 0) return null
  const matches = entries.filter((entry) =>
    linkTitleVariants(entry.name).some((variant) => wanted.has(variant)))
  return matches.length === 1 ? matches[0] : null
}

function webworkEventContext(item) {
  const webwork = item && item.webwork && typeof item.webwork === 'object' ? item.webwork : null
  const module = item && item.moodleModule && typeof item.moodleModule === 'object' ? item.moodleModule : null
  const source = webwork || module || {}
  const courseId = positiveInt(source.courseId) || positiveInt(item && item.courseId)
  const type = normalizeModuleType(source.type || (module && module.type) || '')
  const instance = positiveInt(source.instance) || positiveInt(module && module.instance)
  const cmid = positiveInt(source.cmid) || positiveInt(module && module.cmid)
  const eventType = cleanText(source.eventType || (module && module.eventType) || (item && item.eventtype) || '').toLowerCase()
  const known = Boolean(webwork) || isWebwork(item) || type === 'webwork'
  return { courseId, type, instance, cmid, eventType, known }
}

function matchWebworkEntry(item, entries) {
  const ctx = webworkEventContext(item)
  if (!ctx.courseId) return { ctx, matched: null }
  const inCourse = entries.filter((entry) => entry.courseId === ctx.courseId)
  if (inCourse.length === 0) return { ctx, matched: null }
  // An explicit module identity must match exactly. Never override a
  // mismatched instance/cmid with a title guess, because a course can host
  // several WeBWorK activities with similar names.
  if (ctx.instance > 0) {
    const matches = inCourse.filter((entry) =>
      entry.instance === ctx.instance && (!ctx.type || entry.type === ctx.type))
    return { ctx, matched: matches.length === 1 ? matches[0] : null }
  }
  if (ctx.cmid > 0) {
    const matches = inCourse.filter((entry) =>
      entry.cmid === ctx.cmid && (!ctx.type || entry.type === ctx.type))
    return { ctx, matched: matches.length === 1 ? matches[0] : null }
  }
  if (!ctx.known) return { ctx, matched: null }
  if (inCourse.length === 1) return { ctx, matched: inCourse[0] }
  return { ctx, matched: uniqueWorkTitleMatch(item && item.name, inCourse) }
}

function classifyKnownWebwork(item, ctx) {
  // A plain Moodle assignment/quiz named WeBWorK keeps its module semantics.
  if (ctx.type === 'assign' || ctx.type === 'assignment') return 'assignment'
  if (ctx.type === 'quiz') return 'quiz'
  const classification = {
    ...item,
    webwork: true,
    eventtype: ctx.eventType || cleanText(item && item.eventtype || ''),
  }
  return isWebworkDeadline(classification, { knownWebwork: true }) ? 'assignment' : 'calendar'
}

export function linkWebworkEvents(events, entries) {
  const available = normalizedWebworkEntries(entries)
  return (Array.isArray(events) ? events : []).filter(Boolean).map((item) => {
    const { ctx, matched } = matchWebworkEntry(item, available)
    if (!matched && !ctx.known) return item
    if (!matched) {
      // A known WeBWorK item without a verified course activity keeps no
      // external or remembered launch URL. The course directory remains.
      return {
        ...item,
        url: '',
        webwork: {
          courseId: ctx.courseId,
          type: ctx.type,
          instance: ctx.instance,
          cmid: ctx.cmid,
        },
        kind: classifyKnownWebwork(item, ctx),
      }
    }
    return {
      ...item,
      url: matched.url,
      webwork: {
        courseId: matched.courseId,
        type: matched.type,
        instance: matched.instance,
        cmid: matched.cmid,
      },
      kind: classifyKnownWebwork(item, ctx),
    }
  })
}

function hasMoodleWarnings(data) {
  return Boolean(data && Array.isArray(data.warnings) && data.warnings.length > 0)
}

function supplementCalendarDeadlines(primary, calendar, entries) {
  const byEventId = new Map()
  for (const item of primary) {
    const rawId = positiveInt(item.moodleEventId)
    if (rawId > 0) byEventId.set(String(rawId), item)
  }
  const seenIds = new Set(primary.map((item) => String(item.id)))
  for (const original of calendar) {
    const candidate = entries !== null ? linkWebworkEvents([original], entries)[0] : original
    if (!candidate || candidate.kind !== 'assignment') continue
    const rawId = positiveInt(candidate.moodleEventId)
    const existing = rawId > 0 ? byEventId.get(String(rawId)) : null
    if (existing) {
      // Both endpoints use the same Moodle event IDs. Keep the timeline ID
      // (and therefore the user's ignore preference) for overlapping events.
      existing.kind = candidate.kind
      if (candidate.webwork) existing.webwork = candidate.webwork
      if (!existing.moodleModule && candidate.moodleModule) existing.moodleModule = candidate.moodleModule
      if (!existing.url && candidate.url) existing.url = candidate.url
      if (!existing.courseId && candidate.courseId) existing.courseId = candidate.courseId
      if (!existing.course && candidate.course) existing.course = candidate.course
      continue
    }
    if (seenIds.has(String(candidate.id))) continue
    seenIds.add(String(candidate.id))
    if (rawId > 0) byEventId.set(String(rawId), candidate)
    primary.push(candidate)
  }
}

/**
 * Run the schedule scan against an authenticated connection. A failed optional
 * Moodle module contributes a diagnostic, not a blank page; only auth failures
 * and a wholly unavailable connection escape this function.
 */
export async function collectSchedule({ connection, session, courses, nowSeconds, toSeconds, mode, webworkEntries }) {
  const scope = Array.isArray(courses) ? courses : []
  const diagnostics = {}
  const siteUrl = connection && connection.siteUrl ? connection.siteUrl : ''
  const entries = Array.isArray(webworkEntries) ? normalizedWebworkEntries(webworkEntries) : null
  const call = (fn, params) => connection.call(fn, params, session.token)
  const fromSeconds = nowSeconds - EVENT_HISTORY_SECONDS
  let primary = null
  let resolvedMode = mode || ''
  if (resolvedMode !== 'calendar') {
    try {
      const data = await call('core_calendar_get_action_events_by_timesort', {
        timesortfrom: fromSeconds,
        timesortto: toSeconds,
        limitnum: 50,
      })
      primary = mapActionEvents(data, scope, siteUrl)
      resolvedMode = 'action'
      diagnostics.calendar = hasMoodleWarnings(data) ? 'partial' : 'ok'
    } catch (error) {
      if (error instanceof HttpError && error.status === 401 && error.moodleCode !== 'accessexception') throw error
      resolvedMode = 'calendar'
      diagnostics.calendar = 'action-fallback'
    }
  }

  // Moodle's action timeline is not its course calendar. An external tool
  // can publish a deadline in the latter without advertising a timeline action.
  try {
    const data = await call('core_calendar_get_calendar_events', {
      'events[courseids]': scope.map((course) => Number(course.id)).filter((id) => id > 0),
      'options[userevents]': 1,
      'options[siteevents]': 0,
      'options[timestart]': fromSeconds,
      'options[timeend]': toSeconds,
    })
    const calendar = mapCalendarEvents(data, scope, siteUrl)
    const warnings = hasMoodleWarnings(data)
    if (primary === null) {
      primary = calendar
      resolvedMode = 'calendar'
      if (diagnostics.calendar === 'action-fallback') {
        diagnostics.calendar = warnings ? 'action-fallback+partial' : 'action-fallback+ok'
      } else {
        diagnostics.calendar = warnings ? 'partial' : 'ok'
      }
    } else {
      supplementCalendarDeadlines(primary, calendar, entries)
      diagnostics.webworkCalendar = warnings ? 'partial' : 'ok'
    }
  } catch (error) {
    if (error instanceof HttpError && error.status === 401 &&
        (primary === null || error.moodleCode !== 'accessexception')) throw error
    if (primary === null) {
      primary = []
      resolvedMode = ''
      diagnostics.calendar = 'failed'
    } else {
      // A disabled optional calendar service must not erase a good timeline.
      diagnostics.webworkCalendar = diagnosticError(error)
    }
  }

  const events = entries !== null ? linkWebworkEvents(primary || [], entries) : (primary || [])
  return {
    mode: resolvedMode,
    diagnostics,
    events: mergeScheduleEvents(events, [], [], []),
  }
}
