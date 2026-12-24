import { execFile } from 'node:child_process'
import { promisify } from 'node:util'
import { createRequire } from 'node:module'
import { homedir } from 'node:os'
import { join } from 'node:path'

const require = createRequire(import.meta.url)

export async function launchBrowser(partition) {
  const {stdout} = await promisify(execFile)('reg.exe', ['query',
    'HKCU\\Software\\Microsoft\\Windows\\Shell\\Associations\\UrlAssociations\\https\\UserChoice',
    '/v', 'ProgId'], {windowsHide:true})
  const channel = /REG_SZ\s+MSEdgeHTM/i.test(stdout) ? 'msedge' : /REG_SZ\s+ChromeHTML/i.test(stdout) ? 'chrome' : null
  if (!channel) throw new Error('unsupported browser')
  const {chromium} = require(join(homedir(), '.cache/codex-runtimes/codex-primary-runtime/dependencies/node/node_modules/playwright-core'))
  return chromium.launchPersistentContext(join(process.env.LOCALAPPDATA,'GTIIT-Codex',partition,channel), {
    channel, headless:false, chromiumSandbox:true, timeout:15000,
  })
}
