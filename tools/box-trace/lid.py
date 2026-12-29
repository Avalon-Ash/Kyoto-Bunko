"""The lid itself, live against path-traced, by how much of the lamp a place has (its light picture, scripts/bake-light.py) and by what lies there, before the tone curve:
    python tools/box-trace/lid.py --only kita-day-near,kita-night-near"""
import json
import numpy as np
from PIL import Image, ImageFilter
import trace as T

BR, BL, half = T.BR, T.BL, T.half
box, k = T.SITE['light']['box'], T.SITE['light']['lidTexel']
light = np.asarray(Image.open(BL.RELIEFS / f'{T.WARD}-light.avif').convert('RGB'), float) / 255
lw, lh = round(2 * half[0] * k), round(2 * half[1] * k)
top = len(light) - lh - 2 * round((box['top'] - box['foot']) * box['texel'])  # the two walls' planes lie below
thrown, opened = light[top:top + lh, :lw] ** 2, light[top:top + lh, lw:2 * lw] ** 2
own = np.asarray(Image.open(T.GROUND / 'albedo.png').convert('RGB').filter(ImageFilter.GaussianBlur(24)), float) / 255  # what lies there, its chips smoothed over
own = own ** 2

for name in T.ONLY.parse_known_args()[0].only.split(','):
    state = json.loads((T.LIVE / f'{name}.json').read_text('utf8')); t = T.live_terms(name, state)
    _, (middle, hw, hh, W, H) = T.camera(state, 1)
    c, r = np.meshgrid((np.arange(W) + .5) / W * 2 - 1, 1 - (np.arange(H) + .5) / H * 2)
    P = middle + (c * hw)[..., None] * BR.RIGHT + (r * hh)[..., None] * BR.UP
    P = P - BR.VIEW * (P[..., 1:2] / BR.VIEW[1])  # onto the lid's plane
    x, z = P[..., 0], P[..., 2]
    at = lambda a: a[tuple(np.clip(((v + m) / (2 * m) * n).astype(int), 0, n - 1) for v, m, n in ((z, half[1], a.shape[0]), (x, half[0], a.shape[1])))]
    piece = Image.fromarray(((t['rest'][..., 3] > .01) * 255).astype(np.uint8)).filter(ImageFilter.MaxFilter(7))
    on = (np.abs(x) < half[0] - 6) & (np.abs(z) < half[1] - 6) & (np.asarray(piece) == 0)
    live, traced = t['whole'][..., :3], np.load(T.OUT / f'{name}.npy') * T.SITE['exposure'][name.split('-')[1]]
    lit, by, gold = at(opened), at(thrown), at(own) @ BR.LUMA
    lamp = lit[..., 2 if name.split('-')[1].startswith('night') else 1]
    for what, of in (('open ground', gold < .16), ('laid gold', gold > .22)):
        print(f'\n== {name}, {what}: scene-linear\n{"has of the lamp":18}{"traced":>9}{"live":>9}{"ratio":>8}{"px":>8}')
        for lo, hi in ((0, .1), (.1, .4), (.4, .8), (.8, .97), (.97, 1.1)):
            m = on & of & (lamp >= lo) & (lamp < hi) & ((hi <= 1) | (lit[..., 0] > .97))
            if m.sum() < 100: continue
            a, b = traced[m].mean(0), live[m].mean(0)
            print(f'{lo:4.2f} to {hi:4.2f}{"":6}{a @ BR.LUMA:9.3f}{b @ BR.LUMA:9.3f}{b @ BR.LUMA / (a @ BR.LUMA):8.2f}{m.sum():8d}   {a.round(2)} {b.round(2)}  open {lit[m].mean(0).round(2)} thrown {by[m].mean(0).round(3)}')
