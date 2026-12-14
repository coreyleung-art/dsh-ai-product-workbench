# 安装与接入

本页覆盖四条安装路径：**DSH 插件**、**独立 MCP 客户端**、**DSH mcp-client 行**、**技能**。按需选一条，不必全装。

## 0. 前置

| 项 | 要求 |
|---|---|
| Node | **≥ 20**（DSH 桌面端自带 Node 可用） |
| DSH | 桌面端，能打开 Web GUI、插件页或 `plugin_manager` |
| 网络 | 不需要（所有内置渠道都是 mock） |
| 第三方依赖 | 无，不需要 `pnpm install` |

先确认 Node 可用：

```powershell
node --version
```

若提示找不到命令，用 DSH 自带 Node 的绝对路径（下称 `<NODE>`）：

```text
C:\Users\YOUR_USERNAME\.dsh\dsh-runtimes\dsh-primary-runtime\dependencies\node\bin\node.exe
```

```powershell
& 'C:\Users\YOUR_USERNAME\.dsh\dsh-runtimes\dsh-primary-runtime\dependencies\node\bin\node.exe' --version
```

---

## 1. DSH 插件安装

### 1.1 用 plugin_manager（推荐）

在 DSH 的插件页，或任意能调用 `plugin_manager` 的会话里执行：

```text
action:  install_bundle
target:  C:\Users\YOUR_USERNAME\Documents\deepseek-harness\default-workspace\ai-product-workbench
```

`target` 必须是**包目录的绝对路径**（含 `package.json` 的那一层），不要指向压缩包或仓库根。

安装会做三件事：

1. 把 `dsh-ai-product-workbench` 链接进当前 profile；
2. 读取 `package.json` 的 `dsh.bundle.patch`（`cordis.patch.yml`），插入两行：
   - Host 行 `ai-product-workbench`：JSON 存储 + `/ai-product-workbench/api/*`；
   - Preset 行 `preset-ai-product-seller`：模式「AI 产品售卖管家」。
3. 发布 runtime resolution，让 Host 与客户端能解析包路径。

> `install_bundle` 需要 Full access 或当次审批。若当前会话权限不足，改在 DSH 插件页操作，或在 full-access 会话执行。不要手写 profile 的 `package.json` / `cordis.patch.yml`，也不要手动跑 pnpm。

### 1.2 验证安装

| 检查 | 期望 |
|---|---|
| 插件页 | 出现「AI 产品售卖工作台」，状态启用 |
| 侧栏 | 出现「AI 产品售卖工作台」入口 |
| 模式选择 | 新会话有「AI 产品售卖管家」与「AI 产品工作室」 |
| 健康检查 | `GET /ai-product-workbench/api/health` 返回 `ok:true` |
| 数据目录 | `health.dataDir` 指向预期目录；首次启动自动生成 `data.json` |

```powershell
Invoke-RestMethod http://127.0.0.1:60459/ai-product-workbench/api/health
```

### 1.3 重启与 HMR

- **Host 行**：若 `install_bundle` 返回 `application: applied`，通常已挂载；若返回 `application: restart-required`（本机首次安装即为此状态，`restartReason: unmanaged-plugin`），Host 行与 `/ai-product-workbench/api/*` 尚未进入当前进程，**必须重启 DSH**。
- 重启后先验证 `GET /ai-product-workbench/api/health` 返回 `ok:true`，再打开面板；否则面板会显示「读取失败 / 404」。
- **客户端面板**：浏览器端一般随 HMR 更新；首装或改代码后可能收不到新模块，表现为「侧栏没有入口 / 面板空白」。
- 处理顺序：
  1. 重启 DSH 桌面端（Host 半侧最可靠）；
  2. 刷新页面；
  3. 插件页把「AI 产品售卖工作台」禁用 → 启用（强制重组）。
- **只改 `client.js` 后**：刷新通常不够，必须禁用→启用或重启。

### 1.4 卸载 / 回退

```text
action: remove_bundle
target: dsh-ai-product-workbench
```

