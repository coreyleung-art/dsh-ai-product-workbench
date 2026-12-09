# 仓库组合可变现分析（2026-11-05）

> 数据来源：`connector-hub` 已配置的 GitHub / Gitee 令牌，通过连接器工具读取仓库元数据、公开 README 与公开官网。**令牌值未读取、未打印、未写入任何文件**。本轮没有克隆私有源码；私有仓的代码质量、密钥与合规问题需要下一轮单独审计。

## 0. 扫描范围

| 平台 | 账号 | 返回记录 | 说明 |
|---|---|---:|---|
| GitHub | `coreyleung-art` | **61** 条（含私有） | 45 个公开仓库；含 fork/镜像/实验仓 |
| Gitee | `coreyleung` | **29** 条 | 多为私有；与 GitHub 有镜像/重复 |
| 合计 | — | **90 条记录** | 去重后约 50+ 个项目 |

GitHub 令牌额度充足（扫描时剩余约 4,953/5,000 次），Gitee 连接正常。扫描维度：仓库名、描述、语言、可见性、Stars/Forks、Issues、License、默认分支、公开 README、公开官网/定价页。

---

## 1. 一句话结论

**你已经有 2 个“已经产生收入或接近产生收入”的资产，不需要再做第 3 个新产品：**

1. **初蘅鲜花**：不是“一个 ERP 项目”，而是**已经在运营的 AI 原生鲜花连锁品牌**——4 家店、3 店月营收 29 万+、9 大系统、8 款 AI Skill、150 万+ 条花材价格数据。**这是最接近真实营收的资产**。
2. **当班 MTM**：面向外卖/即时零售商家的 AI 员工，已有官网、三档定价（¥299/¥999/¥2,999 每月 + 点数）、57 项能力、5 个平台覆盖。**这是最接近“可复制 SaaS 收入”的资产**。

其余仓库分三类：
- **可产品化的开发者工具**：dsh-files、dsh-plugin-agent-bus、agenthub、sect-agent-dashboard、sb-mobile；
- **内容/服务型资产**：flower-shop-naming、evil-read-arxiv、teaching-boyfriend-llm、DSH 插件教程；
- **不建议直接变现**：fork/镜像（claude-code、deer-flow、tesseract、ollama、WeKnora、PythonRobotics 等）、个人归档、实验仓。

**最大的问题不是“没有产品”，而是“没有把已有营收变成可复制模型”**：初蘅有 4 家店但单店净利率 0.4%–11%，MTM 有定价但还缺付费案例；公开仓库 Stars 几乎全是 0，开发者工具没有形成分发。B2B 垂直产品不靠 Stars，靠单店模型、案例和渠道。

---

## 2. 组合分层

| 层级 | 定位 | 代表仓库 | 变现优先级 |
|---|---|---|---|
| **S：已有真实营收/定价** | 门店 + 订阅 + 联营 | `chuheng_erp`、`flower-server-java`、`chuheng-vision-train`、`flower-shop-survey`、`chuhengminiprogram`、`my-vibe-codding`；`mtm`、`mtm-cloud`、`mtm-web`、`mtm-ops`、`mtm-design` | 最高 |
| **A：可产品化的 AI 基建** | 把初蘅的 ERP/价格/内容/培训能力卖给外部花店 | `chuheng_erp`、`flower-server-java`、`chuheng-vision-train`、`flower-shop-naming` | 高 |
| **B：开发者工具/插件** | 开源核心 + 付费版/支持 | `dsh-files`、`dsh-plugin-agent-bus`、`dsh-plugin-flower-cockpit`、`dsh-plugin-pstd`、`dsh-plugin-repo-pipeline`、`agenthub` | 中 |
| **C：实验/内容型** | 引流、课程、服务 | `flower-shop-naming`、`evil-read-arxiv`、`teaching-boyfriend-llm`、`sect-agent-dashboard`、`sb-mobile` | 中低 |
| **D：fork/镜像/归档** | 不直接卖 | `claude-code`、`deer-flow`、`tesseract`、`ollama`、`WeKnora`、`PythonRobotics`、`openchronicle`、`openclaw-feishu`、`mtm-archive` | 低/不做 |

