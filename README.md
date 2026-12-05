# 勇者奶皮传 · 纯离线 APK 源码

**这一版没有服务器。** 打开 APK 就能自己玩，不需要域名、不需要数据库、不需要登录、不需要联网。

它是从 `main` 分支那套「带 MySQL 后端的整站源码」改造出来的：把服务器、后台、账号、排行榜、积分、在线人数、联机全部删掉，**所有真人对真人的匹配一律改成本地 AI 机器人**，然后套一个 Android WebView 壳打成 APK。

> 源码与素材本来就在 GitHub 上，这一版是把其中能离线跑的部分重新组织成完整可构建的 APK 工程。

---

## 和 main 分支（服务器版）的区别

| | main 分支 | 本版（apk） |
|---|---|---|
| 服务器 | `server.js` + MySQL + PM2 | **无**，一个后端文件都没有 |
| 登录注册 | 昵称 + 密码 + 会话 | **无**，打开即玩 |
| 存档 | 云同步 `/api/save` | **本机 localStorage** |
| 排行榜 / 积分 | 三份全服榜 + 后台统计 | **本机成绩**（只记在这台设备） |
| 在线人数 | 心跳 `/api/online` | **无** |
| 贪吃皮 | socket.io 多人联机 | **本地世界模拟 + 4 个 AI 机器人** |
| 扔奶球 | 全服真人互砸 | **6 个 AI 机器人** 陪你砸 |
| 三国志 | 双人对弈 / 人机 | **两种模式都是 AI 机器人** |
| 陈富国行动 | 全服学习榜 | **本机战绩 + 3 个练习机器人** |
| 首页一言 | Hitokoto 外部 API | **本地中文句池**（32 句，点一下换一句） |
| 后台 admin / rank / 登录页 | 有 | **整页删除** |

页面、玩法、图片、词表、战斗特效、30fps、横竖屏适配、三张圆脸名字（孙鹏玲 / 张悦 / 陈富国）全部原样保留。

---

## 目录结构

```
README.md                   本文件
构建APK.md                  两条构建路线的详细步骤
移除清单.md                 从服务器版删掉了什么
更新日志.md                 离线版改动记录
贡献名单.md                 上游项目与二改声明
package.json                Capacitor 依赖
capacitor.config.json       Capacitor 配置（webDir = www）
.gitignore
www/                        ★ 站点源码，也是 APK 的 WebView 内容
  index.html                主页（本地句池 + 本机成绩）
  naiwa.html / milk.html / snake.html / jump.html
  textbook.html / fuguo.html
  assets/                    奶皮传 Phaser 构建产物 + 全部素材
  cloud/
    cloud.css
    cloud.js                 纯本地存档层（不发 /api）
    hitokoto.js              本地中文句池
  gomoku/                    三国志（含 6 张圆脸棋子图）
  snake/                     贪吃皮（game.js 已换成本地 AI 世界）
  fuguo/ idle/ PDF/ 素材/
  site-adapt.*               横竖屏 / 键盘适配
android-webview/            ★ 可直接用 Android Studio 打开的原生 WebView 工程
  app/src/main/java/.../MainActivity.java   （纯 Android 框架，零第三方依赖）
  app/build.gradle          构建前自动把 www/ 同步进 assets/www/
  ...
standalone/                 ★ 零依赖手工打包（已实测出包）
  fetch-tools.sh            从国内镜像备好 aapt2 / d8 / zipalign / apksigner / ECJ
  build-apk.sh              7 步出 .apk，含 v1+v2 签名
  dist/                     产物（gitignore 忽略）
```

`www/` 里 **没有任何** `/api/...`、`socket.io`、`io()`、跨域 fetch，也不申请 `INTERNET` 权限。

---

## 已实测出包 ✅

`standalone/` 里是一条**零依赖手工打包链路**，本机实测已产出可直接安装的
`勇者奶皮传-离线版.apk`（12 MB，v1 + v2 + v3 签名，Android 6.0+ / API 23+）。
GitHub 的 Release 里也放了一份，手机浏览器打开就能下载安装。

不用 Android Studio、不用 Gradle、不拉 Maven 依赖：

```bash
cd standalone
./fetch-tools.sh     # 第一次：从国内镜像备好工具链（约 120 MB）
./build-apk.sh       # 输出 dist/勇者奶皮传-离线版.apk
```

