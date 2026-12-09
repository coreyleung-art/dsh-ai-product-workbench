/**
 * MCP 服务器测试：握手、tools/list、工具调用闭环、错误处理与 CLI。
 */

import test from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import os from 'node:os';
import path from 'node:path';
import fs from 'node:fs/promises';
import { PassThrough } from 'node:stream';
import { fileURLToPath } from 'node:url';

import {
  LATEST_PROTOCOL_VERSION,
  SERVER_INFO,
  SUPPORTED_PROTOCOL_VERSIONS,
  TOOL_DEFS,
  createMcpServer,
} from '../bin/ai-product-workbench-mcp.mjs';
import { createInMemoryStore } from '../lib/store.js';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const BIN = path.join(HERE, '..', 'bin', 'ai-product-workbench-mcp.mjs');
const EXPECTED_TOOLS = [
  'aiwb_workbench_state',
  'aiwb_product_register',
  'aiwb_product_update',
  'aiwb_product_delete',
  'aiwb_channel_list',
  'aiwb_channel_publish',
  'aiwb_publish_status',
  'aiwb_revenue_summary',
  'aiwb_channel_suggest',
  'aiwb_channel_candidate_add',
  'aiwb_channel_candidate_update',
];

function setup() {
  const store = createInMemoryStore();
  const server = createMcpServer({ store });
  return { store, server };
}

async function rpc(server, id, method, params) {
  return server.handle({ jsonrpc: '2.0', id, method, params });
}

async function callTool(server, name, args) {
  const response = await rpc(server, 1, 'tools/call', { name, arguments: args });
  assert.ok(response && response.result, JSON.stringify(response));
  return response.result;
}

function parseResult(result) {
  assert.equal(result.content[0].type, 'text');
  return JSON.parse(result.content[0].text);
}

test('mcp: initialize / notifications / ping / 未知方法', async () => {
  const { server } = setup();

  const init = await rpc(server, 'init-1', 'initialize', {
    protocolVersion: '2025-03-26',
    capabilities: {},
    clientInfo: { name: 'test-client', version: '1.0.0' },
  });
  assert.equal(init.jsonrpc, '2.0');
  assert.equal(init.id, 'init-1');
  assert.equal(init.result.protocolVersion, '2025-03-26');
  assert.deepEqual(init.result.serverInfo, SERVER_INFO);
  assert.deepEqual(init.result.capabilities, { tools: { listChanged: false } });

  const fallback = await rpc(server, 'init-2', 'initialize', {
    protocolVersion: '1999-01-01',
  });
  assert.equal(fallback.result.protocolVersion, LATEST_PROTOCOL_VERSION);
  assert.ok(SUPPORTED_PROTOCOL_VERSIONS.includes(fallback.result.protocolVersion));

  const notification = await rpc(server, undefined, 'notifications/initialized', {});
  assert.equal(notification, null);

  const ping = await rpc(server, 3, 'ping');
  assert.deepEqual(ping.result, {});

  const unknown = await rpc(server, 4, 'unknown/method');
  assert.equal(unknown.error.code, -32601);
  assert.match(unknown.error.message, /未知方法/);

  const invalid = await server.handle(null);
  assert.equal(invalid.error.code, -32600);

  const badJson = await server.handleLine('{not-json');
  assert.equal(badJson.error.code, -32700);
  assert.equal(badJson.id, null);
});

test('mcp: tools/list 包含 11 个工具且 schema 完整', async () => {
  const { server } = setup();
  const response = await rpc(server, 2, 'tools/list');
  const tools = response.result.tools;
  assert.equal(tools.length, 11);
  assert.deepEqual(tools.map((tool) => tool.name), EXPECTED_TOOLS);
  assert.deepEqual(tools.map((tool) => tool.name).sort(), [...EXPECTED_TOOLS].sort());
  for (const tool of tools) {
    assert.equal(typeof tool.description, 'string');
    assert.ok(tool.description.length > 0);
    assert.equal(tool.inputSchema.type, 'object');
    assert.equal(tool.inputSchema.additionalProperties, false);
    assert.ok(Array.isArray(tool.inputSchema.required));
    assert.equal(typeof tool.inputSchema.properties, 'object');
  }
  const byName = new Map(tools.map((tool) => [tool.name, tool]));
  assert.deepEqual(byName.get('aiwb_product_register').inputSchema.required, ['name']);
  assert.deepEqual(byName.get('aiwb_product_delete').inputSchema.required, ['productId', 'confirm']);
  assert.deepEqual(byName.get('aiwb_product_update').inputSchema.required, ['productId', 'patch']);
  assert.deepEqual(byName.get('aiwb_channel_publish').inputSchema.required, [
    'productId',
    'channelId',
  ]);
  assert.deepEqual(TOOL_DEFS.map((tool) => tool.name), EXPECTED_TOOLS);
});

