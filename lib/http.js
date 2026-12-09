/**
 * Host HTTP half: same-origin JSON API under `/ai-product-workbench/api`.
 *
 * Non-GET requests must carry `x-ai-product-workbench: 1` (a CSRF guard:
 * browsers cannot send a custom header cross-origin without a preflight the
 * server never grants).
 */
import {
  createCandidate,
  createProduct,
  deleteCandidate,
  deleteProduct,
  getDashboard,
  getProduct,
  getRelease,
  getRevenueSummary,
  getState,
  listCandidates,
  listChannels,
  listProducts,
  listReleases,
  publishProduct,
  recordRevenue,
  retryRelease,
  suggestChannels,
  syncChannel,
  unpublishRelease,
  updateCandidate,
  updateProduct,
} from './service.js'
import { getStore } from './store.js'

const ROUTE_PREFIX = '/ai-product-workbench'
const API_PREFIX = '/ai-product-workbench/api'
const WRITE_HEADER = 'x-ai-product-workbench'
const MAX_BODY_BYTES = 1024 * 1024
const VERSION = '1.0.0'

const log = (...args) => console.warn('[ai-product-workbench]', ...args)

const STATUS_BY_CODE = {
  VALIDATION: 400,
  NOT_FOUND: 404,
  CONFLICT: 409,
  INTERNAL: 500,
}

function sendJson(response, status, payload) {
  const body = JSON.stringify(payload)
  response.writeHead(status, {
    'content-type': 'application/json; charset=utf-8',
    'cache-control': 'no-store',
    'content-length': Buffer.byteLength(body),
  })
  response.end(body)
}

function readBody(request) {
  return new Promise((resolve, reject) => {
    const chunks = []
    let size = 0
    request.on('data', (chunk) => {
      size += chunk.length
      if (size > MAX_BODY_BYTES) {
        const error = new Error('请求体过大（上限 1MB）')
        error.code = 'VALIDATION'
        reject(error)
        request.destroy()
        return
      }
      chunks.push(chunk)
    })
    request.on('end', () => {
      if (chunks.length === 0) {
        resolve(null)
        return
      }
      try {
        resolve(JSON.parse(Buffer.concat(chunks).toString('utf8')))
      } catch (_error) {
        const error = new Error('请求体不是合法 JSON')
        error.code = 'VALIDATION'
        reject(error)
      }
    })
    request.on('error', (error) => {
      const wrapped = new Error('读取请求失败：' + String(error?.message ?? error))
      wrapped.code = 'INTERNAL'
      reject(wrapped)
    })
  })
}

function queryObject(query) {
  const out = {}
  for (const [key, value] of query.entries()) out[key] = value
  return out
}

function idOf(params, index = 0) {
  return decodeURIComponent(params[index] ?? '')
}

/** Route table. Each handler gets `{ store, params, query, body, operator }`. */
function buildRoutes() {
  return [
    {
      method: 'GET',
      pattern: /^\/health$/,
      handler: ({ store }) => ({ ok: true, version: VERSION, dataDir: store.dataDir }),
    },
    {
      method: 'GET',
      pattern: /^\/state$/,
      handler: async ({ store }) => ({ ok: true, ...(await getState(store)) }),
    },

    {
      method: 'GET',
      pattern: /^\/products$/,
      handler: async ({ store, query }) => ({ ok: true, ...(await listProducts(store, queryObject(query))) }),
    },
    {
      method: 'POST',
      pattern: /^\/products$/,
      status: 201,
      handler: async ({ store, body, operator }) => ({ ok: true, product: await createProduct(store, body ?? {}, operator) }),
    },
    {
      method: 'GET',
      pattern: /^\/products\/([^/]+)$/,
      handler: async ({ store, params }) => ({ ok: true, product: await getProduct(store, idOf(params)) }),
    },
    {
      method: 'PUT',
      pattern: /^\/products\/([^/]+)$/,
      handler: async ({ store, params, body, operator }) => ({
        ok: true,
        product: await updateProduct(store, idOf(params), body ?? {}, operator),
      }),
    },
    {
      method: 'DELETE',
      pattern: /^\/products\/([^/]+)$/,
      handler: async ({ store, params, operator }) => ({ ok: true, ...(await deleteProduct(store, idOf(params), operator)) }),
    },
    {
      method: 'POST',
      pattern: /^\/products\/([^/]+)\/publish$/,
      handler: async ({ store, params, body, operator }) => ({
        ok: true,
        release: await publishProduct(store, idOf(params), body ?? {}, operator),
      }),
    },

    {
      method: 'GET',
      pattern: /^\/channels$/,
      handler: async ({ store }) => ({ ok: true, items: await listChannels(store) }),
    },
    {
      method: 'POST',
      pattern: /^\/channels\/([^/]+)\/sync$/,
      handler: async ({ store, params, operator }) => ({ ok: true, ...(await syncChannel(store, idOf(params), operator)) }),
    },

    {
      method: 'GET',
      pattern: /^\/releases$/,
      handler: async ({ store, query }) => ({ ok: true, ...(await listReleases(store, queryObject(query))) }),
    },
    {
      method: 'GET',
      pattern: /^\/releases\/([^/]+)$/,
      handler: async ({ store, params }) => ({ ok: true, release: await getRelease(store, idOf(params)) }),
    },
    {
      method: 'POST',
      pattern: /^\/releases\/([^/]+)\/retry$/,
      handler: async ({ store, params, operator }) => ({ ok: true, release: await retryRelease(store, idOf(params), operator) }),
    },
    {
      method: 'POST',
      pattern: /^\/releases\/([^/]+)\/unpublish$/,
      handler: async ({ store, params, operator }) => ({
        ok: true,
        release: await unpublishRelease(store, idOf(params), operator),
      }),
    },

    {
      method: 'GET',
      pattern: /^\/revenue$/,
      handler: async ({ store, query }) => ({ ok: true, ...(await getRevenueSummary(store, queryObject(query))) }),
    },
    {
      method: 'POST',
      pattern: /^\/revenue$/,
      status: 201,
      handler: async ({ store, body, operator }) => ({ ok: true, revenue: await recordRevenue(store, body ?? {}, operator) }),
    },
    {
      method: 'GET',
      pattern: /^\/dashboard$/,
      handler: async ({ store, query }) => ({ ok: true, dashboard: await getDashboard(store, queryObject(query)) }),
    },

    {
      method: 'GET',
      pattern: /^\/candidates$/,
      handler: async ({ store, query }) => ({ ok: true, ...(await listCandidates(store, queryObject(query))) }),
    },
    {
      method: 'POST',
      pattern: /^\/candidates$/,
      status: 201,
      handler: async ({ store, body, operator }) => ({ ok: true, candidate: await createCandidate(store, body ?? {}, operator) }),
    },
    {
      method: 'PATCH',
      pattern: /^\/candidates\/([^/]+)$/,
      handler: async ({ store, params, body, operator }) => ({
        ok: true,
        candidate: await updateCandidate(store, idOf(params), body ?? {}, operator),
      }),
    },
    {
      method: 'DELETE',
      pattern: /^\/candidates\/([^/]+)$/,
      handler: async ({ store, params, operator }) => ({ ok: true, ...(await deleteCandidate(store, idOf(params), operator)) }),
    },

    {
      method: 'GET',
      pattern: /^\/suggestions$/,
      handler: async ({ store, query }) => ({ ok: true, ...(await suggestChannels(store, queryObject(query))) }),
    },
  ]
}

