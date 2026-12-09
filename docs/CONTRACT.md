# AI 产品售卖工作台 — 实现契约（v1，冻结）

本文件是并行开发的唯一接口契约。**先读本文件，再写代码**。任何跨模块字段/函数改名，必须先改本文件并在团队消息里同步。

## 1. 目录与所有权

```
ai-product-workbench/
  package.json / cordis.patch.yml / index.js / icon.svg / locale/     Lead
  lib/model.js  store.js  seed.js  service.js  adapters.js  adapters/*   Backend
  bin/ai-product-workbench-mcp.mjs                                     Backend
  tests/core.test.mjs  tests/mcp.test.mjs                              Backend
  lib/http.js  lib/tools.js                                            Lead
  src/*  build.mjs  client.js                                          UI
  README.md  docs/ARCHITECTURE.md  docs/API.md  docs/ADAPTERS.md
  docs/ACCEPTANCE.md  skill/**  scripts/demo.mjs  .env.example
  mcp.example.json  tests/e2e.test.mjs                                 Docs
```

不修改别人 scope 内的文件。公共文件冲突由 Lead 合并。

## 2. 术语与枚举

```js
PRODUCT_TYPES = ['ai_app','skill','mcp_server','prompt_pack','template','dataset','other']
PRICING_MODELS = ['one_time','subscription','usage','freemium','free']
PRODUCT_STATUSES = ['draft','ready','listed','paused','archived']
RELEASE_STATUSES = ['queued','published','pending_review','failed','unlisted']
CANDIDATE_STATUSES = ['new','researching','accepted','rejected']
CURRENCIES = ['CNY','USD']
OPERATORS = ['human','agent']
```

中文展示名放在 `lib/model.js` 的 `LABELS` 导出中（UI 可以自己再映射，但服务端返回值里带 `labels` 更稳）。

## 3. 数据模型（持久化 `data.json`）

顶层：

```json
{
  "schemaVersion": 1,
  "updatedAt": "ISO",
  "settings": { "currency": "CNY", "demo": true, "seedVersion": 1 },
  "seq": { "product": 3, "release": 5, "revenue": 8, "candidate": 2 },
  "products": [],
  "channels": [],
  "releases": [],
  "revenue": [],
  "candidates": [],
  "activity": []
}
```

### Product

```json
{
  "id": "prd_...",
  "name": "Prompt Ops Kit",
  "type": "prompt_pack",
  "version": "1.0.0",
  "description": "……",
  "pricing": { "model": "one_time", "amount": 99, "currency": "CNY", "interval": null },
  "assets": [{ "kind": "url", "label": "演示页", "value": "https://example.com/demo" }],
  "status": "ready",
  "tags": ["prompt", "运营"],
  "createdAt": "ISO",
  "updatedAt": "ISO"
}
```

- `name` 必填 1–80 字符；`type`、`pricing.model`、`status` 必须在枚举内。
- `pricing.amount >= 0`；`free` 时 amount 必须为 0；`subscription` 时 `interval` 为 `month|year`，其余为 null。
- `assets[].kind` 为 `url|file|text`；`value` 必填。
- `version` 默认 `1.0.0`，只允许 `[0-9A-Za-z._+-]`，最长 24。
- 服务端返回时追加只读字段：`releaseCount`、`publishedCount`、`revenue`（数字）、`lastPublishedAt`。

### Channel（渠道）

渠道由适配器自动发现，不存表；`data.channels` 只存**覆盖配置**：

```json
{ "id": "gumroad", "enabled": true, "config": { "storeUrl": "..." }, "updatedAt": "ISO" }
```

对外 Channel 视图：

```json
{
  "id": "gumroad",
  "name": "Gumroad",
  "description": "……",
  "kind": "marketplace",
  "monetization": ["one_time","subscription"],
  "capabilities": ["publish","revenue_sync"],
  "builtin": true,
  "mock": true,
  "enabled": true,
  "config": {},
  "releaseCount": 1,
  "publishedCount": 1,
  "revenue": 299,
  "lastPublishedAt": "ISO|null"
}
```

### Release（发布记录）

```json
{
  "id": "rel_...",
  "productId": "prd_...",
  "productName": "（快照）",
  "productVersion": "1.0.0",
  "channelId": "gumroad",
  "channelName": "Gumroad",
  "adapterId": "gumroad",
  "status": "published",
  "externalId": "gum_...",
  "externalUrl": "https://mock.local/gumroad/...",
  "message": "模拟发布成功",
  "price": { "model": "one_time", "amount": 99, "currency": "CNY" },
  "notes": "",
  "operator": "human",
  "publishedAt": "ISO|null",
  "createdAt": "ISO",
  "updatedAt": "ISO"
}
```

