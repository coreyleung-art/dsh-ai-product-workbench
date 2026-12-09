#!/usr/bin/env node
/**
 * AI 产品售卖工作台 — 独立 MCP stdio 服务器。
 *
 * 传输：NDJSON JSON-RPC 2.0 over stdio；stdout 只输出协议 JSON，日志走 stderr。
 * 工具与 Host 工具同名同 schema，共用 lib/service.js。
 *
 * 用法：
 *   node bin/ai-product-workbench-mcp.mjs            # 启动 stdio 服务器
 *   node bin/ai-product-workbench-mcp.mjs --selftest # 输出工具数量与数据目录
 *   node bin/ai-product-workbench-mcp.mjs --check    # 输出配置状态（不含密钥）
 *   node bin/ai-product-workbench-mcp.mjs --help
 */

import fs from 'node:fs';
import path from 'node:path';
import readline from 'node:readline';
import { pathToFileURL } from 'node:url';

import {
  BUILTIN_ADAPTER_DIR,
  loadAdapters,
} from '../lib/adapters.js';
import {
  ApiError,
  CANDIDATE_STATUSES,
  CHANNEL_KINDS,
  CURRENCIES,
  PRICING_MODELS,
  PRODUCT_STATUSES,
  PRODUCT_TYPES,
  isPlainObject,
} from '../lib/model.js';
import {
  createCandidate,
  createProduct,
  deleteProduct,
  getRevenueSummary,
  getState,
  listChannels,
  listReleases,
  publishProduct,
  suggestChannels,
  updateCandidate,
  updateProduct,
} from '../lib/service.js';
import { getStore, resolveDataDir } from '../lib/store.js';

/** MCP 服务器信息。 */
export const SERVER_INFO = Object.freeze({
  name: 'ai-product-workbench',
  version: '1.0.0',
});

/** 支持的 MCP 协议版本（第一个为最新）。 */
export const SUPPORTED_PROTOCOL_VERSIONS = Object.freeze([
  '2025-06-18',
  '2025-03-26',
  '2024-11-05',
]);

export const LATEST_PROTOCOL_VERSION = SUPPORTED_PROTOCOL_VERSIONS[0];

/* ------------------------------------------------------------------ */
/* JSON Schema（MCP inputSchema）                                      */
/* ------------------------------------------------------------------ */

const str = (description, extra = {}) => ({ type: 'string', description, ...extra });

const pricingProperties = {
  model: {
    type: 'string',
    enum: [...PRICING_MODELS],
    description: '定价模型',
  },
  amount: { type: 'number', minimum: 0, description: '金额，非负数字' },
  currency: { type: 'string', enum: [...CURRENCIES], description: '币种' },
  interval: {
    type: 'string',
    enum: ['month', 'year'],
    description: '订阅周期，仅 subscription 使用',
  },
};

const pricingSchema = {
  type: 'object',
  additionalProperties: false,
  properties: pricingProperties,
  required: ['model', 'amount'],
};

const pricingPatchSchema = {
  type: 'object',
  additionalProperties: false,
  properties: pricingProperties,
  required: [],
};

const assetsSchema = {
  type: 'array',
  description: '产品素材（演示页、文件、卖点文本等）',
  maxItems: 50,
  items: {
    type: 'object',
    additionalProperties: false,
    properties: {
      kind: { type: 'string', enum: ['url', 'file', 'text'], description: '素材类型' },
      label: { type: 'string', maxLength: 80, description: '展示名称' },
      value: { type: 'string', minLength: 1, maxLength: 2000, description: '素材内容或链接' },
    },
    required: ['value'],
  },
};

const tagsSchema = {
  type: 'array',
  description: '标签',
  maxItems: 20,
  items: { type: 'string', minLength: 1, maxLength: 32 },
};

const productPatchProperties = {
  name: { type: 'string', minLength: 1, maxLength: 80 },
  type: { type: 'string', enum: [...PRODUCT_TYPES] },
  version: { type: 'string', pattern: '^[0-9A-Za-z._+-]{1,24}$' },
  description: { type: 'string', maxLength: 4000 },
  pricing: pricingPatchSchema,
  assets: assetsSchema,
  tags: tagsSchema,
  status: { type: 'string', enum: [...PRODUCT_STATUSES] },
};

