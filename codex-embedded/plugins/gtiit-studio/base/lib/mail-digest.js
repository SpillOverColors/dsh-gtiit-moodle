/**
 * Pure, deterministic helpers for the local Outlook mail digest.
 *
 * Nothing in this module touches Outlook, the network, or the clock unless a
 * caller omits an explicit time argument. The digest contains only normalized
 * metadata and a short extractive summary. The full local message body is
 * never stored in the digest or sent to any remote service.
 */

import { analyzeMailLocally, cleanMailAnalysis } from './mail-ai.js'

export const DIGEST_WINDOW_HOURS = 24
export const DIGEST_CATCHUP_HOURS = 168
export const MAIL_CATEGORIES = Object.freeze(['action', 'deadline', 'course', 'event', 'notice', 'other'])
export const MAIL_PRIORITIES = Object.freeze(['high', 'normal', 'low'])

export const DEFAULT_MAIL_DIGEST_SETTINGS = Object.freeze({
  enabled: false,
  scheduleTime: '07:30',
  maxMessages: 30,
  retentionDays: 14,
  autoLaunchOutlook: true,
})

const HOUR_MS = 60 * 60 * 1000
const DAY_MS = 24 * HOUR_MS
const SHANGHAI_OFFSET_MS = 8 * HOUR_MS
const MAX_MESSAGES = 100
const MAX_RETENTION_DAYS = 365
const PREVIEW_LIMIT = 240
const DEFAULT_OPTIONS = Object.freeze({
  windowHours: DIGEST_WINDOW_HOURS,
  maxMessages: DEFAULT_MAIL_DIGEST_SETTINGS.maxMessages,
})

function finiteNumber(value) {
  if (typeof value === 'number') return Number.isFinite(value) ? value : null
  if (typeof value === 'string' && value.trim() !== '') {
    const number = Number(value)
    return Number.isFinite(number) ? number : null
  }
  return null
}

function clampInteger(value, fallback, min, max) {
  const number = finiteNumber(value)
  if (number === null) return fallback
  return Math.min(max, Math.max(min, Math.trunc(number)))
}

function toEpochMs(value, label) {
  let ms
  if (value instanceof Date) ms = value.getTime()
  else if (typeof value === 'number') ms = value
  else if (typeof value === 'string' && value.trim() !== '') ms = Date.parse(value)
  else ms = NaN
  if (!Number.isFinite(ms)) throw new RangeError(`${label} must be a valid date or epoch millisecond value`)
  return ms
}

function normalizeScheduleTime(value, fallback) {
  if (typeof value !== 'string') return fallback
  const match = /^(\d{1,2}):(\d{2})$/.exec(value.trim())
  if (!match) return fallback
  const hour = Number(match[1])
  const minute = Number(match[2])
  if (hour > 23 || minute > 59) return fallback
  return `${String(hour).padStart(2, '0')}:${String(minute).padStart(2, '0')}`
}

function normalizeSettingsFields(source, fallback) {
  const input = source && typeof source === 'object' && !Array.isArray(source) ? source : {}
  return {
    enabled: typeof input.enabled === 'boolean' ? input.enabled : fallback.enabled,
    scheduleTime: normalizeScheduleTime(input.scheduleTime, fallback.scheduleTime),
    maxMessages: clampInteger(input.maxMessages, fallback.maxMessages, 1, MAX_MESSAGES),
    retentionDays: clampInteger(input.retentionDays, fallback.retentionDays, 1, MAX_RETENTION_DAYS),
    autoLaunchOutlook: typeof input.autoLaunchOutlook === 'boolean'
      ? input.autoLaunchOutlook
      : fallback.autoLaunchOutlook,
  }
}

/**
 * Merge user input over previous settings. Invalid or missing fields keep the
 * previous valid value. maxMessages is clamped to 1..100 and retentionDays to
 * 1..365. The returned object is always a fresh plain object.
 *
 * @param {unknown} input
 * @param {Partial<typeof DEFAULT_MAIL_DIGEST_SETTINGS>} [previous]
 * @returns {{enabled:boolean,scheduleTime:string,maxMessages:number,retentionDays:number,autoLaunchOutlook:boolean}}
 */
