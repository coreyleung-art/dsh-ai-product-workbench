/**
 * 业务服务层（唯一业务入口）。
 *
 * 所有导出均为 async，第一个参数是 store；错误统一抛 ApiError。
 * HTTP / MCP / Host 工具层只做协议适配，不重复业务规则。
 */

import { channelViews, findAdapter, loadAdapters } from './adapters.js';
import {
  ApiError,
  CANDIDATE_STATUSES,
  CURRENCIES,
  LABELS,
  OPERATORS,
  PRICING_MODELS,
  RELEASE_STATUSES,
  isPlainObject,
  nextActivityId,
  nextId,
  normalizeCandidateInput,
  normalizePricing,
  normalizeProductInput,
  normalizeRevenueInput,
  nowIso,
  roundMoney,
  withProductStats,
  withReleaseLabels,
} from './model.js';

const DAY_MS = 24 * 60 * 60 * 1000;

/* ------------------------------------------------------------------ */
/* 内部工具                                                            */
/* ------------------------------------------------------------------ */

async function safeAdapters(options = {}) {
  try {
    return await loadAdapters(options);
  } catch (error) {
    throw new ApiError(
      'INTERNAL',
      `渠道适配器加载失败：${error instanceof Error ? error.message : String(error)}`,
    );
  }
}

function operatorOf(operator) {
  return OPERATORS.includes(operator) ? operator : 'human';
}

function pushActivity(draft, action, targetId, summary, operator) {
  draft.activity.push({
    id: nextActivityId(),
    at: nowIso(),
    operator: operatorOf(operator),
    action,
    targetId: targetId || null,
    summary,
  });
  if (draft.activity.length > 200) draft.activity = draft.activity.slice(-200);
}

function clone(value) {
  return typeof structuredClone === 'function'
    ? structuredClone(value)
    : JSON.parse(JSON.stringify(value));
}

function byCreatedDesc(a, b) {
  return String(b.createdAt || '').localeCompare(String(a.createdAt || ''));
}

function byOccurredDesc(a, b) {
  return String(b.occurredAt || '').localeCompare(String(a.occurredAt || ''));
}

function byUpdatedDesc(a, b) {
  return String(b.updatedAt || '').localeCompare(String(a.updatedAt || ''));
}

function requiredString(value, field, max = 80) {
  if (typeof value !== 'string' || !value.trim()) {
    throw new ApiError('VALIDATION', `${field} 不能为空`);
  }
  const text = value.trim();
  if (Array.from(text).length > max) {
    throw new ApiError('VALIDATION', `${field} 长度不能超过 ${max} 个字符`);
  }
  return text;
}

function optionalString(value, field, max = 500) {
  if (value === undefined || value === null) return '';
  if (typeof value !== 'string') throw new ApiError('VALIDATION', `${field} 必须是字符串`);
  const text = value.trim();
  if (Array.from(text).length > max) {
    throw new ApiError('VALIDATION', `${field} 长度不能超过 ${max} 个字符`);
  }
  return text;
}

function intOr(value, fallback, min, max) {
  const num = typeof value === 'string' && value.trim() !== '' ? Number(value) : value;
  if (!Number.isInteger(num)) return fallback;
  return Math.min(max, Math.max(min, num));
}

function paginate(items, query = {}) {
  const total = items.length;
  const limit = intOr(query.limit, 100, 1, 500);
  const offset = intOr(query.offset, 0, 0, 100000);
  return { items: items.slice(offset, offset + limit), total };
}

function parseDate(value, field) {
  const date = value instanceof Date ? value : new Date(value);
  if (Number.isNaN(date.getTime())) throw new ApiError('VALIDATION', `${field} 不是合法时间`);
  return date;
}

function parseQueryRange(query = {}, defaultDays = 30) {
  const to = query.to === undefined || query.to === null || query.to === '' ? new Date() : parseDate(query.to, 'to');
  const from =
    query.from === undefined || query.from === null || query.from === ''
      ? new Date(to.getTime() - (defaultDays - 1) * DAY_MS)
      : parseDate(query.from, 'from');
  if (from.getTime() > to.getTime()) throw new ApiError('VALIDATION', 'from 不能晚于 to');
  return { from, to };
}

function optionalRange(query = {}) {
  const from =
    query.from === undefined || query.from === null || query.from === ''
      ? null
      : parseDate(query.from, 'from');
  const to =
    query.to === undefined || query.to === null || query.to === ''
      ? null
      : parseDate(query.to, 'to');
  if (from && to && from.getTime() > to.getTime()) {
    throw new ApiError('VALIDATION', 'from 不能晚于 to');
  }
  return { from, to };
}

function dateInRange(iso, from, to) {
  const ms = new Date(iso).getTime();
  if (!Number.isFinite(ms)) return false;
  if (from && ms < from.getTime()) return false;
  if (to && ms > to.getTime()) return false;
  return true;
}

function roundShare(value) {
  return Math.round(value * 10000) / 10000;
}

function productView(doc, product) {
  return withProductStats(product, { releases: doc.releases, revenue: doc.revenue });
}

function candidateView(candidate) {
  return {
    ...candidate,
    labels: {
      status: LABELS.candidateStatus[candidate.status] || candidate.status,
      kind: LABELS.channelKind[candidate.kind] || candidate.kind,
    },
  };
}

function findProductOrThrow(doc, id) {
  const product = doc.products.find((item) => item.id === id);
  if (!product) throw new ApiError('NOT_FOUND', `产品不存在：${id}`);
  return product;
}

function findReleaseOrThrow(doc, id) {
  const release = doc.releases.find((item) => item.id === id);
  if (!release) throw new ApiError('NOT_FOUND', `发布记录不存在：${id}`);
  return release;
}

function channelOverride(doc, channelId) {
  return doc.channels.find((item) => item && item.id === channelId) || null;
}

