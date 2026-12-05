/* 勇者奶皮传 · 离线 APK 版「本地存档层」
 *
 * 这一版没有服务器：登录、云同步、全服排行榜、在线人数全部撤除。
 * 游戏进度本来就写在 localStorage 里，APK 里直接原地保留，什么都不用同步。
 *
 * 本文件只做三件小事：
 *   1. 把主页顶部那根「登录 / 同步 / 退出」条改成离线状态提示
 *   2. 把云存档 / 排行榜面板换成本机记录（本机成绩，不上传）
 *   3. 读同目录公告.txt（读不到就静默，不弹错）
 *
 * 不发任何 /api 请求，不跳转登录页，不弹窗。
 * 真人对真人的互动页（贪吃皮 / 扔奶球 / 三国志）都在各自页面里改成了 AI 机器人。
 */
(function () {
  'use strict';

  var PAGE = (location.pathname.split('/').pop() || 'index.html').toLowerCase();
  var IS_HUB = (PAGE === 'index.html' || PAGE === '' || PAGE === 'www' ||
                /\/$/.test(location.pathname));

  var LS = {
    get: function (k, d) { try { var v = localStorage.getItem(k); return v == null ? d : JSON.parse(v); } catch (e) { return d; } },
    set: function (k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) {} }
  };

  /* ---------- 本机昵称（不登录也能有个称呼，可改） ---------- */
  var NICK_KEY = 'naiwa:offline-nick';
  var nick = LS.get(NICK_KEY, '');
  if (!nick) { nick = '玩家'; LS.set(NICK_KEY, nick); }
  window.NAIWA_NICK = function () { return LS.get(NICK_KEY, '玩家'); };
  window.NAIWA_SET_NICK = function (n) {
    n = String(n || '').trim().slice(0, 20) || '玩家';
    LS.set(NICK_KEY, n); return n;
  };

  /* ---------- 本机成绩表（替代全服排行榜） ---------- */
  var SCORE_KEY = 'naiwa:offline-scores';
  function scores() { return LS.get(SCORE_KEY, []); }
  window.NAIWA_LOCAL_SCORE = function (game, value, extra) {
    var all = scores();
    all.push({ game: game, value: Number(value) || 0, extra: extra || '', nick: window.NAIWA_NICK(), at: Date.now() });
    all.sort(function (a, b) { return b.value - a.value; });
    LS.set(SCORE_KEY, all.slice(0, 50));
    if (IS_HUB) renderLocalBoard();
  };
  window.NAIWA_LOCAL_SCORES = scores;

  /* ---------- 主页顶部条 ---------- */
  function esc(s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }
  function setupHubBar() {
    var bar = document.getElementById('hub-bar');
    if (!bar) return;
    var txt = document.getElementById('hub-txt');
    var online = document.getElementById('hub-online');
    var login = document.getElementById('hub-login');
    var sync = document.getElementById('hub-sync');
    var out = document.getElementById('hub-logout');
    if (txt) txt.textContent = '📱 离线版 · 进度只存在这台设备';
    if (online) { online.textContent = '点击查看本机成绩'; online.style.cursor = 'pointer'; }
    if (login) { login.hidden = true; login.style.display = 'none'; }
    if (sync) { sync.hidden = true; sync.style.display = 'none'; }
    if (out) { out.hidden = true; out.style.display = 'none'; }
    bar.classList.add('hub-ok');
    if (online) online.addEventListener('click', function () { window.NAIWA_SHOW_BOARD && window.NAIWA_SHOW_BOARD(); });
  }

  /* ---------- 本机成绩面板（替代原来的登录 / 云存档 / 排行榜面板） ---------- */
  var panel = null;
  function renderLocalBoard() {
    if (!panel) return;
    var list = scores().slice(0, 20);
    panel.innerHTML =
      '<div style="padding:16px 18px;color:#cfeede;font-size:13px;line-height:1.9">' +
      '<b style="color:#8effac;font-size:15px">本机成绩</b> ' +
      '<span style="color:#7d9a8d">（不上传 · 清缓存才会丢）</span><br>' +
      '<span>当前昵称：<b id="off-nick">' + esc(window.NAIWA_NICK()) + '</b> ' +
      '<input id="off-nick-in" maxlength="20" placeholder="改个昵称" style="width:120px;margin-left:6px">' +
      '<button id="off-nick-ok" type="button">保存</button></span>' +
      (list.length
        ? '<ol style="margin:10px 0 0;padding-left:22px">' + list.map(function (r) {
            return '<li>' + esc(r.game) + ' · <b>' + esc(r.value) + '</b> · ' + esc(r.nick) + '</li>';
          }).join('') + '</ol>'
        : '<div style="margin-top:10px;color:#7d9a8d">还没有成绩，去玩一局吧。</div>') +
      '</div>';
    var btn = panel.querySelector('#off-nick-ok');
    if (btn) btn.addEventListener('click', function () {
      var inp = panel.querySelector('#off-nick-in');
      var n = window.NAIWA_SET_NICK(inp && inp.value);
      var lab = panel.querySelector('#off-nick');
      if (lab) lab.textContent = n;
    });
  }
  window.NAIWA_SHOW_BOARD = function () {
    if (!panel) {
      panel = document.createElement('div');
      panel.id = 'offline-board';
      panel.style.cssText = 'position:fixed;right:12px;top:64px;z-index:9999;width:min(340px,92vw);' +
        'background:#12241e;border:1px solid #2c4a40;border-radius:12px;box-shadow:0 12px 40px rgba(0,0,0,.55)';
      document.body.appendChild(panel);
      panel.addEventListener('click', function (e) {
        if (e.target === panel || e.target.tagName === 'BUTTON' && e.target.id === 'off-nick-ok') return;
        if (e.target.closest && e.target.closest('#offline-board') && e.target.tagName !== 'BUTTON') return;
      });
    }
    renderLocalBoard();
    panel.style.display = panel.style.display === 'none' ? 'block' : (panel.style.display || 'block');
    panel.style.display = 'block';
  };

  /* ---------- 公告：读本地文件，失败静默 ---------- */
  function notice() {
    var box = document.getElementById('hub-notice');
    if (!box) return;
    try {
      fetch('./公告.txt', { cache: 'no-store' }).then(function (r) {
        if (!r.ok) return '';
        return r.text();
      }).then(function (t) {
        if (t) box.textContent = t.trim();
      }).catch(function () {});
    } catch (e) {}
  }

  /* ---------- 启动 ---------- */
  function boot() {
    setupHubBar();
    notice();
    // 清掉旧服务器版可能残留的登录态，避免任何页面误判「没登录」
    try {
      localStorage.removeItem('__cloud_token');
      localStorage.removeItem('__cloud_last');
      sessionStorage.removeItem('__cloud_restore_pending');
    } catch (e) {}
    document.documentElement.setAttribute('data-offline', '1');
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot);
  else boot();
})();