export function normalizeMailDigestSettings(input, previous = DEFAULT_MAIL_DIGEST_SETTINGS) {
  const fallback = normalizeSettingsFields(previous, DEFAULT_MAIL_DIGEST_SETTINGS)
  return normalizeSettingsFields(input, fallback)
}

function shanghaiClock(epochMs) {
  const shifted = new Date(epochMs + SHANGHAI_OFFSET_MS)
  return {
    year: shifted.getUTCFullYear(),
    month: shifted.getUTCMonth(),
    day: shifted.getUTCDate(),
    hour: shifted.getUTCHours(),
    minute: shifted.getUTCMinutes(),
  }
}

function shanghaiSlotFor(year, month, day, hour, minute) {
  return Date.UTC(year, month, day, hour, minute, 0, 0) - SHANGHAI_OFFSET_MS
}

function scheduleParts(settings) {
  const time = normalizeScheduleTime(
    settings && typeof settings === 'object' ? settings.scheduleTime : undefined,
    DEFAULT_MAIL_DIGEST_SETTINGS.scheduleTime,
  )
  return { hour: Number(time.slice(0, 2)), minute: Number(time.slice(3, 5)) }
}

/**
 * The first Asia/Shanghai local HH:mm strictly after nowMs, returned as epoch
 * milliseconds. Shanghai has no daylight-saving transitions, so this uses a
 * fixed UTC+8 offset and does not depend on the host timezone.
 *
 * @param {Partial<typeof DEFAULT_MAIL_DIGEST_SETTINGS>} settings
 * @param {number|Date} nowMs
 * @returns {number}
 */
export function nextScheduledRun(settings, nowMs) {
  const now = toEpochMs(nowMs, 'nowMs')
  const { hour, minute } = scheduleParts(settings)
  const local = shanghaiClock(now)
  let candidate = shanghaiSlotFor(local.year, local.month, local.day, hour, minute)
  if (candidate <= now) candidate += DAY_MS
  return candidate
}

function latestScheduledSlot(settings, nowMs) {
  const now = toEpochMs(nowMs, 'nowMs')
  const { hour, minute } = scheduleParts(settings)
  const local = shanghaiClock(now)
  let candidate = shanghaiSlotFor(local.year, local.month, local.day, hour, minute)
  if (candidate > now) candidate -= DAY_MS
  return candidate
}

/**
 * Describe the daily schedule at one instant.
 *
 * - `slot` is the latest scheduled occurrence at or before now.
 * - `lastSlot` is the previous day's occurrence (`slot - 24h`).
 * - `due` is true when the digest is enabled and that latest slot is still
 *   within DIGEST_CATCHUP_HOURS. Because the schedule is daily, this horizon
 *   is normally satisfied; callers still combine it with stored run state.
 * - A disabled digest returns `{due:false, slot:null, lastSlot:null}`.
 *
 * `shouldRunDigest` below is the ready-made state check for a polling host.
 *
 * @param {Partial<typeof DEFAULT_MAIL_DIGEST_SETTINGS>} settings
 * @param {number|Date} nowMs
 */
export function mailScheduleState(settings, nowMs) {
  const normalized = normalizeMailDigestSettings(settings)
  if (!normalized.enabled) return { due: false, slot: null, lastSlot: null }
  const now = toEpochMs(nowMs, 'nowMs')
  const slot = latestScheduledSlot(normalized, now)
  return {
    due: now - slot <= DIGEST_CATCHUP_HOURS * HOUR_MS,
    slot,
    lastSlot: slot - DAY_MS,
  }
}

function handledSlotFromState(state) {
  if (typeof state === 'number') return finiteNumber(state)
  if (!state || typeof state !== 'object') return null
  for (const key of ['lastSlot', 'lastMailDigestSlot', 'lastDigestSlot', 'slot', 'lastRunAt', 'lastDigestAt']) {
    const number = finiteNumber(state[key])
    if (number !== null) return number
  }
  return null
}

/**
 * True when the enabled digest should run for the current daily slot.
 * `state` may be a number or an object holding `lastSlot` / `lastMailDigestSlot`
 * / `lastDigestSlot` / `slot` (or a last-run timestamp such as `lastRunAt`).
 * A slot is due until the stored value reaches `mailScheduleState(...).slot`.
 * The host should record that slot after a successful run, not before.
 *
 * @param {unknown} state
 * @param {Partial<typeof DEFAULT_MAIL_DIGEST_SETTINGS>} settings
 * @param {number|Date} nowMs
 * @returns {boolean}
 */
