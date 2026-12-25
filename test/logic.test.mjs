import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'

import {
  canonicalFileUrl,
  endpoint,
  inferFileCategory,
  normalizeSiteUrl,
  sanitizeFileName,
  sanitizeSegment,
  stripTags,
} from '../lib/core.js'
import {
  DEFAULT_PREFERENCES,
  SEMESTER_SCOPE_OPTIONS,
  downloadSegments,
  fileFormat,
  formatLabel,
  normalizePreferences,
} from '../lib/preferences.js'
import { currentTerm, enrichCourses, filterCoursesBySemesterScope, filterCurrentTerm, termForCourse } from '../lib/terms.js'
import {
  collectSchedule,
  isActiveCourse,
  mergeScheduleEvents,
  parseDatesIn,
  parseTimeOfDay,
  shanghaiDateStamp,
} from '../lib/schedule.js'
import {
  analyzeLearning,
  normalizeAssignments,
  normalizeGradeReport,
  normalizeSubmissionStatus,
} from '../lib/analytics.js'
import { serializeWsParams } from '../lib/moodle.js'
import { CLIENT_REQUEST_HEADER, assertSameOrigin } from '../lib/http.js'
import {
  buildDownloadedFolderIntent,
  buildMistakeLearningIntent,
  buildNativeLectureIntent,
  buildSelectedMaterialsIntent,
  buildVibeLearningIntent,
} from '../lib/learning.js'
import {
  applySectionAutoRule,
  buildSubscriptionCatalog,
  cleanSubscriptions,
  mergeScopedSubscriptionCatalog,
  mergeSubscriptionCatalog,
  normalizeSubmissionFiles,
  publicSubscriptions,
  scopeSubscriptionsToCourses,
  subscriptionSectionKey,
  subscriptionSummary,
  unitSelected,
} from '../lib/subscriptions.js'

test('GTIIT URL helpers preserve /moodle and reject unsafe URLs', () => {
  assert.equal(normalizeSiteUrl('https://moodle.gtiit.edu.cn/moodle/'), 'https://moodle.gtiit.edu.cn/moodle')
  assert.equal(endpoint('https://moodle.gtiit.edu.cn/moodle', '/webservice/rest/server.php'), 'https://moodle.gtiit.edu.cn/moodle/webservice/rest/server.php')
  assert.throws(() => normalizeSiteUrl('ftp://moodle.gtiit.edu.cn/moodle'))
  assert.throws(() => normalizeSiteUrl('https://user:pass@moodle.gtiit.edu.cn/moodle'))
  assert.throws(() => normalizeSiteUrl('https://moodle.gtiit.edu.cn/moodle?x=1'))

  assert.equal(
    canonicalFileUrl('https://moodle.gtiit.edu.cn/moodle', '/moodle/webservice/pluginfile.php/12/mod_folder/content/0/a.pdf?token=secret'),
    'https://moodle.gtiit.edu.cn/moodle/webservice/pluginfile.php/12/mod_folder/content/0/a.pdf',
  )
  assert.equal(canonicalFileUrl('https://moodle.gtiit.edu.cn/moodle', 'https://evil.example/moodle/pluginfile.php/1/a.pdf'), null)
  assert.equal(canonicalFileUrl('https://moodle.gtiit.edu.cn/moodle', '/moodle/course/view.php?id=1'), null)
})

test('text, filenames, and categories are sanitized for Windows', () => {
  assert.equal(stripTags('<p>A &amp; B&nbsp; <strong>now</strong></p>'), 'A & B now')
  assert.equal(inferFileCategory('Final_Exam_2025.pdf'), 'exam')
  assert.equal(inferFileCategory('Lab 3 Manual.docx'), 'lab')
  assert.equal(inferFileCategory('Homework 1.pdf'), 'homework')
  assert.equal(inferFileCategory('Lecture slides.pptx'), 'lecture')
  assert.equal(inferFileCategory('random.pdf'), 'material')
  assert.equal(inferFileCategory('photo.png', 'image/png'), 'other')
  assert.equal(sanitizeFileName('CON.pdf'), '_CON.pdf')
  assert.equal(sanitizeSegment('..\\..\\evil'), 'evil')
  assert.ok(!sanitizeFileName('a/b:c*?.pdf').includes('/'))
})

test('preferences keep automatic daily sync fixed and remove legacy download filters', () => {
  assert.deepEqual(normalizePreferences({}), DEFAULT_PREFERENCES)
  assert.equal(DEFAULT_PREFERENCES.folderLayout, 'term-course-category')
  assert.equal(DEFAULT_PREFERENCES.formatFilter, 'all')
  assert.equal(DEFAULT_PREFERENCES.autoSync, true)
  assert.equal(DEFAULT_PREFERENCES.syncIntervalMinutes, 1440)
  assert.equal(DEFAULT_PREFERENCES.skipDownloaded, false)
  assert.equal(DEFAULT_PREFERENCES.overwriteExisting, true)
  assert.equal(DEFAULT_PREFERENCES.semesterScope, 'current')
  assert.deepEqual(Object.keys(SEMESTER_SCOPE_OPTIONS), ['current', 'last2', 'last4', 'all'])
  const normalized = normalizePreferences({
    folderLayout: 'term-category-course',
    skipDownloaded: false,
    defaultCategory: 'exam',
    formatFilter: 'audio',
    autoSync: false,
    syncIntervalMinutes: 720,
    reminderLeadHours: 48,
  })
  assert.equal(normalized.folderLayout, 'term-course-category')
  assert.equal(normalized.defaultCategory, 'all')
  assert.equal(normalized.formatFilter, 'all')
  assert.equal(normalized.autoSync, true)
  assert.equal(normalizePreferences({ autoSync: true }).autoSync, true)
  assert.equal(normalizePreferences({ skipDownloaded: true }).skipDownloaded, false)
  assert.equal(normalizePreferences({ overwriteExisting: false }).overwriteExisting, true)
  assert.equal(normalized.syncIntervalMinutes, 1440)
  assert.equal(normalizePreferences({ syncIntervalMinutes: 180 }).syncIntervalMinutes, 1440)
  assert.equal(normalized.reminderLeadHours, 48)
  assert.equal(normalized.semesterScope, 'current')
  assert.equal(normalizePreferences({ semesterScope: 'last4' }).semesterScope, 'last4')
  assert.equal(normalizePreferences({ semesterScope: 'forever' }).semesterScope, 'current')
  assert.equal(normalizePreferences({ folderLayout: 'no-such-layout', reminderLeadHours: 9999 }).folderLayout, DEFAULT_PREFERENCES.folderLayout)
  assert.equal(normalizePreferences({ formatFilter: 'exe' }).formatFilter, 'all')
  assert.equal(normalizePreferences({ reminderLeadHours: 9999 }).reminderLeadHours, 72)
  assert.equal(normalizePreferences({ syncIntervalMinutes: 15 }).syncIntervalMinutes, 1440)
  assert.deepEqual(
    downloadSegments(normalized, { term: 'T', course: 'C', sectionName: 'Week 1', category: 'exam', teacher: 'Li Wei' }),
    ['T', 'C', 'Week 1'],
  )
  assert.deepEqual(downloadSegments(normalized, { term: '2026–27 学年第 1 学期', course: 'Physics 1', category: 'exam' }), ['2026–27 学年第 1 学期', 'Physics 1', '未分类章节'])
  assert.deepEqual(downloadSegments({ folderLayout: 'term-course' }, { term: 'T', course: 'C', sectionName: 'Week 2' }), ['T', 'C', 'Week 2'])
})

