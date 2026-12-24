import path from 'node:path'
import { fileURLToPath } from 'node:url'

import { isFile, readTextFile } from './file.ts'
import { type Layer, readLayer } from './layer.ts'
import { message } from './message.ts'
import {
  type Entry,
  buildRefusal,
  readEntry,
  readOptionalTextList,
  refuseUnknownKey,
} from './read.ts'
import { RefusalError, readErrorField } from './refusal.ts'

type Filter = Readonly<{
  exclude: readonly string[]
  include: readonly string[]
}>
type PathKind = 'absolute' | 'relative'
type Config = Readonly<{
  filter: Filter
  layerList: readonly Layer[]
  pathKind: PathKind
}>

const configName = '.path-stamp.json'
const tableName = 'language.json'
const userTableName = '~/.config/path-stamp/language.json'
const tableKeyList = ['head', 'language']
const projectKeyList = ['filter', 'head', 'language', 'path']
const filterKeyList = ['exclude', 'include']
const everything = ['**']

function parseJson(text: string, source: string): Readonly<{ value: unknown }> {
  try {
    const value: unknown = JSON.parse(text)
    return { value }
  } catch (error) {
    const detail = readErrorField(error, 'message')
    throw new RefusalError(message.problem.invalidJson({ detail, source }), {
      cause: error,
    })
  }
}

function parse(text: string, source: string): Entry {
  const place = { key: source, source }
  const { value } = parseJson(text, source)
  return readEntry(value, place, message.expected.object)
}

function parseContent(text: string | undefined, source: string): Entry {
  if (text === undefined) {
    throw new RefusalError(
      message.problem.unreadable({
        detail: message.reason.notText,
        file: source,
      })
    )
  }
  return parse(text, source)
}

async function readSource(file: string, source: string): Promise<Entry> {
  return parseContent(await readTextFile(file), source)
}

function readFilterList(value: unknown, key: string): readonly string[] {
  const place = { key: `filter.${key}`, source: configName }
  const {
    expected: { filterList: expected },
  } = message
  const list = readOptionalTextList(value, place, expected)
  if (key === 'exclude') {
    return list ?? []
  }
  if (list?.length === 0) {
    throw buildRefusal(expected, place)
  }
  return list ?? everything
}

function readFilter(value: unknown): Filter {
  const place = { key: 'filter', source: configName }
  const entry = readEntry(value, place, message.expected.object)
  refuseUnknownKey(entry, filterKeyList, configName)
  const { exclude, include } = entry
  return {
    exclude: readFilterList(exclude, 'exclude'),
    include: readFilterList(include, 'include'),
  }
}

function readPathKind(value: unknown): PathKind {
  if (value === 'absolute' || value === 'relative') {
    return value
  }
  throw buildRefusal(message.expected.path, {
    key: 'path',
    source: configName,
  })
}

async function readTable(): Promise<Layer> {
  const file = fileURLToPath(new URL(`../${tableName}`, import.meta.url))
  const entry = await readSource(file, tableName)
  refuseUnknownKey(entry, tableKeyList, tableName)
  return readLayer(entry, tableName)
}

async function readUserText(home: string): Promise<string | undefined> {
  const file = path.join(home, path.posix.relative('~', userTableName))
  try {
    return await readTextFile(file)
  } catch (error) {
    if (readErrorField(error, 'code') === 'ENOENT') {
      return '{}'
    }
    const detail = readErrorField(error, 'message')
    throw new RefusalError(
      message.problem.unreadable({ detail, file: userTableName }),
      { cause: error }
    )
  }
}

async function readUserTable(home: string): Promise<Layer> {
  const entry = parseContent(await readUserText(home), userTableName)
  refuseUnknownKey(entry, tableKeyList, userTableName)
  return readLayer(entry, userTableName)
}

async function readProject(root: string): Promise<Entry> {
  const file = path.join(root, configName)
  if (await isFile(file)) {
    return await readSource(file, configName)
  }
  return {}
}

async function readConfig(root: string, home: string): Promise<Config> {
  const entry = await readProject(root)
  refuseUnknownKey(entry, projectKeyList, configName)
  const { filter = {}, path: pathKind = 'relative' } = entry
  return {
    filter: readFilter(filter),
    layerList: [
      await readTable(),
      await readUserTable(home),
      readLayer(entry, configName),
    ],
    pathKind: readPathKind(pathKind),
  }
}

export {
  type Config as Configuration,
  type Filter,
  type PathKind,
  configName,
  readConfig as readConfiguration,
  readTable,
  userTableName,
}
