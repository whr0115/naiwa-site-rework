/**
 * 五子棋应用主入口
 *
 * 【二改】棋子换成三张人物照片的圆脸：
 *   · 三张脸各出黑底 / 白底两版（黑底算黑棋、白底算白棋，外圈纯色一眼可分）
 *   · 玩家点一张当自己；AI（或双人模式的对方）从剩下两张里自动挑一张
 *   · 玩家执黑 → 自己的脸用黑底、对手用白底；执白则反过来
 *   · 图片没加载出来时先回退 pieces/black.png / white.png，再不行画回渐变圆子
 * 想换脑袋：同名覆盖三张原始照片并重跑生成脚本，或直接替换
 * gomoku/pieces/face-1~3-black/white.png。详细见同目录 README.md。
 */
const FACE_SRC = {
    1: { black: 'pieces/face-1-black.png', white: 'pieces/face-1-white.png' },
    2: { black: 'pieces/face-2-black.png', white: 'pieces/face-2-white.png' },
    3: { black: 'pieces/face-3-black.png', white: 'pieces/face-3-white.png' }
};
const FALLBACK_SRC = { black: 'pieces/black.png', white: 'pieces/white.png' };
// 三张脸按 1 / 2 / 3 顺序对应的名字；要改名字只改这里
const FACE_LABELS = { 1: '孙鹏玲', 2: '张悦', 3: '陈富国' };
const PIECE_IMG_SCALE = 1.12;  // 圆脸要看得清：比格子略大一圈（1.0 = 刚好 34px）

/* ---- AI 温和削弱 ----
 * 默认搜索深度 3 → 2，且有一定概率不选最优、改挑靠前的次优点。
 * 想调难度只改这两个数：AI_DEPTH / AI_SOFT_RATE（0 = 完全不防水）。 */
const AI_DEPTH = 2;
const AI_SOFT_RATE = 0.3;

class GomokuApp {
    constructor() {
        this.canvas = document.getElementById('board');
        this.ctx = this.canvas.getContext('2d');
        this.game = new GomokuGame(15);
        this.ai = new GomokuAI(AI_DEPTH);
        this.aiEasy = new GomokuAI(1);      // 「对战机器人·入门」用更弱的 AI

        this.cellSize = 40;
        this.padding = 20;
        this.pieceRadius = 17;

        this.mode = 'pvp'; // 'pvp' or 'pve'
        this.playerColor = 'black';
        this.aiThinking = false;
        this._reported = false;        // 一局只上报一次结果，防重复计数

        // 三张圆脸：玩家选一张，对手（AI / 双人对方）从剩下两张里挑一张
        this.facePlayer = 1;
        this.faceOpponent = 2;
        this.faceImgs = {};        // faceIdx -> { black: Image, white: Image }
        this.pieceImages = {};     // 'black' / 'white' -> 当前该用的那张图

        // 缓存棋盘背景
        this.boardCache = null;

        this.init();
    }

    init() {
        this.setupCanvas();
        this.loadSettings();
        this.pickOpponentFace();
        this.bindEvents();
        this.createBoardCache();
        this.loadFaceImages();
        this.syncFaceUI();
        this.draw();
        this.updateStatus();      // 初始状态栏也按当前选中的脸写名字（含 localStorage 恢复）
    }

    /** 预加载 3 张脸 × 黑白 2 版 = 6 张；每张到位重画一次，缺失回退到旧棋子图 */
    loadFaceImages() {
        var self = this;
        Object.keys(FACE_SRC).forEach(function (idx) {
            self.faceImgs[idx] = {};
            Object.keys(FACE_SRC[idx]).forEach(function (color) {
                var img = new Image();
                img.onload = function () {
                    self.applyFaces();
                    if (self.boardCache) self.draw();
                };
                img.onerror = function () {
                    // 单张缺失：退到原来那张纯色棋子图，再不行 drawPiece 会画渐变圆子
                    var fb = new Image();
                    fb.onload = function () {
                        self.faceImgs[idx][color] = fb;
                        self.applyFaces();
                        if (self.boardCache) self.draw();
                    };
                    fb.src = FALLBACK_SRC[color];
                };
                img.src = FACE_SRC[idx][color];
                self.faceImgs[idx][color] = img;
            });
        });
        this.applyFaces();
    }

