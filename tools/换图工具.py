#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""
勇者奶蛙传 · 换图工具（以后想再换图就用这个）

用法：
    pip install pillow numpy scipy
    # 把新图按下面的「素材文件名」命名，放进 素材/ 目录（PNG / JPG 都行，黑底会自动抠成透明）
    python3 tools/换图工具.py

它会做四件事：
  1. 黑底 → 透明（只抠与画面边缘相连的暗区，黑发、眼镜、鞋子不会被误伤）
  2. 按原版尺寸等比缩放（尺寸不对会让 Phaser 切帧错位，所以严格对齐）
  3. 转成 WebP 覆盖 assets/ 下对应文件
  4. 重算 SHA-256 并回填 assets/main.js 的校验表（不回填会弹「图片版本校验未通过」）

只放要换的那几张也行，没放的自动跳过。跑完刷新浏览器缓存（Ctrl+F5）即可。
"""
import os
import re
import sys
import hashlib
from pathlib import Path

import numpy as np
from PIL import Image
from scipy import ndimage

ROOT = Path(__file__).resolve().parent.parent
SRC = ROOT / "素材"
ASSETS = ROOT / "assets"
MAIN_JS = ASSETS / "main.js"

# 素材文件名 → (游戏内文件, 目标尺寸, 类型)
#   cover = 满幅彩色背景，不抠图
#   alpha = 抠黑底，保留透明通道
#   sheet = 序列帧，整张等分即每帧 192×208，不用手动切
MAPPING = [
    ("封面.png",          "channels/leyuan233/story-cover.webp", (2275, 1280), "cover"),
    ("公主.png",          "characters/princess.webp",             (333, 776),   "alpha"),
    ("公主-笑.png",       "characters/princess-laugh.webp",       (333, 776),   "alpha"),
    ("奶蛙-头像.png",     "characters/hero.webp",                 (106, 206),   "alpha"),
    ("奶蛙-海报.png",     "characters/hero-poster.webp",          (524, 776),   "alpha"),
    ("奶蛙-待机.png",     "characters/hero-idle.webp",            (1152, 208),  "sheet"),  # 6 帧
    ("奶蛙-奔跑.png",     "characters/hero-run.webp",             (1536, 208),  "sheet"),  # 8 帧
    ("奶蛙-大笑.png",     "characters/hero-laugh.webp",           (1536, 208),  "sheet"),  # 8 帧
    ("奶蛙-防御.png",     "characters/hero-guard.webp",           (576, 208),   "sheet"),  # 3 帧
    ("奶蛙-起手.png",     "characters/hero-guard-start.webp",     (192, 208),   "alpha"),
    ("奶蛙-保持.png",     "characters/hero-guard-hold.webp",      (192, 208),   "alpha"),
    ("奶蛙-受击.png",     "characters/hero-guard-hit.webp",       (192, 208),   "alpha"),
]

DARK = 30  # 亮度低于此值视为背景黑
K8 = np.ones((3, 3), dtype=int)  # 8 连通，斜向相连的背景也要算进去


def cut_black(rgb):
    """近黑背景抠成透明；只处理与画面边缘连通的暗区，人物内部深色保留。"""
    arr = np.asarray(rgb).astype(np.uint8)
    lum = arr.max(axis=2)
    seed = lum < DARK
    lab, _ = ndimage.label(seed, structure=K8)
    h, w = lum.shape
    border = set(lab[0, :]) | set(lab[-1, :]) | set(lab[:, 0]) | set(lab[:, -1])
    border.discard(0)
    bg = np.isin(lab, list(border)) if border else np.zeros((h, w), bool)

    # 向外扩两圈，吃掉边缘抗锯齿的暗像素
    for _ in range(2):
        grow = ndimage.binary_dilation(bg, structure=K8, iterations=1) & (lum < 58) & (~bg)
        bg = bg | grow
    edge = ndimage.binary_dilation(bg, structure=K8, iterations=1) & (~bg)

    alpha = np.where(bg, 0, 255).astype(np.float32)
    soft = np.clip((lum.astype(np.float32) - 14) / 60 * 255, 0, 255)
    alpha[edge] = np.minimum(alpha[edge], soft[edge])
    rgba = np.dstack([arr, alpha.astype(np.uint8)])
    return Image.fromarray(rgba, "RGBA")


def premul_resize(im, size):
    """预乘 alpha 后缩放，避免透明区黑边渗到人物轮廓上。"""
    arr = np.asarray(im).astype(np.float32)
    a = arr[:, :, 3:4] / 255.0
    rgb = arr[:, :, :3] * a
    small_rgb = np.asarray(
        Image.fromarray(rgb.astype(np.uint8), "RGB").resize(size, Image.LANCZOS)
    ).astype(np.float32)
    small_a = np.asarray(
        Image.fromarray((arr[:, :, 3]).astype(np.uint8), "L").resize(size, Image.LANCZOS)
    ).astype(np.float32) / 255.0
    out = np.clip(small_rgb / np.maximum(small_a[:, :, None], 1e-3), 0, 255).astype(np.uint8)
    return Image.fromarray(
        np.dstack([out, (small_a * 255).astype(np.uint8)]), "RGBA"
    )


def convert(src, size, kind):
    im = Image.open(src).convert("RGB")
    if kind == "cover":
        return im.resize(size, Image.LANCZOS)
    return premul_resize(cut_black(im), size)


def refresh_hashes(targets):
    text = MAIN_JS.read_text(encoding="utf-8")
    changed = 0
    for rel in targets:
        f = ASSETS / rel
        if not f.exists():
            continue
        digest = hashlib.sha256(f.read_bytes()).hexdigest()
        key = "./assets/" + rel
        pat = re.compile(r'("' + re.escape(key) + r'"\s*:\s*)"[0-9a-f]{64}"')
        text, n = pat.subn(lambda m: m.group(1) + '"' + digest + '"', text)
        changed += n
    MAIN_JS.write_text(text, encoding="utf-8")
    return changed


def verify_all():
    """全表复验：74 个 key 的 hash 是否都与磁盘文件一致。"""
    s = MAIN_JS.read_text(encoding="utf-8")
    i = s.find("var qt =")
    j = s.find("\n};", i)
    tbl = dict(re.findall(r'"(\./assets/[^"]+)"\s*:\s*"([0-9a-f]{64})"', s[i:j]))
    bad = []
    for k, v in tbl.items():
        p = ROOT / k[2:]
        if not p.exists() or hashlib.sha256(p.read_bytes()).hexdigest() != v:
            bad.append(k)
    return len(tbl), bad


def main():
    if not SRC.exists():
        print(f"✗ 找不到素材目录：{SRC}")
        sys.exit(1)
    done = []
    print("开始换图 →\n")
    for name, rel, size, kind in MAPPING:
        src = SRC / name
        if not src.exists():
            continue
        dst = ASSETS / rel
        dst.parent.mkdir(parents=True, exist_ok=True)
        img = convert(src, size, kind)
        img.save(dst, "WEBP", quality=92, method=6)
        done.append(rel)
        frames = size[0] // 192 if kind == "sheet" else 1
        print(f"  ✅ {name:<16} → {rel:<48} {size}  {'序列帧 '+str(frames)+' 帧' if frames>1 else ''}")

    if not done:
        print("  素材/ 里没有按上表命名的图片，什么都没做。")
        return
    n = refresh_hashes(done)
    total, bad = verify_all()
    print(f"\n共替换 {len(done)} 张，回填校验值 {n} 处。")
    print(f"全表复验：{total} 个 key，不一致 {len(bad)} 个" + (f" → {bad}" if bad else " ✅"))
    print("\n完成。刷新浏览器缓存（Ctrl+F5）后生效。")


if __name__ == "__main__":
    main()
