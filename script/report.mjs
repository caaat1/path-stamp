import { detail, heading, reason as reasonText, summary } from './message.mjs'

const shownCount = 20

const describe = ({ file, lineList, reason, said, state }) => {
  if (state === 'displaced') return detail.displaced({ file, lineList })
  if (state === 'skipped') return detail.skipped({ file, reasonText: reasonText[reason] })
  if (said !== undefined && said !== file) return detail.said({ file, said })
  return file
}

const buildGroup = ({ isFull, name, recordList }) => {
  if (recordList.length === 0) return []
  const shownList = isFull ? recordList : recordList.slice(0, shownCount)
  const restCount = recordList.length - shownList.length
  const lineList = shownList.map((record) => `  ${describe(record)}`)
  if (restCount > 0) lineList.push(`  ${detail.more({ count: restCount })}`)
  return [[heading[name]({ count: recordList.length }), ...lineList].join('\n')]
}

const buildSummary = ({ currentCount, notCodeCount, undecidedMap }) => {
  const lineList = []
  if (currentCount > 0) lineList.push(summary.current({ count: currentCount }))
  if (notCodeCount > 0) lineList.push(summary.notCode({ count: notCodeCount }))
  if (undecidedMap.size > 0) {
    const entryList = [...undecidedMap]
      .map(([type, count]) => ({ count, type }))
      .toSorted((left, right) => right.count - left.count || (left.type < right.type ? -1 : 1))
    lineList.push(summary.undecided({ entryList }))
  }
  return lineList.length === 0 ? [] : [lineList.join('\n')]
}

export const buildReport = ({ groupMap, isFull, notCodeCount, undecidedMap }) => {
  const { current = [], ...listedMap } = groupMap
  const groupList = Object.entries(listedMap).flatMap(([name, recordList]) =>
    buildGroup({ isFull, name, recordList })
  )
  return [
    ...(groupList.length === 0 ? [summary.nothing] : groupList),
    ...buildSummary({ currentCount: current.length, notCodeCount, undecidedMap }),
  ].join('\n\n')
}