    /** AI / 对方从「玩家没选的那两张」里随机挑一张 */
    pickOpponentFace() {
        var rest = [1, 2, 3].filter(function (i) { return i !== this.facePlayer; }, this);
        this.faceOpponent = rest[Math.floor(Math.random() * rest.length)];
    }

    /** 按执子颜色，把黑棋 / 白棋各自指向对应的圆脸图 */
    applyFaces() {
        var blackFace = this.playerColor === 'black' ? this.facePlayer : this.faceOpponent;
        var whiteFace = this.playerColor === 'black' ? this.faceOpponent : this.facePlayer;
        this.pieceImages.black = this.faceImgs[blackFace] && this.faceImgs[blackFace].black;
        this.pieceImages.white = this.faceImgs[whiteFace] && this.faceImgs[whiteFace].white;
    }

    /** 玩家点了一张脸：记下、让对手重挑、刷新选中态与棋盘 */
    chooseFace(idx) {
        idx = Number(idx);
        if (!FACE_SRC[idx]) return;
        this.facePlayer = idx;
        this.pickOpponentFace();
        this.saveSettings();
        this.applyFaces();
        this.syncFaceUI();
        if (!this.game.gameOver) this.updateStatus();   // 换脸后状态栏名字跟着变
        if (this.boardCache) this.draw();
    }

    /** 这一局黑棋 / 白棋各对应哪张脸 → 直接返回名字。
     *  玩家执黑：黑=自己选的，白=对手；执白则对调。 */
    faceNameFor(color) {
        const blackFace = this.playerColor === 'black' ? this.facePlayer : this.faceOpponent;
        const whiteFace = this.playerColor === 'black' ? this.faceOpponent : this.facePlayer;
        return color === 'black' ? FACE_LABELS[blackFace] : FACE_LABELS[whiteFace];
    }

    /** 同步选择区的按钮高亮和「对手用哪张」提示 */
    syncFaceUI() {
        var self = this;
        document.querySelectorAll('.face-btn').forEach(function (b) {
            var on = Number(b.dataset.face) === self.facePlayer;
            b.classList.toggle('active', on);
            b.setAttribute('aria-pressed', on ? 'true' : 'false');
        });
        var el = document.getElementById('faceOpponent');
        if (el) {
            el.innerHTML = '对手用：<img src="' +
                FACE_SRC[self.faceOpponent].black + '" alt=""> ' + FACE_LABELS[self.faceOpponent];
        }
        var note = document.getElementById('faceNote');
        if (note) note.textContent = '（对手从另外两张里自动挑一张）';
    }

    /**
     * 从localStorage加载设置
     */
    loadSettings() {
        try {
            const saved = localStorage.getItem('gomoku_settings');
            if (saved) {
                const settings = JSON.parse(saved);

                // 恢复AI难度
                if (settings.aiDifficulty) {
                    this.ai.setDepth(settings.aiDifficulty);
                    document.getElementById('aiDifficulty').value = settings.aiDifficulty;
                } else {
                    document.getElementById('aiDifficulty').value = String(AI_DEPTH);
                }

                // 恢复玩家颜色
                if (settings.playerColor) {
                    this.playerColor = settings.playerColor;
                    document.getElementById('playerColor').value = settings.playerColor;
                }

                // 恢复上次选的圆脸
                if (settings.facePlayer && FACE_SRC[settings.facePlayer]) {
                    this.facePlayer = Number(settings.facePlayer);
                }
            }
        } catch (e) {
            console.log('Failed to load settings:', e);
        }
    }

    /**
     * 保存设置到localStorage
     */
    saveSettings() {
        try {
            const settings = {
                aiDifficulty: parseInt(document.getElementById('aiDifficulty').value),
                playerColor: this.playerColor,
                facePlayer: this.facePlayer
            };
            localStorage.setItem('gomoku_settings', JSON.stringify(settings));
        } catch (e) {
            console.log('Failed to save settings:', e);
        }
    }