或在插件页点卸载/禁用。数据目录会保留；重新启用后数据还在。回退前建议备份 `data.json`。

### 1.5 示例数据 vs 真实收入

首次启动会自动 seed 演示数据：`settings.demo=true`，收入行 `source:'seed'`，面板会显示「示例数据：金额、订单和发布记录是本地演示数据，不是真实收入」的横幅。

要清空演示数据、开始真实记账（会先自动备份）：

```powershell
cd C:\Users\YOUR_USERNAME\Documents\deepseek-harness\default-workspace\ai-product-workbench
$env:AIWB_DATA_DIR = 'C:\Users\YOUR_USERNAME\.dsh\profiles\desktop\ai-product-workbench'
npm run reset:data -- --yes
```

清空后：
- `settings.demo=false`，面板不再显示示例横幅；
- 产品/发布/收入/候选为空，渠道仍由适配器自动发现；
- 备份文件在 `data.json.bak-<timestamp>`，可恢复。

---

## 2. 独立 MCP 客户端（Claude Desktop / Cursor）

### 2.1 先自检

```powershell
cd C:\Users\YOUR_USERNAME\Documents\deepseek-harness\default-workspace\ai-product-workbench
node bin\ai-product-workbench-mcp.mjs --selftest
node bin\ai-product-workbench-mcp.mjs --check
```

`--selftest` 应输出工具数量（11）与数据目录；`--check` 只输出配置状态，不含任何密钥。

### 2.2 配置

示例文件见 [`mcp.example.json`](../mcp.example.json)。把两处占位路径换成你的实际路径：

```json
{
  "mcpServers": {
    "ai-product-workbench": {
      "command": "C:\\Users\\YOUR_USERNAME\\.dsh\\dsh-runtimes\\dsh-primary-runtime\\dependencies\\node\\bin\\node.exe",
      "args": [
        "C:\\Users\\YOUR_USERNAME\\Documents\\deepseek-harness\\default-workspace\\ai-product-workbench\\bin\\ai-product-workbench-mcp.mjs"
      ],
      "env": {
        "AIWB_DATA_DIR": "C:\\Users\\YOUR_USERNAME\\.dsh\\profiles\\desktop\\ai-product-workbench",
        "AIWB_ADAPTER_DIR": "C:\\Users\\YOUR_USERNAME\\aiwb-adapters",
        "AIWB_CURRENCY": "CNY"
      }
    }
  }
}
```

放置位置：

| 客户端 | 配置文件 |
|---|---|
| Claude Desktop（Windows） | `%APPDATA%\Claude\claude_desktop_config.json` |
| Cursor（项目级） | `<项目>/.cursor/mcp.json` |
| Cursor（全局） | `%USERPROFILE%\.cursor\mcp.json` |
| 其他支持 stdio 的客户端 | 按其文档填 `command` / `args` / `env` |

要点：

- **`command` 用绝对路径**。很多环境（包括本机）PATH 里没有 `node`，写 `node` 会启动失败。
- **`args` 用绝对路径**指向 `bin/ai-product-workbench-mcp.mjs`。
- `AIWB_DATA_DIR` 建议显式写死，并与 DSH 插件保持一致，否则两边看不到彼此的数据。
- 不需要 `AIWB_MCP_DEBUG`；排查问题时再加 `"AIWB_MCP_DEBUG": "1"`，日志走 stderr。
- 不要在这里写任何真实渠道密钥；当前版本所有渠道都是 mock。

### 2.3 验证

重启客户端后：

1. 工具列表应出现 `aiwb_workbench_state` 等 11 个工具；
2. 调一次 `aiwb_workbench_state`，应返回计数字段而不是连接错误；
3. 若客户端能显示服务器信息，应为 `ai-product-workbench` / `1.0.0`。

---

## 3. DSH `mcp-client` 行（不装面板时的轻量接法）

如果只想在 DSH 里用工具、不要面板，可以只挂一行 MCP：

