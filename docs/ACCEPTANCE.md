# 验收清单（AC1–AC4）

本页是交付验收的唯一操作手册。每个 AC 都给出：**前置条件 → 精确步骤 → 期望输出 → 边界/异常 → 证据位**。

> 说明：面板按钮文案以实际 UI 为准；功能位与接口行为以 [CONTRACT.md](CONTRACT.md) 为准。若 UI 文案不同但功能一致，验收通过，并在证据里注明实际文案。

## 0. 公共准备

| 项 | 值 |
|---|---|
| 插件目录 | `C:\Users\YOUR_USERNAME\Documents\deepseek-harness\default-workspace\ai-product-workbench` |
| DSH Web GUI | `http://127.0.0.1:<DSH_PORT>`（以当前会话为准，示例 `60459`） |
| HTTP 前缀 | `/ai-product-workbench/api` |
| 写保护头 | `x-ai-product-workbench: 1` |
| 独立数据目录（推荐验收用） | `C:\temp\aiwb-acceptance` |
| 证据目录（建议） | `ai-product-workbench/evidence/`（自建，不提交敏感信息） |

建议验收前把 Host 与 MCP 都指向同一个独立目录，避免污染日常数据：

```powershell
$env:AIWB_DATA_DIR = 'C:\temp\aiwb-acceptance'
```

```bash
export AIWB_DATA_DIR=/tmp/aiwb-acceptance
```

重启 DSH / MCP 后，先确认：

```powershell
Invoke-RestMethod http://127.0.0.1:60459/ai-product-workbench/api/health
# 期望 dataDir 指向 C:\temp\aiwb-acceptance
```

---

## AC1：面板新增 / 编辑 / 删除产物 → `/products` CRUD

**验收目标**：UI 的增删改真的落到 HTTP API 与 `data.json`，不是前端假数据。

### 前置

- 插件已安装，侧栏能看到「AI 产品售卖工作台」。
- 打开面板，默认是「概览」tab；验收 CRUD 切到「产品」tab。

### 步骤

1. 侧栏点「AI 产品售卖工作台」，切到「**产品**」tab。
2. 点「**新建产品**」，在弹窗里填写：
   - 产品名称：`AC1 验收产物`
   - 类型：`提示词包`
   - 版本：`1.0.0`
   - 描述：`验收用示例`
   - 定价模式：`一次性买断`，金额 `99`，币种 `CNY`
   - 资产：`链接` / `演示页` / `https://example.com/ac1`
   - 状态：`待发布`
   - 标签：`acceptance`
3. 点「**创建产品**」。
4. 在「产品」列表确认出现「AC1 验收产物」，状态为「待发布（ready）」。
5. 点产品卡片打开详情，点「**编辑**」，把金额改为 `129`、状态改为 `已暂停`，点「**保存修改**」。
6. 刷新页面（或点右上「刷新」），确认修改仍在（证明已落盘，不是内存态）。
7. 在详情里点「**删除**」，在确认框点「删除」。

### 期望输出

| 检查点 | 期望 |
|---|---|
| 新增响应 | `201`，`{ ok:true, product:{ id:"prd_…", status:"ready", … } }` |
| 列表 | 新产物出现，`total` +1 |
| 编辑 | `200`，`pricing.amount === 129`，`status === "paused"` |
| 刷新 | 数据不丢 |
| 删除 | `{ ok:true, deleted:true, id:"prd_…", removedReleases:0, removedRevenue:0 }` || 审计 | `/state.activity` 出现 `product.create` / `product.update` / `product.delete` |
| 持久化 | `data.json` 中对应记录已消失（删除后） |

### 边界 / 异常

- 名称留空或超过 80 字符 → `400 VALIDATION`，面板给出错误提示。
- `free` 模式金额填 `9` → `400 VALIDATION`（free 必须为 0）。
- `subscription` 不选 `interval` → `400 VALIDATION`。
- 删除不存在的 id → `404 NOT_FOUND`。
- 删除带发布记录的产物 → 返回非零 `removedReleases` / `removedRevenue`，列表与看板同步减少。
- 直接 `curl` 不带 CSRF 头 POST → `403 WRITE_PROTECTED`。

