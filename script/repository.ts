import type { Filter } from './config.ts'
import { runGit } from './git.ts'
import { message } from './message.ts'
import { RefusalError } from './refusal.ts'
import { marker } from './stamp.ts'

const entryPattern = /^(?<mode>\d+) \S+ (?<stage>\d)\t(?<file>.+)$/sv
const noMatchCode = 1
const nul = '\0'

function isRegularMode(mode: string): boolean {
  return mode === '100644' || mode === '100755'
}

function split(output: string): readonly string[] {
  return output.split(nul).filter((part) => part !== '')
}

async function list(
  cwd: string,
  argumentList: readonly string[]
): Promise<readonly string[]> {
  const { code, detail, output } = await runGit(cwd, argumentList)
  if (code !== 0) {
    throw new RefusalError(message.problem.git({ detail }))
  }
  return split(output)
}

async function findRoot(cwd: string): Promise<string> {
  const outcome = await runGit(cwd, ['rev-parse', '--show-toplevel'])
  if (outcome.code !== 0) {
    throw new RefusalError(message.problem.notRepository({ folder: cwd }))
  }
  return outcome.output.replace(/\r?\n$/v, '')
}

async function listTracked(root: string): Promise<readonly string[]> {
  const output = await list(root, ['ls-files', '--stage', '-z'])
  const entryList = output.map((entry) => {
    const {
      file = '',
      mode = '',
      stage = '',
    } = entryPattern.exec(entry)?.groups ?? {}
    return { file, mode, stage }
  })
  if (entryList.some(({ stage }) => stage !== '0')) {
    throw new RefusalError(message.problem.unmerged)
  }
  return entryList
    .filter(({ mode }) => isRegularMode(mode))
    .map(({ file }) => file)
}

async function listMatching(
  root: string,
  patternList: readonly string[]
): Promise<readonly string[]> {
  if (patternList.length === 0) {
    return []
  }
  const pathspecList = patternList.map((pattern) => `:(top,glob)${pattern}`)
  return await list(root, ['ls-files', '-z', '--', ...pathspecList])
}

async function listChosen(
  root: string,
  { exclude, include }: Filter
): Promise<ReadonlySet<string>> {
  const [excludedList, includedList] = await Promise.all([
    listMatching(root, exclude),
    listMatching(root, include),
  ])
  const includedSet = new Set(includedList)
  return includedSet.difference(new Set(excludedList))
}

async function listNamed(
  cwd: string,
  named: readonly string[]
): Promise<readonly string[]> {
  return await list(cwd, [
    '--literal-pathspecs',
    'ls-files',
    '--error-unmatch',
    '--full-name',
    '-z',
    '--',
    ...named,
  ])
}

async function listMarked(root: string): Promise<ReadonlySet<string>> {
  const { code, detail, output } = await runGit(root, [
    'grep',
    '--files-with-matches',
    '--fixed-strings',
    '--no-color',
    '--no-recurse-submodules',
    '-I',
    '-z',
    '-e',
    marker,
  ])
  if (code !== 0 && code !== noMatchCode) {
    throw new RefusalError(message.problem.git({ detail }))
  }
  return new Set(split(output))
}

export { findRoot, listChosen, listMarked, listNamed, listTracked }
