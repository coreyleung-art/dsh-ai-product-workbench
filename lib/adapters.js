/**
 * 适配器加载与渠道视图。
 *
 * 扫描内置目录 lib/adapters 与外部目录（options.adapterDir / AIWB_ADAPTER_DIR），
 * 按文件名排序；适配器之间不共享状态，也不得 import service.js / store.js。
 */

import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import {
  CHANNEL_KINDS,
  PRICING_MODELS,
  isValidAdapterId,
  roundMoney,
} from './model.js';

/** 内置适配器目录。 */
export const BUILTIN_ADAPTER_DIR = path.join(
  path.dirname(fileURLToPath(import.meta.url)),
  'adapters',
);

const ADAPTER_FILE_RE = /\.adapter\.mjs$/i;

function isMissing(error) {
  return error && (error.code === 'ENOENT' || error.code === 'ENOTDIR');
}

/**
 * 加载全部适配器。
 * @param {{adapterDir?: string, env?: NodeJS.ProcessEnv}} [options]
 * @returns {Promise<Map<string, object>>} id → adapter
 */
export async function loadAdapters(options = {}) {
  const env = options.env || process.env;
  const configuredDir =
    options.adapterDir !== undefined ? options.adapterDir : env.AIWB_ADAPTER_DIR;
  const dirs = [{ dir: BUILTIN_ADAPTER_DIR, builtin: true, required: true }];
  if (typeof configuredDir === 'string' && configuredDir.trim()) {
    dirs.push({ dir: path.resolve(configuredDir.trim()), builtin: false, required: false });
  }

  const adapters = new Map();
  for (const entry of dirs) {
    let fileNames;
    try {
      const entries = await fs.readdir(entry.dir, { withFileTypes: true });
      fileNames = entries
        .filter((item) => item.isFile() && ADAPTER_FILE_RE.test(item.name))
        .map((item) => item.name)
        .sort();
    } catch (error) {
      if (isMissing(error) && !entry.required) continue;
      throw new Error(
        `读取适配器目录失败（${entry.dir}）：${error instanceof Error ? error.message : String(error)}`,
      );
    }

    for (const fileName of fileNames) {
      const file = path.join(entry.dir, fileName);
      let mtime = 0;
      try {
        mtime = (await fs.stat(file)).mtimeMs;
      } catch {
        mtime = 0;
      }
      const moduleUrl = `${pathToFileURL(file).href}?mtime=${Math.round(mtime)}`;
      let loaded;
      try {
        loaded = await import(moduleUrl);
      } catch (error) {
        throw new Error(
          `加载适配器失败（${fileName}）：${error instanceof Error ? error.message : String(error)}`,
        );
      }
      const adapter = normalizeAdapter(loaded.default, {
        builtin: entry.builtin,
        file,
      });
      if (adapters.has(adapter.id)) {
        throw new Error(`适配器 id 重复：${adapter.id}（${file}）`);
      }
      adapters.set(adapter.id, adapter);
    }
  }

  return adapters;
}

function normalizeAdapter(raw, { builtin, file }) {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
    throw new Error(`适配器必须默认导出对象（${file}）`);
  }
  if (!isValidAdapterId(raw.id)) {
    throw new Error(
      `适配器 id 非法：${String(raw.id)}（需匹配 ^[a-z][a-z0-9-]{1,31}$，文件 ${file}）`,
    );
  }
  if (typeof raw.name !== 'string' || !raw.name.trim()) {
    throw new Error(`适配器 ${raw.id} 缺少 name`);
  }
  if (!CHANNEL_KINDS.includes(raw.kind)) {
    throw new Error(`适配器 ${raw.id} 的 kind 必须是 ${CHANNEL_KINDS.join('/')} 之一`);
  }
  if (!Array.isArray(raw.monetization)) {
    throw new Error(`适配器 ${raw.id} 的 monetization 必须是数组`);
  }
  for (const model of raw.monetization) {
    if (!PRICING_MODELS.includes(model)) {
      throw new Error(`适配器 ${raw.id} 的 monetization 含非法值：${String(model)}`);
    }
  }
  if (!Array.isArray(raw.capabilities) || !raw.capabilities.includes('publish')) {
    throw new Error(`适配器 ${raw.id} 的 capabilities 必须包含 publish`);
  }
  if (typeof raw.publish !== 'function') {
    throw new Error(`适配器 ${raw.id} 缺少 publish() 方法`);
  }
  if (raw.syncRevenue !== undefined && typeof raw.syncRevenue !== 'function') {
    throw new Error(`适配器 ${raw.id} 的 syncRevenue 必须是函数`);
  }

  return {
    ...raw,
    id: raw.id,
    name: raw.name.trim(),
    description: typeof raw.description === 'string' ? raw.description : '',
    kind: raw.kind,
    builtin: Boolean(builtin),
    mock: raw.mock === undefined ? true : raw.mock !== false,
    monetization: [...raw.monetization],
    capabilities: raw.capabilities.filter((item) => typeof item === 'string'),
    file,
  };
}

/**
 * 组装对外 Channel 视图（渠道不存表，只应用 data.channels 的覆盖配置）。
 * @param {Map<string, object>|object[]} adapters
 * @param {object[]} [overrides] data.channels
 * @param {object[]} [releases]
 * @param {object[]} [revenue]
 * @returns {object[]}
 */
export function channelViews(adapters, overrides = [], releases = [], revenue = []) {
  const list = adapters instanceof Map ? [...adapters.values()] : Array.isArray(adapters) ? adapters : [];
  const overrideList = Array.isArray(overrides) ? overrides : [];
  const releaseList = Array.isArray(releases) ? releases : [];
  const revenueList = Array.isArray(revenue) ? revenue : [];

  return list.map((adapter) => {
    const override = overrideList.find((item) => item && item.id === adapter.id);
    const channelReleases = releaseList.filter((item) => item && item.channelId === adapter.id);
    const published = channelReleases.filter((item) => item.status === 'published');
    const channelRevenue = revenueList
      .filter((item) => item && item.channelId === adapter.id)
      .reduce((sum, item) => sum + (typeof item.amount === 'number' ? item.amount : 0), 0);
    let lastPublishedAt = null;
    let lastPublishedMs = -Infinity;
    for (const item of published) {
      const at = item.publishedAt || item.updatedAt || item.createdAt;
      if (!at) continue;
      const ms = new Date(at).getTime();
      if (Number.isFinite(ms) && ms > lastPublishedMs) {
        lastPublishedMs = ms;
        lastPublishedAt = at;
      }
    }

    return {
      id: adapter.id,
      name: adapter.name,
      description: adapter.description,
      kind: adapter.kind,
      monetization: [...adapter.monetization],
      capabilities: [...adapter.capabilities],
      builtin: Boolean(adapter.builtin),
      mock: Boolean(adapter.mock),
      enabled: override ? override.enabled !== false : true,
      config: override && override.config && typeof override.config === 'object' ? override.config : {},
      configSchema: adapter.configSchema || null,
      releaseCount: channelReleases.length,
      publishedCount: published.length,
      revenue: roundMoney(channelRevenue),
      lastPublishedAt,
    };
  });
}

/**
 * 按 id 查找适配器。
 * @param {Map<string, object>|object[]} adapters
 * @param {string} id
 * @returns {object|null}
 */
export function findAdapter(adapters, id) {
  if (!id) return null;
  if (adapters instanceof Map) return adapters.get(id) || null;
  if (Array.isArray(adapters)) return adapters.find((item) => item && item.id === id) || null;
  return null;
}