状态机：`queued → published | pending_review | failed`；`failed → queued`（重试）；`published|pending_review|unlisted` 之间可 `unpublish`（→ `unlisted`）或 `republish`（→ `published`）。MVP 只要求 retry / unpublish。

### Revenue

```json
{
  "id": "rev_...",
  "releaseId": "rel_...",
  "productId": "prd_...",
  "channelId": "gumroad",
  "amount": 99,
  "currency": "CNY",
  "model": "one_time",
  "source": "seed|mock_sync|manual",
  "occurredAt": "ISO",
  "note": "示例订单"
}
```

### ChannelCandidate

```json
{
  "id": "cand_...",
  "name": "少数派 Matrix",
  "url": "https://sspai.com/matrix",
  "kind": "community",
  "audience": "效率工具爱好者",
  "monetization": ["one_time"],
  "score": 4,
  "note": "适合 Prompt 包首发",
  "status": "new",
  "createdAt": "ISO",
  "updatedAt": "ISO"
}
```

### Activity（审计）

```json
{ "id": "act_...", "at": "ISO", "operator": "human|agent", "action": "product.create", "targetId": "prd_...", "summary": "……" }
```

最多保留最近 200 条。

## 4. 适配器契约

文件命名：`lib/adapters/*.adapter.mjs`（内置）和外部目录 `AIWB_ADAPTER_DIR/*.adapter.mjs`。每个文件默认导出一个对象：

```js
export default {
  id: 'gumroad',                 // ^[a-z][a-z0-9-]{1,31}$
  name: 'Gumroad',
  kind: 'marketplace',           // marketplace|community|direct|subscription|api
  description: '……',
  builtin: true,                 // 外部适配器写 false
  mock: true,
  monetization: ['one_time','subscription'],
  capabilities: ['publish','revenue_sync'], // publish 必须；revenue_sync 可选
  configSchema: {                // 仅用于文档/UI 提示，可选
    type: 'object',
    properties: { storeUrl: { type: 'string', title: '店铺地址' } }
  },
  async publish({ product, release, config, env }) {
    // 必须返回：{ status: 'published'|'pending_review', externalId, externalUrl, message, revenue? }
    // revenue 可选：{ amount, currency, occurredAt, note, model }
  },
  async syncRevenue({ release, config, env }) {
    // 可选；返回 [{ amount, currency, occurredAt, note, model }]
  }
}
```

加载器（`lib/adapters.js`）：

```js
export async function loadAdapters(options = {}) // → Map<id, adapter>
export function channelViews(adapters, overrides, releases, revenue) // → Channel[]
export function findAdapter(adapters, id) // → adapter | null
```

- `loadAdapters` 扫描内置目录 + `options.adapterDir`（默认 `process.env.AIWB_ADAPTER_DIR`），按文件名排序，重复 id 抛错。
- 适配器 `id` 不能与已有重复；外部适配器加 `builtin:false`、`mock:true`。
- 内置示例：`gumroad.adapter.mjs`、`github-marketplace.adapter.mjs`、`direct-license.adapter.mjs`、`community-board.adapter.mjs`（第四个用于演示“新增适配器不改核心”）。
- 适配器内部不得 import `service.js` 或 `store.js`。

## 5. Store 契约

```js
// lib/store.js
export function resolveDataDir(ctx, config) // env AIWB_DATA_DIR > config.dataDir > <profile>/ai-product-workbench > ~/.dsh/ai-product-workbench
export class Store {
  constructor(dataDir)
  dataDir; file;
  read()                       // 返回规范化后的 document（首次自动 seed 并写盘）
  write(document)              // 原子写 + .bak
  mutate(fn)                   // 串行 read-modify-write，fn(draft) 可返回结果
}
export function getStore(ctx, config) // per-dataDir 单例
export function createInMemoryStore(document) // 测试用：{ read, write, mutate }，不落盘
```

`data.json` 使用 UTF-8、2 空格缩进、末尾换行；写临时文件后 rename；旧版本保留 `data.json.bak`。

## 6. Service 契约（唯一业务入口）

`lib/service.js` 全部导出 async 函数，第一个参数是 store，最后可选 `operator`。抛 `ApiError(code, message)`，`code ∈ VALIDATION|NOT_FOUND|CONFLICT|INTERNAL`。

