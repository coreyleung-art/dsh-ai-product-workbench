# 初蘅小程序 SaaS：API 契约

> 版本 v1.0 ｜ 2026-11-05 ｜ 作者：saas-architect（CTO + 安全合规 + PM）
> 配套：[TENANT-MODEL.md](TENANT-MODEL.md)（租户/RBAC/隔离）、[CONFIG-SCHEMA.md](CONFIG-SCHEMA.md)（配置）、[MIGRATION-PLAN.md](MIGRATION-PLAN.md)（改造路线）

## 0. 最重要的一条

> **`tenantId` 永远由服务端派生，客户端不得传入。**
>
> - 解析来源只有六种：AppID 映射、入口码、会话 JWT、控制台子域名、支付回调验签、平台代操作头（见 TENANT-MODEL §3.1）。
> - 请求里出现 `tenantId` / `tenant_id` 参数：**读接口忽略并打点，写接口与解析结果不一致返回 `403 TENANT_MISMATCH`**。
> - 客户端传的 `role`、`permissions`、`price`、`status` 一律不采信；价格与状态由服务端计算。

---

## 1. 通用约定

### 1.1 Base 与版本

| 项 | 约定 |
|---|---|
| Base URL | `https://api.chuheng.example/v1`（域名待定【待核对】） |
| 版本策略 | 路径版本 `/v1`；破坏性变更升 `/v2`，`/v1` 至少并行 6 个月 |
| 传输 | 仅 HTTPS；TLS 1.2+ |
| 编码 | 请求/响应 `application/json; charset=utf-8` |
| 时间 | ISO 8601 UTC，如 `2026-11-05T02:00:00Z` |
| 金额 | 整数分（`600` = ¥6.00），字段名以 `Cents` 结尾 |
| ID | 26 位 ULID 字符串，不可枚举 |
| 请求追踪 | 客户端可传 `X-Request-Id`，服务端回写同名 Header；日志以此串联 |

### 1.2 认证

```http
Authorization: Bearer <JWT>
```

| 端 | audience | token 有效期 | 说明 |
|---|---|---|---|
| 小程序（顾客） | `mp` | 2h，静默续期 | `tid` 为当前租户；`role=customer` |
| 商家控制台 | `console` | 8h | `tid` + `role` ∈ {owner, manager, finance, staff} |
| 平台控制台 | `platform` | 4h | 无 `tid`，需代操作头才能访问租户数据 |

`token_version`（`tv`）失配 → `401 TOKEN_REVOKED`（权限回收/强制下线即时生效）。

### 1.3 响应与错误信封

成功（`2xx`）：

```json
{ "data": { }, "meta": { "requestId": "req_01J9...", "nextCursor": null } }
```

失败（`4xx` / `5xx`）：

```json
{
  "error": {
    "code": "TENANT_MISMATCH",
    "message": "租户上下文不一致",
    "details": { "field": "tenantId" },
    "requestId": "req_01J9..."
  }
}
```

- `message` 面向开发者；**不得**包含 SQL、堆栈、内部 ID、密钥。
- 资源"不存在"与"不属于本租户"统一 `404 NOT_FOUND`，不泄露存在性。

### 1.4 分页 / 幂等 / 并发

| 机制 | 约定 |
|---|---|
| 分页 | 游标：`?limit=20&cursor=<opaque>`；响应 `meta.nextCursor`；`limit` 上限 50 |
| 幂等 | 写接口要求 `Idempotency-Key: <uuid>`（订单/支付/退款/发布），24h 内重放返回首次结果 |
| 并发 | 资源带 `version`；更新用 `If-Match: <version>`，冲突 `409 VERSION_CONFLICT` |
| 限流 | 顾客端 60 req/min/token；控制台 300 req/min/user；支付回调 1000 req/min/IP |
| 重试 | `429`/`503` 带 `Retry-After`；客户端指数退避，写接口必须带同一幂等键 |

### 1.5 租户来源标记释义