test('file format chips classify material independently from its teaching purpose', () => {
  assert.equal(fileFormat('Lecture_01.PDF'), 'pdf')
  assert.equal(fileFormat('Slides.pptx'), 'presentation')
  assert.equal(fileFormat('notes.txt'), 'document')
  assert.equal(fileFormat('grades.xlsx'), 'spreadsheet')
  assert.equal(fileFormat('Listening.mp3', 'audio/mpeg'), 'audio')
  assert.equal(fileFormat('Demo.mp4'), 'video')
  assert.equal(fileFormat('figure.png'), 'image')
  assert.equal(fileFormat('examples.zip'), 'archive')
  assert.equal(fileFormat('mystery'), 'other')
  assert.equal(formatLabel('audio'), '音频（MP3 等）')
})

test('academic terms are bucketed in Shanghai time, not UTC', () => {
  const sepLocal = Date.UTC(2026, 8, 1, 0, 0) / 1000 - 8 * 3600
  const janLocal = Date.UTC(2027, 0, 10, 0, 0) / 1000 - 8 * 3600
  const febLocal = Date.UTC(2027, 1, 10, 0, 0) / 1000 - 8 * 3600
  assert.equal(termForCourse({ startdate: sepLocal }).key, '2026-2027-1')
  assert.equal(termForCourse({ startdate: janLocal }).key, '2026-2027-1')
  assert.equal(termForCourse({ startdate: febLocal }).key, '2026-2027-2')
  assert.equal(termForCourse({ fullname: 'PHYS 2026-09' }).key, '2026-2027-1')
  assert.equal(termForCourse({ fullname: 'No term here' }).key, 'unknown')
  const enriched = enrichCourses([{ id: 1, fullname: '<b>Calculus</b>', startdate: sepLocal }])
  assert.equal(enriched[0].fullname, 'Calculus')
  assert.equal(enriched[0].termLabel, '2026–27 学年第 1 学期')
})

test('GTIIT Winter titles override June start dates and current-term filter drops open-ended shells', () => {
  const nowMs = Date.UTC(2026, 11, 18, 2, 0) / 1000 * 1000
  const june = Date.UTC(2026, 5, 9, 16, 0) / 1000
  const sepLocal = Date.UTC(2026, 8, 1, 0, 0) / 1000 - 8 * 3600
  assert.equal(currentTerm(nowMs).key, '2026-2027-1')
  assert.equal(termForCourse({ fullname: 'PHYSICS 1 - Winter 2026', startdate: june }).key, '2026-2027-1')
  assert.equal(termForCourse({ fullname: 'Calculus', startdate: june, enddate: 0 }).key, '2025-2026-2')
  assert.equal(termForCourse({ fullname: 'Portal snapshot' , shortname: '2026-27 WINTER' }).key, '2026-2027-1')
  const courses = enrichCourses([
    { id: 1, fullname: 'PHYSICS 1 - Winter 2026', startdate: june, enddate: 1803744000 },
    { id: 2, fullname: 'Physics', startdate: sepLocal, enddate: 0 },
    { id: 3, fullname: 'Seminar', startdate: sepLocal, enddate: 1803744000 },
    { id: 4, fullname: 'Old course - Winter 2025', startdate: june, enddate: 0 },
  ])
  assert.equal(courses.find((course) => course.id === 1).termExplicit, true)
  assert.deepEqual(filterCurrentTerm(courses, nowMs).map((course) => course.id), [1, 3])
})

test('schedule dates and times use GTIIT timezone rules', () => {
  assert.equal(shanghaiDateStamp(2026, 10, 15), Date.UTC(2026, 9, 14, 16, 0, 0) / 1000)
  assert.equal(shanghaiDateStamp(2026, 2, 30), 0)
  assert.equal(parseTimeOfDay('starts at 14:30 sharp'), 14 * 3600 + 30 * 60)
  assert.equal(parseTimeOfDay('by 2:05 pm'), 14 * 3600 + 5 * 60)
  const now = shanghaiDateStamp(2026, 1, 10) + 12 * 3600
  const dates = parseDatesIn('The final is on 15 February 2026 at 14:00; homework due 20/02.', now)
  assert.deepEqual(dates.slice(0, 2), [shanghaiDateStamp(2026, 2, 15), shanghaiDateStamp(2026, 2, 20)])
  assert.equal(shanghaiDateStamp(2026, 2, 20) > now, true)
  assert.equal(isActiveCourse({ enddate: now - 31 * 86400 }, now), false)
  assert.equal(isActiveCourse({ enddate: now - 20 * 86400 }, now), true)
  assert.equal(isActiveCourse({}, now), true)
})

test('schedule merge deduplicates calendar/activity but retains hints and manual events', () => {
  const calendar = [{ id: 'c1', name: 'Essay 1 is due', course: 'Writing', timesort: 1000, kind: 'calendar' }]
  const activities = [
    { id: 'a1', name: 'Essay 1', course: 'Writing', timesort: 1000 + 3600, kind: 'assignment' },
    { id: 'a2', name: 'Quiz 2', course: 'Writing', timesort: 2000, kind: 'quiz' },
  ]
  const announcements = [{ id: 'n1', name: 'Essay 1 reminder', course: 'Writing', timesort: 1000, kind: 'announcement' }]
  const manual = [{ id: 'm1', name: 'Lab 1', course: 'Writing', timesort: 1000, kind: 'manual' }]
  const merged = mergeScheduleEvents(calendar, activities, announcements, manual)
  assert.deepEqual(merged.map((event) => event.id), ['c1', 'm1', 'n1', 'a2'])
})

test('schedule uses Moodle timeline events and keeps their original links', async () => {
  const timelineUrl = 'https://moodle.gtiit.edu.cn/moodle/mod/assign/view.php?id=42'
  const calls = []
  const connection = {
    async call(fn, params) {
      calls.push(fn)
      if (fn === 'core_calendar_get_calendar_events') return { events: [] }
      assert.equal(params.limitnum, 50)
      return {
        events: [{
          id: 9,
          name: 'Homework 1',
          timesort: 500,
          url: timelineUrl,
          modulename: 'assign',
          action: { name: 'Add submission', url: 'https://moodle.gtiit.edu.cn/moodle/mod/assign/view.php?id=99' },
          course: { fullname: 'Physics 1' },
        }],
      }
    },
  }
  const result = await collectSchedule({
    connection,
    session: { token: 'test-token' },
    courses: [{ id: 1 }],
    nowSeconds: 100,
    toSeconds: 1000,
  })
  assert.deepEqual(calls, ['core_calendar_get_action_events_by_timesort', 'core_calendar_get_calendar_events'])
  assert.equal(result.mode, 'action')
  assert.equal(result.events.length, 1)
  assert.equal(result.events[0].url, timelineUrl)
  assert.equal(result.events[0].kind, 'assignment')
  assert.equal(result.events[0].course, 'Physics 1')
})

test('grade and submission normalization handles hidden and partial Moodle data', () => {
  const report = normalizeGradeReport('1', {
    usergrades: [{
      userid: 5,
      usergrade: '62.0',
      gradeitems: [
        { id: 'a', itemtype: 'course', itemname: 'Course total', graderaw: 62, grademax: 100 },
        { id: 'b', itemtype: 'mod', itemmodule: 'assign', iteminstance: 11, itemname: 'Essay 1', graderaw: 80, grademin: 0, grademax: 100, gradeformatted: '80.0' },
        { id: 'c', itemtype: 'mod', itemmodule: 'quiz', itemname: 'Quiz 1', graderaw: 4, grademin: 0, grademax: 10, gradehidden: true },
      ],
    }],
  }, 5)
  assert.equal(report.items.length, 2)
  assert.equal(report.items[0].percentage, 80)
  assert.equal(report.items[1].percentage, null)
  const assignments = normalizeAssignments({ courses: [{ id: 1, assignments: [{ id: 11, cmid: 2, name: ' Essay <b>one</b> ', duedate: 100 }] }] })
  assert.equal(assignments[0].courseId, 1)
  assert.equal(assignments[0].name, 'Essay one')
  assert.equal(normalizeSubmissionStatus({ lastattempt: { submission: { status: 'submitted' }, grading: { grade: 88, status: 'graded' } } }).state, 'graded')
  assert.equal(normalizeSubmissionStatus({}).state, 'unknown')
})

