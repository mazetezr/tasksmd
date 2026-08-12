import { test } from 'node:test'
import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { mkdtempSync, writeFileSync, readFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'

const CLI = fileURLToPath(new URL('../bin/tasks.mjs', import.meta.url))

function project(content = '# Tasks\n\n## @edward\n- [ ] `#1` A\n') {
  const dir = mkdtempSync(join(tmpdir(), 'tasksmd-cli-'))
  writeFileSync(join(dir, 'TASKS.md'), content)
  return dir
}

function run(dir, args) {
  return execFileSync(process.execPath, [CLI, ...args],
    { cwd: dir, encoding: 'utf8', env: { ...process.env, TASKSMD_ME: 'edward' } })
}

test('list prints the tasks of the current developer', () => {
  const dir = project()
  const out = run(dir, ['list'])
  assert.match(out, /#1 A/)
})

test('add appends a task and reports its id', () => {
  const dir = project()
  const out = run(dir, ['add', 'Write docs'])
  assert.match(out, /#2/)
  assert.match(readFileSync(join(dir, 'TASKS.md'), 'utf8'), /- \[ \] `#2` Write docs/)
})

test('start then finish records time in the file', () => {
  const dir = project()
  run(dir, ['start', '1'])
  assert.match(readFileSync(join(dir, 'TASKS.md'), 'utf8'), /- \[~\] `#1` A — started /)
  run(dir, ['finish', '1'])
  assert.match(readFileSync(join(dir, 'TASKS.md'), 'utf8'), /- \[x\] `#1` A — .* · total /)
})

test('an unknown task exits with code 1 and a readable message', () => {
  const dir = project()
  assert.throws(() => run(dir, ['start', '999']), error => {
    assert.equal(error.status, 1)
    assert.match(String(error.stderr), /no task #999/)
    return true
  })
})
