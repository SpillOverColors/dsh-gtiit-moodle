#!/usr/bin/env node
/**
 * Cross-platform installer for an extracted GTIIT Moodle release ZIP.
 * Works on macOS, Windows and Linux with Node.js 18+; Windows users may also
 * use the PowerShell installer. It only invokes the official DSH CLI after
 * verifying every bundled package against SHA256SUMS.txt.
 */
import { createHash } from 'node:crypto'
import { existsSync, readFileSync } from 'node:fs'
import { homedir } from 'node:os'
import { delimiter, dirname, join, resolve } from 'node:path'
import { spawnSync } from 'node:child_process'
import { fileURLToPath, pathToFileURL } from 'node:url'

function releaseRoot(scriptUrl = import.meta.url) {
  const here = dirname(fileURLToPath(scriptUrl))
  return existsSync(join(here, 'packages')) ? here : resolve(here, '..')
}

function readChecksums(text) {
  const result = new Map()
  for (const line of String(text || '').replace(/^\uFEFF/, '').split(/\r?\n/)) {
    const match = /^([a-fA-F0-9]{64})\s+\*?(packages\/[A-Za-z0-9._-]+\.tgz)$/.exec(line.trim())
    if (match) result.set(match[2], match[1].toLowerCase())
  }
  return result
}

function sha256File(path) {
  return createHash('sha256').update(readFileSync(path)).digest('hex')
}

function parseArgs(argv) {
  const options = { profile: 'desktop', dsh: '', force: false, dryRun: false }
  for (let i = 0; i < argv.length; i += 1) {
    const arg = argv[i]
    if (arg === '--force' || arg === '-Force') options.force = true
    else if (arg === '--dry-run' || arg === '--dryrun' || arg === '-DryRun') options.dryRun = true
    else if (arg === '--profile' || arg === '-Profile') {
      if (!argv[i + 1]) throw new Error('--profile requires a value')
      options.profile = argv[++i]
    } else if (arg === '--dsh' || arg === '-DshPath') {
      if (!argv[i + 1]) throw new Error('--dsh requires an executable path')
      options.dsh = argv[++i]
    } else if (arg === '--help' || arg === '-h') options.help = true
    else throw new Error('Unknown argument: ' + arg)
  }
  if (!/^[A-Za-z0-9._-]+$/.test(options.profile)) throw new Error('Invalid DSH profile name.')
  return options
}

function findDshCli({ explicit = '', platform = process.platform, env = process.env } = {}) {
  const requested = String(explicit || env.DSH_CLI || '').trim()
  if (requested) return requested
  const home = env.HOME || env.USERPROFILE || homedir()
  const candidates = []
  if (platform === 'darwin') {
    candidates.push(
      '/Applications/DeepSeek Harness.app/Contents/Resources/runtime/cli/bin/dsh',
      join(home, 'Applications/DeepSeek Harness.app/Contents/Resources/runtime/cli/bin/dsh'),
    )
  }
  if (platform === 'win32') {
    const local = env.LOCALAPPDATA || join(home, 'AppData', 'Local')
    candidates.push(join(local, 'Programs', 'DeepSeek Harness', 'resources', 'runtime', 'cli', 'bin', 'dsh.cmd'))
  }
  const names = platform === 'win32' ? ['dsh.cmd', 'dsh.exe', 'dsh'] : ['dsh']
  for (const directory of String(env.PATH || '').split(delimiter)) {
    if (directory) for (const name of names) candidates.push(join(directory, name))
  }
  const found = candidates.find((candidate) => existsSync(candidate))
  if (found) return found
  throw new Error('DSH CLI not found. Pass --dsh /path/to/dsh (macOS/Linux) or --dsh C:\\path\\to\\dsh.cmd (Windows). You can also set the DSH_CLI environment variable.')
}

function main(argv = process.argv.slice(2), { env = process.env, root = releaseRoot() } = {}) {
  try {
    const options = parseArgs(argv)
    if (options.help) {
      process.stdout.write('Usage: node install.mjs [--dry-run] [--force] [--profile desktop] [--dsh /path/to/dsh]\n')
      return 0
    }
    const sumsFile = join(root, 'SHA256SUMS.txt')
    if (!existsSync(sumsFile)) throw new Error('SHA256SUMS.txt is missing. Extract the complete release ZIP and run the installer from its folder (or from the dsh-gtiit-moodle source directory only for development).')
    const checksums = readChecksums(readFileSync(sumsFile, 'utf8'))
    const packages = Array.from(checksums.keys()).map((relative) => ({
      relative,
      path: join(root, relative),
      name: relative.replace(/^packages\//, '').replace(/-[0-9][0-9A-Za-z.-]*\.tgz$/, ''),
      expected: checksums.get(relative),
    }))
    if (!packages.some((pkg) => pkg.name === 'dsh-gtiit-moodle')) throw new Error('SHA256SUMS.txt does not list a dsh-gtiit-moodle package.')
    for (const pkg of packages) {
      if (!existsSync(pkg.path)) throw new Error('Missing bundled package: ' + pkg.relative + '. Extract the complete ZIP before installing.')
      if (sha256File(pkg.path) !== pkg.expected) throw new Error('SHA-256 mismatch for ' + pkg.relative + '. The archive may be incomplete or modified.')
    }
    if (!options.dryRun) options.dsh = findDshCli({ explicit: options.dsh, env })
    const profileDir = join(env.HOME || env.USERPROFILE || homedir(), '.dsh', 'profiles', options.profile)
    let installed = []
    let enabled = []
    const manifest = join(profileDir, 'package.json')
    if (existsSync(manifest)) {
      const data = JSON.parse(readFileSync(manifest, 'utf8').replace(/^\uFEFF/, ''))
      installed = Object.keys((data && data.dependencies) || {})
      enabled = (data && data.dsh && data.dsh.profile && Array.isArray(data.dsh.profile.bundles)) ? data.dsh.profile.bundles : []
    }
    for (const pkg of packages) {
      if (installed.includes(pkg.name) && !options.force) {
        process.stdout.write('[SKIP] ' + pkg.name + ' is already installed. Use --force to replace it with the bundled version.' + '\n')
        if (!enabled.includes(pkg.name)) process.stdout.write('[WARN] ' + pkg.name + ' is installed but not enabled in this profile.\n')
        continue
      }
      if (options.dryRun) {
        process.stdout.write('[DRYRUN] dsh plugin --profile ' + options.profile + ' add ' + JSON.stringify(pkg.path) + '\n')
        continue
      }
      process.stdout.write('[INSTALL] ' + pkg.name + '\n')
      const result = spawnSync(options.dsh, ['plugin', '--profile', options.profile, 'add', pkg.path], {
        stdio: 'inherit',
        shell: process.platform === 'win32' && /\.cmd$/i.test(options.dsh),
        env,
      })
      if (result.error) throw result.error
      if (result.status !== 0) throw new Error('DSH CLI exited with code ' + result.status + ' while installing ' + pkg.name + '.')
      process.stdout.write('[OK] ' + pkg.name + '\n')
    }
    if (options.dryRun) process.stdout.write('[DRYRUN] Checksums passed. Nothing was changed.\n')
    else process.stdout.write('Done. Fully quit DSH and reopen it to load new host code.\n')
    return 0
  } catch (error) {
    process.stderr.write('Install failed: ' + (error instanceof Error ? error.message : String(error)) + '\n')
    return 1
  }
}

const invokedDirectly = process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href
if (invokedDirectly) process.exit(main())
export { main, parseArgs, readChecksums, releaseRoot, sha256File }
