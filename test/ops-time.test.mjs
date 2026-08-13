import { test } from 'node:test'
import assert from 'node:assert/strict'
import { parseDocument, serialize, applyTask } from '../src/parse.mjs'
import { startTask, pauseTask, continueTask, finishTask, fixTask, activeTask, OpError } from '../src/ops.mjs'

const NOW = new Date(2026, 7, 12, 14, 30)
const at = (h, m) => new Date(2026, 7, 12, h, m)

function doc(...lines) {
  return parseDocument(['# Tasks', '', '## Unassigned', '- [ ] `#9` Pool task',
                        '', '## @edward', ...lines, '', '## @maria', '- [ ] `#8` Hers'].join('\n'), NOW)
}

test('starting a task marks it running from now', () => {
  const d = doc('- [ ] `#1` A')
  startTask(d, 1, { owner: '@edward' }, NOW)
  assert.match(serialize(d), /- \[~\] `#1` A — started Aug 12 14:30 · 0m · running since 14:30/)
})

test('starting a second task pauses the first', () => {
  const d = doc('- [ ] `#1` A', '- [ ] `#2` B')
  startTask(d, 1, { owner: '@edward' }, at(14, 30))
  const result = startTask(d, 2, { owner: '@edward' }, at(15, 45))
  assert.equal(result.paused.id, 1)
  assert.match(serialize(d), /- \[-\] `#1` A — started Aug 12 14:30 · 1h 15m · 1 pause · paused at 15:45/)
  assert.match(serialize(d), /- \[~\] `#2` B/)
})

