import test from 'node:test'
import assert from 'node:assert/strict'
import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'

import { createService } from '../index.js'
import { mailScheduleState, shouldRunDigest, DIGEST_WINDOW_HOURS, DIGEST_CATCHUP_HOURS } from '../lib/mail-digest.js'
import { OutlookError } from '../lib/outlook-local.js'

const HOUR = 3600 * 1000
const credentials = {
  readRecord: async () => undefined,
  modifyRecord: async () => undefined,
  deleteRecord: async () => undefined,
}

function message(id, at, subject) {
  return {
    id,
    sender: 'GTIIT Moodle <noreply@example.invalid>',
    subject,
    preview: 'Please complete Homework 9 before the deadline.',
    receivedAt: new Date(at).toISOString(),
    unread: true,
    hasAttachment: false,
    // The reader may expose the text and HTML. Only the short local summary
    // may be persisted; the original fields must never be copied into settings.
    body: 'Please complete Homework 9 before the deadline. The class will review the solutions this Friday.',
    html: '<p>DO NOT STORE HTML</p>',
  }
}

async function waitFor(predicate, timeoutMs = 1500) {
  const start = Date.now()
  while (!predicate()) {
    if (Date.now() - start > timeoutMs) throw new Error('test condition was not reached in time')
    await new Promise((resolve) => setTimeout(resolve, 10))
  }
}

test('mail digest is opt-in, manual run stores whitelisted metadata and a short summary only, and automatic run records its slot', async (t) => {
  const temp = await mkdtemp(join(tmpdir(), 'gtiit-mail-host-'))
  t.after(() => rm(temp, { recursive: true, force: true }))
  const settingsFile = join(temp, 'gtiit-settings.json')
  let clock = Date.parse('2026-12-19T00:00:00Z') // Shanghai 08:00, after the 07:30 slot
  const calls = []
  let fail = false
  const outlookReader = {
    async readInbox(options) {
      calls.push(options)
      if (fail) throw new OutlookError('OUTLOOK_NOT_RUNNING')
      return {
        messages: [
          message('m1', clock - HOUR, 'Physics homework deadline'),
          message('m0', clock - 40 * HOUR, 'Older mail outside the manual window'),
        ],
        warnings: [],
      }
    },
  }
  const service = createService({
    config: { siteUrl: 'https://moodle.gtiit.edu.cn/moodle' },
    credentials,
    settingsFile,
    nowMs: () => clock,
    outlookReader,
  })

  const initial = service.getMail()
  assert.equal(initial.settings.enabled, false)
  assert.deepEqual(initial.digests, [])
  assert.equal(shouldRunDigest(initial.lastSlot, initial.settings, clock), false)
  assert.equal(calls.length, 0)

  const saved = await service.setMailSettings({ enabled: true, scheduleTime: '07:30', maxMessages: 5, retentionDays: 7, autoLaunchOutlook: false })
  assert.equal(saved.settings.enabled, true)
  assert.equal(saved.settings.scheduleTime, '07:30')
  assert.equal(shouldRunDigest(initial.lastSlot, saved.settings, clock), true)

  // Manual runs are always available and use a 24-hour window; they do not mark the scheduled slot handled.
  const manual = await service.runMailDigest({ automatic: false })
  assert.equal(manual.ok, true)
  assert.equal(manual.digest.included, 1)
  assert.equal(calls[0].windowHours, DIGEST_WINDOW_HOURS)
  assert.equal(calls[0].allowLaunch, false)
  assert.equal(manual.mail.lastSlot, 0)
  assert.equal(manual.mail.digests.length, 1)
  assert.match(manual.mail.digests[0].id, /^mail-/)
  assert.equal(manual.mail.digests[0].messages[0].receivedAt, new Date(clock - HOUR).toISOString())
  const persistedRaw = await readFile(settingsFile, 'utf8')
  const persistedMessage = JSON.parse(persistedRaw).mail.digests[0].messages[0]
  assert.equal(Object.hasOwn(persistedMessage, 'body'), false)
  assert.equal(Object.hasOwn(persistedMessage, 'html'), false)
  assert.equal(persistedRaw.includes('DO NOT STORE HTML'), false)
  assert.match(persistedMessage.summary, /Homework 9.*deadline/)
  assert.ok(persistedMessage.keyPoints.length > 0)
  assert.ok(persistedMessage.summary.length <= 420)

  // An automatic run uses the 7-day catch-up window and stores the exact scheduled slot on success.
  const automatic = await service.runMailDigest({ automatic: true })
  assert.equal(automatic.ok, true)
  assert.equal(calls[1].windowHours, DIGEST_CATCHUP_HOURS)
  const state = mailScheduleState(saved.settings, clock)
  assert.equal(automatic.mail.lastSlot, state.slot)
  assert.equal(shouldRunDigest(automatic.mail.lastSlot, saved.settings, clock), false)

  // A failure is recorded in full but must not consume the slot, so the next check can retry.
  clock += 24 * HOUR
  fail = true
  const failed = await service.runMailDigest({ automatic: true })
  assert.equal(failed.ok, false)
  assert.match(failed.error, /Outlook/)
  assert.equal(failed.mail.lastSlot, state.slot)
  assert.ok(failed.mail.lastError)
  assert.equal(shouldRunDigest(failed.mail.lastSlot, saved.settings, clock), true)
  fail = false
  const retried = await service.runMailDigest({ automatic: true })
  assert.equal(retried.ok, true)
  assert.equal(retried.mail.lastError, '')
  assert.equal(retried.mail.lastSlot, mailScheduleState(saved.settings, clock).slot)
  assert.equal(retried.mail.digests.length, 3)
})

