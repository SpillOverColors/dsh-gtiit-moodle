import test from 'node:test'
import assert from 'node:assert/strict'
import vm from 'node:vm'
import { randomUUID } from 'node:crypto'
import { mkdtemp, readFile, readdir, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join, dirname } from 'node:path'
import { execFileSync } from 'node:child_process'
import { createService, DEFAULT_SITE_URL } from '../index.js'
import { renderLectureDocument } from '../lib/lecture-pdf.js'

const fixture = '# 量子化学 Quantum Chemistry\n\n## 波函数\nψ(x) and energy E = ℏω.\n\n```js\n# literal\n<markup>\n```'
const source = await readFile(new URL('../client.js', import.meta.url), 'utf8')

async function service(options = {}) {
  const root = await mkdtemp(join(tmpdir(), 'gtiit-lecture-test-'))
  const payload = { siteUrl: DEFAULT_SITE_URL, profile: {}, token: randomUUID() }
  const host = createService({
    config: { downloadDir: root }, settingsFile: join(root, 'not-present.json'),
    credentials: { readRecord: async () => ({ kind: 'grant', payload }) },
    fetchImpl: () => assert.fail('unexpected network request'), ...options,
  })
  async function route(body, extra = {}) {
    const req = { method: 'POST', url: '/gtiit/api/lecture/export-pdf',
      headers: { 'content-type': 'application/json', 'x-dsh-gtiit-client': '1' }, body, ...extra }
    const res = { writeHead(code) { this.status = code }, end(json) { this.body = JSON.parse(json) } }
    await host.handle(req, res)
    return res
  }
  return { root, route, cleanup: () => rm(root, { recursive: true, force: true }) }
}

// Run the shipped client bundle/registration; invoke the same component handler
// as the completed-turn button. No conversation history, actual files or account.
function client(post, withTurnSlot = true) {
  const slots = new Map()
  const React = {
    createElement: (type, props, ...children) => ({ type, props, children }),
    useState: (initial) => [initial, () => {}],
  }
  const window = { __ModuleLoader__: { load: ({ factory }) => factory(() => React).apply({
    inject() {},
    slots: { inject(name, fn) { if (withTurnSlot || name !== 'conversation.chat.turnTail') fn() },
      register(spec, component) { slots.set(spec.name, component) } },
  }) } }
  vm.runInNewContext(source, { window, fetch: post })
  return slots
}

const reason = kind => ({ seq: 10, data: { reason: { kind } } })
function owner(blocks, { kind = 'completed', seq = 9, id = 'm1', marked = true, branchUnavailable = false, extra, status = 'closed' } = {}) {
  const closing = { finalNode: { seq: 9, messageId: id }, blocks }
  const tail = { turn: 1, seq: 10, closing, branchUnavailable }
  const turn = { turn: 1, status, end: reason(kind), data: new Map([['turn-tail', tail]]) }
  const rpcId = (marked ? 'gtiit-lecture:' : '') + randomUUID()
  const nodes = new Map([['u1', { kind: 'user', data: { source: { kind: 'user', rpcId },
    content: [{ type: 'text', text: '【GTIIT 复习讲义】\\nmarker alone must not work' }] } }]])
  if (extra) nodes.set('extra', extra)
  const useChat = select => select({ locations: { getTurn: n => n === 1 ? [...nodes.keys()] : [] }, nodes })
  return { owner: { turn, seq, openFile() {} }, standard: { useChat } }
}
function render(action, { owner, standard }) {
  const element = action({ ...standard, ...owner })
  return element ? element.type(element.props) : null
}

