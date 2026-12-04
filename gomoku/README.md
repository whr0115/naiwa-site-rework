# 五子棋 · 二改说明

> 本目录基于 **windoze/gomoku**（<https://github.com/windoze/gomoku>，作者 windoze / 徐辰）二次改造。
> **与原作者没有任何关系**：原作者未参与、未审阅、未授权、未背书本目录及整站的改动。
> 本目录不是原项目的官方版本、分支或续作。原项目代码与图标权利归原作者，按原许可证使用。
> 整站层面的完整来源与致谢见仓库根目录 `贡献名单.md`。

## 本站改了什么

1. 接进应用目录 **序号 03**（原来的课本、陈富国行动、反向跳一跳、小主页依次顺延为 04–07）
2. **棋子换成贪吃蛇那 3 张圆脸脑袋**：`snake/img/body-1~3.png` 各生成黑底 / 白底两版（共 6 张，放在 `pieces/face-*.png`），黑底算黑棋、白底算白棋，外圈纯色一眼可分
3. **玩家点一张当自己，AI（或双人模式的对方）从剩下两张里自动挑一张**；每开一局重挑一次。玩家执黑时自己的脸用黑底、对手用白底，执白则对调
4. 图片加载失败时先回退 `pieces/black.png` / `white.png`，再不行画回原来的渐变圆子，离线 / 拷漏文件也能玩
5. 去掉 5 处 `backdrop-filter` 毛玻璃，背景改不透明深色（与全站卡顿优化一致）
6. 接上整站的登录门禁、在线人数心跳、电脑端键位提示；右上角改成「← 返回目录」
7. Service Worker 只缓存 `/gomoku/` 自己这一层，不碰 `/api/` 与主站其它页面

本游戏是**回合制**，没有渲染帧循环，因此不占用「全站 30fps」的口径。

## 以后把脑袋改成各种各样的东西

**换照片**：覆盖 `snake/img/body-1.png` / `body-2.png` / `body-3.png`，然后重新生成 6 张棋子图
（仓库里 `tools/` 或部署说明附的生成脚本：圆形裁切 → 外套纯黑 / 纯白环 → 输出
`gomoku/pieces/face-N-black.png` / `face-N-white.png`）。原图本身是透明圆形 PNG，处理很轻。

**直接换成品**：覆盖下面 6 个文件即可，不用改任何代码：

| 文件 | 对应 |
| --- | --- |
| `gomoku/pieces/face-1-black.png` / `face-1-white.png` | 第 1 张脸 · 黑底 / 白底 |
| `gomoku/pieces/face-2-black.png` / `face-2-white.png` | 第 2 张脸 · 黑底 / 白底 |
| `gomoku/pieces/face-3-black.png` / `face-3-white.png` | 第 3 张脸 · 黑底 / 白底 |

- 方形画布、内容居中、圆外留一圈纯黑或纯白，棋盘上才分得出黑白；猫头、水果、表情包、班徽都行
- 尺寸随意，代码按格子（约 34px）等比绘到交叉点上，**不会裁成圆形**
- 想让棋子大一圈：改 `app.js` 顶部的 `PIECE_IMG_SCALE`（当前 `1.12`，让圆脸看得清；`1.0` 是刚好 34px）
- 想加第 4 张脸：改 `app.js` 顶部的 `FACE_SRC`、`pickOpponentFace()` 的数组，以及 `index.html` 里的 `.face-btn`，并同步 `sw.js` 的 `ASSETS`
- 换完**刷新一次页面**就生效（棋子图走网络优先缓存）；手机 PWA 若还显示旧图，再刷一次或清一次站点数据
- 选哪张脸会存进 `localStorage`（`gomoku_settings.facePlayer`），下次打开还是那张

## 上游原始说明

---

# 五子棋

一个支持双人对弈和AI对战的网页版五子棋游戏，可离线运行的PWA应用。

## 功能特性

- 15×15 标准棋盘，浅色木纹背景
- 黑白棋子带毛玻璃质感和阴影效果
- 行棋合法性检查，自动判断胜负
- 双人对弈模式（同一设备）
- 人机对战模式，AI难度可调（搜索深度1-4）
- 悔棋功能
- 完全离线运行（PWA）

## AI实现

AI使用 Minimax 算法配合 Alpha-Beta 剪枝：

- 通过评估棋型（五连、活四、冲四、活三等）计算局面分数
- 搜索深度可调节：简单(1) / 普通(2) / 困难(3) / 专家(4)
- 自动筛选有意义的候选落子位置，提高搜索效率

## 运行方式

需要通过 HTTP 服务器运行（PWA 要求）：

```bash
# 使用 Python
python3 -m http.server 8080

# 或使用 Node.js
npx serve .
```

然后在浏览器访问 `http://localhost:8080`

## 文件结构

```
├── index.html      # 主入口页面
├── styles.css      # 样式表
├── game.js         # 游戏核心逻辑
├── ai.js           # AI算法模块
├── app.js          # 应用主控制器
├── manifest.json   # PWA清单
├── sw.js           # Service Worker
└── icon.svg        # 应用图标
```

## 技术栈

- 纯原生 JavaScript，无外部依赖
- Canvas 2D 绘图
- Service Worker 离线缓存
