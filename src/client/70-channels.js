    // ---------------------------------------------------------------------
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
