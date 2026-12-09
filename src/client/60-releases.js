    // ---------------------------------------------------------------------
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
