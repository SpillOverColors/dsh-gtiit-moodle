/**
 * Read-only bridge to the new Outlook for Windows ("olk").
 *
 * The Node side never automates mail actions and never opens a network
 * connection. It runs one bundled PowerShell script with an argument array
 * (never a shell), validates its JSON, and optionally asks Windows to launch
 * the installed new Outlook app when the mailbox window is not available yet.
 */

import { spawn } from 'node:child_process'
import { fileURLToPath } from 'node:url'

export const OUTLOOK_APP_URI = 'shell:AppsFolder\\Microsoft.OutlookForWindows_8wekyb3d8bbwe!Microsoft.OutlookforWindows'
export const DEFAULT_OUTLOOK_SCRIPT_PATH = fileURLToPath(new URL('../scripts/read-outlook.ps1', import.meta.url))
export const DEFAULT_OUTLOOK_COM_SCRIPT_PATH = fileURLToPath(new URL('../scripts/read-outlook-com.ps1', import.meta.url))

export const OUTLOOK_ERROR_CODES = Object.freeze([
  'OUTLOOK_NOT_INSTALLED',
  'OUTLOOK_UNAVAILABLE',
  'OUTLOOK_TIMEOUT',
  'OUTLOOK_PARSE',
  'OUTLOOK_READ_FAILED',
  'UNSUPPORTED_PLATFORM',
])

const ERROR_CODE_SET = new Set(OUTLOOK_ERROR_CODES)
const ERROR_MESSAGES = Object.freeze({
  OUTLOOK_NOT_INSTALLED: 'New Outlook for Windows or PowerShell is not installed.',
  OUTLOOK_UNAVAILABLE: 'New Outlook is not available or its mailbox window cannot be read.',
  OUTLOOK_TIMEOUT: 'Reading local Outlook timed out.',
  OUTLOOK_PARSE: 'The local Outlook reader returned an invalid response.',
  OUTLOOK_READ_FAILED: 'Reading local Outlook failed.',
  UNSUPPORTED_PLATFORM: 'Local Outlook reading is supported only on Windows (win32).',
})

const DEFAULT_MAX_MESSAGES = 30
const MAX_MESSAGES = 100
const DEFAULT_WINDOW_HOURS = 24
const MAX_WINDOW_HOURS = 168
const MAX_HISTORY_RANGE_MS = 366 * 24 * 3600 * 1000
const DEFAULT_TIMEOUT_MS = 65_000
const DEFAULT_MAX_BUFFER = 4 * 1024 * 1024
const MAX_CATCHUP_WAIT_MS = 35_000
// Six sleeps between post-launch retries total 29 seconds, leaving margin
// under the 35-second wait budget for the polling reads themselves.
export const DEFAULT_OUTLOOK_RETRY_DELAYS_MS = Object.freeze([1000, 2000, 3000, 5000, 8000, 10000])

/** An error raised by the local Outlook bridge; `code` is a stable machine value. */
export class OutlookError extends Error {
  /**
   * @param {string} code
   * @param {string} [message]
   */
  constructor(code, message = ERROR_MESSAGES[code] || ERROR_MESSAGES.OUTLOOK_READ_FAILED) {
    super(message)
    this.name = 'OutlookError'
    this.code = ERROR_CODE_SET.has(code) ? code : 'OUTLOOK_READ_FAILED'
  }
}

function sanitizeErrorText(value, maxLength = 360) {
  let text = value instanceof Error ? value.message : String(value ?? '')
  text = text
    .replace(/[\u0000-\u001F\u007F]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .replace(/[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/gi, '[redacted-email]')
  if (text.length > maxLength) text = `${text.slice(0, maxLength)}...`
  return text
}

function errorWithDetail(code, detail) {
  const base = ERROR_MESSAGES[code] || ERROR_MESSAGES.OUTLOOK_READ_FAILED
  const safeDetail = sanitizeErrorText(detail)
  return new OutlookError(code, safeDetail ? `${base} ${safeDetail}` : base)
}

function cleanText(value, maxLength) {
  if (value === null || value === undefined) return ''
  return String(value)
    .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F-\u009F]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, maxLength)
}

function normalizeReceivedAt(value) {
  let ms = NaN
  if (typeof value === 'number') ms = value
  else if (value instanceof Date) ms = value.getTime()
  else if (typeof value === 'string' && value.trim() !== '') ms = Date.parse(value)
  return Number.isFinite(ms) ? new Date(ms).toISOString() : null
}