test('historical mail digests use an explicit half-open range and old-version history is discarded on upgrade', async (t) => {
  const temp = await mkdtemp(join(tmpdir(), 'gtiit-mail-history-'))
  t.after(() => rm(temp, { recursive: true, force: true }))
  const settingsFile = join(temp, 'gtiit-settings.json')
  const startMs = Date.parse('2026-12-17T10:00:00+08:00')
  const endMs = Date.parse('2026-12-19T10:00:00+08:00')
  const clock = Date.parse('2026-12-19T02:30:00Z')
  const old = {
    mail: {
      version: 2,
      lastSlot: 0,
      digests: [{ generatedAt: new Date(clock).toISOString(), messages: [{ preview: 'old-version-digest' }] }],
      analysisCache: { stale: { version: 1 } },
    },
  }
  await writeFile(settingsFile, JSON.stringify(old))
  const calls = []
  const outlookReader = {
    async readInbox(options) {
      calls.push(options)
      return {
        messages: [
          message('inside', startMs + 3600 * 1000, 'Physics homework deadline'),
          message('at-start', startMs, 'Inside at inclusive start'),
          message('too-old', startMs - 1, 'Outside before start'),
          message('at-end', endMs, 'Outside at exclusive end'),
        ],
        warnings: [],
      }
    },
  }
  const service = createService({
    config: { siteUrl: 'https://moodle.gtiit.edu.cn/moodle' },
    credentials,
    settingsFile,
    nowMs: () => clock,
    outlookReader,
  })
  assert.deepEqual(service.getMail().digests, [])
  const result = await service.runMailDigest({ automatic: false, range: { rangeStartMs: startMs, rangeEndMs: endMs } })
  assert.equal(result.ok, true)
  assert.equal(calls[0].rangeStartMs, startMs)
  assert.equal(calls[0].rangeEndMs, endMs)
  assert.equal(calls[0].windowHours, 48)
  assert.equal(result.digest.windowHours, 48)
  assert.equal(result.digest.rangeStartAt, new Date(startMs).toISOString())
  assert.equal(result.digest.rangeEndAt, new Date(endMs).toISOString())
  assert.deepEqual(result.digest.messages.map((item) => item.id).sort(), ['at-start', 'inside'])
  assert.equal(result.mail.lastSlot, 0)
  const downgraded = JSON.parse(await readFile(settingsFile, 'utf8')).mail
  assert.equal(downgraded.version, 3)
  assert.equal(downgraded.digests.some((item) => item.messages.some((mail) => mail.preview === 'old-version-digest')), false)
  assert.deepEqual(downgraded.analysisCache, {})

  const deleted = await service.deleteMailDigest(result.digest.id)
  assert.equal(deleted.ok, true)
  assert.equal(deleted.removed, true)
  assert.equal(deleted.mail.digests.length, 0)
  const cleared = await service.clearMailDigests()
  assert.equal(cleared.ok, true)
  assert.deepEqual(cleared.mail.digests, [])
})

test('mail scheduler stays idle while disabled and runs once per due slot', async (t) => {
  const temp = await mkdtemp(join(tmpdir(), 'gtiit-mail-timer-'))
  t.after(() => rm(temp, { recursive: true, force: true }))
  let clock = Date.parse('2026-12-19T00:00:00Z')
  let calls = 0
  const service = createService({
    config: { siteUrl: 'https://moodle.gtiit.edu.cn/moodle' },
    credentials,
    settingsFile: join(temp, 'gtiit-settings.json'),
    nowMs: () => clock,
    outlookReader: {
      async readInbox() {
        calls += 1
        return { messages: [message('m1', clock - HOUR, 'Course update')], warnings: [] }
      },
    },
  })
  try {
    service.startMailScheduler(0)
    await new Promise((resolve) => setTimeout(resolve, 80))
    assert.equal(calls, 0)
    service.stopMailScheduler()

    await service.setMailSettings({ enabled: true, scheduleTime: '07:30' })
    service.startMailScheduler(0)
    await waitFor(() => calls === 1 && service.getMail().lastSlot > 0)
    await new Promise((resolve) => setTimeout(resolve, 80))
    assert.equal(calls, 1)
    service.stopMailScheduler()

    // Next day's slot is processed once by a fresh scheduler start, and only once.
    clock += 24 * HOUR
    service.startMailScheduler(0)
    await waitFor(() => calls === 2 && service.getMail().lastSlot === mailScheduleState({ enabled: true, scheduleTime: '07:30' }, clock).slot)
    await new Promise((resolve) => setTimeout(resolve, 80))
    assert.equal(calls, 2)
    assert.equal(service.getMail().digests.length, 2)
  } finally {
    service.stopMailScheduler()
  }
})

