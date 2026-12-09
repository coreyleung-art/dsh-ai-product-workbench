---
name: ai-product-selling-workbench
description: 在 AI 产品售卖工作台里完成「登记产物 → 发布前检查 → 模拟发布 → 收入复盘」的可复用工作流。当用户要上架/发布 AI 产品、Skill、MCP server、Prompt 包、模板或数据集，查看渠道与收入汇总，或管理渠道候选时使用。所有渠道均为本地 mock，不产生真实上架或真实收款。
---

# AI 产品售卖工作台 · 工作流技能

本技能把「我做了个东西，怎么卖」拆成 5 步，全部通过 `aiwb_*` 工具完成。数据在本机 `data.json`，面板与工具共用同一份数据。

## 适用与不适用

适用：

- 登记一个新产物（AI 应用 / Skill / MCP server / Prompt 包 / 模板 / 数据集 / 其他）；
- 发布前判断「渠道是否匹配、是否已发布、定价是否完整」；
- 在模拟渠道上发布并复核状态；
- 按渠道 / 变现方式 / 产品做收入复盘；
- 记录和更新待探索的渠道候选。

不适用：

- 真实收款、真实上架、真实平台 API 调用（当前所有渠道都是 mock）；
- 读取或填写渠道密钥（本工作台不接收密钥）；
- 汇率换算（不做）；
- 生成商品页、营销素材、发票或合同。

## 工具速查

| 工具 | 用途 | 必填 |
|---|---|---|
| `aiwb_workbench_state` | 看现状：产物、渠道、发布、收入计数 | – |
| `aiwb_product_register` | 登记产物 | `name` |
| `aiwb_product_update` | 改产物字段 | `productId` + `patch` |
| `aiwb_product_delete` | 删除产物（级联发布/收入） | `productId` + `confirm:true` |
| `aiwb_channel_list` | 渠道列表与能力 | – |
| `aiwb_channel_publish` | 发布到渠道 | `productId` + `channelId` |
| `aiwb_publish_status` | 查发布状态 | 至少一个筛选；不传返回最近 20 条 |
| `aiwb_revenue_summary` | 收入汇总 | – |
| `aiwb_channel_suggest` | 渠道建议 | – |
| `aiwb_channel_candidate_add` | 新增渠道候选 | `name` |
| `aiwb_channel_candidate_update` | 更新渠道候选 | `candidateId` + `patch` |
| `aiwb_product_list` | （Host 额外）搜索产物 | – |
| `aiwb_channel_candidate_list` | （Host 额外）列候选 | – |

## 第 0 步：先看现状

调用：

```json
{ "name": "aiwb_workbench_state", "arguments": {} }
```

读返回里的：

- `products` / `channels` / `recentReleases`：已有产物、渠道状态、最近发布；
- 计数与累计收入：直接读 `counts`（MCP 与 Host 都提供，含 `revenueTotal`）；Host 的 `dashboard` 是完整对象，也可读 `dashboard.totals`；
- `candidates`：待探索渠道。

**规则**：任何写操作之前都先做这一步。用户说「随便发一下」也要先查。

向用户复述一句现状，例如：

> 现在有 3 个产物、4 个模拟渠道、4 条发布记录，累计模拟收入 ¥493。

## 第 1 步：登记产物

先收集齐字段。缺关键信息（名称、类型、定价）时用 `ask_user_question` 问，**不要臆造**。

调用（完整示例）：

```json
{
  "name": "aiwb_product_register",
  "arguments": {
    "name": "Prompt Ops Kit",
    "type": "prompt_pack",
    "version": "1.0.0",
    "description": "把重复的运营文案整理成可复用模板。",
    "pricing": { "model": "one_time", "amount": 99, "currency": "CNY" },
    "assets": [
      { "kind": "url", "label": "演示页", "value": "https://example.com/demo" }
    ],
    "tags": ["prompt", "运营"]
  }
}
```

> `pricing.interval` 只给订阅制用；非订阅**不要传 `interval: null`**（MCP schema 会报类型错误），直接省略。

新产物默认 `status: draft`。资料齐全后，用更新把它推进到 `ready`：

```json
{
  "name": "aiwb_product_update",
  "arguments": { "productId": "prd_xxx", "patch": { "status": "ready" } }
}
```

