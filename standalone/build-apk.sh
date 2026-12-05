#!/usr/bin/env bash
# =============================================================================
# 奶皮传 · 纯离线 APK 零依赖手工打包（已实测出包）
#
# 不用 Android Studio、不用 Gradle、不拉任何 Maven 依赖。
# 只用 Android SDK build-tools 的 4 个二进制 + android.jar + ECJ 编译器。
# 全程离线可复现：先跑一次 ./fetch-tools.sh 备好工具链，之后断网也能打。
#
#   ./fetch-tools.sh       # 第一次：从国内镜像下载工具链（约 120 MB）
#   ./build-apk.sh         # 输出 dist/奶皮传-离线版.apk
#
# 也可手动指定工具路径：AAPT2 / D8 / ZIPALIGN / APKSIGNER /
#                       ANDROID_JAR / ECJ_JAR / JAVA / TOOLS_DIR
# =============================================================================
set -euo pipefail

HERE="$(cd "$(dirname "$0")" && pwd)"
ROOT="$(cd "$HERE/.." && pwd)"
TOOLS="${TOOLS_DIR:-$HERE/tools}"

AAPT2="${AAPT2:-$TOOLS/aapt2}"
D8="${D8:-$TOOLS/d8}"
ZIPALIGN="${ZIPALIGN:-$TOOLS/zipalign}"
APKSIGNER="${APKSIGNER:-$TOOLS/apksigner}"
ANDROID_JAR="${ANDROID_JAR:-$TOOLS/android.jar}"
ECJ_JAR="${ECJ_JAR:-$TOOLS/ecj.jar}"
JAVA="${JAVA:-java}"

SRC="$ROOT/android-webview/app/src/main"
WWW="$ROOT/www"
OUT="$HERE/build"
DIST="$HERE/dist"
APK_NAME="奶皮传-离线版.apk"

# build-tools 的 zipalign / aapt2 自带 libc++，别去系统里找
export LD_LIBRARY_PATH="$TOOLS/lib64${LD_LIBRARY_PATH:+:$LD_LIBRARY_PATH}"

need() { [ -e "$1" ] || { echo "缺少：$1"; echo "先跑 ./fetch-tools.sh 或设置对应环境变量"; exit 1; }; }
for f in "$AAPT2" "$D8" "$ZIPALIGN" "$APKSIGNER" "$ANDROID_JAR" "$ECJ_JAR" \
         "$SRC/AndroidManifest.xml" "$WWW/index.html"; do need "$f"; done
chmod +x "$AAPT2" "$D8" "$ZIPALIGN" "$APKSIGNER" 2>/dev/null || true

rm -rf "$OUT" && mkdir -p "$OUT/gen" "$OUT/classes" "$OUT/dex" "$DIST"

echo "[1/7] aapt2 compile 资源"
"$AAPT2" compile --dir "$SRC/res" -o "$OUT/res.zip"

echo "[2/7] aapt2 link 生成基础 APK + R.java"
"$AAPT2" link -o "$OUT/base.apk" \
  -I "$ANDROID_JAR" \
  --manifest "$SRC/AndroidManifest.xml" \
  -R "$OUT/res.zip" \
  --java "$OUT/gen" \
  --min-sdk-version 23 --target-sdk-version 34 \
  --version-code 1 --version-name 1.0 \
  --auto-add-overlay

echo "[3/7] ECJ 编译 Java（纯 Android 框架，无第三方依赖）"
RJ="$OUT/gen/com/naiwa/offline/R.java"
[ -f "$RJ" ] || RJ=""
"$JAVA" -cp "$ECJ_JAR" org.eclipse.jdt.internal.compiler.batch.Main \
  -1.8 -bootclasspath "$ANDROID_JAR" -cp "$ANDROID_JAR" \
  -nowarn -proc:none -d "$OUT/classes" \
  "$SRC/java/com/naiwa/offline/MainActivity.java" $RJ

echo "[4/7] d8 → classes.dex"
mapfile -t CLASSES < <(find "$OUT/classes" -name '*.class' | sort)
[ "${#CLASSES[@]}" -gt 0 ] || { echo "没有编译出 class"; exit 1; }
"$D8" --lib "$ANDROID_JAR" --min-api 23 --output "$OUT/dex" "${CLASSES[@]}"

