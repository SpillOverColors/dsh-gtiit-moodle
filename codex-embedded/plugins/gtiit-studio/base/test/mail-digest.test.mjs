import test from 'node:test'
import assert from 'node:assert/strict'

import {
  DEFAULT_MAIL_DIGEST_SETTINGS,
  DIGEST_CATCHUP_HOURS,
  DIGEST_WINDOW_HOURS,
  MAIL_CATEGORIES,
  MAIL_PRIORITIES,
  buildMailDigest,
  classifyMail,
  mailScheduleState,
  nextScheduledRun,
  normalizeMailDigestSettings,
  shouldRunDigest,
  summarizeMailBody,
} from '../lib/mail-digest.js'

const HOUR = 60 * 60 * 1000

function classify(overrides) {
  // Keep the neutral sender free of classification keywords (e.g. "test").
  return classifyMail({ sender: 'Colleague', subject: '', preview: '', ...overrides })
}

test('digest constants are the documented immutable defaults', () => {
  assert.equal(DIGEST_WINDOW_HOURS, 24)
  assert.equal(DIGEST_CATCHUP_HOURS, 168)
  assert.deepEqual(DEFAULT_MAIL_DIGEST_SETTINGS, {
    enabled: false,
    scheduleTime: '07:30',
    maxMessages: 30,
    retentionDays: 14,
    autoLaunchOutlook: true,
  })
  assert.equal(Object.isFrozen(DEFAULT_MAIL_DIGEST_SETTINGS), true)
  assert.deepEqual(MAIL_CATEGORIES, ['action', 'deadline', 'course', 'event', 'notice', 'other'])
  assert.deepEqual(MAIL_PRIORITIES, ['high', 'normal', 'low'])
  assert.equal(Object.isFrozen(MAIL_CATEGORIES), true)
  assert.equal(Object.isFrozen(MAIL_PRIORITIES), true)
})

test('normalizeMailDigestSettings merges valid fields and clamps numeric limits', () => {
  const normalized = normalizeMailDigestSettings({
    enabled: true,
    scheduleTime: ' 7:05 ',
    maxMessages: '500',
    retentionDays: 0,
    autoLaunchOutlook: false,
    unknownField: 'ignored',
  })
  assert.deepEqual(normalized, {
    enabled: true,
    scheduleTime: '07:05',
    maxMessages: 100,
    retentionDays: 1,
    autoLaunchOutlook: false,
  })
  assert.equal(Object.hasOwn(normalized, 'unknownField'), false)
  assert.notEqual(normalized, DEFAULT_MAIL_DIGEST_SETTINGS)

  assert.deepEqual(normalizeMailDigestSettings(null), { ...DEFAULT_MAIL_DIGEST_SETTINGS })
  assert.deepEqual(normalizeMailDigestSettings('not-an-object'), { ...DEFAULT_MAIL_DIGEST_SETTINGS })
  assert.deepEqual(normalizeMailDigestSettings([]), { ...DEFAULT_MAIL_DIGEST_SETTINGS })
  assert.equal(normalizeMailDigestSettings({ maxMessages: 999 }).maxMessages, 100)
  assert.equal(normalizeMailDigestSettings({ maxMessages: 12.9 }).maxMessages, 12)
  assert.equal(normalizeMailDigestSettings({ retentionDays: 999 }).retentionDays, 365)
  assert.equal(normalizeMailDigestSettings({ retentionDays: 14.8 }).retentionDays, 14)
  assert.equal(normalizeMailDigestSettings({ scheduleTime: '7:05' }).scheduleTime, '07:05')
  assert.equal(normalizeMailDigestSettings({ scheduleTime: '00:00' }).scheduleTime, '00:00')
})

