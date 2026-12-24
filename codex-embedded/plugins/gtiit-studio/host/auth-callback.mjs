// Invoked by Windows through the per-user gtiit-studio:// URL protocol handler.
// This helper never prints, logs, or persists its argument. It only forwards
// the one-time Moodle token callback to the loopback port owned by the running
// GTIIT MCP server, which validates it before using it.
import { readFile } from 'node:fs/promises'
import { AUTH_SCHEME, pendingAuthFile } from './auth-paths.mjs'

async function main(raw) {
  const value = String(raw || '').trim()
  if (!value || value.length > 4096 || !new RegExp('^' + AUTH_SCHEME + '://token=', 'i').test(value)) return 2
  let pending
  try {
    pending = JSON.parse(await readFile(pendingAuthFile(), 'utf8'))
  } catch {
    return 3
  }
  if (!pending || typeof pending.callbackUrl !== 'string' || !Number.isFinite(pending.expiresAt) || pending.expiresAt <= Date.now()) return 3
  let target
  try {
    target = new URL(pending.callbackUrl)
  } catch {
    return 3
  }
  if (target.protocol !== 'http:' || target.hostname !== '127.0.0.1' || !/^\/[a-f0-9]{48}$/.test(target.pathname)) return 3
  try {
    const response = await fetch(target, {
      method: 'POST',
      headers: { 'content-type': 'application/json', 'cache-control': 'no-store' },
      body: JSON.stringify({ url: value }),
      redirect: 'error',
      signal: AbortSignal.timeout(25000),
    })
    return response.ok ? 0 : 1
  } catch {
    return 1
  }
}

process.exitCode = await main(process.argv[2])
