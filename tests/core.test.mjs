/**
 * 核心后端测试：模型校验、Store 持久化、产品 CRUD、发布/重试/下架、
 * 适配器自动发现、Dashboard/营收、候选渠道与建议。
 */

import test from 'node:test';
import assert from 'node:assert/strict';
import os from 'node:os';
import path from 'node:path';
import fs from 'node:fs/promises';

import {
  ApiError,
  normalizeCandidateInput,
  normalizeProductInput,
} from '../lib/model.js';
import { createSeedDocument } from '../lib/seed.js';
import { Store, createInMemoryStore, resolveDataDir } from '../lib/store.js';
import { findAdapter, loadAdapters } from '../lib/adapters.js';
import * as service from '../lib/service.js';

async function tempDir(prefix = 'aiwb-core-') {
  return fs.mkdtemp(path.join(os.tmpdir(), prefix));
}

async function removeDir(dir) {
  await fs.rm(dir, { recursive: true, force: true });
}

function freshStore() {
  return createInMemoryStore(createSeedDocument());
}

function rejectsCode(code) {
  return (error) => {
    assert.ok(error instanceof ApiError, `应为 ApiError，实际：${error && error.stack}`);
    assert.equal(error.code, code);
    return true;
  };
}

test('model: 产品输入校验与默认值', () => {
  const product = normalizeProductInput({
    name: '  Prompt Ops Kit  ',
    type: 'prompt_pack',
    pricing: { model: 'one_time', amount: 99, currency: 'CNY' },
    assets: [{ kind: 'url', label: '演示页', value: 'https://example.com/demo' }],
    tags: ['prompt', 'prompt', '运营'],
  });
  assert.equal(product.name, 'Prompt Ops Kit');
  assert.equal(product.version, '1.0.0');
  assert.equal(product.status, 'draft');
  assert.deepEqual(product.pricing, {
    model: 'one_time',
    amount: 99,
    currency: 'CNY',
    interval: null,
  });
  assert.deepEqual(product.tags, ['prompt', '运营']);

  const invalidInputs = [
    {},
    { name: '   ' },
    { name: 'x'.repeat(81) },
    { name: 'ok', type: 'not_a_type' },
    { name: 'ok', version: '1/2' },
    { name: 'ok', pricing: { model: 'one_time', amount: -1 } },
    { name: 'ok', pricing: { model: 'one_time', amount: '99' } },
    { name: 'ok', pricing: { model: 'free', amount: 1 } },
    { name: 'ok', pricing: { model: 'subscription', amount: 9 } },
    { name: 'ok', pricing: { model: 'one_time', amount: 9, interval: 'month' } },
    { name: 'ok', pricing: { model: 'one_time', amount: 9, currency: 'EUR' } },
    { name: 'ok', assets: [{ kind: 'video', value: 'x' }] },
    { name: 'ok', assets: [{ kind: 'url', value: 'not-a-url' }] },
    { name: 'ok', tags: ['x'.repeat(33)] },
  ];
  for (const input of invalidInputs) {
    assert.throws(() => normalizeProductInput(input), rejectsCode('VALIDATION'));
  }
});

test('model: 渠道候选输入校验', () => {
  const candidate = normalizeCandidateInput({
    name: '少数派 Matrix',
    url: 'https://sspai.com/matrix',
    kind: 'community',
    monetization: ['one_time'],
    score: 4,
  });
  assert.equal(candidate.status, 'new');
  assert.equal(candidate.score, 4);
  assert.equal(candidate.url, 'https://sspai.com/matrix');

  for (const input of [
    {},
    { name: 'ok', score: 9 },
    { name: 'ok', score: '5' },
    { name: 'ok', kind: 'unknown' },
    { name: 'ok', url: 'javascript:alert(1)' },
    { name: 'ok', monetization: ['nope'] },
    { name: 'ok', status: 'done' },
  ]) {
    assert.throws(() => normalizeCandidateInput(input), rejectsCode('VALIDATION'));
  }
});

