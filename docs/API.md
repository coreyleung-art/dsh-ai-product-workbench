# API 参考（HTTP / MCP / DSH 工具）

三层接口共用同一套业务函数（`lib/service.js`）与数据结构。**字段定义以 [CONTRACT.md](CONTRACT.md) 为唯一真源**；本页给请求/响应示例与调用方式。

## 0. 通用约定

### 0.1 Base URL

```text
http://127.0.0.1:<DSH_PORT>/ai-product-workbench/api
```

`<DSH_PORT>` 以当前 DSH 会话的 Web GUI 端口为准。文中示例统一用 `http://127.0.0.1:60459`，请替换成你的实际端口。

### 0.2 写保护（CSRF）

- 所有 **非 GET** 请求必须带请求头：

```http
x-ai-product-workbench: 1
```

- 缺失时返回 **403**：

```json
{ "ok": false, "code": "WRITE_PROTECTED", "error": "缺少写保护请求头" }
```

- 可选的假名操作者头（写入审计）：

```http
x-ai-product-workbench-operator: agent
```

允许值 `human`（默认）或 `agent`。

### 0.3 请求与响应

- 请求体：`Content-Type: application/json`，上限 **1MB**，超限拒绝。
- 成功响应统一带 `ok: true`；列表响应带 `items` 与 `total`。
- 时间一律 ISO 8601 字符串；金额是数字，不做字符串化。
- 金额币种在 `pricing.currency` / `revenue.currency` / `settings.currency` 中。

### 0.4 错误形状

```json
{ "ok": false, "code": "VALIDATION", "error": "产品名称需为 1–80 个字符" }
```

| `code` | HTTP | 含义 |
|---|---|---|
| `VALIDATION` | 400 | 字段缺失、枚举越界、金额为负、版本号非法等 |
| `NOT_FOUND` | 404 | 产物 / 发布 / 渠道 / 候选不存在 |
| `CONFLICT` | 409 | 同产物同渠道已有 `published` 或 `pending_review` 发布；渠道已停用；状态不允许该操作 |
| `WRITE_PROTECTED` | 403 | 非 GET 缺少 `x-ai-product-workbench: 1` |
| `INTERNAL` | 500 | 写盘失败、适配器加载/发布异常等未归类错误 |

> 适配器发布失败时，HTTP 返回 **500 `INTERNAL`**。当前 HTTP 适配层只返回 `code` / `error`，**不包含** `details`；对应的 release 已被标记为 `failed`，用 `GET /releases?productId=...&status=failed` 或面板找到它后 `retry`。

---

## 1. HTTP API

### 1.1 路由总表

| 方法 | 路径 | Body / Query | 成功响应 |
|---|---|---|---|
| GET | `/health` | – | `{ ok, version, dataDir }` |
| GET | `/state` | – | `getState` 全量视图 |
| GET | `/products` | query `q,type,status,tag,sort,limit,offset` | `{ ok, items, total }` |
| POST | `/products` | `ProductInput` | `{ ok, product }`，201 |
| GET | `/products/:id` | – | `{ ok, product }` |
| PUT | `/products/:id` | `Partial<ProductInput>` | `{ ok, product }` |
| DELETE | `/products/:id` | – | `{ ok, deleted, id, removedReleases, removedRevenue }` |
| POST | `/products/:id/publish` | `{ channelId, price?, notes? }` | `{ ok, release }`；失败 500 + release `failed` |
| GET | `/channels` | – | `{ ok, items }` |
| POST | `/channels/:id/sync` | – | `{ ok, channelId, added, revenue, currency }` |
| GET | `/releases` | query `productId, channelId, status, limit, offset` | `{ ok, items, total }` |
| GET | `/releases/:id` | – | `{ ok, release }` |
| POST | `/releases/:id/retry` | – | `{ ok, release }` |
| POST | `/releases/:id/unpublish` | – | `{ ok, release }` |
| GET | `/revenue` | query `from, to, channelId, productId` | `{ ok, total, currency, count, mixedCurrency, byChannel, byModel, byProduct }` |
| POST | `/revenue` | `RevenueInput` | `{ ok, revenue }`，201 |
| GET | `/dashboard` | query `from, to` | `{ ok, dashboard }` |
| GET | `/candidates` | query `status, kind, q, limit, offset` | `{ ok, items, total }` |
| POST | `/candidates` | `CandidateInput` | `{ ok, candidate }`，201 |
| PATCH | `/candidates/:id` | `Partial<CandidateInput>` | `{ ok, candidate }` |
| DELETE | `/candidates/:id` | – | `{ ok, deleted, id }` |
| GET | `/suggestions` | query `productId, limit` | `{ ok, basedOn, gaps, items }` |