const candidatePatchProperties = {
  name: { type: 'string', minLength: 1, maxLength: 80 },
  url: { type: 'string', maxLength: 500 },
  kind: { type: 'string', enum: [...CHANNEL_KINDS] },
  audience: { type: 'string', maxLength: 200 },
  monetization: {
    type: 'array',
    maxItems: 10,
    items: { type: 'string', enum: [...PRICING_MODELS] },
  },
  score: { type: 'number', minimum: 0, maximum: 5 },
  note: { type: 'string', maxLength: 500 },
  status: { type: 'string', enum: [...CANDIDATE_STATUSES] },
};

/** 11 个 MCP 工具定义。 */
export const TOOL_DEFS = Object.freeze([
  {
    name: 'aiwb_workbench_state',
    description:
      '读取 AI 产品售卖工作台总览：产品/渠道/发布/营收/候选数量，以及渠道、产品、最近发布和 Dashboard 摘要。',
    inputSchema: {
      type: 'object',
      additionalProperties: false,
      properties: {},
      required: [],
    },
  },
  {
    name: 'aiwb_product_register',
    description: '注册一个待售卖产品（AI 应用、提示词包、MCP 服务等）。',
    inputSchema: {
      type: 'object',
      additionalProperties: false,
      properties: {
        name: { type: 'string', minLength: 1, maxLength: 80, description: '产品名称（必填）' },
        type: { type: 'string', enum: [...PRODUCT_TYPES], description: '产品类型' },
        version: { type: 'string', pattern: '^[0-9A-Za-z._+-]{1,24}$', description: '版本号，默认 1.0.0' },
        description: { type: 'string', maxLength: 4000, description: '产品描述' },
        pricing: pricingSchema,
        assets: assetsSchema,
        tags: tagsSchema,
      },
      required: ['name'],
    },
  },
  {
    name: 'aiwb_product_update',
    description: '更新产品字段（PATCH 语义，未提供的字段保持不变）。',
    inputSchema: {
      type: 'object',
      additionalProperties: false,
      properties: {
        productId: { type: 'string', minLength: 1, description: '产品 id（必填）' },
        patch: {
          type: 'object',
          additionalProperties: false,
          properties: productPatchProperties,
          required: [],
          description: '要更新的字段',
        },
      },
      required: ['productId', 'patch'],
    },
  },
  {
    name: 'aiwb_product_delete',
    description: '删除产品，并级联删除其发布记录与营收。必须传 confirm:true。',
    inputSchema: {
      type: 'object',
      additionalProperties: false,
      properties: {
        productId: { type: 'string', minLength: 1, description: '产品 id（必填）' },
        confirm: { type: 'boolean', description: '必须为 true 才执行删除' },
      },
      required: ['productId', 'confirm'],
    },
  },
  {
    name: 'aiwb_channel_list',
    description: '列出自动发现的渠道适配器及其覆盖配置、发布数、已发布数、营收。',
    inputSchema: {
      type: 'object',
      additionalProperties: false,
      properties: {},
      required: [],
    },
  },
  {
    name: 'aiwb_channel_publish',
    description: '把产品发布到指定渠道（模拟发布）。同一产品+渠道重复发布会返回冲突。',
    inputSchema: {
      type: 'object',
      additionalProperties: false,
      properties: {
        productId: { type: 'string', minLength: 1, description: '产品 id（必填）' },
        channelId: { type: 'string', minLength: 1, description: '渠道 id（必填）' },
        notes: { type: 'string', maxLength: 500, description: '发布备注' },
      },
      required: ['productId', 'channelId'],
    },
  },
  {
    name: 'aiwb_publish_status',
    description: '查询发布记录；可用 releaseId/productId/channelId 过滤，无筛选时返回最近 20 条。',
    inputSchema: {
      type: 'object',
      additionalProperties: false,
      properties: {
        releaseId: { type: 'string', description: '发布记录 id' },
        productId: { type: 'string', description: '产品 id' },
        channelId: { type: 'string', description: '渠道 id' },
      },
      required: [],
    },
  },
  {
    name: 'aiwb_revenue_summary',
    description: '按时间/渠道汇总营收：总额、按渠道、按定价模型、按产品。',
    inputSchema: {
      type: 'object',
      additionalProperties: false,
      properties: {
        from: { type: 'string', description: '起始时间（ISO 8601）' },
        to: { type: 'string', description: '结束时间（ISO 8601）' },
        channelId: { type: 'string', description: '渠道 id' },
      },
      required: [],
    },
  },
  {
    name: 'aiwb_channel_suggest',
    description: '基于产品类型、已覆盖渠道和候选池，给出确定性的渠道建议与缺口。',
    inputSchema: {
      type: 'object',
      additionalProperties: false,
      properties: {
        productId: { type: 'string', description: '产品 id（可选）' },
        limit: { type: 'integer', minimum: 1, maximum: 20, description: '返回条数，默认 6' },
      },
      required: [],
    },
  },
  {
    name: 'aiwb_channel_candidate_add',
    description: '新增候选渠道。',
    inputSchema: {
      type: 'object',
      additionalProperties: false,
      properties: {
        name: { type: 'string', minLength: 1, maxLength: 80, description: '候选渠道名称（必填）' },
        url: { type: 'string', maxLength: 500, description: '地址' },
        kind: { type: 'string', enum: [...CHANNEL_KINDS], description: '渠道类型' },
        audience: { type: 'string', maxLength: 200, description: '受众' },
        monetization: {
          type: 'array',
          maxItems: 10,
          items: { type: 'string', enum: [...PRICING_MODELS] },
          description: '支持的定价模型',
        },
        score: { type: 'number', minimum: 0, maximum: 5, description: '评分 0-5' },
        note: { type: 'string', maxLength: 500, description: '备注' },
      },
      required: ['name'],
    },
  },
  {
    name: 'aiwb_channel_candidate_update',
    description: '更新候选渠道字段（PATCH 语义）。',
    inputSchema: {
      type: 'object',
      additionalProperties: false,
      properties: {
        candidateId: { type: 'string', minLength: 1, description: '候选渠道 id（必填）' },
        patch: {
          type: 'object',
          additionalProperties: false,
          properties: candidatePatchProperties,
          required: [],
          description: '要更新的字段',
        },
      },
      required: ['candidateId', 'patch'],
    },
  },
]);

