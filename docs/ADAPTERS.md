# 适配器开发指南

适配器（adapter）是工作台与「渠道」之间的唯一扩展点。加一个渠道 = 加一个文件；**不需要改 `service.js`、`http.js`、`tools.js`、MCP 服务器或面板**。

内置的 `community-board.adapter.mjs` 就是「新增适配器不改核心」的最小演示。

## 1. 文件位置与命名

```text
lib/adapters/                    # 内置适配器（随插件发布）
  gumroad.adapter.mjs
  github-marketplace.adapter.mjs
  direct-license.adapter.mjs
  community-board.adapter.mjs

<AIWB_ADAPTER_DIR>/              # 外部适配器（你自己的）
  my-market.adapter.mjs
```

规则：

- 文件名必须匹配 `*.adapter.mjs`。
- 加载器扫描**内置目录 + 外部目录**，按文件名排序。
- 外部适配器写 `builtin: false`、`mock: true`（当前版本只支持模拟渠道）；实际 `builtin` 由扫描目录决定，声明保持一致便于阅读。
- `id` 必须匹配 `^[a-z][a-z0-9-]{1,31}$`，且**全局唯一**；重复 id 会让加载器抛错，而不是静默覆盖。
- 加载器会校验 `name`、`kind`、`monetization`、`capabilities`（必须含 `publish`）与 `publish()`；任一不合法都会让整个加载失败。
- 适配器文件是 ESM，`export default { ... }`。
- **不得 import `lib/service.js` 或 `lib/store.js`**；适配器只接收参数、返回结果，不直接读写 `data.json`。

> 放在 `lib/adapters/` 会随插件一起分发；放在 `AIWB_ADAPTER_DIR` 更适合个人/团队私有渠道，升级插件不会丢。加载器每次调用都会重新扫描，并用文件 `mtime` 作为 import 查询串避免模块缓存；改完文件后重新请求 `/channels` 即可看到（若 DSH Host 进程另有缓存，则重启宿主）。**任一适配器文件导入或校验失败，整个加载会抛错**，不会静默跳过坏文件。

## 2. 接口契约

```js
export default {
  id: 'my-market',                    // 必填，^[a-z][a-z0-9-]{1,31}$
  name: 'My Market',                  // 展示名
  kind: 'marketplace',                // marketplace | community | direct | subscription | api
  description: '一句中文说明',          // 渠道卡片副标题
  builtin: false,                     // 外部适配器写 false
  mock: true,                         // 当前版本一律 true
  monetization: ['one_time', 'subscription'], // 支持的变现方式，取自 PRICING_MODELS
  capabilities: ['publish', 'revenue_sync'],  // publish 必须；revenue_sync 可选
  configSchema: {                     // 可选，仅用于文档 / UI 提示
    type: 'object',
    properties: {
      storeUrl: { type: 'string', title: '店铺地址' },
    },
  },

  // 必填。返回值决定 release 终态。
  async publish({ product, release, config, env }) {
    return {
      status: 'published',            // 'published' | 'pending_review'
      externalId: 'mm_12345',         // 渠道侧 id（模拟）
      externalUrl: 'https://mock.local/my-market/mm_12345',
      message: '模拟发布成功',
      revenue: {                      // 可选：立即产生一笔收入
        amount: 99,
        currency: 'CNY',
        occurredAt: new Date().toISOString(),
        note: '模拟首单',
        model: 'one_time',
      },
    };
  },

  // 可选。同步渠道收入时调用，返回收入数组（可为空）。
  async syncRevenue({ release, config, env }) {
    return [];
  },
};
```

### 2.1 `publish` 入参

| 字段 | 说明 |
|---|---|
| `product` | 完整 Product 对象（含 `pricing`、`assets`、`tags`） |
| `release` | 刚创建的 `queued` Release（含 `productName`、`productVersion`、`price` 快照） |
| `config` | 该渠道的覆盖配置（来自 `data.channels[].config`），默认 `{}` |
| `env` | 进程环境变量对象（Node `process.env`），**密钥只能从这里读** |

### 2.2 `publish` 返回值

| 字段 | 必填 | 说明 |
|---|---|---|
| `status` | 是 | `published` 或 `pending_review` |
| `externalId` | 是 | 渠道侧 id；模拟值即可 |
| `externalUrl` | 是 | 渠道侧链接；模拟用 `https://mock.local/...` |
| `message` | 是 | 给用户看的中文结果说明 |
| `revenue` | 否 | `{ amount, currency, occurredAt, note, model }`，成功后立即写入收入表，`source:'mock_sync'` |

**允许抛错。** 抛错或返回非 `published`/`pending_review` 时，service 会把 release 置为 `failed`，把错误写进 `message`，产品状态保持不变。

### 2.3 `syncRevenue` 返回值

```js
[
  { amount: 99, currency: 'CNY', occurredAt: '2026-11-05T00:00:00.000Z', note: '模拟订单', model: 'one_time' },
]
```

只对 `capabilities` 含 `revenue_sync` 的渠道生效；不支持时 `syncChannel` 返回 `added: 0` 或提示不支持（以 service 实现为准）。

