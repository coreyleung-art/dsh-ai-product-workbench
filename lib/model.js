/**
 * AI 产品售卖工作台 — 领域模型层。
 *
 * 职责：枚举、中文展示名、ApiError、输入校验、document 规范化、只读统计字段。
 * 纯 ESM，无第三方依赖。所有校验失败统一抛 ApiError('VALIDATION', ...)。
 */

export const PRODUCT_TYPES = Object.freeze([
  'ai_app',
  'skill',
  'mcp_server',
  'prompt_pack',
  'template',
  'dataset',
  'other',
]);

export const PRICING_MODELS = Object.freeze([
  'one_time',
  'subscription',
  'usage',
  'freemium',
  'free',
]);

export const PRODUCT_STATUSES = Object.freeze(['draft', 'ready', 'listed', 'paused', 'archived']);

export const RELEASE_STATUSES = Object.freeze([
  'queued',
  'published',
  'pending_review',
  'failed',
  'unlisted',
]);

export const CANDIDATE_STATUSES = Object.freeze(['new', 'researching', 'accepted', 'rejected']);

export const CURRENCIES = Object.freeze(['CNY', 'USD']);

export const OPERATORS = Object.freeze(['human', 'agent']);

/** 渠道类型（适配器 kind 与候选渠道 kind 共用）。 */
export const CHANNEL_KINDS = Object.freeze([
  'marketplace',
  'community',
  'direct',
  'subscription',
  'api',
]);

/** 产品素材类型。 */
export const ASSET_KINDS = Object.freeze(['url', 'file', 'text']);

/** 营收来源。 */
export const REVENUE_SOURCES = Object.freeze(['seed', 'mock_sync', 'manual']);

/** ApiError 允许的错误码。 */
export const API_ERROR_CODES = Object.freeze(['VALIDATION', 'NOT_FOUND', 'CONFLICT', 'INTERNAL']);

const LABELS_SOURCE = {
  productType: {
    ai_app: 'AI 应用',
    skill: '技能',
    mcp_server: 'MCP 服务',
    prompt_pack: '提示词包',
    template: '模板',
    dataset: '数据集',
    other: '其他',
  },
  pricingModel: {
    one_time: '一次性买断',
    subscription: '订阅制',
    usage: '按量计费',
    freemium: '免费增值',
    free: '免费',
  },
  productStatus: {
    draft: '草稿',
    ready: '待发布',
    listed: '已上架',
    paused: '已暂停',
    archived: '已归档',
  },
  releaseStatus: {
    queued: '排队中',
    published: '已发布',
    pending_review: '待审核',
    failed: '发布失败',
    unlisted: '已下架',
  },
  candidateStatus: {
    new: '新候选',
    researching: '调研中',
    accepted: '已采纳',
    rejected: '已拒绝',
  },
  channelKind: {
    marketplace: '交易市场',
    community: '社区',
    direct: '自营直售',
    subscription: '订阅平台',
    api: 'API 渠道',
  },
  assetKind: {
    url: '链接',
    file: '文件',
    text: '文本',
  },
  operator: {
    human: '人工',
    agent: '智能体',
  },
  currency: {
    CNY: '人民币',
    USD: '美元',
  },
};

/** 中文展示名。按类别分组，例如 LABELS.productType.prompt_pack === '提示词包'。 */
export const LABELS = deepFreeze(LABELS_SOURCE);

function deepFreeze(value) {
  if (value && typeof value === 'object' && !Object.isFrozen(value)) {
    Object.freeze(value);
    for (const child of Object.values(value)) deepFreeze(child);
  }
  return value;
}

/**
 * 业务错误：HTTP / MCP / Host 工具统一由此映射。
 * code ∈ VALIDATION | NOT_FOUND | CONFLICT | INTERNAL。
 */
export class ApiError extends Error {
  constructor(code, message, details = undefined) {
    super(typeof message === 'string' && message.trim() ? message : '未知错误');
    this.name = 'ApiError';
    this.code = API_ERROR_CODES.includes(code) ? code : 'INTERNAL';
    if (details !== undefined) this.details = details;
    if (Error.captureStackTrace) Error.captureStackTrace(this, ApiError);
  }

  toJSON() {
    return {
      ok: false,
      code: this.code,
      error: this.message,
      ...(this.details === undefined ? {} : { details: this.details }),
    };
  }
}

/* ------------------------------------------------------------------ */
/* 基础工具                                                            */
/* ------------------------------------------------------------------ */

