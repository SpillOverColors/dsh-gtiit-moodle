import { canonicalFileUrl, cleanText, inferFileCategory } from './core.js'
import { parseQuizReviewUrl, REVIEW_PDF_SCHEME } from './review-pdf.js'

const LIMIT_UNITS = 600
const LIMIT_FILES = 4000
const AUTO_UNIT = /(?:homework|assignment|exam|midterm|mid-term|final|quiz|test|past[\s_-]*paper|revision|exercise|problem[\s_-]*set|作业|考试|测验|期中|期末|习题|试卷|复习)/i
const ASSESSMENT_MODULES = new Set(['assign', 'quiz'])

function short(value, limit) {
  return Array.from(String(value ?? '').replace(/[\u0000-\u001f\u007f]/g, ' ').replace(/\s+/g, ' ').trim()).slice(0, limit).join('').trim()
}

function safeUrl(value) {
  try {
    const url = new URL(String(value || ''))
    if (url.protocol === REVIEW_PDF_SCHEME) return parseQuizReviewUrl(url.toString()) ? url.toString() : ''
    return url.protocol === 'https:' || url.protocol === 'http:' ? url.toString() : ''
  } catch {
    return ''
  }
}

function cleanUnitFile(input) {
  if (!input || typeof input !== 'object') return null
  const url = safeUrl(input.url)
  const name = short(input.name, 240)
  if (url === '' || name === '') return null
  const bytes = Number(input.size)
  return {
    url,
    name,
    size: Number.isFinite(bytes) && bytes > 0 ? Math.floor(bytes) : 0,
    remoteModified: Number(input.remoteModified) > 0 ? Math.floor(Number(input.remoteModified)) : 0,
    mimetype: short(input.mimetype, 120),
    category: short(input.category || inferFileCategory(name, input.mimetype), 30) || 'other',
    sectionName: short(input.sectionName, 200),
    moduleName: short(input.moduleName, 240),
    // Real Moodle file metadata. `author` is the uploader name shown for the
    // course file; it must survive catalog normalization for uploader filters.
    author: cleanText(input.author || '').slice(0, 160),
    uploaderId: short(input.uploaderId, 40),
    source: input.source === 'review-pdf' ? 'review-pdf' : 'course',
    assignmentId: Number(input.assignmentId) > 0 ? Number(input.assignmentId) : 0,
    assignmentName: short(input.assignmentName, 240),
  }
}

/**
 * Generated Review PDFs are ordinary local library records. Derive their
 * subscription units from those records so a download deletion cannot leave a
 * phantom subscription behind after the catalog is rebuilt.
 */
export function buildGeneratedReviewUnits(downloads = []) {
  const units = []
  for (const record of Array.isArray(downloads) ? downloads : []) {
    const meta = parseQuizReviewUrl(record && record.url)
    if (!meta || !record.path) continue
    const title = short(meta.title, 200) || 'Quiz Review'
    const fileName = short(record.name, 240) || (title + ' - Review.pdf')
    const unit = {
      id: 'generated-review-' + meta.quizId,
      courseId: meta.courseId,
      courseName: meta.courseName || record.courseName || '',
      kind: 'assignment',
      title: title + ' · Review PDF',
      sectionName: '网页作业 Review',
      sectionId: 0,
      auto: true,
      files: [{
        url: record.url,
        name: fileName,
        size: Number(record.bytes) > 0 ? Math.floor(Number(record.bytes)) : 0,
        remoteModified: meta.at || Number(record.downloadedAt) || 0,
        mimetype: 'application/pdf',
        category: 'homework',
        sectionName: '网页作业 Review',
        moduleName: '网页作业 Review',
        author: '',
        uploaderId: '',
        source: 'review-pdf',
        assignmentId: meta.quizId,
        assignmentName: title,
      }],
    }
    units.push(cleanSubscriptions({ overrides: {}, units: [unit], updatedAt: 0 }).units[0])
  }
  return units.filter(Boolean)
}