function resolveChannel(doc, adapters, channelId) {
  const adapter = findAdapter(adapters, channelId);
  if (!adapter) throw new ApiError('NOT_FOUND', `渠道不存在：${channelId}`);
  const override = channelOverride(doc, channelId);
  if (override && override.enabled === false) {
    throw new ApiError('CONFLICT', `渠道「${adapter.name}」已停用`);
  }
  return {
    adapter,
    override,
    config: override && isPlainObject(override.config) ? override.config : {},
  };
}

function hasActiveRelease(doc, productId, channelId, exceptId = null) {
  return doc.releases.some(
    (release) =>
      release.id !== exceptId &&
      release.productId === productId &&
      release.channelId === channelId &&
      (release.status === 'published' || release.status === 'pending_review'),
  );
}

/* ------------------------------------------------------------------ */
/* 发布执行                                                            */
/* ------------------------------------------------------------------ */

function normalizeAdapterResult(raw, release) {
  if (!isPlainObject(raw)) throw new Error('适配器未返回结果对象');
  if (raw.status === 'failed') throw new Error(raw.message || '适配器返回发布失败');
  if (raw.status !== 'published' && raw.status !== 'pending_review') {
    throw new Error(`适配器返回了非法状态：${String(raw.status)}`);
  }
  const externalId = typeof raw.externalId === 'string' ? raw.externalId.trim() : '';
  if (!externalId) throw new Error('适配器未返回 externalId');
  const externalUrl = typeof raw.externalUrl === 'string' ? raw.externalUrl.trim() : '';
  if (!externalUrl) throw new Error('适配器未返回 externalUrl');
  try {
    const parsed = new URL(externalUrl);
    if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
      throw new Error('unsupported protocol');
    }
  } catch {
    throw new Error(`适配器返回的 externalUrl 非法：${externalUrl}`);
  }

  let revenue;
  if (raw.revenue !== undefined && raw.revenue !== null) {
    if (!isPlainObject(raw.revenue)) throw new Error('适配器返回的 revenue 必须是对象');
    const amount = raw.revenue.amount;
    if (typeof amount !== 'number' || !Number.isFinite(amount) || amount < 0) {
      throw new Error('适配器返回的 revenue.amount 非法');
    }
    const currency = CURRENCIES.includes(raw.revenue.currency)
      ? raw.revenue.currency
      : release?.price?.currency || 'CNY';
    const model = PRICING_MODELS.includes(raw.revenue.model)
      ? raw.revenue.model
      : release?.price?.model || 'one_time';
    const occurredAt =
      typeof raw.revenue.occurredAt === 'string' && !Number.isNaN(new Date(raw.revenue.occurredAt).getTime())
        ? new Date(raw.revenue.occurredAt).toISOString()
        : nowIso();
    const note =
      typeof raw.revenue.note === 'string' ? raw.revenue.note.trim().slice(0, 500) : '';
    revenue = { amount, currency, model, occurredAt, note };
  }

  return {
    status: raw.status,
    externalId,
    externalUrl,
    message: typeof raw.message === 'string' ? raw.message.slice(0, 500) : '',
    revenue,
  };
}

async function markReleaseFailed(store, releaseId, message, operator) {
  return store.mutate((draft) => {
    const release = draft.releases.find((item) => item.id === releaseId);
    if (!release) return null;
    release.status = 'failed';
    release.message = String(message || '发布失败').slice(0, 500);
    release.publishedAt = null;
    release.updatedAt = nowIso();
    pushActivity(
      draft,
      'release.failed',
      release.id,
      `发布「${release.productName}」到 ${release.channelName} 失败：${release.message}`,
      operator,
    );
    return withReleaseLabels(release);
  });
}

async function completePublish(store, releaseId, adapter, result, operator) {
  return store.mutate((draft) => {
    const release = findReleaseOrThrow(draft, releaseId);
    const timestamp = nowIso();
    release.status = result.status;
    release.externalId = result.externalId;
    release.externalUrl = result.externalUrl;
    release.message = result.message;
    release.publishedAt = timestamp;
    release.updatedAt = timestamp;

    const product = draft.products.find((item) => item.id === release.productId);
    if (product) {
      product.status = 'listed';
      product.updatedAt = timestamp;
    }

    if (result.revenue) {
      draft.revenue.push({
        id: nextId(draft, 'revenue'),
        releaseId: release.id,
        productId: release.productId,
        channelId: release.channelId,
        amount: result.revenue.amount,
        currency: result.revenue.currency,
        model: result.revenue.model,
        source: 'mock_sync',
        occurredAt: result.revenue.occurredAt,
        note: result.revenue.note,
      });
    }

    pushActivity(
      draft,
      'release.publish',
      release.id,
      `发布「${release.productName}」到 ${adapter.name}（${
        LABELS.releaseStatus[release.status] || release.status
      }）`,
      operator,
    );
    return withReleaseLabels(release);
  });
}

/* ------------------------------------------------------------------ */
/* 聚合视图                                                            */
/* ------------------------------------------------------------------ */

