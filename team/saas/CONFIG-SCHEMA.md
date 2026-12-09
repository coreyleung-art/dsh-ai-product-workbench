# 初蘅小程序 SaaS：配置 Schema 与发布机制

> 版本 v1.0 ｜ 2026-11-05 ｜ 作者：saas-architect（CTO + 安全合规 + PM）
> 上游：[MINIPROGRAM-SAAS-ARCHITECTURE.md](../../docs/MINIPROGRAM-SAAS-ARCHITECTURE.md) §4 ｜ 配套：[TENANT-MODEL.md](TENANT-MODEL.md)、[API-CONTRACT.md](API-CONTRACT.md)

**目标**：让"换品牌、改首页、改配送规则、开关功能"**不再需要改代码/发版**，同时保证配置错误不会把线上打挂。
**边界**：配置解决 80% 的差异；剩下 20%（特殊交互、特殊流程）走付费定制，不进配置中心，避免配置系统膨胀成"低代码平台"。

---

## 1. 设计原则

| 编号 | 原则 | 理由 |
|---|---|---|
| C1 | **配置是数据，不是代码**：不含 JS/模板/表达式 | 无法审计、无法预览、有 XSS/RCE 风险 |
| C2 | **不可变版本**：发布后 payload 不可改，只能发新版本 | 回滚可复现，事故可定位 |
| C3 | **声明式 + 白名单**：所有可选值都在 enum 内 | 防止"配出一个代码不认识的页面" |
| C4 | **服务端为准，客户端只做渲染**：功能开关的服务端判定优先 | 前端隐藏按钮 ≠ 关闭功能（参见安全角色禁区） |
| C5 | **失败可降级**：远端 > 本地缓存 > 发版内置默认 > 极简兜底 | 配置服务挂了不能白屏 |
| C6 | **按租户 + 门店两级**：`scope=tenant` 为主，`scope=store` 覆盖少量字段 | 连锁需要单店差异（营业时间/配送费） |
| C7 | **发布可审计**：谁、何时、从哪个版本、改了什么 | 商家纠纷与事故复盘 |

---

## 2. 配置域与存储模型

### 2.1 五个配置域

| 域 | 内容 | 变更频率 | 谁能改 |
|---|---|---|---|
| `brand` | 名称、Slogan、logo、主色/辅色、字体、分享卡片 | 低 | owner |
| `page` | TabBar、首页模块顺序与内容、主题（圆角/底色） | 中 | owner / manager（草稿） |
| `commerce` | 配送费、免配门槛、服务半径、营业时间、起送价、退款规则 | 中 | owner |
| `features` | 订阅/社区/积分/优惠券/评价/发票等开关 | 低 | owner（受套餐上限约束） |
| `limits` | 分页大小、轮播上限等技术性上限 | 极低 | 平台（只读） |

> 商品目录（分类/场景/规格模板）建议独立成 `catalog`，本期复用现有 `products` 的字段与常量，**不塞进配置 JSON**（体量大、变更频繁、需要分页），见 §9 决策 D-C2。

### 2.2 存储模型

```text
tenant_config_versions
  id, tenant_id, scope('tenant'|'store'), scope_id(store_id|null),
  version(INT), status('draft'|'preview'|'published'|'archived'),
  schema_ver('1.0'), payload(JSON), created_by, published_at, created_at

UNIQUE (tenant_id, scope, scope_id, version)
```

**解析顺序**：`store` 作用域的 payload 对 `tenant` 做**浅层覆盖**（只允许覆盖 `commerce.businessHours`、`commerce.deliveryFeeCents`、`commerce.serviceRadiusMeters`、`page.home.modules` 四个白名单路径）。其余字段门店级写入直接拒绝。

### 2.3 套餐上限（features 的硬约束）

```text
effectiveFlag = planAllows(tenant.plan, flag) AND tenantConfig.features[flag]

standard : subscription=false, community=false, points=false, coupon=true, pickup=true
pro      : subscription=true,  community=true,  points=true,  coupon=true, pickup=true
chain    : 全部 true + 多门店报表
whitelabel: 全部 true + 自定义域名/独立支付
```

- 套餐上限在**服务端**判定（下单/发券/开订阅时校验），前端只按 `effectiveFlag` 渲染。
- 租户把 `subscription` 设为 `true` 但套餐不含 → **发布时校验失败**（不是运行时静默降级），避免"配了却不生效"。

