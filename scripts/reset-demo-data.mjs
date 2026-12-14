#!/usr/bin/env node
/**
 * 清空工作台的示例数据，进入“真实记账”模式。
 *
 * 用法：
 *   $env:AIWB_DATA_DIR = 'C:\Users\YOUR_USERNAME\.dsh\profiles\desktop\ai-product-workbench'
 *   node scripts/reset-demo-data.mjs --yes
 *
 * 行为：
 * - 先把 data.json 备份为 data.json.bak-<timestamp>
 * - 写入空文档，settings.demo=false
 * - 渠道仍由适配器自动发现；不会删除代码或配置
 */
import { copyFileSync, existsSync, mkdirSync } from 'node:fs'
import path from 'node:path'
import { emptyDocument } from '../lib/model.js'
import { Store, resolveDataDir } from '../lib/store.js'

const yes = process.argv.includes('--yes')
const dataDir = resolveDataDir(null)
const store = new Store(dataDir)
const file = path.join(dataDir, 'data.json')

if (!yes) {
  console.error('拒绝执行：这是破坏性操作。确认要清空示例数据，请加 --yes。')
  console.error('数据目录：' + dataDir)
  process.exit(1)
}

mkdirSync(dataDir, { recursive: true })
if (existsSync(file)) {
  const backup = file + '.bak-' + new Date().toISOString().replace(/[:.]/g, '-')
  copyFileSync(file, backup)
  console.log('已备份：' + backup)
}

const document = emptyDocument()
document.settings.demo = false
document.settings.seedVersion = 0
await store.write(document)
console.log(JSON.stringify({ ok: true, dataDir, demo: false, file }, null, 2))
