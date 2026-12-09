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
