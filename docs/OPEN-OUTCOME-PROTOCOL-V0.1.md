# Open Outcome Protocol v0.1（开放结果协议）

> **范围修正**：本标准/协议只定义“怎么描述与计量结果”，**不评判能力好坏、不打分、不排名**。认证/担保是下游商业服务，不是标准本身。纯计量规范见 [OUTCOME-MEASUREMENT-SPEC-V0.1.md](OUTCOME-MEASUREMENT-SPEC-V0.1.md)。

> 目标：把“能力”变成**买家能读懂、合同能写清、证据能核对、第三方能认证、未来 AI 能调用**的结果标准。  
> 形态：**开放协议 + 开源参考实现 + 受控认证服务**；担保/保险是后续层，不是第一版。

---

## 0. 设计原则

1. **结果优先**：不描述模型/框架，只描述“谁的问题、什么结果、什么条件”。
2. **双语输出**：同一份数据同时生成“人话页面”和“机器 JSON”。
3. **证据先行**：没有证据，不叫结果，只叫声明。
4. **可撤销**：认证有有效期、可复验、可撤销。
5. **责任分离**：标准、认证、销售、担保不由同一角色兼任。
6. **先窄后宽**：先一个结果族，不追求“万能 AI 分”。

---

## 1. 协议栈

```text
Capability Card（能力卡）       —— 它是什么、给谁、不适用什么
Outcome Contract（结果合同）    —— 怎么算、基线、归因、封顶
Evidence Pack（证据包）         —— 拿什么证明、谁采集、是否可审计
Attestation（认证凭证）         —— 谁验证、结果多少、有效期
Registry（公开索引）            —— 可搜索、可验证、可撤销
Insurance / Escrow（担保）      —— 后续：赔付、托管、保险
```

---

## 2. Capability Card v0.1

```json
{
  "schema": "oop.capability/0.1",
  "id": "cap_01J...",
  "version": "1.0.0",
  "name": "采购节省",
  "category": "cost_reduction",
  "for": {
    "segment": "1–10 家店的区域零售商",
    "role": "采购负责人",
    "preconditions": ["过去 90 天采购数据", "每日价格数据", "按建议执行"]
  },
  "problem": "采购靠经验，买贵了看不见",
  "outcome": {
    "metric": "procurement_savings",
    "unit": "CNY/month",
    "direction": "decrease_cost",
    "target": "3–5%"
  },
  "notFor": ["一次性大额采购", "跨区域批发撮合"],
  "evidence": {
    "required": ["采购单", "对账单", "抽样复核"],
    "optional": ["供应商报价", "发票"]
  },
  "pricing": {
    "model": "base_plus_outcome",
    "base": 299,
    "currency": "CNY",
    "outcomeShare": 0.2,
    "cap": 2000
  },
  "maturity": "L3",
  "risks": ["市场普跌", "规格变化", "客户未执行"],
  "owner": { "name": "示例能力商", "contact": "seller@example.com" },
  "createdAt": "2026-11-05T00:00:00Z",
  "validUntil": "2027-03-31"
}
```

**人话版本**（自动生成，不手写两套）：

> 给 1–10 家店的采购负责人：按建议采购，核实节省 3–5%。需要 90 天采购数据、每日价格、按建议执行。按 ¥299/月 + 节省额 20% 收费，月封顶 ¥2,000。已验证 3 家客户/90 天。

---

## 3. Outcome Contract v0.1

```json
{
  "schema": "oop.contract/0.1",
  "id": "oc_01J...",
  "capabilityId": "cap_01J...",
  "buyer": { "id": "org_...", "name": "示例买方" },
  "seller": { "id": "org_...", "name": "示例能力商" },
  "baseline": {
    "metric": "procurement_savings",
    "window": "90d",
    "source": "采购系统导出",
    "value": 100000
  },
  "target": {
    "metric": "procurement_savings",
    "direction": "decrease_cost",
    "value": "3%"
  },
  "attribution": {
    "method": "同 SKU/等级/产地/日期对比 + 抽样采购单",
    "exclusions": ["全市场同品类下跌", "规格/等级变化", "客户未按建议执行"]
  },
  "measurement": {
    "period": "monthly",
    "sample": "20 个高频 SKU",
    "evidence": ["采购单", "对账单"]
  },
  "pricing": {
    "base": 299,
    "currency": "CNY",
    "outcomeShare": 0.2,
    "cap": 2000
  },
  "term": { "start": "2026-11-15", "end": "2027-02-15" },
  "dispute": {
    "process": "抽样复核 → 双方对账 → 第三方仲裁",
    "arbiter": "独立验证方"
  },
  "status": "active"
}
```