---

## 3. 完整配置 JSON 示例

```json
{
  "schemaVersion": "1.0",
  "tenantId": "01J9ZKQ8R7N2V6W1X4Y5Z6A7B8",
  "scope": "tenant",
  "version": 12,
  "publishedAt": "2026-11-05T02:00:00Z",
  "publishedBy": "tu_01J9ZK...",

  "brand": {
    "name": "初蘅鲜花",
    "slogan": "把季节，做成花束",
    "logo": {
      "url": "https://cdn.example.com/tenants/01J9ZK.../brand/logo-2x.png",
      "width": 160,
      "height": 48
    },
    "primaryColor": "#2C2422",
    "accentColor": "#B08D57",
    "onPrimaryColor": "#FFFFFF",
    "fontFamily": "Zhiyi Sans",
    "shareCard": {
      "title": "初蘅鲜花 · 当季花礼",
      "image": "https://cdn.example.com/tenants/01J9ZK.../brand/share-5x4.jpg",
      "path": "/pages/index/index"
    }
  },

  "page": {
    "tabBar": {
      "color": "#8A817C",
      "selectedColor": "#2C2422",
      "items": [
        { "key": "home",    "text": "首页",   "icon": "https://cdn.example.com/.../tab-home.png",    "path": "/pages/index/index" },
        { "key": "category","text": "花礼",   "icon": "https://cdn.example.com/.../tab-shop.png",    "path": "/pages/category/index" },
        { "key": "calendar","text": "花事",   "icon": "https://cdn.example.com/.../tab-cal.png",     "path": "/pages/calendar/index" },
        { "key": "mine",    "text": "我的",   "icon": "https://cdn.example.com/.../tab-mine.png",    "path": "/pages/mine/index" }
      ]
    },
    "home": {
      "modules": [
        { "id": "hero",   "type": "hero",   "enabled": true,
          "props": { "slides": [
            { "image": "https://cdn.example.com/tenants/01J9ZK.../home/hero-summer.jpg",
              "title": "夏日花礼", "subtitle": "当季限定", "cta": "即刻订花",
              "target": { "type": "category", "value": "seasonal" } }
          ], "autoplay": true, "intervalMs": 4000 } },
        { "id": "scenes", "type": "scenes", "enabled": true,
          "props": { "title": "按场景选花", "items": [
            { "key": "birthday", "text": "生日", "image": "https://cdn.example.com/.../scene-birthday.jpg" },
            { "key": "anniversary", "text": "纪念日", "image": "https://cdn.example.com/.../scene-anniv.jpg" }
          ] } },
        { "id": "series", "type": "series", "enabled": true,
          "props": { "title": "四大系列", "source": "series" } },
        { "id": "calendar", "type": "calendar", "enabled": true,
          "props": { "title": "花事日历" } },
        { "id": "subscription", "type": "subscription", "enabled": true,
          "props": { "title": "周花订阅" } },
        { "id": "community", "type": "community", "enabled": false,
          "props": { "title": "花友社区" } }
      ]
    },
    "theme": { "radius": "md", "background": "#F7F4F0", "card": "#FFFFFF" }
  },

  "commerce": {
    "currency": "CNY",
    "minOrderCents": 0,
    "deliveryFeeCents": 600,
    "freeDeliveryMinCents": 9900,
    "serviceRadiusMeters": 8000,
    "businessHours": [
      { "days": ["mon","tue","wed","thu","fri","sat","sun"], "open": "10:00", "close": "22:00" }
    ],
    "pickup": { "enabled": true, "storesOnly": ["st_01"] },
    "refund": {
      "unpaidCancelMinutes": 30,
      "paidCancelWindowMinutes": 120,
      "preparedNoRefund": true
    },
    "invoice": { "enabled": false }
  },

  "features": {
    "subscription": true,
    "community": false,
    "points": true,
    "coupon": true,
    "delivery": true,
    "pickup": true,
    "review": true,
    "invoice": false,
    "share": true
  },

  "limits": { "productPageSize": 20, "maxHeroSlides": 5, "maxModules": 8 },
  "minClientVersion": "2.0.0"
}
```

