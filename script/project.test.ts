import assert from 'node:assert/strict'
import path from 'node:path'
import { test } from 'node:test'

import { configName } from './config.ts'
import { message } from './message.ts'
import { type Project, RefusalError, openProject } from './project.ts'
import { makeRepository, run, stamp } from './test/fixture.ts'

const { problem, reason } = message
const text = 'run()\n'

async function open(): Promise<Project> {
  const root = await makeRepository({})
  return await openProject(root, { home: root })
}

await test('a file git does not know is stamped, refreshed and cleaned', async () => {
  const project = await open()
  const added = project.add({ file: 'src/a.ts', text })
  assert.equal(added, `${stamp('src/a.ts')}${text}`)
  const moved = { file: 'src/b.ts', text: added }
  assert.deepEqual(project.examine(moved), {
    displacedLineList: [],
    path: 'src/a.ts',
    reason: undefined,
    state: 'stale',
  })
  const refreshed = project.refresh(moved)
  assert.equal(refreshed, `${stamp('src/b.ts')}${text}`)
  assert.equal(project.remove({ file: 'src/b.ts', text: refreshed }), text)
})

await test('a text with nothing to change comes back as it was', async () => {
  const project = await open()
  const stamped = `${stamp('a.ts')}${text}`
  const displaced = `${text}${stamp('a.ts')}`
  assert.equal(project.refresh({ file: 'a.ts', text }), text)
  assert.equal(project.remove({ file: 'a.ts', text }), text)
  assert.equal(project.add({ file: 'a.ts', text: stamped }), stamped)
  assert.equal(project.add({ file: 'a.json', text: '{}\n' }), '{}\n')
  assert.equal(project.add({ file: 'a.ts', text: displaced }), displaced)
})

await test('an examination says why a file is left alone', async () => {
  const project = await open()
  const undecided = project.examine({ file: 'a.astro', text })
  assert.equal(undecided.state, 'skipped')
  assert.equal(undecided.reason, reason.undecided)
  const displaced = project.examine({
    file: 'a.ts',
    text: `${text}${stamp('a.ts')}`,
  })
  assert.equal(displaced.state, 'displaced')
  assert.deepEqual(displaced.displacedLineList, [2])
})

await test('a full path means the same as one from the root', async () => {
  const project = await open()
  const file = path.join(project.root, 'src', 'a.ts')
  assert.equal(project.add({ file, text }), `${stamp('src/a.ts')}${text}`)
  assert.equal(
    project.add({ file: '..a/b.ts', text }),
    `${stamp('..a/b.ts')}${text}`
  )
})

await test('a path outside the project is refused', async () => {
  const project = await open()
  const { root } = project
  for (const file of ['../a.ts', '..', '.', '']) {
    assert.throws(
      () => project.add({ file, text }),
      new RefusalError(problem.outsideProject({ file, root }))
    )
  }
})

await test('the project settings hold, and the command agrees', async () => {
  const root = await makeRepository({
    'a.foo': text,
    [configName]: JSON.stringify({
      language: { foo: { file: ['.foo'], open: '%%' } },
      path: 'absolute',
    }),
  })
  const project = await openProject(root, { home: root })
  const { output } = await run(root, 'preview', 'a.foo')
  assert.equal(project.add({ file: 'a.foo', text }), output)
})
