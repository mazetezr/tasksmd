import { formatDate, formatDuration, formatTime } from './format.mjs'

function line(task, now) {
  const head = `  #${task.id} ${task.title}`
  if (task.status === '~') {
    const elapsed = task.accumulatedMs + (now - task.segmentStart)
    return `${head} — since ${formatDate(task.segmentStart, now)} ${formatTime(task.segmentStart)}, ${formatDuration(elapsed)} so far`
  }
  if (task.status === '-') return `${head} — paused, ${formatDuration(task.accumulatedMs)}`
  return head
}

export function renderList(doc, identity, { forManager = false } = {}, now = new Date()) {
  const open = doc.tasks.filter(t => t.status !== 'x')
  const mine = identity.name
    ? open.filter(t => t.section === identity.name)
    : open
  const pool = open.filter(t => t.section === null || doc.sections.find(s => s.name === t.section)?.kind === 'pool')

  if (open.length === 0) return ''

  const out = []
  if (forManager) {
    for (const section of doc.sections.filter(s => s.kind === 'dev')) {
      const tasks = open.filter(t => t.section === section.name)
      if (!tasks.length) continue
      out.push(`${section.name}:`)
      out.push(...tasks.map(t => line(t, now)))
    }
    if (pool.length) {
      out.push('unassigned:')
      out.push(...pool.map(t => line(t, now)))
    }
    return out.join('\n')
  }

  const running = mine.filter(t => t.status === '~')
  const rest = mine.filter(t => t.status !== '~')

  if (running.length) {
    out.push('Running:')
    out.push(...running.map(t => line(t, now)))
    out.push('')
  }
  if (rest.length || pool.length) {
    out.push('Todo:')
    out.push(...rest.map(t => line(t, now)))
    out.push(...pool.filter(t => !mine.includes(t)).map(t => `${line(t, now)} (unassigned)`))
  }
  return out.join('\n').trimEnd()
}