function buildRevenueSummary(doc, channels, query = {}) {
  const { from, to } = optionalRange(query);
  const channelId = query.channelId;
  const productId = query.productId;
  const rows = doc.revenue.filter((row) => {
    if (channelId && row.channelId !== channelId) return false;
    if (productId && row.productId !== productId) return false;
    return dateInRange(row.occurredAt, from, to);
  });

  const currency = doc.settings.currency;
  const total = roundMoney(rows.reduce((sum, row) => sum + (Number(row.amount) || 0), 0));
  const mixedCurrency = rows.some((row) => row.currency !== currency);
  const channelNames = new Map(channels.map((channel) => [channel.id, channel.name]));
  for (const release of doc.releases) {
    if (release.channelId && !channelNames.has(release.channelId)) {
      channelNames.set(release.channelId, release.channelName || release.channelId);
    }
  }

  const groupBy = (keyFn) => {
    const map = new Map();
    for (const row of rows) {
      const key = keyFn(row) || 'unknown';
      const entry = map.get(key) || { amount: 0, count: 0 };
      entry.amount += Number(row.amount) || 0;
      entry.count += 1;
      map.set(key, entry);
    }
    return map;
  };

  const channelGroups = groupBy((row) => row.channelId);
  const byChannel = [...channelGroups.entries()].map(([id, entry]) => ({
    channelId: id,
    name: channelNames.get(id) || id,
    amount: roundMoney(entry.amount),
    count: entry.count,
    share: total > 0 ? roundShare(entry.amount / total) : 0,
  }));

  const modelGroups = groupBy((row) => row.model);
  const byModel = PRICING_MODELS.filter((model) => modelGroups.has(model)).map((model) => {
    const entry = modelGroups.get(model);
    return {
      model,
      label: LABELS.pricingModel[model] || model,
      amount: roundMoney(entry.amount),
      count: entry.count,
      share: total > 0 ? roundShare(entry.amount / total) : 0,
    };
  });

  const productGroups = groupBy((row) => row.productId);
  const productNames = new Map(doc.products.map((product) => [product.id, product.name]));
  const byProduct = [...productGroups.entries()].map(([id, entry]) => ({
    productId: id,
    name: productNames.get(id) || id,
    amount: roundMoney(entry.amount),
    count: entry.count,
    share: total > 0 ? roundShare(entry.amount / total) : 0,
  }));

  return {
    total,
    currency,
    count: rows.length,
    mixedCurrency,
    byChannel,
    byModel,
    byProduct,
  };
}

function buildTimeline(revenue, from, to) {
  const start = new Date(Date.UTC(from.getUTCFullYear(), from.getUTCMonth(), from.getUTCDate()));
  const end = new Date(Date.UTC(to.getUTCFullYear(), to.getUTCMonth(), to.getUTCDate()));
  const buckets = new Map();
  for (const row of revenue) {
    const date = new Date(row.occurredAt);
    if (Number.isNaN(date.getTime())) continue;
    const ms = Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), date.getUTCDate());
    if (ms < start.getTime() || ms > end.getTime()) continue;
    const key = new Date(ms).toISOString().slice(0, 10);
    buckets.set(key, (buckets.get(key) || 0) + (Number(row.amount) || 0));
  }

  const days = Math.floor((end.getTime() - start.getTime()) / DAY_MS) + 1;
  const timeline = [];
  const cappedDays = Math.min(days, 366);
  for (let index = 0; index < cappedDays; index += 1) {
    const day = new Date(start.getTime() + index * DAY_MS).toISOString().slice(0, 10);
    timeline.push({ date: day, revenue: roundMoney(buckets.get(day) || 0) });
  }
  return timeline;
}

function buildDashboard(doc, channels, query = {}) {
  const { from, to } = parseQueryRange(query, 30);
  const currency = doc.settings.currency;
  const totalRevenue = roundMoney(
    doc.revenue.reduce((sum, row) => sum + (Number(row.amount) || 0), 0),
  );
  const mixedCurrency = doc.revenue.some((row) => row.currency !== currency);

  const totals = {
    products: doc.products.length,
    ready: doc.products.filter((product) => product.status === 'ready').length,
    listed: doc.products.filter((product) => product.status === 'listed').length,
    releases: doc.releases.length,
    published: doc.releases.filter((release) => release.status === 'published').length,
    pending: doc.releases.filter((release) => release.status === 'pending_review').length,
    failed: doc.releases.filter((release) => release.status === 'failed').length,
    revenue: totalRevenue,
    currency,
    mixedCurrency,
  };

  const channelList = [...channels];
  for (const release of doc.releases) {
    if (release.channelId && !channelList.some((channel) => channel.id === release.channelId)) {
      channelList.push({
        id: release.channelId,
        name: release.channelName || release.channelId,
        kind: 'api',
        monetization: [],
      });
    }
  }
  for (const row of doc.revenue) {
    if (row.channelId && !channelList.some((channel) => channel.id === row.channelId)) {
      channelList.push({ id: row.channelId, name: row.channelId, kind: 'api', monetization: [] });
    }
  }

  const byChannel = channelList.map((channel) => {
    const releaseRows = doc.releases.filter((release) => release.channelId === channel.id);
    const revenueRows = doc.revenue.filter((row) => row.channelId === channel.id);
    const revenue = roundMoney(
      revenueRows.reduce((sum, row) => sum + (Number(row.amount) || 0), 0),
    );
    return {
      channelId: channel.id,
      name: channel.name,
      releases: releaseRows.length,
      published: releaseRows.filter((release) => release.status === 'published').length,
      revenue,
      share: totalRevenue > 0 ? roundShare(revenue / totalRevenue) : 0,
    };
  });

  const modelGroups = new Map();
  for (const row of doc.revenue) {
    const entry = modelGroups.get(row.model) || { revenue: 0, count: 0 };
    entry.revenue += Number(row.amount) || 0;
    entry.count += 1;
    modelGroups.set(row.model, entry);
  }
  const byMonetization = PRICING_MODELS.filter((model) => modelGroups.has(model)).map((model) => {
    const entry = modelGroups.get(model);
    return {
      model,
      label: LABELS.pricingModel[model] || model,
      revenue: roundMoney(entry.revenue),
      count: entry.count,
      share: totalRevenue > 0 ? roundShare(entry.revenue / totalRevenue) : 0,
    };
  });

  const byProduct = doc.products.map((product) => {
    const releaseRows = doc.releases.filter((release) => release.productId === product.id);
    const revenue = roundMoney(
      doc.revenue
        .filter((row) => row.productId === product.id)
        .reduce((sum, row) => sum + (Number(row.amount) || 0), 0),
    );
    return { productId: product.id, name: product.name, releases: releaseRows.length, revenue };
  });

  const recentReleases = [...doc.releases]
    .sort(byCreatedDesc)
    .slice(0, 5)
    .map(withReleaseLabels);

  return {
    totals,
    byChannel,
    byMonetization,
    byProduct,
    recentReleases,
    timeline: buildTimeline(doc.revenue, from, to),
    range: { from: from.toISOString(), to: to.toISOString() },
  };
}

