'use strict';
/**
 * 勇者奶蛙传 · MySQL 版后端
 *
 * 启动：node server.js
 * 依赖：mysql2（已随包附带 node_modules，宝塔上不用 npm install）
 * 配置：同目录 config.json，或用环境变量 DB_HOST / DB_PORT / DB_USER / DB_PASS / DB_NAME
 *
 * 同时负责：静态托管游戏文件 + /api 下的账号、云存档、排行榜接口。
 * 首次启动自动建 4 张表（前缀 naiwa_），不用手动导 SQL。
 * 前端 cloud/cloud.js 完全不用改：接口路径与返回格式沿用旧版。
 */
const http = require('http');
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const os = require('os');
const zlib = require('zlib');
const mysql = require('mysql2/promise');

const ROOT = __dirname;
const PORT = parseInt(process.env.PORT || '3000', 10);
const HOST = process.env.HOST || '0.0.0.0';
const MAX_BODY = 2 * 1024 * 1024; // 2MB，足够装下存档快照

/* ---------------- 配置 ---------------- */
function loadConfig() {
  const f = path.join(ROOT, 'config.json');
  if (fs.existsSync(f)) {
    try { return JSON.parse(fs.readFileSync(f, 'utf8')); }
    catch (e) { throw new Error('config.json 不是合法 JSON：' + e.message); }
  }
  return {};
}
const cfg = loadConfig();
const m = cfg.mysql || {};
const DBCFG = {
  host: process.env.DB_HOST || m.host || '127.0.0.1',
  port: parseInt(process.env.DB_PORT || m.port || 3306, 10),
  user: process.env.DB_USER || m.user || '',
  password: process.env.DB_PASS || m.password || '',
  database: process.env.DB_NAME || m.database || '',
  charset: 'utf8mb4',
  waitForConnections: true,
  // 2核2G：默认 10 条连接太奢侈（MySQL 每条连接都吃内存），限到 3 条并让空闲连接回收
  connectionLimit: 3,
  maxIdle: 2,
  idleTimeout: 60000,
  enableKeepAlive: true,
  keepAliveInitialDelay: 10000,
  queueLimit: 32
};
if (!DBCFG.user || !DBCFG.database) {
  console.error('✗ 还没配置数据库。请编辑同目录 config.json，填好宝塔给你的数据库用户名 / 密码 / 库名。');
  process.exit(1);
}

// 数据层：默认走 MySQL；设了环境变量 NAIWA_MOCK=1 时由测试脚本注入内存实现。
let DL = null;
let pool = null;

// 只读管理页的可选查看口令：没配就是开放（符合小范围自用口径），配了才校验。
// 不要求改 config.json，也不写进数据库；可用环境变量 ADMIN_KEY，或 config.json 里的 admin.key。
const ADMIN_KEY = String(
  process.env.ADMIN_KEY || (cfg.admin && cfg.admin.key) || ''
).trim();

/* ---------------- 人员名单（真实姓名，仅 admin 人员表显示） ---------------- */
// 本仓库是公开存档版，不内置任何真实姓名。名单完全来自站点根目录的
// 人名名单.txt（一行一个，# 开头是注释）。文件里默认只有一行占位文字，
// 请自行换成你自己的名单；读不到文件时为空数组，功能不塌但注册时无名字可选。
// 注意：名单只服务 5 班；6 班在注册页自己填写姓名，完全不查这个文件。
let NAME_LIST = [];
try {
  const rosterFile = path.join(ROOT, '人名名单.txt');
  if (fs.existsSync(rosterFile)) {
    const parsed = fs.readFileSync(rosterFile, 'utf8').split(/\r?\n/)
      .map(x => x.trim()).filter(x => x && !x.startsWith('#'));
    if (parsed.length) NAME_LIST = parsed;
  }
} catch (e) {}

/* ---------------- 找回密码验证码 ----------------
 * 全站一个 6 位数字码，按整点每小时自动更换，自动写到站点根目录的
 * 「找回密码验证码.txt」，管理员直接在服务器或后台人员页就能看到。
 * 该文件已加入静态黑名单，HTTP 访问一律 403，不会被浏览器下载走。
 */
const RESET_CODE_FILE = path.join(ROOT, '找回密码验证码.txt');
const RESET_CODE_HOUR = 60 * 60 * 1000;
let RESET = { code: '', since: 0, until: 0 };
const RESET_TRY = new Map();          // ip -> { n, until }，简单防爆破

/* ---------------- 在线人数 ----------------
 * 纯内存、不落库、不需要登录：浏览器每 30 秒发一次心跳，
 * 90 秒内有心跳的浏览器 id 算「在线」。按浏览器去重，同一 WiFi 下
 * 多人各算一个，同一个浏览器开多个标签页只算一个。
 * 只存随机 id，不存昵称 / IP / 真名，刷新页面数字不变。
 */
const ONLINE_TTL = 90 * 1000;
const ONLINE = new Map();             // browserId -> lastSeen(ms)
const ONLINE_MAX = 5000;             // 防异常灌满内存

function fmtClock(ms) {
  const d = new Date(ms), p = n => (n < 10 ? '0' : '') + n;
  return d.getFullYear() + '-' + p(d.getMonth() + 1) + '-' + p(d.getDate()) + ' ' +
    p(d.getHours()) + ':' + p(d.getMinutes()) + ':' + p(d.getSeconds());
}
function writeResetFile() {
  const text = [
    '找回密码验证码（全站通用 · 每小时自动更换）',
    '',
    '当前验证码：' + RESET.code,
    '生效时间：' + fmtClock(RESET.since),
    '失效时间：' + fmtClock(RESET.until),
    '',
    '用法：登录页点「忘记密码」→ 填昵称 + 上面这个验证码 + 新密码 → 确认。',
    '本文件由 server.js 自动重写，手动改内容无效；同一小时内重启服务会沿用同一个码。',
    '注意：知道验证码即可修改对应昵称的密码，别把内容发给无关人员。',
    '',
    'CODE=' + RESET.code,
    'SINCE=' + RESET.since,
    'UNTIL=' + RESET.until,
    ''
  ].join('\n');
  try { fs.writeFileSync(RESET_CODE_FILE, text, 'utf8'); }
  catch (e) { console.error('  [找回验证码] 写文件失败：' + e.message); }
}
function rotateReset(force) {
  const now = Date.now();
  const since = Math.floor(now / RESET_CODE_HOUR) * RESET_CODE_HOUR;
  if (!force) {
    try {
      const old = fs.readFileSync(RESET_CODE_FILE, 'utf8');
      const c = /^CODE=(\d{6})$/m.exec(old);
      const s = /^SINCE=(\d+)$/m.exec(old);
      const u = /^UNTIL=(\d+)$/m.exec(old);
      if (c && s && u && Number(u[1]) > now && Number(u[1]) - Number(s[1]) === RESET_CODE_HOUR) {
        RESET = { code: c[1], since: Number(s[1]), until: Number(u[1]) };
        return;
      }
    } catch (e) {}
  }
  RESET = {
    code: String(crypto.randomInt(0, 1000000)).padStart(6, '0'),
    since, until: since + RESET_CODE_HOUR
  };
  writeResetFile();
  console.log('  [找回验证码] 本小时验证码已生成，文件：' + RESET_CODE_FILE);
}
rotateReset(false);
setInterval(function () { if (Date.now() >= RESET.until) rotateReset(true); }, 30 * 1000).unref();

/* ---------------- 自动建表 ---------------- */
const DDL = [
  `CREATE TABLE IF NOT EXISTS naiwa_users (
     id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
     username VARCHAR(64) NOT NULL,
     lower_name VARCHAR(64) NOT NULL,
     salt VARCHAR(64) NOT NULL,
     password_hash VARCHAR(128) NOT NULL,
     real_name VARCHAR(64) NOT NULL DEFAULT '',
     class_name VARCHAR(8) NOT NULL DEFAULT '',
     created_at BIGINT NOT NULL,
     PRIMARY KEY (id),
     UNIQUE KEY uk_lower_name (lower_name)
   ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci`,
  `CREATE TABLE IF NOT EXISTS naiwa_tokens (
     token VARCHAR(64) NOT NULL,
     user_id BIGINT UNSIGNED NOT NULL,
     created_at BIGINT NOT NULL,
     ip VARCHAR(64) NOT NULL DEFAULT '',
     PRIMARY KEY (token),
     KEY idx_user (user_id)
   ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4`,
  // 换浏览器时给登录页预填昵称用：只按 IP 记「上次登录的昵称」，不记真名、不记 token
  `CREATE TABLE IF NOT EXISTS naiwa_login_hint (
     ip VARCHAR(64) NOT NULL,
     username VARCHAR(64) NOT NULL,
     updated_at BIGINT NOT NULL,
     PRIMARY KEY (ip)
   ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4`,
  `CREATE TABLE IF NOT EXISTS naiwa_saves (
     user_id BIGINT UNSIGNED NOT NULL,
     snapshot LONGTEXT NOT NULL,
     updated_at BIGINT NOT NULL,
     PRIMARY KEY (user_id)
   ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci`,
  `CREATE TABLE IF NOT EXISTS naiwa_scores (
     user_id BIGINT UNSIGNED NOT NULL,
     username VARCHAR(64) NOT NULL,
     seconds DOUBLE NOT NULL,
     time_text VARCHAR(32) NOT NULL DEFAULT '',
     kills INT NOT NULL DEFAULT 0,
     combo INT NOT NULL DEFAULT 0,
     title VARCHAR(80) NOT NULL DEFAULT '',
     revives INT NOT NULL DEFAULT 0,
     updated_at BIGINT NOT NULL,
     PRIMARY KEY (user_id),
     KEY idx_rank (seconds, kills)
   ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci`,
  `CREATE TABLE IF NOT EXISTS naiwa_snake_scores (
     user_id BIGINT UNSIGNED NOT NULL,
     username VARCHAR(64) NOT NULL,
     best_score INT NOT NULL DEFAULT 0,
     best_length INT NOT NULL DEFAULT 0,
     skin VARCHAR(128) NOT NULL DEFAULT '',
     updated_at BIGINT NOT NULL,
     PRIMARY KEY (user_id),
     KEY idx_snake_score (best_score)
   ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci`,
  // 陈富国行动：每人一条累计学习数据。只存昵称(username)，绝不存真实姓名。
  `CREATE TABLE IF NOT EXISTS naiwa_fuguo_scores (
     user_id BIGINT UNSIGNED NOT NULL,
     username VARCHAR(64) NOT NULL,
     xp INT NOT NULL DEFAULT 0,
     correct INT NOT NULL DEFAULT 0,
     wrong INT NOT NULL DEFAULT 0,
     rounds INT NOT NULL DEFAULT 0,
     coins INT NOT NULL DEFAULT 0,
     level INT NOT NULL DEFAULT 1,
     updated_at BIGINT NOT NULL,
     PRIMARY KEY (user_id),
     KEY idx_fuguo_xp (xp)
   ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci`
];

