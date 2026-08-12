import { execFileSync } from 'node:child_process'
import { existsSync, mkdirSync, readFileSync, renameSync, writeFileSync, unlinkSync } from 'node:fs'
import { homedir } from 'node:os'
import { dirname, isAbsolute, join, resolve } from 'node:path'

export function findProjectRoot(cwd) {
  try {
    const out = execFileSync('git', ['rev-parse', '--show-toplevel'],
      { cwd, encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] })
    const root = out.trim()
    if (root) return resolve(root)
  } catch {
    // Not a repository, or git is not installed — fall back to cwd.
  }
  return resolve(cwd)
}

export function dataDir() {
  const dir = process.env.CLAUDE_PLUGIN_DATA
    || process.env.CODEX_PLUGIN_DATA
    || join(homedir(), '.tasksmd')
  mkdirSync(dir, { recursive: true })
  return dir
}

export function slugify(absolutePath) {
  return absolutePath
    .replace(/[\\/]/g, '-')
    .replace(/:/g, '-')
    .replace(/^-+/, '')
}

export function resolveTasksFile(cwd) {
  const root = findProjectRoot(cwd)
  const projectFile = join(root, 'TASKS.md')
  if (existsSync(projectFile)) return { path: projectFile, mode: 'project', root }
  return { path: join(dataDir(), `${slugify(root)}.md`), mode: 'private', root }
}

export function readText(path) {
  try {
    return readFileSync(path, 'utf8')
  } catch {
    return null
  }
}

export function writeAtomic(path, text) {
  mkdirSync(dirname(path), { recursive: true })
  const temp = `${path}.tmp-${process.pid}`
  writeFileSync(temp, text, 'utf8')
  try {
    renameSync(temp, path)
  } catch (error) {
    try { unlinkSync(temp) } catch {}
    throw error
  }
}

const HEARTBEAT = () => join(dataDir(), 'heartbeat.json')

export function touchHeartbeat(now) {
  try {
    writeAtomic(HEARTBEAT(), JSON.stringify({ lastActivity: now.toISOString() }))
  } catch {
    // A missing heartbeat must never break a command.
  }
}

export function readHeartbeat() {
  const raw = readText(HEARTBEAT())
  if (!raw) return null
  try {
    const value = JSON.parse(raw).lastActivity
    return value ? new Date(value) : null
  } catch {
    return null
  }
}