    /**
     * 预渲染棋盘背景（木纹+网格+星位），缓存为图像
     */
    createBoardCache() {
        const offscreen = document.createElement('canvas');
        offscreen.width = this.canvas.width;
        offscreen.height = this.canvas.height;
        const ctx = offscreen.getContext('2d');

        // 绘制木纹背景
        this.drawWoodTextureToContext(ctx, offscreen.width, offscreen.height);

        // 绘制网格线
        ctx.strokeStyle = '#5D4037';
        ctx.lineWidth = 1;

        for (let i = 0; i < this.game.size; i++) {
            const pos = this.padding + i * this.cellSize;

            // 横线
            ctx.beginPath();
            ctx.moveTo(this.padding, pos);
            ctx.lineTo(this.padding + (this.game.size - 1) * this.cellSize, pos);
            ctx.stroke();

            // 竖线
            ctx.beginPath();
            ctx.moveTo(pos, this.padding);
            ctx.lineTo(pos, this.padding + (this.game.size - 1) * this.cellSize);
            ctx.stroke();
        }

        // 绘制星位
        this.drawStarPointsToContext(ctx);

        this.boardCache = offscreen;
    }

    setupCanvas() {
        const boardSize = this.cellSize * (this.game.size - 1) + this.padding * 2;
        this.canvas.width = boardSize;
        this.canvas.height = boardSize;

        // 响应式调整
        this.resizeCanvas();
        window.addEventListener('resize', () => this.resizeCanvas());
    }

    resizeCanvas() {
        const container = this.canvas.parentElement;
        const maxSize = Math.min(container.clientWidth, window.innerHeight - 250);
        const boardSize = this.cellSize * (this.game.size - 1) + this.padding * 2;

        if (maxSize < boardSize) {
            const scale = maxSize / boardSize;
            this.canvas.style.width = `${maxSize}px`;
            this.canvas.style.height = `${maxSize}px`;
        } else {
            this.canvas.style.width = `${boardSize}px`;
            this.canvas.style.height = `${boardSize}px`;
        }
    }

    bindEvents() {
        // 棋盘点击
        this.canvas.addEventListener('click', (e) => this.handleBoardClick(e));

        // 模式切换
        document.querySelectorAll('.mode-btn').forEach(btn => {
            btn.addEventListener('click', () => this.switchMode(btn.dataset.mode));
        });

        // 选圆脸：点一张，AI / 对方从剩下两张里自动挑一张
        document.querySelectorAll('.face-btn').forEach(btn => {
            btn.addEventListener('click', () => this.chooseFace(btn.dataset.face));
        });

        // AI设置
        document.getElementById('aiDifficulty').addEventListener('change', (e) => {
            this.ai.setDepth(parseInt(e.target.value));
            this.aiEasy.setDepth(1);   // 入门档固定浅搜索
            this.saveSettings();
        });

        document.getElementById('playerColor').addEventListener('change', (e) => {
            this.playerColor = e.target.value;
            this.applyFaces();          // 执子颜色变了，黑白底要跟着对调
            this.saveSettings();
            this.restartGame();
        });

        // 悔棋
        document.getElementById('undoBtn').addEventListener('click', () => this.undoMove());

        // 重新开始
        document.getElementById('restartBtn').addEventListener('click', () => this.restartGame());

        // 模态框按钮
        document.getElementById('modalBtn').addEventListener('click', () => {
            document.getElementById('modal').style.display = 'none';
            this.restartGame();
        });
    }

    handleBoardClick(e) {
        if (this.game.gameOver || this.aiThinking) return;


        const rect = this.canvas.getBoundingClientRect();
        const scaleX = this.canvas.width / rect.width;
        const scaleY = this.canvas.height / rect.height;

        const x = (e.clientX - rect.left) * scaleX;
        const y = (e.clientY - rect.top) * scaleY;

        const col = Math.round((x - this.padding) / this.cellSize);
        const row = Math.round((y - this.padding) / this.cellSize);

        if (this.game.isValidMove(row, col)) {
            this.game.makeMove(row, col);
            this.draw();
            this.updateStatus();

            if (this.game.gameOver) {
                this.showGameOver();
            } else {
                // 离线版：两种模式对手都是 AI 机器人（没有真人匹配）
                this.aiMove();
            }
        }
    }

