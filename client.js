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

    // ---------------------------------------------------------------------
    // 样式：只使用宿主主题令牌，附低风险兜底值。墨色 + 琥珀市场气质。
    // ---------------------------------------------------------------------
    const AW_STYLE = [
      '.aw-root{--aw-accent:#b4761a;--aw-accent-strong:#8a5a12;--aw-accent-soft:rgba(180,118,26,.13);--aw-ok:#2f7a50;--aw-warn:#a86a12;--aw-err:var(--dsw-alias-state-error-primary,#b23a3a);display:flex;flex-direction:column;height:100%;min-height:0;background:var(--dsw-alias-bg-base,#fbfaf7);color:var(--dsw-alias-label-primary,#1c2326);font-size:13px;line-height:1.55}',
      '.aw-root *{box-sizing:border-box}',
      '.aw-root button:focus-visible,.aw-root [href]:focus-visible,.aw-root input:focus-visible,.aw-root select:focus-visible,.aw-root textarea:focus-visible,.aw-root [tabindex]:focus-visible{outline:2px solid var(--aw-accent);outline-offset:2px}',
      '.aw-header{display:flex;align-items:flex-start;justify-content:space-between;gap:14px;padding:15px 20px 9px;flex:none}',
      '.aw-title-row{display:flex;align-items:center;gap:8px;min-width:0}',
      '.aw-title{font-size:16px;font-weight:650;letter-spacing:.2px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}',
      '.aw-title svg{color:var(--aw-accent)}',
      '.aw-sub{margin-top:3px;font-size:12px;color:var(--dsw-alias-label-secondary,#6b7175)}',
      '.aw-header-actions{display:flex;align-items:center;gap:7px;flex:none;flex-wrap:wrap;justify-content:flex-end}',
      '.aw-tabs{display:flex;align-items:center;gap:1px;padding:0 16px;border-bottom:.5px solid var(--dsw-alias-border-l1,rgba(28,35,38,.12));flex:none;overflow-x:auto;scrollbar-width:thin}',
      '.aw-tab{appearance:none;border:0;background:transparent;color:var(--dsw-alias-label-secondary,#6b7175);font-family:inherit;font-size:13px;padding:9px 11px;cursor:pointer;border-bottom:2px solid transparent;white-space:nowrap;display:inline-flex;align-items:center;gap:6px;margin-bottom:-.5px}',
      '.aw-tab:hover{color:var(--dsw-alias-label-primary,#1c2326)}',
      '.aw-tab[aria-selected="true"]{color:var(--dsw-alias-label-primary,#1c2326);font-weight:600;border-bottom-color:var(--aw-accent)}',
      '.aw-tab-count{font-size:12px;color:var(--dsw-alias-label-secondary,#6b7175);background:var(--dsw-alias-bg-layer-2,#f4f1ea);border-radius:999px;padding:0 5px;min-width:16px;text-align:center;font-variant-numeric:tabular-nums}',
      '.aw-body{flex:1;min-height:0;overflow:auto;padding:16px 20px 34px}',
      '.aw-content{max-width:1180px;margin:0 auto;min-width:0}',
      '.aw-toolbar{display:flex;align-items:center;gap:8px;flex-wrap:wrap;margin-bottom:14px}',
      '.aw-toolbar-spacer{flex:1}',
      '.aw-search{position:relative;display:inline-flex;align-items:center;min-width:180px;flex:1 1 200px;max-width:320px}',
      '.aw-search svg{position:absolute;left:9px;color:var(--dsw-alias-label-secondary,#6b7175);pointer-events:none}',
      '.aw-search .aw-input{padding-left:30px;width:100%}',
      '.aw-input,.aw-select,.aw-textarea{font-family:inherit;font-size:12.5px;color:var(--dsw-alias-label-primary,#1c2326);background:var(--dsw-alias-bg-base,#fbfaf7);border:.5px solid var(--dsw-alias-border-l2,rgba(28,35,38,.22));border-radius:7px;padding:7px 9px;min-width:0;width:100%}',
      '.aw-select{padding-right:26px;cursor:pointer}',
      '.aw-textarea{min-height:74px;resize:vertical;line-height:1.55}',
      '.aw-input.is-invalid,.aw-select.is-invalid,.aw-textarea.is-invalid{border-color:var(--aw-err)}',
      '.aw-input:focus,.aw-select:focus,.aw-textarea:focus{border-color:var(--aw-accent);outline:none;box-shadow:0 0 0 2px var(--aw-accent-soft)}',
      '.aw-btn{appearance:none;font-family:inherit;font-size:12.5px;line-height:1;display:inline-flex;align-items:center;justify-content:center;gap:5px;height:28px;padding:0 11px;border-radius:7px;border:.5px solid var(--dsw-alias-border-l2,rgba(28,35,38,.22));background:var(--dsw-alias-bg-layer-1,#fff);color:var(--dsw-alias-label-primary,#1c2326);cursor:pointer;white-space:nowrap;transition:background .12s,border-color .12s,color .12s}',
      '.aw-btn:hover{background:var(--dsw-alias-bg-layer-2,#f4f1ea)}',
      '.aw-btn:active{transform:translateY(.5px)}',
      '.aw-btn:disabled{opacity:.46;cursor:not-allowed}',
      '.aw-btn-sm{height:24px;padding:0 9px;font-size:12px;border-radius:6px}',
      '.aw-btn-primary{background:var(--aw-accent);border-color:var(--aw-accent);color:#fff;font-weight:550}',
      '.aw-btn-primary:hover{background:var(--aw-accent-strong);border-color:var(--aw-accent-strong)}',
      '.aw-btn-danger{color:var(--aw-err);border-color:color-mix(in srgb,var(--aw-err) 42%,transparent);background:transparent}',
      '.aw-btn-danger:hover{background:color-mix(in srgb,var(--aw-err) 9%,transparent)}',
      '.aw-btn-link{border-color:transparent;background:transparent;color:var(--dsw-alias-label-secondary,#6b7175);padding:0 6px}',
      '.aw-btn-link:hover{background:var(--dsw-alias-bg-layer-2,#f4f1ea);color:var(--dsw-alias-label-primary,#1c2326)}',
      '.aw-close{appearance:none;border:0;background:transparent;color:var(--dsw-alias-label-secondary,#6b7175);width:26px;height:26px;border-radius:6px;display:inline-flex;align-items:center;justify-content:center;cursor:pointer;flex:none}',
      '.aw-close:hover{background:var(--dsw-alias-bg-layer-2,#f4f1ea);color:var(--dsw-alias-label-primary,#1c2326)}',
      '.aw-chip{display:inline-flex;align-items:center;gap:4px;padding:1px 7px;border-radius:999px;font-size:12px;line-height:1.6;background:var(--dsw-alias-bg-layer-2,#f4f1ea);color:var(--dsw-alias-label-secondary,#6b7175);border:.5px solid transparent;white-space:nowrap;max-width:100%;overflow:hidden;text-overflow:ellipsis}',
      '.aw-chip-ok{background:color-mix(in srgb,var(--dsw-alias-state-success-primary,#2f7a50) 13%,transparent);color:var(--dsw-alias-state-success-primary,#2f7a50);border-color:color-mix(in srgb,var(--dsw-alias-state-success-primary,#2f7a50) 26%,transparent)}',
      '.aw-chip-info{background:color-mix(in srgb,var(--aw-accent) 12%,transparent);color:var(--aw-accent-strong);border-color:color-mix(in srgb,var(--aw-accent) 26%,transparent)}',
      '.aw-chip-warn{background:color-mix(in srgb,var(--dsw-alias-state-warn-primary,#a86a12) 14%,transparent);color:var(--dsw-alias-state-warn-primary,#a86a12);border-color:color-mix(in srgb,var(--dsw-alias-state-warn-primary,#a86a12) 30%,transparent)}',
      '.aw-chip-err{background:color-mix(in srgb,var(--aw-err) 12%,transparent);color:var(--aw-err);border-color:color-mix(in srgb,var(--aw-err) 30%,transparent)}',
      '.aw-chip-idle{background:var(--dsw-alias-bg-layer-2,#f4f1ea);color:var(--dsw-alias-label-secondary,#6b7175);border-color:var(--dsw-alias-border-l1,rgba(28,35,38,.12))}',
      '.aw-kpi-grid{display:grid;grid-template-columns:repeat(auto-fit,minmax(150px,1fr));gap:10px;margin-bottom:16px}',
      '.aw-kpi{background:var(--dsw-alias-bg-layer-1,#fff);border:.5px solid var(--dsw-alias-border-l1,rgba(28,35,38,.12));border-radius:10px;padding:11px 13px;min-width:0}',
      '.aw-kpi-label{font-size:12px;color:var(--dsw-alias-label-secondary,#6b7175);white-space:nowrap;overflow:hidden;text-overflow:ellipsis}',
      '.aw-kpi-value{margin-top:3px;font-size:20px;font-weight:650;letter-spacing:.2px;font-variant-numeric:tabular-nums;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}',
      '.aw-kpi-hint{margin-top:2px;font-size:12px;color:var(--dsw-alias-label-secondary,#6b7175);white-space:nowrap;overflow:hidden;text-overflow:ellipsis}',
      '.aw-kpi.tone-ok .aw-kpi-value{color:var(--dsw-alias-state-success-primary,#2f7a50)}',
      '.aw-kpi.tone-warn .aw-kpi-value{color:var(--dsw-alias-state-warn-primary,#a86a12)}',
      '.aw-kpi.tone-err .aw-kpi-value{color:var(--aw-err)}',
      '.aw-kpi.tone-accent .aw-kpi-value{color:var(--aw-accent-strong)}',
      '.aw-card{background:var(--dsw-alias-bg-layer-1,#fff);border:.5px solid var(--dsw-alias-border-l1,rgba(28,35,38,.12));border-radius:10px;padding:12px 14px;min-width:0}',
      '.aw-card-head{display:flex;align-items:flex-start;justify-content:space-between;gap:8px;min-width:0}',
      '.aw-card-title{font-size:13.5px;font-weight:600;letter-spacing:.1px;min-width:0;overflow-wrap:anywhere}',
      '.aw-card-sub{margin-top:4px;font-size:12px;color:var(--dsw-alias-label-secondary,#6b7175);overflow-wrap:anywhere}',
      '.aw-meta-row{display:flex;align-items:center;gap:6px;flex-wrap:wrap;margin-top:7px}',
      '.aw-card-stats{display:flex;align-items:baseline;gap:14px;flex-wrap:wrap;margin-top:9px;font-size:12px;color:var(--dsw-alias-label-secondary,#6b7175)}',
      '.aw-card-stats strong{font-size:14px;color:var(--dsw-alias-label-primary,#1c2326);font-weight:650;font-variant-numeric:tabular-nums}',
      '.aw-card-actions{display:flex;align-items:center;gap:6px;flex-wrap:wrap;margin-top:10px}',
      '.aw-product-grid{display:grid;grid-template-columns:repeat(auto-fill,minmax(272px,1fr));gap:12px}',
      '.aw-desc{font-size:12px;color:var(--dsw-alias-label-secondary,#6b7175);margin-top:8px;display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical;overflow:hidden;overflow-wrap:anywhere}',
      '.aw-tags{display:flex;align-items:center;gap:4px;flex-wrap:wrap;margin-top:8px}',
      '.aw-section{margin-bottom:20px}',
      '.aw-section-head{display:flex;align-items:center;justify-content:space-between;gap:8px;margin:0 0 8px;flex-wrap:wrap}',
      '.aw-section-title{font-size:12.5px;font-weight:600;letter-spacing:.2px;display:inline-flex;align-items:center;gap:6px}',
      '.aw-section-hint{font-size:12px;color:var(--dsw-alias-label-secondary,#6b7175)}',
      '.aw-grid-2{display:grid;grid-template-columns:repeat(auto-fit,minmax(290px,1fr));gap:12px}',
      '.aw-barrow{margin-bottom:9px;min-width:0}',
      '.aw-barrow:last-child{margin-bottom:0}',
      '.aw-barrow-head{display:flex;align-items:baseline;gap:8px;font-size:12px;min-width:0}',
      '.aw-barrow-label{flex:1;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;color:var(--dsw-alias-label-primary,#1c2326)}',
      '.aw-barrow-value{font-variant-numeric:tabular-nums;font-weight:600;color:var(--dsw-alias-label-primary,#1c2326);white-space:nowrap}',
      '.aw-barrow-share{font-variant-numeric:tabular-nums;color:var(--dsw-alias-label-secondary,#6b7175);white-space:nowrap;min-width:36px;text-align:right}',
      '.aw-barrow-track{height:6px;border-radius:999px;background:var(--dsw-alias-bg-layer-2,#f4f1ea);margin-top:4px;overflow:hidden}',
      '.aw-barrow-fill{height:100%;border-radius:999px;background:linear-gradient(90deg,var(--aw-accent),color-mix(in srgb,var(--aw-accent) 62%,#e8c98a));min-width:2px;transition:width .25s ease}',
      '.aw-table-wrap{border:.5px solid var(--dsw-alias-border-l1,rgba(28,35,38,.12));border-radius:10px;overflow:auto;background:var(--dsw-alias-bg-layer-1,#fff)}',
      '.aw-table{width:100%;border-collapse:collapse;font-size:12px;min-width:560px}',
      '.aw-table th{text-align:left;font-weight:550;font-size:12px;color:var(--dsw-alias-label-secondary,#6b7175);padding:8px 10px;border-bottom:.5px solid var(--dsw-alias-border-l1,rgba(28,35,38,.12));white-space:nowrap;background:var(--dsw-alias-bg-layer-2,#f4f1ea);position:sticky;top:0;z-index:1}',
      '.aw-table td{padding:8px 10px;border-bottom:.5px solid var(--dsw-alias-border-l1,rgba(28,35,38,.12));vertical-align:middle}',
      '.aw-table tbody tr:last-child td{border-bottom:0}',
      '.aw-table tbody tr:hover td{background:color-mix(in srgb,var(--dsw-alias-bg-layer-2,#f4f1ea) 55%,transparent)}',
      '.aw-table .num{text-align:right;font-variant-numeric:tabular-nums;white-space:nowrap}',
      '.aw-table .actions{text-align:right;white-space:nowrap}',
      '.aw-cell-main{font-weight:550;overflow-wrap:anywhere}',
      '.aw-cell-sub{margin-top:2px;font-size:12px;color:var(--dsw-alias-label-secondary,#6b7175);overflow-wrap:anywhere}',
      '.aw-actions-row{display:inline-flex;align-items:center;gap:2px;justify-content:flex-end}',
      '.aw-timeline{display:flex;align-items:flex-end;gap:3px;height:104px;padding:8px 10px 4px;border:.5px solid var(--dsw-alias-border-l1,rgba(28,35,38,.12));border-radius:10px;background:var(--dsw-alias-bg-layer-1,#fff);overflow:hidden}',
      '.aw-tl-col{flex:1 1 0;min-width:3px;height:100%;display:flex;align-items:flex-end}',
      '.aw-tl-bar{width:100%;border-radius:3px 3px 0 0;background:var(--aw-accent);opacity:.82;min-height:2px;transition:height .2s ease,opacity .12s ease}',
      '.aw-tl-bar:hover{opacity:1}',
      '.aw-tl-axis{display:flex;justify-content:space-between;margin-top:4px;font-size:12px;color:var(--dsw-alias-label-secondary,#6b7175);font-variant-numeric:tabular-nums}',
      '.aw-empty{display:flex;flex-direction:column;align-items:center;justify-content:center;gap:7px;color:var(--dsw-alias-label-secondary,#6b7175);font-size:12px;padding:38px 14px;text-align:center;border:.5px dashed var(--dsw-alias-border-l1,rgba(28,35,38,.12));border-radius:10px}',
      '.aw-empty-title{font-size:13px;font-weight:600;color:var(--dsw-alias-label-primary,#1c2326)}',
      '.aw-loading{display:flex;align-items:center;justify-content:center;gap:8px;padding:38px;color:var(--dsw-alias-label-secondary,#6b7175);font-size:12.5px}',
      '.aw-spinner{width:15px;height:15px;border:2px solid var(--dsw-alias-border-l2,rgba(28,35,38,.22));border-top-color:var(--aw-accent);border-radius:50%;animation:aw-spin .8s linear infinite;display:inline-block;flex:none}',
      '.aw-error-bar{display:flex;align-items:center;gap:8px;flex-wrap:wrap;margin:0 0 14px;padding:8px 11px;border-radius:8px;border:.5px solid color-mix(in srgb,var(--aw-err) 34%,transparent);background:color-mix(in srgb,var(--aw-err) 8%,transparent);color:var(--aw-err);font-size:12px}',
      '.aw-warn-bar{margin:0 0 14px;padding:9px 11px;border-radius:8px;border:.5px solid color-mix(in srgb,var(--dsw-alias-state-warn-primary,#a86a12) 32%,transparent);background:color-mix(in srgb,var(--dsw-alias-state-warn-primary,#a86a12) 9%,transparent);color:var(--dsw-alias-state-warn-primary,#a86a12);font-size:12px;line-height:1.55}',
      '.aw-field{display:flex;flex-direction:column;gap:4px;min-width:0}',
      '.aw-field-label{font-size:12px;color:var(--dsw-alias-label-secondary,#6b7175);display:flex;align-items:center;gap:3px}',
      '.aw-req{color:var(--aw-err);line-height:1}',
      '.aw-field-hint{font-size:12px;color:var(--dsw-alias-label-secondary,#6b7175)}',
      '.aw-field-error{font-size:12px;color:var(--aw-err)}',
      '.aw-check{display:inline-flex;align-items:center;gap:4px;font-size:12px;color:var(--dsw-alias-label-secondary,#6b7175);cursor:pointer;padding:2px 0}',
      '.aw-check input{accent-color:var(--aw-accent);width:13px;height:13px;margin:0}',
      '.aw-section-head .aw-select{width:auto;min-width:150px}',
      '.aw-form{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:12px}',
      '.aw-form .span-2{grid-column:1/-1}',
      '.aw-form-actions{grid-column:1/-1;display:flex;align-items:center;justify-content:flex-end;gap:8px;flex-wrap:wrap}',
      '.aw-form-note{grid-column:1/-1;font-size:12px;color:var(--dsw-alias-label-secondary,#6b7175)}',
      '.aw-assets{display:flex;flex-direction:column;gap:6px}',
      '.aw-asset-row{display:grid;grid-template-columns:92px 110px minmax(120px,1fr) 28px;gap:6px;align-items:center}',
      '.aw-asset-row .aw-select,.aw-asset-row .aw-input{font-size:12px;padding:6px 8px}',
      '.aw-drawer-overlay{position:fixed;inset:0;background:rgba(22,27,29,.38);z-index:78;display:flex;justify-content:flex-end}',
      '.aw-drawer{width:min(560px,96vw);height:100%;display:flex;flex-direction:column;background:var(--dsw-alias-bg-base,#fbfaf7);border-left:.5px solid var(--dsw-alias-border-l1,rgba(28,35,38,.12));box-shadow:-16px 0 40px rgba(0,0,0,.16)}',
      '.aw-drawer-head{display:flex;align-items:flex-start;justify-content:space-between;gap:10px;padding:15px 18px 11px;border-bottom:.5px solid var(--dsw-alias-border-l1,rgba(28,35,38,.12));flex:none}',
      '.aw-drawer-title{font-size:15px;font-weight:650;min-width:0;overflow-wrap:anywhere}',
      '.aw-drawer-sub{margin-top:2px;font-size:12px;color:var(--dsw-alias-label-secondary,#6b7175);overflow-wrap:anywhere}',
      '.aw-drawer-body{flex:1;min-height:0;overflow:auto;padding:14px 18px 20px}',
      '.aw-drawer-foot{flex:none;display:flex;align-items:center;gap:8px;justify-content:flex-end;flex-wrap:wrap;padding:10px 18px;border-top:.5px solid var(--dsw-alias-border-l1,rgba(28,35,38,.12))}',
      '.aw-overlay{position:fixed;inset:0;background:rgba(22,27,29,.42);z-index:82;display:flex;align-items:center;justify-content:center;padding:22px}',
      '.aw-modal{width:min(640px,96vw);max-height:92vh;display:flex;flex-direction:column;background:var(--dsw-alias-bg-base,#fbfaf7);border:.5px solid var(--dsw-alias-border-l2,rgba(28,35,38,.22));border-radius:12px;box-shadow:0 22px 56px rgba(0,0,0,.24)}',
      '.aw-modal-head{display:flex;align-items:flex-start;justify-content:space-between;gap:10px;padding:13px 16px;border-bottom:.5px solid var(--dsw-alias-border-l1,rgba(28,35,38,.12));flex:none}',
      '.aw-modal-title{font-size:14px;font-weight:650;min-width:0;overflow-wrap:anywhere}',
      '.aw-modal-body{padding:14px 16px;overflow:auto;min-height:0}',
      '.aw-modal-foot{flex:none;display:flex;align-items:center;justify-content:flex-end;gap:8px;flex-wrap:wrap;padding:10px 16px;border-top:.5px solid var(--dsw-alias-border-l1,rgba(28,35,38,.12))}',
      '.aw-confirm-text{font-size:12.5px;line-height:1.65;white-space:pre-wrap;overflow-wrap:anywhere}',
      '.aw-dl{display:grid;grid-template-columns:96px minmax(0,1fr);gap:6px 10px;margin:0;font-size:12px}',
      '.aw-dl dt{color:var(--dsw-alias-label-secondary,#6b7175);font-size:12px}',
      '.aw-dl dd{margin:0;overflow-wrap:anywhere}',
      '.aw-detail-block{margin-bottom:16px}',
      '.aw-detail-text{font-size:12px;line-height:1.65;white-space:pre-wrap;overflow-wrap:anywhere;color:var(--dsw-alias-label-primary,#1c2326)}',
      '.aw-asset-list{display:flex;flex-direction:column;gap:5px;margin:0;padding:0;list-style:none}',
      '.aw-asset-item{display:flex;align-items:center;gap:7px;font-size:12px;min-width:0}',
      '.aw-asset-item a{color:var(--aw-accent-strong);text-decoration:none;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}',
      '.aw-asset-item a:hover{text-decoration:underline}',
      '.aw-toasts{position:fixed;right:18px;bottom:18px;z-index:96;display:flex;flex-direction:column;gap:8px;max-width:min(360px,86vw);pointer-events:none}',
      '.aw-toast{padding:9px 13px;border-radius:8px;font-size:12px;line-height:1.5;background:var(--dsw-alias-bg-overlay,#fff);color:var(--dsw-alias-label-primary,#1c2326);border:.5px solid var(--dsw-alias-border-l2,rgba(28,35,38,.22));box-shadow:0 10px 28px rgba(0,0,0,.18);overflow-wrap:anywhere}',
      '.aw-toast-success{border-color:color-mix(in srgb,var(--dsw-alias-state-success-primary,#2f7a50) 42%,transparent);color:var(--dsw-alias-state-success-primary,#2f7a50)}',
      '.aw-toast-error{border-color:color-mix(in srgb,var(--aw-err) 46%,transparent);color:var(--aw-err)}',
      '.aw-toast-info{border-color:color-mix(in srgb,var(--aw-accent) 40%,transparent)}',
      '.aw-suggest-row{display:grid;grid-template-columns:24px minmax(0,1fr) auto;gap:9px;align-items:start;padding:10px 11px;border:.5px solid var(--dsw-alias-border-l1,rgba(28,35,38,.12));border-radius:9px;background:var(--dsw-alias-bg-layer-1,#fff);margin-bottom:7px}',
      '.aw-rank{font-size:12px;font-weight:650;color:var(--aw-accent-strong);text-align:center;font-variant-numeric:tabular-nums;padding-top:1px}',
      '.aw-suggest-name{font-size:12.5px;font-weight:600;overflow-wrap:anywhere}',
      '.aw-suggest-reason{font-size:12px;color:var(--dsw-alias-label-secondary,#6b7175);margin-top:3px;overflow-wrap:anywhere}',
      '.aw-suggest-side{display:flex;flex-direction:column;align-items:flex-end;gap:5px;flex:none}',
      '.aw-score{display:inline-flex;align-items:center;gap:2px}',
      '.aw-score-dot{width:6px;height:6px;border-radius:50%;background:var(--dsw-alias-border-l2,rgba(28,35,38,.22))}',
      '.aw-score-dot.on{background:var(--aw-accent)}',
      '.aw-muted{color:var(--dsw-alias-label-secondary,#6b7175)}',
      '.aw-mono{font-variant-numeric:tabular-nums}',
      '.aw-link{color:var(--aw-accent-strong);text-decoration:none;overflow-wrap:anywhere}',
      '.aw-link:hover{text-decoration:underline}',
      '.aw-inline{display:inline-flex;align-items:center;gap:5px;min-width:0}',
      '.aw-hide-sm{display:table-cell}',
      '.aw-toast,.aw-barrow-fill,.aw-tab,.aw-btn,.aw-tl-bar{transition-duration:.12s}',
      '@keyframes aw-spin{to{transform:rotate(360deg)}}',
      '@media (max-width:760px){.aw-header{padding:12px 14px 8px}.aw-body{padding:12px 14px 28px}.aw-tabs{padding:0 10px}.aw-form{grid-template-columns:1fr}.aw-asset-row{grid-template-columns:86px 96px minmax(90px,1fr) 28px}.aw-kpi-grid{grid-template-columns:repeat(2,minmax(0,1fr))}.aw-title{font-size:15px}}',
      '@media (max-width:640px){.aw-hide-sm{display:none}.aw-product-grid{grid-template-columns:1fr}.aw-overlay{padding:12px;align-items:flex-end}.aw-modal{width:100%;max-height:94vh}.aw-drawer{width:100%}.aw-drawer-body{padding:12px 14px 18px}.aw-suggest-row{grid-template-columns:20px minmax(0,1fr)}.aw-suggest-side{grid-column:2;flex-direction:row;align-items:center;justify-content:space-between;width:100%}.aw-header-actions{width:100%;justify-content:flex-start}.aw-search{max-width:none}.aw-btn{height:auto;min-height:44px;padding:0 14px}.aw-tab{min-height:44px}.aw-input,.aw-select,.aw-textarea{min-height:44px}.aw-close{width:40px;height:40px}}',
      '@media (max-width:430px){.aw-kpi-grid{grid-template-columns:1fr}.aw-asset-row{grid-template-columns:1fr 1fr;grid-auto-rows:auto}.aw-asset-row .aw-input:first-of-type{grid-column:1/-1}.aw-tab{padding:8px 8px;font-size:12.5px}}',
      '@media (prefers-reduced-motion:reduce){.aw-root *,.aw-root *::before,.aw-root *::after{animation-duration:.001ms!important;animation-iteration-count:1!important;transition-duration:.001ms!important;scroll-behavior:auto!important}}',
    ].join('\n');

    // ---------------------------------------------------------------------
    // 图标（内联 SVG，无 emoji）
    // ---------------------------------------------------------------------
    const AW_ICONS = {
      market: [
        ['path', { d: 'M3.8 12.3 12.2 3.9h6.1v6.1l-8.4 8.4z' }],
        ['circle', { cx: 15.4, cy: 8.6, r: 1.25 }],
        ['path', { d: 'M7.1 15.5l2.7-2.7 2 2 3-3.2' }],
        ['path', { d: 'M14.8 11.6h2.4v2.4' }],
      ],
      box: [
        ['path', { d: 'M4 7.6 12 3.5l8 4.1v8.8L12 20.5l-8-4.1z' }],
        ['path', { d: 'M4 7.6 12 11.7l8-4.1' }],
        ['path', { d: 'M12 11.7v8.8' }],
      ],
      chart: [
        ['path', { d: 'M3.5 20.2h17' }],
        ['path', { d: 'M6.5 20.2v-6.4M11.2 20.2V9.6M15.9 20.2V5.2' }],
        ['path', { d: 'M19.6 8.4 20.5 4l-4.4.9' }],
      ],
      rocket: [
        ['path', { d: 'M14.4 4.7C16.3 3.2 20 3 20 3s.2 3.7-1.3 5.6c-1.1 1.5-3.3 3.6-5.1 5.1l-3.3-3.3c1.5-1.8 3.6-4 4.1-5.7z' }],
        ['circle', { cx: 15, cy: 8.9, r: 1.15 }],
        ['path', { d: 'M8.3 11.4 6 12.2l1.2 3.3 3.3 1.2.8-2.3' }],
        ['path', { d: 'M5.2 15.4c-1.4 1.4-1.7 3.8-1.7 3.8s2.4-.3 3.8-1.7' }],
      ],
      layers: [
        ['path', { d: 'M12 3 21 8l-9 5-9-5z' }],
        ['path', { d: 'M3 12.2l9 5 9-5' }],
        ['path', { d: 'M3 16.4l9 5 9-5' }],
      ],
      search: [
        ['circle', { cx: 11, cy: 11, r: 6.2 }],
        ['path', { d: 'M15.6 15.6 20 20' }],
      ],
      plus: [['path', { d: 'M12 5.2v13.6M5.2 12h13.6' }]],
      close: [['path', { d: 'M6 6l12 12M18 6 6 18' }]],
      refresh: [
        ['path', { d: 'M20 11.2A8 8 0 1 0 17.7 17' }],
        ['path', { d: 'M20 4.6v6.6h-6.6' }],
      ],
      trash: [
        ['path', { d: 'M4.2 7h15.6' }],
        ['path', { d: 'M9.2 7V4.6h5.6V7' }],
        ['path', { d: 'M6.4 7l1 13h9.2l1-13' }],
        ['path', { d: 'M10.2 11v5M13.8 11v5' }],
      ],
      edit: [
        ['path', { d: 'M4 20h4L19.2 8.8l-4-4L4 16z' }],
        ['path', { d: 'M13.4 6.6l4 4' }],
      ],
      sync: [
        ['path', { d: 'M4 11a8 8 0 0 1 13.7-5.6L20 8' }],
        ['path', { d: 'M20 13a8 8 0 0 1-13.7 5.6L4 16' }],
        ['path', { d: 'M20 4.2V8h-3.8M4 19.8V16h3.8' }],
      ],
      external: [
        ['path', { d: 'M14 4.2h5.8V10' }],
        ['path', { d: 'M19.8 4.2 11 13' }],
        ['path', { d: 'M17.6 13.2v6.6H4.2V6.4h6.6' }],
      ],
      check: [['path', { d: 'M5 12.6l4.4 4.4L19 7.4' }]],
      alert: [
        ['path', { d: 'M12 4.2 21 20H3z' }],
        ['path', { d: 'M12 9.4v5.2' }],
        ['path', { d: 'M12 17.4v.2' }],
      ],
      chevron: [['path', { d: 'M9 5l7 7-7 7' }]],
      link: [
        ['path', { d: 'M10.2 13.8a4 4 0 0 0 5.6 0l2.8-2.8a4 4 0 0 0-5.6-5.6l-1.4 1.4' }],
        ['path', { d: 'M13.8 10.2a4 4 0 0 0-5.6 0l-2.8 2.8a4 4 0 0 0 5.6 5.6l1.4-1.4' }],
      ],
    };

    function AwIcon(props) {
      const size = typeof props.size === 'number' ? props.size : 16;
      const shapes = AW_ICONS[props.name] !== undefined ? AW_ICONS[props.name] : AW_ICONS.box;
      const attrs = {
        className: awClsx('aw-icon', props.className),
        width: size,
        height: size,
        viewBox: '0 0 24 24',
        fill: 'none',
        stroke: 'currentColor',
        strokeWidth: 1.6,
        strokeLinecap: 'round',
        strokeLinejoin: 'round',
        focusable: 'false',
      };
      if (props.label) {
        attrs.role = 'img';
        attrs['aria-label'] = props.label;
      } else {
        attrs['aria-hidden'] = 'true';
      }
      return h('svg', attrs, shapes.map((shape, index) => h(shape[0], Object.assign({ key: 'shape-' + index }, shape[1]))));
    }

    // ---------------------------------------------------------------------
    // 原子组件
    // ---------------------------------------------------------------------
    function AwButton(props) {
      const hasLabel = props.children !== undefined && props.children !== null && props.children !== false && props.children !== '';
      return h('button', {
        type: 'button',
        className: awClsx('aw-btn', 'aw-btn-' + (props.variant || 'default'), props.size === 'sm' ? 'aw-btn-sm' : null, props.className),
        onClick: props.onClick,
        disabled: props.disabled === true,
        title: props.title,
        'aria-label': hasLabel ? (props.ariaLabel || undefined) : (props.ariaLabel || props.title || '操作'),
      },
        props.icon ? h(AwIcon, { name: props.icon, size: props.size === 'sm' ? 13 : 14 }) : null,
        props.children);
    }

    function AwChip(props) {
      return h('span', {
        className: awClsx('aw-chip', props.tone ? 'aw-chip-' + props.tone : null, props.className),
        title: props.title,
      }, props.children);
    }

    function AwStatusChip(props) {
      const maps = { product: AW_PRODUCT_STATUSES, release: AW_RELEASE_STATUSES, candidate: AW_CANDIDATE_STATUSES };
      const labels = maps[props.domain] !== undefined ? maps[props.domain] : {};
      return h(AwChip, { tone: awStatusTone(props.domain, props.status) }, awLabel(labels, props.status));
    }

    function AwField(props) {
      return h('label', { className: awClsx('aw-field', props.className) },
        h('span', { className: 'aw-field-label' },
          props.label,
          props.required ? h('span', { className: 'aw-req', 'aria-hidden': true }, '*') : null),
        props.children,
        props.hint ? h('span', { className: 'aw-field-hint' }, props.hint) : null,
        props.error ? h('span', { className: 'aw-field-error', role: 'alert' }, props.error) : null);
    }

    function AwInput(props) {
      return h('input', {
        className: awClsx('aw-input', props.invalid ? 'is-invalid' : null, props.className),
        type: props.type || 'text',
        value: props.value === null || props.value === undefined ? '' : props.value,
        placeholder: props.placeholder,
        min: props.min,
        max: props.max,
        step: props.step,
        maxLength: props.maxLength,
        autoFocus: props.autoFocus === true,
        disabled: props.disabled === true,
        onChange: (event) => props.onChange(event.target.value),
        onKeyDown: props.onKeyDown,
        'aria-label': props.ariaLabel,
      });
    }

    function AwTextarea(props) {
      return h('textarea', {
        className: awClsx('aw-textarea', props.className),
        value: props.value === null || props.value === undefined ? '' : props.value,
        placeholder: props.placeholder,
        rows: props.rows || 3,
        maxLength: props.maxLength,
        onChange: (event) => props.onChange(event.target.value),
        'aria-label': props.ariaLabel,
      });
    }

    function AwSelect(props) {
      return h('select', {
        className: awClsx('aw-select', props.invalid ? 'is-invalid' : null, props.className),
        value: props.value === null || props.value === undefined ? '' : String(props.value),
        disabled: props.disabled === true,
        onChange: (event) => props.onChange(event.target.value),
        'aria-label': props.ariaLabel,
      }, (props.options || []).map((option) => h('option', {
        key: String(option.value),
        value: String(option.value),
        disabled: option.disabled === true,
      }, option.label)));
    }

    function AwEmpty(props) {
      return h('div', { className: 'aw-empty' },
        h('div', { className: 'aw-empty-title' }, props.title || '没有数据'),
        props.text ? h('div', null, props.text) : null,
        props.children);
    }

    function AwLoading(props) {
      return h('div', { className: 'aw-loading' }, h('span', { className: 'aw-spinner', 'aria-hidden': 'true' }), props.text || '加载中…');
    }

    function AwErrorBar(props) {
      return h('div', { className: 'aw-error-bar', role: 'alert' },
        h(AwIcon, { name: 'alert', size: 14 }),
        h('span', { style: { flex: '1 1 180px', minWidth: 0, overflowWrap: 'anywhere' } }, props.message),
        props.onRetry ? h(AwButton, { size: 'sm', variant: 'link', onClick: props.onRetry }, '重试') : null);
    }

    function AwToasts(props) {
      if (!props.toasts || props.toasts.length === 0) return null;
      return h('div', { className: 'aw-toasts', role: 'status', 'aria-live': 'polite', 'aria-atomic': 'false' },
        props.toasts.map((item) => h('div', {
          key: item.id,
          className: awClsx('aw-toast', 'aw-toast-' + (item.tone || 'info')),
        }, item.text)));
    }

    function AwUseDialogFocus(props) {
      const ref = useRef(null);
      const titleId = useRef(null);
      const onCloseRef = useRef(props.onClose);
      onCloseRef.current = props.onClose;
      if (titleId.current === null) titleId.current = 'aw-dialog-' + Math.random().toString(36).slice(2);
      useEffect(() => {
        const container = ref.current;
        const previous = document.activeElement;
        const focusable = () => {
          if (container === null) return [];
          return Array.from(container.querySelectorAll('button,[href],input,select,textarea,[tabindex]:not([tabindex="-1"])'))
            .filter((node) => node.disabled !== true);
        };
        if (container !== null) {
          const fields = Array.from(container.querySelectorAll('input:not([type="hidden"]),select,textarea'))
            .filter((node) => node.disabled !== true);
          const nodes = focusable();
          const target = fields.length > 0 ? fields[0] : (nodes.length > 0 ? nodes[0] : container);
          try {
            target.focus();
          } catch (_error) {
            // 忽略聚焦失败
          }
        }
        const onKeyDown = (event) => {
          if (event.key === 'Escape') {
            event.preventDefault();
            event.stopPropagation();
            onCloseRef.current();
            return;
          }
          if (event.key !== 'Tab' || container === null) return;
          const nodes = focusable();
          if (nodes.length === 0) return;
          const first = nodes[0];
          const last = nodes[nodes.length - 1];
          if (event.shiftKey && document.activeElement === first) {
            event.preventDefault();
            last.focus();
          } else if (!event.shiftKey && document.activeElement === last) {
            event.preventDefault();
            first.focus();
          }
        };
        document.addEventListener('keydown', onKeyDown, true);
        return () => {
          document.removeEventListener('keydown', onKeyDown, true);
          try {
            if (previous !== null && typeof previous.focus === 'function') previous.focus();
          } catch (_error) {
            // 忽略恢复聚焦失败
          }
        };
      }, []);
      return { ref: ref, titleId: titleId.current };
    }

    function AwModal(props) {
      const focus = AwUseDialogFocus({ onClose: props.onClose });
      return h('div', {
        className: 'aw-overlay',
        onMouseDown: (event) => {
          if (event.target === event.currentTarget) props.onClose();
        },
      }, h('div', {
        className: awClsx('aw-modal', props.className),
        role: 'dialog',
        'aria-modal': 'true',
        'aria-labelledby': focus.titleId,
        ref: focus.ref,
        tabIndex: -1,
        style: props.width ? { width: props.width } : undefined,
      },
        h('div', { className: 'aw-modal-head' },
          h('div', { className: 'aw-modal-title', id: focus.titleId }, props.title),
          h('button', { type: 'button', className: 'aw-close', onClick: props.onClose, 'aria-label': '关闭对话框', title: '关闭' },
            h(AwIcon, { name: 'close', size: 15 }))),
        h('div', { className: 'aw-modal-body' }, props.children),
        props.footer ? h('div', { className: 'aw-modal-foot' }, props.footer) : null));
    }

    function AwDrawer(props) {
      const focus = AwUseDialogFocus({ onClose: props.onClose });
      return h('div', {
        className: 'aw-drawer-overlay',
        onMouseDown: (event) => {
          if (event.target === event.currentTarget) props.onClose();
        },
      }, h('div', {
        className: 'aw-drawer',
        role: 'dialog',
        'aria-modal': 'true',
        'aria-labelledby': focus.titleId,
        ref: focus.ref,
        tabIndex: -1,
      },
        h('div', { className: 'aw-drawer-head' },
          h('div', { style: { minWidth: 0 } },
            h('div', { className: 'aw-drawer-title', id: focus.titleId }, props.title),
            props.subtitle ? h('div', { className: 'aw-drawer-sub' }, props.subtitle) : null),
          h('button', { type: 'button', className: 'aw-close', onClick: props.onClose, 'aria-label': '关闭详情', title: '关闭' },
            h(AwIcon, { name: 'close', size: 15 }))),
        h('div', { className: 'aw-drawer-body' }, props.children),
        props.footer ? h('div', { className: 'aw-drawer-foot' }, props.footer) : null));
    }

    function AwConfirmDialog(props) {
      const request = props.request;
      if (request === null || request === undefined) return null;
      return h(AwModal, {
        title: request.title || '请确认',
        width: 'min(440px,96vw)',
        onClose: () => props.onSettle(false),
        footer: h('div', { style: { display: 'flex', gap: '8px', flexWrap: 'wrap', justifyContent: 'flex-end' } },
          h(AwButton, { onClick: () => props.onSettle(false) }, request.cancelLabel || '取消'),
          h(AwButton, { variant: 'danger', onClick: () => props.onSettle(true) }, request.confirmLabel || '确认')),
      }, h('div', { className: 'aw-confirm-text' }, request.message));
    }

    function AwKpi(props) {
      return h('div', { className: awClsx('aw-kpi', props.tone ? 'tone-' + props.tone : null) },
        h('div', { className: 'aw-kpi-label' }, props.label),
        h('div', { className: 'aw-kpi-value' }, props.value),
        props.hint ? h('div', { className: 'aw-kpi-hint', title: props.hint }, props.hint) : null);
    }

    function AwTabs(props) {
      const tabs = props.tabs || [];
      const onKeyDown = (event, index) => {
        let next = index;
        if (event.key === 'ArrowRight') next = (index + 1) % tabs.length;
        else if (event.key === 'ArrowLeft') next = (index - 1 + tabs.length) % tabs.length;
        else if (event.key === 'Home') next = 0;
        else if (event.key === 'End') next = tabs.length - 1;
        else return;
        event.preventDefault();
        props.onChange(tabs[next].id);
        const tablist = event.currentTarget.parentElement;
        if (tablist !== null) {
          const buttons = tablist.querySelectorAll('[role="tab"]');
          if (buttons[next] !== undefined && typeof buttons[next].focus === 'function') buttons[next].focus();
        }
      };
      return h('div', { className: 'aw-tabs', role: 'tablist', 'aria-label': '工作台分区' },
        tabs.map((tab, index) => h('button', {
          key: tab.id,
          type: 'button',
          role: 'tab',
          id: 'aw-tab-' + tab.id,
          'aria-selected': props.value === tab.id ? 'true' : 'false',
          'aria-controls': 'aw-panel-' + tab.id,
          tabIndex: props.value === tab.id ? 0 : -1,
          className: awClsx('aw-tab', props.value === tab.id ? 'is-active' : null),
          onClick: () => props.onChange(tab.id),
          onKeyDown: (event) => onKeyDown(event, index),
        },
          tab.label,
          tab.count !== undefined && tab.count !== null ? h('span', { className: 'aw-tab-count' }, String(tab.count)) : null)));
    }

    function AwScore(props) {
      const score = Math.max(0, Math.min(AW_SCORE_MAX, Math.round(awToNumber(props.score, 0))));
      return h('span', {
        className: 'aw-score',
        role: 'img',
        'aria-label': '评分 ' + String(score) + ' / ' + String(AW_SCORE_MAX),
        title: '评分 ' + String(score) + ' / ' + String(AW_SCORE_MAX),
      }, Array.from({ length: AW_SCORE_MAX }, (_unused, index) =>
        h('span', { key: 'dot-' + String(index), className: awClsx('aw-score-dot', index < score ? 'on' : null), 'aria-hidden': 'true' })));
    }

    function AwInlineError(props) {
      if (!props.message) return null;
      return h('div', { className: props.conflict ? 'aw-warn-bar' : 'aw-error-bar', role: 'alert' },
        h(AwIcon, { name: props.conflict ? 'alert' : 'alert', size: 14 }),
        h('span', { style: { minWidth: 0, overflowWrap: 'anywhere' } }, props.message));
    }

    // ---------------------------------------------------------------------
    // 数据 store（一个面板一份）
    // ---------------------------------------------------------------------
    function useAwStore() {
      const [state, setState] = useState(null);
      const [loading, setLoading] = useState(true);
      const [error, setError] = useState(null);
      const [toasts, setToasts] = useState([]);
      const [confirmRequest, setConfirmRequest] = useState(null);
      const mounted = useRef(true);
      const timers = useRef([]);
      const seq = useRef(0);

      useEffect(() => {
        mounted.current = true;
        const pending = timers.current;
        return () => {
          mounted.current = false;
          for (let index = 0; index < pending.length; index += 1) clearTimeout(pending[index]);
          pending.length = 0;
        };
      }, []);

      const toast = useCallback((text, tone) => {
        seq.current += 1;
        const id = 'toast-' + String(seq.current);
        setToasts((current) => current.concat([{ id: id, text: String(text), tone: tone || 'info' }]));
        const timer = setTimeout(() => {
          if (!mounted.current) return;
          setToasts((current) => current.filter((item) => item.id !== id));
        }, 3600);
        timers.current.push(timer);
      }, []);

      const refresh = useCallback(async () => {
        setLoading(true);
        try {
          const payload = await awApi('/state');
          if (!mounted.current) return;
          setState(payload);
          setError(null);
        } catch (fetchError) {
          if (!mounted.current) return;
          setError(awErrorText(fetchError));
        } finally {
          if (mounted.current) setLoading(false);
        }
      }, []);

      useEffect(() => {
        refresh();
      }, [refresh]);

      const call = useCallback(async (path, options, successText) => {
        try {
          const payload = await awApi(path, options);
          if (successText) toast(successText, 'success');
          await refresh();
          return payload;
        } catch (callError) {
          toast(awErrorText(callError), 'error');
          return null;
        }
      }, [refresh, toast]);

      const confirm = useCallback((message, options) => new Promise((resolve) => {
        setConfirmRequest(Object.assign({ message: message, resolve: resolve }, options || {}));
      }), []);

      const settleConfirm = useCallback((value) => {
        setConfirmRequest((current) => {
          if (current !== null && typeof current.resolve === 'function') current.resolve(value);
          return null;
        });
      }, []);

      return {
        state: state,
        loading: loading,
        error: error,
        toasts: toasts,
        confirmRequest: confirmRequest,
        confirm: confirm,
        settleConfirm: settleConfirm,
        refresh: refresh,
        toast: toast,
        call: call,
      };
    }

    function awStateProducts(state) {
      return state !== null && state !== undefined && Array.isArray(state.products) ? state.products : [];
    }

    function awStateReleases(state) {
      return state !== null && state !== undefined && Array.isArray(state.releases) ? state.releases : [];
    }

    function awStateChannels(state) {
      return state !== null && state !== undefined && Array.isArray(state.channels) ? state.channels : [];
    }

    function awStateCandidates(state) {
      return state !== null && state !== undefined && Array.isArray(state.candidates) ? state.candidates : [];
    }

    function awStateRevenue(state) {
      return state !== null && state !== undefined && Array.isArray(state.revenue) ? state.revenue : [];
    }

    function awFindProduct(state, id) {
      const products = awStateProducts(state);
      for (let index = 0; index < products.length; index += 1) {
        if (products[index].id === id) return products[index];
      }
      return null;
    }

    function awFindChannel(state, id) {
      const channels = awStateChannels(state);
      for (let index = 0; index < channels.length; index += 1) {
        if (channels[index].id === id) return channels[index];
      }
      return null;
    }

    function awReleasesOfProduct(state, productId) {
      return awStateReleases(state).filter((release) => release.productId === productId);
    }

    function awRevenueOfProduct(state, productId) {
      return awStateRevenue(state).reduce((sum, item) => {
        if (item.productId !== productId) return sum;
        const amount = Number(item.amount);
        return sum + (Number.isFinite(amount) ? amount : 0);
      }, 0);
    }

    // 服务端未返回 dashboard 时的本地兜底聚合（只做展示，不做业务判断）。
    function awDeriveDashboard(state) {
      const currency = awCurrencyOf(state);
      const products = awStateProducts(state);
      const releases = awStateReleases(state);
      const revenue = awStateRevenue(state);
      const channels = awStateChannels(state);

      const totalRevenue = revenue.reduce((sum, item) => sum + (Number.isFinite(Number(item.amount)) ? Number(item.amount) : 0), 0);
      const totals = {
        products: products.length,
        ready: products.filter((product) => product.status === 'ready').length,
        listed: products.filter((product) => product.status === 'listed').length,
        releases: releases.length,
        published: releases.filter((release) => release.status === 'published').length,
        pending: releases.filter((release) => release.status === 'pending_review').length,
        failed: releases.filter((release) => release.status === 'failed').length,
        revenue: totalRevenue,
        currency: currency,
      };

      const channelMap = {};
      for (let index = 0; index < channels.length; index += 1) {
        const channel = channels[index];
        channelMap[channel.id] = {
          channelId: channel.id,
          name: channel.name || channel.id,
          releases: 0,
          published: 0,
          revenue: 0,
        };
      }
      for (let index = 0; index < releases.length; index += 1) {
        const release = releases[index];
        if (channelMap[release.channelId] === undefined) {
          channelMap[release.channelId] = {
            channelId: release.channelId,
            name: release.channelName || release.channelId,
            releases: 0,
            published: 0,
            revenue: 0,
          };
        }
        channelMap[release.channelId].releases += 1;
        if (release.status === 'published') channelMap[release.channelId].published += 1;
      }
      for (let index = 0; index < revenue.length; index += 1) {
        const item = revenue[index];
        if (channelMap[item.channelId] !== undefined) {
          channelMap[item.channelId].revenue += Number.isFinite(Number(item.amount)) ? Number(item.amount) : 0;
        }
      }
      const byChannel = Object.keys(channelMap).map((id) => channelMap[id]).map((entry) => Object.assign({}, entry, {
        share: totalRevenue > 0 ? entry.revenue / totalRevenue : 0,
      })).sort((left, right) => right.revenue - left.revenue);

      const modelMap = {};
      for (let index = 0; index < revenue.length; index += 1) {
        const item = revenue[index];
        const model = item.model || 'one_time';
        if (modelMap[model] === undefined) modelMap[model] = { model: model, label: awLabel(AW_PRICING_MODELS, model), revenue: 0, count: 0 };
        modelMap[model].revenue += Number.isFinite(Number(item.amount)) ? Number(item.amount) : 0;
        modelMap[model].count += 1;
      }
      const byMonetization = Object.keys(modelMap).map((model) => modelMap[model]).map((entry) => Object.assign({}, entry, {
        share: totalRevenue > 0 ? entry.revenue / totalRevenue : 0,
      })).sort((left, right) => right.revenue - left.revenue);

      const productMap = {};
      for (let index = 0; index < products.length; index += 1) {
        const product = products[index];
        productMap[product.id] = { productId: product.id, name: product.name, releases: 0, revenue: 0 };
      }
      for (let index = 0; index < releases.length; index += 1) {
        const release = releases[index];
        if (productMap[release.productId] === undefined) {
          productMap[release.productId] = { productId: release.productId, name: release.productName || release.productId, releases: 0, revenue: 0 };
        }
        productMap[release.productId].releases += 1;
      }
      for (let index = 0; index < revenue.length; index += 1) {
        const item = revenue[index];
        if (productMap[item.productId] !== undefined) {
          productMap[item.productId].revenue += Number.isFinite(Number(item.amount)) ? Number(item.amount) : 0;
        }
      }
      const byProduct = Object.keys(productMap).map((id) => productMap[id])
        .sort((left, right) => right.revenue - left.revenue);

      const recentReleases = releases.slice()
        .sort((left, right) => String(right.createdAt || '').localeCompare(String(left.createdAt || '')))
        .slice(0, 8);

      const dayMap = {};
      for (let index = 0; index < revenue.length; index += 1) {
        const occurred = revenue[index].occurredAt;
        if (typeof occurred !== 'string' || occurred.length < 10) continue;
        const day = occurred.slice(0, 10);
        dayMap[day] = (dayMap[day] || 0) + (Number.isFinite(Number(revenue[index].amount)) ? Number(revenue[index].amount) : 0);
      }
      const timeline = [];
      const today = new Date();
      for (let offset = 29; offset >= 0; offset -= 1) {
        const day = new Date(today.getFullYear(), today.getMonth(), today.getDate() - offset);
        const pad = (part) => String(part).padStart(2, '0');
        const key = day.getFullYear() + '-' + pad(day.getMonth() + 1) + '-' + pad(day.getDate());
        timeline.push({ date: key, revenue: dayMap[key] || 0 });
      }

      return {
        totals: totals,
        byChannel: byChannel,
        byMonetization: byMonetization,
        byProduct: byProduct,
        recentReleases: recentReleases,
        timeline: timeline,
      };
    }

    function awDashboardOf(state) {
      if (state !== null && state !== undefined && state.dashboard !== null && typeof state.dashboard === 'object') {
        const dashboard = state.dashboard;
        const hasShape = dashboard.totals !== undefined || dashboard.byChannel !== undefined || dashboard.timeline !== undefined;
        if (hasShape) return dashboard;
      }
      return awDeriveDashboard(state);
    }

    // ---------------------------------------------------------------------
    // 概览：KPI、渠道收入、变现模式、产品收入、最近发布、30 天走势
    // ---------------------------------------------------------------------
    function AwSectionHead(props) {
      return h('div', { className: 'aw-section-head' },
        h('div', { className: 'aw-section-title' }, props.title),
        props.hint ? h('div', { className: 'aw-section-hint' }, props.hint) : null,
        props.action ? h('div', null, props.action) : null);
    }

    function AwRevenueBars(props) {
      const items = props.items || [];
      const currency = props.currency;
      if (items.length === 0) return h(AwEmpty, { title: props.emptyTitle || '暂无数据', text: props.emptyText });
      const max = items.reduce((current, item) => Math.max(current, Number(item.value) || 0), 0);
      return h('div', null, items.map((item) => h('div', { key: item.key, className: 'aw-barrow' },
        h('div', { className: 'aw-barrow-head' },
          h('span', { className: 'aw-barrow-label', title: item.label }, item.label),
          h('span', { className: 'aw-barrow-value' }, awMoney(item.value, currency)),
          item.share !== undefined ? h('span', { className: 'aw-barrow-share' }, awPct(item.share)) : null),
        h('div', { className: 'aw-barrow-track', 'aria-hidden': 'true' },
          h('div', { className: 'aw-barrow-fill', style: { width: (max > 0 ? Math.max(2, Math.round((Number(item.value) || 0) / max * 100)) : 0) + '%' } })))));
    }

    function AwTimeline(props) {
      const timeline = Array.isArray(props.timeline) ? props.timeline : [];
      const currency = props.currency;
      if (timeline.length === 0) return h(AwEmpty, { title: '暂无时间线', text: '还没有收入记录。' });
      const max = timeline.reduce((current, item) => Math.max(current, Number(item.revenue) || 0), 0);
      const total = timeline.reduce((sum, item) => sum + (Number(item.revenue) || 0), 0);
      const bars = timeline.map((item) => h('div', {
        key: item.date,
        className: 'aw-tl-col',
        title: item.date + ' · ' + awMoney(item.revenue, currency),
      }, h('div', {
        className: 'aw-tl-bar',
        style: { height: (max > 0 ? Math.max((Number(item.revenue) || 0) > 0 ? 4 : 1, Math.round((Number(item.revenue) || 0) / max * 100)) : 2) + '%' },
        'aria-hidden': 'true',
      })));
      const first = timeline[0].date;
      const middle = timeline[Math.floor(timeline.length / 2)].date;
      const last = timeline[timeline.length - 1].date;
      return h('div', null,
        h('div', { className: 'aw-timeline', role: 'img', 'aria-label': '最近 30 天收入走势，合计 ' + awMoney(total, currency) }, bars),
        h('div', { className: 'aw-tl-axis' },
          h('span', null, awDateShort(first)),
          h('span', null, awDateShort(middle)),
          h('span', null, awDateShort(last))),
        h('div', { className: 'aw-section-hint', style: { marginTop: '5px' } }, '30 天合计 ' + awMoney(total, currency)));
    }

    function AwDashboardView(props) {
      const store = props.store;
      const state = store.state;
      const dashboard = awDashboardOf(state);
      const totals = dashboard.totals !== null && typeof dashboard.totals === 'object' ? dashboard.totals : {};
      const currency = totals.currency || awCurrencyOf(state);
      const revenueCount = awStateRevenue(state).length;
      const mixed = totals.mixedCurrency === true;
      const isDemo = state !== null && state.meta !== undefined && state.meta !== null && state.meta.demo === true;

      const kpis = h('div', { className: 'aw-kpi-grid' },
        h(AwKpi, {
          label: '产品',
          value: awNumber(totals.products || 0),
          hint: String(totals.ready || 0) + ' 就绪 · ' + String(totals.listed || 0) + ' 已上架',
        }),
        h(AwKpi, {
          label: '已发布',
          value: awNumber(totals.published || 0),
          hint: String(totals.pending || 0) + ' 待审核 · ' + String(totals.releases || 0) + ' 次发布',
          tone: Number(totals.published || 0) > 0 ? 'ok' : 'idle',
        }),
        h(AwKpi, {
          label: isDemo ? '累计收入（示例）' : '累计收入',
          value: awMoney(totals.revenue || 0, currency),
          hint: isDemo ? '演示数据，不是真实收入' : (mixed ? '含多币种，未做汇率换算' : String(revenueCount) + ' 笔收入记录'),
          tone: 'accent',
        }),
        h(AwKpi, {
          label: '需处理',
          value: awNumber(totals.failed || 0),
          hint: Number(totals.failed || 0) > 0 ? '失败发布可在发布页重试' : '没有失败的发布',
          tone: Number(totals.failed || 0) > 0 ? 'err' : 'ok',
        }));

      const channelItems = (Array.isArray(dashboard.byChannel) ? dashboard.byChannel : []).map((item) => ({
        key: item.channelId,
        label: item.name || item.channelId,
        value: item.revenue || 0,
        share: item.share,
      }));
      const modelItems = (Array.isArray(dashboard.byMonetization) ? dashboard.byMonetization : []).map((item) => ({
        key: item.model,
        label: (item.label || awLabel(AW_PRICING_MODELS, item.model)) + (item.count !== undefined ? ' · ' + String(item.count) + ' 笔' : ''),
        value: item.revenue || 0,
        share: item.share,
      }));
      const productItems = (Array.isArray(dashboard.byProduct) ? dashboard.byProduct : []).slice(0, 6).map((item) => ({
        key: item.productId,
        label: item.name || item.productId,
        value: item.revenue || 0,
      }));

      const recent = (Array.isArray(dashboard.recentReleases) ? dashboard.recentReleases : []).slice(0, 6);
      const recentRows = recent.map((release) => h('tr', { key: release.id },
        h('td', null,
          h('div', { className: 'aw-cell-main' }, release.productName || release.productId),
          h('div', { className: 'aw-cell-sub' }, '版本 ' + String(release.productVersion || '—'))),
        h('td', null, release.channelName || release.channelId),
        h('td', null, h(AwStatusChip, { domain: 'release', status: release.status })),
        h('td', { className: 'num aw-mono' }, awDateTime(release.publishedAt || release.createdAt))));
      const recentTable = recent.length === 0
        ? h(AwEmpty, { title: '还没有发布记录', text: '在「产品」页选择产品并发布到一个渠道。' })
        : h('div', { className: 'aw-table-wrap' },
          h('table', { className: 'aw-table' },
            h('thead', null, h('tr', null,
              h('th', null, '产品'),
              h('th', null, '渠道'),
              h('th', null, '状态'),
              h('th', { className: 'num' }, '时间'))),
            h('tbody', null, recentRows)));

      return h('div', { className: 'aw-content' },
        h('div', { className: 'aw-section' },
          h(AwSectionHead, { title: '整体情况', hint: '来自 /state 的实时汇总' }),
          kpis),
        h('div', { className: 'aw-grid-2' },
          h('div', { className: 'aw-card aw-section' },
            h(AwSectionHead, { title: '渠道收入', hint: '按渠道汇总' }),
            h(AwRevenueBars, {
              items: channelItems,
              currency: currency,
              emptyTitle: '暂无渠道收入',
              emptyText: '到「渠道」页同步收入，或在产品页完成一次发布。',
            })),
          h('div', { className: 'aw-card aw-section' },
            h(AwSectionHead, { title: '变现模式', hint: '一次性 / 订阅 / 按量' }),
            h(AwRevenueBars, {
              items: modelItems,
              currency: currency,
              emptyTitle: '暂无变现数据',
              emptyText: '发布或同步收入后，这里会按计费模式拆分。',
            }))),
        h('div', { className: 'aw-grid-2' },
          h('div', { className: 'aw-card aw-section' },
            h(AwSectionHead, { title: '产品收入', hint: '按产品聚合' }),
            h(AwRevenueBars, {
              items: productItems,
              currency: currency,
              emptyTitle: '暂无产品收入',
              emptyText: '收入记录会按产品归集。',
            })),
          h('div', { className: 'aw-card aw-section' },
            h(AwSectionHead, { title: '最近发布', hint: '最新 6 条' }),
            recentTable)),
        h('div', { className: 'aw-card aw-section' },
          h(AwSectionHead, { title: '30 天收入走势', hint: '每日收入，纯 CSS 柱状' }),
          h(AwTimeline, { timeline: dashboard.timeline, currency: currency })));
    }

    // ---------------------------------------------------------------------
    // 产品：列表 / 详情抽屉 / 新建编辑 / 发布
    // ---------------------------------------------------------------------
    function awProductStats(state, product) {
      const releases = awReleasesOfProduct(state, product.id);
      const published = releases.filter((release) => release.status === 'published').length;
      const releaseCount = Number.isFinite(Number(product.releaseCount)) ? Number(product.releaseCount) : releases.length;
      const publishedCount = Number.isFinite(Number(product.publishedCount)) ? Number(product.publishedCount) : published;
      const revenue = Number.isFinite(Number(product.revenue)) ? Number(product.revenue) : awRevenueOfProduct(state, product.id);
      return { releases: releaseCount, published: publishedCount, revenue: revenue };
    }

    function AwProductFormModal(props) {
      const store = props.store;
      const product = props.product;
      const editing = props.mode === 'edit' && product !== null && product !== undefined;
      const [name, setName] = useState(editing ? String(product.name || '') : '');
      const [type, setType] = useState(editing && product.type ? product.type : 'ai_app');
      const [version, setVersion] = useState(editing && product.version ? String(product.version) : '1.0.0');
      const [description, setDescription] = useState(editing ? String(product.description || '') : '');
      const [model, setModel] = useState(editing && product.pricing ? product.pricing.model || 'one_time' : 'one_time');
      const [amount, setAmount] = useState(editing && product.pricing ? String(product.pricing.amount === undefined ? 0 : product.pricing.amount) : '0');
      const [currency, setCurrency] = useState(editing && product.pricing && product.pricing.currency ? product.pricing.currency : 'CNY');
      const [period, setPeriod] = useState(editing && product.pricing && product.pricing.interval ? product.pricing.interval : 'month');
      const [status, setStatus] = useState(editing && product.status ? product.status : 'draft');
      const [tagsText, setTagsText] = useState(editing && Array.isArray(product.tags) ? product.tags.join('，') : '');
      const [assets, setAssets] = useState(() => editing && Array.isArray(product.assets)
        ? product.assets.map((asset) => ({ kind: asset.kind || 'url', label: asset.label || '', value: asset.value || '' }))
        : []);
      const [error, setError] = useState('');
      const [busy, setBusy] = useState(false);

      const updateAsset = (index, patch) => {
        setAssets((current) => current.map((item, itemIndex) => itemIndex === index ? Object.assign({}, item, patch) : item));
      };

      const removeAsset = (index) => {
        setAssets((current) => current.filter((_item, itemIndex) => itemIndex !== index));
      };

      const addAsset = () => {
        setAssets((current) => current.concat([{ kind: 'url', label: '', value: '' }]));
      };

      const validate = () => {
        if (awTrim(name) === '') return '产品名称必填。';
        if (name.trim().length > 80) return '产品名称最多 80 个字符。';
        if (AW_PRODUCT_TYPES[type] === undefined) return '请选择有效的产品类型。';
        if (!/^[0-9A-Za-z._+-]{0,24}$/.test(version.trim())) return '版本号只能包含字母、数字和 . _ + -，最长 24 位。';
        const price = Number(amount);
        if (!Number.isFinite(price) || price < 0) return '价格必须是大于等于 0 的数字。';
        if (model === 'free' && price !== 0) return '免费产品的价格必须为 0。';
        for (let index = 0; index < assets.length; index += 1) {
          if (awTrim(assets[index].value) === '') return '第 ' + String(index + 1) + ' 个资产缺少内容。';
        }
        return '';
      };

      const submit = async () => {
        const message = validate();
        if (message !== '') {
          setError(message);
          return;
        }
        setBusy(true);
        setError('');
        const price = model === 'free' ? 0 : Number(amount);
        const tags = tagsText.split(/[,，]/).map((item) => item.trim()).filter((item) => item !== '').slice(0, 12);
        const assetList = assets
          .filter((asset) => awTrim(asset.value) !== '')
          .map((asset) => ({ kind: asset.kind, label: awTrim(asset.label) || awLabel({ url: '链接', file: '文件', text: '文本' }, asset.kind), value: awTrim(asset.value) }));
        const body = {
          name: name.trim(),
          type: type,
          version: version.trim() || '1.0.0',
          description: description.trim(),
          pricing: {
            model: model,
            amount: price,
            currency: currency,
            interval: model === 'subscription' ? period : null,
          },
          status: status,
          tags: tags,
          assets: assetList,
        };
        try {
          if (editing) {
            await awApi('/products/' + encodeURIComponent(product.id), { method: 'PUT', body: body });
            store.toast('产品已保存', 'success');
          } else {
            await awApi('/products', { method: 'POST', body: body });
            store.toast('产品已创建', 'success');
          }
          await store.refresh();
          props.onClose();
        } catch (submitError) {
          setError(awErrorText(submitError));
        } finally {
          setBusy(false);
        }
      };

      const typeOptions = Object.keys(AW_PRODUCT_TYPES).map((key) => ({ value: key, label: AW_PRODUCT_TYPES[key] }));
      const statusOptions = Object.keys(AW_PRODUCT_STATUSES).map((key) => ({ value: key, label: AW_PRODUCT_STATUSES[key] }));
      const modelOptions = Object.keys(AW_PRICING_MODELS).map((key) => ({ value: key, label: AW_PRICING_MODELS[key] }));
      const assetRows = assets.map((asset, index) => h('div', { className: 'aw-asset-row', key: 'asset-' + String(index) },
        h(AwSelect, {
          value: asset.kind,
          options: [{ value: 'url', label: '链接' }, { value: 'file', label: '文件' }, { value: 'text', label: '文本' }],
          onChange: (value) => updateAsset(index, { kind: value }),
          ariaLabel: '资产类型',
        }),
        h(AwInput, {
          value: asset.label,
          placeholder: '展示名（可选）',
          onChange: (value) => updateAsset(index, { label: value }),
          ariaLabel: '资产展示名',
        }),
        h(AwInput, {
          value: asset.value,
          placeholder: 'URL 或说明',
          onChange: (value) => updateAsset(index, { value: value }),
          ariaLabel: '资产内容',
        }),
        h('button', {
          type: 'button',
          className: 'aw-close',
          onClick: () => removeAsset(index),
          'aria-label': '删除第 ' + String(index + 1) + ' 个资产',
          title: '删除',
        }, h(AwIcon, { name: 'trash', size: 14 }))));

      return h(AwModal, {
        title: editing ? '编辑产品' : '新建产品',
        width: 'min(700px,96vw)',
        onClose: props.onClose,
        footer: h('div', { style: { display: 'flex', gap: '8px', flexWrap: 'wrap', justifyContent: 'flex-end' } },
          h(AwButton, { onClick: props.onClose, disabled: busy }, '取消'),
          h(AwButton, { variant: 'primary', onClick: submit, disabled: busy }, busy ? '保存中…' : (editing ? '保存修改' : '创建产品'))),
      },
        h('div', { className: 'aw-form' },
          h(AwField, { label: '产品名称', required: true, hint: '1–80 个字符', className: 'span-2' },
            h(AwInput, { value: name, onChange: setName, placeholder: '例如：Prompt Ops Kit', maxLength: 80 })),
          h(AwField, { label: '产品类型', required: true },
            h(AwSelect, { value: type, options: typeOptions, onChange: setType, ariaLabel: '产品类型' })),
          h(AwField, { label: '状态' },
            h(AwSelect, { value: status, options: statusOptions, onChange: setStatus, ariaLabel: '产品状态' })),
          h(AwField, { label: '版本号', hint: '默认 1.0.0' },
            h(AwInput, { value: version, onChange: setVersion, maxLength: 24, placeholder: '1.0.0' })),
          h(AwField, { label: '定价模式', required: true },
            h(AwSelect, { value: model, options: modelOptions, onChange: setModel, ariaLabel: '定价模式' })),
          h(AwField, { label: '价格', hint: model === 'free' ? '免费产品固定为 0' : '金额，可为 0' },
            h(AwInput, {
              type: 'number',
              value: model === 'free' ? '0' : amount,
              onChange: setAmount,
              min: 0,
              step: 1,
              disabled: model === 'free',
            })),
          h(AwField, { label: '币种' },
            h(AwSelect, {
              value: currency,
              options: [{ value: 'CNY', label: '人民币 CNY' }, { value: 'USD', label: '美元 USD' }],
              onChange: setCurrency,
              ariaLabel: '币种',
            })),
          model === 'subscription'
            ? h(AwField, { label: '订阅周期' },
              h(AwSelect, {
                value: period,
                options: [{ value: 'month', label: '每月' }, { value: 'year', label: '每年' }],
                onChange: setPeriod,
                ariaLabel: '订阅周期',
              }))
            : null,
          h(AwField, { label: '标签', hint: '用逗号分隔，最多 12 个', className: 'span-2' },
            h(AwInput, { value: tagsText, onChange: setTagsText, placeholder: 'prompt，运营，效率' })),
          h(AwField, { label: '描述', className: 'span-2' },
            h(AwTextarea, { value: description, onChange: setDescription, rows: 3, maxLength: 800, placeholder: '一句话说明产品解决什么问题。' })),
          h('div', { className: 'aw-field span-2' },
            h('span', { className: 'aw-field-label' }, '资产'),
            h('div', { className: 'aw-assets' },
              assetRows.length > 0 ? assetRows : h('div', { className: 'aw-field-hint' }, '可添加演示链接、交付文件或说明文本。'),
              h('div', null, h(AwButton, { size: 'sm', variant: 'link', icon: 'plus', onClick: addAsset }, '添加资产')))),
          error !== '' ? h('div', { className: 'span-2' }, h(AwInlineError, { message: error })) : null));
    }

    function AwPublishModal(props) {
      const store = props.store;
      const product = props.product;
      const channels = awStateChannels(store.state).filter((channel) => channel.enabled !== false &&
        (!Array.isArray(channel.capabilities) || channel.capabilities.indexOf('publish') !== -1));
      const [channelId, setChannelId] = useState(channels.length > 0 ? String(channels[0].id) : '');
      const [notes, setNotes] = useState('');
      const [error, setError] = useState('');
      const [conflict, setConflict] = useState(false);
      const [busy, setBusy] = useState(false);
      const releases = awReleasesOfProduct(store.state, product.id);
      const existing = releases.filter((release) => release.channelId === channelId && (release.status === 'published' || release.status === 'pending_review'));
      const channel = awFindChannel(store.state, channelId);
      const options = channels.map((item) => ({ value: item.id, label: item.name + (item.mock === true ? '（模拟）' : '') }));

      const submit = async () => {
        if (channelId === '') {
          setError('请选择一个渠道。');
          return;
        }
        setBusy(true);
        setError('');
        setConflict(false);
        try {
          const payload = await awApi('/products/' + encodeURIComponent(product.id) + '/publish', {
            method: 'POST',
            body: { channelId: channelId, notes: notes.trim() },
          });
          const release = payload !== null && payload.release !== null && payload.release !== undefined ? payload.release : null;
          if (release !== null && release.status === 'failed') {
            setError(release.message ? String(release.message) : '渠道返回发布失败。');
            store.toast('发布失败，可在「发布」页重试', 'error');
            await store.refresh();
            return;
          }
          const label = release !== null && release.status !== undefined ? awLabel(AW_RELEASE_STATUSES, release.status) : '已提交';
          store.toast('发布已提交：' + label, 'success');
          await store.refresh();
          props.onClose();
        } catch (publishError) {
          const text = awErrorText(publishError);
          setError(text);
          setConflict(publishError.code === 'CONFLICT' || publishError.status === 409);
        } finally {
          setBusy(false);
        }
      };

      return h(AwModal, {
        title: '发布产品',
        width: 'min(520px,96vw)',
        onClose: props.onClose,
        footer: h('div', { style: { display: 'flex', gap: '8px', flexWrap: 'wrap', justifyContent: 'flex-end' } },
          h(AwButton, { onClick: props.onClose, disabled: busy }, '取消'),
          h(AwButton, { variant: 'primary', onClick: submit, disabled: busy || channelId === '' },
            busy ? '发布中…' : '确认发布')),
      },
        h('div', { className: 'aw-form' },
          h('div', { className: 'aw-form-note' },
            '产品：' + String(product.name) + ' · 价格快照：' + awPricingText(product.pricing)),
          channels.length === 0
            ? h('div', { className: 'aw-form-note' }, h(AwInlineError, { message: '没有可用渠道，请先在「渠道」页确认适配器已启用。' }))
            : null,
          h(AwField, { label: '发布渠道', required: true, className: 'span-2' },
            h(AwSelect, { value: channelId, options: options, onChange: setChannelId, ariaLabel: '发布渠道' })),
          existing.length > 0
            ? h('div', { className: 'span-2' }, h(AwInlineError, {
              conflict: true,
              message: '该渠道已有「' + awLabel(AW_RELEASE_STATUSES, existing[0].status) + '」的记录。服务端会拒绝重复发布，请先到「发布」页下架。',
            }))
            : null,
          channel !== null && channel.mock === true
            ? h('div', { className: 'aw-form-note' }, '当前渠道是 mock 适配器，发布会写入模拟链接，不会触达真实市场。')
            : null,
          h(AwField, { label: '发布备注', className: 'span-2', hint: '可选，会写入发布记录' },
            h(AwTextarea, { value: notes, onChange: setNotes, rows: 2, maxLength: 300, placeholder: '例如：首发版本，定价 99 元' })),
          error !== '' ? h('div', { className: 'span-2' }, h(AwInlineError, { message: error, conflict: conflict })) : null));
    }

    function AwProductDrawer(props) {
      const store = props.store;
      const product = awFindProduct(store.state, props.productId);
      if (product === null) {
        return h(AwDrawer, { title: '产品不存在', subtitle: '可能已被删除', onClose: props.onClose },
          h(AwEmpty, { title: '找不到这个产品', text: '刷新后重试，或返回产品列表。' }));
      }
      const stats = awProductStats(store.state, product);
      const releases = awReleasesOfProduct(store.state, product.id)
        .slice()
        .sort((left, right) => String(right.createdAt || '').localeCompare(String(left.createdAt || '')));
      const tags = Array.isArray(product.tags) ? product.tags : [];
      const assets = Array.isArray(product.assets) ? product.assets : [];

      const remove = async () => {
        const confirmed = await store.confirm('删除产品「' + String(product.name) + '」？相关发布记录与收入会一并移除，操作不可恢复。', {
          title: '删除产品',
          confirmLabel: '删除',
        });
        if (!confirmed) return;
        const result = await store.call('/products/' + encodeURIComponent(product.id), { method: 'DELETE' }, '产品已删除');
        if (result !== null) props.onClose();
      };

      const releaseAction = async (release, action) => {
        if (action === 'unpublish') {
          const confirmed = await store.confirm('下架「' + String(release.productName || product.name) + '」在 ' + String(release.channelName || release.channelId) + ' 的发布？', {
            title: '下架发布',
            confirmLabel: '下架',
          });
          if (!confirmed) return;
        }
        const suffix = action === 'retry' ? '/retry' : '/unpublish';
        await store.call('/releases/' + encodeURIComponent(release.id) + suffix, { method: 'POST', body: {} },
          action === 'retry' ? '已重试发布' : '已下架');
      };

      const releaseRows = releases.map((release) => h('tr', { key: release.id },
        h('td', null,
          h('div', { className: 'aw-cell-main' }, release.channelName || release.channelId),
          h('div', { className: 'aw-cell-sub' }, '版本 ' + String(release.productVersion || '—'))),
        h('td', null, h(AwStatusChip, { domain: 'release', status: release.status })),
        h('td', { className: 'aw-hide-sm aw-mono' }, awDateTime(release.createdAt)),
        h('td', { className: 'actions' }, h('span', { className: 'aw-actions-row' },
          release.status === 'failed' ? h(AwButton, { size: 'sm', variant: 'link', onClick: () => releaseAction(release, 'retry') }, '重试') : null,
          release.status === 'published' || release.status === 'pending_review'
            ? h(AwButton, { size: 'sm', variant: 'link', onClick: () => releaseAction(release, 'unpublish') }, '下架')
            : null))));

      const releaseBlock = releases.length === 0
        ? h('div', { className: 'aw-field-hint' }, '还没有发布记录。')
        : h('div', { className: 'aw-table-wrap' },
          h('table', { className: 'aw-table', style: { minWidth: '0' } },
            h('thead', null, h('tr', null,
              h('th', null, '渠道'),
              h('th', null, '状态'),
              h('th', { className: 'aw-hide-sm' }, '时间'),
              h('th', { className: 'actions' }, '操作'))),
            h('tbody', null, releaseRows)));

      const assetItems = assets.map((asset, index) => {
        const value = String(asset.value === undefined ? '' : asset.value);
        const content = asset.kind === 'url'
          ? h('a', { href: value, target: '_blank', rel: 'noopener noreferrer' }, value)
          : h('span', { style: { overflowWrap: 'anywhere' } }, value);
        return h('li', { className: 'aw-asset-item', key: 'asset-' + String(index) },
          h(AwChip, null, awLabel({ url: '链接', file: '文件', text: '文本' }, asset.kind)),
          h('span', { className: 'aw-muted' }, asset.label || ''),
          content);
      });

      return h(AwDrawer, {
        title: product.name,
        subtitle: awLabel(AW_PRODUCT_TYPES, product.type) + ' · 版本 ' + String(product.version || '—'),
        onClose: props.onClose,
        footer: h('div', { style: { display: 'flex', gap: '8px', flexWrap: 'wrap', justifyContent: 'flex-end', width: '100%' } },
          h(AwButton, { variant: 'danger', icon: 'trash', onClick: remove }, '删除'),
          h('span', { style: { flex: 1 } }),
          h(AwButton, { icon: 'edit', onClick: props.onEdit }, '编辑'),
          h(AwButton, { variant: 'primary', icon: 'rocket', onClick: props.onPublish }, '发布')),
      },
        h('div', { className: 'aw-detail-block' },
          h('div', { className: 'aw-card-stats', style: { marginTop: 0 } },
            h('span', null, '发布 ', h('strong', null, String(stats.releases))),
            h('span', null, '已上架 ', h('strong', null, String(stats.published))),
            h('span', null, '收入 ', h('strong', null, awMoney(stats.revenue, product.pricing && product.pricing.currency)))),
          h('div', { className: 'aw-meta-row' },
            h(AwStatusChip, { domain: 'product', status: product.status }),
            h(AwChip, null, awPricingText(product.pricing)))),
        h('div', { className: 'aw-detail-block' },
          h(AwSectionHead, { title: '基本信息' }),
          h('dl', { className: 'aw-dl' },
            h('dt', null, '类型'), h('dd', null, awLabel(AW_PRODUCT_TYPES, product.type)),
            h('dt', null, '版本'), h('dd', null, String(product.version || '—')),
            h('dt', null, '创建时间'), h('dd', null, awDateTime(product.createdAt)),
            h('dt', null, '更新时间'), h('dd', null, awDateTime(product.updatedAt)))),
        product.description ? h('div', { className: 'aw-detail-block' },
          h(AwSectionHead, { title: '描述' }),
          h('div', { className: 'aw-detail-text' }, product.description)) : null,
        h('div', { className: 'aw-detail-block' },
          h(AwSectionHead, { title: '定价' }),
          h('dl', { className: 'aw-dl' },
            h('dt', null, '模式'), h('dd', null, awLabel(AW_PRICING_MODELS, product.pricing ? product.pricing.model : '')),
            h('dt', null, '金额'), h('dd', null, product.pricing ? awMoney(product.pricing.amount, product.pricing.currency) : '—'),
            h('dt', null, '周期'), h('dd', null, product.pricing && product.pricing.interval ? awCycleLabel(product.pricing.interval) : '—'))),
        tags.length > 0 ? h('div', { className: 'aw-detail-block' },
          h(AwSectionHead, { title: '标签' }),
          h('div', { className: 'aw-tags' }, tags.map((tag, index) => h(AwChip, { key: 'tag-' + String(index) }, tag)))) : null,
        h('div', { className: 'aw-detail-block' },
          h(AwSectionHead, { title: '资产' }),
          assets.length === 0 ? h('div', { className: 'aw-field-hint' }, '没有登记资产。')
            : h('ul', { className: 'aw-asset-list' }, assetItems)),
        h('div', { className: 'aw-detail-block' },
          h(AwSectionHead, { title: '发布记录', hint: String(releases.length) + ' 条' }),
          releaseBlock));
    }

    function AwProductsView(props) {
      const store = props.store;
      const products = awStateProducts(store.state);
      const [query, setQuery] = useState('');
      const [typeFilter, setTypeFilter] = useState('');
      const [statusFilter, setStatusFilter] = useState('');
      const [sort, setSort] = useState('updated');
      const [detailId, setDetailId] = useState(null);
      const [form, setForm] = useState(null);
      const [publishId, setPublishId] = useState(null);

      const filtered = useMemo(() => {
        const keyword = query.trim().toLowerCase();
        const list = products.filter((product) => {
          if (typeFilter !== '' && product.type !== typeFilter) return false;
          if (statusFilter !== '' && product.status !== statusFilter) return false;
          if (keyword === '') return true;
          const haystack = [product.name, product.description, Array.isArray(product.tags) ? product.tags.join(' ') : '']
            .join(' ')
            .toLowerCase();
          return haystack.indexOf(keyword) !== -1;
        });
        list.sort((left, right) => {
          if (sort === 'name') return String(left.name || '').localeCompare(String(right.name || ''), 'zh-CN');
          if (sort === 'revenue') return awProductStats(store.state, right).revenue - awProductStats(store.state, left).revenue;
          if (sort === 'created') return String(right.createdAt || '').localeCompare(String(left.createdAt || ''));
          return String(right.updatedAt || '').localeCompare(String(left.updatedAt || ''));
        });
        return list;
      }, [products, query, typeFilter, statusFilter, sort, store.state]);

      const removeProduct = async (product) => {
        const confirmed = await store.confirm('删除产品「' + String(product.name) + '」？相关发布记录与收入会一并移除，操作不可恢复。', {
          title: '删除产品',
          confirmLabel: '删除',
        });
        if (!confirmed) return;
        const result = await store.call('/products/' + encodeURIComponent(product.id), { method: 'DELETE' }, '产品已删除');
        if (result !== null && detailId === product.id) setDetailId(null);
      };

      const typeOptions = [{ value: '', label: '全部类型' }].concat(Object.keys(AW_PRODUCT_TYPES).map((key) => ({ value: key, label: AW_PRODUCT_TYPES[key] })));
      const statusOptions = [{ value: '', label: '全部状态' }].concat(Object.keys(AW_PRODUCT_STATUSES).map((key) => ({ value: key, label: AW_PRODUCT_STATUSES[key] })));
      const sortOptions = [
        { value: 'updated', label: '最近更新' },
        { value: 'revenue', label: '收入从高到低' },
        { value: 'name', label: '名称' },
        { value: 'created', label: '创建时间' },
      ];

      const cards = filtered.map((product) => {
        const stats = awProductStats(store.state, product);
        const tags = Array.isArray(product.tags) ? product.tags.slice(0, 5) : [];
        const title = h('button', {
          type: 'button',
          className: 'aw-card-title',
          onClick: () => setDetailId(product.id),
          style: {
            appearance: 'none',
            border: 0,
            background: 'transparent',
            padding: 0,
            textAlign: 'left',
            color: 'inherit',
            fontFamily: 'inherit',
            cursor: 'pointer',
            minWidth: 0,
            overflowWrap: 'anywhere',
          },
        }, product.name);
        return h('article', { className: 'aw-card', key: product.id },
          h('div', { className: 'aw-card-head' }, title, h(AwStatusChip, { domain: 'product', status: product.status })),
          h('div', { className: 'aw-meta-row' },
            h(AwChip, null, awLabel(AW_PRODUCT_TYPES, product.type)),
            h(AwChip, null, 'v' + String(product.version || '1.0.0')),
            h(AwChip, { tone: 'info' }, awPricingText(product.pricing))),
          product.description ? h('div', { className: 'aw-desc' }, product.description) : null,
          h('div', { className: 'aw-card-stats' },
            h('span', null, '发布 ', h('strong', null, String(stats.releases))),
            h('span', null, '已上架 ', h('strong', null, String(stats.published))),
            h('span', null, '收入 ', h('strong', null, awMoney(stats.revenue, product.pricing && product.pricing.currency)))),
          tags.length > 0 ? h('div', { className: 'aw-tags' }, tags.map((tag, index) => h(AwChip, { key: 'tag-' + String(index) }, tag))) : null,
          h('div', { className: 'aw-card-actions' },
            h(AwButton, { size: 'sm', onClick: () => setDetailId(product.id) }, '详情'),
            h(AwButton, { size: 'sm', icon: 'edit', onClick: () => setForm({ mode: 'edit', product: product }) }, '编辑'),
            h(AwButton, { size: 'sm', icon: 'rocket', variant: 'primary', onClick: () => setPublishId(product.id) }, '发布'),
            h(AwButton, { size: 'sm', variant: 'danger', onClick: () => removeProduct(product) }, '删除')));
      });

      const clearing = () => {
        setQuery('');
        setTypeFilter('');
        setStatusFilter('');
      };

      const empty = products.length === 0
        ? h(AwEmpty, { title: '还没有产品', text: '登记第一个 AI 产品，然后选择渠道发布。',
          children: h(AwButton, { variant: 'primary', icon: 'plus', onClick: () => setForm({ mode: 'create', product: null }) }, '新建产品') })
        : h(AwEmpty, { title: '没有匹配的产品', text: '调整搜索关键词或筛选条件。',
          children: h(AwButton, { size: 'sm', onClick: clearing }, '清除筛选') });

      return h('div', { className: 'aw-content' },
        h('div', { className: 'aw-toolbar' },
          h('div', { className: 'aw-search' },
            h(AwIcon, { name: 'search', size: 14 }),
            h('input', {
              className: 'aw-input',
              type: 'search',
              value: query,
              placeholder: '搜索名称、描述、标签',
              'aria-label': '搜索产品',
              onChange: (event) => setQuery(event.target.value),
            })),
          h('select', {
            className: 'aw-select',
            style: { width: '136px' },
            value: typeFilter,
            'aria-label': '按类型筛选',
            onChange: (event) => setTypeFilter(event.target.value),
          }, typeOptions.map((option) => h('option', { key: option.value, value: option.value }, option.label))),
          h('select', {
            className: 'aw-select',
            style: { width: '124px' },
            value: statusFilter,
            'aria-label': '按状态筛选',
            onChange: (event) => setStatusFilter(event.target.value),
          }, statusOptions.map((option) => h('option', { key: option.value, value: option.value }, option.label))),
          h('select', {
            className: 'aw-select',
            style: { width: '142px' },
            value: sort,
            'aria-label': '排序方式',
            onChange: (event) => setSort(event.target.value),
          }, sortOptions.map((option) => h('option', { key: option.value, value: option.value }, option.label))),
          h('span', { className: 'aw-toolbar-spacer' }),
          h(AwButton, { variant: 'primary', icon: 'plus', onClick: () => setForm({ mode: 'create', product: null }) }, '新建产品')),
        h('div', { className: 'aw-section-hint', style: { marginBottom: '10px' } },
          '共 ' + String(products.length) + ' 个产品' + (filtered.length !== products.length ? ' · 当前显示 ' + String(filtered.length) + ' 个' : '')),
        filtered.length === 0 ? empty : h('div', { className: 'aw-product-grid' }, cards),
        detailId !== null ? h(AwProductDrawer, {
          store: store,
          productId: detailId,
          onClose: () => setDetailId(null),
          onEdit: () => {
            const product = awFindProduct(store.state, detailId);
            if (product !== null) {
              setDetailId(null);
              setForm({ mode: 'edit', product: product });
            }
          },
          onPublish: () => setPublishId(detailId),
        }) : null,
        form !== null ? h(AwProductFormModal, {
          store: store,
          mode: form.mode,
          product: form.product,
          onClose: () => setForm(null),
        }) : null,
        publishId !== null && awFindProduct(store.state, publishId) !== null ? h(AwPublishModal, {
          store: store,
          product: awFindProduct(store.state, publishId),
          onClose: () => setPublishId(null),
        }) : null);
    }