**取值约定**
- 金额一律 **整数分**（`600` = ¥6.00），避免浮点误差；展示层除以 100。
- 颜色一律 `#RRGGBB`（大写），不支持 rgb()/hsl()/透明度语法。
- 图片一律 HTTPS 且域名在平台白名单（§7.3）。
- 时间一律 24 小时制 `HH:mm`，时区固定 `Asia/Shanghai`（本期不做多时区）。
- 所有 id 在租户内唯一，形如 `^[a-z0-9_-]{1,32}$`。

---

## 4. JSON Schema 草图（Draft 2020-12）

```json
{
  "$schema": "https://json-schema.org/draft/2020-12/schema",
  "$id": "https://schema.chuheng.app/tenant-config/1.0.json",
  "title": "TenantConfig",
  "type": "object",
  "required": ["schemaVersion", "brand", "page", "commerce", "features"],
  "additionalProperties": false,
  "properties": {
    "schemaVersion": { "const": "1.0" },
    "tenantId":      { "type": "string", "minLength": 26, "maxLength": 26 },
    "scope":         { "enum": ["tenant", "store"] },
    "version":       { "type": "integer", "minimum": 1 },
    "publishedAt":   { "type": "string", "format": "date-time" },
    "publishedBy":   { "type": "string" },
    "minClientVersion": { "type": "string", "pattern": "^\\d+\\.\\d+\\.\\d+$" },
    "brand":    { "$ref": "#/$defs/brand" },
    "page":     { "$ref": "#/$defs/page" },
    "commerce": { "$ref": "#/$defs/commerce" },
    "features": { "$ref": "#/$defs/features" },
    "limits":   { "$ref": "#/$defs/limits" }
  },

  "$defs": {
    "color": { "type": "string", "pattern": "^#[0-9A-F]{6}$" },
    "url":   { "type": "string", "format": "uri", "pattern": "^https://" },
    "key":   { "type": "string", "pattern": "^[a-z0-9_-]{1,32}$" },
    "cents": { "type": "integer", "minimum": 0, "maximum": 100000000 },

    "brand": {
      "type": "object",
      "required": ["name", "logo", "primaryColor", "accentColor", "onPrimaryColor"],
      "additionalProperties": false,
      "properties": {
        "name":   { "type": "string", "minLength": 1, "maxLength": 24 },
        "slogan": { "type": "string", "maxLength": 40 },
        "logo": {
          "type": "object",
          "required": ["url"],
          "additionalProperties": false,
          "properties": {
            "url":    { "$ref": "#/$defs/url" },
            "width":  { "type": "integer", "minimum": 24, "maximum": 512 },
            "height": { "type": "integer", "minimum": 24, "maximum": 512 }
          }
        },
        "primaryColor":   { "$ref": "#/$defs/color" },
        "accentColor":    { "$ref": "#/$defs/color" },
        "onPrimaryColor": { "$ref": "#/$defs/color" },
        "fontFamily":     { "enum": ["Zhiyi Sans", "PingFang SC", "Source Han Serif SC"] },
        "shareCard": {
          "type": "object",
          "additionalProperties": false,
          "properties": {
            "title": { "type": "string", "maxLength": 34 },
            "image": { "$ref": "#/$defs/url" },
            "path":  { "type": "string", "pattern": "^/pages/" }
          }
        }
      }
    },

    "module": {
      "type": "object",
      "required": ["id", "type", "enabled"],
      "additionalProperties": false,
      "properties": {
        "id":      { "$ref": "#/$defs/key" },
        "enabled": { "type": "boolean" },
        "type":    { "enum": ["hero","scenes","series","calendar","subscription","community","coupon","review","notice"] },
        "props":   { "type": "object", "maxProperties": 20 }
      }
    },

    "page": {
      "type": "object",
      "required": ["tabBar", "home"],
      "additionalProperties": false,
      "properties": {
        "tabBar": {
          "type": "object",
          "required": ["items"],
          "additionalProperties": false,
          "properties": {
            "color":         { "$ref": "#/$defs/color" },
            "selectedColor": { "$ref": "#/$defs/color" },
            "items": {
              "type": "array", "minItems": 2, "maxItems": 5,
              "items": {
                "type": "object",
                "required": ["key", "text", "icon", "path"],
                "additionalProperties": false,
                "properties": {
                  "key":  { "enum": ["home","category","calendar","mine"] },
                  "text": { "type": "string", "maxLength": 4 },
                  "icon": { "$ref": "#/$defs/url" },
                  "path": { "type": "string", "pattern": "^/pages/" }
                }
              }
            }
          }
        },
        "home": {
          "type": "object",
          "required": ["modules"],
          "additionalProperties": false,
          "properties": {
            "modules": {
              "type": "array", "minItems": 1, "maxItems": 8,
              "items": { "$ref": "#/$defs/module" }
            }
          }
        },
        "theme": {
          "type": "object",
          "additionalProperties": false,
          "properties": {
            "radius":     { "enum": ["none","sm","md","lg"] },
            "background": { "$ref": "#/$defs/color" },
            "card":       { "$ref": "#/$defs/color" }
          }
        }
      }
    },

    "commerce": {
      "type": "object",
      "required": ["minOrderCents", "deliveryFeeCents", "freeDeliveryMinCents",
                   "serviceRadiusMeters", "businessHours"],
      "additionalProperties": false,
      "properties": {
        "currency":              { "const": "CNY" },
        "minOrderCents":         { "$ref": "#/$defs/cents" },
        "deliveryFeeCents":      { "$ref": "#/$defs/cents" },
        "freeDeliveryMinCents":  { "$ref": "#/$defs/cents" },
        "serviceRadiusMeters":   { "type": "integer", "minimum": 500, "maximum": 30000 },
        "businessHours": {
          "type": "array", "minItems": 1, "maxItems": 7,
          "items": {
            "type": "object",
            "required": ["days", "open", "close"],
            "additionalProperties": false,
            "properties": {
              "days":  { "type": "array", "minItems": 1, "items": { "enum": ["mon","tue","wed","thu","fri","sat","sun"] } },
              "open":  { "type": "string", "pattern": "^([01]\\d|2[0-3]):[0-5]\\d$" },
              "close": { "type": "string", "pattern": "^([01]\\d|2[0-3]):[0-5]\\d$" }
            }
          }
        },
        "pickup": {
          "type": "object", "additionalProperties": false,
          "properties": {
            "enabled":    { "type": "boolean" },
            "storesOnly": { "type": "array", "items": { "type": "string" } }
          }
        },
        "refund": {
          "type": "object", "additionalProperties": false,
          "properties": {
            "unpaidCancelMinutes":     { "type": "integer", "minimum": 1, "maximum": 1440 },
            "paidCancelWindowMinutes": { "type": "integer", "minimum": 0, "maximum": 1440 },
            "preparedNoRefund":        { "type": "boolean" }
          }
        },
        "invoice": {
          "type": "object", "additionalProperties": false,
          "properties": { "enabled": { "type": "boolean" } }
        }
      }
    },

    "features": {
      "type": "object",
      "required": ["subscription","coupon","delivery","pickup"],
      "additionalProperties": false,
      "properties": {
        "subscription": { "type": "boolean" },
        "community":    { "type": "boolean" },
        "points":       { "type": "boolean" },
        "coupon":       { "type": "boolean" },
        "delivery":     { "type": "boolean" },
        "pickup":       { "type": "boolean" },
        "review":       { "type": "boolean" },
        "invoice":      { "type": "boolean" },
        "share":        { "type": "boolean" }
      }
    },

    "limits": {
      "type": "object",
      "additionalProperties": false,
      "properties": {
        "productPageSize": { "type": "integer", "minimum": 5, "maximum": 50 },
        "maxHeroSlides":   { "type": "integer", "minimum": 1, "maximum": 10 },
        "maxModules":      { "type": "integer", "minimum": 1, "maximum": 8 }
      }
    }
  }
}
```