test('store: 首次读取自动 seed、原子写与 .bak 备份', async (t) => {
  const dir = await tempDir();
  t.after(() => removeDir(dir));
  const store = new Store(dir);

  const seeded = await store.read();
  assert.equal(seeded.products.length, 3);
  assert.equal(seeded.releases.length, 4);
  assert.equal(seeded.revenue.length, 7);
  assert.equal(seeded.candidates.length, 3);
  assert.ok(seeded.activity.length >= 2);

  const fileText = await fs.readFile(store.file, 'utf8');
  assert.ok(fileText.endsWith('\n'));
  assert.equal(JSON.parse(fileText).schemaVersion, 1);

  const created = await service.createProduct(store, {
    name: '持久化产品',
    type: 'ai_app',
    pricing: { model: 'one_time', amount: 39, currency: 'CNY' },
  });
  assert.match(created.id, /^prd_\d+$/);

  const backup = JSON.parse(await fs.readFile(store.backupFile, 'utf8'));
  assert.equal(backup.products.length, 3, '.bak 应保存写入前的旧版本');

  await service.updateProduct(store, created.id, { name: '持久化产品 v2' });
  const disk = JSON.parse(await fs.readFile(store.file, 'utf8'));
  assert.ok(disk.products.some((item) => item.id === created.id && item.name === '持久化产品 v2'));
  assert.ok(disk.updatedAt);

  const other = new Store(dir);
  const reloaded = await other.read();
  assert.ok(reloaded.products.some((item) => item.id === created.id));
});

test('store: mutate 串行化与内存 store 隔离', async () => {
  const store = freshStore();
  await Promise.all(
    Array.from({ length: 6 }, (_, index) =>
      service.createProduct(store, { name: `并发产品 ${index}`, type: 'other' }),
    ),
  );
  const doc = await store.read();
  assert.equal(doc.products.length, 9);
  assert.equal(new Set(doc.products.map((item) => item.id)).size, 9);

  const leaked = await store.read();
  leaked.products.length = 0;
  assert.equal((await store.read()).products.length, 9, 'read 应返回深拷贝');

  const memory = createInMemoryStore();
  assert.equal((await memory.read()).products.length, 3);
  assert.equal(memory.dataDir, null);
  const empty = createInMemoryStore({ schemaVersion: 1, products: [], releases: [] });
  assert.equal((await empty.read()).products.length, 0);
});

test('store: resolveDataDir 优先级', () => {
  const previous = process.env.AIWB_DATA_DIR;
  try {
    const envDir = path.join(os.tmpdir(), 'aiwb-resolve-env');
    process.env.AIWB_DATA_DIR = envDir;
    assert.equal(
      resolveDataDir('C:\\profile', { dataDir: 'C:\\configured' }),
      path.resolve(envDir),
    );

    delete process.env.AIWB_DATA_DIR;
    assert.equal(resolveDataDir('C:\\profile', { dataDir: 'C:\\configured' }), path.resolve('C:\\configured'));
    assert.equal(
      resolveDataDir('C:\\profile', {}),
      path.join(path.resolve('C:\\profile'), 'ai-product-workbench'),
    );
    assert.equal(
      resolveDataDir(null, {}),
      path.join(os.homedir(), '.dsh', 'ai-product-workbench'),
    );
  } finally {
    if (previous === undefined) delete process.env.AIWB_DATA_DIR;
    else process.env.AIWB_DATA_DIR = previous;
  }
});

test('service: 产品 CRUD 与查询', async () => {
  const store = freshStore();
  const created = await service.createProduct(
    store,
    {
      name: 'CRUD 产品',
      type: 'prompt_pack',
      description: '用于 CRUD 测试',
      pricing: { model: 'one_time', amount: 129, currency: 'CNY' },
      assets: [{ kind: 'url', label: 'demo', value: 'https://example.com/crud' }],
      tags: ['测试', 'prompt'],
    },
    'agent',
  );
  assert.match(created.id, /^prd_\d+$/);
  assert.equal(created.status, 'draft');
  assert.equal(created.releaseCount, 0);
  assert.equal(created.revenue, 0);
  assert.equal(created.labels.type, '提示词包');
  assert.equal(created.labels.status, '草稿');

  const fetched = await service.getProduct(store, created.id);
  assert.equal(fetched.name, 'CRUD 产品');

  const updated = await service.updateProduct(store, created.id, {
    name: 'CRUD 产品 v2',
    status: 'ready',
    tags: ['更新'],
    pricing: { amount: 199 },
  });
  assert.equal(updated.name, 'CRUD 产品 v2');
  assert.equal(updated.status, 'ready');
  assert.deepEqual(updated.tags, ['更新']);
  assert.equal(updated.pricing.amount, 199);
  assert.equal(updated.pricing.model, 'one_time');

  const byQuery = await service.listProducts(store, { q: 'crud', type: 'prompt_pack' });
  assert.equal(byQuery.total, 1);
  assert.equal(byQuery.items[0].id, created.id);
  assert.equal((await service.listProducts(store, { status: 'ready' })).total, 2);

  const activity = (await store.read()).activity;
  assert.ok(activity.some((item) => item.action === 'product.create' && item.operator === 'agent'));
  assert.ok(activity.some((item) => item.action === 'product.update'));

  await assert.rejects(service.getProduct(store, 'prd_missing'), rejectsCode('NOT_FOUND'));
  await assert.rejects(service.updateProduct(store, 'prd_missing', { name: 'x' }), rejectsCode('NOT_FOUND'));
  await assert.rejects(service.updateProduct(store, created.id, {}), rejectsCode('VALIDATION'));
});

