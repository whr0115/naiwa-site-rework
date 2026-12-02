var __QUIET = process.env.SNAKE_DEBUG !== "1";
var __defProp = Object.defineProperty;
var __getOwnPropDesc = Object.getOwnPropertyDescriptor;
var __getOwnPropNames = Object.getOwnPropertyNames;
var __hasOwnProp = Object.prototype.hasOwnProperty;
var __export = (target, all) => {
  for (var name in all)
    __defProp(target, name, { get: all[name], enumerable: true });
};
var __copyProps = (to, from, except, desc) => {
  if (from && typeof from === "object" || typeof from === "function") {
    for (let key of __getOwnPropNames(from))
      if (!__hasOwnProp.call(to, key) && key !== except)
        __defProp(to, key, { get: () => from[key], enumerable: !(desc = __getOwnPropDesc(from, key)) || desc.enumerable });
  }
  return to;
};
var __toCommonJS = (mod) => __copyProps(__defProp({}, "__esModule", { value: true }), mod);

// snake-entry.ts
var snake_entry_exports = {};
__export(snake_entry_exports, {
  attachSnake: () => attachSnake
});
module.exports = __toCommonJS(snake_entry_exports);
var import_socket = require("socket.io");

// shared/types.ts
var SKIN_COLORS = [
  { name: "\u7EA2", primary: { r: 255, g: 59, b: 48 }, secondary: { r: 255, g: 149, b: 0 } },
  { name: "\u6A59", primary: { r: 255, g: 149, b: 0 }, secondary: { r: 255, g: 204, b: 0 } },
  { name: "\u9EC4", primary: { r: 255, g: 204, b: 0 }, secondary: { r: 255, g: 255, b: 102 } },
  { name: "\u7EFF", primary: { r: 52, g: 199, b: 89 }, secondary: { r: 102, g: 255, b: 153 } },
  { name: "\u9752", primary: { r: 0, g: 199, b: 190 }, secondary: { r: 102, g: 255, b: 255 } },
  { name: "\u84DD", primary: { r: 0, g: 122, b: 255 }, secondary: { r: 102, g: 178, b: 255 } },
  { name: "\u7D2B", primary: { r: 175, g: 82, b: 222 }, secondary: { r: 218, g: 165, b: 255 } },
  { name: "\u7C89", primary: { r: 255, g: 45, b: 85 }, secondary: { r: 255, g: 153, b: 204 } },
  { name: "\u9ED1", primary: { r: 44, g: 44, b: 46 }, secondary: { r: 99, g: 99, b: 102 } },
  { name: "\u767D", primary: { r: 242, g: 242, b: 247 }, secondary: { r: 199, g: 199, b: 204 } }
];
var SKIN_PATTERNS = [
  "solid",
  "gradient",
  "striped",
  "dotted",
  "neon",
  "rainbow",
  "camo",
  "galaxy"
];
var BOT_NAMES = [
  "Slither",
  "Viper",
  "Cobra",
  "Python",
  "Anaconda",
  "Rattler",
  "Mamba",
  "Taipan",
  "Krait",
  "Adder",
  "Serpent",
  "Naga",
  "Basilisk",
  "Hydra",
  "Ouroboros"
];
var GAME_CONFIG = {
  // World
  WORLD_WIDTH: 3e3,
  WORLD_HEIGHT: 3e3,
  // Tick rate
  SERVER_TICK_RATE: 30,
  // 30 Hz server updates（逻辑 tick，不随渲染帧率改）
  CLIENT_RENDER_FPS: 30,
  // 全站统一 30fps；此常量未被引用，仅作口径标注
  // Snake
  INITIAL_SNAKE_LENGTH: 10,
  INITIAL_SNAKE_SPEED: 6,
  // Increased from 3 to 6
  BOOST_SPEED_MULTIPLIER: 2,
  // Increased from 1.8 to 2.0
  BOOST_SEGMENT_COST: 0.1,
  // Lose segments while boosting
  SNAKE_SEGMENT_RADIUS: 12,
  SNAKE_SEGMENT_SPACING: 8,
  // Food
  FOOD_COUNT: 300,
  FOOD_RADIUS_MIN: 5,
  FOOD_RADIUS_MAX: 12,
  FOOD_VALUE_MIN: 1,
  FOOD_VALUE_MAX: 5,
  SNAKE_REMAINS_VALUE_MULTIPLIER: 2,
  // Power-ups
  POWERUP_SPAWN_INTERVAL: 1e4,
  // 10 seconds
  POWERUP_MAX_COUNT: 10,
  POWERUP_RADIUS: 20,
  POWERUP_DURATIONS: {
    shield: 5e3,
    speed: 8e3,
    magnet: 1e4,
    slow_others: 6e3
  },
  // Collision
  HEAD_COLLISION_RADIUS: 15,
  BODY_COLLISION_CHECK_COUNT: 10,
  // Reduced from 20 for performance
  // Leaderboard
  LEADERBOARD_SIZE: 10,
  // Bots
  BOT_COUNT: 5,
  // Reduced from 8
  BOT_RESPAWN_DELAY: 3e3,
  // 3 seconds after death
  BOT_DECISION_INTERVAL: 100
  // ms between AI decisions
};
function generateId() {
  return Math.random().toString(36).substring(2, 15);
}
function randomColor() {
  const hue = Math.random() * 360;
  const saturation = 70 + Math.random() * 30;
  const lightness = 50 + Math.random() * 20;
  const c = (1 - Math.abs(2 * lightness / 100 - 1)) * saturation / 100;
  const x = c * (1 - Math.abs(hue / 60 % 2 - 1));
  const m = lightness / 100 - c / 2;
  let r = 0, g = 0, b = 0;
  if (hue < 60) {
    r = c;
    g = x;
  } else if (hue < 120) {
    r = x;
    g = c;
  } else if (hue < 180) {
    g = c;
    b = x;
  } else if (hue < 240) {
    g = x;
    b = c;
  } else if (hue < 300) {
    r = x;
    b = c;
  } else {
    r = c;
    b = x;
  }
  return {
    r: Math.round((r + m) * 255),
    g: Math.round((g + m) * 255),
    b: Math.round((b + m) * 255)
  };
}
function distance(a, b) {
  const dx = a.x - b.x;
  const dy = a.y - b.y;
  return Math.sqrt(dx * dx + dy * dy);
}