详见 `构建APK.md` 路线 C；逐步原理与全部踩坑记录见 `standalone/编译流程复现.md`。
（v1.0.1 已修复 Android 11+ 安装报 `-124` 的问题：`resources.arsc` 必须未压缩且 4 字节对齐。）

---

## 三条构建路线（任选其一）

### A. Capacitor（推荐，Node 环境）

```bash
npm install
npx cap add android          # 生成 android/ 工程（已被 .gitignore 忽略）
npm run build:apk            # = npx cap sync + ./gradlew assembleDebug
# 产物：android/app/build/outputs/apk/debug/app-debug.apk
```

Capacitor 用 `https://localhost` 这类自定义 scheme 加载 `www/`，所以页面里 `fetch('./公告.txt')`、`fetch('fuguo/words.json')` 都能正常工作。

### B. 原生 WebView（不用 Node，Android Studio 直接开）

1. Android Studio → Open → 选 `android-webview/` 目录
2. 等 Gradle Sync 完成
3. Build → Build Bundle(s) / APK(s) → Build APK(s)

`app/build.gradle` 里的 `syncWebAssets` 任务会在 `preBuild` 前自动把 `../../www` 复制进 `app/src/main/assets/www/`，不用手动拷。`MainActivity` 用 `WebViewAssetLoader` 把资源映射到 `https://appassets.androidplatform.net/assets/www/index.html`，`localStorage`、音频自动播放、返回键、相对路径 fetch 都配好了。

命令行也行（需本机装 Gradle 8.0 + Android SDK 34）：

```bash
cd android-webview && gradle assembleDebug
```

> 仓库里没有 `gradle-wrapper.jar`（二进制文件不入库）。用 Android Studio 打开会自动补齐，或用系统 `gradle` 命令。

---

## 不在包里的大文件

这几样**本来就没上传过 GitHub**（main 分支里也只是占位说明），APK 里同样没有，游戏会自动跳过，不影响玩：

- `PDF/数学.pdf` 等 6 本教材 → 课本页显示占位说明
- `1.mp3`（贪吃皮 BGM）→ 静音，按钮不报错
- `011.mp4`（陈富国行动片头）→ 32 秒片头自动跳过

想补进去：把文件放进 `www/` 对应位置，重新构建即可。

---

## 二改声明

本仓库是在以下公开项目基础上**二次改造**出来的，与原作者**没有任何关系**，非官方版本，原作者未参与、未审阅、未授权、未背书：

- `a616181919/yongzhe-naiwa-chuan` — 勇者奶皮传
- `m0Corut/snake-io-multiplayer` — 多人联机贪吃皮
- `gityuanbao/liuxiaoyan-action` — 刘晓艳行动（陈富国行动的结构参考）
- `windoze/gomoku` — 三国志
- 鲁教版五四制英语词表、站方自行提供的照片与合成立绘、ZCOOL KuaiLe 字体、Phaser 3

详见 `贡献名单.md`。站点内新增的登录/后台/榜单/服务器版代码在**这一版里已全部删除**，本版只保留纯前端与离线改造部分。


## 改名与公告（v1.1）

| 原名 | 现名 |
|---|---|
| 勇者奶娃传 | 奶皮传 |
| 贪吃蛇 | 贪吃皮 |
| 五子棋 | 三国志 |

**只是改名，游戏内容一个字没动**。应用名、标题、卡片、页脚与公告都已同步；
最后一个静态小网站（`www/idle/`）已删除。

公告（`www/公告.txt`）写明：服务器到期，转成 APP 形式；更新仓库是本仓库 `apk` 分支，
安装包在 Releases。所有进度只写本机 `localStorage`，不联网、不上云。

打开应用即循环播放 `www/1.mp3`（用户提供的音频，需保持未压缩 STORED）。
所有 AI 机器人昵称已换成与《奶娃传》无关的一组，并整体加强；
详见 `更新日志.md` 第八节。


## 下载安装包

- 最新版：**[download/奶皮传-离线版.apk](./download/奶皮传-离线版.apk)**（v1.1，15 MB）
- 或到本仓库 **Releases** 页面下载 `NaiwaOffline-v1.1.apk`
- 手机点开 → 允许「未知来源应用」→ 安装；覆盖安装不会清掉本机存档

> `1.mp3` 已随源码入库（`www/1.mp3`），因为 `build-apk.sh` 需要把它打进 assets。
> 换歌直接覆盖这个文件再重新构建即可，代码不用动。
