import test from 'node:test'
import assert from 'node:assert/strict'
import { EventEmitter } from 'node:events'
import { PassThrough } from 'node:stream'

import {
  DEFAULT_OUTLOOK_RETRY_DELAYS_MS,
  DEFAULT_OUTLOOK_SCRIPT_PATH,
  OUTLOOK_APP_URI,
  OUTLOOK_ERROR_CODES,
  OutlookError,
  createOutlookReader,
  parseOutlookOutput,
} from '../lib/outlook-local.js'

function message(overrides = {}) {
  return {
    id: 'mail-1',
    sender: 'Registrar',
    subject: 'Course notice',
    receivedAt: '2026-12-18T08:00:00.000Z',
    preview: 'A short preview',
    unread: true,
    ...overrides,
  }
}

function successPayload(messages = [message()], warnings = []) {
  return JSON.stringify({ ok: true, messages, warnings })
}

function unavailablePayload() {
  return JSON.stringify({ ok: false, code: 'OUTLOOK_UNAVAILABLE', message: 'Outlook is not running.' })
}

/**
 * Build a fake child_process.spawn. `responder` returns a small plan for each
 * call; nothing here launches PowerShell, explorer, or Outlook.
 */
function fakeSpawn(responder = () => ({ stdout: successPayload() })) {
  const calls = []
  const spawnImpl = (command, args, options) => {
    const child = new EventEmitter()
    child.stdout = new PassThrough()
    child.stderr = new PassThrough()
    child.killCalls = 0
    child.kill = () => {
      child.killCalls += 1
      return true
    }
    const call = { command, args, options, child }
    calls.push(call)
    const plan = responder({ index: calls.length - 1, command, args, options, child }) || {}
    if (plan.throwSync) throw plan.throwSync
    setImmediate(() => {
      if (plan.error) {
        child.emit('error', plan.error)
        return
      }
      if (plan.stdout !== undefined) child.stdout.write(plan.stdout)
      if (plan.stderr !== undefined) child.stderr.write(plan.stderr)
      if (plan.close !== false) {
        child.emit('close', plan.code === undefined ? 0 : plan.code, plan.signal || null)
      }
    })
    return child
  }
  return { spawnImpl, calls }
}

function hasCode(code) {
  return (error) => {
    assert.ok(error instanceof OutlookError)
    assert.equal(error.code, code)
    return true
  }
}

test('parseOutlookOutput parses valid UTF-8 JSON and normalizes metadata', () => {
  const raw = {
    ok: true,
    messages: [
      {
        id: ' m-1 ',
        sender: '  Registrar  ',
        subject: 'Exam\u0000 schedule',
        receivedAt: '2026-12-18T16:00:00+08:00',
        preview: 'Line one\n\nline two',
        unread: true,
        hasAttachment: true,
      },
      {
        sender: 'Library',
        subject: 'No reliable date',
        receivedAt: null,
        receivedText: '昨天 16:44',
        preview: 'Pickup notice',
        unread: 1,
        hasAttachment: 'yes',
      },
    ],
    warnings: [' list partially readable ', '', 7],
  }
  const parsed = parseOutlookOutput(`\uFEFF ${JSON.stringify(raw)}\n`)
  assert.equal(parsed.ok, true)
  assert.deepEqual(parsed.warnings, ['list partially readable', '7'])
  assert.equal(parsed.messages.length, 2)
  assert.deepEqual(parsed.messages[0], {
    id: 'm-1',
    sender: 'Registrar',
    subject: 'Exam schedule',
    receivedAt: '2026-12-18T08:00:00.000Z',
    preview: 'Line one line two',
    unread: true,
    hasAttachment: true,
  })
  assert.deepEqual(parsed.messages[1], {
    id: 'mail-2',
    sender: 'Library',
    subject: 'No reliable date',
    receivedAt: null,
    receivedText: '昨天 16:44',
    preview: 'Pickup notice',
    unread: false,
  })
})