```yaml
- insert:
    - id: aiwb-mcp
      name: '@deepseek-ai/dsh-mcp-client'
      config:
        serverName: ai-product-workbench
        transport: stdio
        command: 'C:/Users/YOUR_USERNAME/.dsh/dsh-runtimes/dsh-primary-runtime/dependencies/node/bin/node.exe'
        args:
          - 'C:/Users/YOUR_USERNAME/Documents/deepseek-harness/default-workspace/ai-product-workbench/bin/ai-product-workbench-mcp.mjs'
        env:
          AIWB_DATA_DIR: 'C:/Users/YOUR_USERNAME/.dsh/profiles/desktop/ai-product-workbench'
        failOnStartupError: false
```

说明：

- 工具名会变成 `mcp__ai-product-workbench__aiwb_*`。
- `serverName` 只能 `[A-Za-z0-9_-]{1,32}`，同一作用域唯一。
- stdio 的 `env` 会合并到清洗过的父环境上；**父环境里匹配 `KEY|PASSWORD|SECRET|TOKEN` 的变量会被移除**，`DSH_*` 也会被移除。所以 `AIWB_*` 可以传，带 TOKEN 的真实密钥不会自动继承。
- **与 Host 工具二选一**：装了本插件（有 `aiwb_*`）就不要再挂这一行，否则同一能力出现两套工具，提示词膨胀。
- 改完 patch 后按 DSH 的插件/配置重载方式生效；MCP 行编辑后会就地重连。

---

## 4. 技能安装

技能目录（按优先级，DSH 的 `dsh-skill-filesystem` 扫描）：

| 优先级 | 目录 |
|---|---|
| 100 | `<projectRoot>/.dsh/skills` |
| 200 | `<projectRoot>/.agents/skills` |
| 300 | `customSkillDirs`（插件配置） |
| 400 | `<DSH_HOME>/skills` |
| 500 | `~/.agents/skills` |
| 600 | 随包内置 |

### 4.1 复制

```powershell
$src = 'C:\Users\YOUR_USERNAME\Documents\deepseek-harness\default-workspace\ai-product-workbench\skill\ai-product-selling-workbench'
$dst = 'C:\Users\YOUR_USERNAME\.agents\skills\ai-product-selling-workbench'
New-Item -ItemType Directory -Force -Path (Split-Path $dst) | Out-Null
Copy-Item -Recurse -Force $src $dst
```

```bash
# POSIX
mkdir -p ~/.agents/skills
cp -R ai-product-workbench/skill/ai-product-selling-workbench ~/.agents/skills/
```

目录结构必须是：

```text
<skills 根>/
  ai-product-selling-workbench/
    SKILL.md
```

**不要**多套一层（`.../ai-product-selling-workbench/skill/ai-product-selling-workbench/SKILL.md` 不会被发现）。

### 4.2 验证

- 新会话的技能目录里出现 `ai-product-selling-workbench`；
- 打开技能能看到 0–4 步工作流与 `aiwb_*` 调用示例；
- 在「AI 产品售卖管家」模式里说「按技能流程走一遍登记和发布」，Agent 会按 `SKILL.md` 执行。

若没发现：重启 DSH；检查 frontmatter 是否以 `---` 开头且含 `name` / `description`；检查文件编码为 UTF-8。

---

## 5. 环境变量

| 变量 | 用途 | 默认 |
|---|---|---|
| `AIWB_DATA_DIR` | 数据目录；**Host 与 MCP 共用时必配** | 见下方解析顺序 |
| `AIWB_ADAPTER_DIR` | 外部适配器目录 | 空 |
| `AIWB_CURRENCY` | 展示币种（`CNY` / `USD`）；当前版本仅由 `--check` 报告，实际展示币种以 `data.json` 的 `settings.currency` 为准 | `CNY` |
| `AIWB_MCP_DEBUG` | `1` 时 MCP 把日志打到 stderr | 空 |

数据目录解析顺序：

1. `AIWB_DATA_DIR`
2. DSH 插件配置 `dataDir`
3. `<profile>/ai-product-workbench`
4. `~/.dsh/ai-product-workbench`

设置示例：