/** 当前时间 ISO 字符串。 */
export function nowIso() {
  return new Date().toISOString();
}

/** 是否为普通对象（排除 null / 数组）。 */
export function isPlainObject(value) {
  return value !== null && typeof value === 'object' && !Array.isArray(value);
}

/** 按 Unicode 码点计算字符长度。 */
function charLength(value) {
  return Array.from(value).length;
}

function fail(message) {
  throw new ApiError('VALIDATION', message);
}

/**
 * 校验并规范化字符串字段。
 * 未提供且 required=false 时返回 ''。
 */
function text(value, field, { min = 0, max = Number.MAX_SAFE_INTEGER, required = false } = {}) {
  if (value === undefined || value === null) {
    if (required) fail(`${field} 不能为空`);
    return '';
  }
  if (typeof value !== 'string') fail(`${field} 必须是字符串`);
  const trimmed = value.trim();
  const length = charLength(trimmed);
  if (length < min) fail(`${field} 长度不能少于 ${min} 个字符`);
  if (length > max) fail(`${field} 长度不能超过 ${max} 个字符`);
  return trimmed;
}

function enumValue(value, allowed, field) {
  if (typeof value !== 'string' || !allowed.includes(value)) {
    fail(`${field} 必须是 ${allowed.join('/')} 之一`);
  }
  return value;
}

const VERSION_RE = /^[0-9A-Za-z._+-]{1,24}$/;
const ID_RE = /^[a-z][a-z0-9-]{1,31}$/;
const MAX_AMOUNT = 1_000_000_000;

/** 适配器 id 格式校验（加载器与服务共用）。 */
export function isValidAdapterId(id) {
  return typeof id === 'string' && ID_RE.test(id);
}

/** 版本号规范化：默认 1.0.0，只允许 [0-9A-Za-z._+-]，最长 24。 */
export function normalizeVersion(value) {
  if (value === undefined || value === null || value === '') return '1.0.0';
  if (typeof value !== 'string') fail('version 必须是字符串');
  const version = value.trim();
  if (!VERSION_RE.test(version)) {
    fail('version 只能包含字母、数字、点、下划线、加号和减号，且长度为 1-24');
  }
  return version;
}

/** 金额保留两位小数（仅用于聚合展示，不改变存储值）。 */
export function roundMoney(value) {
  return Math.round((Number(value) + Number.EPSILON) * 100) / 100;
}

/* ------------------------------------------------------------------ */
/* 输入校验                                                            */
/* ------------------------------------------------------------------ */

/**
 * 规范化定价对象。
 * @param {unknown} value
 * @param {{defaultCurrency?: string, base?: object|null}} [options] base 用于 PATCH 合并。
 */
export function normalizePricing(value, options = {}) {
  const { defaultCurrency = 'CNY', base = null } = options;
  let src = value === undefined ? {} : value;
  if (!isPlainObject(src)) fail('pricing 必须是对象');
  if (base !== null && base !== undefined) {
    if (!isPlainObject(base)) fail('pricing 基础值无效');
    src = { ...base, ...src };
  }

  const model = src.model === undefined ? 'one_time' : enumValue(src.model, PRICING_MODELS, 'pricing.model');
  const amount = src.amount === undefined ? 0 : src.amount;
  if (typeof amount !== 'number' || !Number.isFinite(amount)) fail('pricing.amount 必须是数字');
  if (amount < 0) fail('pricing.amount 不能小于 0');
  if (amount > MAX_AMOUNT) fail('pricing.amount 超出允许范围');

  const currency =
    src.currency === undefined ? defaultCurrency : enumValue(src.currency, CURRENCIES, 'pricing.currency');
  if (!CURRENCIES.includes(currency)) fail(`pricing.currency 必须是 ${CURRENCIES.join('/')} 之一`);

  let interval = src.interval === undefined ? null : src.interval;
  if (model === 'subscription') {
    if (interval !== 'month' && interval !== 'year') {
      fail('订阅制定价必须设置 interval 为 month 或 year');
    }
  } else {
    if (interval !== null) fail('仅订阅制定价可以设置 interval');
    interval = null;
  }
  if (model === 'free' && amount !== 0) fail('免费产品的 pricing.amount 必须为 0');

  return { model, amount, currency, interval };
}