test('learning analytics flags low grades and only explicit overdue submissions', () => {
  const course = { id: 1, fullname: 'Calculus 1M' }
  const item = (id, name, percentage, raw) => ({ id, name, module: 'quiz', instance: null, raw, max: 100, min: 0, formatted: raw + '.0', percentage, feedback: '', hidden: false, date: 0 })
  const now = 2_000_000_000
  const assignments = [{ id: 101, courseId: 1, name: 'Essay 1', dueDate: now - 3600, cutoffDate: 0, maxGrade: 100 }]
  const base = {
    courses: [course],
    grades: [{ courseId: 1, items: [item('g1', 'Quiz 1', 40, 40), item('g2', 'Quiz 2', 80, 80)] }],
    assignments,
    nowSeconds: now,
  }
  const unknown = analyzeLearning({ ...base, submissions: { '101': { state: 'unknown' } } })
  assert.equal(unknown.summary.average, 60)
  assert.equal(unknown.summary.missingCount, 0)
  assert.deepEqual(unknown.courses[0].gaps.map((gap) => gap.kind), ['low-grade'])
  assert.equal(unknown.courses[0].assignments[0].state, 'unknown')

  const unsubmitted = analyzeLearning({ ...base, submissions: { '101': { state: 'new' } } })
  assert.equal(unsubmitted.summary.missingCount, 1)
  assert.equal(unsubmitted.courses[0].assignments[0].state, 'missing')
  assert.equal(unsubmitted.courses[0].gaps.some((gap) => gap.kind === 'missing-assignment'), true)

  const draft = analyzeLearning({ ...base, submissions: { '101': { state: 'draft' } } })
  assert.equal(draft.courses[0].assignments[0].state, 'draft')
  assert.equal(draft.courses[0].gaps.some((gap) => gap.kind === 'draft-overdue'), true)
  assert.equal('portal' in unknown.courses[0], false)
})

test('Vibe Study brief preserves learning evidence and never includes credentials', () => {
  const intent = buildVibeLearningIntent({
    summary: {
      average: 52.5,
      gradedCount: 2,
      pendingCount: 3,
      missingCount: 1,
      highCount: 1,
    },
    termLabel: '2026–27 学年第 1 学期',
    portal: { term: '2026-27 WINTER', overallGpa: 3.25, successRate: 88 },
    courses: [
      {
        name: 'Calculus 1M <b>',
        average: 40,
        gradedCount: 2,
        missingCount: 1,
        gaps: [{ severity: 'high', title: 'Quiz 1', detail: 'Quiz 1 得分率 40%，建议重点复习极限与导数。' }],
        assignments: [{ name: 'Homework 3', state: 'missing', dueDate: 1800000000 }],
        nextDeadline: 1800003600,
      },
      { name: 'Physics 1', average: 85, gradedCount: 1, missingCount: 0, gaps: [], assignments: [] },
    ],
    strengths: [{ name: 'Physics 1', percentage: 85 }],
    wstoken: 'SECRET-TOKEN',
    password: 'SECRET-PASSWORD',
    cookie: 'SECRET-COOKIE',
  })
  assert.match(intent, /已公布评分项平均得分率 52\.5%/)
  assert.match(intent, /已公布 2 项，尚未公布 3 项，缺交或草稿 1 项，高风险缺口 1 项/)
  assert.doesNotMatch(intent, /Overall GPA/)
  assert.match(intent, /\[优先\] Quiz 1/)
  assert.match(intent, /待补交：Homework 3/)
  assert.match(intent, /相对优势：Physics 1 85%/)
  assert.match(intent, /不要把未公布成绩当作零分/)
  assert.doesNotMatch(intent, /SECRET-TOKEN|SECRET-PASSWORD|SECRET-COOKIE/)
  assert.ok(intent.indexOf('Calculus 1M') < intent.indexOf('Physics 1'))
  assert.equal(intent.includes('<b>'), false)
  const empty = buildVibeLearningIntent(null)
  assert.match(empty, /暂未返回可用的已公布成绩/)
  assert.match(empty, /当前概况/)
})

test('Moodle Web Services arrays serialize to the bracketed form Moodle expects', () => {
  const params = serializeWsParams({ wstoken: 'secret', courseids: [1, 2], optional: null, function: 'core_course_get_contents' })
  assert.equal(params.get('courseids[0]'), '1')
  assert.equal(params.get('courseids[1]'), '2')
  assert.equal(params.has('optional'), false)
  assert.equal(params.get('wstoken'), 'secret')
})

test('same-origin guard accepts the desktop request marker but rejects cross-site writes', () => {
  const request = (headers, method = 'POST') => ({
    method,
    headers: {
      host: '127.0.0.1:13117',
      'content-type': 'application/json',
      ...headers,
    },
  })

  assert.doesNotThrow(() => assertSameOrigin(request({ origin: 'http://127.0.0.1:13117', 'sec-fetch-site': 'same-origin' })))
  assert.doesNotThrow(() => assertSameOrigin(request({ [CLIENT_REQUEST_HEADER]: '1' })))
  assert.doesNotThrow(() => assertSameOrigin(request({ [CLIENT_REQUEST_HEADER]: '1', 'sec-fetch-site': 'none' })))
  assert.doesNotThrow(() => assertSameOrigin(request({ [CLIENT_REQUEST_HEADER]: '1', 'sec-fetch-site': 'same-origin' })))

  assert.throws(() => assertSameOrigin(request({})), /缺少请求来源/)
  assert.throws(() => assertSameOrigin(request({ [CLIENT_REQUEST_HEADER]: '1', 'sec-fetch-site': 'cross-site' })), /已拒绝跨站请求/)
  assert.throws(() => assertSameOrigin(request({ [CLIENT_REQUEST_HEADER]: '1', 'sec-fetch-site': 'same-site' })), /已拒绝跨站请求/)
  assert.throws(() => assertSameOrigin(request({ origin: 'https://evil.example', 'sec-fetch-site': 'cross-site' })), /已拒绝跨站请求/)
  assert.throws(() => assertSameOrigin(request({ [CLIENT_REQUEST_HEADER]: '1', 'content-type': 'text/plain' })), /必须使用 JSON/)
})