function clampInteger(value, fallback, min, max) {
  const number = typeof value === 'number' ? value : Number(value)
  if (!Number.isFinite(number)) return fallback
  return Math.min(max, Math.max(min, Math.trunc(number)))
}

function normalizeParsedMessage(raw, index) {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
    throw new OutlookError('OUTLOOK_PARSE', 'The local Outlook reader returned an invalid message record.')
  }
  const receivedAt = normalizeReceivedAt(raw.receivedAt)
  const message = {
    id: cleanText(raw.id, 200) || `mail-${index + 1}`,
    sender: cleanText(raw.sender, 300),
    subject: cleanText(raw.subject, 500),
    receivedAt,
    preview: cleanText(raw.preview, 1000),
    unread: raw.unread === true,
  }
  if (receivedAt === null) {
    const receivedText = cleanText(
      raw.receivedText !== undefined && raw.receivedText !== null ? raw.receivedText : raw.receivedAt,
      160,
    )
    if (receivedText) message.receivedText = receivedText
  }
  if (raw.hasAttachment === true) message.hasAttachment = true
  if (typeof raw.body === 'string' && raw.body.trim() !== '') {
    // Local plain text only: the PowerShell reader already strips HTML/control
    // characters. Keep paragraph breaks so the deterministic summariser can
    // separate greeting, key points and sign-off. Never log or send this
    // transcript anywhere; it is only input for the local digest summary.
    const plainBody = String(raw.body)
      .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F-\u009F]/g, ' ')
      .replace(/\r\n?/g, '\n')
      .replace(/[ \t]+/g, ' ')
      .split('\n').map((line) => line.trim()).join('\n')
      .replace(/\n{3,}/g, '\n\n')
      .trim()
      .slice(0, 12000)
    if (plainBody) message.body = plainBody
    else if (raw.bodyUnavailable === true) message.bodyUnavailable = true
  } else if (raw.bodyUnavailable === true) {
    message.bodyUnavailable = true
  }
  return message
}

/**
 * Parse one JSON payload from scripts/read-outlook.ps1.
 *
 * Success shape:
 *   { ok: true, messages: [{ id, sender, subject, receivedAt, preview, unread,
 *     receivedText?, hasAttachment?, body?, bodyUnavailable? }], warnings: string[] }
 *
 * `receivedAt` is an ISO timestamp or null. When null, `receivedText` carries
 * the visible timestamp shown by Outlook as a caveat (when available).
 * Negative payloads (`{ok:false, code, message?}`) throw an OutlookError with a
 * stable code. Malformed JSON, including an empty string, throws OUTLOOK_PARSE
 * and is never mistaken for an empty inbox. Raw stdout is never echoed in an
 * error message.
 *
 * @param {string|Buffer} stdout
 * @returns {{ok:true,messages:Array<object>,warnings:string[]}}
 */
export function parseOutlookOutput(stdout) {
  let text
  if (Buffer.isBuffer(stdout)) text = stdout.toString('utf8')
  else if (typeof stdout === 'string') text = stdout
  else if (stdout === null || stdout === undefined) text = ''
  else text = String(stdout)
  text = text.replace(/^\uFEFF/, '').trim()
  if (!text) throw new OutlookError('OUTLOOK_PARSE', 'The local Outlook reader returned no JSON output.')

  let payload
  try {
    payload = JSON.parse(text)
  } catch {
    // Do not attach the SyntaxError: newer V8 versions can quote a fragment of
    // stdout in its message, which could expose mailbox metadata.
    throw new OutlookError('OUTLOOK_PARSE', 'The local Outlook reader returned malformed JSON.')
  }
  if (!payload || typeof payload !== 'object' || Array.isArray(payload)) {
    throw new OutlookError('OUTLOOK_PARSE', 'The local Outlook reader returned unexpected JSON.')
  }
  if (payload.ok === false) {
    const code = typeof payload.code === 'string' && ERROR_CODE_SET.has(payload.code)
      ? payload.code
      : 'OUTLOOK_READ_FAILED'
    throw errorWithDetail(code, payload.message)
  }
  if (payload.ok !== true || !Array.isArray(payload.messages)) {
    throw new OutlookError('OUTLOOK_PARSE', 'The local Outlook reader response did not contain a message array.')
  }

  const messages = payload.messages.map((entry, index) => normalizeParsedMessage(entry, index))
  let warnings = []
  if (payload.warnings !== undefined) {
    if (!Array.isArray(payload.warnings)) {
      throw new OutlookError('OUTLOOK_PARSE', 'The local Outlook reader returned an invalid warnings list.')
    }
    warnings = payload.warnings
      .map((entry) => cleanText(entry, 300))
      .filter(Boolean)
  }
  return { ok: true, messages, warnings }
}

