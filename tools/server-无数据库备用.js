'use strict';
/**
 * 勇者奶蛙传 · 轻量后端
 * 零 npm 依赖，只用 Node 内置模块。
 * 启动：node server.js        （默认 0.0.0.0:3000）
 * 自定义：PORT=8080 HOST=127.0.0.1 node server.js
 *
 * 同时负责：静态托管游戏文件 + /api 下的账号、云存档、排行榜接口。
 * 数据落在本目录 data/db.json，原子写入，重启不丢。
 */
const http = require('http');
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const os = require('os');

const ROOT = __dirname;
const DATA_DIR = path.join(ROOT, 'data');
const DB_FILE = path.join(DATA_DIR, 'db.json');
const PORT = parseInt(process.env.PORT || '3000', 10);
const HOST = process.env.HOST || '0.0.0.0';
const MAX_BODY = 2 * 1024 * 1024; // 2MB，足够装下存档快照

if (!fs.existsSync(DATA_DIR)) fs.mkdirSync(DATA_DIR, { recursive: true });

/* ---------------- 数据层 ---------------- */
let db;
function loadDB() {
  try {
    db = JSON.parse(fs.readFileSync(DB_FILE, 'utf8'));
  } catch (e) {
    db = {};
  }
  db.users = db.users || {};
  db.tokens = db.tokens || {};
  db.saves = db.saves || {};
  db.scores = db.scores || {};
  db.seq = db.seq || 1;
}
function saveDB() {
  const tmp = DB_FILE + '.tmp';
  fs.writeFileSync(tmp, JSON.stringify(db), 'utf8');
  fs.renameSync(tmp, DB_FILE);
}
loadDB();

function findUser(name) {
  const lower = String(name).toLowerCase();
  return Object.values(db.users).find(u => u.lower === lower) || null;
}
function hashPassword(pw, salt) {
  return crypto.scryptSync(pw, salt, 32).toString('hex');
}
function verifyPassword(pw, user) {
  const a = Buffer.from(hashPassword(pw, user.salt), 'hex');
  const b = Buffer.from(user.hash, 'hex');
  return a.length === b.length && crypto.timingSafeEqual(a, b);
}
function publicUser(u) {
  return { id: u.id, username: u.username, createdAt: u.createdAt };
}
function issueToken(userId) {
  const t = crypto.randomBytes(24).toString('hex');
  db.tokens[t] = { userId, createdAt: Date.now() };
  saveDB();
  return t;
}
function authUser(req) {
  const h = req.headers.authorization || '';
  const t = h.replace(/^Bearer\s+/i, '').trim();
  const rec = t && db.tokens[t];
  return rec ? db.users[rec.userId] || null : null;
}

/* ---------------- HTTP 工具 ---------------- */
const CORS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'Content-Type, Authorization',
  'Access-Control-Allow-Methods': 'GET, POST, PUT, OPTIONS',
  'Access-Control-Max-Age': '86400'
};
function sendJSON(res, code, obj) {
  const body = JSON.stringify(obj);
  res.writeHead(code, Object.assign({
    'Content-Type': 'application/json; charset=utf-8',
    'Content-Length': Buffer.byteLength(body),
    'Cache-Control': 'no-store'
  }, CORS));
  res.end(body);
}
function sendText(res, code, text) {
  res.writeHead(code, Object.assign({ 'Content-Type': 'text/plain; charset=utf-8' }, CORS));
  res.end(text);
}
function fail(msg, status) {
  const e = new Error(msg);
  e.status = status || 400;
  throw e;
}
function readBody(req) {
  return new Promise((resolve, reject) => {
    const chunks = [];
    let size = 0;
    req.on('data', c => {
      size += c.length;
      if (size > MAX_BODY) {
        reject(new Error('请求体过大（上限 2MB）'));
        req.destroy();
      } else chunks.push(c);
    });
    req.on('end', () => {
      const s = Buffer.concat(chunks).toString('utf8');
      if (!s) return resolve({});
      try { resolve(JSON.parse(s)); } catch (e) { reject(new Error('JSON 格式错误')); }
    });
    req.on('error', reject);
  });
}
function str(v, max) { return String(v == null ? '' : v).slice(0, max || 200); }
function int(v, max) {
  const n = Number(v);
  return Number.isFinite(n) && n >= 0 ? Math.min(Math.floor(n), max || 1e9) : 0;
}

