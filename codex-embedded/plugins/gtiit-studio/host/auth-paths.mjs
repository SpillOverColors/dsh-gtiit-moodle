import { homedir } from 'node:os'
import { join } from 'node:path'

export const AUTH_SCHEME = 'gtiit-studio'
export const MOODLE_ORIGIN = 'https://moodle.gtiit.edu.cn'
export const MOODLE_ROOT = MOODLE_ORIGIN + '/moodle'

export function authStateDir(env = process.env) {
  return join(env.LOCALAPPDATA || join(homedir(), 'AppData', 'Local'), 'GTIIT-Codex', 'auth')
}

export function pendingAuthFile(env = process.env) {
  return join(authStateDir(env), 'pending.json')
}

export function sessionFile(env = process.env) {
  return join(authStateDir(env), 'session.dat')
}