// server/src/game/BotAI.ts
var BotAI = class {
  snake;
  targetDirection;
  lastDecisionTime = 0;
  wanderAngle = 0;
  wanderChangeTime = 0;
  // Behavior weights
  DANGER_RADIUS = 150;
  FOOD_SEARCH_RADIUS = 300;
  POWERUP_SEARCH_RADIUS = 400;
  WALL_AVOID_DISTANCE = 200;
  constructor(snake) {
    this.snake = snake;
    this.targetDirection = snake.direction;
  }
  update(allSnakes, foods, powerUps, worldSize) {
    const now = Date.now();
    if (now - this.lastDecisionTime < GAME_CONFIG.BOT_DECISION_INTERVAL) {
      return { direction: this.targetDirection, isBoosting: false };
    }
    this.lastDecisionTime = now;
    if (!this.snake.isAlive || this.snake.segments.length === 0) {
      return { direction: this.targetDirection, isBoosting: false };
    }
    const head = this.snake.segments[0].position;
    let isBoosting = false;
    const dangerDirection = this.checkDanger(head, allSnakes);
    if (dangerDirection !== null) {
      this.targetDirection = dangerDirection;
      isBoosting = this.snake.segments.length > 15;
      return { direction: this.targetDirection, isBoosting };
    }
    const powerUpTarget = this.findNearestPowerUp(head, powerUps);
    if (powerUpTarget) {
      this.targetDirection = this.getDirectionTo(head, powerUpTarget);
      isBoosting = distance(head, powerUpTarget) < 100;
      return { direction: this.targetDirection, isBoosting };
    }
    const foodTarget = this.findBestFood(head, foods);
    if (foodTarget) {
      this.targetDirection = this.getDirectionTo(head, foodTarget);
      const foodDist = distance(head, foodTarget);
      isBoosting = foodDist < 100 && this.snake.segments.length > 12;
      return { direction: this.targetDirection, isBoosting };
    }
    this.targetDirection = this.wander(head, worldSize, now);
    return { direction: this.targetDirection, isBoosting: false };
  }
  checkDanger(head, allSnakes) {
    let closestDanger = null;
    let closestDist = Infinity;
    for (const other of allSnakes) {
      if (other.id === this.snake.id || !other.isAlive) continue;
      const otherHead = other.segments[0]?.position;
      if (otherHead) {
        const dist = distance(head, otherHead);
        if (dist < this.DANGER_RADIUS && dist < closestDist) {
          closestDist = dist;
          closestDanger = otherHead;
        }
      }
      for (let i = 0; i < Math.min(other.segments.length, 30); i++) {
        const segment = other.segments[i];
        const dist = distance(head, segment.position);
        if (dist < this.DANGER_RADIUS * 0.7 && dist < closestDist) {
          closestDist = dist;
          closestDanger = segment.position;
        }
      }
    }
    if (closestDanger) {
      const awayAngle = Math.atan2(
        head.y - closestDanger.y,
        head.x - closestDanger.x
      );
      return awayAngle + (Math.random() - 0.5) * 0.5;
    }
    return null;
  }
  findNearestPowerUp(head, powerUps) {
    let nearest = null;
    let nearestDist = this.POWERUP_SEARCH_RADIUS;
    for (const powerUp of powerUps.values()) {
      const dist = distance(head, powerUp.position);
      if (dist < nearestDist) {
        nearestDist = dist;
        nearest = powerUp.position;
      }
    }
    return nearest;
  }
  findBestFood(head, foods) {
    let bestFood = null;
    let bestScore = -Infinity;
    for (const food of foods.values()) {
      const dist = distance(head, food.position);
      if (dist > this.FOOD_SEARCH_RADIUS) continue;
      const score = food.value / (dist + 1) * 100;
      const bonus = food.type === "snake_remains" ? 2 : 1;
      if (score * bonus > bestScore) {
        bestScore = score * bonus;
        bestFood = food;
      }
    }
    return bestFood?.position ?? null;
  }
  wander(head, worldSize, now) {
    if (now - this.wanderChangeTime > 2e3 + Math.random() * 3e3) {
      this.wanderAngle += (Math.random() - 0.5) * Math.PI * 0.5;
      this.wanderChangeTime = now;
    }
    let direction = this.targetDirection + (Math.random() - 0.5) * 0.1;
    const wallMargin = this.WALL_AVOID_DISTANCE;
    if (head.x < wallMargin) {
      direction = this.smoothTurn(direction, 0);
    } else if (head.x > worldSize.width - wallMargin) {
      direction = this.smoothTurn(direction, Math.PI);
    }
    if (head.y < wallMargin) {
      direction = this.smoothTurn(direction, Math.PI / 2);
    } else if (head.y > worldSize.height - wallMargin) {
      direction = this.smoothTurn(direction, -Math.PI / 2);
    }
    return direction;
  }
  smoothTurn(current, target) {
    const diff = this.normalizeAngle(target - current);
    return current + diff * 0.3;
  }
  normalizeAngle(angle) {
    while (angle > Math.PI) angle -= Math.PI * 2;
    while (angle < -Math.PI) angle += Math.PI * 2;
    return angle;
  }
  getDirectionTo(from, to) {
    return Math.atan2(to.y - from.y, to.x - from.x);
  }
};

