import { lstatSync, readFileSync } from 'node:fs'
import path from 'node:path'

import { findType } from './language.mjs'
import { listChosen, listMarked, listTracked } from './repository.mjs'

const generatedMark = /@generated\b|\bdo not edit\b/iu
const generatedReach = 1000
const minifiedName = /\.min\.[^.]+$/iu
const nul = String.fromCharCode(0)
const signatureMark = /^# SIG # Begin signature block/mu

const readText = (file) => {
  try {
    const text = new TextDecoder('utf-8', { fatal: true, ignoreBOM: true }).decode(
      readFileSync(file)
    )
    return text.includes(nul) ? undefined : text
  } catch (error) {
    if (error.code === 'ERR_ENCODING_INVALID_ENCODED_DATA') return undefined
    throw error
  }
}

const isPresent = (file) => lstatSync(file, { throwIfNoEntry: false })?.isFile() === true

const findReason = ({ bare, file, place, stamped }) => {
  if (bare.trim() === '') return 'empty'
  if (minifiedName.test(file)) return 'minified'
  if (generatedMark.test(bare.slice(0, generatedReach))) return 'generated'
  if (signatureMark.test(bare)) return 'signed'
  if (place === undefined) return 'noPlace'
  if (stamped === undefined) return 'unwritable'
  return undefined
}

const findState = ({ isChosen, isRight, reason, stamp }) => {
  if (stamp === undefined) {
    if (!isChosen) return 'unrelated'
    return reason === undefined ? 'missing' : 'skipped'
  }
  if (!isChosen || reason !== undefined) return 'outside'
  return isRight ? 'current' : 'stale'
}

export const examine = ({ file, isChosen, language, pathKind, root, stamper }) => {
  const text = readText(path.join(root, file))
  if (text === undefined) {
    return { file, reason: 'notText', state: isChosen ? 'skipped' : 'unrelated' }
  }
  const { displacedLineList, place, stamp } = stamper.inspect({ language, text })
  if (displacedLineList.length > 0) {
    return { file, lineList: displacedLineList, state: 'displaced' }
  }
  const bare = stamper.strip({ language, text })
  const wanted = pathKind === 'absolute' ? path.posix.join(root, file) : file
  const stamped =
    language === undefined ? undefined : stamper.write({ language, path: wanted, text })
  const reason =
    language === undefined ? 'undecided' : findReason({ bare, file, place, stamped })
  const isRight = stamp?.path === wanted && stamp.open === language?.open
  return {
    bare,
    file,
    isRight,
    reason,
    said: stamp?.path,
    stamped,
    state: findState({ isChosen, isRight, reason, stamp }),
  }
}

export const survey = ({ filter, named, pathKind, root, stamper, table }) => {
  const chosenSet = new Set(listChosen({ filter, root }))
  const markedSet = new Set(listMarked({ root }))
  const namedSet = named === undefined ? undefined : new Set(named)
  const recordList = []
  const undecidedMap = new Map()
  let notCodeCount = 0
  for (const file of listTracked({ root })) {
    const isChosen = chosenSet.has(file)
    const isMarked = markedSet.has(file)
    const isNamed = namedSet === undefined || namedSet.has(file)
    if (!isNamed || !(isChosen || isMarked) || !isPresent(path.join(root, file))) continue
    const { isDecided, language } = table.find(file)
    if (language !== undefined || isMarked) {
      const record = examine({
        file,
        isChosen: isChosen && language !== undefined,
        language,
        pathKind,
        root,
        stamper,
      })
      if (record.state !== 'unrelated') recordList.push(record)
    }
    if (isChosen && isDecided && language === undefined) notCodeCount += 1
    if (isChosen && !isDecided) {
      const type = findType(file)
      undecidedMap.set(type, (undecidedMap.get(type) ?? 0) + 1)
    }
  }
  return { notCodeCount, recordList, undecidedMap }
}
