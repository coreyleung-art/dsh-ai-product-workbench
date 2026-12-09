/**
 * 演示数据种子。
 *
 * 仅在 data.json 不存在时由 Store 调用。日期使用相对时间（相对 now），
 * 保证任何一天运行都有“最近 30 天”的营收时间线，同时结构稳定便于测试。
 */

const DAY_MS = 24 * 60 * 60 * 1000;

function isValidDate(value) {
  return value instanceof Date && !Number.isNaN(value.getTime());
}

function at(base, daysAgo, hour = 9, minute = 30) {
  const date = new Date(base.getTime() - daysAgo * DAY_MS);
  date.setUTCHours(hour, minute, 0, 0);
  return date.toISOString();
}

/**
 * 构造演示 document。
 * @param {Date|string} [now] 可选基准时间，测试可注入固定时间。
 * @returns {object} 完整 document
 */
export function createSeedDocument(now = new Date()) {
  const base = now instanceof Date ? new Date(now.getTime()) : new Date(now);
  if (!isValidDate(base)) throw new TypeError('createSeedDocument: now 不是合法时间');

  const products = [
    {
      id: 'prd_1',
      name: 'VibeShip 上线发射台',
      type: 'ai_app',
      version: '1.2.0',
      description: '面向独立开发者的 Vibe Coding 上线工作台：从一句想法到可售卖产品的最后十公里。',
      pricing: { model: 'subscription', amount: 49, currency: 'CNY', interval: 'month' },
      assets: [
        { kind: 'url', label: '产品演示', value: 'https://example.com/vibeship/demo' },
        { kind: 'text', label: '核心卖点', value: '一句话生成落地页、定价页与收款链接' },
      ],
      status: 'listed',
      tags: ['vibe-coding', '独立开发', 'SaaS'],
      createdAt: at(base, 40, 10),
      updatedAt: at(base, 1, 10),
    },
    {
      id: 'prd_2',
      name: 'Cursor 提示词作战包',
      type: 'prompt_pack',
      version: '2.0.1',
      description: '120 条实战验证的 Cursor 规则、角色提示词与重构模板，覆盖从脚手架到上线。',
      pricing: { model: 'one_time', amount: 99, currency: 'CNY', interval: null },
      assets: [
        { kind: 'url', label: '示例页', value: 'https://example.com/cursor-prompt-pack' },
        { kind: 'text', label: '包含内容', value: '120 条提示词 + 18 个工作流模板' },
      ],
      status: 'listed',
      tags: ['prompt', 'cursor', '效率'],
      createdAt: at(base, 32, 9),
      updatedAt: at(base, 3, 16),
    },
    {
      id: 'prd_3',
      name: 'MCP 工具桥',
      type: 'mcp_server',
      version: '0.9.0',
      description: '把常用 SaaS 封装成 MCP 工具的桥接服务，支持 stdio 与 HTTP，开箱即用。',
      pricing: { model: 'freemium', amount: 0, currency: 'CNY', interval: null },
      assets: [
        { kind: 'url', label: '仓库', value: 'https://example.com/mcp-bridge' },
        { kind: 'text', label: '安装方式', value: 'npx mcp-bridge --stdio' },
      ],
      status: 'ready',
      tags: ['mcp', '工具', '开源'],
      createdAt: at(base, 12, 11),
      updatedAt: at(base, 2, 11),
    },
  ];

  const channels = [
    {
      id: 'gumroad',
      enabled: true,
      config: { storeUrl: 'https://mock.local/gumroad/vibeship-demo' },
      updatedAt: at(base, 20, 12),
    },
    {
      id: 'github-marketplace',
      enabled: true,
      config: {},
      updatedAt: at(base, 18, 12),
    },
    {
      id: 'direct-license',
      enabled: true,
      config: { licensePrefix: 'VIBE' },
      updatedAt: at(base, 10, 12),
    },
    {
      id: 'community-board',
      enabled: true,
      config: { boardUrl: 'https://mock.local/community/vibe-coding' },
      updatedAt: at(base, 5, 12),
    },
  ];

  const releases = [
    {
      id: 'rel_1',
      productId: 'prd_1',
      productName: 'VibeShip 上线发射台',
      productVersion: '1.2.0',
      channelId: 'gumroad',
      channelName: 'Gumroad',
      adapterId: 'gumroad',
      status: 'published',
      externalId: 'gum_seed_001',
      externalUrl: 'https://mock.local/gumroad/vibeship-1-2-0',
      message: '模拟发布成功',
      price: { model: 'subscription', amount: 49, currency: 'CNY' },
      notes: '首发渠道',
      operator: 'human',
      publishedAt: at(base, 12, 11),
      createdAt: at(base, 12, 8),
      updatedAt: at(base, 12, 11),
    },
    {
      id: 'rel_2',
      productId: 'prd_2',
      productName: 'Cursor 提示词作战包',
      productVersion: '2.0.1',
      channelId: 'github-marketplace',
      channelName: 'GitHub Marketplace',
      adapterId: 'github-marketplace',
      status: 'published',
      externalId: 'ghm_seed_001',
      externalUrl: 'https://mock.local/github-marketplace/cursor-prompt-pack',
      message: '模拟发布成功',
      price: { model: 'one_time', amount: 99, currency: 'CNY' },
      notes: '开发者渠道',
      operator: 'agent',
      publishedAt: at(base, 8, 14),
      createdAt: at(base, 8, 13),
      updatedAt: at(base, 8, 14),
    },
    {
      id: 'rel_3',
      productId: 'prd_1',
      productName: 'VibeShip 上线发射台',
      productVersion: '1.2.0',
      channelId: 'direct-license',
      channelName: 'Direct License',
      adapterId: 'direct-license',
      status: 'published',
      externalId: 'lic_seed_001',
      externalUrl: 'https://mock.local/license/VIBE-DEMO',
      message: '模拟授权码生成成功',
      price: { model: 'subscription', amount: 49, currency: 'CNY' },
      notes: '自有渠道',
      operator: 'human',
      publishedAt: at(base, 5, 10),
      createdAt: at(base, 5, 9),
      updatedAt: at(base, 5, 10),
    },
    {
      id: 'rel_4',
      productId: 'prd_3',
      productName: 'MCP 工具桥',
      productVersion: '0.9.0',
      channelId: 'community-board',
      channelName: 'Community Board',
      adapterId: 'community-board',
      status: 'failed',
      externalId: null,
      externalUrl: null,
      message: '社区频道审核接口超时（模拟）',
      price: { model: 'freemium', amount: 0, currency: 'CNY' },
      notes: '等待重试',
      operator: 'human',
      publishedAt: null,
      createdAt: at(base, 2, 8),
      updatedAt: at(base, 2, 9),
    },
  ];

  const revenue = [
    {
      id: 'rev_1',
      releaseId: 'rel_1',
      productId: 'prd_1',
      channelId: 'gumroad',
      amount: 49,
      currency: 'CNY',
      model: 'subscription',
      source: 'seed',
      occurredAt: at(base, 12, 10),
      note: '示例订单 #1',
    },
    {
      id: 'rev_2',
      releaseId: 'rel_1',
      productId: 'prd_1',
      channelId: 'gumroad',
      amount: 49,
      currency: 'CNY',
      model: 'subscription',
      source: 'seed',
      occurredAt: at(base, 10, 15),
      note: '示例订单 #2',
    },
    {
      id: 'rev_3',
      releaseId: 'rel_2',
      productId: 'prd_2',
      channelId: 'github-marketplace',
      amount: 99,
      currency: 'CNY',
      model: 'one_time',
      source: 'seed',
      occurredAt: at(base, 9, 11),
      note: '示例订单 #3',
    },
    {
      id: 'rev_4',
      releaseId: 'rel_2',
      productId: 'prd_2',
      channelId: 'github-marketplace',
      amount: 99,
      currency: 'CNY',
      model: 'one_time',
      source: 'seed',
      occurredAt: at(base, 6, 16),
      note: '示例订单 #4',
    },
    {
      id: 'rev_5',
      releaseId: 'rel_3',
      productId: 'prd_1',
      channelId: 'direct-license',
      amount: 49,
      currency: 'CNY',
      model: 'subscription',
      source: 'seed',
      occurredAt: at(base, 5, 12),
      note: '示例订单 #5',
    },
    {
      id: 'rev_6',
      releaseId: 'rel_2',
      productId: 'prd_2',
      channelId: 'github-marketplace',
      amount: 99,
      currency: 'CNY',
      model: 'one_time',
      source: 'seed',
      occurredAt: at(base, 3, 18),
      note: '示例订单 #6',
    },
    {
      id: 'rev_7',
      releaseId: 'rel_1',
      productId: 'prd_1',
      channelId: 'gumroad',
      amount: 49,
      currency: 'CNY',
      model: 'subscription',
      source: 'seed',
      occurredAt: at(base, 1, 9),
      note: '示例订单 #7',
    },
  ];

  const candidates = [
    {
      id: 'cand_1',
      name: '少数派 Matrix',
      url: 'https://sspai.com/matrix',
      kind: 'community',
      audience: '效率工具爱好者',
      monetization: ['one_time'],
      score: 4,
      note: '适合 Prompt 包首发',
      status: 'new',
      createdAt: at(base, 20, 10),
      updatedAt: at(base, 20, 10),
    },
    {
      id: 'cand_2',
      name: 'Product Hunt',
      url: 'https://www.producthunt.com',
      kind: 'community',
      audience: '全球独立开发者',
      monetization: ['one_time', 'subscription'],
      score: 5,
      note: 'AI 应用冷启动首选',
      status: 'researching',
      createdAt: at(base, 18, 11),
      updatedAt: at(base, 18, 11),
    },
    {
      id: 'cand_3',
      name: 'Lemon Squeezy',
      url: 'https://www.lemonsqueezy.com',
      kind: 'subscription',
      audience: '出海 SaaS 团队',
      monetization: ['one_time', 'subscription'],
      score: 4,
      note: '负责税务与订阅计费',
      status: 'new',
      createdAt: at(base, 15, 15),
      updatedAt: at(base, 15, 15),
    },
  ];

  const activity = [
    {
      id: 'act_seed_1',
      at: at(base, 40, 10),
      operator: 'human',
      action: 'product.create',
      targetId: 'prd_1',
      summary: '创建产品「VibeShip 上线发射台」',
    },
    {
      id: 'act_seed_2',
      at: at(base, 32, 9),
      operator: 'human',
      action: 'product.create',
      targetId: 'prd_2',
      summary: '创建产品「Cursor 提示词作战包」',
    },
    {
      id: 'act_seed_3',
      at: at(base, 12, 11),
      operator: 'human',
      action: 'release.publish',
      targetId: 'rel_1',
      summary: '发布「VibeShip 上线发射台」到 Gumroad（已发布）',
    },
    {
      id: 'act_seed_4',
      at: at(base, 12, 12),
      operator: 'human',
      action: 'product.create',
      targetId: 'prd_3',
      summary: '创建产品「MCP 工具桥」',
    },
    {
      id: 'act_seed_5',
      at: at(base, 8, 14),
      operator: 'agent',
      action: 'release.publish',
      targetId: 'rel_2',
      summary: '发布「Cursor 提示词作战包」到 GitHub Marketplace（已发布）',
    },
    {
      id: 'act_seed_6',
      at: at(base, 5, 10),
      operator: 'human',
      action: 'release.publish',
      targetId: 'rel_3',
      summary: '发布「VibeShip 上线发射台」到 Direct License（已发布）',
    },
    {
      id: 'act_seed_7',
      at: at(base, 2, 9),
      operator: 'human',
      action: 'release.failed',
      targetId: 'rel_4',
      summary: '发布「MCP 工具桥」到 Community Board 失败：社区频道审核接口超时（模拟）',
    },
  ];

  return {
    schemaVersion: 1,
    updatedAt: base.toISOString(),
    settings: { currency: 'CNY', demo: true, seedVersion: 1 },
    seq: { product: 3, release: 4, revenue: 7, candidate: 3 },
    products,
    channels,
    releases,
    revenue,
    candidates,
    activity,
  };
}
