# 初蘅小程序 SaaS：租户模型、RBAC 与数据隔离

> 版本 v1.0 ｜ 2026-11-05 ｜ 作者：saas-architect（CTO + 安全合规 + PM）
> 上游文档：[MINIPROGRAM-SAAS-ARCHITECTURE.md](../../docs/MINIPROGRAM-SAAS-ARCHITECTURE.md)、[cto-saas-architecture.md](../../roles/cto-saas-architecture.md)、[security-compliance.md](../../roles/security-compliance.md)
> 下游文档：[CONFIG-SCHEMA.md](CONFIG-SCHEMA.md)、[API-CONTRACT.md](API-CONTRACT.md)、[MIGRATION-PLAN.md](MIGRATION-PLAN.md)

**证据等级说明（全文通用）**

| 标记 | 含义 |
|---|---|
| 【已记录】 | 来自 `docs/MINIPROGRAM-SAAS-ARCHITECTURE.md` 等本仓文档已固化的现状描述 |
| 【待核对】 | 需要对私有仓 `coreyleung/chuhengminiprogram`、`coreyleung/my-vibe-codding`（`2.0chuhengminiprogram`）只读克隆后逐文件确认 |
| 【设计】 | 本文档给出的目标设计，尚不存在于代码中 |

> 本轮未克隆私有仓（Gitee 连接器只能读仓库元数据，无文件内容接口），因此凡涉及具体文件/行号/字段名的现状判断一律标【待核对】，不臆造。

---

## 0. 结论与范围

1. **做真租户，不做"子账户伪装"**：`tenant_id` 必须是每一张业务表的第一等字段，且只能由服务端派生。
2. 本期只覆盖**形态 A（一个 AppID，多租户）**；形态 B（白标独立 AppID）通过 `app_registry` 映射在同一套模型上扩展，不另建模型（见 §3.1 R1）。
3. 本文档定义：8 个核心实体、租户解析、RBAC、五层隔离、支付隔离、DDL 草图、跨租户测试用例。
4. **非目标**：具体页面视觉、定价（归 strategy 工作流）、法律/税务意见（只给检查清单）。

---

## 1. 实体总览

### 1.1 八个核心实体

| 实体 | 主键 | 租户键 | 一句话职责 | 关键约束 |
|---|---|---|---|---|
| `tenants` | `id` | 自身 | 一个花店品牌 = 一个租户 | `code` 全局唯一；`status` 决定能否下单 |
| `stores` | `id` | `tenant_id` | 租户下的物理/履约门店 | 门店必须属于租户；`(tenant_id, code)` 唯一 |
| `tenant_users` | `id` | `tenant_id` | 后台账号（owner/manager/staff/finance）+ 门店范围 | `(tenant_id, phone)` 唯一；软删除保审计 |
| `products` | `id` | `tenant_id` | 商品/SKU/价格/库存 | `(tenant_id, sku)` 唯一；不存在全局商品 |
| `orders` | `id` | `tenant_id` | 交易主单，冻结支付账户快照 | `(tenant_id, order_no)` 唯一；`store_id` 必须同租户 |
| `coupons` | `id` | `tenant_id` | 优惠券模板 | `(tenant_id, code)` 唯一；不跨租户发放 |
| `subscriptions` | `id` | `tenant_id` | **顾客鲜花订阅**（周花/月花），非 SaaS 套餐 | 与 `tenant_billing_subscriptions` 严格区分，见 D5 |
| `audit_logs` | `id` | `tenant_id` | 租户内不可变操作流水 | 只 INSERT，无 UPDATE/DELETE 权限 |

### 1.2 支撑实体（本文一并给出 DDL，因为隔离能力依赖它们）

| 实体 | 作用 | 为什么必须有 |
|---|---|---|
| `app_registry` | 小程序 AppID → tenant 映射 | 形态 B 白标入口，以及形态 A 的"唯一 AppID 不映射"判定 |
| `entry_codes` | 门店码/邀请码 → (tenant, store) | 扫码进店是形态 A 的主要解析源 |
| `tenant_customers` | 顾客会员身份（openid + points + level） | 顾客是"每租户一份会员资产"，不能放 `tenant_users`（后台账号表） |
| `order_items` | 订单行 | 商品快照与结算审计 |
| `payments` | 支付单（含 sub_mchid 快照） | 支付隔离与对账 |
| `refunds` | 退款单 | 退款必须回到原支付账户 |
| `tenant_payment_accounts` | 租户收款账户（服务商子商户/分账接收方） | 资金不混的唯一落点 |
| `tenant_config_versions` | 配置不可变版本 | 见 CONFIG-SCHEMA |
| `platform_users` / `platform_audit_logs` | 平台侧账号与审计 | 让"租户表 `tenant_id` 恒非空"这一不变量成立 |

> **不变量 I1**：所有租户业务表的 `tenant_id` 均为 `NOT NULL`。平台级数据放 `platform_*` 表，禁止用 `tenant_id IS NULL` 表示"平台"。

---

## 2. ER 图

### 2.1 主链路

```text
+---------------+             +------------------+
|    tenants    | 1        N  |   tenant_users   |
|---------------|-------------|------------------|
| id (ULID)     |             | id               |
| code          |             | tenant_id        |
| name          |             | role             |
| status/plan   |             | store_scope(JSON)|
| mode          |             | phone/status     |
+-------+-------+             +------------------+
        |
        | 1                +------------------+
        +-----------------N|  tenant_customers|
        |                  | openid/level/pts |
        |                  +------------------+
        |
        | 1                +------------------+          +-----------+
        +-----------------N|     products     |          |  stores   |
        |                  | sku/price/stock  |          |-----------|
        |                  +--------+---------+          | id        |
        |                           | 1                  | tenant_id |
        |                           |                    | name/geo  |
        |                           | N                  +-----+-----+
        |                  +--------+---------+                |
        |                  |   order_items    |                | 1
        |                  +--------+---------+                |
        |                           | N                        | N
        |                           |                          |
        | 1                +--------+---------+  1        N    |
        +-----------------N|     orders       |----------------+
                           | order_no/amount  |
                           | payee_acct_id    |
                           +----+--------+----+
                                |        |
                             1  |        | 1
                                |        |
                             N  |        | N
                     +----------+--+  +--+------------------+
                     |  payments   |  |    audit_logs       |
                     | sub_mchid   |  | actor/action/before |
                     +------+------+  +---------------------+
                            | 1
                            |
                          N |
                     +------+------+
                     |   refunds   |
                     +-------------+
```

