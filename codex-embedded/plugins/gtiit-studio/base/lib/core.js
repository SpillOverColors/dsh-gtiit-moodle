import { extname } from 'node:path'

export class HttpError extends Error {
  constructor(status, message) {
    super(message)
    this.name = 'HttpError'
    this.status = status
  }
}

export const CATEGORY_LABELS = Object.freeze({
  exam: '考试',
  lab: '实验',
  homework: '作业',
  lecture: '课件',
  material: '资料',
  other: '其他',
})

/** Strip markup, then decode the small set of entities Moodle commonly emits. */
export function stripTags(value) {
  if (typeof value !== 'string' || value === '') return ''
  return value
    .replace(/<[^>]*>/g, ' ')
    .replace(/&#x([0-9a-f]+);/gi, (whole, hex) => {
      const code = Number.parseInt(hex, 16)
      return Number.isFinite(code) && code >= 0 && code <= 0x10ffff ? String.fromCodePoint(code) : whole
    })
    .replace(/&#(\d+);/g, (whole, digits) => {
      const code = Number.parseInt(digits, 10)
      return Number.isFinite(code) && code >= 0 && code <= 0x10ffff ? String.fromCodePoint(code) : whole
    })
    .replace(/&nbsp;/gi, ' ')
    .replace(/&quot;/gi, '"')
    .replace(/&apos;/gi, "'")
    .replace(/&lt;/gi, '<')
    .replace(/&gt;/gi, '>')
    .replace(/&amp;/gi, '&')
    .replace(/\s+/g, ' ')
    .trim()
}

export function cleanText(value) {
  return stripTags(typeof value === 'string' ? value : '')
}

/**
 * Return a trailing-slash-free http(s) base URL, preserving the Moodle base
 * path (GTIIT is mounted at /moodle, not at the domain root).
 */
export function normalizeSiteUrl(value) {
  if (typeof value !== 'string' || value.trim() === '') throw new Error('siteUrl is required')
  let url
  try {
    url = new URL(value.trim())
  } catch {
    throw new Error('siteUrl must be an absolute URL')
  }
  if (url.protocol !== 'https:' && url.protocol !== 'http:') throw new Error('siteUrl must use http or https')
  if (url.username !== '' || url.password !== '') throw new Error('siteUrl must not contain credentials')
  if (url.search !== '' || url.hash !== '') throw new Error('siteUrl must not contain a query or hash')
  const path = url.pathname.replace(/\/+$/, '')
  return url.origin + path
}

export function endpoint(siteUrl, path) {
  return siteUrl + (path.startsWith('/') ? path : '/' + path)
}

/** Turn a Moodle file URL into a token-free URL, or null when it is not a Moodle file URL. */
export function canonicalFileUrl(siteUrl, raw) {
  if (typeof raw !== 'string' || raw.trim() === '') return null
  let base
  let url
  try {
    base = new URL(siteUrl)
    url = new URL(raw, siteUrl + '/')
  } catch {
    return null
  }
  if (url.protocol !== 'https:' && url.protocol !== 'http:') return null
  if (url.origin !== base.origin || url.username !== '' || url.password !== '') return null
  const basePath = base.pathname.replace(/\/+$/, '')
  const prefixes = [
    basePath + '/pluginfile.php',
    basePath + '/webservice/pluginfile.php',
  ]
  if (!prefixes.some((prefix) => url.pathname === prefix || url.pathname.startsWith(prefix + '/'))) return null
  url.searchParams.delete('token')
  url.searchParams.delete('wstoken')
  url.hash = ''
  return url.toString()
}

function basicSegment(value) {
  return String(value ?? '')
    .replace(/[\u0000-\u001f\u007f<>:"/\\|?*]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .replace(/^[.\s]+/, '')
    .replace(/[.\s]+$/, '')
}

function trimCodePoints(value, maxLength) {
  const points = Array.from(value)
  return points.length > maxLength ? points.slice(0, maxLength).join('').trimEnd() : value
}

function isReservedWindowsName(name) {
  const stem = name.split('.')[0].toUpperCase()
  return /^(CON|PRN|AUX|NUL|COM[1-9]|LPT[1-9])$/.test(stem)
}

/** A single safe path segment. Dots, devices, separators and control chars are removed. */
export function sanitizeSegment(value, fallback = 'item', maxLength = 80) {
  let text = basicSegment(value)
  if (text === '') text = String(fallback)
  if (isReservedWindowsName(text)) text = '_' + text
  text = trimCodePoints(text, maxLength)
  if (text === '') text = String(fallback)
  return text
}

/** File-name variant of sanitizeSegment that preserves a reasonable extension when shortening. */
export function sanitizeFileName(value, fallback = 'file', maxLength = 120) {
  let text = basicSegment(value)
  if (text === '') text = fallback
  if (isReservedWindowsName(text)) text = '_' + text
  if (Array.from(text).length <= maxLength) return text
  const extension = extname(text)
  if (extension === '' || extension.length > 16) return trimCodePoints(text, maxLength) || fallback
  const stem = text.slice(0, text.length - extension.length)
  const shortened = trimCodePoints(stem, Math.max(1, maxLength - extension.length))
  return shortened + extension
}

export function categoryLabel(key) {
  return CATEGORY_LABELS[String(key)] || CATEGORY_LABELS.other
}

const CATEGORY_PATTERNS = [
  ['exam', /(?:exam|mid[\s_-]?term|final|quiz|test|试卷|考试|期末|期中|测验|真题)/i],
  ['lab', /(?:lab(?:oratory)?|experiment|practical|实验|上机|实训)/i],
  ['homework', /(?:homework|assignment|exercise|problem[\s_-]?set|tutorial|essay|report|作业|习题|练习|实验报告|论文|报告)/i],
  ['lecture', /(?:lecture|slides?|chalkboard|courseware|notes|课件|讲义|课堂|幻灯片)/i],
]

/** Conservative filename/MIME heuristic; users can still pick another category per file. */
export function inferFileCategory(name, mimetype = '') {
  const filename = String(name || '')
  for (const [category, pattern] of CATEGORY_PATTERNS) {
    if (pattern.test(filename)) return category
  }
  const extension = extname(filename).toLowerCase()
  const type = String(mimetype || '').toLowerCase()
  if (['.ppt', '.pptx', '.pps', '.ppsx', '.key', '.odp'].includes(extension) || type.includes('presentation')) return 'lecture'
  if (type.startsWith('image/') || type.startsWith('video/') || type.startsWith('audio/')) return 'other'
  if (['.pdf', '.doc', '.docx', '.xls', '.xlsx', '.csv', '.txt', '.md', '.rtf', '.odt', '.ods'].includes(extension)) return 'material'
  return 'other'
}
