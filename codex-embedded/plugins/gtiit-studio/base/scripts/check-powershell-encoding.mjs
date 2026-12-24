#!/usr/bin/env node
/**
 * Windows PowerShell 5.1 reads a BOM-less .ps1 file in the system ANSI code
 * page.  Any non-ASCII literal (our Chinese Outlook labels and weekday names)
 * then becomes mojibake and can break parsing altogether.
 *
 * Keep every PowerShell script that contains non-ASCII text as UTF-8 *with*
 * a BOM.  `npm test` / `npm run check` fail if an editor ever removes it;
 * `npm pack`'s prepack hook restores the BOM before building the package.
 */
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const directory = path.dirname(fileURLToPath(import.meta.url))
const BOM = Buffer.from([0xef, 0xbb, 0xbf])
const fix = process.argv.includes('--fix')
const missing = []
let changed = 0

for (const name of fs.readdirSync(directory).filter((entry) => entry.endsWith('.ps1')).sort()) {
  const file = path.join(directory, name)
  const bytes = fs.readFileSync(file)
  const hasBom = bytes.subarray(0, 3).equals(BOM)
  const text = bytes.toString('utf8')
  if (!Buffer.from(text, 'utf8').equals(bytes)) {
    throw new Error(`${name} is not valid UTF-8`)
  }
  const hasNonAscii = /[^\x00-\x7f]/.test(text)
  if (!hasNonAscii || hasBom) continue
  if (fix) {
    fs.writeFileSync(file, Buffer.concat([BOM, bytes]))
    changed += 1
    console.log(`[encoding] Added UTF-8 BOM: ${name}`)
  } else {
    missing.push(name)
  }
}

if (missing.length) {
  console.error(
    `PowerShell scripts with non-ASCII text must use UTF-8 WITH BOM for Windows PowerShell 5.1: ${missing.join(', ')}. ` +
    'Run `npm run fix:ps1-encoding` or reinstall the current package; do not strip the BOM when editing.',
  )
  process.exitCode = 1
} else if (changed > 0) {
  console.log(`[encoding] Repaired ${changed} PowerShell script(s).`)
} else {
  console.log('[encoding] PowerShell UTF-8 BOM guard passed.')
}
