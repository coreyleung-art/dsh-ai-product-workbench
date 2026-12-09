# Harness 生态里的“可验证”能力：现状、缺口与机会

> 结论先说：  
> **Harness/DSH 生态里有“插件可安装、可运行、可评分”的验证插件，也有安全检查、测试证据、审计链；但没有一个“业务结果可验证/可认证”的公共验证插件。**  
> 也就是说：**代码/插件可信**已经有人做；**结果可信**还没人做。

---

## 1. 三种“验证”，不要混在一起

| 层 | 验证什么 | 代表工具/插件 | 谁需要 |
|---|---|---|---|
| **L1 安装/供应链验证** | 能不能装、manifest/patch 对不对、有没有副作用、版本兼容、是否被篡改 | `dsh-plugin-verify`、`dsh-plugin-doctor`、`dsh-test-drive`、`dsh-plugin-guard-cli`、`dsh-score`、`dsh-auto-review` | 插件作者、平台、安装者 |
| **L2 行为/交付验证** | Agent 是否真的做了、测试是否红绿、证据是否可追溯、交付是否可审 | `dsh-doublecheck`、`dsh-popper`、`dsh-verification-receipt`、`dsh-audit-trail`、`dsh-secure-audit` | 开发者、交付团队、客户 |
| **L3 业务结果验证** | 是否真的省了钱/增了收/降了风险，归因是否成立 | **没有通用插件**；需要按行业/合同自建 | 买家、卖家、渠道、投资方 |

**你问的“公共验证插件”，如果指 L3，目前生态里没有。**  
如果指 L1/L2，生态里已经有一批。

---

## 2. 生态里已有的“可验证”插件

