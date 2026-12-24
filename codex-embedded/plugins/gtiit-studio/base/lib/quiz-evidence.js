/**
 * Normalise Moodle's reviewed quiz attempts into text that can be shown in the
 * mistake notebook or handed to a study coach. Moodle applies its own review
 * permissions before returning `questions[].html`; absent fields stay absent.
 * We only convert the returned HTML to readable text and never execute it.
 */

const NAMED_ENTITIES = {
  amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ',
  ndash: '–', mdash: '—', hellip: '…', times: '×', divide: '÷',
  plusmn: '±', deg: '°', micro: 'µ', le: '≤', ge: '≥', ne: '≠',
  alpha: 'α', beta: 'β', gamma: 'γ', delta: 'δ', theta: 'θ',
  lambda: 'λ', mu: 'μ', pi: 'π', sigma: 'σ', phi: 'φ', omega: 'ω',
  Delta: 'Δ', Sigma: 'Σ', Omega: 'Ω', rarr: '→', larr: '←', harr: '↔',
}

function decodeEntities(value) {
  return String(value || '').replace(/&(#x[0-9a-f]+|#\d+|[a-z][a-z0-9]+);/gi, (match, entity) => {
    try {
      if (entity[0] === '#') {
        const hex = entity[1] === 'x' || entity[1] === 'X'
        const code = Number.parseInt(entity.slice(hex ? 2 : 1), hex ? 16 : 10)
        if (Number.isFinite(code) && code >= 0 && code <= 0x10ffff && !(code >= 0xd800 && code <= 0xdfff)) {
          return String.fromCodePoint(code)
        }
      } else if (Object.prototype.hasOwnProperty.call(NAMED_ENTITIES, entity)) {
        return NAMED_ENTITIES[entity]
      } else if (Object.prototype.hasOwnProperty.call(NAMED_ENTITIES, entity.toLowerCase())) {
        return NAMED_ENTITIES[entity.toLowerCase()]
      }
    } catch { /* Keep the original entity when it is malformed. */ }
    return match
  })
}

export function htmlToText(value, limit = 12000) {
  let text = String(value === null || value === undefined ? '' : value)
  text = text.replace(/<\s*(script|style|noscript|template|head)\b[^>]*>[\s\S]*?<\s*\/\s*\1\s*>/gi, ' ')
  text = text.replace(/<\s*br\s*\/?\s*>/gi, '\n')
  text = text.replace(/<\s*li\b[^>]*>/gi, '\n• ')
  text = text.replace(/<\s*\/\s*(p|div|li|tr|h[1-6]|section|article|blockquote)\s*>/gi, '\n')
  text = text.replace(/<\s*(td|th)\b[^>]*>/gi, ' ')
  // Moodle renders formulas as image tags whose alt text is the TeX/formula.
  // Keep that text before removing markup, otherwise Review becomes unreadable.
  text = text.replace(/<\s*img\b[^>]*>/gi, (tag) => {
    const match = /\b(?:alt|title)\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s>]+))/i.exec(tag)
    const label = match ? decodeEntities(match[1] || match[2] || match[3] || '') : ''
    return label ? ' ' + label + ' ' : ' '
  })
  text = text.replace(/<[^>]*>/g, ' ')
  text = decodeEntities(text)
  // Moodle embeds MathJax/LaTeX and sometimes duplicate alt text. Preserve
  // symbols and newlines but avoid a wall of non-breaking spaces.
  text = text.replace(/\r\n?/g, '\n').replace(/[\t ]+/g, ' ').replace(/ *\n */g, '\n')
  text = text.replace(/\n{3,}/g, '\n\n').trim()
  return text.length > limit ? text.slice(0, Math.max(0, limit - 1)) + '…' : text
}

function finiteOrNull(value) {
  if (value === null || value === undefined || value === '') return null
  const number = Number(value)
  return Number.isFinite(number) ? number : null
}

export function normalizeQuizAttempts(raw) {
  const rows = Array.isArray(raw && raw.attempts) ? raw.attempts : []
  return rows.filter((row) => row && Number(row.id) > 0).map((row) => ({
    id: Number(row.id),
    ordinal: Number(row.attempt) || 0,
    state: String(row.state || '').toLowerCase(),
    timefinish: Number(row.timefinish) || 0,
    sumgrades: finiteOrNull(row.sumgrades),
  })).sort((left, right) => right.ordinal - left.ordinal || right.id - left.id)
}

export function questionOutcome(question) {
  const state = String((question && question.state) || '').toLowerCase()
  const mark = finiteOrNull(question && question.mark)
  const maxMark = finiteOrNull(question && question.maxmark)
  if (state.includes('gradedwrong') || state.includes('mangrwrong')) return 'wrong'
  if (state.includes('gradedpartial') || state.includes('mangrpartial')) return 'partial'
  if (state.includes('notanswered') || state.includes('gaveup')) return 'unanswered'
  if (state.includes('gradedright') || state.includes('mangrright')) return 'right'
  if (mark !== null && maxMark !== null && maxMark > 0) {
    if (mark >= maxMark) return 'right'
    return mark > 0 ? 'partial' : 'wrong'
  }
  return 'unknown'
}

export function normalizeAttemptReview(raw) {
  const review = raw && typeof raw === 'object' ? raw : {}
  const rawQuestions = Array.isArray(review.questions) ? review.questions : []
  const questions = rawQuestions.map((question, index) => {
    const text = htmlToText(question && question.html)
    return {
      slot: Number(question && question.slot) || index + 1,
      number: String((question && (question.questionnumber || question.number)) ?? index + 1),
      type: String((question && question.type) || ''),
      state: String((question && question.state) || '').toLowerCase(),
      outcome: questionOutcome(question),
      mark: finiteOrNull(question && question.mark),
      maxmark: finiteOrNull(question && question.maxmark),
      text,
      // `html` is intentionally not sent back to the renderer: it can hold
      // arbitrary remote markup from a course. Plain text is enough here.
    }
  }).filter((question) => question.text !== '')
  const feedback = (Array.isArray(review.additionaldata) ? review.additionaldata : [])
    .map((entry) => ({
      id: String((entry && entry.id) || ''),
      title: htmlToText(entry && entry.title, 180),
      text: htmlToText(entry && entry.content),
    }))
    .filter((entry) => entry.text !== '' || entry.title !== '')
  const rawGrade = review.grade
  const grade = typeof rawGrade === 'string' || typeof rawGrade === 'number' ? htmlToText(rawGrade, 120) : null
  return { grade, questions, feedback }
}

export function quizEvidenceSummary(review) {
  const questions = Array.isArray(review && review.questions) ? review.questions : []
  return {
    available: questions.length > 0,
    count: questions.length,
    wrong: questions.filter((question) => question.outcome === 'wrong' || question.outcome === 'partial').length,
    unanswered: questions.filter((question) => question.outcome === 'unanswered').length,
  }
}