/* ---------------- 数据层：MySQL 实现 ---------------- */
function mapUser(r) {
  if (!r) return null;
  return {
    id: String(r.id),
    username: r.username,
    lower: r.lower_name,
    salt: r.salt,
    hash: r.password_hash,
    realName: r.real_name || '',
    className: r.class_name || '',
    createdAt: Number(r.created_at)
  };
}
function mapScore(r) {
  if (!r) return null;
  return {
    username: r.username,
    seconds: Number(r.seconds),
    timeText: r.time_text,
    kills: Number(r.kills),
    combo: Number(r.combo),
    revives: Number(r.revives || 0),
    title: r.title,
    updatedAt: Number(r.updated_at)
  };
}

function makeMysqlLayer() {
  const q = (sql, params) => pool.execute(sql, params || []);
  return {
    async findUser(name) {
      const [rows] = await q(
        'SELECT * FROM naiwa_users WHERE lower_name = ? LIMIT 1',
        [String(name).toLowerCase()]
      );
      return mapUser(rows[0]);
    },
    async createUser(name, salt, hash, createdAt, className) {
      const [r] = await q(
        `INSERT INTO naiwa_users
           (username, lower_name, salt, password_hash, created_at, class_name)
         VALUES (?,?,?,?,?,?)`,
        [name, name.toLowerCase(), salt, hash, createdAt, className || '']
      );
      return String(r.insertId);
    },
    // 注册时一次性写入账号 + 真实姓名：事务里先查占用再插入，避免并发抢同一个名字
    async registerWithName(name, salt, hash, createdAt, realName, className) {
      const conn = await pool.getConnection();
      try {
        await conn.beginTransaction();
        const [dupName] = await conn.execute(
          'SELECT id FROM naiwa_users WHERE real_name = ? LIMIT 1 FOR UPDATE', [realName]
        );
        if (dupName.length) {
          await conn.rollback();
          const e = new Error('这个名字已经被别人选了，换一个'); e.isNameDup = true; throw e;
        }
        const [dupUser] = await conn.execute(
          'SELECT id FROM naiwa_users WHERE lower_name = ? LIMIT 1', [name.toLowerCase()]
        );
        if (dupUser.length) {
          await conn.rollback();
          const e = new Error('这个用户名已被注册'); e.isUserDup = true; throw e;
        }
        const [ins] = await conn.execute(
          `INSERT INTO naiwa_users
             (username, lower_name, salt, password_hash, real_name, class_name, created_at)
           VALUES (?,?,?,?,?,?,?)`,
          [name, name.toLowerCase(), salt, hash, realName, className || '', createdAt]
        );
        await conn.commit();
        return String(ins.insertId);
      } catch (e) {
        try { await conn.rollback(); } catch (_) {}
        throw e;
      } finally {
        conn.release();
      }
    },
    async removeUser(id) {
      await q('DELETE FROM naiwa_users WHERE id = ?', [id]);
    },
    async issueToken(userId, token, createdAt, ip) {
      await q(
        'INSERT INTO naiwa_tokens (token, user_id, created_at, ip) VALUES (?,?,?,?)',
        [token, userId, createdAt, ip || '']
      );
    },
    async authUser(token) {
      if (!token) return null;
      const [rows] = await q(
        `SELECT u.*, t.ip AS token_ip FROM naiwa_tokens t
         JOIN naiwa_users u ON u.id = t.user_id
         WHERE t.token = ? LIMIT 1`,
        [token]
      );
      const u = mapUser(rows[0]);
      if (u) u.tokenIp = rows[0].token_ip || '';
      return u;
    },
    // 老库里已签发的 token 没有 IP：第一次从某台设备用就认领下来，
    // 之后这台设备刷新免登录，换 IP 则会话失效、必须重新输密码。
    async claimTokenIp(token, ip) {
      await q("UPDATE naiwa_tokens SET ip = ? WHERE token = ? AND (ip = '' OR ip IS NULL)", [ip || '', token]);
    },
    async saveLoginHint(ip, username) {
      if (!ip) return;
      await q(
        `INSERT INTO naiwa_login_hint (ip, username, updated_at) VALUES (?,?,?)
         ON DUPLICATE KEY UPDATE username = VALUES(username), updated_at = VALUES(updated_at)`,
        [ip, username, Date.now()]
      );
    },
    async lastNick(ip) {
      if (!ip) return '';
      const [rows] = await q('SELECT username FROM naiwa_login_hint WHERE ip = ? LIMIT 1', [ip]);
      return rows[0] ? rows[0].username : '';
    },
    async dropToken(token) {
      if (token) await q('DELETE FROM naiwa_tokens WHERE token = ?', [token]);
    },
    async getSave(userId) {
      const [rows] = await q(
        'SELECT snapshot, updated_at FROM naiwa_saves WHERE user_id = ?',
        [userId]
      );
      if (!rows[0]) return null;
      let snap = null;
      try { snap = JSON.parse(rows[0].snapshot); } catch (e) { snap = null; }
      return { snapshot: snap, updatedAt: Number(rows[0].updated_at) };
    },
    async putSave(userId, clean, updatedAt) {
      const json = JSON.stringify(clean);
      await q(
        `INSERT INTO naiwa_saves (user_id, snapshot, updated_at) VALUES (?,?,?)
         ON DUPLICATE KEY UPDATE snapshot = ?, updated_at = ?`,
        [userId, json, updatedAt, json, updatedAt]
      );
    },
    async getScore(userId) {
      const [rows] = await q('SELECT * FROM naiwa_scores WHERE user_id = ?', [userId]);
      return mapScore(rows[0]);
    },
    async putScore(userId, row) {
      await q(
        `INSERT INTO naiwa_scores
           (user_id, username, seconds, time_text, kills, combo, title, revives, updated_at)
         VALUES (?,?,?,?,?,?,?,?,?)
         ON DUPLICATE KEY UPDATE
           username = ?, seconds = ?, time_text = ?, kills = ?, combo = ?, title = ?, revives = ?, updated_at = ?`,
        [userId, row.username, row.seconds, row.timeText, row.kills, row.combo, row.title, row.revives, row.updatedAt,
         row.username, row.seconds, row.timeText, row.kills, row.combo, row.title, row.revives, row.updatedAt]
      );
    },
    async leaderboard(limit) {
      const [rows] = await q(
        `SELECT username, seconds, time_text, kills, combo, title, revives, updated_at
         FROM naiwa_scores
         ORDER BY seconds ASC, kills DESC, updated_at ASC
         LIMIT ${limit}`,
        []
      );
      const [c] = await q('SELECT COUNT(*) AS c FROM naiwa_scores', []);
      return { rows: rows.map(mapScore), total: Number(c[0]?.c || 0) };
    },
    // 只读明文导出：四条 SELECT，不写库、不改表、不迁移
    async adminDump() {
      const [users] = await q(
        'SELECT id, username, lower_name, real_name, class_name, salt, password_hash, created_at FROM naiwa_users ORDER BY id', []
      );
      const [tokens] = await q(
        `SELECT t.token, t.user_id, t.created_at, u.username
         FROM naiwa_tokens t LEFT JOIN naiwa_users u ON u.id = t.user_id
         ORDER BY t.created_at DESC`, []
      );
      const [saves] = await q(
        `SELECT s.user_id, s.snapshot, s.updated_at, u.username
         FROM naiwa_saves s LEFT JOIN naiwa_users u ON u.id = s.user_id
         ORDER BY s.updated_at DESC`, []
      );
      const [scores] = await q(
        'SELECT user_id, username, seconds, time_text, kills, combo, title, revives, updated_at FROM naiwa_scores ORDER BY seconds ASC, kills DESC, updated_at ASC', []
      );
      // 陈富国行动：第 6 张表，只取昵称，不联表、不取真实姓名
      const [fuguoScores] = await q(
        'SELECT user_id, username, xp, correct, wrong, rounds, coins, level, updated_at FROM naiwa_fuguo_scores ORDER BY correct DESC, xp DESC, updated_at ASC', []
      );
      // 贪吃蛇：第 5 张表，全字段明文（含皮肤），纯 SELECT，不改任何储存
      const [snakeScores] = await q(
        'SELECT user_id, username, best_score, best_length, skin, updated_at FROM naiwa_snake_scores ORDER BY best_score DESC, best_length DESC, updated_at ASC', []
      );
      return {
        users: users.map(function (u) {
          return {
            id: String(u.id), username: u.username, lowerName: u.lower_name,
            realName: u.real_name || '',
            className: u.class_name || '',
            createdAt: Number(u.created_at),
            salt: u.salt,
            passwordHash: u.password_hash,
            passwordNote: 'scrypt 加盐单向哈希，不可逆，无法还原明文'
          };
        }),
        tokens: tokens.map(function (t) {
          return {
            token: t.token, userId: String(t.user_id),
            username: t.username || null, createdAt: Number(t.created_at)
          };
        }),
        saves: saves.map(function (x) {
          var snap = null;
          try { snap = JSON.parse(x.snapshot); } catch (e) { snap = { _raw: x.snapshot }; }
          return {
            userId: String(x.user_id), username: x.username || null,
            updatedAt: Number(x.updated_at), snapshot: snap
          };
        }),
        scores: scores.map(function (r, i) {
          return {
            rank: i + 1, userId: String(r.user_id),
            username: r.username, seconds: Number(r.seconds),
            timeText: r.time_text, kills: Number(r.kills), combo: Number(r.combo),
            title: r.title, revives: Number(r.revives || 0),
            updatedAt: Number(r.updated_at)
          };
        }),
        fuguoScores: fuguoScores.map(function (r, i) {
          return {
            rank: i + 1, userId: String(r.user_id), username: r.username,
            xp: Number(r.xp), correct: Number(r.correct), wrong: Number(r.wrong),
            rounds: Number(r.rounds), coins: Number(r.coins), level: Number(r.level),
            updatedAt: Number(r.updated_at)
          };
        }),
        snakeScores: snakeScores.map(function (r, i) {
          return {
            rank: i + 1, userId: String(r.user_id),
            username: r.username,
            bestScore: Number(r.best_score), bestLength: Number(r.best_length),
            skin: r.skin == null ? null : String(r.skin),
            updatedAt: Number(r.updated_at)
          };
        })
      };
    },
    // ===== 后台人员管理：增用户 / 改昵称 / 改密码 / 改真名 / 找回密码 =====
    async adminCreateUser(name, salt, hash, createdAt, realName, className) {
      // 后台新增用户默认不绑真名（真名以后在人员表点「改真名」补），
      // 不写 real_name 列即可；万一填了真名，仍走注册事务保证一人一名
      if (!realName) return this.createUser(name, salt, hash, createdAt, className);
      return this.registerWithName(name, salt, hash, createdAt, realName, className);
    },
    async adminSetPassword(id, salt, hash) {
      const [r] = await q('UPDATE naiwa_users SET salt = ?, password_hash = ? WHERE id = ?', [salt, hash, id]);
      await q('DELETE FROM naiwa_tokens WHERE user_id = ?', [id]);   // 改密码 = 旧登录态全部作废
      return r.affectedRows > 0;
    },
    async adminSetUsername(id, name) {
      const [dup] = await q('SELECT id FROM naiwa_users WHERE lower_name = ? AND id <> ? LIMIT 1',
        [name.toLowerCase(), id]);
      if (dup.length) { const e = new Error('这个昵称已被别人用了'); e.isBusiness = true; throw e; }
      const [r] = await q('UPDATE naiwa_users SET username = ?, lower_name = ? WHERE id = ?',
        [name, name.toLowerCase(), id]);
      // 三张榜里的昵称是冗余存的，一起改，否则榜上还挂着旧名
      await q('UPDATE naiwa_scores SET username = ? WHERE user_id = ?', [name, id]);
      await q('UPDATE naiwa_snake_scores SET username = ? WHERE user_id = ?', [name, id]);
      await q('UPDATE naiwa_fuguo_scores SET username = ? WHERE user_id = ?', [name, id]);
      return r.affectedRows > 0;
    },
    async adminSetRealName(id, name, className) {
      const [dup] = await q('SELECT id FROM naiwa_users WHERE real_name = ? AND id <> ? LIMIT 1', [name, id]);
      if (dup.length) { const e = new Error('这个名字已经被别人选了'); e.isBusiness = true; throw e; }
      // 传了班级就一起改；不传保留原来的班级（兼容旧的后台调用）
      const [r] = className
        ? await q('UPDATE naiwa_users SET real_name = ?, class_name = ? WHERE id = ?', [name, className, id])
        : await q('UPDATE naiwa_users SET real_name = ? WHERE id = ?', [name, id]);
      return r.affectedRows > 0;
    },
    async resetPasswordByName(name, salt, hash) {
      const [rows] = await q('SELECT id FROM naiwa_users WHERE lower_name = ? LIMIT 1', [name.toLowerCase()]);
      if (!rows.length) return false;
      await q('UPDATE naiwa_users SET salt = ?, password_hash = ? WHERE id = ?', [salt, hash, rows[0].id]);
      await q('DELETE FROM naiwa_tokens WHERE user_id = ?', [rows[0].id]);
      return true;
    },

    // ===== 陈富国行动 + 真实姓名绑定 =====
    async nameRoster() {
      try {
        const [rows] = await q('SELECT real_name FROM naiwa_users WHERE real_name <> \'\'', []);
        const taken = {};
        rows.forEach(r => { if (r.real_name) taken[r.real_name] = 1; });
        return NAME_LIST.map(n => ({ name: n, taken: !!taken[n] }));
      } catch (e) { return NAME_LIST.map(n => ({ name: n, taken: false })); }
    },
    async bindRealName(userId, name, className) {
      // 6 班：自己填的名字，不查名单（只查「是否已被别人占用」）
      // 5 班 / 未传班级：仍必须从名单里选
      if (className === '6') {
        if (!validFreeName(name)) throw new Error('姓名要 2-20 个汉字，不能带符号');
      } else if (!NAME_LIST.includes(name)) throw new Error('这个名字不在名单里');
      const [mine] = await q('SELECT real_name FROM naiwa_users WHERE id = ? LIMIT 1', [userId]);
      if (mine.length && mine[0].real_name) return { realName: mine[0].real_name };
      const [dup] = await q('SELECT id FROM naiwa_users WHERE real_name = ? AND id <> ? LIMIT 1', [name, userId]);
      if (dup.length) throw new Error('这个名字已经被别人选了，换一个');
      await q(
        `UPDATE naiwa_users SET real_name = ?, class_name = ?
         WHERE id = ? AND (real_name = '' OR real_name IS NULL)`,
        [name, className || '', userId]
      );
      const [chk] = await q('SELECT real_name FROM naiwa_users WHERE id = ? LIMIT 1', [userId]);
      if (!chk.length || chk[0].real_name !== name) throw new Error('绑定没生效，请刷新重试');
      return { realName: name };
    },
    // 上报：只累加，只存昵称；不碰账号表、不写真名
    async putFuguoScore(userId, username, row) {
      await q(
        `INSERT INTO naiwa_fuguo_scores (user_id, username, xp, correct, wrong, rounds, coins, level, updated_at)
         VALUES (?,?,?,?,?,?,?,?,?)
         ON DUPLICATE KEY UPDATE
           username = ?, xp = xp + ?, correct = correct + ?, wrong = wrong + ?,
           rounds = rounds + ?, coins = coins + ?, level = GREATEST(level, ?), updated_at = ?`,
        [userId, username, row.xp, row.correct, row.wrong, row.rounds, row.coins, row.level, row.updatedAt,
         username, row.xp, row.correct, row.wrong, row.rounds, row.coins, row.level, row.updatedAt]
      );
      return { ok: true, username: username };
    },
    // 公开榜：只出昵称，绝不联表取 real_name
    async fuguoRank(limit) {
      try {
        const n = Math.max(1, Math.min(200, Number(limit) || 100));
        const [rows] = await q(
          'SELECT user_id, username, xp, correct, wrong, rounds, coins, level, updated_at FROM naiwa_fuguo_scores ORDER BY correct DESC, xp DESC, updated_at ASC LIMIT ' + n, []);
        return rows.map((r, i) => ({
          rank: i + 1, userId: String(r.user_id), username: r.username,
          xp: Number(r.xp), correct: Number(r.correct), wrong: Number(r.wrong),
          rounds: Number(r.rounds), coins: Number(r.coins), level: Number(r.level),
          updatedAt: Number(r.updated_at)
        }));
      } catch (e) { return []; }
    },

    // 给【已注册】玩家补录一条通关成绩：按用户名取真实 user_id，绝不造新账号
    // 表主键是 user_id，所以「补录」= 这个账号有一条成绩；已有就整条覆盖（不比较快慢）
    async adminAddScore(name, row) {
      const [users] = await q(
        'SELECT id, username FROM naiwa_users WHERE lower_name = ? LIMIT 1',
        [name.toLowerCase()]
      );
      const u = users[0];
      if (!u) return null;
      await q(
        `INSERT INTO naiwa_scores
           (user_id, username, seconds, time_text, kills, combo, title, revives, updated_at)
         VALUES (?,?,?,?,?,?,?,?,?)
         ON DUPLICATE KEY UPDATE
           username = ?, seconds = ?, time_text = ?, kills = ?, combo = ?, title = ?, revives = ?, updated_at = ?`,
        [u.id, u.username, row.seconds, row.timeText, row.kills, row.combo, row.title, row.revives, row.updatedAt,
         u.username, row.seconds, row.timeText, row.kills, row.combo, row.title, row.revives, row.updatedAt]
      );
      return { userId: String(u.id), username: u.username };
    },
    // 独立榜单只读接口：全量、全字段、不截断（与 /api/leaderboard 的 limit<=100 不同）
    async adminRank() {
      const [rows] = await q(
        `SELECT user_id, username, seconds, time_text, kills, combo, title, revives, updated_at
         FROM naiwa_scores
         ORDER BY seconds ASC, kills DESC, updated_at ASC`, []
      );
      return rows.map(function (r, i) {
        return {
          rank: i + 1,
          userId: String(r.user_id),
          username: r.username,
          seconds: Number(r.seconds),
          timeText: r.time_text,
          kills: Number(r.kills),
          combo: Number(r.combo),
          title: r.title,
          revives: Number(r.revives || 0),
          updatedAt: Number(r.updated_at)
        };
      });
    },
    // 贪吃蛇：每人只留最高的一次；只往新表写，不碰奶蛙传的 naiwa_scores
    async putSnakeScore(userId, username, score, length, skin, updatedAt) {
      await q(
        `INSERT INTO naiwa_snake_scores
           (user_id, username, best_score, best_length, skin, updated_at)
         VALUES (?,?,?,?,?,?)
         ON DUPLICATE KEY UPDATE
           username = ?, best_score = GREATEST(best_score, ?),
           best_length = GREATEST(best_length, ?), skin = ?, updated_at = ?`,
        [userId, username, score, length, skin, updatedAt,
         username, score, length, skin, updatedAt]
      );
      const [rows] = await q(
        'SELECT best_score, best_length FROM naiwa_snake_scores WHERE user_id = ?', [userId]
      );
      return {
        bestScore: rows[0] ? Number(rows[0].best_score) : score,
        bestLength: rows[0] ? Number(rows[0].best_length) : length
      };
    },
    async snakeRank() {
      const [rows] = await q(
        `SELECT user_id, username, best_score, best_length, updated_at
         FROM naiwa_snake_scores
         ORDER BY best_score DESC, best_length DESC, updated_at ASC`, []
      );
      return rows.map(function (r, i) {
        return {
          rank: i + 1, userId: String(r.user_id), username: r.username,
          bestScore: Number(r.best_score), bestLength: Number(r.best_length),
          updatedAt: Number(r.updated_at)
        };
      });
    }
  };
}

