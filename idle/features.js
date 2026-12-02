/* ============================================================
 * features.js —— 纯前端本地版（无任何后端 / 无 fetch / 无数据库）
 *
 * 全部状态存浏览器 localStorage：换设备或清缓存才会丢。
 * 接口与 boot.js 完全对齐：prepare / visit / start / refreshOnline。
 *
 * 和「有后端版」的唯一功能差别：
 *   留言板、访问计数、在线人数 → 本机数据；
 *   联机三种玩法 → 和「手机自己」对战（本机模拟对手），不是真双人。
 * 23 个小工具、违禁词高亮、启动动画框架、背景视频全保留。
 *
 * 想恢复真联机：把原版 features.js 覆盖回来 + 配好后端即可，
 * 本文件不影响 app.js / index.html 的任何一行。
 * ============================================================ */
(function () {
  'use strict';

  var $ = function (s, r) { return (r || document).querySelector(s); };
  var $$ = function (s, r) { return Array.prototype.slice.call((r || document).querySelectorAll(s)); };
  var esc = function (s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  };
  var toast = function (m) {
    var t = $('#toast'); if (!t) return;
    t.textContent = m; t.classList.add('on');
    clearTimeout(t._x); t._x = setTimeout(function () { t.classList.remove('on'); }, 1700);
  };
  var store = {
    get: function (k, d) { try { var v = localStorage.getItem('idle_' + k); return v === null ? d : JSON.parse(v); } catch (e) { return d; } },
    set: function (k, v) { try { localStorage.setItem('idle_' + k, JSON.stringify(v)); } catch (e) {} }
  };
  var rnd = function (a, b) { return Math.floor(Math.random() * (b - a + 1)) + a; };

  /* ---------- F2 累计打开次数（本机） ---------- */
  window.__visitTotal = function () { return store.get('visit_total', 0); };

  /* ---------- 弹层 ---------- */
  var mask = null, timer = null;
  function openBox(html) {
    closeBox();
    mask = document.createElement('div');
    mask.className = 'fe-mask';
    mask.innerHTML = '<div class="fe-box">' + html + '</div>';
    document.body.appendChild(mask);
    mask.addEventListener('click', function (e) {
      if (e.target === mask || (e.target.dataset && e.target.dataset.close)) closeBox();
    });
    return mask;
  }
  function closeBox() {
    if (timer) { clearInterval(timer); timer = null; }
    if (mask) { try { mask.remove(); } catch (e) {} }
    mask = null;
  }

  /* ---------- F4 留言板（本机持久化） ---------- */
  function nowText() {
    var d = new Date(), p = function (n) { return String(n).padStart(2, '0'); };
    // 固定按 UTC+8 显示，和原后端口径一致
    var t = new Date(d.getTime() + (8 * 60 + d.getTimezoneOffset()) * 60000);
    return t.getFullYear() + '-' + p(t.getMonth() + 1) + '-' + p(t.getDate()) +
           ' ' + p(t.getHours()) + ':' + p(t.getMinutes());
  }
  function loadMessages() {
    var box = $('.fe-msgs'); if (!box) return;
    var rows = store.get('messages', []);
    box.innerHTML = rows.length
      ? rows.map(function (m) {
          return '<div class="fe-msg">' + m.html + '<time>' + esc(m.time) + '</time></div>';
        }).join('')
      : '<div class="fe-empty">还没有人留言，你来第一条 🌿</div>';
    box.scrollTop = box.scrollHeight;
  }
  function openMessages() {
    openBox('<h3>📮 留言板</h3>' +
      '<div class="hint" style="text-align:center">纯前端版：留言只存在这台设备的浏览器里</div>' +
      '<textarea id="fe-msg-in" maxlength="500" placeholder="想说点啥…（最多 500 字）"></textarea>' +
      '<div class="fe-row"><button class="fe-btn" id="fe-msg-send">发出去</button>' +
      '<button class="fe-btn ghost" id="fe-msg-clear">清空</button>' +
      '<button class="fe-btn ghost" data-close="1">关掉</button></div>' +
      '<div class="fe-msgs" id="fe-msgs"></div>');
    loadMessages();
    $('#fe-msg-send').onclick = function () {
      var v = $('#fe-msg-in').value.trim();
      if (!v) return toast('先写点东西');
      if (v.length > 500) return toast('最多 500 字');
      var rows = store.get('messages', []);
      rows.push({ html: esc(v).replace(/\n/g, '<br>'), time: nowText() });
      store.set('messages', rows);
      $('#fe-msg-in').value = '';
      loadMessages(); toast('留好了 ✓');
    };
    $('#fe-msg-clear').onclick = function () {
      store.set('messages', []); loadMessages(); toast('清干净了');
    };
  }

  /* ---------- F5 公告（config.js 已从 config/announcement.md 注入） ---------- */
  function showAnnouncement() {
    var cfg = window.__CONFIG__ || {};
    var text = (cfg.announcement || '').trim();
    if (!text) return;
    openBox('<h3>📢 公告</h3><p>' + esc(text) + '</p>' +
      '<div class="fe-row"><button class="fe-btn" data-close="1">知道了</button></div>');
  }

  /* ---------- 背景视频：按横竖屏加载 data-src（文件缺失时自动露出渐变） ---------- */
  function loadVideo() {
    var land = $('#bg-landscape'), port = $('#bg-portrait');
    if (!land || !port) return;
    var wide = window.innerWidth > window.innerHeight;
    var v = wide ? land : port, other = wide ? port : land;
    other.removeAttribute('src'); other.classList.remove('on');
    if (!v.getAttribute('src')) {
      v.src = v.dataset.src;
      v.addEventListener('canplay', function () { v.classList.add('on'); }, { once: true });
      v.addEventListener('error', function () { v.classList.remove('on'); }, { once: true });
      var p = v.play(); if (p && p.catch) p.catch(function () {});
    } else { v.classList.add('on'); }
  }

  /* ---------- F6 三种「联机」玩法 → 本机模拟对手 ---------- */
  var game = null, mine = null, foe = null, popped = [], score = null, round = 1;

  function startGame(g) {
    game = g; mine = null; foe = null; popped = [];
    score = { a: 0, b: 0 }; round = 1;
    var title = { rps: '✊ 石头剪刀布', dice: '🎲 掷骰子', bubble: '🫧 抢泡泡' }[g] || '玩一把';
    openBox('<h3>' + title + '</h3>' +
      '<div class="fe-room">纯前端版：对手由这台手机模拟，不用联网也能玩<br>' +
      '第 <b id="fe-round">1</b> 局</div>' +
      '<div class="fe-result" id="fe-result">点一下开始</div>' +
      '<div id="fe-play"></div>' +
      '<div class="fe-row"><button class="fe-btn ghost" id="fe-reset">重开一局</button>' +
      '<button class="fe-btn ghost" data-close="1">退出</button></div>');
    $('#fe-reset').onclick = function () { startGame(game); };
    paintGame();
    if (game === 'bubble') {
      // 手机对手每 1.2 秒抢一个
      timer = setInterval(function () {
        var left = [];
        for (var i = 0; i < 36; i++) if (popped.indexOf(i) < 0) left.push(i);
        if (!left.length) { clearInterval(timer); timer = null; return; }
        popped.push(left[rnd(0, left.length - 1)]); score.b++;
        paintGame();
      }, 1200);
    }
  }

  function paintGame() {
    var res = $('#fe-result'), play = $('#fe-play');
    if (!res || !play) return;
    var rEl = $('#fe-round'); if (rEl) rEl.textContent = round;
    var A = ['✊', '✌️', '🖐️'];

    if (game === 'rps') {
      play.innerHTML = '<div class="fe-moves">' +
        A.map(function (a, i) { return '<button data-i="' + i + '">' + a + '</button>'; }).join('') +
        '</div>';
      $$('#fe-play button').forEach(function (b) {
        b.onclick = function () {
          mine = +b.dataset.i; foe = rnd(0, 2);
          var out = mine === foe ? '平局，再来' :
            ((mine - foe + 3) % 3 === 1 ? '你赢了 🎉' : '手机赢了 🤖');
          round++;
          res.textContent = '你 ' + A[mine] + '　手机 ' + A[foe] + '　·　' + out;
          var rEl2 = $('#fe-round'); if (rEl2) rEl2.textContent = round;
        };
      });
      if (mine === null) res.textContent = '出个手';
    } else if (game === 'dice') {
      play.innerHTML = '<div class="fe-big">🎲</div>' +
        '<div class="fe-row"><button class="fe-btn" id="fe-roll">掷一把</button></div>';
      $('#fe-roll').onclick = function () {
        mine = rnd(1, 6); foe = rnd(1, 6); round++;
        res.textContent = '你 ' + mine + '　手机 ' + foe + '　·　' +
          (mine === foe ? '平' : (mine > foe ? '你赢了 🎉' : '再练练'));
        var rEl2 = $('#fe-round'); if (rEl2) rEl2.textContent = round;
      };
      if (mine === null) res.textContent = '点「掷一把」';
    } else {
      play.innerHTML = '<div class="fe-bubbles" id="fe-bub">' +
        Array.from({ length: 36 }, function (_, i) {
          return '<i data-i="' + i + '" class="' + (popped.indexOf(i) >= 0 ? 'pop' : '') + '"></i>';
        }).join('') + '</div>';
      $$('#fe-play i').forEach(function (b) {
        b.onclick = function () {
          var i = +b.dataset.i;
          if (popped.indexOf(i) >= 0) return;
          popped.push(i); score.a++; paintGame();
        };
      });
      res.innerHTML = '<div class="fe-score"><span>你 ' + score.a +
        '</span><span>手机 ' + score.b + '</span></div>';
      if (popped.length >= 36) {
        res.innerHTML += '<div class="hint">' +
          (score.a > score.b ? '你赢了 🎉' : score.a < score.b ? '手机赢了 🤖' : '平局') +
          '</div>';
        if (timer) { clearInterval(timer); timer = null; }
      }
    }
  }

  /* ---------- 对外接口（boot.js 依次调用） ---------- */
  var announced = false;
  window.Features = {
    prepare: function () {
      document.addEventListener('click', function (e) {
        var t = e.target; if (!t || !t.closest) return;
        if (t.closest('#msg-open')) { e.preventDefault(); openMessages(); }
        else if (t.closest('#game-dice')) { e.preventDefault(); startGame('dice'); }
        else if (t.closest('#game-bubble')) { e.preventDefault(); startGame('bubble'); }
      }, true);
    },
    visit: function (cb) {
      // 本机累计：同一浏览器每次打开 +1（刷新也会 +1，纯前端口径）
      var n = store.get('visit_total', 0) + 1;
      store.set('visit_total', n);
      try { cb && cb(); } catch (err) { console.error(err); }
    },
    start: function () {
      refreshOnline();
      if (!announced) { announced = true; setTimeout(showAnnouncement, 600); }
      loadVideo();
      window.addEventListener('resize', loadVideo);
      window.addEventListener('orientationchange', loadVideo);
    },
    refreshOnline: refreshOnline
  };
  function refreshOnline() {
    var b = $('#online-badge');
    if (!b) return;
    // 共用层 name-bind.js 已经取回在线数时直接复用，避免重复请求；
    // 它还没跑起来（defer 晚于本脚本）就自己查一次，接口挂了留原来的兜底。
    if (typeof window.__naiwaOnline === 'number') {
      b.textContent = '在线 ' + window.__naiwaOnline + ' 人';
      b.classList.add('hub-online-sync');
      return;
    }
    fetch('/api/online', { cache: 'no-store' })
      .then(function (r) { return r.ok ? r.json() : null; })
      .then(function (d) {
        if (d && typeof d.count === 'number') {
          b.textContent = '在线 ' + d.count + ' 人';
          b.classList.add('hub-online-sync');
        } else b.textContent = '在线 1';
      })
      .catch(function () { b.textContent = '在线 1'; });
  }
})();