/** 规范化 assets 数组。 */
export function normalizeAssets(value) {
  if (value === undefined || value === null) return [];
  if (!Array.isArray(value)) fail('assets 必须是数组');
  if (value.length > 50) fail('assets 最多 50 项');
  return value.map((item, index) => {
    if (!isPlainObject(item)) fail(`assets[${index}] 必须是对象`);
    const kind = item.kind === undefined ? 'url' : enumValue(item.kind, ASSET_KINDS, `assets[${index}].kind`);
    const label = text(item.label, `assets[${index}].label`, { max: 80 });
    const assetValue = text(item.value, `assets[${index}].value`, { min: 1, max: 2000, required: true });
    if (kind === 'url') {
      let parsed;
      try {
        parsed = new URL(assetValue);
      } catch {
        fail(`assets[${index}].value 必须是合法 URL`);
      }
      if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
        fail(`assets[${index}].value 只支持 http/https URL`);
      }
    }
    return { kind, label, value: assetValue };
  });
}

/** 规范化 tags 数组（去重、保序）。 */
export function normalizeTags(value) {
  if (value === undefined || value === null) return [];
  if (!Array.isArray(value)) fail('tags 必须是数组');
  if (value.length > 20) fail('tags 最多 20 个');
  const out = [];
  for (const item of value) {
    const tag = text(item, 'tags[]', { min: 1, max: 32, required: true });
    if (!out.includes(tag)) out.push(tag);
  }
  return out;
}

/**
 * 产品输入校验。
 * @param {object} input
 * @param {{partial?: boolean, base?: object|null, defaultCurrency?: string}} [options]
 */
export function normalizeProductInput(input, options = {}) {
  const { partial = false, base = null, defaultCurrency = 'CNY' } = options;
  if (!isPlainObject(input)) fail('产品数据必须是对象');
  const has = (key) => Object.prototype.hasOwnProperty.call(input, key) && input[key] !== undefined;

  if (!partial) {
    return {
      name: text(input.name, 'name', { min: 1, max: 80, required: true }),
      type: input.type === undefined ? 'other' : enumValue(input.type, PRODUCT_TYPES, 'type'),
      version: normalizeVersion(input.version),
      description: text(input.description, 'description', { max: 4000 }),
      pricing: normalizePricing(input.pricing, { defaultCurrency }),
      assets: normalizeAssets(input.assets),
      tags: normalizeTags(input.tags),
      status:
        input.status === undefined ? 'draft' : enumValue(input.status, PRODUCT_STATUSES, 'status'),
    };
  }

  const out = {};
  if (has('name')) out.name = text(input.name, 'name', { min: 1, max: 80, required: true });
  if (has('type')) out.type = enumValue(input.type, PRODUCT_TYPES, 'type');
  if (has('version')) out.version = normalizeVersion(input.version);
  if (has('description')) out.description = text(input.description, 'description', { max: 4000 });
  if (has('pricing')) {
    out.pricing = normalizePricing(input.pricing, {
      defaultCurrency,
      base: isPlainObject(base?.pricing) ? base.pricing : null,
    });
  }
  if (has('assets')) out.assets = normalizeAssets(input.assets);
  if (has('tags')) out.tags = normalizeTags(input.tags);
  if (has('status')) out.status = enumValue(input.status, PRODUCT_STATUSES, 'status');
  if (Object.keys(out).length === 0) fail('没有可更新的字段');
  return out;
}

function normalizeUrl(value, field) {
  if (value === undefined || value === null || value === '') return '';
  const raw = text(value, field, { min: 1, max: 500, required: true });
  let parsed;
  try {
    parsed = new URL(raw);
  } catch {
    fail(`${field} 必须是合法 URL`);
  }
  if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
    fail(`${field} 只支持 http/https URL`);
  }
  return raw;
}

