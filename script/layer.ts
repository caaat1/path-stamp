import type { Dictionary } from './dictionary.ts'
import { message } from './message.ts'
import {
  type Entry,
  type Place,
  readEntry,
  readOptionalText,
  readOptionalTextList,
  readText,
  refuseUnknownKey,
} from './read.ts'

type HeadEntry = Readonly<{ start: string; whole: string }>
type LanguageEntry = Readonly<{
  close: string | undefined
  file: readonly string[] | undefined
  forbid: readonly string[] | undefined
  head: readonly string[] | undefined
  open: string | undefined
  require: string | undefined
}>
type Layer = Readonly<{
  headMap: Dictionary<HeadEntry>
  languageMap: Dictionary<LanguageEntry>
  source: string
}>

const headKeyList = ['start', 'whole']
const languageKeyList = ['close', 'file', 'forbid', 'head', 'open', 'require']

function deepen(place: Place, part: string): Place {
  return { key: `${place.key}.${part}`, source: place.source }
}

function readHeadEntry(value: unknown, place: Place): HeadEntry {
  const entry = readEntry(value, place, message.expected.head)
  refuseUnknownKey(entry, headKeyList, place.source)
  const { start, whole } = entry
  return {
    start: readText(start, deepen(place, 'start')),
    whole: readText(whole, deepen(place, 'whole')),
  }
}

function readLanguageEntry(value: unknown, place: Place): LanguageEntry {
  const entry = readEntry(value, place, message.expected.object)
  refuseUnknownKey(entry, languageKeyList, place.source)
  const { close, file, forbid, head, open, require: required } = entry
  const {
    expected: { textList },
  } = message
  return {
    close: readOptionalText(close, deepen(place, 'close')),
    file: readOptionalTextList(file, deepen(place, 'file'), textList),
    forbid: readOptionalTextList(forbid, deepen(place, 'forbid'), textList),
    head: readOptionalTextList(head, deepen(place, 'head'), textList),
    open: readOptionalText(open, deepen(place, 'open')),
    require: readOptionalText(required, deepen(place, 'require')),
  }
}

function readSection<T_Item>(
  value: unknown,
  place: Place,
  readItem: (item: unknown, itemPlace: Place) => T_Item
): Dictionary<T_Item> {
  const section = readEntry(value, place, message.expected.object)
  return new Map(
    Object.entries(section).map(([name, item]) => [
      name,
      readItem(item, deepen(place, name)),
    ])
  )
}

function readLayer(entry: Entry, source: string): Layer {
  const { head = {}, language = {} } = entry
  return {
    headMap: readSection(head, { key: 'head', source }, readHeadEntry),
    languageMap: readSection(
      language,
      { key: 'language', source },
      readLanguageEntry
    ),
    source,
  }
}

export { type HeadEntry, type LanguageEntry, type Layer, readLayer }
