import path from 'node:path'

import { expected, problem } from './message.mjs'
import { Refusal } from './refusal.mjs'

const none = 'none'

const compile = ({ key, pattern, source }) => {
  try {
    return new RegExp(pattern, 'iu')
  } catch (error) {
    throw new Refusal(problem.invalidPattern({ detail: error.message, key, source }))
  }
}

const compileHead = ({ entry, name, source }) => ({
  name,
  start: compile({ key: `head.${name}.start`, pattern: `^(?:${entry.start})`, source }),
  whole: compile({
    key: `head.${name}.whole`,
    pattern: `^(?:${entry.whole})[ \\t]*\\r?\\n`,
    source,
  }),
})

const buildHeadMap = (layerList) => {
  const headMap = new Map()
  for (const { head, source } of layerList) {
    for (const [name, entry] of Object.entries(head)) {
      headMap.set(name, compileHead({ entry, name, source }))
    }
  }
  return headMap
}

const buildClaimMap = (layerList) => {
  const claimMap = new Map()
  for (const { language, source } of layerList) {
    const layerMap = new Map()
    for (const [name, { file = [] }] of Object.entries(language)) {
      for (const entry of file) {
        const claim = entry.toLowerCase()
        const first = layerMap.get(claim)
        if (first !== undefined) {
          throw new Refusal(problem.claimTwice({ claim, first, second: name, source }))
        }
        layerMap.set(claim, name)
        claimMap.set(claim, name)
      }
    }
  }
  return claimMap
}

const buildLanguage = ({ entry, headMap, name, source }) => {
  const { close, forbid = [], head = [], open, require: required } = entry
  if (open === undefined) {
    throw new Refusal(
      problem.invalidValue({ expected: expected.open, key: `language.${name}.open`, source })
    )
  }
  if (required !== undefined && !head.includes(required)) {
    throw new Refusal(
      problem.invalidValue({ expected: expected.require, key: `language.${name}.require`, source })
    )
  }
  const headList = head.map((headName) => {
    const found = headMap.get(headName)
    if (found === undefined) {
      throw new Refusal(problem.unknownHead({ head: headName, language: name, source }))
    }
    return { ...found, isRequired: headName === required }
  })
  return { close: close === undefined ? '' : ` ${close}`, forbid, headList, name, open }
}

const buildLanguageMap = (layerList) => {
  const headMap = buildHeadMap(layerList)
  const mergedMap = new Map()
  for (const { language, source } of layerList) {
    for (const [name, entry] of Object.entries(language)) {
      mergedMap.set(name, { entry: { ...mergedMap.get(name)?.entry, ...entry }, source })
    }
  }
  mergedMap.delete(none)
  return new Map(
    [...mergedMap].map(([name, { entry, source }]) => [
      name,
      buildLanguage({ entry, headMap, name, source }),
    ])
  )
}

const listClaim = (name) => {
  const claimList = [name]
  for (let index = name.indexOf('.'); index !== -1; index = name.indexOf('.', index + 1)) {
    claimList.push(name.slice(index))
  }
  return claimList
}

export const findType = (file) => {
  const name = path.posix.basename(file)
  return path.posix.extname(name) || name
}

export const buildTable = (layerList) => {
  const claimMap = buildClaimMap(layerList)
  const languageMap = buildLanguageMap(layerList)
  const find = (file) => {
    const claim = listClaim(path.posix.basename(file).toLowerCase()).find((entry) =>
      claimMap.has(entry)
    )
    if (claim === undefined) return { isDecided: false }
    return { isDecided: true, language: languageMap.get(claimMap.get(claim)) }
  }
  return { find, languageList: [...languageMap.values()] }
}
