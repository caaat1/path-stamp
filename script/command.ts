import type { FileRecord, FileState } from './examine.ts'
import { type Count, message } from './message.ts'

type Action = 'refresh' | 'remove' | 'stamp'
type ChooseAction = (record: FileRecord) => Action | undefined
type Command = Readonly<{
  chooseAction: ChooseAction
  failingList: readonly FileState[]
  name: string
  shownList: readonly FileState[]
}>
type BuildHeading = (part: Count) => string
type ActionHeading = Readonly<{
  action: Action
  done: BuildHeading
  planned: BuildHeading
}>
type StateHeading = Readonly<{
  heading: BuildHeading
  state: FileState
}>

const actionHeadingList: readonly ActionHeading[] = [
  {
    action: 'stamp',
    done: message.heading.stamped,
    planned: message.heading.wouldStamp,
  },
  {
    action: 'refresh',
    done: message.heading.refreshed,
    planned: message.heading.wouldRefresh,
  },
  {
    action: 'remove',
    done: message.heading.removed,
    planned: message.heading.wouldRemove,
  },
]

const stateHeadingList: readonly StateHeading[] = [
  { heading: message.heading.missing, state: 'missing' },
  { heading: message.heading.stale, state: 'stale' },
  { heading: message.heading.outside, state: 'outside' },
  { heading: message.heading.displaced, state: 'displaced' },
  { heading: message.heading.skipped, state: 'skipped' },
]

function chooseRefresh(record: FileRecord): Action | undefined {
  const { isRight, said, stamped } = record
  if (said === undefined || isRight || stamped === undefined) {
    return undefined
  }
  return 'refresh'
}

function chooseAdd(record: FileRecord): Action | undefined {
  if (record.state === 'missing') {
    return 'stamp'
  }
  return chooseRefresh(record)
}

function chooseRemove({ said }: FileRecord): Action | undefined {
  if (said === undefined) {
    return undefined
  }
  return 'remove'
}

function chooseNothing(): Action | undefined {
  return undefined
}

const commandList: readonly Command[] = [
  {
    chooseAction: chooseAdd,
    failingList: ['displaced'],
    name: 'add',
    shownList: ['outside', 'displaced', 'skipped'],
  },
  {
    chooseAction: chooseNothing,
    failingList: ['missing', 'stale', 'outside', 'displaced'],
    name: 'check',
    shownList: ['missing', 'stale', 'outside', 'displaced', 'skipped'],
  },
  {
    chooseAction: chooseRefresh,
    failingList: ['displaced'],
    name: 'refresh',
    shownList: ['outside', 'displaced'],
  },
  {
    chooseAction: chooseRemove,
    failingList: ['displaced'],
    name: 'remove',
    shownList: ['displaced'],
  },
]

function pickText(
  { bare, stamped }: FileRecord,
  action: Action | undefined
): string | undefined {
  if (action === undefined) {
    return undefined
  }
  if (action === 'remove') {
    return bare
  }
  return stamped
}

function findCommand(name: string): Command | undefined {
  return commandList.find((command) => command.name === name)
}

export {
  type Action,
  type ChooseAction,
  type Command,
  actionHeadingList,
  chooseAdd,
  chooseRefresh,
  chooseRemove,
  findCommand,
  pickText,
  stateHeadingList,
}
