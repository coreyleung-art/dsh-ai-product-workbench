/**
 * 持久化层：data.json 原子读写 + .bak 备份 + 串行 mutate。
 *
 * 同一个 dataDir 在进程内共享一个 Store 单例；测试可注入 createInMemoryStore。
 */

import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { ApiError, emptyDocument, normalizeDocument } from './model.js';
import { createSeedDocument } from './seed.js';

const STORE_CACHE = new Map();

/**
 * 解析数据目录优先级：
 * AIWB_DATA_DIR > config.dataDir > <profile>/ai-product-workbench > ~/.dsh/ai-product-workbench。
 * @param {object|string|null} ctx DSH 上下文（字符串会被当作 profile 目录）
 * @param {{dataDir?: string, profileDir?: string}} [config]
 * @returns {string} 绝对路径
 */
export function resolveDataDir(ctx, config = {}) {
  const envDir = typeof process.env.AIWB_DATA_DIR === 'string' ? process.env.AIWB_DATA_DIR.trim() : '';
  if (envDir) return path.resolve(envDir);

  const cfg = config && typeof config === 'object' ? config : {};
  if (typeof cfg.dataDir === 'string' && cfg.dataDir.trim()) {
    return path.resolve(cfg.dataDir.trim());
  }

  const profileDir = resolveProfileDir(ctx) || (typeof cfg.profileDir === 'string' ? cfg.profileDir : '');
  if (typeof profileDir === 'string' && profileDir.trim()) {
    return path.join(path.resolve(profileDir.trim()), 'ai-product-workbench');
  }
  return path.join(os.homedir(), '.dsh', 'ai-product-workbench');
}

function resolveProfileDir(ctx) {
  if (typeof ctx === 'string') return ctx;
  if (!ctx || typeof ctx !== 'object') return null;
  try {
    const profile = typeof ctx.get === 'function' ? ctx.get('profileContext') : undefined;
    if (profile && typeof profile.dir === 'string' && profile.dir.trim() !== '') return profile.dir;
  } catch (_error) {
    // The profile service is optional; fall through to other candidates.
  }
  const fromEnv = typeof process.env.DSH_PROFILE_DIR === 'string' ? process.env.DSH_PROFILE_DIR.trim() : '';
  if (fromEnv !== '') return fromEnv;
  const candidates = [
    ctx.profileDir,
    typeof ctx.profile === 'string' ? ctx.profile : ctx.profile?.dir,
    ctx.profile?.path,
    ctx.profilePath,
    ctx.config?.profileDir,
    ctx.baseDir,
    ctx.dir,
  ];
  for (const candidate of candidates) {
    if (typeof candidate === 'string' && candidate.trim()) return candidate;
  }
  return null;
}

function clone(value) {
  if (value === undefined) return undefined;
  if (typeof structuredClone === 'function') return structuredClone(value);
  return JSON.parse(JSON.stringify(value));
}

function isMissingFile(error) {
  return error && (error.code === 'ENOENT' || error.code === 'ENOTDIR');
}

/**
 * 文件存储。
 */
export class Store {
  /**
   * @param {string} dataDir 数据目录
   */
  constructor(dataDir) {
    if (typeof dataDir !== 'string' || !dataDir.trim()) throw new TypeError('Store: dataDir 必填');
    this.dataDir = path.resolve(dataDir);
    this.file = path.join(this.dataDir, 'data.json');
    this.backupFile = path.join(this.dataDir, 'data.json.bak');
    this._cache = null;
    this._queue = Promise.resolve();
  }

  /**
   * 读取当前 document 的深拷贝。首次读取且文件不存在时自动 seed 并写盘。
   * 注意：不要在 mutate 回调内调用 read（会等待自身队列）。
   * @returns {Promise<object>}
   */
  async read() {
    return this._enqueue(async () => clone(await this._load()));
  }

  /**
   * 覆盖写入 document（自动规范化并刷新 updatedAt）。
   * @param {object} document
   * @returns {Promise<object>} 写入后的 document 深拷贝
   */
  async write(document) {
    return this._enqueue(async () => {
      const normalized = normalizeDocument(document);
      normalized.updatedAt = new Date().toISOString();
      await this._persist(normalized);
      this._cache = normalized;
      return clone(normalized);
    });
  }

  /**
   * 串行 read-modify-write。fn 的返回值会被深拷贝后返回；fn 抛错时不写盘。
   * @template T
   * @param {(draft: object) => T|Promise<T>} fn
   * @returns {Promise<T>}
   */
  async mutate(fn) {
    if (typeof fn !== 'function') throw new TypeError('Store.mutate: fn 必须是函数');
    return this._enqueue(async () => {
      const current = await this._load();
      const draft = clone(current);
      const result = await fn(draft);
      const normalized = normalizeDocument(draft);
      normalized.updatedAt = new Date().toISOString();
      await this._persist(normalized);
      this._cache = normalized;
      return clone(result);
    });
  }

