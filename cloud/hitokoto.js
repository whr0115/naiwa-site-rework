/* 首页一言 · 只收「中文句段」
 * 接口与字段以一言开发者文档为准：https://developer.hitokoto.cn/sentence/
 *   v1.hitokoto.cn（全球，QPS 2） / international.v1.hitokoto.cn（海外，QPS 20，含 2s 缓存）
 *   返回：hitokoto 正文 / from 出处 / from_who 作者 / uuid 唯一标识
 * 官方恳请给句子加上 https://hitokoto.cn/?uuid=... 链接，这里照做。
 *
 * 【本版口径】只要中文句段，不要日文台词、英文、歌词、单词、乱码：
 *   1. 分类只挑中文来源：d 文学 / e 原创 / i 诗词 / k 哲学 / f 网络 / g 其他 / h 影视
 *      （避开 a 动画 / b 漫画 / c 游戏 / j 网易云，那几类外文台词与歌词多）
 *   2. 接口带 min_length=10&max_length=30，先筛掉太短的词
 *   3. 前端再验一遍：剔除中文标点后必须全是汉字、至少 10 字；
 *      出现日文假名 / 韩文 / 英文字母 / 阿拉伯数字一律丢掉
 *   4. 出处、作者里含外文就不显示那一截，页面上看不到任何外文
 *
 * 为了不反复刷公益接口，合格句子存进本地池（最多 16 条），轮转显示：
 *   池里有货 → 直接显示，60 秒内只静默补 1~2 条；池空 → 最多串行取 6 次。
 * 主线路失败自动切国际线路；一旦某条线路能通，后续就锁定它，不再白打另一条。
 * 两条线路都不通 → 立刻兜底（不空转重试，保护公益接口 QPS）；全部不合格 → 同样兜底。
 * 绝不空白、不编句子。
 * 全程 textContent，不拼 HTML；链接域名固定，uuid 只做 encodeURIComponent。
 */
