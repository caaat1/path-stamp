#!/usr/bin/env node

import { homedir } from 'node:os'

import { RefusalError, readErrorField } from './refusal.ts'
import { refusedCode, run } from './run.ts'

const argvStart = 2

function isExpected(error: unknown): boolean {
  return (
    error instanceof RefusalError ||
    readErrorField(error, 'code').startsWith('ERR_PARSE_ARGS')
  )
}

try {
  const argumentList = process.argv.slice(argvStart)
  const { exitCode, output } = await run(argumentList, {
    cwd: process.cwd(),
    home: homedir(),
  })
  process.stdout.write(output)
  process.exitCode = exitCode
} catch (error) {
  if (isExpected(error)) {
    process.stderr.write(`${readErrorField(error, 'message')}\n`)
    process.exitCode = refusedCode
  } else {
    process.stderr.write(`${readErrorField(error, 'stack')}\n`)
    process.exitCode = 1
  }
}
