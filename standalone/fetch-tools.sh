#!/usr/bin/env bash
# =============================================================================
# 备好零依赖打包所需的工具链（只需跑一次，约 120 MB，走国内镜像）
#
#   ./fetch-tools.sh
#
# 下载内容全部来自腾讯云开源镜像，不含任何需要登录/付费的资源：
#   - Android SDK build-tools r34（只取 aapt2 / d8 / zipalign / apksigner / libc++）
#   - Android 14 platform（只取 android.jar，不展开几万个小资源文件）
#   - Eclipse ECJ 编译器（替代 javac，Java 11 环境即可运行）
# =============================================================================
set -euo pipefail

HERE="$(cd "$(dirname "$0")" && pwd)"
TOOLS="$HERE/tools"
DL="$HERE/.downloads"
BASE="https://mirrors.cloud.tencent.com"

mkdir -p "$TOOLS/lib" "$TOOLS/lib64" "$DL"

echo "[1/3] 下载 build-tools r34（59 MB）"
curl -fLsS --retry 3 -o "$DL/build-tools_r34-linux.zip" \
  "$BASE/AndroidSDK/build-tools_r34-linux.zip"

echo "[2/3] 下载 Android 14 platform（61 MB，只提取 android.jar）"
curl -fLsS --retry 3 -o "$DL/platform-34-ext12_r01.zip" \
  "$BASE/AndroidSDK/platform-34-ext12_r01.zip"

echo "[3/3] 下载 ECJ 编译器（3 MB）"
curl -fLsS --retry 3 -o "$TOOLS/ecj.jar" \
  "$BASE/nexus/repository/maven-public/org/eclipse/jdt/ecj/3.33.0/ecj-3.33.0.jar"

python3 - "$DL" "$TOOLS" <<'PY'
import sys, os, zipfile, shutil
dl, tools = sys.argv[1:3]

# build-tools 里只挑我们要的，避免铺开上百 MB 的 NDK/LLVM
want_bt = {
    'android-14/aapt2': 'aapt2',
    'android-14/d8': 'd8',
    'android-14/zipalign': 'zipalign',
    'android-14/apksigner': 'apksigner',
    'android-14/lib/d8.jar': 'lib/d8.jar',
    'android-14/lib/apksigner.jar': 'lib/apksigner.jar',
    'android-14/lib64/libc++.so': 'lib64/libc++.so',
}
z = zipfile.ZipFile(os.path.join(dl, 'build-tools_r34-linux.zip'))
got = set()
for n in z.namelist():
    key = n.lstrip('./')
    if key in want_bt:
        dst = os.path.join(tools, want_bt[key])
        os.makedirs(os.path.dirname(dst), exist_ok=True)
        with open(dst, 'wb') as f:
            f.write(z.read(n))
        got.add(key)
missing = set(want_bt) - got
if missing:
    raise SystemExit('build-tools 缺少文件: ' + ', '.join(sorted(missing)))
z.close()

# platform zip 有两万多个小资源，全部解开很慢；只要 android.jar
z = zipfile.ZipFile(os.path.join(dl, 'platform-34-ext12_r01.zip'))
cand = [n for n in z.namelist() if n.endswith('/android.jar') or n == 'android.jar']
if not cand:
    raise SystemExit('platform zip 里找不到 android.jar')
with open(os.path.join(tools, 'android.jar'), 'wb') as f:
    f.write(z.read(cand[0]))
z.close()
print('  提取完成')
PY

chmod +x "$TOOLS/aapt2" "$TOOLS/d8" "$TOOLS/zipalign" "$TOOLS/apksigner"
echo "=== 工具链就绪 ==="
ls -lh "$TOOLS" "$TOOLS/lib" "$TOOLS/lib64"
echo "=== 自检 ==="
"$TOOLS/aapt2" version | head -1
"$TOOLS/d8" --version | head -1
java -cp "$TOOLS/ecj.jar" org.eclipse.jdt.internal.compiler.batch.Main -version | head -1
echo
echo "现在跑 ./build-apk.sh 即可出包。"
