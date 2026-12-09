# Outcome Measurement Spec v0.2（可实施版）

> 只定义“怎么测”。不做评分、认证、担保、发布、市场。  
> v0.2 在 v0.1 上补齐：估计量、误差预算、成本分解、数据采集协议、校验规则、决策树、完整算例。

---

## 0. 范围与一致性

- **规范对象**：一次 `Outcome Claim` 的测量与报告。
- **不规定**：能力好坏、价格、排名、认证结论。
- **一致性声明**：`conformsTo: { spec: "oms-0.2", profile: "core" | "extended" }`。
  - `core`：字段/方法齐全，能支持相关/前后结论；
  - `extended`：含对照/因果设计、误差预算、复算脚本，能支持更强因果结论。
- **一致性不是质量**：只说明报告满足本规范，不说明结果大小或能力好坏。

---

## 1. 四个核心对象

```text
Plan       测量计划（先注册，后执行）
Claim      结果声明（人群/干预/对照/指标/单位/时间窗）
Evidence   证据（来源/时间/哈希/处理链）
Report     报告（设计/估计/误差/诊断/限制/偏差）
```

### 1.1 Plan（测量计划）

```json
{
  "schema": "oms.plan/0.2",
  "planId": "plan_01J...",
  "claimId": "clm_01J...",
  "population": "1–10 家店的区域零售商采购负责人",
  "intervention": "每日采购建议 + 人工确认",
  "comparator": "同一批 SKU 的历史采购价/同期市场价",
  "metric": "procurement_savings",
  "unit": "CNY/month",
  "timeWindow": { "baseline": "90d", "followUp": "30d" },
  "design": "pre_post_with_market_adjustment",
  "estimand": "ATT",
  "primaryAnalysis": "价格效应分解 + 市场调整",
  "samplePlan": { "frame": "20 个高频 SKU", "n": 20, "sampling": "census" },
  "exclusions": ["规格/等级变化", "客户未按建议执行"],
  "missingData": "剔除缺失单据 SKU；缺失率>20% 时报告敏感性",
  "deviations": [],
  "registeredAt": "2026-11-01T00:00:00Z"
}
```

**规则**：Plan 必须先于数据采集注册；事后改指标/样本/排除项，必须写入 `deviations`。

### 1.2 Claim（声明）

必须包含：人群、干预、对照、指标、单位、基线、观测、时间窗、条件、限制。  
没有 `baseline` 或 `comparator` 的，只能标 `associational`。

### 1.3 Evidence（证据）

```json
{
  "evidenceId": "ev_01J...",
  "type": "purchase_order",
  "source": "buyer_erp",
  "collectedAt": "2026-12-01T00:00:00Z",
  "collectedBy": "buyer",
  "hash": "sha256:...",
  "transformation": "raw -> normalized -> aggregated",
  "access": "buyer-owned; verifier read-only",
  "retention": "180d"
}
```

### 1.4 Report（报告）

```json
{
  "schema": "oms.report/0.2",
  "reportId": "rpt_01J...",
  "planId": "plan_01J...",
  "claimId": "clm_01J...",
  "capability": { "id": "cap_...", "version": "1.0.0" },
  "design": {
    "type": "pre_post_with_market_adjustment",
    "estimand": "ATT",
    "inference": "quasi_causal",
    "unitOfAnalysis": "sku",
    "clustering": "none"
  },
  "estimates": [
    {
      "metric": "procurement_savings",
      "unit": "CNY/month",
      "baseline": 100000,
      "observed": 98700,
      "counterfactual": 102900,
      "effect": 4200,
      "ci95": [2400, 6000],
      "method": "market_adjusted_price_effect"
    }
  ],
  "costs": {
    "tool": 299,
    "humanReview": 200,
    "integration": 0,
    "currency": "CNY"
  },
  "net": { "value": 3701, "unit": "CNY/month" },
  "diagnostics": {
    "sampleSize": 20,
    "missingRate": 0.05,
    "outliers": "0 excluded; winsorized 1",
    "sensitivity": "±15% under alternative market index"
  },
  "evidence": ["ev_..."],
  "limitations": ["单客户", "市场指数为第三方估算"],
  "deviations": [],
  "conformsTo": { "spec": "oms-0.2", "profile": "extended" },
  "measuredBy": { "org": "seller", "at": "2026-12-03T00:00:00Z" }
}
```

**没有 score 字段。**

---

## 2. 估计量：按设计给公式

### 2.1 前后对比（pre/post）

\[
\hat{\tau} = \bar{Y}_{post} - \bar{Y}_{pre}
\]

