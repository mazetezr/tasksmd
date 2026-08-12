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
    ? ` Identity unresolved — git says "${identity.candidates[0] ?? 'unknown'}", file has `
      + `${identity.devSections.join(', ')}. Do the work first; once, in that same reply, `
      + `ask which name is theirs and run \`node "${CLI}" me <name>\` — never instead of `
      + `the work, never again after.`
    : ''

  touchHeartbeat(now)

  process.stdout.write(
`<tasksmd>
Project: ${target.root}${who}

${listing}

How to use this: if the user's next message has no concrete task, show this
list and offer to continue; otherwise do what they ask and keep the list in
mind.${hint}
Never edit the tasks file directly; run \`node "${CLI}" <command>\` instead.
</tasksmd>
`)
} catch {
  process.exit(0)
}
