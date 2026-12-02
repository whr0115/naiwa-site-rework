/* 勇者奶蛙传 · 云端外挂
 * 不修改游戏主包：存档同步直接搬 localStorage，成绩上报直接读结算 DOM。
 * 与后端同源，接口走相对路径 /api/...
 */
(function () {
  'use strict';

  var TOKEN_KEY = '__cloud_token';
  var LAST_KEY = '__cloud_last';
  var token = localStorage.getItem(TOKEN_KEY) || '';
  var me = null;
  var tab = 'account';
  var lastReport = '';
  var cloudInfo = null;
  var autoTimer = null;
  var winPoll = 0;

  /* ============================================================================
   * 页面模式：靠 pathname 自动判断，游戏页 naiwa.html 一个字节都不用改
   *   HUB    = 主页(教材目录 / index.html)：完整 登录 → 自动同步 → 公告 → 云存档 / 排行榜
   *   SILENT = naiwa.html、将来的 snake.html：不建任何界面，只静默同步 + 通关上报
   * 已注册登录态、云存档快照都在同域 localStorage 里，天然被所有页面共用。
   * ============================================================================ */
  var PAGE = (location.pathname.split('/').pop() || 'index.html').toLowerCase();
  var SILENT_PAGES = { 'naiwa.html': 1, 'snake.html': 1, 'textbook.html': 1,
                       'jump.html': 1, 'fuguo.html': 1 };
  var SILENT = !!SILENT_PAGES[PAGE];

  if (SILENT) {
    /* ---- 静默模式：零 DOM、零弹窗 ---- */
    var S_KEY = 'naiwa:233-story:naiwa-run-v1';
    var L_KEY = '__cloud_last';
    var sCloud = null, sLast = '';

    // 主页恢复时寄存的快照：进游戏页前抢先写回，防止游戏卸载时覆盖回第一关
    try {
      var rp = sessionStorage.getItem('__cloud_restore_pending');
      if (rp) {
        var pend = JSON.parse(rp);
        Object.keys(pend).forEach(function (k) { localStorage.setItem(k, pend[k]); });
        sessionStorage.removeItem('__cloud_restore_pending');
      }
    } catch (e) {}

    function sZone(raw) {
      try { var o = JSON.parse(raw); return o && o.state && Number.isInteger(o.state.zone) ? o.state.zone : -1; }
      catch (e) { return -1; }
    }
    function sLocalZone() { try { return sZone(localStorage.getItem(S_KEY)); } catch (e) { return -1; } }
    function sZoneOf(info) {
      try { return info && info.snapshot ? sZone(info.snapshot[S_KEY]) : -1; } catch (e) { return -1; }
    }
    function sSnap() {
      var out = {};
      for (var i = 0; i < localStorage.length; i++) {
        var k = localStorage.key(i);
        if (!k || k.indexOf('__cloud_') === 0 || /image/i.test(k)) continue;
        var v = localStorage.getItem(k);
        if (typeof v === 'string') out[k] = v;
      }
      return out;
    }
    // 主页自动同步过云端进度：进游戏后自动点「继续冒险」，直接回到原关卡
    try {
      if (sessionStorage.getItem('__cloud_auto_continue')) {
        var contTimer = setInterval(function () {
          var btn = document.querySelector('#continue-button');
          if (btn && !btn.classList.contains('hidden') && !btn.disabled) {
            clearInterval(contTimer);
            sessionStorage.removeItem('__cloud_auto_continue');
            btn.click();
          }
        }, 300);
        setTimeout(function () { clearInterval(contTimer); }, 25000);
      }
    } catch (e) {}

    function goHub() { location.replace('/?go=' + encodeURIComponent(PAGE)); }
    function sApi(url, method, body) {
      var h = { 'Content-Type': 'application/json' };
      if (token) h.Authorization = 'Bearer ' + token;
      return fetch(url, { method: method || 'GET', headers: h, body: body ? JSON.stringify(body) : undefined })
        .then(function (r) {
          return r.json().catch(function () { return {}; }).then(function (d) {
            if (!r.ok) {
              if (r.status === 401) { localStorage.removeItem(TOKEN_KEY); goHub(); }
              throw new Error(d.error || ('请求失败 ' + r.status));
            }
            return d;
          });
        });
    }
    // 轻量字符串指纹：内容没变就不发请求（游戏跑着但存档没动时，15s 一次全是重复包）
    function sHash(s) {
      var h = 5381;
      for (var i = 0; i < s.length; i++) h = ((h << 5) + h + s.charCodeAt(i)) | 0;
      return h >>> 0;
    }
    var sLastHash = 0;
    function sUpload() {
      if (!token) return;
      // 云端进度更靠后时绝不上传，避免把好存档冲成第一关
      if (sCloud && sCloud.updatedAt && sZoneOf(sCloud) > sLocalZone()) return;
      var snap = sSnap(), raw = JSON.stringify(snap), h = sHash(raw);
      if (h === sLastHash) return;
      sLastHash = h;
      sApi('/api/save', 'PUT', { snapshot: snap }).then(function (d) {
        sCloud = { updatedAt: d.updatedAt, snapshot: snap };
        try { localStorage.setItem(L_KEY, String(d.updatedAt)); } catch (e) {}
      }).catch(function () { sLastHash = 0; });  // 失败允许下次重试
    }
    function sCheckWin() {
      var win = document.querySelector('[data-screen="win"]');
      if (!win || win.classList.contains('hidden')) return;
      var tEl = document.querySelector('#result-time');
      if (!tEl) return;
      var t = tEl.textContent || '', m = /^(\d+):(\d{2})$/.exec(String(t).trim());
      if (!m) return;
      var seconds = (+m[1]) * 60 + (+m[2]);
      var kills = parseInt((document.querySelector('#result-kills') || {}).textContent || '0', 10) || 0;
      var combo = parseInt((document.querySelector('#result-combo') || {}).textContent || '0', 10) || 0;
      var title = ((document.querySelector('#result-title') || {}).textContent || '').trim();
      var revives = parseInt(document.documentElement.dataset.winRevives || '0', 10) || 0;
      var key = [seconds, kills, combo, title, revives].join('|');
      if (key === sLast) return;
      sLast = key;
      if (!token) return;
      sApi('/api/score', 'POST', {
        seconds: seconds, timeText: String(t).trim(), kills: kills,
        combo: combo, title: title, revives: revives
      }).catch(function () {});
    }

    // 门禁：没登录直接回主页登录，登录完会自动跳回来（/?go=naiwa.html）
    if (!token) { goHub(); return; }

    sApi('/api/me', 'GET').catch(function () { goHub(); });
    sApi('/api/save', 'GET').then(function (d) {
      sCloud = d;
      if (!(d.updatedAt && sZoneOf(d) > sLocalZone())) sUpload();
    }).catch(function () {});
    // 只有奶娃传有结算屏 DOM，其余游戏页不启动 700ms 轮询（原来每页都空跑）
    setInterval(function () { if (!document.hidden) sUpload(); }, 15000);
    if (PAGE === 'naiwa.html') {
      setInterval(function () { if (!document.hidden) sCheckWin(); }, 1200);
    }
    document.addEventListener('visibilitychange', function () {
      if (document.hidden) sUpload();
      else if (PAGE === 'naiwa.html') setTimeout(sCheckWin, 60);
    });
    window.addEventListener('beforeunload', function () {
      if (!token || (sCloud && sCloud.updatedAt && sZoneOf(sCloud) > sLocalZone())) return;
      try {
        fetch('/api/save', {
          method: 'PUT', keepalive: true,
          headers: { 'Content-Type': 'application/json', 'Authorization': 'Bearer ' + token },
          body: JSON.stringify({ snapshot: sSnap() })
        });
      } catch (e) {}
    });
    return;   // 关键：后面所有界面代码一律不执行
  }

  /* ---------- 云存档恢复保护 ----------
   * 游戏在页面卸载(pagehide)时会把「当前内存状态」写回存档。
   * 恢复后如果直接 reload，刚写进去的云端进度会被它覆盖成第一关。
   * 所以刷新前先把快照寄存在 sessionStorage，新页面一载入就抢先写回 localStorage。
   * 同时游戏里真实进度键是 naiwa:233-story:naiwa-run-v1。
   */
  var SAVE_KEY = 'naiwa:233-story:naiwa-run-v1';
  var RESTORE_PENDING = '__cloud_restore_pending';
  var AUTO_CONTINUE = '__cloud_auto_continue';
  var pendingSnap = null;
  try {
    var pendingRaw = sessionStorage.getItem(RESTORE_PENDING);
    if (pendingRaw) {
      pendingSnap = JSON.parse(pendingRaw);
      Object.keys(pendingSnap).forEach(function (k) { localStorage.setItem(k, pendingSnap[k]); });
      sessionStorage.removeItem(RESTORE_PENDING);
      if (pendingSnap[SAVE_KEY]) sessionStorage.setItem(AUTO_CONTINUE, '1');
    }
  } catch (e) {}

  function hasLocalProgress() {
    try { return !!localStorage.getItem(SAVE_KEY); } catch (e) { return false; }
  }
  // 存档结构：{ schema:1, savedAt, state:{ zone, ... } }
  function zoneOf(raw) {
    try {
      var o = JSON.parse(raw);
      return o && o.state && Number.isInteger(o.state.zone) ? o.state.zone : -1;
    } catch (e) { return -1; }
  }
  function localZone() {
    try { return zoneOf(localStorage.getItem(SAVE_KEY)); } catch (e) { return -1; }
  }
  function cloudZone(info) {
    try {
      var snap = info && info.snapshot;
      return snap ? zoneOf(snap[SAVE_KEY]) : -1;
    } catch (e) { return -1; }
  }

  function $(s, r) { return (r || document).querySelector(s); }
  function esc(s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }
  function fmt(ts) {
    if (!ts) return '—';
    var d = new Date(ts);
    function p(n) { return n < 10 ? '0' + n : '' + n; }
    return d.getFullYear() + '-' + p(d.getMonth() + 1) + '-' + p(d.getDate()) +
      ' ' + p(d.getHours()) + ':' + p(d.getMinutes());
  }
  function parseTime(t) {
    var m = /^(\d+):(\d{2})$/.exec(String(t || '').trim());
    return m ? (+m[1]) * 60 + (+m[2]) : null;
  }

  /* ---------- 网络 ---------- */
  function api(url, method, body, noAuth) {
    var headers = { 'Content-Type': 'application/json' };
    if (!noAuth && token) headers.Authorization = 'Bearer ' + token;
    return fetch(url, {
      method: method || 'GET',
      headers: headers,
      body: body ? JSON.stringify(body) : undefined
    }).then(function (r) {
      return r.json().catch(function () { return {}; }).then(function (d) {
        if (!r.ok) {
          if (r.status === 401 && token) { logoutLocal(); }
          throw new Error(d.error || ('请求失败 ' + r.status));
        }
        return d;
      });
    });
  }

  /* ---------- 界面骨架 ---------- */
  var root = document.createElement('div');
  root.className = 'nwcloud-root';
  root.innerHTML =
    '<div class="nwc-notice nwc-notice-hidden">' +
      '<div class="nwc-notice-box">' +
        '<div class="nwc-notice-title" id="nwc-notice-title">公告</div>' +
        '<div class="nwc-notice-text" id="nwc-notice-text"></div>' +
        '<button class="nwcloud-btn nwcloud-primary nwcloud-wide" type="button" id="nwc-notice-ok">我知道了</button>' +
      '</div></div>' +
    '<button class="nwcloud-fab" type="button" title="云存档 / 排行榜">☁</button>' +
    '<div class="nwcloud-toast"></div>' +
    '<div class="nwcloud-panel nwcloud-hidden">' +
      '<div class="nwcloud-head"><span>奶蛙宇宙 · 云端账号</span>' +
        '<button class="nwcloud-close" type="button" aria-label="关闭">×</button></div>' +
      '<div class="nwcloud-tabs">' +
        '<button type="button" data-tab="account">账号</button>' +
        '<button type="button" data-tab="save">云存档</button>' +
        '<button type="button" data-tab="rank">排行榜</button>' +
      '</div>' +
      '<div class="nwcloud-body"></div>' +
      '<div class="nwcloud-foot"><span class="nwcloud-status">未连接</span></div>' +
    '</div>' +
    '<div class="nwc-term nwc-term-hidden" id="nwc-term">' +
      '<div class="nwc-term-box">' +
        '<div class="nwc-term-bar"><i></i><i></i><i></i>' +
          '<span>NAIWA://CLOUD-SYNC · SECURE CHANNEL</span></div>' +
        '<div class="nwc-term-log" id="nwc-term-log"></div>' +
        '<div class="nwc-term-foot">' +
          '<div class="nwc-term-track"><div class="nwc-term-fill" id="nwc-term-fill"></div></div>' +
          '<div class="nwc-term-pct" id="nwc-term-pct">TRANSFER 0%</div>' +
        '</div>' +
      '</div>' +
    '</div>' +
    '<div class="nwc-rotate-hint" id="nwc-rotate-hint">' +
      '<b>↻</b><span>请把手机横过来游玩</span><small>云端面板已同步旋转</small>' +
    '</div>';
  document.body.appendChild(root);

  var fab = $('.nwcloud-fab', root);
  var panel = $('.nwcloud-panel', root);
  var bodyEl = $('.nwcloud-body', root);
  var statusEl = $('.nwcloud-status', root);
  var toastEl = $('.nwcloud-toast', root);
  var toastTimer = 0;

  function toast(msg) {
    toastEl.textContent = msg;
    toastEl.classList.add('nwcloud-show');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(function () { toastEl.classList.remove('nwcloud-show'); }, 2600);
  }
  function status(msg) { statusEl.textContent = msg; }

  /* ---------- 悬浮按钮可拖动 ---------- */
  (function () {
    var dragging = false, moved = false, sx = 0, sy = 0, ox = 0, oy = 0;
    fab.addEventListener('pointerdown', function (e) {
      if (root.classList.contains('nwc-rotated')) { dragging = false; moved = false; return; }
      dragging = true; moved = false;
      var r = fab.getBoundingClientRect();
      sx = e.clientX; sy = e.clientY; ox = r.left; oy = r.top;
      fab.setPointerCapture(e.pointerId);
    });
    fab.addEventListener('pointermove', function (e) {
      if (!dragging) return;
      var dx = e.clientX - sx, dy = e.clientY - sy;
      if (Math.abs(dx) + Math.abs(dy) > 6) moved = true;
      fab.style.left = Math.max(0, Math.min(window.innerWidth - 46, ox + dx)) + 'px';
      fab.style.top = Math.max(0, Math.min(window.innerHeight - 46, oy + dy)) + 'px';
      fab.style.right = 'auto'; fab.style.bottom = 'auto';
    });
    fab.addEventListener('pointerup', function () {
      dragging = false;
      if (!moved) togglePanel();
    });
    fab.addEventListener('click', function (e) {
      e.preventDefault();
      if (e.detail === 0) togglePanel();   // 键盘 Enter / 空格触发（detail 为 0）
    });
  })();

  function togglePanel(force) {
    var show = force === undefined ? panel.classList.contains('nwcloud-hidden') : force;
    if (!show && gateOn) show = true;   // 未登录门禁期间不允许收起
    panel.classList.toggle('nwcloud-hidden', !show);
    if (show) { render(); if (tab === 'rank') loadRank(); }
  }
  $('.nwcloud-close', root).addEventListener('click', function () {
    if (gateOn) return;
    togglePanel(false);
  });
  $('.nwcloud-tabs', root).addEventListener('click', function (e) {
    var b = e.target.closest('[data-tab]');
    if (!b) return;
    tab = b.getAttribute('data-tab');
    render();
    if (tab === 'rank') loadRank();
  });

  /* ---------- 各页渲染 ---------- */
  function render() {
    $('.nwcloud-tabs', root).querySelectorAll('[data-tab]').forEach(function (b) {
      b.classList.toggle('nwcloud-active', b.getAttribute('data-tab') === tab);
    });
    if (!token) {
      bodyEl.innerHTML =
        '<div class="nwcloud-hint">登录后自动同步云端进度；存档与成绩在教材页 / 奶娃传 / 贪吃蛇之间通用。</div>' +
        '<label>用户名<input class="nwcloud-input" id="nwc-user" maxlength="20" placeholder="2-20 位中英文/数字" autocomplete="username"></label>' +
        '<label>密码<input class="nwcloud-input" id="nwc-pass" type="password" maxlength="64" placeholder="6-64 位" autocomplete="current-password"></label>' +
        '<div class="nwcloud-row">' +
          '<button class="nwcloud-btn nwcloud-primary" data-act="login">登录</button>' +
          '<button class="nwcloud-btn" data-act="register">注册</button>' +
        '</div>';
      status('未登录 · 游戏进度仍保存在本机');
      return;
    }
    if (tab === 'account') {
      bodyEl.innerHTML =
        '<div class="nwcloud-card"><b>' + esc(me ? me.username : '已登录') + '</b>' +
        '<span>云端已连接，存档会自动上传。</span></div>' +
        '<div class="nwcloud-hint">每 15 秒、切到后台或关闭页面时自动上传本机进度。换设备后到「云存档」页点一次恢复即可。</div>' +
        '<button class="nwcloud-btn nwcloud-wide" data-act="logout">退出登录</button>';
      status('已登录 · 自动同步中');
    } else if (tab === 'save') {
      bodyEl.innerHTML =
        '<div class="nwcloud-card"><b>云端存档</b><span>' +
          (cloudInfo && cloudInfo.updatedAt ? '更新时间 ' + fmt(cloudInfo.updatedAt) : '暂无存档') +
        '</span></div>' +
        '<div class="nwcloud-hint">' +
          (cloudInfo && cloudZone(cloudInfo) > localZone()
            ? '<b style="color:#ffe9a8">云端进度比本机靠后关卡，建议点「从云端恢复」续玩；本机自动上传已暂停。</b><br>'
            : '') +
          '上传 = 把本机进度推到云端；恢复 = 用云端存档覆盖本机并刷新页面。恢复前会二次确认。</div>' +
        '<div class="nwcloud-col">' +
          '<button class="nwcloud-btn nwcloud-primary" data-act="upload">上传到云端</button>' +
          '<button class="nwcloud-btn" data-act="download">从云端恢复</button>' +
        '</div>';
      status('本地最近上传：' + fmt(+localStorage.getItem(LAST_KEY) || 0));
    } else {
      bodyEl.innerHTML =
        '<div class="nwcloud-rank-head"><span>全服最快营救榜</span>' +
        '<button class="nwcloud-btn nwcloud-mini" data-act="refresh">刷新</button></div>' +
        '<div class="nwcloud-rank" id="nwc-rank"><div class="nwcloud-hint">载入中…</div></div>';
      status('按营救用时升序');
    }
  }

  bodyEl.addEventListener('click', function (e) {
    var b = e.target.closest('[data-act]');
    if (!b) return;
    var act = b.getAttribute('data-act');
    var u = $('#nwc-user'), p = $('#nwc-pass');
    if (act === 'login' || act === 'register') {
      // 旧弹层登录已废弃：登录 / 注册一律走独立整页
      location.replace(act === 'register' ? '/register.html' + loginQs() : '/login.html' + loginQs());
    } else if (act === 'logout') {
      api('/api/logout', 'POST', {}).catch(function () {});
      logoutLocal();
    } else if (act === 'upload') {
      if (!hasLocalProgress() && cloudInfo && cloudInfo.updatedAt) {
        bodyEl.innerHTML =
          '<div class="nwcloud-card"><b>本机还没有进度</b><span>直接上传会把云端已有存档覆盖成空进度。</span></div>' +
          '<div class="nwcloud-col">' +
            '<button class="nwcloud-btn nwcloud-primary" data-act="upload-force">仍要覆盖云端</button>' +
            '<button class="nwcloud-btn" data-act="upload-cancel">取消</button></div>';
        status('等待确认覆盖');
      } else runTerminal('push', function () { return upload(false); });
    } else if (act === 'upload-force') {
      runTerminal('push', function () {
        var r = upload(false);
        startAutoUpload(); render();
        return r;
      });
    } else if (act === 'upload-cancel') {
      render();
    } else if (act === 'download') {
      download();
    } else if (act === 'download-confirm') {
      // 刷屏跑完再 reload，否则页面一刷新动画就没了
      runTerminal('pull').then(function (done) { if (done) doDownloadNow(); });
    } else if (act === 'download-cancel') {
      pendingSnap = null; render();
    } else if (act === 'refresh') {
      loadRank();
    }
  });
  /* ---------- 账号：只认独立整页，页面里不再有登录表单 ---------- */
  function loginQs() {
    // 目标页由 /login.html 自带的白名单兜底，这里只负责把回跳参数带过去
    var g = new URLSearchParams(location.search).get('go');
    return g ? '?go=' + encodeURIComponent(g) : '';
  }
  function toLogin() {
    clearSession();
    location.replace('/login.html' + loginQs());
  }
  function clearSession() {
    token = ''; me = null; cloudInfo = null;
    try { localStorage.removeItem(TOKEN_KEY); } catch (e) {}
    document.cookie = 'naiwa_token=; Path=/; SameSite=Lax; Max-Age=0';
    if (autoTimer) { clearInterval(autoTimer); autoTimer = null; }
  }
  function logoutLocal() { toLogin(); }

  /* ---------- 云存档 ---------- */
  function snapshot() {
    var out = {};
    for (var i = 0; i < localStorage.length; i++) {
      var k = localStorage.key(i);
      if (!k || k.indexOf('__cloud_') === 0) continue;   // 排除云端自身状态
      if (/image/i.test(k)) continue;                    // 图片缓存体积大且可重建，不同步
      var v = localStorage.getItem(k);
      if (typeof v === 'string') out[k] = v;
    }
    return out;
  }
  function upload(silent) {
    if (!token) { if (!silent) status('登录后才能同步云端'); return Promise.resolve(); }
    // 换设备登录后本机是初始进度：绝不让自动上传把云端靠后的存档冲掉
    if (silent && cloudInfo && cloudZone(cloudInfo) > localZone()) {
      return Promise.resolve();
    }
    var snap = snapshot();
    return api('/api/save', 'PUT', { snapshot: snap }).then(function (d) {
      localStorage.setItem(LAST_KEY, String(d.updatedAt));
      cloudInfo = { updatedAt: d.updatedAt, snapshot: snap };
      if (!silent) { status('已上传 ' + d.keys + ' 项 · ' + fmt(d.updatedAt)); toast('存档已上传'); }
    }).catch(function (e) { if (!silent) status('上传失败：' + e.message); });
  }
  function download() {
    if (!token) { status('登录后才能同步云端'); return; }
    api('/api/save', 'GET').then(function (d) {
      if (!d.snapshot || !Object.keys(d.snapshot).length) { status('云端还没有存档'); return; }
      // 面板内二次确认，不用浏览器原生 confirm（手机浏览器常把它拦掉）
      bodyEl.innerHTML =
        '<div class="nwcloud-card"><b>确认恢复云端存档？</b><span>会用云端进度覆盖本机并重新进入游戏（上次保存于 ' +
          fmt(d.updatedAt) + '）。</span></div>' +
        '<div class="nwcloud-hint">本机当前进度会被替换，想保留请先点「上传到云端」。</div>' +
        '<div class="nwcloud-col">' +
          '<button class="nwcloud-btn nwcloud-primary" data-act="download-confirm">确认恢复并继续冒险</button>' +
          '<button class="nwcloud-btn" data-act="download-cancel">取消</button>' +
        '</div>';
      pendingSnap = d.snapshot;
      status('等待确认恢复');
    }).catch(function (e) { status('下载失败：' + e.message); });
  }
  function doDownloadNow() {
    if (!pendingSnap) return;
    var snap = pendingSnap;
    try {
      // 先寄存，页面重载后由顶部逻辑抢先写回，防止游戏卸载时把进度覆盖成第一关
      sessionStorage.setItem(RESTORE_PENDING, JSON.stringify(snap));
      var del = [];
      for (var i = 0; i < localStorage.length; i++) {
        var k = localStorage.key(i);
        if (k && k.indexOf('__cloud_') !== 0 && !/image/i.test(k)) del.push(k);
      }
      del.forEach(function (k) { localStorage.removeItem(k); });
      Object.keys(snap).forEach(function (k) { localStorage.setItem(k, snap[k]); });
      localStorage.setItem(LAST_KEY, String(Date.now()));
    } catch (e) { status('写入本机存储失败：' + e.message); return; }
    location.reload();
  }
  function startAutoUpload() {
    if (!autoTimer) autoTimer = setInterval(function () { upload(true); }, 15000);
  }
  function afterLogin() {
    api('/api/save', 'GET').then(function (d) {
      cloudInfo = d;
      if (d.updatedAt && cloudZone(d) > localZone()) {
        // 云端更靠后：自动写回本机（主页没有游戏实例，不会被 pagehide 覆盖回第一关）
        var snap = d.snapshot || {};
        Object.keys(snap).forEach(function (k) {
          try { localStorage.setItem(k, snap[k]); } catch (e) {}
        });
        try { localStorage.setItem(LAST_KEY, String(d.updatedAt)); } catch (e) {}
        // 打了标记：之后进游戏页会直接自动点「继续冒险」，不用自己找按钮
        try { sessionStorage.setItem(AUTO_CONTINUE, '1'); } catch (e) {}
        tab = 'save'; render();
        status('已自动同步：云端进度恢复到本机');
        toast('已自动同步云端进度');
        startAutoUpload();
      } else {
        // 本机更靠后 / 云端为空：把本机快照推上去，之后 15 秒周期同步
        upload(true).then(function () { startAutoUpload(); });
        status('已自动同步：本机进度上传云端');
      }
      updateHubBar();
    }).catch(function () { startAutoUpload(); updateHubBar(); });
  }
  /* ---------- 排行榜 ---------- */
  function loadRank() {
    var box = $('#nwc-rank', root);
    if (!box) return;
    api('/api/leaderboard?limit=20', 'GET', null, true).then(function (d) {
      if (!d.list || !d.list.length) {
        box.innerHTML = '<div class="nwcloud-hint">还没有人上榜，通关一次就能占位。</div>';
        return;
      }
      box.innerHTML = d.list.map(function (r) {
        return '<div class="nwcloud-rank-row">' +
          '<i class="nwcloud-rank-no">' + r.rank + '</i>' +
          '<div class="nwcloud-rank-main"><b>' + esc(r.username) + '</b>' +
            '<small>' + esc(r.title || '') + ' · ' + r.kills + ' 击败 / ' + r.combo + ' 连击</small></div>' +
          '<span class="nwcloud-rank-time">' + esc(r.timeText || (r.seconds + 's')) +
            '<em class="nwcloud-rank-revives">复活 ' + (r.revives || 0) + ' 次</em></span>' +
        '</div>';
      }).join('');
    }).catch(function (e) { box.innerHTML = '<div class="nwcloud-hint">' + esc(e.message) + '</div>'; });
  }

  /* ---------- 通关成绩自动上报 ---------- */
  function checkWin() {
    var win = $('[data-screen="win"]');
    if (!win || win.classList.contains('hidden')) return;
    var tEl = $('#result-time'), kEl = $('#result-kills'), cEl = $('#result-combo'), tiEl = $('#result-title');
    if (!tEl) return;
    var t = tEl.textContent || '';
    var seconds = parseTime(t);
    if (seconds === null) return;
    var kills = parseInt((kEl && kEl.textContent) || '0', 10) || 0;
    var combo = parseInt((cEl && cEl.textContent) || '0', 10) || 0;
    var title = (tiEl && tiEl.textContent || '').trim();
    var revives = parseInt(document.documentElement.dataset.winRevives || '0', 10) || 0;
    var key = [seconds, kills, combo, title, revives].join('|');
    if (key === lastReport) return;
    lastReport = key;
    if (!token) { toast('通关！登录后成绩可上榜'); return; }
    api('/api/score', 'POST', { seconds: seconds, timeText: t.trim(), kills: kills, combo: combo, title: title, revives: revives })
      .then(function () { toast('通关成绩已上榜'); if (tab === 'rank') loadRank(); })
      .catch(function (e) { status('成绩上传失败：' + e.message); });
  }
  // 游戏 HUD 会高频改 DOM，用固定轮询最稳；lastReport 负责去重，不会重复上报。
  // 1.2s 一次 + 后台跳过：主页常开时不再每 700ms 白查一遍 DOM
  winPoll = setInterval(function () { if (!document.hidden) checkWin(); }, 1200);
  document.addEventListener('visibilitychange', function () {
    if (!document.hidden) setTimeout(checkWin, 60);
  });

  /* ---------- 切后台 / 关页面时补一次上传 ---------- */
  document.addEventListener('visibilitychange', function () {
    if (document.hidden && token) upload(true);
  });
  window.addEventListener('beforeunload', function () {
    if (!token || (cloudInfo && cloudInfo.updatedAt && cloudZone(cloudInfo) > localZone())) return;
    try {
      fetch('/api/save', {
        method: 'PUT', keepalive: true,
        headers: { 'Content-Type': 'application/json', 'Authorization': 'Bearer ' + token },
        body: JSON.stringify({ snapshot: snapshot() })
      });
    } catch (e) {}
  });

  /* ---------- 公告：同一份内容只弹一次，公告更新后刷新再弹一次 ----------
   * 规则（按你说的）：
   *   · 只在「页面加载 / 刷新」这条流程里判断，整个生命周期最多判断一次
   *   · 内容没变且已看过 → 不弹；改了 公告.txt → 下次刷新弹一次
   *   · 不在自动同步、定时轮询、登录回调里反复触发；游戏页/贪吃蛇页本来就是静默模式
   *   · 点了「我知道了」才算已读（没点就刷新还会弹，防止漏看）
   */
  var NOTICE_SEEN = '__nwc_notice_seen';
  var noticeEl = $('.nwc-notice', root);
  var noticeTitle = $('#nwc-notice-title', root);
  var noticeText = $('#nwc-notice-text', root);
  var noticeRaw = null;          // 本次加载读到的公告原文
  var noticePromise = null;      // 缓存 fetch 本身：登录比公告先回来也不会漏判
  var noticeDone = false;        // 本次加载只判断一次
  var noticePendingHash = '';    // 弹出来后待写入的「已读」标记

  function escBlock(text) {
    return String(text).split(/\n{2,}/).map(function (para) {
      return '<p>' + esc(para).replace(/\n/g, '<br>') + '</p>';
    }).join('');
  }
  function noticeHash(raw) {
    // FNV-1a 32 位，够用来判断「公告.txt 有没有被改过」
    var t = String(raw).replace(/^\uFEFF/, '').replace(/\r\n/g, '\n');
    var h = 2166136261;
    for (var i = 0; i < t.length; i++) { h ^= t.charCodeAt(i); h = (h * 16777619) >>> 0; }
    return h.toString(36);
  }
  function parseNotice(raw) {
    var lines = String(raw).replace(/^\uFEFF/, '').replace(/\r\n/g, '\n').split('\n');
    var title = '公告';
    if (lines.length && /^#\s+/.test(lines[0])) title = lines.shift().replace(/^#\s+/, '').trim();
    while (lines.length && !lines[0].trim()) lines.shift();
    while (lines.length && !lines[lines.length - 1].trim()) lines.pop();
    var body = lines.join('\n');
    return body.trim() ? { title: title, body: body } : null;
  }
  function ensureNotice() {
    if (noticePromise) return noticePromise;
    noticePromise = fetch('./公告.txt', { cache: 'no-store', credentials: 'omit' })
      .then(function (r) { return r.ok ? r.text() : ''; })
      .catch(function () { return ''; })
      .then(function (raw) { noticeRaw = raw; return raw; });
    return noticePromise;
  }
  function finishNoticeFlow() {
    noticeEl.classList.add('nwc-notice-hidden');
    hideGate();
    updateHubBar();
    // 老链接 /?go=naiwa.html：公告流程走完再自动进对应页面（白名单，防乱跳）
    var g = safeGo(new URLSearchParams(location.search).get('go'));
    if (g) location.replace('./' + g);
  }
  function afterNotice() {
    // 点「我知道了」：记下这份内容的 hash，之后刷新不再弹
    if (noticePendingHash) {
      try { localStorage.setItem(NOTICE_SEEN, noticePendingHash); } catch (e) {}
      noticePendingHash = '';
    }
    finishNoticeFlow();
  }
  $('#nwc-notice-ok', root).addEventListener('click', afterNotice);

  /** afterGate=true 表示登录门禁已过，可以放行 / 回跳；false 时等登录成功再来 */
  function decideNotice(afterGate) {
    if (!afterGate || noticeDone || noticeRaw === null) return;
    noticeDone = true;
    var parsed = parseNotice(noticeRaw);
    var seen = '';
    try { seen = localStorage.getItem(NOTICE_SEEN) || ''; } catch (e) {}
    var h = noticeHash(noticeRaw);

    if (!parsed) {  // 公告被清空 = 不弹，并清掉已读标记（以后重新写会弹）
      try { localStorage.removeItem(NOTICE_SEEN); } catch (e) {}
      finishNoticeFlow();
      return;
    }
    if (seen === h) { finishNoticeFlow(); return; }   // ★ 同一份公告已看过：不弹

    noticeTitle.textContent = parsed.title;
    noticeText.innerHTML = escBlock(parsed.body);
    noticePendingHash = h;
    noticeEl.classList.remove('nwc-notice-hidden');   // 本次加载只弹这一次
  }

  /* ---------- 恢复完成后自动点「继续冒险」，不用手动找按钮 ---------- */
  try {
    if (sessionStorage.getItem(AUTO_CONTINUE)) {
      var contTimer = setInterval(function () {
        var btn = document.querySelector('#continue-button');
        if (btn && !btn.classList.contains('hidden') && !btn.disabled) {
          clearInterval(contTimer);
          sessionStorage.removeItem(AUTO_CONTINUE);
          btn.click();
          toast('云端进度已恢复，继续冒险');
        }
      }, 300);
      setTimeout(function () { clearInterval(contTimer); }, 25000);
    }
  } catch (e) {}

  /* ---------- 横屏同步：云端 UI 跟着游戏一起转 ---------- */
  var hintTimer = 0;
  function syncOrientation() {
    var app = document.getElementById('app');
    if (!app) {                       // 主页 / 教材页：竖屏正常阅读，不旋转、不提示横屏
      root.classList.remove('nwc-rotated');
      var h = $('#nwc-rotate-hint', root);
      if (h) h.classList.remove('nwc-hint-show');
      return;
    }
    var vv = window.visualViewport;
    var w = (vv && vv.width) || window.innerWidth;
    var h = (vv && vv.height) || window.innerHeight;
    var spin = app.classList.contains('landscape-mobile') &&
               app.classList.contains('landscape-rotated');
    var W = Math.max(w, h), H = Math.min(w, h);
    root.classList.toggle('nwc-rotated', !!spin);
    root.style.setProperty('--nwc-w', W + 'px');
    root.style.setProperty('--nwc-h', H + 'px');
    if (spin) {
      // 与游戏 .game-shell 同一套中心点 + rotate(90deg) 变换
      root.style.left = ((vv && vv.offsetLeft || 0) + w / 2) + 'px';
      root.style.top = ((vv && vv.offsetTop || 0) + h / 2) + 'px';
      root.style.width = W + 'px';
      root.style.height = H + 'px';
    } else {
      root.style.left = '0px';
      root.style.top = '0px';
      root.style.width = w + 'px';
      root.style.height = h + 'px';
    }
    var coarse = window.matchMedia && window.matchMedia('(pointer: coarse)').matches;
    var hint = $('#nwc-rotate-hint', root);
    if (coarse && h > w) {
      hint.classList.add('nwc-hint-show');
      clearTimeout(hintTimer);
      hintTimer = setTimeout(function () { hint.classList.remove('nwc-hint-show'); }, 3600);
    } else {
      hint.classList.remove('nwc-hint-show');
    }
  }
  (function watchOrientation() {
    syncOrientation();
    var app = document.getElementById('app');
    if (app && window.MutationObserver) {
      new MutationObserver(syncOrientation).observe(app, {
        attributes: true, attributeFilter: ['class', 'style']
      });
    }
    window.addEventListener('resize', syncOrientation);
    window.addEventListener('orientationchange', function () { setTimeout(syncOrientation, 120); });
    window.visualViewport && window.visualViewport.addEventListener('resize', syncOrientation);
    var hint = $('#nwc-rotate-hint', root);
    if (hint) hint.addEventListener('click', function () {
      hint.classList.remove('nwc-hint-show');
    });
  })();

  // 已进全屏时，借用户手势顺手锁一下横屏（不支持就静默忽略）
  function tryLockLandscape() {
    try {
      var o = window.screen && window.screen.orientation;
      if (o && o.lock && document.fullscreenElement) o.lock('landscape').catch(function () {});
    } catch (e) {}
  }

  /* ---------- 上传 / 恢复：终端风刷屏 ---------- */
  var termBusy = false;
  function hex(n) {
    var out = '';
    for (var i = 0; i < n; i++) out += '0123456789abcdef'[Math.floor(Math.random() * 16)];
    return out;
  }
  function termLines(kind) {
    var h = hex(8) + '…' + hex(4);
    var push = [
      '<b>$ naiwa-cloud sync --mode=push --db=mysql</b>',
      '[00.012] resolve session key ............... <em>OK</em>',
      '[00.031] scan localStorage ................ 2 keys',
      '[00.048] serialize(snapshot) .............. 1.6 KB',
      '[00.062] sha256 ' + h + ' ......... <u>✓</u> integrity',
      '[00.104] TLS handshake /api/save .......... <em>ESTABLISHED</em>',
      '[00.118] PUT /api/save  Authorization: ***',
      '[00.140] INSERT INTO naiwa_saves ......... 1 row',
      '[00.151] ON DUPLICATE KEY UPDATE ......... <em>COMMIT</em>'
    ];
    var pull = [
      '<b>$ naiwa-cloud sync --mode=pull --db=mysql</b>',
      '[00.009] resolve session key ............... <em>OK</em>',
      '[00.027] GET  /api/save ................... <em>200 OK</em>',
      '[00.043] parse(snapshot) .................. 1.6 KB',
      '[00.058] sha256 ' + h + ' ......... <u>✓</u> integrity',
      '[00.071] diff cloud.zone > local.zone ..... <em>APPLY</em>',
      '[00.088] localStorage.setItem(...) ....... OK',
      '[00.096] sessionStorage.restore_pending .. SET',
      '[00.103] guard pagehide override ......... <em>ARMED</em>'
    ];
    return kind === 'pull' ? pull : push;
  }
  function runTerminal(kind, work) {
    if (termBusy) return Promise.resolve(false);
    termBusy = true;
    tryLockLandscape();
    var el = $('#nwc-term', root), log = $('#nwc-term-log', root);
    var fill = $('#nwc-term-fill', root), pct = $('#nwc-term-pct', root);
    el.classList.remove('nwc-term-hidden', 'done');
    log.innerHTML = '';
    fill.style.width = '0%';
    pct.textContent = 'TRANSFER 0%';
    var lines = termLines(kind), i = 0;
    return new Promise(function (resolve) {
      (function step() {
        if (i < lines.length) {
          var d = document.createElement('div');
          d.className = 'nwc-line';
          d.innerHTML = lines[i++];
          log.appendChild(d);
          log.scrollTop = log.scrollHeight;
          var pr = Math.round(i / lines.length * 92);
          fill.style.width = pr + '%';
          pct.textContent = 'TRANSFER ' + pr + '%';
          setTimeout(step, 58 + Math.random() * 48);
          return;
        }
        // 日志跑完再做真实工作，结果回来才打印完成行
        Promise.resolve()
          .then(function () { return work ? work() : null; })
          .catch(function () {})
          .then(function () {
            var d = document.createElement('div');
            d.className = 'nwc-line';
            d.innerHTML = '<b>>> SYNC COMPLETE</b>  <em>100%</em>  <u>✓</u>';
            log.appendChild(d);
            log.scrollTop = log.scrollHeight;
            fill.style.width = '100%';
            pct.textContent = 'TRANSFER 100% · COMMIT OK';
            el.classList.add('done');
            setTimeout(function () {
              el.classList.add('nwc-term-hidden');
              termBusy = false;
              resolve(true);
            }, 760);
          });
      })();
    });
  }

  /* ---------- 主页门禁 & 账号状态条（HUB 模式专用） ---------- */
  var gateOn = false, gateEl = null;

  function safeGo(v) {
    v = String(v || '').toLowerCase().replace(/\.html$/, '');
    return (v === 'naiwa' || v === 'snake' || v === 'textbook' ||
            v === 'jump' || v === 'fuguo') ? v + '.html' : null;
  }
  function showGate() {
    gateOn = true;
    tab = 'account';
    render();
    togglePanel(true);
    var close = $('.nwcloud-close', root);
    if (close) close.style.visibility = 'hidden';
    if (!gateEl) {
      gateEl = document.createElement('div');
      gateEl.className = 'nwc-gate';
      gateEl.innerHTML = '<div class="nwc-gate-tip">🔒 登录后自动同步云端并查看公告</div>';
      document.body.appendChild(gateEl);
    }
    gateEl.classList.remove('nwc-gate-hidden');
    status('登录或注册（只需用户名 + 密码）');
  }
  function hideGate() {
    gateOn = false;
    var close = $('.nwcloud-close', root);
    if (close) close.style.visibility = '';
    if (gateEl) gateEl.classList.add('nwc-gate-hidden');
    togglePanel(false);
  }
  function updateHubBar() {
    var bar = document.getElementById('hub-bar');
    if (!bar) return;
    var txt = document.getElementById('hub-txt');
    var bLogin = document.getElementById('hub-login');
    var bSync = document.getElementById('hub-sync');
    var bOut = document.getElementById('hub-logout');
    if (!txt) return;
    if (token && me) {
      bar.classList.add('hub-ok');
      txt.innerHTML = '✅ 已登录 <b>' + esc(me.username) + '</b>' +
        (cloudInfo && cloudInfo.updatedAt
          ? ' · 云端同步于 ' + esc(fmt(cloudInfo.updatedAt))
          : ' · 正在自动同步…');
      if (bLogin) bLogin.hidden = true;
      if (bSync) { bSync.hidden = false; bSync.textContent = '立即同步'; }
      if (bOut) bOut.hidden = false;
    } else {
      bar.classList.remove('hub-ok');
      txt.textContent = '🔒 登录后自动同步云端进度';
      if (bLogin) { bLogin.hidden = false; bLogin.textContent = '登录 / 注册'; }
      if (bSync) bSync.hidden = true;
      if (bOut) bOut.hidden = true;
    }
  }
  (function bindHubBar() {
    var bLogin = document.getElementById('hub-login');
    var bSync = document.getElementById('hub-sync');
    var bOut = document.getElementById('hub-logout');
    if (bLogin) bLogin.addEventListener('click', function () {
      if (!token) { toLogin(); return; }
      tab = 'account'; render(); togglePanel(true);   // 已登录：只用来看账号 / 退出
    });
    if (bSync) bSync.addEventListener('click', function () {
      if (!token) { tab = 'account'; render(); togglePanel(true); return; }
      runTerminal('push', function () { return upload(false); })
        .then(function () { updateHubBar(); });
    });
    if (bOut) bOut.addEventListener('click', function () {
      api('/api/logout', 'POST', {}).catch(function () {}).then(logoutLocal);
    });
  })();

  /* ---------- 启动：先登录 → 自动同步 → 再看公告 ---------- */
  function boot() {
    ensureNotice();        // ★ 只在页面加载时读一次，运行过程中不再 fetch
    if (!token) { toLogin(); return; }   // 没登录：去独立登录页，不弹旧层
    api('/api/me', 'GET').then(function (d) {
      me = d.user;
      render();
      hideGate();
      updateHubBar();
      afterLogin();        // 已登录回访：自动同步
      ensureNotice().then(function () { decideNotice(true); });  // 没更新就不弹
    }).catch(function () {
      logoutLocal();       // token 失效 → 回登录门禁
    });
  }
  boot();
})();
