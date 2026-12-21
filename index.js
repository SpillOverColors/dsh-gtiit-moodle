/**
 * dsh-gtiit-moodle — Host half.
 *
 * Keeps the Moodle web-service token in DSH's credential store. When the user
 * opts in, the login password is also kept in that local credential store for
 * automatic re-authentication; it is never logged or returned to the panel.
 * The browser half is served through a same-origin local API.
 */
import { spawn } from 'node:child_process'
import { createHash, randomBytes, randomUUID } from 'node:crypto'
import { existsSync, readFileSync } from 'node:fs'
import { createWriteStream } from 'node:fs'
import { copyFile, mkdir, mkdtemp, lstat, realpath, rename, rm, stat, unlink, writeFile } from 'node:fs/promises'
import { homedir, tmpdir } from 'node:os'
import { dirname, extname, isAbsolute, join, posix, resolve, sep } from 'node:path'
import { Readable } from 'node:stream'
import { pipeline } from 'node:stream/promises'
import { fileURLToPath, pathToFileURL } from 'node:url'
import {
  CATEGORY_LABELS,
  canonicalFileUrl,
  cleanText,
  HttpError,
  inferFileCategory,
  normalizeSiteUrl,
  sanitizeFileName,
  sanitizeSegment,
} from './lib/core.js'
import {
  analyzeLearning,
  normalizeAssignments,
  normalizeGradeReport,
  normalizeQuizzes,
  normalizeSubmissionStatus,
} from './lib/analytics.js'
import { assertSameOrigin, errorResponse, jsonResponse, readJson } from './lib/http.js'
import { MoodleConnection } from './lib/moodle.js'
import { findMissingDownloadRecords } from './lib/downloads.js'
import { downloadSegments, fileFormat, matchesDownloadPreferences, normalizePreferences, PREFERENCE_CATEGORIES } from './lib/preferences.js'
import { collectSchedule, DAY_SECONDS, isWebwork, linkWebworkEvents, mergeScheduleEvents, webworkEntry } from './lib/schedule.js'
import { currentTerm, enrichCourses, filterCoursesBySemesterScope } from './lib/terms.js'
import { buildMistakeLearningIntent, buildNativeLectureIntent, buildSelectedMaterialsIntent, buildVibeLearningIntent } from './lib/learning.js'
import { normalizeAttemptReview, normalizeQuizAttempts, quizEvidenceSummary } from './lib/quiz-evidence.js'
import { cleanPortalSnapshot, createPortalService } from './lib/portal-session.js'
import { createOutlookReader, DEFAULT_OUTLOOK_COM_SCRIPT_PATH } from './lib/outlook-local.js'
import {
  buildMailDigest,
  DIGEST_CATCHUP_HOURS,
  DIGEST_WINDOW_HOURS,
  mailScheduleState,
  normalizeMailDigestSettings,
  shouldRunDigest,
} from './lib/mail-digest.js'
import {
  analyzeOutlookMessages,
  analyzeOutlookMessagesWithDsh,
  cleanAnalysisCache,
  MailAnalysisError,
  normalizeMailAnalysisSettings,
  requestAiAnalysis,
  requestDshMailAnalysis,
} from './lib/mail-ai.js'
import {
  applySectionAutoRule,
  buildSubscriptionCatalog,
  buildGeneratedReviewUnits,
  cleanLearningNotice,
  cleanStudies,
  cleanSubscriptions,
  mergeScopedSubscriptionCatalog,
  normalizeSubmissionFiles,
  publicSubscriptions,
  scopeSubscriptionsToCourses,
  subscriptionSectionKey,
  subscriptionSummary,
  unitSelected,
} from './lib/subscriptions.js'
import { renderLectureDocument } from './lib/lecture-pdf.js'
import { parseQuizReviewUrl, quizReviewUrl, renderQuizReviewDocument } from './lib/review-pdf.js'

export const inject = ['webServer', 'credentials']

export const DEFAULT_SITE_URL = 'https://moodle.gtiit.edu.cn/moodle'
const CREDENTIAL_KEY = 'dsh-gtiit/moodle'
const API_PREFIX = '/gtiit/api'
const COURSE_TTL_MS = 5 * 60 * 1000
const CONTENTS_TTL_MS = 5 * 60 * 1000
const DEFAULT_SCAN_HOURS = 24
export const DEFAULT_SYNC_MINUTES = 4320
const PREFERENCES_VERSION = 4
// v3 is the first history format with stable per-digest deletion and an
// explicit optional historical range. Digests from every older release are
// intentionally discarded once during this upgrade.
const MAIL_DIGEST_VERSION = 3
const MAIL_ANALYSIS_CREDENTIAL_KEY = 'gtiit.moodle.mail.analysis.v1'
const MAX_BODY_BYTES = 1024 * 1024
const AUTO_SYNC_BATCH = 200
const OPENABLE = new Set([
  '.pdf', '.ppt', '.pptx', '.doc', '.docx', '.xls', '.xlsx', '.txt', '.md',
  '.csv', '.png', '.jpg', '.jpeg', '.gif', '.webp', '.zip', '.rar', '.7z',
  '.mp4', '.mov', '.mp3', '.wav',
])