    async aiMove() {
        this.aiThinking = true;
        this.updateStatus(this.faceNameFor(this.game.currentPlayer) + ' 思考中…');

        // 使用setTimeout让UI有机会更新
        await new Promise(resolve => setTimeout(resolve, 100));

        // 两种模式对手都是 AI 机器人；入门档用浅一层搜索
        const engine = this.mode === 'pvp' ? this.aiEasy : this.ai;
        let move = engine.getBestMove(this.game);

        // 削弱：一部分回合不走最优，从评分靠前的候选里挑一个次优点。
        // 只在前 4 个候选里换，不会离谱到随便下在角落；也保留必要的防守感。
        if (move && Math.random() < AI_SOFT_RATE && typeof engine.getCandidateMoves === 'function') {
          const pool = engine.getCandidateMoves(this.game).slice(0, 4);
          const alt = pool.filter(p => p.row !== move.row || p.col !== move.col);
          if (alt.length) {
            const pick = alt[Math.floor(Math.random() * alt.length)];
            if (this.game.isValidMove(pick.row, pick.col)) move = pick;
          }
        }

        if (move) {
            this.game.makeMove(move.row, move.col);
            this.draw();
            this.updateStatus();

            if (this.game.gameOver) {
                this.showGameOver();
            }
        }

        this.aiThinking = false;
    }

    switchMode(mode) {
        this.mode = mode;

        // 更新按钮状态
        document.querySelectorAll('.mode-btn').forEach(btn => {
            btn.classList.toggle('active', btn.dataset.mode === mode);
        });

        // 显示/隐藏AI设置
        document.getElementById('aiSettings').style.display = mode === 'pve' ? 'flex' : 'none';
        this.syncFaceUI();

        this.restartGame();
    }

    undoMove() {
        if (this.aiThinking) return;

        if (this.mode === 'pve') {
            // 人机模式下悔两步（玩家和AI各一步）
            this.game.undoMove();
            this.game.undoMove();
        } else {
            this.game.undoMove();
        }

        this.draw();
        this.updateStatus();
    }

    restartGame() {
        this.game.init();
        this.aiThinking = false;
        this._reported = false;        // 新的一局允许再上报一次
        // 每开一局，AI / 对方重新从剩下两张里挑一张
        this.pickOpponentFace();
        this.applyFaces();
        this.syncFaceUI();
        this.draw();
        this.updateStatus();

        // 人机模式下，如果AI先手
        if (this.mode === 'pve' && this.playerColor === 'white') {
            this.aiMove();
        }
    }

    updateStatus(customMessage) {
        const status = document.getElementById('status');

        if (customMessage) {
            status.textContent = customMessage;
            status.className = 'status';
            return;
        }

        // 一律直呼名字：不写「黑方 / 白方」，也不写「AI / 你」
        if (this.game.gameOver) {
            if (this.game.winner === 'draw') {
                status.textContent = '平局！';
            } else {
                status.textContent = this.faceNameFor(this.game.winner) + ' 获胜！';
            }
        } else {
            status.textContent = '轮到 ' + this.faceNameFor(this.game.currentPlayer);
        }
        status.className = 'status';
    }

    showGameOver() {
        const modal = document.getElementById('modal');
        const title = document.getElementById('modalTitle');
        const message = document.getElementById('modalMessage');

        if (this.game.winner === 'draw') {
            title.textContent = '平局';
            message.textContent = '棋盘已满，不分胜负！';
        } else {
            // 结局只写名字：谁赢就写谁，不区分人机 / 双人，不出现「AI」「你」「黑方」「白方」
            title.textContent = this.faceNameFor(this.game.winner) + ' 获胜！';
            message.textContent = '精彩的一局，再来一盘？';
        }

        modal.style.display = 'flex';
        this.reportResult();
    }

