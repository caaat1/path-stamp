import type { Linter } from 'eslint'
import {
  type Project,
  buildLayerList,
  buildProject,
} from '@fibber/eslint-config-taut'

import packageJson from './package.json' with { type: 'json' }

const taut: Project = buildProject({
  decision: [],
  layer: buildLayerList({ engines: packageJson.engines.node }),
})

const config: Linter.Config[] = [...taut.config]

export { taut }
export default config
