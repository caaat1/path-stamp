import assert from 'node:assert/strict'
import { test } from 'node:test'

import { readTable } from './configuration.mjs'
import { buildTable } from './language.mjs'
import { buildStamper, marker } from './stamp.mjs'

const layer = readTable()
const table = buildTable([layer])
const stamper = buildStamper(table)
const byteOrderMark = String.fromCharCode(0xfeff)

const find = (file) => table.find(file).language
const write = ({ path, text }) => stamper.write({ language: find(path), path, text })
const strip = ({ path, text }) => stamper.strip({ language: find(path), text })
const inspect = ({ path, text }) => stamper.inspect({ language: find(path), text })

const requiredHead = { html: '<!doctype html>\n', php: '<?php\n' }

for (const language of table.languageList) {
  const claimList = layer.language[language.name].file
  for (const claim of claimList) {
    test(`${language.name} ${claim}: a stamp goes on, reads back and comes off`, () => {
      const path = `src/(kind)/a b/${claim.startsWith('.') ? `x${claim}` : claim}`
      const text = `${requiredHead[language.name] ?? ''}body\n`
      const stamped = write({ path, text })
      assert.equal(inspect({ path, text: stamped }).stamp.path, path)
      assert.equal(write({ path, text: stamped }), stamped)
      assert.equal(strip({ path, text: stamped }), text)
    })
  }
}

const headCase = [
  ['a shebang', 'bin/a.js', '#!/usr/bin/env node\n', 'run()\n'],
  ['a shebang and its blank line', 'bin/a.js', '#!/usr/bin/env node\n\n', 'run()\n'],
  ['a jest pragma', 'a.test.js', '/**\n * @jest-environment jsdom\n */\n', 'run()\n'],
  ['a python encoding', 'a.py', '# -*- coding: latin-1 -*-\n', 'run()\n'],
  ['a shebang and a python encoding', 'a.py', '#!/usr/bin/python\n# coding: latin-1\n', 'run()\n'],
  ['an encoding under a plain comment', 'a.py', '# about\n# coding: latin-1\n', 'run()\n'],
  ['docker parser directives', 'Dockerfile', '# syntax=docker/dockerfile:1\n# escape=`\n', 'FROM a\n'],
  ['a php tag', 'a.php', '<?php\n', 'run();\n'],
  ['a php tag with strict types', 'a.php', '<?php declare(strict_types=1);\n\n', 'run();\n'],
  ['a doctype', 'a.html', '<!DOCTYPE html>\n', '<p>a</p>\n'],
  ['a doctype over two lines', 'a.html', '<!DOCTYPE html PUBLIC "a"\n  "b">\n', '<p>a</p>\n'],
  ['a css charset', 'a.css', '@charset "utf-8";\n', 'a {}\n'],
  ['a byte order mark', 'a.ts', byteOrderMark, 'run()\n'],
  ['leading blank lines', 'a.ts', '\n\n', 'run()\n'],
]

for (const [name, path, head, body] of headCase) {
  for (const end of ['\n', '\r\n']) {
    test(`${name} stays above the stamp (${JSON.stringify(end)})`, () => {
      const [top, rest] = [head, body].map((part) => part.replaceAll('\n', end))
      const stamped = write({ path, text: top + rest })
      const { close, open } = find(path)
      assert.equal(stamped, `${top}${open} ${marker} ${path}${close}${end}${end}${rest}`)
      assert.equal(strip({ path, text: stamped }), top + rest)
    })
  }
}

test('an inner attribute of Rust is no shebang', () => {
  const stamped = write({ path: 'a.rs', text: '#![allow(dead_code)]\n' })
  assert.equal(stamped, `// ${marker} a.rs\n\n#![allow(dead_code)]\n`)
})

test('an ordinary doc block is no pragma', () => {
  const stamped = write({ path: 'a.ts', text: '/** Adds. */\nrun()\n' })
  assert.equal(stamped, `// ${marker} a.ts\n\n/** Adds. */\nrun()\n`)
})

test('a file without a final line break keeps none', () => {
  const stamped = write({ path: 'a.ts', text: 'run()' })
  assert.equal(stamped, `// ${marker} a.ts\n\nrun()`)
  assert.equal(strip({ path: 'a.ts', text: stamped }), 'run()')
})

test('a stale stamp is replaced, not doubled', () => {
  const old = write({ path: 'old/a.ts', text: 'run()\n' })
  assert.equal(write({ path: 'new/a.ts', text: old }), `// ${marker} new/a.ts\n\nrun()\n`)
})

test('a stamp in the syntax of another language is replaced', () => {
  const old = write({ path: 'a.css', text: 'a {}\n' })
  assert.equal(write({ path: 'a.scss', text: old }), `// ${marker} a.scss\n\na {}\n`)
})

test('a stamp whose blank line is gone still reads and comes off', () => {
  const text = `// ${marker} a.ts\nrun()\n`
  assert.equal(inspect({ path: 'a.ts', text }).stamp.path, 'a.ts')
  assert.equal(strip({ path: 'a.ts', text }), 'run()\n')
})

test('a stamp under other code is displaced, by its line', () => {
  const text = `import 'a'\n// ${marker} a.ts\n\nrun()\n`
  const { displacedLineList, stamp } = inspect({ path: 'a.ts', text })
  assert.deepEqual(displacedLineList, [2])
  assert.equal(stamp, undefined)
})

test('a second stamp is displaced beside the right one', () => {
  const text = `// ${marker} a.ts\n\nrun()\n// ${marker} b.ts\n\nrun()\n`
  const { displacedLineList, stamp } = inspect({ path: 'a.ts', text })
  assert.deepEqual(displacedLineList, [4])
  assert.equal(stamp.path, 'a.ts')
})

test('a comment that only mentions the marker is no stamp', () => {
  for (const text of [
    `// see ${marker} a.ts\n`,
    `  // ${marker} a.ts\n`,
    `// ${marker}\n`,
    `run() // ${marker} a.ts\n`,
  ]) {
    const { displacedLineList, stamp } = inspect({ path: 'a.ts', text })
    assert.deepEqual([displacedLineList, stamp], [[], undefined], text)
  }
})

test('a path that would break its comment is refused', () => {
  for (const path of ['a*/b.css', 'a--b.vue', 'a?>b.php', 'a%b.bat', 'a\nb.ts', 'coding=x/a.py']) {
    const text = `${requiredHead[find(path).name] ?? ''}body\n`
    assert.equal(write({ path, text }), undefined, path)
  }
})

test('a file without its required or a complete head is refused', () => {
  for (const [path, text] of [
    ['a.php', '<p>a</p>\n'],
    ['a.php', '<?php /* open\n*/ run();\n'],
    ['a.html', '<p>a</p>\n'],
    ['a.sh', '#!/bin/sh'],
  ]) {
    assert.equal(write({ path, text }), undefined, text)
  }
})