const TOOL_MAP = new Map(TOOL_DEFS.map((tool) => [tool.name, tool]));

/* ------------------------------------------------------------------ */
/* 参数校验（覆盖本文件使用的 JSON Schema 子集）                        */
/* ------------------------------------------------------------------ */

function validateAgainstSchema(schema, value, at = 'arguments') {
  const errors = [];
  if (!schema || typeof schema !== 'object') return errors;

  if (schema.type) {
    const typeOk =
      (schema.type === 'object' && isPlainObject(value)) ||
      (schema.type === 'array' && Array.isArray(value)) ||
      (schema.type === 'string' && typeof value === 'string') ||
      (schema.type === 'number' && typeof value === 'number' && Number.isFinite(value)) ||
      (schema.type === 'integer' && Number.isInteger(value)) ||
      (schema.type === 'boolean' && typeof value === 'boolean');
    if (!typeOk) {
      errors.push(`${at} 类型必须是 ${schema.type}`);
      return errors;
    }
  }

  if (schema.enum && !schema.enum.includes(value)) {
    errors.push(`${at} 必须是 ${schema.enum.join('/')} 之一`);
  }
  if (schema.type === 'string') {
    if (typeof schema.minLength === 'number' && value.length < schema.minLength) {
      errors.push(`${at} 长度不能少于 ${schema.minLength}`);
    }
    if (typeof schema.maxLength === 'number' && value.length > schema.maxLength) {
      errors.push(`${at} 长度不能超过 ${schema.maxLength}`);
    }
    if (typeof schema.pattern === 'string' && !new RegExp(schema.pattern).test(value)) {
      errors.push(`${at} 格式不匹配 ${schema.pattern}`);
    }
  }
  if (schema.type === 'number' || schema.type === 'integer') {
    if (typeof schema.minimum === 'number' && value < schema.minimum) {
      errors.push(`${at} 不能小于 ${schema.minimum}`);
    }
    if (typeof schema.maximum === 'number' && value > schema.maximum) {
      errors.push(`${at} 不能大于 ${schema.maximum}`);
    }
  }
  if (schema.type === 'array') {
    if (typeof schema.maxItems === 'number' && value.length > schema.maxItems) {
      errors.push(`${at} 最多 ${schema.maxItems} 项`);
    }
    if (schema.items) {
      value.forEach((item, index) => {
        errors.push(...validateAgainstSchema(schema.items, item, `${at}[${index}]`));
      });
    }
  }
  if (schema.type === 'object') {
    for (const key of schema.required || []) {
      if (value[key] === undefined) errors.push(`${at}.${key} 必填`);
    }
    if (schema.additionalProperties === false) {
      const allowed = new Set(Object.keys(schema.properties || {}));
      for (const key of Object.keys(value)) {
        if (!allowed.has(key)) errors.push(`${at}.${key} 不是允许的参数`);
      }
    }
    for (const [key, propertySchema] of Object.entries(schema.properties || {})) {
      if (value[key] !== undefined) {
        errors.push(...validateAgainstSchema(propertySchema, value[key], `${at}.${key}`));
      }
    }
  }
  return errors;
}

