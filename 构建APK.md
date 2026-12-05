# 构建 APK · 详细步骤

## 准备

- JDK 17
- Android SDK（API 34），或用 Android Studio（自带）
- Node 18+（只有路线 A 需要）

不需要域名、不需要服务器、不需要数据库、不需要任何 key。

---

## 路线 A · Capacitor

```bash
cd 仓库根目录
npm install                    # 装 @capacitor/core / cli / android
npx cap add android            # 第一次执行，生成 android/ 工程
npx cap sync                   # 把 www/ 拷进 android/app/src/main/assets/public
cd android
./gradlew assembleDebug        # Windows 用 gradlew.bat
```

产物：`android/app/build/outputs/apk/debug/app-debug.apk`

以后改了 `www/` 里的任何文件，只要：

```bash
npx cap sync && cd android && ./gradlew assembleDebug
```

签名正式包：

```bash
cd android && ./gradlew assembleRelease
# 用 apksigner 或 Android Studio 的 Generate Signed Bundle / APK 签名
```

**为什么用 Capacitor**：它把页面挂在 `https://localhost` 自定义 scheme 下，WebView 会把相对路径请求交给本地资源处理器，所以 `fetch('./公告.txt')`、`fetch('fuguo/words.json')`、`localStorage`、Phaser 的资源加载都能正常工作，和以前跑在服务器上时一致。

---

## 路线 B · 原生 WebView（不装 Node）

1. Android Studio → **Open** → 选择 `android-webview/` 目录
2. 等待 Gradle Sync（第一次会下载 AGP 8.1.4 / Gradle 8.0）
3. **Build → Build Bundle(s) / APK(s) → Build APK(s)**
4. 产物：`android-webview/app/build/outputs/apk/debug/app-debug.apk`

命令行：

```bash
cd android-webview
gradle assembleDebug
```

### 它做了什么

`app/build.gradle`：

```gradle
task syncWebAssets(type: Copy) {
    from('../../www')
    into('src/main/assets/www')
}
tasks.named('preBuild') { dependsOn syncWebAssets }
```

构建前自动把 `www/` 同步进 `assets/www/`，**不用手动复制**。`MainActivity.java` 里：

```java
loader = new WebViewAssetLoader.Builder()
    .setDomain("appassets.androidplatform.net")
    .addPathHandler("/assets/", new AssetsPathHandler(this))
    .build();
web.loadUrl("https://appassets.androidplatform.net/assets/www/index.html");
```

- 用 `https://appassets.androidplatform.net` 而不是 `file://`，是为了让 `fetch()` / `localStorage` / 音频自动播放都正常
- `setDomStorageEnabled(true)`：所有游戏存档靠它
- `setMediaPlaybackRequiresUserGesture(false)`：BGM 与片头不用先点一下
- `shouldOverrideUrlLoading`：只放行包内资源，外链一律不跳
- 返回键：有历史就 `goBack()`，否则退出
- **AndroidManifest 不申请 INTERNET 权限**，装了也连不上网

### gradle-wrapper.jar

仓库里只有 `gradle/wrapper/gradle-wrapper.properties`，没有 `.jar`（二进制不入库）。用 Android Studio 打开会自动补齐；命令行请用系统 `gradle`，或执行 `gradle wrapper` 生成一次。

---

## 改完代码怎么同步

- 改 `www/` → 路线 A：`npx cap sync`；路线 B：重新 Build（`syncWebAssets` 每次自动跑）
- 改 Java / Manifest / Gradle → 直接在 `android-webview/` 里改，重新 Build

---

## 可选：放进包里

这几样原本就不在 GitHub 上，游戏会自动跳过，放了就能用：

| 文件 | 放哪里 | 作用 |
|---|---|---|
| `数学.pdf` 等 6 本 | `www/PDF/` | 课本页 |
| `1.mp3` | `www/` | 贪吃皮 BGM |
| `011.mp4` | `www/` | 陈富国行动片头 |

---

## 常见问题

**Q：装上去白屏？**
确认 `assets/www/index.html` 存在（路线 A 看 `android/app/src/main/assets/public/index.html`）。路线 B 的 `syncWebAssets` 没跑就重新 Build 一次。

**Q：游戏进度会不会丢？**
不会，全在 `localStorage`。除非清应用数据或卸载重装。

**Q：会不会偷偷联网？**
不会。没有 `INTERNET` 权限，`www/` 里也没有任何 `/api` 或跨域请求；首页一言是本地句池。

**Q：AI 机器人在哪？**
贪吃皮场上 4 个、扔奶球 6 个、三国志两种模式各一个、陈富国行动榜单里 3 个练习对手。


---

## 路线 C · 零依赖手工打包（已实测出包，最省事）

**不用 Android Studio、不用 Node、不用 Gradle、不拉任何 Maven 依赖。**
只用 Android SDK build-tools 的 4 个二进制 + `android.jar` + ECJ 编译器，7 步出包。
本机已用这条链路产出 12 MB 的可安装 APK。

