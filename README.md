# AI 产品售卖工作台（dsh-ai-product-workbench）

把「我做了个 AI 产品，然后呢？」变成一条可追踪的上架流水线：**登记产物 → 选渠道 → 模拟发布 → 汇总收入 → 发现下一个渠道**。

这是 DSH（DeepSeek Harness）的本地插件，也可以脱离 DSH 作为独立 MCP 服务器运行。所有渠道发布均为**本地模拟（mock）**，不联网、不收款、不接触任何真实平台密钥。

## 30 秒看懂

- **一个面板**：侧栏「AI 产品售卖工作台」，看产物、渠道、发布记录、收入看板与渠道候选。
- **一套工具**：`aiwb_*` 共 13 个（MCP 11 个核心工具；Host 额外 2 个只读辅助），Agent 可登记产物、发布、查状态、汇总收入、管理渠道候选。
- **一份数据**：Host 面板、DSH 工具、独立 MCP 服务器读写同一个 `data.json`（配同一个 `AIWB_DATA_DIR`）。
- **一个扩展点**：往适配器目录放一个 `*.adapter.mjs`，`/channels` 自动多一个渠道，核心代码零改动。
- **一个技能**：`skill/ai-product-selling-workbench/SKILL.md` 把「登记 → 发布前检查 → 发布 → 复盘」固化成可复用工作流。
- **一套角色**：`roles/` 从 connector-hub 专家库挑选、改写 11 个角色（CEO/CPO/CTO/产品/增长/财务/安全/销售/UX/花艺/QA），供「AI 产品工作室」模式使用。

> 安全边界：本工作台**只做本地模拟发布与本地收入记账**。它不会真的把产品上架到 Gumroad / GitHub Marketplace，也不会产生真实订单。真实渠道接入必须由你另行实现适配器并完成平台合规审查。
>
> **示例数据提醒**：首次启动会 seed 演示数据，面板会显示「示例数据」横幅；金额不是真实收入。开始真实使用前运行 `npm run reset:data -- --yes` 清空（会先备份）。

## 架构

```mermaid
flowchart LR
  subgraph Client[DSH Web GUI]
    Panel[售卖工作台面板]
    Agent[AI 产品售卖管家 Agent]
  end

  subgraph Host[DSH Host]
    HTTP["HTTP API<br/>/ai-product-workbench/api/*"]
    Tools["aiwb_* Host 工具"]
    Service["lib/service.js<br/>唯一业务入口"]
    Store["lib/store.js<br/>原子 JSON 存储"]
    Adapters["lib/adapters.js<br/>适配器加载器"]
    Builtin["内置适配器<br/>gumroad / github-marketplace<br/>direct-license / community-board"]
    External["外部适配器<br/>AIWB_ADAPTER_DIR/*.adapter.mjs"]
  end

  subgraph Standalone[独立进程]
    MCP["MCP stdio 服务器<br/>bin/ai-product-workbench-mcp.mjs"]
  end

  Data[("data.json<br/>products / channels 覆盖<br/>releases / revenue / candidates / activity")]

  Panel -->|同源 fetch + CSRF 头| HTTP
  Agent --> Tools
  HTTP --> Service
  Tools --> Service
  MCP -->|同一 service| Service
  Service --> Store
  Service --> Adapters
  Adapters --> Builtin
  Adapters --> External
  Store --> Data
  MCP -. 共用 dataDir .-> Data
```

纯文本版（不方便渲染 mermaid 时看这个）：

```text
DSH 面板 ──HTTP(/ai-product-workbench/api/*)──┐
DSH Agent ──aiwb_* Host 工具──────────────────┤
独立 MCP 客户端 ──stdio JSON-RPC──────────────┤
                                             ▼
                                  lib/service.js（唯一业务入口）
                                   │            │
                          lib/store.js     lib/adapters.js
                                   │            │
                              data.json    内置 + 外部适配器
```

## 功能矩阵

