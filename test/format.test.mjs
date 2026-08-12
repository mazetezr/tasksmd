import { test } from 'node:test'
import assert from 'node:assert/strict'
import { formatDuration, parseDuration, formatDate, parseDate, formatTime } from '../src/format.mjs'

test('formatDuration renders hours and minutes', () => {
  assert.equal(formatDuration(3 * 3600e3 + 10 * 60e3), '3h 10m')
  assert.equal(formatDuration(45 * 60e3), '45m')
  assert.equal(formatDuration(2 * 3600e3), '2h')
  assert.equal(formatDuration(0), '0m')
})

test('parseDuration accepts the same shapes it prints', () => {
  assert.equal(parseDuration('2h15m'), 135 * 60e3)
  assert.equal(parseDuration('2h 15m'), 135 * 60e3)
  assert.equal(parseDuration('45m'), 45 * 60e3)
  assert.equal(parseDuration('2h'), 120 * 60e3)
  assert.equal(parseDuration('nonsense'), null)
})

test('formatDate omits the year only when it matches now', () => {
  const now = new Date(2026, 7, 12)
  assert.equal(formatDate(new Date(2026, 7, 12), now), 'Aug 12')
  assert.equal(formatDate(new Date(2025, 7, 12), now), 'Aug 12 2025')
})

test('parseDate round-trips what formatDate prints', () => {
  const now = new Date(2026, 7, 12)
  assert.deepEqual(parseDate('Aug 12', now), { month: 7, day: 12, year: 2026 })
  assert.deepEqual(parseDate('Aug 12 2025', now), { month: 7, day: 12, year: 2025 })
  assert.equal(parseDate('12.08', now), null)
})

test('formatTime pads to two digits', () => {
  assert.equal(formatTime(new Date(2026, 7, 12, 9, 5)), '09:05')
  assert.equal(formatTime(new Date(2026, 7, 12, 17, 0)), '17:00')
})
