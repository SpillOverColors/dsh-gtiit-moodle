import test from 'node:test'
import assert from 'node:assert/strict'

import {
  DEFAULT_MAIL_ANALYSIS_SETTINGS,
  DSH_MAIL_ANALYSIS_MAX_TOKENS,
  DSH_MAIL_ANALYSIS_TIMEOUT_MS,
  analyzeMailLocally,
  analyzeOutlookMessages,
  analyzeOutlookMessagesWithDsh,
  buildDshMailAnalysisMessages,
  dshMailModelLabel,
  isLoopbackEndpoint,
  mailBodyFingerprint,
  normalizeMailAnalysisSettings,
  parseMailAnalysisJson,
  requestAiAnalysis,
  requestDshMailAnalysis,
  verifyAiAnalysis,
} from '../lib/mail-ai.js'
import { buildMailDigest } from '../lib/mail-digest.js'

const NOW = Date.parse('2026-12-19T08:00:00Z')
const BODY = 'Your assignment is due Friday. Please submit the report before 23:59 and reply to confirm. Bring your student card.'

function verifiedPayload() {
  return {
    summary: '作业周五截止，需提交报告并回复确认。',
    summaryEvidence: 'Your assignment is due Friday.',
    keyPoints: [{ text: '需要带学生证', evidence: 'Bring your student card.' }],
    actionItems: [{ text: '请回复确认', evidence: 'reply to confirm' }],
    deadlines: [{ text: '报告周五前提交', evidence: 'due Friday' }],
    needsReply: true,
  }
}

test('analysis settings default to offline local mode and sanitize endpoint secrets', () => {
  assert.equal(DEFAULT_MAIL_ANALYSIS_SETTINGS.provider, 'local')
  assert.equal(normalizeMailAnalysisSettings(undefined).provider, 'local')
  const bad = normalizeMailAnalysisSettings({ provider: 'openai-compatible', endpoint: 'http://user:pass@example.com/v1?key=secret#x' })
  assert.equal(bad.endpoint, DEFAULT_MAIL_ANALYSIS_SETTINGS.endpoint)
  assert.equal(normalizeMailAnalysisSettings({ provider: 'ollama', endpoint: 'http://127.0.0.1:11434/' }).endpoint, 'http://127.0.0.1:11434')
  assert.equal(isLoopbackEndpoint('http://localhost:11434'), true)
  assert.equal(isLoopbackEndpoint('https://example.com'), false)
})

test('local analysis is deterministic, extracts structure, and keeps evidence offline', () => {
  const result = analyzeMailLocally({ subject: 'Assignment', body: BODY, preview: 'Short preview' })
  assert.equal(result.source, 'local')
  assert.equal(result.verified, true)
  assert.match(result.summary, /due Friday/i)
  assert.ok(result.actionItems.some((item) => /reply to confirm/i.test(item)))
  assert.ok(result.deadlines.some((item) => /due Friday/i.test(item)))
  assert.equal(result.needsReply, true)
  assert.deepEqual(result, analyzeMailLocally({ subject: 'Assignment', body: BODY, preview: 'Short preview' }))
})

test('digest includes structured local analysis and body hash without storing full body or HTML', () => {
  const message = { id: 'm1', subject: 'Assignment due Friday', sender: 'teacher@gtiit.edu.cn', preview: 'See body', receivedAt: new Date(NOW - 1000).toISOString(), body: BODY, html: '<p>DO NOT STORE</p>' }
  const digest = buildMailDigest([message], { nowMs: NOW })
  const persisted = JSON.stringify(digest)
  assert.equal(digest.messages[0].analysis.source, 'local')
  assert.match(digest.messages[0].analysis.summary, /due Friday/i)
  assert.equal(digest.messages[0].analysis.verified, true)
  assert.equal(Object.hasOwn(digest.messages[0], 'body'), false)
  assert.equal(Object.hasOwn(digest.messages[0], 'html'), false)
  assert.equal(persisted.includes('DO NOT STORE'), false)
})

test('AI result accepts only clear schema with literal source evidence', () => {
  const result = verifyAiAnalysis(verifiedPayload(), { subject: 'Assignment', body: BODY, provider: 'ollama', model: 'qwen-test' })
  assert.equal(result.source, 'ollama')
  assert.equal(result.model, 'qwen-test')
  assert.deepEqual(result.actionItems, ['请回复确认'])
  assert.throws(() => verifyAiAnalysis({ ...verifiedPayload(), extra: true }, { subject: 'Assignment', body: BODY }), { code: 'ANALYSIS_SCHEMA' })
  assert.throws(() => verifyAiAnalysis({ ...verifiedPayload(), summaryEvidence: 'invented sentence' }, { subject: 'Assignment', body: BODY }), { code: 'ANALYSIS_EVIDENCE' })
  assert.throws(() => verifyAiAnalysis({ ...verifiedPayload(), keyPoints: [{ text: 'invented', evidence: 'not in email' }] }, { subject: 'Assignment', body: BODY }), { code: 'ANALYSIS_EVIDENCE' })
})