| 能力 | 面板 | Agent 工具 / MCP | 说明 |
|---|---|---|---|
| 产物登记与维护 | ✅ 新增 / 编辑 / 删除 | `aiwb_product_register` / `aiwb_product_update` / `aiwb_product_delete` | 名称、类型、版本、描述、定价、素材、标签、状态 |
| 渠道发现 | ✅ 渠道列表、能力/配置查看、同步收入 | `aiwb_channel_list` | 内置 4 个模拟渠道；外部适配器自动出现 |
| 发布 | ✅ 发布对话框 | `aiwb_channel_publish` | `queued → published / pending_review / failed`；同产物同渠道重复发布返回 409 |
| 发布状态与重试 | ✅ 发布记录 | `aiwb_publish_status` | 支持按 release / product / channel 筛选；失败可 retry，已发布可 unpublish |
| 收入记账与汇总 | ✅ 看板 + 明细 | `aiwb_revenue_summary` | 按渠道、变现方式、产品聚合；不做汇率换算 |
| 渠道候选 | ✅ 新增 / 编辑 / 状态 | `aiwb_channel_candidate_add` / `aiwb_channel_candidate_update` | 记录待探索的社区、市场、订阅渠道 |
| 渠道建议 | ✅ 建议卡片 | `aiwb_channel_suggest` | 确定性规则：产品类型、已覆盖渠道 kind / monetization、候选表、适配器缺口 |
| 审计 | ✅ 最近活动 | `aiwb_workbench_state` | `activity` 最多保留最近 200 条 |
| 独立 MCP | – | 11 个核心工具（与 Host 基本同 schema，差异见 [docs/API.md](docs/API.md)） | 不依赖 DSH，Claude / Cursor 可直接接 |
| 可复用技能 | – | `skill/ai-product-selling-workbench` | 5 步工作流 + 防护规则 |

## 快速开始

前置：**Node ≥ 20**（DSH 桌面端自带的 Node 也可以）。零第三方依赖，不需要 `pnpm install`。

> 本机 PATH 里可能没有 `node`。若 `node --version` 报「找不到命令」，把下文的 `node` 换成 DSH 自带 Node 的绝对路径，例如
> `C:\Users\YOUR_USERNAME\.dsh\dsh-runtimes\dsh-primary-runtime\dependencies\node\bin\node.exe`。

### 方式一：装进 DSH（推荐）

在 DSH 插件页或支持 `plugin_manager` 的会话里安装本地 bundle：

```powershell
# Windows PowerShell（路径按你的实际工作区替换）
plugin_manager  action=install_bundle  target=C:\Users\YOUR_USERNAME\Documents\deepseek-harness\default-workspace\ai-product-workbench
```

```text
# 等价的工具调用参数（GUI / 工具面板）
action: install_bundle
target: C:\Users\YOUR_USERNAME\Documents\deepseek-harness\default-workspace\ai-product-workbench
```

安装后：

1. 侧栏出现「AI 产品售卖工作台」入口；
2. 新建会话选择模式「AI 产品售卖管家」，即可用 `aiwb_*` 工具；
3. 若侧栏没出现：把插件行禁用→启用一次，或重启 DSH 桌面端（详见 [docs/INSTALL.md](docs/INSTALL.md)）。

验证 Host 是否活着：

```powershell
# 端口换成当前 DSH Web GUI 的端口（本文示例统一用 60459）
Invoke-RestMethod http://127.0.0.1:60459/ai-product-workbench/api/health
# { ok: true, version: "1.0.0", dataDir: "..." }
```

### 方式二：独立 MCP 服务器（Claude Desktop / Cursor）

```powershell
# 1. 先做一次自检（不联网、不写业务数据）
node bin/ai-product-workbench-mcp.mjs --selftest

# 2. 直接以 stdio 启动（通常由 MCP 客户端拉起，不需要手动常驻）
node bin/ai-product-workbench-mcp.mjs
```

客户端配置见仓库根目录的 [`mcp.example.json`](mcp.example.json)，以及 [docs/INSTALL.md](docs/INSTALL.md) 的「MCP 客户端配置」一节。

### 方式三：零依赖 demo（不装 DSH、不启 MCP）

```powershell
cd C:\Users\YOUR_USERNAME\Documents\deepseek-harness\default-workspace\ai-product-workbench
node scripts\demo.mjs                                  # 用临时目录
node scripts\demo.mjs --data-dir C:\temp\aiwb-demo     # 用指定目录（会保留数据）
```

```bash
# POSIX
cd ai-product-workbench
node scripts/demo.mjs
node scripts/demo.mjs --data-dir /tmp/aiwb-demo
```

demo 会直接调用 `lib/service.js` 完成 **登记 → 发布 → 收入汇总 → 看板**，并打印一份可读报告。它**不依赖 MCP 进程**，也不会写入你的真实数据目录（除非你显式传 `--data-dir`）。

跑测试（推荐，直接运行测试文件，避免受限沙箱里 `node --test` 的子进程限制）：

```powershell
npm test
# 或分别运行
node tests\core.test.mjs
node tests\mcp.test.mjs
node tests\e2e.test.mjs
```