> 说明：`openclaw-feishu` 是 MIT 上游项目的 fork/衍生；`openchronicle` 也是 MIT fork。可以提供服务/部署/集成，但**不能把别人的代码重新闭源售卖**。`mtm` 的 README/文档为 CC-BY-4.0，安装包为 Proprietary；GitHub 因自定义许可显示 `NOASSERTION`，商业化前仍需补齐 EULA/服务条款。

---

## 3. 最值得投入的 11 个资产

评分：1–5，越高越值得优先投入；收入为场景测算，不是承诺。

| # | 仓库/品牌 | 它是什么 | 变现方式 | 建议价格 | 准备度 | 风险 | 分 |
|---|---|---|---|---|---:|---:|---:|
| 1 | **初蘅鲜花**（品牌 + 4 店 + 9 系统） | AI 原生中高端花艺连锁，4 店运营，3 店月营收 29 万+ | 门店零售 + 联营/合伙 + 供应链/中央工厂 + 品牌管理 | 门店 99–999 元；联营按单店投资/分红；SaaS 另计 | 5 | 单店净利薄、扩张资本、季节性 | **5.0** |
| 2 | `mtm` + `mtm-cloud` / `mtm-web` / `mtm-ops` | 外卖/即时零售商家的 AI 员工，57 项能力，5 平台 | 订阅 + 点数 + 实施 + 渠道代理 | ¥299/¥999/¥2,999 月 | 5 | 平台自动化合规、账号风险、客服 | **4.9** |
| 3 | 初蘅 AI 基建（`chuheng_erp` / `flower-server-java` / `chuheng-vision-train` / 价格数据） | ERP + 企微 + 视觉训练 + 150 万条价格数据 + 8 款 AI Skill | 对外 SaaS/API/实施；价格雷达、内容工厂、培训 | ¥299–¥999/月；¥1,999–¥9,999/年 | 4 | 依赖母品牌、交付重、数据合规 | **4.3** |
| 4 | `dsh-files` | DSH 文件上传/文档读取双面插件，MIT，57 项测试 | 开源核心 + 付费支持/企业版 | ¥99–¥499 一次性或 ¥9–¥29/月 | 4 | 市场小、依赖 DSH 生态 | **3.5** |
| 5 | `openclaw-feishu` | OpenClaw/Clawdbot 的飞书插件（MIT 衍生） | 部署/运维服务、托管桥接 | ¥499–¥2,999/次 | 3 | 非原创、上游 MIT、支持成本 | **3.2** |
| 6 | `agenthub` | 本地多 Agent 协作看板（OpenClaw/Ollama/MCP） | 桌面版买断 / 团队版 | ¥99–¥399 | 3 | 竞品多、需打磨 | **3.1** |
| 7 | `sb-mobile` | StarBridge：iOS 语音助手 + macOS + 中继桥 | 订阅 App / 中转服务 | ¥9–¥29/月 | 3 | App Store 审核、服务器成本 | **3.0** |
| 8 | `flower-shop-naming` | 花店商品命名标准化 CLI，MIT | 免费引流 → 初蘅 ERP/AI 服务 | 免费/¥99 专业版 | 4 | 单点工具，付费意愿弱 | **2.9** |
| 9 | `dsh-plugin-agent-bus` | 跨智能体消息总线（红绿灯锁/能力登记） | 开源 + 企业支持/托管 | ¥499–¥1,999/年 | 3 | 早期生态、需求待验证 | **2.8** |
| 10 | `sect-agent-dashboard` | 修仙主题 Agent 管理看板，MIT | 模板/主题包、内容社区 | ¥49–¥199 | 2 | 主题化强、通用性弱 | **2.5** |
| 11 | `evil-read-arxiv` / `teaching-boyfriend-llm` | 读论文/教学类 LLM 工作流 | 小报童专栏、Prompt 包、课程 | ¥29–¥199 | 2 | 内容依赖个人 IP、复购弱 | **2.4** |

