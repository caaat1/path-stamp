#!/usr/bin/env node
import { writeFileSync } from 'node:fs'
import path from 'node:path'
import { parseArgs } from 'node:util'

import { readConfiguration } from './configuration.mjs'
import { buildTable } from './language.mjs'
import { problem, reason as reasonText, usage } from './message.mjs'
import { Refusal } from './refusal.mjs'
import { buildReport } from './report.mjs'
import { findRoot, listNamed } from './repository.mjs'
import { buildStamper } from './stamp.mjs'
import { examine, survey } from './survey.mjs'

const isRefreshable = ({ isRight, said, stamped }) =>
  said !== undefined && !isRight && stamped !== undefined

const chooseAction = {
  add: (record) => {
    if (record.state === 'missing') return 'stamp'
    return isRefreshable(record) ? 'refresh' : undefined
  },
  check: () => undefined,
  refresh: (record) => (isRefreshable(record) ? 'refresh' : undefined),
  remove: ({ said }) => (said === undefined ? undefined : 'remove'),
}

const groupName = {
  done: { refresh: 'refreshed', remove: 'removed', stamp: 'stamped' },
  planned: { refresh: 'wouldRefresh', remove: 'wouldRemove', stamp: 'wouldStamp' },
}

const shownState = {
  add: ['outside', 'displaced', 'skipped', 'current'],
  check: ['missing', 'stale', 'outside', 'displaced', 'skipped', 'current'],
  refresh: ['outside', 'displaced', 'current'],
  remove: ['displaced'],
}

const failingState = {
  add: ['displaced'],
  check: ['missing', 'stale', 'outside', 'displaced'],
  refresh: ['displaced'],
  remove: ['displaced'],
}

const prepare = ({ cwd }) => {
  const root = findRoot({ cwd })
  const { filter, layerList, pathKind } = readConfiguration({ root })
  const table = buildTable(layerList)
  return { filter, pathKind, root, stamper: buildStamper(table), table }
}

const preview = ({ context, cwd, named }) => {
  const fileList = named.length === 1 ? listNamed({ cwd, named }) : []
  if (fileList.length !== 1) throw new Refusal(problem.previewOne)
  const [file] = fileList
  const { pathKind, root, stamper, table } = context
  const { language } = table.find(file)
  const { reason, stamped } = examine({ file, isChosen: true, language, pathKind, root, stamper })
  if (stamped === undefined) {
    throw new Refusal(problem.previewUnable({ file, reason: reasonText[reason ?? 'noPlace'] }))
  }
  process.stdout.write(stamped)
  return 0
}

const sweep = ({ command, context, isDry, isFull, named }) => {
  const { root } = context
  const { notCodeCount, recordList, undecidedMap } = survey({ ...context, named })
  const nameMap = isDry ? groupName.planned : groupName.done
  const groupMap = Object.fromEntries(
    [...Object.values(nameMap), ...shownState[command]].map((name) => [name, []])
  )
  for (const record of recordList) {
    const action = chooseAction[command](record)
    if (action === undefined) {
      groupMap[record.state]?.push(record)
      continue
    }
    if (!isDry) {
      writeFileSync(path.join(root, record.file), action === 'remove' ? record.bare : record.stamped)
    }
    groupMap[nameMap[action]].push(record)
  }
  console.log(buildReport({ groupMap, isFull, notCodeCount, undecidedMap }))
  return failingState[command].some((state) => groupMap[state].length > 0) ? 1 : 0
}

const main = ({ argumentList, cwd }) => {
  const { positionals, values } = parseArgs({
    allowPositionals: true,
    args: argumentList,
    options: {
      'dry-run': { default: false, type: 'boolean' },
      full: { default: false, type: 'boolean' },
      help: { default: false, short: 'h', type: 'boolean' },
    },
  })
  const [command, ...named] = positionals
  if (values.help || command === undefined) {
    console.log(usage)
    return values.help ? 0 : 2
  }
  if (command !== 'preview' && !Object.hasOwn(chooseAction, command)) {
    throw new Refusal(`${problem.unknownCommand({ command })}\n\n${usage}`)
  }
  const context = prepare({ cwd })
  if (command === 'preview') return preview({ context, cwd, named })
  return sweep({
    command,
    context,
    isDry: values['dry-run'],
    isFull: values.full,
    named: named.length === 0 ? undefined : listNamed({ cwd, named }),
  })
}

try {
  process.exitCode = main({ argumentList: process.argv.slice(2), cwd: process.cwd() })
} catch (error) {
  const isExpected = error instanceof Refusal || error.code?.startsWith('ERR_PARSE_ARGS') === true
  if (!isExpected) throw error
  console.error(error.message)
  process.exitCode = 2
}