### 2.2 其余基数关系（crow's foot 速查）

```text
tenants    1 ── N  stores / products / coupons / subscriptions
tenants    1 ── N  tenant_config_versions / tenant_payment_accounts / audit_logs
tenants    1 ── N  tenant_users / tenant_customers / entry_codes
app_registry N ── 1 tenants        （形态 B；形态 A 无记录）
stores     1 ── N  orders / tenant_users(store_scope 引用)
orders     1 ── N  order_items / payments / refunds
orders     N ── 1  tenant_customers（openid 维度，同一租户内）
coupons    1 ── N  coupon_claims   （领取记录，本文从略）
platform_users 1 ── N platform_audit_logs
```

### 2.3 命名对照

| 表名 | 中文 | 是否租户表 |
|---|---|---|
| `tenants` | 租户 | 否（根） |
| `stores` | 门店 | 是 |
| `tenant_users` | 后台账号 | 是 |
| `tenant_customers` | 会员 | 是 |
| `products` | 商品 | 是 |
| `orders` / `order_items` | 订单/订单行 | 是 |
| `coupons` | 优惠券 | 是 |
| `subscriptions` | 鲜花订阅 | 是 |
| `audit_logs` | 审计日志 | 是 |
| `payments` / `refunds` | 支付/退款 | 是 |
| `tenant_config_versions` | 配置版本 | 是 |
| `tenant_payment_accounts` | 收款账户 | 是 |

---

## 3. 租户解析（Tenant Resolution）

### 3.1 解析源与优先级（服务端唯一权威）

| 序 | 解析源 | 适用 | 判定方式 | 结论强度 |
|---:|---|---|---|---|
| R1 | **AppID 映射** | 形态 B 白标 | `app_registry(appid, env)` → `tenant_id` | 强（平台侧登记） |
| R2 | **入口码 / scene 参数** | 形态 A 扫码进店 | `entry_codes(code)` → `(tenant_id, store_id)`，校验 status=active、门店在租户内 | 中（公开码，只用于绑定会话，不提权） |
| R3 | **会话（JWT）** | 全部登录后请求 | token 内 `tid` 声明 | 强（签名） |
| R4 | **控制台子域名** | 商家后台 | `{tenant_code}.console.*` → 租户，并校验该 user 属于此租户 | 强 |
| R5 | **支付回调签名** | 微信支付 notify | 验签 → `sub_mchid`/`mchid` → `tenant_payment_accounts` → tenant | 强（验签 + 金额 + 单号三重校验） |
| R6 | **平台代操作** | 平台运维 | `platform_users` 角色 + `X-Impersonate-Tenant` + 必填 `reason` + 审计 | 受控（≤2h，双人复核见 §4.5） |

**决策 D1**：客户端在 body / query / header 里传的 `tenantId`、`storeId` **一律不作为权威来源**。
- 读请求：忽略，并打点 `tenant_hint_ignored`；
- 写请求：若与解析结果不一致 → `403 TENANT_MISMATCH`（暴露前端 bug，而不是悄悄写错租户）。

### 3.2 登录与绑定时序（形态 A）

```text
小程序启动
   │  1. wx.login → code
   ▼
POST /v1/auth/miniprogram/login
   body: { code, entryCode?, scene?, appVersion, env }
   │
   │  2. 服务端用 code 换 openid（AppSecret 只在服务端）
   │  3. R1: 查 app_registry(appid)         ── 命中 → 白标租户
   │  4. R2: entryCode/scene 解码 → 校验门店 ── 命中 → 绑定 (tenant, store)
   │  5. 无命中且形态 A → 返回 needEntryCode=true（不默认落到任何租户）
   ▼
返回: { token(JWT, 含 tid/sid/role=guest|customer), tenant:{...}, store:{...},
        config:{ version, etag }, flags:{...} }   // payload 由 /config/{tenantCode}/{version} 单独拉，见 CONFIG-SCHEMA §7
   │
   │  6. 后续请求 Authorization: Bearer <token> → R3 解析 tid，注入 ctx
   ▼
业务接口：ctx.tenantId 只来自 token，业务代码不可覆盖
```

**边界规则**
- **不默认落到"初蘅"**：无解析源时拒绝，而不是 fallback 到默认租户（否则等于隐藏的串租户通道）。例外：`env=dev` 可配置 `defaultTenantCode`，生产禁用。
- **会话切换**：顾客切店/切租户只能走 `POST /v1/session/switch-tenant`（校验目标门店 status=active、目标租户 status=active），成功后**重新签发 token**，旧 token 立即失效（`token_version` 递增）。
- **后台账号不可切换**：`tenant_users` 属于单租户；同一自然人服务多个租户 = 多条 `tenant_users` 记录（不同 tenant_id、同一 phone），登录时选租户。
- **AppSecret / 商户密钥**：只在服务端密钥管理（env / KMS），不进前端、不进数据库明文字段、不进日志。

### 3.3 会话结构（JWT claims，设计稿）

```json
{
  "iss": "chuheng-saas",
  "sub": "tu_01J9ZK...",
  "aud": "mp",
  "tid": "01J9ZKQ8R7N2V6W1X4Y5Z6A7B8",
  "sid": "01J9ZKQ8R7STOREID000000000",
  "role": "customer",
  "tv": 3,
  "scope": ["product:read", "order:read:self"],
  "iat": 1793000000,
  "exp": 1793003600
}
```

- `tv`（token_version）与 `tenant_users.token_version` / `tenant_customers.token_version` 比对，用于**强制下线/权限收回**。
- 顾客 token 短（2h，静默续期）；后台账号 8h + 敏感操作二次验证。
- token 只放 `tid`，**不放** `tenantId` 明文以外的品牌/配置（避免配置变更要重发 token）。