test('parseOutlookOutput accepts Buffers and an empty successful inbox', () => {
  const parsed = parseOutlookOutput(Buffer.from(successPayload([]), 'utf8'))
  assert.deepEqual(parsed, { ok: true, messages: [], warnings: [] })
})

test('parseOutlookOutput keeps a bounded plain-text body only when readable and preserves unavailable state', () => {
  const raw = {
    ok: true,
    messages: [
      message({
        id: 'body-mail',
        subject: 'Homework update',
        body: '  Dear class,\r\n\r\n\r\nPlease submit Homework 9 before Friday.\u0000  \r\nThanks.  ',
      }),
      message({ id: 'no-body', sender: 'Registrar', subject: 'List-only', bodyUnavailable: true }),
      message({ id: 'empty-body', sender: 'Library', subject: 'Empty', body: '   \u0000  ' }),
    ],
    warnings: [],
  }
  const parsed = parseOutlookOutput(JSON.stringify(raw))
  assert.equal(parsed.messages[0].body, 'Dear class,\n\nPlease submit Homework 9 before Friday.\nThanks.')
  assert.equal(Object.hasOwn(parsed.messages[0], 'bodyUnavailable'), false)
  assert.equal(Object.hasOwn(parsed.messages[0], 'html'), false)
  assert.equal(Object.hasOwn(parsed.messages[1], 'body'), false)
  assert.equal(parsed.messages[1].bodyUnavailable, true)
  assert.equal(Object.hasOwn(parsed.messages[2], 'body'), false)
  assert.equal(Object.hasOwn(parsed.messages[2], 'bodyUnavailable'), false)
  const long = parseOutlookOutput(successPayload([message({ body: 'A'.repeat(20000) })]))
  assert.equal(long.messages[0].body.length, 12000)
})

test('parseOutlookOutput rejects empty, malformed, and wrong-shaped output as OUTLOOK_PARSE', () => {
  const invalidInputs = [
    '',
    '   \n',
    '\uFEFF',
    '{',
    'not json',
    'null',
    '[]',
    'null',
    JSON.stringify({ ok: true }),
    JSON.stringify({ ok: true, messages: 'none' }),
    JSON.stringify({ ok: true, messages: [null] }),
    JSON.stringify({ ok: true, messages: [], warnings: 'not an array' }),
    JSON.stringify({ ok: 'yes', messages: [] }),
  ]
  for (const input of invalidInputs) {
    assert.throws(() => parseOutlookOutput(input), hasCode('OUTLOOK_PARSE'), `input: ${input}`)
  }

  const secret = 'private-mailbox@example.com'
  assert.throws(
    () => parseOutlookOutput(`{"ok":true,"messages":[${secret}]`),
    (error) => {
      assert.equal(error.code, 'OUTLOOK_PARSE')
      assert.equal(error.message.includes(secret), false)
      assert.equal(error.message.includes('messages'), false)
      return true
    },
  )
  for (const value of [null, undefined, 42, {}]) {
    assert.throws(() => parseOutlookOutput(value), hasCode('OUTLOOK_PARSE'))
  }
})

test('parseOutlookOutput maps structured failures and redacts email addresses', () => {
  assert.throws(
    () => parseOutlookOutput(JSON.stringify({
      ok: false,
      code: 'OUTLOOK_UNAVAILABLE',
      message: 'No window for student@example.com',
    })),
    (error) => {
      assert.equal(error.code, 'OUTLOOK_UNAVAILABLE')
      assert.match(error.message, /\[redacted-email\]/)
      assert.equal(error.message.includes('student@example.com'), false)
      return true
    },
  )
  for (const code of OUTLOOK_ERROR_CODES) {
    assert.throws(
      () => parseOutlookOutput(JSON.stringify({ ok: false, code, message: 'failure' })),
      hasCode(code),
    )
  }
  assert.throws(
    () => parseOutlookOutput(JSON.stringify({ ok: false, code: 'SOMETHING_UNKNOWN' })),
    hasCode('OUTLOOK_READ_FAILED'),
  )
  assert.throws(
    () => parseOutlookOutput(JSON.stringify({ ok: false })),
    hasCode('OUTLOOK_READ_FAILED'),
  )
})

