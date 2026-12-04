# -*- coding: utf-8 -*-
"""把贪吃蛇那 3 张圆脸脑袋生成五子棋棋子（黑底 / 白底各一张）。

用法（在网站根目录或任意目录都行）：
    python3 tools/生成五子棋圆脸棋子.py

输入：snake/img/body-1.png / body-2.png / body-3.png
      （这三张原本就是透明圆形裁切的真人头像）
输出：gomoku/pieces/face-1-black.png ~ face-3-white.png，共 6 张

原理：圆外原本透明的四角 + 人脸外圈，统一换成纯黑或纯白，
      黑底算黑棋、白底算白棋；人脸占 89%，外圈留 11% 纯色环，
      这样棋盘上一眼能分黑白，脸也看得清。

以后想换脑袋：只要同名覆盖 snake/img/body-1~3.png，再跑一次本脚本，
然后浏览器 Ctrl+F5 强刷即可，不用改任何代码、不用重启 PM2。
"""
from PIL import Image, ImageDraw
import os

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
SRC = os.path.join(ROOT, 'snake', 'img')
OUT = os.path.join(ROOT, 'gomoku', 'pieces')
os.makedirs(OUT, exist_ok=True)

SIZE = 192
R_OUT = 92          # 整颗棋子半径
R_FACE = 82         # 人脸半径（外圈留 10px 纯色环）
C = SIZE // 2

for i in (1, 2, 3):
    f = os.path.join(SRC, 'body-%d.png' % i)
    if not os.path.exists(f):
        print('跳过：找不到', f)
        continue
    src = Image.open(f).convert('RGBA')
    src = src.resize((R_FACE * 2, R_FACE * 2), Image.LANCZOS)

    for color in ('black', 'white'):
        dark = color == 'black'
        base = Image.new('RGBA', (SIZE, SIZE), (0, 0, 0, 0))
        d = ImageDraw.Draw(base)
        d.ellipse((C - R_OUT, C - R_OUT, C + R_OUT, C + R_OUT),
                  fill=(18, 20, 26, 255) if dark else (252, 252, 250, 255),
                  outline=(120, 124, 134, 255) if dark else (60, 60, 66, 255),
                  width=2)
        # 圆脸贴到中间，圆外透出纯黑 / 纯白底
        base.paste(src, (C - R_FACE, C - R_FACE), src)
        ImageDraw.Draw(base).ellipse(
            (C - R_FACE, C - R_FACE, C + R_FACE, C + R_FACE),
            outline=(255, 255, 255, 130) if dark else (40, 40, 46, 120), width=2)

        name = 'face-%d-%s.png' % (i, color)
        base.save(os.path.join(OUT, name), optimize=True)
        print('生成', 'gomoku/pieces/' + name)

print('完成。刷新一次五子棋页面即可看到新棋子（棋子图走网络优先缓存）。')