/* ------------------------------------------------------------------ */
/* 工具实现                                                            */
/* ------------------------------------------------------------------ */

function pickDefined(args, keys) {
  const out = {};
  for (const key of keys) {
    if (args[key] !== undefined) out[key] = args[key];
  }
  return out;
}

async function toolWorkbenchState(_args, store) {
  const state = await getState(store);
  return {
    counts: {
      products: state.products.length,
      channels: state.channels.length,
      releases: state.releases.length,
      published: state.releases.filter((release) => release.status === 'published').length,
      pending: state.releases.filter((release) => release.status === 'pending_review').length,
      failed: state.releases.filter((release) => release.status === 'failed').length,
      revenueRows: state.revenue.length,
      revenueTotal: state.dashboard.totals.revenue,
      candidates: state.candidates.length,
    },
    currency: state.meta.currency,
    products: state.products.map((product) => ({
      id: product.id,
      name: product.name,
      type: product.type,
      status: product.status,
      version: product.version,
      releaseCount: product.releaseCount,
      publishedCount: product.publishedCount,
      revenue: product.revenue,
    })),
    channels: state.channels.map((channel) => ({
      id: channel.id,
      name: channel.name,
      kind: channel.kind,
      enabled: channel.enabled,
      releaseCount: channel.releaseCount,
      publishedCount: channel.publishedCount,
      revenue: channel.revenue,
    })),
    releases: state.releases.slice(0, 5).map((release) => ({
      id: release.id,
      productId: release.productId,
      productName: release.productName,
      channelId: release.channelId,
      channelName: release.channelName,
      status: release.status,
      publishedAt: release.publishedAt,
    })),
    dashboard: state.dashboard.totals,
    suggestions: state.suggestions.items.slice(0, 3),
    dataDir: store.dataDir || null,
  };
}

async function toolProductRegister(args, store) {
  const input = pickDefined(args, ['name', 'type', 'version', 'description', 'pricing', 'assets', 'tags']);
  return createProduct(store, input, 'agent');
}

async function toolProductUpdate(args, store) {
  return updateProduct(store, args.productId, args.patch, 'agent');
}

async function toolProductDelete(args, store) {
  if (args.confirm !== true) {
    throw new ApiError('VALIDATION', '删除产品需要显式传 confirm: true');
  }
  return deleteProduct(store, args.productId, 'agent');
}

async function toolChannelList(_args, store) {
  const items = await listChannels(store);
  return { items, total: items.length };
}

async function toolChannelPublish(args, store) {
  return publishProduct(
    store,
    args.productId,
    { channelId: args.channelId, notes: args.notes },
    'agent',
  );
}

