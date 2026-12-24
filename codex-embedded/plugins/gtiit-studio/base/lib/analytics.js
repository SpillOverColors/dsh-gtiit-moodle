import { createHash } from 'node:crypto'
import { cleanText } from './core.js'

function feedbackText(value, limit = 6000) {
  return String(value || '')
    .replace(/<\s*br\s*\/?\s*>/gi, '\n')
    .replace(/<\s*\/\s*(p|div|li|tr)\s*>/gi, '\n')
    .replace(/<[^>]*>/g, ' ')
    .replace(/&nbsp;/gi, ' ').replace(/&amp;/gi, '&').replace(/&lt;/gi, '<').replace(/&gt;/gi, '>')
    .replace(/[ \t]+/g, ' ').replace(/\s*\n\s*/g, '\n').trim().slice(0, limit)
}

/**
 * Moodle returns assessor comments and annotated PDFs in several shapes across
 * versions and feedback plugins. Walk the response once, keeping only files
 * from feedback/grading areas and editor text from grading/feedback plugins.
 * Submission files and the student's online-text answers are handled separately.
 */
function collectSubmissionEvidence(raw) {
  const comments = []
  const online = []
  const feedbackFiles = []
  const seenComments = new Set()
  const seenOnline = new Set()
  const seenFiles = new Set()
  const seenNodes = new WeakSet()
  const pushText = (list, seen, value) => {
    const text = feedbackText(value)
    if (text !== '' && !seen.has(text)) { seen.add(text); list.push(text) }
  }
  const walk = (node, path, depth) => {
    if (!node || typeof node !== 'object' || depth > 14 || seenNodes.has(node)) return
    seenNodes.add(node)
    if (typeof node.fileurl === 'string' && node.fileurl !== '' && typeof node.filename === 'string') {
      const lower = path.toLowerCase()
      const area = String(node.area || node.filearea || (Array.isArray(node.files) ? '' : '')).toLowerCase()
      if (/feedback|grading|annotat|editpdf|correction/.test(lower + ' ' + area)) {
        const key = node.fileurl
        if (!seenFiles.has(key)) {
          seenFiles.add(key)
          feedbackFiles.push({
            name: feedbackText(node.filename, 240),
            fileurl: node.fileurl,
            filepath: feedbackText(node.filepath || '', 300),
            size: Number(node.filesize) > 0 ? Number(node.filesize) : 0,
            mimetype: feedbackText(node.mimetype || '', 120),
            area: area || 'feedback_files',
          })
        }
      }
    }
    // mod_assign_get_submission_status returns editor content as an array of
    // `editorfields` for both online text submissions and feedback comments.
    // Older Moodle versions used a single `editor` object. Inspect both shapes.
    const editors = []
    if (node.editor && typeof node.editor === 'object' && typeof node.editor.text === 'string') editors.push(node.editor.text)
    for (const field of Array.isArray(node.editorfields) ? node.editorfields : []) {
      if (field && typeof field === 'object' && typeof field.text === 'string') editors.push(field.text)
    }
    for (const editorText of editors) {
      if (/feedback|grading|annotat|editpdf|comments/.test(path.toLowerCase())) pushText(comments, seenComments, editorText)
      else if (/submission|onlinetext|assignsubmission/.test(path.toLowerCase())) pushText(online, seenOnline, editorText)
    }
    for (const [key, value] of Object.entries(node)) {
      if (value && typeof value === 'object') walk(value, path + '.' + key, depth + 1)
    }
  }
  walk(raw, '', 0)
  return { comments, online, feedbackFiles }
}

function numberOrNull(value) {
  if (value === null || value === undefined || value === '') return null
  const number = Number(value)
  return Number.isFinite(number) ? number : null
}

function percentOrNull(value) {
  if (typeof value !== 'string') return numberOrNull(value)
  const match = /(-?\d+(?:\.\d+)?)/.exec(value.replace(/,/g, ''))
  if (!match) return null
  const number = Number(match[1])
  return Number.isFinite(number) ? number : null
}