export function shouldRunDigest(state, settings, nowMs) {
  const schedule = mailScheduleState(settings, nowMs)
  if (!schedule.due) return false
  const handled = handledSlotFromState(state)
  return handled === null || handled < schedule.slot
}

// ---------------------------------------------------------------------------
// Deterministic bilingual classification
// ---------------------------------------------------------------------------

// Higher-specificity categories win: an "assignment deadline" is a deadline,
// not merely coursework. Matching order is deadline, action, event, course,
// notice, other. The `g` flag is deliberately never used on these shared RegExp
// objects, so `.test()` has no lastIndex state between calls.

const DEADLINE_EN = /\b(?:deadlines?|ddl|overdue|due|exams?|examinations?|quizzes?|midterms?|finals?|tests?|cut[\s-]?off|closing\s+date|last\s+day|submission\s+(?:deadline|closes?|date))\b/i
const DEADLINE_CN = /截止|截至|到期|过期|逾期|期限|最后期限|考试|补考|重考|测验|小测|期中|期末|随堂测|交作业|作业提交|提交截止/
const DUE_TO_ONLY = /\bdue\s+to\b/i

const HIGH_EN = /\b(?:urgent(?:ly)?|asap|immediately|immediate|important|critical|warning|alert|action\s+(?:required|needed)|final\s+(?:reminder|notice|call)|last\s+(?:reminder|chance|call)|time[\s-]?sensitive|expires?|expiring)\b/i
const HIGH_CN = /紧急|加急|立即|立刻|尽快|从速|务必|重要|最后通知|最后提醒|即将截止|即将到期|今天内|今日内|今晚之前|请于今日|请于今天|尽快处理/

const ACTION_EN = /\b(?:rsvp|sign[\s-]?up|register|registration|enrol|enroll|enrolment|enrollment|apply|application|nomination|nominate|survey|questionnaire|feedback|confirm|confirmation|submit|upload|reply|respond|booking|reservation|payment|pay\s+(?:now|online|fee)|fill\s+(?:in|out)|complete\s+(?:the|your)\s+form|action\s+(?:required|needed)|please\s+(?:confirm|complete|submit|reply|respond|register|sign|fill|verify|update|contact|check|review|provide|return|upload|book|pay|let\s+us\s+know)|kindly\s+(?:confirm|complete|submit|reply|respond|register))\b/i
const ACTION_CN = /请(?:您|你)?(?:尽快|于|在|先)?(?:确认|回复|提交|填写|登记|报名|注册|申请|办理|缴费|支付|领取|签署|完成|查看|参加|预约|核对|更新)|需要(?:您|你)|报名|登记|注册|申请|办理|填写|提交|问卷|调查|反馈|预约|缴费|支付|领取|签署|回复|确认|选课/

const COURSE_EN = /\b(?:courses?|classes?|grades?|grading|gpa|moodle|homework|assignments?|syllabi?|syllabus|tutorials?|labs?|laboratory|curriculum|transcripts?|semesters?|terms?|lecturers?|faculty|departments?|thesis|dissertation|credits?|coursework|lessons?|modules?|enrolments?|enrollments?|academic)\b/i
const COURSE_CN = /课程|课程表|课表|上课|课堂|教学|成绩|评分|学分|作业|实验|论文|毕设|毕业|学期|专业|学院|教务|学籍|考勤|请假|补课|调课|停课|教材|课件|答疑|选课|模块/

const EVENT_EN = /\b(?:events?|invites?|invitations?|seminars?|workshops?|webinars?|lectures?|talks?|colloquiums?|symposiums?|conferences?|forums?|ceremon(?:y|ies)|meetings?|orientation|open\s+day|career\s+fair|carnivals?|competitions?|contests?|hackathons?|gatherings?|concerts?|exhibitions?)\b/i
const EVENT_CN = /活动|邀请|讲座|研讨会|工作坊|论坛|会议|典礼|仪式|迎新|开放日|招聘会|宣讲会|比赛|竞赛|沙龙|分享会|晚会|演出|展览/

