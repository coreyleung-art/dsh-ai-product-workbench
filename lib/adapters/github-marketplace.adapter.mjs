/**
 * GitHub Marketplace 模拟适配器。
 *
 * 适合面向开发者的 AI 应用 / MCP Server；不访问网络。
 */

function slugify(value) {
  return (
    String(value || 'product')
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-+|-+$/g, '') || 'product'
  );
}

function firstSaleRevenue(product, release) {
  const price = release && release.price;
  if (!price || typeof price.amount !== 'number' || price.amount <= 0) return undefined;
  return {
    amount: price.amount,
    currency: price.currency || 'CNY',
    occurredAt: new Date().toISOString(),
    note: `GitHub Marketplace 模拟首单：${product.name}`,
    model: price.model || 'one_time',
  };
}

export default {
  id: 'github-marketplace',
  name: 'GitHub Marketplace',
  kind: 'marketplace',
  description: '面向开发者的 GitHub 应用市场（模拟），适合 MCP Server 与 AI 开发工具。',
  builtin: true,
  mock: true,
  monetization: ['one_time', 'subscription'],
  capabilities: ['publish', 'revenue_sync'],
  configSchema: {
    type: 'object',
    properties: {
      owner: { type: 'string', title: 'GitHub 组织/用户名' },
      accessTokenEnv: {
        type: 'string',
        title: '访问令牌环境变量名',
        default: 'GITHUB_MARKETPLACE_TOKEN',
      },
    },
  },

  async publish({ product, release, config, env }) {
    if (config && config.simulateFailure === true) {
      throw new Error('GitHub Marketplace 模拟发布失败（config.simulateFailure=true）');
    }
    const owner = (config && config.owner) || 'vibe-coding-labs';
    const slug = `${slugify(product.name)}-${product.version}`;
    const hasToken = Boolean(env && env.GITHUB_MARKETPLACE_TOKEN);
    return {
      status: 'published',
      externalId: `ghm_${slug.replace(/-/g, '_')}_${Date.now().toString(36)}`,
      externalUrl: `https://mock.local/github-marketplace/${owner}/${slug}`,
      message: hasToken ? '模拟上架成功（已从环境变量检测到访问令牌）' : '模拟上架成功',
      revenue: firstSaleRevenue(product, release),
    };
  },

  async syncRevenue({ release }) {
    const price = release && release.price;
    if (!price || typeof price.amount !== 'number' || price.amount <= 0) return [];
    const bucket = new Date();
    bucket.setUTCMinutes(0, 0, 0);
    return [
      {
        amount: price.amount,
        currency: price.currency || 'CNY',
        occurredAt: bucket.toISOString(),
        note: `GitHub Marketplace 模拟续费 · ${release.id}`,
        model: price.model || 'one_time',
      },
    ];
  },
};