test('normalizeMailDigestSettings keeps previous valid values for invalid input fields', () => {
  const previous = {
    enabled: true,
    scheduleTime: '21:15',
    maxMessages: 12,
    retentionDays: 7,
    autoLaunchOutlook: false,
  }
  const normalized = normalizeMailDigestSettings({
    enabled: 'yes',
    scheduleTime: '24:00',
    maxMessages: Number.NaN,
    retentionDays: 'many',
    autoLaunchOutlook: 1,
  }, previous)
  assert.deepEqual(normalized, previous)
  assert.notEqual(normalized, previous)

  for (const scheduleTime of ['7:5', '7', '12:60', 'noon', '', 730, null]) {
    assert.equal(
      normalizeMailDigestSettings({ scheduleTime }, previous).scheduleTime,
      '21:15',
      `scheduleTime: ${String(scheduleTime)}`,
    )
  }
  for (const maxMessages of ['many', null, undefined, {}, Infinity]) {
    assert.equal(
      normalizeMailDigestSettings({ maxMessages }, previous).maxMessages,
      12,
      `maxMessages: ${String(maxMessages)}`,
    )
  }
  // A missing or invalid previous object falls back to the exported defaults.
  const fromBadPrevious = normalizeMailDigestSettings({ enabled: true }, { scheduleTime: 'bad' })
  assert.deepEqual(fromBadPrevious, { ...DEFAULT_MAIL_DIGEST_SETTINGS, enabled: true })
})

test('nextScheduledRun uses Asia/Shanghai local time and is strictly after now', () => {
  const beforeSlot = Date.parse('2026-12-18T22:00:00.000Z') // 06:00 in Shanghai
  const todaySlot = Date.parse('2026-12-18T23:30:00.000Z') // 07:30 in Shanghai
  const tomorrowSlot = Date.parse('2026-12-19T23:30:00.000Z')
  const settings = { scheduleTime: '07:30' }

  assert.equal(nextScheduledRun(settings, beforeSlot), todaySlot)
  assert.equal(nextScheduledRun(settings, todaySlot), tomorrowSlot)
  assert.equal(nextScheduledRun(settings, todaySlot - 1), todaySlot)
  assert.equal(nextScheduledRun(settings, todaySlot + 1), tomorrowSlot)
  assert.equal(nextScheduledRun(settings, new Date('2026-12-19T00:00:00.000Z')), tomorrowSlot)

  // A non-default time later the same Shanghai day.
  const evening = Date.parse('2026-12-19T12:00:00.000Z') // 20:00 in Shanghai
  assert.equal(nextScheduledRun({ scheduleTime: '23:59' }, evening), Date.parse('2026-12-19T15:59:00.000Z'))
  // Year rollover in Shanghai happens at 16:00 UTC on December 31.
  const newYear = Date.parse('2026-12-31T16:00:00.000Z') // 2027-01-01 00:00 Shanghai
  assert.equal(nextScheduledRun({ scheduleTime: '00:00' }, newYear), Date.parse('2027-01-01T16:00:00.000Z'))
})

test('mailScheduleState exposes the latest slot and due flag', () => {
  const disabled = mailScheduleState({ enabled: false, scheduleTime: '07:30' }, Date.parse('2026-12-19T00:00:00Z'))
  assert.deepEqual(disabled, { due: false, slot: null, lastSlot: null })

  const settings = { enabled: true, scheduleTime: '07:30' }
  const beforeToday = mailScheduleState(settings, Date.parse('2026-12-18T22:00:00Z'))
  assert.deepEqual(beforeToday, {
    due: true,
    slot: Date.parse('2026-12-17T23:30:00.000Z'),
    lastSlot: Date.parse('2026-12-16T23:30:00.000Z'),
  })

  const atToday = mailScheduleState(settings, Date.parse('2026-12-18T23:30:00Z'))
  assert.deepEqual(atToday, {
    due: true,
    slot: Date.parse('2026-12-18T23:30:00.000Z'),
    lastSlot: Date.parse('2026-12-17T23:30:00.000Z'),
  })
  assert.equal(atToday.slot - atToday.lastSlot, 24 * HOUR)
})