/**
 * A stable identity for the section-level automatic subscription rule.
 * Real Moodle chapters use their numeric id, so renaming a chapter keeps the
 * rule. Generated Review PDFs (and fallback assignment units) have no Moodle
 * section id, so they use their course + display section name instead.
 */
export function subscriptionSectionKey(unit) {
  if (!unit || typeof unit !== 'object') return ''
  const courseId = Number(unit.courseId)
  if (!Number.isInteger(courseId) || courseId <= 0) return ''
  const sectionId = Number(unit.sectionId)
  if (Number.isInteger(sectionId) && sectionId > 0) return 'section:' + courseId + ':id:' + sectionId
  const name = short(unit.sectionName || '未分类资料', 200) || '未分类资料'
  return 'section:' + courseId + ':name:' + name
}

function cleanAutoSections(input) {
  const output = []
  const seen = new Set()
  for (const raw of (Array.isArray(input) ? input : []).slice(0, LIMIT_UNITS)) {
    if (typeof raw !== 'string') continue
    const key = raw.trim()
    if (key.length > 240 || !/^section:\d+:(?:id:\d+|name:\S.*)$/.test(key) || seen.has(key)) continue
    seen.add(key)
    output.push(key)
  }
  return output
}

export function cleanSubscriptions(input) {
  const source = input && typeof input === 'object' ? input : {}
  // Older releases auto-selected recommended folders. On the first load of
  // the explicit-subscription schema, discard those implicit choices; only
  // choices made after this schema was introduced count as subscriptions.
  const explicitOnly = source.explicitOnly === true
  const overrides = {}
  if (explicitOnly) {
    for (const [key, value] of Object.entries(source.overrides && typeof source.overrides === 'object' ? source.overrides : {}).slice(0, LIMIT_UNITS)) {
      if (typeof value === 'boolean' && key.length <= 160) overrides[key] = value
    }
  }
  const units = []
  let totalFiles = 0
  const seen = new Set()
  for (const raw of (Array.isArray(source.units) ? source.units : []).slice(0, LIMIT_UNITS)) {
    if (!raw || typeof raw !== 'object') continue
    const id = short(raw.id, 160)
    const courseId = Number(raw.courseId)
    if (id === '' || seen.has(id) || !Number.isInteger(courseId) || courseId <= 0) continue
    const files = []
    for (const file of Array.isArray(raw.files) ? raw.files : []) {
      if (totalFiles >= LIMIT_FILES) break
      const clean = cleanUnitFile(file)
      if (!clean) continue
      files.push(clean)
      totalFiles += 1
    }
    if (files.length === 0) continue
    seen.add(id)
    units.push({
      id,
      courseId,
      courseName: short(raw.courseName, 240),
      kind: ['folder', 'section', 'assignment', 'module'].includes(raw.kind) ? raw.kind : 'module',
      title: short(raw.title, 240) || '未命名资料',
      sectionName: short(raw.sectionName, 200),
      sectionId: Number(raw.sectionId) > 0 ? Number(raw.sectionId) : 0,
      auto: raw.auto === true,
      files,
    })
  }
  let autoSections
  if (Array.isArray(source.autoSections)) {
    autoSections = cleanAutoSections(source.autoSections)
  } else {
    // One-time upgrade from the old “本节全选”. A section that was completely
    // ticked before rules existed becomes a durable rule, so the next new
    // Homework/Review unit keeps following the user's previous intent.
    // A singleton tick stays an ordinary, one-unit subscription.
    const grouped = new Map()
    for (const unit of units) {
      const key = subscriptionSectionKey(unit)
      if (!key) continue
      const group = grouped.get(key) || { all: [], selected: [] }
      group.all.push(unit)
      if (overrides[unit.id] === true) group.selected.push(unit)
      grouped.set(key, group)
    }
    autoSections = []
    for (const [key, group] of grouped) {
      if (group.all.length < 2 || group.selected.length !== group.all.length) continue
      const sectionIds = new Set(group.all.map((unit) => String(unit.sectionId || 0) + ':' + String(unit.sectionName || '')))
      if (sectionIds.size === 1) autoSections.push(key)
    }
  }
  return { overrides, units, updatedAt: Number(source.updatedAt) > 0 ? Number(source.updatedAt) : 0, explicitOnly: true, autoSections }
}