const TYPE_CHANNEL_RULES = {
  ai_app: {
    kind: 'direct',
    name: 'Direct License',
    url: '',
    monetization: ['one_time', 'subscription'],
  },
  mcp_server: {
    kind: 'marketplace',
    name: 'GitHub Marketplace',
    url: '',
    monetization: ['one_time', 'subscription'],
  },
  prompt_pack: {
    kind: 'community',
    name: '少数派 Matrix',
    url: 'https://sspai.com/matrix',
    monetization: ['one_time'],
  },
  skill: {
    kind: 'marketplace',
    name: 'GitHub Marketplace',
    url: '',
    monetization: ['one_time', 'subscription'],
  },
  template: {
    kind: 'marketplace',
    name: 'Direct License',
    url: '',
    monetization: ['one_time'],
  },
  dataset: {
    kind: 'direct',
    name: 'Direct License',
    url: '',
    monetization: ['one_time', 'usage'],
  },
  other: {
    kind: 'community',
    name: '少数派 Matrix',
    url: 'https://sspai.com/matrix',
    monetization: ['one_time'],
  },
};

function buildSuggestions(doc, adapters, channels, query = {}) {
  const productId = query.productId === undefined || query.productId === null ? '' : String(query.productId);
  let product = null;
  if (productId) product = findProductOrThrow(doc, productId);

  const releaseScope = product
    ? doc.releases.filter((release) => release.productId === product.id)
    : doc.releases;
  const existingChannels = [
    ...new Set(
      releaseScope
        .filter((release) => release.status === 'published' || release.status === 'pending_review')
        .map((release) => release.channelId),
    ),
  ];
  const existingViews = channels.filter((channel) => existingChannels.includes(channel.id));

  const gaps = [];
  if (existingChannels.length === 0) gaps.push('尚未在任何渠道发布');
  if (!existingViews.some((channel) => channel.kind === 'community')) gaps.push('缺少社区型渠道');
  if (!existingViews.some((channel) => channel.monetization.includes('subscription'))) {
    gaps.push('缺少订阅制渠道');
  }
  if (!existingViews.some((channel) => channel.kind === 'marketplace')) {
    gaps.push('缺少交易市场渠道');
  }

  const candidates = doc.candidates
    .filter((candidate) => candidate.status === 'new' || candidate.status === 'researching')
    .sort((a, b) => {
      const scoreDiff = (Number(b.score) || 0) - (Number(a.score) || 0);
      if (scoreDiff !== 0) return scoreDiff;
      return String(a.createdAt || '').localeCompare(String(b.createdAt || ''));
    });

  const items = [];
  const seen = new Set();
  const add = (item) => {
    const key = `${String(item.name || '').toLowerCase()}|${item.kind || ''}`;
    if (!item.name || seen.has(key)) return;
    seen.add(key);
    items.push(item);
  };

  // 规则 1：社区型渠道缺口。
  if (gaps.includes('缺少社区型渠道')) {
    const candidate = candidates.find((item) => item.kind === 'community');
    if (candidate) {
      add({
        name: candidate.name,
        kind: candidate.kind,
        url: candidate.url || '',
        monetization: [...candidate.monetization],
        score: Number(candidate.score) || 0,
        reason:
          product && product.type === 'prompt_pack'
            ? '社区缺口 + 提示词包适合社区首发'
            : '社区缺口：社区渠道可带来自然传播',
        source: 'candidate',
      });
    } else {
      const adapterChannel = channels.find(
        (channel) => channel.enabled && channel.kind === 'community' && !existingChannels.includes(channel.id),
      );
      if (adapterChannel) {
        add({
          name: adapterChannel.name,
          kind: adapterChannel.kind,
          url: '',
          monetization: [...adapterChannel.monetization],
          score: 4,
          reason: '社区缺口：适配器已就绪，可直接发布',
          source: 'adapter',
          channelId: adapterChannel.id,
        });
      } else {
        add({
          name: '少数派 Matrix',
          kind: 'community',
          url: 'https://sspai.com/matrix',
          monetization: ['one_time'],
          score: 4,
          reason: '社区缺口：社区渠道可带来自然传播',
          source: 'rule',
        });
      }
    }
  }

  // 规则 2：订阅制渠道缺口。
  if (gaps.includes('缺少订阅制渠道')) {
    const adapterChannel = channels.find(
      (channel) =>
        channel.enabled &&
        channel.monetization.includes('subscription') &&
        !existingChannels.includes(channel.id),
    );
    if (adapterChannel) {
      add({
        name: adapterChannel.name,
        kind: adapterChannel.kind,
        url: '',
        monetization: [...adapterChannel.monetization],
        score: 4,
        reason: '订阅缺口：支持订阅计费，适合持续交付',
        source: 'adapter',
        channelId: adapterChannel.id,
      });
    } else {
      add({
        name: 'Lemon Squeezy',
        kind: 'subscription',
        url: 'https://www.lemonsqueezy.com',
        monetization: ['one_time', 'subscription'],
        score: 4,
        reason: '订阅缺口：支持订阅计费与税务代扣',
        source: 'rule',
      });
    }
  }

  // 规则 3：候选池高分渠道。
  for (const candidate of candidates.slice(0, 2)) {
    add({
      name: candidate.name,
      kind: candidate.kind,
      url: candidate.url || '',
      monetization: [...candidate.monetization],
      score: Number(candidate.score) || 0,
      reason: `候选池评分 ${Number(candidate.score) || 0}${candidate.note ? `：${candidate.note}` : ''}`,
      source: 'candidate',
    });
  }

  // 规则 4：产品类型匹配。
  const typeRule = TYPE_CHANNEL_RULES[product ? product.type : 'other'] || TYPE_CHANNEL_RULES.other;
  const typeChannel = channels.find(
    (channel) => channel.enabled && channel.kind === typeRule.kind && !existingChannels.includes(channel.id),
  );
  if (typeChannel) {
    add({
      name: typeChannel.name,
      kind: typeChannel.kind,
      url: '',
      monetization: [...typeChannel.monetization],
      score: 4,
      reason: `产品类型「${LABELS.productType[product ? product.type : 'other'] || '其他'}」匹配${
        LABELS.channelKind[typeChannel.kind] || typeChannel.kind
      }渠道`,
      source: 'adapter',
      channelId: typeChannel.id,
    });
  } else if (!items.some((item) => item.kind === typeRule.kind)) {
    add({
      name: typeRule.name,
      kind: typeRule.kind,
      url: typeRule.url,
      monetization: [...typeRule.monetization],
      score: 3,
      reason: `产品类型「${LABELS.productType[product ? product.type : 'other'] || '其他'}」建议补充${
        LABELS.channelKind[typeRule.kind] || typeRule.kind
      }渠道`,
      source: 'rule',
    });
  }

  // 规则 5：已就绪但尚未使用的适配器。
  for (const channel of channels) {
    if (!channel.enabled || existingChannels.includes(channel.id)) continue;
    if (items.some((item) => item.channelId === channel.id)) continue;
    add({
      name: channel.name,
      kind: channel.kind,
      url: '',
      monetization: [...channel.monetization],
      score: 3,
      reason: '适配器已就绪，可直接发布',
      source: 'adapter',
      channelId: channel.id,
    });
  }

  // 规则 6：冷启动。
  if (existingChannels.length === 0) {
    add({
      name: 'Product Hunt',
      kind: 'community',
      url: 'https://www.producthunt.com',
      monetization: ['one_time', 'subscription'],
      score: 5,
      reason: '冷启动首选：一次发布获得首批种子用户',
      source: 'rule',
    });
  }

  const limit = intOr(query.limit, 6, 1, 20);
  return {
    basedOn: {
      productId: product ? product.id : null,
      productType: product ? product.type : null,
      existingChannels,
    },
    gaps,
    items: items.slice(0, limit),
  };
}

