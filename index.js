/**
 * AI Product Selling Workbench — Host half.
 *
 * Wires the durable JSON store and the same-origin HTTP API
 * (`/ai-product-workbench/api/*`) used by the client panel. Agent tools live in
 * `./lib/tools.js` and are mounted by the `ai-product-seller` preset.
 *
 * Failures are contained: a broken store or a missing web server must never
 * take the Harness down.
 */
import { createHost } from './lib/http.js'

export const inject = ['webServer']

const log = (...args) => console.warn('[ai-product-workbench]', ...args)

export function apply(ctx, config) {
  let host = null
  try {
    host = createHost(ctx, config)
  } catch (error) {
    log('failed to initialize host:', error instanceof Error ? error.message : String(error))
  }
  ctx.effect(() => () => {
    if (host === null) return
    try {
      host.dispose()
    } catch (error) {
      log('failed to dispose host:', error instanceof Error ? error.message : String(error))
    }
  }, 'ai-product-workbench: http api + store')
}

export { createHost }
