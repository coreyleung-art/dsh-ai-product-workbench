/**
 * 自有授权直售模拟适配器。
 *
 * 生成模拟授权码与下载页链接，不访问网络。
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
    note: `Direct License 模拟首单：${product.name}`,
    model: price.model || 'one_time',
  };
}

export default {
  id: 'direct-license',
  name: 'Direct License',
  kind: 'direct',
  description: '在自有站点直售并签发授权码（模拟），不依赖第三方市场。',
  builtin: true,
  mock: true,
  monetization: ['one_time', 'subscription', 'usage'],
  capabilities: ['publish', 'revenue_sync'],
  configSchema: {
    type: 'object',
    properties: {
      licensePrefix: { type: 'string', title: '授权码前缀', default: 'AIWB' },
      downloadUrl: { type: 'string', title: '下载页地址' },
      accessTokenEnv: {
        type: 'string',
        title: '访问令牌环境变量名',
        default: 'DIRECT_LICENSE_TOKEN',
      },
    },
  },

  async publish({ product, release, config, env }) {
    if (config && config.simulateFailure === true) {
      throw new Error('Direct License 模拟发布失败（config.simulateFailure=true）');
    }
    const prefix = (config && typeof config.licensePrefix === 'string' && config.licensePrefix) || 'AIWB';
    const slug = `${slugify(product.name)}-${product.version}`;
    const licenseKey = `${prefix}-${slug.toUpperCase().replace(/-/g, '').slice(0, 12)}-${Date.now()
      .toString(36)
      .toUpperCase()}`;
    const hasToken = Boolean(env && env.DIRECT_LICENSE_TOKEN);
    return {
      status: 'published',
      externalId: `lic_${licenseKey.toLowerCase()}`,
      externalUrl: `https://mock.local/license/${licenseKey}`,
      message: hasToken ? '模拟授权码生成成功（已从环境变量检测到签名令牌）' : '模拟授权码生成成功',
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
        note: `Direct License 模拟续费 · ${release.id}`,
        model: price.model || 'one_time',
      },
    ];
  },
};