function makeProcessError(error) {
  if (error && error.code === 'ENOENT') {
    return new OutlookError('OUTLOOK_NOT_INSTALLED', 'Could not start powershell.exe; PowerShell or Outlook is not installed.')
  }
  return errorWithDetail('OUTLOOK_READ_FAILED', `Could not start the Outlook reader${error && error.message ? `: ${error.message}` : '.'}`)
}

function runPowerShell({
  spawnImpl,
  env,
  scriptPath,
  maxMessages,
  windowHours,
  range,
  timeoutMs,
  maxBuffer,
}) {
  const args = [
    '-NoProfile',
    '-NonInteractive',
    '-ExecutionPolicy',
    'Bypass',
    '-File',
    scriptPath,
    '-MaxMessages',
    String(maxMessages),
    '-WindowHours',
    String(windowHours),
  ]
  if (range) {
    args.push('-RangeStartMs', String(range.rangeStartMs), '-RangeEndMs', String(range.rangeEndMs))
  }

  return new Promise((resolve, reject) => {
    let child
    let timer = null
    try {
      child = spawnImpl('powershell.exe', args, {
        env,
        windowsHide: true,
        shell: false,
        stdio: ['ignore', 'pipe', 'pipe'],
      })
    } catch (error) {
      reject(makeProcessError(error))
      return
    }
    if (!child || typeof child.on !== 'function') {
      reject(new OutlookError('OUTLOOK_READ_FAILED', 'The process launcher did not return a child process.'))
      return
    }

    let settled = false
    let stdoutBytes = 0
    let stderrBytes = 0
    const stdoutChunks = []
    const stderrChunks = []

    const killChild = () => {
      try {
        if (typeof child.kill === 'function') child.kill()
      } catch {
        // The caller still receives the original timeout/overflow error.
      }
    }

    const fail = (error, shouldKill = false) => {
      if (settled) return
      settled = true
      if (timer) clearTimeout(timer)
      if (shouldKill) killChild()
      reject(error)
    }

    const succeedOrFail = (error, value) => {
      if (settled) return
      settled = true
      if (timer) clearTimeout(timer)
      if (error) reject(error)
      else resolve(value)
    }

    const collect = (chunk, kind) => {
      if (settled) return
      const buffer = Buffer.isBuffer(chunk) ? chunk : Buffer.from(String(chunk), 'utf8')
      if (kind === 'stdout') {
        stdoutBytes += buffer.length
        if (stdoutBytes > maxBuffer) {
          fail(new OutlookError('OUTLOOK_READ_FAILED', `Outlook reader stdout exceeded the ${maxBuffer}-byte safety limit.`), true)
          return
        }
        stdoutChunks.push(buffer)
      } else {
        stderrBytes += buffer.length
        if (stderrBytes > maxBuffer) {
          fail(new OutlookError('OUTLOOK_READ_FAILED', `Outlook reader stderr exceeded the ${maxBuffer}-byte safety limit.`), true)
          return
        }
        stderrChunks.push(buffer)
      }
    }

    if (child.stdout && typeof child.stdout.on === 'function') {
      child.stdout.on('data', (chunk) => collect(chunk, 'stdout'))
    }
    if (child.stderr && typeof child.stderr.on === 'function') {
      child.stderr.on('data', (chunk) => collect(chunk, 'stderr'))
    }
    child.on('error', (error) => {
      fail(makeProcessError(error))
    })
    child.on('close', (code, signal) => {
      if (settled) return
      if (code === 0) {
        const stdout = Buffer.concat(stdoutChunks).toString('utf8')
        try {
          succeedOrFail(null, parseOutlookOutput(stdout))
        } catch (error) {
          succeedOrFail(error)
        }
        return
      }

      // A child that happened to emit a structured negative response remains
      // classified by that response. Otherwise only a sanitized stderr summary
      // is included; raw stdout is never placed in the Error.
      const stdout = Buffer.concat(stdoutChunks).toString('utf8').replace(/^\uFEFF/, '').trim()
      if (stdout.startsWith('{')) {
        try {
          const payload = JSON.parse(stdout)
          if (payload && payload.ok === false && typeof payload.code === 'string' && ERROR_CODE_SET.has(payload.code)) {
            succeedOrFail(errorWithDetail(payload.code, payload.message))
            return
          }
        } catch {
          // Fall through to the non-zero-exit error below.
        }
      }
      const stderr = Buffer.concat(stderrChunks).toString('utf8')
      const summary = sanitizeErrorText(stderr)
        || (typeof signal === 'string' && signal ? `terminated by ${signal}` : 'no stderr details')
      succeedOrFail(new OutlookError(
        'OUTLOOK_READ_FAILED',
        `PowerShell exited with code ${code === null || code === undefined ? 'unknown' : code}: ${summary}`,
      ))
    })

    timer = setTimeout(() => {
      fail(new OutlookError('OUTLOOK_TIMEOUT', `The local Outlook reader did not finish within ${timeoutMs} ms.`), true)
    }, timeoutMs)
  })
}

