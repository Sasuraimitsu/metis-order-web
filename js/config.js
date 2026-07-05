/*
 * config.js — デプロイ設定。
 *   ★API_BASE は GAS WebApp を「新規デプロイ」した後に払い出される /exec URL に差し替える。
 *     例：https://script.google.com/macros/s/AKfycbxxxxxxxxxxxxxxxxxxxxxxxxxxx/exec
 *   WebApp の doGet/doPost を変更したら必ず「新しいバージョンで再デプロイ」し、URLが変わる
 *   場合はここも更新する（clasp/管理者手順は最終報告のデプロイ手順を参照）。
 */
window.APP_CONFIG = {
  API_BASE: 'https://script.google.com/macros/s/AKfycbx2q0_T5nr88imGzuqNRz3hYjxmgvQYgQpO-FOkeXcMJOQTXSIIAZYI9sbQ5BYV7kuu/exec'
};
