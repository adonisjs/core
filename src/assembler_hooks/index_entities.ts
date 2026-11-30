/*
 * @adonisjs/core
 *
 * (c) AdonisJS
 *
 * For the full copyright and license information, please view the LICENSE
 * file that was distributed with this source code.
 */

import { type RcFile } from '@adonisjs/application/types'
import { type CommonHooks } from '@adonisjs/assembler/types'
import stringHelpers from '../helpers/string.ts'
import { type IndexEntitiesConfig } from '../types.ts'
import { outputTransformerDataObjects } from '../utils.ts'

/**
 * Configures the IndexGenerator to create barrel files for "controllers", "events",
 * and "listeners". This function is used as an assembler hook to automatically generate
 * index files that export all modules from specified directories.
 *
 * The source directory of each barrel file defaults to its directory in the
 * "directories" of the rc file. For example, the controllers barrel file reads
 * the "httpControllers" directory. An explicit "source" takes precedence.
 *
 * @param {IndexEntitiesConfig} entities - Configuration object for entities indexing
 *
 * @example
 * // Basic usage with default configuration
 * indexEntities({})
 *
 * @example
 * // Custom configuration for specific entities
 * indexEntities({
 *   events: {
 *     enabled: true,
 *     source: 'app/custom-events',
 *     importAlias: '#custom-events'
 *   },
 *   transformers: {
 *     enabled: true,
 *     withSharedProps: true,
 *     inertiaMiddlewareImportPath: '#middleware/inertia_middleware'
 *   },
 *   controllers: {
 *     enabled: false
 *   }
 * })
 *
 * @example
 * // Using custom glob patterns
 * indexEntities({
 *   listeners: {
 *     source: 'app/handlers',
 *     glob: '**\/*_handler.ts'
 *   }
 * })
 */
export function indexEntities(
  entities: IndexEntitiesConfig = {}
): Extract<CommonHooks['init'][number], { run: any }> {
  const events = Object.assign(
    {
      enabled: true,
      importAlias: '#events',
      skipSegments: ['events'],
      output: '.adonisjs/server/events.ts',
    },
    entities.events
  )
  const listeners = Object.assign(
    {
      enabled: true,
      importAlias: '#listeners',
      skipSegments: ['listeners'],
      output: '.adonisjs/server/listeners.ts',
    },
    entities.listeners
  )
  const controllers = Object.assign(
    {
      enabled: true,
      importAlias: '#controllers',
      skipSegments: ['controllers'],
      output: '.adonisjs/server/controllers.ts',
    },
    entities.controllers
  )
  const transformers = Object.assign(
    {
      enabled: false,
      importAlias: '#transformers',
      withSharedProps: false,
      inertiaMiddlewareImportPath: '#middleware/inertia_middleware',
      skipSegments: ['transformers'],
      output: '.adonisjs/client/data.d.ts',
    },
    entities.transformers
  )
  const manifest = {
    enabled: entities.manifest?.enabled ?? transformers.enabled,
    source: 'config',
    output: '.adonisjs/client/manifest.d.ts',
    exclude: entities.manifest?.exclude ?? [
      'app.ts',
      'bodyparser.ts',
      'cors.ts',
      'database.ts',
      'encryption.ts',
      'inertia.ts',
      'session.ts',
      'shield.ts',
      'static.ts',
      'vite.ts',
    ],
  }

  return {
    run(parent, __, indexGenerator) {
      /**
       * The directories of the rc file, when the command that created the
       * assembler gives them. Older versions of core give none, and then
       * each barrel file uses its default directory.
       */
      const directories: Partial<RcFile['directories']> = parent.options?.directories ?? {}

      if (events.enabled) {
        indexGenerator.add('events', {
          source: events.source ?? directories.events ?? 'app/events',
          disableLazyImports: true,
          glob: events.glob,
          as: 'barrelFile',
          exportName: 'events',
          importAlias: events.importAlias,
          skipSegments: events.skipSegments,
          output: events.output,
          comment: true,
        })
      }

      if (listeners.enabled) {
        indexGenerator.add('listeners', {
          source: listeners.source ?? directories.listeners ?? 'app/listeners',
          glob: listeners.glob,
          as: 'barrelFile',
          exportName: 'listeners',
          importAlias: listeners.importAlias,
          skipSegments: listeners.skipSegments,
          output: listeners.output,
          comment: true,
        })
      }

      if (controllers.enabled) {
        indexGenerator.add('controllers', {
          source: controllers.source ?? directories.httpControllers ?? 'app/controllers',
          glob: controllers.glob,
          as: 'barrelFile',
          exportName: 'controllers',
          importAlias: controllers.importAlias,
          skipSegments: controllers.skipSegments,
          removeSuffix: 'controller',
          output: controllers.output,
          comment: true,
        })
      }

      if (transformers.enabled) {
        indexGenerator.add('transformers', {
          source: transformers.source ?? directories.transformers ?? 'app/transformers',
          glob: transformers.glob,
          as(vfs, buffer, ___, helpers) {
            const transformersList = vfs.asTree({
              transformKey(key) {
                let segments = key.split('/')
                const baseName = segments.pop()!

                if (transformers.skipSegments?.length) {
                  segments = segments.filter((s) => !transformers.skipSegments!.includes(s))
                }

                return [
                  ...segments.map((segment) => stringHelpers.pascalCase(segment)),
                  stringHelpers.create(baseName).removeSuffix('transformer').pascalCase(),
                ].join('/')
              },
              transformValue: helpers.toImportPath,
            })
            outputTransformerDataObjects(
              transformersList,
              buffer,
              transformers.withSharedProps,
              transformers.inertiaMiddlewareImportPath
            )
          },
          importAlias: transformers.importAlias,
          output: transformers.output,
          comment: true,
        })
      }

      if (manifest.enabled) {
        indexGenerator.add('manifest', {
          source: manifest.source,
          filter: (filePath, isDirectory) => {
            if (isDirectory) {
              return true
            }
            if (!manifest.exclude?.length) {
              return true
            }
            return !manifest.exclude.find((include) => filePath.endsWith(include))
          },
          as(vfs, buffer, ___, helpers) {
            const configFilesList = vfs.asList()
            buffer.write(`/// <reference path="../../adonisrc.ts" />`)
            Object.values(configFilesList).forEach((value) => {
              buffer.write(`/// <reference path="${helpers.toImportPath(value)}" />`)
            })
          },
          output: manifest.output,
          comment: true,
        })
      }
    },
  }
}