| 标记 | 含义 | 请求里会出现什么 |
|---|---|---|
| `R1-AppID` | 由 `app_registry(appid)` 映射 | `code` 换 openid 时取 appid |
| `R2-Entry` | 入口码/`scene` 参数 | `entryCode` 或 `scene`（首次登录） |
| `R3-Session` | JWT `tid` 声明 | 无租户参数 |
| `R4-Host` | 控制台子域名 `{tenant}.console` | Host 头 |
| `R5-Sign` | 支付回调验签 + `sub_mchid` | 微信回调体 |
| `R6-Impersonate` | 平台代操作头 + reason | `X-Impersonate-Tenant` |

---

## 2. 端点总览（18 个核心）

| # | 方法 | 路径 | 用途 | 租户来源 | 鉴权 | 幂等 |
|---:|---|---|---|---|---|---|
| A1 | POST | `/auth/miniprogram/login` | 小程序登录 + 绑定租户 + 下发配置 | R1 + R2 | 公开 | — |
| A2 | POST | `/auth/console/login` | 商家/平台后台登录 | R4（商家）/ 无需（平台） | 公开 | — |
| A3 | GET | `/tenants/current` | 当前租户与门店信息 | R3 | 任意已登录 | — |
| A4 | POST | `/session/switch-tenant` | 顾客切换门店/租户 | R2（目标 entryCode） | customer | 建议 |
| A5 | GET | `/stores` | 本租户门店列表（含营业状态） | R3 | 顾客/商家 | — |
| P1 | GET | `/products` | 商品列表（分类/场景/分页） | R3 | 公开（带 token） | — |
| P2 | GET | `/products/{id}` | 商品详情 | R3 + 资源校验 | 公开 | — |
| P3 | POST | `/admin/products` | 新建商品 | R3 + RBAC | `product:write` | 建议 |
| P4 | PATCH | `/admin/products/{id}` | 改价/库存/上下架 | R3 + RBAC | `product:write` / `product:publish` | — |
| O1 | POST | `/orders` | 创建订单（服务端算价） | R3 | customer | **必须** |
| O2 | GET | `/orders` | 我的订单列表 | R3 | customer | — |
| O3 | GET | `/admin/orders` | 商家订单列表（按状态/门店） | R3 + RBAC | `order:read` | — |
| O4 | POST | `/admin/orders/{id}/ship` | 发货/核销 | R3 + RBAC | `order:update` | 建议 |
| Y1 | POST | `/payments/prepay` | 微信预支付下单 | R3 + 订单快照 | customer | **必须** |
| Y2 | POST | `/payments/notify` | 微信支付回调 | R5 | 验签 | **必须**（`transaction_id` 唯一） |
| Y3 | POST | `/admin/refunds` | 发起退款 | R3 + RBAC | `order:refund` | **必须** |
| C1 | GET | `/config/{tenantCode}/version` | 配置版本探测（轻量） | R3 + 路径校验 | 公开（带 token） | — |
| C2 | GET | `/config/{tenantCode}/{version}` | 取不可变配置快照 | R3 + 路径校验 | 公开（带 token） | — |

### 2.1 补充端点（本期定义契约，实现排后）

| 方法 | 路径 | 用途 | 租户来源 | 鉴权 |
|---|---|---|---|---|
| POST | `/admin/config/draft` | 保存配置草稿 | R3 + RBAC | `config:draft` |
| POST | `/admin/config/publish` | 发布配置（校验 + 版本递增） | R3 + RBAC | `config:publish` |
| POST | `/admin/config/rollback` | 回滚到历史版本（copy-on-rollback） | R3 + RBAC | `config:publish` |
| GET | `/admin/audit-logs` | 审计日志检索 | R3 + RBAC | `audit:read` |
| GET/POST | `/admin/staff` | 员工列表/邀请 | R3 + RBAC | `staff:manage` |
| POST | `/admin/exports` | 异步导出（数据权利） | R3 + RBAC | `export:create` |
| POST | `/platform/tenants` | 建租户（平台） | 无 | `platform_admin` |

---

## 3. 关键端点详述

### A1 · `POST /auth/miniprogram/login`

小程序唯一入口：换 openid、解析租户、下发配置版本。