/* ------------------------------------------------------------------ */
/* 状态与产品                                                          */
/* ------------------------------------------------------------------ */

/**
 * 工作台完整状态（UI 首屏一次取全）。
 */
export async function getState(store) {
  const [doc, adapters] = await Promise.all([store.read(), safeAdapters()]);
  const channels = channelViews(adapters, doc.channels, doc.releases, doc.revenue);
  const products = doc.products.map((product) => productView(doc, product));
  const releases = [...doc.releases].sort(byCreatedDesc).map(withReleaseLabels);
  const revenue = [...doc.revenue].sort(byOccurredDesc);
  const candidates = [...doc.candidates]
    .sort((a, b) => (Number(b.score) || 0) - (Number(a.score) || 0) || byCreatedDesc(a, b))
    .map(candidateView);
  const dashboard = buildDashboard(doc, channels);
  const suggestions = buildSuggestions(doc, adapters, channels, {});

  return {
    meta: {
      schemaVersion: doc.schemaVersion,
      updatedAt: doc.updatedAt,
      currency: doc.settings.currency,
      demo: Boolean(doc.settings.demo),
      seedVersion: doc.settings.seedVersion,
      version: '1.0.0',
      dataDir: store.dataDir || null,
    },
    products,
    channels,
    releases,
    revenue,
    candidates,
    dashboard,
    suggestions,
    activity: [...doc.activity].reverse(),
  };
}

/**
 * 产品列表（支持 q/type/status/tag/sort/limit/offset）。
 */
export async function listProducts(store, query = {}) {
  const doc = await store.read();
  const q = typeof query.q === 'string' ? query.q.trim().toLowerCase() : '';
  let items = doc.products.map((product) => productView(doc, product));

  if (q) {
    items = items.filter((product) => {
      const haystack = [product.name, product.description, ...(product.tags || [])]
        .join(' ')
        .toLowerCase();
      return haystack.includes(q);
    });
  }
  if (query.type) items = items.filter((product) => product.type === query.type);
  if (query.status) items = items.filter((product) => product.status === query.status);
  if (query.tag) items = items.filter((product) => (product.tags || []).includes(query.tag));

  const sort = query.sort === 'name' ? 'name' : query.sort === 'created' ? 'created' : 'updated';
  items.sort((a, b) => {
    if (sort === 'name') return String(a.name).localeCompare(String(b.name), 'zh-CN');
    if (sort === 'created') return byCreatedDesc(a, b);
    return byUpdatedDesc(a, b);
  });
  return paginate(items, query);
}

/**
 * 产品详情（含只读统计）。
 */
export async function getProduct(store, id) {
  const doc = await store.read();
  return productView(doc, findProductOrThrow(doc, id));
}

/**
 * 创建产品。
 */
export async function createProduct(store, input, operator = 'human') {
  return store.mutate((draft) => {
    const normalized = normalizeProductInput(input, {
      defaultCurrency: draft.settings.currency,
    });
    const timestamp = nowIso();
    const product = {
      id: nextId(draft, 'product'),
      ...normalized,
      createdAt: timestamp,
      updatedAt: timestamp,
    };
    draft.products.push(product);
    pushActivity(
      draft,
      'product.create',
      product.id,
      `创建产品「${product.name}」`,
      operator,
    );
    return productView(draft, product);
  });
}

/**
 * 更新产品（PATCH 语义，未提供的字段保持不变）。
 */
export async function updateProduct(store, id, input, operator = 'human') {
  if (!id) throw new ApiError('VALIDATION', 'productId 不能为空');
  return store.mutate((draft) => {
    const index = draft.products.findIndex((item) => item.id === id);
    if (index < 0) throw new ApiError('NOT_FOUND', `产品不存在：${id}`);
    const existing = draft.products[index];
    const patch = normalizeProductInput(input, {
      partial: true,
      base: existing,
      defaultCurrency: draft.settings.currency,
    });
    const updated = { ...existing, ...patch, updatedAt: nowIso() };
    draft.products[index] = updated;
    pushActivity(
      draft,
      'product.update',
      updated.id,
      `更新产品「${updated.name}」`,
      operator,
    );
    return productView(draft, updated);
  });
}

/**
 * 删除产品并级联删除发布记录与营收。
 */