**Schema 之外必须做的语义校验（服务端）**

| 编号 | 校验 | 失败处理 |
|---|---|---|
| V1 | `onPrimaryColor` 与 `primaryColor` 对比度 ≥ 4.5:1（WCAG AA） | 发布失败 |
| V2 | 图片域名在 `asset_domains` 白名单，且 HEAD 返回 200 + content-type 为图片 | 发布失败 |
| V3 | 模块 `id` 在租户内唯一；`type` 不重复超过 1 次（同类型多实例仅 `notice` 允许） | 发布失败 |
| V4 | `features` 是否超出套餐上限（§2.3） | 发布失败 |
| V5 | `tabBar.items` 的 `path` 必须存在于当前小程序 `app.json` 页面清单 | 发布失败 |
| V6 | `businessHours.open < close`；跨天营业需显式拆成两条 | 发布失败 |
| V7 | 文本长度（名称/标题/Slogan）符合上限，且不含 HTML 标签 | 发布失败 |
| V8 | 未知 `module.type` | **跳过该模块并上报**（前向兼容，不整体失败） |
| V9 | `schemaVersion` 与当前服务端支持版本不匹配 | 拒绝发布（需升级） |

> V8 与"失败可降级"原则一致：旧客户端遇到新模块类型应忽略，而不是白屏。

