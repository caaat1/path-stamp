import type { Dictionary } from './dictionary.ts'
import type { HeadEntry, Layer } from './layer.ts'
import { message } from './message.ts'
import { buildPattern } from './pattern.ts'
import { RefusalError, readErrorField } from './refusal.ts'

type HeadSpan = 'absent' | 'incomplete' | number
type MeasureHead = (text: string) => HeadSpan
type HeadPart = Readonly<{
  key: string
  pattern: string
  source: string
}>

function compile({ key, pattern, source }: HeadPart): RegExp {
  try {
    return buildPattern(pattern, 'i')
  } catch (error) {
    const detail = readErrorField(error, 'message')
    throw new RefusalError(
      message.problem.invalidPattern({ detail, key, source }),
      { cause: error }
    )
  }
}

function compileHead(
  entry: HeadEntry,
  name: string,
  source: string
): MeasureHead {
  const start = compile({
    key: `head.${name}.start`,
    pattern: `^(?:${entry.start})`,
    source,
  })
  const whole = compile({
    key: `head.${name}.whole`,
    pattern: String.raw`^(?:${entry.whole})[ \t]*\r?\n`,
    source,
  })
  function measure(text: string): HeadSpan {
    if (!start.test(text)) {
      return 'absent'
    }
    const [head] = whole.exec(text) ?? []
    return head?.length ?? 'incomplete'
  }
  return measure
}

function buildHeadMap(layerList: readonly Layer[]): Dictionary<MeasureHead> {
  return new Map(
    layerList.flatMap(({ headMap, source }) =>
      Array.from(
        headMap,
        ([name, entry]) => [name, compileHead(entry, name, source)] as const
      )
    )
  )
}

export { type HeadSpan, type MeasureHead, buildHeadMap }