export async function deleteProduct(store, id, operator = 'human') {
  if (!id) throw new ApiError('VALIDATION', 'productId 不能为空');
  return store.mutate((draft) => {
    const index = draft.products.findIndex((item) => item.id === id);
    if (index < 0) throw new ApiError('NOT_FOUND', `产品不存在：${id}`);
    const [removed] = draft.products.splice(index, 1);
    const removedReleases = draft.releases.filter((release) => release.productId === id).length;
    const removedRevenue = draft.revenue.filter((row) => row.productId === id).length;
    draft.releases = draft.releases.filter((release) => release.productId !== id);
    draft.revenue = draft.revenue.filter((row) => row.productId !== id);
    pushActivity(
      draft,
      'product.delete',
      removed.id,
      `删除产品「${removed.name}」及 ${removedReleases} 条发布记录`,
      operator,
    );
    return { deleted: true, id: removed.id, removedReleases, removedRevenue };
  });
}

/* ------------------------------------------------------------------ */
/* 渠道与发布                                                          */
/* ------------------------------------------------------------------ */

/**
 * 渠道列表（自动发现适配器 + 覆盖配置）。
 */
export async function listChannels(store) {
  const [doc, adapters] = await Promise.all([store.read(), safeAdapters()]);
  return channelViews(adapters, doc.channels, doc.releases, doc.revenue);
}

/**
 * 发布产品到渠道。
 * @param {{channelId: string, price?: object, notes?: string}} input
 */
export async function publishProduct(store, productId, input, operator = 'human') {
  if (!productId) throw new ApiError('VALIDATION', 'productId 不能为空');
  if (input !== undefined && !isPlainObject(input)) {
    throw new ApiError('VALIDATION', '发布参数必须是对象');
  }
  const payload = input || {};
  const channelId = requiredString(payload.channelId, 'channelId', 64);
  const notes = optionalString(payload.notes, 'notes', 500);
  const op = operatorOf(operator);

  const [doc, adapters] = await Promise.all([store.read(), safeAdapters()]);
  const product = findProductOrThrow(doc, productId);
  const { adapter, config } = resolveChannel(doc, adapters, channelId);
  if (hasActiveRelease(doc, productId, channelId)) {
    throw new ApiError(
      'CONFLICT',
      `产品「${product.name}」已在渠道「${adapter.name}」发布或待审核，请先下架后再发布`,
    );
  }
  const price = normalizePricing(
    payload.price === undefined ? product.pricing : payload.price,
    { defaultCurrency: doc.settings.currency, base: product.pricing },
  );

  const created = await store.mutate((draft) => {
    const currentProduct = findProductOrThrow(draft, productId);
    const override = channelOverride(draft, channelId);
    if (override && override.enabled === false) {
      throw new ApiError('CONFLICT', `渠道「${adapter.name}」已停用`);
    }
    if (hasActiveRelease(draft, productId, channelId)) {
      throw new ApiError(
        'CONFLICT',
        `产品「${currentProduct.name}」已在渠道「${adapter.name}」发布或待审核，请先下架后再发布`,
      );
    }
    const timestamp = nowIso();
    const release = {
      id: nextId(draft, 'release'),
      productId,
      productName: currentProduct.name,
      productVersion: currentProduct.version,
      channelId,
      channelName: adapter.name,
      adapterId: adapter.id,
      status: 'queued',
      externalId: null,
      externalUrl: null,
      message: '排队中',
      price,
      notes,
      operator: op,
      publishedAt: null,
      createdAt: timestamp,
      updatedAt: timestamp,
    };
    draft.releases.push(release);
    pushActivity(
      draft,
      'release.queued',
      release.id,
      `提交发布「${currentProduct.name}」到 ${adapter.name}`,
      op,
    );
    return release;
  });

  let raw;
  try {
    raw = await adapter.publish({
      product: clone(product),
      release: clone(created),
      config: clone(config),
      env: process.env,
    });
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    await markReleaseFailed(store, created.id, message, op);
    throw new ApiError('INTERNAL', `渠道「${adapter.name}」发布失败：${message}`, {
      releaseId: created.id,
      adapterId: adapter.id,
    });
  }

  let result;
  try {
    result = normalizeAdapterResult(raw, created);
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    await markReleaseFailed(store, created.id, message, op);
    throw new ApiError('INTERNAL', `渠道「${adapter.name}」返回异常：${message}`, {
      releaseId: created.id,
      adapterId: adapter.id,
    });
  }

  return completePublish(store, created.id, adapter, result, op);
}

/**
 * 发布记录列表（productId / channelId / status）。
 */
export async function listReleases(store, query = {}) {
  const doc = await store.read();
  let items = doc.releases.map(withReleaseLabels);
  if (query.productId) items = items.filter((release) => release.productId === query.productId);
  if (query.channelId) items = items.filter((release) => release.channelId === query.channelId);
  if (query.status) items = items.filter((release) => release.status === query.status);
  items.sort(byCreatedDesc);
  return paginate(items, query);
}

/**
 * 发布记录详情。
 */
export async function getRelease(store, id) {
  const doc = await store.read();
  return withReleaseLabels(findReleaseOrThrow(doc, id));
}

/**
 * 重试失败发布：failed → queued → published|pending_review。
 */
