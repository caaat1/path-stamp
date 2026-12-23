import { execFileSync } from 'node:child_process'

import { problem } from './message.mjs'
import { Refusal } from './refusal.mjs'
import { marker } from './stamp.mjs'

const entryPattern = /^(?<mode>\d+) \S+ (?<stage>\d)\t(?<file>[\s\S]+)$/u
const nul = String.fromCharCode(0)
const regularModeList = ['100644', '100755']

const runGit = ({ argumentList, cwd }) =>
  execFileSync('git', argumentList, {
    cwd,
    encoding: 'utf8',
    maxBuffer: 2 ** 29,
    stdio: ['ignore', 'pipe', 'pipe'],
  })

const listFile = ({ argumentList, cwd }) => {
  try {
    return runGit({ argumentList, cwd }).split(nul).filter(Boolean)
  } catch (error) {
    throw new Refusal(problem.git({ detail: String(error.stderr ?? error.message).trim() }))
  }
}

export const findRoot = ({ cwd }) => {
  try {
    return runGit({ argumentList: ['rev-parse', '--show-toplevel'], cwd }).replace(/\r?\n$/u, '')
  } catch {
    throw new Refusal(problem.notRepository({ folder: cwd }))
  }
}

export const listTracked = ({ root }) => {
  const entryList = listFile({ argumentList: ['ls-files', '--stage', '-z'], cwd: root }).map(
    (entry) => entryPattern.exec(entry).groups
  )
  if (entryList.some(({ stage }) => stage !== '0')) throw new Refusal(problem.unmerged)
  return entryList.filter(({ mode }) => regularModeList.includes(mode)).map(({ file }) => file)
}

const listMatching = ({ patternList, root }) =>
  patternList.length === 0
    ? []
    : listFile({
        argumentList: ['ls-files', '-z', '--', ...patternList.map((pattern) => `:(top,glob)${pattern}`)],
        cwd: root,
      })

export const listChosen = ({ filter: { exclude, include }, root }) => {
  const excludedSet = new Set(listMatching({ patternList: exclude, root }))
  return listMatching({ patternList: include, root }).filter((file) => !excludedSet.has(file))
}

export const listNamed = ({ cwd, named }) =>
  listFile({
    argumentList: [
      '--literal-pathspecs',
      'ls-files',
      '--error-unmatch',
      '--full-name',
      '-z',
      '--',
      ...named,
    ],
    cwd,
  })

export const listMarked = ({ root }) => {
  try {
    return runGit({
      argumentList: [
        'grep',
        '--files-with-matches',
        '--fixed-strings',
        '--no-color',
        '--no-recurse-submodules',
        '-I',
        '-z',
        '-e',
        marker,
      ],
      cwd: root,
    })
      .split(nul)
      .filter(Boolean)
  } catch (error) {
    if (error.status === 1) return []
    throw new Refusal(problem.git({ detail: String(error.stderr ?? error.message).trim() }))
  }
}
