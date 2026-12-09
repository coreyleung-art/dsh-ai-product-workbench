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
