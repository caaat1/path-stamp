import assert from 'node:assert/strict'
import { mkdir, mkdtemp } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import path from 'node:path'

import { readTextFile, writeTextFile } from '../file.ts'
import { runGit } from '../git.ts'
import { run as runCommand } from '../run.ts'
import { marker } from '../stamp.ts'
import type { Outcome } from '../sweep.ts'

type FileMap = Readonly<Record<string, string>>

async function put(root: string, fileMap: FileMap): Promise<undefined> {
  await Promise.all(
    Object.entries(fileMap).map(async ([file, text]) => {
      const target = path.join(root, file)

      /* eslint-disable-next-line security/detect-non-literal-fs-filename --
         the folder lies in a temporary one the fixture has
         just made, named by the test (user, 2026-12-23) */
      await mkdir(path.dirname(target), { recursive: true })
      await writeTextFile(target, text)
    })
  )
}

async function git(
  root: string,
  ...argumentList: readonly string[]
): Promise<string> {
  const { code, detail, output } = await runGit(root, argumentList)
  assert.equal(code, 0, detail)
  return output.trim()
}

async function makeRepository(fileMap: FileMap): Promise<string> {
  const root = await mkdtemp(path.join(tmpdir(), 'path-stamp-'))
  await git(root, 'init', '--quiet')
  await git(root, 'config', 'core.autocrlf', 'false')
  await put(root, fileMap)
  await git(root, 'add', '--all')
  return root
}

async function read(root: string, file: string): Promise<string | undefined> {
  return await readTextFile(path.join(root, file))
}

async function run(
  cwd: string,
  ...argumentList: readonly string[]
): Promise<Outcome> {
  return await runCommand(argumentList, { cwd, home: cwd })
}

function stamp(file: string): string {
  return `// ${marker} ${file}\n\n`
}

function has({ output }: Outcome, ...textList: readonly string[]): undefined {
  for (const text of textList) {
    assert.ok(output.includes(text), `${text}\nnot in\n${output}`)
  }
}

function lacks({ output }: Outcome, text: string): undefined {
  assert.ok(!output.includes(text), `${text}\nin\n${output}`)
}

export { type FileMap, git, has, lacks, makeRepository, put, read, run, stamp }