test('starting a pool task moves it into your section', () => {
  const d = doc('- [ ] `#1` A')
  startTask(d, 9, { owner: '@edward' }, NOW)
  const out = serialize(d)
  assert.match(out, /## @edward\n[\s\S]*- \[~\] `#9` Pool task/)
  assert.doesNotMatch(out, /## Unassigned\n- \[~\] `#9`/)
})

test('starting a section-less task is treated like a pool task and moves under the owner', () => {
  const d = parseDocument(['# Tasks', '', '- [ ] `#1` Orphan', '', '## @edward', '- [ ] `#2` A'].join('\n'), NOW)
  startTask(d, 1, { owner: '@edward' }, NOW)
  const task = d.tasks.find(t => t.id === 1)
  assert.equal(task.section, '@edward')
  assert.equal(task.status, '~')
  assert.match(serialize(d), /## @edward\n[\s\S]*- \[~\] `#1` Orphan/)
})

test("starting someone else's task is refused", () => {
  const d = doc('- [ ] `#1` A')
  assert.throws(() => startTask(d, 8, { owner: '@edward' }, NOW), OpError)
})

test('pause accumulates the segment', () => {
  const d = doc('- [ ] `#1` A')
  startTask(d, 1, { owner: '@edward' }, at(14, 30))
  pauseTask(d, { owner: '@edward' }, at(15, 45))
  assert.match(serialize(d), /· 1h 15m · 1 pause · paused at 15:45/)
  assert.equal(activeTask(d, '@edward'), null)
})

test('continue starts a new segment and keeps the accumulated time', () => {
  const d = doc('- [ ] `#1` A')
  startTask(d, 1, { owner: '@edward' }, at(14, 30))
  pauseTask(d, { owner: '@edward' }, at(15, 45))
  continueTask(d, 1, { owner: '@edward' }, at(17, 0))
  assert.match(serialize(d), /started Aug 12 14:30 · 1h 15m · 1 pause · running since 17:00/)
})

test('finish totals the segments and counts the pauses', () => {
  const d = doc('- [ ] `#1` A')
  startTask(d, 1, { owner: '@edward' }, at(9, 0))
  pauseTask(d, { owner: '@edward' }, at(11, 10))
  continueTask(d, 1, { owner: '@edward' }, at(13, 0))
  finishTask(d, 1, { owner: '@edward' }, at(14, 20))
  assert.match(serialize(d),
    /- \[x\] `#1` A — Aug 12 09:00 → 14:20 · total 3h 30m · 1 pause/)
})

// Regression guard for the defect this fix addresses: the CLI is one process
// per command, so a pause count that lives only on the in-memory task object
// (and not in the file) is lost the moment the process exits. Reproduce that
// here by re-parsing and re-serializing between every single command, exactly
// as separate CLI invocations would -- nothing may be carried over except
// what made it into the text.
test('pause count survives across separate commands, re-parsed from the file each time', () => {
  let text = serialize(doc('- [ ] `#1` A'))

  function run(action, when) {
    const d = parseDocument(text, when)
    action(d, when)
    text = serialize(d)
  }

  run((d, when) => startTask(d, 1, { owner: '@edward' }, when), at(9, 0))
  run((d, when) => pauseTask(d, { owner: '@edward' }, when), at(10, 0))
  run((d, when) => continueTask(d, 1, { owner: '@edward' }, when), at(11, 0))
  run((d, when) => pauseTask(d, { owner: '@edward' }, when), at(12, 0))
  run((d, when) => continueTask(d, 1, { owner: '@edward' }, when), at(13, 0))
  run((d, when) => finishTask(d, 1, { owner: '@edward' }, when), at(14, 0))

  assert.match(text, /- \[x\] `#1` A — Aug 12 09:00 → 14:00 · total 3h · 2 pauses/)
})

test('fix with an absolute time rewrites the last mark', () => {
  const d = doc('- [ ] `#1` A')
  startTask(d, 1, { owner: '@edward' }, at(14, 30))
  pauseTask(d, { owner: '@edward' }, at(18, 0))
  fixTask(d, 1, '15:30', { owner: '@edward' }, at(18, 5))
  assert.match(serialize(d), /· 1h · 1 pause · paused at 15:30/)
})

test('fix with a negative duration subtracts from the total', () => {
  const d = doc('- [ ] `#1` A')
  startTask(d, 1, { owner: '@edward' }, at(14, 30))
  pauseTask(d, { owner: '@edward' }, at(16, 0))
  fixTask(d, 1, '-30m', { owner: '@edward' }, at(16, 5))
  assert.match(serialize(d), /· 1h · 1 pause · paused at/)
})

test('fix refuses to move the mark before the segment started', () => {
  const d = doc('- [ ] `#1` A')
  startTask(d, 1, { owner: '@edward' }, at(14, 30))
  pauseTask(d, { owner: '@edward' }, at(16, 0))
  assert.throws(() => fixTask(d, 1, '13:00', { owner: '@edward' }, at(16, 5)), OpError)
})

// Regression guard: a pre-start time also fails the "total would go negative"
// guard, so if that check runs first it swallows the specific diagnosis. The
// before-start guard must run first and name the real reason.
test('fix before the task started names the real reason, not the negative-total fallback', () => {
  const d = doc('- [ ] `#1` A')
  startTask(d, 1, { owner: '@edward' }, at(14, 30))
  pauseTask(d, { owner: '@edward' }, at(16, 0))
  assert.throws(
    () => fixTask(d, 1, '13:00', { owner: '@edward' }, at(16, 5)),
    error => error instanceof OpError && error.message === 'that is before the task started',
  )
})

test('fix without an argument falls back to the heartbeat', () => {
  const d = doc('- [ ] `#1` A')
  startTask(d, 1, { owner: '@edward' }, at(14, 30))
  pauseTask(d, { owner: '@edward' }, at(20, 0))
  fixTask(d, 1, null, { owner: '@edward', heartbeat: at(16, 42) }, at(20, 5))
  assert.match(serialize(d), /· 2h 12m · 1 pause · paused at 16:42/)
})

// Additional test, not in the brief: moveToSection() splices a line out of
// doc.lines and inserts a rendered line elsewhere. The brief's version fixes
// up lineIndex for tasks/sections that sat after the *removed* line, but not
// for those that sit after the *inserted* line. If the pool task lands above
// other, later tasks in the document, their recorded lineIndex values would
// go stale by one and a later applyTask would clobber the wrong line.
test('moving a pooled task keeps line indices correct for the tasks that follow it', () => {
  // Pool section above a developer section holding two tasks, with a further
  // section (and task) after it -- so the insertion point sits above content
  // whose lineIndex must shift.
  const d = doc('- [ ] `#1` A', '- [ ] `#2` B')

  startTask(d, 9, { owner: '@edward' }, at(14, 30))
  pauseTask(d, { owner: '@edward' }, at(15, 0))

  // #8 lives in ## @maria, after the insertion point. Mutate it directly
  // through applyTask and check it lands on its own line, not on `## @maria`
  // or on some other task's line.
  const maria = d.tasks.find(t => t.id === 8)
  maria.title = 'Hers, renamed'
  applyTask(d, maria, at(15, 5))

  assert.equal(d.lines.length, 11)
  assert.deepEqual(d.lines, [
    '# Tasks',
    '',
    '## Unassigned',
    '',
    '## @edward',
    '- [ ] `#1` A',
    '- [ ] `#2` B',
    '- [-] `#9` Pool task — started Aug 12 14:30 · 30m · 1 pause · paused at 15:00',
    '',
    '## @maria',
    '- [ ] `#8` Hers, renamed',
  ])
})