---

## 4. RBAC

### 4.1 角色定义

| 角色 | 归属 | 说明 |
|---|---|---|
| `platform_admin` | `platform_users` | 建租户、套餐、全局配置、跨租户审计；**默认看不到租户业务数据**，需 R6 代操作 |
| `platform_ops` | `platform_users` | 只读租户/用量、受限代操作（需 reason + 复核） |
| `tenant_owner` | `tenant_users` | 租户全部权限，含计费、员工、配置发布 |
| `tenant_manager` | `tenant_users` | 商品/订单/营销/报表；配置只能改草稿，不能发布；不能看计费 |
| `tenant_finance` | `tenant_users` | 订单只读、退款发起（需 owner 审批）、对账/结算 |
| `tenant_staff` | `tenant_users` | 订单处理、发货、核销、库存；**不能改价、不能看报表全量** |
| `customer` | `tenant_customers` | 自己的订单/优惠券/订阅/地址 |

> `tenant_users` 与 `tenant_customers` 都表示"人"，但**鉴权路径不同**：前者走控制台 token（角色在库），后者走小程序 token（只能访问 `:self` 资源）。合并成一张表会让顾客获得后台角色字段，风险更大，故不合并。

### 4.2 权限矩阵

`✅ = 允许　△ = 受限（门店范围/需审批）　— = 禁止`

| 权限 | owner | manager | finance | staff | 说明 |
|---|:--:|:--:|:--:|:--:|---|
| `product:read` | ✅ | ✅ | ✅ | ✅ | 价格可见性由接口裁剪 |
| `product:write` | ✅ | ✅ | — | — | 含价格/库存 |
| `product:publish` | ✅ | ✅ | — | — | 上下架 |
| `order:read` | ✅ | ✅ | ✅ | ✅ | staff 只看本店 |
| `order:update` | ✅ | ✅ | — | ✅ | 发货/核销/备注 |
| `order:refund` | ✅ | △ | △ | — | finance 发起、owner 审批 |
| `coupon:manage` | ✅ | ✅ | — | — | |
| `subscription:manage` | ✅ | ✅ | — | △ | staff 仅履约日历 |
| `config:draft` | ✅ | ✅ | — | — | 改草稿 |
| `config:publish` | ✅ | — | — | — | 发布/回滚 |
| `staff:manage` | ✅ | △ | — | — | manager 只能邀请 staff |
| `report:read` | ✅ | ✅ | ✅ | — | |
| `billing:read` | ✅ | — | ✅ | — | 套餐/账单/用量 |
| `audit:read` | ✅ | △ | — | — | manager 只看订单类 |
| `export:create` | ✅ | △ | ✅ | — | 导出必须留审计 |
| `tenant:manage` | — | — | — | — | 仅 `platform_admin` |

### 4.3 门店级数据范围

- `tenant_users.store_scope` 为 JSON 数组：`["*"]`（全部门店）或 `["st_01","st_02"]`。
- 解析顺序：`role` 给出能力上限 → `store_scope` 收窄数据行 → SQL 追加 `AND store_id IN (...)`。
- `order:read` / `order:update` / `report:read` 三类接口必须支持 store 过滤，否则 staff 能看到全租户营业额。

### 4.4 鉴权中间件顺序（不可调换）

```text
1. verifySession()      验签、过期、tv 版本        → 401 UNAUTHENTICATED
2. resolveTenant()      R1..R6 取 tid（§3.1）      → 400/403 TENANT_UNRESOLVED
3. requireTenantStatus() tenants.status=active     → 403 TENANT_SUSPENDED
4. requireRole(perm)    角色→权限映射（服务端常量）  → 403 FORBIDDEN
5. requireStoreScope()  门店范围收窄               → 403 OUT_OF_SCOPE
6. requireResource()    资源带有 tenant_id 且相等   → 404 NOT_FOUND（不泄露存在性）
7. audit()              写操作落 audit_logs        → 异步，失败不回滚业务但告警
```

**决策 D2**：权限判定只用**服务端常量表 + 数据库角色**，不读前端传的 `role`/`permissions`；权限变更后 `token_version++` 使旧 token 失效。

### 4.5 平台代操作（R6）控制

- 必须 `platform_ops` 以上 + `X-Impersonate-Tenant` + `X-Impersonate-Reason`（≥10 字）。
- 单次 ≤2 小时，**只读**为主；写操作需 `platform_admin` 二次确认头 `X-Approved-By`。
- 全程双写：`platform_audit_logs`（平台视角）+ 该租户 `audit_logs`（商家可见，`actor_type='platform'`）。
- 商家可在后台查看"平台查看过哪些数据"——这是 SaaS 信任的基础项。

---

## 5. 数据隔离规则

### 5.1 五层隔离

| 层 | 机制 | 失效后果 |
|---:|---|---|
| L1 应用 | 统一 `TenantRepo`，业务代码禁止裸写 SQL；`tenant_id` 由上下文注入 | 一处裸查 = 全表泄露 |
| L2 数据库 | 每表 `tenant_id NOT NULL`；唯一键含 `tenant_id`；复合外键 `(tenant_id, id)`；索引首列 `tenant_id` | 串行、慢查询 |
| L3 存储/文件 | 路径前缀 `tenants/{tenant_id}/...`；签名 URL 内嵌 tenant 声明 | 图片/导出文件被猜 URL |
| L4 缓存 | key 前缀 `t:{tenant_id}:`；**禁止跨租户复用缓存对象** | 首页配置串品牌 |
| L5 周边 | 搜索索引、导出任务、消息队列、日志、报表、埋点全部带 `tenant_id` | 报表/推送串租户 |

### 5.2 硬性规则（代码评审红线）

