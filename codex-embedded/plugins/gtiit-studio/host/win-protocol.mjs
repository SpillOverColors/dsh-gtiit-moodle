import { execFile } from 'node:child_process'
import { promisify } from 'node:util'
import { fileURLToPath } from 'node:url'
import { AUTH_SCHEME } from './auth-paths.mjs'

const execFileAsync = promisify(execFile)

function quoteArg(value) {
  const quote = String.fromCharCode(34)
  return quote + String(value || '').replaceAll(quote, '') + quote
}

/** Pure description of the per-user HKCU URL protocol registration. */
export function protocolRegistration({
  scheme = AUTH_SCHEME,
  nodePath = process.execPath,
  scriptPath = fileURLToPath(new URL('./auth-callback.mjs', import.meta.url)),
} = {}) {
  const key = 'HKCU\\Software\\Classes\\' + scheme
  const quote = String.fromCharCode(34)
  const percentArg = quote + '%1' + quote
  const command = quoteArg(nodePath) + ' ' + quoteArg(scriptPath) + ' ' + percentArg
  return [
    ['add', key, '/ve', '/d', 'URL:GTIIT Studio', '/f'],
    ['add', key, '/v', 'URL Protocol', '/d', '', '/f'],
    ['add', key + '\\shell\\open\\command', '/ve', '/d', command, '/f'],
  ]
}

export async function registerProtocolHandler({
  exec = execFileAsync,
  platform = process.platform,
  ...options
} = {}) {
  if (platform !== 'win32') return false
  for (const args of protocolRegistration(options)) {
    await exec('reg.exe', args, { windowsHide: true, timeout: 10000 })
  }
  return true
}

export async function unregisterProtocolHandler({ exec = execFileAsync, platform = process.platform, scheme = AUTH_SCHEME } = {}) {
  if (platform !== 'win32') return false
  try {
    await exec('reg.exe', ['delete', 'HKCU\\Software\\Classes\\' + scheme, '/f'], { windowsHide: true, timeout: 10000 })
  } catch {}
  return true
}

export const ensureProtocolHandler = () => registerProtocolHandler()
export const removeProtocolHandler = () => unregisterProtocolHandler()
