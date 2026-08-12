#!/usr/bin/env node
import { parseDocument, serialize } from '../src/parse.mjs'
import { resolveTasksFile, readText, writeAtomic, touchHeartbeat } from '../src/storage.mjs'
import { resolveIdentity } from '../src/identity.mjs'
import { pauseTask } from '../src/ops.mjs'

try {
  const now = new Date()
  const target = resolveTasksFile(process.cwd())
  const text = readText(target.path)
  if (!text) process.exit(0)

  const doc = parseDocument(text, now)
  const override = process.env.TASKSMD_ME
  const identity = override
    ? resolveIdentity(target.root, doc.sections, () => override)
    : resolveIdentity(target.root, doc.sections)

  pauseTask(doc, { owner: identity.name }, now)
  writeAtomic(target.path, serialize(doc))
  touchHeartbeat(now)
} catch {
  // Nothing was running, or the file is unreadable — both are fine here.
  process.exit(0)
}
