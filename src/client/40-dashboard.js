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