test('subscription catalog recommends units but downloads only explicit subscriptions', () => {
  const base = 'https://moodle.gtiit.edu.cn/moodle'
  const catalog = buildSubscriptionCatalog({
    courses: [{ id: 1, fullname: 'Physics 1' }, { id: 2, fullname: 'Other course' }],
    contentsList: [{
      course: { id: 1 },
      sections: [{
        id: 10,
        name: 'Week 1',
        modules: [
          { id: 100, modname: 'folder', name: 'Exam Papers', files: [{ url: base + '/pluginfile.php/1/exam.pdf', name: 'Final 2025.pdf', size: 100, mimetype: 'application/pdf' }] },
          { id: 101, modname: 'resource', name: 'Lecture notes', files: [{ url: base + '/pluginfile.php/1/lecture.pdf', name: 'Lecture 1.pdf', size: 80, mimetype: 'application/pdf' }] },
        ],
      }],
    }],
    assignments: [{
      id: 20,
      courseId: 1,
      name: 'Homework 1',
      introAttachments: [{ url: base + '/pluginfile.php/3/handout.pdf', name: 'Homework 1 handout.pdf', size: 40, mimetype: 'application/pdf' }],
    }],
    submissions: { 20: { files: normalizeSubmissionFiles(
      [{ fileurl: base + '/pluginfile.php/2/submission.pdf', name: 'My answer.pdf', filepath: '/', mimetype: 'application/pdf' }],
      base,
      { id: 20, name: 'Homework 1' },
      { id: 1, fullname: 'Physics 1' },
    ) } },
    nowSeconds: 100,
  })
  assert.equal(catalog.units.length, 3)
  assert.deepEqual(catalog.units.map((unit) => unit.id), ['folder:1:100', 'module:1:101', 'assignment:1:20'])
  const folder = catalog.units.find((unit) => unit.id === 'folder:1:100')
  const moduleUnit = catalog.units.find((unit) => unit.id === 'module:1:101')
  const assignment = catalog.units.find((unit) => unit.id === 'assignment:1:20')
  assert.ok(folder && moduleUnit && assignment)
  assert.equal(folder.auto, true)
  assert.equal(moduleUnit.auto, false)
  assert.equal(assignment.auto, true)
  assert.equal(assignment.files[0].source, 'course')
  assert.equal(assignment.files[0].name, 'Homework 1 handout.pdf')
  assert.equal(assignment.files.some((file) => file.name === 'My answer.pdf'), false)
  const recommendedOnly = publicSubscriptions(catalog)
  assert.equal(recommendedOnly.units.every((unit) => unit.selected === false), true)
  assert.equal(unitSelected({ id: moduleUnit.id, auto: true }, {}), false)
  assert.equal(unitSelected({ id: moduleUnit.id, auto: false }, { [moduleUnit.id]: true }), true)

  const withOverride = {
    ...catalog,
    overrides: { [folder.id]: true, [moduleUnit.id]: true, [assignment.id]: true },
  }
  const publicData = publicSubscriptions(withOverride)
  assert.equal(publicData.units.find((unit) => unit.id === moduleUnit.id).selected, true)

  const state = {
    subscriptions: withOverride,
    downloads: [
      { url: folder.files[0].url },
      { url: moduleUnit.files[0].url },
    ],
    studies: { 'folder:1:100': { urls: [folder.files[0].url], studiedAt: 50 } },
    learningNotice: { count: 2, at: 90 },
  }
  const summary = subscriptionSummary(state, 100)
  assert.equal(summary.summary.subscribedUnits, 3)
  assert.equal(summary.summary.totalDownloads, 2)
  assert.equal(summary.summary.studiedDownloads, 1)
  assert.equal(summary.summary.unstudiedDownloads, 1)
  assert.equal(summary.summary.pendingUnits, 1)
  assert.equal(summary.summary.newSubscribedFiles, 2)
  assert.equal(summary.groups.length, 1)
  assert.equal(summary.groups[0].units.find((unit) => unit.id === folder.id).status, 'done')
  assert.equal(summary.groups[0].units.find((unit) => unit.id === moduleUnit.id).status, 'ready')
  assert.equal(summary.groups[0].units.find((unit) => unit.id === assignment.id).status, 'awaiting-download')
  const publicSummary = JSON.stringify(summary)
  assert.equal(publicSummary.includes(base + '/pluginfile.php'), false)
})

test('legacy automatic subscription choices are cleared on schema migration', () => {
  const legacy = {
    units: [{
      id: 'folder:1:100',
      courseId: 1,
      courseName: 'Physics 1',
      kind: 'folder',
      title: 'Exam Papers',
      auto: true,
      files: [{ url: 'https://moodle.gtiit.edu.cn/moodle/pluginfile.php/1/exam.pdf', name: 'Final 2025.pdf', size: 100 }],
    }],
    overrides: { 'folder:1:100': true },
    updatedAt: 123,
  }
  const migrated = cleanSubscriptions(legacy)
  assert.equal(migrated.explicitOnly, true)
  assert.deepEqual(migrated.overrides, {})
  assert.equal(migrated.units[0].id, 'folder:1:100')

  const explicit = cleanSubscriptions({ ...migrated, overrides: { 'folder:1:100': true } })
  assert.equal(explicit.explicitOnly, true)
  assert.equal(explicit.overrides['folder:1:100'], true)
})

test('syncing preserves explicit subscriptions and their schema marker', () => {
  const catalog = buildSubscriptionCatalog({
    courses: [{ id: 1, fullname: 'Physics 1' }],
    contentsList: [{ course: { id: 1 }, sections: [{ id: 10, name: 'Week 1', modules: [{
      id: 100, modname: 'folder', name: 'Exam Papers',
      files: [{ url: 'https://moodle.gtiit.edu.cn/moodle/pluginfile.php/1/exam.pdf', name: 'Final 2025.pdf', size: 100 }],
    }] }] }],
    nowSeconds: 100,
  })
  const unitId = 'folder:1:100'
  const firstSync = mergeSubscriptionCatalog({}, catalog.units, 100)
  assert.equal(firstSync.explicitOnly, true)
  assert.deepEqual(firstSync.overrides, {})

  const ticked = cleanSubscriptions({ ...firstSync, overrides: { [unitId]: true } })
  // Simulate saving, restarting DSH, then finishing a sync that began before the click.
  const fromDisk = JSON.parse(JSON.stringify(ticked))
  const synced = mergeSubscriptionCatalog(fromDisk, catalog.units, 200)
  assert.equal(synced.explicitOnly, true)
  assert.equal(synced.overrides[unitId], true)
  assert.equal(publicSubscriptions(synced).units[0].selected, true)

  // Unticking also survives another save/load/sync cycle.
  const cleared = cleanSubscriptions({ ...synced, overrides: {} })
  const syncedAgain = mergeSubscriptionCatalog(JSON.parse(JSON.stringify(cleared)), catalog.units, 300)
  assert.equal(syncedAgain.explicitOnly, true)
  assert.equal(syncedAgain.overrides[unitId], undefined)
  assert.equal(publicSubscriptions(syncedAgain).units[0].selected, false)
})