test('mcp: register → publish → summary → state 闭环', async () => {
  const { server } = setup();

  const register = await callTool(server, 'aiwb_product_register', {
    name: 'MCP 闭环产品',
    type: 'ai_app',
    version: '2.1.0',
    description: '通过 MCP 注册的产品',
    pricing: { model: 'one_time', amount: 88, currency: 'CNY' },
  });
  const product = parseResult(register);
  assert.equal(register.isError, undefined);
  assert.match(product.id, /^prd_\d+$/);
  assert.equal(product.name, 'MCP 闭环产品');
  assert.equal(product.status, 'draft');

  const publish = await callTool(server, 'aiwb_channel_publish', {
    productId: product.id,
    channelId: 'gumroad',
    notes: 'MCP 首发',
  });
  const release = parseResult(publish);
  assert.equal(release.status, 'published');
  assert.match(release.externalId, /^gum_/);
  assert.equal(release.notes, 'MCP 首发');

  const summary = parseResult(
    await callTool(server, 'aiwb_revenue_summary', {}),
  );
  assert.equal(summary.total, 581);
  assert.equal(summary.count, 8);

  const status = parseResult(
    await callTool(server, 'aiwb_publish_status', { productId: product.id }),
  );
  assert.equal(status.total, 1);
  assert.equal(status.items[0].status, 'published');

  const recent = parseResult(await callTool(server, 'aiwb_publish_status', {}));
  assert.ok(recent.total >= 1);
  assert.ok(recent.items.length <= 20);

  const state = parseResult(await callTool(server, 'aiwb_workbench_state', {}));
  assert.equal(state.counts.products, 4);
  assert.equal(state.counts.releases, 5);
  assert.equal(state.counts.published, 4);
  assert.equal(state.counts.revenueTotal, 581);
  assert.equal(state.counts.channels, 4);
  assert.ok(state.products.some((item) => item.id === product.id && item.status === 'listed'));
  assert.ok(state.channels.some((channel) => channel.id === 'gumroad'));
  assert.ok(state.releases.length <= 5);
  assert.ok(state.dashboard);
  assert.ok(Array.isArray(state.suggestions));

  const channels = parseResult(await callTool(server, 'aiwb_channel_list', {}));
  assert.equal(channels.total, 4);
  assert.ok(channels.items.every((channel) => channel.capabilities.includes('publish')));

  const suggestions = parseResult(
    await callTool(server, 'aiwb_channel_suggest', { productId: product.id, limit: 2 }),
  );
  assert.equal(suggestions.items.length, 2);
  assert.equal(suggestions.basedOn.productId, product.id);

  const candidate = parseResult(
    await callTool(server, 'aiwb_channel_candidate_add', {
      name: 'MCP 候选渠道',
      url: 'https://example.com/mcp-channel',
      kind: 'community',
      score: 4,
      monetization: ['one_time'],
    }),
  );
  assert.match(candidate.id, /^cand_\d+$/);

  const updatedCandidate = parseResult(
    await callTool(server, 'aiwb_channel_candidate_update', {
      candidateId: candidate.id,
      patch: { status: 'researching', score: 5 },
    }),
  );
  assert.equal(updatedCandidate.status, 'researching');
  assert.equal(updatedCandidate.score, 5);

  const updatedProduct = parseResult(
    await callTool(server, 'aiwb_product_update', {
      productId: product.id,
      patch: { name: 'MCP 闭环产品 v2', status: 'paused' },
    }),
  );
  assert.equal(updatedProduct.name, 'MCP 闭环产品 v2');
  assert.equal(updatedProduct.status, 'paused');

  const deleted = parseResult(
    await callTool(server, 'aiwb_product_delete', { productId: product.id, confirm: true }),
  );
  assert.equal(deleted.deleted, true);
  assert.equal(deleted.removedReleases, 1);

  const finalState = parseResult(await callTool(server, 'aiwb_workbench_state', {}));
  assert.equal(finalState.counts.products, 3);
});

