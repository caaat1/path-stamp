import assert from 'node:assert/strict'
import { test } from 'node:test'

import { readTable } from './config.ts'
import { type Language, buildTable } from './language.ts'
import {
  type Inspection,
  buildStampReader,
  inspect,
  marker,
  strip,
  write,
} from './stamp.ts'

type Sample = Readonly<{ path: string; text: string }>

const layer = await readTable()
const table = buildTable([layer])
const reader = buildStampReader(table.languageList)
const byteOrderMark = String.fromCodePoint(0xfe_ff)

function findLanguage(file: string): Language {
  const { language } = table.find(file)
  assert.ok(language !== undefined, file)
  return language
}

function stampSample({ path, text }: Sample): string | undefined {
  return write({ language: findLanguage(path), path, reader, text })
}

function mustStamp(sample: Sample): string {
  const stamped = stampSample(sample)
  assert.ok(stamped !== undefined, sample.path)
  return stamped
}

function stripSample({ path, text }: Sample): string {
  return strip({ language: findLanguage(path), reader, text })
}

function inspectSample({ path, text }: Sample): Inspection {
  return inspect({ language: findLanguage(path), reader, text })
}

const requiredHead = new Map([
  ['html', '<!doctype html>\n'],
  ['php', '<?php\n'],
])

const claimList = [...layer.languageMap].flatMap(([name, { file }]) =>
  (file ?? []).map((claim) => ({ claim, name }))
)
const codeClaimList = claimList.filter(({ name }) => name !== 'none')

await test('every known file type is stamped, reads back and is stripped', () => {
  assert.ok(codeClaimList.length > 100)
  for (const { claim, name } of codeClaimList) {
    const text = `${requiredHead.get(name) ?? ''}body\n`
    const path = `src/(kind)/a b/${claim}`.replace(/\/(?=\.[^\/]+$)/v, '/x')
    const stamped = mustStamp({ path, text })
    assert.equal(inspectSample({ path, text: stamped }).stamp?.path, path)
    assert.equal(mustStamp({ path, text: stamped }), stamped)
    assert.equal(stripSample({ path, text: stamped }), text, path)
  }
})

const headCaseList: readonly (readonly [string, string, string, string])[] = [
  ['a shebang', 'bin/a.js', '#!/usr/bin/env node\n', 'run()\n'],
  [
    'a shebang and its blank line',
    'bin/a.js',
    '#!/usr/bin/env node\n\n',
    'run()\n',
  ],
  [
    'a jest pragma',
    'a.test.js',
    '/**\n * @jest-environment jsdom\n */\n',
    'run()\n',
  ],
  ['a python encoding', 'a.py', '# -*- coding: latin-1 -*-\n', 'run()\n'],
  [
    'a shebang and a python encoding',
    'a.py',
    '#!/usr/bin/python\n# coding: latin-1\n',
    'run()\n',
  ],
  [
    'an encoding under a plain comment',
    'a.py',
    '# about\n# coding: latin-1\n',
    'run()\n',
  ],
  [
    'docker parser directives',
    'Dockerfile',
    '# syntax=docker/dockerfile:1\n# escape=`\n',
    'FROM a\n',
  ],
  ['a php tag', 'a.php', '<?php\n', 'run();\n'],
  [
    'a php tag with strict types',
    'a.php',
    '<?php declare(strict_types=1);\n\n',
    'run();\n',
  ],
  ['a doctype', 'a.html', '<!DOCTYPE html>\n', '<p>a</p>\n'],
  [
    'a doctype over two lines',
    'a.html',
    '<!DOCTYPE html PUBLIC "a"\n  "b">\n',
    '<p>a</p>\n',
  ],
  ['a css charset', 'a.css', '@charset "utf-8";\n', 'a {}\n'],
  ['a byte order mark', 'a.ts', byteOrderMark, 'run()\n'],
  ['leading blank lines', 'a.ts', '\n\n', 'run()\n'],
]