```js
export async function getState(store)                   // { meta, products, channels, releases, revenue, candidates, dashboard, suggestions, activity }
export async function listProducts(store, query = {})    // { items, total }
export async function getProduct(store, id)              // Product
export async function createProduct(store, input, operator = 'human')   // Product
export async function updateProduct(store, id, input, operator = 'human') // Product
export async function deleteProduct(store, id, operator = 'human')     // { deleted:true, id, removedReleases, removedRevenue }
export async function listChannels(store)               // Channel[]
export async function publishProduct(store, productId, input, operator = 'human')
  // input: { channelId, price?, notes? }
  // → Release（含状态）
export async function listReleases(store, query = {})    // { items, total }
export async function getRelease(store, id)              // Release
export async function retryRelease(store, id, operator = 'human')       // Release
export async function unpublishRelease(store, id, operator = 'human')   // Release
export async function syncChannel(store, channelId, operator = 'human') // { channelId, added, revenue }
export async function recordRevenue(store, input, operator = 'human')   // Revenue
export async function getDashboard(store, query = {})    // Dashboard
export async function getRevenueSummary(store, query = {}) // { total, currency, byChannel, byModel, byProduct, count }
export async function listCandidates(store, query = {})  // { items, total }
export async function createCandidate(store, input, operator = 'human') // Candidate
export async function updateCandidate(store, id, input, operator = 'human') // Candidate
export async function deleteCandidate(store, id, operator = 'human')    // { deleted:true, id }
export async function suggestChannels(store, query = {}) // { items, gaps, basedOn }
```

### Dashboard 形状

```json
{
  "totals": {
    "products": 2, "ready": 1, "listed": 1,
    "releases": 3, "published": 2, "pending": 0, "failed": 0,
    "revenue": 398, "currency": "CNY"
  },
  "byChannel": [{ "channelId":"gumroad","name":"Gumroad","releases":2,"published":1,"revenue":299,"share":0.75 }],
  "byMonetization": [{ "model":"one_time","label":"一次性买断","revenue":398,"count":3, "share":1 }],
  "byProduct": [{ "productId":"prd_1","name":"…","releases":2,"revenue":299 }],
  "recentReleases": [],
  "timeline": [{ "date":"2026-11-01","revenue":99 }]
}
```

`timeline` 返回最近 30 天（缺日补 0）；币种混用时按 `settings.currency` 展示，MVP 不做汇率换算，混币时 `totals.mixedCurrency=true`。

### 发布规则

1. 查 product、channel（适配器存在且 enabled）。
2. 若同 product+channel 已有 `published` 或 `pending_review`，返回 409 `CONFLICT`，提示先 unpublish。
3. 创建 release（`queued`），调用 `adapter.publish`。
4. 成功：release 置 `published|pending_review`，写 `publishedAt`、`externalId`、`externalUrl`；产品置 `listed`。
5. 异常/返回 failed：release 置 `failed`，`message` 带错误；不改变产品状态。
6. 可选 `revenue` 立即写入 revenue 表，`source:'mock_sync'`。
7. 写 activity，返回完整 release。

### 建议算法（确定性、可解释）

`suggestChannels` 基于：产品类型、已覆盖渠道 kind/monetization、候选表、适配器缺口。返回：

```json
{
  "basedOn": { "productId": "prd_1", "productType": "prompt_pack", "existingChannels": ["gumroad"] },
  "gaps": ["缺少社区型渠道", "缺少订阅制渠道"],
  "items": [{ "name":"少数派 Matrix","kind":"community","url":"https://sspai.com/matrix","monetization":["one_time"],"score":4,"reason":"……","source":"rule|adapter|candidate" }]
}
```

至少 4 条规则，固定顺序，便于测试。

## 7. HTTP API

前缀 `/ai-product-workbench/api`。非 GET 必须带请求头 `x-ai-product-workbench: 1`，否则 403 `WRITE_PROTECTED`。写操作可选 `x-ai-product-workbench-operator: agent`。

