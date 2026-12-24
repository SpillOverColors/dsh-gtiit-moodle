import { launchBrowser } from '../base/lib/external-browser.js'
import { MOODLE_ROOT } from './auth-paths.mjs'
import { setTimeout as wait } from 'node:timers/promises'

const course = /^https:\/\/webwork\.technion\.ac\.il\/webwork2\/GTIIT_(\d{8})_[A-Za-z0-9._-]+\/$/

// Runs in the course frame. Only return rendered assignment names and deadlines.
export function visibleAssignments(code) {
  if (location.origin !== 'https://webwork.technion.ac.il' ||
      !location.pathname.startsWith('/webwork2/GTIIT_' + code + '_') || document.readyState !== 'complete') return
  const visible = el => el?.checkVisibility({visibilityProperty:true, opacityProperty:true})
  const text = el => visible(el) ? el.innerText.replace(/\s+/g,' ').trim() : ''
  const list = document.querySelector('#set-list-container')
  const rows = []
  if (visible(list)) {
    const sets = [...list.querySelectorAll('li[data-set-status]')].filter(visible)
    if (!sets.length && !/\bno (?:open )?(?:assignments|sets)\b/i.test(text(list))) return
    for (const set of sets) {
      if (!['open','reduced'].includes(set.dataset.setStatus)) continue
      const name = text(set.querySelector('a.fw-bold, [dir="ltr"] a'))
      const due = [...set.querySelectorAll('.font-sm')].map(text).find(t => /\bdue\b|deadline|closes?\b/i.test(t))
      if (!name || !due) return
      if (!/completed|closed|past due/i.test(due)) rows.push({name,due})
    }
  } else {
    for (const table of document.querySelectorAll('table')) {
      const heads = [...table.querySelectorAll('tr:first-child th')].map(text)
      const title = heads.findIndex(t => /^(assignment|set|homework|problem set)/i.test(t))
      const deadline = heads.findIndex(t => /^(due|deadline|close)/i.test(t))
      if (title < 0 || deadline < 0) continue
      for (const row of table.rows) {
        if (!visible(row) || !row.querySelector('td') || /completed|closed|past due|not yet open/i.test(text(row))) continue
        const name = text(row.cells[title]), due = text(row.cells[deadline])
        if (!name || !due) return
        rows.push({name,due:'Due ' + due})
      }
    }
    if (!rows.length) return
  }
  return {coursePath:location.pathname, rows}
}

export function moodleBrowser(launch = launchBrowser) {
  let session, login, verified
  async function tab() {
    if (!session) {
      const current = session = launch('Moodle')
      const reset = () => { if (current === session) session = login = verified = undefined }
      current.then(ctx => ctx.on('close',reset),reset)
    }
    const ctx = await session
    const [first] = ctx.pages()
    return first?.url() === 'about:blank' ? first : ctx.newPage()
  }
  async function open(url, auth = false) {
    const page = auth && login && !login.isClosed() ? login : await tab()
    if (auth) { login = page; verified = undefined }
    await page.bringToFront()
    await page.goto(url,{waitUntil:'commit',timeout:18000})
  }
  async function read(entry, profile, progress) {
    const page = await tab()
    const pages = new Set()
    function track(p) { pages.add(p); p.on('popup',track) }
    track(page)
    try {
      if (verified !== profile.userid) {
        await page.goto(MOODLE_ROOT+'/my/',{waitUntil:'domcontentloaded',timeout:30000})
        const until = Date.now()+240000
        let waiting = false
        for (;;) {
          if (page.isClosed() || Date.now()>until) throw Error('login')
          if (page.url().startsWith(MOODLE_ROOT+'/my/')) {
            const match = await page.evaluate(({userid,fullname}) => {
              const menu = document.querySelector('.usermenu, #user-menu-toggle')
              if (!menu) return null
              const user = menu.querySelector('img.userpicture')?.src.match(/\/user\/icon\/[^/]+\/(\d+)/)?.[1]
              if (user) return Number(user) === Number(userid)
              return !!fullname && [menu.innerText,menu.querySelector('img')?.alt].some(t => t?.includes(fullname))
            },{userid:profile.userid,fullname:profile.fullname}).catch(()=>null)
            if (match === false) throw Error('account')
            if (match) break
          }
          if (!waiting) { progress('login'); waiting = true }
          await wait(800)
        }
        verified = profile.userid
        progress('reading')
        if (login && login !== page) await login.close().catch(()=>{})
        login = undefined
      }
      await page.goto(entry.url,{waitUntil:'commit',timeout:30000})
      const until = Date.now()+45000
      let clicked = false, previous
      while (Date.now()<until && [...pages].some(p=>!p.isClosed())) {
        for (const p of pages) {
          for (const frame of p.frames()) {
            const path = frame.url().split(/[?#]/,1)[0]
            if (path.startsWith(MOODLE_ROOT+'/login/') || path.startsWith('https://login.microsoftonline.com/')) throw Error('login')
            const match = path.match(course)
            if (match) {
              if (match[1] !== entry.courseCode) throw Error('course')
              if (frame.parentFrame() && !await (await frame.frameElement()).isVisible()) continue
              const data = await frame.evaluate(visibleAssignments,entry.courseCode).catch(()=>null)
              if (data && JSON.stringify(data) === previous) return data
              previous = JSON.stringify(data)
            } else if (!clicked && p === page && frame === page.mainFrame() && frame.url() === entry.url) {
              const button = page.getByRole('button',{name:/^(?:launch(?: activity| tool)?|open in new window|continue|启动活动|继续)$/i}).first()
              if (await button.isVisible()) {
                clicked = true
                await button.click({timeout:5000})
              }
            }
          }
        }
        await wait(400)
      }
      throw Error('timeout')
    } finally {
      verified = undefined
      await Promise.all([...pages].map(p=>p.close().catch(()=>{})))
    }
  }
  function close() {
    const current = session
    session = login = verified = undefined
    return current?.then(ctx=>ctx.close()).catch(()=>{})
  }
  return {open,read,close}
}