/** 渠道候选输入校验。 */
export function normalizeCandidateInput(input, options = {}) {
  const { partial = false } = options;
  if (!isPlainObject(input)) fail('渠道候选必须是对象');
  const has = (key) => Object.prototype.hasOwnProperty.call(input, key) && input[key] !== undefined;

  if (!partial) {
    return {
      name: text(input.name, 'name', { min: 1, max: 80, required: true }),
      url: normalizeUrl(input.url, 'url'),
      kind: input.kind === undefined ? 'community' : enumValue(input.kind, CHANNEL_KINDS, 'kind'),
      audience: text(input.audience, 'audience', { max: 200 }),
      monetization: normalizeModelList(input.monetization),
      score: normalizeScore(input.score),
      note: text(input.note, 'note', { max: 500 }),
      status:
        input.status === undefined ? 'new' : enumValue(input.status, CANDIDATE_STATUSES, 'status'),
    };
  }

  const out = {};
  if (has('name')) out.name = text(input.name, 'name', { min: 1, max: 80, required: true });
  if (has('url')) out.url = normalizeUrl(input.url, 'url');
  if (has('kind')) out.kind = enumValue(input.kind, CHANNEL_KINDS, 'kind');
  if (has('audience')) out.audience = text(input.audience, 'audience', { max: 200 });
  if (has('monetization')) out.monetization = normalizeModelList(input.monetization);
  if (has('score')) out.score = normalizeScore(input.score);
  if (has('note')) out.note = text(input.note, 'note', { max: 500 });
  if (has('status')) out.status = enumValue(input.status, CANDIDATE_STATUSES, 'status');
  if (Object.keys(out).length === 0) fail('没有可更新的字段');
  return out;
}

function normalizeModelList(value) {
  if (value === undefined || value === null) return [];
  if (!Array.isArray(value)) fail('monetization 必须是数组');
  if (value.length > 10) fail('monetization 最多 10 项');
  const out = [];
  for (const item of value) {
    const model = enumValue(item, PRICING_MODELS, 'monetization[]');
    if (!out.includes(model)) out.push(model);
  }
  return out;
}

function normalizeScore(value) {
  if (value === undefined || value === null) return 3;
  if (typeof value !== 'number' || !Number.isFinite(value)) fail('score 必须是数字');
  if (value < 0 || value > 5) fail('score 必须在 0-5 之间');
  return value;
}

function normalizeIsoDate(value, field, fallback) {
  if (value === undefined || value === null || value === '') return fallback;
  if (typeof value !== 'string') fail(`${field} 必须是 ISO 时间字符串`);
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) fail(`${field} 不是合法时间`);
  return date.toISOString();
}

/** 营收输入校验（service 会补充 release 派生的关联字段）。 */
export function normalizeRevenueInput(input, options = {}) {
  const { defaultCurrency = 'CNY' } = options;
  if (!isPlainObject(input)) fail('营收数据必须是对象');

  const amount = input.amount;
  if (typeof amount !== 'number' || !Number.isFinite(amount)) fail('amount 必须是数字');
  if (amount < 0) fail('amount 不能小于 0');
  if (amount > MAX_AMOUNT) fail('amount 超出允许范围');

  const currency =
    input.currency === undefined ? defaultCurrency : enumValue(input.currency, CURRENCIES, 'currency');
  const model =
    input.model === undefined ? 'one_time' : enumValue(input.model, PRICING_MODELS, 'model');
  const occurredAt = normalizeIsoDate(input.occurredAt, 'occurredAt', nowIso());
  const source = REVENUE_SOURCES.includes(input.source) ? input.source : 'manual';
  const note = text(input.note, 'note', { max: 500 });
  const releaseId = text(input.releaseId, 'releaseId', { max: 64 }) || null;
  const productId = text(input.productId, 'productId', { max: 64 }) || null;
  const channelId = text(input.channelId, 'channelId', { max: 64 }) || null;
  if (!releaseId && !productId && !channelId) {
    fail('releaseId、productId、channelId 至少提供一个');
  }

  return { amount, currency, model, occurredAt, source, note, releaseId, productId, channelId };
}

/* ------------------------------------------------------------------ */
/* 文档结构                                                            */
/* ------------------------------------------------------------------ */

/** 空 document。 */
export function emptyDocument(now = nowIso()) {
  return {
    schemaVersion: 1,
    updatedAt: now,
    settings: { currency: 'CNY', demo: true, seedVersion: 1 },
    seq: { product: 0, release: 0, revenue: 0, candidate: 0 },
    products: [],
    channels: [],
    releases: [],
    revenue: [],
    candidates: [],
    activity: [],
  };
}

const SEQ_META = {
  product: { prefix: 'prd', key: 'products' },
  release: { prefix: 'rel', key: 'releases' },
  revenue: { prefix: 'rev', key: 'revenue' },
  candidate: { prefix: 'cand', key: 'candidates' },
};

/**
 * 规范化 document：补齐顶层结构、修复 seq、过滤非法数组项、裁剪 activity。
 * @param {unknown} document
 * @param {{now?: string}} [options]
 */
