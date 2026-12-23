import { test } from 'node:test'

import { message } from './message.ts'
import {
  type FileMap,
  has,
  lacks,
  makeRepository,
  run,
} from './test/fixture.ts'

const { detail } = message

await test('a long list is cut short unless asked for in full', async () => {
  const fileMap: FileMap = Object.fromEntries(
    Array.from(
      'abcdefghijklmnopqrstuvw',
      (name) => [`${name}.ts`, 'a\n'] as const
    )
  )
  const root = await makeRepository(fileMap)
  has(await run(root, 'check'), detail.more({ count: 3 }))
  lacks(await run(root, 'check', '--full'), detail.more({ count: 3 }))
})
