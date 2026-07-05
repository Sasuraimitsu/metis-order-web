/*
 * app.js — お客様向け注文画面のアプリ本体（B1 §7〜§13）。フレームワークなし。
 *   状態：カタログ/カート/確定/履歴/結果ビュー。局面フラグ（サーバ応答）でボタン出し分け。
 *   ★発注可否の最終判定はサーバ（canOrder）に従う（クライアント時計を信用しない・A6-4/R4）。
 *   ★言語切替は localStorage 保存。トークンはフラグメント #c= から取得し保持のみ（保存しない・A7-2）。
 */
(function () {
  var T = I18N;

  // ---------------------------------------------------------------------------
  // 状態
  // ---------------------------------------------------------------------------
  var state = {
    lang: 'ja',
    round: null,
    reserveEnabled: false,
    customer: {},
    products: [],
    categoryNotes: {},
    cart: {},            // {商品ID: {p, qty}}
    view: 'catalog',     // catalog | cart | checkout | result | history
    selectedCategory: 'all',
    search: '',
    detail: null,        // 詳細表示中の商品
    checkoutStep: 1,
    orderer: '',
    idemKey: '',
    codeError: '',
    lastResult: null,
    history: null,
    historyTab: 'orders',
    booted: false
  };

  var els = {};

  // ---------------------------------------------------------------------------
  // 起動
  // ---------------------------------------------------------------------------
  function init() {
    els.main = document.getElementById('appMain');
    els.title = document.getElementById('headerTitle');
    els.live = document.getElementById('liveRegion');
    els.cartBar = document.getElementById('cartBar');
    els.cartBadge = document.getElementById('cartBadge');
    els.toastHost = document.getElementById('toastHost');

    state.lang = localStorage.getItem('metis_lang') || 'ja';
    document.documentElement.lang = state.lang;
    updateLangToggleUI();

    bindHeader();

    // トークン：URLフラグメント #c={token}（A7-2）。localStorage には保存しない。
    var token = parseFragmentToken();
    Api.setToken(token);

    if (!window.APP_CONFIG || String(window.APP_CONFIG.API_BASE).indexOf('http') !== 0) {
      renderFatal('接続先が未設定です（config.js の API_BASE を設定してください）。 / API endpoint is not configured.');
      return;
    }
    if (!token) {
      renderFatal(T.t('noToken', state.lang));
      return;
    }
    loadCatalog();
  }

  function parseFragmentToken() {
    var h = String(window.location.hash || '').replace(/^#/, '');
    // #c={token}（A7）を優先。互換で t= も許容。
    var m = h.match(/(?:^|&)c=([^&]+)/) || h.match(/(?:^|&)t=([^&]+)/);
    return m ? decodeURIComponent(m[1]) : '';
  }

  // ---------------------------------------------------------------------------
  // データ取得
  // ---------------------------------------------------------------------------
  function loadCatalog() {
    renderLoading();
    Api.getCatalog().then(function (res) {
      if (!res || res.ok === false) {
        renderFatal(res && res.message ? res.message : T.t('accessError', state.lang), res && res.reason);
        return;
      }
      state.round = res.round || null;
      state.reserveEnabled = !!res.reserveEnabled;
      state.customer = res.customer || {};
      state.products = res.products || [];
      state.categoryNotes = res.categoryNotes || {};
      // 初回のみ、言語未設定なら顧客既定言語に寄せる（§3-4：初期値は 顧客.言語）
      if (!state.booted && !localStorage.getItem('metis_lang') && state.customer['言語']) {
        state.lang = state.customer['言語'] === 'en' ? 'en' : 'ja';
        document.documentElement.lang = state.lang;
        updateLangToggleUI();
      }
      state.booted = true;
      state.view = 'catalog';
      render();
    }).catch(function () {
      renderFatal(T.t('loadError', state.lang));
    });
  }

  function loadHistory() {
    state.view = 'history';
    state.history = null;
    render();
    Api.getHistory().then(function (res) {
      state.history = (res && res.ok) ? res : { ok: false, orders: [], reservations: [], message: (res && res.message) };
      if (state.view === 'history') { render(); }
    }).catch(function () {
      state.history = { ok: false, orders: [], reservations: [] };
      if (state.view === 'history') { render(); }
    });
  }

  // ---------------------------------------------------------------------------
  // ヘッダ操作
  // ---------------------------------------------------------------------------
  function bindHeader() {
    document.getElementById('langToggle').addEventListener('click', function () {
      state.lang = (state.lang === 'ja') ? 'en' : 'ja';
      localStorage.setItem('metis_lang', state.lang);
      document.documentElement.lang = state.lang;
      updateLangToggleUI();
      render();
    });
    document.getElementById('cartBtn').addEventListener('click', function () {
      if (!state.booted) { return; }
      state.view = 'cart'; state.detail = null; render();
    });
    document.getElementById('historyBtn').addEventListener('click', function () {
      if (!state.booted) { return; }
      loadHistory();
    });
    els.cartBar = document.getElementById('cartBar');
    document.getElementById('cartBarBtn').addEventListener('click', function () {
      state.view = 'cart'; state.detail = null; render();
    });
  }

  function updateLangToggleUI() {
    var opts = document.querySelectorAll('#langToggle .lang-toggle__opt');
    for (var i = 0; i < opts.length; i++) {
      opts[i].classList.toggle('is-active', opts[i].getAttribute('data-lang') === state.lang);
    }
  }

  // ---------------------------------------------------------------------------
  // ルート描画
  // ---------------------------------------------------------------------------
  function render() {
    updateHeaderTitle();
    updateCartBar();
    if (state.view === 'catalog') { renderCatalog(); }
    else if (state.view === 'cart') { renderCart(); }
    else if (state.view === 'checkout') { renderCheckout(); }
    else if (state.view === 'result') { renderResult(); }
    else if (state.view === 'history') { renderHistory(); }
    renderDetailOverlay();
  }

  function updateHeaderTitle() {
    var map = { catalog: 'headerCatalog', cart: 'headerCart', checkout: 'headerCheckout', result: 'headerCatalog', history: 'headerHistory' };
    els.title.textContent = T.t(map[state.view] || 'headerCatalog', state.lang);
  }

  function renderLoading() {
    els.main.innerHTML = '<div class="loading"><div class="spinner"></div><p class="loading__text">' +
      esc(T.t('loading', state.lang)) + '</p></div>';
  }

  function renderFatal(message, reason) {
    var retry = (reason === 'expired' || reason === 'revoked' || reason === 'no_token' || reason === 'unknown')
      ? '' : '<button type="button" class="btn btn--secondary" id="retryBtn">' + esc(T.t('retry', state.lang)) + '</button>';
    els.main.innerHTML = '<div class="state-msg state-msg--error"><div>' + esc(message) + '</div>' + retry + '</div>';
    var r = document.getElementById('retryBtn');
    if (r) { r.addEventListener('click', loadCatalog); }
    updateCartBar();
  }

  // ---------------------------------------------------------------------------
  // カタログ
  // ---------------------------------------------------------------------------
  function renderCatalog() {
    var html = '';
    html += bannerHtml();
    if (!state.round) {
      html += '<div class="state-msg">' + esc(T.t('noCatalog', state.lang)) + '</div>';
      els.main.innerHTML = html;
      return;
    }
    // greeting（自社名・§7-0）
    if (state.customer['会社名']) {
      html += '<p class="deliver-note">' + esc(T.t('greeting', state.lang, { name: state.customer['会社名'] })) + '</p>';
    }
    html += '<div class="search-bar"><input type="search" class="search-bar__input" id="searchInput" ' +
      'placeholder="' + esc(T.t('searchPlaceholder', state.lang)) + '" value="' + esc(state.search) + '" /></div>';
    html += '<div class="chips" id="chips"></div>';
    html += '<div class="result-count" id="resultCount"></div>';
    html += '<div id="catalogResults"></div>';
    els.main.innerHTML = html;

    var search = document.getElementById('searchInput');
    search.addEventListener('input', function () { state.search = search.value; renderCatalogResults(); });

    renderChips();
    renderCatalogResults();
  }

  function bannerHtml() {
    var r = state.round;
    if (!r) { return ''; }
    var phase = r.phase;
    var tone = (phase === '⑤') ? 'fresh' : (phase === '⑥') ? 'danger' : (phase === '①') ? 'danger' : 'info';
    var key = { '①': 'banner1', '②': 'banner2', '③': 'banner3', '④': 'banner4', '⑤': 'banner5', '⑥': 'banner6' }[phase] || 'banner2';
    var text = T.t(key, state.lang, { order_date: r.order_date });
    var count = '';
    if (phase === '⑤') {
      var rem = remainingToClose(r);
      if (rem) { count = '<span class="phase-banner__count">' + esc(T.t('closesIn', state.lang, { t: rem })) + '</span>'; }
    }
    return '<div class="phase-banner phase-banner--' + tone + '"><span>' + esc(text) + '</span>' + count + '</div>';
  }

  function remainingToClose(r) {
    // サーバ時刻を基準に締切までの残り（クライアント時計は表示補助のみ・gatingはサーバ）
    try {
      var now = new Date(r.serverTime);
      var parts = String(r.closeTime).split(':');
      var close = new Date(r.serverTime);
      close.setHours(parseInt(parts[0], 10), parseInt(parts[1], 10), 0, 0);
      var diff = Math.floor((close - now) / 60000);
      if (diff <= 0) { return ''; }
      var h = Math.floor(diff / 60), m = diff % 60;
      return h + ':' + ('0' + m).slice(-2);
    } catch (e) { return ''; }
  }

  function presentCategoryKeys() {
    var set = {};
    for (var i = 0; i < state.products.length; i++) { set[catKeyOf(state.products[i])] = true; }
    var keys = [];
    for (var c = 0; c < T.CATEGORIES.length; c++) {
      if (T.CATEGORIES[c].key === 'all' || set[T.CATEGORIES[c].key]) { keys.push(T.CATEGORIES[c].key); }
    }
    if (set['その他']) { keys.push('その他'); }
    return keys;
  }

  function renderChips() {
    var host = document.getElementById('chips');
    if (!host) { return; }
    var keys = presentCategoryKeys();
    var html = '';
    for (var i = 0; i < keys.length; i++) {
      var meta = T.categoryMeta(keys[i]);
      var active = (state.selectedCategory === keys[i]) ? ' is-active' : '';
      var dot = meta.tint ? '<span class="chip__dot" style="background:' + meta.tint + '"></span>' : '';
      html += '<button type="button" class="chip' + active + '" data-cat="' + esc(keys[i]) + '">' +
        dot + esc(meta[state.lang] || meta.ja) + '</button>';
    }
    host.innerHTML = html;
    var chips = host.querySelectorAll('.chip');
    for (var j = 0; j < chips.length; j++) {
      chips[j].addEventListener('click', function (e) {
        state.selectedCategory = e.currentTarget.getAttribute('data-cat');
        renderChips(); renderCatalogResults();
      });
    }
  }

  function filteredProducts() {
    var q = state.search.trim().toLowerCase();
    var cat = state.selectedCategory;
    return state.products.filter(function (p) {
      if (cat !== 'all' && catKeyOf(p) !== cat) { return false; }
      if (q) {
        var hay = ((p.name_ja || '') + ' ' + (p.name_en || '') + ' ' + (p.origin || '')).toLowerCase();
        if (hay.indexOf(q) < 0) { return false; }
      }
      return true;
    });
  }

  function renderCatalogResults() {
    var host = document.getElementById('catalogResults');
    var countEl = document.getElementById('resultCount');
    if (!host) { return; }
    var list = filteredProducts();
    if (countEl) { countEl.textContent = T.t('itemsCount', state.lang, { n: list.length }); }

    if (!list.length) {
      host.innerHTML = '<div class="state-msg">' + esc(T.t('noItems', state.lang)) +
        '<div><button type="button" class="btn btn--secondary btn--sm" id="clearFilterBtn">' +
        esc(T.t('clearFilter', state.lang)) + '</button></div></div>';
      var cf = document.getElementById('clearFilterBtn');
      if (cf) { cf.addEventListener('click', function () { state.search = ''; state.selectedCategory = 'all'; renderCatalog(); }); }
      return;
    }

    var html = '';
    if (state.selectedCategory === 'all') {
      var groups = {};
      for (var i = 0; i < list.length; i++) { var k = catKeyOf(list[i]); (groups[k] = groups[k] || []).push(list[i]); }
      var keys = presentCategoryKeys().filter(function (k) { return k !== 'all' && groups[k]; });
      for (var g = 0; g < keys.length; g++) { html += categorySectionHtml(keys[g], groups[keys[g]]); }
    } else {
      html += categorySectionHtml(state.selectedCategory, list);
    }
    host.innerHTML = html;
    bindCardEvents(host);
  }

  function categorySectionHtml(catKey, items) {
    var meta = T.categoryMeta(catKey);
    var head = '<div class="cat-section"><div class="cat-heading" style="background:' + (meta.tint || 'var(--color-brand-marine-tint)') + '">' +
      esc(meta[state.lang] || meta.ja) + '</div>';
    var note = state.categoryNotes[catKey];
    if (note && (note.ja || note.en)) {
      head += '<div class="cat-note"><span class="cat-note__icon">▲</span><span>' + esc(state.lang === 'en' ? (note.en || note.ja) : (note.ja || note.en)) + '</span></div>';
    }
    var cards = '<div class="card-grid">';
    for (var i = 0; i < items.length; i++) { cards += cardHtml(items[i]); }
    cards += '</div>';
    return head + cards + '</div>';
  }

  function cardHtml(p) {
    var meta = T.categoryMeta(catKeyOf(p));
    var soldout = !!(p.stockTracked && p['売切れ']);
    var plate = plateInner(p, 'card__plate-glyph');
    var badge = stockBadgeHtml(p);
    var nameEn = p.name_en ? '<div class="card__name-en">' + esc(p.name_en) + '</div>' : '';
    var spec = specLine(p);
    var priceUnit = '<span class="unit"> / ' + esc(T.unit(p.order_unit, state.lang)) + '</span>';
    var price = '<div class="card__price"><span class="card__price-underline">' + money(p.price_value_USD) + '</span>' + priceUnit + '</div>';
    var action = cardActionHtml(p, soldout);
    return '<div class="card' + (soldout ? ' is-soldout' : '') + '" data-id="' + esc(p['商品ID']) + '">' +
      '<div class="card__plate" data-open="' + esc(p['商品ID']) + '" data-cat="' + esc(catKeyOf(p)) + '" data-glyphcls="card__plate-glyph" style="background:' + (meta.tint || 'var(--color-brand-marine-tint)') + '">' +
      plate + (badge ? '<span class="card__badge">' + badge + '</span>' : '') + '</div>' +
      '<div class="card__name-ja" data-open="' + esc(p['商品ID']) + '">' + esc(displayName(p)) + '</div>' + nameEn +
      (spec ? '<div class="card__spec">' + esc(spec) + '</div>' : '') +
      price + action + '</div>';
  }

  function displayName(p) {
    // 主言語。en選択時は name_en 優先だが空なら name_ja（§3-4 フォールバック）
    if (state.lang === 'en') { return p.name_en || p.name_ja || ''; }
    return p.name_ja || p.name_en || '';
  }
  function specLine(p) {
    var bits = [];
    if (p.origin) { bits.push(p.origin); }
    if (p.size) { bits.push(p.size); }
    return bits.join(' / ');
  }

  // プレート内側（写真 or カテゴリ・プレート）。読込失敗時は data 属性からプレートへ戻す（§8-3）。
  function plateInner(p, glyphCls) {
    if (p.photoUrl) {
      return '<img src="' + esc(p.photoUrl) + '" alt="' + esc(displayName(p)) +
        '" loading="lazy" onerror="window.__plateErr(this)" />';
    }
    return plateFallback(catKeyOf(p), glyphCls);
  }

  function stockBadgeHtml(p) {
    if (!p.stockTracked) { return badge('info', T.t('madeToOrder', state.lang)); }
    if (p['売切れ']) { return badge('danger', T.t('soldOut', state.lang)); }
    if (p['残りわずか']) { return badge('warning', T.t('lowStock', state.lang, { n: p['残数'] })); }
    return badge('fresh', T.t('inStock', state.lang));
  }

  function cardActionHtml(p, soldout) {
    if (state.round && state.round.canOrder) {
      if (soldout) {
        return '<button type="button" class="btn btn--sm" disabled>' + esc(T.t('soldOut', state.lang)) + '</button>';
      }
      var step = T.unitIsDecimal(p.order_unit) ? 0.5 : 1;
      var unit = T.unit(p.order_unit, state.lang);
      return '<div class="card__add">' +
        '<div class="stepper" data-step="' + step + '">' +
        '<button type="button" class="stepper__btn" data-act="dec">−</button>' +
        '<input class="stepper__val num" data-qty type="text" inputmode="decimal" value="' + step + '" />' +
        '<button type="button" class="stepper__btn" data-act="inc">＋</button>' +
        '<span class="stepper__unit">' + esc(unit) + '</span></div>' +
        '<button type="button" class="btn btn--order btn--sm" data-add="' + esc(p['商品ID']) + '">' + esc(T.t('add', state.lang)) + '</button>' +
        '</div>';
    }
    // 発注不可局面：予約ボタン（info・アウトライン・§10-2）
    return '<button type="button" class="btn btn--reserve btn--sm" data-reserve="' + esc(p['商品ID']) + '">' + esc(T.t('reserve', state.lang)) + '</button>';
  }

  function bindCardEvents(host) {
    // 詳細を開く
    host.querySelectorAll('[data-open]').forEach(function (el) {
      el.addEventListener('click', function () { openDetail(el.getAttribute('data-open')); });
    });
    // ステッパ
    host.querySelectorAll('.stepper').forEach(function (st) { bindStepper(st, findProductById(st.closest('.card').getAttribute('data-id'))); });
    // 追加
    host.querySelectorAll('[data-add]').forEach(function (btn) {
      btn.addEventListener('click', function () {
        var p = findProductById(btn.getAttribute('data-add'));
        var st = btn.parentNode.querySelector('.stepper');
        var qty = clampQty(p, parseFloat(st.querySelector('[data-qty]').value));
        addToCart(p, qty);
        toast('success', T.t('add', state.lang) + ' ✓ ' + esc(displayName(p)));
      });
    });
    // 予約
    host.querySelectorAll('[data-reserve]').forEach(function (btn) {
      btn.addEventListener('click', function () { doReserve(findProductById(btn.getAttribute('data-reserve'))); });
    });
  }

  function bindStepper(st, p) {
    var step = parseFloat(st.getAttribute('data-step')) || 1;
    var input = st.querySelector('[data-qty]');
    var dec = st.querySelector('[data-act="dec"]');
    var inc = st.querySelector('[data-act="inc"]');
    function set(v) { input.value = clampQty(p, v); }
    if (dec) { dec.addEventListener('click', function () { set((parseFloat(input.value) || step) - step); }); }
    if (inc) { inc.addEventListener('click', function () { set((parseFloat(input.value) || 0) + step); }); }
    input.addEventListener('change', function () { set(parseFloat(input.value)); });
  }

  function clampQty(p, v) {
    var step = T.unitIsDecimal(p.order_unit) ? 0.5 : 1;
    if (!isFinite(v) || v < step) { v = step; }
    if (!T.unitIsDecimal(p.order_unit)) { v = Math.round(v); }
    if (p.stockTracked && typeof p['残数'] === 'number' && v > p['残数']) { v = p['残数']; }
    return v;
  }

  // ---------------------------------------------------------------------------
  // 詳細（オーバーレイシート・§7-2）
  // ---------------------------------------------------------------------------
  function openDetail(id) { state.detail = findProductById(id); renderDetailOverlay(); }
  function closeDetail() { state.detail = null; renderDetailOverlay(); }

  function renderDetailOverlay() {
    var existing = document.getElementById('overlayHost');
    if (!state.detail) { if (existing) { existing.remove(); } return; }
    var p = state.detail;
    var meta = T.categoryMeta(catKeyOf(p));
    var soldout = !!(p.stockTracked && p['売切れ']);
    var note = state.categoryNotes[catKeyOf(p)];

    var body = '<div class="sheet">' +
      '<div class="sheet__head"><button type="button" class="sheet__back" id="detailBack">← ' + esc(T.t('back', state.lang)) + '</button></div>' +
      '<div class="sheet__plate" data-cat="' + esc(catKeyOf(p)) + '" data-glyphcls="sheet__plate-glyph" style="background:' + (meta.tint || 'var(--color-brand-marine-tint)') + '">' +
      plateInner(p, 'sheet__plate-glyph') + '</div>' +
      '<div class="detail__name-ja">' + esc(displayName(p)) + '</div>' +
      (p.name_en ? '<div class="detail__name-en">' + esc(state.lang === 'en' ? (p.name_ja || '') : p.name_en) + '</div>' : '') +
      '<div class="detail__meta">' +
      '<span class="detail__cat-chip" style="background:' + (meta.tint || '#eee') + '">' + esc(meta[state.lang] || meta.ja) + '</span>' +
      (p.origin ? '<span>' + esc(p.origin) + '</span>' : '') + (p.size ? '<span>' + esc(p.size) + '</span>' : '') +
      '</div>' +
      '<div class="detail__price"><span class="card__price-underline">' + money(p.price_value_USD) + '</span>' +
      '<span class="unit"> / ' + esc(T.unit(p.order_unit, state.lang)) + '</span></div>' +
      '<div style="margin-top:var(--space-2)">' + stockBadgeHtml(p) + '</div>' +
      (note && (note.ja || note.en) ? '<div class="cat-note" style="margin-top:var(--space-3)"><span class="cat-note__icon">▲</span><span>' +
        esc(state.lang === 'en' ? (note.en || note.ja) : (note.ja || note.en)) + '</span></div>' : '') +
      detailActionHtml(p, soldout) +
      '</div>';

    if (existing) { existing.innerHTML = body; } else {
      var ov = document.createElement('div');
      ov.className = 'overlay'; ov.id = 'overlayHost'; ov.innerHTML = body;
      document.body.appendChild(ov);
      ov.addEventListener('click', function (e) { if (e.target === ov) { closeDetail(); } });
    }
    var host = document.getElementById('overlayHost');
    host.querySelector('#detailBack').addEventListener('click', closeDetail);
    var addBtn = host.querySelector('[data-add]');
    if (addBtn) {
      var st = host.querySelector('.stepper');
      bindStepper(st, p);
      addBtn.addEventListener('click', function () {
        var qty = clampQty(p, parseFloat(st.querySelector('[data-qty]').value));
        addToCart(p, qty); closeDetail(); toast('success', T.t('addToCart', state.lang) + ' ✓');
      });
    }
    var rBtn = host.querySelector('[data-reserve]');
    if (rBtn) { rBtn.addEventListener('click', function () { doReserve(p); }); }
  }

  function detailActionHtml(p, soldout) {
    if (state.round && state.round.canOrder) {
      if (soldout) { return '<div class="detail__row"><button type="button" class="btn" disabled>' + esc(T.t('soldOut', state.lang)) + '</button></div>'; }
      var step = T.unitIsDecimal(p.order_unit) ? 0.5 : 1;
      return '<div class="detail__row"><div class="stepper" data-step="' + step + '">' +
        '<button type="button" class="stepper__btn" data-act="dec">−</button>' +
        '<input class="stepper__val num" data-qty type="text" inputmode="decimal" value="' + step + '" />' +
        '<button type="button" class="stepper__btn" data-act="inc">＋</button>' +
        '<span class="stepper__unit">' + esc(T.unit(p.order_unit, state.lang)) + '</span></div></div>' +
        '<button type="button" class="btn btn--order btn--lg" data-add="1">' + esc(T.t('addToCart', state.lang)) + '</button>';
    }
    return '<button type="button" class="btn btn--reserve btn--lg" data-reserve="1">' + esc(T.t('reserve', state.lang)) + '</button>';
  }

  // ---------------------------------------------------------------------------
  // カート
  // ---------------------------------------------------------------------------
  function addToCart(p, qty) {
    var id = p['商品ID'];
    state.cart[id] = { p: p, qty: qty };
    updateCartBar();
  }
  function removeFromCart(id) { delete state.cart[id]; if (state.view === 'cart') { renderCart(); } updateCartBar(); }
  function cartItems() { return Object.keys(state.cart).map(function (id) { return state.cart[id]; }); }
  // ★合計は「行ごとに round2 → 合計」の順（サーバ 30_order.gs の合計計算と一致・D1-06。小数数量の1¢差を防ぐ）
  function cartTotal() { var s = 0; cartItems().forEach(function (c) { s += round2(c.qty * c.p.price_value_USD); }); return round2(s); }
  function cartCount() { return cartItems().length; }

  function updateCartBar() {
    var n = cartCount();
    if (els.cartBadge) { els.cartBadge.hidden = (n === 0); els.cartBadge.textContent = n; }
    var showBar = (n > 0 && state.view === 'catalog');
    if (els.cartBar) { els.cartBar.hidden = !showBar; }
    if (showBar) {
      document.getElementById('cartBarTotal').textContent = money(cartTotal());
      document.getElementById('cartBarCount').textContent = n;
    }
  }

  function renderCart() {
    var items = cartItems();
    var html = '<button type="button" class="sheet__back" id="cartBack" style="margin:var(--space-3) 0">← ' + esc(T.t('continueShopping', state.lang)) + '</button>';
    if (!items.length) {
      html += '<div class="state-msg">' + esc(T.t('cartEmpty', state.lang)) + '</div>';
      els.main.innerHTML = html;
      document.getElementById('cartBack').addEventListener('click', function () { state.view = 'catalog'; render(); });
      return;
    }
    for (var i = 0; i < items.length; i++) {
      var c = items[i], p = c.p;
      var amt = round2(c.qty * p.price_value_USD);
      var maxNote = (p.stockTracked && typeof p['残数'] === 'number' && c.qty >= p['残数'])
        ? '<span class="cart-line__max">' + esc(T.t('max', state.lang, { n: p['残数'] })) + '</span>' : '';
      html += '<div class="cart-line" data-id="' + esc(p['商品ID']) + '">' +
        '<div><div class="cart-line__name">' + esc(displayName(p)) + '</div>' +
        '<div class="cart-line__unitprice">' + money(p.price_value_USD) + ' / ' + esc(T.unit(p.order_unit, state.lang)) + '</div>' +
        '<div class="cart-line__ctrl"><div class="stepper" data-step="' + (T.unitIsDecimal(p.order_unit) ? 0.5 : 1) + '">' +
        '<button type="button" class="stepper__btn" data-act="dec">−</button>' +
        '<input class="stepper__val num" data-qty type="text" inputmode="decimal" value="' + c.qty + '" />' +
        '<button type="button" class="stepper__btn" data-act="inc">＋</button></div>' +
        '<button type="button" class="cart-line__remove" data-remove="' + esc(p['商品ID']) + '">✕</button>' + maxNote + '</div></div>' +
        '<div class="cart-line__amount num">' + money(amt) + '</div></div>';
    }
    html += '<div class="cart-total"><span class="cart-total__label">' + esc(T.t('total', state.lang)) + '</span>' +
      '<span class="cart-total__value" id="cartTotalValue">' + money(cartTotal()) + '</span></div>';
    html += '<button type="button" class="btn btn--order btn--lg" id="checkoutBtn">' + esc(T.t('checkout', state.lang)) + '</button>';
    els.main.innerHTML = html;

    document.getElementById('cartBack').addEventListener('click', function () { state.view = 'catalog'; render(); });
    document.getElementById('checkoutBtn').addEventListener('click', startCheckout);
    els.main.querySelectorAll('.cart-line').forEach(function (line) {
      var id = line.getAttribute('data-id');
      var p = state.cart[id].p;
      var st = line.querySelector('.stepper');
      var input = st.querySelector('[data-qty]');
      var step = parseFloat(st.getAttribute('data-step')) || 1;
      function set(v) { var q = clampQty(p, v); state.cart[id].qty = q; renderCart(); updateCartBar(); }
      st.querySelector('[data-act="dec"]').addEventListener('click', function () {
        var q = (parseFloat(input.value) || step) - step; if (q < step) { removeFromCart(id); return; } set(q);
      });
      st.querySelector('[data-act="inc"]').addEventListener('click', function () { set((parseFloat(input.value) || 0) + step); });
      input.addEventListener('change', function () { set(parseFloat(input.value)); });
      line.querySelector('[data-remove]').addEventListener('click', function () { removeFromCart(id); });
    });
  }

  // ---------------------------------------------------------------------------
  // 確定フロー（§7-4）
  // ---------------------------------------------------------------------------
  function startCheckout() {
    if (!cartCount()) { return; }
    state.checkoutStep = 1;
    state.codeError = '';
    state.idemKey = newUuid();
    state.view = 'checkout';
    render();
  }

  function renderCheckout() {
    var step = state.checkoutStep;
    var dots = '<div class="steps">' +
      stepDot(1, step) + stepDot(2, step) + stepDot(3, step) + '</div>';
    var back = '<button type="button" class="sheet__back" id="coBack" style="margin-bottom:var(--space-3)">← ' + esc(T.t('back', state.lang)) + '</button>';
    var body = '';
    if (step === 1) { body = checkoutStep1(); }
    else if (step === 2) { body = checkoutStep2(); }
    else { body = checkoutStep3(); }
    els.main.innerHTML = back + dots + body;
    bindCheckout();
  }

  function stepDot(n, cur) {
    var cls = (n < cur) ? ' is-done' : (n === cur) ? ' is-active' : '';
    return '<span class="step-dot' + cls + '"></span>';
  }

  function checkoutStep1() {
    var items = cartItems();
    var rows = '';
    for (var i = 0; i < items.length; i++) {
      var c = items[i];
      rows += '<div class="summary-list__row"><span>' + esc(displayName(c.p)) + ' × ' + fmtQty(c.qty) + ' ' + esc(T.unit(c.p.order_unit, state.lang)) +
        '</span><span class="summary-list__amt">' + money(round2(c.qty * c.p.price_value_USD)) + '</span></div>';
    }
    var deliver = state.round ? '<div class="deliver-note">' + esc(T.t('deliveryOn', state.lang, { date: state.round.delivery_date })) + '</div>' : '';
    return '<h2 class="sheet__title">' + esc(T.t('step1Title', state.lang)) + '</h2>' +
      '<div class="summary-list">' + rows + '</div>' + deliver +
      '<div class="cart-total"><span class="cart-total__label">' + esc(T.t('total', state.lang)) + '</span>' +
      '<span class="cart-total__value num">' + money(cartTotal()) + '</span></div>' +
      '<div class="step-actions"><button type="button" class="btn btn--marine btn--lg" id="toStep2">' + esc(T.t('next', state.lang)) + '</button></div>';
  }

  function checkoutStep2() {
    return '<h2 class="sheet__title">' + esc(T.t('step2Title', state.lang)) + '</h2>' +
      '<div class="field"><label class="field__label">' + esc(T.t('ordererLabel', state.lang)) + '</label>' +
      '<input type="text" class="field__input" id="ordererInput" placeholder="' + esc(T.t('ordererPlaceholder', state.lang)) + '" value="' + esc(state.orderer) + '" />' +
      '<div class="field__hint">' + esc(T.t('ordererHint', state.lang)) + '</div></div>' +
      '<div class="step-actions"><button type="button" class="btn btn--marine btn--lg" id="toStep3">' + esc(T.t('next', state.lang)) + '</button></div>';
  }

  function checkoutStep3() {
    var errHtml = state.codeError ? '<div class="field__error">' + esc(state.codeError) + '</div>' : '';
    return '<h2 class="sheet__title">' + esc(T.t('step3Title', state.lang)) + '</h2>' +
      '<div class="field"><label class="field__label">' + esc(T.t('codeLabel', state.lang)) + '</label>' +
      '<div class="code-input-wrap"><input type="password" class="field__input' + (state.codeError ? ' is-error' : '') + '" id="codeInput" autocomplete="one-time-code" inputmode="text" />' +
      '<button type="button" class="code-toggle" id="codeToggle" aria-label="show/hide">👁</button></div>' + errHtml + '</div>' +
      '<div class="step-actions"><button type="button" class="btn btn--order btn--lg" id="confirmBtn">' + esc(T.t('confirmOrder', state.lang)) + '</button></div>';
  }

  function bindCheckout() {
    document.getElementById('coBack').addEventListener('click', function () {
      if (state.checkoutStep > 1) { state.checkoutStep--; render(); }
      else { state.view = 'cart'; render(); }
    });
    var s2 = document.getElementById('toStep2');
    if (s2) { s2.addEventListener('click', function () { state.checkoutStep = 2; render(); }); }
    var s3 = document.getElementById('toStep3');
    if (s3) { s3.addEventListener('click', function () { state.orderer = document.getElementById('ordererInput').value; state.checkoutStep = 3; state.codeError = ''; render(); }); }
    var toggle = document.getElementById('codeToggle');
    if (toggle) { toggle.addEventListener('click', function () { var ci = document.getElementById('codeInput'); ci.type = (ci.type === 'password') ? 'text' : 'password'; }); }
    var confirm = document.getElementById('confirmBtn');
    if (confirm) { confirm.addEventListener('click', submitOrder); }
  }

  function submitOrder() {
    var code = document.getElementById('codeInput').value;
    if (!code) { state.codeError = T.t('codeEmpty', state.lang); render(); return; }
    var btn = document.getElementById('confirmBtn');
    setBtnBusy(btn, true);

    var items = cartItems().map(function (c) { return { '商品ID': c.p['商品ID'], '数量': c.qty }; });
    Api.placeOrder({ code: code, idempotencyKey: state.idemKey, orderer: state.orderer, items: items })
      .then(handleOrderResponse)
      .catch(function () { setBtnBusy(btn, false); toast('error', T.t('loadError', state.lang)); });
  }

  function handleOrderResponse(res) {
    var btn = document.getElementById('confirmBtn');
    setBtnBusy(btn, false);
    if (!res) { toast('error', T.t('loadError', state.lang)); return; }

    if (res.ok) {
      state.lastResult = res;
      state.cart = {};
      state.idemKey = '';
      state.view = 'result';
      updateCartBar();
      render();
      announce(T.t('orderReceivedTitle', state.lang) + ' ' + res['注文番号']);
      return;
    }

    switch (res.reason) {
      case 'bad_code':
        state.codeError = T.t('codeWrong', state.lang, { n: (res.remaining != null ? res.remaining : '?') });
        render();
        break;
      case 'locked':
        state.codeError = T.t('codeLocked', state.lang, { min: lockMinutes(res.lockUntil) });
        render();
        break;
      case 'stock':
        // ★商品名はサーバ由来のカタログ文字列。toast は innerHTML 描画のため esc() でエスケープ（D1-06）
        var names = (res.items || []).map(function (it) { return esc(state.lang === 'en' ? (it.name_en || it.name_ja) : (it.name_ja || it.name_en)); });
        toast('error', T.t('stockRejected', state.lang, { item: names.join('、') || '' }));
        loadCatalog(); // 在庫表示を更新
        state.view = 'cart';
        break;
      case 'closed':
      case 'not_open':
      case 'no_round':
        toast('warning', res.message || T.t('orderClosed', state.lang));
        loadCatalog();
        break;
      case 'busy':
        toast('warning', T.t('orderBusy', state.lang));
        break;
      case 'expired':
      case 'revoked':
      case 'no_token':
      case 'unknown':
        renderFatal(res.message || T.t('accessError', state.lang), res.reason);
        break;
      default:
        toast('error', res.message || T.t('loadError', state.lang));
        state.view = 'cart'; render();
    }
  }

  function lockMinutes(lockUntil) {
    try { var d = new Date(lockUntil); var m = Math.ceil((d - new Date()) / 60000); return (m > 0 ? m : 1); }
    catch (e) { return ''; }
  }

  // ---------------------------------------------------------------------------
  // 結果カード（§7-5）
  // ---------------------------------------------------------------------------
  function renderResult() {
    var r = state.lastResult || {};
    var html = '<div class="result-card"><div class="result-card__check">✓</div>' +
      '<div class="result-card__h">' + esc(T.t('orderReceivedTitle', 'ja')) + '</div>' +
      '<div class="result-card__hen">' + esc(T.T.orderReceivedTitle.en) + '</div>' +
      '<div class="result-card__label">' + esc(T.t('orderNo', state.lang)) + '</div>' +
      '<div class="result-card__no">' + esc(r['注文番号'] || '') + '</div>' +
      '<div class="result-card__meta">' +
      (r.delivery_date ? esc(T.t('deliveryLabel', state.lang)) + ': ' + esc(r.delivery_date) + '<br/>' : '') +
      esc(T.t('total', state.lang)) + ': ' + money(r['合計_USD']) + '</div>' +
      '<div class="result-card__actions">' +
      '<button type="button" class="btn btn--marine btn--lg" id="resHistory">' + esc(T.t('viewHistory', state.lang)) + '</button>' +
      '<button type="button" class="btn btn--secondary" id="resContinue">' + esc(T.t('continueShopping', state.lang)) + '</button>' +
      '</div></div>';
    els.main.innerHTML = html;
    document.getElementById('resHistory').addEventListener('click', loadHistory);
    document.getElementById('resContinue').addEventListener('click', function () { state.view = 'catalog'; loadCatalog(); });
  }

  // ---------------------------------------------------------------------------
  // 履歴（§7-6）
  // ---------------------------------------------------------------------------
  function renderHistory() {
    var html = '<button type="button" class="sheet__back" id="histBack" style="margin:var(--space-3) 0">← ' + esc(T.t('continueShopping', state.lang)) + '</button>';
    html += '<div class="tabs">' +
      '<button type="button" class="tab' + (state.historyTab === 'orders' ? ' is-active' : '') + '" data-tab="orders">' + esc(T.t('tabOrders', state.lang)) + '</button>' +
      '<button type="button" class="tab' + (state.historyTab === 'reservations' ? ' is-active' : '') + '" data-tab="reservations">' + esc(T.t('tabReservations', state.lang)) + '</button></div>';

    if (!state.history) {
      html += '<div class="loading"><div class="spinner"></div></div>';
    } else if (state.historyTab === 'reservations') {
      // MVPは予約履歴なし → Telegram案内（機能フラグOFFと一貫）
      html += '<div class="state-msg">' + esc(state.lang === 'en' ? T.T.reserveViaTelegram.en : T.T.reserveViaTelegram.ja) + '</div>';
    } else {
      var orders = state.history.orders || [];
      if (!orders.length) { html += '<div class="state-msg">' + esc(T.t('noOrders', state.lang)) + '</div>'; }
      else { for (var i = 0; i < orders.length; i++) { html += historyCardHtml(orders[i]); } }
    }
    els.main.innerHTML = html;
    document.getElementById('histBack').addEventListener('click', function () { state.view = 'catalog'; render(); });
    els.main.querySelectorAll('[data-tab]').forEach(function (t) {
      t.addEventListener('click', function () { state.historyTab = t.getAttribute('data-tab'); renderHistory(); });
    });
  }

  function historyCardHtml(o) {
    var stMeta = T.ORDER_STATUS[o['ステータス']] || { ja: o['ステータス'], en: o['ステータス'], tone: 'info' };
    var toneCls = { info: 'info', fresh: 'fresh', danger: 'danger', secondary: 'info' }[stMeta.tone] || 'info';
    var itemsText = (o.items || []).map(function (it) { return it['商品名'] + '×' + fmtQty(it['数量']); }).join('、');
    return '<div class="hist-card">' +
      '<div class="hist-card__top"><span class="hist-card__no">' + esc(o['注文番号']) + '</span>' +
      '<span class="hist-card__amt num">' + money(o['注文金額_USD']) + '</span></div>' +
      '<div class="hist-card__date">' + esc(fmtDate(o['注文日時'])) + '</div>' +
      '<div class="hist-card__status">' + badge(toneCls, (state.lang === 'en' ? stMeta.en : stMeta.ja)) +
      (o.delivery_date ? '<span class="hist-card__date">' + esc(T.t('deliveryLabel', state.lang)) + ' ' + esc(o.delivery_date) + '</span>' : '') + '</div>' +
      (itemsText ? '<div class="hist-card__items">' + esc(itemsText) + '</div>' : '') + '</div>';
  }

  // ---------------------------------------------------------------------------
  // 予約（機能フラグ・OFF時 Telegram案内・§11/§10-2）
  // ---------------------------------------------------------------------------
  function doReserve(p) {
    // ★submit は機能フラグ。OFF時はサーバが案内文言を返す（B1確定文言）。
    Api.reserve({ roundId: state.round ? state.round['回ID'] : '', items: p ? [{ '商品ID': p['商品ID'], '数量': 1 }] : [] })
      .then(function (res) {
        var msg = res ? (state.lang === 'en' ? (res.message_en || res.message) : (res.message_ja || res.message)) : '';
        toast('info', msg || (state.lang === 'en' ? T.T.reserveDisabled.en : T.T.reserveDisabled.ja));
      })
      .catch(function () { toast('info', state.lang === 'en' ? T.T.reserveDisabled.en : T.T.reserveDisabled.ja); });
  }

  // ---------------------------------------------------------------------------
  // 小物
  // ---------------------------------------------------------------------------
  function findProductById(id) { for (var i = 0; i < state.products.length; i++) { if (String(state.products[i]['商品ID']) === String(id)) { return state.products[i]; } } return null; }
  function catKeyOf(p) {
    var c = String(p.category || '').trim();
    if (!c) { return 'その他'; }
    for (var i = 0; i < T.CATEGORIES.length; i++) { if (T.CATEGORIES[i].key === c) { return c; } }
    return 'その他';
  }
  function money(n) { return '$' + Number(n || 0).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 }); }
  function round2(n) { return Math.round((Number(n) + Number.EPSILON) * 100) / 100; }
  function fmtQty(q) { return (Math.round(q) === q) ? String(q) : String(q); }
  function fmtDate(iso) { var m = String(iso || '').match(/^(\d{4}-\d{2}-\d{2})/); return m ? m[1] : String(iso || ''); }
  function badge(tone, text) { return '<span class="badge badge--' + tone + '"><span class="badge__dot" style="background:currentColor"></span>' + esc(text) + '</span>'; }
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  function newUuid() { try { return crypto.randomUUID(); } catch (e) { return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, function (c) { var r = Math.random() * 16 | 0; return (c === 'x' ? r : (r & 0x3 | 0x8)).toString(16); }); } }
  function setBtnBusy(btn, busy) { if (!btn) { return; } btn.disabled = busy; if (busy) { btn.dataset._label = btn.textContent; btn.textContent = T.t('processing', state.lang); } else if (btn.dataset._label) { btn.textContent = btn.dataset._label; } }
  function toast(kind, html) {
    var el = document.createElement('div');
    el.className = 'toast toast--' + kind; el.innerHTML = '<span>' + html + '</span>';
    els.toastHost.appendChild(el);
    setTimeout(function () { el.remove(); }, 3800);
  }
  function announce(text) { if (els.live) { els.live.textContent = text; } }

  // 画像onerror用のプレート戻し（グローバル・§8-3）
  function plateFallback(catKey, glyphCls) {
    var meta = T.categoryMeta(catKey);
    return '<span class="' + glyphCls + '">' + GLYPHS.get(catKey) + '</span>' +
      '<span class="card__plate-label">' + esc(meta[state.lang] || meta.ja) + '</span>';
  }
  window.__plateErr = function (img) {
    var plate = img.closest('[data-cat]');
    if (plate) { plate.innerHTML = plateFallback(plate.getAttribute('data-cat'), plate.getAttribute('data-glyphcls')); }
  };

  document.addEventListener('DOMContentLoaded', init);
})();