/* ---------------- API ---------------- */
async function handleApi(req, res, pathname, url) {
  const method = req.method.toUpperCase();
  let user = authUser(req);

  if (pathname === '/api/register' && method === 'POST') {
    const b = await readBody(req);
    const name = str(b.username, 20).trim();
    const pw = String(b.password == null ? '' : b.password);
    if (!/^[\w\u4e00-\u9fa5-]{2,20}$/.test(name)) fail('用户名需 2-20 位，支持中英文、数字、_ 和 -');
    if (pw.length < 6 || pw.length > 64) fail('密码需 6-64 位');
    if (findUser(name)) fail('这个用户名已被注册');
    const salt = crypto.randomBytes(16).toString('hex');
    const u = {
      id: String(db.seq++), username: name, lower: name.toLowerCase(),
      salt, hash: hashPassword(pw, salt), createdAt: Date.now()
    };
    db.users[u.id] = u;
    const token = issueToken(u.id);
    return sendJSON(res, 200, { token, user: publicUser(u) });
  }

  if (pathname === '/api/login' && method === 'POST') {
    const b = await readBody(req);
    const u = findUser(str(b.username, 20).trim());
    if (!u || !verifyPassword(String(b.password == null ? '' : b.password), u)) fail('用户名或密码不对', 401);
    return sendJSON(res, 200, { token: issueToken(u.id), user: publicUser(u) });
  }

  if (pathname === '/api/logout' && method === 'POST') {
    const h = req.headers.authorization || '';
    const t = h.replace(/^Bearer\s+/i, '').trim();
    if (t && db.tokens[t]) { delete db.tokens[t]; saveDB(); }
    return sendJSON(res, 200, { ok: true });
  }

  // 排行榜公开可读（未登录也能看榜，只有上报成绩需要登录）
  if (pathname === '/api/leaderboard' && method === 'GET') {
    const limit = Math.min(Math.max(parseInt(url.searchParams.get('limit') || '20', 10) || 20, 1), 100);
    const list = Object.values(db.scores)
      .sort((a, b) => a.seconds - b.seconds || b.kills - a.kills || a.updatedAt - b.updatedAt)
      .slice(0, limit)
      .map((r, i) => ({ rank: i + 1, ...r }));
    return sendJSON(res, 200, { list, total: Object.keys(db.scores).length });
  }

  // 以下接口都需要登录；未知路径先给 404，避免被误判成「未登录」
  const KNOWN = ['/api/me', '/api/save', '/api/score'];
  if (KNOWN.indexOf(pathname) === -1) return sendJSON(res, 404, { error: '接口不存在' });
  if (!user) return sendJSON(res, 401, { error: '请先登录' });

  if (pathname === '/api/me' && method === 'GET') {
    return sendJSON(res, 200, { user: publicUser(user) });
  }

  if (pathname === '/api/save' && method === 'GET') {
    const s = db.saves[user.id] || null;
    return sendJSON(res, 200, { snapshot: s ? s.snapshot : null, updatedAt: s ? s.updatedAt : 0 });
  }

  if (pathname === '/api/save' && method === 'PUT') {
    const b = await readBody(req);
    if (!b.snapshot || typeof b.snapshot !== 'object' || Array.isArray(b.snapshot)) fail('存档格式不对');
    if (Buffer.byteLength(JSON.stringify(b.snapshot)) > 1.5 * 1024 * 1024) fail('存档快照过大');
    const clean = {};
    for (const [k, v] of Object.entries(b.snapshot)) {
      if (typeof k === 'string' && k.length <= 200 && typeof v === 'string' && !k.startsWith('__cloud_')) {
        clean[k] = v;
      }
    }
    const updatedAt = Date.now();
    db.saves[user.id] = { snapshot: clean, updatedAt };
    saveDB();
    return sendJSON(res, 200, { ok: true, updatedAt, keys: Object.keys(clean).length });
  }

  if (pathname === '/api/score' && method === 'POST') {
    const b = await readBody(req);
    const seconds = Number(b.seconds);
    if (!Number.isFinite(seconds) || seconds < 0 || seconds > 86400) fail('成绩无效');
    const row = {
      username: user.username,
      seconds,
      timeText: str(b.timeText, 16),
      kills: int(b.kills, 100000),
      combo: int(b.combo, 100000),
      title: str(b.title, 40),
      updatedAt: Date.now()
    };
    const old = db.scores[user.id];
    if (!old || seconds < old.seconds) {
      db.scores[user.id] = row;
      saveDB();
    }
    return sendJSON(res, 200, { ok: true, best: db.scores[user.id] });
  }

  return sendJSON(res, 404, { error: '接口不存在' });
}

