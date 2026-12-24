import { lstat, readFile, writeFile } from 'node:fs/promises'

const nul = '\0'

function refuseBinary(content: string): string | undefined {
  if (content.includes(nul)) {
    return undefined
  }
  return content
}

async function isFile(file: string): Promise<boolean> {
  try {
    /* eslint-disable-next-line security/detect-non-literal-fs-filename --
       the tool asks about files git tracks and the
       project’s settings file (user, 2026-12-23) */
    const found = await lstat(file)
    return found.isFile()
  } catch {
    return false
  }
}

async function readTextFile(file: string): Promise<string | undefined> {
  /* eslint-disable-next-line security/detect-non-literal-fs-filename --
     the tool reads files git tracks, the project’s
     settings file and its language tables (user, 2026-12-24) */
  const content = await readFile(file)
  const decoder = new TextDecoder('utf-8', { fatal: true, ignoreBOM: true })
  try {
    return refuseBinary(decoder.decode(content))
  } catch {
    return undefined
  }
}

async function writeTextFile(file: string, text: string): Promise<undefined> {
  /* eslint-disable-next-line security/detect-non-literal-fs-filename --
     the tool writes only files git tracks, never a
     path typed in unchecked (user, 2026-12-23) */
  await writeFile(file, text)
}

export { isFile, readTextFile, writeTextFile }
