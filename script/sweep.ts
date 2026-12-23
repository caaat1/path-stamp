import path from 'node:path'

import {
  type Action,
  type Command,
  actionHeadingList,
  stateHeadingList,
} from './command.ts'
import type { FileRecord } from './examine.ts'
import { writeTextFile } from './file.ts'
import { type Group, buildReport } from './report.ts'
import { type Context, type Survey, survey } from './survey.ts'

type Outcome = Readonly<{ exitCode: number; output: string }>
type SweepOrder = Readonly<{
  command: Command
  isDry: boolean
  isFull: boolean
  named: readonly string[] | undefined
}>
type Step = Readonly<{
  action: Action | undefined
  record: FileRecord
}>

function buildActionGroup(
  stepList: readonly Step[],
  isDry: boolean
): readonly Group[] {
  return actionHeadingList.map(({ action, done, planned }) => {
    const recordList = stepList
      .filter((step) => step.action === action)
      .map(({ record }) => record)
    if (isDry) {
      return { heading: planned, recordList }
    }
    return { heading: done, recordList }
  })
}

function buildStateGroup(
  leftList: readonly FileRecord[],
  { shownList }: Command
): readonly Group[] {
  return stateHeadingList
    .filter(({ state }) => shownList.includes(state))
    .map(({ heading, state }) => ({
      heading,
      recordList: leftList.filter((record) => record.state === state),
    }))
}

async function apply(root: string, { action, record }: Step): Promise<string> {
  const { bare, file, stamped } = record
  if (action === 'remove') {
    await writeTextFile(path.join(root, file), bare)
  } else if (action !== undefined && stamped !== undefined) {
    await writeTextFile(path.join(root, file), stamped)
  }
  return file
}

async function applyAll(
  root: string,
  stepList: readonly Step[]
): Promise<undefined> {
  await Array.fromAsync(stepList, async (step) => await apply(root, step))
}

function buildOutput(
  stepList: readonly Step[],
  tally: Pick<Survey, 'notCodeCount' | 'undecidedMap'>,
  { command, isDry, isFull }: SweepOrder
): Outcome {
  const leftList = stepList
    .filter(({ action }) => action === undefined)
    .map(({ record }) => record)
  const currentList = leftList.filter(({ state }) => state === 'current')
  const groupList = [
    ...buildActionGroup(stepList, isDry),
    ...buildStateGroup(leftList, command),
  ]
  const isFailing = leftList.some(({ state }) =>
    command.failingList.includes(state)
  )
  const { length: currentCount } = currentList
  const report = buildReport(groupList, { currentCount, ...tally }, isFull)
  return { exitCode: Number(isFailing), output: `${report}\n` }
}

async function sweep(context: Context, order: SweepOrder): Promise<Outcome> {
  const { command, isDry, named } = order
  const { recordList, ...tally } = await survey(context, named)
  const stepList = recordList.map((record) => ({
    action: command.chooseAction(record),
    record,
  }))
  if (!isDry) {
    await applyAll(context.root, stepList)
  }
  return buildOutput(stepList, tally, order)
}

export { type Outcome, sweep }
