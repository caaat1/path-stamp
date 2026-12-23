export const marker = '@path-stamp'

const byteOrderMark = 0xfeff
const blankRun = /^(?:[ \t]*\r?\n)+/u
const lineBreak = /\r?\n/u
const plain = { headList: [] }

const skipBlank = ({ offset, text }) =>
  offset + (blankRun.exec(text.slice(offset))?.[0].length ?? 0)

const findPlace = ({ language, text }) => {
  let offset = skipBlank({ offset: text.charCodeAt(0) === byteOrderMark ? 1 : 0, text })
  for (const { isRequired, start, whole } of language.headList) {
    const rest = text.slice(offset)
    if (start.test(rest)) {
      const head = whole.exec(rest)
      if (head === null) return undefined
      offset = skipBlank({ offset: offset + head[0].length, text })
    } else if (isRequired) {
      return undefined
    }
  }
  return offset
}

const alternate = (textList) =>
  [...new Set(textList)]
    .filter((text) => text !== '')
    .map((text) => RegExp.escape(text))
    .join('|')

const countLine = ({ offset, text }) => text.slice(0, offset).split(lineBreak).length

export const buildStamper = ({ languageList }) => {
  const open = alternate(languageList.map((language) => language.open))
  const close = alternate(languageList.map((language) => language.close))
  const line = `^(?<open>${open})[ \\t]*${RegExp.escape(marker)}[ \\t]+(?<path>\\S.*?)(?:${close})?[ \\t]*`
  const own = new RegExp(`${line}(?:\\r?\\n(?:[ \\t]*\\r?\\n)?|$)`, 'u')
  const any = new RegExp(`${line}$`, 'gmu')

  const inspect = ({ language, text }) => {
    const place = findPlace({ language: language ?? plain, text })
    const match = place === undefined ? null : own.exec(text.slice(place))
    const stamp =
      match === null
        ? undefined
        : {
            end: place + match[0].length,
            open: match.groups.open,
            path: match.groups.path,
            start: place,
          }
    const displacedLineList =
      language === undefined
        ? []
        : [...text.matchAll(any)]
            .filter(({ index }) => index !== stamp?.start)
            .map(({ index }) => countLine({ offset: index, text }))
    return { displacedLineList, place, stamp }
  }

  const strip = ({ language, text }) => {
    const { stamp } = inspect({ language, text })
    return stamp === undefined ? text : text.slice(0, stamp.start) + text.slice(stamp.end)
  }

  const write = ({ language, path, text }) => {
    if (language.forbid.some((part) => path.includes(part))) return undefined
    const bare = strip({ language, text })
    const { place } = inspect({ language, text: bare })
    if (place === undefined) return undefined
    const end = lineBreak.exec(bare)?.[0] ?? '\n'
    const comment = `${language.open} ${marker} ${path}${language.close}`
    const stamped = bare.slice(0, place) + comment + end + end + bare.slice(place)
    const { displacedLineList, stamp } = inspect({ language, text: stamped })
    const isSound =
      stamp?.path === path &&
      stamp.start === place &&
      displacedLineList.length === 0 &&
      strip({ language, text: stamped }) === bare
    return isSound ? stamped : undefined
  }

  return { inspect, strip, write }
}