async function toolPublishStatus(args, store) {
  const filters = pickDefined(args, ['releaseId', 'productId', 'channelId']);
  if (filters.releaseId) {
    const doc = await listReleases(store, { limit: 500 });
    const release = doc.items.find((item) => item.id === filters.releaseId);
    return { items: release ? [release] : [], total: release ? 1 : 0 };
  }
  const query = {
    productId: filters.productId,
    channelId: filters.channelId,
    limit: 20,
  };
  return listReleases(store, query);
}

async function toolRevenueSummary(args, store) {
  return getRevenueSummary(store, pickDefined(args, ['from', 'to', 'channelId']));
}

async function toolChannelSuggest(args, store) {
  return suggestChannels(store, pickDefined(args, ['productId', 'limit']));
}

async function toolCandidateAdd(args, store) {
  const input = pickDefined(args, [
    'name',
    'url',
    'kind',
    'audience',
    'monetization',
    'score',
    'note',
  ]);
  return createCandidate(store, input, 'agent');
}

async function toolCandidateUpdate(args, store) {
  return updateCandidate(store, args.candidateId, args.patch, 'agent');
}

const TOOL_HANDLERS = new Map([
  ['aiwb_workbench_state', toolWorkbenchState],
  ['aiwb_product_register', toolProductRegister],
  ['aiwb_product_update', toolProductUpdate],
  ['aiwb_product_delete', toolProductDelete],
  ['aiwb_channel_list', toolChannelList],
  ['aiwb_channel_publish', toolChannelPublish],
  ['aiwb_publish_status', toolPublishStatus],
  ['aiwb_revenue_summary', toolRevenueSummary],
  ['aiwb_channel_suggest', toolChannelSuggest],
  ['aiwb_channel_candidate_add', toolCandidateAdd],
  ['aiwb_channel_candidate_update', toolCandidateUpdate],
]);

function toolResult(value) {
  return {
    content: [{ type: 'text', text: JSON.stringify(value === undefined ? null : value, null, 2) }],
  };
}

function toolError(code, message) {
  return {
    content: [{ type: 'text', text: JSON.stringify({ ok: false, code, error: message }, null, 2) }],
    isError: true,
  };
}

/* ------------------------------------------------------------------ */
/* JSON-RPC                                                            */
/* ------------------------------------------------------------------ */

function rpcResult(id, result) {
  return { jsonrpc: '2.0', id, result };
}

function rpcError(id, code, message, data = undefined) {
  return {
    jsonrpc: '2.0',
    id: id === undefined ? null : id,
    error: { code, message, ...(data === undefined ? {} : { data }) },
  };
}

/**
 * 创建 MCP 服务器实例（不自动挂 stdin，便于测试注入 store）。
 * @param {{store?: object, dataDir?: string, ctx?: object, input?: NodeJS.ReadableStream, output?: NodeJS.WritableStream, error?: NodeJS.WritableStream, env?: object, debug?: boolean}} [options]
 */
