/*
 * @adonisjs/core
 *
 * (c) AdonisJS
 *
 * For the full copyright and license information, please view the LICENSE
 * file that was distributed with this source code.
 */

import stringWidth from 'string-width'
import type { UIPrimitives } from '../../types/ace.ts'
import { cliHelpers } from '../../modules/ace/main.ts'
import { type Router } from '../../modules/http/main.ts'
import { middlewareInfo, routeInfo } from '@adonisjs/http-server/helpers'
import type { MiddlewareHandlerInfo, RouteHandlerInfo, RouteJSON } from '../../types/http.ts'

/**
 * Shape of the serialized route specific to the formatter
 */
type SerializedRoute = {
  name: string
  pattern: string
  methods: string[]
  middleware: MiddlewareHandlerInfo[]
  handler: RouteHandlerInfo
}

/**
 * Routes list formatter is used to format the routes to JSON or an ANSI string
 * with pretty output.
 *
 * The decisions of colors, padding, alignment are all handled by the lists formatter
 *
 * @example
 * const formatter = new RoutesListFormatter(router, ui, {
 *   displayHeadRoutes: false,
 *   maxPrettyPrintWidth: 120
 * }, {
 *   match: 'api',
 *   middleware: ['auth']
 * })
 *
 * const ansiOutput = await formatter.formatAsAnsiList()
 */
export class RoutesListFormatter {
  /**
   * Router instance containing all registered routes
   */
  #router: Router

  /**
   * Colors utility for ANSI formatting
   */
  #colors: UIPrimitives['colors']

  /**
   * Table utility for creating formatted tables
   */
  #table: UIPrimitives['table']