test('shouldRunDigest fires once per scheduled slot and never while disabled', () => {
  const now = Date.parse('2026-12-19T00:00:00.000Z')
  const settings = { enabled: true, scheduleTime: '07:30' }
  const slot = mailScheduleState(settings, now).slot

  assert.equal(shouldRunDigest(null, settings, now), true)
  assert.equal(shouldRunDigest({}, settings, now), true)
  assert.equal(shouldRunDigest(slot - 1, settings, now), true)
  assert.equal(shouldRunDigest(slot, settings, now), false)
  assert.equal(shouldRunDigest({ lastSlot: slot }, settings, now), false)
  assert.equal(shouldRunDigest({ lastSlot: slot - 1 }, settings, now), true)
  assert.equal(shouldRunDigest({ lastMailDigestSlot: slot }, settings, now), false)
  assert.equal(shouldRunDigest({ lastDigestSlot: slot }, settings, now), false)
  assert.equal(shouldRunDigest({ slot }, settings, now), false)
  assert.equal(shouldRunDigest({ lastRunAt: slot }, settings, now), false)
  assert.equal(shouldRunDigest({ lastRunAt: slot - 1 }, settings, now), true)
  assert.equal(shouldRunDigest({ lastDigestAt: slot }, settings, now), false)
  assert.equal(shouldRunDigest(null, { ...settings, enabled: false }, now), false)
})

test('classifyMail recognizes high-priority deadlines in English and Chinese', () => {
  assert.deepEqual(classify({ subject: 'Final exam schedule published' }), {
    category: 'deadline',
    priority: 'high',
  })
  assert.deepEqual(classify({ subject: 'Assignment DDL extended' }), {
    category: 'deadline',
    priority: 'high',
  })
  assert.deepEqual(classify({ subject: '作业提交截止提醒', preview: '请按时完成' }), {
    category: 'deadline',
    priority: 'high',
  })
  assert.deepEqual(classify({ subject: '期末考试安排' }), {
    category: 'deadline',
    priority: 'high',
  })
})

test('classifyMail separates action, event, course, notice and other categories', () => {
  const cases = [
    [{ subject: 'Please confirm your attendance', preview: 'Reply to this message.' }, 'action', 'normal'],
    [{ subject: '请于本周五前填写报名表', preview: '谢谢。' }, 'action', 'normal'],
    [{ subject: 'Invitation: AI research seminar', preview: 'Join us in the auditorium.' }, 'event', 'normal'],
    [{ subject: 'Moodle homework grades posted', preview: 'Assignment 3 results are available.' }, 'course', 'normal'],
    [{ subject: '图书馆开放时间通知', preview: '新的开放时间已生效。' }, 'notice', 'normal'],
    [{ subject: 'Unclassified lunch menu', preview: 'Rice or noodles today.' }, 'other', 'normal'],
    [{}, 'other', 'normal'],
  ]
  for (const [mail, category, priority] of cases) {
    assert.deepEqual(classify(mail), { category, priority }, `subject: ${mail.subject || '(empty)'}`)
  }
  assert.deepEqual(classifyMail(null), { category: 'other', priority: 'normal' })
  assert.deepEqual(classifyMail(undefined), { category: 'other', priority: 'normal' })
})

test('classifyMail elevates urgent/important wording and demotes newsletters', () => {
  assert.deepEqual(classify({ subject: 'URGENT: Action required', preview: 'Please submit the form' }), {
    category: 'action',
    priority: 'high',
  })
  assert.deepEqual(classify({ subject: '紧急通知：请尽快确认', preview: '务必今天内回复' }), {
    category: 'action',
    priority: 'high',
  })
  assert.deepEqual(classify({ subject: 'Important library notice', preview: 'Opening hours change.' }), {
    category: 'notice',
    priority: 'high',
  })
  assert.deepEqual(classify({ subject: 'Weekly newsletter', preview: 'Unsubscribe here.' }), {
    category: 'other',
    priority: 'low',
  })
  assert.deepEqual(classify({ subject: 'Moodle weekly digest', preview: 'Course roundup' }), {
    category: 'course',
    priority: 'low',
  })
  assert.deepEqual(classify({ subject: '校园活动周报', preview: '精彩回顾，可退订' }), {
    category: 'event',
    priority: 'low',
  })
  // "due to" is a reason, not a deadline.
  assert.deepEqual(classify({ subject: 'Room update', preview: 'The change is due to weather.' }), {
    category: 'notice',
    priority: 'normal',
  })
})

test('classifyMail is deterministic and only uses sender, subject and preview', () => {
  const mail = {
    sender: 'Registrar <registrar@example.edu>',
    subject: 'Exam deadline reminder',
    preview: 'Please read carefully.',
    extraBody: 'urgent newsletter seminar homework',
  }
  const first = classifyMail(mail)
  assert.deepEqual(first, { category: 'deadline', priority: 'high' })
  for (let i = 0; i < 10; i += 1) assert.deepEqual(classifyMail(mail), first)
  assert.deepEqual(classifyMail({ ...mail, extraBody: undefined }), first)
})