> 另一个可关注资产：`activity-schedule-system`（活动公司档期/人员/场地/甲方管理，私有 Python，3 个开放 issue）。它属于活动行业垂直 SaaS，可参考 ¥299–¥999/月/公司定价，但当前缺 README、定价页和案例，优先级低于初蘅与 MTM。
>
> 初蘅小程序（`chuhengminiprogram` / `my-vibe-codding` 的 2.0 版）能否做成配置化 SaaS，见：[MINIPROGRAM-SAAS-ARCHITECTURE.md](MINIPROGRAM-SAAS-ARCHITECTURE.md)。

---

## 4. 深挖：当班 MTM（已有定价，优先做转化）

### 证据

- 官网：`mtm.meetfunbp.com`，已公开定价页：基础版 **¥299/月**（10 店）、专业版 **¥999/月**（50 店）、企业版 **¥2,999/月**（500 店）；超出按店加价，运营动作按点数扣，1 元 = 100 点。
- 覆盖美团闪购、京东秒送、淘宝闪购、抖音小时达、快手极速达。
- 能力覆盖订单、商品、评价、报表、营销、巡检共 57 项。
- 数据本地、密钥接入、企微机器人告警；已有“免费开通/10 分钟上手/不行随时退”的转化话术。

### 变现结构建议

| 收入项 | 定价 | 说明 |
|---|---|---|
| 基础订阅 | ¥299/月 | 单店/2–3 店，走自助开通 |
| 专业订阅 | ¥999/月 | 10–50 店，代运营团队 |
| 企业订阅 | ¥2,999/月 | 500 店，按店扩容 |
| 点数包 | ¥100/11,000 点起 | 改价/上下架等动作按次扣，提升 ARPU |
| 实施/代运营 | ¥3,000–¥30,000/单 | 连锁客户的上手、迁移、培训 |
| 渠道代理 | 20–30% 分成 | 本地服务商/代运营公司 |

**场景测算（不是预测）**：
- 10 家店 × ¥299 = **¥2,990 MRR**
- 30 家店 × ¥999 = **¥29,970 MRR**
- 100 家店（混合档 + 点数）≈ **¥60,000–¥100,000 MRR**

### 风险与必须先做的事

1. **平台合规**：通过 UI 自动化操作美团/京东/淘宝等后台，可能触碰平台规则；必须让商家书面授权，明确“仅操作自己的店铺”，并准备封号/风控预案。
2. **数据安全**：本地存订单/客户资料是卖点，但需要隐私政策、加密、最小权限、日志审计。
3. **客服与交付**：B2B 商家需要 1 对 1 上手；没有客服体系，规模化会崩。
4. **定价验证**：¥299 是否覆盖获客/客服成本？建议先卖 10 个年付客户，验证续费，而不是继续加功能。
5. **许可证**：`mtm` 的 README/文档是 CC-BY-4.0，安装包是 Proprietary（GitHub 检测为 `NOASSERTION`），商业闭源前补 EULA/服务条款。

### 未来 30 天动作

- 选 3 个城市/3 个细分行业（鲜花、餐饮、便利店）做 5 个付费案例；
- 把“免费开通”改成“7 天试用 + 1 次代运营诊断”，提高转化；
- 增加年付（10 个月价格）和推荐返佣；
- 官网首屏放“省下多少小时/避免多少扣分”的可量化案例；
- 找 2 家本地代运营公司做渠道代理，而不是自己扫街。

---

## 5. 深挖：初蘅鲜花（品牌 + 连锁 + AI 基建）

> 上一版把初蘅低估成“ERP 项目”。看了品牌官网后要修正：**初蘅是一个已经在运营的 AI 原生鲜花连锁品牌**，ERP 只是它的数字化底座之一。

### 证据（来自品牌官网 / 开店计划 / 投资人专区）