export function cleanStudies(input) {
  const source = input && typeof input === 'object' ? input : {}
  const output = {}
  for (const [unitId, entry] of Object.entries(source).slice(0, LIMIT_UNITS)) {
    if (!entry || typeof entry !== 'object' || unitId.length > 160) continue
    const urls = Array.from(new Set((Array.isArray(entry.urls) ? entry.urls : []).map(safeUrl).filter(Boolean))).slice(0, LIMIT_FILES)
    if (urls.length === 0) continue
    output[unitId] = {
      urls,
      studiedAt: Number(entry.studiedAt) > 0 ? Math.floor(Number(entry.studiedAt)) : 0,
      courseName: short(entry.courseName, 240),
      title: short(entry.title, 240),
    }
  }
  return output
}

export function cleanLearningNotice(input) {
  if (!input || typeof input !== 'object') return null
  const count = Math.max(0, Math.floor(Number(input.count) || 0))
  if (count <= 0) return null
  return { count, at: Number(input.at) > 0 ? Math.floor(Number(input.at)) : 0 }
}

export function normalizeSubmissionFiles(files, siteUrl, assignment, course) {
  const output = []
  const seen = new Set()
  for (const raw of Array.isArray(files) ? files : []) {
    if (!raw || typeof raw !== 'object') continue
    const url = canonicalFileUrl(siteUrl, raw.fileurl)
    if (url === null) continue
    if (seen.has(url)) continue
    seen.add(url)
    const name = cleanText(raw.name) || '未命名提交文件'
    const mimetype = short(raw.mimetype, 120)
    output.push({
      id: 'submission-' + assignment.id + '-' + output.length,
      name,
      size: Number(raw.size) > 0 ? Number(raw.size) : 0,
      mimetype,
      url,
      filepath: short(raw.filepath, 300),
      sectionName: 'File submissions',
      moduleName: 'File submissions · ' + assignment.name,
      uploaderId: '',
      author: '',
      category: inferFileCategory(name, mimetype),
      moduleId: Number(assignment.id) || 0,
      modname: 'assignsubmission_file',
      source: 'submission',
      assignmentId: Number(assignment.id) || 0,
      assignmentName: assignment.name,
    })
  }
  return output
}

function isAutoUnit(unit) {
  if (unit.kind === 'assignment') return true
  if (AUTO_UNIT.test(unit.title + ' ' + unit.sectionName)) return true
  return unit.files.some((file) => file.category === 'exam' || file.category === 'homework' || ASSESSMENT_MODULES.has(file.modname))
}

/**
 * Turn a Moodle course snapshot into visible, deterministic subscription
 * units. Moodle folders stay folders; other course files stay grouped by
 * section; every submitted assignment file becomes a visible assignment
 * unit. The `auto` flag only marks a recommendation; explicit selection is
 * determined by `unitSelected`. The function is pure so it can be unit-tested.
 */