const NOTICE_EN = /\b(?:notices?|announcements?|reminders?|bulletins?|memos?|information|updates?|maintenance|closures?|closed|holidays?|schedules?|library|services?|systems?|office|hours|reschedul(?:e|ed|ing)|postpon(?:e|ed|ement)|cancel(?:led|ing|ation)?|power\s+outage|water\s+outage)\b/i
const NOTICE_CN = /通知|公告|提醒|温馨提示|停课|调课|安排|变更|维护|假期|图书馆|校园|系统|办公室|时间调整|延期|取消|停电|停水|放假|报到/

const LOW_EN = /\b(?:newsletters?|digests?|roundup|round-up|promotions?|promotional|marketing|advertisements?|advertising|unsubscribe|opt-out|weekly\s+update|monthly\s+roundup|event\s+recap)\b/i
const LOW_CN = /新闻简报|简报|周报|月报|推广|广告|营销|退订|活动回顾|精彩回顾|资讯速递/

function cleanedMetadata(message) {
  const source = message && typeof message === 'object' ? message : {}
  const text = (value) => String(value ?? '')
    .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F-\u009F]/g, ' ')
    .normalize('NFKC')
    .toLowerCase()
  return `${text(source.subject)}\n${text(source.preview)}\n${text(source.sender)}\n${text(String(source.body || '').slice(0, 6000))}`
}

/**
 * Deterministic, fully local mail summary.
 *
 * This is extractive (no model/network): it cleans the visible plain-text body,
 * scores sentences by study/action signals, keeps at most three key points in
 * their original order and extracts explicit to-do sentences. Only snippets
 * and the short summary survive in the digest; the body itself is discarded.
 */
export function summarizeMailBody(body, fallbackPreview = '') {
  const source = String(body || '').replace(/\r\n?/g, '\n').trim()
  if (!source) {
    const preview = plainText(fallbackPreview, PREVIEW_LIMIT)
    return { summary: preview, keyPoints: preview ? [preview] : [], actionItems: [], summarySource: 'preview' }
  }
  const plain = source
    .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F-\u009F]/g, ' ')
    .replace(/[ \t]+/g, ' ')
    .replace(/[ \t]*\n[ \t]*/g, '\n')
    .replace(/\n{3,}/g, '\n\n')
    .trim()
  const noise = /^(?:(?:dear|hi|hello|greetings|good\s+(?:morning|afternoon|evening))\b|(?:亲爱的|您好|你好|各位|同学们|敬爱的))[\s\S]{0,80}$/i
  const closing = /^(?:(?:best|kind|warm)\s+(?:regards|wishes)|regards|sincerely|thanks|thank\s+you|cheers|sent\s+from|this\s+(?:email|message)\s+(?:was|is)|unsubscribe|confidentiality|disclaimer|此致|敬礼|祝好|谢谢|退订|本邮件|免责声明)[\s\S]{0,80}$/i
  const sentences = []
  for (const rawLine of plain.split(/\n+/)) {
    const line = rawLine.trim().replace(/^(?:[-•*·▪◦]|\d+[.)、])\s*/, '').trim()
    if (!line) continue
    const parts = line.split(/(?<=[.!?。！？])\s+|(?<=[；;])\s*/u).map((part) => part.trim()).filter(Boolean)
    for (const part of parts) {
      const cleaned = plainText(part, 600)
      if (cleaned.length < 10 || noise.test(cleaned) || closing.test(cleaned)) continue
      if (sentences.some((entry) => entry.text === cleaned)) continue
      sentences.push({ text: cleaned, index: sentences.length })
    }
  }
  if (sentences.length === 0) {
    const preview = plainText(plain || fallbackPreview, PREVIEW_LIMIT)
    return { summary: preview, keyPoints: preview ? [preview] : [], actionItems: [], summarySource: preview ? 'body' : 'none' }
  }
  const scoreSentence = (sentence) => {
    const text = sentence.text
    let score = 0
    if (DEADLINE_EN.test(text.replace(DUE_TO_ONLY, ' ')) || DEADLINE_CN.test(text)) score += 4
    if (HIGH_EN.test(text) || HIGH_CN.test(text)) score += 3
    if (ACTION_EN.test(text) || ACTION_CN.test(text)) score += 2
    if (EVENT_EN.test(text) || EVENT_CN.test(text)) score += 2
    if (COURSE_EN.test(text) || COURSE_CN.test(text)) score += 2
    if (/\b(?:january|february|march|april|may|june|july|august|september|october|november|december|mon(?:day)?|tue(?:sday)?|wed(?:nesday)?|thu(?:rsday)?|fri(?:day)?|sat(?:urday)?|sun(?:day)?)\b|\d{1,2}[:：]\d{2}|\d{1,2}[月\/.-]\d{1,2}/i.test(text)) score += 1
    if (/\b(?:please|must|should|required?|complete|submit|register|confirm|reply|RSVP|attend|join)\b|请|务必|需要|提交|报名|确认|回复|参加|截止|地点|时间|星期|今天|明天/i.test(text)) score += 1
    if (/https?:\/\/\S+/i.test(text)) score += 0.25
    if (sentence.index === 0) score += 0.5
    return score
  }
  for (const sentence of sentences) sentence.score = scoreSentence(sentence)
  // Keep sentences near the top when scores tie, but never reorder the final
  // summary: email context often depends on chronological order.
  const ranked = sentences.slice().sort((a, b) => b.score - a.score || a.index - b.index)
  const chosen = ranked.slice(0, 3).sort((a, b) => a.index - b.index)
  const keyPoints = []
  for (const sentence of chosen) {
    if (keyPoints.length >= 3) break
    const snippet = plainText(sentence.text, 180)
    if (snippet && !keyPoints.includes(snippet)) keyPoints.push(snippet)
  }
  const summary = plainText(chosen.map((sentence) => sentence.text).join(' '), 420)
  const actionItems = []
  for (const sentence of sentences) {
    if (actionItems.length >= 3) break
    if (sentence.score >= 3) {
      const snippet = plainText(sentence.text, 200)
      if (snippet && !actionItems.includes(snippet)) actionItems.push(snippet)
    }
  }
  return { summary, keyPoints, actionItems, summarySource: 'body' }
}

