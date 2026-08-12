#!/usr/bin/env node
import { fileURLToPath } from 'node:url'
import { parseDocument } from '../src/parse.mjs'
import { resolveTasksFile, readText, touchHeartbeat } from '../src/storage.mjs'
import { resolveIdentity } from '../src/identity.mjs'
import { renderList } from '../src/view.mjs'

const CLI = fileURLToPath(new URL('../bin/tasks.mjs', import.meta.url))

// A hook must never break a session: any failure exits quietly.
try {
  const now = new Date()
  const target = resolveTasksFile(process.cwd())
  const text = readText(target.path)
  if (!text) process.exit(0)

  const doc = parseDocument(text, now)
  if (doc.tasks.every(t => t.status === 'x')) process.exit(0)

  const override = process.env.TASKSMD_ME
  const identity = override
    ? resolveIdentity(target.root, doc.sections, () => override)
    : resolveIdentity(target.root, doc.sections)

  const normalize = v => String(v || '').replace(/^@/, '').toLowerCase()
  const forManager = doc.managers.some(m => normalize(m) === normalize(identity.name))

  const listing = renderList(doc, identity, { forManager }, now)
  if (!listing) process.exit(0)

  const who = identity.name ? ` · you: ${identity.name}` : ''
  const hint = identity.source === 'none' && identity.devSections.length
    ? `\nYour git name is "${identity.candidates[0] ?? 'unknown'}" but the file has `
      + `${identity.devSections.join(', ')}. Ask the user which one they are, then run `
      + `\`node "${CLI}" me <name>\`.`
    : ''

  touchHeartbeat(now)

  process.stdout.write(
`<tasksmd>
Project: ${target.root}${who}

${listing}
${hint}
How to use this: if the user's first message is a greeting or has no concrete
task, show this list and offer to continue. If they ask for something specific,
say nothing about tasks and just do it — but keep them in mind for the session.
Never edit the tasks file directly; run \`node "${CLI}" <command>\` instead.
</tasksmd>
`)
} catch {
  process.exit(0)
}