（Host 版工具支持在 `aiwb_product_register` 里直接传 `status`，可省掉这一步；MCP 版不支持。）

字段约束：

- `type` ∈ `ai_app | skill | mcp_server | prompt_pack | template | dataset | other`
- `pricing.model` ∈ `one_time | subscription | usage | freemium | free`
- `pricing.amount >= 0`；`free` 时必须为 `0`；`subscription` 时 `interval` 为 `month | year`，其他模式省略 `interval`（HTTP 下可传 `null`）
- `currency` ∈ `CNY | USD`
- `version` 默认 `1.0.0`，只允许 `[0-9A-Za-z._+-]`，最长 24
- `assets[].kind` ∈ `url | file | text`，`value` 必填
- `tags` 是字符串数组

登记后记录 `product.id`（`prd_*`），并回报名称、类型、定价、状态。

## 第 2 步：发布前检查（Readiness Gates）

发布不是「点一下」，先过 4 道门。**任一不通过就不要发布**，先把缺口告诉用户。

### G1：产物完整

检查：

- 已有 `productId`，且 `aiwb_product_register` / `aiwb_workbench_state` 能查到；
- `pricing` 完整（模式、金额、币种；订阅有 `interval`）；
- 描述与素材至少有一项，能让人理解这是什么；
- 状态为 `ready`（或已 `listed`）；还是 `draft` 时先 `aiwb_product_update` 推进，`archived` 不要发布。

缺失时用 `aiwb_product_update` 补齐，不要重复登记。

### G2：渠道匹配

调用：

```json
{ "name": "aiwb_channel_list", "arguments": {} }
```

检查目标渠道：

- `enabled === true`；
- `capabilities` 含 `publish`；
- `monetization` 包含产品的 `pricing.model`（例如产品是 `subscription`，渠道必须支持订阅）；
- 记住 `mock: true`——发布只是本地模拟。

### G3：冲突检查

调用：

```json
{
  "name": "aiwb_publish_status",
  "arguments": { "productId": "prd_xxx", "channelId": "gumroad" }
}
```

- 若返回里已有 `published` 或 `pending_review`：**不要重复发布**。告诉用户先 unpublish，或换渠道。
- 若已有 `failed`：可以建议重试（`/releases/:id/retry`，面板操作；工具侧可重新发布，但先说明）。
- 若为空：可以发布。

### G4：预期与合规

向用户明确：

- 这是**本地 mock 发布**，不会真的上架，`externalUrl` 是 `https://mock.local/...`；
- 不会产生真实订单或真实收款；
- 真实渠道接入需要另写适配器并完成平台合规审查。

### 检查结果输出模板

```text
发布前检查
- 产物：Prompt Ops Kit（prd_1，prompt_pack，一次性 ¥99）
- 渠道：Gumroad（enabled，publish + revenue_sync，支持 one_time/subscription）
- 冲突：无（该产物在该渠道没有 published/pending_review）
- 定价：完整
- 结论：可以发布（本地模拟）
```

## 第 3 步：发布并复核

调用：

```json
{
  "name": "aiwb_channel_publish",
  "arguments": {
    "productId": "prd_1",
    "channelId": "gumroad",
    "notes": "首发，本地模拟"
  }
}
```

返回 `release` 后，**必须**再查一次：

```json
{ "name": "aiwb_publish_status", "arguments": { "releaseId": "rel_1" } }
```

向用户回报：

- `release.id`（`rel_*`）；
- `status`：`published` / `pending_review` / `failed`；
- `externalId` 与 `externalUrl`（说明是 mock）；
- `message`；
- 若失败：原样给出错误原因，不美化、不编造成功。

若失败：

1. 不要立刻重复发布；
2. 说明是渠道配置问题、适配器错误还是冲突；
3. 用 `aiwb_publish_status` 按 `productId`（MCP 没有 `status` 筛选，Host 有）找到 `failed` 的 release，给出 `release.id` 与错误信息；
4. 给出下一步（补 `config`、改适配器、换渠道、或让用户重试）。

## 第 4 步：收入复盘

调用：

```json
{
  "name": "aiwb_revenue_summary",
  "arguments": { "from": "2026-11-01", "to": "2026-11-30" }
}
```

可选按渠道聚焦：

