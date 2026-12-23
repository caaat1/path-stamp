import assert from 'node:assert/strict'
import { execFile } from 'node:child_process'
import { mkdir, mkdtemp, readFile, rename, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import path from 'node:path'
import { describe, test } from 'node:test'
import { fileURLToPath } from 'node:url'

import { configurationName } from './configuration.mjs'
import { detail, expected, heading, problem, reason, summary, usage } from './message.mjs'
import { marker } from './stamp.mjs'

const script = fileURLToPath(new URL('path-stamp.mjs', import.meta.url))
const env = Object.fromEntries(
  Object.entries(process.env).filter(([name]) => !name.startsWith('GIT_'))
)

const execute = ({ argumentList, cwd, program }) =>
  new Promise((resolve) => {
    execFile(program, argumentList, { cwd, env }, (error, stdout, stderr) => {
      resolve({ code: error?.code ?? 0, stderr, stdout })
    })
  })

const git = async (cwd, ...argumentList) => {
  const { code, stderr, stdout } = await execute({ argumentList, cwd, program: 'git' })
  assert.equal(code, 0, stderr)
  return stdout
}

const run = (cwd, ...argumentList) =>
  execute({ argumentList: [script, ...argumentList], cwd, program: process.execPath })

const put = async (root, fileMap) => {
  for (const [file, text] of Object.entries(fileMap)) {
    await mkdir(path.dirname(path.join(root, file)), { recursive: true })
    await writeFile(path.join(root, file), text)
  }
}

const makeRepository = async (fileMap) => {
  const root = await mkdtemp(path.join(tmpdir(), 'path-stamp-'))
  await git(root, 'init', '--quiet')
  await git(root, 'config', 'core.autocrlf', 'false')
  await put(root, fileMap)
  await git(root, 'add', '--all')
  return root
}

const read = (root, file) => readFile(path.join(root, file), 'utf8')
const stamp = (file) => `// ${marker} ${file}\n\n`
const has = ({ stdout }, ...textList) => {
  for (const text of textList) assert.ok(stdout.includes(text), `${text}\nnot in\n${stdout}`)
}
const lacks = ({ stdout }, text) => assert.ok(!stdout.includes(text), `${text}\nin\n${stdout}`)

describe('path-stamp', { concurrency: 8 }, () => {
  test('check reports without changing, add stamps, a second check is clean', async () => {
    const root = await makeRepository({ 'readme.md': 'a\n', 'src/(kind)/a.ts': 'run()\n' })
    const before = await run(root, 'check')
    assert.equal(before.code, 1)
    has(before, heading.missing({ count: 1 }), summary.notCode({ count: 1 }))
    assert.equal(await read(root, 'src/(kind)/a.ts'), 'run()\n')
    const added = await run(root, 'add')
    assert.equal(added.code, 0)
    has(added, heading.stamped({ count: 1 }))
    assert.equal(await read(root, 'src/(kind)/a.ts'), `${stamp('src/(kind)/a.ts')}run()\n`)
    assert.equal(await read(root, 'readme.md'), 'a\n')
    const after = await run(root, 'check')
    assert.equal(after.code, 0)
    has(after, summary.nothing, summary.current({ count: 1 }))
  })

  test('refresh follows a rename and adds no stamp', async () => {
    const root = await makeRepository({ 'a.ts': `${stamp('a.ts')}run()\n`, 'b.ts': 'run()\n' })
    await rename(path.join(root, 'a.ts'), path.join(root, 'c.ts'))
    await git(root, 'add', '--all')
    const checked = await run(root, 'check')
    has(checked, heading.stale({ count: 1 }), detail.said({ file: 'c.ts', said: 'a.ts' }))
    const refreshed = await run(root, 'refresh')
    assert.equal(refreshed.code, 0)
    has(refreshed, heading.refreshed({ count: 1 }))
    assert.equal(await read(root, 'c.ts'), `${stamp('c.ts')}run()\n`)
    assert.equal(await read(root, 'b.ts'), 'run()\n')
  })

  test('add also refreshes', async () => {
    const root = await makeRepository({ 'a.ts': `${stamp('old.ts')}run()\n`, 'b.ts': 'run()\n' })
    has(await run(root, 'add'), heading.stamped({ count: 1 }), heading.refreshed({ count: 1 }))
    assert.equal(await read(root, 'a.ts'), `${stamp('a.ts')}run()\n`)
  })

  test('remove takes every stamp away, filtered out or not', async () => {
    const root = await makeRepository({
      [configurationName]: JSON.stringify({ filter: { include: ['src'] } }),
      'other/b.ts': `${stamp('other/b.ts')}run()\n`,
      'src/a.ts': `${stamp('src/a.ts')}run()\n`,
    })
    const checked = await run(root, 'check')
    assert.equal(checked.code, 1)
    has(checked, heading.outside({ count: 1 }))
    has(await run(root, 'remove'), heading.removed({ count: 2 }))
    assert.equal(await read(root, 'src/a.ts'), 'run()\n')
    assert.equal(await read(root, 'other/b.ts'), 'run()\n')
  })

  test('a stamp in a type no longer chosen still comes off', async () => {
    const text = `# ${marker} a.yml\n\na: 1\n`
    const root = await makeRepository({ 'a.yml': text })
    has(await run(root, 'check'), heading.outside({ count: 1 }))
    has(await run(root, 'refresh'), heading.outside({ count: 1 }))
    await run(root, 'remove')
    assert.equal(await read(root, 'a.yml'), 'a: 1\n')
  })

  test('the filter includes and excludes', async () => {
    const root = await makeRepository({
      [configurationName]: JSON.stringify({
        filter: { exclude: ['**/*.test.ts'], include: ['src/**'] },
      }),
      'src/a.test.ts': 'run()\n',
      'src/a.ts': 'run()\n',
      'tool/b.ts': 'run()\n',
    })
    has(await run(root, 'add'), heading.stamped({ count: 1 }))
    assert.equal(await read(root, 'src/a.ts'), `${stamp('src/a.ts')}run()\n`)
    assert.equal(await read(root, 'src/a.test.ts'), 'run()\n')
    assert.equal(await read(root, 'tool/b.ts'), 'run()\n')
  })

  test('named files and folders limit a command, from a subfolder too', async () => {
    const root = await makeRepository({ 'a/x.ts': 'run()\n', 'a/y.ts': 'run()\n', 'b/z.ts': 'run()\n' })
    has(await run(path.join(root, 'a'), 'add', 'x.ts'), heading.stamped({ count: 1 }))
    assert.equal(await read(root, 'a/x.ts'), `${stamp('a/x.ts')}run()\n`)
    assert.equal(await read(root, 'a/y.ts'), 'run()\n')
    has(await run(root, 'add', path.join(root, 'b')), heading.stamped({ count: 1 }))
    assert.equal((await run(root, 'add', 'absent.ts')).code, 2)
  })

  test('an untracked file is left alone', async () => {
    const root = await makeRepository({ 'a.ts': 'run()\n' })
    await put(root, { 'draft.ts': 'run()\n' })
    has(await run(root, 'add'), heading.stamped({ count: 1 }))
    assert.equal(await read(root, 'draft.ts'), 'run()\n')
  })

  test('a symbolic link checked out as text is left alone', async () => {
    const root = await makeRepository({ 'link.ts': 'a.ts' })
    const hash = (await git(root, 'hash-object', '-w', 'link.ts')).trim()
    await git(root, 'update-index', '--cacheinfo', `120000,${hash},link.ts`)
    lacks(await run(root, 'add'), heading.stamped({ count: 1 }))
    assert.equal(await read(root, 'link.ts'), 'a.ts')
  })

  test('files that must not change are skipped with their reason', async () => {
    const fileMap = {
      'binary.ts': Buffer.from([0x47, 0x00, 0x01]),
      'empty.ts': '\n',
      'fragment.html': '<p>a</p>\n',
      'generated.go': '// Code generated by a. DO NOT EDIT.\npackage a\n',
      'latin.c': Buffer.from([0x2f, 0x2f, 0xe9, 0x0a]),
      'lib.min.js': 'run()\n',
      'signed.ps1': 'run\n# SIG # Begin signature block\n',
    }
    const root = await makeRepository(fileMap)
    const added = await run(root, 'add')
    const reasonMap = {
      'binary.ts': 'notText',
      'empty.ts': 'empty',
      'fragment.html': 'noPlace',
      'generated.go': 'generated',
      'latin.c': 'notText',
      'lib.min.js': 'minified',
      'signed.ps1': 'signed',
    }
    for (const [file, name] of Object.entries(reasonMap)) {
      has(added, detail.skipped({ file, reasonText: reason[name] }))
      assert.deepEqual(await readFile(path.join(root, file)), Buffer.from(fileMap[file]))
    }
  })

  test('a displaced stamp fails every command and is left whole', async () => {
    const text = `import 'a'\n${stamp('a.ts')}run()\n`
    const root = await makeRepository({ 'a.ts': text })
    for (const command of ['check', 'add', 'refresh', 'remove']) {
      const result = await run(root, command)
      assert.equal(result.code, 1, command)
      has(result, detail.displaced({ file: 'a.ts', lineList: [2] }))
    }
    assert.equal(await read(root, 'a.ts'), text)
  })

  test('a dry run plans each change and writes none', async () => {
    const root = await makeRepository({ 'a.ts': `${stamp('old.ts')}run()\n`, 'b.ts': 'run()\n' })
    has(
      await run(root, 'add', '--dry-run'),
      heading.wouldStamp({ count: 1 }),
      heading.wouldRefresh({ count: 1 })
    )
    has(await run(root, 'remove', '--dry-run'), heading.wouldRemove({ count: 1 }))
    assert.equal(await read(root, 'a.ts'), `${stamp('old.ts')}run()\n`)
    assert.equal(await read(root, 'b.ts'), 'run()\n')
  })

  test('preview prints the stamped file and writes nothing', async () => {
    const root = await makeRepository({ 'a.json': '{}\n', 'a.ts': 'run()\n' })
    const { code, stdout } = await run(root, 'preview', 'a.ts')
    assert.deepEqual([code, stdout], [0, `${stamp('a.ts')}run()\n`])
    assert.equal(await read(root, 'a.ts'), 'run()\n')
    const refused = await run(root, 'preview', 'a.json')
    assert.equal(refused.code, 2)
    assert.equal(
      refused.stderr.trim(),
      problem.previewUnable({ file: 'a.json', reason: reason.undecided })
    )
  })

  test('an undecided type is asked about until the project decides it', async () => {
    const root = await makeRepository({ 'a.astro': '---\nrun()\n---\n<p>a</p>\n' })
    const asked = summary.undecided({ entryList: [{ count: 1, type: '.astro' }] })
    has(await run(root, 'check'), asked)
    await put(root, {
      [configurationName]: JSON.stringify({
        head: { frontmatter: { start: '---', whole: '---\\r?\\n[\\s\\S]*?\\n---' } },
        language: {
          astro: { close: '-->', file: ['.astro'], head: ['frontmatter'], open: '<!--' },
        },
      }),
    })
    const added = await run(root, 'add')
    lacks(added, asked)
    const stamped = `---\nrun()\n---\n<!-- ${marker} a.astro -->\n\n<p>a</p>\n`
    assert.equal(await read(root, 'a.astro'), stamped)
    await put(root, {
      [configurationName]: JSON.stringify({ language: { none: { file: ['.astro'] } } }),
    })
    lacks(await run(root, 'check'), asked)
  })

  test('absolute paths are written when the project asks for them', async () => {
    const root = await makeRepository({
      [configurationName]: JSON.stringify({ path: 'absolute' }),
      'src/a.ts': 'run()\n',
    })
    await run(root, 'add')
    const top = (await git(root, 'rev-parse', '--show-toplevel')).trim()
    assert.equal(await read(root, 'src/a.ts'), `${stamp(`${top}/src/a.ts`)}run()\n`)
    assert.equal((await run(root, 'check')).code, 0)
  })

  test('a long list is cut short unless asked for in full', async () => {
    const root = await makeRepository(
      Object.fromEntries(Array.from({ length: 23 }, (_, index) => [`a${index}.ts`, 'run()\n']))
    )
    has(await run(root, 'check'), detail.more({ count: 3 }))
    lacks(await run(root, 'check', '--full'), detail.more({ count: 3 }))
  })

  test('a faulty configuration or command is refused with exit code 2', async () => {
    const root = await makeRepository({ 'a.ts': 'run()\n' })
    const source = configurationName
    const caseList = [
      [{ fliter: {} }, problem.unknownKey({ key: 'fliter', knownList: ['filter', 'head', 'language', 'path'], source })],
      [{ filter: { include: [] } }, problem.invalidValue({ expected: expected.filterList, key: 'filter.include', source })],
      [{ path: 'full' }, problem.invalidValue({ expected: expected.path, key: 'path', source })],
    ]
    for (const [value, message] of caseList) {
      await put(root, { [source]: JSON.stringify(value) })
      const { code, stderr } = await run(root, 'add')
      assert.deepEqual([code, stderr.trim()], [2, message])
    }
    assert.equal(await read(root, 'a.ts'), 'run()\n')
    const unknown = await run(root, 'stamp')
    assert.equal(unknown.code, 2)
    assert.equal(unknown.stderr.trim(), `${problem.unknownCommand({ command: 'stamp' })}\n\n${usage}`)
    assert.equal((await run(root, 'add', '--absent')).code, 2)
  })
})