(function () {
  'use strict';

  /* ---- 可调参数 ---- */
  var CATS = ['d', 'e', 'i', 'k', 'f', 'g', 'h'];  // 中文来源分类；想只抽诗词就改成 ['i']
  var MIN_CN = 10;            // 正文至少几个汉字才算「句段」，不是词
  var MIN_LENGTH = 10;        // 接口 min_length
  var MAX_LENGTH = 30;        // 接口 max_length
  var POOL_MAX = 16;          // 本地池容量
  var MAX_TRIES = 6;          // 池空时最多连取几次
  var REFILL_TRIES = 2;       // 池有货时静默补几条
  var TRY_GAP = 400;          // 每次请求间隔，避开 QPS 2
  var FETCH_GAP = 60000;      // 距上次补池不到 60 秒就不再打接口
  var TIMEOUT = 6000;

  var POOL_KEY = '__hitokoto_cn_pool';
  var LAST_KEY = '__hitokoto_cn_last';
  var OLD_CACHE_KEY = '__hitokoto_cache';   // 清掉上一版的旧缓存

  var qs = 'encode=json&min_length=' + MIN_LENGTH + '&max_length=' + MAX_LENGTH +
           CATS.map(function (c) { return '&c=' + c; }).join('');
  var ENDPOINTS = [
    'https://v1.hitokoto.cn/?' + qs,
    'https://international.v1.hitokoto.cn/?' + qs
  ];

  var box = document.getElementById('hitokoto-box');
  var textEl = document.getElementById('hitokoto-text');
  var fromEl = document.getElementById('hitokoto-from');
  if (!box || !textEl || !fromEl) return;

  /* ---- 中文判定 ---- */
  // 允许出现的中文字点（不含全角数字 / 全角字母）
  var PUNCT = /[\s\u3000\u3001\u3002\u300a\u300b\u300c\u300d\u300e\u300f\u3010\u3011\uff01\uff02\uff08\uff09\uff0c\uff0e\uff1a\uff1b\uff1f\uff5e\u2014\u2018\u2019\u201c\u201d\u2026\u00b7]/gu;
  var HAN = /^[\u3400-\u4dbf\u4e00-\u9fff\uf900-\ufaff]+$/u;
  var FOREIGN = /[\u3040-\u30ff\uac00-\ud7af\u0400-\u04ffA-Za-z0-9\uff10-\uff19\uff21-\uff3a\uff41-\uff5a\u30fb]/u;

  function isChineseSentence(raw) {
    var s = String(raw || '').trim();
    if (!s || FOREIGN.test(s)) return false;          // 含日文 / 韩文 / 英文 / 数字 → 不要
    var core = s.replace(PUNCT, '');
    if (!core || core.length < MIN_CN) return false;  // 太短 → 是词不是句段
    return HAN.test(core);                            // 去掉标点后必须全是汉字
  }
  // 出处 / 作者：含外文就整段不显示，中文照常
  function cleanMeta(v) {
    var s = String(v || '').trim();
    if (!s) return '';
    if (/[\u3040-\u30ff\uac00-\ud7afA-Za-z]/u.test(s)) return '';
    return s;
  }
  function pick(d) {
    if (!d || typeof d.hitokoto !== 'string' || !isChineseSentence(d.hitokoto)) return null;
    return {
      hitokoto: d.hitokoto.trim(),
      from: cleanMeta(d.from),
      from_who: cleanMeta(d.from_who),
      uuid: String(d.uuid || '')
    };
  }

  /* ---- 本地池 ---- */
  function readPool() {
    try {
      var p = JSON.parse(localStorage.getItem(POOL_KEY) || '[]');
      if (Object.prototype.toString.call(p) === '[object Array]') {
        return p.filter(function (d) { return d && isChineseSentence(d.hitokoto); });
      }
    } catch (e) {}
    return [];
  }
  function writePool(p) {
    try { localStorage.setItem(POOL_KEY, JSON.stringify(p.slice(-POOL_MAX))); } catch (e) {}
  }
  function pushPool(d) {
    var p = readPool();
    if (d.uuid) {
      p = p.filter(function (x) { return x.uuid !== d.uuid; });
    } else {
      p = p.filter(function (x) { return x.hitokoto !== d.hitokoto; });
    }
    p.push(d);
    writePool(p);
  }
  // 轮转取一条：用过的挪到队尾，连着刷新不会老看到同一句
  function shiftPool() {
    var p = readPool();
    if (!p.length) return null;
    var d = p.shift();
    p.push(d);
    writePool(p);
    return d;
  }
  function lastFetch() {
    try { return +(localStorage.getItem(LAST_KEY) || 0); } catch (e) { return 0; }
  }
  function markFetch() {
    try { localStorage.setItem(LAST_KEY, String(Date.now())); } catch (e) {}
  }

  /* ---- 渲染 ---- */
  function setState(isRetry, txt) {
    box.classList.toggle('retry', !!isRetry);
    textEl.textContent = txt;
  }
  function render(d) {
    var who = d.from_who, src = d.from;
    var tail = '';
    if (who && src) tail = '—— ' + who + '《' + src + '》';
    else if (who) tail = '—— ' + who;
    else if (src) tail = '—— 《' + src + '》';

    textEl.textContent = d.hitokoto;
    fromEl.textContent = tail;
    textEl.href = d.uuid ? 'https://hitokoto.cn/?uuid=' + encodeURIComponent(d.uuid) : 'https://hitokoto.cn/';
    textEl.title = '来自一言 Hitokoto，点开看这句的出处';
    box.classList.remove('retry');
  }
  function fail() {
    fromEl.textContent = '';
    textEl.href = 'https://hitokoto.cn/';
    setState(true, '暂时没取到中文句段 · 点此重试');
  }
  function showFromPool() {
    var d = shiftPool();
    if (!d) return false;
    render(d);
    return true;
  }

  /* ---- 取一句：主线路不通就切国际线路 ---- */
  function fetchOne(line) {
    var ctl = typeof AbortController !== 'undefined' ? new AbortController() : null;
    var timer = setTimeout(function () { if (ctl) ctl.abort(); }, TIMEOUT);
    var opt = { headers: { 'Accept': 'application/json' }, cache: 'no-store' };
    if (ctl) opt.signal = ctl.signal;
    return fetch(ENDPOINTS[line], opt).then(function (r) {
      clearTimeout(timer);
      if (!r.ok) throw new Error('HTTP ' + r.status);
      return r.json();
    }).then(function (d) {
      return { ok: true, line: line, d: pick(d) };   // d 为 null = 句子不合格，但线路是通的
    }).catch(function (e) {
      clearTimeout(timer);
      if (line + 1 < ENDPOINTS.length) return fetchOne(line + 1);   // 换线路
      return { ok: false, line: line };              // 两条都不通
    });
  }

  /* ---- 串行取若干次，拿到合格句就停 ---- */
  function harvest(tries, onDone) {
    var got = 0;
    var startLine = 0;
    function step(n) {
      if (n >= tries) { onDone(got); return; }
      fetchOne(startLine).then(function (res) {
        if (!res.ok) { onDone(got); return; }        // 两条线路都挂了，立刻收手，别空转刷接口
        startLine = res.line;                        // 锁定能通的线路，后续不再白打另一条
        if (res.d) {
          pushPool(res.d);
          got++;
          onDone(got);                               // 拿到一条就够显示，立刻收手（省 QPS）
          return;
        }
        setTimeout(function () { step(n + 1); }, TRY_GAP);
      });
    }
    step(0);
  }

  function start() {
    fromEl.textContent = '';
    textEl.href = 'https://hitokoto.cn/';
    setState(false, '正在取一句中文…');

    var pool = readPool();
    if (pool.length) {
      // 池里有货：先显示，60 秒内不重复打接口；到点了静默补一两条
      showFromPool();
      if (Date.now() - lastFetch() > FETCH_GAP) {
        markFetch();
        harvest(REFILL_TRIES, function () {});
      }
      return;
    }

    // 池空：连取最多 MAX_TRIES 次，拿到一条合格中文句段就显示
    markFetch();
    harvest(MAX_TRIES, function (got) {
      if (got > 0) showFromPool();
      else fail();
    });
  }

  try { localStorage.removeItem(OLD_CACHE_KEY); } catch (e) {}
  start();

  // 失败态点一下重试：只清「上次补池时间」，池里的好句子留着
  box.addEventListener('click', function (e) {
    if (!box.classList.contains('retry')) return;
    e.preventDefault();
    try { localStorage.removeItem(LAST_KEY); } catch (err) {}
    start();
  });
})();
