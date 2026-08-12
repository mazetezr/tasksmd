import { test } from 'node:test'
import assert from 'node:assert/strict'
import { parseDocument, serialize } from '../src/parse.mjs'
import { nextId, addTask, createFor, OpError } from '../src/ops.mjs'

const NOW = new Date(2026, 7, 12, 18, 0)

test('ids continue past every existing task including finished ones', () => {
  const doc = parseDocument([
    '## @edward',
    '- [ ] `#3` A',
    '- [x] `#71` B — Aug 10 09:00 → 10:00 · total 1h',
  ].join('\n'), NOW)
  assert.equal(nextId(doc), 72)
})

test('the first task in an empty file gets id 1', () => {
  assert.equal(nextId(parseDocument('# Tasks\n', NOW)), 1)
})

test('add puts the task into the given section', () => {
  const doc = parseDocument('# Tasks\n\n## @edward\n- [ ] `#1` A\n', NOW)
  const task = addTask(doc, { section: '@edward', title: 'B' }, NOW)
  assert.equal(task.id, 2)
  assert.match(serialize(doc), /## @edward\n- \[ \] `#1` A\n- \[ \] `#2` B/)
})

test('without a Managers section anyone may assign', () => {
  const doc = parseDocument('# Tasks\n\n## @edward\n- [ ] `#1` A\n', NOW)
  const task = createFor(doc, { assignee: '@maria', title: 'B', actor: '@edward' }, NOW)
  assert.equal(task.id, 2)
  assert.match(serialize(doc), /## @maria\n- \[ \] `#2` B/)
})

test('with a Managers section only managers may assign', () => {
  const doc = parseDocument([
    '# Tasks', '', '## Managers', '@edward', '', '## @maria', '- [ ] `#1` A',
  ].join('\n'), NOW)

  assert.throws(
    () => createFor(doc, { assignee: '@maria', title: 'B', actor: '@maria' }, NOW),
    OpError,
  )
  const task = createFor(doc, { assignee: '@maria', title: 'B', actor: '@edward' }, NOW)
  assert.equal(task.id, 2)
})