function matchesDeadline(text) {
  return DEADLINE_EN.test(text.replace(DUE_TO_ONLY, ' ')) || DEADLINE_CN.test(text)
}

/**
 * Classify one mail item from sender, subject and preview only.
 *
 * Categories: action, deadline, course, event, notice, other.
 * Priorities: high (deadlines/exams/urgent wording), low (newsletters and
 * promotional roundups), otherwise normal. Rules are deterministic bilingual
 * keyword matches; no model or randomness is involved.
 *
 * @param {{sender?:string,subject?:string,preview?:string}} message
 * @returns {{category:'action'|'deadline'|'course'|'event'|'notice'|'other',priority:'high'|'normal'|'low'}}
 */
export function classifyMail(message) {
  const text = cleanedMetadata(message)
  let category = 'other'
  if (matchesDeadline(text)) category = 'deadline'
  else if (ACTION_EN.test(text) || ACTION_CN.test(text)) category = 'action'
  else if (EVENT_EN.test(text) || EVENT_CN.test(text)) category = 'event'
  else if (COURSE_EN.test(text) || COURSE_CN.test(text)) category = 'course'
  else if (NOTICE_EN.test(text) || NOTICE_CN.test(text)) category = 'notice'

  let priority = 'normal'
  if (category === 'deadline' || HIGH_EN.test(text) || HIGH_CN.test(text)) priority = 'high'
  else if (LOW_EN.test(text) || LOW_CN.test(text)) priority = 'low'
  return { category, priority }
}

// ---------------------------------------------------------------------------
// Digest construction
// ---------------------------------------------------------------------------

function plainText(value, maxLength = 400) {
  if (value === null || value === undefined) return ''
  return String(value)
    .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F-\u009F]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, maxLength)
}

function idText(value, index) {
  const text = plainText(value, 200)
  return text || `mail-${index + 1}`
}

/**
 * Parse a mail timestamp deterministically. Epoch milliseconds, Date objects
 * and timezone-bearing date strings are accepted. A timezone-less ISO-like
 * value is interpreted in Asia/Shanghai; anything else unparseable is null.
 */
