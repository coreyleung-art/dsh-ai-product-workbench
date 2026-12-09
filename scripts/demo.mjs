#!/usr/bin/env node
/**
 * 零依赖端到端 demo：登记 → 发布 → 收入汇总 → 看板。
 *
 * 直接调用 lib/service.js，不启动 DSH、不启动 MCP 进程。
 * 默认使用临时数据目录；也可以用 --data-dir 指定一个目录（会保留数据）。
 *
 * 用法：
 *   node scripts/demo.mjs
 *   node scripts/demo.mjs --data-dir C:\temp\aiwb-demo
 *   node scripts/demo.mjs --data-dir C:\temp\aiwb-demo --keep
 *
 * @module scripts/demo
 */
import { mkdir, mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { pathToFileURL } from 'node:url';

import {
  createProduct,
  getDashboard,
  getRelease,
  getRevenueSummary,
  getState,
  listChannels,
  publishProduct,
  recordRevenue,
} from '../lib/service.js';
import { Store } from '../lib/store.js';

const CURRENCY_SYMBOLS = { CNY: '¥', USD: '$' };

function money(amount, currency = 'CNY') {
  const symbol = CURRENCY_SYMBOLS[currency] ?? '';
  return `${symbol}${Number(amount).toFixed(2)}`;
}

function isNonEmptyString(value) {
  return typeof value === 'string' && value.trim() !== '';
}

function parseArgs(argv) {
  const options = { dataDir: null, keep: false, help: false };
  for (let index = 0; index < argv.length; index += 1) {
    const arg = argv[index];
    if (arg === '--help' || arg === '-h') {
      options.help = true;
      continue;
    }
    if (arg === '--keep') {
      options.keep = true;
      continue;
    }
    if (arg === '--data-dir') {
      options.dataDir = argv[index + 1] ?? null;
      index += 1;
      continue;
    }
    if (arg.startsWith('--data-dir=')) {
      options.dataDir = arg.slice('--data-dir='.length);
      continue;
    }
    throw new Error(`未知参数：${arg}（用 --help 查看用法）`);
  }
  return options;
}

function printHelp() {
  console.log(
    [
      'AI 产品售卖工作台 · 端到端 demo',
      '',
      '用法：',
      '  node scripts/demo.mjs [--data-dir <目录>] [--keep]',
      '',
      '选项：',
      '  --data-dir <目录>  使用指定数据目录；默认创建临时目录',
      '  --keep             保留临时目录（默认在打印报告后清理）',
      '  --help, -h         显示帮助',
      '',
      '说明：',
      '  直接调用 lib/service.js，不依赖 DSH 或 MCP 进程。',
      '  环境变量 AIWB_DATA_DIR 不会影响本 demo，避免误写真实数据。',
    ].join('\n'),
  );
}

function line(char = '-', length = 62) {
  return char.repeat(length);
}

function formatList(items, render, empty = '（无）') {
  if (!Array.isArray(items) || items.length === 0) return empty;
  return items.map(render).join('\n');
}

function pickChannel(channels) {
  const candidates = channels.filter(
    (channel) => channel.enabled !== false && Array.isArray(channel.capabilities) && channel.capabilities.includes('publish'),
  );
  if (candidates.length === 0) {
    throw new Error('没有可用渠道：请确认内置适配器已加载，且至少一个渠道 enabled=true');
  }
  const preferred = candidates.find(
    (channel) => channel.id === 'gumroad' && Array.isArray(channel.monetization) && channel.monetization.includes('one_time'),
  );
  if (preferred) return preferred;
  const oneTime = candidates.find(
    (channel) => Array.isArray(channel.monetization) && channel.monetization.includes('one_time'),
  );
  return oneTime ?? candidates[0];
}

function initialCounts(state) {
  const revenueRows = Array.isArray(state?.revenue) ? state.revenue : [];
  const revenue = revenueRows.reduce((sum, row) => sum + (Number(row.amount) || 0), 0);
  return {
    products: Array.isArray(state?.products) ? state.products.length : 0,
    channels: Array.isArray(state?.channels) ? state.channels.length : 0,
    releases: Array.isArray(state?.releases) ? state.releases.length : 0,
    revenue,
  };
}

/**
 * 运行一次完整演示。
 * @param {{dataDir?: string, keep?: boolean, silent?: boolean}} [options]
 * @returns {Promise<{
 *   dataDir: string,
 *   createdTempDir: boolean,
 *   product: object,
 *   channel: object,
 *   release: object,
 *   releaseAfter: object,
 *   revenue: object|null,
 *   summary: object,
 *   dashboard: object,
 *   state: object
 * }>}
 */
export async function runDemo(options = {}) {
  const silent = options.silent === true;
  const log = (...args) => {
    if (!silent) console.log(...args);
  };

  let dataDir;
  let createdTempDir = false;
  if (isNonEmptyString(options.dataDir)) {
    dataDir = path.resolve(options.dataDir);
    await mkdir(dataDir, { recursive: true });
  } else {
    dataDir = await mkdtemp(path.join(tmpdir(), 'aiwb-demo-'));
    createdTempDir = true;
  }

  const store = new Store(dataDir);
  const stateBefore = await getState(store);
  const countsBefore = initialCounts(stateBefore);
  const channels = await listChannels(store);

  log(line('='));
  log('AI 产品售卖工作台 · 端到端 Demo');
  log(line('='));
  log(`数据目录 : ${dataDir}`);
  log(`初始状态 : 产物 ${countsBefore.products ?? 0} | 渠道 ${channels.length} | 发布 ${countsBefore.releases ?? 0} | 收入 ${money(countsBefore.revenue ?? 0, stateBefore.meta?.currency ?? 'CNY')}`);
  log('');

  // [1/4] 登记产物
  const productInput = {
    name: 'Demo Prompt Ops Kit',
    type: 'prompt_pack',
    version: '1.0.0',
    description: '演示用 AI 提示词包：把重复的运营文案整理成可复用模板。',
    pricing: { model: 'one_time', amount: 99, currency: 'CNY', interval: null },
    assets: [
      { kind: 'url', label: '演示页', value: 'https://example.com/demo/prompt-ops-kit' },
    ],
    tags: ['demo', 'prompt'],
    status: 'ready',
  };
  const product = await createProduct(store, productInput, 'agent');

  log('[1/4] 登记产物');
  log(`  id       : ${product.id}`);
  log(`  名称     : ${product.name}`);
  log(`  类型     : ${product.type}${product.labels?.type ? `（${product.labels.type}）` : ''}`);
  log(`  定价     : ${product.pricing.model} / ${money(product.pricing.amount, product.pricing.currency)}`);
  log(`  状态     : ${product.status}${product.labels?.status ? `（${product.labels.status}）` : ''}`);
  log('');

  // [2/4] 选择渠道并发布
  const channel = pickChannel(channels);
  const release = await publishProduct(
    store,
    product.id,
    { channelId: channel.id, notes: 'demo 端到端流程' },
    'agent',
  );

  log('[2/4] 发布到模拟渠道');
  log(`  渠道     : ${channel.name}（${channel.id}，mock=${channel.mock === true}）`);
  log(`  release  : ${release.id}`);
  log(`  状态     : ${release.status}${release.labels?.status ? `（${release.labels.status}）` : ''}`);
  log(`  外部链接 : ${release.externalUrl ?? '（无）'}`);
  log(`  说明     : ${release.message ?? ''}`);
  log('');

  // [3/4] 复核 + 确保有收入记录
  const releaseAfter = await getRelease(store, release.id);
  const stateAfterPublish = await getState(store);
  let revenue = (stateAfterPublish.revenue ?? []).find((row) => row.releaseId === release.id) ?? null;

  if (revenue === null && releaseAfter.status === 'published' && Number(releaseAfter.price?.amount ?? 0) > 0) {
    revenue = await recordRevenue(
      store,
      {
        releaseId: releaseAfter.id,
        productId: releaseAfter.productId,
        channelId: releaseAfter.channelId,
        amount: releaseAfter.price.amount,
        currency: releaseAfter.price.currency,
        model: releaseAfter.price.model,
        note: 'demo 补记（发布适配器未返回收入）',
      },
      'agent',
    );
  }

  log('[3/4] 发布复核');
  log(`  查询状态 : ${releaseAfter.status}`);
  log(`  收入记录 : ${revenue ? `${revenue.id} / ${money(revenue.amount, revenue.currency)}` : '（无，free 产品或适配器未返回收入）'}`);
  log('');

  // [4/4] 汇总
  const summary = await getRevenueSummary(store, {});
  const dashboard = await getDashboard(store, {});
  const state = await getState(store);

  const currency = summary.currency ?? state.meta?.currency ?? 'CNY';
  log('[4/4] 收入汇总');
  log(`  总额     : ${money(summary.total ?? 0, currency)}（${summary.count ?? 0} 笔）`);
  log('  按渠道   :');
  log(
    '    ' +
      formatList(
        summary.byChannel,
        (item) =>
          `${item.name ?? item.channelId} ${money(item.amount ?? item.revenue ?? 0, currency)}${
            typeof item.share === 'number' ? `（${Math.round(item.share * 100)}%）` : ''
          }`,
      ).replace(/\n/g, '\n    '),
  );
  log('  按变现   :');
  log(
    '    ' +
      formatList(
        summary.byModel,
        (item) =>
          `${item.label ?? item.model} ${money(item.amount ?? item.revenue ?? 0, currency)}（${item.count ?? 0} 笔）`,
      ).replace(/\n/g, '\n    '),
  );
  log('  按产品   :');
  log(
    '    ' +
      formatList(
        summary.byProduct,
        (item) => `${item.name ?? item.productId} ${money(item.amount ?? item.revenue ?? 0, currency)}`,
      ).replace(/\n/g, '\n    '),
  );
  log('');

  log('看板');
  const totals = dashboard.totals ?? {};
  log(
    `  产物 ${totals.products ?? '?'} | 待发布 ${totals.ready ?? '?'} | 已上架 ${totals.listed ?? '?'} | ` +
      `发布 ${totals.releases ?? '?'}（已发布 ${totals.published ?? 0} / 待审核 ${totals.pending ?? 0} / 失败 ${totals.failed ?? 0}）`,
  );
  log(`  收入 ${money(totals.revenue ?? 0, totals.currency ?? currency)}${totals.mixedCurrency ? '（混币，未换算）' : ''}`);
  const timeline = Array.isArray(dashboard.timeline)
    ? dashboard.timeline.filter((day) => Number(day.revenue ?? 0) !== 0).slice(-5)
    : [];
  if (timeline.length > 0) {
    log(`  最近有收入的日子：${timeline.map((day) => `${day.date} ${money(day.revenue, currency)}`).join(' | ')}`);
  }
  log('');

  log(line('-'));
  log(`演示完成：${product.id} → ${releaseAfter.id}（${releaseAfter.status}）`);
  log('提示：所有渠道发布与收入均为本地 mock，不代表真实上架或真实收款。');
  log(line('-'));

  if (createdTempDir && options.keep !== true) {
    await rm(dataDir, { recursive: true, force: true });
    log('临时数据目录已清理（用 --keep 可保留）。');
  }

  return {
    dataDir,
    createdTempDir,
    product,
    channel,
    release,
    releaseAfter,
    revenue,
    summary,
    dashboard,
    state,
  };
}

async function main() {
  const options = parseArgs(process.argv.slice(2));
  if (options.help) {
    printHelp();
    return;
  }
  await runDemo(options);
}

const invokedDirectly =
  typeof process.argv[1] === 'string' && import.meta.url === pathToFileURL(path.resolve(process.argv[1])).href;

if (invokedDirectly) {
  main().catch((error) => {
    console.error('demo 失败：', error instanceof Error ? error.message : error);
    if (error && typeof error === 'object' && 'code' in error) {
      console.error('错误码：', error.code);
    }
    process.exitCode = 1;
  });
}