## 3. 生命周期

```text
文件落盘
  → 加载器扫描（内置 + AIWB_ADAPTER_DIR，按文件名排序）
  → import() 取 default
  → 校验 id / capabilities / 函数签名
  → Map<id, adapter>
  → service 生成 Channel 视图（叠加 data.channels 覆盖）
  → /channels、面板、aiwb_channel_list 可见
  → 发布时 adapter.publish(...) 被调用一次
  → 失败由 service 转成 failed release，不影响其他适配器
```

适配器**不是常驻服务**：没有 `start` / `stop` 钩子，没有后台轮询。每次发布/同步由 service 调用对应函数。需要轮询或 webhook 的场景，放到你自己的进程里，再由适配器读本地结果（当前版本不提供调度能力）。

## 4. 配置与环境变量

| 来源 | 用途 | 写在哪里 |
|---|---|---|
| `data.channels[].enabled` | 是否启用该渠道 | 面板 / `data.json`（覆盖配置） |
| `data.channels[].config` | 非密钥配置，如 `storeUrl` | 面板 / `data.json` |
| 环境变量 | **密钥**、token、私有地址 | 进程环境（DSH / MCP 启动环境） |
| `AIWB_ADAPTER_DIR` | 外部适配器目录 | 进程环境 |
| `AIWB_CURRENCY` | 展示币种（当前版本仅由 `--check` 报告，实际以 `settings.currency` 为准） | DSH 启动环境 |

硬规则：

1. **密钥绝不写入 `data.json`、代码、日志、示例、聊天记录。**
2. 适配器只通过 `env` 参数读取，例如 `env.MY_MARKET_TOKEN`；不要直接读 `process.env` 之外的文件凭据（如需文件，由你自己保证权限与脱敏）。
3. `configSchema` 只用于 UI/文档提示，**服务端不做 JSON Schema 校验**；适配器要自己校验 `config`。
4. 外部适配器目录不要放在公开仓库或同步盘；它等同于可执行代码。

## 5. 新增一个适配器（不改核心）

### 第 1 步：确定 id 与能力

例如 `my-market`，支持一次性买断，能力 `publish` + `revenue_sync`。

### 第 2 步：创建文件

```powershell
# 建议放到工作区外的私有目录，或用环境变量指向的目录
$dir = 'C:\Users\YOUR_USERNAME\aiwb-adapters'
New-Item -ItemType Directory -Force -Path $dir | Out-Null
notepad "$dir\my-market.adapter.mjs"
```

```bash
# POSIX
mkdir -p ~/aiwb-adapters
$EDITOR ~/aiwb-adapters/my-market.adapter.mjs
```

### 第 3 步：实现适配器

```js
// my-market.adapter.mjs — 最小可用的模拟渠道适配器
const LABEL = 'My Market';

export default {
  id: 'my-market',
  name: LABEL,
  kind: 'marketplace',
  description: '示例：把 AI 产物发布到自建模拟市场。',
  builtin: false,
  mock: true,
  monetization: ['one_time', 'subscription'],
  capabilities: ['publish', 'revenue_sync'],
  configSchema: {
    type: 'object',
    properties: {
      storeUrl: { type: 'string', title: '店铺地址' },
    },
  },

  async publish({ product, release, config, env }) {
    // 密钥只从 env 读取；这里只检查是否存在，不打印、不返回。
    const token = env.MY_MARKET_TOKEN;
    if (!token) {
      throw new Error('缺少环境变量 MY_MARKET_TOKEN（示例适配器要求配置后才能发布）');
    }
    // 非密钥配置来自 data.channels[].config，缺失时用默认值。
    const storeUrl =
      typeof config.storeUrl === 'string' && config.storeUrl.trim() !== ''
        ? config.storeUrl.trim()
        : 'https://mock.local/my-market';

    const externalId = `mm_${release.id.replace(/^rel_/, '')}`;
    return {
      status: 'published',
      externalId,
      externalUrl: `https://mock.local/my-market/${externalId}`,
      message: `已在 ${LABEL} 模拟上架（店铺：${storeUrl}）`,
      revenue:
        product.pricing.model === 'one_time' && product.pricing.amount > 0
          ? {
              amount: product.pricing.amount,
              currency: product.pricing.currency,
              occurredAt: new Date().toISOString(),
              note: '模拟首单',
              model: product.pricing.model,
            }
          : undefined,
    };
  },

  async syncRevenue() {
    // 模拟渠道不产生真实增量；返回空数组即可。
    return [];
  },
};
```

### 第 4 步：让进程看到目录

DSH 与 MCP 是两个进程，**都要配**（否则面板有渠道、MCP 没有）：

```powershell
$env:AIWB_ADAPTER_DIR = 'C:\Users\YOUR_USERNAME\aiwb-adapters'
$env:AIWB_DATA_DIR    = 'C:\Users\YOUR_USERNAME\aiwb-data'
```

```bash
export AIWB_ADAPTER_DIR="$HOME/aiwb-adapters"
export AIWB_DATA_DIR="$HOME/aiwb-data"
```

持久化方式：

- DSH：写进插件配置的环境变量，或启动 DSH 的系统环境；
- MCP：写进客户端 `mcpServers.*.env`（见 [`mcp.example.json`](../mcp.example.json)）；
- 独立 demo：命令行临时设置即可。

### 第 5 步：验证渠道出现

```powershell
# 方式 A：走 HTTP（DSH 已安装并运行）
Invoke-RestMethod 'http://127.0.0.1:60459/ai-product-workbench/api/channels'
```

```powershell
# 方式 B：直接跑加载器（不启 DSH）
node -e "import('./lib/adapters.js').then(async m => { const a = await m.loadAdapters(); console.log([...a.keys()]); })"
```

期望在结果里看到 `my-market`（`builtin:false`、`mock:true`、`enabled` 取决于覆盖配置）。

### 第 6 步：发布验证

```powershell
$body = '{"channelId":"my-market","notes":"新渠道冒烟"}'
Invoke-RestMethod -Method Post `
  -Uri http://127.0.0.1:60459/ai-product-workbench/api/products/prd_1/publish `
  -Headers @{ 'x-ai-product-workbench' = '1' } `
  -ContentType 'application/json' -Body $body
```

