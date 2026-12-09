# Armilla / Intercom Fin 商业模式架构拆解

> 目标：用架构图看清楚两家公司“谁付钱、谁承担风险、谁做计量、数据怎么流”。  
> 可视化版本：[armilla-intercom-architecture.html](armilla-intercom-architecture.html)

---

## 1. Armilla AI：风险转移架构

```mermaid
flowchart TB
  subgraph V["供给端：AI 厂商"]
    A1[AI 产品/模型]
    A2[性能指标与阈值]
  end

  subgraph E["评估端：Armilla"]
    B1[独立评估<br/>性能/公平/稳健]
    B2[承保/核保<br/>风险分级]
  end

  subgraph C["合同端：性能保证"]
    C1[厂商→买家的<br/>Performance Warranty]
  end

  subgraph M["风险端：保险"]
    D1[CLIP<br/>保险支持的保证]
    D2[承保方/再保<br/>Chaucer/AXIS/Convex/Swiss Re]
  end

  subgraph D["分销/买方"]
    E1[持牌经纪/Broker]
    E2[企业买家]
  end

  A1 --> B1
  A2 --> B1
  B1 --> B2
  B2 --> C1
  C1 --> E2
  C1 --> D1
  D1 --> D2
  E1 --> E2
  E1 --> D1

  E2 -- 保费 --> D1
  D1 -- 承保能力/风险 --> D2
  E2 -- 理赔/损失 --> C1
  C1 -- 厂商赔付 --> E2
  C1 -- CLIP 报销 --> D1
```

### 关键角色

| 角色 | 做什么 | 收入/成本 |
|---|---|---|
| **AI 厂商** | 卖 AI 产品，给客户写性能保证 | 收客户钱；付保费 |
| **Armilla** | 独立评估、核保、设计 CLIP、管理保单 | MGA/承保管理/保单费用 |
| **承保方/再保** | 提供保险 capacity，承担风险 | 收保费，承担赔付 |
| **Broker** | 分销、协助投保 | 佣金 |
| **企业买家** | 买 AI，拿到有保险支持的保证 | 付 AI 费用 + 保费（间接） |

### 钱、风险、数据三条流

```text
钱：买家 → AI 厂商 → 保费 → Armilla/承保方 → 经纪佣金
风险：买家损失 ← 厂商赔付 ← CLIP 报销 ← 承保方/再保
数据：AI 指标/评估 → 核保 → 保单 → 理赔 → 再核保
```

### 商业闭环

```text
更多保单 → 更多理赔/性能数据 → 更准核保 → 更低费率/更高限额
→ 更多厂商愿意买 → 更多买家信任 → 更多保单
```

**Armilla 的护城河**：承保数据 + Lloyd’s 资质 + 再保关系 + 理赔经验。  
**它不是**：公开计量标准；它是承保方，有商业立场。

---

## 2. Intercom Fin：结果计费架构

```mermaid
flowchart TB
  subgraph U["需求端：终端客户"]
    U1[聊天/邮件/语音/社交]
  end

  subgraph P["产品端：Fin Agent"]
    P1[知识库/集成]
    P2[Fin CX 模型]
    P3[Outcome 判定<br/>resolution/qualification/handoff]
  end

  subgraph B["计费端"]
    B1[基础月费]
    B2[席位费]
    B3[Outcome 费<br/>$0.99 / $9.99]
  end

  subgraph O["企业客户"]
    O1[客服/成功/销售团队]
  end

  U1 --> P2
  P1 --> P2
  P2 --> P3
  P3 --> B3
  O1 --> B1
  O1 --> B2
  O1 --> B3
  B1 --> O1
  B2 --> O1
  B3 --> O1

  P3 -- 对话日志 --> P2
  P3 -- 结果数据 --> O1
```

### 关键角色

| 角色 | 做什么 | 收入/成本 |
|---|---|---|
| **终端客户** | 提问/求助 | 不直接付费 |
| **Fin Agent** | 回答、执行流程、转人工 | 成本：模型/推理/知识库 |
| **企业客户** | 买 Fin，按结果付费 | 付基础费+席位+outcome |
| **Fin/Salesforce** | 提供产品、计费、集成 | 收入：基础费+席位+outcome+加购 |

### 钱、风险、数据三条流

```text
钱：企业客户 → 基础费 + 席位 + outcome 费 → Fin/Salesforce
风险：outcome 判定争议、assumed resolution、客户回头扣回
数据：对话 → outcome 判定 → 计费 → 评测/训练 → 更高 resolution
```

### 商业闭环

```text
更多对话 → 更多 resolution → 更多 outcome 收入
→ 更多数据 → 更好模型 → 更高 resolution → 更多客户
```

**Fin 的护城河**：分发（Intercom/Salesforce）、集成、对话数据、品牌。  
**它的弱点**：outcome 由卖家自己定义/判定，买家无法独立复核。

---

## 3. 两家公司的本质差别

| 维度 | Armilla | Intercom Fin |
|---|---|---|
| 卖什么 | 风险转移（保险/保证） | 结果定价的 AI 产品 |
| 谁付钱 | AI 厂商/买家（保费） | 企业客户（基础费+席位+outcome） |
| 谁承担风险 | 承保方/再保 | Fin 自己（服务成本/毛利） |
| 谁做计量 | Armilla 评估 + 保险条款 | Fin 自己 |
| 计量是否中立 | 相对独立，但服务承保 | 不中立，卖家自测 |
| 护城河 | 承保数据/资质/再保 | 分发/集成/数据/品牌 |
| 弱点 | 垂直、核保重、资本约束 | 结果争议、买家不信任 |

---

## 4. 我们插在哪

```mermaid
flowchart LR
  A[AI 厂商/Agent] --> B[产生结果]
  B --> C[计量层<br/>Plan/Evidence/Report]
  C --> D[性能保证/保险]
  C --> E[结果计费/对账]
  C --> F[采购/续约]
  D --> G[理赔/承保]
  E --> H[结算/争议]
  F --> I[买家决策]
```

我们不做：

- 不承保（不做 Armilla）；
- 不卖 AI 产品（不做 Fin）；
- 不做 marketplace；
- 不做评分/排名。

我们做：

- 结果族定义；
- 基线/对照/归因；
- 证据/误差/复算；
- 报告/凭证；
- 给保险、计费、采购提供共同语言。

---

## 5. 一句话

**Armilla 用“保险”把结果风险转移；Intercom 用“计费”把结果变成收入；我们用量“计量”让这两件事可被独立核对。**