test('service: 删除产品级联删除发布与营收', async () => {
  const store = freshStore();
  const product = await service.createProduct(store, {
    name: '待删除产品',
    type: 'ai_app',
    pricing: { model: 'one_time', amount: 66, currency: 'CNY' },
  });
  const release = await service.publishProduct(store, product.id, { channelId: 'gumroad' });
  assert.equal(release.status, 'published');
  const summaryBefore = await service.getRevenueSummary(store);

  const result = await service.deleteProduct(store, product.id);
  assert.equal(result.deleted, true);
  assert.equal(result.id, product.id);
  assert.equal(result.removedReleases, 1);
  assert.ok(result.removedRevenue >= 1);

  await assert.rejects(service.getProduct(store, product.id), rejectsCode('NOT_FOUND'));
  assert.equal((await service.listReleases(store, { productId: product.id })).total, 0);
  const summaryAfter = await service.getRevenueSummary(store);
  assert.equal(summaryAfter.count, summaryBefore.count - result.removedRevenue);
  assert.equal((await service.listProducts(store)).total, 3);
});

test('service: 发布成功写入发布记录、产品状态与营收', async () => {
  const store = freshStore();
  const product = await service.createProduct(store, {
    name: '发布产品',
    type: 'ai_app',
    pricing: { model: 'subscription', amount: 49, currency: 'CNY', interval: 'month' },
  });
  const before = await service.getRevenueSummary(store);

  const release = await service.publishProduct(store, product.id, {
    channelId: 'gumroad',
    notes: '首发渠道',
  });
  assert.equal(release.status, 'published');
  assert.equal(release.channelId, 'gumroad');
  assert.equal(release.adapterId, 'gumroad');
  assert.match(release.externalId, /^gum_/);
  assert.match(release.externalUrl, /^https:\/\/mock\.local\/gumroad\//);
  assert.ok(release.publishedAt);
  assert.equal(release.notes, '首发渠道');
  assert.equal(release.labels.status, '已发布');

  const productAfter = await service.getProduct(store, product.id);
  assert.equal(productAfter.status, 'listed');
  assert.equal(productAfter.releaseCount, 1);
  assert.equal(productAfter.publishedCount, 1);

  const after = await service.getRevenueSummary(store);
  assert.equal(after.count, before.count + 1);
  assert.equal(after.total, before.total + 49);

  await assert.rejects(
    service.publishProduct(store, product.id, { channelId: 'gumroad' }),
    rejectsCode('CONFLICT'),
  );

  const pending = await service.publishProduct(store, product.id, { channelId: 'community-board' });
  assert.equal(pending.status, 'pending_review');
  assert.equal((await service.getProduct(store, product.id)).status, 'listed');
  const channels = await service.listChannels(store);
  const board = channels.find((channel) => channel.id === 'community-board');
  assert.equal(board.releaseCount, 2);
  assert.equal(board.publishedCount, 0);

  const state = await service.getState(store);
  assert.ok(state.activity.some((item) => item.action === 'release.publish'));
});

test('service: 渠道自动发现 + 外部失败适配器重试', async (t) => {
  const dir = await tempDir('aiwb-adapters-');
  const previousAdapterDir = process.env.AIWB_ADAPTER_DIR;
  const previousFail = process.env.AIWB_TEST_FAIL;
  t.after(async () => {
    if (previousAdapterDir === undefined) delete process.env.AIWB_ADAPTER_DIR;
    else process.env.AIWB_ADAPTER_DIR = previousAdapterDir;
    if (previousFail === undefined) delete process.env.AIWB_TEST_FAIL;
    else process.env.AIWB_TEST_FAIL = previousFail;
    await removeDir(dir);
  });

  await fs.writeFile(
    path.join(dir, 'acme.adapter.mjs'),
    `export default {
  id: 'acme-store',
  name: 'Acme Store',
  kind: 'marketplace',
  description: '测试用外部适配器',
  builtin: false,
  mock: true,
  monetization: ['one_time'],
  capabilities: ['publish'],
  async publish({ product }) {
    return {
      status: 'published',
      externalId: 'acme_' + product.id,
      externalUrl: 'https://mock.local/acme/' + product.id,
      message: '外部适配器发布成功',
    };
  },
};
`,
    'utf8',
  );
  await fs.writeFile(
    path.join(dir, 'flaky.adapter.mjs'),
    `export default {
  id: 'flaky-market',
  name: 'Flaky Market',
  kind: 'marketplace',
  builtin: false,
  mock: true,
  monetization: ['one_time'],
  capabilities: ['publish'],
  async publish({ product, env }) {
    if (env.AIWB_TEST_FAIL === '1') throw new Error('模拟渠道故障');
    return {
      status: 'published',
      externalId: 'flk_' + product.id,
      externalUrl: 'https://mock.local/flaky/' + product.id,
      message: '重试成功',
    };
  },
};
`,
    'utf8',
  );

  process.env.AIWB_ADAPTER_DIR = dir;
  const adapters = await loadAdapters();
  assert.ok(adapters.has('acme-store'));
  assert.ok(adapters.has('flaky-market'));
  assert.equal(adapters.size, 6);
  assert.equal(findAdapter(adapters, 'acme-store').builtin, false);

  const store = freshStore();
  const channels = await service.listChannels(store);
  const acme = channels.find((channel) => channel.id === 'acme-store');
  assert.ok(acme);
  assert.equal(acme.builtin, false);
  assert.equal(acme.mock, true);

  const externalProduct = await service.createProduct(store, {
    name: '外部渠道产品',
    type: 'prompt_pack',
    pricing: { model: 'one_time', amount: 20, currency: 'CNY' },
  });
  const externalRelease = await service.publishProduct(store, externalProduct.id, {
    channelId: 'acme-store',
  });
  assert.equal(externalRelease.status, 'published');
  assert.match(externalRelease.externalUrl, /mock\.local\/acme/);

  process.env.AIWB_TEST_FAIL = '1';
  const flakyProduct = await service.createProduct(store, {
    name: '失败重试产品',
    type: 'ai_app',
    pricing: { model: 'one_time', amount: 30, currency: 'CNY' },
  });
  await assert.rejects(
    service.publishProduct(store, flakyProduct.id, { channelId: 'flaky-market' }),
    rejectsCode('INTERNAL'),
  );
  const failed = await service.listReleases(store, { productId: flakyProduct.id });
  assert.equal(failed.total, 1);
  assert.equal(failed.items[0].status, 'failed');
  assert.match(failed.items[0].message, /模拟渠道故障/);
  assert.equal((await service.getProduct(store, flakyProduct.id)).status, 'draft');

  process.env.AIWB_TEST_FAIL = '0';
  const retried = await service.retryRelease(store, failed.items[0].id);
  assert.equal(retried.status, 'published');
  assert.match(retried.externalId, /^flk_/);
  assert.equal((await service.getProduct(store, flakyProduct.id)).status, 'listed');
});

test('adapters: 重复 id 拒绝加载', async (t) => {
  const dir = await tempDir('aiwb-dup-');
  t.after(() => removeDir(dir));
  await fs.writeFile(
    path.join(dir, 'gumroad.adapter.mjs'),
    `export default {
  id: 'gumroad',
  name: 'Duplicate Gumroad',
  kind: 'marketplace',
  builtin: false,
  mock: true,
  monetization: ['one_time'],
  capabilities: ['publish'],
  async publish() {
    return { status: 'published', externalId: 'x', externalUrl: 'https://mock.local/x', message: 'x' };
  },
};
`,
    'utf8',
  );
  await assert.rejects(loadAdapters({ adapterDir: dir }), /适配器 id 重复/);
});

test('service: 下架与重试状态机', async () => {
  const store = freshStore();

  const retriedSeed = await service.retryRelease(store, 'rel_4');
  assert.equal(retriedSeed.status, 'pending_review');
  assert.equal((await service.getProduct(store, 'prd_3')).status, 'listed');

  const unpublished = await service.unpublishRelease(store, 'rel_1');
  assert.equal(unpublished.status, 'unlisted');
  assert.equal((await service.getProduct(store, 'prd_1')).status, 'listed');

  await service.unpublishRelease(store, 'rel_3');
  assert.equal((await service.getProduct(store, 'prd_1')).status, 'ready');

  const again = await service.unpublishRelease(store, 'rel_1');
  assert.equal(again.status, 'unlisted');

  await assert.rejects(service.retryRelease(store, 'rel_1'), rejectsCode('CONFLICT'));
  await assert.rejects(service.retryRelease(store, 'rel_missing'), rejectsCode('NOT_FOUND'));
});

test('service: Dashboard 与营收汇总', async () => {
  const store = freshStore();
  const dashboard = await service.getDashboard(store);
  assert.deepEqual(dashboard.totals, {
    products: 3,
    ready: 1,
    listed: 2,
    releases: 4,
    published: 3,
    pending: 0,
    failed: 1,
    revenue: 493,
    currency: 'CNY',
    mixedCurrency: false,
  });
  assert.equal(dashboard.timeline.length, 30);
  assert.ok(dashboard.timeline.every((point) => /^\d{4}-\d{2}-\d{2}$/.test(point.date)));
  assert.equal(dashboard.byChannel.length, 4);
  const gumroad = dashboard.byChannel.find((channel) => channel.channelId === 'gumroad');
  assert.equal(gumroad.releases, 1);
  assert.equal(gumroad.revenue, 147);
  assert.ok(gumroad.share > 0 && gumroad.share <= 1);
  assert.equal(dashboard.byMonetization.length, 2);
  assert.equal(dashboard.byProduct.length, 3);
  assert.equal(dashboard.recentReleases.length, 4);

  const summary = await service.getRevenueSummary(store);
  assert.equal(summary.total, 493);
  assert.equal(summary.count, 7);
  assert.equal(summary.currency, 'CNY');
  assert.equal(summary.mixedCurrency, false);
  assert.equal(summary.byChannel.length, 3);
  assert.equal(summary.byModel.length, 2);
  assert.equal(summary.byProduct.length, 2);
  assert.equal(summary.byChannel.reduce((sum, item) => sum + item.amount, 0), 493);

  const gumroadSummary = await service.getRevenueSummary(store, { channelId: 'gumroad' });
  assert.equal(gumroadSummary.total, 147);
  assert.equal(gumroadSummary.count, 3);

  const recorded = await service.recordRevenue(
    store,
    { amount: 10, currency: 'CNY', channelId: 'gumroad', note: '手工登记' },
    'agent',
  );
  assert.equal(recorded.source, 'manual');
  assert.equal(recorded.amount, 10);
  const after = await service.getRevenueSummary(store);
  assert.equal(after.total, 503);
  assert.equal(after.count, 8);

  await assert.rejects(
    service.recordRevenue(store, { amount: -1, channelId: 'gumroad' }),
    rejectsCode('VALIDATION'),
  );
  await assert.rejects(
    service.recordRevenue(store, { amount: 1 }),
    rejectsCode('VALIDATION'),
  );
  await assert.rejects(
    service.recordRevenue(store, { amount: 1, channelId: 'gumroad', occurredAt: 'not-a-date' }),
    rejectsCode('VALIDATION'),
  );
});

test('service: 渠道营收同步与去重、能力缺失', async () => {
  const store = freshStore();
  const first = await service.syncChannel(store, 'gumroad');
  assert.equal(first.channelId, 'gumroad');
  assert.equal(first.added, 1);
  assert.equal(first.revenue, 49);
  const second = await service.syncChannel(store, 'gumroad');
  assert.equal(second.added, 0);
  assert.equal(second.revenue, 0);
  await assert.rejects(service.syncChannel(store, 'community-board'), rejectsCode('VALIDATION'));
  await assert.rejects(service.syncChannel(store, 'no-such-channel'), rejectsCode('NOT_FOUND'));
});

test('service: 渠道候选 CRUD 与确定性建议', async () => {
  const store = freshStore();

  const created = await service.createCandidate(
    store,
    {
      name: '测试社区',
      url: 'https://example.com/community',
      kind: 'community',
      audience: '测试受众',
      monetization: ['one_time'],
      score: 5,
      note: '测试候选',
    },
    'agent',
  );
  assert.match(created.id, /^cand_\d+$/);
  assert.equal(created.status, 'new');
  assert.equal(created.labels.status, '新候选');

  const listed = await service.listCandidates(store);
  assert.equal(listed.total, 4);
  assert.equal(listed.items[0].id, created.id, '候选按 score 降序');

  const updated = await service.updateCandidate(store, created.id, {
    status: 'accepted',
    score: 4.5,
  });
  assert.equal(updated.status, 'accepted');
  assert.equal(updated.score, 4.5);

  await assert.rejects(
    service.updateCandidate(store, created.id, { score: 9 }),
    rejectsCode('VALIDATION'),
  );

  const suggestions = await service.suggestChannels(store, { productId: 'prd_2' });
  assert.equal(suggestions.basedOn.productId, 'prd_2');
  assert.equal(suggestions.basedOn.productType, 'prompt_pack');
  assert.ok(suggestions.basedOn.existingChannels.includes('github-marketplace'));
  assert.ok(suggestions.gaps.includes('缺少社区型渠道'));
  assert.ok(suggestions.items.length >= 4);
  for (const item of suggestions.items) {
    assert.ok(item.name);
    assert.ok(item.kind);
    assert.equal(typeof item.reason, 'string');
    assert.ok(['rule', 'adapter', 'candidate'].includes(item.source));
  }
  const repeat = await service.suggestChannels(store, { productId: 'prd_2' });
  assert.deepEqual(repeat, suggestions, '建议必须确定性');

  const cold = await service.suggestChannels(store, { limit: 3 });
  assert.equal(cold.items.length, 3);
  await assert.rejects(
    service.suggestChannels(store, { productId: 'prd_missing' }),
    rejectsCode('NOT_FOUND'),
  );

  const deleted = await service.deleteCandidate(store, created.id);
  assert.deepEqual(deleted, { deleted: true, id: created.id });
  assert.equal((await service.listCandidates(store)).total, 3);
  await assert.rejects(service.deleteCandidate(store, created.id), rejectsCode('NOT_FOUND'));
});

test('service: 渠道视图字段与只读统计', async () => {
  const store = freshStore();
  const channels = await service.listChannels(store);
  assert.deepEqual(
    channels.map((channel) => channel.id).sort(),
    ['community-board', 'direct-license', 'github-marketplace', 'gumroad'],
  );
  const gumroad = channels.find((channel) => channel.id === 'gumroad');
  assert.equal(gumroad.name, 'Gumroad');
  assert.equal(gumroad.kind, 'marketplace');
  assert.equal(gumroad.builtin, true);
  assert.equal(gumroad.mock, true);
  assert.equal(gumroad.enabled, true);
  assert.ok(gumroad.capabilities.includes('publish'));
  assert.ok(gumroad.capabilities.includes('revenue_sync'));
  assert.equal(gumroad.releaseCount, 1);
  assert.equal(gumroad.publishedCount, 1);
  assert.equal(gumroad.revenue, 147);
  assert.ok(gumroad.lastPublishedAt);

  const board = channels.find((channel) => channel.id === 'community-board');
  assert.equal(board.releaseCount, 1);
  assert.equal(board.publishedCount, 0);
  assert.equal(board.capabilities.includes('revenue_sync'), false);

  const state = await service.getState(store);
  assert.equal(state.meta.currency, 'CNY');
  assert.equal(state.products.length, 3);
  assert.equal(state.channels.length, 4);
  assert.equal(state.releases.length, 4);
  assert.equal(state.candidates.length, 3);
  assert.ok(state.activity.length >= 2);
  assert.ok(state.suggestions.items.length >= 1);
  const prdOne = state.products.find((product) => product.id === 'prd_1');
  assert.equal(prdOne.releaseCount, 2);
  assert.equal(prdOne.publishedCount, 2);
  assert.equal(prdOne.revenue, 196);
});
