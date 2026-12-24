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
  assert.equal(downgraded.analysisCache, undefined)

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

test('Studio only uses local summaries, even with an injected model',async t=>{
 const dir=await mkdtemp(join(tmpdir(),'gtiit-local-'))
 t.after(()=>rm(dir,{recursive:true,force:true}))
 const clock=Date.now()
 let calls=0
 const service=createService({credentials,settingsFile:join(dir,'settings.json'),nowMs:()=>clock,
 outlookReader:{async readInbox(){return {messages:[message('m1',clock-HOUR,'Physics homework deadline')],warnings:[]}}},
 fetchImpl:async()=>{calls++;throw Error('network')},mailModelRunner:{resolve(){calls++},stream(){calls++}}})
 await service.setMailSettings({analysis:{provider:'openai'},mailAiKey:'fake'})
 const result=await service.runMailDigest({automatic:false})
 assert.equal(result.ok,true)
 assert.equal(result.digest.messages[0].analysis.source,'local')
 assert.equal(calls,0)
 assert.equal(service.testMailAnalysis,undefined)
 assert.equal(service.getMail().analysis,undefined)
})
