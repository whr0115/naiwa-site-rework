/* 真实姓名：登录之后不再强制补选
 * 以前「刷新又要选一遍 / 登录完还被拦去选名字」就是这道前端守卫造成的。
 * 现在真名只由两处产生：注册页自己选一次、后台人员表「改真名」补录。
 * 登录、刷新、换页、进后台都直接放行；这里只在会话彻底失效时帮忙清本地残留。
 * 真实姓名只在 admin.html ① 人员表出现，前台任何页面都不下发、不显示。
 *
 * 另附：全站在线人数心跳（主目录 / 三个游戏 / 后台 / idle 小主页都引了本文件）。
 * 只上报一个随机浏览器 id，不上报昵称、真名、IP；服务端纯内存计数，不落库。
 */
(function () {
  'use strict';
  var KEY = '__cloud_token';
  function cookieToken() {
    var m = /(?:^|;\s*)naiwa_token=([^;]+)/.exec(document.cookie || '');
    return m ? decodeURIComponent(m[1]).trim() : '';
  }
  function getToken() { try { return localStorage.getItem(KEY) || cookieToken(); } catch (e) { return cookieToken(); } }
  function clearSession() {
    try { localStorage.removeItem(KEY); } catch (e) {}
    document.cookie = 'naiwa_token=; Path=/; SameSite=Lax; Max-Age=0';
  }
  function go() {
    var p = location.pathname;
    return p === '/' || p === '/index.html' ? '' : '?go=' + encodeURIComponent(p);
  }

  /* ---------------- 在线人数：30 秒一次心跳 ----------------
   * 浏览器 id 存 localStorage：同浏览器多标签共用一个 id，服务端按 id 去重；
   * 刷新页面 id 不变，数字不会跳。服务端 90 秒没收到心跳就移除。
   * 切后台不发，回前台立刻补一次，省流量也不把后台标签算成在线。
   */
  var HB_KEY = '__naiwa_browser_id';
  function browserId() {
    var id = '';
    try { id = localStorage.getItem(HB_KEY) || ''; } catch (e) {}
    if (!id) {
      id = 'b' + Date.now().toString(36) + Math.random().toString(36).slice(2, 10);
      try { localStorage.setItem(HB_KEY, id); } catch (e) {}
    }
    return id;
  }
  function paintOnline(n) {
    window.__naiwaOnline = n;
    var el = document.getElementById('hub-online');       // 主目录
    if (el) { el.textContent = '在线 ' + n + ' 人'; el.classList.remove('err'); }
    var b = document.getElementById('online-badge');       // idle 小主页（若存在）
    if (b) { b.textContent = '在线 ' + n + ' 人'; b.classList.add('hub-online-sync'); }
  }
  function heartbeat() {
    if (document.hidden) return;                          // 后台不发
    fetch('/api/online', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ id: browserId() }),
      cache: 'no-store'
    }).then(function (r) { return r.ok ? r.json() : null; })
      .then(function (d) { if (d && typeof d.count === 'number') paintOnline(d.count); })
      .catch(function () {
        var el = document.getElementById('hub-online');
        if (el) el.classList.add('err');                 // 取不到就留上次的数
      });
  }
  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', heartbeat);
  } else heartbeat();
  setInterval(heartbeat, 30000);
  document.addEventListener('visibilitychange', function () {
    if (!document.hidden) heartbeat();
  });

  var t = getToken();
  if (!t) return;                        // 没登录：服务端会 302 到 /login.html
  // 只做会话对账：失效才回登录页；即使 /api/me 说「还没绑真名」也绝不跳选名页
  fetch('/api/me', { headers: { 'Authorization': 'Bearer ' + t }, cache: 'no-store' })
    .then(function (r) { return r.ok ? null : Promise.reject(new Error('401')); })
    .catch(function () {
      clearSession();
      location.replace('/login.html' + go());
    });
})();
