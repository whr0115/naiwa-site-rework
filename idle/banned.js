/* ============================================================
 * F1 违禁词：命中到「字」+ 全局高亮
 * 复用 app.js 里原有的 hit / scrub / BAN_WORDS（判定结果一个字没改）。
 * 词表本体在 config/banned-words.json，由 /config.js 注入。
 * 只产出结构化结果供高亮使用，不新增任何弹窗 / 提示条 / 命中词展示 UI。
 * ============================================================ */
(function () {
  var B = window.__BANNED__;
  if (!B) return;
  var WORDS = B.BAN_WORDS;                       // 现有词表，不改动
  var HIT = B.hit;                              // 复用现有「是否命中」判定
  var SKIP = { SCRIPT: 1, STYLE: 1, TEXTAREA: 1, OPTION: 1, TITLE: 1, NOSCRIPT: 1 };
  var BLOCK = { DIV: 1, P: 1, LI: 1, H1: 1, H2: 1, H3: 1, BUTTON: 1, TD: 1, TH: 1, SECTION: 1 };
  var seen = new WeakSet();                     // 扫过且无命中的文本节点，避免重复遍历

  /* 收集 root 下所有「可见文本」的 Text 节点；跳过会破坏交互/表单的容器 */
  function textNodes(root) {
    var out = [];
    var tw = document.createTreeWalker(root, NodeFilter.SHOW_TEXT, {
      acceptNode: function (n) {
        if (!n.nodeValue || !n.nodeValue.trim()) return NodeFilter.FILTER_REJECT;
        var p = n.parentElement;
        if (!p) return NodeFilter.FILTER_REJECT;
        if (SKIP[p.tagName]) return NodeFilter.FILTER_REJECT;
        if (p.closest && p.closest('mark.banned-hit')) return NodeFilter.FILTER_REJECT; // 不嵌套
        return NodeFilter.FILTER_ACCEPT;
      }
    });
    while (tw.nextNode()) out.push(tw.currentNode);
    return out;
  }

  /* 找某个祖先，作为「哪一段文本」的定位标识 */
  function paragraphOf(n) {
    var el = n.parentElement, hop = 0;
    while (el && hop < 6) {
      if (BLOCK[el.tagName]) break;
      el = el.parentElement; hop++;
    }
    el = el || n.parentElement;
    return { tag: el ? el.tagName : '?',
             excerpt: el ? (el.textContent || '').trim().slice(0, 40) : '' };
  }

  /* 把一个 Text 节点按命中位置切成 文本/mark/文本 三段式，元素节点与事件绑定不动 */
  function wrap(node, spans) {
    var parent = node.parentNode, text = node.nodeValue, frag = document.createDocumentFragment(), cur = 0;
    spans.forEach(function (sp) {
      if (sp.s > cur) frag.appendChild(document.createTextNode(text.slice(cur, sp.s)));
      var mk = document.createElement('mark');
      mk.className = 'banned-hit';
      mk.textContent = text.slice(sp.s, sp.e);
      frag.appendChild(mk);
      cur = sp.e;
    });
    if (cur < text.length) frag.appendChild(document.createTextNode(text.slice(cur)));
    parent.replaceChild(frag, node);            // 只换 Text 节点，父元素上的 onclick 原样保留
  }

  /**
   * 结构化命中结果（保留在代码里供高亮使用，不展示 UI）：
   * { total, groups:[{ word, count, locations:[{ node, text, index, paragraph }] }] }
   * 「共命中几处」= total；「命中哪个字/词」= groups[].word；
   * 「位于哪些文本节点 / 哪几段文本」= locations[].node / .paragraph / .index
   */
  function scanHits(root) {
    root = root || document.body;
    var groups = WORDS.map(function (w) { return { word: w, count: 0, locations: [] }; });
    var result = { total: 0, groups: groups, scannedNodes: 0, at: Date.now() };
    var nodes = textNodes(root);
    result.scannedNodes = nodes.length;

    nodes.forEach(function (n) {
      if (seen.has(n) || !n.isConnected) return;
      var text = n.nodeValue;
      // 用现有 hit 先确认「是否命中」；逐词定位出「命中到哪个字/词、在哪几处」
      if (!HIT(text)) { seen.add(n); return; }
      var spans = [];
      WORDS.forEach(function (w, wi) {
        var i = 0;
        while ((i = text.indexOf(w, i)) !== -1) {
          spans.push({ s: i, e: i + w.length, wi: wi, w: w });
          i += w.length;                        // 同一词不重叠匹配
        }
      });
      if (!spans.length) { seen.add(n); return; }
      spans.sort(function (a, b) { return a.s - b.s || a.e - b.e; });
      // 词表若存在包含关系，保留先出现者，避免 mark 相互嵌套
      var merged = [];
      spans.forEach(function (sp) {
        var last = merged[merged.length - 1];
        if (last && sp.s < last.e) return;
        merged.push(sp);
      });
      var para = paragraphOf(n);
      merged.forEach(function (sp) {
        result.total++;
        groups[sp.wi].count++;
        groups[sp.wi].locations.push({
          node: n,                             // 命中的那个文本节点（包裹前）
          text: text.slice(sp.s, sp.e),
          index: sp.s,
          paragraph: para
        });
      });
      wrap(n, merged);
      seen.add(n);
    });
    window.__bannedLastScan = result;
    return result;
  }

  // ---------- 动态插入文本同样生效 ----------
  var pending = [], queued = false;
  function schedule(nodes) {
    nodes.forEach(function (n) { if (pending.indexOf(n) < 0) pending.push(n); });
    if (queued) return;
    queued = true;
    setTimeout(function () {
      queued = false;
      var list = pending; pending = [];
      list.forEach(function (n) {
        if (!n || !n.isConnected) return;
        if (n.nodeType === 3) {
          seen.delete(n);                      // characterData 变了，重新判定
          var p = n.parentElement;
          if (p && !(p.closest && p.closest('mark.banned-hit'))) scanHits(p.parentNode || p);
        } else if (n.nodeType === 1) {
          if (n.closest && n.closest('mark.banned-hit')) return;
          scanHits(n);
        }
      });
    }, 0);
  }

  var mo = new MutationObserver(function (muts) {
    var ns = [];
    muts.forEach(function (m) {
      if (m.type === 'characterData') ns.push(m.target);
      else for (var i = 0; i < m.addedNodes.length; i++) ns.push(m.addedNodes[i]);
    });
    if (ns.length) schedule(ns);
  });
  mo.observe(document.body, { childList: true, characterData: true, subtree: true });

  window.__bannedScan = scanHits;               // 调试/自检入口，非 UI
  scanHits(document.body);
})();