export async function retryRelease(store, id, operator = 'human') {
  if (!id) throw new ApiError('VALIDATION', 'releaseId 不能为空');
  const op = operatorOf(operator);
  const doc = await store.read();
  const release = findReleaseOrThrow(doc, id);
  if (release.status !== 'failed') {
    throw new ApiError('CONFLICT', `只有失败的发布可以重试，当前状态：${release.status}`);
  }
  const product = findProductOrThrow(doc, release.productId);
  const adapters = await safeAdapters();
  const { adapter, config } = resolveChannel(doc, adapters, release.channelId);
  if (hasActiveRelease(doc, release.productId, release.channelId, release.id)) {
    throw new ApiError(
      'CONFLICT',
      `产品「${product.name}」已在渠道「${adapter.name}」发布或待审核，请先下架后再重试`,
    );
  }

  const queued = await store.mutate((draft) => {
    const current = findReleaseOrThrow(draft, id);
    const currentProduct = findProductOrThrow(draft, current.productId);
    current.status = 'queued';
    current.message = '重试排队中';
    current.productName = currentProduct.name;
    current.productVersion = currentProduct.version;
    current.publishedAt = null;
    current.updatedAt = nowIso();
    pushActivity(
      draft,
      'release.retry',
      current.id,
      `重试发布「${current.productName}」到 ${adapter.name}`,
      op,
    );
    return withReleaseLabels(current);
  });

  let raw;
  try {
    raw = await adapter.publish({
      product: clone(product),
      release: clone(queued),
      config: clone(config),
      env: process.env,
    });
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    await markReleaseFailed(store, id, message, op);
    throw new ApiError('INTERNAL', `渠道「${adapter.name}」重试失败：${message}`, {
      releaseId: id,
      adapterId: adapter.id,
    });
  }

  let result;
  try {
    result = normalizeAdapterResult(raw, queued);
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    await markReleaseFailed(store, id, message, op);
    throw new ApiError('INTERNAL', `渠道「${adapter.name}」返回异常：${message}`, {
      releaseId: id,
      adapterId: adapter.id,
    });
  }

  return completePublish(store, id, adapter, result, op);
}

/**
 * 下架发布：published|pending_review → unlisted；产品无其他已发布记录时回退 ready。
 */
export async function unpublishRelease(store, id, operator = 'human') {
  if (!id) throw new ApiError('VALIDATION', 'releaseId 不能为空');
  const op = operatorOf(operator);
  return store.mutate((draft) => {
    const release = findReleaseOrThrow(draft, id);
    if (release.status === 'unlisted') return withReleaseLabels(release);
    if (release.status !== 'published' && release.status !== 'pending_review') {
      throw new ApiError(
        'CONFLICT',
        `当前状态（${release.status}）不能下架，仅已发布或待审核可下架`,
      );
    }
    const timestamp = nowIso();
    release.status = 'unlisted';
    release.message = '已下架（模拟）';
    release.updatedAt = timestamp;

    const product = draft.products.find((item) => item.id === release.productId);
    if (product) {
      const stillPublished = draft.releases.some(
        (item) =>
          item.id !== release.id &&
          item.productId === product.id &&
          item.status === 'published',
      );
      if (!stillPublished && product.status === 'listed') {
        product.status = 'ready';
        product.updatedAt = timestamp;
      }
    }
    pushActivity(
      draft,
      'release.unpublish',
      release.id,
      `下架「${release.productName}」在 ${release.channelName} 的发布`,
      op,
    );
    return withReleaseLabels(release);
  });
}

/**
 * 同步渠道营收（适配器可选能力）。按 releaseId+occurredAt+amount+note 去重。
 */
export async function syncChannel(store, channelId, operator = 'human') {
  const id = requiredString(channelId, 'channelId', 64);
  const op = operatorOf(operator);
  const [doc, adapters] = await Promise.all([store.read(), safeAdapters()]);
  const { adapter, config } = resolveChannel(doc, adapters, id);
  if (typeof adapter.syncRevenue !== 'function') {
    throw new ApiError('VALIDATION', `渠道「${adapter.name}」不支持营收同步`);
  }

  const releases = doc.releases.filter(
    (release) => release.channelId === id && release.status === 'published',
  );
  const pending = [];
  for (const release of releases) {
    let rows;
    try {
      rows = await adapter.syncRevenue({
        release: clone(release),
        config: clone(config),
        env: process.env,
      });
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      throw new ApiError('INTERNAL', `渠道「${adapter.name}」营收同步失败：${message}`);
    }
    if (rows === undefined || rows === null) continue;
    if (!Array.isArray(rows)) {
      throw new ApiError('INTERNAL', `渠道「${adapter.name}」的 syncRevenue 必须返回数组`);
    }
    for (const row of rows) {
      pending.push({ release, row: normalizeSyncRow(row, release, doc.settings.currency, adapter.name) });
    }
  }

  return store.mutate((draft) => {
    const keys = new Set(draft.revenue.map(revenueKey));
    let added = 0;
    let revenue = 0;
    for (const { release, row } of pending) {
      const key = `${release.id}|${row.occurredAt}|${row.amount}|${row.note}`;
      if (keys.has(key)) continue;
      keys.add(key);
      draft.revenue.push({
        id: nextId(draft, 'revenue'),
        releaseId: release.id,
        productId: release.productId,
        channelId: release.channelId,
        amount: row.amount,
        currency: row.currency,
        model: row.model,
        source: 'mock_sync',
        occurredAt: row.occurredAt,
        note: row.note,
      });
      added += 1;
      revenue += row.amount;
    }
    if (added > 0) {
      pushActivity(
        draft,
        'revenue.sync',
        id,
        `同步渠道「${adapter.name}」营收 ${added} 条`,
        op,
      );
    }
    return {
      channelId: id,
      added,
      revenue: roundMoney(revenue),
      currency: draft.settings.currency,
    };
  });
}

function revenueKey(row) {
  return `${row.releaseId || ''}|${row.occurredAt || ''}|${row.amount || 0}|${row.note || ''}`;
}

function normalizeSyncRow(row, release, defaultCurrency, adapterName) {
  if (!isPlainObject(row)) {
    throw new ApiError('INTERNAL', `渠道「${adapterName}」返回的营收项必须是对象`);
  }
  const amount = row.amount;
  if (typeof amount !== 'number' || !Number.isFinite(amount) || amount < 0) {
    throw new ApiError('INTERNAL', `渠道「${adapterName}」返回的营收 amount 非法`);
  }
  const currency = CURRENCIES.includes(row.currency)
    ? row.currency
    : release.price?.currency || defaultCurrency;
  if (!CURRENCIES.includes(currency)) {
    throw new ApiError('INTERNAL', `渠道「${adapterName}」返回的营收币种非法`);
  }
  const model = PRICING_MODELS.includes(row.model)
    ? row.model
    : release.price?.model || 'one_time';
  const occurredAt =
    typeof row.occurredAt === 'string' && !Number.isNaN(new Date(row.occurredAt).getTime())
      ? new Date(row.occurredAt).toISOString()
      : nowIso();
  const note = typeof row.note === 'string' ? row.note.trim().slice(0, 500) : '';
  return { amount, currency, model, occurredAt, note };
}