export function createMcpServer(options = {}) {
  const store = options.store || getStore(options.ctx, options.dataDir ? { dataDir: options.dataDir } : {});
  const input = options.input === undefined ? process.stdin : options.input;
  const output = options.output === undefined ? process.stdout : options.output;
  const errorOutput = options.error === undefined ? process.stderr : options.error;
  const env = options.env || process.env;
  const debug = options.debug === undefined ? env.AIWB_MCP_DEBUG === '1' : options.debug;
  const state = {
    initialized: false,
    protocolVersion: LATEST_PROTOCOL_VERSION,
    closed: false,
  };
  let lineReader = null;

  function log(message) {
    if (debug) errorOutput.write(`[aiwb-mcp] ${message}\n`);
  }

  async function handle(message) {
    try {
      if (!isPlainObject(message)) return rpcError(null, -32600, '无效请求：必须是 JSON 对象');
      const hasId = Object.prototype.hasOwnProperty.call(message, 'id');
      const id = hasId ? message.id : null;
      const method = message.method;
      if (typeof method !== 'string' || !method) {
        return hasId ? rpcError(id, -32600, '无效请求：缺少 method') : null;
      }
      const params = isPlainObject(message.params) ? message.params : {};

      switch (method) {
        case 'initialize': {
          const requested = typeof params.protocolVersion === 'string' ? params.protocolVersion : '';
          const negotiated = SUPPORTED_PROTOCOL_VERSIONS.includes(requested)
            ? requested
            : LATEST_PROTOCOL_VERSION;
          state.protocolVersion = negotiated;
          state.initialized = true;
          log(`initialize（协议 ${negotiated}）`);
          return rpcResult(id, {
            protocolVersion: negotiated,
            capabilities: { tools: { listChanged: false } },
            serverInfo: SERVER_INFO,
            instructions:
              'AI 产品售卖工作台：注册产品、发布到多渠道、查看发布状态、汇总营收并发现新渠道。',
          });
        }

        case 'notifications/initialized': {
          state.initialized = true;
          return null;
        }

        case 'ping':
          return rpcResult(id, {});

        case 'tools/list':
          return rpcResult(id, { tools: TOOL_DEFS });

        case 'tools/call': {
          if (!hasId) return null;
          if (typeof params.name !== 'string' || !params.name) {
            return rpcError(id, -32602, 'tools/call 缺少 name');
          }
          const tool = TOOL_MAP.get(params.name);
          if (!tool) return rpcError(id, -32602, `未知工具：${params.name}`);
          const handler = TOOL_HANDLERS.get(params.name);
          if (!handler) return rpcError(id, -32602, `工具未实现：${params.name}`);
          const args = params.arguments === undefined ? {} : params.arguments;
          const errors = validateAgainstSchema(tool.inputSchema, args);
          if (errors.length > 0) {
            return rpcResult(id, toolError('VALIDATION', `参数校验失败：${errors.join('；')}`));
          }
          try {
            const result = await handler(args, store);
            return rpcResult(id, toolResult(result));
          } catch (error) {
            if (error instanceof ApiError) return rpcResult(id, toolError(error.code, error.message));
            const messageText = error instanceof Error ? error.message : String(error);
            log(`工具 ${params.name} 执行失败：${messageText}`);
            return rpcResult(id, toolError('INTERNAL', messageText));
          }
        }

        default:
          return hasId ? rpcError(id, -32601, `未知方法：${method}`) : null;
      }
    } catch (error) {
      const messageText = error instanceof Error ? error.message : String(error);
      log(`处理请求失败：${messageText}`);
      return rpcError(message && message.id !== undefined ? message.id : null, -32603, messageText);
    }
  }

  async function handleLine(line) {
    if (typeof line !== 'string') return rpcError(null, -32700, 'JSON 解析失败：输入不是字符串');
    const trimmed = line.trim();
    if (!trimmed) return null;
    let parsed;
    try {
      parsed = JSON.parse(trimmed);
    } catch (error) {
      log(`JSON 解析失败：${error.message}`);
      return rpcError(null, -32700, 'JSON 解析失败');
    }
    return handle(parsed);
  }

  function start() {
    if (lineReader || !input) return;
    state.closed = false;
    lineReader = readline.createInterface({ input, crlfDelay: Infinity });
    // 串行处理每一行：MCP 客户端可能一次性写入多行，响应必须按请求顺序输出，
    // 且后续请求（如 publish_status）要能看到前面请求的写入结果。
    // 通知（返回 null）不写 stdout，但同样占用队列，保证顺序。
    let requestChain = Promise.resolve();
    lineReader.on('line', (line) => {
      requestChain = requestChain
        .then(async () => {
          const response = await handleLine(line);
          if (response && output && typeof output.write === 'function') {
            output.write(`${JSON.stringify(response)}\n`);
          }
        })
        .catch((error) => {
          const messageText = error instanceof Error ? error.message : String(error);
          log(`处理/写入失败：${messageText}`);
        });
    });
    lineReader.on('close', () => {
      state.closed = true;
      log('stdin 已关闭');
    });
    log(`stdio 服务器已启动，数据目录 ${store.dataDir || '(memory)'}`);
  }

  function stop() {
    if (lineReader) {
      lineReader.close();
      lineReader = null;
    }
    state.closed = true;
  }

  return {
    store,
    state,
    tools: TOOL_DEFS,
    serverInfo: SERVER_INFO,
    handle,
    handleLine,
    start,
    stop,
    get protocolVersion() {
      return state.protocolVersion;
    },
  };
}