/* ---------------- 共用逻辑 ---------------- */
function hashPassword(pw, salt) {
  return crypto.scryptSync(pw, salt, 32).toString('hex');
}
function verifyPassword(pw, user) {
  const a = Buffer.from(hashPassword(pw, user.salt), 'hex');
  const b = Buffer.from(user.hash, 'hex');
  return a.length === b.length && crypto.timingSafeEqual(a, b);
}
function publicUser(u) {
  // 真实姓名只出现在 admin.html ① 人员表（走 /api/admin/dump，有查看口令）。
  // 登录 / 注册 / /api/me 一律只下发 needBind 布尔，不下发姓名字符串。
  // 6 班不用实名：没有真名是正常状态，不算「待绑定」
  return { id: u.id, username: u.username,
           needBind: !u.realName && u.className !== '6', createdAt: u.createdAt };
}
function clientIp(req) {
  // 直连 3000 用 socket 地址；走 Nginx 反代时优先取 X-Forwarded-For 第一段
  const xf = String(req.headers['x-forwarded-for'] || '').split(',')[0].trim();
  const raw = xf || String(req.socket.remoteAddress || '');
  return raw.replace(/^::ffff:/, '').replace(/^::1$/, '127.0.0.1').slice(0, 64);
}
function cookieToken(req) {
  const m = /(?:^|;\s*)naiwa_token=([^;]+)/.exec(req.headers.cookie || '');
  return m ? decodeURIComponent(m[1]).trim() : '';
}
function bearer(req) {
  const h = (req.headers.authorization || '').replace(/^Bearer\s+/i, '').trim();
  return h || cookieToken(req);   // 页面请求靠 cookie，接口请求优先 Authorization
}

