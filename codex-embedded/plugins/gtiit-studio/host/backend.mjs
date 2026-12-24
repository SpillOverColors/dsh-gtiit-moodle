import { moodleBrowser } from './moodle-browser.mjs'
import { createServer } from 'node:http'
import { createHash, randomBytes, timingSafeEqual } from 'node:crypto'
import { mkdir, rm, writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import { homedir } from 'node:os'
import { createService, DEFAULT_SITE_URL } from '../base/index.js'
import { MoodleConnection } from '../base/lib/moodle.js'
import { cleanText } from '../base/lib/core.js'
import { sanitizeSessionPayload, createStudentStore } from './session-store.mjs'
import { AUTH_SCHEME, MOODLE_ROOT, authStateDir } from './auth-paths.mjs'
import { webworkDue, webworkCourseCode, mergeWebworkRows } from './dates.mjs'

const id = () => randomBytes(24).toString('hex')
const allowed = new Set('status logout courses contents download reveal preview mistakes/attachment settings mail mail/settings mail/run mail/digest/delete mail/digests/clear library repair analytics mistakes mistakes/mastery sync subscriptions learning study/start lecture/start mistakes/learn vibe-study manual-events ignored-events events portal/dashboard portal/connect/start portal/connect/poll portal/connect/cancel portal/disconnect portal/snapshot/clear'.split(' '))
const AUTH_TTL_MS = 5 * 60 * 1000
const WEBWORK_FRESH_SECONDS = 15 * 60
const TOKEN_RE = /^[A-Za-z0-9._~+\/=-]{8,512}$/
const QUOTE = String.fromCharCode(34)

const defaultVerifyToken = (token) => new MoodleConnection({ siteUrl: DEFAULT_SITE_URL }).siteInfo(token)

function safeProfile(info) {
  const userid = Number(info && info.userid)
  if (!Number.isSafeInteger(userid) || userid <= 0) throw Error('invalid profile')
  return {
    userid,
    fullname: cleanText(info && info.fullname).slice(0, 200) || cleanText(info && info.username).slice(0, 200) || 'GTIIT User',
    sitename: cleanText(info && info.sitename).slice(0, 200) || 'GTIIT Moodle',
    username: cleanText(info && info.username).slice(0, 200),
  }
}

function isLoopback(address) {
  return ['127.0.0.1', '::1', '::ffff:127.0.0.1'].includes(String(address || ''))
}

function decodeMoodleCallback(raw, passport) {
  let input = String(raw || '').trim()
  if (input.length > 4096) return null
  if (input.startsWith(QUOTE) && input.endsWith(QUOTE)) input = input.slice(1, -1)
  const match = input.match(/^gtiit-studio:\/\/token=(.*)$/i)
  if (!match) return null
  const encoded = match[1]
  const candidates = []
  const add = (value) => {
    if (typeof value === 'string' && value && !candidates.includes(value)) candidates.push(value)
  }
  add(encoded)
  try { add(decodeURIComponent(encoded)) } catch {}
  for (const value of candidates.slice()) {
    if (value.endsWith('/')) add(value.replace(/\/+$/, ''))
  }
  const expected = Buffer.from(createHash('md5').update(DEFAULT_SITE_URL + passport, 'utf8').digest('hex'), 'hex')
  for (let candidate of candidates) {
    candidate = candidate.trim()
    if (!/^[A-Za-z0-9+/=_-]+$/.test(candidate)) continue
    const normalized = candidate.replace(/-/g, '+').replace(/_/g, '/')
    if (normalized.length % 4 === 1) continue
    let decoded = ''
    try {
      decoded = Buffer.from(normalized.padEnd(Math.ceil(normalized.length / 4) * 4, '='), 'base64').toString('utf8')
    } catch {
      continue
    }
    const parts = decoded.split(':::')
    if (parts.length < 2 || parts.length > 3) continue
    const [siteId, token] = parts
    if (!/^[a-f0-9]{32}$/.test(siteId) || !TOKEN_RE.test(token || '')) continue
    const actual = Buffer.from(siteId, 'hex')
    if (actual.length !== expected.length || !timingSafeEqual(actual, expected)) continue
    // The optional private token / passport are intentionally discarded.
    return { token }
  }
  return null
}

/** Pure WeBWorK ingestion used by the host and by offline tests. */
export function ingestWebworkRows(entries, snapshots, args, nowSeconds) {
  const cmid = Number(args && args.cmid)
  if (!Number.isSafeInteger(cmid) || cmid <= 0) throw Error('invalid course module')
  const entry = Array.isArray(entries) ? entries.find((item) => Number(item.cmid) === cmid) : null
  if (!entry) throw Error('course mismatch')
  const code = webworkCourseCode(entry)
  const coursePath = args && args.coursePath
  if (!/^\d{8}$/.test(code) || typeof coursePath !== 'string' ||
      !new RegExp('^/webwork2/GTIIT_' + code + '_[A-Za-z0-9._-]+/$').test(coursePath) || coursePath.includes('..')) {
    throw Error('course mismatch')
  }
  const rows = args && args.rows
  if (!Array.isArray(rows) || rows.length > 100) throw Error('invalid rows')
  const items = []
  const seen = new Set()
  let skipped = 0
  for (const row of rows) {
    if (!row || typeof row !== 'object' || typeof row.name !== 'string' || typeof row.due !== 'string') throw Error('invalid row')
    const name = row.name.replace(/\s+/g, ' ').trim()
    const dueText = row.due.replace(/\s+/g, ' ').trim()
    if (!name || name.length > 160 || dueText.length > 180 ||
        /[\u0000-\u001f\u007f<>]|https?:|[?&](?:key|token|sesskey)=/i.test(name + ' ' + dueText)) throw Error('invalid row')
    const timesort = webworkDue(dueText, nowSeconds)
    if (!timesort) {
      skipped += 1
      continue
    }
    const key = name.normalize('NFKC').toLowerCase().replace(/[\s_]+/g, ' ').trim() + '\u0000' + timesort
    if (seen.has(key)) continue
    seen.add(key)
    items.push({ name, timesort })
  }
  if (items.length > 0 || rows.length === 0) snapshots.set(entry.url, { items, at: nowSeconds })
  return { count: items.length, skipped }
}

export function workspace({
  browser = moodleBrowser(),
  sessionStore = null,
  protocolRegistrar = null,
  verifyToken = defaultVerifyToken,
  authDir = authStateDir(),
  nowMs = () => Date.now(),
} = {}) {
  let record
  let service
  let flow = null
  let entries = []
  let snapshots = new Map()
  let version = 0
  let autoSync = false
  let webworkSync = { status: 'idle' }

  function resetBrowser() {
    autoSync = false
    webworkSync = { status: 'idle' }
    void browser.close()
  }

  function syncWebwork() {
    if (webworkSync.status === 'requested') return webworkSync
    const targets = entries.filter(webworkCourseCode)
    if (!targets.length) return {status:'error', error:'未找到可核对的 WeBWorK 入口。'}
    const job = webworkSync = {status:'requested', stage:'reading'}
    const errors = {
      login:'请在专用浏览器完成 Moodle 登录后刷新。',
      account:'浏览器与面板的 Moodle 账号无法匹配，请重新连接。',
      course:'WeBWorK 课程编号不匹配。',
      timeout:'等待作业列表超时，请检查窗口后刷新。',
      date:'部分截止时间无法确认。'
    }
    void (async () => {
      let error = ''
      for (const entry of targets) {
        try {
          const data = await browser.read({...entry,courseCode:webworkCourseCode(entry)}, record.payload.profile, stage => { job.stage = stage })
          if (job !== webworkSync) return
          const now = Math.floor(nowMs()/1000)
          const next = new Map()
          const result = ingestWebworkRows(entries, next, {...data,cmid:entry.cmid}, now)
          if (result.skipped) throw Error('date')
          snapshots.set(entry.url, next.get(entry.url))
        } catch (failure) {
          if (job !== webworkSync) return
          error = errors[failure.message] || '未能读取 WeBWorK，请检查默认 Edge 或 Chrome 和学校网络后刷新。'
          if (['login','account'].includes(failure.message)) break
        }
      }
      webworkSync = {status:error ? 'error' : 'done', error}
      version += 1
    })()
    return job
  }

  const credentials = {
    async readRecord(key) {
      return key === 'dsh-gtiit/moodle' ? record : undefined
    },
    async modifyRecord(key, fn) {
      if (key !== 'dsh-gtiit/moodle') throw Error('unsupported')
      const next = await fn(record)
      if (next && next.payload && (next.payload.password || next.payload.cookie || next.payload.cookies)) {
        throw Error('persistent passwords and cookies are disabled')
      }
      record = next
    },
    async deleteRecord(key) {
      if (key !== 'dsh-gtiit/moodle') return
      resetBrowser()
      record = undefined
      entries = []
      snapshots.clear()
      version += 1
      if (service) {
        void service.studentsPortal.disconnect()
        service.stopAutoSync()
        service.stopMailScheduler()
        service = undefined
      }
      if (sessionStore) await sessionStore.clear().catch(() => {})
    },
  }

  function make(folder) {
    const api = createService({
      credentials,
      studentStore: process.platform === "win32" ? createStudentStore(folder) : null,
      settingsFile: join(process.env.LOCALAPPDATA || homedir(), 'GTIIT-Codex', folder, 'settings.json'),
    })
    const handoff = async (_, intent) => ({ ok: true, handoff: true, prompt: typeof intent === 'string' ? intent : intent.text })
    api.setLearningBridge(handoff)
    api.setNativePromptBridge(handoff)
    return api
  }

  async function invoke(api, path, body) {
    let status = 500
    let data = {}
    await api.handle({
      method: body === undefined ? 'GET' : 'POST',
      url: '/gtiit/api' + path,
      body,
      headers: { 'x-dsh-gtiit-client': '1', 'content-type': 'application/json' },
    }, {
      writeHead(code) { status = code },
      end(raw) { data = JSON.parse(raw || '{}') },
    })
    return { status, data }
  }

  async function cleanupFlow(target, { keepSummary = false } = {}) {
    if (!target) return
    if (target.timer) {
      clearTimeout(target.timer)
      target.timer = null
    }
    if (target.server) {
      try { target.server.closeIdleConnections?.() } catch {}
      try { target.server.close() } catch {}
      target.server = null
    }
    if (target.pendingFile) {
      const pendingFile = target.pendingFile
      target.pendingFile = null
      await rm(pendingFile, { force: true }).catch(() => {})
    }
    if (!keepSummary && flow === target) flow = null
  }

  function authSummary() {
    if (record && service) return { state: 'ready' }
    if (!flow) return { state: 'idle' }
    return {
      state: flow.state,
      expiresAt: flow.expiresAt,
      error: flow.state === 'pending' ? '' : (flow.error || ''),
    }
  }

  function stop() {
    resetBrowser()
    const current = flow
    flow = null
    if (current) {
      if (current.timer) clearTimeout(current.timer)
      try { current.server?.close() } catch {}
      if (current.pendingFile) {
        const pendingFile = current.pendingFile
        current.pendingFile = null
        void rm(pendingFile, { force: true }).catch(() => {})
      }
    }
    void service?.studentsPortal.disconnect()
    service?.stopAutoSync()
    service?.stopMailScheduler()
    service = undefined
    record = undefined
    entries = []
    snapshots.clear()
    version += 1
  }

  async function expireFlow(target) {
    if (flow !== target || target.state !== 'pending') return
    target.state = 'expired'
    target.error = '登录等待已过期，请重新连接。'
    await cleanupFlow(target, { keepSummary: true })
  }

  let authOpening = null
  async function startAuthFlow() {
    if (record && service) return { ready: true }
    if (authOpening) return authOpening
    if (flow && flow.state === 'pending' && flow.expiresAt > nowMs() && flow.url) {
      return { ready: false, pending: true, url: flow.url, expiresAt: flow.expiresAt }
    }
    if (flow) await cleanupFlow(flow)

    const opening = (async () => {
      const passport = randomBytes(24).toString('hex')
      const nonce = '/' + randomBytes(24).toString('hex')
      const current = {
        state: 'pending',
        error: '',
        expiresAt: nowMs() + AUTH_TTL_MS,
        passport,
        callbackUrl: '',
        url: '',
        server: null,
        timer: null,
        pendingFile: null,
        busy: false,
      }
      flow = current
      try {
        if (protocolRegistrar) await protocolRegistrar()
        const server = createServer(async (req, res) => {
          const reply = (status, payload) => {
            if (res.writableEnded) return
            res.writeHead(status, {
              'Content-Type': 'application/json;charset=utf-8',
              'Cache-Control': 'no-store',
              'Referrer-Policy': 'no-referrer',
              'X-Content-Type-Options': 'nosniff',
            })
            res.end(JSON.stringify(payload))
          }
          const done = (status) => {
            if (res.writableEnded) return
            res.writeHead(status, { 'Cache-Control': 'no-store', 'Referrer-Policy': 'no-referrer' })
            res.end()
          }
          if (req.method !== 'POST' || req.url !== nonce || !isLoopback(req.socket.remoteAddress) || flow !== current || current.state !== 'pending') {
            reply(403, { error: 'invalid callback' })
            return
          }
          if (current.busy) {
            reply(409, { error: 'callback already handled' })
            return
          }
          if (!String(req.headers['content-type'] || '').toLowerCase().startsWith('application/json')) {
            reply(415, { error: 'invalid callback' })
            return
          }
          let raw = ''
          try {
            for await (const chunk of req) {
              raw += chunk
              if (Buffer.byteLength(raw, 'utf8') > 8192) {
                reply(413, { error: 'callback too large' })
                return
              }
            }
          } catch {
            reply(400, { error: 'invalid callback' })
            return
          }
          current.busy = true
          try {
            let body
            try { body = JSON.parse(raw) } catch { body = null }
            const decoded = decodeMoodleCallback(body && body.url, current.passport)
            if (!decoded) {
              current.state = 'failed'
              current.error = '学校登录回调无效，请重新连接。'
              await cleanupFlow(current, { keepSummary: true })
              done(422)
              return
            }
            let info
            try {
              info = await verifyToken(decoded.token)
            } catch (error) {
              const rejected = error && (error.status === 401 || error.moodleCode === 'invalidtoken' || error.moodleCode === 'invalidlogin' || error.moodleCode === 'accessexception')
              current.state = 'failed'
              current.error = rejected ? 'Moodle 未接受这次登录，请重新连接。' : '暂时无法验证登录，请检查网络后重试。'
              await cleanupFlow(current, { keepSummary: true })
              done(422)
              return
            }
            let profile
            try { profile = safeProfile(info) } catch {
              current.state = 'failed'
              current.error = 'Moodle 没有返回有效的用户信息，请重新连接。'
              await cleanupFlow(current, { keepSummary: true })
              done(422)
              return
            }
            if (flow !== current || current.state !== 'pending' || nowMs() >= current.expiresAt) {
              done(409)
              return
            }
            record = {
              kind: 'grant',
              payload: { token: decoded.token, profile, siteUrl: DEFAULT_SITE_URL },
            }
            const owner = createHash('sha256').update(String(profile.userid)).digest('hex')
            service = make(owner)
            service.startAutoSync()
            service.startMailScheduler()
            version += 1
            await cleanupFlow(current)
            if (sessionStore) {
              try { await sessionStore.save({ token: decoded.token, profile }) } catch {}
            }
            done(204)
          } catch {
            current.state = 'failed'
            current.error = '登录回调处理失败，请重新连接。'
            await cleanupFlow(current, { keepSummary: true })
            reply(500, { error: 'callback failed' })
          } finally {
            current.busy = false
          }
        })
        current.server = server
        await new Promise((resolve, reject) => {
          server.once('error', reject)
          server.listen(0, '127.0.0.1', resolve)
        })
        const address = server.address()
        current.callbackUrl = 'http://127.0.0.1:' + address.port + nonce
        const params = new URLSearchParams({
          service: 'moodle_mobile_app',
          passport,
          urlscheme: AUTH_SCHEME,
          confirmed: '1',
        })
        current.url = MOODLE_ROOT + '/admin/tool/mobile/launch.php?' + params.toString()
        const pendingFile = join(authDir, 'pending.json')
        await mkdir(authDir, { recursive: true, mode: 0o700 })
        await writeFile(pendingFile, JSON.stringify({ callbackUrl: current.callbackUrl, expiresAt: current.expiresAt }), { encoding: 'utf8', mode: 0o600 })
        current.pendingFile = pendingFile
        current.timer = setTimeout(() => { void expireFlow(current) }, AUTH_TTL_MS)
        current.timer.unref?.()
        return { ready: false, pending: true, url: current.url, expiresAt: current.expiresAt }
      } catch {
        if (flow === current) flow = null
        await cleanupFlow(current)
        throw Error('无法准备本机登录回调，请检查系统安全设置后重试。')
      }
    })()
    authOpening = opening
    try { return await opening } finally { if (authOpening === opening) authOpening = null }
  }

  async function cancelAuthFlow() {
    const current = flow
    flow = null
    if (current) await cleanupFlow(current)
    return { state: record && service ? 'ready' : 'idle' }
  }

  let restoreReady = Promise.resolve()
  if (sessionStore) {
    restoreReady = (async () => {
      try {
        const saved = sanitizeSessionPayload(await sessionStore.load())
        if (!saved || record) return
        record = {
          kind: 'grant',
          payload: { token: saved.token, profile: saved.profile, siteUrl: DEFAULT_SITE_URL },
        }
        const owner = createHash('sha256').update(String(saved.profile.userid)).digest('hex')
        service = make(owner)
        service.startAutoSync()
        service.startMailScheduler()
        version += 1
      } catch {
        // A malformed or unreadable secure-store entry is ignored; the user can
        // reconnect explicitly without losing any other plugin state.
      }
    })()
  }

  async function request({ path, body }) {
    await restoreReady
    if (flow?.state === 'pending' && flow.expiresAt <= nowMs()) await expireFlow(flow)
    if (typeof path !== 'string' || !/^\/[a-z/-]+(?:\?[^\s#]*)?$/.test(path) || path.includes('//')) throw Error('invalid route')
    if (path === '/connect') return { status: 200, data: await startAuthFlow() }
    if (path === '/connect/cancel') return { status: 200, data: await cancelAuthFlow() }
    if (path === '/moodle/open' || path === '/moodle/link') {
      const auth = path === '/moodle/open'
      const url = auth ? flow?.state === 'pending' && flow.url : record && body?.url
      if (!url || (!auth && (typeof url !== 'string' || !/^https:\/\/moodle\.gtiit\.edu\.cn\/moodle\/(?:course|mod\/[a-z_]+)\/view\.php\?id=\d+$/.test(url)))) {
        return {status:400,data:{error:'无效的 Moodle 页面或登录已过期。'}}
      }
      try {
        await browser.open(url,auth)
        return {status:200,data:{opened:true}}
      } catch {
        return {status:503,data:{error:'无法打开 Moodle，请检查默认 Edge 或 Chrome 及网络连接。'}}
      }
    }
    if (path === '/webwork/sync') return record && service ? {status:200,data:syncWebwork()} : {status:401,data:{error:'请先连接 Moodle。'}}
    if (path === '/version') return { status: 200, data: { version, webworkSync, ready: Boolean(record && service), auth: authSummary() } }
    if (path === '/logout') {
      await cancelAuthFlow()
      if (sessionStore) await sessionStore.clear().catch(() => {})
      stop()
      return { status: 200, data: { loggedIn: false } }
    }
    const name = path.slice(1).split('?')[0]
    if (!allowed.has(name) || body?.downloadDir || body?.mailAiKey) throw Error('invalid route')
    if (!record || !service) return name === 'status' ? { status: 200, data: { loggedIn: false } } : { status: 401, data: { error: '请先连接 Moodle' } }
    const result = await invoke(service, path, body)
    if (path === '/courses?launch=1' && result.status === 200) autoSync = true
    if (name === 'events' && result.status === 200 && record && result.data && typeof result.data === 'object') {
      entries = (result.data.webworkEntries || []).filter((entry) => /^https:\/\/moodle\.gtiit\.edu\.cn\/moodle\/mod\/(?:lti|url|webwork)\/view\.php\?id=\d+$/.test(entry.url))
      const nowSeconds = Math.floor(nowMs() / 1000)
      result.data.version = version
      result.data.webworkEntries = entries.filter(webworkCourseCode)
      if (autoSync && result.data.webworkEntries.length) {
        autoSync = false
        syncWebwork()
      }
      result.data.webworkSync = webworkSync
      const fresh = new Map(Array.from(snapshots.entries())
        .filter(([, value]) => nowSeconds - value.at < WEBWORK_FRESH_SECONDS)
        .map(([key, value]) => [key, value.items.filter(row => row.timesort > nowSeconds)]))
      result.data.events = mergeWebworkRows(result.data.events || [], entries, fresh, result.data.ignored || [])
      result.data.webworkSynced = entries.filter((entry) => fresh.has(entry.url)).map((entry) => entry.cmid)
    }
    return result
  }

  function ingest(args) {
    if (!record || !service) throw Error('not connected')
    const result = ingestWebworkRows(entries, snapshots, args, Math.floor(nowMs() / 1000))
    if (result.count || args.rows.length === 0) version += 1
    return result
  }

  return {
    request,
    stop,
    ingest,
    loginUrl: () => flow?.state === 'pending' && flow.expiresAt > nowMs() && flow.url || null,
    async targets() {
      await restoreReady
      if (!record || !service) return []
      await request({ path: '/events' })
      return entries.filter(webworkCourseCode).map((entry) => ({
        cmid: entry.cmid,
        url: entry.url,
        course: cleanText(entry.course),
        courseCode: webworkCourseCode(entry),
      }))
    },
  }
}