> 这是**机器可读的合同摘要**，不替代法律合同；法律合同引用该摘要。

---

## 4. Evidence Pack v0.1

```json
{
  "schema": "oop.evidence/0.1",
  "id": "ev_01J...",
  "contractId": "oc_01J...",
  "period": "2026-11",
  "items": [
    {
      "type": "purchase_order",
      "source": "buyer_erp",
      "collectedAt": "2026-12-01T00:00:00Z",
      "sampleSize": 20,
      "hash": "sha256:..."
    }
  ],
  "metrics": {
    "baseline": 100000,
    "actual": 97000,
    "delta": 3000,
    "deltaPct": 0.03
  },
  "confidence": {
    "level": "high",
    "method": "20 SKU 全覆盖 + 抽样 10% 复核"
  },
  "exclusions": ["某 SKU 规格变化，已剔除"],
  "audit": {
    "reviewer": "verifier_...",
    "method": "对账 + 抽样",
    "checkedAt": "2026-12-03T00:00:00Z"
  }
}
```

规则：

- 每个证据项必须有 `source / collectedAt / hash`；
- 原始数据不进入公开页，只公开哈希/摘要；
- 证据可复核、可撤回、可冻结；
- 异常/缺失必须显式标注，不能静默补数。

---

## 5. Attestation v0.1

```json
{
  "schema": "oop.attestation/0.1",
  "id": "att_01J...",
  "contractId": "oc_01J...",
  "capabilityId": "cap_01J...",
  "verifier": {
    "id": "ver_...",
    "name": "独立验证方",
    "accreditation": "OOP-L3"
  },
  "result": {
    "metric": "procurement_savings",
    "baseline": 100000,
    "actual": 97000,
    "delta": 3000,
    "deltaPct": 0.03,
    "confidence": "high"
  },
  "evidenceHash": "sha256:...",
  "issuedAt": "2026-12-05T00:00:00Z",
  "validUntil": "2027-03-05T00:00:00Z",
  "status": "active",
  "signature": "ed25519:..."
}
```

验证页展示：

- 能力卡摘要；
- 合同指标/基线/排除项；
- 证据哈希/审计方；
- 认证结果/置信度/有效期；
- 撤销状态/申诉入口。

---

## 6. 成熟度等级

| 等级 | 名称 | 要求 | 谁可以声称 |
|---|---|---|---|
| **L0** | 声明 | 有 demo/说明 | 任何人（必须标 L0） |
| **L1** | 可复现 | 测试/评测可复现 | 卖家自测/开源 |
| **L2** | 试点 | 真实客户付费试点 | 卖家 + 客户 |
| **L3** | 已验证 | 独立证据 + 第三方复核 | 认证方 |
| **L4** | 可保险 | SLA/保险/持续复验 | 认证方 + 保险方 |

**规则**：对外材料必须标等级；L0/L1 不得写成“已验证”。

---

## 7. 角色与治理

| 角色 | 职责 | 不能做 |
|---|---|---|
| **协议委员会/基金会** | 维护 schema、版本、RFC、申诉规则 | 不直接卖认证 |
| **认证机构** | 审核验证方、发证、撤销 | 不参与卖方销售 |
| **独立验证方** | 抽样、对账、审计、出报告 | 不与被验证方有未披露利益 |
| **卖家** | 能力卡、交付、证据 | 不自称 L3 |
| **买家** | 基线、数据、验收 | 不伪造证据 |
| **渠道** | 推荐/分发 | 不代替认证 |
| **保险/托管** | 基于认证定价/赔付 | 不修改认证结果 |

