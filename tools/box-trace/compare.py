"""The live box against the path-traced one, zone by zone (on Kita's gold pavilion; elsewhere by what the pieces are of): python tools/box-trace/compare.py [day,night,day.afternoon,…] [ward: kita]
Reads live/ (live.mjs) and out/ (trace.py). All figures are scene-linear luminance times the exposure, before the tone curve, the visitor's lamp out:
a ratio read off the finished picture is squeezed towards 1 by the curve's shoulder. Writes out/board.png (live | traced, by day and by night) and out/zones.png."""
import json, sys
from pathlib import Path

import numpy as np
from PIL import Image

HERE = Path(__file__).resolve().parent
LIVE, OUT = HERE / 'live', HERE / 'out'
LUMA = np.array([.2126, .7152, .0722])
# The pavilion's place on the lid (kita.js, reliefs/kita.js), and how far down it each storey's roof and its front under the eaves lie.
FOOT, HIGH, WIDE, LEFT = (-85, -19), 158, 158 * 1.1103, .4976
ROOFS, FRONTS = ((.06, .22), (.37, .49), (.63, .72)), ((.23, .36), (.51, .62), (.73, .87))
GOLD, SILVER, DARK = range(3)  # vReliefChannel


def terms(name):
    state = json.loads((LIVE / f'{name}.json').read_text('utf8'))
    w, h = (round(v) for v in state['rect'][2:])
    planes = np.fromfile(LIVE / f'{name}.f16', np.float16).reshape(len(state['terms']), h, w, 4)[:, ::-1].astype(np.float32)
    return dict(zip(state['terms'], planes))


def zones(t, ward):
    rest, there = t['rest'], t['rest'][..., 3] > .99
    if ward != 'kita':
        channel = np.round(rest[..., 2])
        return {'金': there & (channel == GOLD), '銀': there & (channel == SILVER), '暗': there & (channel == DARK)}
    x, y, channel = (rest[..., 0] - (FOOT[0] - LEFT * WIDE)) / WIDE, (rest[..., 1] - (FOOT[1] - HIGH)) / HIGH, np.round(rest[..., 2])
    here = there & (x > 0) & (x < 1) & (y > 0) & (y < 1)
    band = lambda spans: np.any([(y >= a) & (y < b) for a, b in spans], 0)
    pine = there & (np.abs(rest[..., 0] + 304) < 70) & (rest[..., 1] < -22) & (rest[..., 1] > -145)
    return {'屋面': here & (channel == GOLD) & band(ROOFS), '正面': here & (channel == GOLD) & band(FRONTS), '窗口': here & (channel == DARK) & (y > .74) & (y < .86),
            '基壇': here & (channel == SILVER) & (y > .8), '松': pine}


def main():
    facts, rows, ward = json.loads((OUT / 'facts.json').read_text('utf8')), [], sys.argv[2] if len(sys.argv) > 2 else 'kita'
    for time in (sys.argv[1] if len(sys.argv) > 1 else 'day,night').split(','):
        name = f'{ward}-{time}-near'; t = terms(name); where = zones(t, ward); gain = facts['exposure'][time]
        size = t['total'].shape[:2]
        assert np.load(OUT / f'{name}.npy').shape[:2] == size, 'trace.py --film 1 first'
        columns = {'光追': np.load(OUT / f'{name}.npy') * gain, '即時': t['total'][..., :3]}
        if time.startswith('night'):
            candle = np.load(OUT / f'{name}.candle.npz')
            columns |= {'光追：燭': candle['direct'] * gain, '即時：燭': t['directDiffuse'][..., :3] + t['directSpecular'][..., :3]}
        columns |= {'漫射': t['directDiffuse'][..., :3], '鏡面': t['directSpecular'][..., :3], '房間漫射': t['indirectDiffuse'][..., :3], '房間反射': t['indirectSpecular'][..., :3], '漆膜': t['coat'][..., :3]}
        print(f'\n== {time}：各區平均亮度\n' + '區'.ljust(4) + ''.join(k.rjust(9 - sum(ord(c) > 255 for c in k)) for k in columns))
        mean = {k: {z: float((v[m] @ LUMA).mean()) for z, m in where.items()} for k, v in columns.items()}
        for z, m in where.items():
            line = z.ljust(6 - len(z)) + ''.join(f'{mean[k][z]:9.3f}' for k in columns)
            print(line, f'({m.sum()} px)')
        front = {k: mean[k]['正面'] / mean[k]['屋面'] for k in columns if k[:2] in ('光追', '即時')} if ward == 'kita' else {}
        if front: print('正面／屋面  ' + '  '.join(f'{k} {v:.2f}' for k, v in front.items()), f"  即時差 {front['即時'] / front['光追'] - 1:+.0%}")
        rows.append([np.asarray(Image.open(LIVE / f'{name}.png').convert('RGB').resize(size[::-1])), np.asarray(Image.open(OUT / f'{name}.png').convert('RGB'))])
        if time.startswith('night'):
            tint = np.zeros((*size, 3)); [tint.__setitem__(m, c) for m, c in zip(where.values(), np.array([(1, 0, 0), (0, 1, 1), (1, 0, 1), (0, 1, 0), (1, 1, 0)]))]
            Image.fromarray((rows[-1][0] * .5 + tint * 127).astype(np.uint8)).save(OUT / 'zones.png')
    Image.fromarray(np.concatenate([np.concatenate(r, 1) for r in rows])).save(OUT / 'board.png')


if __name__ == '__main__':
    main()
