import { parseDate, parseDuration, formatDate, formatTime, formatDuration } from './format.mjs'

const TASK_RE = /^(\s*)- \[([ ~x-])\] `#(\d+)` (.+)$/
const HEADING_RE = /^##\s+(.+?)\s*$/
const SEP = ' — '

// The timing block always starts with "started", with a date, or with the
// arrow form of a finished task. Anything else after a dash is still title.
const TIMING_HEAD_RE = /^(started |[A-Z][a-z]{2} \d)/

function splitTiming(rest) {
  let idx = rest.lastIndexOf(SEP)
  while (idx !== -1) {
    const candidate = rest.slice(idx + SEP.length)
    if (TIMING_HEAD_RE.test(candidate)) {
      return { title: rest.slice(0, idx), timing: candidate }
    }
    idx = idx === 0 ? -1 : rest.lastIndexOf(SEP, idx - 1)
  }
  return { title: rest, timing: null }
}

function toDate(datePart, timePart, now) {
  const parsed = parseDate(datePart, now)
  if (!parsed) return null
  const [hh, mm] = timePart.split(':').map(Number)
  return new Date(parsed.year, parsed.month, parsed.day, hh, mm)
}

function parseTiming(status, timing, now) {
  const empty = {
    startedAt: null, accumulatedMs: 0, segmentStart: null,
    pausedAt: null, finishedAt: null, pauses: 0,
  }
  if (!timing) return empty

  if (status === '~' || status === '-') {
    const re = /^started (.+?) (\d{2}:\d{2}) · (.+?)(?: · (\d+) pauses?)? · (?:running since|paused at) (?:(.+?) )?(\d{2}:\d{2})$/
    const m = re.exec(timing)
    if (!m) return empty
    const startedAt = toDate(m[1], m[2], now)
    const markDate = m[5] || m[1]
    const mark = toDate(markDate, m[6], now)
    return {
      ...empty,
      startedAt,
      accumulatedMs: parseDuration(m[3]) ?? 0,
      segmentStart: status === '~' ? mark : null,
      pausedAt: status === '-' ? mark : null,
      pauses: Number(m[4] || 0),
    }
  }

  if (status === 'x') {
    const re = /^(.+?) (\d{2}:\d{2}) → (?:(.+?) )?(\d{2}:\d{2}) · total (.+?)(?: · (\d+) pauses?)?$/
    const m = re.exec(timing)
    if (!m) return empty
    return {
      ...empty,
      startedAt: toDate(m[1], m[2], now),
      finishedAt: toDate(m[3] || m[1], m[4], now),
      accumulatedMs: parseDuration(m[5]) ?? 0,
      pauses: Number(m[6] || 0),
    }
  }

  return empty
}

function classify(name) {
  if (name.toLowerCase() === 'managers') return 'managers'
  return name.startsWith('@') ? 'dev' : 'pool'
}

export function parseDocument(text, now) {
  const eol = text.includes('\r\n') ? '\r\n' : '\n'
  const lines = text.split(/\r?\n/)
  const sections = []
  const tasks = []
  const managers = []
  let current = null

  lines.forEach((line, lineIndex) => {
    const heading = HEADING_RE.exec(line)
    if (heading) {
      current = { name: heading[1], kind: classify(heading[1]), lineIndex }
      sections.push(current)
      return
    }

    if (current?.kind === 'managers') {
      for (const name of line.match(/@[\w.-]+/g) || []) managers.push(name)
      return
    }

    const task = TASK_RE.exec(line)
    if (!task) return
    const { title, timing } = splitTiming(task[4])
    tasks.push({
      id: Number(task[3]),
      status: task[2],
      title,
      section: current ? current.name : null,
      lineIndex,
      indent: task[1],
      ...parseTiming(task[2], timing, now),
    })
  })

  return { lines, eol, tasks, sections, managers }
}

function sameDay(a, b) {
  return a.getFullYear() === b.getFullYear()
    && a.getMonth() === b.getMonth()
    && a.getDate() === b.getDate()
}

function stamp(date, reference, now) {
  // Print the date only when it differs from the reference day.
  return reference && sameDay(date, reference)
    ? formatTime(date)
    : `${formatDate(date, now)} ${formatTime(date)}`
}

// Shared by every status that can carry a pause count, so the three
// grammar slots can't drift apart on the singular/plural/omitted rule.
function pausesSegment(pauses) {
  return pauses > 0 ? ` · ${pauses} ${pauses === 1 ? 'pause' : 'pauses'}` : ''
}

export function renderTask(task, now) {
  const head = `${task.indent || ''}- [${task.status}] \`#${task.id}\` ${task.title}`

  if (task.status === ' ') return head

  if (task.status === '~' || task.status === '-') {
    const mark = task.status === '~' ? task.segmentStart : task.pausedAt
    const verb = task.status === '~' ? 'running since' : 'paused at'
    return `${head} — started ${formatDate(task.startedAt, now)} ${formatTime(task.startedAt)}`
      + ` · ${formatDuration(task.accumulatedMs)}${pausesSegment(task.pauses)}`
      + ` · ${verb} ${stamp(mark, task.startedAt, now)}`
  }

  return `${head} — ${formatDate(task.startedAt, now)} ${formatTime(task.startedAt)}`
    + ` → ${stamp(task.finishedAt, task.startedAt, now)}`
    + ` · total ${formatDuration(task.accumulatedMs)}${pausesSegment(task.pauses)}`
}

export function applyTask(doc, task, now) {
  doc.lines[task.lineIndex] = renderTask(task, now)
}

export function insertTask(doc, sectionName, task, now) {
  let section = doc.sections.find(s => s.name === sectionName)

  if (!section) {
    if (doc.lines.at(-1) !== '') doc.lines.push('')
    doc.lines.push(`## ${sectionName}`)
    section = { name: sectionName, kind: sectionName.startsWith('@') ? 'dev' : 'pool',
                lineIndex: doc.lines.length - 1 }
    doc.sections.push(section)
    doc.lines.push(renderTask(task, now))
    return doc.lines.length - 1
  }

  // Insert after the last task line that belongs to this section.
  let insertAt = section.lineIndex + 1
  for (let i = section.lineIndex + 1; i < doc.lines.length; i++) {
    if (/^##\s+/.test(doc.lines[i])) break
    if (doc.lines[i].trim() !== '') insertAt = i + 1
  }
  doc.lines.splice(insertAt, 0, renderTask(task, now))
  return insertAt
}

export function serialize(doc) {
  return doc.lines.join(doc.eol)
}