// server/src/game/BotManager.ts
var BotManager = class {
  bots = /* @__PURE__ */ new Map();
  paused = false;
  setPaused(v) {
    this.paused = v;
  }
  usedNames = /* @__PURE__ */ new Set();
  createSnakeCallback;
  removePlayerCallback;
  getSnakesCallback;
  getFoodsCallback;
  getPowerUpsCallback;
  getWorldSizeCallback;
  updateInputCallback;
  constructor(createSnake, removePlayer, getSnakes, getFoods, getPowerUps, getWorldSize, updateInput) {
    this.createSnakeCallback = createSnake;
    this.removePlayerCallback = removePlayer;
    this.getSnakesCallback = getSnakes;
    this.getFoodsCallback = getFoods;
    this.getPowerUpsCallback = getPowerUps;
    this.getWorldSizeCallback = getWorldSize;
    this.updateInputCallback = updateInput;
  }
  initialize() {
    __QUIET || console.log(`\u{1F916} Spawning ${GAME_CONFIG.BOT_COUNT} bots...`);
    for (let i = 0; i < GAME_CONFIG.BOT_COUNT; i++) {
      this.spawnBot();
    }
  }
  getRandomBotName() {
    const availableNames = BOT_NAMES.filter((n) => !this.usedNames.has(n));
    if (availableNames.length === 0) {
      return `Bot${Math.floor(Math.random() * 1e3)}`;
    }
    const name = availableNames[Math.floor(Math.random() * availableNames.length)];
    this.usedNames.add(name);
    return name;
  }
  getRandomSkin() {
    return {
      pattern: SKIN_PATTERNS[Math.floor(Math.random() * SKIN_PATTERNS.length)],
      colorIndex: Math.floor(Math.random() * SKIN_COLORS.length)
    };
  }
  spawnBot() {
    const id = `bot_${generateId()}`;
    const name = this.getRandomBotName();
    const skin = this.getRandomSkin();
    const snake = this.createSnakeCallback(id, name, skin, true);
    const ai = new BotAI(snake);
    const botPlayer = {
      id,
      snake,
      ai,
      respawnTimer: null
    };
    this.bots.set(id, botPlayer);
    __QUIET || console.log(`\u{1F916} Bot spawned: ${name}`);
  }
  update() {
    if (this.paused) return;
    const allSnakes = this.getSnakesCallback();
    const foods = this.getFoodsCallback();
    const powerUps = this.getPowerUpsCallback();
    const worldSize = this.getWorldSizeCallback();
    for (const bot of this.bots.values()) {
      if (!bot.snake.isAlive) {
        if (!bot.respawnTimer) {
          bot.respawnTimer = setTimeout(() => {
            bot.respawnTimer = null;
            if (!this.paused) this.respawnBot(bot.id);
          }, GAME_CONFIG.BOT_RESPAWN_DELAY);
        }
        continue;
      }
      const decision = bot.ai.update(allSnakes, foods, powerUps, worldSize);
      this.updateInputCallback(bot.id, decision.direction, decision.isBoosting);
    }
  }
  respawnBot(botId) {
    const bot = this.bots.get(botId);
    if (!bot) return;
    if (bot.respawnTimer) {
      clearTimeout(bot.respawnTimer);
      bot.respawnTimer = null;
    }
    this.usedNames.delete(bot.snake.name);
    this.removePlayerCallback(bot.id);
    this.bots.delete(botId);
    this.spawnBot();
  }
  onBotDeath(botId) {
    const bot = this.bots.get(botId);
    if (bot && !bot.respawnTimer) {
      bot.respawnTimer = setTimeout(() => {
        const b = this.bots.get(botId);
        if (b) b.respawnTimer = null;
        if (!this.paused) this.respawnBot(botId);
      }, GAME_CONFIG.BOT_RESPAWN_DELAY);
    }
  }
  getBotIds() {
    return Array.from(this.bots.keys());
  }
  isBot(id) {
    return this.bots.has(id);
  }
  cleanup() {
    for (const bot of this.bots.values()) {
      if (bot.respawnTimer) {
        clearTimeout(bot.respawnTimer);
      }
    }
    this.bots.clear();
    this.usedNames.clear();
  }
};

