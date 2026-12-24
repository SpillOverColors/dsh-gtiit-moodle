import { spawn } from 'node:child_process'
import { randomBytes } from 'node:crypto'
import { mkdir, readFile, rename, rm, writeFile } from 'node:fs/promises'
import { dirname, join } from 'node:path'
import { sessionFile } from './auth-paths.mjs'

// Windows DPAPI (CurrentUser) wrapper. The plaintext token is only ever written
// to the private stdin pipe of the short-lived Windows PowerShell process; it is
// never placed on a command line, in the environment, or in an error message.
const PROTECT_SCRIPT = [
  "$ErrorActionPreference = 'Stop'",
  'Add-Type -AssemblyName System.Security',
  '$raw = [Console]::In.ReadToEnd()',
  '$bytes = [Convert]::FromBase64String($raw)',
  '$out = [System.Security.Cryptography.ProtectedData]::Protect($bytes, $null, [System.Security.Cryptography.DataProtectionScope]::CurrentUser)',
  '[Console]::Out.Write([Convert]::ToBase64String($out))',
].join('\n')

const UNPROTECT_SCRIPT = [
  "$ErrorActionPreference = 'Stop'",
  'Add-Type -AssemblyName System.Security',
  '$raw = [Console]::In.ReadToEnd()',
  '$bytes = [Convert]::FromBase64String($raw)',
  '$out = [System.Security.Cryptography.ProtectedData]::Unprotect($bytes, $null, [System.Security.Cryptography.DataProtectionScope]::CurrentUser)',
  '[Console]::Out.Write([Convert]::ToBase64String($out))',
].join('\n')

function powershellPath() {
  const systemRoot = process.env.SystemRoot || process.env.WINDIR || 'C:\\Windows'
  return join(systemRoot, 'System32', 'WindowsPowerShell', 'v1.0', 'powershell.exe')
}

function runPowerShell(script, input, { timeoutMs = 15000 } = {}) {
  return new Promise((resolve, reject) => {
    let child
    try {
      child = spawn(powershellPath(), ['-NoLogo', '-NoProfile', '-NonInteractive', '-Command', script], {
        stdio: ['pipe', 'pipe', 'pipe'],
        windowsHide: true,
      })
    } catch {
      reject(new Error('secure store unavailable'))
      return
    }
    let output = ''
    let settled = false
    const finish = (ok, value) => {
      if (settled) return
      settled = true
      clearTimeout(timer)
      try { child.kill() } catch {}
      if (ok) resolve(value)
      else reject(value)
    }
    const timer = setTimeout(() => finish(false, new Error('secure store timed out')), timeoutMs)
    child.stdout.setEncoding('utf8')
    child.stderr.setEncoding('utf8')
    child.stdout.on('data', (chunk) => {
      output += chunk
      if (output.length > 256 * 1024) finish(false, new Error('secure store output too large'))
    })
    // Deliberately discard stderr: it is not needed and must never become a log
    // path for data derived from a credential.
    child.stderr.on('data', () => {})
    child.on('error', () => finish(false, new Error('secure store unavailable')))
    child.on('close', (code) => {
      if (settled) return
      if (code === 0) finish(true, output.trim())
      else finish(false, new Error('secure store operation failed'))
    })
    child.stdin.on('error', () => {})
    child.stdin.end(Buffer.from(input, 'utf8'))
  })
}

function cleanText(value, max) {
  return typeof value === 'string' ? value.trim().slice(0, max) : ''
}

/** Keep only the Moodle web-service session fields needed by the service. */
export function sanitizeSessionPayload(payload) {
  if (!payload || typeof payload !== 'object') return null
  if (typeof payload.token !== 'string' || !/^[A-Za-z0-9._~+\/=-]{8,512}$/.test(payload.token)) return null
  const profile = payload.profile
  if (!profile || typeof profile !== 'object') return null
  const userid = Number(profile.userid)
  if (!Number.isSafeInteger(userid) || userid <= 0) return null
  if (payload.password || payload.username || payload.cookie || payload.cookies) return null
  return {
    token: payload.token,
    profile: {
      userid,
      fullname: cleanText(profile.fullname, 200),
      sitename: cleanText(profile.sitename, 200),
      username: cleanText(profile.username, 200),
    },
  }
}

export function createSessionStore(options) {
  return encryptedStore(options, sanitizeSessionPayload)
}

export function createStudentStore(folder) {
  const file = join(process.env.LOCALAPPDATA, 'GTIIT-Codex', folder, 'student.dat')
  return encryptedStore({file}, data => {
    const a = data?.attendance
    if (!a || a.partial !== false || !Number.isSafeInteger(a.weeksExpected) ||
        !a.weeksExpected || a.weeksRead !== a.weeksExpected || !Number.isFinite(Date.parse(data.fetchedAt)) ||
        !Array.isArray(data.enrollments) || !data.profile) return null
    const { gpa, successRate, accumulatedCreditPoints, rank } = data.profile
    const { actual, required, rate, weeksRead, weeksExpected } = a
    const enrollments = data.enrollments.map(({courseCode,courseName,credits,weekRate,termRate,weeks})=>({
      courseCode,courseName,credits,weekRate,termRate,
      weeks: weeks.map(({week,types})=>({week,types:types.map(({type,actualAttendances,requiredAttendances})=>
        ({type,actualAttendances,requiredAttendances}))})),
    }))
    return { fetchedAt:data.fetchedAt, week:data.week, total:data.total, enrollments,
      profile:{gpa, successRate, accumulatedCreditPoints, rank},
      attendance:{actual, required, rate, weeksRead, weeksExpected, partial:false} }
  })
}

function encryptedStore({
  file = sessionFile(),
  platform = process.platform,
  protect = null,
  unprotect = null,
} = {}, sanitize) {
  const canPersist = Boolean(protect && unprotect) || platform === 'win32'
  const seal = protect || (platform === 'win32'
    ? (plain) => runPowerShell(PROTECT_SCRIPT, Buffer.from(plain, 'utf8').toString('base64'))
    : null)
  const open = unprotect || (platform === 'win32'
    ? (sealed) => runPowerShell(UNPROTECT_SCRIPT, sealed).then((value) => Buffer.from(value, 'base64').toString('utf8'))
    : null)

  return {
    supported: canPersist,
    async load() {
      if (!canPersist) return null
      try {
        const sealed = (await readFile(file, 'utf8')).trim()
        if (!/^[A-Za-z0-9+/=]+$/.test(sealed)) return null
        const plain = await open(sealed)
        return sanitize(JSON.parse(plain))
      } catch {
        return null
      }
    },
    async save(payload) {
      if (!canPersist) return false
      const safe = sanitize(payload)
      if (!safe) throw new Error('invalid session payload')
      const plain = JSON.stringify(safe)
      const sealed = await seal(plain)
      if (typeof sealed !== 'string' || !/^[A-Za-z0-9+/=]+$/.test(sealed.trim())) throw new Error('secure store returned invalid data')
      await mkdir(dirname(file), { recursive: true, mode: 0o700 })
      const temporary = file + '.' + randomBytes(6).toString('hex') + '.tmp'
      await writeFile(temporary, sealed.trim(), { encoding: 'utf8', mode: 0o600 })
      try {
        await rename(temporary, file)
      } catch (error) {
        await rm(temporary, { force: true }).catch(() => {})
        throw error
      }
      return true
    },
    async clear() {
      if (!canPersist) return
      await rm(file, { force: true }).catch(() => {})
    },
  }
}