| 编号 | 规则 | 反例（禁止） |
|---|---|---|
| I1 | 所有租户表 `tenant_id NOT NULL` | `WHERE tenant_id IS NULL` 表示平台 |
| I2 | 查询必须带 `tenant_id`，且来自 `ctx` 而非入参 | `db.query('select * from products where id=?')` |
| I3 | UPDATE/DELETE 必须 `WHERE tenant_id=? AND id=?`，影响行数=0 → 404 | 先查后改两次事务外操作 |
| I4 | JOIN 必须 `ON a.tenant_id = b.tenant_id` | 仅按 `order_id` join 商品 |
| I5 | 唯一键必须含 `tenant_id` | 全局唯一 `sku`/`phone`/`order_no` |
| I6 | 资源不存在与不属于本租户 → **同样返回 404** | 用 403 区分，泄露存在性 |
| I7 | 生成 ID 不得可枚举（ULID/雪花），订单号含租户短码 | 自增 ID 直接对外 |
| I8 | 批量接口必须校验"所有 id 同租户" | `where id in (...)` 不校验 |
| I9 | 导出/报表/搜索/缓存 key 必须带租户前缀 | 全局 `home:config` 缓存 |
| I10 | 定时任务按租户遍历，单租户失败隔离并告警 | 一次全表扫描处理所有租户 |

### 5.3 落地手段

1. **代码层**：`TenantRepo` 基类（`find/update/delete/insert` 自动注入 `tenant_id`）；业务层拿不到裸 `db`。
2. **CI 静态扫描**：对 `products|orders|coupons|subscriptions|tenant_users|stores|audit_logs|payments|refunds` 共 9 张表，检查 `FROM/JOIN/UPDATE/DELETE` 语句是否含 `tenant_id`；命中即失败。
3. **数据库账号**：应用账号无 `DROP`、无跨库权限；生产只读账号给 BI。
4. **PostgreSQL 可选强化**：若 Phase 3 迁 PG，可启用 RLS：
   ```sql
   ALTER TABLE orders ENABLE ROW LEVEL SECURITY;
   CREATE POLICY p_orders ON orders
     USING (tenant_id = current_setting('app.tenant_id', true));
   ```
   MySQL 8 无等价 RLS，所以在 MySQL 上 L1+L2+CI 扫描是**唯一防线**，不可省。
5. **CloudBase 过渡期**：云函数无法用安全规则表达"动态租户"，因此**所有读写必须走云函数**（禁用小程序端直连集合），并在函数入口统一 `withTenant()`；集合字段名 `tenant_id`（新）与新老双写见 MIGRATION-PLAN。

### 5.4 数据主体权利（合规最低要求）

| 能力 | 实现 | 时限 |
|---|---|---|
| 商家导出本租户数据 | `POST /v1/admin/exports`（异步，落 `tenants/{tid}/exports/`） | ≤24h 出链接 |
| 顾客导出/删除个人信息 | 小程序内入口 + 工单 | ≤15 工作日 |
| 租户关停后删除 | `status=closed` 保留 30 天冷静期 → 逻辑删除 → 90 天物理清理 | 契约写明 |
| 日志保留 | 订单/支付审计 3 年；访问日志 180 天 | 分表/分区 |
| 日志脱敏 | token/AppSecret/身份证/手机号打码；手机号入库加密 + hash 检索 | 强约束 |

---

## 6. 支付隔离

### 6.1 模式决策

| 模式 | 资金流 | 风险 | 结论 |
|---|---|---|---|
| 单商户号收所有租户 | 平台收 → 再付商家 | **二清**（无证经营支付业务） | ❌ 禁止 |
| 平台商户 + 分账 | 平台收 → 分账给商家 | 需开通分账、比例/时效受限、退款链路复杂 | △ Phase 3 备选 |
| **服务商 + 子商户** | 钱直达商家子商户；平台收服务费 | 需服务商资质、进件/审核周期 | ✅ **目标模式** |
| 每租户独立商户号直连 | 钱直达商家 | 接入/运维成本高 | ✅ 白标模式（Phase 4） |

**决策 D3**：Phase 0–2 只服务初蘅自营（单主体，无隔离问题）；**Phase 3 起**外部租户一律走"服务商 + 子商户"，服务费单独出账单，**平台不碰商家货款**。

### 6.2 账户与流水模型

```text
tenant_payment_accounts
  id, tenant_id, provider('wxpay'), mode('sp_sub_mch'|'profit_share'|'own_mch'),
  mchid(服务商), sub_mchid, appid, settle_account_masked,
  cert_ref(KMS key 引用，不存明文), status(pending|active|disabled),
  verified_at, effective_from, effective_to

orders.payee_account_id   ← 下单时冻结账户快照，退款/对账都以快照为准
payments.sub_mchid        ← 回调核对用；与订单快照不一致 → 拒
refunds.sub_mchid/out_refund_no
tenant_settlements        ← 日/月结算单（tenant_id, 日期, 收入, 退款, 服务费, 应结）
```

### 6.3 关键链路规则

| 环节 | 规则 |
|---|---|
| 下单 | 依据 `ctx.tenantId` 取**唯一 active 账户**；多账户需 `pay_channel` 显式指定，禁止默认回退【现状有默认商户号回退，Phase 0 必须删除】 |
| 预支付 | `sub_mchid` 必须属于该租户；`out_trade_no` = `{tenantCode短码}{yyyyMMdd}{随机}`，回调可反解但**仍以 DB 为准** |
| 回调 | 验签 → 按 `sub_mchid` 查 `tenant_payment_accounts` 得 tenant → 校验订单 `tenant_id` 一致 → 校验金额 → 幂等（`payments.transaction_id` 唯一） |
| 退款 | 只允许退到**原支付单**的 `sub_mchid`；跨账户退款直接拒绝；退款单带 `tenant_id` |
| 对账 | 按 `tenant + 日期 + sub_mchid` 拉账单；差异进 `settlement_discrepancies` 人工处理 |
| 服务费 | `tenant_fee_rules(tenant_id, rate, effective_from)`；从分账比例扣或月结账单，不改变资金主体 |
| 密钥 | 商户证书/APIv3 key 只存 KMS/环境变量；`cert_ref` 存引用；日志禁止输出 `mchid`+`serial`+签名原文 |
| 发票/税务 | 按收款主体（子商户）开票；平台服务费由平台开票 |

