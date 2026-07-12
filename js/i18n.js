/*
 * i18n.js — B1 の確定文言（日本語 / English）・カテゴリ・単位対応表。
 *   ★UIに載る文言は B1 の「日本語 / English」対をそのまま実装する（意訳しない・§0/§3-4）。
 *   参照：§9-1（カテゴリ並び順の正）・§2-4（ティント）・§3-3（単位対応表）・§10-1（局面バナー）・
 *        §6-4（在庫バッジ）・§7-4/§7-5/§7-6（確定/結果/履歴）・§9-2（検索）。
 */
window.I18N = (function () {

  // ---- UI固定文言（key: {ja, en}）。{x} はプレースホルダ ----
  var T = {
    // ヘッダ・共通
    headerCatalog: { ja: '本日のカタログ', en: "Today's Catalog" },
    headerCart: { ja: 'カート', en: 'Your Cart' },
    headerCheckout: { ja: 'ご注文手続き', en: 'Checkout' },
    headerHistory: { ja: '注文履歴', en: 'History' },
    greeting: { ja: '{name} 様', en: 'Welcome, {name}' },
    loading: { ja: '読み込み中…', en: 'Loading…' },
    processing: { ja: '処理中…', en: 'Processing…' },
    loadError: { ja: '読み込みに失敗しました。再読み込みしてください。', en: 'Failed to load. Please retry.' },
    retry: { ja: '再読み込み', en: 'Retry' },
    noCatalog: { ja: '現在公開中のカタログがありません。', en: 'No catalog is available right now.' },
    back: { ja: '戻る', en: 'Back' },

    // アクセス／認証エラー（フォールバック。サーバmessage優先）
    noToken: { ja: '会社リンクからアクセスしてください。', en: 'Please open your company link to access.' },
    accessError: { ja: 'アクセスが確認できません。会社リンクから開き直してください。', en: 'Access could not be verified. Please reopen your company link.' },
    expired: { ja: 'リンクの有効期限が切れています。担当者へ再発行をご依頼ください。', en: 'Your link has expired. Please ask your contact to reissue it.' },

    // 局面バナー（B1追補§6・3状態に置き換え。時刻は round.orderOpenTime/closeTime を差し込む＝ハードコード禁止）
    banner2: { ja: '本日は発注日です。発注受付は{openTime}開始（価格確定・新商品は順次追加中）', en: "Today's the ordering day. Ordering opens at {openTime} (prices and new items are being added)" },
    banner5: { ja: '発注受付中（本日{closeTime}締切）', en: 'Ordering open — closes {closeTime} today' },
    // 締切後〜締めバッチ切替までの短い窓（局面⑥）。締めが遅延しても「受付中」と誤表示しない
    banner6: { ja: '本日の発注受付は終了しました', en: 'Ordering has closed for today' },
    closesIn: { ja: '締切まで {t}', en: 'Closes in {t}' },
    // 参考表示モードの固定バナー（B1追補§4-1。{date}/{openTime} を差し込む）
    bannerReference: {
      ja: '次回カタログ準備中／前回の品揃えを参考表示中／次回発注日: {date} {openTime}〜',
      en: "Next catalog in preparation / Showing last round's lineup for reference / Next ordering opens {date} at {openTime}"
    },

    // 検索・絞り込み（§9-2）
    searchPlaceholder: { ja: '商品を検索（名前・産地）', en: 'Search by name or origin' },
    itemsCount: { ja: '{n}件', en: '{n} items' },
    noItems: { ja: '該当する商品がありません', en: 'No items found' },
    clearFilter: { ja: '絞り込みを解除', en: 'Clear filter' },

    // 在庫バッジ（§6-4）
    inStock: { ja: '在庫あり', en: 'In stock' },
    lowStock: { ja: '残りわずか（残 {n}）', en: 'Low stock ({n} left)' },
    soldOut: { ja: '売切れ', en: 'Sold out' },
    madeToOrder: { ja: '受注品', en: 'Made to order' },

    // ボタン（§6-1・§10-2）
    add: { ja: '追加', en: 'Add' },
    addToCart: { ja: 'カートに追加', en: 'Add to cart' },
    reserve: { ja: '予約する', en: 'Reserve' },
    viewCart: { ja: 'カートを見る', en: 'View cart' },
    checkout: { ja: 'ご注文手続きへ', en: 'Checkout' },
    next: { ja: '次へ', en: 'Next' },
    confirmOrder: { ja: '確定する', en: 'Confirm' },
    continueShopping: { ja: '続けて選ぶ', en: 'Continue shopping' },
    viewHistory: { ja: '注文履歴を見る', en: 'View history' },
    max: { ja: '残 {n} まで', en: 'Max {n}' },

    // カート（§7-3）
    cartEmpty: { ja: 'カートに商品がありません', en: 'Your cart is empty' },
    subtotal: { ja: '商品計', en: 'Subtotal' },
    total: { ja: '合計', en: 'Total' },

    // 確定フロー（§7-4）
    step1Title: { ja: '内容確認', en: 'Review' },
    step2Title: { ja: '注文者名（任意）', en: 'Orderer name (optional)' },
    step3Title: { ja: 'コード再入力', en: 'Re-enter code' },
    ordererLabel: { ja: '注文者名（任意）', en: 'Orderer name (optional)' },
    ordererPlaceholder: { ja: '例: 田中', en: 'e.g. Tanaka' },
    ordererHint: { ja: '空欄でも注文できます（ご注文は会社名義で承ります）', en: 'Optional — orders are placed under your company name' },
    codeLabel: { ja: 'アクセスコードをもう一度入力', en: 'Re-enter your access code' },
    deliveryOn: { ja: '配達日：{date}', en: 'Delivery: {date}' },
    codeWrong: { ja: 'コードが違います（残り {n} 回）', en: 'Incorrect code ({n} tries left)' },
    codeLocked: { ja: 'しばらく確定できません（{min}分後に再試行）', en: 'Temporarily locked, try again in {min} min' },
    codeEmpty: { ja: 'アクセスコードを入力してください', en: 'Please enter your access code' },
    orderBusy: { ja: 'ただいま混み合っています。少し待ってもう一度お試しください。', en: 'Busy right now. Please wait a moment and try again.' },
    stockRejected: { ja: '{item}は売切れです', en: '{item} is sold out' },
    orderClosed: { ja: '本日の発注受付は終了しました。', en: 'Ordering has closed for today.' },

    // 結果カード（§7-5）
    orderReceivedJa: { ja: 'ご注文を承りました', en: '' },
    orderReceivedEn: { ja: '', en: 'Order received' },
    orderReceivedTitle: { ja: 'ご注文を承りました', en: 'Order received' },
    orderNo: { ja: '注文番号', en: 'Order No.' },
    deliveryLabel: { ja: '配達日', en: 'Delivery' },

    // 履歴（§7-6）
    tabOrders: { ja: '注文', en: 'Orders' },
    tabReservations: { ja: '予約', en: 'Reservations' },
    noOrders: { ja: 'ご注文履歴はまだありません', en: 'No orders yet' },
    reserveViaTelegram: { ja: '予約は現在Telegramで受け付けています', en: 'Reservations are currently handled via Telegram.' },

    // 予約（機能フラグOFF）
    reserveDisabled: { ja: '予約は現在Telegramで受け付けています', en: 'Reservations are currently handled via Telegram.' },

    // A13（フェーズ1.1）：注文単位・最低数量・目安金額・メモ
    minFrom: { ja: '最低 {n}{unit} から', en: 'Min. {n} {unit}' },
    approx: { ja: '約 {x}', en: 'Approx. {x}' },
    finalWeight: { ja: '重量は出荷時確定', en: 'Final weight confirmed at shipping' },
    preferredKg: { ja: '希望kg（任意）', en: 'Preferred weight in kg (optional)' },
    estimate: { ja: 'お見積り', en: 'Estimate' },
    confirmedPortion: { ja: '確定分', en: 'Confirmed' },
    estimateHint: { ja: '重量確定後に金額が確定します', en: 'Amount is finalized after weight is confirmed' },
    chooseSize: { ja: 'サイズを選ぶ', en: 'Choose size' },
    minQtyRejected: { ja: 'この商品は最低 {n}{unit} からご注文いただけます', en: 'This item requires a minimum of {n} {unit}' },

    // ASK表示・参考表示モード（B1追補・確定文言。意訳しない）
    askBadge: { ja: '価格未定', en: 'Price TBA' },
    askNote: { ja: '確定次第お知らせします', en: "We'll notify you once priced" },
    askDetailNote: {
      ja: '価格が確定次第、この画面とカタログでお知らせします。ご注文は価格確定後に可能になります。',
      en: "We'll show the confirmed price here and in the catalog once it's set. Ordering will be available once the price is confirmed."
    },
    viewDetails: { ja: 'くわしく見る ›', en: 'View details ›' },
    awaitingPrice: { ja: '価格確定待ち', en: 'Awaiting price' },
    previewBadge: { ja: '参考表示', en: 'Preview' },
    previewNote: { ja: '現在ご注文いただけません', en: 'Not orderable right now' },
    newBadge: { ja: '新着', en: 'New' },
    pricedBadge: { ja: '価格確定', en: 'Priced' }
  };

  // 注文ステータス（A3§5・§7-6 の日英・色）
  var ORDER_STATUS = {
    '受注': { ja: '受注', en: 'Received', tone: 'info' },
    'サプライヤー発注': { ja: 'サプライヤー発注', en: 'Ordering', tone: 'info' },
    '入荷': { ja: '入荷', en: 'Arrived', tone: 'fresh' },
    '出荷': { ja: '出荷', en: 'Shipped', tone: 'fresh' },
    '完了': { ja: '完了', en: 'Completed', tone: 'secondary' },
    'キャンセル': { ja: 'キャンセル', en: 'Cancelled', tone: 'danger' }
  };

  // カテゴリ：並び順の正＝§9-1、ティント/英名＝§2-4（同一集合で一致）。
  var CATEGORIES = [
    { key: 'all', ja: 'すべて', en: 'All', tint: '' },
    { key: 'うに', ja: 'うに', en: 'Sea Urchin', tint: '#F3E7C9' },
    { key: 'マグロ', ja: 'マグロ', en: 'Tuna', tint: '#F7E1D9' },
    { key: '鮮魚', ja: '鮮魚', en: 'Fresh Fish', tint: '#E1EDEE' },
    { key: '養殖鮮魚', ja: '養殖鮮魚', en: 'Farmed Fish', tint: '#DCE9E6' },
    { key: '貝類', ja: '貝類', en: 'Shellfish', tint: '#EFEAE0' },
    { key: '牡蠣', ja: '牡蠣', en: 'Oyster', tint: '#E9ECEA' },
    { key: '魚卵', ja: '魚卵', en: 'Fish Roe', tint: '#F6E9D6' },
    { key: 'あん肝', ja: 'あん肝', en: 'Monkfish Liver', tint: '#EFE6DE' },
    { key: '海藻', ja: '海藻', en: 'Seaweed', tint: '#E4F0E5' },
    { key: '冷凍', ja: '冷凍', en: 'Frozen', tint: '#E6EFF4' },
    { key: '妻物', ja: '妻物', en: 'Garnish', tint: '#E9F1E1' },
    { key: '野菜', ja: '野菜', en: 'Vegetables', tint: '#E8F1E0' },
    { key: '野菜(漬物)', ja: '野菜(漬物)', en: 'Pickles', tint: '#EEEAD9' },
    { key: '薬味', ja: '薬味', en: 'Condiments', tint: '#E7F0E4' },
    { key: '薬味(冷凍)', ja: '薬味(冷凍)', en: 'Condiments (Frozen)', tint: '#E4EEF0' },
    { key: '海苔', ja: '海苔', en: 'Nori', tint: '#E7EAE6' }
  ];
  var OTHER_CAT = { key: 'その他', ja: 'その他', en: 'Others', tint: '#ECEFEF' };

  // 単位対応表（§3-3・実データ order_unit を全網羅）。未知単位は原文フォールバック。
  var UNITS = {
    'kg': { ja: 'kg', en: 'kg', decimal: true },
    'box': { ja: '箱', en: 'box', decimal: false },
    '箱': { ja: '箱', en: 'box', decimal: false },
    'pic': { ja: '尾', en: 'pc', decimal: false },
    'p': { ja: '個', en: 'pc', decimal: false },
    'pack': { ja: 'パック', en: 'pack', decimal: false },
    '匹': { ja: '匹', en: 'pc', decimal: false },
    '本': { ja: '本', en: 'pc', decimal: false },
    '個': { ja: '個', en: 'pc', decimal: false },
    'ヶ': { ja: '個', en: 'pc', decimal: false },
    '枚': { ja: '枚', en: 'sheet', decimal: false },
    '帖': { ja: '帖', en: 'sheet', decimal: false },
    '束': { ja: '束', en: 'bundle', decimal: false }
  };

  function t(key, lang, params) {
    var e = T[key];
    var s = e ? (e[lang] || e.ja || '') : key;
    if (params) {
      for (var k in params) { if (params.hasOwnProperty(k)) { s = s.split('{' + k + '}').join(String(params[k])); } }
    }
    return s;
  }

  /** order_unit → 表示単位（言語別）。未知は原文（§3-3 フォールバック）。 */
  function unit(orderUnit, lang) {
    var u = UNITS[orderUnit];
    if (!u) { return String(orderUnit || ''); }
    return u[lang] || u.ja;
  }
  function unitIsDecimal(orderUnit) {
    var u = UNITS[orderUnit];
    return u ? !!u.decimal : false;
  }
  function categoryMeta(key) {
    for (var i = 0; i < CATEGORIES.length; i++) { if (CATEGORIES[i].key === key) { return CATEGORIES[i]; } }
    return OTHER_CAT;
  }

  return {
    T: T, t: t, unit: unit, unitIsDecimal: unitIsDecimal,
    CATEGORIES: CATEGORIES, OTHER_CAT: OTHER_CAT, categoryMeta: categoryMeta,
    ORDER_STATUS: ORDER_STATUS
  };
})();
