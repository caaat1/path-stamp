import { message } from './message.ts'
import { RefusalError } from './refusal.ts'

type Entry = Readonly<Record<string, unknown>>
type Place = Readonly<{ key: string; source: string }>

function isEntry(value: unknown): value is Entry {
  return Object(value) === value && !Array.isArray(value)
}

function isText(value: unknown): value is string {
  return typeof value === 'string' && value !== ''
}

function isTextList(value: unknown): value is readonly string[] {
  return Array.isArray(value) && value.every((item) => isText(item))
}

function buildRefusal(expected: string, place: Place): RefusalError {
  return new RefusalError(message.problem.invalidValue({ expected, ...place }))
}

function readEntry(value: unknown, place: Place, expected: string): Entry {
  if (!isEntry(value)) {
    throw buildRefusal(expected, place)
  }
  return value
}

function readText(value: unknown, place: Place): string {
  if (!isText(value)) {
    throw buildRefusal(message.expected.text, place)
  }
  return value
}

function readOptionalText(value: unknown, place: Place): string | undefined {
  if (value === undefined) {
    return undefined
  }
  return readText(value, place)
}

function readOptionalTextList(
  value: unknown,
  place: Place,
  expected: string
): readonly string[] | undefined {
  if (value === undefined) {
    return undefined
  }
  if (!isTextList(value)) {
    throw buildRefusal(expected, place)
  }
  return value
}

function refuseUnknownKey(
  entry: Entry,
  knownList: readonly string[],
  source: string
): void {
  const key = Object.keys(entry).find((name) => !knownList.includes(name))
  if (key !== undefined) {
    throw new RefusalError(
      message.problem.unknownKey({ key, knownList, source })
    )
  }
}

export {
  type Entry,
  type Place,
  buildRefusal,
  readEntry,
  readOptionalText,
  readOptionalTextList,
  readText,
  refuseUnknownKey,
}