export function buildSubscriptionCatalog({ courses = [], contentsList = [], assignments = [], submissions = {}, nowSeconds = 0 } = {}) {
  const contentsByCourse = new Map()
  for (const item of Array.isArray(contentsList) ? contentsList : []) {
    if (item && item.course && Number(item.course.id) > 0) contentsByCourse.set(Number(item.course.id), item)
  }
  const assignmentsByCourse = new Map()
  for (const assignment of Array.isArray(assignments) ? assignments : []) {
    const courseId = Number(assignment && assignment.courseId)
    if (!Number.isInteger(courseId) || courseId <= 0) continue
    const list = assignmentsByCourse.get(courseId) || []
    list.push(assignment)
    assignmentsByCourse.set(courseId, list)
  }
  const units = []
  const used = new Set()
  const pushUnit = (unit) => {
    if (used.has(unit.id) || unit.files.length === 0) return
    used.add(unit.id)
    unit.auto = isAutoUnit(unit)
    units.push(unit)
  }
  for (const course of Array.isArray(courses) ? courses : []) {
    const courseId = Number(course && course.id)
    if (!Number.isInteger(courseId) || courseId <= 0) continue
    const data = contentsByCourse.get(courseId)
    const courseName = cleanText(course.fullname) || cleanText(course.shortname) || '未命名课程'
    const courseAssignments = assignmentsByCourse.get(courseId) || []
    const assignmentsById = new Map()
    const assignmentsByCmid = new Map()
    for (const assignment of courseAssignments) {
      if (Number.isInteger(Number(assignment.id)) && Number(assignment.id) > 0) assignmentsById.set(Number(assignment.id), assignment)
      if (Number.isInteger(Number(assignment.cmid)) && Number(assignment.cmid) > 0) assignmentsByCmid.set(Number(assignment.cmid), assignment)
    }
    const emittedAssignments = new Set()
    const pushAssignment = (assignment, section) => {
      const assignmentId = Number(assignment && assignment.id)
      if (!Number.isInteger(assignmentId) || emittedAssignments.has(assignmentId)) return
      // Assignment files shown to students are teaching materials attached to
      // the activity itself. The student's own submission is private work, not
      // a course handout, and must not be offered as a subscribable topic.
      const files = (Array.isArray(assignment.introAttachments) ? assignment.introAttachments : []).map((file) => ({
        url: safeUrl(file.url),
        name: file.name,
        size: file.size,
        mimetype: file.mimetype,
        category: inferFileCategory(file.name, file.mimetype),
        sectionName: section && section.name ? section.name : '作业资料',
        moduleName: assignment.name || '',
        author: cleanText(file.author || '').slice(0, 160),
        uploaderId: short(file.uploaderId, 40),
        assignmentId,
        assignmentName: assignment.name || '',
      }))
      if (files.length === 0) return
      emittedAssignments.add(assignmentId)
      pushUnit({
        id: 'assignment:' + courseId + ':' + assignmentId,
        courseId,
        courseName,
        kind: 'assignment',
        title: (assignment.name || '作业资料') + ' · 相关课件',
        sectionName: section && section.name ? section.name : '作业提交',
        sectionId: section ? Number(section.id) || 0 : 0,
        auto: true,
        files: files.map((file) => cleanUnitFile(file)).filter(Boolean),
      })
    }
    if (data && Array.isArray(data.sections)) {
      for (const section of data.sections) {
        for (const module of Array.isArray(section.modules) ? section.modules : []) {
          if (module.modname === 'assign' || module.modname === 'quiz') {
            const assignment = assignmentsByCmid.get(Number(module.id)) || assignmentsById.get(Number(module.instance))
            if (assignment) pushAssignment(assignment, section)
            continue
          }
          const files = (Array.isArray(module.files) ? module.files : []).filter((file) => file && typeof file.url === 'string' && file.url !== '')
          if (files.length === 0) continue
          const sectionName = section.name || '未命名章节'
          const folder = module.modname === 'folder'
          pushUnit({
            id: (folder ? 'folder:' : 'module:') + courseId + ':' + module.id,
            courseId,
            courseName,
            kind: folder ? 'folder' : 'module',
            title: module.name || sectionName,
            sectionName,
            sectionId: Number(section.id) || 0,
            auto: false,
            files: files.map((file) => cleanUnitFile({
              ...file,
              sectionName: file.sectionName || sectionName,
              moduleName: file.moduleName || module.name || '',
            })).filter(Boolean),
          })
        }
      }
    }
    // Any attachment that could not be placed through a section's module still
    // belongs to its course and is listed after that course in Moodle order.
    for (const assignment of courseAssignments) pushAssignment(assignment, null)
  }
  return { overrides: {}, units, updatedAt: Number(nowSeconds) || 0, explicitOnly: true }
}

export function unitSelected(unit, overrides, autoSections = []) {
  if (!unit) return false
  // Subscriptions are explicit: a recommended/auto-flagged unit is never
  // downloaded until the student ticks it in the subscription center.
  if (overrides && typeof overrides[unit.id] === 'boolean') return overrides[unit.id] === true
  return Array.isArray(autoSections) && autoSections.includes(subscriptionSectionKey(unit))
}