test('mcp: 业务错误与 schema 校验返回 isError', async () => {
  const { server } = setup();

  const missingName = await callTool(server, 'aiwb_product_register', {
    type: 'ai_app',
  });
  assert.equal(missingName.isError, true);
  const missingNameBody = parseResult(missingName);
  assert.equal(missingNameBody.ok, false);
  assert.equal(missingNameBody.code, 'VALIDATION');
  assert.match(missingNameBody.error, /name/);

  const badType = await callTool(server, 'aiwb_product_register', {
    name: 'x',
    type: 'not-a-type',
  });
  assert.equal(badType.isError, true);
  assert.equal(parseResult(badType).code, 'VALIDATION');

  const extraArg = await callTool(server, 'aiwb_channel_list', { extra: true });
  assert.equal(extraArg.isError, true);
  assert.equal(parseResult(extraArg).code, 'VALIDATION');

  const notFound = await callTool(server, 'aiwb_channel_publish', {
    productId: 'prd_missing',
    channelId: 'gumroad',
  });
  assert.equal(notFound.isError, true);
  assert.equal(parseResult(notFound).code, 'NOT_FOUND');

  const noConfirm = await callTool(server, 'aiwb_product_delete', {
    productId: 'prd_1',
  });
  assert.equal(noConfirm.isError, true);
  assert.equal(parseResult(noConfirm).code, 'VALIDATION');

  const falseConfirm = await callTool(server, 'aiwb_product_delete', {
    productId: 'prd_1',
    confirm: false,
  });
  assert.equal(falseConfirm.isError, true);
  assert.equal(parseResult(falseConfirm).code, 'VALIDATION');

  const unknownTool = await rpc(server, 9, 'tools/call', {
    name: 'aiwb_not_exists',
    arguments: {},
  });
  assert.equal(unknownTool.error.code, -32602);

  const invalidJson = await server.handleLine('{"jsonrpc":"2.0",');
  assert.equal(invalidJson.error.code, -32700);
});

test('mcp: NDJSON 批量请求按序串行响应（通知不占响应）', async () => {
  const store = createInMemoryStore();
  const input = new PassThrough();
  let buffer = '';
  let resolveDone;
  let timeoutTimer = null;
  const done = new Promise((resolve) => {
    resolveDone = resolve;
  });
  const timeout = new Promise((_, reject) => {
    timeoutTimer = setTimeout(() => reject(new Error('等待批量响应超时')), 5000);
  });
  const output = {
    write(chunk) {
      buffer += String(chunk);
      if ((buffer.match(/\n/g) || []).length >= 6) resolveDone();
    },
  };
  const server = createMcpServer({ store, input, output });
  server.start();

  const batch = [
    { jsonrpc: '2.0', id: 1, method: 'initialize', params: { protocolVersion: '2025-06-18' } },
    { jsonrpc: '2.0', method: 'notifications/initialized' },
    {
      jsonrpc: '2.0',
      id: 2,
      method: 'tools/call',
      params: { name: 'aiwb_product_register', arguments: { name: '顺序注册产品', type: 'ai_app' } },
    },
    {
      jsonrpc: '2.0',
      id: 3,
      method: 'tools/call',
      params: {
        name: 'aiwb_product_update',
        arguments: { productId: 'prd_2', patch: { description: '顺序更新' } },
      },
    },
    {
      jsonrpc: '2.0',
      id: 4,
      method: 'tools/call',
      params: {
        name: 'aiwb_channel_publish',
        arguments: { productId: 'prd_3', channelId: 'community-board' },
      },
    },
    {
      jsonrpc: '2.0',
      id: 5,
      method: 'tools/call',
      params: { name: 'aiwb_publish_status', arguments: { productId: 'prd_3' } },
    },
    {
      jsonrpc: '2.0',
      id: 6,
      method: 'tools/call',
      params: { name: 'aiwb_revenue_summary', arguments: {} },
    },
  ];
  input.write(`${batch.map((message) => JSON.stringify(message)).join('\n')}\n`);
  input.end();

  try {
    await Promise.race([done, timeout]);
  } finally {
    clearTimeout(timeoutTimer);
  }
  server.stop();

  const responses = buffer
    .trim()
    .split(/\r?\n/)
    .filter(Boolean)
    .map((line) => JSON.parse(line));
  assert.deepEqual(
    responses.map((response) => response.id),
    [1, 2, 3, 4, 5, 6],
    '响应必须与请求 id 同序',
  );
  assert.equal(responses[0].result.protocolVersion, '2025-06-18');

  const release = JSON.parse(responses[3].result.content[0].text);
  assert.equal(release.id, 'rel_5');
  assert.equal(release.status, 'pending_review');

  const status = JSON.parse(responses[4].result.content[0].text);
  assert.ok(status.total >= 2, 'publish_status 必须看到刚创建的 rel_5');
  assert.ok(status.items.some((item) => item.id === 'rel_5'));

  const summary = JSON.parse(responses[5].result.content[0].text);
  assert.equal(summary.total, 493);
});

