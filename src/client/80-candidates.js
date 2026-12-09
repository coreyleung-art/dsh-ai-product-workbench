    // ---------------------------------------------------------------------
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