### 治理机制

- Schema RFC + 版本兼容；
- 验证方准入/轮换/利益冲突申报；
- 随机复核 + 飞行检查；
- 认证撤销/冻结/申诉；
- 公开透明度报告；
- 认证标志使用规范。

---

## 8. Registry API（最小）

```text
GET  /v1/capabilities?outcome=cost_reduction
GET  /v1/capabilities/{id}
POST /v1/contracts
POST /v1/evidence
POST /v1/attestations
GET  /v1/attestations/{id}
POST /v1/attestations/{id}/revoke
GET  /v1/verify/{attestationId}
GET  /v1/benchmarks?category=cost_reduction
```

原则：

- 公开只读；
- 认证写入需 verifier 签名；
- 撤销实时生效；
- 证据只存哈希/摘要，不存原始敏感数据；
- 所有查询可被 Agent/MCP 调用。

---

## 9. CLI / SDK / MCP

```bash
oop capability init
oop capability validate
oop capability sign
oop contract create
oop evidence add
oop evidence verify
oop attest issue
oop attest verify
oop registry publish
```

MCP tools：

- `oop_capability_search`
- `oop_contract_create`
- `oop_evidence_ingest`
- `oop_attestation_issue`
- `oop_attestation_verify`
- `oop_benchmark_get`

**未来 AI 采购能力时，不需要看 UI，直接调 `oop_capability_search` + `oop_attestation_verify`。**

---

## 10. 商业模式与单位经济

| 收入 | 谁付 | 参考价 | 备注 |
|---|---|---|---|
| 认证费 | 卖家/渠道 | ¥2k–10k/次 | 含复核/出证/公开页 |
| 年度 registry | 卖家/渠道 | ¥10k–100k/年 | 按能力数/查询量 |
| 验证服务 | 买家/渠道 | ¥5k–50k/项目 | 尽调/抽样/对账 |
| 基准数据 | 企业/投资/保险 | ¥5k–50k/年 | 脱敏聚合 |
| 保险/托管分成 | 保险/托管 | 按保费/交易 | 后期 |
| 标准会员 | 协会/企业 | ¥年费 | 治理/培训 |

**早期单位经济**：验证人力 2–5 人日/案例；认证费覆盖人力 + 30–50% 毛利；不要补贴。

---

## 11. 冷启动路径

### 0–90 天：一手案例

- 1 个结果族（如采购节省）；
- 3 个卖家 + 3 个买家；
- 1 个独立验证方；
- 3 份合同 + 3 份证据 + 3 张认证；
- 1 个公开验证页；
- 1 份“认证是否降低成交/纠纷”的复盘。

### 90–180 天：协议 v0.2

- 10 个案例；
- 2 个结果族；
- 5 个验证方；
- CLI/MCP 可用；
- 开始收认证费。

### 180–365 天：registry + 认证机构

- 公开 registry；
- 认证委员会；
- 与 1 家保险/托管试点；
- 行业联盟。

**不要先做平台/市场/担保。**

---

## 12. 关键指标

- 认证案例数、复验率、撤销率；
- 认证后成交周期/成交率变化；
- 买家愿意支付的溢价；
- 纠纷率/退款率；
- 验证方产能/毛利；
- 证据缺失率/异常率；
- Agent 查询/调用量。

---

## 13. 风险与边界

| 风险 | 处理 |
|---|---|
| 自证/合谋 | 利益冲突申报、随机复核、撤销、黑名单 |
| 数据造假 | 多源交叉、哈希、抽样、现场审计 |
| 认证责任 | 限定意见、免责、保险、申诉 |
| 标准战争 | 先绑定垂直协会/渠道，不追求通用 |
| 冷启动 | 先找买家/渠道，不先找卖家 |
| 隐私 | 只存哈希/摘要，最小权限，可删除 |
| 平台化过早 | 先手工认证，再做 registry |

---

## 14. 一句话

**OOP 不是“AI 评分”，而是“结果的可验证语言”：能力卡让买家看懂，合同让结果可算，证据让结果可查，认证让结果可信，registry 让结果可发现，保险让结果可赔。**