### 1.2 输入字段速查

**ProductInput**

```json
{
  "name": "Prompt Ops Kit",
  "type": "prompt_pack",
  "version": "1.0.0",
  "description": "把重复的运营文案整理成可复用模板。",
  "pricing": { "model": "one_time", "amount": 99, "currency": "CNY", "interval": null },
  "assets": [{ "kind": "url", "label": "演示页", "value": "https://example.com/demo" }],
  "status": "ready",
  "tags": ["prompt", "运营"]
}
```

约束（详见契约 §3）：

- `name` 必填，1–80 字符；`type` ∈ `ai_app | skill | mcp_server | prompt_pack | template | dataset | other`。
- `pricing.model` ∈ `one_time | subscription | usage | freemium | free`；`amount >= 0`。
- `free` 时 `amount` 必须为 0；`subscription` 时 `interval` 为 `month | year`，其余模式为 `null`。
- `assets[].kind` ∈ `url | file | text`，`value` 必填。
- `version` 默认 `1.0.0`，只允许 `[0-9A-Za-z._+-]`，最长 24。
- `status` ∈ `draft | ready | listed | paused | archived`。
- `currency` ∈ `CNY | USD`。

**RevenueInput**

```json
{
  "releaseId": "rel_...",
  "productId": "prd_...",
  "channelId": "gumroad",
  "amount": 99,
  "currency": "CNY",
  "model": "one_time",
  "occurredAt": "2026-11-05T00:00:00.000Z",
  "note": "示例订单"
}
```

**CandidateInput**

```json
{
  "name": "少数派 Matrix",
  "url": "https://sspai.com/matrix",
  "kind": "community",
  "audience": "效率工具爱好者",
  "monetization": ["one_time"],
  "score": 4,
  "note": "适合 Prompt 包首发",
  "status": "new"
}
```

### 1.3 健康检查

```powershell
Invoke-RestMethod http://127.0.0.1:60459/ai-product-workbench/api/health
```

```json
{ "ok": true, "version": "1.0.0", "dataDir": "C:\\Users\\YOUR_USERNAME\\.dsh\\profiles\\desktop\\ai-product-workbench" }
```

### 1.4 全量状态

```powershell
Invoke-RestMethod http://127.0.0.1:60459/ai-product-workbench/api/state
```

```json
{
  "ok": true,
  "meta": {
    "schemaVersion": 1,
    "updatedAt": "2026-11-05T00:00:00.000Z",
    "currency": "CNY",
    "demo": true,
    "seedVersion": 1,
    "version": "1.0.0",
    "dataDir": "C:\\Users\\YOUR_USERNAME\\.dsh\\profiles\\desktop\\ai-product-workbench"
  },
  "products": [],
  "channels": [],
  "releases": [],
  "revenue": [],
  "candidates": [],
  "dashboard": {},
  "suggestions": {},
  "activity": []
}
```

> `getState` 不返回 `counts` 字段；计数请读 `dashboard.totals`（产物数、发布数、收入等）。`activity` 为倒序（最近在前）。

### 1.5 产物 CRUD

**新增**

```powershell
$body = @'
{
  "name": "Prompt Ops Kit",
  "type": "prompt_pack",
  "version": "1.0.0",
  "description": "把重复的运营文案整理成可复用模板。",
  "pricing": { "model": "one_time", "amount": 99, "currency": "CNY", "interval": null },
  "assets": [{ "kind": "url", "label": "演示页", "value": "https://example.com/demo" }],
  "status": "ready",
  "tags": ["prompt", "运营"]
}
'@
Invoke-RestMethod -Method Post `
  -Uri http://127.0.0.1:60459/ai-product-workbench/api/products `
  -Headers @{ 'x-ai-product-workbench' = '1'; 'x-ai-product-workbench-operator' = 'agent' } `
  -ContentType 'application/json' -Body $body
```

