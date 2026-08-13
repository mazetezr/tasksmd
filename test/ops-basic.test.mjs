import { test } from 'node:test'
import assert from 'node:assert/strict'
import { parseDocument, serialize, applyTask } from '../src/parse.mjs'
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

test('without a Managers section createFor is refused', () => {
  const doc = parseDocument('# Tasks\n\n## @edward\n- [ ] `#1` A\n', NOW)
  assert.throws(
    () => createFor(doc, { assignee: '@maria', title: 'B', actor: '@edward' }, NOW),
    error => error instanceof OpError && error.message === 'no managers declared; run `manager @name` first',
  )
})

test('declaring the first manager unblocks createFor for them', () => {
  const doc = parseDocument('# Tasks\n\n## @edward\n- [ ] `#1` A\n', NOW)
  doc.managers.push('@edward') // the effect of running `manager @edward`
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

test('a task returned by addTask survives a round-trip through applyTask', () => {
  const doc = parseDocument('# Tasks\n\n## @edward\n- [ ] `#1` A\n', NOW)
  const task = addTask(doc, { section: '@edward', title: 'B' }, NOW)
  task.status = '~'
  task.startedAt = NOW
  task.segmentStart = NOW
  applyTask(doc, task, NOW)
  assert.match(serialize(doc), new RegExp(`- \\[~\\] \`#${task.id}\` B`))
  assert.ok(Object.keys(doc.lines).every(k => !isNaN(Number(k))))
})

test('a task returned by createFor has the assignee section set on it', () => {
  const doc = parseDocument('# Tasks\n\n## @edward\n- [ ] `#1` A\n', NOW)
  doc.managers.push('@edward')
  const task = createFor(doc, { assignee: '@maria', title: 'B', actor: '@edward' }, NOW)
  assert.equal(task.section, '@maria')
})

test('createFor with no assignee throws OpError', () => {
  const doc = parseDocument('# Tasks\n\n## @edward\n- [ ] `#1` A\n', NOW)
  assert.throws(
    () => createFor(doc, { title: 'B', actor: '@edward' }, NOW),
    OpError,
  )
})