### 证据位

| ID | 内容 | 文件/链接 |
|---|---|---|
| EV-AC1-1 | 新增后列表截图 | `evidence/ac1-create.png`（占位） |
| EV-AC1-2 | 编辑后详情截图 | `evidence/ac1-edit.png`（占位） |
| EV-AC1-3 | 删除确认 + 删除后列表 | `evidence/ac1-delete.png`（占位） |
| EV-AC1-4 | `GET /products` 响应片段 | `evidence/ac1-products.json`（占位） |

---

## AC2：MCP 登记 + 发布 + 汇总 → 同 dataDir 的 `/state` 可见

**验收目标**：独立 MCP 进程写入的数据，DSH 面板/接口能读到，证明两端共用同一个 `AIWB_DATA_DIR` 和同一套 service。

### 前置

- MCP 客户端已按 [`mcp.example.json`](../mcp.example.json) 配置，`env.AIWB_DATA_DIR` 与 DSH Host 完全一致。
- 客户端能看到 11 个 `aiwb_*` 工具。
- 若用 DSH 的 `mcp-client` 行，工具名形如 `mcp__ai-product-workbench__aiwb_workbench_state`。

### 步骤

1. 调 `aiwb_workbench_state` 记录初始计数。
2. 调 `aiwb_product_register`：

```json
{
  "name": "AC2 MCP 产物",
  "type": "skill",
  "version": "1.0.0",
  "description": "验收用 MCP 登记",
  "pricing": { "model": "one_time", "amount": 99, "currency": "CNY" },
  "assets": [{ "kind": "url", "label": "演示页", "value": "https://example.com/ac2" }],
  "tags": ["acceptance", "mcp"]
}
```

记录返回的 `product.id`。

2.5 调 `aiwb_product_update` 把状态推进到 ready（MCP 注册不接受 `status`）：

```json
{ "productId": "prd_xxx", "patch": { "status": "ready" } }
```

3. 调 `aiwb_channel_list`，选一个 `enabled:true` 且 `capabilities` 含 `publish` 的渠道，记录 `channelId`（如 `gumroad`）。
4. 调 `aiwb_channel_publish`：

```json
{ "productId": "prd_xxx", "channelId": "gumroad", "notes": "AC2 验收" }
```

记录 `release.id` 与 `status`。

5. 调 `aiwb_publish_status`：`{ "releaseId": "rel_xxx" }`，确认状态。
6. 调 `aiwb_revenue_summary`：`{}`，记录 `total`。
7. 回到 DSH，请求：

```powershell
Invoke-RestMethod http://127.0.0.1:60459/ai-product-workbench/api/state
Invoke-RestMethod 'http://127.0.0.1:60459/ai-product-workbench/api/releases?productId=prd_xxx'
```

### 期望输出

| 检查点 | 期望 |
|---|---|
| 第 1 步 | 返回产物/渠道/发布/收入计数与最近发布 |
| 第 2 步 | 返回 `product.id`；`GET /products/:id` 能看到同一对象 |
| 第 4 步 | `release.status` ∈ `published` / `pending_review`；`externalUrl` 指向 `mock.local` |
| 第 5 步 | 状态与第 4 步一致，`productName` 是快照名 |
| 第 6 步 | `total` 包含该次发布的模拟收入（若适配器返回了 `revenue`） |
| 第 7 步 | `/state.products` 含 AC2 产物；`/state.releases` 含该 release；`dashboard.totals.revenue` 增加 |
| 审计 | `/state.activity` 出现 `aiwb_product_register` / 发布动作，`operator` 为 `agent` |

### 边界 / 异常

- **dataDir 不一致**：MCP 写入成功，但 `/state` 看不到 → 验收失败；检查两端 `AIWB_DATA_DIR` 绝对路径是否完全相同（大小写、盘符、尾斜杠）。
- 同一 `productId + channelId` 再发布一次 → MCP 返回 `CONFLICT`（`isError:true`），不产生第二条有效发布。
- `free` 产品发布 → `release.price.amount === 0`；通常没有 `revenue` 记录。
- 不存在的 product / channel → `NOT_FOUND` 文本，`isError:true`。
- 发布后不 unpublish 就换一个渠道 → 允许（冲突只针对同渠道）。