test('automatic section subscription enrolls future units and respects explicit opt-outs', () => {
  const base = 'https://moodle.gtiit.edu.cn/moodle'
  const makeCatalog = (moduleIds) => buildSubscriptionCatalog({
    courses: [{ id: 1, fullname: 'Physics 1' }, { id: 2, fullname: 'Another course' }],
    contentsList: [{ course: { id: 1 }, sections: [{ id: 10, name: '网页作业 Review', modules: moduleIds.map((id) => ({
      id, modname: 'folder', name: 'Homework ' + id,
      files: [{ url: base + '/pluginfile.php/' + id + '/review.pdf', name: 'review-' + id + '.pdf', size: 100 }],
    })) }] }],
    nowSeconds: 100,
  })
  const initial = makeCatalog([101, 102])
  const [a, b] = initial.units
  const key = subscriptionSectionKey(a)
  assert.equal(key, 'section:1:id:10')
  assert.equal(subscriptionSectionKey(b), key)
  assert.equal(subscriptionSectionKey({ ...a, sectionId: 0, sectionName: '网页作业 Review' }), 'section:1:name:网页作业 Review')
  assert.equal(subscriptionSectionKey({ ...a, courseId: 2 }), 'section:2:id:10')

  // Enabling the rule selects what exists now and persists one durable rule.
  const switchedOn = applySectionAutoRule(initial, a.id, true, 200)
  assert.equal(switchedOn.sectionKey, key)
  assert.deepEqual(switchedOn.clearedUrls.sort(), [a.files[0].url, b.files[0].url].sort())
  assert.equal(switchedOn.subscriptions.overrides[a.id], true)
  assert.equal(switchedOn.subscriptions.overrides[b.id], true)
  const enabled = mergeSubscriptionCatalog(switchedOn.subscriptions, initial.units, 200)
  assert.deepEqual(enabled.autoSections, [key])
  assert.equal(publicSubscriptions(enabled).units.every((unit) => unit.selected && unit.autoSubscribed), true)

  // A Homework/Review unit that did not exist when the rule was enabled is
  // enrolled automatically on the next sync. It survives JSON save/reload.
  const withNew = makeCatalog([101, 102, 103])
  const synced = mergeSubscriptionCatalog(JSON.parse(JSON.stringify(enabled)), withNew.units, 300)
  assert.equal(synced.overrides[a.id], true)
  assert.equal(synced.overrides[b.id], true)
  assert.equal(synced.overrides['folder:1:103'], true)
  assert.equal(publicSubscriptions(synced).units.find((unit) => unit.id === 'folder:1:103').selected, true)

  // One explicit opt-out blocks only that unit. Other new units still join.
  const optedOut = cleanSubscriptions({ ...synced, overrides: { ...synced.overrides, [b.id]: false } })
  const withMore = makeCatalog([101, 102, 103, 104])
  const afterOptOut = mergeSubscriptionCatalog(optedOut, withMore.units, 400)
  assert.equal(afterOptOut.overrides[b.id], false)
  assert.equal(publicSubscriptions(afterOptOut).units.find((unit) => unit.id === b.id).selected, false)
  assert.equal(publicSubscriptions(afterOptOut).units.find((unit) => unit.id === 'folder:1:104').selected, true)

  // Renaming the chapter does not break the rule because numeric section ids
  // are the identity for real Moodle sections.
  const renamed = makeCatalog([101, 102, 103, 104, 105])
  for (const unit of renamed.units) unit.sectionName = 'Renamed chapter'
  const afterRename = mergeSubscriptionCatalog(afterOptOut, renamed.units, 500)
  assert.equal(afterRename.overrides['folder:1:105'], true)
  assert.equal(afterRename.overrides[b.id], false)

  // Turning the rule off keeps current selections but does not enroll later units.
  const switchedOff = applySectionAutoRule(afterRename, a.id, false, 600)
  assert.deepEqual(switchedOff.subscriptions.autoSections, [])
  assert.deepEqual(switchedOff.clearedUrls, [])
  const disabled = switchedOff.subscriptions
  assert.equal(publicSubscriptions(disabled).units.every((unit) => unit.id === b.id ? !unit.selected : unit.selected), true)
  const later = makeCatalog([101, 102, 103, 104, 105, 106])
  const afterDisable = mergeSubscriptionCatalog(disabled, later.units, 600)
  assert.deepEqual(afterDisable.autoSections, [])
  assert.equal(publicSubscriptions(afterDisable).units.find((unit) => unit.id === 'folder:1:106').selected, false)
  assert.equal(publicSubscriptions(afterDisable).units.find((unit) => unit.id === 'folder:1:105').selected, true)
  // Enabling the rule again covers the current section even if one unit was
  // explicitly unticked before, and a stale anchor is rejected.
  const again = applySectionAutoRule(disabled, b.id, true, 700)
  assert.deepEqual(again.subscriptions.autoSections, [key])
  assert.equal(publicSubscriptions(again.subscriptions).units.every((unit) => unit.selected), true)
  assert.equal(applySectionAutoRule(disabled, 'missing-unit', true, 700), null)
})

test('legacy 本节全选 upgrades only completely selected multi-unit sections into rules', () => {
  const makeUnit = (id, sectionId = 10, sectionName = '网页作业 Review') => ({
    id, courseId: 1, courseName: 'Physics 1', kind: 'folder', title: 'Homework ' + id,
    sectionId, sectionName, auto: false,
    files: [{ url: 'https://moodle.gtiit.edu.cn/moodle/pluginfile.php/' + id + '/review.pdf', name: id + '.pdf', size: 100 }],
  })
  const a = makeUnit('a')
  const b = makeUnit('b')
  const c = makeUnit('c')
  const legacyFull = cleanSubscriptions({ explicitOnly: true, units: [a, b, c], overrides: { a: true, b: true, c: true }, updatedAt: 1 })
  assert.deepEqual(legacyFull.autoSections, ['section:1:id:10'])
  const legacyPartial = cleanSubscriptions({ explicitOnly: true, units: [a, b, c], overrides: { a: true, b: true, c: false }, updatedAt: 1 })
  assert.deepEqual(legacyPartial.autoSections, [])
  const legacySingleton = cleanSubscriptions({ explicitOnly: true, units: [makeUnit('only', 11, 'General')], overrides: { only: true }, updatedAt: 1 })
  assert.deepEqual(legacySingleton.autoSections, [])
  // Existing schema with an explicit empty rules array must not re-infer.
  const explicitNone = cleanSubscriptions({ ...legacyFull, autoSections: [] })
  assert.deepEqual(explicitNone.autoSections, [])
  assert.equal(unitSelected(a, legacyFull.overrides, ['section:1:id:10']), true)
  assert.equal(unitSelected({ ...a, id: 'new', sectionId: 10 }, {}, ['section:1:id:10']), true)
  assert.equal(unitSelected({ ...a, id: 'new', sectionId: 99 }, {}, ['section:1:id:10']), false)
})

test('semester scope defaults to current and expands only across recognized terms', () => {
  const nowMs = new Date('2026-12-19T10:00:00+08:00').getTime()
  assert.equal(currentTerm(nowMs).sort, 20261)
  const course = (termSort, termExplicit = false) => ({
    id: termSort,
    fullname: 'Course ' + termSort,
    termSort,
    termKey: termSort === 20261 ? currentTerm(nowMs).key : (termSort >= 0 ? 'term-' + termSort : 'unknown'),
    termExplicit,
    enddate: 0,
  })
  const courses = [course(20261, true), course(20252), course(20251), course(20242), course(20241), course(-1)]
  assert.deepEqual(filterCoursesBySemesterScope(courses, 'current', nowMs).map((entry) => entry.termSort), [20261])
  assert.deepEqual(filterCoursesBySemesterScope(courses, 'last2', nowMs).map((entry) => entry.termSort), [20261, 20252])
  assert.deepEqual(filterCoursesBySemesterScope(courses, 'last4', nowMs).map((entry) => entry.termSort), [20261, 20252, 20251, 20242])
  assert.deepEqual(filterCoursesBySemesterScope(courses, 'all', nowMs).map((entry) => entry.termSort), [20261, 20252, 20251, 20242, 20241])
  assert.deepEqual(filterCoursesBySemesterScope(courses, 'invalid', nowMs).map((entry) => entry.termSort), [20261])
})

test('scoped subscription sync keeps other semesters and their explicit choices', () => {
  const base = 'https://moodle.gtiit.edu.cn/moodle'
  const contents = (courseId, moduleId, title) => ({
    course: { id: courseId },
    sections: [{ id: courseId * 10, name: 'Week 1', modules: [{
      id: moduleId, modname: 'folder', name: title,
      files: [{ url: base + '/pluginfile.php/' + courseId + '/exam.pdf', name: 'Final.pdf', size: 100 }],
    }] }],
  })
  const catalogA = buildSubscriptionCatalog({
    courses: [{ id: 1, fullname: 'Current Physics' }],
    contentsList: [contents(1, 100, 'Current Papers')],
    nowSeconds: 100,
  })
  const catalogB = buildSubscriptionCatalog({
    courses: [{ id: 2, fullname: 'Old Physics' }],
    contentsList: [contents(2, 200, 'Old Papers')],
    nowSeconds: 100,
  })
  const previous = cleanSubscriptions({
    ...catalogB,
    units: catalogA.units.concat(catalogB.units),
    overrides: { 'folder:1:100': true, 'folder:2:200': true },
  })
  const merged = mergeScopedSubscriptionCatalog(previous, catalogA.units, [1], 300)
  assert.equal(merged.units.some((unit) => unit.courseId === 1), true)
  assert.equal(merged.units.some((unit) => unit.courseId === 2), true)
  assert.equal(merged.overrides['folder:1:100'], true)
  assert.equal(merged.overrides['folder:2:200'], true)
  assert.equal(merged.updatedAt, 300)
  const onlyCurrent = scopeSubscriptionsToCourses(merged, [{ id: 1 }])
  assert.deepEqual(onlyCurrent.units.map((unit) => unit.id), ['folder:1:100'])
  assert.equal(publicSubscriptions(onlyCurrent).units[0].selected, true)
  assert.equal(publicSubscriptions(merged).units.find((unit) => unit.id === 'folder:2:200').selected, true)
})

