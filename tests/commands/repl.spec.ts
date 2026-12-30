/*
 * @adonisjs/core
 *
 * (c) AdonisJS
 *
 * For the full copyright and license information, please view the LICENSE
 * file that was distributed with this source code.
 */

import { EventEmitter } from 'node:events'
import { test } from '@japa/runner'

import ReplCommand from '../../commands/repl.ts'
import { AceFactory } from '../../factories/core/ace.ts'

test.group('Repl command', () => {
  test('handle termination errors without unhandled promise rejection', async ({ assert }) => {
    const ace = await new AceFactory().make(new URL('./tmp/', import.meta.url), {
      importer: (filePath) => import(filePath),
    })
    ace.ui.switchMode('raw')

    const server = new EventEmitter()
    const container = ace.app.container as any
    container.bindValue('repl', {
      server,
      start() {},
    })

    const command = await ace.create(ReplCommand, [])
    command.terminate = async () => {
      throw new Error('Unable to terminate the app')
    }

    const rejections: unknown[] = []
    const onUnhandledRejection = (error: unknown) => rejections.push(error)
    process.on('unhandledRejection', onUnhandledRejection)

    try {
      await command.exec()
      server.emit('exit')
      await new Promise((resolve) => setTimeout(resolve, 50))

      assert.deepEqual(rejections, [])
      assert.lengthOf(ace.ui.logger.getLogs(), 1)
      assert.equal(ace.ui.logger.getLogs()[0].stream, 'stderr')
      assert.match(ace.ui.logger.getLogs()[0].message, /Unable to terminate the app/)
      assert.equal(command.exitCode, 1)
    } finally {
      process.off('unhandledRejection', onUnhandledRejection)
    }
  })
})