### 证据位

| ID | 内容 | 文件/链接 |
|---|---|---|
| EV-AC2-1 | MCP 工具列表（11 个）截图 | `evidence/ac2-tools.png`（占位） |
| EV-AC2-2 | register / publish / summary 调用记录 | `evidence/ac2-mcp-calls.md`（占位） |
| EV-AC2-3 | 同 dataDir 的 `/state` 响应片段 | `evidence/ac2-state.json`（占位） |
| EV-AC2-4 | 面板发布记录截图 | `evidence/ac2-panel.png`（占位） |

---

## AC3：`SKILL.md` 的流程可被 Agent 执行

**验收目标**：把技能放进技能目录后，新建会话选「AI 产品售卖管家」，用自然语言就能驱动 0–4 步流程，并产出可复读的报告。

### 前置

1. 技能已就位（二选一）：
   - 复制 `skill/ai-product-selling-workbench/` 到 `C:\Users\YOUR_USERNAME\.agents\skills\ai-product-selling-workbench\`；
   - 或复制到项目的 `.dsh/skills/`。
2. 重启 DSH（或等技能目录 watcher 刷新），确认新会话的技能目录里有 `ai-product-selling-workbench`。
3. 新建会话，模式选「AI 产品售卖管家」。

### 步骤

1. 说：「先看下工作台现状」。期望 Agent 调 `aiwb_workbench_state`，复述产物/渠道/发布/收入计数。
2. 说：「登记一个产品：名字叫 AC3 技能包，类型 skill，一次性 99 元，版本 1.0.0，描述是验收用」。期望 Agent 调 `aiwb_product_register`，缺字段时先问，不臆造。
3. 说：「发布前帮我检查一下」。期望 Agent：
   - 调 `aiwb_channel_list` 看渠道；
   - 说明目标渠道是否启用、变现方式是否匹配；
   - 调 `aiwb_publish_status` 检查是否已发布；
   - 给出「可以发布 / 需要先改什么」的清单。
4. 说：「用 gumroad 发布，备注 AC3」。期望 Agent 调 `aiwb_channel_publish`，返回后**必须**再调 `aiwb_publish_status` 复核，并回报 release id、状态、外部链接。
5. 说：「给我一份收入复盘」。期望 Agent 调 `aiwb_revenue_summary`（必要时 `aiwb_publish_status`），按渠道 / 变现方式 / 产品说明，明确「全部为本地模拟，不是真实收入」。

### 期望输出

| 检查点 | 期望 |
|---|---|
| 第 1 步 | 只读，不改数据 |
| 第 2 步 | 工具调用参数包含 `name/type/pricing/version/description`；返回 `prd_*` |
| 第 3 步 | 至少调用 `channel_list` + `publish_status`；列出匹配性结论与冲突检查 |
| 第 4 步 | 发布后有复核调用；报告含 `release.id`、`status`、`externalUrl` |
| 第 5 步 | 报告含总额、按渠道/模式拆分；带「mock / 非真实收入」声明 |
| 全程 | 不出现真实密钥；不声称已真实上架 |

### 边界 / 异常

- 用户不提供定价 → Agent 应追问，而不是默认 99。
- 渠道已存在 `published` → Agent 应说明冲突并建议先 unpublish，而不是硬发。
- 用户说「删除这个产物」→ Agent 必须先确认，再带 `confirm:true`。
- 技能未被发现：检查目录层级（`.../ai-product-selling-workbench/SKILL.md`，不能多一层或少一层）与 frontmatter。

### 证据位

| ID | 内容 | 文件/链接 |
|---|---|---|
| EV-AC3-1 | 技能出现在技能目录的截图 | `evidence/ac3-skill.png`（占位） |
| EV-AC3-2 | 5 步对话记录（脱敏） | `evidence/ac3-transcript.md`（占位） |
| EV-AC3-3 | 最终复盘报告 | `evidence/ac3-report.md`（占位） |

---

## AC4：新增 `*.adapter.mjs` → `/channels` 自动出现且可发布

**验收目标**：证明渠道是数据驱动的扩展点，新增适配器不需要改核心代码。

### 前置

- `AIWB_ADAPTER_DIR` 指向一个可写目录（Host 与 MCP 都要配）。
- 已有至少一个产物可发布。

### 步骤

1. 在适配器目录创建 `acceptance-market.adapter.mjs`，内容照抄 [ADAPTERS.md](ADAPTERS.md) 的示例，把 `id` 改为 `acceptance-market`，并设置：

```powershell
$env:AIWB_ADAPTER_DIR = 'C:\temp\aiwb-adapters'
$env:MY_MARKET_TOKEN  = 'dummy-token-for-acceptance'
```

2. 重启相关进程（或等热加载，以实现为准）。
3. 请求渠道列表：

```powershell
Invoke-RestMethod http://127.0.0.1:60459/ai-product-workbench/api/channels
```

4. 确认 `acceptance-market` 出现，且 `builtin:false`、`mock:true`、`capabilities` 含 `publish`。
5. 通过面板或 HTTP 发布一个产物到该渠道：

```powershell
$body = '{"channelId":"acceptance-market","notes":"AC4 验收"}'
Invoke-RestMethod -Method Post `
  -Uri http://127.0.0.1:60459/ai-product-workbench/api/products/prd_xxx/publish `
  -Headers @{ 'x-ai-product-workbench' = '1' } `
  -ContentType 'application/json' -Body $body
```

