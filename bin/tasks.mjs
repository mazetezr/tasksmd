#!/usr/bin/env node
import { appendFileSync, mkdirSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { parseDocument, serialize } from '../src/parse.mjs'
import { resolveTasksFile, readText, writeAtomic, touchHeartbeat, readHeartbeat } from '../src/storage.mjs'
import { resolveIdentity } from '../src/identity.mjs'
import { renderList } from '../src/view.mjs'
import {
  OpError, addTask, createFor, startTask, pauseTask,
  continueTask, finishTask, fixTask,
} from '../src/ops.mjs'

const now = new Date()
const [command = 'list', ...args] = process.argv.slice(2)

function load() {
  const target = resolveTasksFile(process.cwd())
  const text = readText(target.path) ?? '# Tasks\n'
  const doc = parseDocument(text, now)
  // TASKSMD_ME exists so tests can pin the identity without touching git config.
  const override = process.env.TASKSMD_ME
  const identity = override
    ? resolveIdentity(target.root, doc.sections, () => override)
    : resolveIdentity(target.root, doc.sections)
  return { target, doc, identity }
}

function save(target, doc) {
  writeAtomic(target.path, serialize(doc))
}

function isManager(doc, identity) {
  const normalize = v => String(v || '').replace(/^@/, '').toLowerCase()
  return doc.managers.some(m => normalize(m) === normalize(identity.name))
}

try {
  touchHeartbeat(now)
  const { target, doc, identity } = load()
  const owner = identity.name
  let message = ''

  switch (command) {
    case 'list': {
      const listing = renderList(doc, identity, { forManager: isManager(doc, identity) }, now)
      message = listing || 'No open tasks.'
      break
    }
    case 'add': {
      const task = addTask(doc, { section: owner || 'Unassigned', title: args.join(' ') }, now)
      save(target, doc)
      message = `Added #${task.id}: ${task.title}`
      break
    }
    case 'create': {
      const [assignee, ...rest] = args
      if (!assignee?.startsWith('@')) throw new OpError('usage: create @name "task text"')
      const task = createFor(doc, { assignee, title: rest.join(' '), actor: owner }, now)
      save(target, doc)
      message = `Created #${task.id} for ${assignee}: ${task.title}`
      break
    }
    case 'start': {
      const { task, paused } = startTask(doc, Number(args[0]), { owner }, now)
      save(target, doc)
      message = paused
        ? `Started #${task.id}. Paused #${paused.id} first.`
        : `Started #${task.id}: ${task.title}`
      break
    }
    case 'pause': {
      const task = pauseTask(doc, { owner }, now)
      save(target, doc)
      message = `Paused #${task.id}.`
      break
    }
    case 'continue': {
      const { task } = continueTask(doc, args[0] ? Number(args[0]) : null, { owner }, now)
      save(target, doc)
      message = `Continued #${task.id}: ${task.title}`
      break
    }
    case 'finish': {
      const task = finishTask(doc, args[0] ? Number(args[0]) : null, { owner }, now)
      save(target, doc)
      message = `Finished #${task.id}: ${task.title}`
      break
    }
    case 'fix': {
      const task = fixTask(doc, Number(args[0]), args[1] ?? null,
                           { owner, heartbeat: readHeartbeat() }, now)
      save(target, doc)
      message = `Updated #${task.id}.`
      break
    }
    case 'me': {
      const name = String(args[0] || '').replace(/^@/, '')
      if (!name) throw new OpError('usage: me <name>')
      mkdirSync(join(target.root, '.claude'), { recursive: true })
      writeFileSync(join(target.root, '.claude', 'tasks-me'), `${name}\n`)
      const ignore = join(target.root, '.gitignore')
      const current = readText(ignore) ?? ''
      if (!current.includes('.claude/tasks-me')) {
        appendFileSync(ignore, `${current.endsWith('\n') || !current ? '' : '\n'}.claude/tasks-me\n`)
      }
      message = `You are @${name} in this project.`
      break
    }
    case 'manager': {
      const name = String(args[0] || '').replace(/^@/, '')
      if (!name) throw new OpError('usage: manager @name')
      const section = doc.sections.find(s => s.kind === 'managers')
      if (section) doc.lines.splice(section.lineIndex + 1, 0, `@${name}`)
      else doc.lines.push('', '## Managers', `@${name}`)
      save(target, doc)
      message = `@${name} is now a manager.`
      break
    }
    case 'publish': {
      if (target.mode === 'project') throw new OpError('TASKS.md already exists')
      const projectFile = join(target.root, 'TASKS.md')
      writeAtomic(projectFile, serialize(doc))
      message = `Published to ${projectFile}`
      break
    }
    default:
      throw new OpError(`unknown command "${command}"`)
  }

  process.stdout.write(`${message}\n`)
} catch (error) {
  if (error instanceof OpError) {
    process.stderr.write(`${error.message}\n`)
    process.exit(1)
  }
  throw error
}
