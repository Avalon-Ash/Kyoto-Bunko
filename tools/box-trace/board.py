"""把光追的線性結果調成畫面、補窗外、量兩個被點名的現象、拼對照板。python .shots/gold-sketch/board.py"""
import base64, json, math, sys
from unittest.mock import MagicMock
for m in ('mitsuba', 'drjit'): sys.modules[m] = MagicMock()  # 只讀算好的 npy，不碰顯示卡
import numpy as np
from PIL import Image, ImageDraw, ImageFilter, ImageFont
import sketch as S
BR, LIVE, OUT, TMP = S.BR, S.LIVE, S.OUT, S.TMP
facts = json.loads((OUT / 'facts.json').read_text('utf8')) if (OUT / 'facts.json').exists() else {}
GAIN = json.loads(sys.argv[1]) if len(sys.argv) > 1 else {}  # 只供試看：{"out": 3} 把屋外那一遍乘 3
TAG = sys.argv[2] if len(sys.argv) > 2 else ''
unsrgb, LUMA = BR.unsrgb, np.array((.2126, .7152, .0722))


FLAKES = (1, 2, 12)  # vocab.js MAT：梨子地、淡梨子地、流水；其餘（洲浜）算磨金


def flake_map():
    t = json.loads((LIVE / 'day-home.json').read_text('utf8'))['ident']; a = np.frombuffer(base64.b64decode(t['data']), np.uint8).reshape(t['h'], t['w'], -1)[..., 1]
    return np.isin(a, FLAKES).astype(np.float32)


def exposure(time_of):
    x = sum(np.array(facts[time_of][f'sheet {l}']) * GAIN.get(l, 1) for l in S.PASSES[time_of]); want = unsrgb(BR.paper_target(time_of) / 255) @ LUMA
    lo, hi = 1e-3, 1e4
    for _ in range(50):
        e = math.sqrt(lo * hi); lo, hi = (e, hi) if unsrgb(BR.tone(x, e, *BR.curve(time_of, e))) @ LUMA < want else (lo, e)
    return e


def shown(name, swap={}):  # swap：{'out': '-thin'} 把某一盞光換成另一次算的
    t = name.split('-')[0]; e = exposure(t)
    lin = sum(np.load(OUT / f'{name}.{l}{swap.get(l, "")}.npy') * GAIN.get(l, 1) for l in S.PASSES[t])
    pic = BR.tone(lin, e, *BR.curve(t, e)); H, W = pic.shape[:2]
    state = json.loads((LIVE / f'{name}.json').read_text('utf8')); x, y, w, h = [v * 1.5 for v in state['rect']]
    crop = lambda n: np.asarray(Image.open(LIVE / f'{n}.png').convert('RGB').crop((round(x), round(y), round(x + w), round(y + h))).resize((W, H), Image.LANCZOS), float) / 255
    live, seen = crop(name), np.load(OUT / f'{name}.seen.npz')
    m = seen['beyond'][..., None]; pic = pic * (1 - m) + live * m
    flake = flake_map(); at, high = seen['at'], seen['high']
    i = np.clip(((at[..., 1] / S.half[1] + 1) / 2 * flake.shape[0]).astype(int), 0, flake.shape[0] - 1); j = np.clip(((at[..., 0] / S.half[0] + 1) / 2 * flake.shape[1]).astype(int), 0, flake.shape[1] - 1)
    inside = (np.abs(at[..., 0]) < S.half[0] + 6) & (np.abs(at[..., 1]) < S.half[1] + 6)
    mask = crop(name.replace('night', 'day') + '-mask'); piece = np.clip((np.minimum(mask[..., 0], mask[..., 2]) - mask[..., 1] - .12) / .5, 0, 1)  # 即時畫面上是造形或金粉山、霧的地方
    piece = np.asarray(Image.fromarray((piece * 255).astype(np.uint8)).filter(ImageFilter.MaxFilter(5)), float) / 255
    k = seen['lid'] * flake[i, j] * inside * (1 - piece)
    x_, z_ = at[..., 0], at[..., 1]; side = (np.abs(x_ - 369) < 5.5) & (np.abs(z_) < 243) | (np.abs(z_ - 239) < 5.5) & (np.abs(x_) < 373)
    wall = side & (((high < -3.2) & (high > -32.8)) | ((high < -38) & (high > -93.8)))  # 盒身也是梨子地
    cord = (live[..., 0] > .28) & (live[..., 1] < .16) & (live[..., 2] < .16) & (np.arange(H)[:, None] > H * .55) & ~(seen['lid'] > 0)
    cord = np.asarray(Image.fromarray((cord * 255).astype(np.uint8)).filter(ImageFilter.MaxFilter(5)), float) / 255 * name.endswith('home')
    kept = np.maximum(np.maximum(k, wall), cord)
    return {'live': live, 'trace': pic, 'keep': pic * (1 - kept[..., None]) + live * kept[..., None], 'k': k, 'kept': kept, 'at': at, 'lid': seen['lid'], 'exposure': e, 'crop': crop, 'linear': lin}