function parseMailTimestamp(value) {
  let ms = NaN
  if (value instanceof Date) ms = value.getTime()
  else if (typeof value === 'number') ms = value
  else if (typeof value === 'string') {
    let text = value.trim()
    if (text === '') return null
    const zoneLess = /^(\d{4})-(\d{2})-(\d{2})(?:[T ](\d{2}):(\d{2})(?::(\d{2})(?:\.(\d{1,9}))?)?)?$/.exec(text)
    if (zoneLess) {
      const [, year, month, day, hour = '00', minute = '00', second = '00', fraction = '0'] = zoneLess
      const millis = `${fraction}000`.slice(0, 3)
      text = `${year}-${month}-${day}T${hour}:${minute}:${second}.${millis}+08:00`
    }
    ms = Date.parse(text)
  }
  return Number.isFinite(ms) ? ms : null
}

function compareIds(left, right) {
  return left < right ? -1 : left > right ? 1 : 0
}

function emptyCounts(keys) {
  return Object.fromEntries(keys.map((key) => [key, 0]))
}

function normalizedErrorText(error) {
  if (error && typeof error === 'object' && 'message' in error) return plainText(error.message, 300)
  return plainText(error, 300)
}

/**
 * Build one deterministic digest from reader messages.
 *
 * Known `receivedAt` values are included only when
 * `nowMs - windowHours <= receivedAt <= nowMs` (both boundaries inclusive).
 * Messages with a missing or unparseable date are retained with
 * `receivedAt:null, dateUnknown:true` and a DATE_UNKNOWN warning, rather than
 * silently looking like an empty inbox. Known stale or future-dated records
 * are excluded.
 *
 * Returned counts describe the final, possibly truncated messages:
 * - total: raw input length; included: returned message count
 * - truncated: eligible messages were dropped by maxMessages
 * - counts: per-category counts; priorities: per-priority counts
 * - unread / unreadCount: unread count among returned messages (both aliases)
 * - warnings: source error strings plus DATE_UNKNOWN caveats (plain strings)
 *
 * Sorting is priority desc (high > normal > low), then receivedAt desc, with
 * unknown dates after dated mail at the same priority and id asc as tiebreak.
 * Output fields are plain text only; no HTML is returned.
 *
 * @param {Array<object>} messages
 * @param {{windowHours?:number, nowMs?:number, maxMessages?:number, generatedAt?:number|string|Date, errors?:unknown, rangeStartMs?:number, rangeEndMs?:number}} [options]
 */