```bash
curl -s -X POST http://127.0.0.1:60459/ai-product-workbench/api/products \
  -H 'x-ai-product-workbench: 1' \
  -H 'x-ai-product-workbench-operator: agent' \
  -H 'Content-Type: application/json' \
  -d '{"name":"Prompt Ops Kit","type":"prompt_pack","version":"1.0.0","pricing":{"model":"one_time","amount":99,"currency":"CNY","interval":null},"status":"ready"}'
```

响应（201）：

```json
{
  "ok": true,
  "product": {
    "id": "prd_1",
    "name": "Prompt Ops Kit",
    "type": "prompt_pack",
    "version": "1.0.0",
    "description": "把重复的运营文案整理成可复用模板。",
    "pricing": { "model": "one_time", "amount": 99, "currency": "CNY", "interval": null },
    "assets": [{ "kind": "url", "label": "演示页", "value": "https://example.com/demo" }],
    "status": "ready",
    "tags": ["prompt", "运营"],
    "createdAt": "2026-11-05T00:00:00.000Z",
    "updatedAt": "2026-11-05T00:00:00.000Z",
    "labels": {
      "type": "提示词包",
      "status": "待发布",
      "pricingModel": "一次性买断",
      "currency": "人民币"
    },
    "releaseCount": 0,
    "publishedCount": 0,
    "revenue": 0,
    "lastPublishedAt": null
  }
}
```

> 服务端会给 Product 追加只读字段 `labels`、`releaseCount`、`publishedCount`、`revenue`、`lastPublishedAt`；Release 追加 `labels.status`；Candidate 追加 `labels.status` / `labels.kind`。这些都是派生字段，不接受写入。

**列表 / 详情 / 更新 / 删除**

```powershell
# 列表：q 关键词、type/status/tag 过滤、sort=updated|created|name、limit/offset 分页
Invoke-RestMethod 'http://127.0.0.1:60459/ai-product-workbench/api/products'
Invoke-RestMethod 'http://127.0.0.1:60459/ai-product-workbench/api/products?status=ready&type=prompt_pack&limit=20'
Invoke-RestMethod 'http://127.0.0.1:60459/ai-product-workbench/api/products/prd_1'

$patch = '{"status":"paused","tags":["prompt"]}'
Invoke-RestMethod -Method Put `
  -Uri http://127.0.0.1:60459/ai-product-workbench/api/products/prd_1 `
  -Headers @{ 'x-ai-product-workbench' = '1' } `
  -ContentType 'application/json' -Body $patch

Invoke-RestMethod -Method Delete `
  -Uri http://127.0.0.1:60459/ai-product-workbench/api/products/prd_1 `
  -Headers @{ 'x-ai-product-workbench' = '1' }
```

删除响应：

```json
{ "ok": true, "deleted": true, "id": "prd_1", "removedReleases": 2, "removedRevenue": 3 }
```

> 删除会级联移除该产物的发布记录与收入。执行前请确认；Agent 侧必须显式 `confirm: true`。

### 1.6 发布

```powershell
$body = '{"channelId":"gumroad","notes":"首发"}'
Invoke-RestMethod -Method Post `
  -Uri http://127.0.0.1:60459/ai-product-workbench/api/products/prd_1/publish `
  -Headers @{ 'x-ai-product-workbench' = '1' } `
  -ContentType 'application/json' -Body $body
```

响应：

```json
{
  "ok": true,
  "release": {
    "id": "rel_1",
    "productId": "prd_1",
    "productName": "Prompt Ops Kit",
    "productVersion": "1.0.0",
    "channelId": "gumroad",
    "channelName": "Gumroad",
    "adapterId": "gumroad",
    "status": "published",
    "externalId": "gum_ab12cd",
    "externalUrl": "https://mock.local/gumroad/gum_ab12cd",
    "message": "模拟发布成功",
    "price": { "model": "one_time", "amount": 99, "currency": "CNY" },
    "notes": "首发",
    "operator": "human",
    "publishedAt": "2026-11-05T00:00:00.000Z",
    "createdAt": "2026-11-05T00:00:00.000Z",
    "updatedAt": "2026-11-05T00:00:00.000Z"
  }
}
```