echo "[5/7] 组装 APK：基础包 + classes.dex + assets/www"
# 关键：Android 11+（targetSdk >= 30）要求 resources.arsc 必须
#   (a) 未压缩 STORED   (b) 数据偏移 4 字节对齐
# aapt2 link 出来的 base.apk 本来就是 STORED 的，若用 zipfile 默认
# ZIP_DEFLATED 重写全部条目，会把它压掉 —— 安装时报
#   -124: Targeting R+ requires the resources.arsc of installed APKs
#         to be stored uncompressed and aligned on a 4-byte boundary
# 所以这里必须逐条保留原 compress_type，并对 resources.arsc 强制 STORED。
python3 - "$OUT/base.apk" "$OUT/dex/classes.dex" "$WWW" "$OUT/unsigned.apk" <<'PY'
import sys, os, zipfile
base, dex, www, out = sys.argv[1:5]
zin = zipfile.ZipFile(base, 'r')
names = set(zin.namelist())
with zipfile.ZipFile(out, 'w', zipfile.ZIP_DEFLATED, compresslevel=6) as z:
    for i in zin.infolist():
        # 新建干净 ZipInfo：不继承原 extra（避免 zipalign 重复填充 padding）
        ni = zipfile.ZipInfo(i.filename, i.date_time)
        ni.compress_type = i.compress_type
        ni.external_attr = i.external_attr
        ni.create_system = i.create_system
        if i.filename == 'resources.arsc':
            ni.compress_type = zipfile.ZIP_STORED
        z.writestr(ni, zin.read(i.filename))
    zin.close()
    if 'classes.dex' in names:
        raise SystemExit('base.apk 里已有 classes.dex，冲突')
    z.write(dex, 'classes.dex')
    n = 0
    # 音频/视频必须 STORED：原生 MediaPlayer 用 AssetFileDescriptor(openFd)
    # 直接读 assets，压缩过的 asset 拿不到文件描述符，1.mp3 会静默不播。
    # aapt2 本来就对 mp3 不压缩，手工组装要保持同一规则。
    MEDIA = ('.mp3', '.mp4', '.ogg', '.wav', '.m4a', '.webm', '.3gp')
    for root, dirs, files in os.walk(www):
        for f in files:
            p = os.path.join(root, f)
            arc = 'assets/www/' + os.path.relpath(p, www).replace(os.sep, '/')
            ct = zipfile.ZIP_STORED if f.lower().endswith(MEDIA) else zipfile.ZIP_DEFLATED
            z.write(p, arc, compress_type=ct)
            n += 1
    print('  打入 www 文件:', n)

# 组装完立刻自检，别等到装手机才发现
z = zipfile.ZipFile(out)
i = z.getinfo('resources.arsc')
assert i.compress_type == zipfile.ZIP_STORED, 'resources.arsc 不是 STORED'
if 'assets/www/1.mp3' in z.namelist():
    assert z.getinfo('assets/www/1.mp3').compress_type == zipfile.ZIP_STORED, '1.mp3 被压缩，原生播放会失效'
    print('  1.mp3: STORED（原生 MediaPlayer 可读）✓')
z.close()
print('  resources.arsc: STORED ✓')
PY

echo "[6/7] zipalign -f 4（对齐未压缩条目，含 resources.arsc）"
"$ZIPALIGN" -f 4 "$OUT/unsigned.apk" "$OUT/aligned.apk"

echo "[7/7] 调试签名（v1 + v2）"
# apksigner 的 v2 摘要用 FileChannel 并发分块读；在 overlayfs / 部分容器
# 文件系统上会报 "Input/output error"，把输入放到 tmpfs 即可稳定通过。
# 这是纯环境问题，与 APK 本身无关；没有 /dev/shm 时自动退回普通目录。
KS="$OUT/debug.keystore"
if [ ! -f "$KS" ]; then
  keytool -genkeypair -keystore "$KS" -alias androiddebugkey \
    -keyalg RSA -keysize 2048 -validity 10000 \
    -storepass android -keypass android \
    -dname "CN=Naiwa Offline, OU=Offline, O=Naiwa, L=CN, S=CN, C=CN" >/dev/null 2>&1
fi
SIGN_IN="$OUT/aligned.apk"
SIGN_OUT="$OUT/signed.apk"
if [ -w /dev/shm ]; then
  cp "$OUT/aligned.apk" /dev/shm/naiwa-sign-in.apk
  SIGN_IN=/dev/shm/naiwa-sign-in.apk
  SIGN_OUT=/dev/shm/naiwa-sign-out.apk
fi
"$APKSIGNER" sign --ks "$KS" --ks-pass pass:android --key-pass pass:android \
  --v1-signing-enabled true --v2-signing-enabled true \
  --out "$SIGN_OUT" "$SIGN_IN"
cp "$SIGN_OUT" "$DIST/$APK_NAME"
rm -f /dev/shm/naiwa-sign-in.apk /dev/shm/naiwa-sign-out.apk
"$APKSIGNER" verify --verbose "$DIST/$APK_NAME" | head -8

echo "[校验] R+ 安装前置条件"
python3 - "$DIST/$APK_NAME" <<'PY'
import sys, zipfile, struct
p = sys.argv[1]
z = zipfile.ZipFile(p)
i = z.getinfo('resources.arsc')
with open(p, 'rb') as f:
    f.seek(i.header_offset)
    h = f.read(30)
nl, el = struct.unpack('<HH', h[26:30])
data_off = i.header_offset + 30 + nl + el
print('  resources.arsc: compress_type=%d (0=STORED) 数据偏移=%d  %%4=%d'
      % (i.compress_type, data_off, data_off % 4))
assert i.compress_type == zipfile.ZIP_STORED, 'resources.arsc 被压缩了，R+ 装不上'
assert data_off % 4 == 0, 'resources.arsc 没 4 字节对齐，R+ 装不上'
print('  ✓ 满足 Android 11+ (targetSdk>=30) 解析要求')
z.close()
PY

echo
echo "✅ 完成：$DIST/$APK_NAME"
ls -lh "$DIST/$APK_NAME"