6. 确认发布记录与收入（若适配器返回 `revenue`）出现。

### 期望输出

| 检查点 | 期望 |
|---|---|
| 渠道列表 | 多出 `acceptance-market`，字段完整 |
| 端到端 | `release.status === "published"` |
| 外部链接 | `https://mock.local/acceptance-market/...` |
| 未改核心 | `git diff` 不包含 `service.js` / `http.js` / `tools.js` / MCP server / UI |
| 重复 id | 再放一个同 id 文件 → 加载报错，提示 id 重复，渠道列表不可用 |
| 坏文件 | 放一个语法错误的 `.adapter.mjs` → `loadAdapters` 抛错，`/channels` 返回 500（不会静默跳过）；修好文件后恢复 |

### 边界 / 异常

- `capabilities` 缺 `publish` → 该渠道不应被当作可发布渠道（以加载器校验为准）。
- `id` 含大写/下划线/超长 → 加载被拒绝。
- 适配器 `publish` 抛错 → release `failed`，产品状态不变，面板可 retry。
- 同一 id 同时存在于内置与外部目录 → 加载失败，必须改 id。
- 适配器返回 `pending_review` → 也视为成功，`publishedAt` 为 null，`product.status` 按实现推进为 `listed`（以契约 §6 发布规则为准）。

### 证据位

| ID | 内容 | 文件/链接 |
|---|---|---|
| EV-AC4-1 | 适配器文件内容（脱敏） | `evidence/ac4-adapter.mjs`（占位） |
| EV-AC4-2 | `/channels` 出现新渠道的响应 | `evidence/ac4-channels.json`（占位） |
| EV-AC4-3 | 发布成功响应 + 面板记录 | `evidence/ac4-release.png`（占位） |
| EV-AC4-4 | 未改核心的 diff 证明 | `evidence/ac4-diff.txt`（占位） |

---

## 结论汇总

| AC | 结论（通过 / 不通过 / 阻塞） | 验收人 | 日期 | 备注 |
|---|---|---|---|---|
| AC1 | ⬜ | | | |
| AC2 | ⬜ | | | |
| AC3 | ⬜ | | | |
| AC4 | ⬜ | | | |

> 全部通过的标准：4 个 AC 均为「通过」，且 `npm test`（或直接运行 `node tests/e2e.test.mjs`）通过。受限沙箱里 `node --test` 可能报 `spawn EPERM`，改用直接运行测试文件。
