/* 首页一言 · Hitokoto API
 * 接口与字段以一言开发者文档为准：https://developer.hitokoto.cn/sentence/
 *   v1.hitokoto.cn（全球，QPS 2） / international.v1.hitokoto.cn（海外，QPS 20，含 2s 缓存）
 *   返回：hitokoto 正文 / from 出处 / from_who 作者 / uuid 唯一标识
 * 官方恳请给句子加上 https://hitokoto.cn/?uuid=... 链接，这里照做。
 *
 * 三层兜底：主线路 → 国际线路 → 两条都连不上显示「点此重试」，绝不留空白、绝假装成功。
 * 60 秒本地缓存，避免反复刷新打爆公益接口（文档明确建议加缓存）。
 * 全程 textContent，不拼 HTML；链接域名固定，uuid 只做 encodeURIComponent。
 */
(function () {
  'use strict';
  var ENDPOINTS = [
    'https://v1.hitokoto.cn/?encode=json&max_length=30',
    'https://international.v1.hitokoto.cn/?encode=json&max_length=30'
  ];
  var CACHE_KEY = '__hitokoto_cache';
  var CACHE_MS = 60000;

  var box = document.getElementById('hitokoto-box');
  var textEl = document.getElementById('hitokoto-text');
  var fromEl = document.getElementById('hitokoto-from');
  if (!box || !textEl || !fromEl) return;

  function setState(isRetry, txt) {
    box.classList.toggle('retry', !!isRetry);
    textEl.textContent = txt;
  }
  function render(d, save) {
    var line = d && typeof d.hitokoto === 'string' ? d.hitokoto.trim() : '';
    if (!line) throw new Error('empty hitokoto');

    var who = String(d.from_who || '').trim();
    var src = String(d.from || '').trim();
    var tail = '';
    if (who && src) tail = '—— ' + who + '《' + src + '》';
    else if (who) tail = '—— ' + who;
    else if (src) tail = '—— 《' + src + '》';

    textEl.textContent = line;
    fromEl.textContent = tail;
    var uuid = String(d.uuid || '');
    textEl.href = uuid ? 'https://hitokoto.cn/?uuid=' + encodeURIComponent(uuid) : 'https://hitokoto.cn/';
    textEl.title = '来自一言 Hitokoto，点开看这句的出处';
    box.classList.remove('retry');

    if (save !== false) {
      try { localStorage.setItem(CACHE_KEY, JSON.stringify({ at: Date.now(), d: d })); } catch (e) {}
    }
  }
  function fail() {
    fromEl.textContent = '';
    textEl.href = 'https://hitokoto.cn/';
    setState(true, '一言暂时没连上 · 点此重试');
  }
  function load(i) {
    if (i >= ENDPOINTS.length) { fail(); return; }
    var ctl = typeof AbortController !== 'undefined' ? new AbortController() : null;
    var timer = setTimeout(function () { if (ctl) ctl.abort(); }, 6000);
    var opt = { headers: { 'Accept': 'application/json' }, cache: 'no-store' };
    if (ctl) opt.signal = ctl.signal;
    fetch(ENDPOINTS[i], opt).then(function (r) {
      clearTimeout(timer);
      if (!r.ok) throw new Error('HTTP ' + r.status);
      return r.json();
    }).then(function (d) {
      render(d, true);
    }).catch(function () {
      clearTimeout(timer);
      load(i + 1);                       // 主线路不通就换国际线路
    });
  }
  function start() {
    fromEl.textContent = '';
    textEl.href = 'https://hitokoto.cn/';
    setState(false, '正在取一句话…');
    load(0);
  }

  var cached = null;
  try { cached = JSON.parse(localStorage.getItem(CACHE_KEY) || 'null'); } catch (e) {}
  if (cached && cached.d && typeof cached.at === 'number' && Date.now() - cached.at < CACHE_MS) {
    try { render(cached.d, false); } catch (e) { start(); }
  } else {
    start();
  }

  // 失败态点一下重试，并清掉旧缓存好拿新句子
  box.addEventListener('click', function (e) {
    if (!box.classList.contains('retry')) return;
    e.preventDefault();
    try { localStorage.removeItem(CACHE_KEY); } catch (err) {}
    start();
  });
})();