function defaultLaunch({ platform = process.platform, spawnImpl = spawn, env = process.env } = {}) {
  if (platform !== 'win32') return { ok: false, code: 'UNSUPPORTED_PLATFORM' }
  try {
    const child = spawnImpl('explorer.exe', [OUTLOOK_APP_URI], {
      env,
      detached: true,
      windowsHide: true,
      shell: false,
      stdio: 'ignore',
    })
    // explorer.exe may exit quickly or report an asynchronous launch failure;
    // its result is deliberately advisory, and the caller polls for the window.
    if (child && typeof child.on === 'function') child.on('error', () => {})
    if (child && typeof child.unref === 'function') child.unref()
    return { ok: true }
  } catch (error) {
    return { ok: false, code: 'OUTLOOK_LAUNCH_FAILED', message: sanitizeErrorText(error) }
  }
}

function defaultSleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms))
}

function boundedDelays(value) {
  const source = Array.isArray(value) ? value : DEFAULT_OUTLOOK_RETRY_DELAYS_MS
  const result = []
  let total = 0
  for (const entry of source) {
    const delay = Number(entry)
    if (!Number.isFinite(delay) || delay < 0) continue
    if (total + delay > MAX_CATCHUP_WAIT_MS) break
    result.push(delay)
    total += delay
  }
  return result
}

/**
 * Create a read-only Outlook reader.
 *
 * `readInbox({maxMessages=30, windowHours=24, rangeStartMs?, rangeEndMs?, allowLaunch=false})` resolves to
 * `{ok:true, messages:[{id,sender,subject,receivedAt,preview,unread,
 * receivedText?,hasAttachment?}], warnings:[]}`. On failure it rejects with an
 * OutlookError whose code is one of OUTLOOK_ERROR_CODES.
 *
 * maxMessages is clamped to 1..100 and windowHours to 1..168. An explicit
 * historic range uses both UTC epoch-millisecond bounds [start, end) and
 * replaces windowHours; ranges are limited to 366 days. When
 * `allowLaunch` is true, only an initial OUTLOOK_UNAVAILABLE result triggers
 * `launch()` followed by bounded polling (DEFAULT_OUTLOOK_RETRY_DELAYS_MS is
 * 29 seconds of waits, capped at 35 seconds). Parse failures, timeouts and
 * other read errors are never retried as an empty inbox and never trigger a
 * launch.
 *
 * @param {object} [options]
 * @param {NodeJS.Platform} [options.platform]
 * @param {Function} [options.spawnImpl]
 * @param {string} [options.scriptPath]
 * @param {NodeJS.ProcessEnv} [options.env]
 * @param {() => number} [options.nowMs] Reserved for host clock injection.
 * @param {number} [options.timeoutMs]
 * @param {(context:{platform:string,env:object})=>any} [options.launchApp]
 * @param {number} [options.maxBuffer]
 * @param {number[]} [options.retryDelaysMs]
 * @param {(ms:number)=>Promise<void>} [options.sleep]
 */