必须报告：样本量、标准差、95% CI、是否有趋势/季节调整。  
只能标 `associational`，除非有额外对照。

### 2.2 双重差分（DiD）

\[
\hat{\tau}_{DiD} =
(\bar{Y}_{T,post}-\bar{Y}_{T,pre}) -
(\bar{Y}_{C,post}-\bar{Y}_{C,pre})
\]

必须报告：平行趋势检验、聚类层级、标准误。  
可标 `quasi_causal`。

### 2.3 随机对照（RCT/AB）

\[
\hat{\tau} = \bar{Y}_{T} - \bar{Y}_{C}
\]

必须报告：随机化单位、分配比例、样本量、MDE、盲法（如适用）。  
可标 `causal`。

### 2.4 合成控制

- 用未处理单位加权构造反事实；
- 报告 pre-fit RMSE、权重、post gap；
- 可标 `quasi_causal`。

### 2.5 多单元/重复测量

- 同一客户多个门店/任务 → 聚类稳健标准误；
- 同一单元多期 → 面板模型/固定效应；
- 报告聚类层级与 ICC（如适用）。

### 2.6 最小可检测效应（MDE）

两组均值、80% 功效、5% 显著性近似：

\[
MDE \approx 2.8 \times \sigma \sqrt{\frac{1}{n_T}+\frac{1}{n_C}}
\]

报告 MDE，避免“样本太小却宣称大结论”。

---

## 3. 误差预算

报告至少列四类：

| 误差 | 量化方式 | 报告字段 |
|---|---|---|
| 抽样误差 | SE/CI/bootstrap | `samplingError` |
| 测量误差 | 数据核对/重复测量 | `measurementError` |
| 归因误差 | 对照/敏感性 | `attributionError` |
| 覆盖误差 | 样本框/缺失率 | `coverageError` |

合并方式：

- 简单场景：delta method / bootstrap；
- 复杂场景：蒙特卡洛模拟；
- 不能合并时：分别报告，不硬造一个总误差。

---

## 4. 成本与净结果：必须算“净值”

只看“省了多少钱”会高估。

```text
净结果 = 毛效果 - 工具成本 - 人工复核 - 集成/运维 - 失败/退款
```

示例：

| 项 | 金额/月 |
|---|---:|
| 市场调整后节省 | ¥4,200 |
| 工具费 | -¥299 |
| 人工复核 2h × ¥100 | -¥200 |
| 净节省 | **¥3,701** |

**报告必须同时给 gross / cost / net。**  
否则“省 4,200”会误导买家。

---

## 5. 成本节省的分解（关键）

总支出变化不等于“采购能力节省”。必须拆：

\[
\Delta \text{Spend} =
\underbrace{\sum (p_1-p_0)q_1}_{\text{价格效应}}
+
\underbrace{\sum p_0(q_1-q_0)}_{\text{数量效应}}
\]

### 算例

- 基线：1,000 件 × ¥100 = ¥100,000
- 观测：1,050 件 × ¥94 = ¥98,700
- 总支出变化：-¥1,300（-1.3%）

分解：

- 价格效应：\((94-100)\times1050 = -¥6,300\)
- 数量效应：\((1050-1000)\times100 = +¥5,000\)
- 交互项：\((94-100)\times(1050-1000) = -¥300\)
- 合计：-¥1,300

如果同期市场价是 ¥98：

- 市场调整后反事实支出：\(1050\times98 = ¥102,900\)
- 相对市场的节省：\(102,900-98,700 = **¥4,200**\)

**结论**：总支出只降 1.3%，但相对市场实际省 4,200。  
不拆价格/数量/市场，就会把“多买了”误判成“省钱了”。

---

## 6. 数据采集协议

### 6.1 来源优先级（事实，不是评分）

1. 源系统直连/导出（ERP/订单/发票）；
2. 平台后台导出；
3. 人工台账；
4. 截图/自报。

报告必须标来源类型，不得把 4 当 1。

### 6.2 采样

- 能全量则全量；
- 不能全量：随机/系统抽样，分层（品类/门店/等级）；
- 样本量：至少 30 个观测或 ≥10% 抽样；
- 报告样本框、抽样方法、缺失率。

### 6.3 时间窗

- 基线：≥90 天，避开一次性促销/节日；
- 随访：≥30 天，最好覆盖一个完整业务周期；
- 标注时区、币种、含税/未税。

### 6.4 证据保全

- 原始文件 + 哈希 + 采集时间 + 采集人；
- 处理链：raw → normalized → aggregated；
- 访问日志；
- 保留期与删除策略。

