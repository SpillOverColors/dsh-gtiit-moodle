// Render only user-selected text. No raw HTML, links, images, JS or web fonts.
import { escapeReviewHtml as escape } from './review-pdf.js'
import { HttpError } from './core.js'

export function renderLectureDocument(value) {
  if (typeof value !== 'string' || !value.trim()) throw new HttpError(400, '没有可导出的讲义正文。')
  if (Buffer.byteLength(value) > 256 * 1024) throw new HttpError(413, '讲义正文超过 256 KiB，请分段导出。')
  const blocks = []
  let prose = [], fence = ''
  function flush() {
    if (prose.length) blocks.push(fence ? '<pre>' + escape(prose.join('\n')) + '</pre>' : '<p>' + escape(prose.join('\n')) + '</p>')
    prose = []
  }
  for (const line of value.trim().replace(/\r\n?/g, '\n').split('\n')) {
    const marker = /^(?: {0,3})(`{3,}|~{3,})(.*)$/.exec(line)
    if (marker && (!fence || (marker[1][0] === fence[0] && marker[1].length >= fence.length && !marker[2].trim()))) {
      flush()
      fence = fence ? '' : marker[1]
    } else if (fence) prose.push(line)
    else if (!line.trim()) flush()
    else {
      const heading = /^(#{1,6})\s+(.+)$/.exec(line)
      if (!heading) prose.push(line)
      else {
        flush()
        const level = heading[1].length
        blocks.push('<h' + level + '>' + escape(heading[2]) + '</h' + level + '>')
      }
    }
  }
  flush()
  return `<!doctype html><html lang="zh-CN"><head><meta charset="utf-8">
<meta http-equiv="Content-Security-Policy" content="default-src 'none'; style-src 'unsafe-inline'; base-uri 'none'; form-action 'none'">
<title>GTIIT 复习讲义</title><style>
@page{size:A4;margin:20mm 18mm}
body{font:11pt/1.65 "Noto Sans CJK SC","Microsoft YaHei","PingFang SC",sans-serif;color:#171c25;overflow-wrap:anywhere}
h1,h2,h3,h4,h5,h6{break-after:avoid;line-height:1.3;margin:1em 0 .4em}
h1{font-size:20pt}h2{font-size:16pt}
p,pre{white-space:pre-wrap;orphans:2;widows:2}p{margin:.55em 0}pre{padding:.6em;background:#f4f5f7;font-size:10pt}
</style></head><body>${blocks.join('\n')}</body></html>`
}
