#!/usr/bin/env node
/**
 * 把调研报告中的渠道候选写入工作台（幂等：按名称去重）。
 *
 * 用法：
 *   $env:AIWB_DATA_DIR = 'C:\Users\YOUR_USERNAME\.dsh\profiles\desktop\ai-product-workbench'
 *   node scripts/import-revenue-candidates.mjs
 *
 * 说明：只是候选池数据，不会接入真实支付，也不会改变已发布记录。
 */
import { createCandidate, listCandidates } from '../lib/service.js'
import { Store, resolveDataDir } from '../lib/store.js'

const CANDIDATES = [
  {
    name: 'Polar',
    url: 'https://polar.sh',
    kind: 'direct',
    audience: '开发者 / API / MCP 工具',
    monetization: ['one_time', 'subscription', 'usage'],
    score: 5,
    note: 'MoR；Starter 5%+50¢；Pro 3.8%+40¢；适合开发者工具与 license',
  },
  {
    name: 'Whop',
    url: 'https://whop.com',
    kind: 'community',
    audience: '社群 / 课程 / 软件会员',
    monetization: ['one_time', 'subscription'],
    score: 4,
    note: '卡 2.7%+30¢；可选 Billing 0.5% / Tax 2%；提现费另计',
  },
  {
    name: '小报童',
    url: 'https://xiaobot.net',
    kind: 'direct',
    audience: '中文付费专栏 / 小册读者',
    monetization: ['one_time', 'subscription'],
    score: 4,
    note: '平台 15% + 提现约 6% + 税；适合 Prompt 包/方法论小册',
  },
  {
    name: '知识星球',
    url: 'https://www.zsxq.com',
    kind: 'community',
    audience: '中文付费社群 / 答疑',
    monetization: ['subscription'],
    score: 4,
    note: '个人 20%/10% 阶梯 + 支付通道；企业 10%/5%；适合长期陪伴',
  },
  {
    name: '爱发电',
    url: 'https://afdian.com',
    kind: 'community',
    audience: '个人 IP / 赞助者',
    monetization: ['subscription', 'one_time'],
    score: 3,
    note: '总费率 6%，创作者 94%；适合持续赞助而非严格订阅',
  },
  {
    name: 'AppSumo',
    url: 'https://appsumo.com',
    kind: 'marketplace',
    audience: '终身交易买家 / 早期现金流',
    monetization: ['one_time'],
    score: 3,
    note: '分成需谈；Net 60；60 天退款；适合一次冲量，不适合长期主力',
  },
]

const dataDir = resolveDataDir(null)
const store = new Store(dataDir)
const existing = new Set((await listCandidates(store, {})).items.map((candidate) => candidate.name))
let added = 0
let skipped = 0
for (const candidate of CANDIDATES) {
  if (existing.has(candidate.name)) {
    skipped += 1
    continue
  }
  await createCandidate(store, candidate, 'agent')
  existing.add(candidate.name)
  added += 1
}
const total = (await listCandidates(store, {})).total
console.log(JSON.stringify({ ok: true, dataDir, added, skipped, total }, null, 2))