// server/src/game/GameServer.ts
var GameServer = class _GameServer {
  static instance;
  players = /* @__PURE__ */ new Map();
  foods = /* @__PURE__ */ new Map();
  powerUps = /* @__PURE__ */ new Map();
  tick = 0;
  gameLoop = null;
  powerUpSpawnTimer = null;
  isRunning = false;
  botManager = null;
  botManagerInit = false;
  /* 2核2G 优化：广播由游戏主循环「顺带」触发，不再单独开一个 30Hz 定时器。
   * 原来 GameServer.update() 跑一遍物理、SocketHandler 又自己 setInterval 跑一遍
   * 序列化 + 遍历，等于每个 tick 把整个世界算/序列化两次。合并后只算一次。 */
  onTick = null;
  worldSize = {
    width: GAME_CONFIG.WORLD_WIDTH,
    height: GAME_CONFIG.WORLD_HEIGHT
  };
  constructor() {
  }
  static getInstance() {
    if (!_GameServer.instance) {
      _GameServer.instance = new _GameServer();
    }
    return _GameServer.instance;
  }
  start() {
    if (this.isRunning) return;
    this.isRunning = true;
    if (this.botManagerInit) {
      this.resumeTimers();
      return;
    }
    this.spawnInitialFood();
    this.botManager = new BotManager(
      (id, name, skin, isBot) => this.addPlayer(id, name, skin, isBot),
      (id) => this.removePlayer(id),
      () => Array.from(this.players.values()).map((p) => p.snake),
      () => this.foods,
      () => this.powerUps,
      () => this.worldSize,
      (id, dir, boost) => this.updatePlayerInput(id, dir, boost)
    );
    this.botManager.initialize();
    this.botManagerInit = true;
    this.resumeTimers();
    __QUIET || console.log("\u{1F3AE} Game loop started");
  }
  resumeTimers() {
    this.botManager?.setPaused(false);
    const tickInterval = 1e3 / GAME_CONFIG.SERVER_TICK_RATE;
    this.gameLoop = setInterval(() => this.update(), tickInterval);
    this.powerUpSpawnTimer = setInterval(
      () => this.spawnPowerUp(),
      GAME_CONFIG.POWERUP_SPAWN_INTERVAL
    );
  }
  /** 2核2G：没人玩时彻底停掉定时器，但保留世界状态，回来不用重新开局 */
  pause() {
    this.isRunning = false;
    if (this.gameLoop) {
      clearInterval(this.gameLoop);
      this.gameLoop = null;
    }
    if (this.powerUpSpawnTimer) {
      clearInterval(this.powerUpSpawnTimer);
      this.powerUpSpawnTimer = null;
    }
    this.botManager?.setPaused(true);
    __QUIET || console.log("\u{1F4A4} Game loop paused (idle)");
  }
  isActive() {
    return this.isRunning;
  }
  stop() {
    this.pause();
    this.players.clear();
    this.foods.clear();
    this.powerUps.clear();
    this.botManagerInit = false;
    this.botManager = null;
    __QUIET || console.log("\u{1F6D1} Game loop stopped");
  }
  // ============ PLAYER MANAGEMENT ============
  addPlayer(id, name, skin, isBot = false) {
    const spawnPos = this.getRandomSpawnPosition();
    const actualSkin = skin ?? {
      pattern: SKIN_PATTERNS[Math.floor(Math.random() * SKIN_PATTERNS.length)],
      colorIndex: Math.floor(Math.random() * SKIN_COLORS.length)
    };
    const colorData = SKIN_COLORS[actualSkin.colorIndex] ?? SKIN_COLORS[0];
    const snake = {
      id,
      name: name.substring(0, 15) || `Player${id.substring(0, 4)}`,
      segments: this.createInitialSegments(spawnPos),
      direction: Math.random() * Math.PI * 2,
      speed: GAME_CONFIG.INITIAL_SNAKE_SPEED,
      color: colorData.primary,
      gradientColor: colorData.secondary,
      score: 0,
      isAlive: true,
      isBoosting: false,
      skin: actualSkin,
      isBot
    };
    const player = {
      id,
      name: snake.name,
      snake,
      activePowerUps: [],
      lastInput: { direction: snake.direction, isBoosting: false },
      isBot
    };
    this.players.set(id, player);
    __QUIET || console.log(`\u2705 ${isBot ? "Bot" : "Player"} joined: ${snake.name} (${id})`);
    return snake;
  }
  removePlayer(id) {
    const player = this.players.get(id);
    if (player) {
      this.dropSnakeAsFood(player.snake);
      this.players.delete(id);
      __QUIET || console.log(`\u274C Player left: ${player.name} (${id})`);
    }
  }
  updatePlayerInput(id, direction, isBoosting) {
    const player = this.players.get(id);
    if (player && player.snake.isAlive) {
      player.lastInput = { direction, isBoosting };
    }
  }
  respawnPlayer(id, name, skin) {
    const player = this.players.get(id);
    if (!player) return null;
    const spawnPos = this.getRandomSpawnPosition();
    if (skin) {
      player.snake.skin = skin;
      const colorData = SKIN_COLORS[skin.colorIndex] ?? SKIN_COLORS[0];
      player.snake.color = colorData.primary;
      player.snake.gradientColor = colorData.secondary;
    }
    player.snake.segments = this.createInitialSegments(spawnPos);
    player.snake.direction = Math.random() * Math.PI * 2;
    player.snake.score = 0;
    player.snake.isAlive = true;
    player.snake.isBoosting = false;
    player.snake.name = name.substring(0, 15) || player.name;
    player.activePowerUps = [];
    __QUIET || console.log(`\u{1F504} Player respawned: ${player.snake.name}`);
    return player.snake;
  }
  getPlayerCount() {
    return this.players.size;
  }
  // ============ GAME UPDATE ============
  update() {
    this.tick++;
    if (this.botManager) {
      this.botManager.update();
    }
    for (const player of this.players.values()) {
      if (!player.snake.isAlive) continue;
      const targetDir = player.lastInput.direction;
      const currentDir = player.snake.direction;
      let diff = targetDir - currentDir;
      while (diff <= -Math.PI) diff += Math.PI * 2;
      while (diff > Math.PI) diff -= Math.PI * 2;
      const TURN_SPEED = Math.PI / 8;
      if (Math.abs(diff) < TURN_SPEED) {
        player.snake.direction = targetDir;
      } else {
        player.snake.direction += Math.sign(diff) * TURN_SPEED;
      }
      player.snake.direction = (player.snake.direction + Math.PI * 2) % (Math.PI * 2);
      player.snake.isBoosting = player.lastInput.isBoosting;
      this.updatePlayerPowerUps(player);
      this.moveSnake(player);
      this.checkFoodCollision(player);
      this.checkPowerUpCollision(player);
    }
    this.checkSnakeCollisions();
    this.maintainFoodCount();
    const state = this.getGameState();
    const withLb = this.tick % 10 === 0;
    this.onTick?.(state, withLb ? this.getLeaderboard() : null, withLb);
  }
  moveSnake(player) {
    const snake = player.snake;
    const head = snake.segments[0];
    let speed = snake.speed;
    if (snake.isBoosting && snake.segments.length > 3) {
      speed *= GAME_CONFIG.BOOST_SPEED_MULTIPLIER;
      if (!this.hasActivePowerUp(player, "shield")) {
        if (this.tick % 5 === 0 && snake.segments.length > 3) {
          const lostSegment = snake.segments.pop();
          this.spawnFoodAt(lostSegment.position, 1, "normal");
        }
      }
    }
    if (this.hasActivePowerUp(player, "speed")) {
      speed *= 1.5;
    }
    const newHead = {
      x: head.position.x + Math.cos(snake.direction) * speed,
      y: head.position.y + Math.sin(snake.direction) * speed
    };
    newHead.x = (newHead.x % this.worldSize.width + this.worldSize.width) % this.worldSize.width;
    newHead.y = (newHead.y % this.worldSize.height + this.worldSize.height) % this.worldSize.height;
    for (let i = snake.segments.length - 1; i > 0; i--) {
      const segment = snake.segments[i];
      const target = snake.segments[i - 1];
      const dx = target.position.x - segment.position.x;
      const dy = target.position.y - segment.position.y;
      const dist = Math.sqrt(dx * dx + dy * dy);
      if (dist > GAME_CONFIG.SNAKE_SEGMENT_SPACING) {
        const ratio = GAME_CONFIG.SNAKE_SEGMENT_SPACING / dist;
        segment.position.x = target.position.x - dx * ratio;
        segment.position.y = target.position.y - dy * ratio;
      }
    }
    head.position = newHead;
  }
  checkFoodCollision(player) {
    const snake = player.snake;
    const head = snake.segments[0];
    const collectRadius = GAME_CONFIG.HEAD_COLLISION_RADIUS + (this.hasActivePowerUp(player, "magnet") ? 50 : 0);
    for (const [foodId, food] of this.foods) {
      const dx = head.position.x - food.position.x;
      const dy = head.position.y - food.position.y;
      if (Math.abs(dx) > 120 || Math.abs(dy) > 120) continue;
      const dist = Math.sqrt(dx * dx + dy * dy) || 1e-4;
      if (this.hasActivePowerUp(player, "magnet") && dist < 100) {
        const magnetSpeed = 3;
        food.position.x += dx / dist * magnetSpeed;
        food.position.y += dy / dist * magnetSpeed;
      }
      if (dist < collectRadius + food.radius) {
        snake.score += food.value;
        const lastSegment = snake.segments[snake.segments.length - 1];
        snake.segments.push({
          position: { ...lastSegment.position },
          radius: GAME_CONFIG.SNAKE_SEGMENT_RADIUS
        });
        this.foods.delete(foodId);
      }
    }
  }
  checkPowerUpCollision(player) {
    const snake = player.snake;
    const head = snake.segments[0];
    for (const [powerUpId, powerUp] of this.powerUps) {
      const dist = distance(head.position, powerUp.position);
      if (dist < GAME_CONFIG.HEAD_COLLISION_RADIUS + powerUp.radius) {
        player.activePowerUps.push({
          type: powerUp.type,
          expiresAt: Date.now() + powerUp.duration
        });
        this.powerUps.delete(powerUpId);
        __QUIET || console.log(`\u26A1 ${player.name} collected ${powerUp.type}`);
      }
    }
  }
  checkSnakeCollisions() {
    const playersArray = Array.from(this.players.values());
    for (const player of playersArray) {
      if (!player.snake.isAlive) continue;
      if (this.hasActivePowerUp(player, "shield")) continue;
      const head = player.snake.segments[0];
      for (const other of playersArray) {
        if (!other.snake.isAlive) continue;
        if (player.id === other.id) continue;
        const startIndex = 3;
        const maxSeg = Math.min(other.snake.segments.length, 64);
        for (let i = startIndex; i < maxSeg; i++) {
          const segment = other.snake.segments[i];
          const dx = head.position.x - segment.position.x;
          const dy = head.position.y - segment.position.y;
          if (Math.abs(dx) > 28 || Math.abs(dy) > 28) continue;
          const dist = Math.sqrt(dx * dx + dy * dy);
          if (dist < GAME_CONFIG.HEAD_COLLISION_RADIUS + segment.radius * 0.8) {
            this.killPlayer(player, other);
            break;
          }
        }
        if (!player.snake.isAlive) break;
      }
    }
  }
  killPlayer(player, killer) {
    player.snake.isAlive = false;
    this.dropSnakeAsFood(player.snake);
    killer.snake.score += Math.floor(player.snake.score * 0.5);
    __QUIET || console.log(`\u{1F480} ${player.name} killed by ${killer.name}`);
  }
  // ============ SPAWNING ============
  getRandomSpawnPosition() {
    const margin = 200;
    return {
      x: margin + Math.random() * (this.worldSize.width - margin * 2),
      y: margin + Math.random() * (this.worldSize.height - margin * 2)
    };
  }
  createInitialSegments(startPos) {
    const segments = [];
    const direction = Math.random() * Math.PI * 2;
    for (let i = 0; i < GAME_CONFIG.INITIAL_SNAKE_LENGTH; i++) {
      segments.push({
        position: {
          x: startPos.x - Math.cos(direction) * i * GAME_CONFIG.SNAKE_SEGMENT_SPACING,
          y: startPos.y - Math.sin(direction) * i * GAME_CONFIG.SNAKE_SEGMENT_SPACING
        },
        radius: GAME_CONFIG.SNAKE_SEGMENT_RADIUS
      });
    }
    return segments;
  }
  spawnInitialFood() {
    for (let i = 0; i < GAME_CONFIG.FOOD_COUNT; i++) {
      this.spawnFood();
    }
    __QUIET || console.log(`\u{1F34E} Spawned ${GAME_CONFIG.FOOD_COUNT} food items`);
  }
  spawnFood() {
    const position = this.getRandomSpawnPosition();
    const radius = GAME_CONFIG.FOOD_RADIUS_MIN + Math.random() * (GAME_CONFIG.FOOD_RADIUS_MAX - GAME_CONFIG.FOOD_RADIUS_MIN);
    const value = GAME_CONFIG.FOOD_VALUE_MIN + Math.floor(Math.random() * (GAME_CONFIG.FOOD_VALUE_MAX - GAME_CONFIG.FOOD_VALUE_MIN + 1));
    this.spawnFoodAt(position, value, "normal", radius);
  }
  spawnFoodAt(position, value, type, radius) {
    const id = generateId();
    const food = {
      id,
      position: { ...position },
      radius: radius ?? GAME_CONFIG.FOOD_RADIUS_MIN + Math.random() * 5,
      color: randomColor(),
      value,
      type
    };
    this.foods.set(id, food);
  }
  maintainFoodCount() {
    const deficit = GAME_CONFIG.FOOD_COUNT - this.foods.size;
    for (let i = 0; i < Math.min(deficit, 10); i++) {
      this.spawnFood();
    }
  }
  dropSnakeAsFood(snake) {
    const dropRate = 3;
    for (let i = 0; i < snake.segments.length; i += dropRate) {
      const segment = snake.segments[i];
      const value = GAME_CONFIG.FOOD_VALUE_MAX * GAME_CONFIG.SNAKE_REMAINS_VALUE_MULTIPLIER;
      this.spawnFoodAt(segment.position, value, "snake_remains", 10);
    }
  }
  spawnPowerUp() {
    if (this.powerUps.size >= GAME_CONFIG.POWERUP_MAX_COUNT) return;
    const types = ["shield", "speed", "magnet", "slow_others"];
    const type = types[Math.floor(Math.random() * types.length)];
    const id = generateId();
    const powerUp = {
      id,
      position: this.getRandomSpawnPosition(),
      type,
      duration: GAME_CONFIG.POWERUP_DURATIONS[type],
      radius: GAME_CONFIG.POWERUP_RADIUS
    };
    this.powerUps.set(id, powerUp);
    __QUIET || console.log(`\u26A1 Spawned ${type} power-up`);
  }
  // ============ POWER-UP HELPERS ============
  updatePlayerPowerUps(player) {
    const now = Date.now();
    player.activePowerUps = player.activePowerUps.filter((p) => p.expiresAt > now);
    if (this.hasActivePowerUp(player, "slow_others")) {
      for (const other of this.players.values()) {
        if (other.id !== player.id && other.snake.isAlive) {
          other.snake.speed = GAME_CONFIG.INITIAL_SNAKE_SPEED * 0.5;
        }
      }
    } else {
      for (const other of this.players.values()) {
        if (!this.isSlowedByOther(other)) {
          other.snake.speed = GAME_CONFIG.INITIAL_SNAKE_SPEED;
        }
      }
    }
  }
  hasActivePowerUp(player, type) {
    return player.activePowerUps.some((p) => p.type === type);
  }
  isSlowedByOther(player) {
    for (const other of this.players.values()) {
      if (other.id !== player.id && this.hasActivePowerUp(other, "slow_others")) {
        return true;
      }
    }
    return false;
  }
  // ============ STATE ============
  getGameState() {
    const players = [];
    for (const player of this.players.values()) {
      player.snake.activePowerUps = player.activePowerUps.filter((p) => p.expiresAt > Date.now()).map((p) => ({ type: p.type, expiresAt: p.expiresAt }));
      players.push([player.id, player.snake]);
    }
    return {
      players,
      foods: Array.from(this.foods.entries()),
      powerUps: Array.from(this.powerUps.entries()),
      worldSize: this.worldSize,
      tick: this.tick
    };
  }
  getLeaderboard() {
    const entries = [];
    for (const player of this.players.values()) {
      entries.push({
        id: player.id,
        name: player.snake.name,
        score: player.snake.score,
        length: player.snake.segments.length
      });
    }
    return entries.sort((a, b) => b.score - a.score).slice(0, GAME_CONFIG.LEADERBOARD_SIZE);
  }
  getPlayer(id) {
    return this.players.get(id);
  }
};