---

## 5. 生命周期

### 5.1 状态机

```text
                       (发布：Schema + V1–V9 校验通过)
   draft ───────────────────────────────────────────▶ published ──▶ archived
     ▲   │                                               │      （被新版本取代）
     │   └──(预览：签 5 分钟 token)──▶ preview ──(发布)──▶ │
     │                                                   │
     └──────(编辑已发布配置 = 复制当前 published 生成新 draft，version+1)──────┘

   同一时刻每个 (tenant, scope, scope_id) 只有一个 published；回滚不改历史，
   而是用旧 payload 生成一个新版本（见 §6.2）。
```

### 5.2 状态与操作矩阵

| 当前状态 | 允许操作 | 操作者 | 副作用 |
|---|---|---|---|
| `draft` | 编辑、预览、删除 | owner / manager | 无 |
| `draft` | 发布 | **owner only** | 校验 → 生成 `published`，旧 `published` 转 `archived` |
| `preview` | 预览链接（5 分钟签名 token） | owner / manager | 不对外，不进 CDN |
| `published` | 只读、被回滚引用 | — | 不可修改（C2） |
| `archived` | 只读 | — | 保留 24 个月，可被"回滚"复制 |

- **一次只有一个 `published`**（每 `tenant+scope`），发布时用乐观锁 `version` 保证串行。
- 编辑已发布配置 = 基于当前 published payload **复制**出新 draft（version+1），不原地改。
- 发布需二次确认（前端弹窗 + 服务端 `confirm=true`），并写 `audit_logs`（`before/after` 摘要，非全量 JSON 以免日志膨胀）。

---

## 6. 版本与回滚

### 6.1 版本号规则

| 变化 | 版本号 | 说明 |
|---|---|---|
| 任意内容改动 | `version + 1`（单调递增 int） | 不做语义化版本，配置是数据快照 |
| `schemaVersion` 升级 | 独立字段，major 变更 | 客户端必须兼容读旧版本 |
| 回滚 | **新版本号**（如 v13 = v11 的 payload） | 历史不可变，禁止把 `published` 改回 `archived` |

### 6.2 回滚（copy-on-rollback）

```text
POST /v1/admin/config/rollback
{ "toVersion": 11, "reason": "首页轮播错图" }
        │
        ├─ 校验：v11 属于本租户且 status ∈ {published, archived}
        ├─ 按 v11.payload 重建，但重跑 V1–V7 校验（旧配置可能已不符合新套餐/新页面）
        ├─ 生成 v13，status=published；v12 → archived
        └─ 写 audit_logs(action='config.rollback', detail={from:12,to:11,as:13})
```

**回滚失败的处理**：旧 payload 校验不过（例如对应页面已下线）→ 返回具体校验项，提示"选择性恢复"（前端支持 diff 视图，勾选要恢复的字段）。不做静默部分回滚。

### 6.3 发布影响面

| 影响 | 处理 |
|---|---|
| CDN | 版本化 URL 不变；`/v1/config/{tenantCode}/version` 短 TTL（30s）自然过期，必要时主动 purge |
| 客户端 | 下次冷启动 / 前台唤醒时探测新版本；不强退 |
| 服务端缓存 | `t:{tenant}:cfg:latest` 主动删除（publish 后） |
| 门店级覆盖 | 只失效该 store 的 key |

---

## 7. 小程序如何解析配置

### 7.1 启动时序（三段式：轻探测 → 取不可变版本 → 合并默认值）