**请求**

```json
{
  "code": "081Abc...",
  "entryCode": "ch-mall-01",
  "scene": "t=chuheng&s=st_01",
  "appVersion": "2.0.3",
  "env": "prod"
}
```

| 字段 | 必填 | 说明 |
|---|---|---|
| `code` | 是 | `wx.login` 临时凭证，5 分钟有效，一次性 |
| `entryCode` | 否 | 扫码/邀请码；与 `scene` 二选一 |
| `scene` | 否 | 小程序码携带参数，长度 ≤ 32 解码后 |
| `appVersion` | 是 | 用于判断 `minClientVersion` 与灰度 |

**响应 `200`**

```json
{
  "data": {
    "token": "eyJhbGciOi...",
    "expiresIn": 7200,
    "tenant": {
      "id": "01J9ZKQ8R7N2V6W1X4Y5Z6A7B8",
      "code": "chuheng",
      "name": "初蘅鲜花",
      "status": "active",
      "plan": "chain"
    },
    "store": { "id": "01J9ZKQ8R7STOREID000000000", "name": "天河店", "status": "open" },
    "customer": { "id": "01J9ZKQ8R7CUST...", "level": "silver", "points": 320 },
    "config": { "version": 12, "etag": "\"12-1a2b3c\"" },
    "flags": { "subscription": true, "community": false, "points": true },
    "needEntryCode": false,
    "canSwitchTenant": true
  }
}
```

**错误**

| HTTP | code | 场景 |
|---:|---|---|
| 400 | `CODE_INVALID` | code 过期/复用 |
| 403 | `TENANT_UNRESOLVED` | 无 AppID 映射且无入口码（形态 A 首次进入） |
| 403 | `TENANT_SUSPENDED` | 租户 `status != active` |
| 403 | `STORE_CLOSED` | 门店关闭且租户要求必须选店 |
| 409 | `ENTRY_CODE_EXPIRED` | 入口码过期/停用 |
| 429 | `TOO_MANY_ATTEMPTS` | 同 openid/IP 频控 |

**要点**
- AppSecret 只在服务端；`code` 换 openid 后立即丢弃，不落库、不打日志。
- 同一 openid 在不同租户 = 不同 `tenant_customers` 记录（会员资产隔离）。
- **不默认落到初蘅**；`needEntryCode=true` 时前端展示"选择门店/扫码"。

---

### A4 · `POST /session/switch-tenant`

顾客切换门店（只能切到已绑定或可公开进入的租户）。

```http
POST /v1/session/switch-tenant
Idempotency-Key: 3f2c...
{ "entryCode": "ch-mall-02", "reason": "customer_switch_store" }
```

**响应**：新 `token`（`tid`/`sid` 已更新）+ `config.version`。旧 token 立即失效（`tv++`）。

**约束**
- 不能切到 `status != active` 的租户；不能凭 storeId 猜测跨租户（必须用有效入口码）。
- 后台账号**不可**切换租户；同一自然人服务多租户 = 多条 `tenant_users`，登录时选择。
- 切换写 `audit_logs(action='session.switch_tenant')`。

---

### P1 · `GET /products`

```http
GET /v1/products?category=seasonal&scene=birthday&limit=20&cursor=eyJpZCI6...
Authorization: Bearer <mp token>
```

**响应**

```json
{
  "data": [
    {
      "id": "01J9ZK...P001",
      "sku": "CH-2026-001",
      "name": "夏日花礼 · 白桃",
      "category": "seasonal",
      "scene": ["birthday", "anniversary"],
      "priceCents": 29900,
      "originPriceCents": 35900,
      "stock": 8,
      "images": ["https://cdn.example.com/tenants/01J9ZK.../p/001-1.jpg"],
      "status": "on_sale",
      "sortOrder": 10
    }
  ],
  "meta": { "requestId": "req_...", "nextCursor": "eyJpZCI6..." }
}
```

**规则**
- 只返回 `status='on_sale'` 且 `tenant_id = ctx.tenantId`；下架商品对顾客 404。
- 价格来自服务端；客户端不参与计算。
- `?tenantId=` 被忽略并打点 `tenant_hint_ignored`。

