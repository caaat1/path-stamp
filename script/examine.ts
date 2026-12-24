import path from 'node:path'

import type { PathKind } from './config.ts'
import { readTextFile } from './file.ts'
import type { Language } from './language.ts'
import { message } from './message.ts'
import {
  type FoundStamp,
  type StampReader,
  type Subject,
  inspect,
  strip,
  write,
} from './stamp.ts'

type Reason = (typeof message.reason)[keyof typeof message.reason]
type FileState =
  | 'current'
  | 'displaced'
  | 'missing'
  | 'outside'
  | 'skipped'
  | 'stale'
  | 'unrelated'
type FileRecord = Readonly<{
  bare: string
  file: string
  isRight: boolean
  lineList: readonly number[]
  reason: Reason | undefined
  said: string | undefined
  stamped: string | undefined
  state: FileState
}>
type Setting = Readonly<{
  pathKind: PathKind
  reader: StampReader
  root: string
}>
type Candidate = Readonly<{
  file: string
  isChosen: boolean
  language: Language | undefined
}>
type Draft = Readonly<{
  bare: string
  file: string
  place: number | undefined
  stamped: string | undefined
}>
type Standing = Readonly<{
  isChosen: boolean
  isRight: boolean
  reason: Reason | undefined
  stamp: FoundStamp | undefined
}>

const generatedMark = /@generated\b|\bdo not edit\b/iv
const generatedReach = 1000
const minifiedName = /\.min\.[^.]+$/iv
const signatureMark = /^# SIG # Begin signature block/mv

function findReason(draft: Draft): Reason | undefined {
  const { bare, file, place, stamped } = draft
  const { reason } = message
  const verdictList: readonly (readonly [boolean, Reason])[] = [
    [bare.trim() === '', reason.empty],
    [minifiedName.test(file), reason.minified],
    [generatedMark.test(bare.slice(0, generatedReach)), reason.generated],
    [signatureMark.test(bare), reason.signed],
    [place === undefined, reason.noPlace],
    [stamped === undefined, reason.unwritable],
  ]
  const [, verdict] = verdictList.find(([isMet]) => isMet) ?? []
  return verdict
}

function findUnstampedState({ isChosen, reason }: Standing): FileState {
  if (!isChosen) {
    return 'unrelated'
  }
  if (reason === undefined) {
    return 'missing'
  }
  return 'skipped'
}

function findState(standing: Standing): FileState {
  const { isChosen, isRight, reason, stamp } = standing
  if (stamp === undefined) {
    return findUnstampedState(standing)
  }
  if (!isChosen || reason !== undefined) {
    return 'outside'
  }
  if (isRight) {
    return 'current'
  }
  return 'stale'
}

function buildPlainRecord(
  file: string,
  part: Partial<FileRecord> & Pick<FileRecord, 'state'>
): FileRecord {
  return {
    bare: '',
    file,
    isRight: false,
    lineList: [],
    reason: undefined,
    said: undefined,
    stamped: undefined,
    ...part,
  }
}

function spell(file: string, { pathKind, root }: Setting): string {
  if (pathKind === 'absolute') {
    return path.posix.join(root, file)
  }
  return file
}

function judgeUndecided(
  { file, isChosen }: Candidate,
  subject: Subject
): FileRecord {
  const { stamp } = inspect(subject)
  const {
    reason: { undecided: reason },
  } = message
  return buildPlainRecord(file, {
    bare: strip(subject),
    reason,
    said: stamp?.path,
    state: findState({ isChosen, isRight: false, reason, stamp }),
  })
}

function judgeDecided(
  { file, isChosen }: Candidate,
  subject: Readonly<{ language: Language }> & Subject,
  wanted: string
): FileRecord {
  const { place, stamp } = inspect(subject)
  const bare = strip(subject)
  const stamped = write({ ...subject, path: wanted })
  const reason = findReason({ bare, file, place, stamped })
  const isRight = stamp?.path === wanted && stamp.open === subject.language.open
  return buildPlainRecord(file, {
    bare,
    isRight,
    reason,
    said: stamp?.path,
    stamped,
    state: findState({ isChosen, isRight, reason, stamp }),
  })
}

function judge(
  candidate: Candidate,
  text: string,
  setting: Setting
): FileRecord {
  const { file, language } = candidate
  const subject = { language, reader: setting.reader, text }
  const { displacedLineList: lineList } = inspect(subject)
  if (lineList.length > 0) {
    return buildPlainRecord(file, { lineList, state: 'displaced' })
  }
  if (language === undefined) {
    return judgeUndecided(candidate, subject)
  }
  const wanted = spell(file, setting)
  return judgeDecided(candidate, { ...subject, language }, wanted)
}

async function examine(
  candidate: Candidate,
  setting: Setting
): Promise<FileRecord> {
  const { file, isChosen } = candidate
  const text = await readTextFile(path.join(setting.root, file))
  if (text !== undefined) {
    return judge(candidate, text, setting)
  }
  const {
    reason: { notText: reason },
  } = message
  const standing = { isChosen, isRight: false, reason, stamp: undefined }
  const state = findState(standing)
  return buildPlainRecord(file, { reason, state })
}

export { type FileRecord, type FileState, type Setting, examine, judge }
