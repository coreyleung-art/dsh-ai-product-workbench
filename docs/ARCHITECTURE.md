# 架构与数据流

本文说明 `ai-product-workbench` 的模块边界、读写路径、一次「登记 → 发布 → 聚合」的完整时序、扩展点与失败隔离策略。字段定义以 [CONTRACT.md](CONTRACT.md) 为唯一真源；本文只解释「谁调用谁」和「出错时发生什么」。

## 1. 模块边界

| 层 | 文件 | 职责 | 不做什么 |
|---|---|---|---|
| 视图层 | `src/**` → `client.js` | DSH 面板：产物、发布、看板、渠道、候选 | 不直接读写文件；不拼 SQL；不存业务状态 |
| HTTP 适配层 | `lib/http.js` | 注册路由、解析 query/body、CSRF 头校验、错误映射、1MB 上限 | 不实现业务规则 |
| 工具适配层（Host） | `lib/tools.js` | 把 `aiwb_*` 注册成 DSH Host 工具，`execute(args)` 返回对象 | 不实现业务规则 |
| 工具适配层（MCP） | `bin/ai-product-workbench-mcp.mjs` | stdio NDJSON JSON-RPC 2.0，声明 11 个工具，转发到 service | 不实现业务规则；不落盘 |
| 业务层 | `lib/service.js` | **唯一业务入口**：校验、状态机、聚合、建议算法、审计 | 不直接拼 JSON 文件；不 import 适配器实现 |
| 领域模型 | `lib/model.js` | 枚举、`LABELS`、校验与规范化、派生字段 | 不写盘；不发请求 |
| 持久化 | `lib/store.js` | 数据目录解析、seed、原子写、`.bak`、串行 `mutate` | 不关心业务状态机 |
| 适配器加载 | `lib/adapters.js` | 扫描内置 + `AIWB_ADAPTER_DIR`，生成 Channel 视图 | 不调用业务层 |
| 适配器实现 | `lib/adapters/*.adapter.mjs` | 模拟发布、模拟同步收入 | 不 import `service.js` / `store.js`；不读写 `data.json` |
| 种子数据 | `lib/seed.js` | 首次启动的演示数据 | 不覆盖已有数据 |

依赖方向是单向的：

```text
UI / HTTP / MCP / Host tools
            │
            ▼
       service.js
        │      │
        ▼      ▼
   store.js  adapters.js
                │
                ▼
       *.adapter.mjs（内置 / 外部）
```

`model.js` 被 service、store、adapters 共同依赖，属于叶子模块。**适配器绝不能反向依赖 service / store**，否则外部适配器会把核心一起拖进加载循环。

## 2. 数据模型与持久化

- 单个 `data.json` 保存全部业务状态：`schemaVersion`、`settings`、`seq`、`products`、`channels`（只存覆盖配置）、`releases`、`revenue`、`candidates`、`activity`。
- `channels` **不存渠道定义**。渠道定义来自适配器扫描结果，`data.channels` 只保存 `{ id, enabled, config, updatedAt }` 覆盖项。这样新增适配器不需要改数据迁移。
- 读取时 `store.read()` 会把文档规范化为当前 schema 版本；首次读取空目录会自动 seed 并落盘。
- 写入走 `store.mutate(fn)`：串行 read-modify-write。同一个 Store 实例上的并发写不会互相覆盖。跨进程（Host 与 MCP 同时写同一目录）没有文件锁，**同一时间只建议一个写入进程**。
- 落盘格式固定 UTF-8、2 空格缩进、末尾换行；写临时文件后 rename；旧文件保留为 `data.json.bak`。
- `seq` 为各类实体提供自增序号，生成 `prd_` / `rel_` / `rev_` / `cand_` / `act_` 前缀 id。

## 3. 三条写路径，一个业务入口

### 3.1 面板（HTTP）

```text
浏览器同源 fetch
  → /ai-product-workbench/api/*
  → CSRF 头校验（非 GET）
  → 解析 query / body（1MB 上限）
  → service.*
  → { ok:true, ... } 或 { ok:false, code, error }
```

