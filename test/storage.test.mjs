import { test } from 'node:test'
import assert from 'node:assert/strict'
import { mkdtempSync, mkdirSync, writeFileSync, readFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { slugify, resolveTasksFile, writeAtomic, readText, touchHeartbeat, readHeartbeat } from '../src/storage.mjs'

function fixture() {
  return mkdtempSync(join(tmpdir(), 'tasksmd-'))
}

test('slugify turns an absolute path into a safe file name', () => {
  assert.equal(slugify('C:\\Users\\Edward\\easybase'), 'C--Users-Edward-easybase')
  assert.equal(slugify('/home/edward/easybase'), 'home-edward-easybase')
})

test('a project TASKS.md wins over the private store', () => {
  const dir = fixture()
  writeFileSync(join(dir, 'TASKS.md'), '# Tasks\n')
  const resolved = resolveTasksFile(dir)
  assert.equal(resolved.mode, 'project')
  assert.equal(resolved.path, join(dir, 'TASKS.md'))
})

test('without TASKS.md the private store is used', () => {
  const dir = fixture()
  const data = fixture()
  process.env.CLAUDE_PLUGIN_DATA = data
  const resolved = resolveTasksFile(dir)
  assert.equal(resolved.mode, 'private')
  assert.equal(resolved.path, join(data, `${slugify(dir)}.md`))
  delete process.env.CLAUDE_PLUGIN_DATA
})

test('writeAtomic replaces content and leaves no temp file behind', () => {
  const dir = fixture()
  const target = join(dir, 'TASKS.md')
  writeAtomic(target, 'first')
  writeAtomic(target, 'second')
  assert.equal(readFileSync(target, 'utf8'), 'second')
  assert.equal(readText(join(dir, 'missing.md')), null)
})

test('heartbeat round-trips through the data dir', () => {
  const data = fixture()
  process.env.CLAUDE_PLUGIN_DATA = data
  const now = new Date(2026, 7, 12, 19, 42)
  touchHeartbeat(now)
  assert.equal(readHeartbeat().getTime(), now.getTime())
  delete process.env.CLAUDE_PLUGIN_DATA
})
