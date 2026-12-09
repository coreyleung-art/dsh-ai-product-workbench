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
