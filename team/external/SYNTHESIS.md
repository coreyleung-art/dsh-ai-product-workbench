# 外部角色模拟组：第一次推进汇总

> SIMULATED TEAM — 这 6 个角色都是 AI 子代理。  
> 不是律师、审计师、保险人、客户、监管机构，也没有真实签字/牌照/付款/认证。

## 1. 产出

| 角色 | 产出 | 结论 |
|---|---|---|
| 外部律师（模拟） | `contract-kernel/legal/COUNSEL-REVIEW-SIMULATED.md` | **需修改，当前不可签约**；12 项高风险条款、23 个真实律师问题 |
| Broker 工程师（模拟） | `contract-kernel/REDIS-INTEGRATION-RUNBOOK.md`、`scripts/redis-smoke.mjs` | 真实 broker 未验证；smoke 无 `REDIS_URL` 时 exit 2 |
| 独立审计师（模拟） | `contract-kernel/AUDIT-REPORT-SIMULATED.md` | 11/11 conformance、118 tests pass；5 个主要发现 |
| 试点保险人（模拟） | `contract-kernel/PILOT-INSURER-BRIEF.md` | 1 份模拟保单：limit 5000、premium 399.82、reserve 124.25 |
| 试点客户（模拟） | `contract-kernel/PILOT-CUSTOMER-BRIEF.md` | 验收标准、10 个失败/理赔场景、21 个买方问题 |
| 治理秘书（模拟） | `contract-kernel/GOVERNANCE-CHARTER-DRAFT.md` | 章程草案；0 委员、0 会议、0 投票、0 认证 |

## 2. 关键阻塞

### 法务

- 模板把“受托 Agent”写成签署方，但又声明 Agent 不是法律主体；
- `scope` 允许 `fund`，触碰支付/资金类牌照边界；
- 责任上限、AI 供应链转委托、仲裁条款、证据效力未闭合；
- 真实律师需先定性签约主体与业务边界。

### Broker

- `RedisStreamQueue` 没有接到 worker；Redis 与 SQLite 仍是两件未桥接的组件；
- 当前环境无 broker，smoke 输出 `unverified`，exit 2；
- Kafka/NATS 完全未验证。

### 审计

- 没有 git/发布指纹与许可证，无法把“被审代码”绑定到“某次发布”；
- 公开向量只覆盖 3 种 operation、11 个样例；
- hash 规范未闭合，跨实现一致性未证明；
- 向量套件不是时间无关：注入 2027-10-01 会触发 mandate 过期；
- 运行器负向断言偏弱，失败 message 有“ok”的矛盾。

### 承保 / 客户

- 承保：模拟保单条款、除外责任、理赔公式已有；没有真实承保方/资本/牌照；
- 客户：验收标准和理赔场景已有；没有真实付费客户、采购订单、预算批准；
- 两处产品风险：赔付口径不统一（3000 vs 2475）、5000 上限可能一次耗尽。

### 治理

- 章程草案已有；没有治理主体、委员、会议、投票、备案；
- conformance 11/11 ≠ 认证；撤销不追溯已签发合约。

## 3. 这些产出能做什么

- 让真实律师/审计/承保/客户接手时不用从零开始；
- 提前暴露会被问的问题；
- 把“外部条件”拆成可准备的文件、脚本和验收清单。

## 4. 不能做什么

- 不能把模拟意见当法律意见；
- 不能把模拟审计当认证；
- 不能把模拟保单当保险承诺；
- 不能把模拟客户意向当收入；
- 不能把 smoke 脚本的失败当“已验证”。

## 5. 下一步真实接手顺序

1. **真实律师**：先定性 Agent 签约主体与 `fund` 牌照边界；
2. **真实 Redis**：提供 `REDIS_URL`，跑 `npm run redis:smoke`，再把 `RedisStreamQueue` 接到 worker；
3. **真实审计**：先补发布指纹/许可证/向量覆盖，再找第三方；
4. **真实试点**：1 个付费客户 + 1 个持牌承保方，按客户 brief 的验收标准跑一次模拟理赔；
5. **治理主体**：按章程草案成立委员会，再谈认证。

## 6. 进度声明

这些是 **readiness 产出**，不是里程碑完成。  
`L1-M3`、`L4-M4`、`L5-M3`、真实 broker 集成仍然 **in_progress**。