async function handleRequest(routes, store, request, response) {
  const method = (request.method ?? 'GET').toUpperCase()
  const url = new URL(request.url ?? '/', 'http://127.0.0.1')
  const path = url.pathname.startsWith(API_PREFIX)
    ? url.pathname.slice(API_PREFIX.length) || '/'
    : url.pathname
  if (method !== 'GET' && method !== 'HEAD') {
    if (request.headers[WRITE_HEADER] !== '1') {
      sendJson(response, 403, {
        ok: false,
        code: 'WRITE_PROTECTED',
        error: '写操作缺少 ' + WRITE_HEADER + ': 1 请求头',
      })
      return
    }
  }
  const operator = request.headers['x-ai-product-workbench-operator'] === 'agent' ? 'agent' : 'human'
  const body = method === 'GET' || method === 'HEAD' ? null : await readBody(request)
  for (const route of routes) {
    if (route.method !== method) continue
    const match = route.pattern.exec(path)
    if (match === null) continue
    const result = await route.handler({
      store,
      request,
      params: match.slice(1),
      query: url.searchParams,
      body,
      operator,
    })
    sendJson(response, route.status ?? 200, result)
    return
  }
  sendJson(response, 404, { ok: false, code: 'NOT_FOUND', error: '未知接口：' + method + ' ' + url.pathname })
}

export function createHost(ctx, config) {
  const store = getStore(ctx, config)
  const routes = buildRoutes()
  let disposeHttp = null
  let retryTimer = null
  let disposed = false

  const handler = (request, response) => {
    handleRequest(routes, store, request, response).catch((error) => {
      const code = typeof error?.code === 'string' ? error.code : 'INTERNAL'
      if (code === 'INTERNAL') log('request failed:', error)
      try {
        if (!response.headersSent) {
          sendJson(response, STATUS_BY_CODE[code] ?? 500, {
            ok: false,
            code,
            error: error instanceof Error ? error.message : String(error),
          })
        } else {
          response.end()
        }
      } catch (sendError) {
        log('failed to send error response:', sendError)
      }
    })
  }

  const register = (attempt) => {
    if (disposed) return
    try {
      disposeHttp = ctx.webServer.register({ kind: 'prefix', path: ROUTE_PREFIX, handler })
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error)
      if (attempt < 8) {
        log('HTTP route registration attempt ' + String(attempt) + ' failed (' + message + '); retrying')
        retryTimer = setTimeout(() => {
          retryTimer = null
          register(attempt + 1)
        }, 250 * attempt)
      } else {
        log('failed to register HTTP routes:', error)
      }
    }
  }

  try {
    if (ctx !== null && ctx !== undefined && typeof ctx.webServer?.register === 'function') register(1)
    else log('webServer service is unavailable; the HTTP API was not registered')
  } catch (error) {
    log('failed to register HTTP routes:', error)
  }

  const dispose = () => {
    disposed = true
    if (retryTimer !== null) {
      clearTimeout(retryTimer)
      retryTimer = null
    }
    try {
      if (typeof disposeHttp === 'function') disposeHttp()
    } catch (error) {
      log('failed to dispose HTTP routes:', error)
    }
  }

  return { store, routes, dispose }
}

export { API_PREFIX, ROUTE_PREFIX, VERSION }
