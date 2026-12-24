import { PORTAL_API_BASE } from './portal.js'
import { launchBrowser } from './external-browser.js'

const portal = 'https://students.gtiit.edu.cn/'

// Runs in the dedicated Student tab. Project only fields rendered on these two views.
export function studentDOM(weekly) {
  if (location.origin !== 'https://students.gtiit.edu.cn' || location.search || location.hash ||
      location.pathname !== (weekly ? '/attendance' : '/')) return null
  function visible(el) {
    return !el.closest('[hidden],[aria-hidden="true"],[inert],script,style,template,noscript') &&
      el.checkVisibility({opacityProperty:true,visibilityProperty:true}) && el.getClientRects().length > 0
  }
  function text(el) {
    if (!visible(el)) return ''
    return Array.from(el.childNodes, node => node.nodeType === 3 ? node.nodeValue :
      node.nodeType === 1 ? text(node) : '').join(' ').replace(/\s+/g,' ').trim()
  }
  if (!document.body || document.querySelector('input[type=password]')) return null
  const items = Array.from(document.querySelectorAll('li,[role=listitem]')).filter(visible)
  function heading(pattern) {
    for (const el of document.querySelectorAll('h1,h2,h3,h4,h5,h6,p,span,div,strong,label')) {
      if (el.childElementCount > 4 || !Array.from(el.childNodes).some(node => node.nodeType === 3 && pattern.test(node.nodeValue))) continue
      const label = text(el)
      if (pattern.test(label)) return label
    }
  }
  if (weekly) {
    if (!heading(/Weekly Attendance Summary/i)) return null
    const date = Array.from(document.querySelectorAll('select,[role=combobox],.ng-value-label,.mat-mdc-select-value-text')).filter(visible)
      .map(el => el.tagName === 'SELECT' ? el.selectedOptions[0]?.label : text(el))
      .find(label => /^\d{4}-\d\d-\d\d$/.test(label?.trim()))
    const picker = Array.from(document.querySelectorAll('select')).find(el=>visible(el) && el.selectedOptions[0]?.label === date)
    const weeks = picker ? Array.from(picker.options).filter(o=>!o.disabled && !o.hidden && /^\d{4}-\d\d-\d\d$/.test(o.label)).map(o=>o.label) : []
    const loading = Array.from(document.querySelectorAll('[aria-busy=true], [role=progressbar], .spinner-border, .loading-spinner')).some(visible)
    return {week:date?.trim(),weeks,loading,rows:items.map(text).filter(row=>/^\d+(\.\d+)?\s*%/.test(row) && row.length < 500)}
  }
  const total = heading(/My Courses/i)?.match(/My Courses\s*\(Total of\s+[\d.]+\s+Credit Points?\)/i)?.[0]
  if (!total) return null
  const labels = items.map(text).filter(value=>/^(OVERALL GPA|SUCCESS RATE|ACCUMULATED CREDITS|COHORT RANK)[\s\d.%/—-]*$/i.test(value))
  const courses = Array.from(document.querySelectorAll('a'),text)
    .filter(row=>/^\d{8}\s.+\s[\d.]+\s+Credits?$/i.test(row) && row.length < 350)
  return {labels,total:total.replace(/\s+/g,' '),courses}
}

// Map the report's internal course numbers to the eight-digit codes shown in
// the browser, only after the displayed counts agree with the same week's data.
export function matchWeeklyReport(view, date, report) {
  if (!view || view.loading || view.week !== date || !Array.isArray(report)) return null
  const expected = new Map()
  for (const row of report) {
    if (!row?.courseName || typeof row.type !== 'string') return null
    const actual = Number(row.actualAttendances)
    const required = Number(row.requiredAttendances)
    if (row.actualAttendances == null || row.requiredAttendances == null ||
        !Number.isSafeInteger(actual) || !Number.isSafeInteger(required) || actual < 0 || required < 0) return null
    const types = expected.get(row.courseName) || new Map()
    const type = row.type.trim().toLowerCase()
    if (!type || types.has(type)) return null
    types.set(type, {type:row.type, actualAttendances:actual, requiredAttendances:required})
    expected.set(row.courseName, types)
  }
  if (!expected.size || view.rows.length !== expected.size) return null
  const result = []
  for (const text of view.rows) {
    const card = text.match(/^[\d.]+\s*%\s*(.+?)\s+(\d{8})\s+(.+)$/)
    if (!card) return null
    const [,courseName,courseCode,details] = card
    const types = expected.get(courseName)
    if (!types || result.some(row=>row.courseCode === courseCode)) return null
    const pairs = [...details.matchAll(/(\d+)\s*\/\s*(\d+)/g)]
    const labels = details.replace(/\d+\s*\/\s*\d+/g,' ').trim().split(/\s+/)
    if (pairs.length !== types.size || labels.length !== types.size) return null
    for (const [index,label] of labels.entries()) {
      const key = label.toLowerCase()
      const counts = types.get(key)
      if (!counts || Number(pairs[index][1]) !== counts.actualAttendances ||
          Number(pairs[index][2]) !== counts.requiredAttendances) return null
      result.push({courseCode,courseName,...counts})
      types.delete(key)
    }
    expected.delete(courseName)
  }
  return result
}

