# 本机验收记录（2026-11-05）

> **数据性质说明**：文中出现的 493 / 622 等金额均为 `lib/seed.js` 生成的**演示数据**（`source:'seed'`），不是真实收入。工作台已增加「示例数据」横幅；开始真实使用前运行 `npm run reset:data -- --yes`。

> 本文件记录本次交付在**当前这台机器**上的实际验证结果，区别于 `docs/ACCEPTANCE.md` 的可复现验收步骤。所有路径、端口、数据目录均来自本机运行时。

## 0. 环境

| 项 | 值 |
|---|---|
| 工作区 | `C:\Users\YOUR_USERNAME\Documents\deepseek-harness\default-workspace` |
| 插件目录 | `ai-product-workbench` |
| Node | v24.21.0 |
| DSH Web GUI | `http://127.0.0.1:60459` |
| 验收数据目录 | `C:\Users\YOUR_USERNAME\.dsh\profiles\desktop\ai-product-workbench` |

## 1. 自动化测试

```powershell
cd ai-product-workbench
npm test
```

实际结果：

| 测试文件 | 用例 | 结果 |
|---|---|---|
| `tests/core.test.mjs` | 15 | 15 通过，0 失败 |
| `tests/mcp.test.mjs` | 6 | 6 通过，0 失败 |
| `tests/e2e.test.mjs` | 1 | 1 通过，0 失败 |

合计 **22/22 通过**。覆盖：模型校验、原子存储、产品 CRUD、级联删除、发布冲突、失败重试、适配器自动发现、Dashboard、收入汇总、候选/建议、MCP 握手与工具调用、MCP 串行响应、端到端登记→发布→汇总→看板。

`node --test` 在本机受限沙箱会因测试运行器 `spawn EPERM` 失败；`npm test` 直接运行测试文件，不受影响。

## 2. MCP stdio 验收（AC2）

使用真实 `bin/ai-product-workbench-mcp.mjs` 进程，NDJSON 批量调用：

```
initialize
notifications/initialized
aiwb_product_register  → prd_4「验收演示 · 销售页生成器」 status=draft
aiwb_product_update    → status=ready
aiwb_channel_publish   → rel_5 status=published
aiwb_publish_status    → total=1, rel_5 status=published
aiwb_revenue_summary   → total=622 CNY, count=8
```

响应 id 严格按 1..6 返回（已修复并发竞态）。数据写入验收数据目录；随后用同一目录经 Host HTTP API 读取：

```
GET /ai-product-workbench/api/state
→ products=4, releases=5
→ prd_4 名称「验收演示 · 销售页生成器」status=listed, revenue=129

GET /ai-product-workbench/api/dashboard
→ totals.revenue=622, published=4, failed=1
→ byChannel: Gumroad 276 / GitHub Marketplace 297 / Direct License 49 / Community Board 0
```

说明：Host HTTP 部分通过临时 HTTP server 挂载 `createHost` 验证（因为 DSH 进程尚未重启，见第 4 节）；路由、CSRF、CRUD、发布、Dashboard 均返回预期结构。

## 3. 适配器扩展验收（AC4）

在临时目录新增 `podcast-market.adapter.mjs`，只设置 `AIWB_ADAPTER_DIR`，未修改任何核心代码：

```
channels = 5（内置 4 + 新增 1）
podcast-market 自动出现
createProduct → publish podcast-market → rel_5 status=published
externalUrl = https://mock.local/podcast/prd_4
```

证明“新增适配器 → 工作台可选择 → 完成模拟发布”成立。

## 4. DSH 插件安装状态

`plugin_manager install_bundle` 已执行：

| 项 | 结果 |
|---|---|
| 包链接 | `dsh-ai-product-workbench` 已写入 desktop profile |
| Bundle | `enabled: true`，rows 含 Host 行 + preset 行 |
| 应用状态 | `application: restart-required`（`restartReason: unmanaged-plugin`） |
| 客户端槽位 | `main` 已出现 `ai-product-workbench`（active） |
| Host HTTP | 重启前仍为 404；重启后应挂载 `/ai-product-workbench/api/*` |

结论：**需要重启 DSH 桌面端一次**，Host 行才会进入当前进程。重启后：

1. 侧栏出现「AI 产品售卖工作台」；
2. `http://127.0.0.1:60459/ai-product-workbench/api/health` 返回 `ok:true`；
3. 面板「产品」页显示 4 个产物（含验收演示产物）；
4. 「概览」显示收入 622、Gumroad 276 等聚合值。

## 5. 技能加载

`ai-product-selling-workbench` 已复制到：

- `skills/ai-product-selling-workbench/SKILL.md`（工作区，便于随仓库交付）
- `C:\Users\YOUR_USERNAME\.agents\skills\ai-product-selling-workbench\SKILL.md`（本机技能目录）

当前会话的技能目录已出现 `ai-product-selling-workbench`，description 与 SKILL.md 一致。智能体可按其中 0–4 步执行登记、发布门槛检查、MCP 发布、收入复盘。

## 6. 收入渠道调研

调研报告：[`REVENUE-RESEARCH.md`](REVENUE-RESEARCH.md)。已核对 Gumroad / Lemon Squeezy / Polar / Whop / AppSumo / 知识星球 / 小报童 / 爱发电等公开费率，并写入 90 天变现打法。

已通过 MCP 把 6 个调研渠道写入本机工作台候选池：

```
cand_4 Polar        score 5
cand_5 Whop         score 4
cand_6 小报童        score 4
cand_7 知识星球      score 4
cand_8 爱发电        score 3
cand_9 AppSumo      score 3
```

候选池现为 9 个（另有 Lemon Squeezy、Product Hunt、少数派 Matrix）。它们只是候选，不代表已接入真实收款。

## 7. 未完成 / 待人工确认

- **未做真实浏览器点击**：没有浏览器控制权。客户端 `client.js` 通过 `node --check`、构建器 marker 校验与 mock ctx 注册冒烟；视觉与点击链路需重启后在 GUI 人工确认。
- **未重启 DSH**：重启会结束当前 Agent 会话，因此未由 Agent 执行；需用户手动重启。
- 真实渠道支付/上架未接入（符合 MVP 约束）；所有发布与收入均为 mock。
