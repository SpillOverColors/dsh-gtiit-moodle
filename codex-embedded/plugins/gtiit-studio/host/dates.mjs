function webworkCourseCode(value) {
  if (!value || typeof value !== 'object') return ''
  const codes = new Set()
  for (const field of [value.courseCode, value.course, value.fullname, value.shortname]) {
    if (typeof field !== 'string') continue
    for (const match of field.matchAll(/(?:^|\D)(\d{8})(?=\D|$)/g)) codes.add(match[1])
  }
  return codes.size === 1 ? [...codes][0] : ''
}

function webworkDue(text, now) {
  if (typeof text !== 'string') return 0
  const input = text.replace(/[\u00a0\u2007\u202f]/g, ' ').replace(/\s+/g, ' ').trim()
  if (!input) return 0
  if (/past due|has passed|answers? available|closed|completed|not (?:yet )?open|no (?:due date|deadline)|已截止|已完成|未开放/i.test(input)) return 0
  const match = input.match(/(?:\bdue\b(?:\s*date)?|\bcloses?\b|\bdeadline\b|截止(?:时间|日期)?)[ :：]*(.{1,120})/i)
  if (!match) return 0
  let value = match[1]
    .replace(/(\d)T(?=\d\d:)/, '$1 ')
    .replace(/\b(?:at|on)\b/gi, ' ')
    .replace(/[,，]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
  const time = value.match(/\b(\d{1,2}):(\d\d)(?::(\d\d))?\s*(a\.?m\.?|p\.?m\.?)?/i)
  if (!time) return 0
  let hour = Number(time[1])
  const minute = Number(time[2])
  const second = Number(time[3] || 0)
  if (hour > 23 || minute > 59 || second > 59) return 0
  if (time[4]) {
    if (hour < 1 || hour > 12) return 0
    const marker = time[4].toLowerCase().replace(/\./g, '')
    hour = hour % 12 + (marker === 'pm' ? 12 : 0)
  }
  const date = value.replace(time[0], ' ').replace(/\s+/g, ' ').trim()
  let year
  let month
  let day
  const iso = date.match(/\b(20\d\d)[年./-](\d{1,2})[月./-](\d{1,2})\b/)
  const us = date.match(/\b(\d{1,2})\/(\d{1,2})\/(20\d\d|\d\d)\b/)
  const en = date.match(/\b(Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec)[a-z]*\.? (\d{1,2})(?:st|nd|rd|th)?(?: (20\d\d))?\b/i)
  if (iso) {
    year = Number(iso[1])
    month = Number(iso[2])
    day = Number(iso[3])
  } else if (us) {
    month = Number(us[1])
    day = Number(us[2])
    year = Number(us[3]) + (us[3].length === 2 ? 2000 : 0)
    if (month > 12) [month, day] = [day, month]
  } else if (en) {
    month = 1 + 'jan feb mar apr may jun jul aug sep oct nov dec'.split(' ').indexOf(en[1].toLowerCase())
    day = Number(en[2])
    year = Number(en[3] || 0)
  } else {
    return 0
  }
  // GTIIT uses China Standard Time (UTC+8) for unlabeled local dates. CST is
  // accepted as China Standard Time here; other ambiguous named zones are not
  // guessed. Explicit UTC/GMT offsets are honoured.
  const offset = value.match(/(?:UTC|GMT|\s|:\d\d)([+-])(\d{1,2})(?::?(\d\d))?\b/i)
  const zones = date.match(/\b([A-Z]{2,5})\b/g) || []
  if (zones.some((zone) => /^(?:[EPMA][DS]T|CDT|CEST|CET|IST|BST|HKT|JST|KST|AEST|AEDT|ACST|ACDT|NZST|NZDT)$/.test(zone))) return 0
  let minutes = /\b(?:UTC|GMT|Z)\b/i.test(date) || /Z$/i.test(value) ? 0 : 480
  if (offset) {
    if (Number(offset[2]) > 14 || Number(offset[3] || 0) > 59) return 0
    minutes = (offset[1] === '-' ? -1 : 1) * (60 * Number(offset[2]) + Number(offset[3] || 0))
  }
  const localYear = new Date(now * 1000 + minutes * 60000).getUTCFullYear()
  for (const candidate of year ? [year] : [localYear, localYear + 1]) {
    const timestamp = Date.UTC(candidate, month - 1, day, hour, minute, second)
    const parsed = new Date(timestamp)
    if (parsed.getUTCMonth() !== month - 1 || parsed.getUTCDate() !== day || parsed.getUTCFullYear() !== candidate) continue
    const due = timestamp / 1000 - minutes * 60
    if (due > now && due - now <= (year ? 366 : 150) * 86400) return due
  }
  return 0
}

function mergeWebworkRows(list, entries, snapshots, ignored) {
  const result = Array.isArray(list) ? list.slice() : []
  const key = (value) => String(value).normalize('NFKC').toLowerCase()
    .replace(/^webwork\s*[:·-]?\s*|\s+(?:is )?due\.?$/g, '')
    .replace(/[\s_]+/g, ' ')
    .trim()
  for (const entry of Array.isArray(entries) ? entries : []) {
    const snapshot = snapshots.get(entry.url)
    const rows = Array.isArray(snapshot) ? snapshot : snapshot && Array.isArray(snapshot.items) ? snapshot.items : []
    for (const row of rows) {
      if (!row || row.completed || !key(row.name)) continue
      const id = 'ww:' + entry.courseId + ':' + entry.cmid + ':' + key(row.name)
      const matches = (item) => item.id === id || (
        Number(item.courseId) === Number(entry.courseId) &&
        item.kind === 'assignment' &&
        Math.abs(Number(item.timesort) - Number(row.timesort)) < 60 &&
        key(item.name) === key(row.name)
      )
      if (ignored.some(matches) || result.some(matches)) continue
      result.push({
        id,
        name: 'WeBWorK · ' + row.name,
        timesort: row.timesort,
        kind: 'assignment',
        courseId: entry.courseId,
        course: entry.course,
        url: entry.url,
        action: 'WeBWorK',
      })
    }
  }
  return result.sort((a, b) => a.timesort - b.timesort)
}

export { webworkDue, webworkCourseCode, mergeWebworkRows }