test('unsupported platforms fail before spawning or launching', async () => {
  const { spawnImpl, calls } = fakeSpawn()
  const reader = createOutlookReader({
    platform: 'linux',
    spawnImpl,
    launchApp: async () => {
      throw new Error('must not be called')
    },
  })
  assert.equal(reader.isSupported(), false)
  await assert.rejects(reader.readInbox(), hasCode('UNSUPPORTED_PLATFORM'))
  assert.deepEqual(await reader.launch(), { ok: false, code: 'UNSUPPORTED_PLATFORM' })
  assert.equal(calls.length, 0)
})

test('readInbox spawns PowerShell with an exact argument array and no shell', async () => {
  const payload = { ok: true, messages: [message({ subject: 'Welcome' })], warnings: [] }
  const { spawnImpl, calls } = fakeSpawn(() => ({ stdout: JSON.stringify(payload) }))
  const env = { PATH: 'C:\\Windows\\System32', TEST_MARKER: 'outlook-test' }
  const scriptPath = 'C:\\plugin dir\\scripts\\read-outlook.ps1'
  const reader = createOutlookReader({
    platform: 'win32',
    spawnImpl,
    scriptPath,
    env,
    timeoutMs: 500,
    maxBuffer: 64 * 1024,
    nowMs: () => 123,
  })
  assert.equal(reader.isSupported(), true)
  const result = await reader.readInbox({ maxMessages: 7, windowHours: 12 })
  assert.equal(result.ok, true)
  assert.equal(result.messages[0].subject, 'Welcome')
  assert.equal(calls.length, 1)
  assert.equal(calls[0].command, 'powershell.exe')
  assert.deepEqual(calls[0].args, [
    '-NoProfile',
    '-NonInteractive',
    '-ExecutionPolicy',
    'Bypass',
    '-File',
    scriptPath,
    '-MaxMessages',
    '7',
    '-WindowHours',
    '12',
  ])
  assert.equal(calls[0].options.shell, false)
  assert.equal(calls[0].options.windowsHide, true)
  assert.equal(calls[0].options.env, env)
  assert.deepEqual(calls[0].options.stdio, ['ignore', 'pipe', 'pipe'])
  assert.equal(calls[0].child.killCalls, 0)
  assert.equal(DEFAULT_OUTLOOK_SCRIPT_PATH.endsWith('scripts\\read-outlook.ps1'), true)
})

test('readInbox clamps requested limits before passing them to the script', async () => {
  const { spawnImpl, calls } = fakeSpawn()
  const reader = createOutlookReader({ platform: 'win32', spawnImpl, scriptPath: 'reader.ps1' })
  await reader.readInbox({ maxMessages: 0, windowHours: 999 })
  await reader.readInbox({ maxMessages: 999, windowHours: -5 })
  assert.deepEqual(calls[0].args.slice(-4), ['-MaxMessages', '1', '-WindowHours', '168'])
  assert.deepEqual(calls[1].args.slice(-4), ['-MaxMessages', '100', '-WindowHours', '1'])
})

test('parse failures from exit-zero, malformed output are not an empty inbox', async () => {
  const secret = 'raw-private-mail-body@example.com'
  const { spawnImpl, calls } = fakeSpawn(({ index }) => (
    index === 0 ? { stdout: secret } : { stdout: JSON.stringify({ ok: true, messages: [] }) }
  ))
  const reader = createOutlookReader({ platform: 'win32', spawnImpl, scriptPath: 'reader.ps1' })
  await assert.rejects(
    reader.readInbox(),
    (error) => {
      assert.equal(error.code, 'OUTLOOK_PARSE')
      assert.equal(error.message.includes(secret), false)
      return true
    },
  )
  assert.equal(calls.length, 1)
  // The same reader can still return a real empty inbox on a valid response.
  assert.deepEqual(await reader.readInbox(), { ok: true, messages: [], warnings: [] })
})