```bash
npm test
# 或
node tests/core.test.mjs && node tests/mcp.test.mjs && node tests/e2e.test.mjs
```

> 若在受限沙箱里用 `node --test` 看到 `spawn EPERM`，这是测试运行器拉起子进程被限制；`npm test` 直接运行文件即可。

## 数据目录

优先级（从高到低）：

1. 环境变量 `AIWB_DATA_DIR`；
2. DSH 插件配置里的 `dataDir`；
3. `<DSH profile>/ai-product-workbench`；
4. 兜底 `~/.dsh/ai-product-workbench`。

目录内只有一个主文件：

```text
<dataDir>/
  data.json      # UTF-8、2 空格缩进、末尾换行
  data.json.bak  # 上一次成功写入的备份
```

写入是**原子写**：先写临时文件再 rename，旧版本保留为 `data.json.bak`。

> **想让面板、Agent 与独立 MCP 看到同一份数据，必须显式设置同一个 `AIWB_DATA_DIR`。** 不设置时，DSH Host 与 MCP 进程会各自解析默认目录，可能出现「MCP 登记了、面板看不到」。

## 演示数据

首次读取空目录时自动写入种子数据：`settings.demo` 为 `true`、`seedVersion` 为 `1`。种子包含 3 个示例产物、4 个内置模拟渠道、4 条发布记录（3 条已发布、1 条失败）、7 笔示例收入（合计 ¥493）和 3 个渠道候选。种子条目带演示标记，可在面板里删除；删除前建议先备份 `data.json`。

想从干净状态重来：停止相关进程 → 备份/删除 `data.json` 与 `data.json.bak` → 重新启动，会再次自动 seed。

## 验收清单

完整步骤与证据位见 [docs/ACCEPTANCE.md](docs/ACCEPTANCE.md)。摘要：

| 编号 | 验收内容 | 状态 |
|---|---|---|
| AC1 | 面板新增 / 编辑 / 删除产物，落到 `/products` CRUD | ⬜ 待验收 |
| AC2 | MCP 登记 + 发布 + 收入汇总，同 `dataDir` 的 `/state` 可见 | ⬜ 待验收 |
| AC3 | `SKILL.md` 的 5 步流程可被 Agent 执行 | ⬜ 待验收 |
| AC4 | 新增 `*.adapter.mjs` 后 `/channels` 自动出现且可发布 | ⬜ 待验收 |

## 安全与合规

- **纯本地模拟**：所有内置适配器的 `externalId` / `externalUrl` 指向 `mock.local`，不发起真实上架请求，不产生真实订单。
- **无密钥写入**：任何渠道 token、店铺 key **只能来自环境变量**，适配器通过 `publish({ env })` 读取；`data.json`、日志、示例、README 都不应出现真实密钥。
- **同源写保护**：所有非 GET 请求必须带 `x-ai-product-workbench: 1` 头，否则 403 `WRITE_PROTECTED`；写操作可带 `x-ai-product-workbench-operator: agent` 标记操作者，写入审计。
- **危险操作要确认**：删除产物必须显式 `confirm: true`；删除会级联清理发布记录与收入，并在返回里报告 `removedReleases` / `removedRevenue`。
- **请求体上限 1MB**，超限拒绝，避免单文件存储被大对象拖垮。
- **合规提示**：演示或对外宣传时，不得把 mock 结果说成「已真实上架 / 已真实收款」。接入真实渠道前，请自行完成平台条款、税务、退款政策、隐私与数据处理评估。
- **无遥测**：本插件不向任何远端发送数据。

## 已知限制

- 所有内置渠道都是 **mock**：发布成功只是本地状态流转，不会产生真实商品页或真实收入。
- 收入不做汇率换算；混币时看板按 `settings.currency` 展示并标记 `mixedCurrency`。
- 单文件 JSON 存储，按「几百个产物 / 几千条收入」设计；更大规模应迁 SQLite。
- 单用户本地工作台，没有账号体系；HTTP API 只靠同源 CSRF 头保护，不要暴露到公网。
- MCP 仅提供 **stdio** 传输，没有内置 HTTP/SSE 服务端。
- 渠道 `configSchema` 只用于文档与 UI 提示，服务端不做 JSON Schema 校验。
- 外部适配器与核心同进程运行，没有沙箱；只加载你信任的代码。

## 目录

