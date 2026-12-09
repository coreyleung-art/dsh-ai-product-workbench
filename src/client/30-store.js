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