---

### O1 · `POST /orders`

**服务端算价，客户端只传"要买什么"和"送到哪"。**

```json
{
  "storeId": "01J9ZKQ8R7STOREID000000000",
  "items": [ { "productId": "01J9ZK...P001", "qty": 1 } ],
  "couponCode": "NEW20",
  "delivery": {
    "type": "delivery",
    "receiverName": "张女士",
    "receiverPhone": "138****0000",
    "address": { "province": "广东省", "city": "广州市", "district": "天河区", "detail": "XX路 1 号" },
    "expectedAt": "2026-11-06T10:00:00+08:00"
  },
  "remark": "卡片写：生日快乐"
}
```

**响应 `201`**

```json
{
  "data": {
    "orderId": "01J9ZK...O001",
    "orderNo": "CH20261105A7F3K2",
    "status": "pending_pay",
    "amountCents": 29900,
    "discountCents": 2000,
    "deliveryFeeCents": 600,
    "payableCents": 28500,
    "expiresAt": "2026-11-05T02:30:00Z"
  }
}
```

**服务端必须校验（缺一不可）**

| 校验 | 失败码 |
|---|---|
| 商品属于本租户、在售、库存足够 | `PRODUCT_NOT_FOUND` / `OUT_OF_STOCK` |
| 门店属于本租户且营业中 | `STORE_UNAVAILABLE` |
| 地址在服务半径内 | `OUT_OF_DELIVERY_RANGE` |
| 优惠券属于本租户、未过期、未超用、满足门槛 | `COUPON_INVALID` |
| 金额 ≥ 起送价 | `BELOW_MIN_ORDER` |
| 单价以**服务端为准**（客户端传价直接忽略） | — |

**事务边界**：库存扣减 + 订单创建 + 优惠券锁券在同一事务；失败全回滚。`Idempotency-Key` 必填，重放返回同一订单。

---

### Y1 · `POST /payments/prepay`

```json
{ "orderId": "01J9ZK...O001", "tradeType": "JSAPI" }
```

**响应**

```json
{
  "data": {
    "paymentId": "01J9ZK...PAY01",
    "subMchid": "190000****",
    "prepay": {
      "timeStamp": "1793000000",
      "nonceStr": "5K8264ILTKCH16CQ2502SI8ZNMTM67VS",
      "package": "prepay_id=wx05...",
      "signType": "RSA",
      "paySign": "oR9d8PuhnIc+YZ8cBHFCwfgpaK9gd7vaRvkYD7rthRAZ..."
    }
  }
}
```

**规则**
- 收款账户 = 订单创建时冻结的 `payee_account_id`；找不到 → 500 并告警（**禁止默认商户号回退**【现状存在，Phase 0 删除】）。
- `out_trade_no` = 订单号（租户内唯一，含租户短码）。
- 同一订单重复 prepay 返回同一 `paymentId`（未过期的 `prepay_id`），避免重复支付单。
- 金额以订单 `payableCents` 为准，不接受客户端传金额。

---

### Y2 · `POST /payments/notify`（微信支付回调）

**这是全系统唯一"无会话"的写入口，必须最严格。**

```text
收到回调
  1. 验签（平台证书/APIv3 公钥）          失败 → 400 + 告警
  2. 解密 resource（AES-256-GCM）         失败 → 400
  3. 按 sub_mchid 查 tenant_payment_accounts → tenant_id
        查不到 → 400 SUB_MCH_UNKNOWN + 告警（可能是伪造/配置错误）
  4. 校验 out_trade_no 属于该 tenant（orders.tenant_id 一致）→ 否则 400
  5. 校验金额 == orders.payable_cents                        → 否则 400 AMOUNT_MISMATCH
  6. 幂等：payments.transaction_id 唯一；已处理 → 直接 200
  7. 事务：payments=success + orders=paid + 发券/积分 + audit_logs
  8. 返回 200 {"code":"SUCCESS"}; 业务失败返回 500 让微信重试（最多 8 次）
```