def patch(v, x, z, r=14):
    on = (np.abs(v['at'][..., 0] - x) < r) & (np.abs(v['at'][..., 1] - z) < r) & (v['k'] > .6)
    return on


def luminance(a, on):
    return float((unsrgb(a[on]) @ LUMA).mean()) if on.sum() > 30 else float('nan')


if __name__ == '__main__':
    views = {n: shown(n) for n in ('day-home', 'day-near', 'night-home', 'night-near') if (OUT / f'{n}.seen.npz').exists()}
    for n, v in views.items():
        for k in ('live', 'trace', 'keep'): Image.fromarray((v[k].clip(0, 1) * 255 + .5).astype(np.uint8)).save(OUT / f'{n}.{k}{TAG}.png')
        print(n, 'exposure', round(v['exposure'], 3), v['trace'].shape)
    font = lambda s: ImageFont.truetype('C:/Windows/Fonts/msjhbd.ttc', s)
    to = lambda a: Image.fromarray((a.clip(0, 1) * 255 + .5).astype(np.uint8))
    TOTAL, gap, head = 3636, 18, 56; rows = [r for r in ('day-home', 'day-near', 'night-home', 'night-near') if r in views]
    title = {'day-home': '日・全景', 'day-near': '日・最近', 'night-home': '夜・全景', 'night-near': '夜・最近'}
    cols = [('live', '現在'), ('trace', '光追草圖：所有的金都映出書院'), ('keep', '合成：造形、金粉山、洲浜、金口換新，梨子地與流水照現在')]
    cells = [[(f'{title[r]}｜{label}' if k != 'keep' else label, to(views[r][k])) for k, label in cols] for r in rows]
    cells[0].append(('定標：初音硯箱', Image.open('C:/Git/Kyoto-Bunko/.shots/ref/hatsune-suzuribako-whole.jpg').convert('RGB').crop((455, 0, 1104, 779))))
    if 'night-near' in views:  # 造形與它四周的地：同一處放大
        v = views['night-near']; H, L = v['live'].shape[:2]; box = tuple(round(x) for x in (L * .16, H * .26, L * .16 + L * .48, H * .26 + H * .52))
        cells.append([(t, to(a).crop(box)) for t, a in (('夜・金閣放大｜現在', v['live']), ('現在，關掉手上的燈留的三成', v['crop']('night-near-norest')), ('現在，關掉烘的反彈光', v['crop']('night-near-nobake')), ('光追草圖', v['trace']))])
    high = [int((TOTAL - gap * (len(c) - 1)) / sum(im.width / im.height for _, im in c)) for c in cells]
    board = Image.new('RGB', (TOTAL + gap * 2, sum(high) + len(cells) * (head + gap) + gap), (28, 26, 24)); d = ImageDraw.Draw(board); y = gap
    for line, h in zip(cells, high):
        x = gap
        for label, im in line:
            w = round(h * im.width / im.height); d.text((x + 4, y + 8), label, font=font(30), fill=(236, 226, 204)); board.paste(im.resize((w, h), Image.LANCZOS), (x, y + head)); x += w + gap
        y += h + head + gap
    board.save(S.HERE / f'board{TAG}.png'); print('board', board.size)