/* ---------------- 页面门禁：服务器说了算 ----------------
 * 登录 / 注册 / 选名字三页公开；其余页面只要求「已登录」。
 * 班级弹窗只挂在注册页（用户点确认 / 点选班级时才出现），
 * 门禁、心跳、其它任何页面都不弹窗，也不会因班级跳转。
 * 6 班不需要实名：只记昵称 + 密码 + 班级，real_name 留空是正常状态。
 * 真实姓名不再强制：新号注册时自己选一次，老号由后台人员表补，
 * 登录之后任何页面（含 admin / rank / 游戏页）都不会再被拦到选名字页。
 * 会话存服务端 naiwa_tokens，刷新 / 换页都不会丢；换 IP 仍要重新输密码。
 */
const PUBLIC_PAGES = new Set(['/login.html', '/register.html', '/pickname.html']);
function pageRel(p) {
  if (p === '/' || p === '') return '/index.html';
  if (p.endsWith('/')) return p + 'index.html';
  return p;
}
function isHtmlPage(p) {
  return p === '/' || p === '' || p.endsWith('/') || /\.html?$/i.test(p);
}
function pageTarget(p) {
  if (!p || p === '/' || p === '/index.html') return '/';
  if (p.indexOf('..') >= 0 || !/^\/[A-Za-z0-9_\-\/]*$/.test(p)) return '/';
  return p;
}
function redirectTo(res, loc) {
  res.writeHead(302, { 'Location': loc, 'Cache-Control': 'no-store', 'Content-Length': '0' });
  res.end();
}
async function gatePage(req, res, url) {
  const p = url.pathname;
  if (!isHtmlPage(p)) return false;          // 静态资源 / 接口不归这里管
  const rel = pageRel(p);
  const isPublic = PUBLIC_PAGES.has(rel);
  // 公开页用 ?go= 当目标；受保护页把「当前页」当目标，登录完自动跳回来
  const dest = isPublic ? pageTarget(url.searchParams.get('go') || '') : pageTarget(p);
  const qs = dest !== '/' ? '?go=' + encodeURIComponent(dest) : '';
  const user = await authCached(cookieToken(req), req);

  if (isPublic) {
    // 注册页永远直接放行：想再开一个号就能开，不要求先登录、不因旧会话被 302 踢走
    if (rel === '/register.html') return false;
    // 已经登录 → 别再让人重复登录（也别 302 回自己造成死循环）
    // 真实姓名由后台人员表管理，登录之后任何页面都不再拦着补选名字
    if (user) { redirectTo(res, dest); return true; }
    return false;
  }
  if (!user) { redirectTo(res, '/login.html' + qs); return true; }
  return false;
}
async function issueToken(userId, req) {
  const t = crypto.randomBytes(24).toString('hex');
  await DL.issueToken(userId, t, Date.now(), clientIp(req));
  return t;
}