  /**
   * Options for printing routes
   */
  #options: {
    displayHeadRoutes?: boolean
    maxPrettyPrintWidth?: number
  }

  /**
   * Filters to apply when finding routes
   */
  #filters: {
    match?: string
    middleware?: string[]
    ignoreMiddleware?: string[]
  }

  /**
   * Creates a new instance of the routes list formatter
   *
   * @param router - Router instance containing routes to format
   * @param ui - UI primitives for colors and table formatting
   * @param options - Display options for route formatting
   * @param filters - Filters to apply when displaying routes
   */
  constructor(
    router: Router,
    ui: UIPrimitives,
    options: {
      displayHeadRoutes?: boolean
      maxPrettyPrintWidth?: number
    },
    filters: {
      match?: string
      middleware?: string[]
      ignoreMiddleware?: string[]
    }
  ) {
    this.#router = router
    this.#colors = ui.colors
    this.#table = ui.table
    this.#filters = filters
    this.#options = options
    this.#router.commit()
  }

  /**
   * Test if a route clears the applied filters based on middleware, name, pattern, and handler.
   *
   * @param route - The serialized route to test against filters
   */
  #isAllowedByFilters(route: SerializedRoute) {
    let allowRoute = true

    /**
     * Check if the route is allowed by applying the middleware
     * filter
     */
    if (this.#filters.middleware) {
      allowRoute = this.#filters.middleware.every((name) => {
        if (name === '*') {
          return route.middleware.length > 0
        }

        return route.middleware.find((middleware) => middleware.name === name)
      })
    }

    /**
     * Check if the route has any or the ignored middleware. If yes, do not
     * display the route
     */
    if (allowRoute && this.#filters.ignoreMiddleware) {
      allowRoute = this.#filters.ignoreMiddleware.every((name) => {
        if (name === '*') {
          return route.middleware.length === 0
        }

        return !route.middleware.find((middleware) => middleware.name === name)
      })
    }

    /**
     * No more filters to be applied, or the route is already
     * excluded by the middleware filters
     */
    if (!allowRoute || !this.#filters.match) {
      return allowRoute
    }

    /**
     * Check if the route name has the match keyword
     */
    if (route.name.includes(this.#filters.match)) {
      return true
    }

    /**
     * Check if the route pattern has the match keyword
     */
    if (route.pattern.includes(this.#filters.match)) {
      return true
    }

    /**
     * Check if the route handler has the match keyword
     */
    if (
      route.handler.type === 'controller'
        ? route.handler.moduleNameOrPath.includes(this.#filters.match)
        : route.handler.name.includes(this.#filters.match)
    ) {
      return true
    }

    /**
     * Disallow route
     */
    return false
  }

  /**
   * Serializes routes JSON to an object that can be used for pretty printing.
   * Converts RouteJSON into a format suitable for display and filtering.
   *
   * @param route - The route JSON object to serialize
   */
  async #serializeRoute(route: RouteJSON): Promise<SerializedRoute> {
    let methods = route.methods
    if (!this.#options.displayHeadRoutes) {
      methods = methods.filter((method) => method !== 'HEAD')
    }

    const middlewareList = await Promise.all(
      [...route.middleware.all()].map((middleware) => {
        return middlewareInfo(middleware)
      })
    )

    return {
      name: route.name || '',
      pattern: route.pattern,
      methods: methods,
      handler: await routeInfo(route),
      middleware: middlewareList.filter((info) => info.type !== 'global'),
    }
  }

  /**
   * Formats the route method for the ansi list and table with dim styling.
   *
   * @param method - The HTTP method to format (GET, POST, etc.)
   */
  #formatRouteMethod(method: string) {
    return this.#colors.dim(method)
  }

  /**
   * Formats route pattern for the ansi list and table with colored parameters and route name.
   *
   * @param route - The serialized route containing pattern and name information
   */
  #formatRoutePattern(route: SerializedRoute) {
    const pattern = this.#router
      .parsePattern(route.pattern)
      .map((token) => {
        if (token.type === 1) {
          return this.#colors.yellow(`:${token.val}`)
        }

        if (token.type === 3) {
          return this.#colors.yellow(`:${token.val}?`)
        }

        if (token.type === 2) {
          return this.#colors.red(token.val)
        }

        return token.val
      })
      .join('/')

    return `${pattern === '/' ? pattern : `/${pattern}`}${
      route.name ? ` ${this.#colors.dim(`(${route.name})`)}` : ''
    } `
  }

  /**
   * Formats controller name for the ansi list and table with cyan coloring.
   *
   * @param route - The serialized route containing handler information
   */
  #formatControllerName(route: SerializedRoute) {
    return route.handler.type === 'controller'
      ? ` ${this.#colors.cyan(route.handler.moduleNameOrPath)}.`
      : ''
  }

  /**
   * Formats action name for the ansi list and table with cyan coloring and arguments.
   *
   * @param route - The serialized route containing handler information
   */
  #formatAction(route: SerializedRoute) {
    if (route.handler.type === 'controller') {
      return `${this.#colors.cyan(route.handler.method)}`
    }

    const functionName = ` ${this.#colors.cyan(route.handler.name)}`
    if (route.handler.args) {
      return ` ${functionName}${this.#colors.dim(`(${route.handler.args})`)}`
    }

    return functionName
  }

  /**
   * Formats route middleware for the ansi list and table with optional compacting.
   *
   * @param route - The serialized route containing middleware information
   * @param mode - Display mode: 'normal' shows all middleware, 'compact' truncates long lists
   */
  #formatMiddleware(route: SerializedRoute, mode: 'normal' | 'compact' = 'normal') {
    if (mode === 'compact' && route.middleware.length > 3) {
      const firstMiddleware = route.middleware[0].name
      const secondMiddleware = route.middleware[1].name
      const diff = route.middleware.length - 2
      return this.#colors.dim(`${firstMiddleware}, ${secondMiddleware}, and ${diff} more`)
    }

    return this.#colors.dim(
      `${route.middleware
        .map((one) => one.name)
        .filter((one) => one)
        .join(', ')}`
    )
  }

  /**
   * Formatting the domain headling to be in green color with
   * dots around it
   */
  #formatDomainHeadline(domain: string) {
    if (domain !== 'root') {
      return cliHelpers.justify([`${this.#colors.dim('..')} ${this.#colors.green(domain)} `], {
        maxWidth: this.#options.maxPrettyPrintWidth || cliHelpers.TERMINAL_SIZE,
        paddingChar: this.#colors.dim('.'),
      })[0]
    }
    return ''
  }

  /**
   * Justify the ansi list
   */
  #justifyListTables(tables: { heading: string; rows: [string, string, string, string][] }[]) {
    return tables.map((table) => {
      /**
       * Formatting methods
       */
      const methods = table.rows.map((columns) => columns[0])
      const largestMethodsLength = Math.max(...methods.map((method) => stringWidth(method)))
      const formattedMethods = cliHelpers.justify(methods, {
        maxWidth: largestMethodsLength,
      })

      /**
       * Formatting patterns
       */
      const patterns = table.rows.map((columns) => columns[1])
      const largestPatternLength = Math.max(...patterns.map((pattern) => stringWidth(pattern)))
      const formattedPatterns = cliHelpers.justify(patterns, {
        maxWidth: largestPatternLength,
        paddingChar: this.#colors.dim('.'),
      })

      /**
       * Formatting middleware to be right aligned
       */
      const middleware = table.rows.map((columns) => columns[3])
      const largestMiddlewareLength = Math.max(...middleware.map((one) => stringWidth(one)))
      const formattedMiddleware = cliHelpers.justify(middleware, {
        maxWidth: largestMiddlewareLength,
        align: 'right',
        paddingChar: ' ',
      })

      /**
       * Formatting controllers to be right aligned and take all the remaining
       * space after printing route method, pattern and middleware.
       */
      const controllers = table.rows.map((columns) => columns[2])
      const largestControllerLength =
        (this.#options.maxPrettyPrintWidth || cliHelpers.TERMINAL_SIZE) -
        (largestPatternLength + largestMethodsLength + largestMiddlewareLength)

      const formattedControllers = cliHelpers.truncate(
        cliHelpers.justify(controllers, {
          maxWidth: largestControllerLength,
          align: 'right',
          paddingChar: this.#colors.dim('.'),
        }),
        {
          maxWidth: largestControllerLength,
        }
      )

      return {
        heading: table.heading,
        rows: formattedMethods.reduce<string[]>((result, method, index) => {
          result.push(
            `${method}${formattedPatterns[index]}${formattedControllers[index]}${formattedMiddleware[index]}`
          )
          return result
        }, []),
      }
    })
  }

  /**
   * Formats middleware info into a compact string representation.
   * Named middleware with args becomes "name:args", closures use their name as-is.
   */
  #formatMiddlewareAsString(middleware: MiddlewareHandlerInfo): string | undefined {
    if (middleware.type === 'named' && middleware.args) {
      return `${middleware.name}:${middleware.args}`
    }
    return middleware.name
  }

  /**
   * Formats routes as JSONL (one JSON object per line). Each line is a
   * self-contained route object with flattened domain, simplified handler,
   * and middleware as a string array. Optimized for machine consumption
   * by AI agents and CLI tools.
   */
  async formatAsJSONL(): Promise<string[]> {
    const routes = this.#router.toJSON()
    const domains = Object.keys(routes)
    const lines: string[] = []

    for (let domain of domains) {
      for (let route of routes[domain]) {
        const serializedRoute = await this.#serializeRoute(route)
        if (!this.#isAllowedByFilters(serializedRoute)) {
          continue
        }

        const handler =
          serializedRoute.handler.type === 'controller'
            ? {
                type: 'controller' as const,
                module: serializedRoute.handler.moduleNameOrPath,
                method: serializedRoute.handler.method,
              }
            : {
                type:
                  serializedRoute.handler.name === 'redirectsToRoute'
                    ? ('redirect' as const)
                    : ('closure' as const),
                name: serializedRoute.handler.name,
                ...(serializedRoute.handler.args ? { args: serializedRoute.handler.args } : {}),
              }

        const middleware = serializedRoute.middleware
          .map((m) => this.#formatMiddlewareAsString(m))
          .filter((m) => !!m)

        for (let method of serializedRoute.methods) {
          const entry: Record<string, unknown> = {
            method,
            pattern: serializedRoute.pattern,
            handler,
          }

          if (serializedRoute.name) {
            entry.name = serializedRoute.name
          }

          if (domain !== 'root') {
            entry.domain = domain
          }

          if (middleware.length > 0) {
            entry.middleware = middleware
          }

          lines.push(JSON.stringify(entry))
        }
      }
    }

    return lines
  }

  /**
   * Formats routes as an array of objects. Routes are grouped by
   * domain.
   */
  async formatAsJSON() {
    const routes = this.#router.toJSON()
    const domains = Object.keys(routes)
    let routesJSON: { domain: string; routes: SerializedRoute[] }[] = []

    for (let domain of domains) {
      const domainRoutes = await Promise.all(
        routes[domain].map((route) => this.#serializeRoute(route))
      )

      routesJSON.push({
        domain,
        routes: domainRoutes.filter((route) => this.#isAllowedByFilters(route)),
      })
    }

    return routesJSON
  }

  /**
   * Format routes to ansi list of tables. Each domain has its own table
   * with heading and rows. Each row has colums with colors and spacing
   * around them.
   */
  async formatAsAnsiList() {
    const routes = this.#router.toJSON()
    const domains = Object.keys(routes)
    const tables: { heading: string; rows: [string, string, string, string][] }[] = []

    for (let domain of domains) {
      const list: (typeof tables)[number] = {
        heading: this.#formatDomainHeadline(domain),
        rows: [
          [
            this.#colors.dim('METHOD'),
            ` ${this.#colors.dim('ROUTE')} `,
            ` ${this.#colors.dim('HANDLER')}`,
            ` ${this.#colors.dim('MIDDLEWARE')}`,
          ],
        ],
      }

      /**
       * Computing table rows. Each route+method will have its
       * own row
       */
      for (let route of routes[domain]) {
        const serializedRoute = await this.#serializeRoute(route)
        if (this.#isAllowedByFilters(serializedRoute)) {
          serializedRoute.methods.forEach((method) => {
            list.rows.push([
              this.#formatRouteMethod(method),
              ` ${this.#formatRoutePattern(serializedRoute)}`,
              `${this.#formatControllerName(serializedRoute)}${this.#formatAction(
                serializedRoute
              )}`,
              ` ${this.#formatMiddleware(serializedRoute, 'compact')}`,
            ])
          })
        }
      }

      tables.push(list)
    }

    return this.#justifyListTables(tables)
  }

  /**
   * Format routes to ansi tables. Each domain has its own table
   * with heading and rows. Each row has colums with colors and spacing
   * around them.
   */
  async formatAsAnsiTable() {
    const routes = this.#router.toJSON()
    const domains = Object.keys(routes)
    const tables: { heading: string; table: ReturnType<UIPrimitives['table']> }[] = []

    for (let domain of domains) {
      const list: (typeof tables)[number] = {
        heading: this.#formatDomainHeadline(domain),
        table: this.#table()
          .fullWidth()
          .fluidColumnIndex(2)
          .head([
            this.#colors.dim('METHOD'),
            this.#colors.dim('ROUTE'),
            { hAlign: 'right', content: this.#colors.dim('HANDLER') },
            { content: this.#colors.dim('MIDDLEWARE'), hAlign: 'right' },
          ]),
      }

      /**
       * Computing table rows. Each route+method will have its
       * own row
       */
      for (let route of routes[domain]) {
        const serializedRoute = await this.#serializeRoute(route)
        if (this.#isAllowedByFilters(serializedRoute)) {
          serializedRoute.methods.forEach((method) => {
            list.table.row([
              this.#formatRouteMethod(method),
              this.#formatRoutePattern(serializedRoute),
              {
                content: `${this.#formatControllerName(serializedRoute)}${this.#formatAction(
                  serializedRoute
                )}`,
                hAlign: 'right',
              },
              { content: this.#formatMiddleware(serializedRoute), hAlign: 'right' },
            ])
          })
        }
      }

      tables.push(list)
    }

    return tables
  }
}
