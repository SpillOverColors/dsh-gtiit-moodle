/**
 * Offline printable documents for Moodle quiz reviews. These helpers are pure
 * so the visible content and HTML escaping can be tested without a browser.
 * The host prints the resulting local HTML to PDF with a headless Chromium
 * already installed on Windows; the source document never leaves this machine.
 */

import { htmlToText } from './quiz-evidence.js'

export const REVIEW_PDF_SCHEME = 'gtiit-review:'

/** Metadata lives in the record URL so it also survives cleanDownloads(). */
export function quizReviewUrl({ quizId, courseId, courseName, term, title, fingerprint, downloadedAt }) {
  const url = new URL(REVIEW_PDF_SCHEME + '//quiz/' + encodeURIComponent(String(quizId)))
  url.searchParams.set('course', String(courseId))
  url.searchParams.set('courseName', String(courseName || ''))
  url.searchParams.set('term', String(term || ''))
  url.searchParams.set('title', String(title || 'Quiz Review'))
  url.searchParams.set('fingerprint', String(fingerprint || ''))
  url.searchParams.set('at', String(Math.floor(Number(downloadedAt) || 0)))
  return url.toString()
}

export function parseQuizReviewUrl(value) {
  try {
    const url = new URL(String(value || ''))
    if (url.protocol !== REVIEW_PDF_SCHEME) return null
    if (url.hostname !== 'quiz') return null
    const match = /^\/(\d+)$/.exec(url.pathname)
    const quizId = Number(match && match[1])
    const courseId = Number(url.searchParams.get('course') || 0)
    if (!Number.isInteger(quizId) || quizId <= 0 || !Number.isInteger(courseId) || courseId <= 0) return null
    return {
      quizId, courseId,
      courseName: url.searchParams.get('courseName') || '',
      term: url.searchParams.get('term') || '',
      title: url.searchParams.get('title') || 'Quiz Review',
      fingerprint: url.searchParams.get('fingerprint') || '',
      at: Number(url.searchParams.get('at')) || 0,
    }
  } catch {
    return null
  }
}

/** Build an email-safe text summary of inline math images and HTML. */
export function reviewPlainText(value, limit = 20000) {
  return htmlToText(value, limit)
}

export function escapeReviewHtml(value) {
  return String(value ?? '')
    .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;').replace(/'/g, '&#39;')
}

function safeText(value, limit = 20000) {
  return htmlToText(value, limit)
}

function paragraphs(text, className) {
  const value = safeText(text)
  if (value === '') return `<p class="empty ${className || ''}">（Moodle 未返回可显示的文字）</p>`
  return value.split(/\n{2,}/).map((block) => `<p class="${className || ''}">${escapeReviewHtml(block).replace(/\n/g, '<br>')}</p>`).join('\n')
}

function documentShell({ title, course, subtitle, body }) {
  return `<!doctype html>
<html lang="zh-CN"><head><meta charset="utf-8">
<title>${escapeReviewHtml(title)}</title>
<style>
@page { size: A4; margin: 17mm 16mm; }
* { box-sizing: border-box; }
body { font-family: "Segoe UI", "Microsoft YaHei", "Noto Sans", sans-serif; color:#17212b; font-size:11pt; line-height:1.62; margin:0; }
header { border-bottom:2px solid #23466b; padding-bottom:10px; margin-bottom:16px; }
.eyebrow { font-size:9pt; letter-spacing:.12em; text-transform:uppercase; color:#5c6b7a; }
h1 { font-size:21pt; line-height:1.28; margin:5px 0 6px; }
.meta { color:#526170; font-size:9.5pt; }
h2 { font-size:13pt; margin:19px 0 8px; color:#173a5e; break-after:avoid; }
.question { border:1px solid #cfd8e3; border-radius:7px; padding:11px 13px; margin:10px 0 13px; break-inside:avoid; }
.question-head { display:flex; gap:8px; align-items:baseline; margin-bottom:6px; flex-wrap:wrap; }
.badge { background:#e8eef6; color:#23466b; border-radius:10px; padding:1px 8px; font-size:9pt; }
.wrong { background:#f9dfdc; color:#8e2018; } .partial { background:#fff0cc; color:#76520a; } .right { background:#def2e1; color:#19592e; }
.answer { white-space:pre-wrap; }
.feedback { border-left:3px solid #2e6fa6; background:#f2f6fa; padding:8px 11px; margin:7px 0; white-space:normal; break-inside:avoid; }
.feedback .label { font-weight:600; color:#23466b; display:block; margin-bottom:3px; }
.empty { color:#687785; font-style:italic; }
footer { margin-top:22px; padding-top:8px; border-top:1px solid #cfd8e3; color:#647382; font-size:8.5pt; }
</style></head><body>
<header><div class="eyebrow">GTIIT Moodle · ${escapeReviewHtml(subtitle || '')}</div><h1>${escapeReviewHtml(title)}</h1><div class="meta">${escapeReviewHtml(course || '')}</div></header>
${body}
<footer>由本机 dsh-gtiit-moodle 根据 Moodle 返回给当前账号的可见内容导出；仅供个人复习，不写入或修改 Moodle 成绩与作答。</footer>
</body></html>`
}

