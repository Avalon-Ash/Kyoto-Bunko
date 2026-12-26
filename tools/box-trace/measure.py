"""兩個被點名的現象，左右兩欄同一處量：日間沿近緣與遠緣、夜間金閣兩側。python .shots/gold-sketch/measure.py"""
import json, sys
import numpy as np
sys.argv = sys.argv[:1]
import board as B
S = B.S; albedo = np.load(S.TMP / 'lid-albedo.npy').astype(np.float32); H, W = albedo.shape[:2]
lum = lambda a: B.unsrgb(a) @ B.LUMA
def paint(v):
    at = v['at']; i = np.clip(((at[..., 1] / S.half[1] + 1) / 2 * H).astype(int), 0, H - 1); j = np.clip(((at[..., 0] / S.half[0] + 1) / 2 * W).astype(int), 0, W - 1)
    return albedo[i, j] @ B.LUMA
def row(v, q, on, extra=()):
    a, b = lum(v['live'][on]).mean(), lum(v['trace'][on]).mean(); p = q[on].mean()
    return [int(on.sum()), *(round(float(x), 4) for x in (a, *(lum(e[on]).mean() for e in extra), b, p, a / p, b / p)), (v['live'][on].mean(0) * 255).round().astype(int).tolist(), (v['trace'][on].mean(0) * 255).round().astype(int).tolist()]
out = {}
for name in ('day-home', 'night-home'):
    v = B.shown(name); q = paint(v); x, z = v['at'][..., 0], v['at'][..., 1]; k = v['k'] > .8
    print(name, '｜處, 像素, 即時, 光追, 反射率, 即時/反射率, 光追/反射率, 即時 sRGB, 光追 sRGB')
    spots = {'近緣左': (-280, 200), '近緣中左': (-140, 205), '近緣中': (0, 208), '近緣中右': (140, 208), '近緣右（近角）': (300, 195), '右緣中': (325, 60), '遠緣右': (330, -190), '遠緣中右': (190, -215), '遠緣中': (60, -215), '遠緣左（遠角）': (-60, -215)}
    for n, (a, b) in spots.items():
        on = k & (np.abs(x - a) < 26) & (np.abs(z - b) < 13)
        if on.sum() > 100: out[f'{name} {n}'] = r = row(v, q, on); print(' ', n, r)
v = B.shown('night-near'); q = paint(v); x, z = v['at'][..., 0], v['at'][..., 1]; k = v['k'] > .6; nb = v['crop']('night-near-nobake'); nr = v['crop']('night-near-norest')
print('night-near ｜處, 像素, 即時, 即時關烘光, 光追, 反射率, 即時/反射率, 光追/反射率, sRGB')
for n, on in {'金閣左（朝燭）': k & (x > -185) & (x < -150) & (z > -100) & (z < -30), '金閣右（背燭）': k & (x > -15) & (x < 20) & (z > -100) & (z < -30), '金閣腳下': k & (x > -165) & (x < -25) & (z > -19) & (z < 0)}.items():
    out[f'night-near {n}'] = r = row(v, q, on, (nb,)); print(' ', n, r)
mask = v['crop']('day-near-mask'); piece = (np.minimum(mask[..., 0], mask[..., 2]) - mask[..., 1]) > .5
on = piece & (v['lid'] < .01) & (x > -190) & (x < 20) & (z > -200) & (z < 10); four = (('現在', v['live']), ('關手上的燈', nr), ('關烘光', nb), ('光追', v['trace']))
out['kinkaku'] = r = {n: round(float(lum(a[on]).mean()), 4) for n, a in four}; print('金閣本身', int(on.sum()), r)
(S.OUT / 'measures.json').write_text(json.dumps(out, ensure_ascii=False, indent=1), 'utf8')