export function createOutlookReader({
  platform = process.platform,
  spawnImpl = spawn,
  scriptPath = DEFAULT_OUTLOOK_SCRIPT_PATH,
  comScriptPath = null,
  env = process.env,
  nowMs = () => Date.now(),
  timeoutMs = DEFAULT_TIMEOUT_MS,
  launchApp,
  maxBuffer = DEFAULT_MAX_BUFFER,
  retryDelaysMs = DEFAULT_OUTLOOK_RETRY_DELAYS_MS,
  sleep = defaultSleep,
} = {}) {
  void nowMs // The PowerShell script owns the clock used for relative timestamps.
  const effectiveTimeout = Number.isFinite(Number(timeoutMs)) && Number(timeoutMs) > 0
    ? Number(timeoutMs)
    : DEFAULT_TIMEOUT_MS
  const effectiveMaxBuffer = Number.isFinite(Number(maxBuffer)) && Number(maxBuffer) > 0
    ? Math.trunc(Number(maxBuffer))
    : DEFAULT_MAX_BUFFER
  const delays = boundedDelays(retryDelaysMs)

  const isSupported = () => platform === 'win32'

  const launch = async () => {
    if (!isSupported()) return { ok: false, code: 'UNSUPPORTED_PLATFORM' }
    try {
      const result = typeof launchApp === 'function'
        ? await launchApp({ platform, env })
        : defaultLaunch({ platform, spawnImpl, env })
      if (result && result.ok === true) return { ok: true }
      const code = result && typeof result.code === 'string' ? result.code : 'OUTLOOK_LAUNCH_FAILED'
      const failed = { ok: false, code }
      if (result && result.message) failed.message = sanitizeErrorText(result.message)
      return failed
    } catch (error) {
      return { ok: false, code: 'OUTLOOK_LAUNCH_FAILED', message: sanitizeErrorText(error) }
    }
  }

  const runOnce = (maxMessages, windowHours, range) => runPowerShell({
    spawnImpl,
    env,
    scriptPath,
    maxMessages,
    windowHours,
    range,
    timeoutMs: effectiveTimeout,
    maxBuffer: effectiveMaxBuffer,
  })
  const runClassic = (maxMessages, windowHours, range) => runPowerShell({
    spawnImpl,
    env,
    scriptPath: comScriptPath,
    maxMessages,
    windowHours,
    range,
    timeoutMs: effectiveTimeout,
    maxBuffer: effectiveMaxBuffer,
  })

  /**
   * Read mail metadata from the running new Outlook window.
   *
   * @param {{maxMessages?:number,windowHours?:number,allowLaunch?:boolean}} [readOptions]
   */
  const readInbox = async (readOptions = {}) => {
    if (!isSupported()) throw new OutlookError('UNSUPPORTED_PLATFORM')
    const opts = readOptions && typeof readOptions === 'object' ? readOptions : {}
    const maxMessages = clampInteger(opts.maxMessages, DEFAULT_MAX_MESSAGES, 1, MAX_MESSAGES)
    const windowHours = clampInteger(opts.windowHours, DEFAULT_WINDOW_HOURS, 1, MAX_WINDOW_HOURS)
    const rangeRequested = opts.rangeStartMs !== undefined || opts.rangeEndMs !== undefined
    let range = null
    if (rangeRequested) {
      const startMs = Number(opts.rangeStartMs)
      const endMs = Number(opts.rangeEndMs)
      if (!Number.isFinite(startMs) || !Number.isFinite(endMs) || startMs <= 0 || endMs <= 0 ||
          !Number.isSafeInteger(startMs) || !Number.isSafeInteger(endMs) || endMs <= startMs) {
        throw new OutlookError('OUTLOOK_READ_FAILED', 'The historical mail range needs a valid start and end time.')
      }
      if (endMs - startMs > MAX_HISTORY_RANGE_MS) {
        throw new OutlookError('OUTLOOK_READ_FAILED', 'The historical mail range cannot exceed 366 days.')
      }
      range = { rangeStartMs: Math.trunc(startMs), rangeEndMs: Math.trunc(endMs) }
    }
    const allowLaunch = opts.allowLaunch === true
    const selectedReader = ['auto', 'classic', 'uia'].includes(opts.reader) ? opts.reader : 'auto'
    if (comScriptPath && (selectedReader === 'auto' || selectedReader === 'classic')) {
      try {
        return await runClassic(maxMessages, windowHours, range)
      } catch (error) {
        if (selectedReader === 'classic' || !error || error.code !== 'OUTLOOK_UNAVAILABLE') throw error
        // New Outlook is selected by the user's currently running app. Fall
        // through to the UIA reader only when classic COM was not running.
      }
    }

    try {
      return await runOnce(maxMessages, windowHours, range)
    } catch (error) {
      if (!allowLaunch || !error || error.code !== 'OUTLOOK_UNAVAILABLE') throw error

      const launched = await launch()
      if (!launched.ok) throw error

      let lastError = error
      for (const delay of delays) {
        await sleep(delay)
        try {
          return await runOnce(maxMessages, windowHours, range)
        } catch (retryError) {
          if (!retryError || retryError.code !== 'OUTLOOK_UNAVAILABLE') throw retryError
          lastError = retryError
        }
      }
      throw lastError
    }
  }

  return { readInbox, launch, isSupported }
}