test('buildMailDigest filters the window, sorts by priority then date, and counts returned mail', () => {
  const now = Date.parse('2026-12-19T12:00:00.000Z')
  const start = now - 24 * HOUR
  const messages = [
    {
      id: 'a-deadline',
      sender: 'Registrar',
      subject: 'Exam deadline tomorrow',
      preview: 'Submit your form.',
      receivedAt: '2026-12-19T09:00:00.000Z',
      unread: true,
      hasAttachment: true,
    },
    {
      id: 'b-action',
      sender: 'Student Affairs',
      subject: 'URGENT: Please confirm attendance',
      preview: '',
      receivedAt: '2026-12-19T10:00:00.000Z',
      unread: false,
    },
    {
      id: 'c-course',
      sender: 'Course team',
      subject: 'Moodle homework grades',
      preview: '',
      receivedAt: '2026-12-19T08:00:00.000Z',
      unread: true,
    },
    {
      id: 'd-event',
      sender: 'Events',
      subject: 'AI seminar invitation',
      preview: '',
      receivedAt: '2026-12-19T11:00:00.000Z',
      unread: false,
    },
    {
      id: 'e-notice',
      sender: 'Library',
      subject: 'Library hours announcement',
      preview: '',
      receivedAt: '2026-12-19T01:00:00.000Z',
      unread: false,
    },
    {
      id: 'f-promo',
      sender: 'News',
      subject: 'Weekly newsletter',
      preview: 'Unsubscribe at any time.',
      receivedAt: '2026-12-19T11:30:00.000Z',
      unread: false,
    },
    {
      id: 'g-unknown',
      sender: 'Colleague',
      subject: 'Hello from a colleague',
      preview: 'I am away until Monday.',
      receivedAt: null,
      unread: false,
    },
    {
      id: 'h-invalid',
      sender: 'Colleague',
      subject: 'Miscellaneous note',
      preview: 'No reliable date here.',
      receivedAt: 'not-a-date',
      unread: false,
    },
    {
      id: 'stale',
      sender: 'Old',
      subject: 'Old course homework',
      preview: '',
      receivedAt: new Date(start - 1).toISOString(),
      unread: true,
    },
    {
      id: 'future',
      sender: 'Future',
      subject: 'Future course homework',
      preview: '',
      receivedAt: new Date(now + 1).toISOString(),
      unread: true,
    },
    {
      id: 'start-boundary',
      sender: 'Library',
      subject: 'Welcome notice',
      preview: 'At the inclusive window start.',
      receivedAt: new Date(start).toISOString(),
      unread: false,
    },
    {
      id: 'end-boundary',
      sender: 'IT',
      subject: 'System maintenance notice',
      preview: 'At the inclusive window end.',
      receivedAt: new Date(now).toISOString(),
      unread: false,
    },
  ]

  const digest = buildMailDigest(messages, { nowMs: now })
  assert.equal(digest.version, 1)
  assert.equal(digest.generatedAt, new Date(now).toISOString())
  assert.equal(digest.windowHours, 24)
  assert.equal(digest.total, 12)
  assert.equal(digest.included, 10)
  assert.equal(digest.messages.length, 10)
  assert.equal(digest.truncated, false)
  assert.equal(digest.unread, 2)
  assert.equal(digest.unreadCount, 2)
  assert.deepEqual(digest.messages.map((entry) => entry.id), [
    'b-action',
    'a-deadline',
    'end-boundary',
    'd-event',
    'c-course',
    'e-notice',
    'start-boundary',
    'g-unknown',
    'h-invalid',
    'f-promo',
  ])
  assert.deepEqual(digest.counts, {
    action: 1,
    deadline: 1,
    course: 1,
    event: 1,
    notice: 3,
    other: 3,
  })
  assert.deepEqual(digest.priorities, { high: 2, normal: 7, low: 1 })
  assert.deepEqual(digest.messages[0], {
    id: 'b-action',
    sender: 'Student Affairs',
    subject: 'URGENT: Please confirm attendance',
    receivedAt: '2026-12-19T10:00:00.000Z',
    preview: '',
    unread: false,
    category: 'action',
    priority: 'high',
  })
  assert.equal(digest.messages[1].hasAttachment, true)
  assert.equal(Object.hasOwn(digest.messages[0], 'hasAttachment'), false)

  const unknown = digest.messages.find((entry) => entry.id === 'g-unknown')
  assert.equal(unknown.receivedAt, null)
  assert.equal(unknown.dateUnknown, true)
  const invalid = digest.messages.find((entry) => entry.id === 'h-invalid')
  assert.equal(invalid.receivedAt, null)
  assert.equal(invalid.dateUnknown, true)
  assert.equal(digest.warnings.length, 2)
  assert.match(digest.warnings[0], /^DATE_UNKNOWN: message g-unknown /)
  assert.match(digest.warnings[1], /^DATE_UNKNOWN: message h-invalid /)
  assert.equal(digest.messages.some((entry) => entry.id === 'stale' || entry.id === 'future'), false)
})

