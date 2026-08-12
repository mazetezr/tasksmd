import { test } from 'node:test'
import assert from 'node:assert/strict'
import { parseDocument } from '../src/parse.mjs'

const NOW = new Date(2026, 7, 12, 18, 0)

const SAMPLE = [
  '# Tasks',
  '',
  'Any free-form note a human wrote.',
  '',
  '## Managers',
  '@edward',
  '',
  '## Unassigned',
  '- [ ] `#5` Update README',
  '',
  '## @edward',
  '- [ ] `#71` Fix pagination — the offset one — in /api/realty',
  '- [~] `#23` Tests — started Aug 12 14:30 · 1h 15m · 3 pauses · running since 17:00',
  '- [-] `#12` Refactor auth — started Aug 12 09:00 · 2h 10m · paused at 11:10',
  '- [x] `#345` Migrate — Aug 10 09:00 → 14:20 · total 3h 10m · 2 pauses',
].join('\n')

test('sections are classified by their heading', () => {
  const doc = parseDocument(SAMPLE, NOW)
  assert.deepEqual(doc.sections.map(s => [s.name, s.kind]), [
    ['Managers', 'managers'],
    ['Unassigned', 'pool'],
    ['@edward', 'dev'],
  ])
  assert.deepEqual(doc.managers, ['@edward'])
})

test('a plain task carries no timing', () => {
  const doc = parseDocument(SAMPLE, NOW)
  const task = doc.tasks.find(t => t.id === 5)
  assert.equal(task.status, ' ')
  assert.equal(task.title, 'Update README')
  assert.equal(task.section, 'Unassigned')
  assert.equal(task.startedAt, null)
})

test('a dash inside the title does not start the timing block', () => {
  const doc = parseDocument(SAMPLE, NOW)
  const task = doc.tasks.find(t => t.id === 71)
  assert.equal(task.title, 'Fix pagination — the offset one — in /api/realty')
  assert.equal(task.startedAt, null)
})

test('a running task keeps start, accumulated time and current segment', () => {
  const doc = parseDocument(SAMPLE, NOW)
  const task = doc.tasks.find(t => t.id === 23)
  assert.equal(task.status, '~')
  assert.deepEqual(task.startedAt, new Date(2026, 7, 12, 14, 30))
  assert.equal(task.accumulatedMs, 75 * 60e3)
  assert.deepEqual(task.segmentStart, new Date(2026, 7, 12, 17, 0))
  assert.equal(task.pauses, 3)
})

test('a paused task records when it was paused', () => {
  const doc = parseDocument(SAMPLE, NOW)
  const task = doc.tasks.find(t => t.id === 12)
  assert.equal(task.status, '-')
  assert.equal(task.accumulatedMs, 130 * 60e3)
  assert.deepEqual(task.pausedAt, new Date(2026, 7, 12, 11, 10))
  // No `· <n> pauses` segment in this fixture: the count must default to zero
  // rather than fail to parse. Keeps the segment optional/backward compatible.
  assert.equal(task.pauses, 0)
})

test('a pause count and a dated mark can appear together', () => {
  // Inserting the pause-count group shifted every capture group after it
  // (the mark's date and time) further along in the regex. A dated mark
  // only shows up when the running/paused segment spans past midnight, so
  // this is the one case that would silently break if that shift were off
  // by one.
  const text = [
    '## @edward',
    '- [-] `#12` Refactor auth — started Aug 12 09:00 · 2h 10m · 2 pauses · paused at Aug 13 11:10',
  ].join('\n')
  const doc = parseDocument(text, NOW)
  const task = doc.tasks[0]
  assert.equal(task.pauses, 2)
  assert.equal(task.accumulatedMs, 130 * 60e3)
  assert.deepEqual(task.pausedAt, new Date(2026, 7, 13, 11, 10))
})

test('a finished task records the total and the pause count', () => {
  const doc = parseDocument(SAMPLE, NOW)
  const task = doc.tasks.find(t => t.id === 345)
  assert.equal(task.status, 'x')
  assert.deepEqual(task.startedAt, new Date(2026, 7, 10, 9, 0))
  assert.deepEqual(task.finishedAt, new Date(2026, 7, 10, 14, 20))
  assert.equal(task.accumulatedMs, 190 * 60e3)
  assert.equal(task.pauses, 2)
})

test('lines and line endings survive parsing', () => {
  const doc = parseDocument(SAMPLE, NOW)
  assert.equal(doc.eol, '\n')
  assert.equal(doc.lines[2], 'Any free-form note a human wrote.')
})