/* ---------------- HTTP 工具 ---------------- */
const CORS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'Content-Type, Authorization, X-Admin-Key',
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
  e.isBusiness = true;   // 业务校验错误：原文透传给页面，不要伪装成数据库故障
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
// 班级只能是 5 班 / 6 班；新注册必须先选，防止绕过注册页的班级弹窗
function validClass(c) { return c === '5' || c === '6'; }
// 6 班自填姓名：不查名单，只挡掉明显乱填的东西（长度 / 危险字符 / 非姓名字符）
function validFreeName(name) {
  const s = String(name == null ? '' : name).trim();
  if (s.length < 2 || s.length > 20) return false;
  if (/[<>&"'`\\\/\x00-\x1f]/.test(s)) return false;
  return /^[\u4e00-\u9fa5A-Za-z\u00b7\s]+$/.test(s);
}
function int(v, max) {
  const n = Number(v);
  return Number.isFinite(n) && n >= 0 ? Math.min(Math.floor(n), max || 1e9) : 0;
}

/* ---------------- 2核2G 轻量缓存层 ----------------
 * 全部是进程内内存缓存，不写库、不改表、不新增依赖；服务重启自动清空。
 * 目的：少查库、少写库、少读盘，把 2G 内存优先留给 MySQL 和宝塔面板。
 */
const AUTH_TTL = 60000, AUTH_MAX = 500;
const authCache = new Map();   // token -> { user, exp }
async function authCached(token, req) {
  if (!token) return null;
  const ip = clientIp(req);
  async function settle(u) {
    if (!u) return null;
    if (!u.tokenIp) {                       // 老 token：认领当前设备
      if (DL.claimTokenIp) await DL.claimTokenIp(token, ip);
      u.tokenIp = ip;
    }
    if (u.tokenIp !== ip) {                 // 换了 IP → 旧会话作废，必须重新输密码
      authCache.delete(token);
      if (DL.dropToken) await DL.dropToken(token);
      return null;
    }
    return u;
  }
  const hit = authCache.get(token);
  if (hit && hit.exp > Date.now()) return settle(hit.user);
  if (hit) authCache.delete(token);
  const u = await DL.authUser(token);
  const ok = await settle(u);
  if (ok) {
    if (authCache.size >= AUTH_MAX) authCache.delete(authCache.keys().next().value);
    authCache.set(token, { user: ok, exp: Date.now() + AUTH_TTL });
  }
  return ok;
}
const RANK_TTL = 2000;
const rankCache = new Map();   // key -> { exp, data }
async function cachedRank(key, fn) {
  const hit = rankCache.get(key);
  if (hit && hit.exp > Date.now()) return hit.data;
  const data = await fn();
  rankCache.set(key, { exp: Date.now() + RANK_TTL, data });
  return data;
}
function invalidateRanks() { rankCache.clear(); }

// 云存档 15 秒自动上传，但进度没变时内容完全一样：算个 hash，相同就跳过写库
const saveHash = new Map();    // userId -> { h, updatedAt }
let savePutReq = 0, saveDedupReq = 0;   // 可观测：HTTP 层收到 / 被去重跳过的同步次数
function snapshotHash(obj) {
  return crypto.createHash('sha1').update(JSON.stringify(obj)).digest('hex');
}

/* ---------------- API ---------------- */
async function handleApi(req, res, pathname, url) {
  const method = req.method.toUpperCase();

  /* 在线人数：POST = 心跳并取回人数，GET = 只查询不记心跳。
   * 放在所有登录校验之前，没登录逛主页也能看到数字。 */
  if (pathname === '/api/online' && (method === 'GET' || method === 'POST')) {
    const now = Date.now();
    for (const [k, t] of ONLINE) if (now - t > ONLINE_TTL) ONLINE.delete(k);
    if (method === 'POST') {
      let b = {};
      try { b = await readBody(req); } catch (e) { /* 空 body 当纯查询 */ }
      const id = str(b.id, 64).trim();
      if (id) {
        ONLINE.set(id, now);
        if (ONLINE.size > ONLINE_MAX) ONLINE.delete(ONLINE.keys().next().value);
      }
    }
    return sendJSON(res, 200, { count: ONLINE.size, ttl: ONLINE_TTL / 1000 });
  }

  // 轻量探活：宝塔监控 / 自己看优化是否生效，不查库
  // ===== 真实姓名绑定 + 陈富国行动 =====
  // 名单公开：注册页还没登录就要拿名单选名字；仅返回姓名 + 是否已被占用
  // 换浏览器（同 IP）→ 登录页自动填昵称；换 IP → 查不到，空页自己填 + 输密码
  if (pathname === '/api/last-nick' && method === 'GET') {
    const nick = DL.lastNick ? await DL.lastNick(clientIp(req)) : '';
    return sendJSON(res, 200, { nick: nick || '' });
  }
  if (pathname === '/api/names' && method === 'GET') {
    const list = DL.nameRoster ? await DL.nameRoster() : NAME_LIST.map(n => ({ name: n, taken: false }));
    return sendJSON(res, 200, { list: list });
  }

  // 忘记密码：昵称 + 全站当前验证码 + 新密码（不需要登录态）
  if (pathname === '/api/reset-password' && method === 'POST') {
    const ip = clientIp(req), now = Date.now();
    const t = RESET_TRY.get(ip) || { n: 0, until: 0 };
    if (t.until > now) return sendJSON(res, 429, { error: '试得太多了，等 10 分钟再试' });
    const b = await readBody(req);
    const name = str(b.username, 20).trim();
    const code = str(b.code, 10).trim();
    const pw = String(b.password == null ? '' : b.password);
    if (!name || !code) fail('请填昵称和验证码');
    if (pw.length < 6 || pw.length > 64) fail('新密码需 6-64 位');
    if (now >= RESET.until) rotateReset(true);          // 定时器没赶上时兜底换码
    if (code !== RESET.code) {
      t.n++;
      if (t.n >= 5) { t.until = now + 10 * 60 * 1000; t.n = 0; }
      RESET_TRY.set(ip, t);
      return sendJSON(res, 400, { error: '验证码不对（每小时换一次，找管理员要最新的）' });
    }
    const salt = crypto.randomBytes(16).toString('hex');
    const ok = await DL.resetPasswordByName(name, salt, hashPassword(pw, salt));
    if (!ok) fail('没有这个昵称，先确认昵称写对了吗');
    RESET_TRY.delete(ip);
    authCache.clear();        // 旧 token 已从库里删，缓存也一并清掉
    return sendJSON(res, 200, { ok: true });
  }

  // 后台：查看当前验证码（和根目录那个文件里的是同一个码）
  if (pathname === '/api/admin/reset-code' && method === 'GET') {
    if (ADMIN_KEY && req.headers['x-admin-key'] !== ADMIN_KEY) {
      return sendJSON(res, 403, { error: '查看口令不对' });
    }
    return sendJSON(res, 200, {
      code: RESET.code, since: RESET.since, until: RESET.until,
      file: '找回密码验证码.txt', note: '每小时整点自动更换，HTTP 访问该文件会被 403 拦住'
    });
  }

  // 后台人员管理：新增用户 / 改昵称 / 改密码 / 改真实姓名
  if (pathname === '/api/admin/user' && method === 'POST') {
    if (ADMIN_KEY && req.headers['x-admin-key'] !== ADMIN_KEY) {
      return sendJSON(res, 403, { error: '查看口令不对，请在页面顶部输入后重试' });
    }
    const b = await readBody(req);
    const action = str(b.action, 20);
    const id = str(b.id, 30);
    const name = str(b.username, 20).trim();
    const realName = str(b.realName, 40).trim();
    const className = str(b.className, 8).trim();
    const pw = String(b.password == null ? '' : b.password);
    let done = false;

    if (action === 'create') {
      if (!/^[\w\u4e00-\u9fa5-]{2,20}$/.test(name)) fail('用户名需 2-20 位，支持中英文、数字、_ 和 -');
      if (pw.length < 6 || pw.length > 64) fail('密码需 6-64 位');
      // 后台新增用户不强制选真名：留空 = 未绑定，之后在人员表「改真名」补
      if (className && !validClass(className)) fail('班级只能是 5 班或 6 班');
      // 6 班不实名：后台新增同样不写真名，只有 5 班才查名单
      if (realName && className !== '6') {
        if (!NAME_LIST.includes(realName)) fail('真实姓名要从名单里选');
      }
      if (await DL.findUser(name)) fail('这个用户名已被注册');
      const salt = crypto.randomBytes(16).toString('hex');
      try {
        await DL.adminCreateUser(name, salt, hashPassword(pw, salt), Date.now(),
          className === '6' ? '' : realName, className);
      } catch (e) {
        if (e.isNameDup || e.isUserDup || e.isBusiness) fail(e.message);
        if (e.code === 'ER_DUP_ENTRY' || e.errno === 1062) fail('这个用户名已被注册');
        throw e;
      }
      done = true;
    } else if (action === 'rename') {
      if (!id) fail('缺少用户 ID');
      if (!/^[\w\u4e00-\u9fa5-]{2,20}$/.test(name)) fail('昵称需 2-20 位，支持中英文、数字、_ 和 -');
      done = await DL.adminSetUsername(id, name);
      if (!done) fail('没找到这个用户');
    } else if (action === 'password') {
      if (!id) fail('缺少用户 ID');
      if (pw.length < 6 || pw.length > 64) fail('密码需 6-64 位');
      const salt = crypto.randomBytes(16).toString('hex');
      done = await DL.adminSetPassword(id, salt, hashPassword(pw, salt));
      if (!done) fail('没找到这个用户');
    } else if (action === 'realname') {
      if (!id) fail('缺少用户 ID');
      if (className && !validClass(className)) fail('班级只能是 5 班或 6 班');
      // 6 班：后台改真名也允许自己填；5 班（默认）：仍从名单里选
      if (className === '6') {
        if (!validFreeName(realName)) fail('姓名要 2-20 个汉字，不能带符号');
      } else if (!NAME_LIST.includes(realName)) fail('请从名单里选真实姓名');
      done = await DL.adminSetRealName(id, realName, className);
      if (!done) fail('没找到这个用户');
    } else {
      fail('不支持的操作');
    }
    authCache.clear(); invalidateRanks();
    return sendJSON(res, 200, { ok: true, action: action });
  }

  if (pathname === '/api/bind-name' && method === 'POST') {
    const user = await authCached(bearer(req), req);
    if (!user) return sendJSON(res, 401, { error: '请先登录' });
    const b = await readBody(req);
    const name = str(b.name, 40).trim();
    const className = str(b.className, 8).trim();
    if (className && !validClass(className)) return sendJSON(res, 400, { error: '班级只能是 5 班或 6 班' });
    if (className === '6' && !validFreeName(name)) return sendJSON(res, 400, { error: '姓名要 2-20 个汉字，不能带符号' });
    if (!DL.bindRealName) return sendJSON(res, 200, { ok: true, realName: name });
    try {
      const r = await DL.bindRealName(user.id, name, className);
      // 关键：绑定后立刻让该会话的缓存失效，否则页面门禁还会以为没绑，刷新又拦回选名页
      authCache.delete(bearer(req));
      return sendJSON(res, 200, { ok: true, realName: r.realName });
    } catch (e) { return sendJSON(res, 409, { error: e.message }); }
  }
  // 陈富国行动公开榜：只返回昵称
  if (pathname === '/api/fuguo/rank' && method === 'GET') {
    const list = DL.fuguoRank ? await DL.fuguoRank(url.searchParams.get('limit')) : [];
    return sendJSON(res, 200, { list: list });
  }
  if (pathname === '/api/fuguo/score' && method === 'POST') {
    const user = await authCached(bearer(req), req);
    if (!user) return sendJSON(res, 401, { error: '请先登录' });
    const b = await readBody(req);
    const row = {
      xp: Math.max(0, Math.min(100000, Number(b.xp) || 0)),
      correct: Math.max(0, Math.min(100000, Number(b.correct) || 0)),
      wrong: Math.max(0, Math.min(100000, Number(b.wrong) || 0)),
      rounds: Math.max(0, Math.min(100000, Number(b.rounds) || 0)),
      coins: Math.max(0, Math.min(100000, Number(b.coins) || 0)),
      level: Math.max(1, Math.min(9999, Number(b.level) || 1)),
      updatedAt: Date.now()
    };
    if (DL.putFuguoScore) await DL.putFuguoScore(user.id, user.username, row);
    return sendJSON(res, 200, { ok: true, username: user.username });
  }

  if (pathname === '/api/health' && method === 'GET') {
    const mu = process.memoryUsage();
    return sendJSON(res, 200, {
      ok: true, uptimeSec: Math.floor(process.uptime()),
      rssMB: +(mu.rss / 1048576).toFixed(1),
      heapMB: +(mu.heapUsed / 1048576).toFixed(1),
      staticCacheMB: +(staticCacheBytes / 1048576).toFixed(2),
      staticFiles: staticCache.size,
      authCache: authCache.size,
      savePutReq: savePutReq,
      saveDedupReq: saveDedupReq,
      snakePlayers: (typeof snakeIO !== 'undefined' && snakeIO) ? snakeIO.of('/').sockets.size : 0,
      snakeActive: (typeof snakeGame !== 'undefined' && snakeGame) ? snakeGame.isActive() : null,
      snakeIdleMs: parseInt(process.env.SNAKE_IDLE_MS || '10000', 10),
      mode: 'low-memory'
    });
  }

  if (pathname === '/api/register' && method === 'POST') {
    const b = await readBody(req);
    const name = str(b.username, 20).trim();
    const pw = String(b.password == null ? '' : b.password);
    let realName = str(b.realName, 40).trim();
    const className = str(b.className, 8).trim();
    if (!/[\w\u4e00-\u9fa5-]{2,20}$/.test(name)) fail('用户名需 2-20 位，支持中英文、数字、_ 和 -');
    if (pw.length < 6 || pw.length > 64) fail('密码需 6-64 位');
    if (!validClass(className)) fail('请先选择班级（5 班 / 6 班）');
    // 5 班：必须从名单里选；6 班：不用实名，忽略任何传上来的名字，只记昵称 + 密码 + 班级
    if (className === '6') {
      realName = '';
    } else if (!NAME_LIST.includes(realName)) fail('请从名单里选自己的名字');
    if (await DL.findUser(name)) fail('这个用户名已被注册');
    const salt = crypto.randomBytes(16).toString('hex');
    const createdAt = Date.now();
    try {
      if (className === '6') {
        // 6 班不写 real_name 列，后台人员表显示「6 班不用实名」
        await DL.createUser(name, salt, hashPassword(pw, salt), createdAt, '6');
      } else {
        await DL.registerWithName(name, salt, hashPassword(pw, salt), createdAt, realName, className);
      }
    } catch (e) {
      if (e.isNameDup || e.isUserDup) fail(e.message);
      if (e.code === 'ER_DUP_ENTRY' || e.errno === 1062) fail('这个用户名已被注册');
      throw e;
    }
    return sendJSON(res, 200, { ok: true, username: name });   // 不自动登录，回登录页自己确认
  }

  if (pathname === '/api/login' && method === 'POST') {
    const b = await readBody(req);
    const u = await DL.findUser(str(b.username, 20).trim());
    if (!u || !verifyPassword(String(b.password == null ? '' : b.password), u)) fail('用户名或密码不对', 401);
    const token = await issueToken(u.id, req);
    if (DL.saveLoginHint) await DL.saveLoginHint(clientIp(req), u.username);
    return sendJSON(res, 200, { token, user: publicUser(u) });
  }

  if (pathname === '/api/logout' && method === 'POST') {
    const t = bearer(req);
    authCache.delete(t);
    await DL.dropToken(t);
    return sendJSON(res, 200, { ok: true });
  }

  // 排行榜公开可读（未登录也能看榜，只有上报成绩需要登录）
  if (pathname === '/api/leaderboard' && method === 'GET') {
    let limit = parseInt(url.searchParams.get('limit') || '20', 10) || 20;
    limit = Math.min(Math.max(limit, 1), 100); // 已约束为整数，内联到 LIMIT 无注入风险
    const data = await cachedRank('leaderboard:' + limit, async () => {
      const { rows, total } = await DL.leaderboard(limit);
      return { list: rows.map((r, i) => ({ rank: i + 1, ...r })), total };
    });
    return sendJSON(res, 200, data);
  }

  // 贪吃蛇全服历史最佳榜（公开可读，与奶蛙传按用时排的榜完全独立）
  if (pathname === '/api/snake/rank' && method === 'GET') {
    const data = await cachedRank('snakeRank', async () => {
      const list = await DL.snakeRank();
      return { list: list, total: list.length };
    });
    return sendJSON(res, 200, data);
  }

  // 只读明文数据查看（管理员用；不改任何储存）
  if (pathname === '/api/admin/dump' && method === 'GET') {
    if (ADMIN_KEY && req.headers['x-admin-key'] !== ADMIN_KEY) {
      return sendJSON(res, 403, { error: '查看口令不对，请在页面顶部输入后刷新' });
    }
    const dump = await DL.adminDump();
    return sendJSON(res, 200, {
      generatedAt: Date.now(),
      passwordNotice: '密码仅以 scrypt 加盐哈希存储，单向不可逆，无法以明文显示；其余字段均为库中原文。',
      counts: {
        users: dump.users.length, tokens: dump.tokens.length,
        saves: dump.saves.length, scores: dump.scores.length,
        snakeScores: (dump.snakeScores || []).length,
        fuguoScores: (dump.fuguoScores || []).length
      },
      users: dump.users, tokens: dump.tokens,
      saves: dump.saves, scores: dump.scores,
      snakeScores: dump.snakeScores || [],
      fuguoScores: dump.fuguoScores || []
    });
  }

  // 专门的排行榜名单：只读、全量、全字段、带汇总（不含账号 / token / 存档）
  if (pathname === '/api/admin/rank' && method === 'GET') {
    if (ADMIN_KEY && req.headers['x-admin-key'] !== ADMIN_KEY) {
      return sendJSON(res, 403, { error: '查看口令不对，请在页面顶部输入后刷新' });
    }
    const list = await DL.adminRank();
    // 贪吃蛇记录也放进这一页：独立取第 5 张表，与按用时排的奶蛙榜各算各的
    const snakeList = await DL.snakeRank();
    const fuguoList = DL.fuguoRank ? await DL.fuguoRank(100) : [];
    const fg = fuguoList.length;
    const fgSum = function (f) { return fuguoList.reduce(function (a, r) { return a + (Number(f(r)) || 0); }, 0); };
    const fuguoSummary = {
      total: fg,
      topXp: fg ? fuguoList[0].xp : 0,
      topXpUser: fg ? fuguoList[0].username : null,
      totalCorrect: fgSum(function (r) { return r.correct; }),
      totalRounds: fgSum(function (r) { return r.rounds; }),
      totalXp: fgSum(function (r) { return r.xp; }),
      lastUpdated: fg ? Math.max.apply(null, fuguoList.map(function (r) { return r.updatedAt; })) : 0
    };
    const sn = snakeList.length;
    const snakeSum = function (f) { return snakeList.reduce(function (a, r) { return a + (Number(f(r)) || 0); }, 0); };
    const longest = sn ? snakeList.reduce(function (a, r) { return r.bestLength > a.bestLength ? r : a; }) : null;
    const snakeSummary = {
      total: sn,
      bestScore: sn ? snakeList[0].bestScore : 0,
      bestScoreUser: sn ? snakeList[0].username : null,
      longest: longest ? longest.bestLength : 0,
      longestUser: longest ? longest.username : null,
      avgScore: sn ? Math.round(snakeSum(function (r) { return r.bestScore; }) / sn * 10) / 10 : 0,
      totalScore: snakeSum(function (r) { return r.bestScore; }),
      totalLength: snakeSum(function (r) { return r.bestLength; }),
      lastUpdated: sn ? Math.max.apply(null, snakeList.map(function (r) { return r.updatedAt; })) : 0
    };
    const n = list.length;
    const sum = function (f) { return list.reduce(function (a, r) { return a + (Number(f(r)) || 0); }, 0); };
    const maxOf = function (f) { return n ? list.reduce(function (a, r) { return f(r) > f(a) ? r : a; }) : null; };
    const slowest = maxOf(function (r) { return r.seconds; });
    const bestCombo = maxOf(function (r) { return r.combo; });
    const mostRevives = maxOf(function (r) { return r.revives; });
    return sendJSON(res, 200, {
      generatedAt: Date.now(),
      sortRule: '按营救用时升序，同用时按击败数降序，再按上榜时间升序；每人只保留最快一次',
      summary: {
        total: n,
        fastest: n ? { username: list[0].username, seconds: list[0].seconds, timeText: list[0].timeText } : null,
        slowest: slowest ? { username: slowest.username, seconds: slowest.seconds, timeText: slowest.timeText } : null,
        avgSeconds: n ? Math.round(sum(function (r) { return r.seconds; }) / n * 10) / 10 : 0,
        totalKills: sum(function (r) { return r.kills; }),

        totalRevives: sum(function (r) { return r.revives; }),
        maxCombo: bestCombo ? bestCombo.combo : 0,
        maxComboUser: bestCombo ? bestCombo.username : null,
        mostRevives: mostRevives ? mostRevives.revives : 0,
        mostRevivesUser: mostRevives ? mostRevives.username : null,
        lastUpdated: n ? Math.max.apply(null, list.map(function (r) { return r.updatedAt; })) : 0
      },
      list: list,
      fuguo: {
        summary: fuguoSummary, list: fuguoList
      },
      snake: {
        sortRule: '按历史最高分降序，同分按最长长度降序，再按上榜时间升序；每人只保留最高的一次',
        summary: snakeSummary,
        list: snakeList
      }
    });
  }

  // 给【已注册但没通关】的玩家手动补一条成绩（这是后台唯一的写库操作）
  if (pathname === '/api/admin/score' && method === 'POST') {
    if (ADMIN_KEY && req.headers['x-admin-key'] !== ADMIN_KEY) {
      return sendJSON(res, 403, { error: '查看口令不对，请在页面顶部输入后再补录' });
    }
    const b = await readBody(req);
    const name = str(b.username, 20).trim();
    if (!name) fail('请填已注册的用户名');
    // 优先用显式秒数；没给就按 mm:ss 解析（表单只让用户填 02:05 这种）
    let seconds = Number(b.seconds);
    let timeText = str(b.timeText, 16).trim();
    if (!Number.isFinite(seconds) || seconds < 0) {
      const m = /^(\d+):([0-5]\d)$/.exec(timeText);
      if (!m) fail('通关用时请填 mm:ss，例如 02:05');
      seconds = (+m[1]) * 60 + (+m[2]);
    }
    if (seconds < 0 || seconds > 86400) fail('通关用时无效');
    if (!timeText) {
      const mm = Math.floor(seconds / 60), ss = Math.round(seconds % 60);
      timeText = (mm < 10 ? '0' : '') + mm + ':' + (ss < 10 ? '0' : '') + ss;
    }
    const row = {
      seconds, timeText,
      kills: int(b.kills, 100000),
      combo: int(b.combo, 100000),
      title: str(b.title, 40),
      revives: int(b.revives, 100000),
      updatedAt: Date.now()
    };
    const who = await DL.adminAddScore(name, row);
    if (!who) fail('没找到这个已注册用户：' + name + '（只认已经注册过的用户名）', 404);
    invalidateRanks();
    return sendJSON(res, 200, {
      ok: true,
      note: '已按真实 user_id 写入；该账号若原本有成绩，这一条会整条覆盖（每人只留一条）。',
      record: Object.assign({ userId: who.userId, username: who.username }, row)
    });
  }

  // 以下接口都需要登录；未知路径先给 404，避免被误判成「未登录」
  const KNOWN = ['/api/me', '/api/save', '/api/score', '/api/snake/score'];
  if (KNOWN.indexOf(pathname) === -1) return sendJSON(res, 404, { error: '接口不存在' });
  const user = await authCached(bearer(req), req);
  if (!user) return sendJSON(res, 401, { error: '请先登录' });

  if (pathname === '/api/me' && method === 'GET') {
    return sendJSON(res, 200, { user: publicUser(user) });
  }

  if (pathname === '/api/save' && method === 'GET') {
    const s = await DL.getSave(user.id);
    return sendJSON(res, 200, { snapshot: s ? s.snapshot : null, updatedAt: s ? s.updatedAt : 0 });
  }

  if (pathname === '/api/save' && method === 'PUT') {
    savePutReq++;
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
    const h = snapshotHash(clean);
    const prev = saveHash.get(user.id);
    if (prev && prev.h === h && updatedAt - prev.updatedAt < 60000) {
      // 内容一字未变：不写库，但返回与库中一致的 updatedAt，前端比较逻辑不受影响
      saveDedupReq++;
      return sendJSON(res, 200, { ok: true, updatedAt: prev.updatedAt, keys: Object.keys(clean).length, dedup: true });
    }
    await DL.putSave(user.id, clean, updatedAt);
    saveHash.set(user.id, { h, updatedAt });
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
      revives: int(b.revives, 100000),
      updatedAt: Date.now()
    };
    const old = await DL.getScore(user.id);
    if (!old || seconds < old.seconds) { await DL.putScore(user.id, row); invalidateRanks(); }
    return sendJSON(res, 200, { ok: true, best: await DL.getScore(user.id) });
  }

  // 贪吃蛇：一局结束时上报，只保留这个账号的最高分
  if (pathname === '/api/snake/score' && method === 'POST') {
    const b = await readBody(req);
    const score = int(b.score, 10000000);
    const length = int(b.length, 10000000);
    if (!Number.isFinite(score) || score < 0) fail('分数无效');
    let skin = '';
    try { skin = JSON.stringify(b.skin || {}).slice(0, 128); } catch (e) {}
    const best = await DL.putSnakeScore(
      user.id, user.username, score, length, skin, Date.now()
    );
    invalidateRanks();
    return sendJSON(res, 200, {
      ok: true, username: user.username,
      bestScore: best.bestScore, bestLength: best.bestLength,
      note: '只保留每人最高的一次；本机最高分另由云存档自动同步'
    });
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
// 含数据库密码 / 源码 / 依赖的文件一律不对外
const BLOCK = [
  '/config.json', '/server.js', '/package.json', '/package-lock.json',
  '/node_modules', '/tools', '/data', '/数据库初始化.sql', '/素材', '/snake-server',
  // 敏感文本：验证码文件与真实姓名名单只能通过 /api 取，绝不对外下载
  '/找回密码验证码.txt', '/人名名单.txt'
];

/* ---- 2核2G：静态资源内存缓存 + 预 gzip + 304 ----
 * 原来每次请求都 statSync + createReadStream 从磁盘读一遍；74 张 webp、phaser
 * 引擎包、game.js 在多人同时打开时全是重复 IO。改成：小文件读一次进内存，
 * 文本类预压一次 gzip，之后直接 Buffer 返回 / 304 不传 body。
 * ★ PDF（英语那本 227 MB）和音频绝不进内存，继续走流式 + Range。
 */
const CACHE_MAX_FILE = 2 * 1024 * 1024;        // 单文件上限 2MB
const CACHE_MAX_TOTAL = 32 * 1024 * 1024;      // 缓存总上限 32MB（2G 机器留得起）
const NO_CACHE_EXT = new Set(['.pdf', '.mp3', '.ogg', '.wav', '.mp4', '.webm', '.zip', '.7z', '.rar']);
const GZIP_EXT = new Set(['.html', '.js', '.mjs', '.css', '.json', '.svg', '.txt', '.md']);
const staticCache = new Map();   // rel -> { mtimeMs, size, buf, gz }
let staticCacheBytes = 0;

function cachePut(rel, rec) {
  const old = staticCache.get(rel);
  if (old) staticCacheBytes -= old.buf.length + (old.gz ? old.gz.length : 0);
  staticCache.delete(rel);
  staticCache.set(rel, rec);
  staticCacheBytes += rec.buf.length + (rec.gz ? rec.gz.length : 0);
  while (staticCacheBytes > CACHE_MAX_TOTAL && staticCache.size > 1) {
    const k = staticCache.keys().next().value;
    const r = staticCache.get(k);
    staticCacheBytes -= r.buf.length + (r.gz ? r.gz.length : 0);
    staticCache.delete(k);
  }
}
function cacheGet(rel, stat) {
  const r = staticCache.get(rel);
  if (r && r.mtimeMs === stat.mtimeMs && r.size === stat.size) {
    staticCache.delete(rel); staticCache.set(rel, r);   // 简易 LRU：命中挪到队尾
    return r;
  }
  return null;
}
function fileETag(stat) {
  return '"' + crypto.createHash('md5')
    .update(String(stat.mtimeMs) + ':' + String(stat.size))
    .digest('hex').slice(0, 16) + '"';
}

function serveStatic(req, res, pathname) {
  let rel;
  try { rel = decodeURIComponent(pathname); } catch (e) { return sendText(res, 400, 'Bad Request'); }
  if (BLOCK.some(p => rel === p || rel.startsWith(p + '/'))) return sendText(res, 403, 'Forbidden');
  if (rel === '/' || rel === '') rel = '/index.html';
  let full = path.normalize(path.join(ROOT, rel));
  if (!full.startsWith(ROOT)) return sendText(res, 403, 'Forbidden');
  let stat;
  try { stat = fs.statSync(full); } catch (e) { return sendText(res, 404, '404 Not Found'); }
  if (stat.isDirectory()) {
    full = path.join(full, 'index.html');
    try { stat = fs.statSync(full); } catch (e) { return sendText(res, 404, '404 Not Found'); }
  }
  const ext = path.extname(full).toLowerCase();
  const type = MIME[ext] || 'application/octet-stream';
  const etag = fileETag(stat);
  const base = {
    'Content-Type': type,
    // no-cache = 每次都来问一次（ETag 变了立刻拿到新文件），但命中 304 时一个字节都不传
    'Cache-Control': 'no-cache',
    'Accept-Ranges': 'bytes',
    'ETag': etag,
    'Vary': 'Accept-Encoding'
  };

  // 浏览器带 If-None-Match 且文件没变 → 304，省掉整段传输
  if (req.headers['if-none-match'] === etag) {
    res.writeHead(304, base);
    return res.end();
  }

  const canCache = !NO_CACHE_EXT.has(ext) && stat.size <= CACHE_MAX_FILE && stat.size > 0;
  let rec = canCache ? cacheGet(rel, stat) : null;
  if (canCache && !rec) {
    try {
      const buf = fs.readFileSync(full);
      rec = { mtimeMs: stat.mtimeMs, size: stat.size, buf, gz: null };
      if (GZIP_EXT.has(ext) && buf.length > 1024) {
        rec.gz = zlib.gzipSync(buf, { level: 6 });
      }
      cachePut(rel, rec);
    } catch (e) { rec = null; }
  }

  // Range：音频 / 大 PDF 走原来的流式；命中缓存的小文件直接从内存切
  const range = req.headers.range;
  const mt = range && /^bytes=(\d*)-(\d*)$/.exec(range.trim());
  if (mt) {
    const start = mt[1] ? parseInt(mt[1], 10) : 0;
    const end = mt[2] ? Math.min(parseInt(mt[2], 10), stat.size - 1) : stat.size - 1;
    if (start > end || start >= stat.size) {
      res.writeHead(416, Object.assign({ 'Content-Range': `bytes */${stat.size}` }, base));
      return res.end();
    }
    const h = Object.assign({
      'Content-Range': `bytes ${start}-${end}/${stat.size}`,
      'Content-Length': end - start + 1
    }, base);
    delete h['Content-Encoding']; delete h['Vary'];
    res.writeHead(206, h);
    if (rec) return res.end(rec.buf.subarray(start, end + 1));
    return fs.createReadStream(full, { start, end }).pipe(res);
  }

  const acceptsGzip = /\bgzip\b/.test(req.headers['accept-encoding'] || '');
  const useGz = !!(rec && rec.gz && acceptsGzip);
  const body = rec ? (useGz ? rec.gz : rec.buf) : null;
  const h = Object.assign({ 'Content-Length': body ? body.length : stat.size }, base);
  if (useGz) h['Content-Encoding'] = 'gzip';
  res.writeHead(200, h);
  if (req.method === 'HEAD') return res.end();
  if (body) return res.end(body);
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
    else {
      // 页面门禁：没登录 / 没绑真名，服务端直接 302，前端弹层不再负责放行
      if (await gatePage(req, res, url)) return;
      serveStatic(req, res, url.pathname);
    }
  };
  run().catch(e => {
    // 业务校验错误（含新增的补录接口）原文透传；真正的数据库异常才隐藏内部结构
    const msg = e.message || '';
    const isBiz = e.isBusiness === true ||
      /^(用户名|密码|这个用户名|请先登录|成绩无效|存档|请求体|JSON|接口不存在)/.test(msg);
    if (!isBiz) {
      console.error('[API 错误]', e);
      if (!res.headersSent) return sendJSON(res, e.status || 500, { error: '数据库操作失败，请检查 config.json 与 MySQL 服务' });
      return res.end();
    }
    if (!res.headersSent) sendJSON(res, e.status || 400, { error: msg || '服务器开小差了' });
    else res.end();
  });
});

/* 2核2G：慢连接 / 半开连接别长期占着内存 */
server.keepAliveTimeout = 15000;
server.headersTimeout = 20000;
server.requestTimeout = 30000;
server.maxConnections = 256;

/* ---------------- 贪吃蛇多人联机 ----------------
 * 直接挂到【现有】http server 上：还是这一个进程、这一个端口、这一个 PM2 项目。
 * socket.io 会接管 /socket.io/ 前缀的请求，其余路径照旧走上面的静态/API 逻辑。
 * 挂不上只警告，不影响主站；NAIWA_MOCK 下默认跳过，测试可设 SNAKE_ATTACH=1 强制挂。
 */
let snakeIO = null;
let snakeGame = null;
try {
  if (process.env.NAIWA_MOCK !== '1' || process.env.SNAKE_ATTACH === '1') {
    const snake = require('./snake-server/index.js');
    const attached = snake.attachSnake(server);
    if (attached) {
      snakeIO = attached.io;
      snakeGame = attached.gameServer;
      console.log('  🐍 贪吃蛇联机已挂载（同源 /socket.io/，无需第二个端口）');
    }
  }
} catch (e) {
  console.error('  ⚠ 贪吃蛇联机未挂载（主站不受影响）：' + e.message);
}

async function boot() {
  if (process.env.NAIWA_MOCK === '1' && global.__NAIWA_MOCK_LAYER__) {
    DL = global.__NAIWA_MOCK_LAYER__;
  } else {
    pool = mysql.createPool(DBCFG);
    // 先探活，连不上直接退出，别留个半死的服务
    const conn = await pool.getConnection();
    try { await conn.query('SELECT 1'); } finally { conn.release(); }
    for (const sql of DDL) await pool.query(sql); // 首次启动自动建表
    // 兼容已在跑的旧库：以前建的表没有 revives 列，自动补一列，不用手动进 phpMyAdmin
    // 老库补 real_name 列（真实姓名，一人一名）
    const [rnCols] = await pool.query("SHOW COLUMNS FROM naiwa_users LIKE 'real_name'");
    if (!rnCols.length) {
      await pool.query("ALTER TABLE naiwa_users ADD COLUMN real_name VARCHAR(64) NOT NULL DEFAULT ''");
      console.log('  已为旧表补上 real_name 列');
    }
    const [clCols] = await pool.query("SHOW COLUMNS FROM naiwa_users LIKE 'class_name'");
    if (!clCols.length) {
      await pool.query("ALTER TABLE naiwa_users ADD COLUMN class_name VARCHAR(8) NOT NULL DEFAULT ''");
      console.log('  已为旧表补上 class_name 列（5 班 / 6 班）');
    }
    const [ipCols] = await pool.query("SHOW COLUMNS FROM naiwa_tokens LIKE 'ip'");
    if (!ipCols.length) {
      await pool.query("ALTER TABLE naiwa_tokens ADD COLUMN ip VARCHAR(64) NOT NULL DEFAULT ''");
      console.log('  已为旧表补上 token 的 ip 列（老会话首次使用自动认领设备）');
    }
    // 注意：不加 UNIQUE——老用户 real_name 都是空串，唯一索引会把注册直接撞死；
    // 一人一名由 bindRealName 里的 SELECT 占用检查保证（并发极低，够用）。
    try { await pool.query('ALTER TABLE naiwa_users ADD KEY idx_real_name (real_name)'); } catch (e) {}
    const [cols] = await pool.query("SHOW COLUMNS FROM naiwa_scores LIKE 'revives'");
    if (!cols.length) {
      await pool.query('ALTER TABLE naiwa_scores ADD COLUMN revives INT NOT NULL DEFAULT 0');
      console.log('  已为旧表补上 revives 列');
    }
    DL = makeMysqlLayer();
  }

  server.listen(PORT, HOST, () => {
    const ips = [];
    Object.values(os.networkInterfaces()).forEach(list => (list || []).forEach(x => {
      if (x.family === 'IPv4' && !x.internal) ips.push(x.address);
    }));
    console.log('==============================================');
    console.log('  勇者奶蛙传 · MySQL 版后端已启动');
    console.log('  本机访问   http://127.0.0.1:' + PORT);
    ips.forEach(ip => console.log('  局域网访问 http://' + ip + ':' + PORT));
    console.log('  数据库     ' + DBCFG.user + '@' + DBCFG.host + ':' + DBCFG.port + '/' + DBCFG.database);
    console.log('  数据表     naiwa_users / naiwa_tokens / naiwa_saves / naiwa_scores / naiwa_snake_scores / naiwa_fuguo_scores');
    console.log('  贪吃蛇     多人联机 ' + (snakeIO ? '已就绪（同源）' : '未启用'));
    console.log('  停止服务   Ctrl + C');
    console.log('==============================================');
  });
}

boot().catch(e => {
  console.error('\n✗ 启动失败：' + e.message);
  console.error('  常见原因：config.json 里用户名/密码/库名填错、MySQL 没启动、或该用户没有建表权限。');
  console.error('  可先用宝塔 phpMyAdmin 导入「数据库初始化.sql」，再重启。\n');
  process.exit(1);
});
