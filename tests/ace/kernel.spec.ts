/*
 * @adonisjs/ace
 *
 * (c) AdonisJS
 *
 * For the full copyright and license information, please view the LICENSE
 * file that was distributed with this source code.
 */

import sinon from 'sinon'
import { test } from '@japa/runner'
import { BaseCommand, cliui, flags, ListLoader } from '../../modules/ace/main.ts'
import { IgnitorFactory } from '../../factories/core/ignitor.ts'
import { createAceKernel } from '../../modules/ace/create_kernel.ts'

const BASE_URL = new URL('./tmp/', import.meta.url)

test.group('Kernel', () => {
  test('create kernel instance with global flags', async ({ assert }) => {
    const ignitor = new IgnitorFactory().withCoreConfig().create(BASE_URL)

    const app = ignitor.createApp('console')
    await app.init()

    const kernel = createAceKernel(app)
    assert.deepEqual(kernel.flags, [
      {
        name: 'ansi',
        flagName: 'ansi',
        required: false,
        type: 'boolean',
        showNegatedVariantInHelp: true,
        description: 'Force enable or disable colorful output',
      },
      {
        name: 'help',
        flagName: 'help',
        required: false,
        type: 'boolean',
        alias: 'h',
        description: 'View help for a given command',
      },
    ])
  })

  test('turn off colors when --no-ansi flag is mentioned', async () => {
    const ignitor = new IgnitorFactory().withCoreConfig().create(BASE_URL)

    const app = ignitor.createApp('console')
    await app.init()

    const kernel = createAceKernel(app)
    const switchMode = sinon.spy(kernel.ui.switchMode)

    await kernel.handle(['--no-ansi'])
    switchMode.calledWith('silent')
  })

  test('turn off colors when --no-ansi flag is mentioned', async () => {
    const ignitor = new IgnitorFactory().withCoreConfig().create(BASE_URL)

    const app = ignitor.createApp('console')
    await app.init()

    const kernel = createAceKernel(app)
    const switchMode = sinon.spy(kernel.ui.switchMode)

    await kernel.handle(['--no-ansi'])
    switchMode.calledWith('silent')
  })

  test('turn on colors when --ansi flag is mentioned', async () => {
    const ignitor = new IgnitorFactory().withCoreConfig().create(BASE_URL)

    const app = ignitor.createApp('console')
    await app.init()

    const kernel = createAceKernel(app)
    const switchMode = sinon.spy(kernel.ui.switchMode)

    await kernel.handle(['--ansi'])
    switchMode.calledWith('normal')
  })

  test('display the same help with -h and --help', async ({ assert }) => {
    class Preview extends BaseCommand {
      static commandName = 'preview'
    }

    const ignitor = new IgnitorFactory().withCoreConfig().create(BASE_URL)
    const app = ignitor.createApp('console')
    await app.init()

    for (const [argv, commandName] of [
      [[], 'list'],
      [['preview'], 'preview'],
    ] as const) {
      const outputs = []

      for (const flag of ['--help', '-h']) {
        const kernel = createAceKernel(app)
        kernel.ui = cliui({ mode: 'raw' })
        kernel.addLoader(new ListLoader([Preview]))

        await kernel.handle([...argv, flag])

        assert.equal(kernel.exitCode, 0)
        assert.isUndefined(kernel.getMainCommand())
        const output = kernel.ui.logger.getRenderer().getLogs()
        assert.include(output.map(({ message }) => message).join('\n'), `node ace ${commandName}`)
        outputs.push(output)
      }

      assert.deepEqual(outputs[0], outputs[1])
    }
  })

  test('keep a command-local -h while --help still displays help', async ({ assert }) => {
    class Serve extends BaseCommand {
      static commandName = 'serve'

      @flags.string({ alias: 'h' })
      declare host: string

      async run() {
        return this.host
      }
    }

    const ignitor = new IgnitorFactory().withCoreConfig().create(BASE_URL)
    const app = ignitor.createApp('console')
    await app.init()

    const kernel = createAceKernel(app)
    kernel.addLoader(new ListLoader([Serve]))
    await kernel.handle(['serve', '-h', 'example.test'])
    assert.equal(kernel.exitCode, 0)
    assert.equal(kernel.getMainCommand()?.result, 'example.test')

    const helpKernel = createAceKernel(app)
    helpKernel.ui = cliui({ mode: 'raw' })
    helpKernel.addLoader(new ListLoader([Serve]))
    await helpKernel.handle(['serve', '--help'])
    assert.equal(helpKernel.exitCode, 0)
    assert.isUndefined(helpKernel.getMainCommand())
    const output = helpKernel.ui.logger.getRenderer().getLogs()
    assert.include(output.map(({ message }) => message).join('\n'), 'node ace serve')
  })

  test('load commands from a module identifier', async ({ assert }) => {
    const ignitor = new IgnitorFactory()
      .withCoreConfig()
      .merge({
        rcFileContents: {
          commands: ['../commands'],
        },
      })
      .create(BASE_URL, {
        importer: (filePath) => {
          if (filePath === '../commands') {
            return {
              async getMetaData() {
                return [
                  {
                    commandName: 'make:controller',
                    aliases: [],
                  },
                ]
              },
            }
          }
          import(filePath)
        },
      })

    const app = ignitor.createApp('console')
    await app.init()

    const kernel = createAceKernel(app)
    await kernel.boot()
    assert.exists(kernel.getCommand('make:controller'))
  })
})
