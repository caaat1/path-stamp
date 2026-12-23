import assert from 'node:assert/strict'
import { test } from 'node:test'

import { readTable } from './config.ts'
import { type Table, buildTable, findType } from './language.ts'
import { message } from './message.ts'
import { readLayer } from './layer.ts'
import type { Entry } from './read.ts'
import { RefusalError } from './refusal.ts'

const source = 'project'
const table = await readTable()

type LayerPart = Readonly<{ head?: Entry; language?: Entry }>

function build(part: LayerPart): Table {
  return buildTable([table, readLayer(part, source)])
}

function refuse(part: LayerPart, text: string): void {
  assert.throws(() => build(part), new RefusalError(text))
}

await test('a file is known by its name, its longest suffix, in any case', () => {
  const built = build({ language: { hash: { file: ['.special.ts'] } } })
  assert.equal(built.find('a/Dockerfile').language?.name, 'docker')
  assert.equal(built.find('a/b.test.ts').language?.name, 'javascript')
  assert.equal(built.find('a/b.special.ts').language?.name, 'hash')
  assert.equal(built.find('a/B.PS1').language?.name, 'hash')
})

await test('a file type is not code, or undecided', () => {
  const built = build({})
  assert.deepEqual(built.find('a.json'), {
    isDecided: true,
    language: undefined,
  })
  assert.deepEqual(built.find('a.astro'), {
    isDecided: false,
    language: undefined,
  })
})

await test('a project claims a file type from the skill and keeps the rest of it', () => {
  const built = build({
    language: { hash: { file: ['.yml'] }, none: { file: ['.lua'] } },
  })
  assert.equal(built.find('a.yml').language?.name, 'hash')
  assert.equal(built.find('a.py').language?.name, 'hash')
  assert.deepEqual(built.find('a.lua'), {
    isDecided: true,
    language: undefined,
  })
})

await test('a project defines a language with a head of its own', () => {
  const built = build({
    head: {
      frontmatter: { start: '---', whole: '---\\r?\\n[\\s\\S]*?\\n---' },
    },
    language: {
      astro: {
        close: '-->',
        file: ['.astro'],
        head: ['frontmatter'],
        open: '<!--',
      },
    },
  })
  const { close, headList, open } = built.find('a.astro').language ?? {}
  assert.deepEqual([open, close, headList?.length], ['<!--', ' -->', 1])
})

await test('the type of a file is its last suffix, or its name', () => {
  assert.deepEqual(
    ['a/b.test.astro', 'a/.toolrc', 'a/Justfile'].map((file) => findType(file)),
    ['.astro', '.toolrc', 'Justfile']
  )
})

await test('a faulty table is refused with its place', () => {
  refuse(
    { language: { css: { file: ['.x'] }, hash: { file: ['.X'] } } },
    message.problem.claimTwice({
      claim: '.x',
      first: 'css',
      second: 'hash',
      source,
    })
  )
  refuse(
    { language: { astro: { file: ['.astro'] } } },
    message.problem.invalidValue({
      expected: message.expected.open,
      key: 'language.astro.open',
      source,
    })
  )
  refuse(
    { language: { astro: { head: ['absent'], open: '//' } } },
    message.problem.unknownHead({ head: 'absent', language: 'astro', source })
  )
  refuse(
    { language: { astro: { open: '//', require: 'shebang' } } },
    message.problem.invalidValue({
      expected: message.expected.require,
      key: 'language.astro.require',
      source,
    })
  )
  assert.throws(
    () => build({ head: { broken: { start: '(', whole: 'a' } } }),
    /head\.broken\.start/v
  )
})
