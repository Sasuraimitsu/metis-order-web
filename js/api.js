/*
 * api.js — GAS WebApp（25_api.gs）への通信ラッパ。
 *   - GET  ：?action=catalog|history&t={token}（単純リクエスト・プリフライト無し）
 *   - POST ：Content-Type text/plain で JSON 文字列を送る（application/json だと
 *            プリフライトが発生し GAS が応答できないため・25_api.gs のCORS注記と対）
 *   - トークンはURLフラグメント #c= からフロントが取り出して保持し、呼び出しのたびに渡す
 *     （ページに焼き込まない・localStorage にも保存しない・A7-2）。
 */
window.Api = (function () {
  var token = '';

  function base() { return (window.APP_CONFIG && window.APP_CONFIG.API_BASE) || ''; }
  function setToken(t) { token = String(t || ''); }
  function hasToken() { return !!token; }

  async function _get(action) {
    var url = base() + '?action=' + encodeURIComponent(action) + '&t=' + encodeURIComponent(token);
    var res = await fetch(url, { method: 'GET', redirect: 'follow' });
    return res.json();
  }

  async function _post(body) {
    body.token = token;
    var res = await fetch(base(), {
      method: 'POST',
      redirect: 'follow',
      headers: { 'Content-Type': 'text/plain;charset=utf-8' }, // ★プリフライト回避
      body: JSON.stringify(body)
    });
    return res.json();
  }

  return {
    setToken: setToken,
    hasToken: hasToken,
    getCatalog: function () { return _get('catalog'); },
    getHistory: function () { return _get('history'); },
    placeOrder: function (payload) { return _post(Object.assign({ action: 'order' }, payload)); },
    reserve: function (payload) { return _post(Object.assign({ action: 'reserve' }, payload || {})); }
  };
})();
