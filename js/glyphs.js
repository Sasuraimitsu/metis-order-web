/*
 * glyphs.js — カテゴリ線グリフ（§1/§2-4 個性の核）。
 *   単色ラインの inline SVG（stroke=currentColor・2px相当）。カテゴリが増減しても
 *   「その他＝汎用の魚」で破綻しない。写真プレースホルダ＝カテゴリ・プレートの地に載せる。
 */
window.GLYPHS = (function () {
  function svg(inner) {
    return '<svg viewBox="0 0 48 48" fill="none" stroke="currentColor" stroke-width="2" ' +
      'stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' + inner + '</svg>';
  }

  var fish = svg('<path d="M6 24c6-9 20-13 30-6M6 24c6 9 20 13 30 6M36 18c3 2 5 4 6 6-1 2-3 4-6 6M36 18c1 4 1 8 0 12"/><circle cx="14" cy="22" r="1.3" fill="currentColor" stroke="none"/>');
  var urchin = svg('<circle cx="24" cy="24" r="7"/><path d="M24 4v8M24 36v8M4 24h8M36 24h8M10 10l6 6M32 32l6 6M38 10l-6 6M16 32l-6 6"/>');
  var shell = svg('<path d="M24 10c-9 0-14 7-14 12 0 8 8 14 14 16 6-2 14-8 14-16 0-5-5-12-14-12z"/><path d="M24 12v30M18 14l-3 22M30 14l3 22"/>');
  var oyster = svg('<path d="M8 20c4-8 28-8 32 0-6 6-26 6-32 0z"/><path d="M8 28c4 8 28 8 32 0-6-4-26-4-32 0z"/>');
  var roe = svg('<circle cx="18" cy="20" r="3"/><circle cx="28" cy="18" r="3"/><circle cx="24" cy="27" r="3"/><circle cx="32" cy="27" r="3"/><circle cx="16" cy="29" r="3"/>');
  var wave = svg('<path d="M8 30c4-6 8-6 8 0M16 30c4-6 8-6 8 0M24 30c4-6 8-6 8 0M20 30v-16M28 30v-12"/>');
  var snowflake = svg('<path d="M24 6v36M8 15l32 18M40 15L8 33M24 12l4 4M24 12l-4 4M24 36l4-4M24 36l-4-4"/>');
  var sprout = svg('<path d="M24 40V22M24 22c-6 0-10-4-10-9 5 0 10 3 10 9zM24 24c6 0 10-4 10-9-5 0-10 3-10 9z"/>');
  var leaf = svg('<path d="M12 36c0-14 12-24 24-24 0 14-12 24-24 24zM12 36c4-8 10-14 18-18"/>');
  var jar = svg('<rect x="14" y="16" width="20" height="24" rx="3"/><path d="M16 12h16v4H16zM14 24h20"/>');
  var sheet = svg('<rect x="12" y="10" width="24" height="28" rx="2"/><path d="M17 18h14M17 24h14M17 30h9"/>');
  var blob = svg('<path d="M18 14c8-4 16 0 16 8 4 2 4 10-2 12-4 6-16 6-20-1-6-2-4-12 1-13 0-4 2-5 5-6z"/>');

  var MAP = {
    'うに': urchin, 'マグロ': fish, '鮮魚': fish, '貝類': shell, '牡蠣': oyster,
    '魚卵': roe, 'あん肝': blob, '海藻': wave, '冷凍': snowflake, '妻物': sprout,
    '野菜': leaf, '野菜(漬物)': jar, '薬味': sprout, '薬味(冷凍)': snowflake,
    '海苔': sheet
  };

  return { get: function (category) { return MAP[category] || fish; } };
})();