  _enqueue(task) {
    const run = this._queue.then(task, task);
    this._queue = run.then(
      () => undefined,
      () => undefined,
    );
    return run;
  }

  async _load() {
    if (this._cache) return this._cache;
    await fs.mkdir(this.dataDir, { recursive: true });

    let text;
    try {
      text = await fs.readFile(this.file, 'utf8');
    } catch (error) {
      if (!isMissingFile(error)) {
        throw new ApiError('INTERNAL', `读取数据文件失败：${error.message}`);
      }
      const normalized = normalizeDocument(createSeedDocument());
      await this._persist(normalized, { backup: false });
      this._cache = normalized;
      return normalized;
    }

    try {
      const parsed = JSON.parse(text);
      const normalized = normalizeDocument(parsed);
      this._cache = normalized;
      return normalized;
    } catch (error) {
      const recovered = await this._tryRecoverBackup(error);
      if (recovered) {
        this._cache = recovered;
        return recovered;
      }
      throw new ApiError('INTERNAL', `数据文件损坏且无法恢复：${error.message}`);
    }
  }

  async _tryRecoverBackup(originalError) {
    let backupText;
    try {
      backupText = await fs.readFile(this.backupFile, 'utf8');
    } catch {
      return null;
    }
    try {
      const normalized = normalizeDocument(JSON.parse(backupText));
      await this._persist(normalized, { backup: false });
      return normalized;
    } catch {
      return null;
    }
  }

  async _persist(document, options = {}) {
    const { backup = true } = options;
    await fs.mkdir(this.dataDir, { recursive: true });
    const text = `${JSON.stringify(document, null, 2)}\n`;

    if (backup) {
      try {
        await fs.copyFile(this.file, this.backupFile);
      } catch (error) {
        if (!isMissingFile(error)) {
          throw new ApiError('INTERNAL', `备份数据文件失败：${error.message}`);
        }
      }
    }

    const tmpFile = path.join(
      this.dataDir,
      `.${path.basename(this.file)}.${process.pid}.${Date.now()}.${Math.random()
        .toString(36)
        .slice(2)}.tmp`,
    );
    let renamed = false;
    try {
      const handle = await fs.open(tmpFile, 'w');
      try {
        await handle.writeFile(text, 'utf8');
        await handle.sync();
      } finally {
        await handle.close();
      }
      await replaceFile(tmpFile, this.file);
      renamed = true;
    } catch (error) {
      if (error instanceof ApiError) throw error;
      throw new ApiError('INTERNAL', `写入数据文件失败：${error.message}`);
    } finally {
      if (!renamed) await fs.rm(tmpFile, { force: true }).catch(() => {});
    }
  }
}

async function replaceFile(tmpFile, target) {
  try {
    await fs.rename(tmpFile, target);
  } catch (error) {
    // Windows 上目标已存在时 rename 可能返回 EEXIST/EPERM，退化为先删后改名。
    if (error.code === 'EEXIST' || error.code === 'EPERM' || error.code === 'EACCES') {
      await fs.rm(target, { force: true });
      await fs.rename(tmpFile, target);
    } else {
      throw error;
    }
  }
}

/**
 * 按 dataDir 复用 Store 单例（Host / MCP 同进程共享时避免缓存不一致）。
 * @param {object|string|null} ctx
 * @param {{dataDir?: string}} [config]
 * @returns {Store}
 */
export function getStore(ctx, config = {}) {
  const dataDir = resolveDataDir(ctx, config);
  let store = STORE_CACHE.get(dataDir);
  if (!store) {
    store = new Store(dataDir);
    STORE_CACHE.set(dataDir, store);
  }
  return store;
}

/** 清空单例缓存（测试/热重载用）。 */
export function clearStoreCache() {
  STORE_CACHE.clear();
}

/**
 * 内存存储（测试用，不落盘）。
 * @param {object} [document] 省略时使用演示种子
 * @returns {{dataDir: null, file: null, read: Function, write: Function, mutate: Function}}
 */
export function createInMemoryStore(document) {
  let current = normalizeDocument(document === undefined ? createSeedDocument() : document);
  let queue = Promise.resolve();

  const enqueue = (task) => {
    const run = queue.then(task, task);
    queue = run.then(
      () => undefined,
      () => undefined,
    );
    return run;
  };

  return {
    dataDir: null,
    file: null,
    async read() {
      return enqueue(async () => clone(current));
    },
    async write(next) {
      return enqueue(async () => {
        const normalized = normalizeDocument(next);
        normalized.updatedAt = new Date().toISOString();
        current = normalized;
        return clone(current);
      });
    },
    async mutate(fn) {
      if (typeof fn !== 'function') throw new TypeError('store.mutate: fn 必须是函数');
      return enqueue(async () => {
        const draft = clone(current);
        const result = await fn(draft);
        const normalized = normalizeDocument(draft);
        normalized.updatedAt = new Date().toISOString();
        current = normalized;
        return clone(result);
      });
    },
  };
}

/** 供其他模块构造空文档（避免重复 import model）。 */
export { emptyDocument };
