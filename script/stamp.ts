import { buildPattern } from './pattern.ts'
import type { Language } from './language.ts'

type FoundStamp = Readonly<{
  index: number
  length: number
  open: string
  path: string
}>
type StampReader = Readonly<{
  readAll: (text: string) => readonly FoundStamp[]
  readFirst: (text: string) => FoundStamp | undefined
}>
type Subject = Readonly<{
  language: Language | undefined
  reader: StampReader
  text: string
}>
type Inspection = Readonly<{
  displacedLineList: readonly number[]
  place: number | undefined
  stamp: FoundStamp | undefined
}>
type WriteOrder = Readonly<{
  language: Language
  path: string
  reader: StampReader
  text: string
}>

const marker = '@path-stamp'
const byteOrderMark = 0xfe_ff
const blankRun = /^\s*\n/v
const lineBreak = /\r?\n/v

function alternate(textList: readonly string[]): string {
  return [...new Set(textList)]
    .filter((text) => text !== '')
    .map((text) => RegExp.escape(text))
    .join('|')
}

function buildStampReader(languageList: readonly Language[]): StampReader {
  const opening = alternate(languageList.map((language) => language.open))
  const closing = alternate(languageList.map((language) => language.close))
  const mark = RegExp.escape(marker)
  const start = String.raw`^(?<open>${opening})[ \t]*${mark}`
  const line = String.raw`${start}[ \t]+(?<path>\S.*?)(?:${closing})?[ \t]*`
  const own = buildPattern(String.raw`${line}(?:\r?\n(?:[ \t]*\r?\n)?|$)`, '')
  const any = buildPattern(`${line}$`, 'gm')
  return {
    readAll: (text): readonly FoundStamp[] =>
      Array.from(text.matchAll(any), ({ 0: { length }, groups, index }) => ({
        index,
        length,
        open: groups?.['open'] ?? '',
        path: groups?.['path'] ?? '',
      })),
    readFirst: (text): FoundStamp | undefined => {
      const { 0: { length } = '', groups } = own.exec(text) ?? {}
      if (groups === undefined) {
        return undefined
      }
      const { open = '', path = '' } = groups
      return { index: 0, length, open, path }
    },
  }
}

function skipBlank(text: string, offset: number): number {
  const [blank = ''] = blankRun.exec(text.slice(offset)) ?? []
  return offset + blank.length
}

function findStart(text: string): number {
  return skipBlank(text, Number(text.codePointAt(0) === byteOrderMark))
}

function findPlace(
  text: string,
  headList: Language['headList']
): number | undefined {
  let offset = findStart(text)
  for (const { isRequired, measure } of headList) {
    const span = measure(text.slice(offset))
    if (span === 'incomplete' || (span === 'absent' && isRequired)) {
      return undefined
    }
    if (span !== 'absent') {
      offset = skipBlank(text, offset + span)
    }
  }
  return offset
}

function findStamp(
  { reader, text }: Subject,
  place: number | undefined
): FoundStamp | undefined {
  if (place === undefined) {
    return undefined
  }
  const found = reader.readFirst(text.slice(place))
  if (found === undefined) {
    return undefined
  }
  return { ...found, index: place }
}

function listDisplacedLine(
  { language, reader, text }: Subject,
  stamp: FoundStamp | undefined
): readonly number[] {
  if (language === undefined) {
    return []
  }
  return reader
    .readAll(text)
    .filter(({ index }) => index !== stamp?.index)
    .map(({ index }) => text.slice(0, index).split(lineBreak).length)
}

function inspect(subject: Subject): Inspection {
  const place = findPlace(subject.text, subject.language?.headList ?? [])
  const stamp = findStamp(subject, place)
  return { displacedLineList: listDisplacedLine(subject, stamp), place, stamp }
}

function strip(subject: Subject): string {
  const { text } = subject
  const { stamp } = inspect(subject)
  if (stamp === undefined) {
    return text
  }
  return text.slice(0, stamp.index) + text.slice(stamp.index + stamp.length)
}

function isSound(
  { language, path, reader, text }: WriteOrder,
  bare: string
): boolean {
  const subject = { language, reader, text }
  const { displacedLineList, stamp } = inspect(subject)
  return (
    stamp?.path === path &&
    displacedLineList.length === 0 &&
    strip(subject) === bare
  )
}

function insert(
  { language, path }: WriteOrder,
  bare: string,
  place: number
): string {
  const end = lineBreak.exec(bare)?.at(0) ?? '\n'
  const comment = `${language.open} ${marker} ${path}${language.close}`
  return bare.slice(0, place) + comment + end + end + bare.slice(place)
}

function write(order: WriteOrder): string | undefined {
  const { language, path } = order
  const bare = strip(order)
  const { place } = inspect({ ...order, text: bare })
  const isForbidden = language.forbid.some((part) => path.includes(part))
  if (place === undefined || isForbidden) {
    return undefined
  }
  const text = insert(order, bare, place)
  if (!isSound({ ...order, text }, bare)) {
    return undefined
  }
  return text
}

export {
  type FoundStamp,
  type Inspection,
  type StampReader,
  type Subject,
  buildStampReader,
  inspect,
  marker,
  strip,
  write,
}