期望：`release.status === "published"`，`externalUrl` 指向 `mock.local`，面板发布记录与收入看板同步出现。

### 第 7 步（可选）：写一个最小测试

不依赖 DSH，用一个临时数据目录直接调用 service：

```js
// my-market.smoke.mjs
import { mkdtemp } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { Store } from './lib/store.js';
import { listChannels, createProduct, publishProduct } from './lib/service.js';

const dataDir = await mkdtemp(path.join(tmpdir(), 'aiwb-adapter-'));
const store = new Store(dataDir);
const channels = await listChannels(store);
const channel = channels.find((c) => c.id === 'my-market');
if (!channel) throw new Error('my-market 未加载，检查 AIWB_ADAPTER_DIR');
const product = await createProduct(store, {
  name: 'Adapter Smoke', type: 'template',
  pricing: { model: 'one_time', amount: 9, currency: 'CNY', interval: null },
  status: 'ready',
}, 'agent');
const release = await publishProduct(store, product.id, { channelId: 'my-market' }, 'agent');
console.log(release.status, release.externalUrl);
```

运行：

```powershell
$env:AIWB_ADAPTER_DIR = 'C:\Users\YOUR_USERNAME\aiwb-adapters'
$env:MY_MARKET_TOKEN  = 'dummy-token-for-smoke'
node my-market.smoke.mjs
```

## 6. 校验清单

提交/启用一个适配器前逐项确认：

- [ ] 文件名以 `.adapter.mjs` 结尾。
- [ ] `id` 匹配 `^[a-z][a-z0-9-]{1,31}$`，且没有与内置/其他外部适配器重复。
- [ ] `capabilities` 至少包含 `publish`；`revenue_sync` 与 `syncRevenue` 同时存在。
- [ ] `monetization` 的每个值都在 `PRICING_MODELS` 内。
- [ ] 外部适配器 `builtin:false`、`mock:true`。
- [ ] `publish` 返回 `status` / `externalId` / `externalUrl` / `message` 四件套。
- [ ] 所有密钥只从 `env` 读取，错误信息不回显密钥。
- [ ] 没有 import `service.js` / `store.js`。
- [ ] 文件里没有真实 token、真实店铺 URL、真实用户数据。
- [ ] 发布失败时抛出的错误信息是中文、可操作（缺什么、去哪配）。

## 7. Mock 限制（必须知道）

1. **不联网**：内置与示例适配器都不发起真实请求；`externalUrl` 是 `https://mock.local/...`，点开不存在。
2. **不收款**：`revenue` 是本地记账，不对应任何真实订单或结算。
3. **没有鉴权/OAuth**：当前适配器接口没有回调、webhook、token 刷新；真实平台需要你自己在适配器内实现，或做成独立服务后由适配器读取结果。
4. **没有幂等键**：重复发布靠 service 的「同产物同渠道」冲突检查拦截，不是渠道侧的幂等。真实渠道必须自己实现幂等。
5. **没有限流/重试**：service 不自动重试适配器；失败后由用户/Agent 调 `retry`。
6. **没有沙箱**：外部适配器与核心同进程、同权限运行。只加载你信任的代码。
7. **`configSchema` 不校验**：它只是提示；适配器必须自己检查 `config`。
8. **同步是拉取式**：`syncRevenue` 由用户/Agent 触发，没有定时任务。
9. **单币种展示**：适配器可以返回 USD，但看板不换算，只标记混币。
10. **真实上架需要另行合规**：平台条款、税务、退款、隐私、内容审核都不在本插件范围内。
11. **内置渠道可用 `config.simulateFailure: true` 触发模拟失败**（用于验收 retry / failed 状态）；测试完记得移除该配置。

> 内置适配器的 `configSchema` 里还演示了 `accessTokenEnv`（令牌来自哪个环境变量名）等字段；这些配置只影响提示与模拟行为，不会让适配器联网。
