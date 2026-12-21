import test from 'node:test'
import assert from 'node:assert/strict'
import { mkdtemp, mkdir, readFile, rm, stat, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'

import { createService } from '../index.js'
import { findMissingDownloadRecords } from '../lib/downloads.js'

function record(name, path) {
  return {
    url: 'https://moodle.gtiit.edu.cn/moodle/pluginfile.php/1/' + name,
    name,
    path,
    courseId: 1,
    courseName: 'Physics 1',
    term: '2026-27 学年 1 学期',
    category: 'lecture',
    format: 'pdf',
    sectionName: 'Week 1',
    moduleName: 'Notes',
    bytes: 12,
    downloadedAt: 100,
  }
}

test('download reconciliation finds only regular files inside the current download root', async (t) => {
  const temp = await mkdtemp(join(tmpdir(), 'gtiit-downloads-'))
  t.after(() => rm(temp, { recursive: true, force: true }))
  const root = join(temp, 'GTIIT Moodle')
  await mkdir(join(root, 'Physics', 'Week 1'), { recursive: true })
  await writeFile(join(root, 'Physics', 'Week 1', 'notes.pdf'), 'present')
  await writeFile(join(temp, 'outside.pdf'), 'outside')

  const present = record('notes.pdf', 'Physics/Week 1/notes.pdf')
  const missing = record('deleted.pdf', 'Physics/Week 1/deleted.pdf')
  const directory = record('Physics', 'Physics')
  const outside = record('outside.pdf', '../outside.pdf')
  const absolute = record('outside.pdf', join(temp, 'outside.pdf'))
  const malformed = record('broken.pdf', '')

  const gone = await findMissingDownloadRecords(root, [present, missing, directory, outside, absolute, malformed])

  assert.equal(gone.includes(present), false)
  for (const item of [missing, directory, outside, absolute, malformed]) assert.equal(gone.includes(item), true)
  assert.equal((await stat(join(root, 'Physics', 'Week 1', 'notes.pdf'))).isFile(), true)
  assert.deepEqual(await findMissingDownloadRecords(root, []), [])
})

test('a missing download root marks saved records as missing', async (t) => {
  const temp = await mkdtemp(join(tmpdir(), 'gtiit-downloads-'))
  t.after(() => rm(temp, { recursive: true, force: true }))
  const saved = [record('notes.pdf', 'Physics/notes.pdf')]
  assert.deepEqual(await findMissingDownloadRecords(join(temp, 'removed-root'), saved), saved)
})

test('getLibrary prunes deleted files from memory and the settings file, then stays stable', async (t) => {
  const temp = await mkdtemp(join(tmpdir(), 'gtiit-library-'))
  t.after(() => rm(temp, { recursive: true, force: true }))
  const root = join(temp, 'downloads')
  const settingsFile = join(temp, 'gtiit-settings.json')
  await mkdir(join(root, 'Physics'), { recursive: true })
  await writeFile(join(root, 'Physics', 'notes.pdf'), 'present')
  const kept = record('notes.pdf', 'Physics/notes.pdf')
  const deleted = record('deleted.pdf', 'Physics/deleted.pdf')
  const folder = record('Handouts', 'Physics')
  await writeFile(settingsFile, JSON.stringify({ downloadDir: root, downloads: [kept, deleted, folder] }), 'utf8')

  const service = createService({
    config: { siteUrl: 'https://moodle.gtiit.edu.cn/moodle' },
    credentials: {
      readRecord: async () => undefined,
      modifyRecord: async () => undefined,
      deleteRecord: async () => undefined,
    },
    settingsFile,
  })

  const first = await service.getLibrary()
  assert.equal(first.removed, 2)
  assert.deepEqual(first.downloads.map((item) => item.url), [kept.url])
  assert.equal(first.root, root)
  const persisted = JSON.parse(await readFile(settingsFile, 'utf8'))
  assert.deepEqual(persisted.downloads.map((item) => item.url), [kept.url])
  assert.deepEqual(persisted.removedDownloads, [deleted.url, folder.url])

  const second = await service.getLibrary()
  assert.equal(second.removed, 0)
  assert.deepEqual(second.downloads.map((item) => item.url), [kept.url])
})

test('deleted downloads stay suppressed until the user re-selects their subscription', async (t) => {
  const temp = await mkdtemp(join(tmpdir(), 'gtiit-reacquire-'))
  t.after(() => rm(temp, { recursive: true, force: true }))
  const root = join(temp, 'downloads')
  const settingsFile = join(temp, 'gtiit-settings.json')
  await mkdir(root, { recursive: true })
  const deleted = record('deleted.pdf', 'Physics/deleted.pdf')
  const unitId = 'folder:physics'
  await writeFile(settingsFile, JSON.stringify({
    downloadDir: root,
    downloads: [deleted],
    subscriptions: {
      explicitOnly: true,
      overrides: {},
      updatedAt: 1,
      units: [{ id: unitId, courseId: 1, kind: 'folder', title: 'Physics', files: [{ url: deleted.url, name: deleted.name }] }],
    },
  }), 'utf8')
  const credentials = {
    readRecord: async () => ({
      kind: 'grant',
      payload: {
        token: 'test-token',
        siteUrl: 'https://moodle.gtiit.edu.cn/moodle',
        profile: { userid: 1, username: 'test', fullname: 'Test User' },
      },
    }),
    modifyRecord: async () => undefined,
    deleteRecord: async () => undefined,
  }
  const service = createService({
    config: { siteUrl: 'https://moodle.gtiit.edu.cn/moodle' },
    credentials,
    settingsFile,
  })

  assert.equal((await service.getLibrary()).removed, 1)
  assert.deepEqual(JSON.parse(await readFile(settingsFile, 'utf8')).removedDownloads, [deleted.url])

  // Re-ticking the subscription is an explicit request to download it again.
  const subscriptions = await service.updateSubscription({ unitId, selected: true })
  assert.equal(subscriptions.units.find((unit) => unit.id === unitId).selected, true)
  assert.deepEqual(JSON.parse(await readFile(settingsFile, 'utf8')).removedDownloads, [])
})
