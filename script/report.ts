import { configName } from './config.ts'
import type { Dictionary } from './dictionary.ts'
import type { FileRecord } from './examine.ts'
import { type Count, type TypeCount, message } from './message.ts'

type Group = Readonly<{
  heading: (part: Count) => string
  recordList: readonly FileRecord[]
}>
type Tally = Readonly<{
  currentCount: number
  notCodeCount: number
  undecidedMap: Dictionary<number>
}>

const shownCount = 20

function describe(record: FileRecord): string {
  const { file, lineList, reason, said, state } = record
  if (state === 'displaced') {
    return message.detail.displaced({ file, lineList })
  }
  if (state === 'skipped' && reason !== undefined) {
    return message.detail.skipped({ file, reason })
  }
  if (said !== undefined && said !== file) {
    return message.detail.said({ file, said })
  }
  return file
}

function limit(
  recordList: readonly FileRecord[],
  isFull: boolean
): readonly FileRecord[] {
  if (isFull) {
    return recordList
  }
  return recordList.slice(0, shownCount)
}

function buildGroup({ heading, recordList }: Group, isFull: boolean): string {
  const shownList = limit(recordList, isFull)
  const lineList = shownList.map((record) => describe(record))
  const count = recordList.length - shownList.length
  if (count > 0) {
    lineList.push(message.detail.more({ count }))
  }
  return [
    heading({ count: recordList.length }),
    ...lineList.map((line) => `  ${line}`),
  ].join('\n')
}

function compareType(left: TypeCount, right: TypeCount): number {
  if (left.count !== right.count) {
    return right.count - left.count
  }
  return left.type.localeCompare(right.type)
}

function describeUndecided(undecidedMap: Dictionary<number>): string {
  const entryList = Array.from(undecidedMap, ([type, count]) => ({
    count,
    type,
  })).toSorted((left, right) => compareType(left, right))
  return message.summary.undecided({ entryList, source: configName })
}

function buildSummary(tally: Tally): string {
  const { currentCount, notCodeCount, undecidedMap } = tally
  const {
    summary: { current, notCode },
  } = message
  const lineList: readonly (readonly [boolean, string])[] = [
    [currentCount > 0, current({ count: currentCount })],
    [notCodeCount > 0, notCode({ count: notCodeCount })],
    [undecidedMap.size > 0, describeUndecided(undecidedMap)],
  ]
  return lineList
    .filter(([isShown]) => isShown)
    .map(([, line]) => line)
    .join('\n')
}

function buildReport(
  groupList: readonly Group[],
  tally: Tally,
  isFull: boolean
): string {
  const partList = groupList
    .filter(({ recordList }) => recordList.length > 0)
    .map((group) => buildGroup(group, isFull))
  if (partList.length === 0) {
    partList.push(message.summary.nothing)
  }
  return [...partList, buildSummary(tally)]
    .filter((part) => part !== '')
    .join('\n\n')
}

export { type Group, buildReport }