test('Ollama request uses loopback JSON API and rejects unsupported remote endpoint before fetch', async () => {
  let called = null
  const fetchImpl = async (url, options) => {
    called = { url, options }
    return { ok: true, async json() { return { message: { content: JSON.stringify(verifiedPayload()) } } } }
  }
  const result = await requestAiAnalysis({ settings: normalizeMailAnalysisSettings({ provider: 'ollama', model: 'test-model' }), subject: 'Assignment', body: BODY, fetchImpl })
  assert.equal(result.source, 'ollama')
  assert.equal(called.url, 'http://127.0.0.1:11434/api/chat')
  assert.equal(JSON.parse(called.options.body).model, 'test-model')
  let fetched = false
  await assert.rejects(requestAiAnalysis({ settings: normalizeMailAnalysisSettings({ provider: 'openai-compatible', endpoint: 'https://api.example.com/v1', allowRemote: false }), subject: 'x', body: BODY, fetchImpl: async () => { fetched = true } }), { code: 'REMOTE_NOT_ALLOWED' })
  assert.equal(fetched, false)
})

test('OpenAI-compatible request sends bearer key only to chosen endpoint and validates evidence', async () => {
  let called = null
  const result = await requestAiAnalysis({
    settings: normalizeMailAnalysisSettings({ provider: 'openai-compatible', endpoint: 'https://api.example.com/v1', allowRemote: true, model: 'vision-test' }),
    apiKey: 'fake-test-key', subject: 'Assignment', body: BODY,
    fetchImpl: async (url, options) => {
      called = { url, options }
      return { ok: true, async json() { return { choices: [{ message: { content: JSON.stringify(verifiedPayload()) } }] } } }
    },
  })
  assert.equal(called.url, 'https://api.example.com/v1/chat/completions')
  assert.equal(called.options.headers.authorization, 'Bearer fake-test-key')
  assert.equal(result.source, 'openai-compatible')
  assert.equal(result.model, 'vision-test')
})

test('AI failure falls back per message to local rules and cache never stores body text', async () => {
  const messages = [{ id: 'm1', sender: 'teacher@gtiit.edu.cn', subject: 'Assignment', preview: 'Short', receivedAt: new Date(NOW - 1000).toISOString(), body: BODY }]
  const settings = normalizeMailAnalysisSettings({ provider: 'ollama', model: 'test-model' })
  const fallback = await analyzeOutlookMessages(messages, { settings, fetchImpl: async () => ({ ok: false, status: 503 }) })
  assert.equal(fallback.byId.m1.source, 'local')
  assert.equal(fallback.byId.m1.fallback, true)
  assert.equal(fallback.warnings.length, 1)
  assert.match(fallback.warnings[0], /AI_FALLBACK/)
  let calls = 0
  const ok = await analyzeOutlookMessages(messages, { settings, fetchImpl: async () => { calls += 1; return { ok: true, async json() { return { message: { content: JSON.stringify(verifiedPayload()) } } } } } })
  assert.equal(ok.byId.m1.source, 'ollama')
  assert.equal(ok.cache[mailBodyFingerprint(BODY)].analysis.summary, '作业周五截止，需提交报告并回复确认。')
  assert.equal(Object.keys(ok.cache[mailBodyFingerprint(BODY)].analysis).includes('body'), false)
  await analyzeOutlookMessages(messages, { settings, cache: ok.cache, fetchImpl: async () => { calls += 10; throw new Error('must use cache') } })
  assert.equal(calls, 1)
})

function fakeDshStream(payload, options = {}) {
  return async function* stream(request) {
    if (options.throwOnStart) throw new Error('transport failed')
    options.seen = request
    const text = typeof payload === 'string' ? payload : JSON.stringify(payload)
    for (const part of [text.slice(0, 13), text.slice(13)]) yield { type: 'text-delta', text: part }
    yield { type: 'finish', reason: options.reason || { kind: 'stop' } }
  }
}

test('DSH mail analysis uses the selected conversation model and asks for Chinese translation with literal evidence', async () => {
  const capture = {}
  const payload = verifiedPayload()
  const result = await requestDshMailAnalysis({
    selection: { provider: 'provider-test', model: 'model-test', reasoningEffort: 'high' },
    stream: fakeDshStream('```json\n' + JSON.stringify(payload) + '\n```', capture),
    subject: 'Assignment', sender: 'teacher@example.invalid', preview: 'See body', body: BODY,
  })
  const seen = capture.seen
  assert.equal(seen.provider, 'provider-test')
  assert.equal(seen.model, 'model-test')
  assert.equal(seen.reasoningEffort, 'high')
  assert.equal(seen.maxTokens, DSH_MAIL_ANALYSIS_MAX_TOKENS)
  assert.ok(DSH_MAIL_ANALYSIS_MAX_TOKENS >= 6000)
  assert.ok(seen.signal instanceof AbortSignal)
  assert.equal(result.source, 'dsh')
  assert.equal(result.model, 'model-test')
  assert.equal(result.modelProvider, 'provider-test')
  assert.equal(result.summary, '作业周五截止，需提交报告并回复确认。')
  assert.equal(result.verified, true)
  assert.equal(dshMailModelLabel({ provider: 'provider-test', model: 'model-test' }), 'provider-test / model-test')
  const request = buildDshMailAnalysisMessages({ subject: 'Assignment', body: BODY })
  assert.match(request[0].content[0].text, /简体中文/)
  assert.match(request[0].content[0].text, /不可信数据/)
  assert.match(request[1].content[0].text, /Your assignment is due Friday/)
  assert.equal(DSH_MAIL_ANALYSIS_TIMEOUT_MS, 90000)
})