﻿    // ---------------------------------------------------------------------
    // 发布记录：状态、重试、下架
    // ---------------------------------------------------------------------
    function AwReleasesView(props) {
      const store = props.store;
      const releases = awStateReleases(store.state);
      const channels = awStateChannels(store.state);
      const [status, setStatus] = useState('');
      const [channelId, setChannelId] = useState('');
      const [query, setQuery] = useState('');
      const [busyId, setBusyId] = useState('');
      const [actionError, setActionError] = useState('');

      const counts = useMemo(() => {
        const map = {};
        for (let index = 0; index < releases.length; index += 1) {
          const key = releases[index].status || 'unknown';
          map[key] = (map[key] || 0) + 1;
        }
        return map;
      }, [releases]);

      const filtered = useMemo(() => {
        const keyword = query.trim().toLowerCase();
        return releases.filter((release) => {
          if (status !== '' && release.status !== status) return false;
          if (channelId !== '' && release.channelId !== channelId) return false;
          if (keyword === '') return true;
          return [release.productName, release.productId, release.channelName, release.channelId, release.notes]
            .join(' ')
            .toLowerCase()
            .indexOf(keyword) !== -1;
        }).sort((left, right) => String(right.createdAt || '').localeCompare(String(left.createdAt || '')));
      }, [releases, status, channelId, query]);

      const act = async (release, action) => {
        if (action === 'unpublish') {
          const confirmed = await store.confirm('下架「' + String(release.productName || release.productId) + '」在 ' + String(release.channelName || release.channelId) + ' 的发布？下架后可重新发布。', {
            title: '下架发布',
            confirmLabel: '下架',
          });
          if (!confirmed) return;
        }
        setActionError('');
        setBusyId(release.id);
        const suffix = action === 'retry' ? '/retry' : '/unpublish';
        const result = await store.call('/releases/' + encodeURIComponent(release.id) + suffix, { method: 'POST', body: {} },
          action === 'retry' ? '已重新提交发布' : '已下架');
        if (result === null) setActionError('操作失败，请稍后重试。');
        setBusyId('');
      };

      const rows = filtered.map((release) => {
        const price = release.price !== null && release.price !== undefined
          ? awPricingText(release.price)
          : '—';
        const note = release.notes ? String(release.notes) : (release.message ? String(release.message) : '');
        return h('tr', { key: release.id },
          h('td', null,
            h('div', { className: 'aw-cell-main' }, release.productName || release.productId),
            h('div', { className: 'aw-cell-sub' }, '版本 ' + String(release.productVersion || '—'))),
          h('td', null,
            h('div', { className: 'aw-inline' },
              h('span', null, release.channelName || release.channelId),
              release.externalUrl ? h('a', {
                className: 'aw-muted',
                href: release.externalUrl,
                target: '_blank',
                rel: 'noopener noreferrer',
                'aria-label': '打开外部发布链接',
                title: '打开外部发布链接',
                style: { display: 'inline-flex' },
              }, h(AwIcon, { name: 'external', size: 12 })) : null),
            release.externalId ? h('div', { className: 'aw-cell-sub' }, release.externalId) : null),
          h('td', null, h(AwStatusChip, { domain: 'release', status: release.status })),
          h('td', { className: 'num aw-mono' }, price),
          h('td', { className: 'aw-hide-sm aw-mono' }, awDateTime(release.publishedAt || release.createdAt)),
          h('td', { className: 'aw-hide-sm' },
            h('div', { style: { maxWidth: '220px', overflowWrap: 'anywhere', fontSize: '12px' }, className: release.status === 'failed' ? 'aw-muted' : '' },
              note === '' ? '—' : note)),
          h('td', { className: 'actions' },
            h('span', { className: 'aw-actions-row' },
              release.status === 'failed' ? h(AwButton, {
                size: 'sm',
                icon: 'refresh',
                disabled: busyId === release.id,
                onClick: () => act(release, 'retry'),
              }, busyId === release.id ? '重试中…' : '重试') : null,
              release.status === 'published' || release.status === 'pending_review' ? h(AwButton, {
                size: 'sm',
                variant: 'danger',
                disabled: busyId === release.id,
                onClick: () => act(release, 'unpublish'),
              }, '下架') : null,
              release.status !== 'failed' && release.status !== 'published' && release.status !== 'pending_review'
                ? h('span', { className: 'aw-muted', style: { fontSize: '12px' } }, '—')
                : null)));
      });

      const statusOptions = [{ value: '', label: '全部状态' }].concat(Object.keys(AW_RELEASE_STATUSES).map((key) => ({
        value: key,
        label: AW_RELEASE_STATUSES[key] + '（' + String(counts[key] || 0) + '）',
      })));
      const channelOptions = [{ value: '', label: '全部渠道' }].concat(channels.map((channel) => ({ value: channel.id, label: channel.name })));

      const empty = releases.length === 0
        ? h(AwEmpty, { title: '还没有发布记录', text: '到「产品」页选择产品并点击发布，记录会出现在这里。' })
        : h(AwEmpty, { title: '没有匹配的发布记录', text: '调整状态、渠道或搜索条件。' });

      return h('div', { className: 'aw-content' },
        h('div', { className: 'aw-toolbar' },
          h('div', { className: 'aw-search' },
            h(AwIcon, { name: 'search', size: 14 }),
            h('input', {
              className: 'aw-input',
              type: 'search',
              value: query,
              placeholder: '搜索产品、渠道、备注',
              'aria-label': '搜索发布记录',
              onChange: (event) => setQuery(event.target.value),
            })),
          h('select', {
            className: 'aw-select',
            style: { width: '158px' },
            value: status,
            'aria-label': '按发布状态筛选',
            onChange: (event) => setStatus(event.target.value),
          }, statusOptions.map((option) => h('option', { key: option.value, value: option.value }, option.label))),
          h('select', {
            className: 'aw-select',
            style: { width: '150px' },
            value: channelId,
            'aria-label': '按渠道筛选',
            onChange: (event) => setChannelId(event.target.value),
          }, channelOptions.map((option) => h('option', { key: option.value, value: option.value }, option.label))),
          h('span', { className: 'aw-toolbar-spacer' }),
          h(AwButton, { icon: 'refresh', onClick: () => store.refresh() }, '刷新')),
        h('div', { className: 'aw-meta-row', style: { marginBottom: '12px' } },
          h(AwChip, null, '全部 ' + String(releases.length)),
          Object.keys(AW_RELEASE_STATUSES).map((key) => h(AwChip, {
            key: key,
            tone: awStatusTone('release', key),
          }, AW_RELEASE_STATUSES[key] + ' ' + String(counts[key] || 0)))),
        actionError !== '' ? h(AwInlineError, { message: actionError }) : null,
        filtered.length === 0
          ? empty
          : h('div', { className: 'aw-table-wrap' },
            h('table', { className: 'aw-table' },
              h('thead', null, h('tr', null,
                h('th', null, '产品'),
                h('th', null, '渠道'),
                h('th', null, '状态'),
                h('th', { className: 'num' }, '价格'),
                h('th', { className: 'aw-hide-sm' }, '时间'),
                h('th', { className: 'aw-hide-sm' }, '备注 / 消息'),
                h('th', { className: 'actions' }, '操作'))),
              h('tbody', null, rows))),
        h('div', { className: 'aw-section-hint', style: { marginTop: '8px' } },
          '共 ' + String(filtered.length) + ' 条 · 失败记录可重试，已发布记录可下架后重新发布。'));
    }