/* ---------------- 静态托管 ---------------- */
const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.webp': 'image/webp',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.gif': 'image/gif',
  '.ico': 'image/x-icon',
  '.mp3': 'audio/mpeg',
  '.ogg': 'audio/ogg',
  '.wav': 'audio/wav',
  '.mp4': 'video/mp4',
  '.webm': 'video/webm',
  '.woff2': 'font/woff2',
  '.md': 'text/markdown; charset=utf-8',
  '.txt': 'text/plain; charset=utf-8'
};
function serveStatic(req, res, pathname) {
  let rel;
  try { rel = decodeURIComponent(pathname); } catch (e) { return sendText(res, 400, 'Bad Request'); }
  // 数据库目录绝不外露
  if (rel === '/data' || rel.startsWith('/data/') || rel.startsWith('/server.js') || rel.startsWith('/cloud/server')) {
    return sendText(res, 403, 'Forbidden');
  }
  if (rel === '/' || rel === '') rel = '/index.html';
  let full = path.normalize(path.join(ROOT, rel));
  if (!full.startsWith(ROOT)) return sendText(res, 403, 'Forbidden');
  let stat;
  try { stat = fs.statSync(full); } catch (e) { return sendText(res, 404, '404 Not Found'); }
  if (stat.isDirectory()) {
    full = path.join(full, 'index.html');
    try { stat = fs.statSync(full); } catch (e) { return sendText(res, 404, '404 Not Found'); }
  }
  const type = MIME[path.extname(full).toLowerCase()] || 'application/octet-stream';
  const base = {
    'Content-Type': type,
    'Cache-Control': 'no-cache',
    'Accept-Ranges': 'bytes'
  };
  // 支持音频 / 大图的 Range 请求
  const range = req.headers.range;
  const m = range && /^bytes=(\d*)-(\d*)$/.exec(range.trim());
  if (m) {
    const start = m[1] ? parseInt(m[1], 10) : 0;
    const end = m[2] ? Math.min(parseInt(m[2], 10), stat.size - 1) : stat.size - 1;
    if (start > end || start >= stat.size) {
      res.writeHead(416, Object.assign({ 'Content-Range': `bytes */${stat.size}` }, base));
      return res.end();
    }
    res.writeHead(206, Object.assign({
      'Content-Range': `bytes ${start}-${end}/${stat.size}`,
      'Content-Length': end - start + 1
    }, base));
    return fs.createReadStream(full, { start, end }).pipe(res);
  }
  res.writeHead(200, Object.assign({ 'Content-Length': stat.size }, base));
  if (req.method === 'HEAD') return res.end();
  fs.createReadStream(full).pipe(res);
}

/* ---------------- 启动 ---------------- */
const server = http.createServer((req, res) => {
  let url;
  try { url = new URL(req.url, 'http://localhost'); }
  catch (e) { return sendText(res, 400, 'Bad Request'); }
  if (req.method === 'OPTIONS') {
    res.writeHead(204, CORS);
    return res.end();
  }
  const run = async () => {
    if (url.pathname.startsWith('/api/')) await handleApi(req, res, url.pathname, url);
    else serveStatic(req, res, url.pathname);
  };
  run().catch(e => {
    if (!res.headersSent) sendJSON(res, e.status || 400, { error: e.message || '服务器开小差了' });
    else res.end();
  });
});

server.listen(PORT, HOST, () => {
  const ips = [];
  Object.values(os.networkInterfaces()).forEach(list => (list || []).forEach(x => {
    if (x.family === 'IPv4' && !x.internal) ips.push(x.address);
  }));
  console.log('==============================================');
  console.log('  勇者奶蛙传 · 后端已启动');
  console.log('  本机访问   http://127.0.0.1:' + PORT);
  ips.forEach(ip => console.log('  局域网访问 http://' + ip + ':' + PORT));
  console.log('  数据文件   ' + DB_FILE);
  console.log('  停止服务   Ctrl + C');
  console.log('==============================================');
});