### 6.4 支付隔离验收（上线门槛）

- [ ] 全库不存在默认商户号回退分支（grep `mchid` 默认值 = 0 命中）
- [ ] A 租户订单在 B 租户下不可见、不可退、不可对账
- [ ] 伪造 `sub_mchid` 的回调 100% 拒绝并告警
- [ ] 每租户日对账可独立出具，差异可追溯到单笔
- [ ] 平台不持有商家货款（资金流图由财务/合规确认）

---

## 7. SQL DDL 草图（MySQL 8.0）

> 约定：ID 用 26 位 ULID（`VARCHAR(26)`）；金额一律**整数分** `BIGINT`；时间 UTC `DATETIME(3)`；
> 每张租户表都有 `UNIQUE KEY uk_tenant_id (tenant_id, id)` 供复合外键使用；省略字段以 `-- ...` 标注。

```sql
-- ---------- 根：租户 ----------
CREATE TABLE tenants (
  id             VARCHAR(26)  NOT NULL COMMENT 'ULID',
  code           VARCHAR(32)  NOT NULL COMMENT '对外 slug，如 chuheng',
  name           VARCHAR(64)  NOT NULL,
  status         VARCHAR(16)  NOT NULL DEFAULT 'active',
  plan           VARCHAR(24)  NOT NULL DEFAULT 'standard',
  mode           VARCHAR(16)  NOT NULL DEFAULT 'platform' COMMENT 'platform|whitelabel',
  contact_phone  VARBINARY(255) NULL COMMENT '加密存储',
  trial_ends_at  DATETIME(3)  NULL,
  created_at     DATETIME(3)  NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  updated_at     DATETIME(3)  NOT NULL DEFAULT CURRENT_TIMESTAMP(3) ON UPDATE CURRENT_TIMESTAMP(3),
  deleted_at     DATETIME(3)  NULL,
  PRIMARY KEY (id),
  UNIQUE KEY uk_code (code),
  CONSTRAINT chk_tenants_status CHECK (status IN ('active','suspended','closed')),
  CONSTRAINT chk_tenants_mode   CHECK (mode IN ('platform','whitelabel'))
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

-- ---------- 形态 B：AppID 映射 ----------
CREATE TABLE app_registry (
  appid      VARCHAR(64) NOT NULL,
  env        VARCHAR(16) NOT NULL,
  tenant_id  VARCHAR(26) NOT NULL,
  created_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  PRIMARY KEY (appid, env),
  KEY idx_tenant (tenant_id),
  CONSTRAINT fk_app_tenant FOREIGN KEY (tenant_id) REFERENCES tenants(id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

-- ---------- 门店 ----------
CREATE TABLE stores (
  id               VARCHAR(26) NOT NULL,
  tenant_id        VARCHAR(26) NOT NULL,
  code             VARCHAR(32) NOT NULL COMMENT '入口码/门店短码',
  name             VARCHAR(64) NOT NULL,
  status           VARCHAR(16) NOT NULL DEFAULT 'open',
  address          VARCHAR(255) NULL,
  lat              DECIMAL(10,7) NULL,
  lng              DECIMAL(10,7) NULL,
  service_radius_m INT NULL,
  business_hours   VARCHAR(64) NULL,
  created_at       DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  updated_at       DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3) ON UPDATE CURRENT_TIMESTAMP(3),
  deleted_at       DATETIME(3) NULL,
  PRIMARY KEY (id),
  UNIQUE KEY uk_tenant_id (tenant_id, id),
  UNIQUE KEY uk_tenant_code (tenant_id, code),
  KEY idx_tenant_status (tenant_id, status),
  CONSTRAINT fk_stores_tenant FOREIGN KEY (tenant_id) REFERENCES tenants(id),
  CONSTRAINT chk_stores_status CHECK (status IN ('open','closed','suspended'))
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

-- ---------- 后台账号 ----------
CREATE TABLE tenant_users (
  id             VARCHAR(26)  NOT NULL,
  tenant_id      VARCHAR(26)  NOT NULL,
  phone          VARCHAR(32)  NOT NULL,
  password_hash  VARCHAR(255) NULL COMMENT 'argon2id；扫码登录可为空',
  display_name   VARCHAR(64)  NOT NULL,
  role           VARCHAR(24)  NOT NULL,
  store_scope    JSON         NOT NULL COMMENT '["*"] 或 ["st_01"]',
  status         VARCHAR(16)  NOT NULL DEFAULT 'active',
  token_version  INT          NOT NULL DEFAULT 1,
  last_login_at  DATETIME(3)  NULL,
  created_at     DATETIME(3)  NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  updated_at     DATETIME(3)  NOT NULL DEFAULT CURRENT_TIMESTAMP(3) ON UPDATE CURRENT_TIMESTAMP(3),
  deleted_at     DATETIME(3)  NULL,
  PRIMARY KEY (id),
  UNIQUE KEY uk_tenant_id (tenant_id, id),
  UNIQUE KEY uk_tenant_phone (tenant_id, phone),
  KEY idx_tenant_role (tenant_id, role),
  CONSTRAINT fk_tu_tenant FOREIGN KEY (tenant_id) REFERENCES tenants(id),
  CONSTRAINT chk_tu_role CHECK (role IN ('tenant_owner','tenant_manager','tenant_finance','tenant_staff')),
  CONSTRAINT chk_tu_status CHECK (status IN ('active','disabled'))
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

-- ---------- 会员（顾客） ----------
CREATE TABLE tenant_customers (
  id            VARCHAR(26) NOT NULL,
  tenant_id     VARCHAR(26) NOT NULL,
  openid        VARCHAR(64) NOT NULL,
  unionid       VARCHAR(64) NULL,
  nickname      VARCHAR(64) NULL,
  phone_enc     VARBINARY(255) NULL,
  phone_hash    CHAR(64) NULL COMMENT 'sha256 用于检索',
  level         VARCHAR(24) NOT NULL DEFAULT 'normal',
  points        INT NOT NULL DEFAULT 0,
  token_version INT NOT NULL DEFAULT 1,
  created_at    DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  updated_at    DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3) ON UPDATE CURRENT_TIMESTAMP(3),
  PRIMARY KEY (id),
  UNIQUE KEY uk_tenant_id (tenant_id, id),
  UNIQUE KEY uk_tenant_openid (tenant_id, openid),
  KEY idx_tenant_phone_hash (tenant_id, phone_hash),
  CONSTRAINT fk_tc_tenant FOREIGN KEY (tenant_id) REFERENCES tenants(id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

-- ---------- 商品 ----------
CREATE TABLE products (
  id           VARCHAR(26) NOT NULL,
  tenant_id    VARCHAR(26) NOT NULL,
  sku          VARCHAR(64) NOT NULL,
  name         VARCHAR(128) NOT NULL,
  category     VARCHAR(64) NULL,
  scene        VARCHAR(64) NULL,
  price_cents  BIGINT NOT NULL,
  origin_price_cents BIGINT NULL,
  stock        INT NOT NULL DEFAULT 0,
  images       JSON NULL,
  specs        JSON NULL,
  status       VARCHAR(16) NOT NULL DEFAULT 'draft',
  sort_order   INT NOT NULL DEFAULT 0,
  created_at   DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  updated_at   DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3) ON UPDATE CURRENT_TIMESTAMP(3),
  deleted_at   DATETIME(3) NULL,
  PRIMARY KEY (id),
  UNIQUE KEY uk_tenant_id (tenant_id, id),
  UNIQUE KEY uk_tenant_sku (tenant_id, sku),
  KEY idx_tenant_status_sort (tenant_id, status, sort_order),
  CONSTRAINT fk_products_tenant FOREIGN KEY (tenant_id) REFERENCES tenants(id),
  CONSTRAINT chk_products_price CHECK (price_cents >= 0)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

-- ---------- 订单 ----------
CREATE TABLE orders (
  id                VARCHAR(26) NOT NULL,
  tenant_id         VARCHAR(26) NOT NULL,
  store_id          VARCHAR(26) NOT NULL,
  customer_id       VARCHAR(26) NULL,
  openid            VARCHAR(64) NOT NULL,
  order_no          VARCHAR(40) NOT NULL,
  status            VARCHAR(24) NOT NULL DEFAULT 'pending_pay',
  amount_cents      BIGINT NOT NULL,
  discount_cents    BIGINT NOT NULL DEFAULT 0,
  payable_cents     BIGINT NOT NULL,
  payee_account_id  VARCHAR(26) NULL COMMENT '下单时冻结的收款账户',
  delivery_type     VARCHAR(16) NOT NULL DEFAULT 'delivery',
  receiver_name     VARCHAR(64) NULL,
  receiver_phone_enc VARBINARY(255) NULL,
  address_json      JSON NULL,
  remark            VARCHAR(255) NULL,
  paid_at           DATETIME(3) NULL,
  shipped_at        DATETIME(3) NULL,
  completed_at      DATETIME(3) NULL,
  created_at        DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  updated_at        DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3) ON UPDATE CURRENT_TIMESTAMP(3),
  PRIMARY KEY (id),
  UNIQUE KEY uk_tenant_id (tenant_id, id),
  UNIQUE KEY uk_tenant_order_no (tenant_id, order_no),
  KEY idx_tenant_created (tenant_id, created_at),
  KEY idx_tenant_status (tenant_id, status, created_at),
  KEY idx_tenant_store (tenant_id, store_id, created_at),
  KEY idx_tenant_openid (tenant_id, openid, created_at),
  CONSTRAINT fk_orders_tenant FOREIGN KEY (tenant_id) REFERENCES tenants(id),
  CONSTRAINT fk_orders_store FOREIGN KEY (tenant_id, store_id) REFERENCES stores(tenant_id, id),
  CONSTRAINT chk_orders_status CHECK (status IN
    ('pending_pay','paid','preparing','shipped','completed','cancelled','refunding','refunded'))
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE order_items (
  id             VARCHAR(26) NOT NULL,
  tenant_id      VARCHAR(26) NOT NULL,
  order_id       VARCHAR(26) NOT NULL,
  product_id     VARCHAR(26) NOT NULL,
  product_name   VARCHAR(128) NOT NULL COMMENT '快照',
  sku            VARCHAR(64) NOT NULL,
  unit_price_cents BIGINT NOT NULL,
  qty            INT NOT NULL,
  PRIMARY KEY (id),
  UNIQUE KEY uk_tenant_id (tenant_id, id),
  KEY idx_tenant_order (tenant_id, order_id),
  CONSTRAINT fk_oi_order FOREIGN KEY (tenant_id, order_id) REFERENCES orders(tenant_id, id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

-- ---------- 支付 / 退款 ----------
CREATE TABLE payments (
  id             VARCHAR(26) NOT NULL,
  tenant_id      VARCHAR(26) NOT NULL,
  order_id       VARCHAR(26) NOT NULL,
  provider       VARCHAR(16) NOT NULL DEFAULT 'wxpay',
  sub_mchid      VARCHAR(32) NOT NULL,
  transaction_id VARCHAR(64) NULL,
  amount_cents   BIGINT NOT NULL,
  status         VARCHAR(16) NOT NULL DEFAULT 'created',
  paid_at        DATETIME(3) NULL,
  created_at     DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  PRIMARY KEY (id),
  UNIQUE KEY uk_tenant_id (tenant_id, id),
  UNIQUE KEY uk_transaction (transaction_id),
  KEY idx_tenant_order (tenant_id, order_id),
  CONSTRAINT fk_pay_order FOREIGN KEY (tenant_id, order_id) REFERENCES orders(tenant_id, id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE refunds (
  id            VARCHAR(26) NOT NULL,
  tenant_id     VARCHAR(26) NOT NULL,
  order_id      VARCHAR(26) NOT NULL,
  payment_id    VARCHAR(26) NOT NULL,
  sub_mchid     VARCHAR(32) NOT NULL,
  out_refund_no VARCHAR(64) NOT NULL,
  amount_cents  BIGINT NOT NULL,
  reason        VARCHAR(255) NULL,
  status        VARCHAR(16) NOT NULL DEFAULT 'created',
  created_at    DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  PRIMARY KEY (id),
  UNIQUE KEY uk_tenant_id (tenant_id, id),
  UNIQUE KEY uk_tenant_out_refund (tenant_id, out_refund_no),
  CONSTRAINT fk_ref_pay FOREIGN KEY (tenant_id, payment_id) REFERENCES payments(tenant_id, id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

-- ---------- 优惠券 / 鲜花订阅 ----------
CREATE TABLE coupons (
  id            VARCHAR(26) NOT NULL,
  tenant_id     VARCHAR(26) NOT NULL,
  code          VARCHAR(32) NOT NULL,
  name          VARCHAR(64) NOT NULL,
  amount_cents  BIGINT NOT NULL,
  min_amount_cents BIGINT NOT NULL DEFAULT 0,
  total_qty     INT NULL,
  claimed_qty   INT NOT NULL DEFAULT 0,
  valid_from    DATETIME(3) NULL,
  valid_to      DATETIME(3) NULL,
  status        VARCHAR(16) NOT NULL DEFAULT 'draft',
  PRIMARY KEY (id),
  UNIQUE KEY uk_tenant_id (tenant_id, id),
  UNIQUE KEY uk_tenant_code (tenant_id, code),
  CONSTRAINT fk_coupons_tenant FOREIGN KEY (tenant_id) REFERENCES tenants(id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE subscriptions (
  id            VARCHAR(26) NOT NULL,
  tenant_id     VARCHAR(26) NOT NULL,
  openid        VARCHAR(64) NOT NULL,
  plan_code     VARCHAR(32) NOT NULL COMMENT '周花/月花套餐',
  next_delivery DATE NULL,
  address_json  JSON NULL,
  status        VARCHAR(16) NOT NULL DEFAULT 'active',
  created_at    DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  PRIMARY KEY (id),
  UNIQUE KEY uk_tenant_id (tenant_id, id),
  KEY idx_tenant_status_next (tenant_id, status, next_delivery),
  CONSTRAINT fk_sub_tenant FOREIGN KEY (tenant_id) REFERENCES tenants(id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

-- ---------- 审计 ----------
CREATE TABLE audit_logs (
  id            BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  tenant_id     VARCHAR(26) NOT NULL,
  actor_type    VARCHAR(16) NOT NULL COMMENT 'tenant_user|customer|platform|system',
  actor_id      VARCHAR(26) NULL,
  actor_name    VARCHAR(64) NULL COMMENT '快照，防改名后追溯断链',
  action        VARCHAR(64) NOT NULL COMMENT 'product.update / order.refund ...',
  resource_type VARCHAR(32) NOT NULL,
  resource_id   VARCHAR(40) NULL,
  before_json   JSON NULL,
  after_json    JSON NULL,
  ip            VARCHAR(45) NULL,
  request_id    VARCHAR(40) NULL,
  created_at    DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  PRIMARY KEY (id),
  KEY idx_tenant_created (tenant_id, created_at),
  KEY idx_tenant_resource (tenant_id, resource_type, resource_id),
  CONSTRAINT fk_audit_tenant FOREIGN KEY (tenant_id) REFERENCES tenants(id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COMMENT='只 INSERT，应用账号无 UPDATE/DELETE 权限';

-- ---------- 配置版本（详见 CONFIG-SCHEMA.md） ----------
CREATE TABLE tenant_config_versions (
  id           VARCHAR(26) NOT NULL,
  tenant_id    VARCHAR(26) NOT NULL,
  scope        VARCHAR(16) NOT NULL DEFAULT 'tenant' COMMENT 'tenant|store',
  scope_id     VARCHAR(26) NULL COMMENT 'scope=store 时为 store_id',
  version      INT NOT NULL,
  status       VARCHAR(16) NOT NULL DEFAULT 'draft',
  payload      JSON NOT NULL,
  schema_ver   VARCHAR(16) NOT NULL DEFAULT '1.0',
  created_by   VARCHAR(26) NULL,
  published_at DATETIME(3) NULL,
  created_at   DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  PRIMARY KEY (id),
  UNIQUE KEY uk_tenant_id (tenant_id, id),
  UNIQUE KEY uk_tenant_scope_version (tenant_id, scope, scope_id, version),
  KEY idx_tenant_status (tenant_id, status, version),
  CONSTRAINT fk_cfg_tenant FOREIGN KEY (tenant_id) REFERENCES tenants(id),
  CONSTRAINT chk_cfg_status CHECK (status IN ('draft','preview','published','archived'))
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

-- ---------- 收款账户 ----------
CREATE TABLE tenant_payment_accounts (
  id                    VARCHAR(26) NOT NULL,
  tenant_id             VARCHAR(26) NOT NULL,
  provider              VARCHAR(16) NOT NULL DEFAULT 'wxpay',
  mode                  VARCHAR(24) NOT NULL,
  mchid                 VARCHAR(32) NULL COMMENT '服务商商户号',
  sub_mchid             VARCHAR(32) NULL,
  appid                 VARCHAR(64) NOT NULL,
  cert_ref              VARCHAR(128) NULL COMMENT 'KMS/密钥管理引用，非明文',
  status                VARCHAR(16) NOT NULL DEFAULT 'pending',
  verified_at           DATETIME(3) NULL,
  effective_from        DATETIME(3) NULL,
  effective_to          DATETIME(3) NULL,
  PRIMARY KEY (id),
  UNIQUE KEY uk_tenant_id (tenant_id, id),
  UNIQUE KEY uk_sub_mchid (sub_mchid),
  CONSTRAINT fk_tpa_tenant FOREIGN KEY (tenant_id) REFERENCES tenants(id),
  CONSTRAINT chk_tpa_mode CHECK (mode IN ('sp_sub_mch','profit_share','own_mch'))
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;
```

