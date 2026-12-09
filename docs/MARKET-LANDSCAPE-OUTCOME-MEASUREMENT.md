# 市场地图：谁在做“结果计量/验证”，谁只是相邻

> 结论：**相邻产品很多，完全同位的很少。**  
> 现有玩家分别做“模型评测、AI 治理、结果定价、AI 保险、资产网络、MRV”，但很少有人做**跨厂商、按结果族、可复现、不评好坏**的计量标准。

---

## 1. 八类玩家

| 类别 | 代表 | 测什么 | 怎么收费 | 和我们的差别 |
|---|---|---|---|---|
| **独立评测/基准** | Vals AI、Artificial Analysis、HELM、MLCommons | 模型/Agent 在任务上的表现 | 报告/订阅/服务 | 测“能力”，不测“业务结果” |
| **AI 治理/审计** | Credo AI、Holistic AI、BABL AI、ISO 42001 审计机构 | 风险、合规、治理、偏见 | SaaS/审计费 | 测“合规”，不测“结果增量” |
| **结果定价的 AI 产品** | Intercom Fin、Decagon、Sierra、Salesforce Agentforce | 自家产品的解决/资格结果 | 按结果/按会话 | 卖家自测，不是中立标准 |
| **AI 保险/性能担保** | Armilla AI | 模型性能、公平性、稳健性 | 保费/担保费 | 最接近“结果担保”，但垂直、承保驱动 |
| **经验资产网络** | EvoMap | 资产复用、GDI 排名 | 订阅+积分+抽佣 | 测“复用”，不测“结果” |
| **MRV/碳信用** | Verra、Gold Standard、SustainCERT | 减排量/碳信用 | 认证/核证/注册 | 结构最像：方法学+核证+登记 |
| **软件供应链认证** | SLSA、Sigstore、OpenSSF Scorecard | 构建来源、签名、供应链 | 免费/认证 | 测“来源可信”，不测“结果” |
| **价值工程/ROI 咨询** | 咨询公司、定价软件 | 项目 ROI/价值 | 人天/软件 | 项目制，不是公开标准 |

---

## 2. 最接近的四类

### 2.1 独立评测：Vals AI

- 定位：独立评测，按真实经济任务测模型；
- 特点：自己跑评测、自己建 benchmark；
- 收费：报告/订阅/服务；
- 缺口：测的是“模型能不能做任务”，不是“客户用了之后有没有省钱/增收”。

**可借鉴**：独立性、真实任务、可复现。
**不可照搬**：只测模型，不测业务干预。

### 2.2 结果定价：Intercom Fin / Decagon / Sierra

- Intercom Fin 公开按 outcome 收费：resolution $0.99、qualification $9.99；
- 明确“不成功不收费”；
- 但 outcome 定义、计量、争议处理由卖家制定。

**可借鉴**：outcome 定义要具体、失败不计费、按结果收费。
**不可照搬**：卖家自测；买家无法跨厂商比较。

### 2.3 AI 保险/性能担保：Armilla AI

- 公开案例：对 MKIII 贷款决策模型做独立评估，签发保险支持的 Performance Warranty；
- 若模型准确率低于验证阈值，触发赔付；
- 这是“独立评估 + 风险转移”的闭环。

**可借鉴**：评估指标、阈值、赔付触发、保险合作。
**不可照搬**：垂直、承保驱动、门槛高；不是通用计量标准。

### 2.4 MRV/碳信用：Verra / Gold Standard / SustainCERT

结构最像：

```text
方法学 → 基线 → 监测 → 报告 → 第三方核证 → 登记/签发 → 交易/注销
```

- 有明确的方法学、基线、额外性、核证、登记、撤销；
- 有第三方核证机构和 registry；
- 有成熟的责任/争议机制。

**可借鉴**：方法学、基线、核证、登记、撤销。
**不可照搬**：AI 的结果更碎片、更依赖客户数据、归因更难。

---

## 3. 为什么没有完全同位的产品

1. **测量成本高**：每个客户基线/数据/流程不同；
2. **归因难**：市场、季节、客户执行都会影响结果；
3. **买家不愿单独为“测量”付费**：他们更愿为软件/结果付费；
4. **卖家有利益冲突**：自己测自己最省事；
5. **平台有利益冲突**：评分/排名会影响生态；
6. **标准组织慢**：方法学要多年；
7. **数据隐私**：结果证据往往涉及客户敏感数据；
8. **责任大**：一旦出证/担保，要承担声誉/法律风险。

**所以市场现状是：**
- 评测很多，治理很多，结果定价很多，保险很少；
- **中立、跨厂商、按结果族、可复现的计量标准**很少。

---

## 4. 我们的位置

不要做：

- 另一个模型 benchmark；
- 另一个 AI 治理 checklist；
- 另一个按结果收费的 AI 产品；
- 另一个保险/担保；
- 另一个资产 marketplace。

要做：

```text
结果族定义 + 基线/对照 + 误差 + 证据 + 可复现报告
```

也就是：**评测/治理/定价/保险之间的“计量层”**。  
它不替代 Vals AI、Credo、Intercom、Armilla，而是给他们提供**共同的计量语言**。

---

## 5. 可借鉴的四个设计

| 来源 | 借鉴 |
|---|---|
| Vals AI | 独立、真实任务、可复现 |
| Intercom Fin | outcome 定义具体、失败不计费 |
| Armilla | 阈值、赔付触发、保险合作 |
| MRV | 方法学、基线、第三方核证、登记/撤销 |

## 6. 不要做的事

- 不要做“万能 AI 分”；
- 不要做“模型排行榜”；
- 不要做“卖家自测”；
- 不要一开始做保险/担保；
- 不要一开始做 marketplace；
- 不要把“复用次数/节省 Token”当业务结果。

---

## 7. 一句话

**市场有很多“评测能力”的产品，也有很多“按结果收费”的产品，但很少有“中立地测量结果”的标准。**  
这正是空位：不是另一个评测器，而是评测、定价、保险、采购之间的**计量层**。

---

## 8. 参考

- [Vals AI](https://www.vals.ai/)
- [Intercom Fin outcomes](https://www.intercom.com/help/en/articles/8205718-fin-ai-agent-outcomes)
- [Decagon: Pricing the AI Agent Economy](https://decagon.ai/blog/pricing-ai-agents)
- [Armilla AI performance warranty](https://www.armilla.ai/resources/armilla-ai-partners-with-mkiii-to-deliver-insurance-backed-ai-performance-warranty-for-credit-union-lending)
- [Credo AI](https://www.credo.ai/)
- [Holistic AI](https://www.holisticai.com/)
- [BABL AI](https://babl.ai/)
- [EvoMap](https://evomap.ai/zh)
