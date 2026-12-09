/**
 * Community Board 模拟适配器（第 4 个内置适配器）。
 *
 * 用于证明“新增适配器不改核心”：service.js 只依赖适配器契约，
 * 该文件被自动发现后即可出现在 /channels 并支持发布。
 * 发布后进入 pending_review，且不提供 syncRevenue（能力缺口演示）。
 */

function slugify(value) {
  return (
    String(value || 'product')
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-+|-+$/g, '') || 'product'
  );
}

export default {
  id: 'community-board',
  name: 'Community Board',
  kind: 'community',
  description: '面向 AI 独立开发者的社区版块（模拟），发帖后进入人工审核。',
  builtin: true,
  mock: true,
  monetization: ['one_time', 'freemium'],
  capabilities: ['publish'],
  configSchema: {
    type: 'object',
    properties: {
      boardUrl: { type: 'string', title: '社区版块地址' },
      autoApprove: {
        type: 'boolean',
        title: '是否跳过审核（仅测试用）',
        default: false,
      },
    },
  },

  async publish({ product, release, config }) {
    if (config && config.simulateFailure === true) {
      throw new Error('Community Board 模拟发布失败（config.simulateFailure=true）');
    }
    const slug = `${slugify(product.name)}-${product.version}`;
    const autoApprove = Boolean(config && config.autoApprove === true);
    return {
      status: autoApprove ? 'published' : 'pending_review',
      externalId: `cmb_${slug.replace(/-/g, '_')}_${Date.now().toString(36)}`,
      externalUrl: `https://mock.local/community/posts/${slug}`,
      message: autoApprove
        ? '模拟发布成功（已跳过审核）'
        : '已提交社区版块，等待人工审核（模拟）',
    };
  },
};
