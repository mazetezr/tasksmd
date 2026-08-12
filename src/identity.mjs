import { execFileSync } from 'node:child_process'
import { join } from 'node:path'
import { readText } from './storage.mjs'

function gitConfig(root, key) {
  try {
    return execFileSync('git', ['config', key],
      { cwd: root, encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] }).trim()
  } catch {
    return ''
  }
}

export function gitCandidates(root) {
  const name = gitConfig(root, 'user.name')
  const email = gitConfig(root, 'user.email')
  const candidates = new Set()
  if (name) {
    candidates.add(name)
    candidates.add(name.toLowerCase())
    candidates.add(name.toLowerCase().replace(/\s+/g, '-'))
  }
  if (email.includes('@')) candidates.add(email.split('@')[0].toLowerCase())
  return [...candidates]
}

function readOverrideFile(root) {
  const raw = readText(join(root, '.claude', 'tasks-me'))
  return raw ? raw.trim().replace(/^@/, '') || null : null
}

export function resolveIdentity(root, sections, readOverride = readOverrideFile, candidatesOf = gitCandidates) {
  const devSections = sections.filter(s => s.kind === 'dev').map(s => s.name)
  const normalize = value => value.replace(/^@/, '').toLowerCase()

  const override = readOverride(root)
  if (override) {
    const hit = devSections.find(s => normalize(s) === normalize(override))
    return { name: hit || `@${normalize(override)}`, source: 'file', candidates: [override], devSections }
  }

  const candidates = candidatesOf(root)
  const matches = devSections.filter(s => candidates.some(c => normalize(c) === normalize(s)))
  if (matches.length === 1) {
    return { name: matches[0], source: 'git', candidates, devSections }
  }

  return { name: null, source: 'none', candidates, devSections }
}
