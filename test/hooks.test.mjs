import { test } from 'node:test'
import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { mkdtempSync, writeFileSync, readFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'

const START = fileURLToPath(new URL('../hooks/session-start.mjs', import.meta.url))
const END = fileURLToPath(new URL('../hooks/session-end.mjs', import.meta.url))
const CLI = fileURLToPath(new URL('../bin/tasks.mjs', import.meta.url))

function project(content) {
  const dir = mkdtempSync(join(tmpdir(), 'tasksmd-hook-'))
  writeFileSync(join(dir, 'TASKS.md'), content)
  return dir
}

const run = (script, dir) => execFileSync(process.execPath, [script],
  { cwd: dir, encoding: 'utf8', env: { ...process.env, TASKSMD_ME: 'edward' } })

test('with no tasks the hook prints nothing', () => {
  assert.equal(run(START, project('# Tasks\n')).trim(), '')
})

test('open tasks are printed inside a tagged block', () => {
  const dir = project('# Tasks\n\n## @edward\n- [ ] `#1` A\n')
  const out = run(START, dir)
  assert.match(out, /<tasksmd>/)
  assert.match(out, /#1 A/)
  assert.match(out, /<\/tasksmd>/)
  assert.match(out, /Never edit the tasks file directly/)
})

test('a task outside every section is treated as pool, not lost', () => {
  const dir = project('# Tasks\n\n- [ ] `#1` Orphan task\n\n## @edward\n- [ ] `#2` Mine\n')
  const out = run(START, dir)
  assert.match(out, /#1 Orphan task/)
  assert.match(out, /#2 Mine/)
})

test('session end pauses the running task', () => {
  const dir = project('# Tasks\n\n## @edward\n- [ ] `#1` A\n')
  execFileSync(process.execPath, [CLI, 'start', '1'],
    { cwd: dir, env: { ...process.env, TASKSMD_ME: 'edward' } })
  run(END, dir)
  assert.match(readFileSync(join(dir, 'TASKS.md'), 'utf8'), /- \[-\] `#1` A/)
})