重复发布（同产物同渠道已有 `published` / `pending_review`）→ **409**：

```json
{ "ok": false, "code": "CONFLICT", "error": "产品「Prompt Ops Kit」已在渠道「Gumroad」发布或待审核，请先下架后再发布" }
```

渠道被停用（`data.channels[].enabled === false`）→ **409 `CONFLICT`**：`{ "ok": false, "code": "CONFLICT", "error": "渠道「Gumroad」已停用" }`。

适配器抛错或返回非法结果 → **500 `INTERNAL`**；该 release 已置为 `failed`，产品状态不变。用 `GET /releases?status=failed` 找到它后 `POST /releases/:id/retry`。

成功发布（含 `pending_review`）会把产品状态推进为 `listed`。`price` 可选，用于覆盖本次发布价格（默认取产品 `pricing`）。

### 1.7 渠道

```powershell
Invoke-RestMethod 'http://127.0.0.1:60459/ai-product-workbench/api/channels'
```

```json
{
  "ok": true,
  "items": [
    {
      "id": "gumroad",
      "name": "Gumroad",
      "description": "海外数字商品市场（本地模拟）",
      "kind": "marketplace",
      "monetization": ["one_time", "subscription"],
      "capabilities": ["publish", "revenue_sync"],
      "builtin": true,
      "mock": true,
      "enabled": true,
      "config": {},
      "configSchema": {
        "type": "object",
        "properties": {
          "storeUrl": { "type": "string", "title": "店铺地址" },
          "accessTokenEnv": { "type": "string", "title": "访问令牌环境变量名", "default": "GUMROAD_ACCESS_TOKEN" }
        }
      },
      "releaseCount": 1,
      "publishedCount": 1,
      "revenue": 99,
      "lastPublishedAt": "2026-11-05T00:00:00.000Z"
    }
  ]
}
```

> `configSchema` 只用于面板/文档提示，服务端不做 JSON Schema 校验。渠道定义来自适配器，`config` 来自 `data.channels` 覆盖项。

同步渠道收入（仅对支持 `revenue_sync` 的模拟渠道有效）：

```powershell
Invoke-RestMethod -Method Post `
  -Uri http://127.0.0.1:60459/ai-product-workbench/api/channels/gumroad/sync `
  -Headers @{ 'x-ai-product-workbench' = '1' }
```

```json
{ "ok": true, "channelId": "gumroad", "added": 1, "revenue": 99, "currency": "CNY" }
```

- 只同步该渠道下 `published` 的 release；按 `releaseId + occurredAt + amount + note` 去重。
- 渠道不支持 `revenue_sync` → **400 `VALIDATION`**：`渠道「…」不支持营收同步`。

### 1.8 发布记录

```powershell
Invoke-RestMethod 'http://127.0.0.1:60459/ai-product-workbench/api/releases?productId=prd_1&status=published'
Invoke-RestMethod 'http://127.0.0.1:60459/ai-product-workbench/api/releases/rel_1'

Invoke-RestMethod -Method Post `
  -Uri http://127.0.0.1:60459/ai-product-workbench/api/releases/rel_1/retry `
  -Headers @{ 'x-ai-product-workbench' = '1' }

Invoke-RestMethod -Method Post `
  -Uri http://127.0.0.1:60459/ai-product-workbench/api/releases/rel_1/unpublish `
  -Headers @{ 'x-ai-product-workbench' = '1' }