test('DSH model bridge uses the selected conversation model for manual runs, stores only verified Chinese summary fields, and tests without raw mail', async (t) => {
  const temp = await mkdtemp(join(tmpdir(), 'gtiit-mail-dsh-'))
  t.after(() => rm(temp, { recursive: true, force: true }))
  const clock = Date.parse('2026-12-19T00:00:00Z')
  const settingsFile = join(temp, 'gtiit-settings.json')
  let sessionSeen = null
  let streamRequests = 0
  let seen = null
  const payload = {
    summary: '作业 9 需在截止前完成，周五课堂将讲评。',
    summaryEvidence: 'Please complete Homework 9 before the deadline.',
    keyPoints: [{ text: '周五课堂将讲评作业', evidence: 'The class will review the solutions this Friday.' }],
    actionItems: [{ text: '在截止前完成 Homework 9', evidence: 'Please complete Homework 9 before the deadline.' }],
    deadlines: [],
    needsReply: false,
  }
  const bridge = {
    async resolve(sessionId) {
      sessionSeen = sessionId
      return sessionId === 'offline-session' ? null : { provider: 'provider-test', model: 'chat-model-test', reasoningEffort: 'high' }
    },
    stream(request) {
      streamRequests += 1
      seen = request
      const emailText = request.messages[1].content[0].text
      const sample = emailText.includes('Python programming assignment')
      const samplePayload = {
        summary: 'Python 编程作业周五 23:59 截止，需提交实验报告并在周四前回复确认。',
        summaryEvidence: 'the Python programming assignment is due on Friday, 20 December at 23:59.',
        keyPoints: [],
        actionItems: [{ text: '周五 23:59 前提交编程作业和实验报告', evidence: 'Please submit your work on Moodle.' }],
        deadlines: [{ text: '12 月 20 日周五 23:59 截止', evidence: 'due on Friday, 20 December at 23:59' }],
        needsReply: true,
      }
      return (async function* () {
        yield { type: 'text-delta', text: JSON.stringify(sample ? samplePayload : payload) }
        yield { type: 'finish', reason: { kind: 'stop' } }
      })()
    },
  }
  const service = createService({
    config: { siteUrl: 'https://moodle.gtiit.edu.cn/moodle' },
    credentials,
    settingsFile,
    nowMs: () => clock,
    outlookReader: {
      async readInbox() {
        return { messages: [message('m1', clock - HOUR, 'Physics homework deadline')], warnings: [] }
      },
    },
    mailModelRunner: bridge,
  })
  const manual = await service.runMailDigest({ automatic: false, sessionId: 'session-test' })
  assert.equal(sessionSeen, 'session-test')
  assert.deepEqual(manual.engine, { source: 'dsh', provider: 'provider-test', model: 'chat-model-test' })
  assert.equal(seen.provider, 'provider-test')
  assert.equal(seen.model, 'chat-model-test')
  assert.equal(seen.reasoningEffort, 'high')
  assert.match(seen.messages[0].content[0].text, /简体中文/)
  const mail = manual.digest.messages[0].analysis
  assert.equal(mail.source, 'dsh')
  assert.equal(mail.modelProvider, 'provider-test')
  assert.equal(mail.model, 'chat-model-test')
  assert.equal(mail.verified, true)
  assert.match(mail.summary, /作业 9/)
  const persisted = await readFile(settingsFile, 'utf8')
  assert.ok(mail.summary.length <= 420)
  assert.equal(persisted.includes('DO NOT STORE HTML'), false)
  assert.equal(Object.hasOwn(JSON.parse(persisted).mail.digests[0].messages[0], 'body'), false)
  assert.equal(service.getMail().dshModelBridgeAvailable, true)

  const tested = await service.testMailAnalysis({ sessionId: 'session-test' })
  assert.equal(tested.ok, true)
  assert.equal(tested.source, 'dsh')
  assert.equal(tested.model, 'chat-model-test')
  assert.match(tested.sample.summary, /Python 编程作业/)
  assert.equal(streamRequests, 2)
  const noModel = await service.testMailAnalysis({ sessionId: 'offline-session' })
  assert.equal(noModel.ok, false)
  assert.equal(noModel.errorCode, 'DSH_MODEL_UNAVAILABLE')
  await assert.rejects(service.runMailDigest({ automatic: false, sessionId: 'offline-session' }), (error) => error.status === 502 && /DSH 当前没有可用的模型/.test(error.message))
  // A failed automatic run records the real reason and never silently submits to another provider.
  const auto = await service.runMailDigest({ automatic: true, sessionId: 'offline-session' })
  assert.equal(auto.ok, false)
  assert.match(auto.error, /DSH 当前没有可用的模型/)
})