test('a timed-out PowerShell read rejects with OUTLOOK_TIMEOUT and kills the child', async () => {
  const { spawnImpl, calls } = fakeSpawn(() => ({ close: false }))
  const reader = createOutlookReader({
    platform: 'win32',
    spawnImpl,
    scriptPath: 'reader.ps1',
    timeoutMs: 25,
  })
  await assert.rejects(reader.readInbox(), hasCode('OUTLOOK_TIMEOUT'))
  assert.equal(calls.length, 1)
  assert.equal(calls[0].child.killCalls, 1)
})

test('spawn errors distinguish missing PowerShell from generic read failures', async () => {
  const missing = fakeSpawn(() => ({
    error: Object.assign(new Error('spawn powershell.exe ENOENT'), { code: 'ENOENT' }),
  }))
  await assert.rejects(
    createOutlookReader({ platform: 'win32', spawnImpl: missing.spawnImpl, scriptPath: 'reader.ps1' }).readInbox(),
    hasCode('OUTLOOK_NOT_INSTALLED'),
  )

  const denied = fakeSpawn(() => ({ error: Object.assign(new Error('spawn EACCES'), { code: 'EACCES' }) }))
  await assert.rejects(
    createOutlookReader({ platform: 'win32', spawnImpl: denied.spawnImpl, scriptPath: 'reader.ps1' }).readInbox(),
    hasCode('OUTLOOK_READ_FAILED'),
  )
})

test('non-zero exits map structured negatives and sanitize stderr without exposing stdout', async () => {
  const secretStdout = 'FULL_PRIVATE_MAIL_BODY student@example.com'
  const { spawnImpl } = fakeSpawn(() => ({
    code: 1,
    stdout: secretStdout,
    stderr: 'reader failed for student@example.com',
  }))
  const reader = createOutlookReader({ platform: 'win32', spawnImpl, scriptPath: 'reader.ps1' })
  await assert.rejects(
    reader.readInbox(),
    (error) => {
      assert.equal(error.code, 'OUTLOOK_READ_FAILED')
      assert.match(error.message, /exited with code 1/)
      assert.match(error.message, /\[redacted-email\]/)
      assert.equal(error.message.includes(secretStdout), false)
      assert.equal(error.message.includes('student@example.com'), false)
      return true
    },
  )

  const structured = fakeSpawn(() => ({
    code: 1,
    stdout: unavailablePayload(),
  }))
  await assert.rejects(
    createOutlookReader({ platform: 'win32', spawnImpl: structured.spawnImpl, scriptPath: 'reader.ps1' }).readInbox(),
    hasCode('OUTLOOK_UNAVAILABLE'),
  )
})

test('stdout exceeding maxBuffer fails without returning truncated JSON', async () => {
  const { spawnImpl, calls } = fakeSpawn(() => ({ stdout: successPayload() }))
  const reader = createOutlookReader({
    platform: 'win32',
    spawnImpl,
    scriptPath: 'reader.ps1',
    maxBuffer: 32,
    timeoutMs: 1000,
  })
  await assert.rejects(reader.readInbox(), hasCode('OUTLOOK_READ_FAILED'))
  assert.equal(calls[0].child.killCalls, 1)
})