```text
ai-product-workbench/
  README.md                  # 本文件
  docs/
    CONTRACT.md              # 冻结接口契约（先读）
    ARCHITECTURE.md          # 模块边界、数据流、失败隔离
    API.md                   # HTTP + MCP 全量接口
    ADAPTERS.md              # 适配器开发与新增步骤
    ACCEPTANCE.md            # AC1–AC4 验收步骤
    VERIFICATION.md          # 本机实测记录（2026-11-05）
    REVENUE-RESEARCH.md      # 收入渠道、费率与 90 天打法（2026-11 调研）
    REPO-MONETIZATION-AUDIT.md # GitHub / Gitee 仓库组合可变现分析
    PRODUCTIZATION-MAP.md    # 初蘅理念的模块拆解与独立产品化路线
    MINIPROGRAM-SAAS-ARCHITECTURE.md # 小程序配置化 / 多租户 SaaS 方案
    CHANNEL-INTEGRATION-RESEARCH.md # 真实渠道接入 / 平台资质 / 发布语义
    AI-CAPABILITY-BUSINESS-MODEL.md # 能力产品化 / 为结果付费 / AI 产物变现
    DEMAND-GENERATION-WITHOUT-MARKETPLACE.md # 没有公共市场时怎么找买家
    FDE-AND-POST-DEMOCRATIZATION-LANDSCAPE.md # FDE / 技术平权后的供需格局
    HARNESS-VERIFICATION-LANDSCAPE.md # Harness 生态可验证插件 / 结果认证缺口
    CAPABILITY-MEASUREMENT-STANDARD.md # 能力尺子 / 结果计量 / 翻译标准
    OUTCOME-STANDARD-FORM.md # 协议 / 认证 / 担保 / 众包的形态选择
    OPEN-OUTCOME-PROTOCOL-V0.1.md # 开放结果协议 v0.1：能力卡/合同/证据/认证
    OUTCOME-MEASUREMENT-SPEC-V0.1.md # 只定义怎么计量，不评判好坏
    OUTCOME-MEASUREMENT-MODEL.md # 测量模型深水区：估计目标/归因/误差/报告
    OUTCOME-MEASUREMENT-SPEC-V0.2.md # 可实施版：估计量/误差预算/成本分解/校验规则
    EVOMAP-COMPARISON.md      # EvoMap 对照：经验资产网络 vs 结果计量层
    MARKET-LANDSCAPE-OUTCOME-MEASUREMENT.md # 市场地图：评测/治理/结果定价/保险/MRV
    OUTCOME-INSURANCE-PRODUCT.md # 结果保险：性能保证/参数化保险/组合再保险
    FEASIBILITY-ARMILLA-INTERCOM.md # Armilla/Intercom 商业模式与可行性分析
    architecture/armilla-intercom-architecture.html # 可视化架构图
    CROWDSOURCED-OUTCOME-NETWORK.md # 众包分发/众包核保/分润管道
    AI-NATIVE-RISK-NETWORK.md # AI 原生风险网络：架构/拓扑/可追责
    BAOPING-COMPATIBILITY-LAYER.md # 保平：兼容传统金融/商业的参与窗口
    architecture/ai-native-risk-network.html # AI 原生风险网络架构图
    INSTALL.md               # DSH / MCP / 技能安装
  roles/                     # 从 connector-hub 专家库挑选、改写的角色卡
    README.md
    index.json
    ceo-commercialization.md
    cpo-productization.md
    cto-saas-architecture.md
    product-manager.md
    growth-data.md
    finance-pricing.md
    security-compliance.md
    b2b-sales.md
    ux-designer.md
    florist-domain.md
    engineering-qa.md
  team/                      # 子代理团队的四个工作流 + Lead 合并裁决
    README.md
    SYNTHESIS.md
    strategy/
    saas/
    gtm/
    domain/
  skill/ai-product-selling-workbench/SKILL.md
  scripts/demo.mjs           # 零依赖端到端 demo
  tests/e2e.test.mjs         # 端到端测试（node:test）
  .env.example               # 环境变量占位
  mcp.example.json           # stdio MCP 客户端配置示例
```

## 相关文档