/**
 * Enable/disable the durable rule anchored at one existing unit.
 * Enabling subscribes the whole section as it exists now (including any unit
 * previously opted out). Disabling only removes the future-enrolment rule:
 * current selections and downloaded files are untouched.
 */
export function applySectionAutoRule(subscriptionsInput, unitId, selected, nowSeconds = 0) {
  const current = cleanSubscriptions(subscriptionsInput)
  const anchor = current.units.find((unit) => unit.id === unitId)
  if (!anchor) return null
  const sectionKey = subscriptionSectionKey(anchor)
  const members = current.units.filter((unit) => subscriptionSectionKey(unit) === sectionKey)
  if (!sectionKey || members.length === 0) return null
  const autoSections = selected
    ? Array.from(new Set([...current.autoSections, sectionKey]))
    : current.autoSections.filter((key) => key !== sectionKey)
  const overrides = { ...current.overrides }
  const clearedUrls = []
  if (selected) {
    for (const unit of members) {
      overrides[unit.id] = true
      for (const file of unit.files) clearedUrls.push(file.url)
    }
  }
  return {
    subscriptions: cleanSubscriptions({ ...current, autoSections, overrides, updatedAt: nowSeconds }),
    clearedUrls: Array.from(new Set(clearedUrls)),
    sectionKey,
  }
}

export function mergeSubscriptionCatalog(previousInput, builtUnits, nowSeconds = 0) {
  const previous = cleanSubscriptions(previousInput)
  const autoSections = new Set(previous.autoSections)
  const units = Array.isArray(builtUnits) ? builtUnits : []
  const overrides = {}
  for (const unit of units) {
    if (!unit || typeof unit.id !== 'string') continue
    let selected = typeof previous.overrides[unit.id] === 'boolean' ? previous.overrides[unit.id] : undefined
    // Before v0.6 non-folder files were grouped into one synthetic section
    // unit. Carry a tick on that old level over to each original Moodle module
    // in the section so existing subscriptions are not silently lost.
    if (selected === undefined && unit.kind === 'module' && unit.sectionId) {
      const oldKey = 'section:' + unit.courseId + ':' + unit.sectionId
      if (previous.overrides[oldKey] === true) selected = true
    }
    // A durable section rule applies to every newly discovered unit in that
    // course section. An explicit false on an existing unit is retained below,
    // so opting one particular group out does not get undone by the next sync.
    if (selected === undefined && autoSections.has(subscriptionSectionKey(unit))) selected = true
    if (selected !== undefined) overrides[unit.id] = selected
  }
  // A narrower semester scope only changes what is currently listed. Keep the
  // previous decisions so switching back to a wider scope restores them and
  // older-term subscriptions are never silently lost during a sync.
  for (const [key, value] of Object.entries(previous.overrides)) {
    if (overrides[key] === undefined) overrides[key] = value
  }
  // Keep the explicitOnly marker in every persisted catalog. Without it the
  // next cleanSubscriptions() treats the file as legacy and drops all ticks.
  return cleanSubscriptions({ explicitOnly: true, autoSections: Array.from(autoSections), overrides, units, updatedAt: nowSeconds })
}

/**
 * Refresh the catalog only for the courses that were actually analysed. Units
 * from other semester scopes stay cached (and keep their explicit choices), so
 * switching scope later never has to wipe or re-ask for subscriptions.
 */
export function mergeScopedSubscriptionCatalog(previousInput, builtUnits, scopedCourseIds, nowSeconds = 0) {
  const previous = cleanSubscriptions(previousInput)
  const refreshed = new Set((Array.isArray(scopedCourseIds) ? scopedCourseIds : [])
    .map((id) => Number(id))
    .filter((id) => Number.isFinite(id) && id > 0))
  const retained = previous.units.filter((unit) => !refreshed.has(Number(unit.courseId)))
  return mergeSubscriptionCatalog(previous, retained.concat(Array.isArray(builtUnits) ? builtUnits : []), nowSeconds)
}

