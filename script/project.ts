import { homedir } from 'node:os'

import {
  type ChooseAction,
  chooseAdd,
  chooseRefresh,
  chooseRemove,
  pickText,
} from './command.ts'
import { readContext } from './context.ts'
import { type FileRecord, type FileState, judge } from './examine.ts'
import { locate } from './locate.ts'
import type { Context } from './survey.ts'

type Source = Readonly<{ file: string; text: string }>
type Examination = Readonly<{
  displacedLineList: readonly number[]
  path: string | undefined
  reason: string | undefined
  state: Exclude<FileState, 'unrelated'>
}>
type Project = Readonly<{
  add: (source: Source) => string
  examine: (source: Source) => Examination
  refresh: (source: Source) => string
  remove: (source: Source) => string
  root: string
}>
type ProjectOption = Readonly<{ home?: string }>

function judgeSource(source: Source, context: Context): FileRecord {
  const file = locate(context.root, source.file)
  const { language } = context.table.find(file)
  return judge({ file, isChosen: true, language }, source.text, context)
}

function readState(state: FileState): Examination['state'] {
  if (state === 'unrelated') {
    return 'skipped'
  }
  return state
}

function examineSource(source: Source, context: Context): Examination {
  const {
    lineList: displacedLineList,
    reason,
    said,
    state,
  } = judgeSource(source, context)
  return { displacedLineList, path: said, reason, state: readState(state) }
}

function change(
  source: Source,
  context: Context,
  chooseAction: ChooseAction
): string {
  const record = judgeSource(source, context)
  return pickText(record, chooseAction(record)) ?? source.text
}

async function openProject(
  folder: string,
  { home = homedir() }: ProjectOption = {}
): Promise<Project> {
  const context = await readContext({ cwd: folder, home })
  return {
    add: (source): string => change(source, context, chooseAdd),
    examine: (source): Examination => examineSource(source, context),
    refresh: (source): string => change(source, context, chooseRefresh),
    remove: (source): string => change(source, context, chooseRemove),
    root: context.root,
  }
}

export {
  type Examination,
  type Project,
  type ProjectOption,
  type Source,
  openProject,
}

export { RefusalError } from './refusal.ts'