- 品牌站：[chuheng.meetfunbp.com/pages/index.html](https://chuheng.meetfunbp.com/pages/index.html)；[开店计划](https://chuheng.meetfunbp.com/pages/roadmap.html)；[投资人专区](https://chuheng.meetfunbp.com/pages/investors.html)。
- **4 家店在运营**：广州天河、越秀、江南西 + 佛山禅城；前 3 家月营收合计 **29 万+**。
- **单店模型**：天河 5 月营收 **¥137,629**，净利率 **11.0%**；越秀 **¥107,180**，**8.6%**；江南西 **¥45,955**，**0.4%**（培育期末尾现金流为正）；禅城 7 月新开，培育期。
- **定位**：中高端东方人文主义花艺，25–45 岁新中产/知识女性/都市白领；四大系列：初·见、蘅·长、伴·旅、守白（高定）。
- **价格带**：引流 99–199 / 主力 199–499 / 品牌 499–999+；不参与 9.9 元低价竞争。
- **模式**：制造型即时零售；供应链公司（产地直采，成本低 15–25%）+ 中央工厂（人效提升 3–5 倍，单束 8–11 分钟）+ 品牌管理公司（品牌溢价 30–50%）。
- **扩张**：品牌领投 + 合伙人跟投，按利润分红；新店开业周期从 3 个月缩短到 45 天；五山、琶洲、淘金在筹备。
- **AI 基建**：9 大系统、8 款 AI Skill、150 万+ 条花材价格数据、31 品种实时监控、158 品种养护知识库、内容雷达/选题池/合规审查、三端运营自动化、培训平台（24 模块/295 题）。
- **流量**：美团闪购（核心营收）、抖音本地生活（增量）、小红书（品牌）、微信私域（复购）；公域:私域 = 60:40。
- 官网明确“以上数据为业务模型推演，不构成投资回报承诺”；当前 4 店样本仍小，季节性强。

### 变现结构（不只是卖 ERP）

| 收入项 | 机制 | 定价/测算 | 现状 |
|---|---|---|---|
| **门店零售** | 花束/绿植/高定销售 | 引流 99–199、主力 199–499、品牌 499–999+ | 3 店月营收 29 万+；净利率 0.4–11% |
| **联营/合伙** | 品牌领投 + 合伙人跟投，按利润分红 | 单店投资额/股比/分红规则需标准化 | 4 店，3 家筹备 |
| **供应链** | 产地直采、集采差价 | 成本低 15–25% | 已跑通 |
| **中央工厂** | 标准化加工、产能弹性 | 人效提升 3–5 倍 | 单线试产，规划双班/机械化 |
| **品牌管理/授权** | 品牌溢价、管理赋能 | 品牌溢价 30–50% | 直营打磨期，授权未启动 |
| **AI 管家 SaaS** | 把 ERP/价格/内容/培训能力产品化，卖给其他花店 | ¥1,999–¥9,999/年/店；或 ¥299–¥999/月 | 规划 18–36 个月 |
| **数据/API** | 花材价格 API、趋势预警、养护知识、定价策略 | ¥199–¥999/月/客户 | 已有 150 万+ 条数据，可试点 |
| **融资/股权** | 投资人专区，品牌领投+跟投 | 按估值/单店模型 | 官网已开放投资人入口 |

**场景测算（不是承诺）**：
- 当前零售：3 店 29 万/月 ≈ **348 万/年营收**（不是利润）；4 店满产后再看净利。
- 联营扩张：6–8 店，按单店月营收 8–10 万估算，体系年营收可到 **600–900 万**；关键在单店净利率和合伙人招募。
- SaaS 化：100 家外部花店 × ¥3,000/年 = **30 万 ARR**；500 家 = **150 万 ARR**。
- 数据/API：50 家 × ¥500/月 = **2.5 万 MRR**。

### 真正的杠杆

1. **单店净利率**：江南西只有 0.4%，说明“有营收”不等于“能复制”；先把天河/越秀模型做成可复制 SOP，再扩张。
2. **联营招募**：官网已经写出“花艺师个体户”的五大痛点；下一步要有**投资测算表 + 回本周期 + 分红规则 + 退出机制**，否则合伙人不敢投。
3. **供应链/中央工厂**：这是利润核心，不是软件；软件用来把采购、生产、定价、内容、培训标准化。
4. **AI 能力产品化**：9 大系统/8 款 Skill 目前主要服务自营店；把“价格雷达 + 内容工厂 + 培训考核”拆成外部花店可买的 SaaS，是第二曲线。
5. **品牌溢价**：中高端东方美学是差异化，但 99 元引流款会稀释品牌；要用“引流款获客、品牌款赚钱”，并控制引流款占比。

### 估值视角（如果融资/引入合伙人）

- **纯花店连锁**：估值主要看单店模型、同店增长、净利率、回本周期、扩张资本；净利率 0.4% 的店会被视为“培育期”，不是成熟模型。
- **AI 原生连锁 + SaaS/数据**：如果外部 SaaS/数据收入占比达到 20–30%，估值逻辑可以从“零售连锁”转向“平台/SaaS”，倍数会明显不同。
- 投资人/合伙人一定会问：单店投资额与回本周期、同店月营收增长、复购率、CAC/LTV、供应链毛利、中央工厂利用率、合伙人 IRR、节日/淡季现金流。
- 官网已有“投资人专区”，但需要把“业务模型推演”换成**可核对的财务底稿 + cohort 数据**，否则很难过尽调。

### 风险

- **单店净利率薄**：天河 11%、越秀 8.6%、江南西 0.4%；租金/人工/损耗/配送吃掉利润，扩张前必须验证。
- **资本与合伙模式**：品牌领投 + 合伙人跟投是重资产；招募、合同、分红、退出都要法律与财务设计。
- **季节性**：情人节/520/七夕/母亲节贡献高，非节日现金流要算清。
- **数据合规**：价格数据采集、云手机调研、客户数据、企微接口都要合规；不要用“爬虫”作为唯一壁垒。
- **AI 宣传与交付**：9 大系统/8 款 Skill 要有可验证的 ROI；投资人页的“模型推演”不能当承诺。
- **品牌定位**：中高端 vs 99 元引流，需要明确价格带和门店模型，避免“既不像高定、又打不过低价”。

### 初蘅 × MTM 的协同（重要）

这两个资产不是孤立的，可以组成“花店操作系统”：

- **初蘅是 MTM 的旗舰样板店**：初蘅有真实门店、真实订单、真实平台运营；MTM 有跨平台后台自动化。把初蘅的 4 家店做成 MTM 的公开案例，比任何 demo 都有说服力。
- **对联营伙伴打包**：初蘅品牌/供应链/中央工厂 + MTM 代运营 + 初蘅 ERP/小程序 + AI Skill = 一套“开店即用”的联营包；这能显著提高合伙人签约率。
- **对外部花店打包**：MTM 订阅（外卖运营）+ 初蘅价格数据/供应链/培训（可选）= 比单独卖软件更强的价值主张。
- **收入叠加**：同一家花店可以贡献 MTM 订阅费 + 初蘅供应链/中央工厂毛利 + ERP/SaaS 费，客单价从“一个月 299”提升到“一个月 1,000–3,000”。
- **边界**：关联交易要定价公允、数据隔离、品牌独立；不要让“初蘅自营店”和“外部客户”在同一套数据/权限里混用。

### 未来 30 天动作

- 做一张**单店单位经济表**：营收、花材成本、人工、租金、配送、平台佣金、损耗、退款、净利；按店/按月/按节日拆分。
- 把天河/越秀/江南西做成 **3 个案例**：选址、客群、SKU、价格带、线上占比、回本周期。
- 出 **联营伙伴手册**：投资额、股比、分红、退出、总部赋能清单、失败预案。
- 选 2 个 AI 能力（价格雷达、内容工厂）做**外部花店试点**，收 ¥299–¥999/月，验证 SaaS 付费意愿。
- 用 `flower-shop-naming` 做免费引流工具，导向 ERP/联营咨询。
- 给投资人准备数据室：cohort、复购、CAC、LTV、回本周期、季节波动。

> 哪些模块可以脱离门店独立产品化，见：[PRODUCTIZATION-MAP.md](PRODUCTIZATION-MAP.md)。

---

## 6. DSH 插件生态：小而美的战略资产

`dsh-files`、`dsh-plugin-agent-bus`、`dsh-plugin-flower-cockpit`、`dsh-plugin-pstd`、`dsh-plugin-repo-pipeline`、`dsh-plugin-md-preview`、`dsh-plugin-excalidraw`、`dsh-plugin-central-inbox` 等，说明你已经是 DSH 生态的深度开发者。

**变现方式**：
- 开源核心 + 付费企业版/托管版；
- 插件打包（如“花店经营套件”“Agent 协作套件”）；
- 付费支持/定制（¥499–¥2,999/次）；
- 插件市场早期占位，积累 DSH 用户心智。

**不建议**：把每个插件都单独卖；市场太小，应该打包成“行业套件”或“DSH 专业服务”。

---

## 7. fork/镜像仓库：不要当资产

以下仓库是 fork/镜像/学习项目，不能直接作为自有产品售卖：

`claude-code`、`deer-flow`、`tesseract`、`ollama`、`WeKnora`、`PythonRobotics`、`XLeRobot`、`Peekaboo`、`hermes-agent`、`awesome-*`、`openchronicle`、`openclaw-feishu`、`mtm-archive`、`mtm-agent-archive`。

处理建议：
- 保留 fork 用于学习/PR/SEO，但不要放进“产品矩阵”；
- 遵守 MIT/Apache 等许可证，保留版权声明；
- `openclaw-feishu` 可做“飞书接入部署/运维服务”，但不要声称原创；
- `openchronicle` 是 macOS 早期 alpha，适合做本地记忆方案的咨询/集成，不适合直接卖。

---

## 8. 组合层面的问题

1. **公开主页没有产品叙事**：45 个公开仓库，Pin 里应该只放 3–6 个商业项目；其余归档/私有。
2. **Stars 几乎为 0**：开发者工具没有分发；B2B 产品不需要 Stars，但需要案例。
3. **License 不统一**：`mtm` 的 README/文档是 CC-BY-4.0、安装包是 Proprietary；`dsh-files` / `openclaw-feishu` / `flower-shop-naming` 是 MIT；商业项目要明确“开源核心/商业版”边界。
4. **私仓与公仓混杂**：`mtm` 已把源码放私有、公仓做门户，这是正确做法；其他项目也应分离“展示仓”和“源码仓”。
5. **缺少定价/演示/案例三件套**：除了 MTM，其他项目基本没有公开定价和 demo。

---

## 9. 90 天收入计划（建议）

| 周 | 动作 | 目标 |
|---|---|---|
| 1–2 | 初蘅：做单店单位经济表（营收/成本/净利/回本）；MTM：整理 3 个付费案例；清理 GitHub Pin | 两个模型有可复制证据 |
| 3–4 | 初蘅：3 家现有店 + 2 个联营意向；MTM：10 家店 7 天试用 | 初蘅 2 个联营意向；MTM 5 个付费 |
| 5–6 | 初蘅：出联营伙伴手册（投资/分红/退出）；MTM：上线年付 + 推荐返佣 | 联营可签约；MTM 续费验证 |
| 7–8 | 初蘅：价格雷达/内容工厂外部试点 10 家花店；MTM：2 家代运营渠道 | 初蘅 SaaS 付费验证；渠道贡献 30% 线索 |
| 9–10 | 初蘅：投资人数据室（cohort/复购/CAC/LTV）；MTM：点数包 | 融资材料可对外；ARPU 提升 |
| 11–12 | 只保留 1–2 个有效渠道；砍掉无转化实验 | 两个模型可预测 |

**建议增量目标（保守，不含初蘅现有门店 29 万/月营收）**：
- 初蘅：新增 2 家联营门店 + 10 家外部 SaaS 试点 = 门店营收增量 + **¥3k–¥10k MRR**
- MTM：10 家付费 × ¥299–¥999 = **¥3k–¥10k MRR**
- 服务/插件：2 单 × ¥5,000 = **¥10k**
- 首季度新增 **¥50k–¥100k 现金/ARR**，重点不是数字，而是验证“初蘅单店可复制 + MTM 可续费”。

---

## 10. 下一步需要你确认

1. 是否允许下一轮**只读克隆**私有仓（`mtm-cloud`、`chuheng_erp`、`flower-server-java`）做代码/安全/依赖审计？本轮只看了元数据。
2. 初蘅 4 家店的真实净利、单店投资额、回本周期、合伙分红/退出条款是什么？官网是业务口径，需要财务底稿核对。
3. MTM 目前真实付费客户数、退款率、客服成本是多少？没有这三个数，定价只能算推测。
4. 未来 90 天，初蘅和 MTM 哪个是主战场？如果只能选一个，建议先做初蘅的“单店可复制 + 联营手册”，因为它已经有真实营收。

---

## 11. 数据说明

- 本报告基于连接器返回的仓库元数据、公开 README、公开官网；未读取私有源码、未导出令牌。
- 初蘅数据来自 `chuheng.meetfunbp.com` 品牌页/开店计划/投资人专区；官网明确部分扩张数据为“业务模型推演”，需以财务底稿为准。
- Stars/Forks/Issues 为扫描时快照，会变化。
- 收入测算为场景推演，不构成收入承诺。

---

## 12. 附：全量仓库分簇（便于定位）

> 按仓库名粗分；fork/镜像状态以平台页面为准。部分仓库同时属于多个簇。

### GitHub（61 条）

- **MTM / 外卖**：`mtm`、`mtm-cloud`、`mtm-web`、`meituan-multi`
- **初蘅 / 鲜花**：`flower-shop-naming`、`dsh-plugin-flower-cockpit`、`fn-bp-fdb2052b`、`-`
- **DSH 插件/协作**：`dsh-files`、`dsh-tools`、`dsh-rules-registry`、`dsh-collab`、`dsh-collab-cld`、`dsh-collab-install-playbooks`、`dsh-superagent-lab`、`dsh-plugin-hr`、`dsh-plugin-pstd`、`dsh-plugin-agent-bus`、`dsh-plugin-central-inbox`、`dsh-plugin-md-preview`、`dsh-plugin-excalidraw`、`dsh-plugin-external-link-policy`、`dsh-plugin-repo-pipeline`、`dsh-plugin-openchronicle`
- **Agent / OpenClaw / 自动化**：`agenthub`、`sect-agent-dashboard`、`sect-alliance-sdk`、`openclaw-feishu`、`openclaw-workspace`、`openclaw-ha-state`、`clawhub`、`clawflows`、`rust-blackboard`、`node-bridge`、`android-automation-skill`、`vision-automation-framework`
- **应用/实验**：`activity-schedule-system`、`sb-mobile`、`Claude-Code-Notifier`、`teaching-boyfriend-llm`、`evil-read-arxiv`、`mokkan`、`corey-i9`、`phoneuse`、`CLD`
- **fork/镜像/学习**：`openchronicle`、`Peekaboo`、`hermes-agent`、`awesome-deepseek-integration`、`awesome-claude-code-subagents`、`tesseract`、`claude-code`、`deer-flow`、`turboquant_plus`、`PythonRobotics`、`XLeRobot`、`WeKnora`、`ollama`、`moltbot`、`multi-container-app`、`getting-started`

### Gitee（29 条）

- **MTM / 外卖**：`mtm`、`mtm-cloud`、`mtm-web`、`mtm-ops`、`mtm-design`、`mtm-archive`、`mtm-agent-archive`、`meituan-multi`、`dsh-superagent-lab`
- **初蘅 / 鲜花**：`chuheng_erp`、`flower-server-java`、`chuheng-vision-train`、`flower-shop-survey`、`chuhengminiprogram`、`my-vibe-codding`
- **DSH 插件/协作**：`dsh-collab`、`dsh-plugin-repo-pipeline`、`dsh-plugin-hr`、`dsh-plugin-md-preview`、`dsh-plugin-excalidraw`、`dsh-plugin-flower-cockpit`、`dsh-plugin-agent-bus`、`dsh-plugin-pstd`、`dsh-plugin-external-link-policy`
- **应用/实验**：`CLD`、`sb-mobile`、`openchronicle`、`openclaw-backup`、`android-automation-skill`

