/*
 * @adonisjs/core
 *
 * (c) AdonisJS
 *
 * For the full copyright and license information, please view the LICENSE
 * file that was distributed with this source code.
 */

import { test } from '@japa/runner'
import { type FieldContext } from '@vinejs/vine/types'
import vine, {
  errors,
  SimpleErrorReporter,
  SimpleMessagesProvider,
  ValidationError,
} from '@vinejs/vine'

import { RequestValidator } from '../modules/http/main.ts'
import { IgnitorFactory } from '../factories/core/ignitor.ts'
import { TestUtilsFactory } from '../factories/core/test_utils.ts'

const BASE_URL = new URL('./tmp/', import.meta.url)

test.group('Request validator', () => {
  test('perform validation on request data using request validator', async ({ assert }) => {
    assert.plan(2)

    const ignitor = new IgnitorFactory()
      .withCoreConfig()
      .merge({
        rcFileContents: {
          providers: [
            () => import('../providers/app_provider.js'),
            () => import('../providers/vinejs_provider.js'),
          ],
        },
      })
      .create(BASE_URL)

    const testUtils = new TestUtilsFactory().create(ignitor)
    await testUtils.app.init()
    await testUtils.app.boot()
    await testUtils.boot()

    const ctx = await testUtils.createHttpContext()
    const validator = vine.compile(
      vine.object({
        username: vine.string(),
      })
    )

    ctx.request.__raw_files = {}

    try {
      await ctx.request.validateUsing(validator)
    } catch (error) {
      assert.instanceOf(error, errors.E_VALIDATION_ERROR)
      if (error instanceof errors.E_VALIDATION_ERROR) {
        assert.deepEqual(error.messages, [
          {
            field: 'username',
            message: 'The username field must be defined',
            rule: 'required',
          },
        ])
      }
    }
  })

  test('pass validation when data is valid', async ({ assert, expectTypeOf }) => {
    const ignitor = new IgnitorFactory()
      .withCoreConfig()
      .merge({
        rcFileContents: {
          providers: [
            () => import('../providers/app_provider.js'),
            () => import('../providers/vinejs_provider.js'),
          ],
        },
      })
      .create(BASE_URL)

    const testUtils = new TestUtilsFactory().create(ignitor)
    await testUtils.app.init()
    await testUtils.app.boot()
    await testUtils.boot()

    const ctx = await testUtils.createHttpContext()
    const validator = vine.compile(
      vine.object({
        username: vine.string(),
      })
    )

    ctx.request.__raw_files = {}
    ctx.request.setInitialBody({ username: 'virk' })

    const output = await ctx.request.validateUsing(validator)
    assert.deepEqual(output, { username: 'virk' })
    expectTypeOf(output).toEqualTypeOf<{ username: string }>()
  })

  test('define inline data', async ({ assert, expectTypeOf }) => {
    const ignitor = new IgnitorFactory()
      .withCoreConfig()
      .merge({
        rcFileContents: {
          providers: [
            () => import('../providers/app_provider.js'),
            () => import('../providers/vinejs_provider.js'),
          ],
        },
      })
      .create(BASE_URL)

    const testUtils = new TestUtilsFactory().create(ignitor)
    await testUtils.app.init()
    await testUtils.app.boot()
    await testUtils.boot()

    const ctx = await testUtils.createHttpContext()
    const validator = vine.compile(
      vine.object({
        username: vine.string(),
      })
    )

    ctx.request.__raw_files = {}

    const output = await ctx.request.validateUsing(validator, { data: { username: 'virk' } })
    assert.deepEqual(output, { username: 'virk' })
    expectTypeOf(output).toEqualTypeOf<{ username: string }>()
  })

  test('validate headers', async ({ assert, expectTypeOf }) => {
    const ignitor = new IgnitorFactory()
      .withCoreConfig()
      .merge({
        rcFileContents: {
          providers: [
            () => import('../providers/app_provider.js'),
            () => import('../providers/vinejs_provider.js'),
          ],
        },
      })
      .create(BASE_URL)

    const testUtils = new TestUtilsFactory().create(ignitor)
    await testUtils.app.init()
    await testUtils.app.boot()
    await testUtils.boot()

    const ctx = await testUtils.createHttpContext()
    const validator = vine.compile(
      vine.object({
        username: vine.string(),
        headers: vine.object({
          accept: vine.string(),
        }),
      })
    )

    ctx.request.request.headers['accept'] = 'json'
    ctx.request.__raw_files = {}
    ctx.request.setInitialBody({ username: 'virk' })

    const output = await ctx.request.validateUsing(validator)
    assert.deepEqual(output, { username: 'virk', headers: { accept: 'json' } })
    expectTypeOf(output).toEqualTypeOf<{ username: string; headers: { accept: string } }>()
  })

  test('pass metadata to validator', async ({ assert }) => {
    assert.plan(2)

    const ignitor = new IgnitorFactory()
      .withCoreConfig()
      .merge({
        rcFileContents: {
          providers: [
            () => import('../providers/app_provider.js'),
            () => import('../providers/vinejs_provider.js'),
          ],
        },
      })
      .create(BASE_URL)

    const testUtils = new TestUtilsFactory().create(ignitor)
    await testUtils.app.init()
    await testUtils.app.boot()
    await testUtils.boot()

    const ctx = await testUtils.createHttpContext()
    const validator = vine.withMetaData<{ disallowUserNames: string[] }>().compile(
      vine.object({
        username: vine.string().notIn((field) => {
          return field.meta.disallowUserNames
        }),
      })
    )

    ctx.request.__raw_files = {}
    ctx.request.setInitialBody({ username: 'virk' })

    try {
      await ctx.request.validateUsing(validator, {
        meta: { disallowUserNames: ['virk'] },
      })
    } catch (error) {
      assert.instanceOf(error, errors.E_VALIDATION_ERROR)
      if (error instanceof errors.E_VALIDATION_ERROR) {
        assert.containSubset(error.messages, [
          {
            field: 'username',
            message: 'The selected username is invalid',
            rule: 'notIn',
          },
        ])
      }
    }
  })

  test('use custom messages provider', async ({ assert, cleanup }) => {
    assert.plan(2)

    const ignitor = new IgnitorFactory()
      .withCoreConfig()
      .merge({
        rcFileContents: {
          providers: [
            () => import('../providers/app_provider.js'),
            () => import('../providers/vinejs_provider.js'),
          ],
        },
      })
      .create(BASE_URL)

    const testUtils = new TestUtilsFactory().create(ignitor)
    await testUtils.app.init()
    await testUtils.app.boot()
    await testUtils.boot()

    const ctx = await testUtils.createHttpContext()
    const validator = vine.compile(
      vine.object({
        username: vine.string(),
      })
    )

    ctx.request.__raw_files = {}
    RequestValidator.messagesProvider = () =>
      new SimpleMessagesProvider(
        {
          required: 'The value is missing',
        },
        {}
      )
    cleanup(() => {
      RequestValidator.messagesProvider = undefined
    })

    try {
      await ctx.request.validateUsing(validator)
    } catch (error) {
      assert.instanceOf(error, errors.E_VALIDATION_ERROR)
      if (error instanceof errors.E_VALIDATION_ERROR) {
        assert.deepEqual(error.messages, [
          {
            field: 'username',
            message: 'The value is missing',
            rule: 'required',
          },
        ])
      }
    }
  })

  test('use custom error reporter', async ({ assert, cleanup }) => {
    assert.plan(2)

    const ignitor = new IgnitorFactory()
      .withCoreConfig()
      .merge({
        rcFileContents: {
          providers: [
            () => import('../providers/app_provider.js'),
            () => import('../providers/vinejs_provider.js'),
          ],
        },
      })
      .create(BASE_URL)

    const testUtils = new TestUtilsFactory().create(ignitor)
    await testUtils.app.init()
    await testUtils.app.boot()
    await testUtils.boot()

    const ctx = await testUtils.createHttpContext()
    const validator = vine.compile(
      vine.object({
        username: vine.string(),
      })
    )

    ctx.request.__raw_files = {}
    class MyErrorReporter extends SimpleErrorReporter {
      report(
        message: string,
        rule: string,
        field: FieldContext,
        meta?: Record<string, any> | undefined
      ): void {
        return super.report(message, `validations.${rule}`, field, meta)
      }
    }

    RequestValidator.errorReporter = () => {
      return new MyErrorReporter()
    }
    cleanup(() => {
      RequestValidator.errorReporter = undefined
    })

    try {
      await ctx.request.validateUsing(validator)
    } catch (error) {
      assert.instanceOf(error, errors.E_VALIDATION_ERROR)
      if (error instanceof errors.E_VALIDATION_ERROR) {
        assert.deepEqual(error.messages, [
          {
            field: 'username',
            message: 'The username field must be defined',
            rule: 'validations.required',
          },
        ])
      }
    }
  })

  test('try validate using')
    .with([
      { expectValid: true, body: { username: 'virk' } },
      { expectValid: false, body: { foo: true } },
    ])
    .run(async ({ assert }, { expectValid, body }) => {
      assert.plan(2)

      const ignitor = new IgnitorFactory()
        .withCoreConfig()
        .merge({
          rcFileContents: {
            providers: [
              () => import('../providers/app_provider.js'),
              () => import('../providers/vinejs_provider.js'),
            ],
          },
        })
        .create(BASE_URL)

      const testUtils = new TestUtilsFactory().create(ignitor)
      await testUtils.app.init()
      await testUtils.app.boot()
      await testUtils.boot()

      const ctx = await testUtils.createHttpContext()
      const validator = vine.compile(
        vine.object({
          username: vine.string(),
        })
      )

      ctx.request.setInitialBody(body)

      const [error, data] = await ctx.request.tryValidateUsing(validator)

      if (expectValid) {
        assert.isNull(error)
        assert.deepEqual(data, body)
      } else {
        assert.instanceOf(error, ValidationError)
        assert.isNull(data)
      }
    })

  test('try validate using with custom messages provider', async ({ assert, cleanup }) => {
    assert.plan(3)

    const ignitor = new IgnitorFactory()
      .withCoreConfig()
      .merge({
        rcFileContents: {
          providers: [
            () => import('../providers/app_provider.js'),
            () => import('../providers/vinejs_provider.js'),
          ],
        },
      })
      .create(BASE_URL)

    const testUtils = new TestUtilsFactory().create(ignitor)
    await testUtils.app.init()
    await testUtils.app.boot()
    await testUtils.boot()

    const ctx = await testUtils.createHttpContext()
    const validator = vine.compile(
      vine.object({
        username: vine.string(),
      })
    )

    ctx.request.setInitialBody({ error: true })

    RequestValidator.messagesProvider = () =>
      new SimpleMessagesProvider(
        {
          required: 'The value is missing',
        },
        {}
      )
    cleanup(() => {
      RequestValidator.messagesProvider = undefined
    })

    const [error, data] = await ctx.request.tryValidateUsing(validator)

    assert.isNull(data)
    assert.instanceOf(error, ValidationError)
    assert.deepEqual(error!.messages, [
      {
        field: 'username',
        message: 'The value is missing',
        rule: 'required',
      },
    ])
  })

  test('try validate using with custom error reporter', async ({ assert, cleanup }) => {
    assert.plan(3)

    const ignitor = new IgnitorFactory()
      .withCoreConfig()
      .merge({
        rcFileContents: {
          providers: [
            () => import('../providers/app_provider.js'),
            () => import('../providers/vinejs_provider.js'),
          ],
        },
      })
      .create(BASE_URL)

    const testUtils = new TestUtilsFactory().create(ignitor)
    await testUtils.app.init()
    await testUtils.app.boot()
    await testUtils.boot()

    const ctx = await testUtils.createHttpContext()
    const validator = vine.compile(
      vine.object({
        username: vine.string(),
      })
    )

    ctx.request.setInitialBody({ error: true })

    class MyErrorReporter extends SimpleErrorReporter {
      report(
        message: string,
        rule: string,
        field: FieldContext,
        meta?: Record<string, any> | undefined
      ): void {
        return super.report(message, `validations.${rule}`, field, meta)
      }
    }

    RequestValidator.errorReporter = () => {
      return new MyErrorReporter()
    }
    cleanup(() => {
      RequestValidator.errorReporter = undefined
    })

    const [error, data] = await ctx.request.tryValidateUsing(validator)

    assert.isNull(data)
    assert.instanceOf(error, ValidationError)
    assert.deepEqual(error!.messages, [
      {
        field: 'username',
        message: 'The username field must be defined',
        rule: 'validations.required',
      },
    ])
  })

  test(
    'do not mutate shared options object across requests when using custom error reporter ({$self})'
  )
    .with(['validateUsing', 'tryValidateUsing'] as const)
    .run(async ({ assert, cleanup }, method) => {
      const ignitor = new IgnitorFactory()
        .withCoreConfig()
        .merge({
          rcFileContents: {
            providers: [
              () => import('../providers/app_provider.js'),
              () => import('../providers/vinejs_provider.js'),
            ],
          },
        })
        .create(BASE_URL)

      const testUtils = new TestUtilsFactory().create(ignitor)
      await testUtils.app.init()
      await testUtils.app.boot()
      await testUtils.boot()

      const validator = vine.compile(
        vine.object({
          username: vine.string().minLength(3),
        })
      )

      RequestValidator.errorReporter = () => new SimpleErrorReporter()
      cleanup(() => {
        RequestValidator.errorReporter = undefined
      })

      const options = {}

      const invalidCtx = await testUtils.createHttpContext()
      invalidCtx.request.__raw_files = {}
      invalidCtx.request.setInitialBody({ username: 'x' })

      const validCtx = await testUtils.createHttpContext()
      validCtx.request.__raw_files = {}
      validCtx.request.setInitialBody({ username: 'virk' })

      if (method === 'validateUsing') {
        try {
          await invalidCtx.request.validateUsing(validator, options)
          assert.fail('Expected validation to fail for invalid request')
        } catch (error) {
          assert.instanceOf(error, errors.E_VALIDATION_ERROR)
        }

        const output = await validCtx.request.validateUsing(validator, options)
        assert.deepEqual(output, { username: 'virk' })
      } else {
        const [firstError, firstData] = await invalidCtx.request.tryValidateUsing(
          validator,
          options
        )
        assert.instanceOf(firstError, ValidationError)
        assert.isNull(firstData)

        const [secondError, secondData] = await validCtx.request.tryValidateUsing(
          validator,
          options
        )
        assert.isNull(secondError)
        assert.deepEqual(secondData, { username: 'virk' })
      }

      assert.deepEqual(options, {})
    })

  test(
    'do not mutate shared options object across requests when using custom messages provider ({$self})'
  )
    .with(['validateUsing', 'tryValidateUsing'] as const)
    .run(async ({ assert, cleanup }, method) => {
      const ignitor = new IgnitorFactory()
        .withCoreConfig()
        .merge({
          rcFileContents: {
            providers: [
              () => import('../providers/app_provider.js'),
              () => import('../providers/vinejs_provider.js'),
            ],
          },
        })
        .create(BASE_URL)

      const testUtils = new TestUtilsFactory().create(ignitor)
      await testUtils.app.init()
      await testUtils.app.boot()
      await testUtils.boot()

      const validator = vine.compile(
        vine.object({
          username: vine.string(),
        })
      )

      RequestValidator.messagesProvider = (ctx) => {
        const locale = ctx.request.header('accept-language')
        return new SimpleMessagesProvider(
          {
            required: locale === 'fr' ? 'Le champ est requis' : 'The field is required',
          },
          {}
        )
      }
      cleanup(() => {
        RequestValidator.messagesProvider = undefined
      })

      const options = {}

      const frCtx = await testUtils.createHttpContext()
      frCtx.request.request.headers['accept-language'] = 'fr'
      frCtx.request.__raw_files = {}

      const enCtx = await testUtils.createHttpContext()
      enCtx.request.request.headers['accept-language'] = 'en'
      enCtx.request.__raw_files = {}

      if (method === 'validateUsing') {
        try {
          await frCtx.request.validateUsing(validator, options)
          assert.fail('Expected validation to fail for fr request')
        } catch (error) {
          assert.instanceOf(error, errors.E_VALIDATION_ERROR)
          if (error instanceof errors.E_VALIDATION_ERROR) {
            assert.deepEqual(error.messages, [
              {
                field: 'username',
                message: 'Le champ est requis',
                rule: 'required',
              },
            ])
          }
        }

        try {
          await enCtx.request.validateUsing(validator, options)
          assert.fail('Expected validation to fail for en request')
        } catch (error) {
          assert.instanceOf(error, errors.E_VALIDATION_ERROR)
          if (error instanceof errors.E_VALIDATION_ERROR) {
            assert.deepEqual(error.messages, [
              {
                field: 'username',
                message: 'The field is required',
                rule: 'required',
              },
            ])
          }
        }
      } else {
        const [frError, frData] = await frCtx.request.tryValidateUsing(validator, options)
        assert.isNull(frData)
        assert.instanceOf(frError, ValidationError)
        assert.deepEqual(frError!.messages, [
          {
            field: 'username',
            message: 'Le champ est requis',
            rule: 'required',
          },
        ])

        const [enError, enData] = await enCtx.request.tryValidateUsing(validator, options)
        assert.isNull(enData)
        assert.instanceOf(enError, ValidationError)
        assert.deepEqual(enError!.messages, [
          {
            field: 'username',
            message: 'The field is required',
            rule: 'required',
          },
        ])
      }

      assert.deepEqual(options, {})
    })
})