function round(value, digits = 1) {
  const factor = 10 ** digits
  return Math.round(value * factor) / factor
}

export function normalizeGradeReport(courseId, raw, userId) {
  const reports = raw && Array.isArray(raw.usergrades) ? raw.usergrades : []
  const report = reports.find((item) => Number(item.userid) === Number(userId)) || reports[0] || null
  const source = report && Array.isArray(report.gradeitems) ? report.gradeitems : []
  const items = []
  for (const item of source) {
    if (!item || typeof item !== 'object') continue
    const type = cleanText(item.itemtype || '').toLowerCase()
    const name = cleanText(item.itemname || item.name) || '未命名评分项'
    if (type === 'course' || type === 'category' || /^course\s+total$/i.test(name)) continue
    const rawGrade = numberOrNull(item.graderaw ?? item.grade)
    const max = numberOrNull(item.grademax)
    const min = numberOrNull(item.grademin)
    const hidden = item.gradehidden === true || item.gradehidden === 1 || item.gradehidden === '1'
    let percentage = null
    if (!hidden && rawGrade !== null) {
      const explicit = percentOrNull(item.percentageformatted ?? item.percentage)
      if (explicit !== null) percentage = explicit
      else if (max !== null && max > 0) percentage = ((rawGrade - (min || 0)) / (max - (min || 0))) * 100
    }
    if (percentage !== null) percentage = Math.max(0, Math.min(1000, percentage))
    const module = cleanText(item.itemmodule || '').toLowerCase()
    items.push({
      id: String(item.id ?? (module + '-' + (item.iteminstance ?? name))),
      name,
      module,
      type,
      instance: numberOrNull(item.iteminstance),
      raw: hidden ? null : rawGrade,
      max,
      min: min === null ? 0 : min,
      formatted: hidden ? '' : cleanText(item.gradeformatted || item.grade || ''),
      percentage: hidden ? null : percentage,
      feedback: cleanText(item.feedback || ''),
      hidden,
      date: Number(item.gradedatesubmitted || item.gradedatemodified) || 0,
    })
  }
  return {
    courseId: Number(courseId),
    courseGrade: report ? cleanText(report.usergrade || '') : '',
    items,
  }
}

export function normalizeAssignments(raw) {
  const list = []
  for (const course of raw && Array.isArray(raw.courses) ? raw.courses : []) {
    for (const item of Array.isArray(course.assignments) ? course.assignments : []) {
      const id = Number(item.id)
      if (!Number.isFinite(id) || id <= 0) continue
      const attachments = []
      const seen = new Set()
      for (const file of [...(Array.isArray(item.introattachments) ? item.introattachments : []), ...(Array.isArray(item.introfiles) ? item.introfiles : [])]) {
        if (!file || typeof file.fileurl !== 'string' || file.fileurl === '' || seen.has(file.fileurl)) continue
        seen.add(file.fileurl)
        attachments.push({
          name: cleanText(file.filename || file.name || '') || '未命名附件',
          url: file.fileurl,
          size: Number(file.filesize) > 0 ? Number(file.filesize) : 0,
          remoteModified: Number(file.timemodified || 0) > 0 ? Math.floor(Number(file.timemodified)) : 0,
          mimetype: cleanText(file.mimetype || '').slice(0, 120),
          filepath: cleanText(file.filepath || ''),
          // Moodle includes the file owner in assignment intro attachments.
          // Keep it in the same shape as course-content files.
          author: cleanText(file.author || '').slice(0, 160),
          uploaderId: String(Number(file.userid) > 0 ? Number(file.userid) : (cleanText(file.uploaderId || '') || '')),
        })
      }
      list.push({
        id,
        cmid: Number(item.cmid) || 0,
        courseId: Number(item.course || course.id),
        name: cleanText(item.name) || '未命名作业',
        intro: cleanText(item.intro || '').slice(0, 300),
        // The short intro is only for list previews. The mistake workspace and
        // its PDF need the complete question text Moodle included, otherwise a
        // long web-assignment prompt would be cut off before the task starts.
        introFull: feedbackText(item.intro || '', 20000),
        dueDate: Number(item.duedate) || 0,
        cutoffDate: Number(item.cutoffdate) || 0,
        maxGrade: numberOrNull(item.grade),
        introAttachments: attachments,
      })
    }
  }
  return list
}