    /** 一局结束上报一次：游玩人数 / 人机胜负 / 真人胜负 都在后台汇总。
     *  只带昵称（服务端按登录态取），不带真实姓名；没登录或接口失败都静默忽略。 */
    reportResult() {
        if (this._reported || !this.game.gameOver) return;
        this._reported = true;
        const winner = this.game.winner === 'black' || this.game.winner === 'white'
            ? this.game.winner : 'draw';
        const result = winner === 'draw' ? 'draw'
            : (winner === this.playerColor ? 'win' : 'lose');
        // 离线 APK 版：只写本机战绩，不上传
        try {
            var K='naiwa:offline-gomoku', d={};
            try{ d=JSON.parse(localStorage.getItem(K)||'{}'); }catch(e){}
            d.total=(d.total||0)+1;
            if(result==='win') d.win=(d.win||0)+1;
            else if(result==='lose') d.lose=(d.lose||0)+1;
            else d.draw=(d.draw||0)+1;
            localStorage.setItem(K,JSON.stringify(d));
            window.NAIWA_LOCAL_SCORE&&window.NAIWA_LOCAL_SCORE('五子棋',d.win||0,'累计胜局');
        } catch (e) {}
    }

    draw() {
        this.drawBoard();
        this.drawPieces();
        this.drawLastMove();
    }

    drawBoard() {
        // 直接使用缓存的棋盘背景
        if (this.boardCache) {
            this.ctx.drawImage(this.boardCache, 0, 0);
        }
    }

    /**
     * 绘制木纹到指定上下文（仅在创建缓存时调用一次）
     */
    drawWoodTextureToContext(ctx, width, height) {
        // 基础木色 - 更淡的颜色
        const gradient = ctx.createLinearGradient(0, 0, width, height);
        gradient.addColorStop(0, '#E8D4B8');
        gradient.addColorStop(0.3, '#DECCA8');
        gradient.addColorStop(0.6, '#E8D4B8');
        gradient.addColorStop(1, '#D8C4A0');

        ctx.fillStyle = gradient;
        ctx.fillRect(0, 0, width, height);

        // 添加木纹效果 - 使用固定模式，更淡的颜色
        ctx.save();
        ctx.globalAlpha = 0.06;  // 更淡的木纹

        // 使用固定的伪随机模式
        for (let i = 0; i < 40; i++) {
            // 固定的y位置，基于索引
            const y = (i * 17.3 + 5) % height;
            const waveHeight = 2 + (i % 5) * 0.6;

            ctx.beginPath();
            ctx.moveTo(0, y);

            for (let x = 0; x < width; x += 10) {
                ctx.lineTo(x, y + Math.sin(x * 0.02 + i * 0.5) * waveHeight);
            }

            ctx.strokeStyle = i % 2 === 0 ? '#A67B5B' : '#B8956E';
            ctx.lineWidth = 1 + (i % 3) * 0.3;
            ctx.stroke();
        }

        ctx.restore();

        // 添加边框效果
        ctx.save();
        ctx.strokeStyle = '#C9A86C';
        ctx.lineWidth = 2;
        ctx.strokeRect(1, 1, width - 2, height - 2);
        ctx.restore();
    }

    /**
     * 绘制星位到指定上下文
     */
    drawStarPointsToContext(ctx) {
        const starRadius = 4;

        // 15x15棋盘的星位
        const starPositions = [
            [3, 3], [3, 7], [3, 11],
            [7, 3], [7, 7], [7, 11],
            [11, 3], [11, 7], [11, 11]
        ];

        ctx.fillStyle = '#8B7355';

        for (const [row, col] of starPositions) {
            const x = this.padding + col * this.cellSize;
            const y = this.padding + row * this.cellSize;

            ctx.beginPath();
            ctx.arc(x, y, starRadius, 0, Math.PI * 2);
            ctx.fill();
        }
    }

    drawPieces() {
        const ctx = this.ctx;

        for (let row = 0; row < this.game.size; row++) {
            for (let col = 0; col < this.game.size; col++) {
                const piece = this.game.board[row][col];
                if (piece) {
                    this.drawPiece(row, col, piece);
                }
            }
        }
    }