// server/src/network/SocketHandler.ts
var AOI = 950;
var MAX_OTHER_SEGS = 48;
var MAX_SELF_SEGS = 160;
var SocketHandler = class {
  io;
  gameServer;
  notifiedDeaths = /* @__PURE__ */ new Set();
  constructor(io, gameServer) {
    this.io = io;
    this.gameServer = gameServer;
    this.setupConnectionHandlers();
    this.gameServer.onTick = (state, leaderboard, withLeaderboard) => this.broadcast(state, leaderboard, withLeaderboard);
  }
  setupConnectionHandlers() {
    this.io.on("connection", (socket) => {
      __QUIET || console.log(`\u{1F50C} Client connected: ${socket.id}`);
      socket.on("player:join", (data) => {
        const snake = this.gameServer.addPlayer(socket.id, data.name, data.skin, false);
        socket.emit("game:joined", {
          playerId: socket.id,
          worldSize: { width: GAME_CONFIG.WORLD_WIDTH, height: GAME_CONFIG.WORLD_HEIGHT }
        });
        socket.emit("game:state", this.gameServer.getGameState());
        socket.emit("game:leaderboard", this.gameServer.getLeaderboard());
        __QUIET || console.log(`\u{1F3AE} ${snake.name} joined the game`);
      });
      socket.on("player:input", (data) => {
        this.gameServer.updatePlayerInput(socket.id, data.direction, data.isBoosting);
      });
      socket.on("snake:ping", (t, ack) => {
        if (typeof ack === "function") ack(t);
      });
      socket.on("player:respawn", (data) => {
        const snake = this.gameServer.respawnPlayer(socket.id, data.name, data.skin);
        if (snake) {
          socket.emit("game:joined", {
            playerId: socket.id,
            worldSize: { width: GAME_CONFIG.WORLD_WIDTH, height: GAME_CONFIG.WORLD_HEIGHT }
          });
        }
      });
      socket.on("disconnect", () => {
        this.gameServer.removePlayer(socket.id);
        __QUIET || console.log(`\u{1F50C} Client disconnected: ${socket.id}`);
      });
    });
  }
  /** 世界是环绕的：跨边界时取较短的那段距离 */
  near(p, c, W, H) {
    let dx = Math.abs(p.x - c.x);
    let dy = Math.abs(p.y - c.y);
    if (dx > W / 2) dx = W - dx;
    if (dy > H / 2) dy = H - dy;
    return dx < AOI && dy < AOI;
  }
  liteSnake(s, maxSeg) {
    const segs = s.segments.slice(0, maxSeg).map((g) => ({
      position: { x: Math.round(g.position.x), y: Math.round(g.position.y) },
      radius: g.radius
    }));
    return { ...s, segments: segs, direction: Math.round(s.direction * 100) / 100 };
  }
  liteFood(f) {
    return { ...f, position: { x: Math.round(f.position.x), y: Math.round(f.position.y) } };
  }
  forPlayer(full, center, selfId) {
    const W = full.worldSize.width, H = full.worldSize.height;
    const foods = [];
    if (center) {
      for (const [id, f] of full.foods) {
        if (this.near(f.position, center, W, H)) foods.push([id, this.liteFood(f)]);
      }
    }
    const powerUps = [];
    if (center) {
      for (const [id, p] of full.powerUps) {
        if (this.near(p.position, center, W, H)) {
          powerUps.push([id, { ...p, position: { x: Math.round(p.position.x), y: Math.round(p.position.y) } }]);
        }
      }
    }
    const players = full.players.map(([id, s]) => [
      id,
      this.liteSnake(s, id === selfId ? MAX_SELF_SEGS : MAX_OTHER_SEGS)
    ]);
    return {
      players,
      foods,
      powerUps,
      worldSize: full.worldSize,
      tick: full.tick
    };
  }
  broadcast(state, leaderboard, withLeaderboard) {
    const sockets = this.io.of("/").sockets;
    for (const [sid, socket] of sockets) {
      const player = this.gameServer.getPlayer(sid);
      const head = player && player.snake.isAlive && player.snake.segments.length ? player.snake.segments[0].position : null;
      socket.emit("game:state", this.forPlayer(state, head, sid));
    }
    if (withLeaderboard && leaderboard) this.io.emit("game:leaderboard", leaderboard);
    for (const [playerId, snake] of state.players) {
      if (!snake.isAlive) {
        if (this.notifiedDeaths.has(playerId)) continue;
        this.notifiedDeaths.add(playerId);
        const socket = this.io.sockets.sockets.get(playerId);
        if (socket) socket.emit("player:died", { killerId: null, killerName: null, score: snake.score });
      } else if (this.notifiedDeaths.has(playerId)) {
        this.notifiedDeaths.delete(playerId);
      }
    }
  }
  stop() {
    this.gameServer.onTick = null;
  }
};