| 插件 | 验证什么 | 输出 | 适合 |
|---|---|---|---|
| [`dsh-plugin-verify`](https://github.com/qing3a/dsh-plugin-verify) | 运行时行为验证：mock-llm agent loop、7/7 waterfall、零副作用、可复现报告 | 可复现验证报告 | 插件发布前 |
| [`dsh-plugin-doctor`](https://github.com/zoahdev/dsh-plugin-doctor) | manifest/patch/entry/build/pack/install、profile host-shadowing、BOM、供应链预检 | 健康检查 + verified 徽章 | 插件作者/市场 |
| [`dsh-test-drive`](https://github.com/PerryLink/dsh-test-drive) | 隔离环境 install → patch → launch smoke → uninstall → cleanup | 结构化 `dsh-test-drive/v1` 结果 | 插件评分/CI |
| [`dsh-plugin-guard-cli`](https://github.com/RyeSama/dsh-plugin-guard) | 静态扫描、发布检查、本地 trust index、tree hash 复核 | 扫描报告 + 指纹 | 发布前审计 |
| [`dsh-score`](https://github.com/PerryLink/dsh-score) | 五维评分：安装成功率、维护活跃、文档完整、安全扫描、协议合规 | 评分卡 + 排行榜 | 公共目录/选型 |
| [`dsh-auto-review`](https://github.com/PerryLink/dsh-auto-review) | 第二模型审批：工具调用前 allow/deny/unsure，fail-closed | 结构化裁决 + 审计 | 高风险操作 |
| [`dsh-doublecheck`](https://github.com/PerryLink/dsh-doublecheck) | 需求拷问、红/绿测试证据门禁、对抗式交付评审 | 分维度验证报告 | 工程交付 |
| [`dsh-popper`](https://github.com/1473382/dsh-popper) | 先提交可证伪 claim，再用确定性 gate 验证；反证后强制替换假设 | 证据账本 | 高风险判断 |
| [`dsh-verification-receipt`](https://github.com/030611/dsh-verification-receipt) | 每轮工具调用计数与粗验证信号，不存 prompt/参数/结果 | JSONL 摘要 | 会话审计 |
| [`dsh-audit-trail`](https://github.com/PerryLink/dsh-audit-trail) | SQLite + SHA-256 哈希链，防篡改 | 可校验审计链 | 合规/取证 |
| [`dsh-secure-audit`](https://github.com/PerryLink/dsh-secure-audit) | 安全审计/报告/验证矩阵 | 审计报告 | 安全团队 |

另外还有目录/市场类：`dsh-suite`、`dshget`、`awesome-dsh`、`plugin-manager`、`sandbase-skills`（Verified SKILL.md catalog）。  
它们解决“发现/收录/评分”，**不解决“结果认证”**。

---

## 3. 官方内置的验证能力

| 能力 | 验证什么 | 边界 |
|---|---|---|
| `plugin_manager` | 安装、启用、`application` 状态、warnings、restart 要求 | 只证明“装上了/生效了”，不证明“有价值” |
| `cordis_inspect` | 实时 Service/Event/Config/Tool/Client Slot/Theme 契约 | 只证明“接口存在”，不证明“结果正确” |
| `design_validate` | 对比度、令牌、字号、间距、焦点、alt 等设计标准 | 设计规则，不是业务结果 |
| `engineering_inspect` | PCB/BOM/Gerber/Drill 交接预检 | 工程规则，不是业务结果 |
| `office-*` | docx/pptx/xlsx 结构、公式、渲染 | 文档正确性，不是业务结果 |

**结论**：官方内置的是“结构/接口/领域规则”验证，不是“商业结果”认证。

---

## 4. 真正的缺口：没有“结果认证层”

一个可验证的 AI 能力，需要证明：

1. **能力声明**：它能做什么、不能做什么、输入输出、边界；
2. **基线**：客户原来的指标是多少；
3. **证据**：订单/发票/日志/截图/API 数据；
4. **归因**：哪些是我们带来的，哪些是市场/客户自身；
5. **计量**：按合同口径计算；
6. **存证**：不可篡改、可复核；
7. **责任**：SLA、退款、保险、争议处理。

现有插件最多做到 1/3/6 的一部分，**2/4/5/7 没有通用产品**。  
这就是“结果验证”创业/产品化的机会。

---

## 5. 如果要做一个“结果验证插件”，长什么样

建议做成 **Outcome Verification Plugin**（可作为 Harness 插件 + MCP server + 公共 registry）：

```text
能力清单 → 结果合同 → 证据接入 → 基线/归因 → 计量 → 存证/认证 → 公开验证页
```

### 核心模块

| 模块 | 作用 |
|---|---|
| **Capability Registry** | 登记能力：输入/输出、边界、适用行业、版本、依赖 |
| **Outcome Contract** | 指标、基线、归因规则、排除项、保底/封顶、周期 |
| **Evidence Connectors** | 接订单/发票/日志/API/截图；只读、最小权限 |
| **Measurement Engine** | 按合同计算；支持抽样、置信度、异常检测 |
| **Attestation** | 生成签名/哈希链的“结果凭证”；可公开验证 |
| **Verification Page** | 买家扫码/打开链接即可看：声明、证据、结果、有效期 |
| **Dispute** | 争议抽样、复核、冻结、重算 |
| **MCP Tools** | `verify_claim`、`record_evidence`、`compute_outcome`、`issue_attestation`、`verify_attestation` |

### 最小可用版本（MVP）

- 只支持 1 个行业 + 1 个指标（如“采购节省额”或“内容合格条数/咨询数”）；
- 只接 1–2 个证据源（采购单/对账单/订单 API）；
- 输出 JSON 凭证 + 一个公开验证页；
- 人工复核兜底；
- 不做“全行业认证”，先做“单一结果的可验证”。

---

## 6. 它和你的 AI 产品售卖工作台怎么结合

- 工作台里的 `revenue` 增加 `evidenceId / verified / attestationUrl`；
- `publish` 记录增加“能力声明/版本/边界”；
- 渠道看板显示“已认证结果 vs 自报结果”；
- 买家看到的不是“AI 功能列表”，而是“可验证的结果凭证”；
- 卖家可以用“已验证结果”作为销售资产，而不是 demo。

这会直接解决你前面指出的“假数据/不可信”问题：  
**不是把数字做大，而是让每个数字都有证据链。**

---

## 7. 现在能做什么

| 目标 | 动作 |
|---|---|
| 想先验证插件质量 | 装 `dsh-plugin-doctor` + `dsh-score` + `dsh-test-drive`，给现有插件打分 |
| 想验证 Agent 行为 | 装 `dsh-doublecheck` / `dsh-popper` / `dsh-verification-receipt`，建立证据账本 |
| 想验证业务结果 | 没有现成插件；按上面的 MVP 自建 |
| 想公开认证 | 不要先做“全行业认证”；先做 1 个结果、1 个行业、10 个案例 |

---

## 8. 风险

- **数据获取**：订单/发票/成本数据敏感，需要客户授权与最小权限；
- **归因争议**：市场变化、客户执行、其他渠道都会影响结果；
- **作弊/刷单**：证据必须可交叉验证，不能只看客户自报；
- **认证责任**：一旦公开认证，可能承担声誉/法律责任，需要免责声明与保险；
- **标准之争**：行业指标口径不统一，先做“合同内认证”，不做“行业标准”。

---

## 9. 一句话

**Harness 生态已经能验证“插件装得上、跑得对、代码安全”；但还没有人能验证“这个 AI 到底有没有给客户带来结果”。**  
这既是缺口，也是你从“卖能力”升级到“卖可信结果”的位置。
