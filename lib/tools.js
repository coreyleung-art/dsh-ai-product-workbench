/**
 * Agent-tool half of the plugin (mounted by the `ai-product-seller` preset).
 *
 * Every tool uses the same `lib/service.js` operations as the HTTP half and the
 * same per-dataDir store singleton, so the panel and the model always agree.
 * The standalone MCP server (`bin/ai-product-workbench-mcp.mjs`) exposes the
 * same capabilities to external MCP clients.
 */
import {
  createCandidate,
  createProduct,
  deleteProduct,
  getRelease,
  getRevenueSummary,
  getState,
  listCandidates,
  listChannels,
  listProducts,
  listReleases,
  publishProduct,
  suggestChannels,
  updateCandidate,
  updateProduct,
} from './service.js'
import { getStore } from './store.js'

export const inject = ['tools']

function textOf(value) {
  if (typeof value === 'string') return value
  try {
    return JSON.stringify(value, null, 2)
  } catch (_error) {
    return String(value)
  }
}

const OUTPUT = {
  schema: { type: 'object', additionalProperties: true },
  render(_args, value) {
    return [{ type: 'text', text: textOf(value) }]
  },
}

function register(ctx, definition) {
  return ctx.effect(() => ctx.tools.register(definition), 'ai-product-workbench: tool ' + definition.name)
}

function wrap(fn) {
  return async (args) => fn(args ?? {})
}

const PRICING_SCHEMA = {
  type: 'object',
  description: '定价。free 时 amount 必须为 0；subscription 时 interval 必填。',
  properties: {
    model: { type: 'string', enum: ['one_time', 'subscription', 'usage', 'freemium', 'free'] },
    amount: { type: 'number', minimum: 0 },
    currency: { type: 'string', enum: ['CNY', 'USD'] },
    interval: { type: 'string', enum: ['month', 'year'], nullable: true },
  },
  required: ['model'],
  additionalProperties: false,
}

const ASSETS_SCHEMA = {
  type: 'array',
  description: '素材列表：演示页、文档、截图或交付文件。',
  items: {
    type: 'object',
    properties: {
      kind: { type: 'string', enum: ['url', 'file', 'text'] },
      label: { type: 'string' },
      value: { type: 'string' },
    },
    required: ['kind', 'value'],
    additionalProperties: false,
  },
}