test('DSH mail output is fail-closed: invalid JSON, unsupported evidence, and model errors are not accepted', async () => {
  const selection = { provider: 'provider-test', model: 'model-test' }
  await assert.rejects(requestDshMailAnalysis({ selection, stream: fakeDshStream('not JSON'), subject: 'Assignment', body: BODY }), { code: 'ANALYSIS_PARSE' })
  await assert.rejects(requestDshMailAnalysis({ selection, stream: fakeDshStream({ ...verifiedPayload(), summaryEvidence: 'invented text' }), body: BODY }), { code: 'ANALYSIS_EVIDENCE' })
  await assert.rejects(requestDshMailAnalysis({ selection, stream: fakeDshStream(verifiedPayload(), { reason: { kind: 'error' } }), body: BODY }), { code: 'DSH_MODEL_ERROR' })
  await assert.rejects(requestDshMailAnalysis({ selection, stream: fakeDshStream(verifiedPayload(), { reason: { kind: 'max-tokens' } }), body: BODY }), { code: 'ANALYSIS_TRUNCATED' })
  await assert.rejects(requestDshMailAnalysis({ selection, stream: fakeDshStream('', { reason: { kind: 'stop' } }), body: BODY }), { code: 'ANALYSIS_EMPTY' })
  await assert.rejects(requestDshMailAnalysis({ selection, stream: fakeDshStream(verifiedPayload(), { throwOnStart: true }), body: BODY }), { code: 'DSH_MODEL_ERROR' })
  await assert.rejects(requestDshMailAnalysis({ selection: null, stream: fakeDshStream(verifiedPayload()), body: BODY }), { code: 'DSH_MODEL_UNAVAILABLE' })
  assert.deepEqual(parseMailAnalysisJson('prefix ' + JSON.stringify(verifiedPayload()) + ' suffix'), verifiedPayload())
})

test('DSH digest cache is keyed by exact selected model and keeps only validated summaries, never raw body', async () => {
  const messages = [{ id: 'm1', sender: 'teacher@gtiit.edu.cn', subject: 'Assignment', preview: 'Short', receivedAt: new Date(NOW - 1000).toISOString(), body: BODY }]
  let calls = 0
  const providersSeen = []
  const stream = async function* (request) {
    calls += 1
    providersSeen.push(request.provider)
    yield { type: 'text-delta', text: JSON.stringify(verifiedPayload()) }
    yield { type: 'finish', reason: { kind: 'stop' } }
  }
  const first = await analyzeOutlookMessagesWithDsh(messages, { selection: { provider: 'provider-test', model: 'model-test' }, stream })
  assert.equal(first.byId.m1.source, 'dsh')
  assert.equal(first.byId.m1.model, 'model-test')
  const persisted = JSON.stringify(first.cache)
  assert.equal(persisted.includes('Your assignment is due'), false)
  assert.equal(Object.keys(first.cache[mailBodyFingerprint(BODY)].analysis).includes('body'), false)
  const second = await analyzeOutlookMessagesWithDsh(messages, { selection: { provider: 'provider-test', model: 'model-test' }, stream, cache: first.cache })
  assert.equal(calls, 1)
  assert.equal(second.byId.m1.cached, true)
  const otherModel = await analyzeOutlookMessagesWithDsh(messages, { selection: { provider: 'provider-test', model: 'another-model' }, stream, cache: first.cache })
  assert.equal(calls, 2)
  assert.equal(otherModel.byId.m1.model, 'another-model')
  assert.equal(otherModel.byId.m1.cached, undefined)
  const beforeProviderChange = calls
  const otherProvider = await analyzeOutlookMessagesWithDsh(messages, { selection: { provider: 'another-provider', model: 'model-test' }, stream, cache: first.cache })
  assert.equal(calls, beforeProviderChange + 1)
  assert.equal(providersSeen.at(-1), 'another-provider')
  assert.equal(otherProvider.byId.m1.modelProvider, 'another-provider')
  assert.equal(otherProvider.byId.m1.cached, undefined)
  const failed = await analyzeOutlookMessagesWithDsh(messages, { selection: { provider: 'provider-test', model: 'model-test' }, cache: {}, stream: async function* () { yield { type: 'finish', reason: { kind: 'error' } } } })
  assert.equal(failed.byId.m1.source, 'local')
  assert.equal(failed.byId.m1.fallback, true)
  assert.equal(failed.byId.m1.fallbackReason, 'DSH_MODEL_ERROR')
  assert.match(failed.warnings[0], /DSH_FALLBACK/)
  assert.equal(Object.keys(failed.cache).length, 0)
})