export function normalizeQuizzes(courseId, raw) {
  const source = raw && Array.isArray(raw.quizzes) ? raw.quizzes : []
  return source.filter((item) => item && Number(item.id) > 0).map((item) => {
    const attachments = []
    const seen = new Set()
    for (const file of [...(Array.isArray(item.introattachments) ? item.introattachments : []), ...(Array.isArray(item.introfiles) ? item.introfiles : [])]) {
      if (!file || typeof file.fileurl !== 'string' || file.fileurl === '' || seen.has(file.fileurl)) continue
      seen.add(file.fileurl)
      attachments.push({
        name: cleanText(file.filename || file.name || '') || '未命名附件',
        url: file.fileurl,
        fileurl: file.fileurl,
        size: Number(file.filesize) > 0 ? Number(file.filesize) : 0,
        remoteModified: Number(file.timemodified || 0) > 0 ? Math.floor(Number(file.timemodified)) : 0,
        mimetype: cleanText(file.mimetype || '').slice(0, 120),
        filepath: cleanText(file.filepath || ''),
        author: cleanText(file.author || '').slice(0, 160),
      })
    }
    return {
      id: Number(item.id),
      cmid: Number(item.cmid) || 0,
      courseId: Number(item.course || courseId),
      name: cleanText(item.name) || '未命名测验',
      timeOpen: Number(item.timeopen) || 0,
      timeClose: Number(item.timeclose) || 0,
      maxGrade: numberOrNull(item.grade),
      // Keep the complete prompt for the mistake workspace and printable
      // Review. `intro` alone may still contain HTML, so normalize it here.
      intro: cleanText(item.intro || '').slice(0, 300),
      introFull: feedbackText(item.intro || '', 20000),
      introAttachments: attachments,
    }
  })
}

export function normalizeSubmissionStatus(raw) {
  if (!raw || typeof raw !== 'object') return { state: 'unknown', grade: null, submittedAt: 0, files: [], feedback: '', feedbackFiles: [], onlineText: '' }
  const attempt = raw.lastattempt || {}
  const submission = attempt.submission || {}
  const grading = attempt.grading || raw.grading || {}
  const evidence = collectSubmissionEvidence(raw)
  const grade = numberOrNull(grading.grade)
  const submittedStatus = String(submission.status || '').toLowerCase()
  const graded = grading.status === 'graded' || (grade !== null && String(submission.status || '').toLowerCase() === 'submitted')
  const files = []
  const seen = new Set()
  for (const plugin of Array.isArray(submission.plugins) ? submission.plugins : []) {
    for (const area of Array.isArray(plugin && plugin.fileareas) ? plugin.fileareas : []) {
      for (const item of Array.isArray(area && area.files) ? area.files : []) {
        if (!item || typeof item.fileurl !== 'string' || item.fileurl === '') continue
        const fileurl = item.fileurl
        if (seen.has(fileurl)) continue
        seen.add(fileurl)
        files.push({
          name: cleanText(item.filename) || '未命名提交文件',
          fileurl,
          filepath: cleanText(item.filepath || ''),
          size: Number(item.filesize) > 0 ? Number(item.filesize) : 0,
          mimetype: cleanText(item.mimetype || '').slice(0, 120),
        })
      }
    }
  }
  return {
    state: graded ? 'graded' : (submittedStatus || 'unknown'),
    grade,
    maxGrade: numberOrNull(grading.grademax ?? grading.max),
    submittedAt: Number(submission.timemodified || submission.timecreated) || 0,
    feedback: feedbackText(grading.feedback || grading.feedbackcomment || '') || evidence.comments.join('\n'),
    feedbackFiles: evidence.feedbackFiles,
    onlineText: evidence.online.slice(0, 3).join('\n---\n').slice(0, 4000),
    files,
  }
}

