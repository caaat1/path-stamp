import assert from 'node:assert/strict'
import { test } from 'node:test'

import { message } from './message.ts'
import { RefusalError } from './refusal.ts'
import { makeRepository, read, run, stamp } from './test/fixture.ts'

const { problem, reason } = message

await test('preview prints the stamped file and writes nothing', async () => {
  const root = await makeRepository({ 'a.ts': 'run()\n' })
  assert.deepEqual(await run(root, 'preview', 'a.ts'), {
    exitCode: 0,
    output: `${stamp('a.ts')}run()\n`,
  })
  assert.equal(await read(root, 'a.ts'), 'run()\n')
})

await test('preview refuses what it cannot stamp, and more than one', async () => {
  const root = await makeRepository({ 'a.json': '{}\n', 'a.ts': 'run()\n' })
  const part = { file: 'a.json', reason: reason.undecided }
  await assert.rejects(
    run(root, 'preview', 'a.json'),
    new RefusalError(problem.previewUnable(part))
  )
  await assert.rejects(
    run(root, 'preview', '.'),
    new RefusalError(problem.previewOne)
  )
})
