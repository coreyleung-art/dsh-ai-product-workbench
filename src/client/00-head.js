window.__ModuleLoader__.load({
  id: 'dsh-ai-product-workbench',
  factory(require) {
    const React = require('react');
    const h = React.createElement;
    const { useState, useEffect, useMemo, useRef, useCallback } = React;
    const NS = 'ai-product-workbench';
    const API = '/ai-product-workbench/api';
    const WRITE_HEADER = 'x-ai-product-workbench';

    const PARTS = {};

    // ---------------------------------------------------------------------
    // 枚举中文展示名（服务端也带 labels；这里作为离线兜底）
    // ---------------------------------------------------------------------
    const AW_PRODUCT_TYPES = {
      ai_app: 'AI 应用',
      skill: '技能',
      mcp_server: 'MCP 服务',
      prompt_pack: '提示词包',
      template: '模板',
      dataset: '数据集',
      other: '其他',
    };

    const AW_PRICING_MODELS = {
      one_time: '一次性买断',
      subscription: '订阅制',
      usage: '按量计费',
      freemium: '免费增值',
      free: '免费',
    };

    const AW_PRODUCT_STATUSES = {
      draft: '草稿',
      ready: '就绪',
      listed: '已上架',
      paused: '已暂停',
      archived: '已归档',
    };

    const AW_RELEASE_STATUSES = {
      queued: '排队中',
      published: '已发布',
      pending_review: '待审核',
      failed: '发布失败',
      unlisted: '已下架',
    };

    const AW_CANDIDATE_STATUSES = {
      new: '新线索',
      researching: '调研中',
      accepted: '已采纳',
      rejected: '已忽略',
    };

    const AW_CHANNEL_KINDS = {
      marketplace: '市场平台',
      community: '社区',
      direct: '直销',
      subscription: '订阅平台',
      api: 'API 渠道',
    };

    const AW_SCORE_MAX = 5;

    // ---------------------------------------------------------------------
    // 基础工具
    // ---------------------------------------------------------------------
    function awClsx() {
      const out = [];
      for (let index = 0; index < arguments.length; index += 1) {
        const value = arguments[index];
        if (value === null || value === undefined || value === false || value === '') continue;
        out.push(String(value));
      }
      return out.join(' ');
    }

    function awLabel(map, key, fallback) {
      if (key === null || key === undefined) return fallback === undefined ? '—' : fallback;
      if (map[key] !== undefined) return map[key];
      return fallback === undefined ? String(key) : fallback;
    }

    function awMoney(value, currency) {
      const number = Number(value);
      if (!Number.isFinite(number)) return '—';
      const code = currency === 'USD' ? 'USD' : 'CNY';
      const symbol = code === 'USD' ? '$' : '¥';
      const fractionDigits = Number.isInteger(number) ? 0 : 2;
      return symbol + number.toLocaleString('zh-CN', {
        minimumFractionDigits: fractionDigits,
        maximumFractionDigits: fractionDigits,
      });
    }

    function awNumber(value) {
      const number = Number(value);
      if (!Number.isFinite(number)) return '—';
      return number.toLocaleString('zh-CN');
    }

    function awPct(share) {
      const number = Number(share);
      if (!Number.isFinite(number)) return '0%';
      return String(Math.round(number * 100)) + '%';
    }

    function awDateTime(value) {
      if (value === null || value === undefined || value === '') return '—';
      const date = new Date(value);
      if (Number.isNaN(date.getTime())) return '—';
      const pad = (part) => String(part).padStart(2, '0');
      return date.getFullYear() + '-' + pad(date.getMonth() + 1) + '-' + pad(date.getDate()) +
        ' ' + pad(date.getHours()) + ':' + pad(date.getMinutes());
    }

    function awDateShort(value) {
      if (value === null || value === undefined || value === '') return '—';
      const date = new Date(value);
      if (Number.isNaN(date.getTime())) return '—';
      const pad = (part) => String(part).padStart(2, '0');
      return pad(date.getMonth() + 1) + '-' + pad(date.getDate());
    }

    function awCycleLabel(interval) {
      if (interval === 'year') return '每年';
      if (interval === 'month') return '每月';
      return '';
    }

    function awPricingText(pricing) {
      if (pricing === null || pricing === undefined) return '未定价';
      const model = pricing.model || 'one_time';
      const label = awLabel(AW_PRICING_MODELS, model);
      if (model === 'free') return label;
      const amount = Number(pricing.amount);
      const money = awMoney(amount, pricing.currency);
      if (model === 'subscription') {
        return label + ' · ' + money + '/' + (pricing.interval === 'year' ? '年' : '月');
      }
      if (model === 'usage') return label + ' · ' + money + '/次';
      if (model === 'freemium') return label + ' · 付费 ' + money;
      return label + ' · ' + money;
    }

    function awCurrencyOf(state) {
      if (state !== null && state !== undefined) {
        if (state.meta !== null && typeof state.meta === 'object') {
          if (typeof state.meta.currency === 'string') return state.meta.currency;
          if (state.meta.settings !== null && typeof state.meta.settings === 'object' && typeof state.meta.settings.currency === 'string') {
            return state.meta.settings.currency;
          }
        }
        if (state.settings !== null && typeof state.settings === 'object' && typeof state.settings.currency === 'string') {
          return state.settings.currency;
        }
      }
      return 'CNY';
    }

    function awStatusTone(domain, status) {
      if (domain === 'product') {
        if (status === 'listed') return 'ok';
        if (status === 'ready') return 'info';
        if (status === 'paused') return 'warn';
        return 'idle';
      }
      if (domain === 'release') {
        if (status === 'published') return 'ok';
        if (status === 'pending_review') return 'warn';
        if (status === 'failed') return 'err';
        if (status === 'queued') return 'info';
        return 'idle';
      }
      if (domain === 'candidate') {
        if (status === 'accepted') return 'ok';
        if (status === 'new') return 'info';
        if (status === 'researching') return 'warn';
        return 'idle';
      }
      return 'idle';
    }

    function awErrorText(error) {
      if (error === null || error === undefined) return '未知错误';
      if (typeof error === 'string') return error;
      if (typeof error.message === 'string' && error.message !== '') return error.message;
      return String(error);
    }

    function awTrim(value) {
      return typeof value === 'string' ? value.trim() : '';
    }

    function awToNumber(value, fallback) {
      const number = Number(value);
      return Number.isFinite(number) ? number : fallback;
    }

    // ---------------------------------------------------------------------
    // HTTP（同一来源，写操作带 CSRF 保护头）
    // ---------------------------------------------------------------------
    async function awApi(path, options) {
      const init = Object.assign({ method: 'GET', headers: {} }, options || {});
      if (init.method !== 'GET') {
        const headers = {};
        headers[WRITE_HEADER] = '1';
        headers['content-type'] = 'application/json';
        init.headers = Object.assign({}, init.headers, headers);
      }
      if (init.body !== undefined && init.body !== null && typeof init.body !== 'string') {
        init.body = JSON.stringify(init.body);
      }
      const response = await fetch(API + path, init);
      let payload = null;
      try {
        payload = await response.json();
      } catch (_error) {
        payload = null;
      }
      if (!response.ok || (payload !== null && payload.ok === false)) {
        const message = payload !== null && payload.error ? String(payload.error) : 'HTTP ' + String(response.status);
        const error = new Error(message);
        error.code = payload !== null && payload.code ? String(payload.code) : (response.status === 403 ? 'WRITE_PROTECTED' : 'HTTP_' + String(response.status));
        error.status = response.status;
        throw error;
      }
      return payload === null ? {} : payload;
    }