**迁移存量数据的一段示例（Phase 0 回填）**

```sql
-- 1) 建初蘅自营租户
INSERT INTO tenants (id, code, name, status, plan, mode)
VALUES ('01J9ZKQ8R7N2V6W1X4Y5Z6A7B8', 'chuheng', '初蘅鲜花', 'active', 'chain', 'platform');

-- 2) 存量集合/表补 tenant_id（CloudBase 无 ALTER，需脚本逐条 update）
UPDATE products SET tenant_id = '01J9ZKQ8R7N2V6W1X4Y5Z6A7B8' WHERE tenant_id IS NULL OR tenant_id = '';
-- orders / users / coupons / stores / subscriptions 同理

-- 3) 校验：任何一行 tenant_id 为空都必须阻断上线
SELECT 'products' t, COUNT(*) n FROM products WHERE tenant_id IS NULL
UNION ALL SELECT 'orders', COUNT(*) FROM orders WHERE tenant_id IS NULL;
```

> 生产执行顺序：**先加字段（可空）→ 双写 → 回填 → 校验 0 空值 → 收紧为 NOT NULL → 再开读过滤**。顺序颠倒会导致写路径插入失败。

---

## 8. 跨租户测试用例（上线门槛）

| # | 场景 | 前置 | 操作 | 期望 |
|---:|---|---|---|---|
| TC-01 | 读他人商品详情 | A、B 各 1 商品 | A 的 token 调 `GET /v1/products/{B_pid}` | 404，且响应体不含 B 名称 |
| TC-02 | 列表参数注入 | A 有 3 商品，B 有 5 | A 调 `GET /v1/products?tenantId={B}` | 200，仅返回 A 的 3 条；`tenant_hint_ignored` 计数 +1 |
| TC-03 | 改他人商品 | 同上 | A 的 token `PATCH /v1/admin/products/{B_pid}` | 404；B 商品未被修改 |
| TC-04 | 订单详情越权 | B 有 1 单 | A token `GET /v1/orders/{B_oid}` | 404 |
| TC-05 | 后台订单列表 | A/B 均有单 | A owner 登录后台调 `GET /v1/admin/orders` | 仅 A 的单，分页 total 正确 |
| TC-06 | 退款越权 | B 有已支付单 | A finance token `POST /v1/admin/refunds`（B 的 order_id） | 404 + 告警事件 |
| TC-07 | 优惠券核销 | A 券 / B 用户 | B 用户核销 A 的券 | 404/409，不进流水 |
| TC-08 | 支付回调伪造 | — | 伪造 `sub_mchid` 或篡改金额的回调 | 400 + 告警；订单状态不变 |
| TC-09 | 文件跨租户 | A 有导出文件 | B 的 token 请求 A 的文件 URL | 403；直连对象存储 URL 也失效（签名含 tenant） |
| TC-10 | 缓存串租户 | A/B 配置不同（品牌色/module 数） | 交替高频请求 A 与 B 的 `GET /v1/config/{tenantCode}/version` + `/{version}` | 各自正确；CDN 键含 `tenantCode`，无交叉命中；`X-Cache` 可复核 |
| TC-11 | 平台代操作缺 reason | platform_ops | 仅带 `X-Impersonate-Tenant` | 400 `REASON_REQUIRED` |
| TC-12 | 平台代操作合规 | platform_ops | 带 reason 读 A 订单 | 200 + 双审计（平台/租户各一条） |
| TC-13 | 目录遍历 | — | 构造 `../` 或遍历 id 前缀猜测 | 全部 404，无批量泄露 |
| TC-14 | 导出任务越权 | A 创建导出 | B 调用 `GET /v1/admin/exports/{A_job}` | 404 |
| TC-15 | 员工跨店 | staff 绑定 st_01 | 查 st_02 的订单 | 403 `OUT_OF_SCOPE` |
| TC-16 | 权限回收即时性 | staff 被禁用 | 用旧 token 继续请求 | 401（`token_version` 失配） |

