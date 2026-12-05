/* 兜底文件：仅当 8080 上跑旧静态服务、或用文件管理器直接预览时被用到。
 * 正常由 server.py 在 GET /config.js 时动态生成并优先返回（改配置即时生效）。
 * 用相对路径，file:// 下也能指向 index.html 同目录的 config/。
 * 注意：本文件【不复制】违禁词表词条 —— 词表的唯一入口始终只有
 * config/banned-words.json，读不到时给空数组即可，app.js 已做防崩处理。 */
(function () {
  var words = [], ann = '';
  try {
    var x = new XMLHttpRequest();
    x.open('GET', 'config/banned-words.json', false);
    x.send(null);
    if (x.status === 200 || x.status === 0) words = JSON.parse(x.responseText);
  } catch (e) {}
  try {
    var y = new XMLHttpRequest();
    y.open('GET', 'config/announcement.md', false);
    y.send(null);
    if (y.status === 200 || y.status === 0) ann = y.responseText.trim();
  } catch (e) {}
  if (!Array.isArray(words)) words = [];
  window.__CONFIG__ = { bannedWords: words, announcement: ann };
})();
