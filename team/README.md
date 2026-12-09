# 初蘅产品化智能体团队

> 这是本项目内的子代理团队，不是新建聊天会话。每个成员只负责一个工作流，输出落在独立目录，最后由 Lead 合并成决策。

## 团队结构

| 成员 | 角色组合 | 负责 | 输出目录 |
|---|---|---|---|
| **strategy-lead** | CEO + CPO + 财务 | 产品化取舍、90 天计划、定价与套餐 | `team/strategy/` |
| **saas-architect** | CTO + 安全合规 + PM | 多租户模型、配置化、API、迁移 | `team/saas/` |
| **gtm-lead** | B2B 销售 + 增长 + UX | ICP、话术、入驻、伙伴手册 | `team/gtm/` |
| **domain-pm** | 花艺顾问 + 产品经理 | 价格雷达 PRD、内容工厂 PRD、质检标准 | `team/domain/` |
| **Lead** | 整合 + 评审 | 合并结论、冲突裁决、最终路线图 | `team/README.md` / `docs/` |

## 工作原则

1. 每个成员只读共享文档，只写自己的目录；不跨目录改文件；
2. 事实 / 假设 / 建议必须分开；
3. 不编造门店数、收入、转化率、客户案例；
4. 角色卡来自 `roles/`，每个任务最多 3 个角色；
5. 涉及法律、税务、支付合规只给检查清单；
6. 最终由 Lead 合并，避免四份文档互相矛盾。

## 共享输入

- [产品化地图](../docs/PRODUCTIZATION-MAP.md)
- [仓库变现分析](../docs/REPO-MONETIZATION-AUDIT.md)
- [收入渠道调研](../docs/REVENUE-RESEARCH.md)
- [小程序 SaaS 架构](../docs/MINIPROGRAM-SAAS-ARCHITECTURE.md)
- [角色包](../roles/README.md)

## 输出

- `strategy/STRATEGY-MEMO.md`：先做哪个、90 天怎么打
- `strategy/PRICING-PACKAGING.md`：套餐与价格
- `saas/TENANT-MODEL.md`：租户/权限/隔离
- `saas/CONFIG-SCHEMA.md`：配置化
- `saas/API-CONTRACT.md`：接口契约
- `saas/MIGRATION-PLAN.md`：改造路线
- `gtm/ICP-AND-PITCH.md`：卖给谁、怎么说
- `gtm/ONBOARDING.md`：10 分钟上手
- `gtm/PARTNER-KIT.md`：联营/渠道
- `domain/PRICE-RADAR-PRD.md`：价格雷达
- `domain/CONTENT-FACTORY-PRD.md`：内容工厂
- `domain/QUALITY-RUBRIC.md`：质检标准
- [`SYNTHESIS.md`](SYNTHESIS.md)：Lead 的合并裁决、统一价目、90 天执行表与 Q2 选择

> 状态：四个工作流已完成；Lead 已合并为 [SYNTHESIS.md](SYNTHESIS.md)。