**禁止**：回调里信任 `attach` 携带的 `tenantId`；禁止跳过金额校验；禁止在回调用客户端可构造的字段定位租户。

---

### O4 · `POST /admin/orders/{id}/ship`

```http
POST /v1/admin/orders/01J9ZK...O001/ship
If-Match: 3
{ "expressCompany": "SF", "expressNo": "SF1234567890", "shippedAt": "2026-11-06T02:00:00Z" }
```

**响应 `200`**：订单对象（`status=shipped`）。

**规则**
- `order:update` + `store_scope` 必须覆盖该订单门店，否则 `403 OUT_OF_SCOPE`。
- 订单不属于本租户 → `404`。
- 状态机校验：`paid|preparing → shipped`，其他状态 `409 INVALID_STATE`。
- 写 `audit_logs(action='order.ship', before/after 状态)`。

---

### C1 / C2 · 配置解析

```http
GET /v1/config/{tenantCode}/version
If-None-Match: "12-1a2b3c"
→ 200 { "data": { "version": 12, "etag": "\"12-1a2b3c\"", "minClientVersion": "2.0.0" } }
→ 304 （未变更）

GET /v1/config/{tenantCode}/12
→ 200 { "data": { ...完整 payload..., "version": 12, "etag": "\"12-1a2b3c\"" } }
Cache-Control: public, max-age=31536000, immutable
```

- **`tenantCode` 必须出现在路径里**：CDN 只按 URL 缓存，若 URL 不含租户，安全组/边缘节点会把 A 租户的配置发给 B 租户（串品牌事故）。服务端用 token 的 `tid` 反查 `tenants.code` 与路径比对，不一致 → `403 TENANT_MISMATCH`。
- `/config/{tenantCode}/{version}` 是不可变 URL，可被 CDN 长期缓存；版本不匹配 → `404 CONFIG_VERSION_NOT_FOUND`。
- 未发布过配置的租户返回 `data.version = 0` + 平台默认配置（不是 404），保证新租户可用。
- 预览走 `GET /config/{tenantCode}/preview?token=<5min 签名>`，`Cache-Control: no-store`。

---

### O3 · `GET /admin/orders`（后台订单列表）

| 参数 | 说明 |
|---|---|
| `status` | `paid,preparing,shipped,completed,refunded`（逗号分隔） |
| `storeId` | 受 `store_scope` 约束，越权直接 `403` |
| `from` / `to` | 下单时间范围（≤ 92 天） |
| `keyword` | 订单号/手机号后四位（手机号加密存 hash 检索） |
| `limit` / `cursor` | 分页 |

**响应附加字段**：`customer`（脱敏：昵称 + 手机号 `138****0000`）、`items`（快照）、`payment`（`subMchid` 只对 finance/owner 返回）。

---

## 4. 错误码表

| HTTP | code | 含义 | 客户端动作 |
|---:|---|---|---|
| 400 | `BAD_REQUEST` | 参数非法 | 提示字段错误 |
| 400 | `CODE_INVALID` | 微信 code 失效 | 重新 `wx.login` |
| 400 | `REASON_REQUIRED` | 代操作缺 reason | 补 reason |
| 401 | `UNAUTHENTICATED` | 无/过期 token | 重新登录 |
| 401 | `TOKEN_REVOKED` | `tv` 失配 | 强制重新登录 |
| 403 | `FORBIDDEN` | 角色无权限 | 隐藏入口 |
| 403 | `TENANT_UNRESOLVED` | 无租户上下文 | 引导扫码/选店 |
| 403 | `TENANT_MISMATCH` | 客户端 tenantId 与解析结果冲突 | 上报 bug，清除本地缓存 |
| 403 | `TENANT_SUSPENDED` | 租户停用 | 展示停用页 |
| 403 | `OUT_OF_SCOPE` | 超出门店范围 | 提示无权限 |
| 404 | `NOT_FOUND` | 资源不存在或不属于本租户 | 返回上一页 |
| 404 | `CONFIG_VERSION_NOT_FOUND` | 配置版本不存在 | 回退到 `/config/{tenantCode}/version` |
| 409 | `VERSION_CONFLICT` | `If-Match` 冲突 | 拉最新后重试 |
| 409 | `INVALID_STATE` | 状态机不允许 | 刷新详情 |
| 409 | `OUT_OF_STOCK` | 库存不足 | 提示改数量 |
| 409 | `COUPON_INVALID` | 券不可用 | 取消用券 |
| 422 | `BELOW_MIN_ORDER` / `OUT_OF_DELIVERY_RANGE` | 业务规则不满足 | 提示用户 |
| 422 | `CONFIG_VALIDATION_FAILED` | 配置校验失败 | 展示字段级错误 |
| 429 | `TOO_MANY_ATTEMPTS` | 频控 | 退避重试 |
| 500 | `INTERNAL` | 未预期错误 | 重试 + 上报 |
| 503 | `DEPENDENCY_UNAVAILABLE` | 支付/微信依赖不可用 | 稍后重试 |