```text
冷启动 / 前台唤醒（>5 分钟）
        │  tenantCode 来自登录响应 tenant.code（服务端会与 token 的 tid 比对）
        ├─1. GET /v1/config/{tenantCode}/version   （轻量，返回 {version, etag, minClientVersion}）
        │       Header: If-None-Match: <本地 etag>
        │       304 → 直接用本地缓存
        │
        ├─2. 本地 version ≠ 远端 version
        │       GET /v1/config/{tenantCode}/{version}   （不可变 URL，CDN 强缓存 1 年）
        │
        ├─3. 深合并：merge(DEFAULT_CONFIG, tenantPayload)
        │       - 对象：逐层 deep merge
        │       - 数组：整体替换（不合并，避免"删不掉的模块"）
        │       - 未知字段：丢弃并打点（防脏数据渲染）
        │
        └─4. 写入 storage：{ version, etag, payload, fetchedAt }
```

> **为什么 URL 里必须有 `tenantCode`**：CDN / 边缘缓存只按 URL 做键，不含租户的 URL 会让 A 租户拿到 B 租户的品牌与首页（串品牌事故，且会被误判为"配置没生效"）。这属于数据隔离问题，不得用 `Vary: Authorization` 绕过（CDN 基本不生效）。

### 7.2 伪代码

```js
const CONFIG_KEY = 'cfg:tenant';           // 与 tenant 绑定（TENANT-MODEL §5 L4）
const MAX_STALE_HOURS = 72;

async function bootstrapConfig(tenantCode) {   // tenantCode 来自登录响应
  const local = storage.get(CONFIG_KEY);
  try {
    const probe = await api.get(`/v1/config/${tenantCode}/version`,
      { headers: local?.etag ? { 'If-None-Match': local.etag } : {} });

    if (probe.notModified && local) return finalize(local.payload, 'cache');

    if (local && local.version === probe.version) return finalize(local.payload, 'cache');

    const res = await api.get(`/v1/config/${tenantCode}/${probe.version}`, { cache: 'force-cache' });
    storage.set(CONFIG_KEY, { version: res.version, etag: res.etag, payload: res.payload, fetchedAt: Date.now() });
    return finalize(res.payload, 'remote');
  } catch (e) {
    if (local && ageHours(local) < MAX_STALE_HOURS) return finalize(local.payload, 'stale');
    return finalize(BUNDLED_DEFAULT, 'bundled');   // 发版内置快照
  }
}

function finalize(payload, source) {
  metrics.report('config.source', source);          // 监控降级率
  if (semver.lt(APP_VERSION, payload.minClientVersion)) {
    // 不阻塞主流程：用 bundled，并在"我的"页提示升级
    return { ...deepMerge(DEFAULT_CONFIG, BUNDLED_DEFAULT), _forceUpgrade: true };
  }
  return deepMerge(DEFAULT_CONFIG, payload);        // DEFAULT_CONFIG = 代码内最小安全默认
}
```

### 7.3 兜底链（必须四级，缺一不可）

| 级别 | 来源 | 生效条件 | 内容 |
|---:|---|---|---|
| 1 | 远端 `published` | 正常 | 租户完整配置 |
| 2 | 本地缓存（可过期） | 网络失败/超时 | 上次成功版本，≤72h |
| 3 | 发版内置 `BUNDLED_DEFAULT` | 首次安装即离线 | 该租户发版时的配置快照（构建期注入） |
| 4 | 代码内 `DEFAULT_CONFIG` | 缓存损坏/JSON 解析失败 | 白底、系统色、无 Banner、无品牌 logo |

- **禁止**：远端失败时回落到"另一个租户"的配置（这是串租户，不是降级）。
- 兜底态必须在 UI 上可见（顶部提示"当前网络异常"），不做静默。
- 每次降级打点 `config.source` + `config.version`，降级率 > 1%（5 分钟窗口）告警。

### 7.4 缓存规则

| 层 | Key / 路径 | TTL | 失效方式 |
|---|---|---|---|
| CDN（不可变） | `/v1/config/{tenantCode}/{version}` | 1 年，`immutable` | 不需要（URL 变即新内容） |
| CDN（探测） | `/v1/config/{tenantCode}/version` | 30s + ETag | 自然过期 |
| 服务端 Redis | `t:{tenantId}:cfg:latest` | 60s | publish 时 DEL |
| 服务端 Redis | `t:{tenantId}:cfg:v:{version}` | 24h | LRU |
| 客户端 storage | `cfg:tenant` | 72h（可过期读） | 版本变化时覆盖 |
| 预览 | `/v1/config/{tenantCode}/preview?token=` | 不缓存（`no-store`） | 5 分钟签名过期 |

