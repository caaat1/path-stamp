import { existsSync, readFileSync } from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

import { expected, problem } from './message.mjs'
import { Refusal } from './refusal.mjs'

export const configurationName = '.path-stamp.json'

const tableName = 'language.json'
const tableFile = fileURLToPath(new URL(`../${tableName}`, import.meta.url))
const tableKeyList = ['head', 'language']
const projectKeyList = ['filter', ...tableKeyList, 'path']
const filterKeyList = ['exclude', 'include']
const languageKeyList = ['close', 'file', 'forbid', 'head', 'open', 'require']
const headKeyList = ['start', 'whole']
const pathKindList = ['absolute', 'relative']

const isObject = (value) =>
  typeof value === 'object' && value !== null && !Array.isArray(value)

const isText = (value) => typeof value === 'string' && value !== ''

const isTextList = (value) => Array.isArray(value) && value.every(isText)

const demand = ({ expected: wanted, isMet, key, source }) => {
  if (!isMet) throw new Refusal(problem.invalidValue({ expected: wanted, key, source }))
}

const demandKey = ({ knownList, source, value }) => {
  for (const key of Object.keys(value)) {
    if (!knownList.includes(key)) throw new Refusal(problem.unknownKey({ key, knownList, source }))
  }
}

const readJson = ({ file, source }) => {
  try {
    return JSON.parse(readFileSync(file, 'utf8'))
  } catch (error) {
    throw new Refusal(problem.invalidJson({ detail: error.message, source }))
  }
}

const validateHead = ({ key, source, value }) => {
  demand({ expected: expected.head, isMet: isObject(value), key, source })
  demandKey({ knownList: headKeyList, source, value })
  for (const part of headKeyList) {
    demand({ expected: expected.text, isMet: isText(value[part]), key: `${key}.${part}`, source })
  }
}

const validateLanguage = ({ key, source, value }) => {
  demand({ expected: expected.object, isMet: isObject(value), key, source })
  demandKey({ knownList: languageKeyList, source, value })
  for (const part of ['close', 'open', 'require']) {
    const isMet = value[part] === undefined || isText(value[part])
    demand({ expected: expected.text, isMet, key: `${key}.${part}`, source })
  }
  for (const part of ['file', 'forbid', 'head']) {
    const isMet = value[part] === undefined || isTextList(value[part])
    demand({ expected: expected.textList, isMet, key: `${key}.${part}`, source })
  }
}

const validateFilter = ({ filter, source }) => {
  demand({ expected: expected.object, isMet: isObject(filter), key: 'filter', source })
  demandKey({ knownList: filterKeyList, source, value: filter })
  for (const part of filterKeyList) {
    const list = filter[part]
    const isMet =
      list === undefined || (isTextList(list) && (part === 'exclude' || list.length > 0))
    demand({ expected: expected.filterList, isMet, key: `filter.${part}`, source })
  }
}

const readLayer = ({ file, knownList, source }) => {
  const value = readJson({ file, source })
  demand({ expected: expected.object, isMet: isObject(value), key: source, source })
  demandKey({ knownList, source, value })
  const { head = {}, language = {} } = value
  demand({ expected: expected.object, isMet: isObject(head), key: 'head', source })
  demand({ expected: expected.object, isMet: isObject(language), key: 'language', source })
  for (const [name, entry] of Object.entries(head)) {
    validateHead({ key: `head.${name}`, source, value: entry })
  }
  for (const [name, entry] of Object.entries(language)) {
    validateLanguage({ key: `language.${name}`, source, value: entry })
  }
  return { ...value, head, language, source }
}

export const readTable = () =>
  readLayer({ file: tableFile, knownList: tableKeyList, source: tableName })

export const readConfiguration = ({ root }) => {
  const layerList = [readTable()]
  const file = path.join(root, configurationName)
  if (!existsSync(file)) {
    return { filter: { exclude: [], include: ['**'] }, layerList, pathKind: 'relative' }
  }
  const source = configurationName
  const project = readLayer({ file, knownList: projectKeyList, source })
  const { filter = {}, path: pathKind = 'relative' } = project
  validateFilter({ filter, source })
  demand({ expected: expected.path, isMet: pathKindList.includes(pathKind), key: 'path', source })
  return {
    filter: { exclude: filter.exclude ?? [], include: filter.include ?? ['**'] },
    layerList: [...layerList, project],
    pathKind,
  }
}
