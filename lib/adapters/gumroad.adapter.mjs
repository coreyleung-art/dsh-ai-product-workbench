/**
 * Gumroad 模拟适配器。
 *
 * 不访问网络；仅演示 publish / syncRevenue 契约。真实 token 只从 env 读取，
 * 不写入 data.json，也不在本文件出现任何密钥。
 */

function slugify(value) {
  return (
    String(value || 'product')
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-+|-+$/g, '') || 'product'
  );
}

function firstSaleRevenue(release, note) {
  const price = release && release.price;
  if (!price || typeof price.amount !== 'number' || price.amount <= 0) return undefined;
  return {
    amount: price.amount,
    currency: price.currency || 'CNY',
    occurredAt: new Date().toISOString(),
    note,
    model: price.model || 'one_time',
  };
}

export default {
  id: 'gumroad',
  name: 'Gumroad',
  kind: 'marketplace',
  description: '面向海外独立创作者的数字商品市场（模拟）。',
  builtin: true,
  mock: true,
  monetization: ['one_time', 'subscription'],
  capabilities: ['publish', 'revenue_sync'],
  configSchema: {
    type: 'object',
    properties: {
      storeUrl: { type: 'string', title: '店铺地址' },
      accessTokenEnv: {
        type: 'string',
        title: '访问令牌环境变量名',
        default: 'GUMROAD_ACCESS_TOKEN',
      },
    },
  },

  /**
   * 模拟发布。
   * @param {{product: object, release: object, config: object, env: object}} input
   */
  async publish({ product, release, config, env }) {
    if (config && config.simulateFailure === true) {
      throw new Error('Gumroad 模拟发布失败（config.simulateFailure=true）');
    }
    const hasToken = Boolean(env && env.GUMROAD_ACCESS_TOKEN);
    const slug = `${slugify(product.name)}-${product.version}`;
    return {
      status: 'published',
      externalId: `gum_${slug.replace(/-/g, '_')}_${Date.now().toString(36)}`,
      externalUrl: `https://mock.local/gumroad/${slug}`,
      message: hasToken ? '模拟发布成功（已从环境变量检测到访问令牌）' : '模拟发布成功',
      revenue: firstSaleRevenue(release, `Gumroad 模拟首单：${product.name}`),
    };
  },

  /**
   * 模拟营收同步：每次调用返回一条“本小时”的续费记录，便于去重。
   */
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
        note: `Gumroad 模拟续费 · ${release.id}`,
        model: price.model || 'one_time',
      },
    ];
  },
};