function outcomeLabel(outcome) {
  if (outcome === 'wrong') return ['wrong', '错误']
  if (outcome === 'partial') return ['partial', '部分得分']
  if (outcome === 'unanswered') return ['wrong', '未作答']
  if (outcome === 'right') return ['right', '正确']
  return ['', '待核对']
}

/** Render one quiz Review. Questions come from normalizeAttemptReview. */
export function renderQuizReviewDocument({ title, course, review }) {
  const safeReview = review && typeof review === 'object' ? review : {}
  const questions = Array.isArray(safeReview.questions) ? safeReview.questions : []
  const extra = Array.isArray(safeReview.feedback) ? safeReview.feedback : []
  const blocks = questions.map((question) => {
    const [tone, label] = outcomeLabel(question.outcome)
    const mark = question.mark !== null && question.mark !== undefined && question.maxmark !== null && question.maxmark !== undefined
      ? ` · 得分 ${escapeReviewHtml(question.mark)} / ${escapeReviewHtml(question.maxmark)}`
      : ''
    return `<section class="question"><div class="question-head"><strong>题目 ${escapeReviewHtml(question.number || question.slot || '')}</strong><span class="badge ${tone}">${label}${mark}</span></div><div class="answer">${paragraphs(question.text)}</div></section>`
  }).join('\n')
  const teacher = extra.map((entry) => `<div class="feedback"><span class="label">教师/评分反馈${entry.title ? '：' + escapeReviewHtml(entry.title) : ''}</span>${paragraphs(entry.text)}</div>`).join('\n')
  const body = `${questions.length ? blocks : '<p class="empty">Moodle Review 未返回逐题题目。</p>'}
<h2>教师 / 评分反馈</h2>
${teacher || '<p class="empty">本测验 Review 未返回单独的教师反馈。</p>'}`
  return documentShell({ title: title || 'Moodle Quiz Review', course, subtitle: 'Quiz Review', body })
}

/**
 * Render a Moodle assignment's own question text, teacher feedback, and the
 * student's visible online-text answer. `assignment` is a courseAssignments
 * entry enriched with `introFull`; `feedback`/`onlineText` are from the
 * normalized submission status.
 */
export function renderAssignmentReviewDocument({ title, course, assignment, feedback, feedbackFiles, onlineText }) {
  const a = assignment && typeof assignment === 'object' ? assignment : {}
  const feedbackParts = Array.isArray(feedback) ? feedback : [feedback]
  const files = Array.isArray(feedbackFiles) ? feedbackFiles : []
  const body = `<h2>作业原题</h2>${paragraphs(a.introFull || a.intro || '')}
<h2>教师 / 评分反馈</h2>${feedbackParts.filter((part) => String(part || '').trim() !== '').map((part) => `<div class="feedback">${paragraphs(part)}</div>`).join('\n') || '<p class="empty">Moodle 未返回文字评语；已公布成绩与批改附件请以原页面为准。</p>'}
${files.length ? `<h2>批改附件</h2><ul>${files.map((file) => `<li>${escapeReviewHtml(file.name || file.filename || '批改附件')}</li>`).join('')}</ul>` : ''}
<h2>我在 Moodle 的作答文本</h2>${paragraphs(onlineText || '', 'answer')}`
  return documentShell({ title: title || a.name || 'Moodle 作业 Review', course, subtitle: '作业原题与反馈', body })
}
