/* 启动编排：app.js 末尾的 route() 挪到这里，保证 F2 的后端总数先到再渲染首页。
   后端万一没起来，reportVisit 的回调照样执行，页面不会白屏（沿用本地兜底口径）。 */
(function () {
  Features.prepare();                       // 事件委托
  Features.visit(function () {              // F2 上报 + 取回累计总数
    Features.start();                       // F3 心跳/在线轮询 + F5 公告
    route();                                // 渲染首页/工具页（app.js 原有逻辑）
    if (window.__bannedScan) window.__bannedScan(document.body);   // F1 兜底全量扫一次
    Features.refreshOnline();               // 立刻把在线数填进新渲染的 badge
  });
})();