```bash
cd standalone
./fetch-tools.sh     # 第一次：腾讯云镜像下载工具链，约 120 MB
./build-apk.sh       # → dist/勇者奶皮传-离线版.apk
```

`fetch-tools.sh` 只取需要的文件：

| 来源 | 取什么 |
|---|---|
| `AndroidSDK/build-tools_r34-linux.zip` | `aapt2`、`d8`、`zipalign`、`apksigner`、`lib/d8.jar`、`lib/apksigner.jar`、`lib64/libc++.so` |
| `AndroidSDK/platform-34-ext12_r01.zip` | 只提 `android.jar`（不展开两万多个小资源，秒级完成） |
| Maven 镜像 | `ecj-3.33.0.jar`（替代 javac，Java 11 就能跑） |

全部走 `mirrors.cloud.tencent.com`，国内直连，不需要登录、不需要 key。

### build-apk.sh 的 7 步

1. `aapt2 compile --dir res` → 编译资源
2. `aapt2 link` → 基础 APK + `R.java`（minSdk 23 / targetSdk 34）
3. `ECJ` 编译 `MainActivity.java`（`-bootclasspath android.jar`，无 AndroidX）
4. `d8` → `classes.dex`
5. Python 把 `base.apk` + `classes.dex` + `assets/www/`（170 个文件）合成未签名包
6. `zipalign -p 4`
7. `apksigner` v1 + v2 签名（自动生成的 debug keystore）

`MainActivity.java` 已改成**纯 Android 框架实现**：不用 `WebViewAssetLoader`（那是 AndroidX 库），自己按虚拟域名 `appassets.androidplatform.net` 拦截请求并从 `assets/www/` 吐文件，带 MIME 判断。所以整条链路零第三方依赖。

### 一个环境坑（脚本里已处理）

`apksigner` 算 v2 摘要时用 `FileChannel` 并发分块读，在 overlayfs / 部分容器文件系统上会报
`java.io.IOException: Input/output error`。**把输入 APK 放到 `/dev/shm`（tmpfs）再签就稳过**，
与 APK 本身无关。`build-apk.sh` 已自动判断并回退；没有 `/dev/shm` 时走普通目录。

### 产物自检

```bash
$ apksigner verify --verbose 勇者奶皮传-离线版.apk
Verifies
Verified using v1 scheme (JAR signing): true
Verified using v2 scheme (APK Signature Scheme v2): true
Verified using v3 scheme (APK Signature Scheme v3): true

$ aapt2 dump badging 勇者奶皮传-离线版.apk
package: name='com.naiwa.offline' versionCode='1' versionName='1.0'
sdkVersion:'23'  targetSdkVersion:'34'
launchable-activity: name='com.naiwa.offline.MainActivity'
```

`aapt2 dump permissions` 只输出 `package:` 一行 —— **没有任何权限**，包括 `INTERNET`。

### 安装

把 APK 传到安卓手机（微信/QQ 发文件、数据线、或手机浏览器直接打开 Release 下载），
系统提示「未知来源应用」时允许即可。首次安装后不需要联网。


### ⚠️ 坑 4 · 真机安装报 `-124`（v1.0.1 已修复）

手机弹出：

```
-124: Failed parse during installPackageLI: Targeting R+ (version 30 and above)
      requires the resources.arsc of installed APKs to be stored uncompressed
      and aligned on a 4-byte boundary
```

**原因**：`build-apk.sh` 第 5 步用 `zipfile.ZipFile(..., ZIP_DEFLATED)` 重写全部条目，
把 `aapt2` 原本 **STORED（未压缩）** 的 `resources.arsc` 压成了 DEFLATE。
`zipalign` 只负责对齐、不会解压，于是数据被压缩且偏移 `%4=3`，
Android 11+（targetSdk ≥ 30）解析阶段直接拒绝安装。

**修复**：逐条保留原 `compress_type`，`resources.arsc` 强制 `ZIP_STORED`；
`zipalign` 改成 `-f 4`；出包前加硬校验（STORED + 数据偏移 `%4==0`），
不满足直接 assert 失败，不再等到装手机才发现。

| | 修复前 | 修复后 |
|---|---|---|
| `resources.arsc` 压缩 | DEFLATED（912→272） | STORED（912） |
| 数据偏移 | 2147，`%4=3` | 2148，`%4=0` |
| 手机安装 | `-124` 失败 | 正常 |

> 别用「把 targetSdk 降到 29」绕开 —— 那是掩盖问题，不是修问题。

完整的逐步原理、4 个坑与全部验证命令见 `standalone/编译流程复现.md`。

### 坑 5 · 启动曲没声音
`assets/www/1.mp3` 必须以 STORED（未压缩）打进包，原生 `openFd()` 才读得到。
`build-apk.sh` 已对媒体扩展名强制不压缩并自检；详见 `standalone/编译流程复现.md`。
