import type { Linter } from 'eslint'
import {
  type Project,
  buildLayerList,
  buildProject,
  pluginNNamespace,
} from '@fibber/eslint-config-taut'

import packageJson from './package.json' with { type: 'json' }

const taut: Project = buildProject({
  decision: [],
  layer: buildLayerList({ engines: packageJson.engines.node }),
})

const config: Linter.Config[] = [
  { ignores: ['dist/'] },
  ...taut.config,
  {
    name: 'path-stamp/bin',
    settings: {
      [pluginNNamespace]: {
        convertPath: [
          {
            exclude: ['script/**/*.test.ts', 'script/test/**'],
            include: ['script/**/*.ts'],
            replace: [String.raw`^script/(.+)\.ts$`, 'dist/$1.js'],
          },
        ],
      },
    },
  },
]

export { taut }
export default config
