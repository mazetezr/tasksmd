import { insertTask } from './parse.mjs'

export class OpError extends Error {}

function blank(id, title) {
  return {
    id, status: ' ', title, indent: '',
    section: null, lineIndex: null,
    startedAt: null, accumulatedMs: 0, segmentStart: null,
    pausedAt: null, finishedAt: null, pauses: 0,
  }
}

export function nextId(doc) {
  return doc.tasks.reduce((max, task) => Math.max(max, task.id), 0) + 1
}

export function addTask(doc, { section, title }, now) {
  if (!title?.trim()) throw new OpError('task text is empty')
  const task = blank(nextId(doc), title.trim())
  const lineIndex = insertTask(doc, section, task, now)
  task.section = section
  task.lineIndex = lineIndex
  doc.tasks.push(task)
  return task
}

export function createFor(doc, { assignee, title, actor }, now) {
  if (!assignee?.trim()) throw new OpError('usage: create @name "task text"')

  const normalize = value => String(value || '').replace(/^@/, '').toLowerCase()

  if (doc.managers.length > 0) {
    const allowed = doc.managers.some(m => normalize(m) === normalize(actor))
    if (!allowed) {
      throw new OpError('only managers can assign tasks to others; use `add` for yourself')
    }
  }

  const section = assignee.startsWith('@') ? assignee : `@${assignee}`
  return addTask(doc, { section, title }, now)
}