test('allowLaunch polls after OUTLOOK_UNAVAILABLE and returns once reading succeeds', async () => {
  const { spawnImpl, calls } = fakeSpawn(({ index }) => {
    if (index === 0) return { stdout: unavailablePayload() }
    if (index === 1) return { stdout: unavailablePayload() }
    return { stdout: successPayload([message({ subject: 'After launch' })]) }
  })
  const sleeps = []
  const launchContexts = []
  const env = { PATH: 'C:\\Windows' }
  const reader = createOutlookReader({
    platform: 'win32',
    spawnImpl,
    scriptPath: 'reader.ps1',
    env,
    retryDelaysMs: [100, 200, 300],
    sleep: async (ms) => {
      sleeps.push(ms)
    },
    launchApp: async (context) => {
      launchContexts.push(context)
      return { ok: true }
    },
  })
  const result = await reader.readInbox({ allowLaunch: true, maxMessages: 5, windowHours: 24 })
  assert.equal(result.messages[0].subject, 'After launch')
  assert.equal(calls.length, 3)
  assert.deepEqual(sleeps, [100, 200])
  assert.equal(launchContexts.length, 1)
  assert.equal(launchContexts[0].platform, 'win32')
  assert.equal(launchContexts[0].env, env)
  // Every attempt reuses the same clamped read limits.
  for (const call of calls) {
    assert.deepEqual(call.args.slice(-4), ['-MaxMessages', '5', '-WindowHours', '24'])
  }
})

test('allowLaunch is off by default and never launches for parse failures', async () => {
  let launches = 0
  const launchApp = async () => {
    launches += 1
    return { ok: true }
  }
  const unavailable = fakeSpawn(() => ({ stdout: unavailablePayload() }))
  const reader = createOutlookReader({
    platform: 'win32',
    spawnImpl: unavailable.spawnImpl,
    scriptPath: 'reader.ps1',
    launchApp,
    retryDelaysMs: [100],
    sleep: async () => {},
  })
  await assert.rejects(reader.readInbox(), hasCode('OUTLOOK_UNAVAILABLE'))
  assert.equal(launches, 0)
  assert.equal(unavailable.calls.length, 1)

  const malformed = fakeSpawn(() => ({ stdout: 'not-json' }))
  const parseReader = createOutlookReader({
    platform: 'win32',
    spawnImpl: malformed.spawnImpl,
    scriptPath: 'reader.ps1',
    launchApp,
    retryDelaysMs: [100],
    sleep: async () => {},
  })
  await assert.rejects(parseReader.readInbox({ allowLaunch: true }), hasCode('OUTLOOK_PARSE'))
  assert.equal(launches, 0)
  assert.equal(malformed.calls.length, 1)
})

test('failed launches and non-UNAVAILABLE retry errors are not hidden', async () => {
  const failedLaunch = fakeSpawn(() => ({ stdout: unavailablePayload() }))
  let sleeps = 0
  let launchCount = 0
  const reader = createOutlookReader({
    platform: 'win32',
    spawnImpl: failedLaunch.spawnImpl,
    scriptPath: 'reader.ps1',
    retryDelaysMs: [100, 200],
    sleep: async () => {
      sleeps += 1
    },
    launchApp: async () => {
      launchCount += 1
      return { ok: false, code: 'OUTLOOK_LAUNCH_FAILED' }
    },
  })
  await assert.rejects(reader.readInbox({ allowLaunch: true }), hasCode('OUTLOOK_UNAVAILABLE'))
  assert.equal(launchCount, 1)
  assert.equal(failedLaunch.calls.length, 1)
  assert.equal(sleeps, 0)

  const retryParse = fakeSpawn(({ index }) => (
    index === 0 ? { stdout: unavailablePayload() } : { stdout: 'broken' }
  ))
  const retrySleeps = []
  let retryLaunches = 0
  const retryReader = createOutlookReader({
    platform: 'win32',
    spawnImpl: retryParse.spawnImpl,
    scriptPath: 'reader.ps1',
    retryDelaysMs: [100, 200, 300],
    sleep: async (ms) => {
      retrySleeps.push(ms)
    },
    launchApp: async () => {
      retryLaunches += 1
      return { ok: true }
    },
  })
  await assert.rejects(retryReader.readInbox({ allowLaunch: true }), hasCode('OUTLOOK_PARSE'))
  assert.equal(retryLaunches, 1)
  assert.equal(retryParse.calls.length, 2)
  assert.deepEqual(retrySleeps, [100])
})

