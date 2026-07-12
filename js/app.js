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
    mode: 'live',        // live | reference | none（B1追補・doGet catalog の mode。旧応答は live 扱い）
    round: null,
    reserveEnabled: false,
    customer: {},
    products: [],
    askProducts: [],     // ASK品（価格未定・注文UIなし・B1追補§2）
    reference: null,     // 参考表示中の元回情報 {回ID, order_date, delivery_date}（B1追補§4）
    nextOrderDate: '',
    nextOrderOpenTime: '',
    nextCloseTime: '',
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
      // ★mode 欠如＝旧レスポンス（ASK対応前）は live 扱いにフォールバック（B1追補・後方互換）。
      state.mode = res.mode || 'live';
      state.reserveEnabled = !!res.reserveEnabled;
      state.customer = res.customer || {};
      state.categoryNotes = res.categoryNotes || {};
      state.askProducts = res.askProducts || [];

      if (state.mode === 'reference') {
        // 参考表示（週またぎ・B1追補§4）：round は無い。前回情報＋次回発注案内のみ。
        state.round = null;
        state.products = [];
        state.reference = res.reference || null;
        state.nextOrderDate = res.nextOrderDate || '';
        state.nextOrderOpenTime = res.nextOrderOpenTime || '';
        state.nextCloseTime = res.nextCloseTime || '';
      } else {
        state.round = res.round || null;
        state.products = res.products || [];
        state.reference = null;
      }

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
    updateHeaderVisibility();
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

  // 参考表示モードはカートに追加できる導線が無いため、カートアイコンごと隠す（B1追補§4-3）。
  function updateHeaderVisibility() {
    var cartBtn = document.getElementById('cartBtn');
    if (cartBtn) { cartBtn.hidden = (state.mode === 'reference'); }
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
    // 参考表示は round が無くても専用データ（reference/askProducts）で表示する（B1追補§4）。
    // それ以外（mode:'none' や旧仕様の未公開等）で round も無ければ空表示。
    if (state.mode !== 'reference' && !state.round) {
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
    // 参考表示は全カード0.85透過（B1追補§4-2）。コンテナにクラスを付け、以降の再描画（chips切替等）でも保持する。
    html += '<div id="catalogResults"' + (state.mode === 'reference' ? ' class="is-reference"' : '') + '></div>';
    els.main.innerHTML = html;

    var search = document.getElementById('searchInput');
    search.addEventListener('input', function () { state.search = search.value; renderCatalogResults(); });

    renderChips();
    renderCatalogResults();
  }

  // 局面バナー（B1追補§6・3状態：参考表示／公開・発注前／発注受付中）。
  //   時刻は round.orderOpenTime/closeTime（または参考表示時は nextOrderOpenTime）を差し込む。ハードコード禁止。
  function bannerHtml() {
    if (state.mode === 'reference') { return referenceBannerHtml(); }
    var r = state.round;
    if (!r) { return ''; }
    // 局面⑥（締切後〜締めバッチによる切替まで。バッチ遅延時も含む）は「受付終了」を明示。
    //   canOrder=false を一律「{openTime}開始」にすると締切後に開始予告を誤表示するため（レビュー中#3）。
    if (r.phase === '⑥') {
      return '<div class="phase-banner phase-banner--info"><span>' + esc(T.t('banner6', state.lang)) + '</span></div>';
    }
    var canOrder = !!r.canOrder;
    var tone = canOrder ? 'fresh' : 'info';
    var key = canOrder ? 'banner5' : 'banner2';
    var text = canOrder
      ? T.t(key, state.lang, { closeTime: r.closeTime || '' })
      : T.t(key, state.lang, { openTime: r.orderOpenTime || '' });
    var count = '';
    if (canOrder) {
      var rem = remainingToClose(r);
      if (rem) { count = '<span class="phase-banner__count">' + esc(T.t('closesIn', state.lang, { t: rem })) + '</span>'; }
    }
    return '<div class="phase-banner phase-banner--' + tone + '"><span>' + esc(text) + '</span>' + count + '</div>';
  }

  // 参考表示モードの固定バナー（B1追補§4-1）。
  function referenceBannerHtml() {
    var dateLabel = formatNextOrderDate_(state.nextOrderDate, state.lang);
    var text = T.t('bannerReference', state.lang, { date: dateLabel, openTime: state.nextOrderOpenTime || '' });
    return '<div class="phase-banner phase-banner--info"><span>' + esc(text) + '</span></div>';
  }

  // 'YYYY-MM-DD' → 日英の確定書式（ja: M月D日(日) / en: Jul 20 (Sun)）。年月日を数値分解して構築（UTC解釈のズレを避ける）。
  function formatNextOrderDate_(dateStr, lang) {
    var m = String(dateStr || '').match(/^(\d{4})-(\d{2})-(\d{2})/);
    if (!m) { return String(dateStr || ''); }
    var y = parseInt(m[1], 10), mo = parseInt(m[2], 10), d = parseInt(m[3], 10);
    var wd = new Date(y, mo - 1, d).getDay();
    if (lang === 'en') {
      var monthsEn = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
      var wdEn = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
      return monthsEn[mo - 1] + ' ' + d + ' (' + wdEn[wd] + ')';
    }
    var wdJa = ['日', '月', '火', '水', '木', '金', '土'];
    return mo + '月' + d + '日(' + wdJa[wd] + ')';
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

  // カタログ・参考表示を問わず「今表示され得る全品」（価格つき＋ASK）。B1追補§3-3：ASK品しか無いカテゴリもチップ対象。
  function allVisibleItems() { return (state.products || []).concat(state.askProducts || []); }

  function presentCategoryKeys() {
    var set = {};
    var items = allVisibleItems();
    for (var i = 0; i < items.length; i++) { set[catKeyOf(items[i])] = true; }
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

  // 結果件数・カテゴリ絞り込み・検索はASK品も対象にする（B1追補§3-3：ASK品も件数に含め、価格/在庫系フィルタは無いため素通し）。
  function filteredProducts() {
    var q = state.search.trim().toLowerCase();
    var cat = state.selectedCategory;
    return allVisibleItems().filter(function (p) {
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
    // A13-3：カテゴリ注意書きは元カテゴリ基準。養殖鮮魚は鮮魚の注記を引き継ぐ。
    var note = state.categoryNotes[catKey] || (catKey === '養殖鮮魚' ? state.categoryNotes['鮮魚'] : null);
    if (note && (note.ja || note.en)) {
      head += '<div class="cat-note"><span class="cat-note__icon">▲</span><span>' + esc(state.lang === 'en' ? (note.en || note.ja) : (note.ja || note.en)) + '</span></div>';
    }
    // B1追補§3-1：カテゴリ内は価格つきを先・ASK品を後ろに寄せる（並び順自体は取込順のまま）。
    var priced = items.filter(function (p) { return !p.ask; });
    var askItems = items.filter(function (p) { return !!p.ask; });
    // A13：サイズバリアントはまとめカード（variantGroup）、それ以外は単品カード。
    var cards = '<div class="card-grid">';
    var built = buildCards_(priced);
    for (var i = 0; i < built.length; i++) {
      cards += (built[i].kind === 'group') ? variantCardHtml(built[i].g.members) : cardHtml(built[i].p);
    }
    if (askItems.length) {
      // 価格つき商品と両方ある時だけサブ区切りを入れる（§3-2）。参考表示は全品ASKなので priced が空＝区切りなし。
      if (priced.length) { cards += subDividerHtml(); }
      for (var k = 0; k < askItems.length; k++) { cards += askCardHtml(askItems[k]); }
    }
    cards += '</div>';
    return head + cards + '</div>';
  }

  // カテゴリ内サブ区切り「価格確定待ち / Awaiting price」（B1追補§3-2）。
  function subDividerHtml() {
    return '<div class="cat-subdivider"><span class="cat-subdivider__label">' + esc(T.t('awaitingPrice', state.lang)) + '</span></div>';
  }

  // 表示単位のカードを「単品」と「サイズまとめ（variantGroup）」に振り分ける（順序保持）。
  function buildCards_(items) {
    var order = [], groups = {};
    for (var i = 0; i < items.length; i++) {
      var p = items[i];
      var vg = String(p['variantGroup'] || '');
      if (!vg) { order.push({ kind: 'single', p: p }); continue; }
      if (!groups[vg]) { groups[vg] = { members: [] }; order.push({ kind: 'group', g: groups[vg] }); }
      groups[vg].members.push(p);
    }
    return order.map(function (o) {
      return (o.kind === 'group' && o.g.members.length === 1) ? { kind: 'single', p: o.g.members[0] } : o;
    });
  }

  // サイズまとめカード（サイズ選択UI）。選択で価格・在庫バッジ・追加ボタンを差し替える。
  function variantCardHtml(members) {
    var first = members[0];
    var meta = T.categoryMeta(catKeyOf(first));
    var plate = plateInner(first, 'card__plate-glyph');
    var nameEn = first.name_en ? '<div class="card__name-en">' + esc(first.name_en) + '</div>' : '';
    var options = members.map(function (p, i) {
      var so = (p.stockTracked && p['売切れ']) ? ' (' + T.t('soldOut', state.lang) + ')' : '';
      var formLbl = formLabel(p); // 形態まとめ時に選択肢へ形態名も表示（サイズのみまとめでは同一）
      var szLabel = (formLbl ? formLbl + ' ' : '') + (p.size ? p.size : ('#' + (i + 1))) + '  ' + money(p.price_value_USD) + so;
      return '<option value="' + esc(p['商品ID']) + '">' + esc(szLabel) + '</option>';
    }).join('');
    return '<div class="card card--variant" data-id="' + esc(first['商品ID']) + '">' +
      '<div class="card__plate" data-open="' + esc(first['商品ID']) + '" data-cat="' + esc(catKeyOf(first)) + '" data-glyphcls="card__plate-glyph" style="background:' + (meta.tint || 'var(--color-brand-marine-tint)') + '">' +
      plate + '<span class="card__badge" data-vgbadge></span></div>' +
      '<div class="card__name-ja" data-open="' + esc(first['商品ID']) + '">' + esc(displayName(first)) + '</div>' + nameEn +
      '<div class="card__variant-sel"><label class="card__variant-label">' + esc(T.t('chooseSize', state.lang)) + '</label>' +
      '<select class="card__variant-select" data-vgselect>' + options + '</select></div>' +
      '<div data-vgprice></div><div data-vgaction></div></div>';
  }

  function cardHtml(p) {
    var meta = T.categoryMeta(catKeyOf(p));
    var soldout = !!(p.stockTracked && p['売切れ']);
    var plate = plateInner(p, 'card__plate-glyph');
    var badge_ = stockBadgeHtml(p);
    var topLeft = topLeftBadgeHtml(p);
    var nameEn = p.name_en ? '<div class="card__name-en">' + esc(p.name_en) + '</div>' : '';
    var spec = specLine(p);
    var action = cardActionHtml(p, soldout);
    return '<div class="card' + (soldout ? ' is-soldout' : '') + '" data-id="' + esc(p['商品ID']) + '">' +
      '<div class="card__plate" data-open="' + esc(p['商品ID']) + '" data-cat="' + esc(catKeyOf(p)) + '" data-glyphcls="card__plate-glyph" style="background:' + (meta.tint || 'var(--color-brand-marine-tint)') + '">' +
      plate + topLeft + (badge_ ? '<span class="card__badge">' + badge_ + '</span>' : '') + '</div>' +
      '<div class="card__name-ja" data-open="' + esc(p['商品ID']) + '">' + esc(displayName(p)) + '</div>' + nameEn +
      variantSubtitleHtml(p, 'card__subtitle') +
      (spec ? '<div class="card__spec">' + esc(spec) + '</div>' : '') +
      minFromHtml(p) + priceBlockHtml(p) + action + '</div>';
  }

  // 左上バッジ「新着/価格確定」（B1追補§5）。coral禁止＝info色のみ。isNew/pricedNowはサーバ由来（無ければ非表示）。
  //   ※base_codeバリアントまとめカード（variantCardHtml）への適用はB1追補§8オープン論点1につき未実装（実機確認待ち）。
  function topLeftBadgeHtml(p) {
    if (p.isNew) { return '<span class="card__badge card__badge--left">' + badge('info', T.t('newBadge', state.lang)) + '</span>'; }
    if (p.pricedNow) { return '<span class="card__badge card__badge--left">' + badge('info', T.t('pricedBadge', state.lang)) + '</span>'; }
    return '';
  }

  // ASKカード（B1追補§2）。価格・数量ステッパ・カート追加・予約ボタンは一切生成しない（非表示ではなく非存在）。
  //   参考表示モード（state.mode==='reference'）ではバッジ/ノート文言と透過（§4-2）をコンテナ側で切り替える。
  function askCardHtml(p) {
    var meta = T.categoryMeta(catKeyOf(p));
    var isRef = (state.mode === 'reference');
    var plate = plateInner(p, 'card__plate-glyph');
    var rightBadge = badge('info', isRef ? T.t('previewBadge', state.lang) : T.t('askBadge', state.lang));
    // 参考表示は「新着」の概念が無い（前回の品揃えを眺めているだけ）ため、通常週のみ isNew を見る。
    var leftBadge = (!isRef && p.isNew) ? '<span class="card__badge card__badge--left">' + badge('info', T.t('newBadge', state.lang)) + '</span>' : '';
    var nameEn = p.name_en ? '<div class="card__name-en">' + esc(p.name_en) + '</div>' : '';
    var spec = specLine(p);
    var noteText = isRef ? T.t('previewNote', state.lang) : T.t('askNote', state.lang);
    return '<div class="card card--ask" data-id="' + esc(p['商品ID']) + '">' +
      '<div class="card__plate" data-open="' + esc(p['商品ID']) + '" data-cat="' + esc(catKeyOf(p)) + '" data-glyphcls="card__plate-glyph" style="background:' + (meta.tint || 'var(--color-brand-marine-tint)') + '">' +
      plate + leftBadge + '<span class="card__badge">' + rightBadge + '</span></div>' +
      '<div class="card__name-ja" data-open="' + esc(p['商品ID']) + '">' + esc(displayName(p)) + '</div>' + nameEn +
      variantSubtitleHtml(p, 'card__subtitle') +
      (spec ? '<div class="card__spec">' + esc(spec) + '</div>' : '') +
      '<div class="card__ask-note">' + esc(noteText) + '</div>' +
      '<button type="button" class="card__viewlink" data-open="' + esc(p['商品ID']) + '">' + esc(T.t('viewDetails', state.lang)) + '</button>' +
      '</div>';
  }

  // A13：価格ブロック。実重量待ち（kg単価×個数）は「$X / kg」＋「重量は出荷時確定」注記。
  function priceBlockHtml(p) {
    if (isEstimate(p)) {
      return '<div class="card__price"><span class="card__price-underline">' + money(p.price_value_USD) + '</span>' +
        '<span class="unit"> / kg</span></div>' +
        '<div class="est-note">' + esc(T.t('finalWeight', state.lang)) + '</div>';
    }
    return '<div class="card__price"><span class="card__price-underline">' + money(p.price_value_USD) + '</span>' +
      '<span class="unit"> / ' + esc(unitLabel(p, state.lang)) + '</span></div>';
  }

  // A13-4/#5：最低数量表記（「最低〇匹から」）を出す商品のみ。
  function minFromHtml(p) {
    if (!p['最低数量表記'] || !minQtyOf(p)) { return ''; }
    return '<div class="card__minfrom">' + esc(T.t('minFrom', state.lang, { n: minQtyOf(p), unit: unitLabel(p, state.lang) })) + '</div>';
  }

  function displayName(p) {
    // 主言語。en選択時は name_en 優先だが空なら name_ja（§3-4 フォールバック）
    if (state.lang === 'en') { return p.name_en || p.name_ja || ''; }
    return p.name_ja || p.name_en || '';
  }
  function specLine(p) {
    // 形態名は spec 行ではなくサブタイトル（商品番号＋形態名）で見せる（重複回避・team lead確定）。
    var bits = [];
    if (p.origin) { bits.push(p.origin); }
    if (p.size) { bits.push(p.size); }
    return bits.join(' / ');
  }
  // 形態（form）の表示名（言語別・サーバ導出。無ければ空）。
  function formLabel(p) { return (state.lang === 'en') ? (p['form表示_en'] || '') : (p['form表示_ja'] || ''); }
  // 形態を持つ商品のサブタイトル「商品番号＋形態名」（form無しは空）。例 ja「K150-SD・セミドレス」/ en「K150-SD · Semi-dressed」
  function variantSubtitle(p) {
    var lbl = formLabel(p);
    if (!lbl) { return ''; }
    var sep = (state.lang === 'en') ? ' · ' : '・';
    return String(p['商品ID'] || '') + sep + lbl;
  }
  function variantSubtitleHtml(p, cls) {
    var s = variantSubtitle(p);
    return s ? '<div class="' + cls + '">' + esc(s) + '</div>' : '';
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
      var step = stepOf(p);
      var init = floorQty(p);
      var unit = unitLabel(p, state.lang);
      return '<div class="card__add">' +
        '<div class="stepper" data-step="' + step + '">' +
        '<button type="button" class="stepper__btn" data-act="dec">−</button>' +
        '<input class="stepper__val num" data-qty type="text" inputmode="decimal" value="' + init + '" />' +
        '<button type="button" class="stepper__btn" data-act="inc">＋</button>' +
        '<span class="stepper__unit">' + esc(unit) + '</span></div>' +
        '<button type="button" class="btn btn--order btn--sm" data-add="' + esc(p['商品ID']) + '">' + esc(T.t('add', state.lang)) + '</button>' +
        '</div>';
    }
    // 発注不可局面：予約ボタン（info・アウトライン・§10-2）
    return '<button type="button" class="btn btn--reserve btn--sm" data-reserve="' + esc(p['商品ID']) + '">' + esc(T.t('reserve', state.lang)) + '</button>';
  }

  function bindCardEvents(host) {
    // 詳細を開く（単品・まとめ共通）
    host.querySelectorAll('[data-open]').forEach(function (el) {
      el.addEventListener('click', function () { openDetail(el.getAttribute('data-open')); });
    });
    // ステッパ（まとめカードは bindVariantCards_ が担当するので除外）
    host.querySelectorAll('.stepper').forEach(function (st) {
      if (st.closest('.card--variant')) { return; }
      bindStepper(st, findProductById(st.closest('.card').getAttribute('data-id')));
    });
    // 追加（まとめカードは除外）
    host.querySelectorAll('[data-add]').forEach(function (btn) {
      if (btn.closest('.card--variant')) { return; }
      btn.addEventListener('click', function () {
        var p = findProductById(btn.getAttribute('data-add'));
        var st = btn.parentNode.querySelector('.stepper');
        var qty = clampQty(p, parseFloat(st.querySelector('[data-qty]').value));
        addToCart(p, qty);
        toast('success', T.t('add', state.lang) + ' ✓ ' + esc(displayName(p)));
      });
    });
    // 予約（まとめカードは除外・まとめ側で処理）
    host.querySelectorAll('[data-reserve]').forEach(function (btn) {
      if (btn.closest('.card--variant')) { return; }
      btn.addEventListener('click', function () { doReserve(findProductById(btn.getAttribute('data-reserve'))); });
    });
    // サイズまとめカードのサイズ選択・追加
    bindVariantCards_(host);
  }

  // サイズまとめカード：選択に応じて価格/在庫バッジ/追加ボタンを差し替え、追加を選択サイズで行う。
  function bindVariantCards_(host) {
    host.querySelectorAll('.card--variant').forEach(function (card) {
      var select = card.querySelector('[data-vgselect]');
      var priceHost = card.querySelector('[data-vgprice]');
      var actionHost = card.querySelector('[data-vgaction]');
      var badgeHost = card.querySelector('[data-vgbadge]');
      function renderSel() {
        var p = findProductById(select.value);
        if (!p) { return; }
        var soldout = !!(p.stockTracked && p['売切れ']);
        priceHost.innerHTML = priceBlockHtml(p);
        if (badgeHost) { badgeHost.innerHTML = stockBadgeHtml(p); }
        actionHost.innerHTML = cardActionHtml(p, soldout);
        var st = actionHost.querySelector('.stepper');
        if (st) { bindStepper(st, p); }
        var addBtn = actionHost.querySelector('[data-add]');
        if (addBtn) {
          addBtn.addEventListener('click', function () {
            var stp = actionHost.querySelector('.stepper');
            var qty = clampQty(p, parseFloat(stp.querySelector('[data-qty]').value));
            addToCart(p, qty);
            toast('success', T.t('add', state.lang) + ' ✓ ' + esc(displayName(p)));
          });
        }
        var rBtn = actionHost.querySelector('[data-reserve]');
        if (rBtn) { rBtn.addEventListener('click', function () { doReserve(p); }); }
      }
      select.addEventListener('change', renderSel);
      renderSel();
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
    // A13-4：下限＝ステップと最低注文数量の大きい方（マイナス/未満は不可）。上限＝在庫残数。
    var floor = floorQty(p);
    var decimal = T.unitIsDecimal(p['注文単位'] || p.order_unit);
    if (!isFinite(v) || v < floor) { v = floor; }
    if (!decimal) { v = Math.round(v); }
    if (v < floor) { v = floor; }
    if (p.stockTracked && typeof p['残数'] === 'number' && v > p['残数']) { v = p['残数']; }
    return v;
  }

  // ---------------------------------------------------------------------------
  // 詳細（オーバーレイシート・§7-2）
  // ---------------------------------------------------------------------------
  function openDetail(id) { state.detail = findProductById(id); renderDetailOverlay(); }
  function closeDetail() { state.detail = null; renderDetailOverlay(); }

  function isAskProduct(p) { return !!(p && p.ask); }

  function renderDetailOverlay() {
    var existing = document.getElementById('overlayHost');
    if (!state.detail) { if (existing) { existing.remove(); } return; }
    var p = state.detail;
    var body = isAskProduct(p) ? askDetailBodyHtml(p) : normalDetailBodyHtml(p);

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

  // 通常商品の詳細シート本体（従来どおり・本体§7-2）。
  function normalDetailBodyHtml(p) {
    var meta = T.categoryMeta(catKeyOf(p));
    var soldout = !!(p.stockTracked && p['売切れ']);
    var note = state.categoryNotes[catKeyOf(p)];

    return '<div class="sheet">' +
      '<div class="sheet__head"><button type="button" class="sheet__back" id="detailBack">← ' + esc(T.t('back', state.lang)) + '</button></div>' +
      '<div class="sheet__plate" data-cat="' + esc(catKeyOf(p)) + '" data-glyphcls="sheet__plate-glyph" style="background:' + (meta.tint || 'var(--color-brand-marine-tint)') + '">' +
      plateInner(p, 'sheet__plate-glyph') + '</div>' +
      '<div class="detail__name-ja">' + esc(displayName(p)) + '</div>' +
      (p.name_en ? '<div class="detail__name-en">' + esc(state.lang === 'en' ? (p.name_ja || '') : p.name_en) + '</div>' : '') +
      variantSubtitleHtml(p, 'detail__subtitle') +
      '<div class="detail__meta">' +
      '<span class="detail__cat-chip" style="background:' + (meta.tint || '#eee') + '">' + esc(meta[state.lang] || meta.ja) + '</span>' +
      (p.origin ? '<span>' + esc(p.origin) + '</span>' : '') + (p.size ? '<span>' + esc(p.size) + '</span>' : '') +
      '</div>' +
      '<div class="detail__price"><span class="card__price-underline">' + money(p.price_value_USD) + '</span>' +
      '<span class="unit"> / ' + esc(isEstimate(p) ? 'kg' : unitLabel(p, state.lang)) + '</span></div>' +
      (isEstimate(p) ? '<div class="est-note">' + esc(T.t('finalWeight', state.lang)) + '</div>' : '') +
      minFromHtml(p) +
      '<div style="margin-top:var(--space-2)">' + stockBadgeHtml(p) + '</div>' +
      (note && (note.ja || note.en) ? '<div class="cat-note" style="margin-top:var(--space-3)"><span class="cat-note__icon">▲</span><span>' +
        esc(state.lang === 'en' ? (note.en || note.ja) : (note.ja || note.en)) + '</span></div>' : '') +
      detailActionHtml(p, soldout) +
      '</div>';
  }

  // ASK/参考品の詳細シート本体（B1追補§2-5）。価格行→案内ブロックに置換。数量・追加/予約ボタンは無し。
  //   サイズ・形態選択は閲覧目的で残す想定だが、サーバはASK品にvariantGroupを付与しないため現状は選択UI自体が発生しない。
  function askDetailBodyHtml(p) {
    var meta = T.categoryMeta(catKeyOf(p));
    var isRef = (state.mode === 'reference');
    var badgeLabel = isRef ? T.t('previewBadge', state.lang) : T.t('askBadge', state.lang);
    // 参考表示の詳細案内文は明文仕様が無いため、カードと同じ短文（現在ご注文いただけません）を流用（要オーケストレーター確認）。
    var noteText = isRef ? T.t('previewNote', state.lang) : T.t('askDetailNote', state.lang);
    var note = state.categoryNotes[catKeyOf(p)];

    return '<div class="sheet">' +
      '<div class="sheet__head"><button type="button" class="sheet__back" id="detailBack">← ' + esc(T.t('back', state.lang)) + '</button></div>' +
      '<div class="sheet__plate" data-cat="' + esc(catKeyOf(p)) + '" data-glyphcls="sheet__plate-glyph" style="background:' + (meta.tint || 'var(--color-brand-marine-tint)') + '">' +
      plateInner(p, 'sheet__plate-glyph') + '</div>' +
      '<div class="detail__name-ja">' + esc(displayName(p)) + '</div>' +
      (p.name_en ? '<div class="detail__name-en">' + esc(state.lang === 'en' ? (p.name_ja || '') : p.name_en) + '</div>' : '') +
      variantSubtitleHtml(p, 'detail__subtitle') +
      '<div class="detail__meta">' +
      '<span class="detail__cat-chip" style="background:' + (meta.tint || '#eee') + '">' + esc(meta[state.lang] || meta.ja) + '</span>' +
      (p.origin ? '<span>' + esc(p.origin) + '</span>' : '') + (p.size ? '<span>' + esc(p.size) + '</span>' : '') +
      '</div>' +
      '<div style="margin-top:var(--space-2)">' + badge('info', badgeLabel) + '</div>' +
      '<div class="ask-advisory">' + esc(noteText) + '</div>' +
      (note && (note.ja || note.en) ? '<div class="cat-note" style="margin-top:var(--space-3)"><span class="cat-note__icon">▲</span><span>' +
        esc(state.lang === 'en' ? (note.en || note.ja) : (note.ja || note.en)) + '</span></div>' : '') +
      '</div>';
  }

  function detailActionHtml(p, soldout) {
    if (state.round && state.round.canOrder) {
      if (soldout) { return '<div class="detail__row"><button type="button" class="btn" disabled>' + esc(T.t('soldOut', state.lang)) + '</button></div>'; }
      var step = stepOf(p);
      var init = floorQty(p);
      return '<div class="detail__row"><div class="stepper" data-step="' + step + '">' +
        '<button type="button" class="stepper__btn" data-act="dec">−</button>' +
        '<input class="stepper__val num" data-qty type="text" inputmode="decimal" value="' + init + '" />' +
        '<button type="button" class="stepper__btn" data-act="inc">＋</button>' +
        '<span class="stepper__unit">' + esc(unitLabel(p, state.lang)) + '</span></div></div>' +
        '<button type="button" class="btn btn--order btn--lg" data-add="1">' + esc(T.t('addToCart', state.lang)) + '</button>';
    }
    return '<button type="button" class="btn btn--reserve btn--lg" data-reserve="1">' + esc(T.t('reserve', state.lang)) + '</button>';
  }

  // ---------------------------------------------------------------------------
  // カート
  // ---------------------------------------------------------------------------
  function addToCart(p, qty) {
    var id = p['商品ID'];
    var prevMemo = (state.cart[id] && state.cart[id].memo) || '';
    state.cart[id] = { p: p, qty: qty, memo: prevMemo };
    updateCartBar();
  }
  function removeFromCart(id) { delete state.cart[id]; if (state.view === 'cart') { renderCart(); } updateCartBar(); }
  function cartItems() { return Object.keys(state.cart).map(function (id) { return state.cart[id]; }); }
  // A13-2：合計を「確定分」と「目安分（実重量待ち）」に分ける。目安重量が無い実重量待ちは数値化せず注記のみ。
  //   各行は round2 してから合算（サーバ 30_order.gs と一致・D1-06。小数数量の1¢差を防ぐ）。
  function cartTotals() {
    var confirmed = 0, estimate = 0, hasUnknown = false;
    cartItems().forEach(function (c) {
      var p = c.p;
      if (isEstimate(p)) {
        var w = Number(p['目安重量kg']);
        if (isFinite(w) && w > 0) { estimate += round2(c.qty * w * p.price_value_USD); }
        else { hasUnknown = true; }
      } else { confirmed += round2(c.qty * p.price_value_USD); }
    });
    return { confirmed: round2(confirmed), estimate: round2(estimate), hasUnknown: hasUnknown,
      hasEstimate: (estimate > 0 || hasUnknown) };
  }
  // 単一値（カートバッジ/バー用）＝確定分＋目安分の合算。
  function cartTotal() { var t = cartTotals(); return round2(t.confirmed + t.estimate); }
  function cartCount() { return cartItems().length; }

  // 合計ブロック（目安があれば2段表示・A13-2表示ルール）
  function totalBlockHtml() {
    var t = cartTotals();
    if (!t.hasEstimate) {
      return '<div class="cart-total"><span class="cart-total__label">' + esc(T.t('total', state.lang)) + '</span>' +
        '<span class="cart-total__value num" id="cartTotalValue">' + money(t.confirmed) + '</span></div>';
    }
    var estStr = (t.estimate > 0)
      ? esc(T.t('approx', state.lang, { x: money(t.estimate) }))
      : esc(T.t('finalWeight', state.lang));
    return '<div class="cart-total cart-total--split">' +
      '<div class="cart-total__row"><span class="cart-total__label">' + esc(T.t('confirmedPortion', state.lang)) + '</span>' +
      '<span class="cart-total__value num">' + money(t.confirmed) + '</span></div>' +
      '<div class="cart-total__row"><span class="cart-total__label">' + esc(T.t('estimate', state.lang)) + '</span>' +
      '<span class="cart-total__value num est">' + estStr + '</span></div>' +
      '<div class="cart-total__hint">' + esc(T.t('estimateHint', state.lang)) + '</div></div>';
  }

  // 希望kgメモ欄（メモ欄=TRUE の商品のみ・カート明細・任意入力・A13-5）
  function memoFieldHtml(p, c) {
    var label = p['メモ欄ラベル'] || T.t('preferredKg', state.lang);
    return '<div class="cart-line__memo"><label class="cart-line__memo-label">' + esc(label) + '</label>' +
      '<input type="text" class="cart-line__memo-input" data-memo="' + esc(p['商品ID']) + '" value="' + esc(c.memo || '') +
      '" placeholder="' + esc(T.t('preferredKg', state.lang)) + '" /></div>';
  }

  function updateCartBar() {
    var n = cartCount();
    if (els.cartBadge) { els.cartBadge.hidden = (n === 0); els.cartBadge.textContent = n; }
    // 参考表示モードは固定フッタのカートバーも非表示（B1追補§4-3・カート導線が無いため）。
    var showBar = (n > 0 && state.view === 'catalog' && state.mode !== 'reference');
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
      var est = isEstimate(p);
      var w = Number(p['目安重量kg']);
      var amtHtml;
      if (est && isFinite(w) && w > 0) {
        amtHtml = '<div class="cart-line__amount num est">' + esc(T.t('approx', state.lang, { x: money(round2(c.qty * w * p.price_value_USD)) })) + '</div>';
      } else if (est) {
        amtHtml = '<div class="cart-line__amount est-note">' + esc(T.t('finalWeight', state.lang)) + '</div>';
      } else {
        amtHtml = '<div class="cart-line__amount num">' + money(round2(c.qty * p.price_value_USD)) + '</div>';
      }
      var unitPriceStr = est ? (money(p.price_value_USD) + ' / kg · ' + esc(T.t('finalWeight', state.lang)))
        : (money(p.price_value_USD) + ' / ' + esc(unitLabel(p, state.lang)));
      var maxNote = (p.stockTracked && typeof p['残数'] === 'number' && c.qty >= p['残数'])
        ? '<span class="cart-line__max">' + esc(T.t('max', state.lang, { n: p['残数'] })) + '</span>' : '';
      var memoField = p['メモ欄'] ? memoFieldHtml(p, c) : '';
      html += '<div class="cart-line" data-id="' + esc(p['商品ID']) + '">' +
        '<div><div class="cart-line__name">' + esc(displayName(p)) + '</div>' +
        '<div class="cart-line__unitprice">' + unitPriceStr + '</div>' +
        '<div class="cart-line__ctrl"><div class="stepper" data-step="' + stepOf(p) + '">' +
        '<button type="button" class="stepper__btn" data-act="dec">−</button>' +
        '<input class="stepper__val num" data-qty type="text" inputmode="decimal" value="' + c.qty + '" />' +
        '<button type="button" class="stepper__btn" data-act="inc">＋</button></div>' +
        '<button type="button" class="cart-line__remove" data-remove="' + esc(p['商品ID']) + '">✕</button>' + maxNote + '</div>' +
        memoField + '</div>' +
        amtHtml + '</div>';
    }
    html += totalBlockHtml();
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
      var floor = floorQty(p);
      function set(v) { var q = clampQty(p, v); state.cart[id].qty = q; renderCart(); updateCartBar(); }
      st.querySelector('[data-act="dec"]').addEventListener('click', function () {
        var q = (parseFloat(input.value) || step) - step; if (q < floor) { removeFromCart(id); return; } set(q);
      });
      st.querySelector('[data-act="inc"]').addEventListener('click', function () { set((parseFloat(input.value) || 0) + step); });
      input.addEventListener('change', function () { set(parseFloat(input.value)); });
      line.querySelector('[data-remove]').addEventListener('click', function () { removeFromCart(id); });
      var memoInput = line.querySelector('[data-memo]');
      if (memoInput) { memoInput.addEventListener('input', function () { state.cart[id].memo = memoInput.value; }); }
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
      var c = items[i], p = c.p;
      var est = isEstimate(p);
      var w = Number(p['目安重量kg']);
      var amtStr;
      if (est && isFinite(w) && w > 0) { amtStr = esc(T.t('approx', state.lang, { x: money(round2(c.qty * w * p.price_value_USD)) })); }
      else if (est) { amtStr = esc(T.t('finalWeight', state.lang)); }
      else { amtStr = money(round2(c.qty * p.price_value_USD)); }
      var memoStr = (p['メモ欄'] && c.memo) ? '<span class="summary-list__memo">（' + esc((p['メモ欄ラベル'] || T.t('preferredKg', state.lang)) + ': ' + c.memo) + '）</span>' : '';
      rows += '<div class="summary-list__row"><span>' + esc(displayName(p)) + ' × ' + fmtQty(c.qty) + ' ' + esc(unitLabel(p, state.lang)) + memoStr +
        '</span><span class="summary-list__amt' + (est ? ' est' : '') + '">' + amtStr + '</span></div>';
    }
    var deliver = state.round ? '<div class="deliver-note">' + esc(T.t('deliveryOn', state.lang, { date: state.round.delivery_date })) + '</div>' : '';
    return '<h2 class="sheet__title">' + esc(T.t('step1Title', state.lang)) + '</h2>' +
      '<div class="summary-list">' + rows + '</div>' + deliver +
      totalBlockHtml() +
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

    var items = cartItems().map(function (c) {
      var item = { '商品ID': c.p['商品ID'], '数量': c.qty };
      if (c.p['メモ欄'] && c.memo) { item['メモ'] = c.memo; } // 希望kgメモ（任意・A13-5）
      return item;
    });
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
      case 'min_qty':
        // A13-4：最低注文数量未満（サーバ再検証）。平易文言＋カートへ戻す。
        toast('warning', T.t('minQtyRejected', state.lang, { n: (res['最低'] != null ? res['最低'] : ''), unit: esc(res['単位'] || '') }));
        state.view = 'cart'; render();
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

  // 受領カードの合計表示（目安分があれば確定分＋お見積りに分ける・A13-2）
  function resultTotalHtml(r) {
    if (Number(r['目安合計_USD']) > 0) {
      return esc(T.t('confirmedPortion', state.lang)) + ': ' + money(r['確定合計_USD']) + '<br/>' +
        esc(T.t('estimate', state.lang)) + ': ' + esc(T.t('approx', state.lang, { x: money(r['目安合計_USD']) })) + '<br/>' +
        '<span class="est-note">' + esc(T.t('estimateHint', state.lang)) + '</span>';
    }
    return esc(T.t('total', state.lang)) + ': ' + money(r['合計_USD']);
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
      resultTotalHtml(r) + '</div>' +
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
  // ASK品は state.askProducts 側にいるため、通常商品で見つからなければそちらも探す（詳細オーバーレイ・カード共通）。
  function findProductById(id) {
    var i;
    for (i = 0; i < state.products.length; i++) { if (String(state.products[i]['商品ID']) === String(id)) { return state.products[i]; } }
    var asks = state.askProducts || [];
    for (i = 0; i < asks.length; i++) { if (String(asks[i]['商品ID']) === String(id)) { return asks[i]; } }
    return null;
  }
  function catKeyOf(p) {
    // A13-3：表示カテゴリ（養殖鮮魚分割・サーバ導出）を優先。無ければ元カテゴリ。
    var c = String(p['表示カテゴリ'] || p.category || '').trim();
    if (!c) { return 'その他'; }
    for (var i = 0; i < T.CATEGORIES.length; i++) { if (T.CATEGORIES[i].key === c) { return c; } }
    return 'その他';
  }
  // A13：表示単位（設定_注文単位で上書き済み）→ 言語別ラベル。無ければカタログ order_unit。
  function unitLabel(p, lang) { return T.unit(p['表示単位'] || p.order_unit, lang); }
  // 数量ステップ：注文単位が小数(kg)なら0.5、それ以外(個/pack/匹)は1。
  function stepOf(p) { return T.unitIsDecimal(p['注文単位'] || p.order_unit) ? 0.5 : 1; }
  // 最低注文数量（0＝指定なし）。
  function minQtyOf(p) { var m = Number(p['最低注文数量'] || 0); return (isFinite(m) && m > 0) ? m : 0; }
  // 実効下限（ステップと最低数量の大きい方）＝ステッパの初期値・下限。
  function floorQty(p) { var s = stepOf(p); var m = minQtyOf(p); return Math.max(s, m || s); }
  // 実重量待ち（kg単価×個数注文）か。
  function isEstimate(p) { return String(p['金額確定区分'] || '確定') === '実重量待ち'; }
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
