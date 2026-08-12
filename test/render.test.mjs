import { test } from 'node:test'
import assert from 'node:assert/strict'
import { parseDocument, renderTask, applyTask, insertTask, serialize } from '../src/parse.mjs'

const NOW = new Date(2026, 7, 12, 18, 0)

test('each status renders its own timing shape', () => {
  const base = { id: 7, title: 'Do it', accumulatedMs: 0, pauses: 0,
                 startedAt: null, segmentStart: null, pausedAt: null, finishedAt: null, indent: '' }

  assert.equal(renderTask({ ...base, status: ' ' }, NOW),
    '- [ ] `#7` Do it')

  assert.equal(renderTask({ ...base, status: '~',
    startedAt: new Date(2026, 7, 12, 14, 30),
    accumulatedMs: 75 * 60e3,
    segmentStart: new Date(2026, 7, 12, 17, 0) }, NOW),
    '- [~] `#7` Do it — started Aug 12 14:30 · 1h 15m · running since 17:00')

  assert.equal(renderTask({ ...base, status: '-',
    startedAt: new Date(2026, 7, 12, 9, 0),
    accumulatedMs: 130 * 60e3,
    pausedAt: new Date(2026, 7, 12, 11, 10) }, NOW),
    '- [-] `#7` Do it — started Aug 12 09:00 · 2h 10m · paused at 11:10')

  assert.equal(renderTask({ ...base, status: 'x',
    startedAt: new Date(2026, 7, 10, 9, 0),
    finishedAt: new Date(2026, 7, 10, 14, 20),
    accumulatedMs: 190 * 60e3, pauses: 2 }, NOW),
    '- [x] `#7` Do it — Aug 10 09:00 → 14:20 · total 3h 10m · 2 pauses')
})

test('a date is printed on the far side only when the day differs', () => {
  const task = { id: 7, status: 'x', title: 'Do it', indent: '',
    startedAt: new Date(2026, 7, 10, 9, 0),
    finishedAt: new Date(2026, 7, 12, 14, 20),
    accumulatedMs: 60 * 60e3, pauses: 0, segmentStart: null, pausedAt: null }
  assert.equal(renderTask(task, NOW),
    '- [x] `#7` Do it — Aug 10 09:00 → Aug 12 14:20 · total 1h')
})

test('one pause is singular', () => {
  const task = { id: 7, status: 'x', title: 'Do it', indent: '',
    startedAt: new Date(2026, 7, 12, 9, 0),
    finishedAt: new Date(2026, 7, 12, 10, 0),
    accumulatedMs: 60 * 60e3, pauses: 1, segmentStart: null, pausedAt: null }
  assert.match(renderTask(task, NOW), / · 1 pause$/)
})

test('rewriting one task leaves every other byte alone', () => {
  const text = [
    '# Tasks',
    '',
    '<!-- a comment a human left -->',
    'Free-form note.',
    '',
    '## @edward',
    '- [ ] `#1` First',
    '- [ ] `#2` Second',
  ].join('\n')

  const doc = parseDocument(text, NOW)
  const task = doc.tasks.find(t => t.id === 1)
  task.status = '~'
  task.startedAt = new Date(2026, 7, 12, 10, 0)
  task.segmentStart = new Date(2026, 7, 12, 10, 0)
  applyTask(doc, task, NOW)

  const before = text.split('\n')
  const after = serialize(doc).split('\n')
  assert.equal(after.length, before.length)
  const changed = after.filter((line, i) => line !== before[i])
  assert.equal(changed.length, 1)
  assert.equal(changed[0], '- [~] `#1` First — started Aug 12 10:00 · 0m · running since 10:00')
})

test('inserting into a missing section creates it at the end', () => {
  const doc = parseDocument('# Tasks\n\n## @edward\n- [ ] `#1` First\n', NOW)
  insertTask(doc, '@maria', { id: 2, status: ' ', title: 'Second', indent: '',
    accumulatedMs: 0, pauses: 0, startedAt: null, segmentStart: null,
    pausedAt: null, finishedAt: null }, NOW)
  const out = serialize(doc)
  assert.match(out, /## @maria\n- \[ \] `#2` Second/)
  assert.match(out, /## @edward\n- \[ \] `#1` First/)
})
