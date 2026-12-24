import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { pdfBrowserCandidates, runtimeCapabilities } from '../index.js'

test('macOS PDF browser discovery supports the standard app bundles and user Applications', () => {
  const home = '/Users/alex'
  const candidates = pdfBrowserCandidates({ platform: 'darwin', env: { PATH: '', HOME: home }, home })
  assert.equal(candidates[0], '/Users/alex/Applications/Google Chrome.app/Contents/MacOS/Google Chrome')
  for (const wanted of [
    '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
    '/Applications/Microsoft Edge.app/Contents/MacOS/Microsoft Edge',
    '/Applications/Chromium.app/Contents/MacOS/Chromium',
    '/Applications/Brave Browser.app/Contents/MacOS/Brave Browser',
  ]) assert.ok(candidates.includes(wanted), 'missing macOS browser candidate ' + wanted)
  assert.ok(candidates.every((item) => item.startsWith('/')))
  assert.ok(!candidates.some((item) => item.includes('\\')))
  assert.equal(new Set(candidates).size, candidates.length)
})

test('GTIIT_PDF_BROWSER overrides browser discovery on every platform', () => {
  const path = '/opt/homebrew/bin/chromium'
  assert.equal(pdfBrowserCandidates({ platform: 'darwin', env: { GTIIT_PDF_BROWSER: path }, home: '/Users/alex' })[0], path)
  const caps = runtimeCapabilities({ platform: 'darwin', env: { GTIIT_PDF_BROWSER: path }, home: '/Users/alex', exists: (candidate) => candidate === path })
  assert.equal(caps.isMac, true)
  assert.equal(caps.pdfExportSupported, true)
  assert.equal(caps.pdfBrowser, 'chromium')
  assert.equal(caps.mailSupported, false)
})

test('runtime capabilities report native mail support and missing PDF browser honestly', () => {
  const mac = runtimeCapabilities({ platform: 'darwin', env: {}, home: '/Users/alex', exists: () => false })
  assert.deepEqual(mac, { platform: 'darwin', isMac: true, mailSupported: false, pdfExportSupported: false, pdfBrowser: '' })
  const macFound = runtimeCapabilities({ platform: 'darwin', env: {}, home: '/Users/alex', exists: (candidate) => candidate === '/Applications/Microsoft Edge.app/Contents/MacOS/Microsoft Edge' })
  assert.equal(macFound.pdfBrowser, 'Microsoft Edge')
  assert.equal(macFound.pdfExportSupported, true)
  const windows = runtimeCapabilities({ platform: 'win32', env: { ProgramFiles: 'C:\\Program Files', LOCALAPPDATA: 'C:\\Users\\a\\AppData\\Local' }, home: 'C:\\Users\\a', exists: (candidate) => candidate.endsWith('msedge.exe') })
  assert.equal(windows.isMac, false)
  assert.equal(windows.mailSupported, true)
  assert.equal(windows.pdfBrowser, 'msedge.exe')
})

test('client only offers mail on Windows and explains macOS compatibility in Settings', () => {
  const source = readFileSync(new URL('../client.js', import.meta.url), 'utf8')
  assert.match(source, /const \[runtime, setRuntime\] = React\.useState/)
  assert.match(source, /if \(status && status\.runtime\) setRuntime/)
  assert.match(source, /windowsOnly: true/)
  assert.match(source, /runtime\.mailSupported !== false/)
  assert.match(source, /runtime\.pdfExportSupported === false/)
  assert.match(source, /macOS 兼容模式/)
  assert.match(source, /本机 Outlook 邮件摘要仅支持 Windows，因此已在 macOS 隐藏邮件入口/)
  assert.match(source, /GTIIT_PDF_BROWSER/)
})

test('host exposes runtime capabilities in status and rejects mail runs on non-Windows', () => {
  const source = readFileSync(new URL('../index.js', import.meta.url), 'utf8')
  assert.match(source, /runtime: runtimeCapabilities\(\),/)
  assert.match(source, /mailSupported: platform === 'win32'/)
  assert.match(source, /if \(process\.platform !== 'win32'\) \{\s+const message = '本机 Outlook 只读摘要目前仅支持 Windows；macOS 上的其他 GTIIT Moodle 功能仍可正常使用。'/)
  assert.match(source, /if \(mailTimer \|\| process\.platform !== 'win32'\) return/)
})