function plainText(value, maxLength = 240) {
  const text = String(value ?? '')
    .replace(/[\u0000-\u001f\u007f]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
  return Array.from(text).slice(0, maxLength).join('').trim()
}

function publicMessage(error, fallback) {
  return error instanceof HttpError && error.message ? error.message : fallback
}

function cleanIgnored(input) {
  if (!Array.isArray(input)) return []
  const output = []
  const seen = new Set()
  for (const value of input) {
    if (typeof value !== 'string') continue
    const id = value.trim()
    if (id === '' || id.length > 200 || seen.has(id)) continue
    seen.add(id)
    output.push(id)
    if (output.length >= 500) break
  }
  return output
}

function isFatalAuthError(error) {
  // Moodle maps both invalidtoken and accessexception to HTTP 401. Only an
  // expired/invalid login should abort the whole schedule; a single denied
  // optional service is recorded as a partial diagnostic instead.
  return error instanceof HttpError && error.status === 401 && error.moodleCode !== 'accessexception'
}

// A previously saved external link is not evidence of a current course
// activity. Do not revive WeBWorK deep links while restoring old settings.
function savedScheduleUrl(item, siteUrl) {
  if (isWebwork(item)) return ''
  try {
    const url = new URL(String(item.url || ''))
    const base = new URL(siteUrl)
    if (url.username || url.password || url.origin !== base.origin ||
        !url.pathname.startsWith(base.pathname.replace(/\/$/, '') + '/')) return ''
    // Only retain canonical Moodle navigation, not a fragment, return URL,
    // or remembered launch/session parameters from an old snapshot.
    if (!/\/(?:mod\/[a-z0-9_]+|course)\/view\.php$/.test(url.pathname)) return ''
    const id = url.searchParams.get('id') || ''
    if (!/^[1-9]\d*$/.test(id)) return ''
    url.search = '?id=' + id
    url.hash = ''
    return url.href
  } catch {
    return ''
  }
}

function cleanIgnoredSnapshots(input, siteUrl) {
  if (!Array.isArray(input)) return []
  const output = []
  const seen = new Set()
  for (const item of input.slice(0, 500)) {
    if (!item || typeof item !== 'object') continue
    const id = plainText(item.id, 200)
    const timesort = Number(item.timesort)
    if (id === '' || seen.has(id) || !Number.isFinite(timesort) || timesort <= 0) continue
    seen.add(id)
    output.push({
      id,
      name: plainText(item.name, 240),
      timesort: Math.floor(timesort),
      courseId: Math.max(0, Math.floor(Number(item.courseId) || 0)),
      course: plainText(item.course, 240),
      kind: plainText(item.kind, 40),
      action: plainText(item.action, 100),
      url: savedScheduleUrl(item, siteUrl),
      completed: item.completed === true,
      state: plainText(item.state, 40),
    })
  }
  return output
}

function cleanManual(input, newId) {
  if (!Array.isArray(input)) return []
  const output = []
  const used = new Set()
  for (const item of input.slice(0, 200)) {
    if (!item || typeof item !== 'object') continue
    const name = plainText(item.name, 200)
    const timesort = Number(item.timesort)
    if (name === '' || !Number.isFinite(timesort) || timesort <= 0) continue
    let id = typeof item.id === 'string' ? item.id.trim() : ''
    if (id === '' || id.length > 160 || used.has(id)) id = newId()
    while (used.has(id)) id = newId()
    used.add(id)
    output.push({
      id,
      name,
      timesort: Math.floor(timesort),
      course: plainText(item.course, 160),
    })
  }
  return output
}

function cleanDownloads(input) {
  if (!Array.isArray(input)) return []
  const output = []
  for (const item of input.slice(-2000)) {
    if (!item || typeof item !== 'object') continue
    const url = typeof item.url === 'string' ? item.url.trim() : ''
    const path = plainText(item.path, 1000)
    if (url === '' || path === '' || isAbsolute(path) || path.includes('\0')) continue
    const bytes = Number(item.bytes)
    output.push({
      url,
      path,
      name: plainText(item.name, 240),
      courseId: Number(item.courseId) || 0,
      courseName: plainText(item.courseName, 240),
      term: plainText(item.term, 80),
      category: CATEGORY_LABELS[item.category] ? item.category : 'other',
      format: fileFormat(item.name),
      sectionName: plainText(item.sectionName, 200),
      moduleName: plainText(item.moduleName, 240),
      bytes: Number.isFinite(bytes) && bytes > 0 ? Math.floor(bytes) : 0,
      remoteModified: Number(item.remoteModified) > 0 ? Math.floor(Number(item.remoteModified)) : 0,
      backupPath: typeof item.backupPath === 'string' ? plainText(item.backupPath, 1000) : '',
      replaced: item.replaced === true,
      downloadedAt: Number(item.downloadedAt) || 0,
    })
    if (output.length >= 2000) break
  }
  return output
}

// URLs the user deleted outside the plugin. They stay out of automatic
// downloads until the user explicitly asks to download them again. Keep this
// separate from `downloads`: a tombstone must never count as a saved file.
function cleanRemovedDownloads(input) {
  if (!Array.isArray(input)) return []
  const output = []
  const seen = new Set()
  for (const item of input.slice(-2000)) {
    if (typeof item !== 'string') continue
    const url = item.trim()
    if (url === '' || url.length > 4000 || seen.has(url)) continue
    try {
      const parsed = new URL(url)
      if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') continue
    } catch {
      continue
    }
    seen.add(url)
    output.push(url)
  }
  return output
}

const MISTAKE_MASTERY_STATES = new Set(['unmastered', 'learning', 'mastered'])

/** Local-only review marks. Unknown or historical keys are discarded. */
function cleanMistakeMastery(input) {
  const output = {}
  if (!input || typeof input !== 'object' || Array.isArray(input)) return output
  let accepted = 0
  for (const [key, status] of Object.entries(input)) {
    if (accepted >= 2000) break
    if (!/^\d{1,12}:[A-Za-z0-9_.:-]{1,96}$/.test(key) || !MISTAKE_MASTERY_STATES.has(status)) continue
    output[key] = status
    accepted += 1
  }
  return output
}

function cleanMailState(input) {
  const source = input && typeof input === 'object' && !Array.isArray(input) ? input : {}
  const currentVersion = Number(source.version) === MAIL_DIGEST_VERSION
  const epoch = (value) => {
    const number = Number(value)
    return Number.isFinite(number) && number > 0 ? Math.floor(number) : 0
  }
  const digests = (currentVersion && Array.isArray(source.digests) ? source.digests : [])
    .filter((item) => item && typeof item === 'object' && typeof item.id === 'string' && item.id !== '' &&
      typeof item.generatedAt === 'string' && Number.isFinite(Date.parse(item.generatedAt)) && Array.isArray(item.messages))
    .slice(-30)
  return {
    version: MAIL_DIGEST_VERSION,
    settings: normalizeMailDigestSettings(source.settings),
    lastSlot: epoch(source.lastSlot),
    lastAttemptAt: epoch(source.lastAttemptAt),
    lastSuccessAt: epoch(source.lastSuccessAt),
    lastError: plainText(source.lastError, 500),
    analysis: normalizeMailAnalysisSettings(source.analysis),
    analysisCache: currentVersion ? cleanAnalysisCache(source.analysisCache) : {},
    digests,
  }
}

function cleanState(file, newId, siteUrl) {
  let stored = null
  try {
    stored = JSON.parse(readFileSync(file, 'utf8'))
  } catch {
    stored = null
  }
  const downloadDir = stored && typeof stored.downloadDir === 'string' && isAbsolute(stored.downloadDir.trim())
    ? resolve(stored.downloadDir.trim())
    : ''
  // Migrate the old download-centric settings once. Subscriptions now mirror
  // the Moodle page and downloads use its section names; automatic background
  // refresh is the default. After migration the saved choice is respected.
  const storedPrefs = normalizePreferences(stored && stored.preferences)
  const preferences = stored && stored.preferencesVersion === PREFERENCES_VERSION
    ? storedPrefs
    : {
        ...storedPrefs,
        autoSync: true,
        syncIntervalMinutes: 1440,
        lectureLanguage: 'bilingual',
        skipDownloaded: false,
        overwriteExisting: true,
      }
  return {
    preferencesVersion: PREFERENCES_VERSION,
    downloadDir,
    manualEvents: cleanManual(stored && stored.manualEvents, newId),
    ignoredEvents: cleanIgnored(stored && stored.ignoredEvents),
    ignoredSnapshots: cleanIgnoredSnapshots(stored && stored.ignoredSnapshots, siteUrl),
    preferences,
    downloads: cleanDownloads(stored && stored.downloads),
    removedDownloads: cleanRemovedDownloads(stored && stored.removedDownloads),
    subscriptions: cleanSubscriptions(stored && stored.subscriptions),
    studies: cleanStudies(stored && stored.studies),
    learningNotice: cleanLearningNotice(stored && stored.learningNotice),
    mistakeMastery: cleanMistakeMastery(stored && stored.mistakeMastery),
    portalSnapshot: cleanPortalSnapshot(stored && stored.portalSnapshot),
    mail: cleanMailState(stored && stored.mail),
  }
}

function profileFromSiteInfo(info, fallbackUsername) {
  const userid = Number(info && info.userid)
  if (!Number.isFinite(userid) || userid <= 0) throw new HttpError(502, 'Moodle 没有返回有效的用户编号。')
  return {
    userid,
    fullname: cleanText(info && info.fullname) || fallbackUsername,
    sitename: cleanText(info && info.sitename) || 'GTIIT Moodle',
    username: cleanText(info && info.username) || fallbackUsername,
  }
}

function launchTarget(target) {
  return new Promise((resolveLaunch) => {
    const platform = process.platform
    const command = platform === 'win32' ? 'explorer.exe' : (platform === 'darwin' ? 'open' : 'xdg-open')
    let child
    try {
      child = spawn(command, [target], { detached: true, stdio: 'ignore', windowsHide: false })
    } catch (error) {
      resolveLaunch({ ok: false, error: error instanceof Error ? error.message : String(error) })
      return
    }
    let settled = false
    child.once('spawn', () => {
      if (settled) return
      settled = true
      resolveLaunch({ ok: true })
    })
    child.once('error', (error) => {
      if (settled) return
      settled = true
      resolveLaunch({ ok: false, error: error instanceof Error ? error.message : String(error) })
    })
    child.unref()
  })
}

/**
 * Return Chromium-compatible browser candidates in preference order.
 * No candidate is probed here; callers decide whether it exists. This keeps
 * the platform selection testable on any build machine.
 */
export function pdfBrowserCandidates({ platform = process.platform, env = process.env, home = homedir() } = {}) {
  const safeEnv = env && typeof env === 'object' ? env : {}
  const candidates = [String(safeEnv.GTIIT_PDF_BROWSER || '').trim()]
  if (platform === 'win32') {
    candidates.push(
      join(safeEnv['ProgramFiles(x86)'] || 'C:\\Program Files (x86)', 'Microsoft', 'Edge', 'Application', 'msedge.exe'),
      join(safeEnv.ProgramFiles || 'C:\\Program Files', 'Microsoft', 'Edge', 'Application', 'msedge.exe'),
      join(safeEnv.LOCALAPPDATA || '', 'Google', 'Chrome', 'Application', 'chrome.exe'),
      join(safeEnv.ProgramFiles || 'C:\\Program Files', 'Google', 'Chrome', 'Application', 'chrome.exe'),
    )
  } else if (platform === 'darwin') {
    const applications = [posix.join(String(home || '/Users'), 'Applications'), '/Applications']
    const bundles = [
      ['Google Chrome.app', 'Contents/MacOS/Google Chrome'],
      ['Microsoft Edge.app', 'Contents/MacOS/Microsoft Edge'],
      ['Chromium.app', 'Contents/MacOS/Chromium'],
      ['Brave Browser.app', 'Contents/MacOS/Brave Browser'],
    ]
    for (const [bundle, executable] of bundles) {
      for (const directory of applications) candidates.push(posix.join(directory, bundle, executable))
    }
  }
  return Array.from(new Set(candidates.filter(Boolean)))
}

function localPdfBrowser() {
  return pdfBrowserCandidates().find((candidate) => existsSync(candidate)) || ''
}

/**
 * Host capabilities used by the client to hide Windows-only surfaces on macOS
 * and to explain missing PDF tooling instead of failing with an opaque error.
 */
export function runtimeCapabilities({ platform = process.platform, env = process.env, home = homedir(), exists = existsSync } = {}) {
  let pdfBrowser = ''
  for (const candidate of pdfBrowserCandidates({ platform, env, home })) {
    try {
      if (exists(candidate)) {
        pdfBrowser = candidate.split(/[\\/]/).pop() || candidate
        break
      }
    } catch {
      // An unreadable candidate is simply not usable.
    }
  }
  return {
    platform,
    isMac: platform === 'darwin',
    mailSupported: platform === 'win32',
    pdfExportSupported: pdfBrowser !== '',
    pdfBrowser,
  }
}

/**
 * Print trusted, fully escaped local HTML to PDF with the user's already
 * installed Chromium. No network service or temporary web server is involved.
 */
export async function printHtmlToPdf(html, outputFile, options = {}) {
  const browser = options.browser || localPdfBrowser()
  if (!browser) throw new Error('未找到可用于导出 PDF 的 Chrome、Edge 或 Chromium。macOS 可设置环境变量 GTIIT_PDF_BROWSER 为 Chrome 可执行文件的完整路径后重试。')
  const temporary = await mkdtemp(join(tmpdir(), 'dsh-gtiit-review-'))
  const input = join(temporary, 'review.html')
  try {
    await mkdir(dirname(outputFile), { recursive: true })
    await writeFile(input, html, 'utf8')
    await new Promise((resolvePrint, rejectPrint) => {
      const child = spawn(browser, [
        '--headless=new', '--disable-gpu', '--no-first-run', '--no-default-browser-check',
        '--disable-background-networking', '--disable-extensions', '--disable-sync',
        '--no-pdf-header-footer', '--user-data-dir=' + join(temporary, 'profile'),
        '--print-to-pdf=' + outputFile, pathToFileURL(input).href,
      ], { windowsHide: true, stdio: 'ignore' })
      const timer = setTimeout(() => { try { child.kill() } catch {} ; rejectPrint(new Error('PDF 导出超时。')) }, 45000)
      child.once('error', (error) => { clearTimeout(timer); rejectPrint(error) })
      child.once('exit', (code) => {
        clearTimeout(timer)
        if (code === 0) resolvePrint()
        else rejectPrint(new Error('PDF 导出程序退出（' + code + '）。'))
      })
    })
    const info = await stat(outputFile)
    if (!info.isFile() || info.size < 500) throw new Error('PDF 导出没有生成有效文件。')
    return { path: outputFile, bytes: info.size }
  } finally {
    await rm(temporary, { recursive: true, force: true }).catch(() => {})
  }
}

/**
 * Build the service with injectable side effects so the HTTP contract can be
 * exercised without DSH, the network, or launching Explorer.
 */
export function createService({
  config = {},
  credentials,
  getPicker = () => undefined,
  fetchImpl,
  newId = () => 'manual-' + Date.now() + '-' + randomBytes(5).toString('hex'),
  nowMs = () => Date.now(),
  settingsFile = fileURLToPath(new URL('./gtiit-settings.json', import.meta.url)),
  launch = launchTarget,
  outlookReader = null,
  printPdf = printHtmlToPdf,
  mailModelRunner = null,
} = {}) {
  if (!credentials || typeof credentials.readRecord !== 'function') throw new Error('credentials service is required')
  const siteUrl = normalizeSiteUrl(config.siteUrl || DEFAULT_SITE_URL)
  const configuredDefault = typeof config.downloadDir === 'string' ? config.downloadDir.trim() : ''
  const defaultDir = resolve(configuredDefault || join(homedir(), 'Downloads', 'GTIIT Moodle'))
  const configuredHours = Number(config.scanIntervalHours)
  const scanIntervalHours = Number.isFinite(configuredHours) && configuredHours > 0 ? configuredHours : DEFAULT_SCAN_HOURS
  const scanIntervalMs = scanIntervalHours * 3600 * 1000
  const connection = new MoodleConnection({ siteUrl, fetchImpl })
  const nowSeconds = () => Math.floor(nowMs() / 1000)

  let state = cleanState(settingsFile, newId, siteUrl)
  const syncIntervalMinutesNow = () => normalizePreferences(state.preferences).syncIntervalMinutes || DEFAULT_SYNC_MINUTES
  const syncIntervalMsNow = () => syncIntervalMinutesNow() * 60 * 1000
  let exportingLecture = false
  let writeTail = Promise.resolve()
  let downloadTail = Promise.resolve()
  let coursesCache = { owner: '', at: 0, courses: [] }
  const contentsCache = new Map()
  let ltiCache = { owner: '', at: 0, key: '', data: null }
  let scanCache = { owner: '', at: 0, events: [], diagnostics: {}, mode: '', scope: '' }
  let analyticsCache = { owner: '', at: 0, data: null, scope: '' }
  let analyticsPromise = null
  const quizEvidenceCache = new Map()
  const studentsPortal = createPortalService({
    credentials,
    fetchImpl,
    now: nowMs,
    initialSnapshot: state.portalSnapshot,
    onSnapshotSaved: async (snapshot) => { await commitState({ portalSnapshot: snapshot }) },
    onSnapshotCleared: async () => { await commitState({ portalSnapshot: null }) },
  })
  let learningBridge = null
  let nativePromptBridge = null
  let activeSync = null
  let autoSyncStop = null
  let activeMailRun = null
  let mailTimer = null
  const outlook = outlookReader || createOutlookReader({ nowMs, comScriptPath: DEFAULT_OUTLOOK_COM_SCRIPT_PATH })
  let mailModelBridge = mailModelRunner && typeof mailModelRunner === 'object' ? mailModelRunner : null
  let syncState = {
    status: 'idle',
    lastSyncAt: 0,
    lastAttemptAt: 0,
    lastError: '',
    downloaded: 0,
    discovered: 0,
    matched: 0,
    coursesScanned: 0,
    message: '',
    messageAt: 0,
  }

  function downloadRoot() {
    return state.downloadDir || defaultDir
  }

  function clearUserData() {
    coursesCache = { owner: '', at: 0, courses: [] }
    contentsCache.clear()
    ltiCache = { owner: '', at: 0, key: '', data: null }
    scanCache = { owner: '', at: 0, events: [], diagnostics: {}, mode: '', scope: '' }
    analyticsCache = { owner: '', at: 0, data: null, scope: '' }
    analyticsPromise = null
  }

  function commitState(patch) {
    const operation = writeTail.catch(() => {}).then(async () => {
      // Accept an updater so background sync can merge one course without
      // overwriting subscription choices made by the user while it was running.
      const changes = typeof patch === 'function' ? patch(state) : patch
      const next = { ...state, ...changes }
      const body = JSON.stringify(next, null, 2) + '\n'
      const directory = dirname(settingsFile)
      await mkdir(directory, { recursive: true })
      const temporary = settingsFile + '.' + process.pid + '.tmp'
      await writeFile(temporary, body, 'utf8')
      await rename(temporary, settingsFile)
      state = next
      return next
    })
    writeTail = operation.catch(() => {})
    return operation
  }

  /**
   * The download library is a record of what was saved, not a directory
   * listing. Reconcile it with disk before reporting or using it, otherwise
   * files deleted outside the plugin stay "downloaded" forever.
   */
  async function reconcileDownloads() {
    const snapshot = state.downloads
    if (snapshot.length === 0) return 0
    const missing = await findMissingDownloadRecords(downloadRoot(), snapshot)
    if (missing.length === 0) return 0
    // Match snapshot objects rather than URLs: a file re-downloaded while
    // this check was in flight has a new record and must be kept.
    const gone = new Set(missing)
    let removed = 0
    await commitState((latest) => {
      const downloads = latest.downloads.filter((record) => !gone.has(record))
      const stillSaved = new Set(downloads.map((record) => record.url))
      const removedUrls = latest.downloads
        .filter((record) => gone.has(record) && !stillSaved.has(record.url))
        .map((record) => record.url)
      removed = latest.downloads.length - downloads.length
      return { downloads, removedDownloads: cleanRemovedDownloads((latest.removedDownloads || []).concat(removedUrls)) }
    })
    return removed
  }

  async function readSession() {
    let record
    try {
      record = await credentials.readRecord(CREDENTIAL_KEY)
    } catch {
      return undefined
    }
    if (!record || record.kind !== 'grant' || !record.payload || typeof record.payload !== 'object') return undefined
    const payload = record.payload
    if (typeof payload.token !== 'string' || payload.token === '') return undefined
    if (!payload.profile || typeof payload.profile !== 'object') return undefined
    if (payload.siteUrl !== siteUrl) return undefined
    return payload
  }

  async function requireSession() {
    const session = await readSession()
    if (!session) throw new HttpError(401, '尚未登录，请先使用 GTIIT 账号登录。')
    return session
  }

  function storedCredentials(session) {
    if (!session || typeof session.username !== 'string' || typeof session.password !== 'string') return null
    if (session.username === '' || session.password === '') return null
    return { username: session.username, password: session.password }
  }

  function isAuthFailure(error) {
    return error instanceof HttpError && (error.status === 401 || error.moodleCode === 'invalidtoken')
  }

  async function persistSession(token, profile, remembered) {
    const login = remembered && typeof remembered.username === 'string' && typeof remembered.password === 'string'
      && remembered.username !== '' && remembered.password !== ''
      ? { username: remembered.username, password: remembered.password }
      : null
    const payload = { token, profile, siteUrl }
    if (login) {
      payload.username = login.username
      payload.password = login.password
      payload.remember = true
    }
    await credentials.modifyRecord(CREDENTIAL_KEY, async () => ({ kind: 'grant', payload }))
    clearUserData()
    return payload
  }

  /** Exchange DSH-stored credentials again for a fresh Moodle token. */
  async function renewStoredSession(session) {
    const stored = storedCredentials(session)
    if (!stored) return null
    const token = await connection.exchangeToken(stored.username, stored.password)
    const info = await connection.siteInfo(token)
    const profile = profileFromSiteInfo(info, stored.username)
    return persistSession(token, profile, stored)
  }

  /** Validate a token and transparently renew it with the stored credential. */
  async function ensureSession(session) {
    try {
      const info = await connection.siteInfo(session.token)
      return { ...session, profile: profileFromSiteInfo(info, session.profile.username || '') }
    } catch (error) {
      if (!isAuthFailure(error) || !storedCredentials(session)) throw error
      const renewed = await renewStoredSession(session)
      if (!renewed) throw error
      return renewed
    }
  }

  async function discardSession() {
    try {
      await credentials.deleteRecord(CREDENTIAL_KEY)
    } catch {
      // A broken credential record must not make the panel unusable.
    }
    clearUserData()
  }

  async function status() {
    const base = {
      loggedIn: false,
      autoLogin: false,
      runtime: runtimeCapabilities(),
      siteUrl,
      downloadDir: downloadRoot(),
      defaultDir,
      isCustom: state.downloadDir !== '',
      scanIntervalHours,
      syncIntervalMinutes: syncIntervalMinutesNow(),
      sync: syncSnapshot(),
    }
    const session = await readSession()
    if (!session) return base
    const remembered = storedCredentials(session) !== null
    try {
      // Status is the one place where a stale token is deliberately probed.
      const info = await connection.siteInfo(session.token)
      session.profile = profileFromSiteInfo(info, session.profile.username || '')
      return { ...base, loggedIn: true, autoLogin: remembered, profile: session.profile }
    } catch (error) {
      if (isAuthFailure(error) && remembered) {
        try {
          const renewed = await renewStoredSession(session)
          return {
            ...base,
            loggedIn: true,
            autoLogin: true,
            profile: renewed.profile,
            warning: '登录令牌已过期，已使用 DSH 凭据库里的账号自动续期。',
          }
        } catch (renewError) {
          if (isAuthFailure(renewError)) {
            await discardSession()
            return { ...base, autoLogin: false, warning: '自动重新登录失败，请重新输入 GTIIT Moodle 密码。' }
          }
          return {
            ...base,
            autoLogin: true,
            warning: '自动重新登录暂时失败：' + publicMessage(renewError, 'Moodle 暂时无法连接'),
          }
        }
      }
      if (isAuthFailure(error)) {
        await discardSession()
        return { ...base, autoLogin: false, warning: '登录状态已失效，请重新登录。' }
      }
      return {
        ...base,
        loggedIn: true,
        autoLogin: remembered,
        profile: session.profile,
        warning: '暂时无法校验登录状态：' + publicMessage(error, 'Moodle 暂时无法连接'),
      }
    }
  }

  async function login(body) {
    const username = plainText(body && body.username, 255)
    const password = body && typeof body.password === 'string' ? body.password : ''
    if (username === '' || password === '') throw new HttpError(400, '请填写 GTIIT 邮箱/账号和密码。')
    if (password.length > 1024) throw new HttpError(400, '密码内容过长。')
    const token = await connection.exchangeToken(username, password)
    const info = await connection.siteInfo(token)
    const profile = profileFromSiteInfo(info, username)
    const remember = !(body && body.remember === false)
    const saved = await persistSession(token, profile, remember ? { username, password } : null)
    syncState = { status: 'idle', lastSyncAt: 0, lastAttemptAt: 0, lastError: '', downloaded: 0, message: '', messageAt: 0 }
    stopAutoSync()
    if (normalizePreferences(state.preferences).autoSync) startAutoSync(2500)
    return { loggedIn: true, autoLogin: storedCredentials(saved) !== null, siteUrl, downloadDir: downloadRoot(), profile }
  }

  async function logout() {
    await credentials.deleteRecord(CREDENTIAL_KEY)
    clearUserData()
    syncState = { status: 'idle', lastSyncAt: 0, lastAttemptAt: 0, lastError: '', downloaded: 0, message: '', messageAt: 0 }
    return { loggedIn: false }
  }

  async function getCourses(session, refresh = false) {
    const owner = String(session.profile.userid)
    if (!refresh && coursesCache.owner === owner && nowMs() - coursesCache.at < COURSE_TTL_MS) {
      return filterCoursesBySemesterScope(coursesCache.courses, normalizePreferences(state.preferences).semesterScope, nowMs())
    }
    const raw = await connection.courses(session.token, session.profile.userid)
    // Cache every enriched course, then apply the user's semester scope. This
    // keeps a scope change immediate without another Moodle round trip.
    const allCourses = enrichCourses(raw)
    coursesCache = { owner, at: nowMs(), courses: allCourses }
    return filterCoursesBySemesterScope(allCourses, normalizePreferences(state.preferences).semesterScope, nowMs())
  }

  async function listCourses(refresh = false) {
    const session = await requireSession()
    const courses = await getCourses(session, refresh)
    return { courses, siteUrl, currentTerm: currentTerm(nowMs()).key }
  }

  function mapContents(raw, course) {
    const filesByUrl = new Map()
    const sections = (Array.isArray(raw) ? raw : []).map((section, sectionIndex) => ({
      id: Number(section && section.id) || sectionIndex + 1,
      name: cleanText(section && section.name),
      modules: (Array.isArray(section && section.modules) ? section.modules : []).map((module, moduleIndex) => {
        const files = []
        for (const item of Array.isArray(module && module.contents) ? module.contents : []) {
          if (!item || (item.type !== 'file' && item.type !== 'url') || typeof item.fileurl !== 'string') continue
          if (item.type !== 'file') continue
          const url = canonicalFileUrl(siteUrl, item.fileurl)
          if (url === null) continue
          const name = cleanText(item.filename) || cleanText(item.filepath).split('/').pop() || '未命名文件'
          const mimetype = typeof item.mimetype === 'string' ? item.mimetype.slice(0, 120) : ''
          const rawSize = Number(item.filesize)
          const file = {
            id: Number(item.id) || filesByUrl.size + 1,
            name,
            size: Number.isFinite(rawSize) && rawSize > 0 ? rawSize : 0,
            mimetype,
            url,
            filepath: cleanText(item.filepath),
            sectionName: cleanText(section && section.name),
            moduleName: cleanText(module && (module.name || module.modname)),
            uploaderId: Number.isFinite(Number(item.userid)) && Number(item.userid) > 0 ? String(Number(item.userid)) : '',
            author: cleanText(item.author),
            category: inferFileCategory(name, mimetype),
            remoteModified: Number(item.timemodified) > 0 ? Math.floor(Number(item.timemodified)) : 0,
            moduleId: Number(module && module.id) || moduleIndex + 1,
            modname: cleanText(module && module.modname) || 'resource',
            source: 'course',
          }
          files.push(file)
          filesByUrl.set(file.url, file)
        }
        const mappedModule = {
          id: Number(module && module.id) || moduleIndex + 1,
          name: cleanText(module && (module.name || module.modname)) || '未命名活动',
          modname: cleanText(module && module.modname),
          instance: Number(module && module.instance) || 0,
          webworkEntry: webworkEntry(module, course, siteUrl),
          files,
        }
        const moduleHidden = module.visible === false || Number(module.visible) === 0 ||
          module.uservisible === false || Number(module.uservisible) === 0
        // Keep the LTI discovery marker out of the serialized /contents
        // payload. It only lets the host inspect the official LTI list for a
        // generic-named activity already visible in this enrolled course.
        if (!mappedModule.webworkEntry && mappedModule.modname.toLowerCase() === 'lti' && !moduleHidden) {
          Object.defineProperty(mappedModule, '_ltiDiscovery', {
            value: { cmid: mappedModule.id, instance: mappedModule.instance },
            enumerable: false,
          })
        }
        return mappedModule
      }),
    }))
    return {
      course,
      sections,
      files: Array.from(filesByUrl.values()),
    }
  }

  async function getContents(session, courseId, refresh = false) {
    const courses = await getCourses(session)
    const course = courses.find((item) => item.id === courseId)
    if (!course) throw new HttpError(404, '课程不存在，或不在当前账号的课程列表中。')
    const owner = String(session.profile.userid)
    const key = owner + ':' + courseId
    const cached = contentsCache.get(key)
    if (!refresh && cached && nowMs() - cached.at < CONTENTS_TTL_MS) return cached.data
    const data = mapContents(await connection.contents(session.token, courseId), course)
    contentsCache.set(key, { at: nowMs(), data })
    if (contentsCache.size > 40) contentsCache.delete(contentsCache.keys().next().value)
    return data
  }

  function mergeWebworkEntryLists(...lists) {
    const output = []
    const seen = new Set()
    for (const list of lists) {
      for (const entry of Array.isArray(list) ? list : []) {
        if (!entry || typeof entry !== 'object') continue
        const courseId = Number(entry.courseId) || 0
        const key = courseId + ':' + (entry.cmid || entry.url || '')
        if (!(courseId > 0) || !entry.url || seen.has(key)) continue
        seen.add(key)
        output.push(entry)
      }
    }
    return output
  }

  async function ltiActivities(session, courseIds, refresh = false) {
    const ids = courseIds.map(Number).filter((id) => Number.isSafeInteger(id) && id > 0).sort((left, right) => left - right)
    if (ids.length === 0) return { ltis: [], warningsCount: 0 }
    const owner = String(session.profile.userid)
    const key = ids.join(',')
    if (!refresh && ltiCache.owner === owner && ltiCache.key === key && nowMs() - ltiCache.at < CONTENTS_TTL_MS) {
      return ltiCache.data
    }
    const raw = await connection.ltiActivities(session.token, ids)
    // Reduce the official LTI response to the minimal fields needed for
    // identification. In particular, the external toolurl is classified once
    // and then discarded, never cached, returned, logged or persisted.
    const data = {
      warningsCount: Array.isArray(raw.warnings) ? raw.warnings.length : 0,
      ltis: (Array.isArray(raw.ltis) ? raw.ltis : []).map((item) => ({
        id: Number(item && item.id) || 0,
        course: Number(item && item.course) || 0,
        coursemodule: Number(item && item.coursemodule) || 0,
        name: cleanText(item && item.name),
        webwork: isWebwork(item),
      })),
    }
    ltiCache = { owner, at: nowMs(), key, data }
    return data
  }

  /**
   * Turn visible Moodle course activities into course-specific WeBWorK entry
   * records. core_course_get_contents is the primary source. For an LTI
   * activity whose title does not mention WeBWorK, the official
   * mod_lti_get_ltis_by_courses metadata may identify it from the tool URL
   * host/path; that URL is never used as a jump target or returned.
   */
  async function loadWebworkEntries(session, courses, contentsList, failedCourseIds = new Set(), refresh = false) {
    const courseById = new Map()
    for (const course of Array.isArray(courses) ? courses : []) {
      const id = Number(course && course.id)
      if (id > 0) courseById.set(id, course)
    }
    const entries = []
    const seen = new Set()
    const addEntry = (entry) => {
      if (!entry || !(Number(entry.courseId) > 0) || !entry.url) return
      const key = entry.courseId + ':' + (entry.cmid || entry.url)
      if (seen.has(key)) return
      seen.add(key)
      entries.push(entry)
    }
    const ltiCandidates = []
    for (const bundle of contentsList) {
      const courseId = Number(bundle && bundle.course && bundle.course.id)
      for (const section of Array.isArray(bundle && bundle.sections) ? bundle.sections : []) {
        for (const module of Array.isArray(section && section.modules) ? section.modules : []) {
          if (module && module.webworkEntry) addEntry(module.webworkEntry)
          else if (module && module._ltiDiscovery && courseId > 0) {
            ltiCandidates.push({
              courseId,
              cmid: Number(module._ltiDiscovery.cmid) || 0,
              instance: Number(module._ltiDiscovery.instance) || 0,
              name: String(module.name || ''),
            })
          }
        }
      }
    }
    let status = failedCourseIds.size > 0 ? 'partial' : 'ok'
    const ltiCourseIds = Array.from(new Set(ltiCandidates.map((item) => item.courseId).filter((id) => id > 0)))
    if (ltiCourseIds.length > 0) {
      let ltiResult
      try {
        ltiResult = await ltiActivities(session, ltiCourseIds, refresh)
      } catch (error) {
        if (isFatalAuthError(error)) throw error
        return { entries, status: 'partial' }
      }
      if (Number(ltiResult.warningsCount) > 0) status = 'partial'
      const byCmid = new Map()
      const byInstance = new Map()
      for (const candidate of ltiCandidates) {
        if (candidate.cmid > 0) byCmid.set(candidate.courseId + ':' + candidate.cmid, candidate)
        if (candidate.instance > 0) byInstance.set(candidate.courseId + ':' + candidate.instance, candidate)
      }
      for (const raw of Array.isArray(ltiResult.ltis) ? ltiResult.ltis : []) {
        if (!raw || typeof raw !== 'object') continue
        const courseId = Number(raw.course) || 0
        const course = courseById.get(courseId)
        if (!course) continue
        const cmid = Number(raw.coursemodule) || 0
        const instance = Number(raw.id) || 0
        const candidate = byCmid.get(courseId + ':' + cmid) ||
          (instance > 0 ? byInstance.get(courseId + ':' + instance) : null)
        // Only enrich an activity already returned inside the visible course
        // contents; a tool absent there may be hidden or inaccessible.
        if (!candidate) continue
        const isWebworkTool = raw.webwork === true || isWebwork({ name: candidate.name })
        if (!isWebworkTool) continue
        addEntry(webworkEntry({
          id: candidate.cmid,
          coursemodule: candidate.cmid,
          instance: instance || candidate.instance,
          modname: 'lti',
          name: candidate.name || raw.name,
          webwork: true,
          visible: 1,
          uservisible: 1,
        }, course, siteUrl))
      }
    }
    return { entries, status }
  }

  async function discoverWebworkEntries(session, courses, refresh = false) {
    const contentsList = []
    const failed = new Set()
    for (const course of Array.isArray(courses) ? courses : []) {
      const courseId = Number(course && course.id)
      if (!(courseId > 0)) continue
      try {
        contentsList.push(await getContents(session, courseId, refresh))
      } catch (error) {
        if (isFatalAuthError(error)) throw error
        // One inaccessible course must not hide the other courses' entries.
        failed.add(courseId)
      }
    }
    return loadWebworkEntries(session, courses, contentsList, failed, refresh)
  }

  async function loadContents(body) {
    const session = await requireSession()
    const courseId = Number(body && (body.courseId ?? body.courseid))
    if (!Number.isInteger(courseId) || courseId <= 0) throw new HttpError(400, '缺少有效的课程编号。')
    const data = await getContents(session, courseId, Boolean(body && body.refresh))
    return data
  }

  async function locateFile(session, courseId, rawUrl) {
    const wanted = canonicalFileUrl(siteUrl, rawUrl)
    if (wanted === null) throw new HttpError(400, '所选文件地址无效。')
    // Own assignment submissions are not part of Moodle's course contents.
    // They are catalogued by subscription sync and can be downloaded directly.
    for (const unit of state.subscriptions.units) {
      const matched = unit.files.find((item) => item.url === wanted)
      if (matched && unit.courseId === courseId) {
        return {
          course: {
            id: courseId,
            fullname: unit.courseName,
            shortname: unit.courseName,
            termLabel: currentTerm(nowMs()).label,
          },
          file: matched,
        }
      }
    }
    let data = await getContents(session, courseId)
    let file = data.files.find((item) => item.url === wanted)
    if (!file) {
      // The course may have changed since the panel last listed it.
      data = await getContents(session, courseId, true)
      file = data.files.find((item) => item.url === wanted)
    }
    if (!file) throw new HttpError(400, '所选文件不在该课程当前的文件列表中。')
    return { course: data.course, file }
  }

  function finalName(fileName, counter) {
    if (counter <= 1) return fileName
    const extension = extname(fileName)
    const stem = extension === '' ? fileName : fileName.slice(0, fileName.length - extension.length)
    return stem + ' (' + counter + ')' + extension
  }

  async function availableName(directory, fileName) {
    for (let counter = 1; counter <= 500; counter += 1) {
      const candidate = finalName(fileName, counter)
      try {
        await lstat(join(directory, candidate))
      } catch (error) {
        if (error && error.code === 'ENOENT') return candidate
        throw error
      }
    }
    throw new HttpError(409, '同名文件过多，请先整理下载目录。')
  }

  async function downloadOne(token, course, file, root, preferences) {
    const response = await connection.fetchCourseFile(token, file.url)
    const termDir = sanitizeSegment(course.termLabel, '未识别学期')
    const courseDir = sanitizeSegment(course.fullname, '未命名课程')
    const sectionDir = sanitizeSegment(file.sectionName, '未分类章节')
    const segments = downloadSegments(preferences, { term: termDir, course: courseDir, section: sectionDir })
    const safeSegments = segments.map((segment, index) => sanitizeSegment(segment, index === 0 ? '未识别学期' : 'item'))
    const directory = join(root, ...safeSegments)
    const temporary = join(directory, '.gtiit-' + randomUUID() + '.part')
    let started = false
    try {
      await mkdir(directory, { recursive: true })
      if (response.body) {
        const output = createWriteStream(temporary, { flags: 'wx' })
        started = true
        await pipeline(Readable.fromWeb(response.body), output)
      } else {
        await writeFile(temporary, Buffer.alloc(0), { flag: 'wx' })
        started = true
      }
      const bytes = (await stat(temporary)).size
      const desiredName = sanitizeFileName(file.name, 'file')
      let fileName = desiredName
      let replaced = false
      let backupPath = ''
      if (preferences.overwriteExisting === false) {
        fileName = await availableName(directory, desiredName)
        await rename(temporary, join(directory, fileName))
      } else {
        const destination = join(directory, desiredName)
        let hadPrevious = false
        try {
          await lstat(destination)
          hadPrevious = true
        } catch (error) {
          if (!error || error.code !== 'ENOENT') throw error
        }
        if (hadPrevious) {
          // Never destroy the old handout. Keep an exact copy in a separate
          // per-replacement folder under the shared download root.
          const stamp = new Date().toISOString().replace(/[:.]/g, '-') + '-' + randomUUID().slice(0, 8)
          const backupSegments = [...safeSegments, '.gtiit-backups', stamp]
          const backupDirectory = join(root, ...backupSegments)
          await mkdir(backupDirectory, { recursive: true })
          await copyFile(destination, join(backupDirectory, desiredName))
          backupPath = [...backupSegments, desiredName].join('/')
        }
        try {
          await rename(temporary, destination)
          replaced = hadPrevious
        } catch (error) {
          // Windows can hold an old handout open in a PDF viewer. Do not
          // destroy the original; keep the new download beside it instead.
          if (!error || !['EEXIST', 'EPERM', 'EACCES', 'EBUSY'].includes(error.code)) throw error
          fileName = await availableName(directory, desiredName)
          await rename(temporary, join(directory, fileName))
        }
      }
      return {
        path: safeSegments.concat([fileName]).join('/'),
        fullPath: join(directory, fileName),
        bytes,
        replaced,
        backupPath,
      }
    } catch (error) {
      if (started) await unlink(temporary).catch(() => {})
      else if (response.body && typeof response.body.cancel === 'function') await response.body.cancel().catch(() => {})
      throw error
    }
  }

  function serializeDownload(task) {
    const result = downloadTail.catch(() => {}).then(task)
    downloadTail = result.catch(() => {})
    return result
  }

  async function downloadFiles(body) {
    const session = await requireSession()
    const requested = body && Array.isArray(body.files) ? body.files : []
    if (requested.length === 0) throw new HttpError(400, '没有选中任何文件。')
    if (requested.length > 300) throw new HttpError(400, '一次最多下载 300 个文件。')
    const root = downloadRoot()
    const preferences = normalizePreferences(state.preferences)
    await reconcileDownloads()
    const subscribedUrls = new Set()
    for (const unit of publicSubscriptions(state.subscriptions).units) {
      if (!unit.selected) continue
      for (const item of unit.files) subscribedUrls.add(item.url)
    }
    const library = state.downloads.slice()
    const added = []
    await mkdir(root, { recursive: true })
    const results = []
    for (const item of requested) {
      let file = null
      try {
        const courseId = Number(item && item.courseId)
        if (!Number.isInteger(courseId) || courseId <= 0) throw new HttpError(400, '缺少有效的课程编号。')
        const located = await locateFile(session, courseId, item && item.url)
        const requestedCategory = item && typeof item.category === 'string' ? item.category : ''
        const category = PREFERENCE_CATEGORIES.includes(requestedCategory) && requestedCategory !== 'all'
          ? requestedCategory
          : located.file.category
        file = { ...located.file, category }
        if (!matchesDownloadPreferences(located.file, courseId, preferences)) {
          results.push({ ok: false, skipped: true, name: file.name, reason: '这份文件的上传者、类型或格式被当前下载偏好排除，已跳过。' })
          continue
        }
        if (!subscribedUrls.has(located.file.url)) {
          results.push({ ok: false, skipped: true, name: file.name, reason: '尚未订阅这份资料，已跳过。请先在「订阅」中勾选再下载。' })
          continue
        }
        const existing = library.find((record) => record.url === file.url)
        if (existing && (preferences.skipDownloaded === true || preferences.overwriteExisting === false)) {
          const why = preferences.skipDownloaded === true ? '已开启“跳过已下载文件”' : '已关闭“替换时保留上一版本”'
          results.push({ ok: false, skipped: true, name: file.name, path: existing.path, reason: why + '，已跳过。' })
          continue
        }
        const saved = await downloadOne(session.token, located.course, file, root, preferences)
        const record = {
          url: file.url,
          name: file.name,
          path: saved.path,
          courseId,
          courseName: located.course.fullname || located.course.shortname || '',
          term: located.course.termLabel || '',
          category: file.category,
          format: fileFormat(file.name, file.mimetype),
          sectionName: file.sectionName || '',
          moduleName: file.moduleName || '',
          bytes: saved.bytes,
          remoteModified: Number(file.remoteModified) || 0,
          replaced: saved.replaced,
          backupPath: saved.backupPath || '',
          downloadedAt: nowSeconds(),
        }
        added.push(record)
        library.push(record)
        results.push({
          ok: true,
          name: file.name,
          path: saved.path,
          bytes: saved.bytes,
          category: file.category,
          format: record.format,
        })
      } catch (error) {
        if (error instanceof HttpError && error.status === 401) throw error
        results.push({
          ok: false,
          name: file ? file.name : '',
          error: publicMessage(error, '保存文件失败，请检查下载目录是否可写。'),
        })
      }
    }
    if (added.length > 0) {
      const addedUrls = new Set(added.map((record) => record.url))
      await commitState((latest) => ({
        downloads: latest.downloads.filter((record) => !addedUrls.has(record.url)).concat(added).slice(-2000),
        removedDownloads: cleanRemovedDownloads((latest.removedDownloads || []).filter((url) => !addedUrls.has(url))),
      }))
    }
    return { root, results }
  }

  async function reveal(body) {
    const requested = typeof (body && body.path) === 'string' ? body.path.trim() : ''
    if (requested.includes('\0') || isAbsolute(requested)) throw new HttpError(400, '只能打开下载目录里的内容。')
    const root = resolve(downloadRoot())
    await mkdir(root, { recursive: true })
    const realRoot = await realpath(root)
    const lexical = resolve(realRoot, requested || '.')
    if (lexical !== realRoot && !lexical.startsWith(realRoot + sep)) throw new HttpError(400, '只能打开下载目录里的内容。')
    let realTarget
    try {
      realTarget = await realpath(lexical)
    } catch {
      throw new HttpError(404, '文件不存在，可能已被移动或删除。')
    }
    if (realTarget !== realRoot && !realTarget.startsWith(realRoot + sep)) throw new HttpError(400, '只能打开下载目录里的内容。')
    const info = await stat(realTarget)
    const asFile = Boolean(body && body.mode === 'open' && info.isFile() && OPENABLE.has(extname(realTarget).toLowerCase()))
    const landing = asFile ? realTarget : (info.isFile() ? dirname(realTarget) : realTarget)
    const result = await launch(landing)
    if (!result || result.ok !== true) {
      throw new HttpError(502, '系统没有接受打开请求：' + ((result && result.error) || '未知原因'))
    }
    return { ok: true, openedAs: asFile ? 'file' : 'folder' }
  }

  /**
   * Preview means: make sure this file is on disk, then open that local file
   * outside the plugin. An existing download is reused. Otherwise a preview
   * download is allowed for any file in the current subscription catalog, even
   * before subscribing: the student explicitly clicked that one file, so the
   * preview is saved to 下载库 but does not subscribe the rest of its unit.
   */
  async function previewFile(body) {
    const session = await requireSession()
    const courseId = Number(body && body.courseId)
    if (!Number.isInteger(courseId) || courseId <= 0) throw new HttpError(400, '缺少有效的课程编号。')
    // Generated Review PDFs use the plugin's own gtiit-review: identifier.
    // They live under the same download root and can be revealed locally even
    // though they are not Moodle HTTP URLs.
    const reviewRecord = parseQuizReviewUrl(body && body.url)
    const wanted = reviewRecord ? String(body.url) : canonicalFileUrl(siteUrl, body && body.url)
    if (wanted === null) throw new HttpError(400, '所选文件地址无效。')
    await reconcileDownloads()
    const existing = state.downloads.find((record) => record.url === wanted)
    if (existing) {
      try {
        const opened = await reveal({ path: existing.path, mode: 'open' })
        return {
          ok: true,
          downloadedNow: false,
          name: existing.name,
          path: existing.path,
          bytes: existing.bytes,
          openedAs: opened.openedAs,
        }
      } catch (error) {
        if (!(error instanceof HttpError) || error.status !== 404) throw error
      }
    }
    const available = new Set()
    for (const unit of publicSubscriptions(state.subscriptions).units) {
      for (const file of unit.files) available.add(file.url)
    }
    if (!available.has(wanted)) {
      throw new HttpError(403, '这份资料不在当前订阅目录中，请先刷新同步后再预览。')
    }
    const root = downloadRoot()
    await mkdir(root, { recursive: true })
    const located = await locateFile(session, courseId, wanted)
    const preferences = normalizePreferences(state.preferences)
    if (!matchesDownloadPreferences(located.file, courseId, preferences)) {
      throw new HttpError(403, '这份文件的上传者、类型或格式被当前下载偏好排除，未下载。可在「设置 → 下载偏好」中调整。')
    }
    const saved = await downloadOne(session.token, located.course, located.file, root, preferences)
    const record = {
      url: located.file.url,
      name: located.file.name,
      path: saved.path,
      courseId,
      courseName: located.course.fullname || located.course.shortname || '',
      term: located.course.termLabel || '',
      category: located.file.category,
      format: fileFormat(located.file.name, located.file.mimetype),
      sectionName: located.file.sectionName || '',
      moduleName: located.file.moduleName || '',
      bytes: saved.bytes,
      remoteModified: Number(located.file.remoteModified) || 0,
      backupPath: saved.backupPath || '',
      downloadedAt: nowSeconds(),
    }
    await commitState((latest) => ({
      downloads: latest.downloads.filter((item) => item.url !== record.url).concat(record).slice(-2000),
      // A deliberate preview re-download also clears its deletion marker.
      removedDownloads: cleanRemovedDownloads((latest.removedDownloads || []).filter((url) => url !== record.url)),
    }))
    const opened = await reveal({ path: saved.path, mode: 'open' })
    return {
      ok: true,
      downloadedNow: true,
      name: record.name,
      path: record.path,
      bytes: record.bytes,
      openedAs: opened.openedAs,
    }
  }

  /** Download/open an original assignment attachment or teacher feedback through the authenticated host. */
  async function openMistakeAttachment(body) {
    const session = await requireSession()
    const wanted = canonicalFileUrl(siteUrl, body && body.url)
    if (wanted === null) throw new HttpError(400, '附件地址无效。')
    const analytics = await getAnalytics(false)
    const candidates = new Map()
    for (const item of analytics.mistakes || []) {
      for (const file of item.introAttachments || []) {
        const url = canonicalFileUrl(siteUrl, file.url || file.fileurl)
        if (url !== null) candidates.set('original\u0000' + url, file)
      }
      for (const file of item.feedbackFiles || []) {
        const url = canonicalFileUrl(siteUrl, file.fileurl || file.url)
        if (url !== null) candidates.set('feedback\u0000' + url, file)
      }
    }
    const preferredKind = body && body.kind === 'original' ? 'original' : 'feedback'
    const candidateKey = candidates.has(preferredKind + '\u0000' + wanted)
      ? preferredKind + '\u0000' + wanted
      : candidates.has('feedback\u0000' + wanted) ? 'feedback\u0000' + wanted : candidates.has('original\u0000' + wanted) ? 'original\u0000' + wanted : ''
    const known = candidateKey ? candidates.get(candidateKey) : null
    if (!known) throw new HttpError(403, '这个附件不在当前错题记录中，请刷新错题后重试。')
    const isOriginal = candidateKey.startsWith('original\u0000')
    const attachmentLabel = isOriginal ? '原题附件' : '教师批改附件'
    await reconcileDownloads()
    const existing = state.downloads.find((item) => item.url === wanted)
    if (existing) {
      try {
        const opened = await reveal({ path: existing.path, mode: 'open' })
        return { ok: true, downloadedNow: false, name: existing.name, path: existing.path, bytes: existing.bytes, openedAs: opened.openedAs }
      } catch (error) {
        if (!(error instanceof HttpError) || error.status !== 404) throw error
      }
    }
    const root = downloadRoot()
    const now = currentTerm(nowMs())
    const file = {
      url: wanted, name: known.name || (isOriginal ? '原题附件' : '批改附件.pdf'), mimetype: known.mimetype || 'application/octet-stream',
      category: 'homework', sectionName: attachmentLabel,
    }
    const course = { fullname: cleanText(body.courseName) || 'GTIIT Moodle', termLabel: now.label }
    const saved = await downloadOne(session.token, course, file, root, normalizePreferences(state.preferences))
    const record = {
      url: wanted, path: saved.path, name: file.name, courseId: Number(body.courseId) || 0,
      courseName: course.fullname, term: now.label, category: 'homework', format: fileFormat(file.name, file.mimetype),
      sectionName: attachmentLabel, moduleName: '错题复习', bytes: saved.bytes, remoteModified: 0,
      backupPath: saved.backupPath || '', downloadedAt: nowSeconds(),
    }
    await commitState((latest) => ({
      downloads: latest.downloads.filter((item) => item.url !== record.url).concat(record).slice(-2000),
    }))
    const opened = await reveal({ path: saved.path, mode: 'open' })
    return { ok: true, downloadedNow: true, name: record.name, path: record.path, bytes: record.bytes, openedAs: opened.openedAs }
  }

  async function getSettings() {
    return {
      downloadDir: downloadRoot(),
      isCustom: state.downloadDir !== '',
      defaultDir,
      scanIntervalHours,
      syncIntervalMinutes: syncIntervalMinutesNow(),
      sync: syncSnapshot(),
      preferences: normalizePreferences(state.preferences),
      libraryCount: state.downloads.length,
    }
  }

  async function setSettings(body) {
    const previousScope = normalizePreferences(state.preferences).semesterScope
    const patch = {}
    if (body && Object.prototype.hasOwnProperty.call(body, 'downloadDir')) {
      const requested = plainText(body.downloadDir, 1000)
      if (requested === '') {
        patch.downloadDir = ''
      } else {
        if (!isAbsolute(requested)) throw new HttpError(400, '请填写完整路径，例如 C:\\Users\\你\\Documents\\GTIIT Moodle。')
        const normalized = resolve(requested)
        try {
          await mkdir(normalized, { recursive: true })
          const info = await stat(normalized)
          if (!info.isDirectory()) throw new Error('not a directory')
        } catch {
          throw new HttpError(400, '无法创建或使用这个下载目录，请检查路径和写入权限。')
        }
        patch.downloadDir = normalized
      }
    }
    if (body && body.preferences && typeof body.preferences === 'object') {
      patch.preferences = normalizePreferences({ ...state.preferences, ...body.preferences })
      patch.preferencesVersion = PREFERENCES_VERSION
    }
    if (Object.keys(patch).length > 0) await commitState(patch)
    if (patch.preferences && normalizePreferences(state.preferences).semesterScope !== previousScope) {
      // Timetables, the gradebook and the subscription catalog are scoped.
      // Drop only the derived caches; saved downloads, decisions and notes
      // for other semesters remain untouched on disk.
      scanCache = { owner: '', at: 0, events: [], diagnostics: {}, mode: '', scope: '' }
      analyticsCache = { owner: '', at: 0, data: null, scope: '' }
      analyticsPromise = null
    }
    if (patch.preferences && autoSyncStop) {
      const preferences = normalizePreferences(state.preferences)
      stopAutoSync()
      startAutoSync(preferences.autoSync ? 2500 : syncIntervalMsNow())
    }
    return getSettings()
  }

  async function getLibrary() {
    const removed = await reconcileDownloads()
    return {
      downloads: state.downloads.slice().reverse(),
      root: downloadRoot(),
      removed,
    }
  }

  /**
   * One explicit repair action: drop library records whose files are gone,
   * then download every subscribed file that is missing on disk. It never
   * starts a background loop or deletes user files.
   */
  async function repairDownloads() {
    const removed = await reconcileDownloads()
    const result = await runSync({ retryRemoved: true })
    return { ...result, removed, repairedAt: nowSeconds() }
  }

  async function mapLimit(items, limit, worker) {
    const results = new Array(items.length)
    let cursor = 0
    async function next() {
      while (cursor < items.length) {
        const index = cursor
        cursor += 1
        results[index] = await worker(items[index], index)
      }
    }
    await Promise.all(Array.from({ length: Math.min(limit, items.length) }, next))
    return results
  }

  async function getAnalytics(refresh = false, reuseContents = false) {
    const session = await requireSession()
    const owner = String(session.profile.userid)
    const scope = normalizePreferences(state.preferences).semesterScope
    if (!refresh && analyticsCache.owner === owner && analyticsCache.scope === scope && analyticsCache.data && nowMs() - analyticsCache.at < COURSE_TTL_MS) {
      return analyticsCache.data
    }
    // The panel calls /status, /courses, /analytics and /events on entering.
    // Coalesce them so a cold startup (especially right after auto-login) only
    // fetches each Moodle grade, quiz and submission once.
    if (analyticsPromise && analyticsPromise.owner === owner && analyticsPromise.scope === scope) return analyticsPromise.promise
    const promise = computeAnalytics(session, owner, refresh, reuseContents, scope).finally(() => {
      if (analyticsPromise && analyticsPromise.promise === promise) analyticsPromise = null
    })
    analyticsPromise = { owner, scope, promise }
    return promise
  }

  async function computeAnalytics(session, owner, refresh, reuseContents = false, scope = normalizePreferences(state.preferences).semesterScope) {
    const courses = await getCourses(session, refresh)
    const userId = session.profile.userid
    const grades = []
    const assignments = []
    const quizzes = []
    const submissions = {}
    const contentsList = []
    const diagnostics = {
      gradesUnavailable: [],
      assignmentsUnavailable: [],
      quizzesUnavailable: [],
      contentsUnavailable: [],
      submissionUnavailable: 0,
      reviewPdfUnavailable: [],
      webworkEntries: 'ok',
    }
    const failNote = (error) => publicMessage(error, 'Moodle 未启用此查询能力')
    const contentsFailed = new Set()
    for (const course of courses) {
      const courseId = Number(course.id)
      const [gradeResult, assignmentResult, quizResult, contentsResult] = await Promise.allSettled([
        connection.gradeItems(session.token, courseId, userId),
        connection.assignments(session.token, courseId),
        connection.quizzes(session.token, courseId),
        getContents(session, courseId, refresh && !reuseContents),
      ])
      if (contentsResult.status === 'fulfilled') {
        contentsList.push(contentsResult.value)
      } else {
        if (isFatalAuthError(contentsResult.reason)) throw contentsResult.reason
        contentsFailed.add(courseId)
        diagnostics.contentsUnavailable.push((course.shortname || course.fullname || courseId) + '：' + failNote(contentsResult.reason))
      }
      if (gradeResult.status === 'fulfilled') {
        grades.push(normalizeGradeReport(courseId, gradeResult.value, userId))
      } else {
        if (isFatalAuthError(gradeResult.reason)) throw gradeResult.reason
        diagnostics.gradesUnavailable.push((course.shortname || course.fullname || courseId) + '：' + failNote(gradeResult.reason))
      }
      let courseAssignments = []
      if (assignmentResult.status === 'fulfilled') {
        courseAssignments = normalizeAssignments({ courses: [{ id: courseId, assignments: assignmentResult.value.courses?.[0]?.assignments || assignmentResult.value.courses?.flatMap((entry) => entry.assignments || []) || [] }] })
        assignments.push(...courseAssignments)
      } else {
        if (isFatalAuthError(assignmentResult.reason)) throw assignmentResult.reason
        diagnostics.assignmentsUnavailable.push((course.shortname || course.fullname || courseId) + '：' + failNote(assignmentResult.reason))
      }
      if (quizResult.status === 'fulfilled') {
        quizzes.push(...normalizeQuizzes(courseId, quizResult.value))
      } else {
        if (isFatalAuthError(quizResult.reason)) throw quizResult.reason
        diagnostics.quizzesUnavailable.push((course.shortname || course.fullname || courseId) + '：' + failNote(quizResult.reason))
      }
      await mapLimit(courseAssignments, 4, async (assignment) => {
        try {
          const raw = await connection.submissionStatus(session.token, assignment.id, userId)
          const status = normalizeSubmissionStatus(raw)
          status.files = normalizeSubmissionFiles(status.files, siteUrl, assignment, course)
          status.feedbackFiles = normalizeSubmissionFiles(status.feedbackFiles, siteUrl, assignment, course)
          submissions[String(assignment.id)] = status
        } catch (error) {
          if (isFatalAuthError(error)) throw error
          diagnostics.submissionUnavailable += 1
        }
      })
    }
    const webwork = await loadWebworkEntries(session, courses, contentsList, contentsFailed, refresh)
    diagnostics.webworkEntries = webwork.status
    const generatedReviews = await syncQuizReviewPdfs(session, quizzes, courses, diagnostics)
    const built = buildSubscriptionCatalog({ courses, contentsList, assignments, submissions, nowSeconds: nowSeconds() })
    // Review PDFs are real generated files in the explicit subscription catalog.
    // Their local URL makes ordinary sync reuse them, and keeps a deleted file
    // out until the user asks to download it again.
    const generatedUnits = buildGeneratedReviewUnits(generatedReviews)
    for (const unit of generatedUnits) {
      const index = built.units.findIndex((item) => item.courseId === unit.courseId)
      if (index >= 0) built.units.splice(index, 0, unit)
      else built.units.push(unit)
    }
    const chapterIndex = contentsList.flatMap((bundle) => {
      const courseId = Number(bundle && bundle.course && bundle.course.id)
      return (Array.isArray(bundle && bundle.sections) ? bundle.sections : []).flatMap((section) =>
        (Array.isArray(section && section.modules) ? section.modules : []).map((module) => ({
          courseId,
          sectionName: section.name,
          moduleName: module.name,
          moduleInstance: Number(module.instance) || 0,
        })))
    })
    await commitState((latest) => {
      // Merge against the newest state inside the serialized writer. A student
      // may tick a subscription while the network sync is still running; it
      // must not be overwritten by the snapshot captured before their click.
      const latestSubscriptions = cleanSubscriptions(latest.subscriptions)
      const subscriptions = mergeScopedSubscriptionCatalog(
        latestSubscriptions,
        built.units,
        courses.map((course) => course.id),
        nowSeconds(),
      )
      const oldUrls = new Set()
      for (const unit of latestSubscriptions.units) for (const file of unit.files) oldUrls.add(file.url)
      let newCount = 0
      if (latestSubscriptions.units.length > 0) {
        for (const unit of subscriptions.units) {
          if (!unitSelected(unit, subscriptions.overrides, subscriptions.autoSections)) continue
          for (const file of unit.files) if (!oldUrls.has(file.url)) newCount += 1
        }
      }
      return {
        subscriptions,
        learningNotice: newCount > 0
          ? { count: (cleanLearningNotice(latest.learningNotice)?.count || 0) + newCount, at: nowSeconds() }
          : latest.learningNotice,
      }
    })

    const data = analyzeLearning({
      courses,
      grades,
      assignments,
      submissions,
      quizzes,
      moodleBase: siteUrl,
      nowSeconds: nowSeconds(),
      diagnostics,
      sections: chapterIndex,
    })
    // The mistake workspace is rendered from /analytics (and /mistakes is
    // loaded lazily). Decorate quiz entries here so opening the notebook does
    // not lose the reviewed questions or the generated printable Review PDF.
    const reviewsByQuiz = new Map()
    for (const record of generatedReviews) {
      const meta = parseQuizReviewUrl(record && record.url)
      if (meta) reviewsByQuiz.set(String(meta.courseId) + ':' + String(meta.quizId), record)
    }
    data.mistakes = (Array.isArray(data.mistakes) ? data.mistakes : []).map((mistake) => {
      if (mistake.module !== 'quiz' || !(Number(mistake.moduleInstance) > 0)) return mistake
      const quizId = Number(mistake.moduleInstance)
      const evidence = quizEvidenceCache.get(owner + ':' + quizId)?.data || null
      const record = reviewsByQuiz.get(String(mistake.courseId) + ':' + String(quizId))
      return {
        ...mistake,
        moduleLabel: '网页作业 / Moodle Quiz',
        quizEvidence: evidence,
        reviewPdf: record ? {
          name: record.name,
          path: record.path,
          url: record.url,
          bytes: record.bytes,
          format: record.format,
          courseId: record.courseId,
          courseName: record.courseName,
          term: record.term,
          category: record.category,
          sectionName: record.sectionName,
          moduleName: record.moduleName,
          downloadedAt: record.downloadedAt,
          generated: true,
        } : null,
      }
    })
    data.webworkEntries = webwork.entries
    data.termLabel = (courses[0] && courses[0].termLabel) || ''
    if (normalizePreferences(state.preferences).semesterScope === scope) {
      analyticsCache = { owner, at: nowMs(), data, scope }
    }
    return data
  }

  /**
   * Fetch the current user's own quiz reviews on demand. This endpoint is more
   * expensive and more privacy-sensitive than the gradebook snapshot, so it is
   * only called for the mistake notebook or when starting mistake-focused
   * study. Moodle decides whether an attempt's questions may be returned.
   */
  async function getQuizEvidence(session, quizId, refresh = false) {
    const owner = String(session.profile.userid)
    const key = owner + ':' + quizId
    const cached = quizEvidenceCache.get(key)
    if (!refresh && cached && Date.now() - cached.at < COURSE_TTL_MS) return cached.data
    const evidence = {
      status: 'unavailable',
      note: '',
      attempts: [],
      reviews: [],
      retrievedAt: nowSeconds(),
    }
    let rawAttempts
    try {
      rawAttempts = await connection.quizAttempts(session.token, quizId, session.profile.userid)
    } catch (error) {
      if (error instanceof HttpError && error.status === 401) throw error
      evidence.note = 'Moodle 没有返回这项测验的作答记录：' + publicMessage(error, '教师可能关闭了测验回顾，或服务未启用测验查询接口。')
      return evidence
    }
    const attempts = normalizeQuizAttempts(rawAttempts)
    evidence.attempts = attempts
    const reviewable = attempts.filter((attempt) => attempt.state === 'finished').slice(0, 3)
    if (attempts.length === 0) {
      evidence.note = 'Moodle 未返回这项测验的作答记录；可能是还未作答、成绩由线下登记，或教师限制了回顾。'
    } else if (reviewable.length === 0) {
      evidence.note = '这项测验目前没有已完成的作答可供回顾。'
    }
    let failures = 0
    let restricted = 0
    for (const attempt of reviewable) {
      try {
        const rawReview = await connection.quizAttemptReview(session.token, attempt.id)
        const review = normalizeAttemptReview(rawReview)
        if (review.questions.length === 0) restricted += 1
        evidence.reviews.push({
          attemptId: attempt.id,
          ordinal: attempt.ordinal,
          timefinish: attempt.timefinish,
          sumgrades: attempt.sumgrades,
          grade: review.grade,
          questions: review.questions,
          feedback: review.feedback,
          summary: quizEvidenceSummary(review),
        })
      } catch (error) {
        if (error instanceof HttpError && error.status === 401) throw error
        failures += 1
      }
    }
    if (evidence.reviews.some((review) => review.questions.length > 0)) {
      evidence.status = restricted > 0 || failures > 0 ? 'partial' : 'ok'
      if (restricted > 0) evidence.note = '部分较早的作答未返回逐题内容；可能是回顾权限或时间限制。'
      if (failures > 0) evidence.note = (evidence.note ? evidence.note + ' ' : '') + '有 ' + failures + ' 次作答回顾读取失败。'
    } else if (evidence.reviews.length > 0) {
      evidence.status = 'restricted'
      evidence.note = 'Moodle 返回了作答概览，但没有提供逐题回顾。教师可能关闭了回顾权限，或试卷尚未完成阅卷。不要猜测具体题目或标准答案。'
      if (failures > 0) evidence.note += ' 另有 ' + failures + ' 次回顾读取失败。'
    } else if (reviewable.length > 0) {
      evidence.note = '并未读取到可用的作答回顾：' + (failures > 0 ? 'Moodle 拒绝了回顾请求，或该测验不允许查看历史作答。' : '测验暂无已完成作答。')
    }
    quizEvidenceCache.set(key, { at: Date.now(), data: evidence })
    return evidence
  }

  /**
   * Turn each available Moodle quiz Review into a local PDF. These are real
   * files in the download library, so they can be subscribed, studied and
   * previewed through the same paths as course handouts. The Moodle token and
   * raw Review JSON are never written to disk; only the printable document is.
   */
  async function syncQuizReviewPdfs(session, quizzes, courses, diagnostics = null) {
    const generated = []
    const root = downloadRoot()
    for (const quiz of quizzes) {
      const quizId = Number(quiz && quiz.id)
      if (!Number.isInteger(quizId) || quizId <= 0) continue
      const evidence = await getQuizEvidence(session, quizId, true)
      const review = evidence.reviews.find((item) => Array.isArray(item.questions) && item.questions.length > 0)
      if (!review) continue
      const course = courses.find((item) => Number(item.id) === Number(quiz.courseId)) || {}
      const courseName = course.fullname || course.shortname || '未命名课程'
      const term = course.termLabel || ''
      const title = quiz.name || 'Moodle Quiz Review'
      const fingerprint = createHash('sha1').update(JSON.stringify({
        attemptId: review.attemptId, ordinal: review.ordinal, grade: review.grade,
        questions: review.questions, feedback: review.feedback,
      })).digest('hex').slice(0, 20)
      const oldUrl = (state.downloads || []).map((item) => item.url)
        .find((url) => { const meta = parseQuizReviewUrl(url); return meta && meta.quizId === quizId && meta.courseId === Number(quiz.courseId) })
      const oldMeta = parseQuizReviewUrl(oldUrl)
      const old = oldMeta ? state.downloads.find((item) => item.url === oldUrl) : null
      let existing = null
      if (old && oldMeta.fingerprint === fingerprint) {
        try { if ((await stat(join(root, ...old.path.split('/')))).size > 500) existing = old } catch {}
      }
      if (existing) { generated.push(existing); continue }
      const stamp = nowSeconds()
      const relativeDir = [
        sanitizeSegment(term, '未识别学期'),
        sanitizeSegment(courseName, '未命名课程'),
        '网页作业 Review',
      ]
      const directory = join(root, ...relativeDir)
      await mkdir(directory, { recursive: true })
      const desiredName = sanitizeFileName(title + ' - Review.pdf', 'Quiz Review.pdf')
      let fileName = desiredName
      // Keep another quiz's PDF safe if two Moodle quizzes share a title.
      const duplicate = state.downloads.find((item) => item.path === relativeDir.concat(fileName).join('/') && item.url !== oldUrl)
      if (duplicate) fileName = sanitizeFileName(title + ' - Review (quiz ' + quizId + ').pdf', 'Quiz Review.pdf')
      const destination = join(directory, fileName)
      const temporaryPdf = destination + '.' + randomUUID().slice(0, 8) + '.tmp.pdf'
      try {
        const html = renderQuizReviewDocument({ title: title + ' · Review', course: courseName + (term ? ' · ' + term : ''), review })
        const printed = await printPdf(html, temporaryPdf)
        try {
          await rename(temporaryPdf, destination)
        } catch (error) {
          if (!error || !['EEXIST', 'EPERM', 'EACCES', 'EBUSY'].includes(error.code)) throw error
          fileName = await availableName(directory, desiredName)
          await rename(temporaryPdf, join(directory, fileName))
        }
        const finalPath = relativeDir.concat(fileName).join('/')
        const bytes = (await stat(join(directory, fileName))).size
        const url = quizReviewUrl({
          quizId, courseId: Number(quiz.courseId), courseName, term, title,
          fingerprint, downloadedAt: stamp,
        })
        const record = {
          url, path: finalPath, name: fileName, courseId: Number(quiz.courseId), courseName, term,
          category: 'homework', format: 'pdf', sectionName: '网页作业 Review', moduleName: '网页作业 Review',
          bytes, remoteModified: stamp, backupPath: '', replaced: false, downloadedAt: stamp,
        }
        await commitState((latest) => ({
          downloads: latest.downloads.filter((item) => {
            const meta = parseQuizReviewUrl(item.url)
            return !(meta && meta.quizId === quizId && meta.courseId === Number(quiz.courseId))
          }).concat(record).slice(-2000),
        }))
        generated.push(record)
      } catch (error) {
        diagnostics?.['reviewPdfUnavailable']?.push(title + '：' + publicMessage(error, 'Review PDF 导出失败'))
        await rm(temporaryPdf, { force: true }).catch(() => {})
      }
    }
    return generated
  }

  /** Return the gradebook mistakes plus allowed per-question quiz evidence. */
  async function getMistakes(refresh = false) {
    const session = await requireSession()
    const analytics = await getAnalytics(refresh)
    const mistakes = Array.isArray(analytics.mistakes) ? analytics.mistakes : []
    const quizIds = [...new Set(mistakes
      .filter((item) => item.module === 'quiz' && Number(item.moduleInstance) > 0)
      .map((item) => Number(item.moduleInstance)))]
    const evidenceById = new Map()
    await mapLimit(quizIds, 3, async (quizId) => {
      evidenceById.set(quizId, await getQuizEvidence(session, quizId, refresh))
    })
    const enriched = mistakes.map((item) => ({
      ...item,
      quizEvidence: item.module === 'quiz' && Number(item.moduleInstance) > 0
        ? evidenceById.get(Number(item.moduleInstance)) || null
        : null,
    }))
    return {
      generatedAt: analytics.generatedAt,
      termLabel: analytics.termLabel || '',
      summary: analytics.summary || {},
      dataNote: analytics.dataNote || '',
      mistakes: enriched,
      mastery: state.mistakeMastery || {},
      quizReviewAccess: quizIds.length === 0
        ? 'none'
        : [...evidenceById.values()].some((entry) => entry.reviews.some((review) => review.questions.length > 0))
          ? 'available'
          : [...evidenceById.values()].some((entry) => entry.attempts.length > 0) ? 'restricted' : 'unavailable',
    }
  }

  /** Persist a local study mark; it never modifies Moodle grades or submissions. */
  async function setMistakeMastery(key, status) {
    await requireSession()
    const normalizedKey = String(key || '')
    if (!/^\d{1,12}:[A-Za-z0-9_.:-]{1,96}$/.test(normalizedKey)) throw new HttpError(400, '错题编号格式不正确。')
    const nextStatus = status === null || status === undefined ? '' : String(status)
    if (nextStatus !== '' && !MISTAKE_MASTERY_STATES.has(nextStatus)) throw new HttpError(400, '掌握状态只能是未掌握、巩固中或已掌握。')
    let saved = {}
    await commitState((latest) => {
      saved = { ...(latest.mistakeMastery || {}) }
      if (nextStatus === '') delete saved[normalizedKey]
      else saved[normalizedKey] = nextStatus
      return { mistakeMastery: cleanMistakeMastery(saved) }
    })
    return { ok: true, key: normalizedKey, status: nextStatus, mastery: state.mistakeMastery }
  }

  async function pickDirectory() {
    const picker = getPicker()
    const capability = picker && typeof picker.capability === 'function' ? picker.capability() : null
    if (!capability || capability.kind !== 'native' || typeof capability.pick !== 'function') {
      throw new HttpError(501, '这个环境没有系统目录选择器，请直接填写路径。')
    }
    try {
      const picked = await capability.pick(new AbortController().signal)
      return { path: typeof picked === 'string' ? picked : null }
    } catch {
      throw new HttpError(500, '无法打开系统目录选择器，请直接填写路径。')
    }
  }

  async function getManual() {
    return { events: state.manualEvents }
  }

  async function setManual(body) {
    const events = cleanManual(body && body.events, newId)
    await commitState({ manualEvents: events })
    return { events }
  }

  async function getIgnored() {
    const ids = new Set(state.ignoredEvents)
    return { ids: state.ignoredEvents, events: state.ignoredSnapshots.filter((item) => ids.has(item.id)) }
  }

  async function setIgnored(body) {
    const ids = cleanIgnored(body && body.ids)
    const incoming = cleanIgnoredSnapshots(body && body.events, siteUrl)
    const keep = new Set(ids)
    await commitState((latest) => {
      const byId = new Map((latest.ignoredSnapshots || []).map((item) => [item.id, item]))
      for (const item of incoming) byId.set(item.id, item)
      return {
        ignoredEvents: ids,
        ignoredSnapshots: [...byId.values()].filter((item) => keep.has(item.id)),
      }
    })
    return getIgnored()
  }

  async function autoScan(session, now) {
    const courses = await getCourses(session, true)
    const webwork = await discoverWebworkEntries(session, courses, false)
    const result = await collectSchedule({
      connection,
      session,
      courses,
      nowSeconds: now,
      toSeconds: now + 180 * DAY_SECONDS,
      mode: scanCache.mode || '',
      webworkEntries: webwork.entries,
    })
    return {
      ...result,
      webworkEntries: webwork.entries,
      webworkEntriesStatus: webwork.status,
    }
  }

  async function events(url) {
    const session = await requireSession()
    const now = nowSeconds()
    const fromRaw = Number(url.searchParams.get('from'))
    const toRaw = Number(url.searchParams.get('to'))
    const from = Number.isFinite(fromRaw) && fromRaw > 0 ? fromRaw : now - 7 * DAY_SECONDS
    const to = Number.isFinite(toRaw) && toRaw > 0 ? toRaw : now + 60 * DAY_SECONDS
    if (to <= from) throw new HttpError(400, '日程结束时间必须晚于开始时间。')
    if (to - from > 370 * DAY_SECONDS) throw new HttpError(400, '日程时间范围过长。')

    const owner = String(session.profile.userid)
    const force = url.searchParams.get('refresh') === '1'
    const scope = normalizePreferences(state.preferences).semesterScope
    let scanned = false
    let scannedEntries = null
    let entriesStatus = scanCache.webworkEntriesStatus || ''
    if (force || scanCache.owner !== owner || scanCache.scope !== scope || nowMs() - scanCache.at >= scanIntervalMs) {
      const result = await autoScan(session, now)
      scanCache = {
        owner,
        at: nowMs(),
        events: result.events,
        diagnostics: result.diagnostics,
        mode: result.mode,
        scope,
        webworkEntriesStatus: result.webworkEntriesStatus || 'ok',
      }
      scannedEntries = Array.isArray(result.webworkEntries) ? result.webworkEntries : []
      entriesStatus = result.webworkEntriesStatus || 'ok'
      scanned = true
    } else {
      await getCourses(session)
    }

    const courses = await getCourses(session)
    let deadlineEvents = []
    let webworkEntries = scanned ? scannedEntries : null
    try {
      const analytics = await getAnalytics(false)
      if (Array.isArray(analytics.webworkEntries)) {
        webworkEntries = mergeWebworkEntryLists(webworkEntries || [], analytics.webworkEntries)
      }
      if (analytics.diagnostics && analytics.diagnostics.webworkEntries) {
        entriesStatus = analytics.diagnostics.webworkEntries
      }
      for (const report of analytics.courses || []) {
        const courseId = Math.floor(Number(report.id) || 0)
        for (const assignment of report.assignments || []) {
          if (!(Number(assignment.dueDate) > 0)) continue
          deadlineEvents.push({
            id: 'deadline-assign-' + assignment.id,
            name: assignment.name,
            timesort: Number(assignment.dueDate),
            courseId,
            course: report.name,
            action: '作业截止',
            state: assignment.state || '',
            completed: assignment.state === 'submitted' || assignment.state === 'graded',
            description: assignment.state === 'submitted' ? '已提交，等待成绩' : '来自 Moodle 作业截止时间',
            kind: 'assignment',
            url: assignment.url || report.url || '',
          })
        }
        for (const quiz of report.deadlines || []) {
          if (!(Number(quiz.timeClose) > 0)) continue
          deadlineEvents.push({
            id: 'deadline-quiz-' + quiz.id,
            name: quiz.name,
            timesort: Number(quiz.timeClose),
            courseId,
            course: report.name,
            action: '测验截止',
            state: 'unknown',
            completed: false,
            description: '来自 Moodle 测验关闭时间',
            kind: 'quiz',
            url: quiz.url || report.url || '',
          })
        }
      }
    } catch (error) {
      if (isFatalAuthError(error)) throw error
      // Gradebook availability must never stop the timetable and reminders.
    }
    if (webworkEntries === null) {
      // Analytics normally already indexed these bundles. If any unrelated
      // grade/quiz service failed early, reuse cached contents and finish
      // indexing the remaining courses without accessing the external tool.
      const discovered = await discoverWebworkEntries(session, courses, false)
      webworkEntries = discovered.entries
      entriesStatus = discovered.status
    }
    const manual = state.manualEvents.map((item) => ({
      ...item,
      description: '',
      action: '',
      kind: 'manual',
    }))
    const allMerged = mergeScheduleEvents(linkWebworkEvents(scanCache.events, webworkEntries), deadlineEvents, [], manual)
    let merged = allMerged.filter((event) => event.timesort >= from && event.timesort <= to)
    let ignoredSnapshots = state.ignoredSnapshots.slice()
    let ignoredIds = state.ignoredEvents.slice()
    if (state.ignoredEvents.length > 0) {
      const byId = new Map(allMerged.map((event) => [String(event.id), event]))
      let changed = false
      const stillActive = new Set()
      const nextSnapshots = []
      for (const snapshot of ignoredSnapshots) {
        const item = cleanIgnoredSnapshots([snapshot], siteUrl)[0]
        if (!item) { changed = true; continue }
        const fresh = byId.get(item.id)
        if (fresh) {
          const updated = {
            ...item,
            name: String(fresh.name || item.name),
            courseId: Math.floor(Number(fresh.courseId) || item.courseId || 0),
            course: String(fresh.course || item.course),
            timesort: Math.floor(Number(fresh.timesort) || item.timesort),
            url: String(fresh.url || ''),
            kind: fresh.kind || item.kind,
            action: fresh.action || item.action,
            // Submitted/graded work stops reminding but its record stays here
            // so it can still be inspected or restored later.
            completed: fresh.completed === true,
            state: String(fresh.state || ''),
          }
          if (updated.completed !== item.completed || updated.state !== item.state ||
              updated.name !== item.name || updated.timesort !== item.timesort || updated.url !== item.url ||
              updated.courseId !== item.courseId) changed = true
          nextSnapshots.push(updated)
        } else {
          // Lack of a fresh Moodle record is not proof that a task is done.
          // Keep the last known snapshot and keep it out of active reminders.
          nextSnapshots.push(item)
        }
        stillActive.add(item.id)
      }
      if (changed || nextSnapshots.length !== ignoredSnapshots.length) ignoredSnapshots = nextSnapshots
      const allowed = new Set(ignoredSnapshots.map((item) => item.id))
      if (ignoredIds.some((id) => !allowed.has(id))) changed = true
      if (changed) {
        ignoredIds = ignoredIds.filter((id) => allowed.has(id))
        await commitState({ ignoredEvents: ignoredIds, ignoredSnapshots }).catch(() => {})
      }
      const stillHidden = new Set(ignoredIds)
      merged = merged.filter((event) => !stillHidden.has(String(event.id)))
    }
    const activeIds = new Set(ignoredIds)
    const activeIgnored = ignoredSnapshots.filter((item) => activeIds.has(item.id))
    return {
      from,
      to,
      mode: scanCache.mode,
      sources: { ...scanCache.diagnostics, webworkEntries: entriesStatus || 'ok' },
      webworkEntries,
      fetchedAt: scanCache.at,
      cached: !scanned,
      events: merged,
      ignored: activeIgnored,
    }
  }
  function syncSnapshot() {
    return {
      ...syncState,
      active: activeSync !== null,
      autoSync: normalizePreferences(state.preferences).autoSync,
      intervalMinutes: syncIntervalMinutesNow(),
    }
  }

  /**
   * Refresh the current semester, rebuild the subscription catalog, download
   * only selected subscriptions that pass the user's preferences, and warm the
   * analytics cache. Manual and automatic triggers share one in-flight run.
   */
  async function runSync({ retryRemoved = false, catalogOnly = false } = {}) {
    if (activeSync) return activeSync
    syncState = {
      ...syncState,
      status: 'syncing',
      lastAttemptAt: nowSeconds(),
      lastError: '',
      message: catalogOnly
        ? '正在刷新所选学期范围的课程资料目录和上传者名单…'
        : '正在刷新所选学期范围的订阅资料、下载和学情数据…',
      messageAt: nowSeconds(),
    }
    const task = (async () => {
      try {
        const session = await ensureSession(await requireSession())
        const preferences = normalizePreferences(state.preferences)
        const removedStale = await reconcileDownloads()
        const removedUrls = new Set(state.removedDownloads || [])
        const courses = await getCourses(session, true)
        const libraryByUrl = new Map(state.downloads.map((item) => [item.url, item]))
        const baselineUpdates = new Map()
        const batchUrls = new Set()
        const subscribedUrls = new Set()
        const candidates = []
        let discovered = 0
        let matched = 0
        let coursesScanned = 0
        let courseErrors = 0
        let heldBack = 0
        let excludedByPreferences = 0

        for (const course of courses) {
          const courseId = Number(course.id)
          try {
            const contents = await getContents(session, courseId, true)
            coursesScanned += 1
            discovered += contents.files.length
          } catch (error) {
            if (error instanceof HttpError && error.status === 401) throw error
            courseErrors += 1
          }
        }

        let analyticsWarning = ''
        try {
          // Analytics also rebuilds the subscription catalog (folders, chapter
          // resources and the student's own assignment submissions).
          await getAnalytics(true, true)
        } catch (error) {
          if (isAuthFailure(error)) {
            await discardSession()
            throw error
          }
          analyticsWarning = '；学情分析暂时未刷新：' + publicMessage(error, 'Moodle 暂时无法读取成绩')
        }

        // Keep every scope's saved subscriptions in state, but only act on
        // courses that belong to the semester range selected in settings.
        const catalog = scopeSubscriptionsToCourses(state.subscriptions, courses)
        const subscribedUnits = catalog.units.filter((unit) => unitSelected(unit, catalog.overrides, catalog.autoSections))
        const eligibleUrls = new Set()
        for (const unit of subscribedUnits) {
          for (const file of unit.files) {
            if (!subscribedUrls.has(file.url)) {
              subscribedUrls.add(file.url)
              matched += 1
            }
            // Uploader, material type and format preferences limit automatic
            // downloads to the files the student actually asked for.
            if (!matchesDownloadPreferences(file, unit.courseId, preferences)) {
              excludedByPreferences += 1
              continue
            }
            eligibleUrls.add(file.url)
            const existing = libraryByUrl.get(file.url)
            if (existing) {
              const remoteModified = Number(file.remoteModified) || 0
              const localModified = Number(existing.remoteModified) || 0
              if (remoteModified > 0 && localModified === 0) {
                // Adopt a metadata baseline for files downloaded before remote
                // modification times were recorded; do not redownload them en
                // masse just because the library schema changed.
                if (!preferences.skipDownloaded && preferences.overwriteExisting) baselineUpdates.set(file.url, remoteModified)
                continue
              }
              if (preferences.skipDownloaded || preferences.overwriteExisting === false) continue
              if (!(remoteModified > 0 && localModified > 0 && remoteModified > localModified)) continue
            }
            if (batchUrls.has(file.url)) continue
            batchUrls.add(file.url)
            if (catalogOnly) continue
            if (!retryRemoved && removedUrls.has(file.url)) {
              heldBack += 1
              continue
            }
            candidates.push({ courseId: unit.courseId, url: file.url, category: file.category })
          }
        }
        if (baselineUpdates.size > 0) {
          await commitState((latest) => ({
            downloads: latest.downloads.map((item) => {
              const observed = baselineUpdates.get(item.url)
              return observed && !(Number(item.remoteModified) > 0) ? { ...item, remoteModified: observed } : item
            }),
          }))
        }

        if (retryRemoved && candidates.length > 0) {
          // The explicit sync buttons override the deleted-file guard for the
          // selected files that match the current preferences. If some fail,
          // later automatic syncs may retry because the user opted back in.
          const retryUrls = new Set(candidates.map((item) => item.url))
          await commitState((latest) => ({
            removedDownloads: cleanRemovedDownloads((latest.removedDownloads || []).filter((url) => !retryUrls.has(url))),
          }))
        }

        const batch = catalogOnly ? [] : candidates.slice(0, AUTO_SYNC_BATCH)
        let downloaded = 0
        let skipped = 0
        let failed = 0
        if (batch.length > 0) {
          const results = await serializeDownload(() => downloadFiles({ files: batch }))
          for (const result of results) {
            if (result.ok) downloaded += 1
            else if (result.skipped) skipped += 1
            else failed += 1
          }
        }

        const parts = ['同步完成', '已扫描 ' + coursesScanned + ' 门所选范围课程、' + discovered + ' 个文件']
        if (removedStale > 0) parts.push('已从下载库移除 ' + removedStale + ' 条本地已不存在的记录')
        if (subscribedUnits.length === 0) parts.push('还没有订阅任何资料，未订阅内容不会下载')
        else parts.push('已订阅 ' + subscribedUnits.length + ' 项、共 ' + matched + ' 个文件')
        if (catalogOnly) {
          parts.push('本次只刷新目录和上传者名单，没有下载文件')
        } else if (batch.length > 0) parts.push('下载 ' + downloaded + ' 个新文件' + (failed > 0 ? '，' + failed + ' 个失败' : ''))
        else if (heldBack > 0) parts.push('已保留 ' + heldBack + ' 个手动删除的文件，不会自动重新下载')
        else if (matched > 0) parts.push('已订阅文件都是最新版本，无需下载')
        if (!catalogOnly && batch.length > 0 && heldBack > 0) parts.push('另有 ' + heldBack + ' 个手动删除的文件已跳过，不自动重新下载')
        if (skipped > 0) parts.push('按下载偏好跳过 ' + skipped + ' 个文件')
        if (candidates.length > AUTO_SYNC_BATCH) parts.push('本轮达到 ' + AUTO_SYNC_BATCH + ' 个上限，其余新文件会在后续同步中继续')
        if (courseErrors > 0) parts.push(courseErrors + ' 门课程的资料暂时无法刷新')
        if (analyticsWarning) parts.push(analyticsWarning.replace(/^；/, ''))
        syncState = {
          ...syncState,
          status: courseErrors > 0 ? 'partial' : 'ok',
          lastSyncAt: nowSeconds(),
          lastError: '',
          downloaded,
          discovered,
          matched,
          coursesScanned,
          message: parts.join('；') + '。',
          messageAt: nowSeconds(),
        }
      } catch (error) {
        if (isAuthFailure(error)) await discardSession()
        const reason = publicMessage(error, '请检查网络或稍后再试')
        syncState = {
          ...syncState,
          status: 'error',
          lastError: reason,
          downloaded: 0,
          message: '同步失败：' + reason,
          messageAt: nowSeconds(),
        }
      }
      return syncSnapshot()
    })()
    activeSync = task.finally(() => {
      activeSync = null
    })
    return activeSync
  }

  /**
   * Check shortly after the DSH host starts, then at the configured cadence.
   * Unref'ed timers never keep Node alive; tests that call createService do not
   * start this loop unless they explicitly call startAutoSync.
   */
  function startAutoSync(initialDelay = 2500) {
    if (autoSyncStop) return
    if (!normalizePreferences(state.preferences).autoSync) return
    let stopped = false
    let timer = null
    const schedule = (delay) => {
      timer = setTimeout(async () => {
        if (stopped) return
        try {
          if (normalizePreferences(state.preferences).autoSync) {
            const stateNow = await status()
            if (stateNow.loggedIn) await runSync()
          }
        } catch {
          // A background attempt must never crash the host; errors are surfaced
          // through syncState and the next interval retries.
        } finally {
          if (!stopped) schedule(syncIntervalMsNow())
        }
      }, delay)
      if (typeof timer.unref === 'function') timer.unref()
    }
    schedule(Math.max(0, Number(initialDelay) || 0))
    autoSyncStop = () => {
      stopped = true
      if (timer !== null) clearTimeout(timer)
      autoSyncStop = null
    }
  }

  function stopAutoSync() {
    if (typeof autoSyncStop === 'function') autoSyncStop()
  }

  function mailFailureMessage(error) {
    if (error instanceof MailAnalysisError) return error.message || 'DSH 当前模型未能分析邮件。'
    const messages = {
      OUTLOOK_NOT_INSTALLED: '未找到新版 Outlook for Windows。请先安装并打开 Outlook 的「邮件」页面。',
      OUTLOOK_UNAVAILABLE: '暂时无法读取本机 Outlook 的邮件列表。请把新版 Outlook 保持在「邮件」页面，不要最小化到托盘后重试。',
      OUTLOOK_TIMEOUT: '读取本机 Outlook 超时，请稍后重试。',
      OUTLOOK_PARSE: '本机 Outlook 返回的邮件列表格式无法识别，未生成摘要。',
      OUTLOOK_READ_FAILED: '本机 Outlook 邮件列表读取失败，未生成摘要。',
      UNSUPPORTED_PLATFORM: '本机 Outlook 只读摘要目前仅支持 Windows；macOS 上的其他 GTIIT Moodle 功能仍可正常使用。',
    }
    return messages[error && error.code] || '读取本机 Outlook 失败，未生成摘要。请确认新版 Outlook 已打开邮件列表后重试。'
  }

  let mailAiKeyCache = ''
  let mailAiKeyLoaded = false

  async function loadMailAiKey() {
    if (mailAiKeyLoaded) return mailAiKeyCache
    mailAiKeyLoaded = true
    try {
      const record = await credentials.readRecord(MAIL_ANALYSIS_CREDENTIAL_KEY)
      if (record && record.kind === 'grant' && record.payload && typeof record.payload.apiKey === 'string') {
        mailAiKeyCache = record.payload.apiKey
      }
    } catch {
      mailAiKeyCache = ''
    }
    return mailAiKeyCache
  }

  function getMail() {
    const settings = normalizeMailDigestSettings(state.mail.settings)
    return {
      settings,
      analysis: normalizeMailAnalysisSettings(state.mail.analysis),
      hasAiKey: mailAiKeyCache !== '',
      supported: process.platform === 'win32',
      dshModelBridgeAvailable: Boolean(mailModelBridge && typeof mailModelBridge.stream === 'function'),
      running: activeMailRun !== null,
      lastSlot: state.mail.lastSlot,
      lastAttemptAt: state.mail.lastAttemptAt,
      lastSuccessAt: state.mail.lastSuccessAt,
      lastError: state.mail.lastError,
      schedule: mailScheduleState(settings, nowMs()),
      digests: state.mail.digests.slice().reverse(),
    }
  }

  async function setMailSettings(body) {
    await loadMailAiKey()
    const input = body && typeof body === 'object' && body.settings && typeof body.settings === 'object'
      ? body.settings
      : body
    const settings = normalizeMailDigestSettings(input, normalizeMailDigestSettings(state.mail.settings))
    const analysisInput = body && typeof body === 'object' && body.analysis && typeof body.analysis === 'object'
      ? body.analysis
      : null
    const analysis = normalizeMailAnalysisSettings(analysisInput || state.mail.analysis, normalizeMailAnalysisSettings(state.mail.analysis))
    if (body && typeof body.mailAiKey === 'string' && body.mailAiKey.trim() !== '') {
      const apiKey = body.mailAiKey.trim().slice(0, 1000)
      await credentials.modifyRecord(MAIL_ANALYSIS_CREDENTIAL_KEY, async () => ({ kind: 'grant', payload: { apiKey } }))
      mailAiKeyCache = apiKey
    }
    if (body && body.clearMailAiKey === true) {
      await credentials.deleteRecord(MAIL_ANALYSIS_CREDENTIAL_KEY)
      mailAiKeyCache = ''
    }
    mailAiKeyLoaded = true
    await commitState((latest) => ({ mail: { ...latest.mail, version: MAIL_DIGEST_VERSION, settings, analysis } }))
    return getMail()
  }

  /**
   * Run one local Outlook digest. Full bodies are read in memory only and
   * turned into short extractive summaries; the transcript is never returned
   * to renderer, logged, uploaded or written. Only the digest survives in the
   * local settings file. Scheduled and manual runs share one in-flight task.
   */
  async function runMailDigest({ automatic = false, sessionId = '', range = null } = {}) {
    if (activeMailRun) return activeMailRun
    if (process.platform !== 'win32') {
      const message = '本机 Outlook 只读摘要目前仅支持 Windows；macOS 上的其他 GTIIT Moodle 功能仍可正常使用。'
      await commitState((latest) => ({ mail: { ...latest.mail, lastAttemptAt: Math.floor(nowMs() / 1000), lastError: message } }))
      throw new HttpError(400, message)
    }
    const started = nowMs()
    const task = (async () => {
      const settings = normalizeMailDigestSettings(state.mail.settings)
      const analysisSettings = normalizeMailAnalysisSettings(state.mail.analysis)
      const historical = range && Number.isFinite(range.rangeStartMs) && Number.isFinite(range.rangeEndMs)
      const windowHours = historical ? (range.rangeEndMs - range.rangeStartMs) / (60 * 60 * 1000) : (automatic ? DIGEST_CATCHUP_HOURS : DIGEST_WINDOW_HOURS)
      let raw
      try {
        raw = await outlook.readInbox({
          maxMessages: settings.maxMessages,
          windowHours,
          allowLaunch: settings.autoLaunchOutlook === true,
          ...(historical ? { rangeStartMs: range.rangeStartMs, rangeEndMs: range.rangeEndMs } : {}),
        })
        const rawMessages = Array.isArray(raw && raw.messages) ? raw.messages : []
        let analyzed
        let model = null
        const bridge = mailModelBridge
        if (bridge && typeof bridge.stream === 'function') {
          // Manual runs use the model selected in the active DSH conversation;
          // scheduled runs without a session fall back to DSH's default model.
          const selection = await bridge.resolve(typeof sessionId === 'string' ? sessionId : '')
          if (!selection || !selection.provider || !selection.model) {
            throw new MailAnalysisError('DSH_MODEL_UNAVAILABLE', 'DSH 当前没有可用的模型。请先在对话里选择一个模型，再重新生成邮件摘要。')
          }
          model = { provider: selection.provider, model: selection.model }
          analyzed = await analyzeOutlookMessagesWithDsh(rawMessages, {
            selection,
            stream: bridge.stream,
            cache: state.mail.analysisCache,
          })
        } else {
          const apiKey = await loadMailAiKey()
          analyzed = await analyzeOutlookMessages(rawMessages, {
            settings: analysisSettings,
            apiKey,
            fetchImpl,
            cache: state.mail.analysisCache,
          })
        }
        const digest = buildMailDigest(rawMessages, {
          windowHours,
          maxMessages: settings.maxMessages,
          nowMs: started,
          generatedAt: started,
          errors: Array.isArray(raw && raw.warnings) ? raw.warnings : [],
          analyses: analyzed.byId,
          analysisWarnings: analyzed.warnings,
          ...(historical ? { rangeStartMs: range.rangeStartMs, rangeEndMs: range.rangeEndMs } : {}),
        })
        digest.id = 'mail-' + started.toString(36) + '-' + randomUUID().slice(0, 8)
        const finished = Math.floor(nowMs() / 1000)
        await commitState((latest) => {
          const retentionDays = Math.max(1, Number(latest.mail.settings.retentionDays) || 14)
          const keep = (latest.mail.digests || []).filter((item) =>
            started - Date.parse(item.generatedAt) <= retentionDays * 24 * 3600 * 1000)
          keep.push(digest)
          return {
            mail: {
              ...latest.mail,
              version: MAIL_DIGEST_VERSION,
              lastAttemptAt: finished,
              lastSuccessAt: finished,
              lastError: '',
              analysisCache: analyzed.cache,
              lastSlot: automatic ? mailScheduleState(latest.mail.settings, started).slot : latest.mail.lastSlot,
              digests: keep.slice(-30),
            },
          }
        })
        return { ok: true, digest, mail: getMail(), ...(model ? { engine: { source: 'dsh', ...model } } : {}) }
      } catch (error) {
        const message = mailFailureMessage(error)
        await commitState((latest) => ({
          mail: { ...latest.mail, version: MAIL_DIGEST_VERSION, lastAttemptAt: Math.floor(nowMs() / 1000), lastError: message },
        }))
        if (automatic) return { ok: false, error: message, mail: getMail() }
        throw new HttpError(502, message)
      }
    })()
    activeMailRun = task.finally(() => { activeMailRun = null })
    return activeMailRun
  }

  async function deleteMailDigest(id) {
    const target = typeof id === 'string' ? id.trim() : ''
    if (!target || target.length > 160) throw new HttpError(400, '简报编号无效。')
    let removed = false
    await commitState((latest) => {
      const digests = (latest.mail.digests || []).filter((item) => item.id !== target)
      removed = digests.length !== (latest.mail.digests || []).length
      return { mail: { ...latest.mail, digests } }
    })
    return { ok: true, removed, mail: getMail() }
  }

  async function clearMailDigests() {
    await commitState((latest) => ({ mail: { ...latest.mail, digests: [], analysisCache: {} } }))
    return { ok: true, mail: getMail() }
  }

  /**
   * Check the live DSH model as well as the actual summary pipeline without
   * reading any real mailbox content. A failure is reported as a model error,
   * never silently shown as a successful local analysis.
   */
  async function testMailAnalysis({ sessionId = '' } = {}) {
    const bridge = mailModelBridge
    if (bridge && typeof bridge.stream === 'function') {
      try {
        const selection = await bridge.resolve(typeof sessionId === 'string' ? sessionId : '')
        if (!selection || !selection.provider || !selection.model) {
          throw new MailAnalysisError('DSH_MODEL_UNAVAILABLE', 'DSH 当前没有可用的模型。请先在对话里选择一个模型。')
        }
        const subject = 'Assignment reminder — Python course'
        const body = 'Dear students, the Python programming assignment is due on Friday, 20 December at 23:59. Please submit your work on Moodle. Submit your lab report before the deadline. If you have questions, reply to this email before Thursday.'
        const analyzed = await requestDshMailAnalysis({ selection, stream: bridge.stream, subject, sender: 'course@example.invalid', preview: body, body })
        return { ok: true, source: 'dsh', provider: selection.provider, model: selection.model, message: 'DSH 当前模型可用，邮件摘要测试已通过。', sample: analyzed }
      } catch (error) {
        return {
          ok: false,
          source: 'dsh',
          errorCode: (error && error.code) || 'DSH_ANALYSIS_FAILED',
          message: error instanceof MailAnalysisError ? error.message : 'DSH 当前模型测试失败；没有改用本地规则或外部 API。',
        }
      }
    }
    // Compatibility path for callers outside DSH (tests / standalone service).
    const apiKey = await loadMailAiKey()
    const analysis = normalizeMailAnalysisSettings(state.mail.analysis)
    if (analysis.provider === 'local') return { ok: true, source: 'local', message: '本地规则分析可用，不需要网络或密钥。' }
    try {
      await requestAiAnalysis({
        settings: analysis,
        subject: 'Connection check',
        sender: 'local-test@example.invalid',
        preview: 'Please reply before Friday.',
        body: 'Please reply before Friday to confirm the connection check. No real mailbox content is included.',
        apiKey,
        fetchImpl,
      })
      return { ok: true, source: analysis.provider, model: analysis.model }
    } catch (error) {
      return { ok: false, source: analysis.provider, errorCode: (error && error.code) || 'AI_FAILED', message: 'AI 连接测试失败；已保存的摘要仍可使用本地规则。' }
    }
  }

  function startMailScheduler(initialDelay = 5000) {
    if (mailTimer || process.platform !== 'win32') return
    let stopped = false
    let interval = null
    const tick = async () => {
      if (stopped) return
      const settings = normalizeMailDigestSettings(state.mail.settings)
      if (!shouldRunDigest(state.mail.lastSlot, settings, nowMs())) return
      try {
        await runMailDigest({ automatic: true })
      } catch {
        // Failure is persisted as lastError and retried at the next tick.
      }
    }
    const timer = setTimeout(async () => {
      await tick()
      if (!stopped) {
        interval = setInterval(tick, 60 * 1000)
        if (typeof interval.unref === 'function') interval.unref()
      }
    }, Math.max(0, Number(initialDelay) || 0))
    if (typeof timer.unref === 'function') timer.unref()
    mailTimer = () => {
      stopped = true
      clearTimeout(timer)
      if (interval !== null) clearInterval(interval)
      mailTimer = null
    }
  }

  function stopMailScheduler() {
    if (typeof mailTimer === 'function') mailTimer()
  }

  function setLearningBridge(bridge) {
    learningBridge = typeof bridge === 'function' ? bridge : null
  }

  function setNativePromptBridge(bridge) {
    nativePromptBridge = typeof bridge === 'function' ? bridge : null
  }

  function setMailModelBridge(bridge) {
    mailModelBridge = bridge && typeof bridge === 'object' ? bridge : null
  }

  function subscriptionSnapshot(courses = undefined) {
    const subscriptions = Array.isArray(courses)
      ? scopeSubscriptionsToCourses(state.subscriptions, courses)
      : cleanSubscriptions(state.subscriptions)
    const data = publicSubscriptions(subscriptions)
    return {
      ...data,
      summary: subscriptionSummary({ ...state, subscriptions }, nowSeconds()).summary,
      downloadDir: downloadRoot(),
    }
  }

  async function getSubscriptions() {
    const session = await requireSession()
    return subscriptionSnapshot(await getCourses(session, false))
  }

  async function updateSubscription(body) {
    const session = await requireSession()
    if (!body || typeof body.selected !== 'boolean') throw new HttpError(400, 'selected 必须是 true 或 false。')
    const current = cleanSubscriptions(state.subscriptions)
    if (body.autoSection === true) {
      const anchorId = typeof body.unitId === 'string' ? body.unitId.trim() : ''
      const checked = applySectionAutoRule(current, anchorId, body.selected, nowSeconds())
      if (!checked) throw new HttpError(404, '这个资料组不在当前订阅目录中，请先刷新一次同步。')
      await commitState((latest) => {
        const applied = applySectionAutoRule(latest.subscriptions, anchorId, body.selected, nowSeconds())
        if (!applied) throw new HttpError(404, '这个资料组不在当前订阅目录中，请刷新后重试。')
        const cleared = new Set(applied.clearedUrls)
        return {
          subscriptions: applied.subscriptions,
          // Re-subscribing the entire section is an explicit request to get
          // its files again, including previously removed local downloads.
          removedDownloads: cleanRemovedDownloads((latest.removedDownloads || []).filter((url) => !cleared.has(url))),
        }
      })
      const owner = String(session.profile.userid)
      const courses = coursesCache.owner === owner
        ? filterCoursesBySemesterScope(coursesCache.courses, normalizePreferences(state.preferences).semesterScope, nowMs())
        : undefined
      return subscriptionSnapshot(courses)
    }
    const requestedIds = Array.isArray(body.unitIds) ? body.unitIds : [body.unitId]
    const unitIds = Array.from(new Set(requestedIds.map((id) => typeof id === 'string' ? id.trim() : '')))
    if (unitIds.length === 0 || unitIds.length > 2000 || unitIds.some((id) => id === '' || id.length > 160)) {
      throw new HttpError(400, '缺少有效的资料订阅。')
    }
    const units = unitIds.map((id) => state.subscriptions.units.find((item) => item.id === id))
    if (units.some((unit) => !unit)) throw new HttpError(404, '这个资料文件夹不在本轮订阅目录中，请先刷新一次同步。')
    const autoSections = new Set(current.autoSections)
    const overrides = { ...current.overrides }
    const clearedUrls = new Set()
    for (const unit of units) {
      if (body.selected) {
        overrides[unit.id] = true
        for (const file of unit.files) clearedUrls.add(file.url)
      } else if (autoSections.has(subscriptionSectionKey(unit))) {
        // Preserve an explicit opt-out so the next sync's durable section rule
        // does not immediately tick this one group again.
        overrides[unit.id] = false
      } else {
        delete overrides[unit.id]
      }
    }
    await commitState((latest) => ({
      subscriptions: cleanSubscriptions({ ...latest.subscriptions, overrides, updatedAt: nowSeconds() }),
      // Re-selecting a unit is an explicit request to get its files again.
      removedDownloads: cleanRemovedDownloads((latest.removedDownloads || []).filter((url) => !clearedUrls.has(url))),
    }))
    // The selection handler never needs a network round trip. Use the scoped
    // course cache when it is already available; the next subscription read
    // refreshes it in any case.
    const owner = String(session.profile.userid)
    const courses = coursesCache.owner === owner
      ? filterCoursesBySemesterScope(coursesCache.courses, normalizePreferences(state.preferences).semesterScope, nowMs())
      : undefined
    return subscriptionSnapshot(courses)
  }

  async function getLearning() {
    const session = await requireSession()
    const removed = await reconcileDownloads()
    const courses = await getCourses(session, false)
    const subscriptions = scopeSubscriptionsToCourses(state.subscriptions, courses)
    const summary = subscriptionSummary({ ...state, subscriptions }, nowSeconds())
    const catalog = publicSubscriptions(subscriptions)
    const preferences = normalizePreferences(state.preferences)
    const downloads = new Set(state.downloads.map((item) => item.url))
    const units = catalog.units.filter((unit) => unit.selected).map((unit) => ({
      id: unit.id,
      courseId: unit.courseId,
      courseName: unit.courseName,
      kind: unit.kind,
      title: unit.title,
      sectionName: unit.sectionName,
      auto: unit.auto,
      files: unit.files.map((file) => ({
        url: file.url,
        name: file.name,
        category: file.category,
        size: file.size,
        author: file.author || '',
        uploaderId: file.uploaderId || '',
        eligible: matchesDownloadPreferences(file, unit.courseId, preferences),
        downloaded: downloads.has(file.url),
      })),
    }))
    return { ...summary, units, downloadDir: downloadRoot(), removed }
  }

  async function startSubscriptionStudy(body) {
    const session = await requireSession()
    const sessionId = plainText(body && body.sessionId, 200)
    if (sessionId === '') throw new HttpError(400, '无法确定当前 DSH 对话，请先打开一个对话再试。')
    const engine = body && body.engine === 'dsh' ? 'dsh' : 'vibe'
    if (engine === 'vibe' && typeof learningBridge !== 'function') {
      throw new HttpError(501, '没有检测到 Vibe Study。请确认 Vibe Study 插件已启用，并在这个对话中先运行一次 /learn。')
    }
    if (engine === 'dsh' && typeof nativePromptBridge !== 'function') {
      throw new HttpError(501, '当前 DSH 版本没有提供原生对话发送接口，无法生成直讲稿。请更新 DeepSeek Harness 后重试，或改用 Vibe Study 学习。')
    }
    const catalog = scopeSubscriptionsToCourses(state.subscriptions, await getCourses(session, false))
    const requested = []
    if (body && Array.isArray(body.items)) {
      if (body.items.length === 0) throw new HttpError(400, '请先勾选至少一个已下载的资料文件。')
      if (body.items.length > 300) throw new HttpError(400, '一次最多用 300 个文件开始学习。')
      for (const item of body.items) {
        const unitId = typeof (item && item.unitId) === 'string' ? item.unitId.trim() : ''
        const rawUrl = typeof (item && item.url) === 'string' ? item.url.trim() : ''
        if (unitId === '' || rawUrl === '') throw new HttpError(400, '勾选的资料缺少文件地址或所属订阅。')
        const url = canonicalFileUrl(siteUrl, rawUrl)
        if (url === null) throw new HttpError(400, '勾选的资料地址无效。')
        requested.push({ unitId, url })
      }
    } else {
      // Backward-compatible single-unit mode: start with every downloaded file
      // in that one subscribed unit.
      const unitId = typeof (body && body.unitId) === 'string' ? body.unitId.trim() : ''
      if (unitId === '') throw new HttpError(400, '缺少要学习的资料文件夹。')
      const unit = catalog.units.find((item) => item.id === unitId)
      if (!unit) throw new HttpError(404, '这个资料文件夹已不在当前订阅目录中，请先刷新同步。')
      if (!unitSelected(unit, catalog.overrides, catalog.autoSections)) throw new HttpError(403, '这个资料组还没有订阅，请先在「订阅」中勾选。')
      for (const file of unit.files) requested.push({ unitId, url: file.url })
    }
    const records = new Map(state.downloads.map((record) => [record.url, record]))
    let realRoot
    try {
      realRoot = await realpath(downloadRoot())
    } catch {
      throw new HttpError(409, '下载目录尚不存在，请先下载这个文件夹里的资料。')
    }
    const picked = new Map()
    for (const item of requested) {
      const unit = catalog.units.find((entry) => entry.id === item.unitId)
      if (!unit) throw new HttpError(404, '这个资料文件夹已不在当前订阅目录中，请先刷新同步。')
      if (!unitSelected(unit, catalog.overrides, catalog.autoSections)) throw new HttpError(403, '只能学习已经订阅的资料，请先在「订阅」中勾选对应资料组。')
      const file = unit.files.find((entry) => entry.url === item.url)
      if (!file) throw new HttpError(400, '所选文件不属于对应的订阅资料组。')
      const record = records.get(file.url)
      if (!record || record.path === '' || isAbsolute(record.path)) {
        throw new HttpError(409, '所选资料尚未下载到本地，请先同步下载后再开始学习。')
      }
      try {
        const candidate = await realpath(resolve(realRoot, record.path))
        if (candidate !== realRoot && !candidate.startsWith(realRoot + sep)) throw new Error('outside download root')
        const info = await stat(candidate)
        if (!info.isFile()) throw new Error('not a file')
        picked.set(unit.id + '\0' + file.url, {
          unit,
          file: { url: file.url, name: file.name || record.name, relativePath: candidate },
        })
      } catch {
        throw new HttpError(409, '所选资料在本地已不存在，可能被移动或删除；请重新同步后再试。')
      }
    }
    if (picked.size === 0) throw new HttpError(409, '没有可交给 Vibe Study 的已下载资料，请先订阅并同步下载。')
    const grouped = new Map()
    for (const entry of picked.values()) {
      if (!grouped.has(entry.unit.id)) {
        grouped.set(entry.unit.id, {
          courseName: entry.unit.courseName,
          title: entry.unit.title,
          kind: entry.unit.kind,
          files: [],
        })
      }
      grouped.get(entry.unit.id).files.push(entry.file)
    }
    const groups = Array.from(grouped.values())
    const preferences = normalizePreferences(state.preferences)
    const intent = engine === 'dsh'
      ? buildNativeLectureIntent({ groups, language: preferences.lectureLanguage })
      : buildSelectedMaterialsIntent({ groups }, preferences.studyLanguage)
    if (intent === '') throw new HttpError(400, engine === 'dsh' ? '没有可交给 DSH 直讲的资料。' : '没有可交给 Vibe Study 的资料。')
    let result
    try {
      result = engine === 'dsh' ? await nativePromptBridge(sessionId, intent, 'lecture') : await learningBridge(sessionId, intent)
    } catch (error) {
      throw new HttpError(500, engine === 'dsh'
        ? 'DSH 原生讲义请求失败：' + publicMessage(error, '当前对话可能正忙，请稍后重试。')
        : 'Vibe Study 接入失败：' + publicMessage(error, '无法进入学习模式。'))
    }
    if (engine === 'dsh') {
      if (!result || result.ok !== true) throw new HttpError(500, 'DSH 没有接受本次讲义请求，请确认当前对话正在运行，稍后再试。')
      return {
        ok: true,
        native: true,
        studiedFiles: picked.size,
        message: '已把勾选的 ' + picked.size + ' 个本地资料作为 DSH 原生直讲请求排入当前对话；不会改写 Vibe Study 大纲。',
      }
    }
    if (!result || result.ok !== true) {
      throw new HttpError(500, 'Vibe Study 未确认启动，请确认当前对话正在运行，并确认 Vibe Study 插件已启用。')
    }
    const now = nowSeconds()
    const updates = {}
    for (const [unitId, group] of grouped) {
      updates[unitId] = {
        urls: group.files.map((file) => file.url),
        studiedAt: now,
        courseName: group.courseName,
        title: group.title,
      }
    }
    await commitState((latest) => {
      const studies = cleanStudies(latest.studies)
      for (const [unitId, update] of Object.entries(updates)) {
        studies[unitId] = {
          ...update,
          urls: Array.from(new Set((Array.isArray(studies[unitId]?.urls) ? studies[unitId].urls : []).concat(update.urls))),
          studiedAt: now,
          courseName: update.courseName,
          title: update.title,
        }
      }
      return { studies, learningNotice: null }
    })
    return {
      ok: true,
      alreadyEntered: result.alreadyEntered === true,
      studiedFiles: picked.size,
      message: result.alreadyEntered === true
        ? '已把勾选的 ' + picked.size + ' 个本地资料交给 Vibe Study 学习教练。'
        : '已在当前对话启动 Vibe Study，并交给学习教练 ' + picked.size + ' 个已勾选的本地资料。',
    }
  }

  /**
   * One-click GTIIT -> Vibe Study handoff. Uses the same LearningService entry
   * that the /learn command uses, for the conversation the desktop is showing.
   */
  async function startVibeLearning(body) {
    const sessionId = plainText(body && body.sessionId, 200)
    if (sessionId === '') throw new HttpError(400, '无法确定当前 DSH 对话，请先打开一个对话再试。')
    if (typeof learningBridge !== 'function') {
      throw new HttpError(501, '没有检测到已启用的 Vibe Study 插件。请先在插件中启用 Vibe Study，再回来点击此按钮。')
    }
    await requireSession()
    const analytics = await getAnalytics(false)
    const preferences = normalizePreferences(state.preferences)
    const intent = buildVibeLearningIntent(analytics, preferences.studyLanguage)
    let result
    try {
      result = await learningBridge(sessionId, intent)
    } catch (error) {
      throw new HttpError(500, 'Vibe Study 接入失败：' + publicMessage(error, '无法进入学习模式。'))
    }
    if (!result || result.ok !== true) throw new HttpError(500, 'Vibe Study 未确认进入学习模式，请确认当前对话仍在运行。')
    return {
      ok: true,
      alreadyEntered: result.alreadyEntered === true,
      message: result.alreadyEntered
        ? '已将 GTIIT 学情学习建议发送到当前对话的 Vibe Study。'
        : '已在当前对话进入 Vibe Study，并把 GTIIT 学情学习建议交给了学习教练。',
    }
  }

  function hasMistakeEvidence(item) {
    if (!item || typeof item !== 'object') return false
    const p = item.percentage
    const scoredBelowFull = p !== null && p !== undefined && Number.isFinite(Number(p)) && Number(p) < 100
    return scoredBelowFull || Boolean(item.feedback) || (Array.isArray(item.feedbackFiles) && item.feedbackFiles.length > 0) || Boolean(item.onlineText)
  }

  /**
   * Mistake-focused study from real assessor evidence. Comments and online
   * answers are passed along as text; annotated feedback files are cached in
   * the user's download root so a Vibe Study coach (or this DSH model) can
   * read them without the student downloading PDFs by hand.
   */
  async function startMistakeStudy(body) {
    await requireSession()
    const sessionId = plainText(body && body.sessionId, 200)
    if (sessionId === '') throw new HttpError(400, '无法确定当前 DSH 对话，请先打开一个对话再试。')
    const engine = body && body.engine === 'dsh' ? 'dsh' : 'vibe'
    if (engine === 'vibe' && typeof learningBridge !== 'function') {
      throw new HttpError(501, '没有检测到 Vibe Study。请确认 Vibe Study 插件已启用，并在这个对话中先运行一次 /learn。')
    }
    if (engine === 'dsh' && typeof nativePromptBridge !== 'function') {
      throw new HttpError(501, '当前 DSH 版本没有提供原生对话发送接口，无法生成错题讲义。请更新 DeepSeek Harness 后重试。')
    }
    const analytics = await getAnalytics(false)
    const wantedLanguage = body && typeof body.language === 'string' ? body.language : ''
    const language = ['english', 'chinese', 'bilingual'].includes(wantedLanguage) ? wantedLanguage : normalizePreferences(state.preferences).mistakeLanguage
    const scopeCourse = body && body.courseId !== undefined && body.courseId !== null && body.courseId !== '' ? String(body.courseId) : ''
    const scopeChapter = body && typeof body.chapter === 'string' ? body.chapter : ''
    const hasKeys = Boolean(body && Array.isArray(body.keys))
    const requestedKeys = hasKeys ? [...new Set(body.keys.filter((key) => typeof key === 'string' && key.length <= 80))] : []
    if (hasKeys && requestedKeys.length === 0) throw new HttpError(400, '请先勾选至少一个错题或薄弱项，再开始复习。')
    const wantedKeys = new Set(requestedKeys)
    const selected = (Array.isArray(analytics.mistakes) ? analytics.mistakes : []).filter(hasMistakeEvidence).filter((item) =>
      (!hasKeys || wantedKeys.has(item.studyKey) || wantedKeys.has([
        item.courseId !== undefined ? item.courseId : '',
        item.module || '',
        item.moduleInstance !== undefined ? item.moduleInstance : 0,
        item.name || '',
      ].join('|'))) &&
      (scopeCourse === '' || String(item.courseId) === scopeCourse) &&
      (scopeChapter === '' || String(item.chapter || '未标注章节') === scopeChapter))
    if (selected.length === 0) {
      throw new HttpError(409, '目前没有已公布的错题、教师评语或批改文件可用于错题学习。请先等待成绩或反馈公布，再点击立即同步。')
    }
    const quizIds = [...new Set(selected
      .filter((item) => item.module === 'quiz' && Number(item.moduleInstance) > 0)
      .map((item) => Number(item.moduleInstance)))]
    const evidenceById = new Map()
    await mapLimit(quizIds, 3, async (quizId) => {
      evidenceById.set(quizId, await getQuizEvidence(session, quizId, false))
    })
    const selectedEvidence = selected.map((item) => ({
      ...item,
      quizEvidence: item.module === 'quiz' && Number(item.moduleInstance) > 0
        ? evidenceById.get(Number(item.moduleInstance)) || null
        : null,
    }))
    const preferences = normalizePreferences(state.preferences)
    const root = downloadRoot()
    await mkdir(root, { recursive: true })
    await reconcileDownloads()
    const localFiles = {}
    let cached = 0
    let failed = 0
    for (const item of selectedEvidence) {
      // The printable Review is already a local download record generated
      // during analytics. Pass its verified local path to the study coach so
      // quiz mistakes are learned from the same Review content the student sees.
      if (item.module === 'quiz' && item.reviewPdf && item.reviewPdf.path) {
        try {
          const record = state.downloads.find((entry) => entry.url === item.reviewPdf.url)
          if (record && record.path === item.reviewPdf.path) {
            const absoluteReview = resolve(root, record.path)
            const info = await stat(absoluteReview)
            if (info.isFile() && info.size > 500) {
              localFiles[record.url] = absoluteReview
              cached += 1
            } else {
              failed += 1
            }
          }
        } catch {
          failed += 1
        }
      }
      for (const feedbackFile of item.feedbackFiles || []) {
        const url = feedbackFile.url
        if (!url || localFiles[url]) continue
        if (Number(feedbackFile.size) > 30 * 1024 * 1024) {
          failed += 1
          continue
        }
        const record = state.downloads.find((entry) => entry.url === url)
        let absolute = ''
        if (record) {
          try {
            const candidate = resolve(root, record.path)
            const info = await stat(candidate)
            if (info.isFile()) absolute = candidate
          } catch {
            absolute = ''
          }
        }
        if (absolute === '') {
          try {
            const saved = await downloadOne(session.token, {
              termLabel: item.termLabel || currentTerm(nowMs()).label,
              fullname: item.courseName,
            }, {
              url,
              name: feedbackFile.name,
              mimetype: feedbackFile.mimetype,
              sectionName: '错题与批改',
              category: 'exam',
              modname: 'feedback',
            }, root, preferences)
            const next = {
              url,
              name: feedbackFile.name,
              path: saved.path,
              courseId: Number(item.courseId) || 0,
              courseName: item.courseName,
              term: item.termLabel || currentTerm(nowMs()).label,
              category: 'exam',
              format: fileFormat(feedbackFile.name, feedbackFile.mimetype),
              sectionName: '错题与批改',
              moduleName: '教师批改反馈 · ' + item.name,
              bytes: saved.bytes,
              downloadedAt: nowSeconds(),
            }
            await commitState((latest) => ({
              downloads: latest.downloads.filter((entry) => entry.url !== url).concat(next).slice(-2000),
              removedDownloads: cleanRemovedDownloads((latest.removedDownloads || []).filter((value) => value !== url)),
            }))
            absolute = saved.fullPath || resolve(root, saved.path)
          } catch {
            failed += 1
            continue
          }
        }
        localFiles[url] = absolute
        cached += 1
      }
    }
    const intent = buildMistakeLearningIntent({
      analytics: { ...analytics, mistakes: selectedEvidence },
      localFiles,
      language,
      engine,
    })
    if (!intent.text || intent.count === 0) throw new HttpError(409, '没有可用于错题学习的已公布反馈。')
    let result
    try {
      result = engine === 'dsh' ? await nativePromptBridge(sessionId, intent.text) : await learningBridge(sessionId, intent.text)
    } catch (error) {
      throw new HttpError(500, engine === 'dsh'
        ? 'DSH 原生错题讲义请求失败：' + publicMessage(error, '当前对话可能正忙，请稍后重试。')
        : 'Vibe Study 接入失败：' + publicMessage(error, '无法进入错题学习模式。'))
    }
    if (!result || result.ok !== true) throw new HttpError(500, engine === 'dsh' ? 'DSH 没有接受本次错题讲义请求，请稍后重试。' : 'Vibe Study 未确认启动，请确认当前对话仍在运行。')
    return {
      ok: true,
      native: engine === 'dsh',
      count: intent.count,
      reviewedQuestions: selectedEvidence.reduce((sum, item) => sum + (item.quizEvidence && item.quizEvidence.reviews
        ? item.quizEvidence.reviews.reduce((inner, review) => inner + (review.questions || []).filter((question) =>
          ['wrong', 'partial', 'unanswered'].includes(question.outcome)).length, 0)
        : 0), 0),
      cachedFiles: cached,
      failedFiles: failed,
      message: (engine === 'dsh'
        ? '已在当前 DSH 对话中开始针对 ' + intent.count + ' 项错题/反馈证据的原生讲义。'
        : '已把 ' + intent.count + ' 项错题/反馈证据交给 Vibe Study 进行重点学习。')
        + (cached > 0 ? ' 已准备 ' + cached + ' 份教师批改文件。' : '')
        + (failed > 0 ? ' 有 ' + failed + ' 份批改文件未能下载，已保留文字评语。' : ''),
    }
  }

  function requireMethod(req, methods) {
    const method = String(req.method || 'GET').toUpperCase()
    if (!methods.includes(method)) throw new HttpError(405, '此接口仅支持 ' + methods.join(' / ') + '。')
  }

  async function route(req, res) {
    const url = new URL(req.url || '/', 'http://localhost')
    const pathname = url.pathname
    const method = String(req.method || 'GET').toUpperCase()

    if (pathname === API_PREFIX + '/status') {
      requireMethod(req, ['GET'])
      return jsonResponse(res, 200, await status())
    }
    if (pathname === API_PREFIX + '/login') {
      requireMethod(req, ['POST'])
      return jsonResponse(res, 200, await login(await readJson(req, MAX_BODY_BYTES)))
    }
    if (pathname === API_PREFIX + '/logout') {
      requireMethod(req, ['POST'])
      await readJson(req, MAX_BODY_BYTES)
      return jsonResponse(res, 200, await logout())
    }
    if (pathname === API_PREFIX + '/courses') {
      requireMethod(req, ['GET'])
      return jsonResponse(res, 200, await listCourses(url.searchParams.get('refresh') === '1'))
    }
    if (pathname === API_PREFIX + '/contents') {
      requireMethod(req, ['POST'])
      return jsonResponse(res, 200, await loadContents(await readJson(req, MAX_BODY_BYTES)))
    }
    if (pathname === API_PREFIX + '/download') {
      requireMethod(req, ['POST'])
      const body = await readJson(req, MAX_BODY_BYTES)
      return jsonResponse(res, 200, await serializeDownload(() => downloadFiles(body)))
    }
    if (pathname === API_PREFIX + '/reveal') {
      requireMethod(req, ['POST'])
      return jsonResponse(res, 200, await reveal(await readJson(req, MAX_BODY_BYTES)))
    }
    if (pathname === API_PREFIX + '/preview') {
      requireMethod(req, ['POST'])
      const body = await readJson(req, MAX_BODY_BYTES)
      return jsonResponse(res, 200, await serializeDownload(() => previewFile(body)))
    }
    if (pathname === API_PREFIX + '/mistakes/attachment') {
      requireMethod(req, ['POST'])
      const body = await readJson(req, MAX_BODY_BYTES)
      return jsonResponse(res, 200, await serializeDownload(() => openMistakeAttachment(body)))
    }
    if (pathname === API_PREFIX + '/settings') {
      requireMethod(req, ['GET', 'POST'])
      if (method === 'GET') return jsonResponse(res, 200, await getSettings())
      return jsonResponse(res, 200, await setSettings(await readJson(req, MAX_BODY_BYTES)))
    }
    if (pathname === API_PREFIX + '/mail') {
      requireMethod(req, ['GET'])
      await loadMailAiKey()
      return jsonResponse(res, 200, getMail())
    }
    if (pathname === API_PREFIX + '/mail/settings') {
      requireMethod(req, ['POST'])
      return jsonResponse(res, 200, await setMailSettings(await readJson(req, MAX_BODY_BYTES)))
    }
    if (pathname === API_PREFIX + '/mail/run') {
      requireMethod(req, ['POST'])
      const body = await readJson(req, MAX_BODY_BYTES)
      const sessionId = body && typeof body.sessionId === 'string' ? body.sessionId : ''
      const hasRange = body && (body.rangeStartMs !== undefined || body.rangeEndMs !== undefined) === true
      let range = null
      if (hasRange) {
        const rangeStartMs = Number(body.rangeStartMs)
        const rangeEndMs = Number(body.rangeEndMs)
        if (!Number.isSafeInteger(rangeStartMs) || !Number.isSafeInteger(rangeEndMs) || rangeStartMs <= 0 || rangeEndMs <= rangeStartMs) {
          throw new HttpError(400, '请选择有效的开始和结束时间，结束时间必须晚于开始时间。')
        }
        if (rangeEndMs - rangeStartMs > 366 * 24 * 3600 * 1000) throw new HttpError(400, '历史简报时间范围不能超过 366 天。')
        range = { rangeStartMs, rangeEndMs }
      }
      return jsonResponse(res, 200, await runMailDigest({ automatic: false, sessionId, range }))
    }
    if (pathname === API_PREFIX + '/mail/digest/delete') {
      requireMethod(req, ['POST'])
      const body = await readJson(req, MAX_BODY_BYTES)
      return jsonResponse(res, 200, await deleteMailDigest(body && body.id))
    }
    if (pathname === API_PREFIX + '/mail/digests/clear') {
      requireMethod(req, ['POST'])
      await readJson(req, MAX_BODY_BYTES)
      return jsonResponse(res, 200, await clearMailDigests())
    }
    if (pathname === API_PREFIX + '/mail/analysis/test') {
      requireMethod(req, ['POST'])
      const body = await readJson(req, MAX_BODY_BYTES)
      return jsonResponse(res, 200, await testMailAnalysis({ sessionId: body && typeof body.sessionId === 'string' ? body.sessionId : '' }))
    }
    if (pathname === API_PREFIX + '/library') {
      requireMethod(req, ['GET'])
      return jsonResponse(res, 200, await getLibrary())
    }
    if (pathname === API_PREFIX + '/repair') {
      requireMethod(req, ['POST'])
      await readJson(req, MAX_BODY_BYTES)
      return jsonResponse(res, 200, await serializeDownload(() => repairDownloads()))
    }
    if (pathname === API_PREFIX + '/analytics') {
      requireMethod(req, ['GET'])
      return jsonResponse(res, 200, await getAnalytics(url.searchParams.get('refresh') === '1'))
    }
    if (pathname === API_PREFIX + '/mistakes') {
      requireMethod(req, ['GET'])
      return jsonResponse(res, 200, await getMistakes(url.searchParams.get('refresh') === '1'))
    }
    if (pathname === API_PREFIX + '/mistakes/mastery') {
      requireMethod(req, ['POST'])
      const body = await readJson(req, MAX_BODY_BYTES)
      return jsonResponse(res, 200, await setMistakeMastery(body && body.key, body && body.status))
    }
    if (pathname === API_PREFIX + '/sync') {
      requireMethod(req, ['POST'])
      const input = await readJson(req, MAX_BODY_BYTES)
      return jsonResponse(res, 200, await runSync({
        retryRemoved: Boolean(input && input.retryRemoved === true),
        catalogOnly: Boolean(input && input.catalogOnly === true),
      }))
    }
    if (pathname === API_PREFIX + '/subscriptions') {
      requireMethod(req, ['GET', 'POST'])
      if (method === 'GET') return jsonResponse(res, 200, await getSubscriptions())
      return jsonResponse(res, 200, await updateSubscription(await readJson(req, MAX_BODY_BYTES)))
    }
    if (pathname === API_PREFIX + '/learning') {
      requireMethod(req, ['GET'])
      return jsonResponse(res, 200, await getLearning())
    }
    if (pathname === API_PREFIX + '/study/start') {
      requireMethod(req, ['POST'])
      return jsonResponse(res, 200, await startSubscriptionStudy(await readJson(req, MAX_BODY_BYTES)))
    }
    if (pathname === API_PREFIX + '/lecture/export-pdf') {
      requireMethod(req, ['POST'])
      await requireSession()
      const { text } = (await readJson(req, MAX_BODY_BYTES)) || {}
      const html = renderLectureDocument(text)
      if (exportingLecture) throw new HttpError(409, '正在导出另一份讲义，请稍后重试。')
      exportingLecture = true
      let directory
      try {
        const root = downloadRoot()
        await mkdir(root, { recursive: true })
        // A newly created private directory: no caller-selected filename,
        // existing symlink, or concurrent export can replace an older PDF.
        directory = await mkdtemp(join(await realpath(root), 'GTIIT-lecture-'))
        const path = join(directory, '讲义.pdf')
        await printPdf(html, path)
        const info = await stat(path)
        if (!info.isFile() || info.size < 500) throw new Error('未生成有效的 PDF 文件。')
        return jsonResponse(res, 200, { ok: true, path, bytes: info.size })
      } catch (error) {
        if (directory) await rm(directory, { recursive: true, force: true }).catch(() => {})
        throw new HttpError(500, '讲义 PDF 未保存：' + publicMessage(error, '请检查下载目录权限和本机 PDF 打印浏览器。'))
      } finally {
        exportingLecture = false
      }
    }
    if (pathname === API_PREFIX + '/lecture/start') {
      requireMethod(req, ['POST'])
      const body = await readJson(req, MAX_BODY_BYTES)
      return jsonResponse(res, 200, await startSubscriptionStudy({ ...body, engine: 'dsh' }))
    }
    if (pathname === API_PREFIX + '/mistakes/learn') {
      requireMethod(req, ['POST'])
      const body = await readJson(req, MAX_BODY_BYTES)
      return jsonResponse(res, 200, await serializeDownload(() => startMistakeStudy(body)))
    }
    if (pathname === API_PREFIX + '/vibe-study') {
      requireMethod(req, ['POST'])
      return jsonResponse(res, 200, await startVibeLearning(await readJson(req, MAX_BODY_BYTES)))
    }
    if (pathname === API_PREFIX + '/pick') {
      requireMethod(req, ['POST'])
      await readJson(req, MAX_BODY_BYTES)
      return jsonResponse(res, 200, await pickDirectory())
    }
    if (pathname === API_PREFIX + '/manual-events') {
      requireMethod(req, ['GET', 'POST'])
      if (method === 'GET') return jsonResponse(res, 200, await getManual())
      return jsonResponse(res, 200, await setManual(await readJson(req, MAX_BODY_BYTES)))
    }
    if (pathname === API_PREFIX + '/ignored-events') {
      requireMethod(req, ['GET', 'POST'])
      if (method === 'GET') return jsonResponse(res, 200, await getIgnored())
      return jsonResponse(res, 200, await setIgnored(await readJson(req, MAX_BODY_BYTES)))
    }
    if (pathname === API_PREFIX + '/events') {
      requireMethod(req, ['GET'])
      return jsonResponse(res, 200, await events(url))
    }
    if (pathname === API_PREFIX + '/portal/session') {
      requireMethod(req, ['POST'])
      const body = await readJson(req, MAX_BODY_BYTES)
      return jsonResponse(res, 200, await studentsPortal.createSession(body))
    }
    if (pathname === API_PREFIX + '/portal/dashboard') {
      requireMethod(req, ['GET'])
      return jsonResponse(res, 200, await studentsPortal.getDashboard({ force: url.searchParams.get('refresh') === '1' }))
    }
    if (pathname === API_PREFIX + '/portal/disconnect') {
      requireMethod(req, ['POST'])
      await readJson(req, MAX_BODY_BYTES)
      return jsonResponse(res, 200, await studentsPortal.disconnect())
    }
    if (pathname === API_PREFIX + '/portal/snapshot/clear') {
      requireMethod(req, ['POST'])
      await readJson(req, MAX_BODY_BYTES)
      return jsonResponse(res, 200, await studentsPortal.clearSnapshot())
    }
    throw new HttpError(404, '未知接口。')
  }

  async function handle(req, res) {
    try {
      assertSameOrigin(req)
      await route(req, res)
    } catch (error) {
      if (error instanceof HttpError && error.moodleCode === 'invalidtoken') await discardSession()
      const failure = errorResponse(error)
      if (!res.headersSent) jsonResponse(res, failure.status, failure.body)
      else res.end()
    }
  }

  return {
    handle, status, events, syncSnapshot, runSync, startAutoSync, stopAutoSync, repairDownloads,
    getMail, setMailSettings, runMailDigest, deleteMailDigest, clearMailDigests, testMailAnalysis, startMailScheduler, stopMailScheduler,
    setLearningBridge, setNativePromptBridge, setMailModelBridge, startVibeLearning, getSubscriptions, updateSubscription, getLibrary, getLearning, startSubscriptionStudy, startMistakeStudy, getMistakes, setMistakeMastery, studentsPortal,
  }
}

export function apply(ctx, config = {}) {
  let safeConfig = config
  try {
    normalizeSiteUrl(config && config.siteUrl ? config.siteUrl : DEFAULT_SITE_URL)
  } catch {
    safeConfig = { ...config, siteUrl: DEFAULT_SITE_URL }
    if (ctx.logger && typeof ctx.logger.warn === 'function') {
      ctx.logger.warn('dsh-gtiit-moodle: invalid siteUrl in config, using the GTIIT Moodle site.')
    }
  }
  const service = createService({
    config: safeConfig,
    credentials: ctx.credentials,
    getPicker: () => (typeof ctx.get === 'function' ? ctx.get('directoryPicker') : undefined),
  })
  ctx.inject(['agents', 'learning'], (scope) => {
    const agents = scope.agents
    const learning = scope.learning
    service.setLearningBridge(async (sessionId, intent) => {
      const findAgent = () => {
        if (!agents || typeof agents.get !== 'function') return undefined
        const direct = agents.get(sessionId)
        if (direct !== undefined) return direct
        for (const candidate of typeof agents.list === 'function' ? agents.list() : []) {
          if (candidate && String(candidate.id) === sessionId) return candidate
        }
        return undefined
      }
      let agent = findAgent()
      for (let waited = 0; agent === undefined && waited < 3000; waited += 100) {
        await new Promise((resolve) => setTimeout(resolve, 100))
        agent = findAgent()
      }
      if (agent === undefined) return { ok: false, reason: 'agent-offline' }
      if (!learning || typeof learning.enterVibeLearning !== 'function') return { ok: false, reason: 'learning-unavailable' }
      const entered = await learning.enterVibeLearning(agent, intent)
      if (entered === false) {
        if (typeof learning.notify !== 'function') return { ok: false, reason: 'notify-unavailable' }
        learning.notify(agent, 'GTIIT 学情学习建议', intent)
        return { ok: true, alreadyEntered: true }
      }
      return { ok: true, alreadyEntered: false }
    })
    if (typeof scope.effect === 'function') scope.effect(() => () => service.setLearningBridge(null))
  })
  ctx.inject(['llm', 'agents', 'agentDefaultModel'], (scope) => {
    const llm = scope.llm
    const agents = scope.agents
    const defaults = scope.agentDefaultModel
    service.setMailModelBridge({
      async resolve(sessionId) {
        let agent
        if (sessionId && agents && typeof agents.get === 'function') {
          agent = agents.get(sessionId)
          if (agent === undefined && typeof agents.list === 'function') {
            agent = agents.list().find((candidate) => candidate && String(candidate.id) === sessionId)
          }
        }
        let selection = agent && agent.model && typeof agent.model.current === 'function' ? agent.model.current() : undefined
        if (!selection && defaults && typeof defaults.currentSelection === 'function') selection = defaults.currentSelection()
        return selection || null
      },
      stream(options) {
        if (!llm || typeof llm.stream !== 'function') throw new MailAnalysisError('DSH_MODEL_UNAVAILABLE', 'DSH 模型服务不可用。')
        return llm.stream(options)
      },
    })
    if (typeof scope.effect === 'function') scope.effect(() => () => service.setMailModelBridge(null))
  })
  ctx.inject(['sessionController'], (scope) => {
    const controller = scope.sessionController
    service.setNativePromptBridge(async (sessionId, intent, purpose) => {
      if (!controller || typeof controller.prompt !== 'function') return { ok: false, reason: 'prompt-unavailable' }
      const response = await controller.prompt({
        // DSH persists the caller's requestId as user/message.source.rpcId.
        // The shared mistake-review path must never create a lecture action.
        requestId: purpose === 'lecture' ? 'gtiit-lecture:' + randomUUID() : randomUUID(),
        sessionId,
        mode: 'queue',
        content: [{ type: 'text', text: intent }],
        clientTimeZone: 'Asia/Shanghai',
      }, new AbortController().signal)
      return { ok: Boolean(response && response.accepted === true) }
    })
    if (typeof scope.effect === 'function') scope.effect(() => () => service.setNativePromptBridge(null))
  })
  ctx.effect(() => {
    const dispose = ctx.webServer.register({ kind: 'prefix', path: API_PREFIX, handler: service.handle })
    service.startAutoSync()
    service.startMailScheduler()
    return () => {
      service.stopAutoSync()
      service.stopMailScheduler()
      dispose()
    }
  }, 'dsh-gtiit moodle routes')
}