test('buildMailDigest treats timezone-less receivedAt values as Asia/Shanghai', () => {
  const now = Date.parse('2026-12-19T12:00:00.000Z')
  const digest = buildMailDigest([
    {
      id: 'zoneless',
      sender: 'Library',
      subject: 'Welcome notice',
      preview: '',
      receivedAt: '2026-12-18T20:00:00',
      unread: false,
    },
  ], { nowMs: now, windowHours: 24 })
  assert.equal(digest.included, 1)
  assert.equal(digest.messages[0].receivedAt, '2026-12-18T12:00:00.000Z')
  assert.equal(Object.hasOwn(digest.messages[0], 'dateUnknown'), false)
  assert.deepEqual(digest.warnings, [])
})

test('buildMailDigest truncates after sorting and counts only returned messages', () => {
  const now = Date.parse('2026-12-19T12:00:00.000Z')
  const messages = [
    {
      id: 'm1',
      sender: 'Registrar',
      subject: 'Exam deadline',
      preview: '',
      receivedAt: new Date(now - HOUR).toISOString(),
      unread: true,
    },
    {
      id: 'm2',
      sender: 'Course team',
      subject: 'Moodle homework grades',
      preview: '',
      receivedAt: new Date(now - 2 * HOUR).toISOString(),
      unread: true,
    },
    {
      id: 'm3',
      sender: 'Library',
      subject: 'Library notice',
      preview: '',
      receivedAt: new Date(now - 3 * HOUR).toISOString(),
      unread: true,
    },
    {
      id: 'm4',
      sender: 'Colleague',
      subject: 'Hello',
      preview: '',
      receivedAt: null,
      unread: true,
    },
  ]
  const digest = buildMailDigest(messages, { nowMs: now, maxMessages: 2, generatedAt: '2026-12-19T12:05:00Z' })
  assert.equal(digest.generatedAt, '2026-12-19T12:05:00.000Z')
  assert.equal(digest.total, 4)
  assert.equal(digest.included, 2)
  assert.equal(digest.truncated, true)
  assert.deepEqual(digest.messages.map((entry) => entry.id), ['m1', 'm2'])
  assert.equal(digest.unreadCount, 2)
  assert.equal(digest.unread, 2)
  assert.deepEqual(digest.counts, {
    action: 0,
    deadline: 1,
    course: 1,
    event: 0,
    notice: 0,
    other: 0,
  })
  assert.deepEqual(digest.priorities, { high: 1, normal: 1, low: 0 })
  assert.deepEqual(digest.warnings, [])

  const clamped = buildMailDigest(messages, { nowMs: now, maxMessages: 0 })
  assert.equal(clamped.included, 1)
  assert.equal(clamped.truncated, true)
  assert.equal(clamped.messages[0].id, 'm1')
})