```powershell
$env:AIWB_DATA_DIR    = 'C:\temp\aiwb-data'
$env:AIWB_ADAPTER_DIR = 'C:\temp\aiwb-adapters'
$env:AIWB_CURRENCY    = 'CNY'
```

```bash
export AIWB_DATA_DIR=/tmp/aiwb-data
export AIWB_ADAPTER_DIR=/tmp/aiwb-adapters
export AIWB_CURRENCY=CNY
```

PowerShell 的 `$env:` 只对当前进程有效；要持久化，用「系统属性 → 环境变量」或写进 DSH 插件配置 / MCP 客户端 `env`。

---

## 6. 不装 DSH 的本地运行

### 6.1 demo

```powershell
cd C:\Users\YOUR_USERNAME\Documents\deepseek-harness\default-workspace\ai-product-workbench
node scripts\demo.mjs
node scripts\demo.mjs --data-dir C:\temp\aiwb-demo
```

```bash
node scripts/demo.mjs --data-dir /tmp/aiwb-demo
```

### 6.2 测试

```powershell
npm test
# 或分别运行
node tests\core.test.mjs
node tests\mcp.test.mjs
node tests\e2e.test.mjs
# 受限沙箱里不要用 node --test（会 spawn EPERM）
```

### 6.3 MCP 服务器手动启动

```powershell
$env:AIWB_DATA_DIR = 'C:\temp\aiwb-data'
node bin\ai-product-workbench-mcp.mjs
```

stdin 输入 NDJSON，stdout 输出 JSON-RPC；用 `Ctrl+C` 退出。

---

## 7. 故障排查

| 现象 | 可能原因 | 处理 |
|---|---|---|
| `node` 找不到 | PATH 无 Node | 用 DSH 自带 Node 绝对路径 |
| 侧栏没有入口 | 客户端 bundle 未更新 | 刷新 → 禁用/启用插件 → 重启 DSH |
| 面板空白 / 报错 | Host 行未挂载或客户端异常 | 查 `/api/health`；看 DSH 日志；禁用→启用 |
| `/api/health` 404 | Host 行未安装或端口不对 | 确认插件已安装、用当前 GUI 端口 |
| 写请求 403 | 缺少 CSRF 头 | 加 `x-ai-product-workbench: 1` |
| 写请求 400 | 字段校验失败 | 看 `code` / `error`；对照 [API.md](API.md) |
| 发布 409 | 同产物同渠道已有发布 | 先 `unpublish` 再发，或换渠道 |
| MCP 工具不出现 | 命令/路径错误、连接失败 | 用 `--selftest` 手动跑；检查绝对路径与 `env` |
| MCP 写入但面板看不到 | 两端 `AIWB_DATA_DIR` 不一致 | 统一成同一个绝对路径并重启两端 |
| 数据被 seed 覆盖 | 目录被清空 | 从 `data.json.bak` 恢复；保留真实数据目录 |
| 适配器不出现 | 目录未配、文件名不对、id 重复 | 检查 `AIWB_ADAPTER_DIR`、`*.adapter.mjs`、id 唯一 |
| 发布后 `externalUrl` 打不开 | 这是 mock 地址 | 正常；`mock.local` 不存在 |
| 收入合计为 0 | 适配器未返回 `revenue` 或产品 free | 用支持 `revenue_sync` 的渠道或手工记账 |
| 页面中文乱码 | 文件编码非 UTF-8 | 统一 UTF-8（无 BOM 亦可） |

### 7.1 收集诊断信息

```powershell
# 1. 健康检查
Invoke-RestMethod http://127.0.0.1:60459/ai-product-workbench/api/health

# 2. 数据目录内容
Get-ChildItem $env:AIWB_DATA_DIR

# 3. MCP 自检
node bin\ai-product-workbench-mcp.mjs --selftest
node bin\ai-product-workbench-mcp.mjs --check

# 4. 语法检查
node --check bin\ai-product-workbench-mcp.mjs
```

> 分享诊断信息前先脱敏：不要把 `data.json` 里的真实收入、渠道配置、环境变量值原样贴到公开渠道。