- [架构与数据流](docs/ARCHITECTURE.md)
- [HTTP / MCP / DSH 工具接口](docs/API.md)
- [适配器开发指南](docs/ADAPTERS.md)
- [验收步骤](docs/ACCEPTANCE.md)
- [本机实测记录](docs/VERIFICATION.md)
- [收入渠道调研（2026-11）](docs/REVENUE-RESEARCH.md)
- [仓库组合可变现分析](docs/REPO-MONETIZATION-AUDIT.md)
- [初蘅理念的产品化地图](docs/PRODUCTIZATION-MAP.md)
- [小程序配置化 / SaaS 架构](docs/MINIPROGRAM-SAAS-ARCHITECTURE.md)
- [真实渠道接入与发布研究](docs/CHANNEL-INTEGRATION-RESEARCH.md)
- [AI 能力产品化与“为结果付费”](docs/AI-CAPABILITY-BUSINESS-MODEL.md)
- [没有公共市场时怎么找买家](docs/DEMAND-GENERATION-WITHOUT-MARKETPLACE.md)
- [FDE 与技术平权后的供需格局](docs/FDE-AND-POST-DEMOCRATIZATION-LANDSCAPE.md)
- [Harness 生态的可验证插件与结果认证缺口](docs/HARNESS-VERIFICATION-LANDSCAPE.md)
- [能力尺子：结果计量与翻译标准](docs/CAPABILITY-MEASUREMENT-STANDARD.md)
- [形态选择：协议、认证、担保还是众包](docs/OUTCOME-STANDARD-FORM.md)
- [开放结果协议 v0.1（能力卡/合同/证据/认证）](docs/OPEN-OUTCOME-PROTOCOL-V0.1.md)
- [结果计量规范 v0.1（只计量，不评好坏）](docs/OUTCOME-MEASUREMENT-SPEC-V0.1.md)
- [测量模型深水区（估计目标/归因/误差/报告）](docs/OUTCOME-MEASUREMENT-MODEL.md)
- [结果计量规范 v0.2（可实施版）](docs/OUTCOME-MEASUREMENT-SPEC-V0.2.md)
- [EvoMap 对照：经验资产网络 vs 结果计量层](docs/EVOMAP-COMPARISON.md)
- [市场地图：谁在做结果计量/验证](docs/MARKET-LANDSCAPE-OUTCOME-MEASUREMENT.md)
- [结果保险：从计量标准到新型保险产品](docs/OUTCOME-INSURANCE-PRODUCT.md)
- [Armilla / Intercom 商业模式与可行性分析](docs/FEASIBILITY-ARMILLA-INTERCOM.md)
- [Armilla / Intercom 商业模式架构图（可视化）](docs/architecture/armilla-intercom-architecture.html)
- [众包分发 + 众包核保：权威中转站可行吗](docs/CROWDSOURCED-OUTCOME-NETWORK.md)
- [AI 原生风险网络：架构、拓扑与可追责机制](docs/AI-NATIVE-RISK-NETWORK.md)
- [保平：兼容传统金融/商业的参与窗口](docs/BAOPING-COMPATIBILITY-LAYER.md)
- [契约内核 v0.2（可执行代码）](../contract-kernel/README.md)
- [契约内核规范](../contract-kernel/SPEC.md)
- [契约状态机](../contract-kernel/STATE-MACHINE.md)
- [证据、签名与存证](../contract-kernel/EVIDENCE-AND-RECEIPTS.md)
- [Registry 与版本迁移](../contract-kernel/REGISTRY-AND-MIGRATIONS.md)
- [委托与审批：Mandate + Approval](../contract-kernel/MANDATE-AND-APPROVAL.md)
- [身份与授权凭证：Identity + Credential](../contract-kernel/IDENTITY-AND-CREDENTIALS.md)
- [法律委托与责任映射](../contract-kernel/LEGAL-DELEGATION-AND-LIABILITY.md)
- [法律文本与审阅包](../contract-kernel/legal/README.md)
- [单 Agent 模拟器](../contract-kernel/SINGLE-AGENT.md)
- [三个 Agent 模拟器](../contract-kernel/THREE-AGENTS.md)
- [10 任务闭环与任务路由](../contract-kernel/TEN-TASK-LOOP.md)
- [声誉、质押与扣罚](../contract-kernel/REPUTATION-AND-STAKING.md)
- [网络消息、租约与调度](../contract-kernel/SCHEDULER-AND-PROTOCOL.md)
- [五层协议栈目标与进度](../contract-kernel/ROADMAP-FIVE-LAYERS.md)
- [2026-11-05 阶段快照](../contract-kernel/CHECKPOINT-2026-11-05.md)
- [五层进度看板](../contract-kernel/docs/five-layer-roadmap.html)
- [项目进度管理器（独立插件）](../project-progress/README.md)
- [AI 原生风险网络架构图（可视化）](docs/architecture/ai-native-risk-network.html)
- [角色包（从 connector-hub 专家库改写）](roles/README.md)
- [智能体团队结论（90 天作战方案）](team/SYNTHESIS.md)
- [外部角色模拟组](team/external/SYNTHESIS.md)
- [安装与接入](docs/INSTALL.md)
- [实现契约（冻结）](docs/CONTRACT.md)
