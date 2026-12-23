import path from 'node:path'

import type { Filter } from './config.ts'
import type { Dictionary } from './dictionary.ts'
import { type FileRecord, type Setting, examine } from './examine.ts'
import { isFile } from './file.ts'
import { type Language, type Table, findType } from './language.ts'
import { listChosen, listMarked, listTracked } from './repository.ts'

type Context = Readonly<{
  filter: Filter
  table: Table
}> &
  Setting
type Survey = Readonly<{
  notCodeCount: number
  recordList: readonly FileRecord[]
  undecidedMap: Dictionary<number>
}>
type Prospect = Readonly<{
  file: string
  isChosen: boolean
  isDecided: boolean
  isMarked: boolean
  language: Language | undefined
}>

function countType(fileList: readonly string[]): Dictionary<number> {
  const countMap = new Map<string, number>()
  for (const file of fileList) {
    const type = findType(file)
    countMap.set(type, (countMap.get(type) ?? 0) + 1)
  }
  return countMap
}

async function listProspect(
  { filter, root, table }: Context,
  named: readonly string[] | undefined
): Promise<readonly Prospect[]> {
  const [trackedList, chosenSet, markedSet] = await Promise.all([
    listTracked(root),
    listChosen(root, filter),
    listMarked(root),
  ])
  const namedSet = new Set(named ?? trackedList)
  const prospectList = trackedList
    .filter((file) => namedSet.has(file))
    .map((file) => ({
      file,
      isChosen: chosenSet.has(file),
      isMarked: markedSet.has(file),
      ...table.find(file),
    }))
    .filter(({ isChosen, isMarked }) => isChosen || isMarked)
  const checkedList = await Array.fromAsync(prospectList, async (prospect) => ({
    isPresent: await isFile(path.join(root, prospect.file)),
    prospect,
  }))
  return checkedList
    .filter(({ isPresent }) => isPresent)
    .map(({ prospect }) => prospect)
}

async function survey(
  context: Context,
  named: readonly string[] | undefined
): Promise<Survey> {
  const prospectList = await listProspect(context, named)
  const plainList = prospectList.filter(
    ({ isChosen, language }) => isChosen && language === undefined
  )
  const recordList = await Array.fromAsync(
    prospectList.filter(
      ({ isMarked, language }) => isMarked || language !== undefined
    ),
    async ({ file, isChosen, language }) =>
      await examine(
        { file, isChosen: isChosen && language !== undefined, language },
        context
      )
  )
  const undecidedList = plainList.filter(({ isDecided }) => !isDecided)
  return {
    notCodeCount: plainList.length - undecidedList.length,
    recordList: recordList.filter(({ state }) => state !== 'unrelated'),
    undecidedMap: countType(undecidedList.map(({ file }) => file)),
  }
}

export { type Context, type Survey, survey }