export function studentBrowser() {
  let context, page, firstReport, semester
  // Only the read-only weekly report produced by Student's own week selector.
  function waitForReport(week) {
    return page.waitForResponse(response => {
      if (!response.url().startsWith(PORTAL_API_BASE + '/attendance/weeklyreport?')) return false
      const params = new URL(response.url()).searchParams
      return (!week || params.get('week') === week) && !!params.get('semesterTechnion')
    }, {timeout:50000}).catch(()=>null)
  }
  return {
    async open(weekly) {
      if (!context) {
        context = await launchBrowser('Student')
        context.once('close',()=>{ context = page = null })
      }
      if (!page || page.isClosed()) page = context.pages()[0] || await context.newPage()
      await page.bringToFront()
      semester = null
      firstReport = weekly ? waitForReport() : null
      const response = await page.goto(portal + (weekly ? 'attendance' : ''), {waitUntil:'commit',timeout:45000})
      if (response?.status() === 403) return 'denied'
      if (response?.status() >= 400) return 'network'
    },
    async read(weekly) {
      if (!page || page.isClosed()) return {error:'closed'}
      const url = new URL(page.url())
      if (url.origin !== 'https://students.gtiit.edu.cn' || url.pathname !== (weekly ? '/attendance' : '/')) return null
      try { return await page.evaluate(studentDOM, weekly) }
      catch { return page.isClosed() ? {error:'closed'} : null }
    },
    async report(week) {
      if (page?.url() !== portal + 'attendance') return null
      let response
      if (firstReport) {
        response = await firstReport
        firstReport = null
      } else {
        if (!semester) return null
        const select = page.locator('select:visible').filter({has:page.locator('option', {hasText:week})})
        if (await select.count() !== 1) return null
        const pending = waitForReport(week)
        await select.selectOption({label:week},{timeout:3000})
        response = await pending
      }
      if (!response) throw new Error('timeout')
      if (page.url() !== portal + 'attendance') throw new Error('left page')
      if ([401,403].includes(response.status())) throw new Error('denied')
      if (response.status() === 429) {
        const value = await response.headerValue('retry-after')
        const retryMs = /^\d+$/.test(value) ? Number(value) * 1000 : Date.parse(value) - Date.now()
        throw Object.assign(new Error('HTTP 429'), {retryMs})
      }
      if (!response.ok()) throw new Error('HTTP '+response.status())
      const params = new URL(response.url()).searchParams
      if (params.get('week') !== week) throw new Error('wrong week')
      const term = params.get('semesterTechnion')
      if (semester && semester !== term) throw new Error('changed')
      semester = term
      const report = await response.json()
      const deadline = Date.now() + 25000
      let delay = 80
      while (Date.now() < deadline && page?.url() === portal + 'attendance') {
        const view = await page.evaluate(studentDOM, true)
        const rows = matchWeeklyReport(view, week, report)
        if (rows) return rows
        await new Promise(resolve => setTimeout(resolve, delay))
        delay = Math.min(800, delay * 2)
      }
      return null
    },
    async close() {
      firstReport = semester = null
      await context?.close().catch(()=>{})
    },
  }
}

export function parseStudentPage(page) {
  const total = page?.total?.match(/^My Courses \(Total of (\d+(?:\.\d+)?) Credit Points?\)$/i)
  if (!total || !Array.isArray(page.courses) || !Array.isArray(page.labels) || !page.labels.some(label=>/^OVERALL GPA/i.test(label))) return null
  const courses = new Map()
  for (const text of page.courses) {
    const row = text.match(/^(\d{8})\s+(.+?)\s+(\d+(?:\.\d+)?)\s+Credits?$/i)
    if (row) courses.set(row[1], {courseCode:row[1], courseName:row[2], credits:Number(row[3])})
  }
  const enrollments = [...courses.values()]
  if (Math.abs(enrollments.reduce((sum,row)=>sum+row.credits,0) - Number(total[1])) > 0.001) return null
  function metric(label) {
    const value = page.labels.find(text=>text.toUpperCase().startsWith(label))?.slice(label.length).trim()
    return /^\d+(?:\.\d+)?%?$/.test(value) ? parseFloat(value) : null
  }
  return { total:Number(total[1]), enrollments, profile:{
    gpa:metric('OVERALL GPA'), successRate:metric('SUCCESS RATE'),
    accumulatedCreditPoints:metric('ACCUMULATED CREDITS'), rank:metric('COHORT RANK'),
  } }
}

export function withAttendance(data, page) {
  if (!/^\d{4}-\d\d-\d\d$/.test(page?.week) || !Array.isArray(page.rows)) return null
  const enrollments = data.enrollments.map(course => {
    const key = (course.courseName + course.courseCode).replace(/\s/g,'').toUpperCase()
    const row = page.rows.map(text=>text.replace(/\s/g,'').toUpperCase())
      .find(text => text.replace(/^\d+(?:\.\d+)?%/,'').startsWith(key))
    const rate = row?.match(/^(\d+(?:\.\d+)?)%/)?.[1]
    return {...course, weekRate: Number(rate) <= 100 ? Number(rate) : null}
  })
  return enrollments.some(row=>row.weekRate !== null) ? {...data, enrollments, week:page.week} : null
}
