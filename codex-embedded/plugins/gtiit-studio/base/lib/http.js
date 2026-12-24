import { HttpError } from './core.js'

const MAX_BODY_BYTES = 1024 * 1024

function header(headers, name) {
  if (!headers) return ''
  if (typeof headers.get === 'function') return headers.get(name) || ''
  const found = Object.keys(headers).find((key) => key.toLowerCase() === name)
  return found ? String(headers[found]) : ''
}

// The desktop renderer can issue a same-origin POST without an Origin header.
// Such requests must identify themselves with a custom header: a cross-origin
// page cannot add it without a CORS preflight, which this service never grants.
export const CLIENT_REQUEST_HEADER = 'x-dsh-gtiit-client'

/**
 * Reject cross-site state changes on the plugin's local API.
 *
 * Normal web requests carry Origin. DSH's desktop renderer may omit it, so an
 * absent Origin is accepted only with our custom request marker and when the
 * browser has not labelled the request cross-site or same-site.
 */
export function assertSameOrigin(req, fallbackHost = '') {
  if (!req || String(req.method || 'GET').toUpperCase() === 'GET') return
  const fetchSite = header(req.headers, 'sec-fetch-site').toLowerCase()
  const origin = header(req.headers, 'origin')
  if (!origin) {
    if (header(req.headers, CLIENT_REQUEST_HEADER) !== '1') {
      throw new HttpError(403, '缺少请求来源，已拒绝此操作')
    }
    if (fetchSite && fetchSite !== 'same-origin' && fetchSite !== 'none') {
      throw new HttpError(403, '已拒绝跨站请求')
    }
  } else {
    let originUrl
    try {
      originUrl = new URL(origin)
    } catch {
      throw new HttpError(403, '请求来源无效')
    }
    if (originUrl.protocol !== 'http:' && originUrl.protocol !== 'https:') throw new HttpError(403, '请求来源无效')
    const host = (header(req.headers, 'host') || fallbackHost).toLowerCase()
    if (!host || originUrl.host.toLowerCase() !== host) throw new HttpError(403, '已拒绝跨站请求')
    if (fetchSite && fetchSite !== 'same-origin') throw new HttpError(403, '已拒绝跨站请求')
  }
  const contentType = header(req.headers, 'content-type').toLowerCase()
  if (!contentType.startsWith('application/json')) throw new HttpError(415, '请求必须使用 JSON')
}

export async function readJson(req, limit = MAX_BODY_BYTES) {
  if (req.body !== undefined && req.body !== null && typeof req.body === 'object' && !Buffer.isBuffer(req.body)) {
    return req.body
  }
  if (typeof req.body === 'string') {
    if (Buffer.byteLength(req.body) > limit) throw new HttpError(413, '请求内容过大')
    try {
      return req.body.trim() ? JSON.parse(req.body) : {}
    } catch {
      throw new HttpError(400, '请求内容不是有效的 JSON')
    }
  }
  const chunks = []
  let total = 0
  for await (const chunk of req) {
    const buffer = Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk)
    total += buffer.length
    if (total > limit) throw new HttpError(413, '请求内容过大')
    chunks.push(buffer)
  }
  if (total === 0) return {}
  try {
    return JSON.parse(Buffer.concat(chunks).toString('utf8'))
  } catch {
    throw new HttpError(400, '请求内容不是有效的 JSON')
  }
}

export function errorResponse(error) {
  if (error instanceof HttpError) return { status: error.status, body: { ok: false, error: error.message } }
  return { status: 500, body: { ok: false, error: '操作未完成，请稍后重试' } }
}

export function jsonResponse(res, status, body) {
  res.writeHead(status, {
    'Content-Type': 'application/json; charset=utf-8',
    'Cache-Control': 'no-store',
    'X-Content-Type-Options': 'nosniff',
  })
  res.end(JSON.stringify(body))
}