export function normalizeDocument(document, options = {}) {
  if (!isPlainObject(document)) throw new ApiError('INTERNAL', '数据文件格式无效：顶层必须是对象');
  const now = typeof options.now === 'string' ? options.now : nowIso();
  const doc = emptyDocument(now);

  if (Number.isInteger(document.schemaVersion) && document.schemaVersion > 0) {
    doc.schemaVersion = document.schemaVersion;
  }
  if (isPlainObject(document.settings)) {
    const settings = document.settings;
    if (CURRENCIES.includes(settings.currency)) doc.settings.currency = settings.currency;
    if (typeof settings.demo === 'boolean') doc.settings.demo = settings.demo;
    if (Number.isInteger(settings.seedVersion)) doc.settings.seedVersion = settings.seedVersion;
  }
  if (typeof document.updatedAt === 'string' && !Number.isNaN(new Date(document.updatedAt).getTime())) {
    doc.updatedAt = new Date(document.updatedAt).toISOString();
  }

  for (const key of ['products', 'channels', 'releases', 'revenue', 'candidates', 'activity']) {
    if (Array.isArray(document[key])) doc[key] = document[key].filter(isPlainObject);
  }
  if (doc.activity.length > 200) doc.activity = doc.activity.slice(-200);

  const seq = isPlainObject(document.seq) ? document.seq : {};
  for (const [kind, meta] of Object.entries(SEQ_META)) {
    const prefix = `${meta.prefix}_`;
    let max = 0;
    for (const item of doc[meta.key]) {
      if (typeof item.id === 'string' && item.id.startsWith(prefix)) {
        const suffix = item.id.slice(prefix.length);
        if (/^\d+$/.test(suffix)) max = Math.max(max, Number(suffix));
      }
    }
    const provided = Number.isInteger(seq[kind]) && seq[kind] >= 0 ? seq[kind] : 0;
    doc.seq[kind] = Math.max(provided, max);
  }

  return doc;
}

/** 生成下一个业务 id 并推进 seq，例如 prd_4。 */
export function nextId(document, kind) {
  const meta = SEQ_META[kind];
  if (!meta) throw new TypeError(`未知 id 类型：${kind}`);
  if (!isPlainObject(document.seq)) document.seq = { product: 0, release: 0, revenue: 0, candidate: 0 };
  const current = Number.isInteger(document.seq[kind]) ? document.seq[kind] : 0;
  document.seq[kind] = current + 1;
  return `${meta.prefix}_${document.seq[kind]}`;
}

/** 生成 activity id（activity 不进入 seq）。 */
export function nextActivityId() {
  return `act_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 8)}`;
}

/* ------------------------------------------------------------------ */
/* 只读视图                                                            */
/* ------------------------------------------------------------------ */

/**
 * 给产品追加只读统计字段与 labels。
 * @param {object} product
 * @param {{releases?: object[], revenue?: object[]}} [context]
 */
export function withProductStats(product, context = {}) {
  const releases = Array.isArray(context.releases) ? context.releases : [];
  const revenueRows = Array.isArray(context.revenue) ? context.revenue : [];
  const productReleases = releases.filter((release) => release.productId === product.id);
  const published = productReleases.filter((release) => release.status === 'published');
  const totalRevenue = revenueRows
    .filter((row) => row.productId === product.id)
    .reduce((sum, row) => sum + (typeof row.amount === 'number' ? row.amount : 0), 0);
  const lastPublishedAt = published.reduce((latest, release) => {
    const at = release.publishedAt || release.updatedAt || release.createdAt || null;
    if (!at) return latest;
    if (!latest) return at;
    return new Date(at).getTime() > new Date(latest).getTime() ? at : latest;
  }, null);

  return {
    ...product,
    labels: {
      type: LABELS.productType[product.type] || product.type,
      status: LABELS.productStatus[product.status] || product.status,
      pricingModel: LABELS.pricingModel[product.pricing?.model] || product.pricing?.model || '',
      currency: LABELS.currency[product.pricing?.currency] || product.pricing?.currency || '',
    },
    releaseCount: productReleases.length,
    publishedCount: published.length,
    revenue: roundMoney(totalRevenue),
    lastPublishedAt,
  };
}

/** 给发布记录追加 labels。 */
export function withReleaseLabels(release) {
  return {
    ...release,
    labels: {
      status: LABELS.releaseStatus[release.status] || release.status,
    },
  };
}
