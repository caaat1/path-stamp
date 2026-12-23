import assert from 'node:assert/strict'
import { test } from 'node:test'

import { readTable } from './configuration.mjs'
import { buildTable, findType } from './language.mjs'
import { expected, problem } from './message.mjs'
import { Refusal } from './refusal.mjs'

const source = 'project'
const buildLayer = ({ head = {}, language = {} }) => ({ head, language, source })
const build = (layer) => buildTable([readTable(), buildLayer(layer)])
const refuse = (layer, message) =>
  assert.throws(() => build(layer), (error) => {
    assert.ok(error instanceof Refusal)
    assert.equal(error.message, message)
    return true
  })

test('a file is known by its name, its longest suffix, in any case', () => {
  const table = build({ language: { hash: { file: ['.special.ts'] } } })
  assert.equal(table.find('a/Dockerfile').language.name, 'docker')
  assert.equal(table.find('a/b.test.ts').language.name, 'javascript')
  assert.equal(table.find('a/b.special.ts').language.name, 'hash')
  assert.equal(table.find('a/B.PS1').language.name, 'hash')
})

test('a file type is not code, or undecided', () => {
  const table = build({})
  assert.deepEqual(table.find('a.json'), { isDecided: true, language: undefined })
  assert.deepEqual(table.find('a.astro'), { isDecided: false })
})

test('a project claims a file type from the skill and keeps the rest of it', () => {
  const table = build({ language: { hash: { file: ['.yml'] }, none: { file: ['.lua'] } } })
  assert.equal(table.find('a.yml').language.name, 'hash')
  assert.equal(table.find('a.py').language.name, 'hash')
  assert.deepEqual(table.find('a.lua'), { isDecided: true, language: undefined })
})

test('a project defines a language with a head of its own', () => {
  const table = build({
    head: { frontmatter: { start: '---', whole: '---\\r?\\n[\\s\\S]*?\\n---' } },
    language: {
      astro: { close: '-->', file: ['.astro'], head: ['frontmatter'], open: '<!--' },
    },
  })
  const { close, headList, open } = table.find('a.astro').language
  assert.deepEqual([open, close, headList.length], ['<!--', ' -->', 1])
})

test('the type of a file is its last suffix, or its name', () => {
  assert.deepEqual(['a/b.test.astro', 'a/.toolrc', 'a/Justfile'].map(findType), [
    '.astro',
    '.toolrc',
    'Justfile',
  ])
})

test('a faulty table is refused with its place', () => {
  refuse(
    { language: { css: { file: ['.x'] }, hash: { file: ['.X'] } } },
    problem.claimTwice({ claim: '.x', first: 'css', second: 'hash', source })
  )
  refuse(
    { language: { astro: { file: ['.astro'] } } },
    problem.invalidValue({ expected: expected.open, key: 'language.astro.open', source })
  )
  refuse(
    { language: { astro: { head: ['absent'], open: '//' } } },
    problem.unknownHead({ head: 'absent', language: 'astro', source })
  )
  refuse(
    { language: { astro: { open: '//', require: 'shebang' } } },
    problem.invalidValue({ expected: expected.require, key: 'language.astro.require', source })
  )
  assert.throws(
    () => build({ head: { broken: { start: '(', whole: 'a' } } }),
    (error) => error instanceof Refusal && error.message.includes('head.broken.start')
  )
})