---

## 8. 与现有硬编码的映射（迁移用）

> 现状依据：`docs/MINIPROGRAM-SAAS-ARCHITECTURE.md` §0「品牌/素材」与 §4.1 配置分层。
> 具体文件行号与字段名标【待核对】——本轮未克隆私有仓。

| 现状位置（据架构文档） | 现状内容 | 迁移到配置字段 | 风险 |
|---|---|---|---|
| `app.json` `tabBar` | 固定 4–5 个 tab、图标路径【待核对】 | `page.tabBar` | 页面 path 必须存在于 `app.json`（V5） |
| `app.json` `window`/样式 | 导航栏色、背景色【待核对】 | `page.theme` + `brand.primaryColor` | 旧机型兼容 |
| `index.js` 首页模块 | 模块顺序与文案写死【待核对】 | `page.home.modules` | 模块 type 需与前端组件注册表对齐 |
| `asset-map.json` | 图片/字体 CDN 地址写死【待核对】 | `brand.logo` / `brand.shareCard` / 模块 `props` 中的图片 | 域名白名单 + 图片尺寸 |
| 品牌名/Slogan（散落多处） | 硬编码文案【待核对】 | `brand.name` / `brand.slogan` | 遗漏点需全局搜索 |
| 配送费/免配/半径（前端常量） | 写死【待核对】 | `commerce.*` | 必须改为**服务端下单校验**（前端常量不可信） |
| 订阅/社区入口显隐 | 写死【待核对】 | `features.*` + 套餐上限 | 服务端必须二次校验 |
| 字体（"Zhiyi Sans" 等） | 打包/远程加载 | `brand.fontFamily`（enum） | 不支持的字体回落系统字体 |

**迁移原则**：先在代码里加一层 `config.get(path, defaultValue)`，把硬编码改成"读配置 + 原值作默认"，一次只搬一个域，搬完一个域跑一次回归；**不一次性删除硬编码**，避免回滚困难。

---

## 9. 决策记录

| ID | 决策 | 被拒方案与原因 |
|---|---|---|
| D-C1 | 配置用**不可变版本 + copy-on-rollback** | 备选"原地改 published"：无法复现事故、无法审计 |
| D-C2 | 商品目录不进配置 JSON，继续用表 + 分类常量 | 塞进 JSON 会导致 payload 过大、无法分页、每次改商品都要发配置 |
| D-C3 | 模块用 `type` + 白名单 `props`，禁止表达式/脚本 | 低代码表达式 = 安全与可测性灾难 |
| D-C4 | 客户端深合并、数组整体替换、未知字段丢弃 | 数组合并会出现"删不掉的模块"；未知字段直出会渲染脏数据 |
| D-C5 | 套餐上限在**发布时**校验，而不是运行时静默降级 | 静默降级会让商家"以为开了"，产生客诉 |
| D-C6 | 门店级只允许覆盖 4 个白名单路径 | 全量覆盖会导致"改一处、四处不一致" |

---

## 10. 验收清单

- [ ] JSON Schema 进 CI：`npm run validate:config` 对示例/存量配置全绿
- [ ] V1–V9 语义校验都有单测，错误信息可定位到字段路径
- [ ] 发布/回滚/预览各 1 条 e2e；回滚后线上 payload 与目标版本逐字段相等
- [ ] 断网、超时、500、JSON 损坏、版本不兼容 5 种降级场景各 1 条测试
- [ ] 换品牌演练：用**同一套代码**渲染 3 套不同 `brand`+`page` 配置，无布局断裂
- [ ] 配置发布不影响已打开的会话（不要求重启小程序）
- [ ] 发布/回滚 100% 落 `audit_logs`
- [ ] 降级率监控与告警上线

---

## 11. 待核对

1. `app.json` 实际页面数（架构文档写 37 个页面、40+ 页面两种口径）与 tabBar 配置位置。
2. `asset-map.json` 的字段结构与图片域名清单（决定白名单初始值）。
3. 首页模块的真实 type 清单与顺序（决定 `module.type` enum 初版）。
4. 现有配送费/免配门槛在前端还是云函数计算（决定迁移时是否要改下单校验）。
5. 字体 "Zhiyi Sans" 的加载方式（打包 or 远程），影响首屏与兜底。
