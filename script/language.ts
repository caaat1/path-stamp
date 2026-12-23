import path from 'node:path'

import type { Dictionary } from './dictionary.ts'
import { type MeasureHead, buildHeadMap } from './head.ts'
import type { LanguageEntry, Layer } from './layer.ts'
import { message } from './message.ts'
import { buildRefusal } from './read.ts'
import { RefusalError } from './refusal.ts'

type Head = Readonly<{ isRequired: boolean; measure: MeasureHead }>
type Language = Readonly<{
  close: string
  forbid: readonly string[]
  headList: readonly Head[]
  name: string
  open: string
}>
type Finding = Readonly<{
  isDecided: boolean
  language: Language | undefined
}>
type Table = Readonly<{
  find: (file: string) => Finding
  languageList: readonly Language[]
}>
type SourcedEntry = Readonly<{
  entry: LanguageEntry
  name: string
  source: string
}>

const none = 'none'

function listLayerClaim({ languageMap, source }: Layer): Dictionary<string> {
  const claimMap = new Map<string, string>()
  for (const [name, { file = [] }] of languageMap) {
    for (const item of file) {
      const claim = item.toLowerCase()
      const first = claimMap.get(claim)
      if (first !== undefined) {
        throw new RefusalError(
          message.problem.claimTwice({ claim, first, second: name, source })
        )
      }
      claimMap.set(claim, name)
    }
  }
  return claimMap
}

function mergeEntry(
  former: LanguageEntry | undefined,
  latter: LanguageEntry
): LanguageEntry {
  return {
    close: latter.close ?? former?.close,
    file: latter.file ?? former?.file,
    forbid: latter.forbid ?? former?.forbid,
    head: latter.head ?? former?.head,
    open: latter.open ?? former?.open,
    require: latter.require ?? former?.require,
  }
}

function mergeLayer(layerList: readonly Layer[]): readonly SourcedEntry[] {
  const mergedMap = new Map<string, SourcedEntry>()
  for (const { languageMap, source } of layerList) {
    for (const [name, latter] of languageMap) {
      const entry = mergeEntry(mergedMap.get(name)?.entry, latter)
      mergedMap.set(name, { entry, name, source })
    }
  }
  mergedMap.delete(none)
  return mergedMap.values().toArray()
}

function buildHeadList(
  { entry, name, source }: SourcedEntry,
  headMap: Dictionary<MeasureHead>
): readonly Head[] {
  const { head: nameList = [], require: required } = entry
  if (required !== undefined && !nameList.includes(required)) {
    const place = { key: `language.${name}.require`, source }
    throw buildRefusal(message.expected.require, place)
  }
  return nameList.map((head) => {
    const measure = headMap.get(head)
    if (measure === undefined) {
      throw new RefusalError(
        message.problem.unknownHead({ head, language: name, source })
      )
    }
    return { isRequired: head === required, measure }
  })
}

function spaceClose(close: string | undefined): string {
  if (close === undefined) {
    return ''
  }
  return ` ${close}`
}

function buildLanguage(
  sourced: SourcedEntry,
  headMap: Dictionary<MeasureHead>
): Language {
  const { entry, name, source } = sourced
  const { close, forbid = [], open } = entry
  if (open === undefined) {
    const place = { key: `language.${name}.open`, source }
    throw buildRefusal(message.expected.open, place)
  }
  return {
    close: spaceClose(close),
    forbid,
    headList: buildHeadList(sourced, headMap),
    name,
    open,
  }
}

function listSuffix(name: string): readonly string[] {
  return name
    .matchAll(/\./gv)
    .map(({ index }) => name.slice(index))
    .toArray()
}

function findType(file: string): string {
  const name = path.posix.basename(file)
  const suffix = path.posix.extname(name)
  if (suffix === '') {
    return name
  }
  return suffix
}

function buildTable(layerList: readonly Layer[]): Table {
  const claimMap = new Map(
    layerList.flatMap((layer) => [...listLayerClaim(layer)])
  )
  const headMap = buildHeadMap(layerList)
  const languageList = mergeLayer(layerList).map((sourced) =>
    buildLanguage(sourced, headMap)
  )
  const languageMap = new Map(
    languageList.map((language) => [language.name, language])
  )
  return {
    find: (file): Finding => {
      const name = path.posix.basename(file).toLowerCase()
      const claimed = [name, ...listSuffix(name)]
        .map((claim) => claimMap.get(claim))
        .find((found) => found !== undefined)
      return {
        isDecided: claimed !== undefined,
        language: languageMap.get(claimed ?? none),
      }
    },
    languageList,
  }
}

export { type Language, type Table, buildTable, findType }
