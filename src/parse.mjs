import { parseDate, parseDuration } from './format.mjs'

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
    const re = /^started (.+?) (\d{2}:\d{2}) · (.+?) · (?:running since|paused at) (?:(.+?) )?(\d{2}:\d{2})$/
    const m = re.exec(timing)
    if (!m) return empty
    const startedAt = toDate(m[1], m[2], now)
    const markDate = m[4] || m[1]
    const mark = toDate(markDate, m[5], now)
    return {
      ...empty,
      startedAt,
      accumulatedMs: parseDuration(m[3]) ?? 0,
      segmentStart: status === '~' ? mark : null,
      pausedAt: status === '-' ? mark : null,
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