await test('a head stays above the stamp', () => {
  const endedList = headCaseList.flatMap((headCase) => [
    headCase,
    headCase.map((part) => part.replaceAll('\n', '\r\n')),
  ])
  for (const [name = '', path = '', head = '', body = ''] of endedList) {
    const stamped = mustStamp({ path, text: head + body })
    const { close, open } = findLanguage(path)
    const [end = ''] = /\r?\n/v.exec(body) ?? []
    const comment = `${open} ${marker} ${path}${close}${end}${end}`
    assert.equal(stamped, head + comment + body, name)
    assert.equal(stripSample({ path, text: stamped }), head + body, name)
  }
})

await test('an inner attribute of Rust is no shebang', () => {
  const stamped = mustStamp({ path: 'a.rs', text: '#![allow(dead_code)]\n' })
  assert.equal(stamped, `// ${marker} a.rs\n\n#![allow(dead_code)]\n`)
})

await test('an ordinary doc block is no pragma', () => {
  const stamped = mustStamp({ path: 'a.ts', text: '/** Adds. */\nrun()\n' })
  assert.equal(stamped, `// ${marker} a.ts\n\n/** Adds. */\nrun()\n`)
})

await test('a file without a final line break keeps none', () => {
  const stamped = mustStamp({ path: 'a.ts', text: 'run()' })
  assert.equal(stamped, `// ${marker} a.ts\n\nrun()`)
  assert.equal(stripSample({ path: 'a.ts', text: stamped }), 'run()')
})

await test('a stale stamp is replaced, not doubled', () => {
  const old = mustStamp({ path: 'old/a.ts', text: 'run()\n' })
  assert.equal(
    mustStamp({ path: 'new/a.ts', text: old }),
    `// ${marker} new/a.ts\n\nrun()\n`
  )
})

await test('a stamp in the syntax of another language is replaced', () => {
  const old = mustStamp({ path: 'a.css', text: 'a {}\n' })
  assert.equal(
    mustStamp({ path: 'a.scss', text: old }),
    `// ${marker} a.scss\n\na {}\n`
  )
})

await test('a stamp whose blank line is gone still reads and comes off', () => {
  const text = `// ${marker} a.ts\nrun()\n`
  assert.equal(inspectSample({ path: 'a.ts', text }).stamp?.path, 'a.ts')
  assert.equal(stripSample({ path: 'a.ts', text }), 'run()\n')
})

await test('a stamp under other code is displaced, by its line', () => {
  const text = `import 'a'\n// ${marker} a.ts\n\nrun()\n`
  const { displacedLineList, stamp } = inspectSample({ path: 'a.ts', text })
  assert.deepEqual(displacedLineList, [2])
  assert.equal(stamp, undefined)
})

await test('a second stamp is displaced beside the right one', () => {
  const text = `// ${marker} a.ts\n\nrun()\n// ${marker} b.ts\n\nrun()\n`
  const { displacedLineList, stamp } = inspectSample({ path: 'a.ts', text })
  assert.deepEqual(displacedLineList, [4])
  assert.equal(stamp?.path, 'a.ts')
})

await test('a comment that only mentions the marker is no stamp', () => {
  for (const text of [
    `// see ${marker} a.ts\n`,
    `  // ${marker} a.ts\n`,
    `// ${marker}\n`,
    `run() // ${marker} a.ts\n`,
  ]) {
    const { displacedLineList, stamp } = inspectSample({ path: 'a.ts', text })
    assert.deepEqual([displacedLineList, stamp], [[], undefined], text)
  }
})

await test('a path that would break its comment is refused', () => {
  for (const path of [
    'a*/b.css',
    'a--b.vue',
    'a?>b.php',
    'a%b.bat',
    'a\nb.ts',
    'coding=x/a.py',
  ]) {
    const text = `${requiredHead.get(findLanguage(path).name) ?? ''}body\n`
    assert.equal(stampSample({ path, text }), undefined, path)
  }
})

await test('a file without its required or a complete head is refused', () => {
  const sampleList: readonly Sample[] = [
    { path: 'a.php', text: '<p>a</p>\n' },
    { path: 'a.php', text: '<?php /* open\n*/ run();\n' },
    { path: 'a.html', text: '<p>a</p>\n' },
    { path: 'a.sh', text: '#!/bin/sh' },
  ]
  for (const sample of sampleList) {
    assert.equal(stampSample(sample), undefined, sample.text)
  }
})