﻿    // ---------------------------------------------------------------------
    // 渠道：适配器自动发现结果、能力、收入同步
    // ---------------------------------------------------------------------
    function AwChannelsView(props) {
      const store = props.store;
      const channels = awStateChannels(store.state);
      const currency = awCurrencyOf(store.state);
      const [busyId, setBusyId] = useState('');
      const [error, setError] = useState('');
      const enabledCount = channels.filter((channel) => channel.enabled !== false).length;
      const mockCount = channels.filter((channel) => channel.mock === true).length;

      const sync = async (channel) => {
        setError('');
        setBusyId(channel.id);
        try {
          const payload = await awApi('/channels/' + encodeURIComponent(channel.id) + '/sync', { method: 'POST', body: {} });
          const added = Number(payload !== null && payload.added !== undefined ? payload.added : 0);
          const revenue = Number(payload !== null && payload.revenue !== undefined ? payload.revenue : 0);
          store.toast(added > 0
            ? '同步完成：新增 ' + String(added) + ' 笔收入，合计 ' + awMoney(revenue, currency)
            : '同步完成：暂无新收入', 'success');
          await store.refresh();
        } catch (syncError) {
          const text = awErrorText(syncError);
          setError(text);
          store.toast(text, 'error');
        } finally {
          setBusyId('');
        }
      };

      const cards = channels.map((channel) => {
        const monetization = Array.isArray(channel.monetization) ? channel.monetization : [];
        const capabilities = Array.isArray(channel.capabilities) ? channel.capabilities : [];
        const canSync = capabilities.indexOf('revenue_sync') !== -1;
        const configKeys = channel.config !== null && typeof channel.config === 'object' ? Object.keys(channel.config) : [];
        return h('article', { className: 'aw-card', key: channel.id },
          h('div', { className: 'aw-card-head' },
            h('div', { style: { minWidth: 0 } },
              h('div', { className: 'aw-card-title' }, channel.name || channel.id),
              h('div', { className: 'aw-cell-sub' }, String(channel.id))),
            h('div', { className: 'aw-meta-row', style: { marginTop: 0, justifyContent: 'flex-end' } },
              h(AwChip, { tone: channel.enabled === false ? 'warn' : 'ok' }, channel.enabled === false ? '已停用' : '已启用'),
              channel.mock === true ? h(AwChip, { tone: 'warn' }, '模拟') : h(AwChip, { tone: 'ok' }, '真实'),
              h(AwChip, null, channel.builtin === true ? '内置' : '外部'))),
          channel.description ? h('div', { className: 'aw-desc' }, channel.description) : null,
          h('div', { className: 'aw-meta-row' },
            h(AwChip, { tone: 'info' }, awLabel(AW_CHANNEL_KINDS, channel.kind)),
            monetization.map((model) => h(AwChip, { key: model }, awLabel(AW_PRICING_MODELS, model))),
            capabilities.map((capability) => h(AwChip, {
              key: capability,
              tone: capability === 'revenue_sync' ? 'ok' : null,
            }, capability === 'publish' ? '可发布' : capability === 'revenue_sync' ? '可同步收入' : capability))),
          h('div', { className: 'aw-card-stats' },
            h('span', null, '发布 ', h('strong', null, String(Number(channel.releaseCount) || 0))),
            h('span', null, '已上架 ', h('strong', null, String(Number(channel.publishedCount) || 0))),
            h('span', null, '收入 ', h('strong', null, awMoney(Number(channel.revenue) || 0, currency)))),
          h('div', { className: 'aw-card-sub' },
            '最近发布：' + awDateTime(channel.lastPublishedAt) + ' · 配置覆盖 ' + String(configKeys.length) + ' 项'),
          h('div', { className: 'aw-card-actions' },
            h(AwButton, {
              size: 'sm',
              icon: 'sync',
              disabled: !canSync || busyId === channel.id || channel.enabled === false,
              onClick: () => sync(channel),
              title: !canSync ? '该渠道不支持收入同步' : (channel.enabled === false ? '渠道已停用' : '同步收入'),
            }, busyId === channel.id ? '同步中…' : '同步收入'),
            !canSync ? h('span', { className: 'aw-muted', style: { fontSize: '12px' } }, '该适配器未提供 revenue_sync') : null,
            channel.mock !== true && channel.enabled !== false ? h(AwChip, { tone: 'warn' }, '真实渠道需配置密钥') : null));
      });

      return h('div', { className: 'aw-content' },
        h('div', { className: 'aw-toolbar' },
          h('div', { className: 'aw-section-title' }, '渠道适配器'),
          h('span', { className: 'aw-section-hint' },
            String(channels.length) + ' 个 · 启用 ' + String(enabledCount) + ' 个 · 模拟 ' + String(mockCount) + ' 个'),
          h('span', { className: 'aw-toolbar-spacer' }),
          h(AwButton, { icon: 'refresh', onClick: () => store.refresh() }, '刷新')),
        error !== '' ? h(AwInlineError, { message: error }) : null,
        channels.length === 0
          ? h(AwEmpty, { title: '还没有发现渠道', text: '把 *.adapter.mjs 放进 lib/adapters/ 或 AIWB_ADAPTER_DIR，刷新后会自动出现。' })
          : h('div', { className: 'aw-grid-2' }, cards),
        h('div', { className: 'aw-section-hint', style: { marginTop: '10px' } },
          '渠道由适配器自动发现，不存表；禁用/配置覆盖保存在 data.json 的 channels 字段。'));
    }