test('buildMailDigest keeps missing and invalid dates with a caveat instead of dropping them', () => {
  const now = Date.parse('2026-12-19T12:00:00.000Z')
  const digest = buildMailDigest([
    { id: 'no-date', sender: 'A', subject: 'Hello', preview: '', receivedAt: null, unread: true },
    { id: 'bad-date', sender: 'B', subject: 'Hello', preview: '', receivedAt: 'yesterday-ish', unread: false },
    { id: 'missing-date', sender: 'C', subject: 'Hello', preview: '', unread: false },
  ], { nowMs: now })
  assert.equal(digest.total, 3)
  assert.equal(digest.included, 3)
  assert.equal(digest.truncated, false)
  assert.deepEqual(digest.messages.map((entry) => entry.id), ['bad-date', 'missing-date', 'no-date'])
  for (const entry of digest.messages) {
    assert.equal(entry.receivedAt, null)
    assert.equal(entry.dateUnknown, true)
    assert.equal(entry.category, 'other')
    assert.equal(entry.priority, 'normal')
  }
  assert.equal(digest.unreadCount, 1)
  assert.equal(digest.warnings.length, 3)
  for (const warning of digest.warnings) assert.match(warning, /^DATE_UNKNOWN: /)
})

test('buildMailDigest normalizes plain metadata and omits optional flags unless true', () => {
  const now = Date.parse('2026-12-19T12:00:00.000Z')
  const digest = buildMailDigest([
    {
      id: '  padded-id  ',
      sender: 'S'.repeat(250),
      subject: 'T'.repeat(350),
      preview: '  P'.repeat(300),
      receivedAt: now - 1000,
      unread: 1,
      hasAttachment: 'true',
    },
    {
      id: '',
      sender: null,
      subject: undefined,
      preview: null,
      receivedAt: new Date(now - 2000),
      unread: true,
      hasAttachment: true,
    },
  ], { nowMs: now })
  assert.equal(digest.included, 2)
  assert.deepEqual(digest.messages.map((entry) => entry.id), ['padded-id', 'mail-2'])
  const first = digest.messages[0]
  assert.equal(first.sender.length, 200)
  assert.equal(first.subject.length, 300)
  assert.equal(first.preview.length, 240)
  assert.equal(first.unread, false)
  assert.equal(Object.hasOwn(first, 'hasAttachment'), false)
  assert.equal(first.receivedAt, new Date(now - 1000).toISOString())
  const second = digest.messages[1]
  assert.equal(second.sender, '')
  assert.equal(second.subject, '')
  assert.equal(second.preview, '')
  assert.equal(second.unread, true)
  assert.equal(second.hasAttachment, true)
  assert.equal(second.receivedAt, new Date(now - 2000).toISOString())
  assert.equal(digest.messages.every((entry) => typeof entry.preview === 'string'), true)
})

test('buildMailDigest returns well-formed empty output and source error warnings', () => {
  const now = Date.parse('2026-12-19T12:00:00.000Z')
  const empty = buildMailDigest(undefined, { nowMs: now })
  assert.deepEqual(empty, {
    version: 1,
    generatedAt: new Date(now).toISOString(),
    windowHours: 24,
    total: 0,
    included: 0,
    unread: 0,
    messages: [],
    counts: { action: 0, deadline: 0, course: 0, event: 0, notice: 0, other: 0 },
    unreadCount: 0,
    priorities: { high: 0, normal: 0, low: 0 },
    truncated: false,
    warnings: [],
  })

  const withErrors = buildMailDigest([], {
    nowMs: now,
    errors: [new Error('outlook unavailable'), '   ', { message: 'read failed' }, 'plain failure'],
  })
  assert.deepEqual(withErrors.warnings, [
    'SOURCE_ERROR: outlook unavailable',
    'SOURCE_ERROR: read failed',
    'SOURCE_ERROR: plain failure',
  ])
  assert.equal(withErrors.included, 0)

  const single = buildMailDigest([], { nowMs: now, errors: 'single source error' })
  assert.deepEqual(single.warnings, ['SOURCE_ERROR: single source error'])

  const digest = buildMailDigest([
    { id: 'one', sender: 'A', subject: 'Hello', preview: '', receivedAt: new Date(now).toISOString(), unread: false },
    { id: 'two', sender: 'B', subject: 'Hello', preview: '', receivedAt: new Date(now - 2 * HOUR).toISOString(), unread: false },
  ], { nowMs: now, windowHours: 1, maxMessages: 30 })
  assert.equal(digest.included, 1)
  assert.equal(digest.messages[0].id, 'one')
  assert.equal(digest.total, 2)
})