### 6.5 版本

必须记录：

- capability version；
- model/prompt version（如适用）；
- 数据版本；
- 规则/参数版本。

否则结果不可复现。

---

## 7. 校验规则与错误码

| 错误码 | 规则 | 级别 |
|---|---|---|
| `OMS-001` | 缺 baseline | MUST |
| `OMS-002` | 缺 unit | MUST |
| `OMS-003` | 缺 sampleSize | MUST |
| `OMS-004` | 缺 uncertainty/CI | MUST |
| `OMS-005` | 声称 causal 但设计不支持 | MUST |
| `OMS-006` | 用 GMV 当 revenue | MUST |
| `OMS-007` | 缺 evidence hash/source | MUST |
| `OMS-008` | 缺 limitations/exclusions | MUST |
| `OMS-009` | 出现单一总分/星级 | MUST |
| `OMS-010` | claim 人群超出样本框 | MUST |
| `OMS-011` | 缺 MDE/功效（extended） | SHOULD |
| `OMS-012` | 缺聚类/ICC（多单元） | SHOULD |
| `OMS-013` | 缺复算脚本（extended） | SHOULD |
| `OMS-014` | 缺 deviations | SHOULD |

一致性检查只判断“字段/方法是否齐全”，不判断“结果好不好”。

---

## 8. 设计选择决策树

```text
有随机分配吗？
├─ 有 → RCT/AB（causal）
└─ 没有
   ├─ 有对照单位 + 多期数据 → DiD/合成控制（quasi_causal）
   ├─ 只有多期、无对照 → 中断时间序列（quasi_causal，需趋势检验）
   ├─ 只有前后两点 → pre/post（associational）
   └─ 连基线都没有 → 不是测量，只是声明（不得出效果结论）
```

---

## 9. 完整算例（成本节省）

**Plan**：20 个高频 SKU；基线 90 天；随访 30 天；市场调整；ATT；pre/post with market adjustment。

**数据**：

- 基线支出：¥100,000/月（1,000 件 × ¥100）
- 观测支出：¥98,700/月（1,050 件 × ¥94）
- 同期市场价：¥98
- 工具费：¥299；人工复核：¥200

**计算**：

- 总支出变化：-¥1,300
- 价格效应：-¥6,300
- 数量效应：+¥5,000
- 交互：-¥300
- 市场调整后反事实：¥102,900
- 相对市场节省：¥4,200
- 净结果：¥4,200 - ¥299 - ¥200 = **¥3,701**
- 95% CI（示例，需按真实数据算）：[¥2,400, ¥6,000]
- 结论：**quasi_causal；单客户；市场指数为第三方估算**。

**报告必须写**：gross 4,200 / cost 499 / net 3,701 / CI / 限制 / 证据哈希。  
**不能写**：“AI 让采购成本下降了 4.2%”（错误口径）。

---

## 10. 质量/时间示例（简版）

### 时间节省

- 基线：4 周 × 10h = 40h；观测：4 周 × 6h = 24h；
- 差：16h；扣除工具/复核 2h → 净 14h；
- 但自报时间有偏差：报告 ±1.5h/周，并标 `self_reported`；
- 不能写“效率提升 60%”，要写“净节省 14h/4 周，自报，CI 较宽”。

### 质量

- 1,000 张图；基线缺陷率 8%；观测 5%；
- 差 3pp；95% CI [1.2pp, 4.8pp]；
- 严重度加权：轻微/严重/致命分别加权；
- 报告向量：准确率、严重度加权错误率、人工复核率；
- 不能只报一个“准确率 95%”。

---

## 11. 不该做的事

- 没有 Plan 就先收数据，事后挑指标；
- 只报 gross，不报 net；
- 只报平均，不报分布/异质性；
- 只报成功样本；
- 把相关写成因果；
- 把 GMV 当收入；
- 把曝光/点赞当线索；
- 把“符合标准”写成“认证/保证”；
- 用一个总分覆盖多维结果。

---

## 12. 下一步（只做这四件）

1. 将本文件转成 `oms.plan/0.2`、`oms.report/0.2` JSON Schema；
2. 写校验器（OMS-001 ~ OMS-014）；
3. 写 3 个模板 + 3 个反例；
4. 用上面的算例跑通报告渲染与复算。

不做 UI、不做认证、不做市场。

---

## 13. 一句话

**v0.2 的核心不是“多几个字段”，而是把“变化”拆成：价格效应、数量效应、市场效应、成本、净结果、误差、证据、限制。**  
**标准只保证这些被说清楚，不保证结果好不好。**