```

`retry` 仅对 `failed` 有意义（其他状态返回 409 `CONFLICT`）；失败会重新标记 `failed` 并返回 500。`unpublish` 把 `published / pending_review` 置为 `unlisted`；若该产物没有其他 `published` 记录且状态为 `listed`，会回退为 `ready`。列表支持 `limit` / `offset` 分页（默认 100，最大 500）。

### 1.9 收入

```powershell
Invoke-RestMethod 'http://127.0.0.1:60459/ai-product-workbench/api/revenue?from=2026-11-01&to=2026-11-30&channelId=gumroad'
```

```json
{
  "ok": true,
  "total": 99,
  "currency": "CNY",
  "count": 1,
  "mixedCurrency": false,
  "byChannel": [{ "channelId": "gumroad", "name": "Gumroad", "amount": 99, "count": 1, "share": 1 }],
  "byModel": [{ "model": "one_time", "label": "一次性买断", "amount": 99, "count": 1, "share": 1 }],
  "byProduct": [{ "productId": "prd_1", "name": "Prompt Ops Kit", "amount": 99, "count": 1, "share": 1 }]
}
```

手工记一笔收入：

```powershell
$body = '{"releaseId":"rel_1","productId":"prd_1","channelId":"gumroad","amount":99,"currency":"CNY","model":"one_time","note":"线下成交"}'
Invoke-RestMethod -Method Post `
  -Uri http://127.0.0.1:60459/ai-product-workbench/api/revenue `
  -Headers @{ 'x-ai-product-workbench' = '1' } `
  -ContentType 'application/json' -Body $body
```

响应 **201**：`{ "ok": true, "revenue": { "id": "rev_...", "amount": 99, "source": "manual", ... } }`。`releaseId`、`productId`、`channelId` 至少提供一个；给了 `releaseId` 时会从 release 推导产物与渠道。

### 1.10 看板

```powershell
Invoke-RestMethod 'http://127.0.0.1:60459/ai-product-workbench/api/dashboard?from=2026-11-01&to=2026-11-30'
```

```json
{
  "ok": true,
  "dashboard": {
    "totals": {
      "products": 2, "ready": 1, "listed": 1,
      "releases": 3, "published": 2, "pending": 0, "failed": 0,
      "revenue": 398, "currency": "CNY"
    },
    "byChannel": [{ "channelId": "gumroad", "name": "Gumroad", "releases": 2, "published": 1, "revenue": 299, "share": 0.75 }],
    "byMonetization": [{ "model": "one_time", "label": "一次性买断", "revenue": 398, "count": 3, "share": 1 }],
    "byProduct": [{ "productId": "prd_1", "name": "Prompt Ops Kit", "releases": 2, "revenue": 299 }],
    "recentReleases": [],
    "timeline": [{ "date": "2026-11-01", "revenue": 99 }],
    "range": { "from": "2026-11-01T00:00:00.000Z", "to": "2026-11-30T00:00:00.000Z" }
  }
}
```

`timeline` 覆盖查询范围（默认最近 30 天，最多 366 天），缺日补 0；`totals` 里还会带 `mixedCurrency`。混币时按 `settings.currency` 展示，**不做汇率换算**。`recentReleases` 最多 5 条。`byChannel` 会包含已有发布/收入但适配器已不存在的渠道。

### 1.11 渠道候选

```powershell
$body = '{"name":"少数派 Matrix","url":"https://sspai.com/matrix","kind":"community","audience":"效率工具爱好者","monetization":["one_time"],"score":4,"note":"适合 Prompt 包首发"}'
Invoke-RestMethod -Method Post `
  -Uri http://127.0.0.1:60459/ai-product-workbench/api/candidates `
  -Headers @{ 'x-ai-product-workbench' = '1' } `
  -ContentType 'application/json' -Body $body

Invoke-RestMethod -Method Patch `
  -Uri http://127.0.0.1:60459/ai-product-workbench/api/candidates/cand_1 `
  -Headers @{ 'x-ai-product-workbench' = '1' } `
  -ContentType 'application/json' -Body '{"status":"accepted","score":5}'

Invoke-RestMethod -Method Delete `
  -Uri http://127.0.0.1:60459/ai-product-workbench/api/candidates/cand_1 `
  -Headers @{ 'x-ai-product-workbench' = '1' }
