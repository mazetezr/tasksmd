import { applyTask, insertTask } from './parse.mjs'
import { parseDuration } from './format.mjs'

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

  if (doc.managers.length === 0) {
    throw new OpError('no managers declared; run `manager @name` first')
  }
  const allowed = doc.managers.some(m => normalize(m) === normalize(actor))
  if (!allowed) {
    throw new OpError('only managers can assign tasks to others; use `add` for yourself')
  }

  const section = assignee.startsWith('@') ? assignee : `@${assignee}`
  return addTask(doc, { section, title }, now)
}

function owns(task, owner) {
  if (!owner) return true                      // single-user mode: everything is yours
  return task.section === owner
}

function isPool(doc, task) {
  return task.section === null || doc.sections.find(s => s.name === task.section)?.kind === 'pool'
}

function find(doc, id) {
  const task = doc.tasks.find(t => t.id === id)
  if (!task) throw new OpError(`no task #${id}`)
  return task
}

export function activeTask(doc, owner) {
  return doc.tasks.find(t => t.status === '~' && owns(t, owner)) || null
}

function pauseIfRunning(doc, owner, now) {
  const running = activeTask(doc, owner)
  if (!running) return null
  running.accumulatedMs += now - running.segmentStart
  running.segmentStart = null
  running.pausedAt = now
  running.pauses += 1
  running.status = '-'
  applyTask(doc, running, now)
  return running
}

function moveToSection(doc, task, section, now) {
  doc.lines.splice(task.lineIndex, 1)
  for (const other of doc.tasks) {
    if (other.lineIndex > task.lineIndex) other.lineIndex -= 1
  }
  for (const s of doc.sections) {
    if (s.lineIndex > task.lineIndex) s.lineIndex -= 1
  }
  task.section = section
  const insertedAt = insertTask(doc, section, task, now)
  // insertTask spliced a new line in; shift everything at or past it back
  // down, mirroring the removal above, or their lineIndex goes stale.
  for (const other of doc.tasks) {
    if (other !== task && other.lineIndex >= insertedAt) other.lineIndex += 1
  }
  for (const s of doc.sections) {
    if (s.lineIndex >= insertedAt) s.lineIndex += 1
  }
  task.lineIndex = insertedAt
}

export function startTask(doc, id, { owner }, now) {
  const task = find(doc, id)
  if (!owns(task, owner) && !isPool(doc, task)) {
    throw new OpError(`#${id} belongs to ${task.section}`)
  }
  if (task.status === 'x') throw new OpError(`#${id} is already finished`)
  if (task.status === '~') throw new OpError(`#${id} is already running`)

  const paused = pauseIfRunning(doc, owner, now)

  if (owner && isPool(doc, task)) moveToSection(doc, task, owner, now)

  task.status = '~'
  task.startedAt = task.startedAt || now
  task.segmentStart = now
  task.pausedAt = null
  applyTask(doc, task, now)
  return { task, paused }
}

export function pauseTask(doc, { owner }, now) {
  const paused = pauseIfRunning(doc, owner, now)
  if (!paused) throw new OpError('nothing is running')
  return paused
}

export function continueTask(doc, id, { owner }, now) {
  const candidates = doc.tasks.filter(t => t.status === '-' && owns(t, owner))
  const task = id ? find(doc, id) : candidates[0]
  if (!task) throw new OpError('nothing is paused')
  if (!id && candidates.length > 1) {
    throw new OpError(`several tasks are paused: ${candidates.map(t => `#${t.id}`).join(', ')}`)
  }
  if (!owns(task, owner)) throw new OpError(`#${task.id} belongs to ${task.section}`)
  if (task.status !== '-') throw new OpError(`#${task.id} is not paused`)

  const paused = pauseIfRunning(doc, owner, now)
  task.status = '~'
  task.segmentStart = now
  task.pausedAt = null
  applyTask(doc, task, now)
  return { task, paused }
}

export function finishTask(doc, id, { owner }, now) {
  const task = id ? find(doc, id) : activeTask(doc, owner)
  if (!task) throw new OpError('nothing is running; pass a task id')
  if (!owns(task, owner)) throw new OpError(`#${task.id} belongs to ${task.section}`)
  if (task.status === 'x') throw new OpError(`#${task.id} is already finished`)

  if (task.status === '~') {
    task.accumulatedMs += now - task.segmentStart
    task.segmentStart = null
  }
  task.status = 'x'
  task.startedAt = task.startedAt || now
  task.finishedAt = now
  task.pausedAt = null
  applyTask(doc, task, now)
  return task
}

export function fixTask(doc, id, spec, { owner, heartbeat }, now) {
  const task = find(doc, id)
  if (!owns(task, owner)) throw new OpError(`#${task.id} belongs to ${task.section}`)
  if (task.status === ' ') throw new OpError(`#${task.id} has no recorded time`)
  if (task.status === '~') throw new OpError(`#${task.id} is still running; pause or finish it first`)

  const mark = task.status === '-' ? task.pausedAt : task.finishedAt
  const total = task.accumulatedMs

  // Absolute time, e.g. 17:30
  if (spec && /^\d{1,2}:\d{2}$/.test(spec)) {
    const [hh, mm] = spec.split(':').map(Number)
    const moved = new Date(mark.getFullYear(), mark.getMonth(), mark.getDate(), hh, mm)
    const delta = moved - mark
    if (moved < task.startedAt) throw new OpError('that is before the task started')
    if (moved > now) throw new OpError('that time is in the future')
    if (total + delta < 0) throw new OpError('that would make the task shorter than zero')
    task.accumulatedMs = total + delta
    if (task.status === '-') task.pausedAt = moved
    else task.finishedAt = moved
    applyTask(doc, task, now)
    return task
  }

  // Relative correction, e.g. -40m
  if (spec && spec.startsWith('-')) {
    const amount = parseDuration(spec.slice(1))
    if (amount === null) throw new OpError(`cannot read the time "${spec}"`)
    if (total - amount < 0) throw new OpError('that would make the task shorter than zero')
    task.accumulatedMs = total - amount
    applyTask(doc, task, now)
    return task
  }

  // Absolute total, e.g. 2h15m
  if (spec) {
    const amount = parseDuration(spec)
    if (amount === null) throw new OpError(`cannot read the time "${spec}"`)
    task.accumulatedMs = amount
    applyTask(doc, task, now)
    return task
  }

  // No argument: fall back to the last recorded activity.
  if (!heartbeat) throw new OpError('no recorded activity to fall back to')
  return fixTask(doc, id, `${String(heartbeat.getHours()).padStart(2, '0')}:${String(heartbeat.getMinutes()).padStart(2, '0')}`,
                 { owner, heartbeat: null }, now)
}
