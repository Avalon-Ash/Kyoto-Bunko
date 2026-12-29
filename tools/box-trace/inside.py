"""The open box: what its floor sends on (BOX_INNER_SENDS, three-pack.js), and the live inside against the path-traced one.
    python tools/box-trace/inside.py --only kita-day-inside                # the figure: rgb, over what a white level face sends on with nothing round it
    python tools/box-trace/inside.py --only kita-day-inside,kita-night-inside --compare   # after live.mjs and trace.py with the same names
"""
import sys
import numpy as np
import trace as T

BR, mi = T.BR, T.BR.mi
FLOOR, HALF = T.SITE['within']['floor'], (T.SITE['within']['halfW'], T.SITE['within']['halfH'])


def sends(spp=1024):
    sc = mi.load_dict({'type': 'scene', 'sky': {'type': 'constant', 'radiance': 1.}, **T.open_box(None)})
    to_world = mi.ScalarTransform4f().look_at(origin=[0, 500, 0], target=[0, FLOOR, 0], up=[0, 0, -1]).scale([HALF[0], HALF[0], 1])  # the film is ±1 across and as much a texel down
    cam = mi.load_dict({'type': 'orthographic', 'near_clip': 1., 'far_clip': 2000., 'to_world': to_world, 'film': {'type': 'hdrfilm', 'width': round(HALF[0]), 'height': round(HALF[1]), 'rfilter': {'type': 'box'}}})
    shot = np.array(mi.render(sc, sensor=cam, integrator=mi.load_dict({'type': 'path', 'max_depth': T.DEPTH}), spp=spp))[..., :3]
    print('floor and what lies on it send on', shot.mean((0, 1)).round(3), ' under the tray', shot[:, :118].mean((0, 1)).round(3), ' the scrolls', shot[:, 125:].mean((0, 1)).round(3))


def compare(names):
    import json
    for name in names:
        state = json.loads((T.LIVE / f'{name}.json').read_text('utf8')); t = T.live_terms(name, state)
        gain = T.SITE['exposure'][name.split('-')[1]]; traced, live = np.load(T.OUT / f'{name}.npy') * gain, t['total'][..., :3]
        print(f'\n== {name}\n{"":8}{"traced":>9}{"live":>9}{"ratio":>8}   traced rgb / live rgb')
        for m in state['terms'][1:]:
            there = t[m][..., 3] > .99
            if there.sum() < 200: continue
            a, b = traced[there].mean(0), live[there].mean(0)
            print(f'{m:8}{a @ BR.LUMA:9.3f}{b @ BR.LUMA:9.3f}{b @ BR.LUMA / (a @ BR.LUMA):8.2f}   {a.round(2)} {b.round(2)} ({there.sum()} px)')


if __name__ == '__main__':
    names = T.ONLY.parse_known_args()[0].only.split(',')
    compare(names) if '--compare' in sys.argv else sends()