```

### 1.12 渠道建议

```powershell
Invoke-RestMethod 'http://127.0.0.1:60459/ai-product-workbench/api/suggestions?productId=prd_1'
```

```json
{
  "ok": true,
  "basedOn": { "productId": "prd_1", "productType": "prompt_pack", "existingChannels": ["gumroad"] },
  "gaps": ["缺少社区型渠道", "缺少订阅制渠道"],
  "items": [
    {
      "name": "少数派 Matrix",
      "kind": "community",
      "url": "https://sspai.com/matrix",
      "monetization": ["one_time"],
      "score": 4,
      "reason": "产品类型匹配社区型渠道",
      "source": "candidate"
    }
  ]
}
```

---

## 2. MCP 服务器

### 2.1 传输与握手

- 命令：`node bin/ai-product-workbench-mcp.mjs`
- 传输：**stdio**，stdout 只输出 NDJSON JSON-RPC 2.0，日志走 stderr（`AIWB_MCP_DEBUG=1` 时）。
- 服务器信息：`{ "name": "ai-product-workbench", "version": "1.0.0" }`。
- 协议版本：支持 `2025-06-18`、`2025-03-26`、`2024-11-05`，取客户端交集，否则用最新。
- 工具结果统一为：

```json
{ "content": [{ "type": "text", "text": "{\n  \"ok\": true\n}" }] }
```

业务错误也放在 text 中，并带 `"isError": true`，便于 MCP 客户端展示。

### 2.2 初始化

```json
{"jsonrpc":"2.0","id":1,"method":"initialize","params":{"protocolVersion":"2025-06-18","capabilities":{},"clientInfo":{"name":"demo","version":"1.0.0"}}}
```

```json
{"jsonrpc":"2.0","id":1,"result":{"protocolVersion":"2025-06-18","capabilities":{"tools":{"listChanged":false}},"serverInfo":{"name":"ai-product-workbench","version":"1.0.0"}}}
```

列出工具：

```json
{"jsonrpc":"2.0","id":2,"method":"tools/list","params":{}}
```

调用工具：

```json
{"jsonrpc":"2.0","id":3,"method":"tools/call","params":{"name":"aiwb_workbench_state","arguments":{}}}
```

### 2.3 工具清单与 schema

所有工具的 `inputSchema` 均为 `type:"object"` 且 `additionalProperties:false`。带 `*` 为必填。

| # | 工具 | 参数 |
|---|---|---|
| 1 | `aiwb_workbench_state` | `{}` |
| 2 | `aiwb_product_register` | `{ name*, type, version?, description?, pricing?, assets?, tags? }` |
| 3 | `aiwb_product_update` | `{ productId*, patch{...} }` |
| 4 | `aiwb_product_delete` | `{ productId*, confirm:true }` |
| 5 | `aiwb_channel_list` | `{}` |
| 6 | `aiwb_channel_publish` | `{ productId*, channelId*, notes? }` |
| 7 | `aiwb_publish_status` | `{ releaseId?, productId?, channelId? }` |
| 8 | `aiwb_revenue_summary` | `{ from?, to?, channelId? }` |
| 9 | `aiwb_channel_suggest` | `{ productId?, limit? }` |
| 10 | `aiwb_channel_candidate_add` | `{ name*, url?, kind?, audience?, monetization?, score?, note? }` |
| 11 | `aiwb_channel_candidate_update` | `{ candidateId*, patch{...} }` |

补充约束（来自实际 `inputSchema`）：

- `pricing` 对象必须有 `model` 与 `amount`；`interval` 仅 `subscription` 用。
- `aiwb_product_register` **不接受** `status`（新产物状态由服务端按默认/后续 update 决定）；`aiwb_product_update.patch` 才接受 `status`。
- `aiwb_product_delete` 的 schema 只强制 `productId`，但实现要求 `confirm === true`，否则返回 `VALIDATION`（`isError:true`）。
- `score` 范围 0–5；`aiwb_channel_suggest.limit` 为 1–20（默认 6）。
- 所有 `inputSchema` 都是 `additionalProperties:false`。

### 2.4 每个工具的调用示例

**1）`aiwb_workbench_state`**

```json
{"jsonrpc":"2.0","id":10,"method":"tools/call","params":{"name":"aiwb_workbench_state","arguments":{}}}
```

返回（text 内为 JSON）：

```json
{
  "counts": { "products": 3, "channels": 4, "releases": 4, "published": 3, "pending": 0, "failed": 1, "revenueRows": 7, "revenueTotal": 493, "candidates": 3 },
  "currency": "CNY",
  "products": [],
  "channels": [],
  "releases": [],
  "dashboard": { "products": 3, "ready": 1, "listed": 2, "releases": 4, "published": 3, "pending": 0, "failed": 1, "revenue": 493, "currency": "CNY", "mixedCurrency": false },
  "suggestions": [],
  "dataDir": "C:\\Users\\YOUR_USERNAME\\.dsh\\ai-product-workbench"
}
```

用于每次会话开头「先查现状」。MCP 与 Host 都返回 `counts`；Host 的 `dashboard` 是完整 Dashboard 对象，MCP 的 `dashboard` 是 totals。

**2）`aiwb_product_register`**

```json
{"jsonrpc":"2.0","id":11,"method":"tools/call","params":{"name":"aiwb_product_register","arguments":{
  "name":"Prompt Ops Kit",
  "type":"prompt_pack",
  "version":"1.0.0",
  "description":"把重复的运营文案整理成可复用模板。",
  "pricing":{"model":"one_time","amount":99,"currency":"CNY"},
  "assets":[{"kind":"url","label":"演示页","value":"https://example.com/demo"}],
  "tags":["prompt","运营"]
}}}
```

返回 `product`（含 `id`、派生字段 `releaseCount` / `publishedCount` / `revenue` / `lastPublishedAt`）。新产物默认 `status:"draft"`；要发布前准备就绪，需另调 `aiwb_product_update` 传 `patch.status:"ready"`。

> 注意：MCP 的 `pricing.interval` 只接受 `"month"` / `"year"`。`one_time` 等非订阅模式**不要传 `interval: null`**（schema 会当成类型错误），直接省略即可。

**3）`aiwb_product_update`**

```json
{"jsonrpc":"2.0","id":12,"method":"tools/call","params":{"name":"aiwb_product_update","arguments":{
  "productId":"prd_1",
  "patch":{"status":"ready","pricing":{"model":"one_time","amount":129,"currency":"CNY"}}
}}}
```

`patch` 只传要改的字段；未传字段保持不变。`pricing` 是部分对象，但不能传 `interval: null`（省略即可）。

**4）`aiwb_product_delete`**

```json
{"jsonrpc":"2.0","id":13,"method":"tools/call","params":{"name":"aiwb_product_delete","arguments":{
  "productId":"prd_1",
  "confirm":true
}}}
```

未传 `confirm:true` 时返回错误（`isError:true`），不会删除。

**5）`aiwb_channel_list`**

```json
{"jsonrpc":"2.0","id":14,"method":"tools/call","params":{"name":"aiwb_channel_list","arguments":{}}}
```

返回 `{ items: Channel[], total }`，含 `enabled`、`capabilities`、`monetization`、`mock`、`configSchema`。

**6）`aiwb_channel_publish`**

```json
{"jsonrpc":"2.0","id":15,"method":"tools/call","params":{"name":"aiwb_channel_publish","arguments":{
  "productId":"prd_1",
  "channelId":"gumroad",
  "notes":"首发"
}}}
```

返回完整 `release`；同产物同渠道重复发布返回 `CONFLICT` 文本与 `isError:true`。

**7）`aiwb_publish_status`**

按 release：

```json
{"jsonrpc":"2.0","id":16,"method":"tools/call","params":{"name":"aiwb_publish_status","arguments":{"releaseId":"rel_1"}}}
```

按产物 + 渠道：

```json
{"jsonrpc":"2.0","id":17,"method":"tools/call","params":{"name":"aiwb_publish_status","arguments":{"productId":"prd_1","channelId":"gumroad"}}}
```

不传筛选时返回最近 20 条：

```json
{"jsonrpc":"2.0","id":18,"method":"tools/call","params":{"name":"aiwb_publish_status","arguments":{}}}
```

返回统一为 `{ items: Release[], total }`：

- `releaseId` → `items` 为 0 或 1 条；
- `productId` / `channelId` → 过滤后的列表（最多 20 条）；
- 不传 → 最近 20 条。

> Host 版 `aiwb_publish_status` 传 `releaseId` 时返回 `{ release }`，并额外支持 `status` / `limit`；MCP 版没有 `status` / `limit` 参数。

**8）`aiwb_revenue_summary`**

```json
{"jsonrpc":"2.0","id":19,"method":"tools/call","params":{"name":"aiwb_revenue_summary","arguments":{
  "from":"2026-11-01",
  "to":"2026-11-30",
  "channelId":"gumroad"
}}}
```

返回 `{ total, currency, count, mixedCurrency, byChannel, byModel, byProduct }`；不做汇率换算，`mixedCurrency` 表示存在非展示币种收入。

**9）`aiwb_channel_suggest`**

```json
{"jsonrpc":"2.0","id":20,"method":"tools/call","params":{"name":"aiwb_channel_suggest","arguments":{
  "productId":"prd_1",
  "limit":5
}}}
```

返回 `{ basedOn, gaps, items }`；规则确定性、可解释，`source` ∈ `rule | adapter | candidate`。

**10）`aiwb_channel_candidate_add`**

```json
{"jsonrpc":"2.0","id":21,"method":"tools/call","params":{"name":"aiwb_channel_candidate_add","arguments":{
  "name":"少数派 Matrix",
  "url":"https://sspai.com/matrix",
  "kind":"community",
  "audience":"效率工具爱好者",
  "monetization":["one_time"],
  "score":4,
  "note":"适合 Prompt 包首发"
}}}
```

**11）`aiwb_channel_candidate_update`**

```json
{"jsonrpc":"2.0","id":22,"method":"tools/call","params":{"name":"aiwb_channel_candidate_update","arguments":{
  "candidateId":"cand_1",
  "patch":{"status":"accepted","score":5}
}}}
```

### 2.5 CLI 自检

```powershell
node bin/ai-product-workbench-mcp.mjs --selftest   # 工具数量 + 数据目录
node bin/ai-product-workbench-mcp.mjs --check      # 只输出配置状态（不含密钥）
node bin/ai-product-workbench-mcp.mjs --help
```

---

## 3. DSH Host 工具

安装 bundle 后，preset `ai-product-seller`（「AI 产品售卖管家」）挂载了与 MCP 同名、同 service 的 Host 工具：

**与 MCP 对齐的 11 个**

```text
aiwb_workbench_state
aiwb_product_register
aiwb_product_update
aiwb_product_delete
aiwb_channel_list
aiwb_channel_publish
aiwb_publish_status
aiwb_revenue_summary
aiwb_channel_suggest
aiwb_channel_candidate_add
aiwb_channel_candidate_update
```

**Host 额外的 2 个只读辅助工具**

```text
aiwb_product_list            # 按 status/type/q/limit 搜索产物，返回精简列表
aiwb_channel_candidate_list  # 按 status/q 列出渠道候选
```

Host 版 `aiwb_publish_status` 额外支持 `status`、`limit`（1–50，默认 20）两个可选参数。

`aiwb_workbench_state` 返回 `counts / products / channels / recentReleases / candidates / dashboard / dataDir`（`ok:true`）。Host 版 `dashboard` 是完整 Dashboard 对象（计数也可从 `dashboard.totals` 读）；MCP 版 `dashboard` 直接是 totals。`aiwb_product_delete` 未传 `confirm:true` 时返回 `{ ok:false, code:'CONFIRM_REQUIRED', error }` 而不是删除。

Host 与 MCP 的 schema 差异：

| 工具 | Host | MCP |
|---|---|---|
| `aiwb_product_register` | 额外支持 `status`（默认 draft） | 不接受 `status` |
| `aiwb_publish_status` | 额外支持 `status`、`limit`；`releaseId` 返回 `{ release }` | 只有 3 个筛选；统一返回 `{ items, total }` |
| `aiwb_product_list` / `aiwb_channel_candidate_list` | 有 | 无 |

差异只在传输与返回形态：

| 维度 | MCP 工具 | DSH Host 工具 |
|---|---|---|
| 调用方 | 外部 MCP 客户端 | DSH Agent（preset 内） |
| 工具名前缀 | 在 DSH mcp-client 下为 `mcp__<server>__aiwb_*` | `aiwb_*` |
| 返回 | `content:[{type:'text',text:JSON}]` | 直接返回对象 |
| 错误 | text + `isError:true` | 抛 `ApiError` / 工具错误 |

**不要同时挂 Host 工具与 MCP 行**，否则同一能力会出现两套工具（`aiwb_*` 与 `mcp__…__aiwb_*`），造成重复与提示词膨胀。二选一：

- 装了本插件 → 用 Host 工具；
- 不装插件，只用外部 MCP 客户端 → 用 MCP 行 / stdio 配置。