    drawPiece(row, col, color) {
        const ctx = this.ctx;
        const x = this.padding + col * this.cellSize;
        const y = this.padding + row * this.cellSize;
        const radius = this.pieceRadius;

        ctx.save();

        // 棋子阴影（图片棋子同样吃这层阴影）
        ctx.shadowColor = 'rgba(0, 0, 0, 0.4)';
        ctx.shadowBlur = 6;
        ctx.shadowOffsetX = 3;
        ctx.shadowOffsetY = 3;

        // 【二改】优先画圆脸棋子：黑底 / 白底成品图原样贴到交叉点上
        var img = this.pieceImages && this.pieceImages[color];
        if (img && img.complete && img.naturalWidth > 0) {
            var d = radius * 2 * PIECE_IMG_SCALE;
            ctx.drawImage(img, x - d / 2, y - d / 2, d, d);
            ctx.restore();
            return;
        }

        // 图片缺失时的兜底：原来的渐变圆子
        if (color === 'black') {
            // 黑子渐变
            const gradient = ctx.createRadialGradient(
                x - radius * 0.3, y - radius * 0.3, 0,
                x, y, radius
            );
            gradient.addColorStop(0, '#4a4a4a');
            gradient.addColorStop(0.5, '#2a2a2a');
            gradient.addColorStop(1, '#1a1a1a');
            ctx.fillStyle = gradient;
        } else {
            // 白子渐变 - 毛玻璃效果
            const gradient = ctx.createRadialGradient(
                x - radius * 0.3, y - radius * 0.3, 0,
                x, y, radius
            );
            gradient.addColorStop(0, 'rgba(255, 255, 255, 0.95)');
            gradient.addColorStop(0.5, 'rgba(240, 240, 245, 0.9)');
            gradient.addColorStop(1, 'rgba(220, 220, 230, 0.85)');
            ctx.fillStyle = gradient;
        }

        // 绘制棋子主体
        ctx.beginPath();
        ctx.arc(x, y, radius, 0, Math.PI * 2);
        ctx.fill();

        // 添加高光效果（毛玻璃质感）
        ctx.shadowColor = 'transparent';

        const highlightGradient = ctx.createRadialGradient(
            x - radius * 0.4, y - radius * 0.4, 0,
            x - radius * 0.2, y - radius * 0.2, radius * 0.5
        );

        if (color === 'black') {
            highlightGradient.addColorStop(0, 'rgba(255, 255, 255, 0.25)');
            highlightGradient.addColorStop(1, 'rgba(255, 255, 255, 0)');
        } else {
            highlightGradient.addColorStop(0, 'rgba(255, 255, 255, 0.8)');
            highlightGradient.addColorStop(1, 'rgba(255, 255, 255, 0)');
        }

        ctx.fillStyle = highlightGradient;
        ctx.beginPath();
        ctx.arc(x, y, radius, 0, Math.PI * 2);
        ctx.fill();

        // 白子添加边框增强立体感
        if (color === 'white') {
            ctx.strokeStyle = 'rgba(180, 180, 190, 0.5)';
            ctx.lineWidth = 1;
            ctx.beginPath();
            ctx.arc(x, y, radius - 0.5, 0, Math.PI * 2);
            ctx.stroke();
        }

        ctx.restore();
    }

    drawLastMove() {
        if (this.game.history.length === 0) return;

        const lastMove = this.game.history[this.game.history.length - 1];
        const ctx = this.ctx;
        const x = this.padding + lastMove.col * this.cellSize;
        const y = this.padding + lastMove.row * this.cellSize;

        // 最后落子的小红点挪到棋子右上角，别盖住圆脸
        ctx.fillStyle = '#FF4444';
        ctx.beginPath();
        ctx.arc(x + this.pieceRadius * 0.78, y - this.pieceRadius * 0.78, 3.5, 0, Math.PI * 2);
        ctx.fill();
    }
}

// 启动应用
document.addEventListener('DOMContentLoaded', () => {
    window.app = new GomokuApp();
});
