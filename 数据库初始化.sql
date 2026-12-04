-- 勇者奶蛙传 · MySQL 表结构（留档用）
--
-- 正常情况下【不需要手动导入】：node server.js 首次启动会自动执行这 4 条建表语句。
-- 老库升级也无需操作：服务启动时检测到没有 ip / revives 列会自动 ALTER TABLE 补上，历史数据不受影响。
-- real_name / class_name 是早期版本的历史字段，保留列只为兼容老库，站点已不再读写。
-- 只有当数据库用户没有 CREATE 权限、或你想在 phpMyAdmin 里预先建表时，才导入本文件。
-- 注意：导入前请先在宝塔里创建好数据库，并选中该库。
-- 表统一加 naiwa_ 前缀，方便和其他站点共用一个库时不撞名。

CREATE TABLE IF NOT EXISTS naiwa_users (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  username VARCHAR(64) NOT NULL,
  lower_name VARCHAR(64) NOT NULL,
  real_name VARCHAR(64) NOT NULL DEFAULT '',   -- 历史字段：早期实名绑定用过，现在永远留空
  class_name VARCHAR(8) NOT NULL DEFAULT '',   -- 历史字段：早期分班用过，现在永远留空
  salt VARCHAR(64) NOT NULL,
  password_hash VARCHAR(128) NOT NULL,
  created_at BIGINT NOT NULL,
  PRIMARY KEY (id),
  UNIQUE KEY uk_lower_name (lower_name)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS naiwa_tokens (
  token VARCHAR(64) NOT NULL,
  user_id BIGINT UNSIGNED NOT NULL,
  created_at BIGINT NOT NULL,
  PRIMARY KEY (token),
  KEY idx_user (user_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE IF NOT EXISTS naiwa_saves (
  user_id BIGINT UNSIGNED NOT NULL,
  snapshot LONGTEXT NOT NULL,
  updated_at BIGINT NOT NULL,
  PRIMARY KEY (user_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS naiwa_scores (
  user_id BIGINT UNSIGNED NOT NULL,
  username VARCHAR(64) NOT NULL,
  seconds DOUBLE NOT NULL,
  time_text VARCHAR(32) NOT NULL DEFAULT '',
  kills INT NOT NULL DEFAULT 0,
  combo INT NOT NULL DEFAULT 0,
  title VARCHAR(80) NOT NULL DEFAULT '',
  revives INT NOT NULL DEFAULT 0,   -- 本局死亡 / 复活次数
  updated_at BIGINT NOT NULL,
  PRIMARY KEY (user_id),
  KEY idx_rank (seconds, kills)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- 贪吃蛇多人联机：每人只留最高的一次（与上面按用时排的奶蛙传榜独立）
CREATE TABLE IF NOT EXISTS naiwa_snake_scores (
  user_id BIGINT UNSIGNED NOT NULL,
  username VARCHAR(64) NOT NULL,
  best_score INT NOT NULL DEFAULT 0,
  best_length INT NOT NULL DEFAULT 0,
  skin VARCHAR(128) NOT NULL DEFAULT '',
  updated_at BIGINT NOT NULL,
  PRIMARY KEY (user_id),
  KEY idx_snake_score (best_score)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;


-- 陈富国行动：累计学习数据（只存昵称，不存真实姓名）
CREATE TABLE IF NOT EXISTS naiwa_fuguo_scores (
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
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;


-- 五子棋：每局一条流水（后台按此汇总游玩人数 / 人机胜负 / 真人胜负）
CREATE TABLE IF NOT EXISTS naiwa_gomoku_matches (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  user_id BIGINT UNSIGNED NOT NULL,
  username VARCHAR(64) NOT NULL,
  mode VARCHAR(8) NOT NULL DEFAULT 'pvp',          -- pve 人机 / pvp 真人对真人
  player_color VARCHAR(8) NOT NULL DEFAULT 'black',
  winner VARCHAR(8) NOT NULL DEFAULT 'draw',       -- black / white / draw
  result VARCHAR(8) NOT NULL DEFAULT 'draw',       -- 玩家视角：win / lose / draw
  created_at BIGINT NOT NULL,
  PRIMARY KEY (id),
  KEY idx_gomoku_user (user_id),
  KEY idx_gomoku_mode (mode, result)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