/* ------------------------------------------------------------------ */
/* 营收与看板                                                          */
/* ------------------------------------------------------------------ */

/**
 * 手工登记营收。
 */
export async function recordRevenue(store, input, operator = 'human') {
  const op = operatorOf(operator);
  return store.mutate((draft) => {
    const normalized = normalizeRevenueInput(input, {
      defaultCurrency: draft.settings.currency,
    });
    let release = null;
    if (normalized.releaseId) {
      release = findReleaseOrThrow(draft, normalized.releaseId);
    }
    const productId = release ? release.productId : normalized.productId;
    let channelId = release ? release.channelId : normalized.channelId;
    if (productId && !draft.products.some((product) => product.id === productId)) {
      throw new ApiError('NOT_FOUND', `产品不存在：${productId}`);
    }
    if (!productId && !channelId) {
      throw new ApiError('VALIDATION', 'releaseId、productId、channelId 至少提供一个');
    }
    if (!channelId && release) channelId = release.channelId;
    const currency =
      input && input.currency === undefined && release?.price?.currency
        ? release.price.currency
        : normalized.currency;
    const model =
      input && input.model === undefined && release?.price?.model
        ? release.price.model
        : normalized.model;

    const revenue = {
      id: nextId(draft, 'revenue'),
      releaseId: release ? release.id : null,
      productId: productId || null,
      channelId: channelId || null,
      amount: normalized.amount,
      currency,
      model,
      source: 'manual',
      occurredAt: normalized.occurredAt,
      note: normalized.note,
    };
    draft.revenue.push(revenue);
    pushActivity(
      draft,
      'revenue.record',
      revenue.id,
      `登记营收 ${revenue.amount} ${revenue.currency}`,
      op,
    );
    return revenue;
  });
}

/**
 * Dashboard 聚合。
 */
export async function getDashboard(store, query = {}) {
  const [doc, adapters] = await Promise.all([store.read(), safeAdapters()]);
  const channels = channelViews(adapters, doc.channels, doc.releases, doc.revenue);
  return buildDashboard(doc, channels, query);
}

/**
 * 营收汇总（total / byChannel / byModel / byProduct / count）。
 */
export async function getRevenueSummary(store, query = {}) {
  const [doc, adapters] = await Promise.all([store.read(), safeAdapters()]);
  const channels = channelViews(adapters, doc.channels, doc.releases, doc.revenue);
  return buildRevenueSummary(doc, channels, query);
}

/* ------------------------------------------------------------------ */
/* 渠道候选与建议                                                      */
/* ------------------------------------------------------------------ */

/**
 * 候选渠道列表。
 */
export async function listCandidates(store, query = {}) {
  const doc = await store.read();
  let items = [...doc.candidates]
    .sort((a, b) => (Number(b.score) || 0) - (Number(a.score) || 0) || byCreatedDesc(a, b))
    .map(candidateView);
  if (query.status) items = items.filter((candidate) => candidate.status === query.status);
  if (query.kind) items = items.filter((candidate) => candidate.kind === query.kind);
  const q = typeof query.q === 'string' ? query.q.trim().toLowerCase() : '';
  if (q) {
    items = items.filter((candidate) =>
      [candidate.name, candidate.audience, candidate.note]
        .join(' ')
        .toLowerCase()
        .includes(q),
    );
  }
  return paginate(items, query);
}

/**
 * 新增候选渠道。
 */
export async function createCandidate(store, input, operator = 'human') {
  return store.mutate((draft) => {
    const normalized = normalizeCandidateInput(input);
    const timestamp = nowIso();
    const candidate = {
      id: nextId(draft, 'candidate'),
      ...normalized,
      createdAt: timestamp,
      updatedAt: timestamp,
    };
    draft.candidates.push(candidate);
    pushActivity(
      draft,
      'candidate.create',
      candidate.id,
      `新增候选渠道「${candidate.name}」`,
      operator,
    );
    return candidateView(candidate);
  });
}

/**
 * 更新候选渠道。
 */
export async function updateCandidate(store, id, input, operator = 'human') {
  if (!id) throw new ApiError('VALIDATION', 'candidateId 不能为空');
  return store.mutate((draft) => {
    const index = draft.candidates.findIndex((item) => item.id === id);
    if (index < 0) throw new ApiError('NOT_FOUND', `候选渠道不存在：${id}`);
    const existing = draft.candidates[index];
    const patch = normalizeCandidateInput(input, { partial: true });
    const updated = { ...existing, ...patch, updatedAt: nowIso() };
    draft.candidates[index] = updated;
    pushActivity(
      draft,
      'candidate.update',
      updated.id,
      `更新候选渠道「${updated.name}」`,
      operator,
    );
    return candidateView(updated);
  });
}

/**
 * 删除候选渠道。
 */
export async function deleteCandidate(store, id, operator = 'human') {
  if (!id) throw new ApiError('VALIDATION', 'candidateId 不能为空');
  return store.mutate((draft) => {
    const index = draft.candidates.findIndex((item) => item.id === id);
    if (index < 0) throw new ApiError('NOT_FOUND', `候选渠道不存在：${id}`);
    const [removed] = draft.candidates.splice(index, 1);
    pushActivity(
      draft,
      'candidate.delete',
      removed.id,
      `删除候选渠道「${removed.name}」`,
      operator,
    );
    return { deleted: true, id: removed.id };
  });
}

/**
 * 渠道建议（确定性规则，至少 4 条，固定顺序）。
 */
export async function suggestChannels(store, query = {}) {
  const [doc, adapters] = await Promise.all([store.read(), safeAdapters()]);
  const channels = channelViews(adapters, doc.channels, doc.releases, doc.revenue);
  return buildSuggestions(doc, adapters, channels, query);
}

export { ApiError };