test('completed response button sends only its visible text and saves separate files', async () => {
  const printed = []
  const s = await service({ printPdf: async (html, path) => {
    printed.push(html)
    await writeFile(path, Buffer.concat([Buffer.from('%PDF-1.7'), Buffer.alloc(600)]))
  } })
  try {
    const saved = []
    const slots = client(async (url, init) => {
      assert.equal(url, '/gtiit/api/lecture/export-pdf')
      const body = JSON.parse(init.body)
      assert.deepEqual(body, { text: fixture })
      const res = await s.route(body)
      assert.equal(res.status, 200)
      saved.push(res.body.path)
      return { ok: true, json: () => res.body }
    })
    const action = slots.get('conversation.chat.turnTail')
    const reply = render(action, owner([{ kind: 'reasoning', text: 'NOT IN PDF' }, { kind: 'text', text: fixture }, { kind: 'tool', text: 'NOT IN PDF' }]))
    const btn = reply.type(reply.props).children[0]
    assert.equal(btn.children[0], '导出讲义 PDF')
    await btn.props.onClick()
    await btn.props.onClick()
    assert.equal(saved.length, 2)
    assert.notEqual(saved[0], saved[1])
    assert.equal(dirname(dirname(saved[0])), s.root)
    assert.equal((await readFile(saved[0])).subarray(0, 5).toString(), '%PDF-')
    assert.match(printed[0], /<h1>量子化学 Quantum Chemistry<\/h1>/)
    assert.match(printed[0], /<pre># literal\n&lt;markup&gt;<\/pre>/)
    assert.doesNotMatch(printed[0], /NOT IN PDF/)
  } finally { await s.cleanup() }
})

test('incomplete, unsupported, wrong-sequence and non-text replies are not exported', () => {
  const action = client(() => assert.fail()).get('conversation.chat.turnTail')
  const visible = [{ kind: 'text', text: 'not ready' }]
  for (const input of [{}, owner([]), owner([{ kind: 'reasoning', text: 'not for export' }]),
    owner(visible, { kind: 'interrupted' }), owner(visible, { kind: 'max-tokens' }),
    owner(visible, { marked: false }), owner(visible, { branchUnavailable: true }),
    owner(visible, { status: 'open' }), owner(visible, { kind: 'aborted' }), owner(visible, { kind: 'error' }),
    owner(visible, { extra: { kind: 'user' } }), owner(visible, { extra: { kind: 'steering' } }),
    owner(visible, { extra: { kind: 'tool', anchorSeq: 9.5 } }), { owner: owner(visible).owner }, owner(visible, { seq: 8 }), owner(visible, { id: '' })]) assert.equal(render(action, input), null)
  assert.ok(client(() => assert.fail(), false).get('main'))
})

test('missing grant and concurrent prints do not create additional files', async () => {
  const signedOut = await service({ credentials: { readRecord: async () => undefined } })
  try {
    assert.equal((await signedOut.route({ text: fixture })).status, 401)
    assert.deepEqual(await readdir(signedOut.root), [])
  } finally { await signedOut.cleanup() }

  let pending, release, started = false
  const ready = new Promise(resolve => { pending = resolve })
  const printing = new Promise(resolve => { release = resolve })
  const s = await service({ printPdf: async (_, path) => {
    assert.equal(started, false)
    started = true
    pending()
    await printing
    await writeFile(path, '%PDF-' + ' '.repeat(600))
  } })
  const first = s.route({ text: fixture })
  try {
    await Promise.race([ready, first.then(() => assert.fail('print never started'))])
    assert.equal((await s.route({ text: fixture })).status, 409)
    assert.equal((await readdir(s.root)).length, 1)
  } finally {
    release()
    await first
    await s.cleanup()
  }
  assert.equal((await first).status, 200)
})

test('export is same-origin, bounded, inert and ignores output paths', async () => {
  const s = await service({ printPdf: async () => { throw Error('browser unavailable') } })
  try {
    assert.equal((await s.route({ text: ' ' })).status, 400)
    assert.equal((await s.route({ text: '汉'.repeat(100000) })).status, 413)
    assert.equal((await s.route({ text: fixture }, { method: 'GET' })).status, 405)
    assert.equal((await s.route({ text: fixture }, { headers: {} })).status, 403)
    assert.equal((await s.route({ text: fixture, path: '/not-used' })).status, 500)
    assert.deepEqual(await readdir(s.root), [])
    const html = renderLectureDocument('# <tag>\n\n<img src="https://example.invalid/picture">')
    assert.match(html, /default-src 'none'/)
    assert.doesNotMatch(html, /<img|<tag>/)
    assert.match(html, /&lt;img/)
  } finally { await s.cleanup() }
})

test('real Chromium: paginated PDF retains first and last bilingual paragraphs',
  { skip: !process.env.GTIIT_PDF_BROWSER || !process.env.GTIIT_TEST_PDF_TOOLS },
  async () => {
    const s = await service()
    try {
      const text = fixture + '\n\n' + Array.from({ length: 120 }, (_, n) => '## Section ' + n + '\n例题 Example: wave energy.').join('\n\n') + '\n\n最后一页 End of lecture.'
      const res = await s.route({ text })
      assert.equal(res.status, 200, res.body.error)
      assert.equal((await readFile(res.body.path)).subarray(0, 5).toString(), '%PDF-')
      const extracted = execFileSync('pdftotext', ['-enc', 'UTF-8', res.body.path, '-'], { encoding: 'utf8' })
      const pages = extracted.split('\f').filter(page => page.trim())
      assert.ok(pages.length >= 2)
      assert.match(pages[0], /量子化学/)
      assert.match(pages.at(-1), /最后一页/)
      assert.deepEqual([...extracted.matchAll(/Section\s+(\d+)/g)].map(m => Number(m[1])),
        Array.from({ length: 120 }, (_, i) => i))
    } finally { await s.cleanup() }
  })