面板不缓存业务数据，所有状态以 `/state` 与各列表接口为准。

### 3.2 DSH Agent 工具

```text
模型调用 aiwb_*
  → lib/tools.js execute(args)
  → service.*
  → 返回结构化对象（直接进对话上下文）
```

Host 工具与 MCP 工具**同名、同 schema、同 service**，只是传输方式不同。

### 3.3 独立 MCP 服务器

```text
MCP 客户端（Claude / Cursor / DSH mcp-client）
  → stdin NDJSON JSON-RPC 2.0
  → tools/call
  → service.*
  → content:[{type:'text',text:JSON.stringify(result,null,2)}]
```

MCP 进程不常驻业务状态；每次调用都走 `getStore()` 拿 per-dataDir 单例。进程退出后状态只存在于 `data.json`。

## 4. 时序：登记 → 发布 → 聚合

```mermaid
sequenceDiagram
  autonumber
  participant U as 用户 / Agent
  participant S as service.js
  participant M as model.js
  participant A as adapters.js
  participant P as 适配器
  participant D as store.js
  participant F as data.json

  U->>S: createProduct(input)
  S->>M: 校验 name/type/pricing/version/assets
  M-->>S: 规范化后的 Product
  S->>D: mutate(doc => 写入 products + activity)
  D->>F: 原子写（临时文件 → rename）
  D-->>S: Product
  S-->>U: { id: "prd_...", status: "ready" }

  U->>S: publishProduct(productId, { channelId })
  S->>D: read()
  S->>A: 加载适配器 + 渠道覆盖
  A->>P: import(*.adapter.mjs)
  S->>S: 校验 product 存在、渠道存在且 enabled
  S->>D: 检查同 product+channel 是否已有 published / pending_review
  alt 已存在
    S-->>U: 409 CONFLICT（先 unpublish）
  else 可发布
    S->>D: mutate(插入 release, status=queued)
    S->>P: publish({ product, release, config, env })
    alt 成功
      P-->>S: { status, externalId, externalUrl, message, revenue? }
      S->>D: mutate(release→published/pending_review, product→listed)
      opt 返回 revenue
        S->>D: mutate(写入 revenue, source=mock_sync)
      end
    else 抛错 / 返回失败
      P-->>S: Error
      S->>D: mutate(release→failed, message=错误)
      Note over S,D: 不改产品状态
    end
    S->>D: mutate(写入 activity)
    S-->>U: Release（完整对象）
  end

  U->>S: getRevenueSummary(query)
  S->>D: read()
  S->>S: 按渠道 / 变现方式 / 产品聚合
  S-->>U: { total, currency, byChannel, byModel, byProduct, count }

  U->>S: getDashboard(query)
  S->>S: 计数 + 收入聚合 + 最近发布 + 30 天 timeline
  S-->>U: Dashboard
```

纯文本时序：

```text
register: 校验 → mutate(products+activity) → 返回 Product
publish:  读 → 校验渠道 → 冲突检查 → 插 queued release
          → adapter.publish() → 成功置 published/pending_review + 产品 listed + 可选 revenue
          → 失败置 failed（产品状态不变）→ 写 activity → 返回 Release
aggregate: 读 → dashboard 由 releases + revenue + products + channels 现算，不落盘
```

**聚合结果不持久化。** `dashboard`、`revenue summary`、`suggestions` 都是读时计算，避免出现「汇总表和明细不一致」。

## 5. 状态机

发布记录（`Release.status`）：

```text
queued ──成功──▶ published
   │             pending_review
   └──失败──▶ failed ──retry──▶ queued
published / pending_review / unlisted ──unpublish──▶ unlisted
unlisted ──republish──▶ published
```

MVP 只实现 `retry` 与 `unpublish`；契约里的 `republish` **当前没有独立接口**，下架后重新发布直接再调一次 `publish` 即可。

产物（`Product.status`）：