```json
{
  "name": "aiwb_revenue_summary",
  "arguments": { "channelId": "gumroad" }
}
```

报告模板：

```text
收入复盘（2026-11-01 ~ 2026-11-30，本地模拟）
- 总额：¥398（3 笔）
- 按渠道：Gumroad ¥299（75%）、Direct License ¥99（25%）
- 按变现：一次性买断 ¥398（100%）
- 按产品：Prompt Ops Kit ¥299、Agent Starter ¥99
- 说明：以上全部为 mock 记账，不是真实收入；未做汇率换算。
```

规则：

- 金额保留数字，不擅自四舍五入或换算；
- 混币时明确「不做汇率换算」，以 `currency` / `mixedCurrency` 为准；
- 没有收入就直说「暂无收入」，不要编造；
- 不把 `share` 之类的比例说成真实市场份额。

## 可选：渠道探索

用户问「还能发到哪」时：

```json
{ "name": "aiwb_channel_suggest", "arguments": { "productId": "prd_1", "limit": 5 } }
```

返回 `basedOn`、`gaps`、`items`（`source` ∈ `rule | adapter | candidate`）。逐条说明理由，不要只丢列表。

发现新渠道时记录：

```json
{
  "name": "aiwb_channel_candidate_add",
  "arguments": {
    "name": "少数派 Matrix",
    "url": "https://sspai.com/matrix",
    "kind": "community",
    "audience": "效率工具爱好者",
    "monetization": ["one_time"],
    "score": 4,
    "note": "适合 Prompt 包首发"
  }
}
```

状态推进（`new → researching → accepted / rejected`）用：

```json
{
  "name": "aiwb_channel_candidate_update",
  "arguments": {
    "candidateId": "cand_1",
    "patch": { "status": "accepted", "score": 5 }
  }
}
```

## 防护规则（必须遵守）

1. **不做真实支付/上架**：所有发布都是 mock；不得声称「已上架到 Gumroad」「已收到真实付款」。
2. **不接触密钥**：不读取、不询问、不输出渠道 token、店铺 key、API secret；用户发来密钥要提醒撤回，并说明只应放环境变量。
3. **删除先确认**：`aiwb_product_delete` 必须用户明确同意后才传 `confirm:true`；说明会级联删除发布记录与收入。
4. **写后必验**：每次写操作后用 `aiwb_workbench_state` / `aiwb_publish_status` 复查，确认状态真的变了。
5. **幂等**：发布前先查冲突；失败不要连点重试；同一产物同一渠道只保留一条有效发布。
6. **不臆造字段/数据**：只使用契约里的字段；缺信息就问；不编造收入、渠道、外部链接或订单。
7. **不夸大**：渠道建议只解释规则，不承诺流量或销量；收入复盘注明样本与时间范围。
8. **不泄露隐私**：不在报告里输出用户未要求展示的路径、用户名或环境变量值。

## 常见失败与处理

| 现象 | 含义 | 处理 |
|---|---|---|
| `VALIDATION` | 字段不合法/缺失 | 按错误信息补字段；金额、枚举、版本号重点检查 |
| `NOT_FOUND` | 产物/渠道/发布不存在 | 先 `aiwb_workbench_state` 确认 id |
| `CONFLICT` | 同产物同渠道已有发布 | 先 unpublish，或换渠道 |
| `isError:true` + 文本 | MCP 侧业务错误 | 原样读错误，按上表处理，不要假装成功 |
| 发布 `failed` | 适配器抛错或渠道配置缺失 | 读 `message`；补 config 或换渠道 |
| 收入为 0 | 无 `revenue` 返回或产品 free | 确认适配器是否返回 revenue；free 产品本来就没有收入 |
| 面板看不到数据 | `AIWB_DATA_DIR` 不一致 | 统一 Host 与 MCP 的绝对路径并重启 |
| 渠道列表少一个 | 适配器未加载/id 重复 | 检查目录、文件名、id 唯一性 |

## 完成标准

一次完整流程结束时，向用户交付：

- 产物 id、名称、类型、定价；
- 发布检查结论（4 道门）；
- release id、状态、mock 链接；
- 收入汇总（时间范围、总额、按维度拆分、mock 声明）；
- 下一步建议（换渠道、补素材、记录候选、或停止）。