export function publicSubscriptions(subscriptions) {
  const data = cleanSubscriptions(subscriptions)
  return {
    updatedAt: data.updatedAt,
    autoSections: data.autoSections,
    units: data.units.map((unit) => ({
      ...unit,
      autoSectionKey: subscriptionSectionKey(unit),
      autoSubscribed: data.autoSections.includes(subscriptionSectionKey(unit)),
      selected: unitSelected(unit, data.overrides, data.autoSections),
    })),
  }
}

/**
 * Restrict a full cached subscription catalog to the courses in the selected
 * semester scope. Decisions and files for other semesters stay in the saved
 * catalog, so switching back to a wider scope restores them without a loss.
 */
export function scopeSubscriptionsToCourses(subscriptions, courses) {
  const data = cleanSubscriptions(subscriptions)
  const ids = new Set((Array.isArray(courses) ? courses : [])
    .map((course) => Number(course && course.id))
    .filter((id) => Number.isFinite(id) && id > 0))
  return {
    ...data,
    units: data.units.filter((unit) => ids.has(Number(unit.courseId))),
  }
}

export function subscriptionSummary(state, nowSeconds, courseNameById = new Map()) {
  const subscriptions = cleanSubscriptions(state.subscriptions)
  const studies = cleanStudies(state.studies)
  const downloads = Array.isArray(state.downloads) ? state.downloads : []
  const downloadedUrls = new Set(downloads.map((download) => download.url).filter(Boolean))
  const studiedUrls = new Set()
  for (const entry of Object.values(studies)) for (const url of entry.urls) studiedUrls.add(url)
  const groups = []
  for (const unit of subscriptions.units) {
    if (!unitSelected(unit, subscriptions.overrides, subscriptions.autoSections)) continue
    const downloaded = unit.files.filter((file) => downloadedUrls.has(file.url))
    const studied = new Set(studies[unit.id]?.urls || [])
    const pending = downloaded.filter((file) => !studied.has(file.url))
    const availableCount = downloaded.length
    const pendingCount = pending.length
    let group = groups.find((item) => item.courseId === unit.courseId)
    if (!group) {
      group = { courseId: unit.courseId, courseName: unit.courseName || courseNameById.get(unit.courseId) || '未命名课程', units: [] }
      groups.push(group)
    }
    group.units.push({
      id: unit.id,
      courseId: unit.courseId,
      courseName: unit.courseName,
      kind: unit.kind,
      title: unit.title,
      sectionName: unit.sectionName,
      sectionId: unit.sectionId,
      auto: unit.auto,
      fileCount: unit.files.length,
      availableCount,
      pendingCount,
      studiedCount: availableCount - pendingCount,
      status: availableCount === 0 ? 'awaiting-download' : (pendingCount > 0 ? 'ready' : 'done'),
      lastStudiedAt: studies[unit.id]?.studiedAt || 0,
    })
  }
  const selectedUrls = new Set()
  for (const unit of subscriptions.units) {
    if (!unitSelected(unit, subscriptions.overrides, subscriptions.autoSections)) continue
    for (const file of unit.files) selectedUrls.add(file.url)
  }
  const selectedDownloads = downloads.filter((download) => selectedUrls.has(download.url))
  const totalDownloads = selectedDownloads.length
  const studiedDownloads = selectedDownloads.filter((download) => studiedUrls.has(download.url)).length
  const unstudiedDownloads = totalDownloads - studiedDownloads
  const notice = cleanLearningNotice(state.learningNotice)
  return {
    updatedAt: subscriptions.updatedAt,
    groups,
    summary: {
      totalDownloads,
      studiedDownloads,
      unstudiedDownloads,
      subscribedUnits: subscriptions.units.filter((unit) => unitSelected(unit, subscriptions.overrides, subscriptions.autoSections)).length,
      pendingUnits: groups.reduce((sum, group) => sum + group.units.filter((unit) => unit.pendingCount > 0).length, 0),
      newSubscribedFiles: notice ? notice.count : 0,
      noticeAt: notice ? notice.at : 0,
      now: nowSeconds,
    },
  }
}