test('summarizeMailBody is local, deterministic, extractive and drops greetings/disclaimers', () => {
  const body = [
    'Dear students,',
    '',
    'The Physics homework 9 deadline is Friday at 23:59. Please submit your solutions before the deadline.',
    'This week we studied angular momentum and its conservation.',
    'The tutorial will be held in room SC-110 on Wednesday at 14:00.',
    'Please bring your questions to the tutorial.',
    '',
    'Best regards,',
    'Physics teaching team',
    'Unsubscribe from these notices.',
  ].join('\n')
  const one = summarizeMailBody(body, 'ignored preview')
  const two = summarizeMailBody(body, 'ignored preview')
  assert.deepEqual(one, two)
  assert.equal(one.summarySource, 'body')
  assert.match(one.summary, /homework 9 deadline/i)
  assert.match(one.summary, /tutorial/i)
  assert.doesNotMatch(one.summary, /Dear students|Best regards|Unsubscribe/)
  assert.ok(one.keyPoints.length >= 1 && one.keyPoints.length <= 3)
  assert.ok(one.actionItems.length >= 1 && one.actionItems.length <= 3)
  assert.ok(one.summary.length <= 420)
  assert.equal(one.keyPoints.every((line) => line.length <= 180), true)

  const empty = summarizeMailBody('', 'Short preview only')
  assert.deepEqual(empty, { summary: 'Short preview only', keyPoints: ['Short preview only'], actionItems: [], summarySource: 'preview' })
})

test('buildMailDigest adds concise summary fields only when plain body exists and never copies HTML/body', () => {
  const now = Date.parse('2026-12-19T12:00:00.000Z')
  const digest = buildMailDigest([
    {
      id: 'with-body', sender: 'GTIIT Teaching Team', subject: 'Course update',
      preview: 'Open the message for details.', receivedAt: new Date(now - HOUR).toISOString(), unread: true,
      body: 'Please complete the physics lab report before the deadline on Monday 23:59. The lab sessions are in room B102.',
      html: '<script>do not copy</script>',
    },
    { id: 'no-body', sender: 'GTIIT Teaching Team', subject: 'Course update', preview: 'Nothing else', receivedAt: new Date(now - 2 * HOUR).toISOString(), unread: false, bodyUnavailable: true },
  ], { nowMs: now })
  const summarized = digest.messages.find((entry) => entry.id === 'with-body')
  const missing = digest.messages.find((entry) => entry.id === 'no-body')
  assert.equal(Object.hasOwn(summarized, 'body'), false)
  assert.equal(Object.hasOwn(summarized, 'html'), false)
  assert.equal(summarized.summarySource, 'body')
  assert.match(summarized.summary, /lab report before the deadline/i)
  assert.ok(Array.isArray(summarized.keyPoints) && summarized.keyPoints.length > 0)
  assert.ok(Array.isArray(summarized.actionItems) && summarized.actionItems.length > 0)
  assert.equal(Object.hasOwn(missing, 'summary'), false)
  assert.equal(missing.bodyUnavailable, true)
})

test('buildMailDigest accepts an explicit historical range with inclusive start and exclusive end', () => {
  const start = Date.parse('2026-12-17T10:00:00+08:00')
  const end = start + 48 * 60 * 60 * 1000
  const mk = (id, at) => ({ id, sender: 'GTIIT Moodle', subject: 'Course notice', preview: 'A course message.', receivedAt: new Date(at).toISOString() })
  const digest = buildMailDigest([mk('at-start', start), mk('middle', end - 1), mk('at-end', end), mk('before', start - 1)], {
    rangeStartMs: start,
    rangeEndMs: end,
    nowMs: end + 24 * 60 * 60 * 1000,
  })
  assert.equal(digest.windowHours, 48)
  assert.equal(digest.rangeStartAt, new Date(start).toISOString())
  assert.equal(digest.rangeEndAt, new Date(end).toISOString())
  assert.deepEqual(digest.messages.map((item) => item.id).sort(), ['at-start', 'middle'])
  assert.throws(() => buildMailDigest([], { rangeStartMs: start, rangeEndMs: start }), /non-empty historical period/)
})
