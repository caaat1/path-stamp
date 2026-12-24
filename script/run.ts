import { parseArgs } from 'node:util'

import { findCommand } from './command.ts'
import { readConfiguration as readConfig } from './config.ts'
import { examine } from './examine.ts'
import { buildTable } from './language.ts'
import { message } from './message.ts'
import { RefusalError } from './refusal.ts'
import { findRoot, listNamed } from './repository.ts'
import { buildStampReader } from './stamp.ts'
import type { Context } from './survey.ts'
import { type Outcome, sweep } from './sweep.ts'

type Location = Readonly<{ cwd: string; home: string }>
type Reading = Readonly<{
  isDry: boolean
  isFull: boolean
  isHelp: boolean
  name: string | undefined
  named: readonly string[]
}>

const refusedCode = 2

function readArgument(argumentList: readonly string[]): Reading {
  const { positionals, values } = parseArgs({
    allowPositionals: true,
    args: [...argumentList],
    options: {
      'dry-run': { default: false, type: 'boolean' },
      full: { default: false, type: 'boolean' },
      help: { default: false, short: 'h', type: 'boolean' },
    },
  })
  const [name, ...named] = positionals
  const { 'dry-run': isDry, full: isFull, help: isHelp } = values
  return { isDry, isFull, isHelp, name, named }
}

async function prepare({ cwd, home }: Location): Promise<Context> {
  const root = await findRoot(cwd)
  const { filter, layerList, pathKind } = await readConfig(root, home)
  const table = buildTable(layerList)
  const reader = buildStampReader(table.languageList)
  return { filter, pathKind, reader, root, table }
}

async function findPreviewFile(
  cwd: string,
  named: readonly string[]
): Promise<string> {
  if (named.length === 1) {
    const [file, ...rest] = await listNamed(cwd, named)
    if (file !== undefined && rest.length === 0) {
      return file
    }
  }
  throw new RefusalError(message.problem.previewOne)
}

async function preview(
  location: Location,
  named: readonly string[]
): Promise<Outcome> {
  const context = await prepare(location)
  const file = await findPreviewFile(location.cwd, named)
  const { language } = context.table.find(file)
  const candidate = { file, isChosen: true, language }
  const { reason, stamped } = await examine(candidate, context)
  if (stamped === undefined) {
    throw new RefusalError(
      message.problem.previewUnable({
        file,
        reason: reason ?? message.reason.noPlace,
      })
    )
  }
  return { exitCode: 0, output: stamped }
}

async function listLimit(
  cwd: string,
  named: readonly string[]
): Promise<readonly string[] | undefined> {
  if (named.length === 0) {
    return undefined
  }
  return await listNamed(cwd, named)
}

async function runCommand(
  name: string,
  request: Reading,
  location: Location
): Promise<Outcome> {
  const { isDry, isFull, named } = request
  const command = findCommand(name)
  if (command === undefined) {
    const problem = message.problem.unknownCommand({ command: name })
    throw new RefusalError(`${problem}\n\n${message.usage}`)
  }
  const context = await prepare(location)
  const limit = await listLimit(location.cwd, named)
  return await sweep(context, { command, isDry, isFull, named: limit })
}

async function run(
  argumentList: readonly string[],
  location: Location
): Promise<Outcome> {
  const reading = readArgument(argumentList)
  const { isHelp, name, named } = reading
  if (isHelp || name === undefined) {
    const exitCode = Number(!isHelp) * refusedCode
    return { exitCode, output: `${message.usage}\n` }
  }
  if (name === 'preview') {
    return await preview(location, named)
  }
  return await runCommand(name, reading, location)
}

export { refusedCode, run }
