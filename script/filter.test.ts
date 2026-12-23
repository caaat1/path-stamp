import assert from 'node:assert/strict'
import { readFile, writeFile } from 'node:fs/promises'
import path from 'node:path'
import { test } from 'node:test'

import { configName } from './config.ts'
import { message } from './message.ts'
import { RefusalError } from './refusal.ts'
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

const { detail, heading, reason } = message

const signature = '# SIG # Begin signature block'

await test('the filter includes and excludes', async () => {
  const root = await makeRepository({
    [configName]: JSON.stringify({
      filter: { exclude: ['**/*.test.ts'], include: ['src/**'] },
    }),
    'src/a.test.ts': 'run()\n',
    'src/a.ts': 'run()\n',
    'tool/b.ts': 'run()\n',
  })
  has(await run(root, 'add'), heading.stamped({ count: 1 }))
  assert.equal(await read(root, 'src/a.ts'), `${stamp('src/a.ts')}run()\n`)
  assert.equal(await read(root, 'src/a.test.ts'), 'run()\n')
  assert.equal(await read(root, 'tool/b.ts'), 'run()\n')
})

await test('named files and folders limit a command, from a subfolder too', async () => {
  const root = await makeRepository({
    'a/x.ts': 'run()\n',
    'a/y.ts': 'run()\n',
    'b/z.ts': 'run()\n',
  })
  has(
    await run(path.join(root, 'a'), 'add', 'x.ts'),
    heading.stamped({ count: 1 })
  )
  assert.equal(await read(root, 'a/x.ts'), `${stamp('a/x.ts')}run()\n`)
  assert.equal(await read(root, 'a/y.ts'), 'run()\n')
  has(
    await run(root, 'add', path.join(root, 'b')),
    heading.stamped({ count: 1 })
  )
  await assert.rejects(run(root, 'add', 'absent.ts'), RefusalError)
})

await test('an untracked file is left alone', async () => {
  const root = await makeRepository({ 'a.ts': 'run()\n' })
  await put(root, { 'draft.ts': 'run()\n' })
  has(await run(root, 'add'), heading.stamped({ count: 1 }))
  assert.equal(await read(root, 'draft.ts'), 'run()\n')
})

await test('a symbolic link checked out as text is left alone', async () => {
  const root = await makeRepository({ 'link.ts': 'a.ts' })
  const hash = await git(root, 'hash-object', '-w', 'link.ts')
  await git(root, 'update-index', '--cacheinfo', `120000,${hash},link.ts`)
  lacks(await run(root, 'add'), heading.stamped({ count: 1 }))
  assert.equal(await read(root, 'link.ts'), 'a.ts')
})

await test('text files that must not change are skipped', async () => {
  const caseList = [
    { file: 'empty.ts', text: '\n', whyText: reason.empty },
    { file: 'fragment.html', text: '<p>a</p>\n', whyText: reason.noPlace },
    { file: 'gen.go', text: '// DO NOT EDIT.\n', whyText: reason.generated },
    { file: 'lib.min.js', text: 'run()\n', whyText: reason.minified },
    { file: 'signed.ps1', text: `a\n${signature}\n`, whyText: reason.signed },
  ]
  const root = await makeRepository(
    Object.fromEntries(caseList.map(({ file, text }) => [file, text]))
  )
  const added = await run(root, 'add')
  await Promise.all(
    caseList.map(async ({ file, text, whyText }) => {
      has(added, detail.skipped({ file, reason: whyText }))
      assert.equal(await read(root, file), text)
    })
  )
})

await test('files that are not UTF-8 text are skipped', async () => {
  const root = await makeRepository({ 'binary.ts': 'a', 'latin.c': 'a' })
  const content = Buffer.from([0x2f, 0x2f, 0xe9, 0x0a])
  await writeFile(path.join(root, 'binary.ts'), 'a\0b')
  await writeFile(path.join(root, 'latin.c'), content)
  has(
    await run(root, 'add'),
    detail.skipped({ file: 'binary.ts', reason: reason.notText }),
    detail.skipped({ file: 'latin.c', reason: reason.notText })
  )
  assert.deepEqual(await readFile(path.join(root, 'latin.c')), content)
})
