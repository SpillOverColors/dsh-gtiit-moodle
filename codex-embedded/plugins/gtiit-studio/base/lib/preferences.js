/** User-controlled download and reminder preferences (persisted by the Host). */
export const DEFAULT_PREFERENCES = Object.freeze({
  folderLayout: 'term-course-category',
  // Legacy fields stay readable so old settings files can still be loaded.
  // Downloads are no longer user-filtered: the host always mirrors the chosen
  // semester's Moodle subscriptions, including every file in a subscribed unit.
  skipDownloaded: false,
  overwriteExisting: true,
  defaultCategory: 'all',
  formatFilter: 'all',
  // Downloaded preferences no longer block subscribed material; the host
  // refreshes subscribed material automatically in the background.
  autoSync: true,
  syncIntervalMinutes: 1440,
  reminderLeadHours: 72,
  // Which recognised teaching terms are visible to subscription and library
  // features. The default keeps the original current-semester behaviour.
  semesterScope: 'current',
  studyLanguage: 'english',
  lectureLanguage: 'bilingual',
  mistakeLanguage: 'english',
  // Retained only so saved v0.7 settings remain readable. Filters are not
  // applied automatically: subscriptions always include every Moodle unit and
  // every file in a selected unit.
  uploaderFilters: {},
})

export const LEARNING_LANGUAGE_OPTIONS = Object.freeze({
  english: 'English',
  chinese: '中文',
  bilingual: 'Bilingual · 中英双语',
})

/** Values offered by the panel; 180 minutes = every three hours. */
export const SYNC_INTERVAL_OPTIONS = Object.freeze([60, 180, 360, 720, 1440, 4320, 10080])

export const SEMESTER_SCOPE_OPTIONS = Object.freeze({
  current: '仅当前学期（默认）',
  last2: '最近 2 个学期（含当前）',
  last4: '最近 4 个学期（含当前）',
  all: '全部已识别学期',
})

export const FOLDER_LAYOUTS = Object.freeze({
  'term-course-category': '学期 / 课程 / 类型',
  'term-category-course': '学期 / 类型 / 课程',
  'term-course': '学期 / 课程',
})

export const PREFERENCE_CATEGORIES = ['all', 'exam', 'lab', 'homework', 'lecture', 'material', 'other']

/** Human-readable labels for the format chips and preference selectors. */
export const FORMAT_LABELS = Object.freeze({
  pdf: 'PDF',
  presentation: 'PPT 演示',
  document: 'Word / 文档',
  spreadsheet: 'Excel / 表格',
  audio: '音频（MP3 等）',
  video: '视频',
  image: '图片',
  archive: '压缩包',
  other: '其他格式',
})

export const FORMAT_FILTERS = ['all', 'pdf', 'presentation', 'document', 'spreadsheet', 'audio', 'video', 'image', 'archive', 'other']

const FORMATS_BY_EXTENSION = Object.freeze({
  pdf: 'pdf',
  ppt: 'presentation', pptx: 'presentation', pps: 'presentation', ppsx: 'presentation', odp: 'presentation', key: 'presentation',
  doc: 'document', docx: 'document', odt: 'document', rtf: 'document', txt: 'document', md: 'document',
  xls: 'spreadsheet', xlsx: 'spreadsheet', xlsm: 'spreadsheet', ods: 'spreadsheet', csv: 'spreadsheet',
  mp3: 'audio', wav: 'audio', m4a: 'audio', aac: 'audio', flac: 'audio', ogg: 'audio', wma: 'audio', opus: 'audio',
  mp4: 'video', m4v: 'video', mov: 'video', avi: 'video', mkv: 'video', webm: 'video', wmv: 'video',
  png: 'image', jpg: 'image', jpeg: 'image', gif: 'image', bmp: 'image', webp: 'image', svg: 'image', heic: 'image', tif: 'image', tiff: 'image',
  zip: 'archive', rar: 'archive', '7z': 'archive', tar: 'archive', gz: 'archive', bz2: 'archive', xz: 'archive',
})

/**
 * Classify a material by what it is (PDF, MP3, slides...), independently from
 * its teaching purpose (exam, homework, lab...). The extension is authoritative
 * for Moodle files; MIME type is only a fallback for unusual or extension-less
 * names.
 */
