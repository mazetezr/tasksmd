import { test } from 'node:test'
import assert from 'node:assert/strict'
import { resolveIdentity } from '../src/identity.mjs'

const sections = [
  { name: 'Managers', kind: 'managers' },
  { name: '@edward', kind: 'dev' },
  { name: '@maria', kind: 'dev' },
]

test('an override file wins over git', () => {
  const id = resolveIdentity('/repo', sections, () => 'edward')
  assert.equal(id.name, '@edward')
  assert.equal(id.source, 'file')
})

test('a git candidate matching exactly one section is accepted', () => {
  const id = resolveIdentity('/repo', sections, () => null, () => ['maria'])
  assert.equal(id.name, '@maria')
  assert.equal(id.source, 'git')
})

test('matching is case insensitive', () => {
  const id = resolveIdentity('/repo', sections, () => null, () => ['Edward'])
  assert.equal(id.name, '@edward')
})

test('no match leaves the filter off but reports the sections', () => {
  const id = resolveIdentity('/repo', sections, () => null, () => ['mazetezr'])
  assert.equal(id.name, null)
  assert.equal(id.source, 'none')
  assert.deepEqual(id.devSections, ['@edward', '@maria'])
  assert.deepEqual(id.candidates, ['mazetezr'])
})

test('several matching candidates are not guessed between', () => {
  const id = resolveIdentity('/repo', sections, () => null, () => ['edward', 'maria'])
  assert.equal(id.name, null)
})
