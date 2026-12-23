import assert from 'node:assert/strict'
import { type ChildProcess, spawn } from 'node:child_process'
import { once } from 'node:events'
import path from 'node:path'
import { text } from 'node:stream/consumers'
import { test } from 'node:test'

import { message } from './message.ts'
import { makeRepository, stamp } from './test/fixture.ts'

type Result = Readonly<{
  code: ChildProcess['exitCode']
  error: string
  output: string
}>

const { problem, usage } = message
const script = path.join(import.meta.dirname, 'index.ts')

async function start(
  cwd: string,
  ...argumentList: readonly string[]
): Promise<Result> {
  const child = spawn(process.execPath, [script, ...argumentList], {
    cwd,
    stdio: ['ignore', 'pipe', 'pipe'],
  })
  const [output, error] = await Promise.all([
    text(child.stdout),
    text(child.stderr),
    once(child, 'close'),
  ])
  return { code: child.exitCode, error, output }
}

await test('the program prints the output and exits with its code', async () => {
  const root = await makeRepository({ 'a.ts': 'run()\n' })
  const previewed = await start(root, 'preview', 'a.ts')
  const output = `${stamp('a.ts')}run()\n`
  assert.deepEqual(previewed, { code: 0, error: '', output })
  const checked = await start(root, 'check')
  assert.equal(checked.code, 1)
})

await test('a wrong command or option exits with 2', async () => {
  const root = await makeRepository({ 'a.ts': 'run()\n' })
  const unknown = problem.unknownCommand({ command: 'stamp' })
  const error = `${unknown}\n\n${usage}\n`
  assert.deepEqual(await start(root, 'stamp'), { code: 2, error, output: '' })
  const wrongOption = await start(root, 'add', '--absent')
  assert.equal(wrongOption.code, 2)
  const bare = await start(root)
  assert.deepEqual(bare, { code: 2, error: '', output: `${usage}\n` })
})
