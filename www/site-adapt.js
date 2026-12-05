/* 全站键盘适配 · 保守增强，不劫持游戏按键、不改任何文案 */
(function () {
  'use strict';
  if (document.documentElement.dataset.saReady) return;
  document.documentElement.dataset.saReady = '1';

  var path = location.pathname.toLowerCase();
  var isHub = path === '/' || path === '/index.html';
  var isFuguo = /fuguo\.html$/.test(path);
  if (isFuguo) return; // 这一页自带完整键盘方案

  var PAGE_KEYS = {
    'naiwa.html': '方向键 / WASD 移动 · 空格或 F 交互 · Esc 返回',
    'snake.html': '方向键 / WASD 或左下摇杆控制 · 1–4 用技能 · 空格加速',
    'textbook.html': 'Tab 选课本 · Enter 打开 · Esc 返回目录',
    'jump.html': 'A / D 或 ← / → 蓄力（方向是反的）· 松手起跳 · Esc 返回',
    'admin.html': 'Tab 切表格 · Ctrl+C 复制 · Esc 关弹窗',
    'rank.html': 'Tab 切榜单 · Enter 导出 · Esc 关弹窗',
    'idle/': 'Tab 选工具 · Enter 打开 · Esc 返回',
    'gomoku/': 'Tab 选按钮 / 难度 · Enter 确认 · 鼠标点交叉点落子 · Esc 返回'
  };
  var keyLine = 'Tab 选按钮 · Enter 确认 · Esc 返回 / 关弹窗';
  for (var k in PAGE_KEYS) {
    if (path.indexOf(k) >= 0) { keyLine = PAGE_KEYS[k]; break; }
  }
  if (isHub) keyLine = '数字 1–7 直接进对应模块 · Tab 选卡片 · Enter 打开';

  function desktop() {
    return window.matchMedia('(min-width:900px) and (pointer:fine)').matches;
  }
  function buildHint() {
    if (!desktop()) { var old = document.getElementById('sa-hint'); if (old) old.remove(); return; }
    var el = document.getElementById('sa-hint');
    if (!el) {
      el = document.createElement('div');
      el.id = 'sa-hint';
      el.setAttribute('aria-hidden', 'true');
      document.body.appendChild(el);
    }
    var html = '<div class="sa-title">⌨ 电脑端键位</div>' +
      '<div>' + keyLine + '</div>' +
      '<div><kbd>Backspace</kbd> 回目录 · <kbd>Tab</kbd> 焦点可见</div>';
    if (el.innerHTML !== html) el.innerHTML = html;
  }

  function inField() {
    var a = document.activeElement;
    return a && /^(INPUT|TEXTAREA|SELECT)$/.test(a.tagName);
  }
  function dialogOpen() {
    return !!document.querySelector('dialog[open], .nwc-notice:not(.nwc-notice-hidden), .modal.show, .popup.show');
  }
  function hasGameCanvas() {
    return !!document.querySelector('canvas');
  }

  document.addEventListener('keydown', function (e) {
    if (e.ctrlKey || e.metaKey || e.altKey) return;
    if (dialogOpen() || inField()) return;

    // 主页：数字键直接进模块
    if (isHub && /^[1-9]$/.test(e.key) && !hasGameCanvas()) {
      var cards = document.querySelectorAll('nav a.card, .card[href]');
      var c = cards[+e.key - 1];
      if (c && c.href) { location.href = c.href; e.preventDefault(); return; }
    }
    // 方向键在卡片 / 导航按钮之间挪焦点
    if ((e.key === 'ArrowDown' || e.key === 'ArrowRight' ||
         e.key === 'ArrowUp' || e.key === 'ArrowLeft') && !hasGameCanvas()) {
      var items = Array.prototype.slice.call(document.querySelectorAll(
        'nav a.card, nav button, .card[href], button'
      )).filter(function (x) { return x.offsetParent !== null; });
      if (!items.length) return;
      var i = items.indexOf(document.activeElement);
      var step = (e.key === 'ArrowDown' || e.key === 'ArrowRight') ? 1 : -1;
      var next = items[(i < 0 ? 0 : i + step + items.length) % items.length];
      if (next) { next.focus(); e.preventDefault(); }
    }
  });

  // Esc 关掉页面上非 dialog 的浮层（有 dialog 时浏览器自己处理）
  document.addEventListener('keydown', function (e) {
    if (e.key !== 'Escape' || dialogOpen()) return;
    var floats = document.querySelectorAll('.modal.show, .popup.show, .sheet.show');
    Array.prototype.forEach.call(floats, function (f) { f.classList.remove('show'); });
  });

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', buildHint);
  } else buildHint();
  var hintRaf = 0;
  window.addEventListener('resize', function () {
    if (hintRaf) return;
    hintRaf = requestAnimationFrame(function () { hintRaf = 0; buildHint(); });
  });
})();
