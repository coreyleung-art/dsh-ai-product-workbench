/**
 * 端到端测试：跑 scripts/demo.mjs 的完整流程（登记 → 发布 → 收入 → 看板），
 * 并断言发布记录、收入与看板数据一致且已落盘。
 *
 * 零第三方依赖，只用 node:test / node:assert 与临时目录。
 * 不启动 MCP 进程，直接调用 service（与 MCP / Host 工具同一个业务入口）。
 */
import assert from 'node:assert/strict';
import { mkdtemp, readFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import test from 'node:test';

import { runDemo } from '../scripts/demo.mjs';
import { Store } from '../lib/store.js';
import { publishProduct } from '../lib/service.js';

async function readDataFile(dataDir) {
  const text = await readFile(path.join(dataDir, 'data.json'), 'utf8');
  return JSON.parse(text);
}

test('e2e：登记 → 发布 → 收入汇总 → 看板', async (t) => {
  const dataDir = await mkdtemp(path.join(tmpdir(), 'aiwb-e2e-'));
  t.after(async () => {
    await rm(dataDir, { recursive: true, force: true });
  });

  const result = await runDemo({ dataDir, silent: true });

  // 1) 产物与发布
  assert.equal(result.createdTempDir, false, '显式传入的 dataDir 不应被当作临时目录');
  assert.match(result.product.id, /^prd_/, '产物 id 形如 prd_*');
  assert.equal(result.product.status, 'ready');
  assert.match(result.release.id, /^rel_/, '发布 id 形如 rel_*');
  assert.equal(result.releaseAfter.status, 'published', '发布应成功');
  assert.equal(result.releaseAfter.productId, result.product.id);
  assert.equal(result.releaseAfter.channelId, result.channel.id);
  assert.match(String(result.releaseAfter.externalUrl), /mock\.local/, '外部链接应为 mock 地址');

  // 2) 收入：发布流程内应有至少一笔与 release 关联的收入
  assert.ok(result.revenue, '应存在与 release 关联的收入记录');
  assert.match(result.revenue.id, /^rev_/);
  assert.equal(result.revenue.releaseId, result.releaseAfter.id);
  assert.equal(result.revenue.productId, result.product.id);
  assert.equal(result.revenue.amount, 99);
  assert.equal(result.revenue.currency, 'CNY');

  // 3) 收入汇总
  assert.ok(result.summary.total >= 99, '汇总总额应包含本次收入');
  assert.ok(result.summary.count >= 1);
  assert.ok(Array.isArray(result.summary.byChannel));
  assert.ok(result.summary.byChannel.some((row) => row.channelId === result.channel.id));
  assert.ok(Array.isArray(result.summary.byProduct));
  assert.ok(result.summary.byProduct.some((row) => row.productId === result.product.id));

  // 4) 看板
  const totals = result.dashboard.totals;
  assert.ok(totals.products >= 1);
  assert.ok(totals.releases >= 1);
  assert.ok(totals.published >= 1);
  assert.ok(totals.revenue >= 99);
  assert.ok(Array.isArray(result.dashboard.timeline));
  assert.ok(Array.isArray(result.dashboard.byChannel));
  assert.ok(Array.isArray(result.dashboard.byMonetization));
  assert.ok(Array.isArray(result.dashboard.byProduct));

  // 5) 状态视图里产品已上架
  const listed = result.state.products.find((product) => product.id === result.product.id);
  assert.ok(listed, 'state 中应有刚登记的产物');
  assert.equal(listed.status, 'listed', '发布成功后产物状态应为 listed');
  assert.ok(result.state.releases.some((release) => release.id === result.releaseAfter.id));
  assert.ok(result.state.revenue.some((row) => row.id === result.revenue.id));

  // 6) 落盘校验：data.json 里能看到同一条发布与收入
  const document = await readDataFile(dataDir);
  assert.ok(document.products.some((product) => product.id === result.product.id));
  assert.ok(document.releases.some((release) => release.id === result.releaseAfter.id));
  assert.ok(document.revenue.some((row) => row.id === result.revenue.id));
  assert.ok(
    document.activity.some((entry) => entry.targetId === result.releaseAfter.id),
    '发布应写入 activity 审计',
  );

  // 7) 幂等边界：同产物同渠道重复发布应被拒绝，且不产生第二条有效发布
  const store = new Store(dataDir);
  await assert.rejects(
    () => publishProduct(store, result.product.id, { channelId: result.channel.id }, 'agent'),
    (error) => {
      assert.equal(error.code, 'CONFLICT');
      return true;
    },
  );
});