export function apply(ctx) {
  const store = getStore(ctx)

  register(ctx, {
    name: 'aiwb_workbench_state',
    description:
      '售卖工作台现状：产物、已启用渠道、最近发布、收入汇总与待研究渠道。开始任何登记、发布或汇总前先调用它。只读。',
    parameters: { type: 'object', properties: {}, additionalProperties: false },
    output: OUTPUT,
    execute: wrap(async () => {
      const state = await getState(store)
      const counts = {
        products: state.products.length,
        channels: state.channels.length,
        releases: state.releases.length,
        published: state.releases.filter((release) => release.status === 'published').length,
        pending: state.releases.filter((release) => release.status === 'pending_review').length,
        failed: state.releases.filter((release) => release.status === 'failed').length,
        candidates: state.candidates.length,
        revenueRows: state.revenue.length,
        revenueTotal: state.dashboard?.totals?.revenue ?? 0,
      }
      return {
        ok: true,
        counts,
        channels: state.channels.map((channel) => ({
          id: channel.id,
          name: channel.name,
          enabled: channel.enabled,
          monetization: channel.monetization,
          publishedCount: channel.publishedCount,
          revenue: channel.revenue,
        })),
        products: state.products,
        recentReleases: state.releases.slice(0, 8),
        candidates: state.candidates,
        dashboard: state.dashboard,
        dataDir: state.meta.dataDir,
      }
    }),
  })

  register(ctx, {
    name: 'aiwb_product_register',
    description:
      '登记一个 Vibe Coding 产物（AI 应用、技能、MCP 服务器、Prompt 包等）。名称必填；类型默认 ai_app，版本默认 1.0.0，状态默认 draft。返回完整产物与 id。',
    parameters: {
      type: 'object',
      properties: {
        name: { type: 'string', minLength: 1, maxLength: 80, description: '产物名称' },
        type: {
          type: 'string',
          enum: ['ai_app', 'skill', 'mcp_server', 'prompt_pack', 'template', 'dataset', 'other'],
          description: '产物类型，默认 ai_app',
        },
        version: { type: 'string', description: '版本号，例如 1.0.0' },
        description: { type: 'string', description: '一句话描述与目标用户' },
        pricing: PRICING_SCHEMA,
        assets: ASSETS_SCHEMA,
        tags: { type: 'array', items: { type: 'string' }, description: '检索标签' },
        status: {
          type: 'string',
          enum: ['draft', 'ready', 'listed', 'paused', 'archived'],
          description: '默认 draft；资料齐全后改为 ready 才能发布',
        },
      },
      required: ['name'],
      additionalProperties: false,
    },
    output: OUTPUT,
    execute: wrap(async (args) => ({ ok: true, product: await createProduct(store, args, 'agent') })),
  })

  register(ctx, {
    name: 'aiwb_product_update',
    description:
      '修改已登记产物的字段。只传要改的字段；改状态、定价、素材或描述都走这里。返回更新后的产物。',
    parameters: {
      type: 'object',
      properties: {
        productId: { type: 'string', description: '产物 id，例如 prd_1' },
        patch: {
          type: 'object',
          description: '要更新的字段子集',
          properties: {
            name: { type: 'string', maxLength: 80 },
            type: {
              type: 'string',
              enum: ['ai_app', 'skill', 'mcp_server', 'prompt_pack', 'template', 'dataset', 'other'],
            },
            version: { type: 'string' },
            description: { type: 'string' },
            pricing: PRICING_SCHEMA,
            assets: ASSETS_SCHEMA,
            tags: { type: 'array', items: { type: 'string' } },
            status: { type: 'string', enum: ['draft', 'ready', 'listed', 'paused', 'archived'] },
          },
          additionalProperties: false,
        },
      },
      required: ['productId', 'patch'],
      additionalProperties: false,
    },
    output: OUTPUT,
    execute: wrap(async (args) => ({
      ok: true,
      product: await updateProduct(store, args.productId, args.patch ?? {}, 'agent'),
    })),
  })

  register(ctx, {
    name: 'aiwb_product_delete',
    description:
      '删除产物，并级联删除其发布记录与收入记录。破坏性操作：只有用户明确确认后才能传 confirm:true；否则返回错误且不删除。',
    parameters: {
      type: 'object',
      properties: {
        productId: { type: 'string', description: '要删除的产物 id' },
        confirm: { type: 'boolean', description: '必须为 true 才会执行删除' },
      },
      required: ['productId', 'confirm'],
      additionalProperties: false,
    },
    output: OUTPUT,
    execute: wrap(async (args) => {
      if (args.confirm !== true) {
        return { ok: false, code: 'CONFIRM_REQUIRED', error: '删除是破坏性操作，必须让用户确认后传 confirm:true' }
      }
      return { ok: true, ...(await deleteProduct(store, args.productId, 'agent')) }
    }),
  })

  register(ctx, {
    name: 'aiwb_channel_list',
    description:
      '列出所有已发现渠道（含自动发现的外部适配器）：是否启用、变现方式、能力、已发布数与累计收入。发布前先看这里。只读。',
    parameters: { type: 'object', properties: {}, additionalProperties: false },
    output: OUTPUT,
    execute: wrap(async () => ({ ok: true, items: await listChannels(store) })),
  })

  register(ctx, {
    name: 'aiwb_channel_publish',
    description:
      '把产物发布到指定渠道（本地模拟，不会真实上架或收款）。同一产物在同一渠道已有 published/pending_review 时会返回冲突。成功后返回 release id、状态和模拟外链。',
    parameters: {
      type: 'object',
      properties: {
        productId: { type: 'string', description: '产物 id' },
        channelId: { type: 'string', description: '渠道 id，例如 gumroad / github-marketplace' },
        notes: { type: 'string', description: '发布备注，例如目标受众或上线时间' },
      },
      required: ['productId', 'channelId'],
      additionalProperties: false,
    },
    output: OUTPUT,
    execute: wrap(async (args) => ({
      ok: true,
      release: await publishProduct(
        store,
        args.productId,
        { channelId: args.channelId, notes: args.notes },
        'agent',
      ),
    })),
  })

  register(ctx, {
    name: 'aiwb_publish_status',
    description:
      '查询发布状态。传 releaseId 查单条；或按 productId / channelId / status 过滤最近发布。发布后必须用本工具复查，不要凭发布调用成功就宣称已上架。',
    parameters: {
      type: 'object',
      properties: {
        releaseId: { type: 'string', description: '发布记录 id，例如 rel_1' },
        productId: { type: 'string', description: '按产物过滤' },
        channelId: { type: 'string', description: '按渠道过滤' },
        status: {
          type: 'string',
          enum: ['queued', 'published', 'pending_review', 'failed', 'unlisted'],
          description: '按状态过滤',
        },
        limit: { type: 'number', minimum: 1, maximum: 50, description: '最多返回条数，默认 20' },
      },
      additionalProperties: false,
    },
    output: OUTPUT,
    execute: wrap(async (args) => {
      if (args.releaseId !== undefined && args.releaseId !== '') {
        return { ok: true, release: await getRelease(store, args.releaseId) }
      }
      const result = await listReleases(store, {
        productId: args.productId,
        channelId: args.channelId,
        status: args.status,
        limit: args.limit ?? 20,
      })
      return { ok: true, ...result }
    }),
  })

  register(ctx, {
    name: 'aiwb_revenue_summary',
    description:
      '按时间范围与渠道汇总收入：总额、按渠道、按变现方式、按产品。默认全部时间。币种不做汇率换算，混币时明确提示。只读。',
    parameters: {
      type: 'object',
      properties: {
        from: { type: 'string', description: '起始日期 YYYY-MM-DD（含）' },
        to: { type: 'string', description: '结束日期 YYYY-MM-DD（含）' },
        channelId: { type: 'string', description: '只看某个渠道' },
      },
      additionalProperties: false,
    },
    output: OUTPUT,
    execute: wrap(async (args) => ({ ok: true, ...(await getRevenueSummary(store, args)) })),
  })

  register(ctx, {
    name: 'aiwb_channel_suggest',
    description:
      '根据产物类型、现有渠道覆盖、候选池和适配器缺口，给出新渠道建议与缺口说明（确定性规则，不联网）。可指定 productId 聚焦一个产物。',
    parameters: {
      type: 'object',
      properties: {
        productId: { type: 'string', description: '聚焦的产物 id' },
        limit: { type: 'number', minimum: 1, maximum: 20, description: '最多返回条数，默认 8' },
      },
      additionalProperties: false,
    },
    output: OUTPUT,
    execute: wrap(async (args) => ({ ok: true, ...(await suggestChannels(store, args)) })),
  })

  register(ctx, {
    name: 'aiwb_channel_candidate_add',
    description:
      '把一个待探索渠道加入候选池：名称必填，可给 URL、类型、受众、变现方式、1-5 分评分与备注。返回候选 id。',
    parameters: {
      type: 'object',
      properties: {
        name: { type: 'string', description: '渠道名称' },
        url: { type: 'string', description: '渠道主页' },
        kind: { type: 'string', enum: ['marketplace', 'community', 'direct', 'subscription', 'api'], description: '渠道类型' },
        audience: { type: 'string', description: '目标受众' },
        monetization: {
          type: 'array',
          items: { type: 'string', enum: ['one_time', 'subscription', 'usage', 'freemium', 'free'] },
          description: '支持的变现方式',
        },
        score: { type: 'number', minimum: 1, maximum: 5, description: '推荐分 1-5' },
        note: { type: 'string', description: '调研备注' },
      },
      required: ['name'],
      additionalProperties: false,
    },
    output: OUTPUT,
    execute: wrap(async (args) => ({ ok: true, candidate: await createCandidate(store, args, 'agent') })),
  })

  register(ctx, {
    name: 'aiwb_channel_candidate_update',
    description:
      '更新候选渠道的调研状态、评分、备注、受众或变现方式。状态 accepted 表示已纳入接入计划，并不等于渠道已接好。',
    parameters: {
      type: 'object',
      properties: {
        candidateId: { type: 'string', description: '候选 id，例如 cand_1' },
        patch: {
          type: 'object',
          properties: {
            name: { type: 'string' },
            url: { type: 'string' },
            kind: { type: 'string', enum: ['marketplace', 'community', 'direct', 'subscription', 'api'] },
            audience: { type: 'string' },
            monetization: {
              type: 'array',
              items: { type: 'string', enum: ['one_time', 'subscription', 'usage', 'freemium', 'free'] },
            },
            score: { type: 'number', minimum: 1, maximum: 5 },
            note: { type: 'string' },
            status: { type: 'string', enum: ['new', 'researching', 'accepted', 'rejected'] },
          },
          additionalProperties: false,
        },
      },
      required: ['candidateId', 'patch'],
      additionalProperties: false,
    },
    output: OUTPUT,
    execute: wrap(async (args) => ({
      ok: true,
      candidate: await updateCandidate(store, args.candidateId, args.patch ?? {}, 'agent'),
    })),
  })

  // Keep a few read helpers available to the preset without separate tools.
  register(ctx, {
    name: 'aiwb_product_list',
    description:
      '按状态、类型或关键词搜索产物。返回精简列表（id、名称、类型、版本、定价、状态、发布数、收入），详情用 aiwb_workbench_state 或面板查看。只读。',
    parameters: {
      type: 'object',
      properties: {
        status: { type: 'string', enum: ['draft', 'ready', 'listed', 'paused', 'archived'] },
        type: {
          type: 'string',
          enum: ['ai_app', 'skill', 'mcp_server', 'prompt_pack', 'template', 'dataset', 'other'],
        },
        q: { type: 'string', description: '名称/描述/标签关键词' },
        limit: { type: 'number', minimum: 1, maximum: 100, description: '默认 50' },
      },
      additionalProperties: false,
    },
    output: OUTPUT,
    execute: wrap(async (args) => {
      const result = await listProducts(store, args)
      return {
        ok: true,
        total: result.total,
        items: result.items.map((product) => ({
          id: product.id,
          name: product.name,
          type: product.type,
          version: product.version,
          pricing: product.pricing,
          status: product.status,
          releaseCount: product.releaseCount,
          revenue: product.revenue,
        })),
      }
    }),
  })

  register(ctx, {
    name: 'aiwb_channel_candidate_list',
    description: '列出渠道候选池，可按状态或关键词筛选。只读。',
    parameters: {
      type: 'object',
      properties: {
        status: { type: 'string', enum: ['new', 'researching', 'accepted', 'rejected'] },
        q: { type: 'string' },
      },
      additionalProperties: false,
    },
    output: OUTPUT,
    execute: wrap(async (args) => ({ ok: true, ...(await listCandidates(store, args)) })),
  })
}
