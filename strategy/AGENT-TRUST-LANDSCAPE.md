# Agent 信任层市场考古（2026-11-07）

> 结论：这个方向**不是空白**。已经有 IETF 草案、开源验证工具、创业公司和保险承保方。  
> 我们不是“发明一个没人做的品类”，而是“在一个正在形成的品类里选垂直切口”。

## 1. 直接可比项目

| 项目 | 做什么 | 对我们的意义 |
|---|---|---|
| **IETF draft-izmaylov-agent-permission-receipts** | 用户用 passkey 签 permission；Agent 对每个动作签 receipt；Merkle log + TSA；verifier 分别回答“记录是否完整、签名是否验证、动作是否在 permission 内” | 和我们的 mandate + tool receipt + ledger + status 几乎同构；这是最直接的标准参照 |
| **IETF draft-nelson-agent-delegation-receipts（DRP / Authproof）** | 用户先签 Authorization Object，再上 append-only log，Agent 才能执行；scope/boundaries/timeWindow/instruction hash/model state；预执行验证 | 最接近“用户→Operator→Agent”的授权链；有开源 SDK 和 hosted service |
| **Action State（EvidenceBook / Countersign / Terms Packs）** | 双方各自保存签名交易记录；Agent Action Capsules 开放格式；独立验证服务；按验证服务收费 | 最接近“回执 + 独立验证 + 认证”的商业形态 |
| **Harbor Insurance** | 盘点 Agent、测风险、上控制、再用自有资本承保 residual risk；覆盖 hallucination/action error/IP | 最接近我们说的“保险层”；说明保险不是通道，是资本+控制+承保 |
| **Armilla AI / Munich Re aiSure** | AI 保险/担保，容量约 $15M–$25M/组织 | 说明 AI 保险已存在，但容量有限 |
| **AP2 / VCAP-AP2** | Agent Payments Protocol 的 mandate/verifiable credential/结算绑定 | 支付侧的 mandate 已经标准化，和我们的 approval/receipt 相邻 |
| **Cequence Agent Trust** | Agent 发现/控制/信任 | 偏安全控制，不是商户授权回执 |

## 2. 哪些已经商品化

- 授权对象/回执格式：IETF 草案 + Authproof SDK；
- 独立验证/证据账本：Action State Countersign；
- Agent 风险控制 + 保险：Harbor、Armilla、Munich Re aiSure；
- 支付 mandate：AP2/VCAP；
- Agent 身份/访问控制：Okta/Auth0、Cequence 等。

## 3. 哪些还没有被占死

- **垂直场景的“执行 + 回执 + 保险数据”闭环**：外卖/即时零售的本地执行、平台适配、商户/代运营/总部关系；
- **中文本地部署 + 平台后台操作**：当班这类执行层的信任化；
- **承运方愿意接受的损失数据/理赔证据**：目前 AI 保险容量小、数据少；
- **认证 + 保险 + 执行的组合**：单点工具多，组合少。

## 4. 我们的位置

不要做“通用协议”的正面竞争：

- IETF 已有两个直接草案；
- Authproof 有 SDK/hosted service；
- Action State 有开放格式 + Countersign；
- 我们再造一个通用 schema，胜率低。

应该做“垂直信任层”：

> 外卖/即时零售场景的 Agent 动作授权、回执、审计、认证、保险数据层。  
> 可以兼容 Agent Action Capsules / IETF permission receipts，而不是另起一套。

## 5. 战略选项

### A. 通用协议/验证基础设施

- 对手：Authproof、Action State、IETF；
- 我们的劣势：标准/社区/先发都落后；
- 不建议正面打。

### B. 垂直执行信任层（推荐）

- 楔子：当班/外卖代运营/连锁总部；
- 差异化：本地执行、平台适配、真实动作、中文交付、保险数据；
- 收费：执行方平台费/试点/认证；总部企业版；承运方数据/分销。

### C. 认证机构

- 需要治理/申诉/撤销/独立审计；
- 可做，但不能既认证又卖保险而不隔离利益冲突；
- 早期作为 B 的增值层，不单独做。

## 6. 结论

- 市场已有直接先例，**我们不是品类首创者**；
- 但**垂直执行 + 保险数据**仍有窗口；
- 不要再拿 Gamma/Granola 做竞品分析；它们只是“AI 产品怎么收费”的横向样本；
- 下一步：选 B，做 1 个付费设计伙伴，兼容现有标准，积累真实动作/损失数据。

## 7. 来源

- [IETF Agent Permission Receipts](https://datatracker.ietf.org/doc/draft-izmaylov-agent-permission-receipts/)
- [IETF Delegation Receipt Protocol](https://datatracker.ietf.org/doc/html/draft-nelson-agent-delegation-receipts-08)
- [Action State launch](https://siliconangle.com/2026/10/22/startup-action-state-launches-tools-for-verifying-interactions-between-ai-agents/)
- [Harbor Insurance](https://forkast.news/harbor-insurance-10m-seed-to-insure-the-risks-ai-agents-create/)
- [Agent Action Capsules](https://agentactioncapsule.org/)
- [VCAP-AP2 binding](https://datatracker.ietf.org/doc/draft-stone-vcap-ap2-binding/)