export function fileFormat(name, mimetype = '') {
  const fileName = typeof name === 'string' ? name.toLowerCase().trim() : ''
  const dot = fileName.lastIndexOf('.')
  const extension = dot >= 0 ? fileName.slice(dot + 1) : ''
  if (extension && Object.prototype.hasOwnProperty.call(FORMATS_BY_EXTENSION, extension)) return FORMATS_BY_EXTENSION[extension]
  const type = String(mimetype || '').toLowerCase().split(';')[0].trim()
  if (type === 'application/pdf') return 'pdf'
  if (type.startsWith('audio/')) return 'audio'
  if (type.startsWith('video/')) return 'video'
  if (type.startsWith('image/')) return 'image'
  if (type.includes('presentation') || type.includes('powerpoint')) return 'presentation'
  if (type.includes('spreadsheet') || type.includes('excel')) return 'spreadsheet'
  if (type.includes('wordprocessing') || type.includes('msword')) return 'document'
  if (type.includes('zip') || type.includes('compressed') || type.includes('archive')) return 'archive'
  return 'other'
}

export function formatLabel(key) {
  return FORMAT_LABELS[key] || FORMAT_LABELS.other
}

export function normalizePreferences(input) {
  const value = input && typeof input === 'object' ? input : {}
  const hours = Number(value.reminderLeadHours)
  return {
    // Downloads mirror Moodle's term/course/section tree without per-file
    // preferences. Legacy layout, uploader, format and overwrite switches are
    // intentionally ignored so old saved settings cannot silently skip files.
    folderLayout: DEFAULT_PREFERENCES.folderLayout,
    skipDownloaded: false,
    overwriteExisting: true,
    defaultCategory: 'all',
    formatFilter: 'all',
    autoSync: true,
    syncIntervalMinutes: DEFAULT_PREFERENCES.syncIntervalMinutes,
    reminderLeadHours: [24, 48, 72, 168].includes(hours) ? hours : DEFAULT_PREFERENCES.reminderLeadHours,
    semesterScope: Object.prototype.hasOwnProperty.call(SEMESTER_SCOPE_OPTIONS, value.semesterScope)
      ? value.semesterScope
      : DEFAULT_PREFERENCES.semesterScope,
    studyLanguage: Object.prototype.hasOwnProperty.call(LEARNING_LANGUAGE_OPTIONS, value.studyLanguage)
      ? value.studyLanguage
      : DEFAULT_PREFERENCES.studyLanguage,
    lectureLanguage: Object.prototype.hasOwnProperty.call(LEARNING_LANGUAGE_OPTIONS, value.lectureLanguage)
      ? value.lectureLanguage
      : DEFAULT_PREFERENCES.lectureLanguage,
    mistakeLanguage: Object.prototype.hasOwnProperty.call(LEARNING_LANGUAGE_OPTIONS, value.mistakeLanguage)
      ? value.mistakeLanguage
      : DEFAULT_PREFERENCES.mistakeLanguage,
    uploaderFilters: {},
  }
}

/** Strip only surrounding/control whitespace for an exact uploader comparison. */
export function cleanUploaderName(value) {
  return typeof value === 'string'
    ? value.replace(/[\u0000-\u001f\u007f]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 160)
    : ''
}

export function normalizeUploaderFilters(input) {
  const output = {}
  if (!input || typeof input !== 'object' || Array.isArray(input)) return output
  let total = 0
  for (const [rawCourseId, rawNames] of Object.entries(input)) {
    if (total >= 600) break
    const courseId = Number(rawCourseId)
    if (!Number.isSafeInteger(courseId) || courseId <= 0 || !Array.isArray(rawNames)) continue
    const names = []
    const seen = new Set()
    for (const rawName of rawNames) {
      if (names.length >= 80 || total >= 600) break
      const name = cleanUploaderName(rawName)
      const key = name.toLocaleLowerCase()
      if (name === '' || seen.has(key)) continue
      seen.add(key)
      names.push(name)
      total += 1
    }
    if (names.length > 0) output[String(courseId)] = names
  }
  return output
}

/** Whether one subscribed file passes the uploader (professor) selection. */
export function matchesDownloadPreferences() {
  return true
}

/**
 * Return the safe hierarchy below the download root for one file.
 * Downloads mirror Moodle's own navigation: term / course / section. Legacy
 * folderLayout values remain readable in saved state but no longer move files
 * or create category-based duplicates.
 */
export function downloadSegments(_preferences, { term, course, section, sectionName }) {
  return [term, course, sectionName || section || '未分类章节']
}
