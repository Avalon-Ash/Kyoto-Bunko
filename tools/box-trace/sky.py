"""第二張板：屋外的天會怎樣改變蓋面。晴天（網站冬季的藍）、薄雲（一樣亮、去掉藍）、照實際亮度（屋外約 6.4 倍）。只重組算好的線性圖。"""
import json, sys
sys.argv = sys.argv[:1]
import board as B, numpy as np
from PIL import Image, ImageDraw, ImageFont
S = B.S; W, gap, head = 1200, 18, 56; font = ImageFont.truetype('C:/Windows/Fonts/msjhbd.ttc', 30); cells = []
thin = json.loads((S.OUT / 'facts-thin.json').read_text('utf8'))['day']['sheet out']; own = B.facts['day']['sheet out']
for n, t in (('day-home', '日・全景'), ('day-near', '日・最近')):
    line = []
    for label, swap, gain, sheet in (('晴天：網站冬季的藍天（主板用的）', {}, 1, own), ('薄雲：一樣亮，去掉藍', {'out': '-thin'}, 1, thin), ('晴天，屋外照實際約亮 6 倍', {}, 6.4, own)):
        B.facts['day']['sheet out'] = sheet; B.GAIN.clear(); B.GAIN['out'] = gain
        line.append((f'{t}｜{label}', Image.fromarray((B.shown(n, swap)['trace'].clip(0, 1) * 255 + .5).astype(np.uint8))))
    cells.append(line)
high = [round(W * c[0][1].height / c[0][1].width) for c in cells]
board = Image.new('RGB', (W * 3 + gap * 4, sum(high) + len(cells) * (head + gap) + gap), (28, 26, 24)); d = ImageDraw.Draw(board); y = gap
for line, h in zip(cells, high):
    for c, (label, im) in enumerate(line):
        x = gap + c * (W + gap); d.text((x + 4, y + 8), label, font=font, fill=(236, 226, 204)); board.paste(im.resize((W, h), Image.LANCZOS), (x, y + head))
    y += h + head + gap
board.save(S.HERE / 'board-sky.png'); print('board-sky', board.size)