// snake-entry.ts
var LOW_MEM = {
  SERVER_TICK_RATE: 20,
  // 物理 / 广播同频，保持画面顺滑
  BOT_COUNT: 2,
  // 5 → 2（原低配版 3），少一条蛇少一整串段
  FOOD_COUNT: 100,
  // 300 → 100（原低配版 180）
  BOT_DECISION_INTERVAL: 300,
  // 100 → 300 ms
  POWERUP_MAX_COUNT: 4,
  POWERUP_SPAWN_INTERVAL: 2e4
};
var FULL = process.env.SNAKE_FULL === "1";
if (!FULL) {
  Object.assign(GAME_CONFIG, LOW_MEM);
}
var attached = false;
function attachSnake(httpServer) {
  if (attached) return null;
  attached = true;
  const io = new import_socket.Server(httpServer, {
    cors: { origin: true, credentials: true },
    // ★ 原来 polling 优先：每个上行包都可能是一次 HTTP 请求。
    //   改成 WebSocket 优先，一条长连接双向跑；反代不支持时才退回 polling。
    transports: ["websocket", "polling"],
    perMessageDeflate: false,
    pingTimeout: 45e3,
    pingInterval: 3e4,
    maxHttpBufferSize: 5e5,
    allowEIO3: true
  });
  const gameServer = GameServer.getInstance();
  const handler = new SocketHandler(io, gameServer);
  if (FULL) gameServer.start();
  const IDLE_MS = Math.max(1e3, parseInt(process.env.SNAKE_IDLE_MS || "5000", 10));
  let live = 0;
  let idleTimer = null;
  function wake() {
    if (idleTimer) {
      clearTimeout(idleTimer);
      idleTimer = null;
    }
    if (!gameServer.isActive()) gameServer.start();
  }
  function scheduleSleep() {
    if (idleTimer) clearTimeout(idleTimer);
    idleTimer = setTimeout(() => {
      idleTimer = null;
      if (live === 0 && io.of("/").sockets.size === 0) gameServer.pause();
    }, IDLE_MS);
  }
  io.on("connection", (socket) => {
    live++;
    wake();
    socket.on("disconnect", () => {
      live = Math.max(0, live - 1);
      if (live === 0) scheduleSleep();
    });
  });
  if (!FULL) {
    __QUIET || console.log(`  \u26A1 \u8D2A\u5403\u86C7\u6D41\u7545\u6A21\u5F0F\uFF1A${GAME_CONFIG.SERVER_TICK_RATE}Hz / ${GAME_CONFIG.BOT_COUNT} bot / ${GAME_CONFIG.FOOD_COUNT} \u98DF\u7269 / \u89C6\u53E3\u88C1\u526A\u5E7F\u64AD / \u7A7A\u95F2 ${IDLE_MS / 1e3}s \u4F11\u7720`);
  }
  return { io, gameServer, handler };
}
// Annotate the CommonJS export names for ESM import in node:
0 && (module.exports = {
  attachSnake
});