/* ------------------------------------------------------------------ */
/* CLI                                                                 */
/* ------------------------------------------------------------------ */

function printHelp(stream = process.stdout) {
  stream.write(
    [
      'AI 产品售卖工作台 MCP 服务器',
      '',
      '用法：',
      '  node bin/ai-product-workbench-mcp.mjs           启动 NDJSON JSON-RPC stdio 服务器',
      '  node bin/ai-product-workbench-mcp.mjs --selftest 输出工具数量与数据目录',
      '  node bin/ai-product-workbench-mcp.mjs --check    输出配置状态（不含密钥）',
      '  node bin/ai-product-workbench-mcp.mjs --help     显示帮助',
      '',
      '环境变量：',
      '  AIWB_DATA_DIR      数据目录（默认 ~/.dsh/ai-product-workbench）',
      '  AIWB_ADAPTER_DIR   外部适配器目录（*.adapter.mjs）',
      '  AIWB_CURRENCY      展示币种（默认 CNY）',
      '  AIWB_MCP_DEBUG=1   在 stderr 输出调试日志',
      '',
      `协议版本：${SUPPORTED_PROTOCOL_VERSIONS.join(', ')}`,
      `工具数量：${TOOL_DEFS.length}`,
      '',
    ].join('\n'),
  );
}

function printCheck() {
  const dataDir = resolveDataDir(null, {});
  const dataFile = path.join(dataDir, 'data.json');
  const status = {
    name: SERVER_INFO.name,
    version: SERVER_INFO.version,
    dataDir,
    dataFile,
    dataFileExists: fs.existsSync(dataFile),
    adapterDir: process.env.AIWB_ADAPTER_DIR || null,
    builtinAdapterDir: BUILTIN_ADAPTER_DIR,
    currency: process.env.AIWB_CURRENCY || 'CNY',
    node: process.version,
    supportedProtocols: [...SUPPORTED_PROTOCOL_VERSIONS],
    toolCount: TOOL_DEFS.length,
  };
  process.stdout.write(`${JSON.stringify(status, null, 2)}\n`);
}

async function printSelftest() {
  try {
    const adapters = await loadAdapters();
    const dataDir = resolveDataDir(null, {});
    const result = {
      ok: true,
      name: SERVER_INFO.name,
      version: SERVER_INFO.version,
      toolCount: TOOL_DEFS.length,
      tools: TOOL_DEFS.map((tool) => tool.name),
      adapterCount: adapters.size,
      adapters: [...adapters.keys()],
      dataDir,
      protocolVersion: LATEST_PROTOCOL_VERSION,
    };
    process.stdout.write(`${JSON.stringify(result, null, 2)}\n`);
  } catch (error) {
    process.stderr.write(
      `${JSON.stringify(
        { ok: false, error: error instanceof Error ? error.message : String(error) },
        null,
        2,
      )}\n`,
    );
    process.exitCode = 1;
  }
}

async function runStdioServer() {
  const server = createMcpServer();
  server.start();
  const shutdown = () => {
    server.stop();
  };
  process.on('SIGINT', shutdown);
  process.on('SIGTERM', shutdown);
}

async function main() {
  const args = process.argv.slice(2);
  if (args.includes('--help') || args.includes('-h')) {
    printHelp(process.stdout);
    return;
  }
  if (args.includes('--check')) {
    printCheck();
    return;
  }
  if (args.includes('--selftest')) {
    await printSelftest();
    return;
  }
  if (args.length > 0) {
    process.stderr.write(`未知参数：${args.join(' ')}\n`);
    printHelp(process.stderr);
    process.exitCode = 2;
    return;
  }
  await runStdioServer();
}

const invokedDirectly =
  typeof process.argv[1] === 'string' &&
  pathToFileURL(path.resolve(process.argv[1])).href === import.meta.url;

if (invokedDirectly) {
  main().catch((error) => {
    process.stderr.write(
      `[aiwb-mcp] 启动失败：${error instanceof Error ? error.stack || error.message : String(error)}\n`,
    );
    process.exitCode = 1;
  });
}