﻿    // ---------------------------------------------------------------------
    // 候选渠道 + 渠道建议（gap 分析、排序、一键加入候选）
    // ---------------------------------------------------------------------
    const AW_CANDIDATE_KINDS = ['marketplace', 'community', 'direct', 'subscription', 'api'];

    function AwCandidateFormModal(props) {
      const store = props.store;
      const candidate = props.candidate;
      const editing = props.mode === 'edit' && candidate !== null && candidate !== undefined;
      const [name, setName] = useState(editing ? String(candidate.name || '') : '');
      const [url, setUrl] = useState(editing ? String(candidate.url || '') : '');
      const [kind, setKind] = useState(editing && candidate.kind ? candidate.kind : 'marketplace');
      const [audience, setAudience] = useState(editing ? String(candidate.audience || '') : '');
      const [monetization, setMonetization] = useState(editing && Array.isArray(candidate.monetization) ? candidate.monetization.slice() : []);
      const [score, setScore] = useState(editing && candidate.score !== undefined ? String(candidate.score) : '3');
      const [statusValue, setStatusValue] = useState(editing && candidate.status ? candidate.status : 'new');
      const [note, setNote] = useState(editing ? String(candidate.note || '') : '');
      const [error, setError] = useState('');
      const [busy, setBusy] = useState(false);

      const toggleMonetization = (model) => {
        setMonetization((current) => current.indexOf(model) === -1
          ? current.concat([model])
          : current.filter((item) => item !== model));
      };

      const submit = async () => {
        if (awTrim(name) === '') {
          setError('候选名称必填。');
          return;
        }
        if (url.trim() !== '' && !/^https?:\/\/\S+$/i.test(url.trim())) {
          setError('链接需要以 http:// 或 https:// 开头。');
          return;
        }
        const scoreNumber = Number(score);
        if (!Number.isFinite(scoreNumber) || scoreNumber < 0 || scoreNumber > AW_SCORE_MAX) {
          setError('评分需要在 0–' + String(AW_SCORE_MAX) + ' 之间。');
          return;
        }
        setBusy(true);
        setError('');
        const body = {
          name: name.trim(),
          url: url.trim(),
          kind: kind,
          audience: audience.trim(),
          monetization: monetization,
          score: scoreNumber,
          note: note.trim(),
        };
        if (editing) body.status = statusValue;
        try {
          if (editing) {
            await awApi('/candidates/' + encodeURIComponent(candidate.id), { method: 'PATCH', body: body });
            store.toast('候选渠道已保存', 'success');
          } else {
            await awApi('/candidates', { method: 'POST', body: body });
            store.toast('候选渠道已添加', 'success');
          }
          await store.refresh();
          props.onClose();
        } catch (submitError) {
          setError(awErrorText(submitError));
        } finally {
          setBusy(false);
        }
      };

      return h(AwModal, {
        title: editing ? '编辑候选渠道' : '添加候选渠道',
        width: 'min(600px,96vw)',
        onClose: props.onClose,
        footer: h('div', { style: { display: 'flex', gap: '8px', flexWrap: 'wrap', justifyContent: 'flex-end' } },
          h(AwButton, { onClick: props.onClose, disabled: busy }, '取消'),
          h(AwButton, { variant: 'primary', onClick: submit, disabled: busy }, busy ? '保存中…' : (editing ? '保存修改' : '添加候选'))),
      },
        h('div', { className: 'aw-form' },
          h(AwField, { label: '名称', required: true, className: 'span-2' },
            h(AwInput, { value: name, onChange: setName, maxLength: 80, placeholder: '例如：少数派 Matrix' })),
          h(AwField, { label: '链接' },
            h(AwInput, { value: url, onChange: setUrl, placeholder: 'https://example.com', maxLength: 300 })),
          h(AwField, { label: '渠道类型' },
            h(AwSelect, {
              value: kind,
              options: AW_CANDIDATE_KINDS.map((key) => ({ value: key, label: awLabel(AW_CHANNEL_KINDS, key) })),
              onChange: setKind,
              ariaLabel: '候选渠道类型',
            })),
          h(AwField, { label: '受众', className: 'span-2' },
            h(AwInput, { value: audience, onChange: setAudience, maxLength: 120, placeholder: '谁会在这里看到产品？' })),
          h('div', { className: 'aw-field span-2' },
            h('span', { className: 'aw-field-label' }, '支持变现方式'),
            h('div', { className: 'aw-meta-row' },
              Object.keys(AW_PRICING_MODELS).map((model) => h('label', { key: model, className: 'aw-check' },
                h('input', {
                  type: 'checkbox',
                  checked: monetization.indexOf(model) !== -1,
                  onChange: () => toggleMonetization(model),
                }),
                AW_PRICING_MODELS[model])))),
          h(AwField, { label: '评分', hint: '0–5 分' },
            h(AwSelect, {
              value: score,
              options: [0, 1, 2, 3, 4, 5].map((value) => ({ value: String(value), label: String(value) + ' 分' })),
              onChange: setScore,
              ariaLabel: '候选评分',
            })),
          editing ? h(AwField, { label: '状态' },
            h(AwSelect, {
              value: statusValue,
              options: Object.keys(AW_CANDIDATE_STATUSES).map((key) => ({ value: key, label: AW_CANDIDATE_STATUSES[key] })),
              onChange: setStatusValue,
              ariaLabel: '候选状态',
            })) : null,
          h(AwField, { label: '备注', className: 'span-2' },
            h(AwTextarea, { value: note, onChange: setNote, rows: 2, maxLength: 400, placeholder: '为什么值得试？有什么限制？' })),
          error !== '' ? h('div', { className: 'span-2' }, h(AwInlineError, { message: error })) : null));
    }

    function AwSuggestionPanel(props) {
      const store = props.store;
      const products = awStateProducts(store.state);
      const [productId, setProductId] = useState('');
      const [data, setData] = useState(null);
      const [loading, setLoading] = useState(true);
      const [error, setError] = useState('');
      const [attempt, setAttempt] = useState(0);
      const [promoted, setPromoted] = useState([]);
      const [busyKey, setBusyKey] = useState('');

      useEffect(() => {
        let cancelled = false;
        setLoading(true);
        setError('');
        const query = productId === '' ? '' : '?productId=' + encodeURIComponent(productId);
        awApi('/suggestions' + query).then((payload) => {
          if (cancelled) return;
          setData(payload);
        }).catch((fetchError) => {
          if (cancelled) return;
          setError(awErrorText(fetchError));
        }).finally(() => {
          if (!cancelled) setLoading(false);
        });
        return () => {
          cancelled = true;
        };
      }, [productId, attempt]);

      const promote = async (item) => {
        const key = String(item.name) + '|' + String(item.url || '');
        setBusyKey(key);
        try {
          await awApi('/candidates', {
            method: 'POST',
            body: {
              name: item.name,
              url: item.url || '',
              kind: item.kind || 'community',
              audience: '',
              monetization: Array.isArray(item.monetization) ? item.monetization : [],
              score: Number(item.score) || 0,
              note: item.reason ? String(item.reason) : '',
            },
          });
          setPromoted((current) => current.concat([key]));
          store.toast('已加入候选：' + String(item.name), 'success');
          await store.refresh();
        } catch (promoteError) {
          store.toast(awErrorText(promoteError), 'error');
        } finally {
          setBusyKey('');
        }
      };

      const basedOn = data !== null && data.basedOn !== null && typeof data.basedOn === 'object' ? data.basedOn : null;
      const gaps = data !== null && Array.isArray(data.gaps) ? data.gaps : [];
      const items = data !== null && Array.isArray(data.items) ? data.items.slice() : [];
      items.sort((left, right) => Number(right.score || 0) - Number(left.score || 0));
      const productOptions = [{ value: '', label: '全部产品' }].concat(products.map((product) => ({ value: product.id, label: product.name })));

      let body;
      if (loading) {
        body = h(AwLoading, { text: '正在分析渠道缺口…' });
      } else if (error !== '') {
        body = h('div', null,
          h(AwInlineError, { message: '读取渠道建议失败：' + error }),
          h(AwButton, { size: 'sm', onClick: () => setAttempt((current) => current + 1) }, '重试'));
      } else {
        body = h('div', null,
          basedOn !== null ? h('div', { className: 'aw-meta-row', style: { marginBottom: '8px' } },
            basedOn.productType ? h(AwChip, { tone: 'info' }, '产品类型：' + awLabel(AW_PRODUCT_TYPES, basedOn.productType)) : null,
            Array.isArray(basedOn.existingChannels) && basedOn.existingChannels.length > 0
              ? h(AwChip, null, '已覆盖：' + basedOn.existingChannels.join('、'))
              : h(AwChip, null, '尚未覆盖任何渠道')) : null,
          h('div', { className: 'aw-meta-row', style: { marginBottom: '10px' } },
            h('span', { className: 'aw-section-hint' }, '缺口'),
            gaps.length === 0
              ? h(AwChip, { tone: 'ok' }, '主要渠道类型已覆盖')
              : gaps.map((gap, index) => h(AwChip, { key: 'gap-' + String(index), tone: 'warn' }, gap))),
          items.length === 0
            ? h(AwEmpty, { title: '暂无建议', text: '先登记产品，系统会按产品类型和已覆盖渠道给出建议。' })
            : items.map((item, index) => {
              const key = String(item.name) + '|' + String(item.url || '');
              const isPromoted = promoted.indexOf(key) !== -1;
              return h('div', { className: 'aw-suggest-row', key: key + '-' + String(index) },
                h('div', { className: 'aw-rank', 'aria-hidden': 'true' }, '#' + String(index + 1)),
                h('div', { style: { minWidth: 0 } },
                  h('div', { className: 'aw-suggest-name' }, item.name),
                  h('div', { className: 'aw-meta-row', style: { marginTop: '3px' } },
                    item.kind ? h(AwChip, null, awLabel(AW_CHANNEL_KINDS, item.kind)) : null,
                    (Array.isArray(item.monetization) ? item.monetization : []).map((model) => h(AwChip, { key: model }, awLabel(AW_PRICING_MODELS, model))),
                    h(AwChip, { tone: item.source === 'adapter' ? 'ok' : null }, item.source === 'adapter' ? '已有适配器' : item.source === 'candidate' ? '候选池' : '规则建议')),
                  item.url ? h('a', { className: 'aw-link', href: item.url, target: '_blank', rel: 'noopener noreferrer', style: { fontSize: '12px' } }, item.url) : null,
                  item.reason ? h('div', { className: 'aw-suggest-reason' }, item.reason) : null),
                h('div', { className: 'aw-suggest-side' },
                  h(AwScore, { score: item.score }),
                  h(AwButton, {
                    size: 'sm',
                    variant: isPromoted ? 'link' : 'primary',
                    disabled: isPromoted || busyKey === key,
                    onClick: () => promote(item),
                  }, isPromoted ? '已加入' : (busyKey === key ? '加入中…' : '加入候选'))));
            }));
      }

      return h('div', { className: 'aw-card aw-section' },
        h(AwSectionHead, {
          title: '渠道建议',
          hint: '按规则 + 适配器 + 候选池排序',
          action: h(AwSelect, {
            value: productId,
            options: productOptions,
            onChange: setProductId,
            ariaLabel: '选择用于分析的产品',
            className: 'aw-select',
          }),
        }),
        body);
    }

    function AwCandidatesView(props) {
      const store = props.store;
      const candidates = awStateCandidates(store.state);
      const [statusFilter, setStatusFilter] = useState('');
      const [query, setQuery] = useState('');
      const [form, setForm] = useState(null);
      const [busyId, setBusyId] = useState('');

      const filtered = useMemo(() => {
        const keyword = query.trim().toLowerCase();
        return candidates.filter((candidate) => {
          if (statusFilter !== '' && candidate.status !== statusFilter) return false;
          if (keyword === '') return true;
          return [candidate.name, candidate.url, candidate.audience, candidate.note, Array.isArray(candidate.monetization) ? candidate.monetization.join(' ') : '']
            .join(' ')
            .toLowerCase()
            .indexOf(keyword) !== -1;
        }).sort((left, right) => Number(right.score || 0) - Number(left.score || 0));
      }, [candidates, statusFilter, query]);

      const setStatus = async (candidate, statusValue) => {
        setBusyId(candidate.id);
        const result = await store.call('/candidates/' + encodeURIComponent(candidate.id), {
          method: 'PATCH',
          body: { status: statusValue },
        }, '已标记为「' + awLabel(AW_CANDIDATE_STATUSES, statusValue) + '」');
        void result;
        setBusyId('');
      };

      const remove = async (candidate) => {
        const confirmed = await store.confirm('删除候选渠道「' + String(candidate.name) + '」？', {
          title: '删除候选',
          confirmLabel: '删除',
        });
        if (!confirmed) return;
        setBusyId(candidate.id);
        await store.call('/candidates/' + encodeURIComponent(candidate.id), { method: 'DELETE' }, '候选已删除');
        setBusyId('');
      };

      const cards = filtered.map((candidate) => {
        const monetization = Array.isArray(candidate.monetization) ? candidate.monetization : [];
        return h('article', { className: 'aw-card', key: candidate.id },
          h('div', { className: 'aw-card-head' },
            h('div', { style: { minWidth: 0 } },
              h('div', { className: 'aw-card-title' }, candidate.name),
              h('div', { className: 'aw-cell-sub' }, awLabel(AW_CHANNEL_KINDS, candidate.kind))),
            h(AwStatusChip, { domain: 'candidate', status: candidate.status })),
          candidate.audience ? h('div', { className: 'aw-card-sub' }, '受众：' + candidate.audience) : null,
          h('div', { className: 'aw-meta-row' },
            h(AwScore, { score: candidate.score }),
            monetization.map((model) => h(AwChip, { key: model }, awLabel(AW_PRICING_MODELS, model))),
            candidate.url ? h('a', {
              className: 'aw-link',
              href: candidate.url,
              target: '_blank',
              rel: 'noopener noreferrer',
              style: { fontSize: '12px' },
            }, '打开链接') : null),
          candidate.note ? h('div', { className: 'aw-desc' }, candidate.note) : null,
          h('div', { className: 'aw-card-actions' },
            candidate.status !== 'accepted' ? h(AwButton, {
              size: 'sm',
              variant: 'primary',
              disabled: busyId === candidate.id,
              onClick: () => setStatus(candidate, 'accepted'),
            }, '采纳') : null,
            candidate.status !== 'rejected' ? h(AwButton, {
              size: 'sm',
              variant: 'link',
              disabled: busyId === candidate.id,
              onClick: () => setStatus(candidate, 'rejected'),
            }, '忽略') : null,
            h(AwButton, { size: 'sm', icon: 'edit', onClick: () => setForm({ mode: 'edit', candidate: candidate }) }, '编辑'),
            h(AwButton, { size: 'sm', variant: 'danger', disabled: busyId === candidate.id, onClick: () => remove(candidate) }, '删除')));
      });

      const statusOptions = [{ value: '', label: '全部状态' }].concat(Object.keys(AW_CANDIDATE_STATUSES).map((key) => ({
        value: key,
        label: AW_CANDIDATE_STATUSES[key],
      })));

      return h('div', { className: 'aw-content' },
        h(AwSuggestionPanel, { store: store }),
        h('div', { className: 'aw-toolbar' },
          h('div', { className: 'aw-search' },
            h(AwIcon, { name: 'search', size: 14 }),
            h('input', {
              className: 'aw-input',
              type: 'search',
              value: query,
              placeholder: '搜索候选、受众、备注',
              'aria-label': '搜索候选渠道',
              onChange: (event) => setQuery(event.target.value),
            })),
          h('select', {
            className: 'aw-select',
            style: { width: '132px' },
            value: statusFilter,
            'aria-label': '按候选状态筛选',
            onChange: (event) => setStatusFilter(event.target.value),
          }, statusOptions.map((option) => h('option', { key: option.value, value: option.value }, option.label))),
          h('span', { className: 'aw-toolbar-spacer' }),
          h(AwButton, { variant: 'primary', icon: 'plus', onClick: () => setForm({ mode: 'create', candidate: null }) }, '添加候选')),
        h('div', { className: 'aw-section-hint', style: { marginBottom: '10px' } },
          '共 ' + String(candidates.length) + ' 个候选' + (filtered.length !== candidates.length ? ' · 当前显示 ' + String(filtered.length) + ' 个' : '')),
        filtered.length === 0
          ? h(AwEmpty, {
            title: candidates.length === 0 ? '还没有候选渠道' : '没有匹配的候选',
            text: candidates.length === 0 ? '可从上方建议一键加入，或手动添加社区、市场平台。' : '调整搜索或状态筛选。',
          })
          : h('div', { className: 'aw-grid-2' }, cards),
        form !== null ? h(AwCandidateFormModal, {
          store: store,
          mode: form.mode,
          candidate: form.candidate,
          onClose: () => setForm(null),
        }) : null);
    }

    // ======================================================================
    // 90-tail.js — 图标、根面板、语言包与插槽注册
    // ======================================================================

    function AwNavIcon(props) {
      return h(AwIcon, { name: 'market', size: typeof props.size === 'number' ? props.size : 16 });
    }

    function AwHeroEntry(props) {
      const t = typeof props.t === 'function' ? props.t : ((key) => key);
      const raw = t('hero.open');
      const label = raw === 'hero.open' ? 'AI 产品售卖' : raw;
      return h('button', {
        type: 'button',
        onClick: () => {
          try {
            props.openPanel('ai-product-workbench');
          } catch (_error) {
            // 面板入口是 best-effort
          }
        },
        title: label,
        'aria-label': label,
        style: {
          display: 'inline-flex',
          alignItems: 'center',
          gap: '5px',
          height: '26px',
          padding: '0 9px',
          borderRadius: '999px',
          border: '.5px solid var(--dsw-alias-border-l1, rgba(28,35,38,.12))',
          background: 'var(--dsw-alias-bg-layer-1, #fff)',
          color: 'var(--dsw-alias-label-secondary, #6b7175)',
          fontSize: '12px',
          lineHeight: 1,
          cursor: 'pointer',
          fontFamily: 'inherit',
        },
      }, h(AwIcon, { name: 'market', size: 13 }), h('span', null, label));
    }

    function AwRootPanel(props) {
      const t = typeof props.t === 'function' ? props.t : ((key) => key);
      const tt = (key, fallback) => {
        const value = t(key);
        return typeof value === 'string' && value !== key ? value : fallback;
      };
      const store = useAwStore();
      const [tab, setTab] = useState('dashboard');
      const state = store.state;
      const products = awStateProducts(state);
      const releases = awStateReleases(state);
      const channels = awStateChannels(state);
      const candidates = awStateCandidates(state);
      const currency = awCurrencyOf(state);
      const isDemo = state !== null && state.meta !== undefined && state.meta !== null && state.meta.demo === true;
      const published = releases.filter((release) => release.status === 'published').length;
      const revenueTotal = awStateRevenue(state).reduce((sum, item) => sum + (Number.isFinite(Number(item.amount)) ? Number(item.amount) : 0), 0);

      const tabs = [
        { id: 'dashboard', label: tt('nav.dashboard', '概览') },
        { id: 'products', label: tt('nav.products', '产品'), count: products.length },
        { id: 'releases', label: tt('nav.releases', '发布'), count: releases.length },
        { id: 'channels', label: tt('nav.channels', '渠道'), count: channels.length },
        { id: 'candidates', label: tt('nav.candidates', '候选与建议'), count: candidates.length },
      ];

      const subtitle = state === null
        ? '正在加载工作台数据…'
        : '产品 ' + String(products.length) + ' · 已发布 ' + String(published) + ' · 渠道 ' + String(channels.length) +
          ' · 候选 ' + String(candidates.length) + ' · 收入 ' + awMoney(revenueTotal, currency) + (isDemo ? ' · 示例数据' : '');

      let body;
      if (store.loading && state === null) {
        body = h(AwLoading, { text: '加载 AI 产品售卖工作台…' });
      } else if (state === null) {
        body = h('div', { className: 'aw-content' },
          h(AwEmpty, {
            title: '读取工作台数据失败',
            text: store.error === null ? '没有收到数据。' : String(store.error),
          }, h('div', { style: { marginTop: '10px' } }, h(AwButton, { onClick: () => store.refresh() }, '重试'))));
      } else if (tab === 'products') {
        body = h(AwProductsView, { store: store });
      } else if (tab === 'releases') {
        body = h(AwReleasesView, { store: store });
      } else if (tab === 'channels') {
        body = h(AwChannelsView, { store: store });
      } else if (tab === 'candidates') {
        body = h(AwCandidatesView, { store: store });
      } else {
        body = h(AwDashboardView, { store: store });
      }

      return h('div', { className: 'aw-root' },
        h('style', null, AW_STYLE),
        h('div', { className: 'aw-header' },
          h('div', { style: { minWidth: 0 } },
            h('div', { className: 'aw-title-row' },
              h(AwNavIcon, { size: 18 }),
              h('div', { className: 'aw-title' }, tt('panel.title', 'AI 产品售卖工作台'))),
            h('div', { className: 'aw-sub' }, subtitle)),
          h('div', { className: 'aw-header-actions' },
            h(AwButton, {
              icon: 'refresh',
              size: 'sm',
              onClick: () => store.refresh(),
              disabled: store.loading,
              title: '刷新工作台数据',
              ariaLabel: '刷新工作台数据',
            }, store.loading ? '刷新中…' : '刷新'))),
        isDemo ? h('div', {
          role: 'status',
          style: {
            margin: '0 0 10px 0',
            padding: '9px 12px',
            borderRadius: '8px',
            border: '1px solid var(--dsw-alias-state-warning-primary, #b4761a)',
            background: 'var(--dsw-alias-bg-layer-2, #fdf6e3)',
            color: 'var(--dsw-alias-label-primary, #2c2422)',
            fontSize: '12px',
            lineHeight: 1.5,
          },
        }, '示例数据：这里的金额、订单和发布记录是本地演示数据，不是真实收入。可在 docs/INSTALL.md 查看如何清空示例数据。') : null,
        h(AwTabs, { tabs: tabs, value: tab, onChange: setTab }),
        h('div', { className: 'aw-body' },
          store.error !== null && state !== null ? h(AwErrorBar, { message: '数据刷新失败：' + String(store.error), onRetry: () => store.refresh() }) : null,
          h('div', {
            id: 'aw-panel-' + tab,
            role: 'tabpanel',
            'aria-labelledby': 'aw-tab-' + tab,
            tabIndex: -1,
          }, body)),
        h(AwToasts, { toasts: store.toasts }),
        h(AwConfirmDialog, { request: store.confirmRequest, onSettle: store.settleConfirm }));
    }

    // ---------------------------------------------------------------------
    // 语言包（面板内嵌兜底；locale/*.json 供插件元数据与外部读取）
    // ---------------------------------------------------------------------
    const AW_ZH = {
      'panel.title': 'AI 产品售卖工作台',
      'panel.subtitle': '登记产品、选择渠道发布、按渠道与变现模式看收入。',
      'nav.dashboard': '概览',
      'nav.products': '产品',
      'nav.releases': '发布',
      'nav.channels': '渠道',
      'nav.candidates': '候选与建议',
      'hero.open': 'AI 产品售卖',
      'action.refresh': '刷新',
      'action.create': '新建产品',
      'action.publish': '发布',
      'action.retry': '重试',
      'action.unpublish': '下架',
      'action.sync': '同步收入',
      'empty.products': '还没有产品',
      'empty.releases': '还没有发布记录',
      'empty.candidates': '还没有候选渠道',
    };

    const AW_EN = {
      'panel.title': 'AI Product Selling Workbench',
      'panel.subtitle': 'Register products, publish to channels, and read revenue by channel and monetization.',
      'nav.dashboard': 'Overview',
      'nav.products': 'Products',
      'nav.releases': 'Releases',
      'nav.channels': 'Channels',
      'nav.candidates': 'Candidates',
      'hero.open': 'AI products',
      'action.refresh': 'Refresh',
      'action.create': 'New product',
      'action.publish': 'Publish',
      'action.retry': 'Retry',
      'action.unpublish': 'Unpublish',
      'action.sync': 'Sync revenue',
      'empty.products': 'No products yet',
      'empty.releases': 'No releases yet',
      'empty.candidates': 'No candidates yet',
    };

    function apply(ctx) {
      const problems = [];
      const attempt = (step, run) => {
        try {
          return run();
        } catch (error) {
          const message = error !== null && error !== undefined && error.message !== undefined ? String(error.message) : String(error);
          problems.push(step + ': ' + message);
          return undefined;
        }
      };

      attempt('locale', () => ctx.effect(() => ctx.locale.register(NS, { zh: AW_ZH, en: AW_EN }), 'ai-product-workbench: dictionaries'));
      const t = attempt('locale-bind', () => ctx.locale.bind(NS)) || ((key) => key);

      const openPanel = (panelId) => {
        try {
          ctx.layout.selectPanel(panelId);
        } catch (_error) {
          // 面板选择是 best-effort
        }
      };

      attempt('main-panel', () => ctx.slots.inject('main', () => ctx.slots.register({
        name: 'main',
        key: 'ai-product-workbench',
        locale: NS,
        inject: () => ({ openPanel: openPanel }),
      }, AwRootPanel)));

      attempt('sidebar-entry', () => ctx.slots.inject('sidebar.panellist', () => ctx.slots.register({
        name: 'sidebar.panellist',
        id: 'ai-product-workbench',
        order: 43,
        locale: NS,
        label: () => {
          const raw = t('hero.open');
          return raw === 'hero.open' ? 'AI 产品售卖' : raw;
        },
      }, AwNavIcon)));

      attempt('hero-entry', () => ctx.slots.inject('conversation.hero.options', () => ctx.slots.register({
        name: 'conversation.hero.options',
        id: 'ai-product-workbench-hero',
        order: 8,
        locale: NS,
        inject: () => ({ openPanel: openPanel }),
      }, AwHeroEntry)));

      // 注册失败时在侧边栏脚部留一个可定位的诊断标记。
      for (let index = 0; index < problems.length; index += 1) {
        const problem = problems[index];
        const step = problem.indexOf(':') !== -1 ? problem.slice(0, problem.indexOf(':')) : 'unknown';
        try {
          ctx.slots.inject('sidebar.footer.action', () => ctx.slots.register({
            name: 'sidebar.footer.action',
            id: 'ai-product-workbench-diag-' + step.replace(/[^a-z0-9]+/gi, '-').toLowerCase(),
            order: 96 + index,
          }, function AwDiagnostics() {
            return h('span', {
              title: problem,
              style: { color: 'var(--dsw-alias-state-error-primary, #b23a3a)', fontSize: '12px', whiteSpace: 'nowrap' },
            }, 'AI 产品售卖初始化失败：' + step);
          }));
        } catch (_error) {
          // 没有可上报的位置了
        }
      }
    }

    return {
      inject: ['slots', 'locale', 'layout'],
      apply: apply,
    };
  },
});