test('downloaded folder handoff lists local paths without leaking query tokens or passwords', () => {
  const intent = buildDownloadedFolderIntent({
    courseName: 'Physics 1',
    title: 'Week 1',
    kind: 'folder',
    files: [{ name: 'Notes.pdf', relativePath: 'C:\\GTIIT\\Physics 1\\Notes.pdf?token=SECRET' }],
  })
  assert.match(intent, /Physics 1/)
  assert.match(intent, /资料位置（本机绝对路径，可直接读取）/)
  assert.match(intent, /Notes\.pdf/)
  assert.equal(intent.includes('SECRET'), false)
  assert.equal(/password/i.test(intent), false)
})

test('analytics attaches mistakes to Moodle sections by activity instance or exact name', () => {
  const now = 2_000_000_000
  const item = (id, name, instance, module = 'assign') => ({
    id, name, module, instance, raw: 40, max: 100, min: 0, formatted: '40.0', percentage: 40,
    feedback: '', hidden: false, date: 0,
  })
  const result = analyzeLearning({
    courses: [{ id: 1, fullname: 'Calculus 1M' }, { id: 2, fullname: 'Physics 1' }],
    grades: [
      { courseId: 1, items: [item('a', 'Homework 2', 101), item('b', 'Quiz 1 (retake)', 500, 'quiz'), item('c', 'Unplaced task', 777)] },
      { courseId: 2, items: [item('d', 'Midterm', 101)] },
    ],
    assignments: [{ id: 101, courseId: 1, name: 'Homework Written Assignment 2', dueDate: 0, cutoffDate: 0, maxGrade: 100 }],
    sections: [
      { courseId: 1, sectionName: 'Homework Written Assignments', moduleName: 'Homework Written Assignment 2', moduleInstance: 101 },
      { courseId: 1, sectionName: 'Limits & Continuity', moduleName: 'Limits quiz', moduleInstance: 500 },
      { courseId: 2, sectionName: 'Mechanics', moduleName: 'Midterm', moduleInstance: 101 },
    ],
    nowSeconds: now,
  })
  const calculus = result.courses.find((course) => course.id === 1)
  const physics = result.courses.find((course) => course.id === 2)
  assert.equal(calculus.mistakes.find((entry) => entry.itemId === 'a').chapter, 'Homework Written Assignments')
  assert.equal(calculus.mistakes.find((entry) => entry.itemId === 'b').chapter, 'Limits & Continuity')
  assert.equal(calculus.mistakes.find((entry) => entry.itemId === 'c').chapter, '未标注章节')
  assert.equal(physics.mistakes.find((entry) => entry.itemId === 'd').chapter, 'Mechanics')
})

test('mistake handout uses chapter, feedback and teacher files without credentials', () => {
  const feedbackUrl = 'https://moodle.gtiit.edu.cn/moodle/pluginfile.php/1/annotated.pdf'
  const result = buildMistakeLearningIntent({
    analytics: {
      wstoken: 'SECRET-TOKEN',
      mistakes: [{
        courseName: 'Calculus 1M', chapter: 'Limits & Continuity', name: 'Midterm', formatted: '41 / 100',
        percentage: 41, feedback: 'Q2 lost the negative sign', feedbackFiles: [{ name: 'Annotated midterm.pdf', url: feedbackUrl }],
        onlineText: 'My derivation for Q2',
      }],
    },
    localFiles: { [feedbackUrl]: 'C:\\GTIIT\\Feedback\\Annotated midterm.pdf' },
    language: 'chinese',
    engine: 'dsh',
  })
  assert.equal(result.count, 1)
  assert.match(result.text, /章节：Limits & Continuity/)
  assert.match(result.text, /教师反馈\/评语/)
  assert.match(result.text, /Q2 lost the negative sign/)
  assert.match(result.text, /Annotated midterm\.pdf/)
  assert.match(result.text, /请用中文生成一份完整、可自学的讲义/)
  assert.match(result.text, /请直接用 DeepSeek Harness 的原生能力/)
  assert.match(result.text, /不要调用 Vibe Study/)
  assert.doesNotMatch(result.text, /SECRET-TOKEN/)
})

test('native lecture and selected-material requests stay direct and scoped', () => {
  const groups = [{ courseName: 'Physics 1', title: 'Week 1', files: [{ name: 'Notes.pdf', relativePath: 'C:\\GTIIT\\Physics\\Notes.pdf?token=download-secret' }] }]
  const lecture = buildNativeLectureIntent({ groups, language: 'english' })
  assert.match(lecture, /请直接在本次 DeepSeek Harness 对话里/)
  assert.match(lecture, /不要调用 Vibe Study/)
  assert.match(lecture, /Please write the complete lecture in English/)
  assert.doesNotMatch(lecture, /download-secret/)
  const study = buildSelectedMaterialsIntent({ groups }, 'chinese')
  assert.match(study, /已下载的课程资料/)
  assert.match(study, /请用中文讲解/)
  assert.doesNotMatch(study, /download-secret/)
})

test('urgent DDL block exposes the same per-item ignore and expand controls as other deadlines', () => {
  const source = readFileSync(new URL('../client.js', import.meta.url), 'utf8')
  const start = source.indexOf('const urgentExpanded =')
  const end = source.indexOf('const totalShown', start)
  assert.ok(start > 0 && end > start)
  const block = source.slice(start, end)
  assert.match(block, /visibleUrgent\.map/)
  assert.match(block, /onClick: \(\) => ignoreEvent\(event\)/)
  assert.match(block, /aria-label.*忽略紧急 DDL/)
  assert.match(block, /urgentExpanded \? urgent : urgent\.slice\(0, 3\)/)
  assert.match(block, /展开其余/)
  assert.match(block, /收起紧急 DDL/)
})

test('settings expose semester scope and language choices without legacy download preferences', () => {
  const source = readFileSync(new URL('../client.js', import.meta.url), 'utf8')
  const start = source.indexOf("tab === 'settings'")
  const end = source.indexOf('const downloadBar', start)
  assert.ok(start > 0 && end > start)
  const render = source.slice(start, end)
  assert.match(render, /Vibe Study 学习语言/)
  assert.match(render, /DSH 讲义输出语言/)
  assert.match(render, /同步与学习范围/)
  assert.match(render, /SEMESTER_SCOPE_OPTIONS\.map/)
  assert.match(render, /范围同时影响总览课程、订阅目录、错题复习和后续自动下载/)
  assert.doesNotMatch(render, /下载文件的目录结构|只下载哪一种资料类型|只下载哪一种文件格式|自动同步频率|跳过已下载|远端同名资料有更新时|SYNC_INTERVAL_OPTIONS\.map|preferences\.autoSync|preferences\.syncIntervalMinutes|preferences\.skipDownloaded|preferences\.overwriteExisting/)
  assert.ok(!source.includes('自动同步已订阅资料'))
  assert.doesNotMatch(source, /ANALYTICS_TAB_VISIBLE/)
  assert.doesNotMatch(source, /'用 Vibe Study 学习'/)
  assert.match(source, /'一键扫荡'/)
  assert.match(source, /功能开发中，暂未开放/)
})

