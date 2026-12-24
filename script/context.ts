import { readConfiguration as readConfig } from './config.ts'
import { buildTable } from './language.ts'
import { findRoot } from './repository.ts'
import { buildStampReader } from './stamp.ts'
import type { Context } from './survey.ts'

type Location = Readonly<{ cwd: string; home: string }>

async function readContext({ cwd, home }: Location): Promise<Context> {
  const root = await findRoot(cwd)
  const { filter, layerList, pathKind } = await readConfig(root, home)
  const table = buildTable(layerList)
  const reader = buildStampReader(table.languageList)
  return { filter, pathKind, reader, root, table }
}

export { type Location, readContext }
