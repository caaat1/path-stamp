import path from 'node:path'

import { message } from './message.ts'
import { RefusalError } from './refusal.ts'

function locate(root: string, file: string): string {
  const relative = path.relative(root, path.resolve(root, file))
  const [first] = relative.split(path.sep)
  if (first === '' || first === '..' || path.isAbsolute(relative)) {
    throw new RefusalError(message.problem.outsideProject({ file, root }))
  }
  return relative.replaceAll(path.sep, '/')
}

export { locate }