test('overview is the first ready tab and shows only portal, attendance and DDL areas', () => {
  const source = readFileSync(new URL('../client.js', import.meta.url), 'utf8')
  assert.match(source, /const \[tab, setTab\] = React\.useState\('overview'\)/)
  assert.ok(source.indexOf("{ id: 'overview', label: '总览' }") > 0)
  assert.ok(source.indexOf("id: 'overview'") < source.indexOf("id: 'subscriptions'"))
  assert.match(source, /else if \(tab === 'overview'\) \{\s*body = renderDashboard\(\)/)
  const start = source.indexOf('const renderDashboard = () => {')
  const end = source.indexOf('const renderAnalytics = () => {', start)
  assert.ok(start > 0 && end > start)
  const render = source.slice(start, end)
  for (const label of ['Overall GPA', 'Success Rate', '累计已获学分', 'Cohort Rank', '本学期出勤', '即将到来的 DDL', '查看全部日程', '连接门户', '读取最新门户数据', '断开门户', '当前显示上次同步的数据，可能不是最新。']) {
    assert.ok(render.includes(label), 'missing dashboard label: ' + label)
  }
  assert.doesNotMatch(render, /我的课程与门户学分|门户已匹配|renderCourseMatches/)
  assert.match(render, /onClick: openPortalForLogin/)
  const connectStart = render.indexOf("!connected ? h('button'")
  const connectEnd = render.indexOf("}, '连接门户')", connectStart)
  const connectButton = render.slice(connectStart, connectEnd)
  assert.doesNotMatch(connectButton, /disabled: portalBusy/)
  assert.match(source, /function InlineBrowserPane\(\{ url, title, close \}\)/)
  assert.match(source, /const rightBrowser = inlineBrowser/)
  assert.match(source, /openInlineBrowser\('https:\/\/moodle\.gtiit\.edu\.cn\/moodle\/login\/index\.php', 'Moodle 登录'\)/)
  assert.match(render, /showingStale && fetchedFullLabel.*上次同步/)
  assert.ok(render.includes("'门户目前未连接。点击右上角「连接门户」在 GTIIT 面板右侧重新登录，再读取最新门户数据。'") || render.includes("'门户目前未连接。点击右上角「连接门户」在 GTIIT 面板右侧重新登录"))
  assert.doesNotMatch(render, /href: 'https:\/\/students\.gtiit\.edu\.cn\/'|window\.open\(/)
  assert.match(render, /onClick: importPortalSession/)
  assert.ok(!render.includes('importPortalSession(true)'))
  assert.ok(!render.includes('importPortalSession(false)'))
  assert.ok(!render.includes('portalFlow'))
  assert.ok(!render.includes('verificationUri'))
  assert.ok(!render.includes('navigator.clipboard.writeText'))
  assert.match(render, /loadEvents\(true\)/)
  assert.match(render, /setTab\('schedule'\)/)
  assert.doesNotMatch(render, /document\.cookie|localStorage.*portal|accessToken|refreshToken/)
})

test('top tabs follow the requested order and the subscription center points learners to Study', () => {
  const source = readFileSync(new URL('../client.js', import.meta.url), 'utf8')
  const barStart = source.indexOf('const tabBar = phase')
  const barEnd = source.indexOf('let body = null', barStart)
  assert.ok(barStart > 0 && barEnd > barStart)
  const ids = [...source.slice(barStart, barEnd).matchAll(/id: '([a-z]+)', label:/g)].map((match) => match[1])
  assert.deepEqual(ids, ['overview', 'schedule', 'learning', 'mail', 'scheduling', 'subscriptions', 'library', 'settings'])
  const subStart = source.indexOf('const renderSubscriptions = () => {')
  const subEnd = source.indexOf('const tabBar = phase', subStart)
  assert.ok(subStart > 0 && subEnd > subStart)
  const subscriptions = source.slice(subStart, subEnd)
  assert.ok(subscriptions.includes('会自动下载已订阅资料组中的新文件'))
  assert.ok(subscriptions.includes("className: 'dsh-gtiit-btn dsh-gtiit-btn-quiet'"))
  assert.ok(subscriptions.includes('自动订阅本节新增资料组'))
  assert.ok(!subscriptions.includes('本节全选'))
  assert.match(subscriptions, /toggleAutoSubscriptionSection\(sectionUnits, cleanText\(section\.name\)\)/)
  assert.ok(subscriptions.includes('去学习'))
  assert.ok(!subscriptions.includes('dsh-gtiit-go-learn'))
  assert.ok(!subscriptions.includes('立即同步'))
  assert.ok(!subscriptions.includes('订阅设置'))
})

test('Study without subscriptions shows the centered empty state and a button to subscriptions', () => {
  const source = readFileSync(new URL('../client.js', import.meta.url), 'utf8')
  const start = source.indexOf('const renderLearning = () => {')
  const end = source.indexOf('const renderLearningWorkspace = () =>', start)
  const render = source.slice(start, end)
  assert.match(render, /Number\(summary\.subscribedUnits\) === 0/)
  assert.ok(render.includes('你还未订阅课程文件'))
  assert.match(render, /onClick: \(\) => \{ setLearningPane\('materials'\); setTab\('subscriptions'\); \}/)
  assert.match(source, /align-items:center;justify-content:center;text-align:center;gap:10px;min-height:280px/)
})

test('attendance uses 80/85 thresholds for the big rate and individual course rates without coloring whole rows', () => {
  const source = readFileSync(new URL('../client.js', import.meta.url), 'utf8')
  const start = source.indexOf('    function attendanceTone(rate) {')
  const end = source.indexOf('    function formatScore', start)
  assert.ok(start > 0 && end > start)
  const { attendanceTone, overallAttendanceTone } = new Function(
    source.slice(start, end) + '\nreturn { attendanceTone, overallAttendanceTone };',
  )()
  assert.equal(attendanceTone(80), 'error')
  assert.equal(attendanceTone(80.01), 'warn')
  assert.equal(attendanceTone(84.99), 'warn')
  assert.equal(attendanceTone(85), 'ok')
  assert.equal(attendanceTone(null), 'unknown')
  assert.equal(overallAttendanceTone({ rate: 84 }, [{ rate: 85 }, { rate: 86 }]), 'ok')
  assert.equal(overallAttendanceTone({ rate: 80 }, [{ rate: 85 }, { rate: 86 }]), 'ok')
  assert.equal(overallAttendanceTone({ rate: 90 }, [{ rate: 85 }, { rate: 84.9 }]), 'warn')
  assert.equal(overallAttendanceTone({ rate: 70 }, [{ rate: 85 }, { rate: 80.1 }]), 'warn')
  assert.equal(overallAttendanceTone({ rate: 95 }, [{ rate: 85 }, { rate: 80 }]), 'error')
  assert.equal(overallAttendanceTone({ rate: 78 }, [{ rate: 85 }, { rate: 92.5 }]), 'ok')
  assert.equal(overallAttendanceTone({ rate: 84 }, []), 'warn')
  assert.equal(overallAttendanceTone({ rate: null }, [{ rate: null }]), 'unknown')
  for (const selector of [
    '.dsh-gtiit-attendance-card.is-ok',
    '.dsh-gtiit-attendance-card.is-warn',
    '.dsh-gtiit-attendance-card.is-error',
    '.dsh-gtiit-attendance-card.is-ok .dsh-gtiit-attendance-big',
    '.dsh-gtiit-attendance-card.is-warn .dsh-gtiit-attendance-big',
    '.dsh-gtiit-attendance-card.is-error .dsh-gtiit-attendance-big',
    '.dsh-gtiit-attend-rate.is-ok',
    '.dsh-gtiit-attend-rate.is-warn',
    '.dsh-gtiit-attend-rate.is-error',
  ]) assert.ok(source.includes(selector), 'missing attendance color style: ' + selector)
  assert.ok(!source.includes('.dsh-gtiit-attendance-row.is-ok'))
  assert.ok(!source.includes('.dsh-gtiit-attendance-row.is-warn'))
  assert.ok(!source.includes('.dsh-gtiit-attendance-row.is-error'))
  assert.match(source, /className: 'dsh-gtiit-dash-big dsh-gtiit-attendance-big is-' \+ attendanceToneClass/)
  assert.match(source, /className: 'dsh-gtiit-attend-rate is-' \+ attendanceTone\(lesson\.rate\)/)
  assert.match(source, /dsh-gtiit-attendance-card is-' \+ attendanceToneClass/)
  assert.match(source, /h\('details', \{ className: 'dsh-gtiit-dash-details', open: true \}/)
})

test('every transient notice is dismissed after 30 seconds', () => {
  const source = readFileSync(new URL('../client.js', import.meta.url), 'utf8')
  assert.match(source, /setNotice\(\(current\) => current === notice \? '' : current\);\s*\}, 30000\)/)
  assert.match(source, /setPortalOpenNotice\(\(current\) => current === portalOpenNotice \? '' : current\);\s*\}, 30000\)/)
  assert.match(source, /setLastDownload\(\(current\) => current === lastDownload \? null : current\);\s*\}, 30000\)/)
  assert.match(source, /const noticeBar = notice !== ''/)
})