function gradeEvidence(item) {
  if (item.formatted) return item.formatted
  if (item.raw !== null && item.max !== null) return item.raw + ' / ' + item.max
  return ''
}

function averageOf(items) {
  if (items.length === 0) return null
  return round(items.reduce((sum, item) => sum + item.percentage, 0) / items.length, 1)
}

/**
 * Turn already-fetched Moodle grade and submission data into a transparent
 * study report. It never diagnoses a learning disability: every "gap" names
 * the concrete grade/submission evidence that triggered it.
 */
export function analyzeLearning({ courses = [], grades = [], assignments = [], submissions = {}, quizzes = [], moodleBase = '', nowSeconds = Math.floor(Date.now() / 1000), diagnostics = {}, sections = [] } = {}) {
  const base = String(moodleBase || '').replace(/\/+$/, '')
  const link = (path, params) => {
    if (!base) return ''
    const query = Object.entries(params || {}).map(([key, value]) => encodeURIComponent(key) + '=' + encodeURIComponent(String(value))).join('&')
    return base + '/' + path + (query ? '?' + query : '')
  }
  const courseList = (Array.isArray(courses) ? courses : []).filter((course) => course && Number(course.id) > 0)
  const courseById = new Map(courseList.map((course) => [Number(course.id), course]))
  const gradeByCourse = new Map()
  for (const report of Array.isArray(grades) ? grades : []) {
    if (!report || !Array.isArray(report.items)) continue
    const array = gradeByCourse.get(report.courseId) || []
    array.push(...report.items)
    gradeByCourse.set(report.courseId, array)
  }
  const submissionMap = submissions && typeof submissions === 'object' ? submissions : {}
  const assignmentsByCourse = new Map()
  for (const assignment of Array.isArray(assignments) ? assignments : []) {
    const list = assignmentsByCourse.get(Number(assignment.courseId)) || []
    list.push(assignment)
    assignmentsByCourse.set(Number(assignment.courseId), list)
  }
  const quizzesByCourse = new Map()
  for (const quiz of Array.isArray(quizzes) ? quizzes : []) {
    const list = quizzesByCourse.get(Number(quiz.courseId)) || []
    list.push(quiz)
    quizzesByCourse.set(Number(quiz.courseId), list)
  }

  const reports = []
  let gradedTotal = 0
  let pendingTotal = 0
  let missingTotal = 0
  let lowTotal = 0
  for (const course of courseList) {
    const id = Number(course.id)
    const assignmentRows = assignmentsByCourse.get(id) || []
    const quizRows = quizzesByCourse.get(id) || []
    const assignmentByCmid = new Map(assignmentRows.filter((item) => Number(item.cmid) > 0).map((item) => [Number(item.cmid), item]))
    const quizByCmid = new Map(quizRows.filter((item) => Number(item.cmid) > 0).map((item) => [Number(item.cmid), item]))
    const courseUrl = link('course/view.php', { id })
    const gradeUrl = link('grade/report/user/index.php', { id })
    const items = (gradeByCourse.get(id) || []).map((item) => {
      let url = ''
      if (item.module === 'assign' && item.instance !== null) {
        const assignment = assignmentRows.find((row) => Number(row.id) === Number(item.instance))
        if (assignment && assignment.cmid) url = link('mod/assign/view.php', { id: assignment.cmid })
      } else if (item.module === 'quiz' && item.instance !== null) {
        const quiz = quizRows.find((row) => Number(row.id) === Number(item.instance))
        if (quiz && quiz.cmid) url = link('mod/quiz/view.php', { id: quiz.cmid })
      }
      return { ...item, url: url || gradeUrl }
    })
    const itemByAssignment = new Map()
    for (const item of items) {
      if (item.module === 'assign' && item.instance !== null) itemByAssignment.set(Number(item.instance), item)
    }
    const courseAssignments = []
    for (const assignment of assignmentRows) {
      const submission = submissionMap[String(assignment.id)] || submissionMap[assignment.id] || { state: 'unknown' }
      const due = assignment.dueDate || assignment.cutoffDate || 0
      const past = due > 0 && due < Number(nowSeconds)
      let state = submission.state || 'unknown'
      if (state !== 'graded' && state !== 'submitted' && state !== 'draft' && state !== 'new') state = 'unknown'
      const linkedItem = itemByAssignment.get(Number(assignment.id))
      const assignmentUrl = assignment.cmid ? link('mod/assign/view.php', { id: assignment.cmid }) : courseUrl
      // Only turn an explicit "not submitted" state into an overdue finding.
      // Some Moodle sites omit submission data for assignments that are not
      // gradable by this user; treating an unknown answer as proof of a missed
      // assignment would create false alarms about a student's record.
      if (past && state === 'new') {
        courseAssignments.push({
          id: assignment.id,
          name: assignment.name,
          dueDate: due,
          state: 'missing',
          submittedAt: submission.submittedAt || 0,
          grade: submission.grade,
          feedback: submission.feedback || '',
          feedbackFiles: submission.feedbackFiles || [],
          onlineText: submission.onlineText || '',
          introFull: assignment.introFull || assignment.intro || '',
          introAttachments: assignment.introAttachments || [],
          url: assignmentUrl,
        })
      } else {
        courseAssignments.push({
          id: assignment.id,
          name: assignment.name,
          dueDate: due,
          state,
          submittedAt: submission.submittedAt || 0,
          grade: submission.grade,
          itemId: linkedItem ? linkedItem.id : '',
          feedback: submission.feedback || '',
          feedbackFiles: submission.feedbackFiles || [],
          onlineText: submission.onlineText || '',
          introFull: assignment.introFull || assignment.intro || '',
          introAttachments: assignment.introAttachments || [],
          url: assignmentUrl,
        })
      }
    }
    const gaps = []
    let gradedCount = 0
    let pendingCount = 0
    for (const item of items) {
      if (item.percentage !== null) {
        gradedCount += 1
        gradedTotal += 1
        if (item.percentage < 60) {
          lowTotal += 1
          gaps.push({
            severity: 'high',
            kind: 'low-grade',
            title: '得分率偏低：' + item.name,
            detail: '已公布成绩 ' + (gradeEvidence(item) || item.percentage.toFixed(1) + '%') + '，得分率 ' + round(item.percentage) + '%。建议先复习这一项，再向任课教师核对失分点。',
            evidence: { itemId: item.id, percentage: round(item.percentage), raw: item.raw, max: item.max },
            url: item.url,
          })
        } else if (item.percentage < 75) {
          gaps.push({
            severity: 'medium',
            kind: 'needs-work',
            title: '需要巩固：' + item.name,
            detail: '得分率 ' + round(item.percentage) + '%，距离 75% 的巩固线还差 ' + round(75 - item.percentage) + ' 个百分点。',
            evidence: { itemId: item.id, percentage: round(item.percentage), raw: item.raw, max: item.max },
            url: item.url,
          })
        }
      } else {
        pendingCount += 1
        pendingTotal += 1
      }
    }
    for (const assignment of courseAssignments) {
      if (assignment.state === 'missing' || assignment.state === 'draft') {
        missingTotal += 1
        gaps.push({
          severity: 'high',
          kind: assignment.state === 'draft' ? 'draft-overdue' : 'missing-assignment',
          title: (assignment.state === 'draft' ? '草稿尚未正式提交：' : '逾期未提交：') + assignment.name,
          detail: assignment.state === 'draft' ? '截止时间已过，Moodle 仍显示草稿。请尽快联系任课教师确认是否还能提交。' : '截止时间已过，Moodle 未显示已提交记录。请核对课程页面，必要时联系任课教师。',
          evidence: { assignmentId: assignment.id, dueDate: assignment.dueDate, state: assignment.state },
          url: assignment.url,
        })
      }
    }
    gaps.sort((left, right) => (left.severity === right.severity ? 0 : left.severity === 'high' ? -1 : 1))
    const scored = items.filter((item) => item.percentage !== null)
    const strongest = scored.slice().sort((a, b) => b.percentage - a.percentage).slice(0, 2).map((item) => ({
      name: item.name,
      percentage: round(item.percentage),
      url: item.url,
      courseId: id,
    }))
    const dueDates = courseAssignments.map((item) => item.dueDate).filter((value) => value > Number(nowSeconds))
    const quizDates = (quizzesByCourse.get(id) || []).map((quiz) => quiz.timeClose).filter((value) => value > Number(nowSeconds))
    const nextDeadline = (dueDates.length + quizDates.length) > 0 ? Math.min(...dueDates, ...quizDates) : 0
    const mistakes = []
    for (const item of items.filter((entry) => entry.percentage !== null)) {
      const related = item.module === 'assign' && item.instance !== null
        ? courseAssignments.find((entry) => Number(entry.id) === Number(item.instance))
        : null
      const relatedQuiz = item.module === 'quiz' && item.instance !== null
        ? quizRows.find((entry) => Number(entry.id) === Number(item.instance))
        : null
      const comment = (related && related.feedback) || item.feedback || ''
      const annotated = related && Array.isArray(related.feedbackFiles) ? related.feedbackFiles : []
      if (item.percentage >= 100 && comment === '' && annotated.length === 0) continue
      mistakes.push({
        courseId: id,
        courseName: course.fullname || course.shortname || '课程 ' + id,
        itemId: item.id,
        name: item.name,
        module: item.module,
        moduleInstance: item.instance === null || item.instance === undefined ? 0 : Number(item.instance) || 0,
        percentage: round(item.percentage),
        formatted: item.formatted || gradeEvidence(item),
        feedback: comment,
        feedbackFiles: annotated,
        onlineText: related && related.onlineText ? related.onlineText : '',
        introFull: (related && related.introFull) || (relatedQuiz && relatedQuiz.introFull) || '',
        introAttachments: (related && related.introAttachments) || (relatedQuiz && relatedQuiz.introAttachments) || [],
        url: item.url,
        assignmentId: related ? related.id : 0,
      })
    }
    // A written assignment can carry feedback comments even when its grade is
    // not exposed in the gradebook. Keep those items as well.
    for (const assignment of courseAssignments) {
      if (!assignment.feedback && !(assignment.feedbackFiles || []).length) continue
      if (mistakes.some((entry) => Number(entry.assignmentId) === Number(assignment.id))) continue
      mistakes.push({
        courseId: id,
        courseName: course.fullname || course.shortname || '课程 ' + id,
        itemId: assignment.itemId || '',
        name: assignment.name,
        module: 'assign',
        moduleInstance: Number(assignment.id) || 0,
        percentage: null,
        formatted: '',
        feedback: assignment.feedback || '',
        feedbackFiles: assignment.feedbackFiles || [],
        onlineText: assignment.onlineText || '',
        introFull: assignment.introFull || '',
        introAttachments: assignment.introAttachments || [],
        url: assignment.url,
        assignmentId: assignment.id,
      })
    }
    // Attach the Moodle section (chapter) when it can be established from the
    // course modules. Never invent a chapter for a grade whose origin is unknown.
    for (const mistake of mistakes) {
      const wanted = String(mistake.name || '').trim().toLowerCase()
      const instance = Number(mistake.moduleInstance) || 0
      const candidates = (Array.isArray(sections) ? sections : []).filter((entry) => Number(entry.courseId) === id)
      const match = candidates.find((entry) =>
        (instance > 0 && Number(entry.moduleInstance) === instance) ||
        (wanted && String(entry.moduleName || '').trim().toLowerCase() === wanted))
      // Gradebook items can name a teaching block differently from its
      // Moodle activity. If neither the instance id nor the exact activity
      // name proves the origin, leave it unclassified instead of guessing.
      mistake.chapter = cleanText(match && match.sectionName) || '未标注章节'
      // Stable, URL-safe selection key used by the mistake workspace. It is
      // derived only from Moodle identifiers and never from private data.
      const identity = [id, mistake.module || '', mistake.moduleInstance || 0, mistake.itemId || '', mistake.name || ''].join('|')
      mistake.studyKey = String(id) + ':' + createHash('sha1').update(identity).digest('hex').slice(0, 20)
    }
    reports.push({
      id,
      name: course.fullname || course.shortname || '课程 ' + id,
      termLabel: course.termLabel || '',
      url: courseUrl,
      average: averageOf(scored),
      gradedCount,
      pendingCount,
      missingCount: courseAssignments.filter((item) => item.state === 'missing' || item.state === 'draft').length,
      items,
      assignments: courseAssignments,
      strengths: strongest,
      gaps,
      nextDeadline,
      mistakes,
      deadlines: quizRows.map((quiz) => ({
        id: 'quiz-' + quiz.id,
        name: quiz.name,
        courseId: id,
        cmid: quiz.cmid,
        timeClose: quiz.timeClose,
        timeOpen: quiz.timeOpen,
        url: quiz.cmid ? link('mod/quiz/view.php', { id: quiz.cmid }) : courseUrl,
      })),
    })
  }
  reports.sort((left, right) => {
    const leftRisk = left.gaps.length > 0 ? 1 : 0
    const rightRisk = right.gaps.length > 0 ? 1 : 0
    if (leftRisk !== rightRisk) return rightRisk - leftRisk
    return String(left.termLabel).localeCompare(String(right.termLabel)) || left.name.localeCompare(right.name)
  })
  const allScored = reports.flatMap((report) => report.items).filter((item) => item.percentage !== null)
  const average = averageOf(allScored)
  const highCount = reports.reduce((sum, report) => sum + report.gaps.filter((gap) => gap.severity === 'high').length, 0)
  const mediumCount = reports.reduce((sum, report) => sum + report.gaps.filter((gap) => gap.severity === 'medium').length, 0)
  let dataNote = ''
  if (allScored.length === 0) {
    dataNote = 'Moodle 目前没有返回可用的数字成绩。可能尚未公布成绩，或学校未向此账号开放成绩查询接口；可先查看下方的提交状态和待办。'
  } else {
    dataNote = '得分率 =（成绩 − 最低分）/（最高分 − 最低分）。总览为已公布项目的等权平均，不等同于学校官方 GPA。'
  }
  return {
    generatedAt: Number(nowSeconds),
    termLabel: '',
    summary: {
      average,
      gradedCount: gradedTotal,
      pendingCount: pendingTotal,
      missingCount: missingTotal,
      lowCount: lowTotal,
      highCount,
      mediumCount,
      coursesWithData: reports.filter((report) => report.items.length > 0 || report.assignments.length > 0).length,
    },
    strengths: allScored.slice().sort((a, b) => b.percentage - a.percentage).slice(0, 3).map((item) => ({ name: item.name, percentage: round(item.percentage), url: item.url })),
    courses: reports,
    mistakes: reports.flatMap((report) => report.mistakes),
    dataNote,
    diagnostics: diagnostics || {},
  }
}