```text
draft ──▶ ready ──发布成功──▶ listed ──▶ paused ──▶ archived
```

发布失败**不会**把产物打回 `draft`，也不会把已 `listed` 的产物改掉；产品状态只由发布成功这一条规则推进。

## 6. 扩展点

| 扩展点 | 位置 | 是否需要改核心 | 说明 |
|---|---|---|---|
| 新增渠道适配器 | `lib/adapters/*.adapter.mjs` 或 `AIWB_ADAPTER_DIR/*.adapter.mjs` | 否 | 详见 [ADAPTERS.md](ADAPTERS.md) |
| 外部 MCP 客户端 | `mcp.example.json` / DSH `@deepseek-ai/dsh-mcp-client` 行 | 否 | 独立进程接入同一 `AIWB_DATA_DIR` |
| Agent 工作流 | `skill/ai-product-selling-workbench/SKILL.md` | 否 | 纯提示词资产，改流程不改代码 |
| Agent 人格 / 工具集 | `cordis.patch.yml` 的 preset `ai-product-seller` | 否 | 调整 persona、挂载工具、顺序 |
| 真实渠道实现 | 自定义适配器 + 环境变量密钥 | 否 | 必须自行处理鉴权、重试、幂等、合规 |
| 新实体 / 新聚合 | `model.js` + `service.js` + 契约 | 是 | 先改 `CONTRACT.md` 并同步团队 |

## 7. 失败隔离

| 失败点 | 影响范围 | 行为 |
|---|---|---|
| 单个适配器 `publish` 抛错 / 超时 | 仅本次 release | 该 release 置 `failed` 并带错误消息；其他渠道、其他产物不受影响；产品状态不变 |
| 适配器文件语法错误 / 校验失败 | 所有渠道（加载阶段） | `loadAdapters` 抛错并带上文件名与原因；`/channels` 返回 500，修好文件前渠道列表不可用（不会静默跳过坏文件） |
| 适配器 id 重复 | 所有渠道（加载阶段） | `loadAdapters` 抛错并提示重复 id，避免静默覆盖 |
| 重复发布同一 product+channel | 该次请求 | 409 `CONFLICT`，不产生第二条有效发布 |
| 写盘失败（磁盘满 / 权限） | 本次请求 | 抛 `INTERNAL`；`data.json` 保持上一次完整版本，`.bak` 可回滚 |
| `data.json` 损坏 | 读路径 | 优先尝试 `.bak`；都不可用时按实现报错，**不要静默清空** |
| HTTP 缺少 CSRF 头 | 该次写请求 | 403 `WRITE_PROTECTED`，不进入 service |
| MCP 进程崩溃 | 该 MCP 客户端 | 数据已落盘；重启后重新连接。DSH Host 面板不受影响 |
| 面板渲染异常 | 仅视图 | Host 与数据不受影响；刷新页面或禁用→启用插件 |
| 收入混币 | 汇总展示 | 不换算，`totals.mixedCurrency=true`，按 `settings.currency` 展示 |

原则：**写业务状态与调用外部适配器分开提交**。先把 `queued` release 落盘，再调用适配器；适配器结果只决定这条 release 的终态。这样即使进程在适配器调用中途崩溃，也能看到一条卡在 `queued` 的记录，而不是丢请求或产生半截数据。

## 8. 审计与可观测性

- 每次写操作追加 `activity`：`{ id, at, operator, action, targetId, summary }`，只保留最近 200 条。
- `operator` 来自 `x-ai-product-workbench-operator`（HTTP）、工具参数默认（Host/MCP）或 `'human'`。
- `AIWB_MCP_DEBUG=1` 时 MCP 服务器把日志打到 **stderr**，避免污染 stdout 的 JSON-RPC 流。
- `GET /health` 返回 `{ ok, version, dataDir }`，用于确认 Host 行已挂载、数据目录是否符合预期。
- `/state` 返回 `meta`（版本、数据目录、更新时间）与全部聚合视图，是面板首屏的唯一数据源。