test('portal endpoints are exposed behind the existing desktop request guard', () => {
  const source = readFileSync(new URL('../index.js', import.meta.url), 'utf8')
  for (const path of ['/portal/session', '/portal/dashboard', '/portal/disconnect', '/portal/snapshot/clear']) {
    assert.ok(source.includes("API_PREFIX + '" + path + "'"), 'missing portal route: ' + path)
  }
  assert.ok(!source.includes("API_PREFIX + '/portal/connect'"))
  assert.ok(!source.includes("API_PREFIX + '/portal/connect/poll'"))
  assert.match(source, /studentsPortal = createPortalService\(\{\s+credentials,\s+fetchImpl,\s+now: nowMs,\s+initialSnapshot: state\.portalSnapshot/)
  assert.match(source, /portalSnapshot: cleanPortalSnapshot\(stored && stored\.portalSnapshot\)/)
  assert.match(source, /assertSameOrigin\(req\)/)
})

test('v0.9.4 removes the redundant mistake heading and presents evidence directly', () => {
  const source = readFileSync(new URL('../client.js', import.meta.url), 'utf8')
  assert.ok(!source.includes('错题与薄弱知识点'))
  const start = source.indexOf('const renderMistakes = () => {')
  const end = source.indexOf('const renderSubscriptions = () => {', start)
  assert.ok(start > 0 && end > start)
  const render = source.slice(start, end)
  for (const label of ['原始作业题干', '教师反馈', '批改附件', '网页作业 Review 内容', '开始错题复习']) {
    assert.ok(render.includes(label), 'mistake review missing: ' + label)
  }
})

test('v0.9.4 mail page exposes manual 24-hour and explicit historical ranges, with scheduling in Settings', () => {
  const source = readFileSync(new URL('../client.js', import.meta.url), 'utf8')
  const start = source.indexOf('const renderMail = () => {')
  const end = source.indexOf("const header = h('div'", start)
  assert.ok(start > 0 && end > start)
  const mail = source.slice(start, end)
  assert.ok(mail.includes('立即读取并生成摘要'))
  assert.ok(mail.includes('生成历史摘要'))
  assert.ok(mail.includes('重置为过去48小时'))
  assert.ok(mail.includes("type: 'datetime-local'"))
  assert.ok(mail.includes('清空全部摘要'))
  assert.ok(mail.includes('删除中…'))
  assert.ok(!mail.includes('启用每天自动摘要'))
  const scheduleStart = source.indexOf('const renderMailScheduleSettings = () => {')
  assert.ok(scheduleStart > 0)
  const schedule = source.slice(scheduleStart, start)
  for (const label of ['每日邮件摘要计划', '启用每天自动摘要', '最多邮件数', '摘要保留天数', '保存邮件设置']) {
    assert.ok(schedule.includes(label), 'Settings mail schedule missing: ' + label)
  }
  const settingsStart = source.indexOf("if (tab === 'settings')")
  assert.ok(settingsStart > 0)
  assert.ok(source.indexOf('renderMailScheduleSettings()', settingsStart) > settingsStart)
  const runStart = source.indexOf('const runMailHistory = async () => {')
  const runEnd = source.indexOf('const deleteMailDigest = async', runStart)
  const run = source.slice(runStart, runEnd)
  assert.ok(runStart > 0 && runEnd > runStart)
  assert.ok(run.includes('366 * 86400'))
  assert.match(run, /rangeStartMs: Math\.trunc\(startSeconds \* 1000\)/)
  assert.match(run, /rangeEndMs: Math\.trunc\(endSeconds \* 1000\)/)
  assert.match(mail, /onClick: runMailHistory/)
  assert.match(mail, /defaultMailHistoryRange\(\)/)
})

test('v0.9.4 puts subscription overview below attendance/DDL and exposes durable section controls', () => {
  const source = readFileSync(new URL('../client.js', import.meta.url), 'utf8')
  const start = source.indexOf('const renderSubscriptions = () => {')
  assert.ok(start > 0)
  const subscriptions = source.slice(start, source.indexOf('const renderMailScheduleSettings', start))
  assert.ok(subscriptions.includes("className: 'dsh-gtiit-btn dsh-gtiit-btn-quiet'"))
  assert.ok(subscriptions.includes('自动订阅本节新增资料组'))
  assert.ok(!subscriptions.includes('本节全选'))
  assert.match(subscriptions, /toggleAutoSubscriptionSection\(sectionUnits, cleanText\(section\.name\)\)/)
  assert.ok(subscriptions.includes('持续生效'))
  assert.ok(subscriptions.includes('仅对现有资料组生效'))
  assert.ok(subscriptions.includes('去学习'))
  assert.ok(!subscriptions.includes('立即同步'))
  const dashboardStart = source.indexOf('const renderDashboard = () => {')
  const dashboardEnd = source.indexOf('const renderAnalytics = () => {', dashboardStart)
  const dashboard = source.slice(dashboardStart, dashboardEnd)
  assert.ok(dashboard.includes('已订阅项目简览'))
  assert.match(dashboard, /className: 'dsh-gtiit-dash-grid-2' \}, attendanceCard, deadlineCard\),\s+subscriptionSummaryCard/)
})

test('v1.3.1 release metadata, durable subscription and macOS docs are complete', () => {
  const manifest = JSON.parse(readFileSync(new URL('../package.json', import.meta.url), 'utf8'))
  assert.equal(manifest.version, '1.3.1')
  assert.ok(manifest.files.includes('INTRODUCTION.md'))
  assert.ok(manifest.files.includes('install.mjs'))
  assert.match(manifest.description, /macOS-compatible/i)
  assert.match(manifest.description, /study workstation/i)
  const readme = readFileSync(new URL('../README.md', import.meta.url), 'utf8')
  const intro = readFileSync(new URL('../INTRODUCTION.md', import.meta.url), 'utf8')
  for (const doc of [readme, intro]) {
    assert.match(doc, /v1\.2\.0/)
    for (const feature of ['离线快照', '出勤', '.ics', '订阅', '下载库', '错题复习', 'Review PDF', 'Vibe Study', 'Outlook', 'DSH']) {
      assert.ok(doc.includes(feature), 'rewritten introduction missing feature: ' + feature)
    }
    assert.ok(doc.includes('自动订阅本节新增资料组'))
    assert.match(doc, /关闭规则.*不会取消|不会取消现有订阅/)
    assert.match(doc, /单独取消/)
    assert.match(doc, /旧版.*整节.*迁移|旧选择会迁移/)
  }
  assert.match(intro, /每个学习入口都会新建一条 DSH 对话/)
  assert.match(intro, /字段校验与原文证据核对/)
  assert.match(intro, /不宣称写入 Microsoft To Do/)
  assert.match(readme, /自动同步固定开启/)
  assert.match(readme, /不会擅自按教授.*格式或文件类型筛选/)
  assert.match(readme, /macOS/)
  assert.match(intro, /macOS/)
})