/**
 * 在 Windows 沙箱下不能用管道捕获子进程输出（spawn EPERM），
 * 因此这里把 stdin/stdout/stderr 指向临时文件描述符，仍然验证真实 CLI。
 */
async function runCli(args, { env, stdinText } = {}) {
  const dir = await fs.mkdtemp(path.join(os.tmpdir(), 'aiwb-mcp-cli-'));
  const outFile = path.join(dir, 'stdout.txt');
  const errFile = path.join(dir, 'stderr.txt');
  const outHandle = await fs.open(outFile, 'w');
  const errHandle = await fs.open(errFile, 'w');
  let inHandle = null;
  let inputFd = 'ignore';
  try {
    if (stdinText !== undefined) {
      const inFile = path.join(dir, 'stdin.txt');
      await fs.writeFile(inFile, stdinText, 'utf8');
      inHandle = await fs.open(inFile, 'r');
      inputFd = inHandle.fd;
    }
    const result = spawnSync(process.execPath, [BIN, ...args], {
      cwd: path.join(HERE, '..'),
      env,
      stdio: [inputFd, outHandle.fd, errHandle.fd],
    });
    await outHandle.close();
    await errHandle.close();
    if (inHandle) await inHandle.close();
    inHandle = null;
    const stdout = await fs.readFile(outFile, 'utf8');
    const stderr = await fs.readFile(errFile, 'utf8');
    return { status: result.status, error: result.error, stdout, stderr };
  } finally {
    await outHandle.close().catch(() => {});
    await errHandle.close().catch(() => {});
    if (inHandle) await inHandle.close().catch(() => {});
    await fs.rm(dir, { recursive: true, force: true }).catch(() => {});
  }
}

test('mcp: --selftest / --check / --help / 默认 stdio', async (t) => {
  const dir = await fs.mkdtemp(path.join(os.tmpdir(), 'aiwb-mcp-data-'));
  t.after(() => fs.rm(dir, { recursive: true, force: true }));
  const env = {
    ...process.env,
    AIWB_DATA_DIR: dir,
    AIWB_ADAPTER_DIR: '',
    AIWB_MCP_DEBUG: '',
  };

  const selftest = await runCli(['--selftest'], { env });
  assert.equal(selftest.status, 0, selftest.stderr);
  const selftestJson = JSON.parse(selftest.stdout);
  assert.equal(selftestJson.ok, true);
  assert.equal(selftestJson.toolCount, 11);
  assert.equal(selftestJson.adapterCount, 4);
  assert.equal(selftestJson.dataDir, path.resolve(dir));

  const check = await runCli(['--check'], { env });
  assert.equal(check.status, 0, check.stderr);
  const checkJson = JSON.parse(check.stdout);
  assert.equal(checkJson.name, 'ai-product-workbench');
  assert.equal(checkJson.toolCount, 11);
  assert.equal(checkJson.dataDir, path.resolve(dir));
  assert.equal(checkJson.adapterDir, null);
  assert.equal(JSON.stringify(checkJson).includes('secret'), false);

  const help = await runCli(['--help'], { env });
  assert.equal(help.status, 0, help.stderr);
  assert.match(help.stdout, /用法/);
  assert.match(help.stdout, /--selftest/);

  const stdio = await runCli([], {
    env,
    stdinText: '{"jsonrpc":"2.0","id":1,"method":"ping"}\n',
  });
  assert.equal(stdio.status, 0, stdio.stderr);
  const lines = stdio.stdout.trim().split(/\r?\n/).filter(Boolean);
  assert.equal(lines.length, 1);
  const response = JSON.parse(lines[0]);
  assert.equal(response.id, 1);
  assert.deepEqual(response.result, {});
});