| Method | Path | Body | 返回 |
|---|---|---|---|
| GET | `/health` | – | `{ ok, version, dataDir }` |
| GET | `/state` | – | `getState` |
| GET | `/products` | – | `{ ok, items, total }` |
| POST | `/products` | ProductInput | `{ ok, product }` 201 |
| GET | `/products/:id` | – | `{ ok, product }` |
| PUT | `/products/:id` | Partial<ProductInput> | `{ ok, product }` |
| DELETE | `/products/:id` | – | `{ ok, ...deleteResult }` |
| POST | `/products/:id/publish` | `{ channelId, notes? }` | `{ ok, release }` |
| GET | `/channels` | – | `{ ok, items }` |
| POST | `/channels/:id/sync` | – | `{ ok, ...syncResult }` |
| GET | `/releases` | query `productId,channelId,status` | `{ ok, items, total }` |
| GET | `/releases/:id` | – | `{ ok, release }` |
| POST | `/releases/:id/retry` | – | `{ ok, release }` |
| POST | `/releases/:id/unpublish` | – | `{ ok, release }` |
| GET | `/revenue` | query `from,to,channelId` | `{ ok, ...getRevenueSummary }` |
| POST | `/revenue` | RevenueInput | `{ ok, revenue }` |
| GET | `/dashboard` | query `from,to` | `{ ok, dashboard }` |
| GET | `/candidates` | – | `{ ok, items, total }` |
| POST | `/candidates` | CandidateInput | `{ ok, candidate }` 201 |
| PATCH | `/candidates/:id` | Partial<CandidateInput> | `{ ok, candidate }` |
| DELETE | `/candidates/:id` | – | `{ ok, deleted, id }` |
| GET | `/suggestions` | query `productId` | `{ ok, ...suggestChannels }` |

错误统一：`{ ok:false, code, error }`，HTTP 状态 400/404/409/500。请求体上限 1MB。GET 允许无 CSRF 头。

## 8. MCP 工具（stdio，NDJSON JSON-RPC 2.0）

服务器信息：`{ name:'ai-product-workbench', version:'1.0.0' }`，协议版本支持 `2025-06-18`、`2025-03-26`、`2024-11-05`（取客户端交集，否则最新）。

工具名与参数（全部 `inputSchema` 必须 `additionalProperties:false`）：

1. `aiwb_workbench_state` — `{}`，返回 counts/channels/products/release 摘要。
2. `aiwb_product_register` — `{ name*, type, version?, description?, pricing?, assets?, tags? }`。
3. `aiwb_product_update` — `{ productId*, patch{...} }`。
4. `aiwb_product_delete` — `{ productId*, confirm:true }`（未 confirm 返回错误）。
5. `aiwb_channel_list` — `{}`。
6. `aiwb_channel_publish` — `{ productId*, channelId*, notes? }`。
7. `aiwb_publish_status` — `{ releaseId? , productId?, channelId? }`（至少一个筛选；无筛选返回最近 20 条）。
8. `aiwb_revenue_summary` — `{ from?, to?, channelId? }`。
9. `aiwb_channel_suggest` — `{ productId?, limit? }`。
10. `aiwb_channel_candidate_add` — `{ name*, url?, kind?, audience?, monetization?, score?, note? }`。
11. `aiwb_channel_candidate_update` — `{ candidateId*, patch{...} }`。

工具结果：`content:[{type:'text',text:JSON.stringify(result,null,2)}]`；业务错误也放 text 并 `isError:true`（MCP 客户端能读）。

CLI 参数：`--selftest` 输出工具数量与数据目录；`--check` 只输出配置状态（不含密钥）；`--help`。默认启动 stdio。

## 9. DSH Host 工具（lib/tools.js）

与 MCP 同名、同 schema、同 service。直接 `ctx.tools.register({ name, description, parameters, output, execute })`，`execute(args)` 返回对象。Preset `ai-product-seller` 挂载。

## 10. 配置与环境变量

| 变量 | 用途 | 默认 |
|---|---|---|
| `AIWB_DATA_DIR` | 数据目录（Host 与 MCP 共用时必配） | 见 store |
| `AIWB_ADAPTER_DIR` | 外部适配器目录 | 空 |
| `AIWB_CURRENCY` | 展示币种 | `CNY` |
| `AIWB_MCP_DEBUG` | `1` 时 stderr 打日志 | 空 |

**任何密钥（渠道 token、店铺 key）只能来自环境变量，不写入 data.json / 代码 / 示例。** 适配器通过 `env` 参数读取。

## 11. 验收映射

- AC1：UI 新增/编辑/删除 → `/products` CRUD。
- AC2：MCP register + publish + summary → 同 dataDir 的 `/state` 可见。
- AC3：SKILL.md 的 3 步流程可被智能体执行。
- AC4：新增 `*.adapter.mjs` 到 `lib/adapters/` 或 `AIWB_ADAPTER_DIR` → `/channels` 自动出现，可发布。

## 12. 代码风格

- ESM，`.mjs`/`.js`，Node ≥ 18，无第三方依赖（除 DSH/React 由宿主提供）。
- 中文注释可，标识符英文。
- 所有导出函数有 JSDoc 简述；错误信息中文；金额数字不做字符串化。
- 时间统一 ISO 8601 字符串（`new Date().toISOString()`）。
- 不写真实渠道 token；示例 URL 用 `https://example.com` 或 `https://mock.local`。
