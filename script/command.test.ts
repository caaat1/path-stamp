import assert from 'node:assert/strict'
import { rename } from 'node:fs/promises'
import path from 'node:path'
import { test } from 'node:test'

import { configName } from './config.ts'
import { message } from './message.ts'
import { marker } from './stamp.ts'
import { git, has, makeRepository, read, run, stamp } from './test/fixture.ts'

const { detail, heading, summary } = message

await test('check reports without changing', async () => {
  const fileMap = { 'readme.md': 'a\n', 'src/(kind)/a.ts': 'run()\n' }
  const root = await makeRepository(fileMap)
  const checked = await run(root, 'check')
  assert.equal(checked.exitCode, 1)
  has(checked, heading.missing({ count: 1 }), summary.notCode({ count: 1 }))
  assert.equal(await read(root, 'src/(kind)/a.ts'), 'run()\n')
})

await test('add stamps code only', async () => {
  const fileMap = { 'readme.md': 'a\n', 'src/(kind)/a.ts': 'run()\n' }
  const root = await makeRepository(fileMap)
  const added = await run(root, 'add')
  assert.equal(added.exitCode, 0)
  has(added, heading.stamped({ count: 1 }))
  const text = `${stamp('src/(kind)/a.ts')}run()\n`
  assert.equal(await read(root, 'src/(kind)/a.ts'), text)
  assert.equal(await read(root, 'readme.md'), 'a\n')
})

await test('check is clean where every stamp is right', async () => {
  const text = `${stamp('a.ts')}run()\n`
  const root = await makeRepository({ 'a.ts': text, 'readme.md': 'a\n' })
  const checked = await run(root, 'check')
  assert.equal(checked.exitCode, 0)
  has(checked, summary.nothing, summary.current({ count: 1 }))
})

await test('refresh follows a rename and adds no stamp', async () => {
  const root = await makeRepository({
    'a.ts': `${stamp('a.ts')}run()\n`,
    'b.ts': 'run()\n',
  })
  await rename(path.join(root, 'a.ts'), path.join(root, 'c.ts'))
  await git(root, 'add', '--all')
  const checked = await run(root, 'check')
  has(
    checked,
    heading.stale({ count: 1 }),
    detail.said({ file: 'c.ts', said: 'a.ts' })
  )
  const refreshed = await run(root, 'refresh')
  assert.equal(refreshed.exitCode, 0)
  has(refreshed, heading.refreshed({ count: 1 }))
  assert.equal(await read(root, 'c.ts'), `${stamp('c.ts')}run()\n`)
  assert.equal(await read(root, 'b.ts'), 'run()\n')
})

await test('add also refreshes', async () => {
  const root = await makeRepository({
    'a.ts': `${stamp('old.ts')}run()\n`,
    'b.ts': 'run()\n',
  })
  has(
    await run(root, 'add'),
    heading.stamped({ count: 1 }),
    heading.refreshed({ count: 1 })
  )
  assert.equal(await read(root, 'a.ts'), `${stamp('a.ts')}run()\n`)
})

await test('remove takes every stamp away, filtered out or not', async () => {
  const root = await makeRepository({
    [configName]: JSON.stringify({ filter: { include: ['src'] } }),
    'other/b.ts': `${stamp('other/b.ts')}run()\n`,
    'src/a.ts': `${stamp('src/a.ts')}run()\n`,
  })
  const checked = await run(root, 'check')
  assert.equal(checked.exitCode, 1)
  has(checked, heading.outside({ count: 1 }))
  has(await run(root, 'remove'), heading.removed({ count: 2 }))
  assert.equal(await read(root, 'src/a.ts'), 'run()\n')
  assert.equal(await read(root, 'other/b.ts'), 'run()\n')
})

await test('a stamp in a type no longer chosen still comes off', async () => {
  const text = `# ${marker} a.yml\n\na: 1\n`
  const root = await makeRepository({ 'a.yml': text })
  has(await run(root, 'check'), heading.outside({ count: 1 }))
  has(await run(root, 'refresh'), heading.outside({ count: 1 }))
  await run(root, 'remove')
  assert.equal(await read(root, 'a.yml'), 'a: 1\n')
})

await test('a displaced stamp fails every command and is left whole', async () => {
  const text = `import 'a'\n${stamp('a.ts')}run()\n`
  const root = await makeRepository({ 'a.ts': text })
  await Promise.all(
    ['check', 'add', 'refresh', 'remove'].map(async (command) => {
      const result = await run(root, command)
      assert.equal(result.exitCode, 1, command)
      has(result, detail.displaced({ file: 'a.ts', lineList: [2] }))
    })
  )
  assert.equal(await read(root, 'a.ts'), text)
})

await test('a dry run plans each change and writes none', async () => {
  const root = await makeRepository({
    'a.ts': `${stamp('old.ts')}run()\n`,
    'b.ts': 'run()\n',
  })
  has(
    await run(root, 'add', '--dry-run'),
    heading.wouldStamp({ count: 1 }),
    heading.wouldRefresh({ count: 1 })
  )
  has(await run(root, 'remove', '--dry-run'), heading.wouldRemove({ count: 1 }))
  assert.equal(await read(root, 'a.ts'), `${stamp('old.ts')}run()\n`)
  assert.equal(await read(root, 'b.ts'), 'run()\n')
})