test('post-launch polling is bounded and returns the last unavailable error when exhausted', async () => {
  const { spawnImpl, calls } = fakeSpawn(() => ({ stdout: unavailablePayload() }))
  const sleeps = []
  const reader = createOutlookReader({
    platform: 'win32',
    spawnImpl,
    scriptPath: 'reader.ps1',
    retryDelaysMs: [100, 200, 300],
    sleep: async (ms) => {
      sleeps.push(ms)
    },
    launchApp: async () => ({ ok: true }),
  })
  await assert.rejects(reader.readInbox({ allowLaunch: true }), hasCode('OUTLOOK_UNAVAILABLE'))
  assert.deepEqual(sleeps, [100, 200, 300])
  assert.equal(calls.length, 4)
  assert.equal(calls.every((call) => call.args[0] === '-NoProfile'), true)
})

test('default launch uses explorer.exe with the new Outlook AppsFolder URI', async () => {
  const { spawnImpl, calls } = fakeSpawn(() => ({ close: false }))
  const env = { PATH: 'C:\\Windows' }
  const reader = createOutlookReader({ platform: 'win32', spawnImpl, scriptPath: 'reader.ps1', env })
  const launched = await reader.launch()
  assert.deepEqual(launched, { ok: true })
  assert.equal(calls.length, 1)
  assert.equal(calls[0].command, 'explorer.exe')
  assert.deepEqual(calls[0].args, [OUTLOOK_APP_URI])
  assert.equal(calls[0].args[0], 'shell:AppsFolder\\Microsoft.OutlookForWindows_8wekyb3d8bbwe!Microsoft.OutlookforWindows')
  assert.equal(calls[0].options.shell, false)
  assert.equal(calls[0].options.detached, true)
  assert.equal(calls[0].options.windowsHide, true)
  assert.equal(calls[0].options.stdio, 'ignore')
  assert.equal(calls[0].options.env, env)
})

test('launch errors are returned as structured results instead of thrown', async () => {
  const throwing = createOutlookReader({
    platform: 'win32',
    spawnImpl: fakeSpawn().spawnImpl,
    scriptPath: 'reader.ps1',
    launchApp: async () => {
      throw new Error('launch failed for user@example.com')
    },
  })
  const thrown = await throwing.launch()
  assert.equal(thrown.ok, false)
  assert.equal(thrown.code, 'OUTLOOK_LAUNCH_FAILED')
  assert.equal(thrown.message.includes('user@example.com'), false)

  const declined = createOutlookReader({
    platform: 'win32',
    spawnImpl: fakeSpawn().spawnImpl,
    scriptPath: 'reader.ps1',
    launchApp: async () => ({ ok: false }),
  })
  assert.deepEqual(await declined.launch(), { ok: false, code: 'OUTLOOK_LAUNCH_FAILED' })
})

test('the built-in catch-up waits total no more than 35 seconds', () => {
  const total = DEFAULT_OUTLOOK_RETRY_DELAYS_MS.reduce((sum, ms) => sum + ms, 0)
  assert.ok(total > 0)
  assert.ok(total <= 35_000)
  assert.equal(Object.isFrozen(DEFAULT_OUTLOOK_RETRY_DELAYS_MS), true)
  assert.ok(Object.isFrozen(OUTLOOK_ERROR_CODES))
  assert.equal(new OutlookError('OUTLOOK_TIMEOUT').name, 'OutlookError')
})

test('excessive custom retry delays are capped to the 35 second budget', async () => {
  const { spawnImpl, calls } = fakeSpawn(() => ({ stdout: unavailablePayload() }))
  const sleeps = []
  const reader = createOutlookReader({
    platform: 'win32',
    spawnImpl,
    scriptPath: 'reader.ps1',
    retryDelaysMs: [20_000, 20_000],
    sleep: async (ms) => {
      sleeps.push(ms)
    },
    launchApp: async () => ({ ok: true }),
  })
  await assert.rejects(reader.readInbox({ allowLaunch: true }), hasCode('OUTLOOK_UNAVAILABLE'))
  assert.deepEqual(sleeps, [20_000])
  assert.equal(calls.length, 2)
})