export function buildMailDigest(messages, options = {}) {
  const opts = options && typeof options === 'object' ? options : {}
  const now = toEpochMs(opts.nowMs === undefined ? Date.now() : opts.nowMs, 'nowMs')
  const generatedMs = opts.generatedAt === undefined ? now : toEpochMs(opts.generatedAt, 'generatedAt')
  const windowNumber = finiteNumber(opts.windowHours)
  const windowHours = windowNumber !== null && windowNumber > 0
    ? windowNumber
    : DEFAULT_OPTIONS.windowHours
  const limit = clampInteger(opts.maxMessages, DEFAULT_OPTIONS.maxMessages, 1, MAX_MESSAGES)
  const rangeStart = finiteNumber(opts.rangeStartMs)
  const rangeEnd = finiteNumber(opts.rangeEndMs)
  const explicitRange = opts.rangeStartMs !== undefined || opts.rangeEndMs !== undefined
  if (explicitRange && (rangeStart === null || rangeEnd === null || rangeStart <= 0 || rangeEnd <= rangeStart)) {
    throw new RangeError('rangeStartMs and rangeEndMs must define a non-empty historical period')
  }
  const windowStart = explicitRange ? rangeStart : now - windowHours * HOUR_MS
  const windowEnd = explicitRange ? rangeEnd : now
  const effectiveWindowHours = explicitRange ? (rangeEnd - rangeStart) / HOUR_MS : windowHours
  const rawMessages = Array.isArray(messages) ? messages : []
  const candidates = []

  for (let index = 0; index < rawMessages.length; index += 1) {
    const raw = rawMessages[index]
    const source = raw && typeof raw === 'object' && !Array.isArray(raw) ? raw : {}
    const id = idText(source.id, index)
    const sender = plainText(source.sender, 200)
    const subject = plainText(source.subject, 300)
    const preview = plainText(source.preview, PREVIEW_LIMIT)
    const unread = source.unread === true
    const receivedMs = parseMailTimestamp(source.receivedAt)
    if (receivedMs !== null && (receivedMs < windowStart || (explicitRange ? receivedMs >= windowEnd : receivedMs > windowEnd))) continue

    const body = typeof source.body === 'string' ? source.body.trim() : ''
    const classified = classifyMail({ sender, subject, preview, body })
    const candidate = {
      id,
      sender,
      subject,
      receivedMs,
      preview,
      unread,
      hasAttachment: source.hasAttachment === true,
      category: classified.category,
      priority: classified.priority,
    }
    if (body) candidate.analysis = analyzeMailLocally({
      subject,
      preview,
      body,
      category: candidate.category,
      priority: candidate.priority,
    })
    if (body) {
      const brief = summarizeMailBody(body, preview)
      candidate.summary = brief.summary
      candidate.keyPoints = brief.keyPoints
      if (brief.actionItems.length > 0) candidate.actionItems = brief.actionItems
      candidate.summarySource = brief.summarySource
    } else if (source.bodyUnavailable === true) {
      candidate.bodyUnavailable = true
    }
    candidates.push(candidate)
  }

  const priorityRank = { high: 3, normal: 2, low: 1 }
  candidates.sort((left, right) => {
    const byPriority = priorityRank[right.priority] - priorityRank[left.priority]
    if (byPriority !== 0) return byPriority
    if (left.receivedMs !== null && right.receivedMs !== null) {
      const byDate = right.receivedMs - left.receivedMs
      if (byDate !== 0) return byDate
    } else if (left.receivedMs !== null) {
      return -1
    } else if (right.receivedMs !== null) {
      return 1
    }
    return compareIds(left.id, right.id)
  })

  const selected = candidates.slice(0, limit)
  const counts = emptyCounts(MAIL_CATEGORIES)
  const priorities = emptyCounts(MAIL_PRIORITIES)
  let unreadCount = 0
  const messagesOut = []
  const dateWarnings = []

  const suppliedAnalyses = opts.analyses && typeof opts.analyses === 'object' ? opts.analyses : null
  for (const item of selected) {
    counts[item.category] += 1
    priorities[item.priority] += 1
    if (item.unread) unreadCount += 1
    const receivedAt = item.receivedMs === null ? null : new Date(item.receivedMs).toISOString()
    const output = {
      id: item.id,
      sender: item.sender,
      subject: item.subject,
      receivedAt,
      preview: item.preview,
      unread: item.unread,
      category: item.category,
      priority: item.priority,
    }
    if (item.receivedMs === null) {
      output.dateUnknown = true
      dateWarnings.push(`DATE_UNKNOWN: message ${item.id} has no reliable received date; it is included as an uncertain item.`)
    }
    if (item.hasAttachment) output.hasAttachment = true
    if (item.summary) output.summary = item.summary
    if (item.keyPoints && item.keyPoints.length > 0) output.keyPoints = item.keyPoints
    if (item.actionItems && item.actionItems.length > 0) output.actionItems = item.actionItems
    if (item.summarySource) output.summarySource = item.summarySource
    if (item.bodyUnavailable) output.bodyUnavailable = true
    if (item.analysis) {
      const supplied = suppliedAnalyses ? cleanMailAnalysis(suppliedAnalyses[item.id]) : null
      output.analysis = supplied && supplied.summary ? supplied : item.analysis
    }
    messagesOut.push(output)
  }

  const warnings = []
  const errorList = Array.isArray(opts.errors)
    ? opts.errors
    : (opts.errors === undefined || opts.errors === null ? [] : [opts.errors])
  for (const error of errorList) {
    const text = normalizedErrorText(error)
    if (text) warnings.push(`SOURCE_ERROR: ${text}`)
  }
  warnings.push(...dateWarnings)
  if (Array.isArray(opts.analysisWarnings)) {
    for (const warning of opts.analysisWarnings) {
      const text = normalizedErrorText(warning)
      if (text) warnings.push(text)
    }
  }

  const digest = {
    version: 1,
    generatedAt: new Date(generatedMs).toISOString(),
    windowHours: effectiveWindowHours,
    total: rawMessages.length,
    included: messagesOut.length,
    unread: unreadCount,
    messages: messagesOut,
    counts,
    unreadCount,
    priorities,
    truncated: candidates.length > selected.length,
    warnings,
  }
  if (explicitRange) {
    digest.rangeStartAt = new Date(windowStart).toISOString()
    digest.rangeEndAt = new Date(windowEnd).toISOString()
  }
  return digest
}