---

## 5. 订单-支付时序（验收用）

```text
顾客          API                       微信支付            商家后台
 │  POST /orders │                          │                   │
 │──────────────▶│ 算价/校验/扣库存/锁券      │                   │
 │◀──────────────│ 201 {orderNo,payable}     │                   │
 │  POST /payments/prepay                     │                   │
 │──────────────▶│ 取 payee_account(冻结)     │                   │
 │               │─────────────────────────▶│ 统一下单(sub_mchid)│
 │◀──────────────│ {prepay_id, paySign}      │                   │
 │  wx.requestPayment ──────────────────────▶│                   │
 │               │◀──────── notify ─────────│                   │
 │               │ 验签→sub_mchid→tenant→金额 │                   │
 │               │ 幂等→事务更新→审计         │                   │
 │               │───────── 200 SUCCESS ────▶│                   │
 │  GET /orders  │                          │                   │
 │──────────────▶│ status=paid              │                   │
 │               │◀──────────── GET /admin/orders (store_scope) ──│
 │               │───────────── POST ship (If-Match) ─────────────▶│
```

---

## 6. 兼容与弃用

| 场景 | 策略 |
|---|---|
| 新增可选字段 | 小版本内直接加，客户端忽略未知字段 |
| 字段语义变更 | 新增字段 + 双读双写一个版本，再弃用旧字段 |
| 删除端点 | 先标记 `Deprecation` + `Sunset` 响应头，≥6 个月后下线 |
| 客户端老版本 | 配置带 `minClientVersion`；低于版本走兜底配置 + 升级提示，**不阻断**下单（除非支付接口不兼容） |
| CloudBase 到标准 API | 网关层做路径映射，小程序端只改 `baseURL`，业务代码不动（见 MIGRATION-PLAN Phase 1） |

---

## 7. 安全约束（接口层）

1. 所有管理接口必须同时校验 **租户 + 角色 + 门店范围**（三层缺一不可）。
2. 禁止在 URL/query 传敏感数据（手机号、token、openid）；一律 body + HTTPS。
3. 响应裁剪：`subMchid`、`cert_ref`、内部错误栈只对 owner/platform 可见。
4. 日志脱敏：`token`、`AppSecret`、`code`、手机号、身份证、`paySign` 原文禁止落日志。
5. 上传接口（如商品图）必须校验 MIME + 大小 + 租户路径前缀；URL 用签名，不用裸 public-read。
6. 导出接口异步化，产物放 `tenants/{tenant_id}/exports/`，链接 24h 过期。

---

## 8. 待核对

1. 现有云函数真实名称与入参（`login`/`user`/`order`/`getProducts`/`getContent`/`admin`/`payfn` 仅为架构文档记录，需核对源码）。
2. 现有订单状态枚举与状态流转（决定 `chk_orders_status` 与状态机是否一致）。
3. 现有支付是 APIv2 还是 APIv3（决定回调验签与 `sub_mchid` 字段是否可用）。
4. 小程序是否已有统一请求封装（决定 baseURL 切换成本）。
5. 是否已有 unionid（多 AppID 场景下会员打通需要）。
