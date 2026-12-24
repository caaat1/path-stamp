import assert from 'node:assert/strict'
import path from 'node:path'
import { test } from 'node:test'

import { configName, userTableName } from './config.ts'
import { message } from './message.ts'
import type { Entry } from './read.ts'
import { RefusalError } from './refusal.ts'
import { marker } from './stamp.ts'
import {
  git,
  has,
  lacks,
  makeRepository,
  put,
  read,
  run,
  stamp,
} from './test/fixture.ts'

const { expected, problem, summary } = message
const userTablePath = path.posix.relative('~', userTableName)

await test('an undecided type is asked about until the project decides it', async () => {
  const root = await makeRepository({
    'a.astro': '---\nrun()\n---\n<p>a</p>\n',
  })
  const asked = summary.undecided({
    entryList: [{ count: 1, type: '.astro' }],
    source: configName,
  })
  has(await run(root, 'check'), asked)
  await put(root, {
    [configName]: JSON.stringify({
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
    }),
  })
  const added = await run(root, 'add')
  lacks(added, asked)
  const stamped = `---\nrun()\n---\n<!-- ${marker} a.astro -->\n\n<p>a</p>\n`
  assert.equal(await read(root, 'a.astro'), stamped)
  await put(root, {
    [configName]: JSON.stringify({
      language: { none: { file: ['.astro'] } },
    }),
  })
  lacks(await run(root, 'check'), asked)
})

await test('a type decided in the user table holds until a project overrules it', async () => {
  const root = await makeRepository({ 'a.foo': 'run\n' })
  await put(root, {
    [userTablePath]: JSON.stringify({
      language: { foo: { file: ['.foo'], open: '%%' } },
    }),
  })
  await run(root, 'add')
  assert.equal(await read(root, 'a.foo'), `%% ${marker} a.foo\n\nrun\n`)
  await run(root, 'remove')
  await put(root, {
    [configName]: JSON.stringify({ language: { foo: { open: '!!' } } }),
  })
  await run(root, 'add')
  assert.equal(await read(root, 'a.foo'), `!! ${marker} a.foo\n\nrun\n`)
})

await test('a faulty user table is refused by its own name', async () => {
  const root = await makeRepository({ 'a.ts': 'run()\n' })
  await put(root, { [userTablePath]: JSON.stringify({ filter: {} }) })
  const text = problem.unknownKey({
    key: 'filter',
    knownList: ['head', 'language'],
    source: userTableName,
  })
  await assert.rejects(run(root, 'add'), new RefusalError(text))
  assert.equal(await read(root, 'a.ts'), 'run()\n')
})

await test('absolute paths are written when the project asks for them', async () => {
  const root = await makeRepository({
    [configName]: JSON.stringify({ path: 'absolute' }),
    'src/a.ts': 'run()\n',
  })
  await run(root, 'add')
  const top = await git(root, 'rev-parse', '--show-toplevel')
  assert.equal(
    await read(root, 'src/a.ts'),
    `${stamp(`${top}/src/a.ts`)}run()\n`
  )
  const checked = await run(root, 'check')
  assert.equal(checked.exitCode, 0)
})

const source = configName

const faultList: readonly (readonly [Entry, string])[] = [
  [
    { fliter: {} },
    problem.unknownKey({
      key: 'fliter',
      knownList: ['filter', 'head', 'language', 'path'],
      source,
    }),
  ],
  [
    { filter: { include: [] } },
    problem.invalidValue({
      expected: expected.filterList,
      key: 'filter.include',
      source,
    }),
  ],
  [
    { path: 'full' },
    problem.invalidValue({ expected: expected.path, key: 'path', source }),
  ],
]

await test('a faulty configuration is refused and nothing written', async () => {
  await Promise.all(
    faultList.map(async ([value, text]) => {
      const root = await makeRepository({
        'a.ts': 'run()\n',
        [configName]: JSON.stringify(value),
      })
      await assert.rejects(run(root, 'add'), new RefusalError(text))
      assert.equal(await read(root, 'a.ts'), 'run()\n')
    })
  )
})

await test('a configuration that is not JSON is refused', async () => {
  const root = await makeRepository({ [configName]: '{' })
  await assert.rejects(run(root, 'check'), /is not valid JSON/v)
})
