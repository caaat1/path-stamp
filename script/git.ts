import { type ChildProcess, spawn } from 'node:child_process'
import { once } from 'node:events'
import { text } from 'node:stream/consumers'

import { message } from './message.ts'
import { RefusalError, readErrorField } from './refusal.ts'

type GitOutcome = Readonly<{
  code: ChildProcess['exitCode']
  detail: string
  output: string
}>

async function runGit(
  cwd: string,
  argumentList: readonly string[]
): Promise<GitOutcome> {
  const child = spawn('git', argumentList, {
    cwd,
    stdio: ['ignore', 'pipe', 'pipe'],
  })
  try {
    const [output, detail] = await Promise.all([
      text(child.stdout),
      text(child.stderr),
      once(child, 'close'),
    ])
    return { code: child.exitCode, detail: detail.trim(), output }
  } catch (error) {
    const detail = readErrorField(error, 'message')
    throw new RefusalError(message.problem.git({ detail }), { cause: error })
  }
}

export { runGit }
