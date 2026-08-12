export const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun',
                       'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']

export function formatDuration(ms) {
  const minutes = Math.max(0, Math.round(ms / 60000))
  const h = Math.floor(minutes / 60)
  const m = minutes % 60
  if (h && m) return `${h}h ${m}m`
  if (h) return `${h}h`
  return `${m}m`
}

export function parseDuration(text) {
  const match = /^(?:(\d+)\s*h)?\s*(?:(\d+)\s*m)?$/.exec(String(text).trim())
  if (!match || (!match[1] && !match[2])) return null
  return (Number(match[1] || 0) * 60 + Number(match[2] || 0)) * 60000
}

export function formatDate(date, now) {
  const base = `${MONTHS[date.getMonth()]} ${date.getDate()}`
  return date.getFullYear() === now.getFullYear()
    ? base
    : `${base} ${date.getFullYear()}`
}

export function parseDate(text, now) {
  const match = /^([A-Z][a-z]{2}) (\d{1,2})(?: (\d{4}))?$/.exec(String(text).trim())
  if (!match) return null
  const month = MONTHS.indexOf(match[1])
  if (month === -1) return null
  return {
    month,
    day: Number(match[2]),
    year: match[3] ? Number(match[3]) : now.getFullYear(),
  }
}

export function formatTime(date) {
  const hh = String(date.getHours()).padStart(2, '0')
  const mm = String(date.getMinutes()).padStart(2, '0')
  return `${hh}:${mm}`
}