**自动化要求**
- 每条用例必须有 e2e 脚本，纳入 CI，PR 合并前必跑。
- 复用同一套夹具：`seedTenantA()` / `seedTenantB()`，避免"偶发通过"。
- 断言不仅是状态码，还要断言**响应体不含对方任何标识**（名称、电话、order_no）。

---

## 9. 上线门槛（Definition of Done）

- [ ] 所有租户表（§7 共 13 张，其中 CI 扫描的 9 张核心表优先）`tenant_id` 100% 非空，裸查询为 0
- [ ] §8 全部 16 条用例通过，且已进 CI
- [ ] 支付：无默认商户号回退；下单/退款/对账均带 `tenant_id`
- [ ] 后台鉴权不再依赖单一 `ADMIN_PASSWORD`【Phase 0 必须清除】
- [ ] 审计：写操作 100% 落 `audit_logs`，商家可见平台访问记录
- [ ] 密钥：AppSecret/商户证书只在服务端密钥管理，仓库与日志零明文
- [ ] 数据权利：导出/删除有入口、有时限、有契约条款

---

## 10. 决策记录（供 Lead 交叉引用）

| ID | 决策 | 备选与被拒原因 |
|---|---|---|
| D1 | 租户一律服务端派生（AppID/入口码/会话），客户端 `tenantId` 忽略或 403 | 备选"前端传 tenantId + 后端校验"：前端可篡改、测试覆盖不了所有入口 |
| D2 | 角色→权限用服务端常量 + `token_version` 失效 | 备选"JWT 内置全量权限"：权限回收要等 token 过期，不可接受 |
| D3 | 支付走服务商子商户（Phase 3），平台不碰货款 | 备选"平台商户 + 分账"：分账限制多、退款链路复杂；"单商户收所有钱"= 二清，禁止 |
| D4 | 顾客与后台账号分表（`tenant_customers` / `tenant_users`） | 合并会把后台角色字段暴露给顾客端，鉴权路径混淆 |
| D5 | `subscriptions` 专指顾客鲜花订阅；SaaS 套餐另用 `tenant_billing_subscriptions` | 同名两义会导致计费与履约代码互相污染 |
| D6 | MySQL 8 过渡，PostgreSQL 备选（RLS 可做纵深防御） | MySQL 无 RLS，隔离完全依赖应用层；CloudBase 过渡期必须全部走云函数 |
