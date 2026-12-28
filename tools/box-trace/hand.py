"""Path-traced reference for the visitor's lamp on the room (docs/adr/0054): the room with the shut box in it, lit by that lamp and nothing else,
at a few places of the hand. What the page should add to the desk, the sill and the shoji, and what that light is made of: thrown back by the
colour of the wood (matte), mirrored in its film (gloss), and come round by way of something else (bounce). Linear, in the page's own numbers.
Run (a Python with Mitsuba 3, as scripts/bake-room.py):
    python tools/box-trace/hand.py [--out .shots/hand-candle/trace] [--bare <folder of bake-room.py --bare>] [--layout wide|tall] [--spp 96] [place ...]
"""
import argparse, importlib.util, json, sys, time
from pathlib import Path

sys.dont_write_bytecode = True
import numpy as np
from PIL import Image

HERE = Path(__file__).resolve().parent
ROOT = HERE.parents[1]
spec = importlib.util.spec_from_file_location('bake_room', ROOT / 'scripts/bake-room.py')
BR = importlib.util.module_from_spec(spec); spec.loader.exec_module(BR)
mi, ROOM = BR.mi, BR.ROOM

SHRINK = 2
# Where the lamp is, x and z; it hangs at ROOM.lamp.height. Over the bare desk left of the sheet; before the shut shoji; before the box, whose shadow climbs the sill; over the bare desk
# right of the sheet, before the open window.
HANDS = {'desk': (-800., 120.), 'shoji': (-480., -400.), 'behind-box': (60., 300.), 'right': (820., -150.),
         'left': (-858., -304.), 'front': (-513., 295.)}                         # both on the desk where a 1440x900 page shows it


def box():
    """The shut box: its two upright parts (box.js BOX_WALLS)."""
    T = mi.ScalarTransform4f
    return {name: {'type': 'cube', 'to_world': T().translate([0, (b['foot'] + b['top']) / 2, 0]).scale([b['halfW'], (b['top'] - b['foot']) / 2, b['halfH']]), 'b': BR.diffuse((.02, .02, .02))}
            for name, b in BR.SITE['box'].items()}


def lamp(x, z):
    """A small round flame which far off gives what the page's lamp does: that falls off as spread / (spread + d^2) (ROOM.lamp.spread), so near by this one is stronger."""
    r, color = float(ROOM['hand']['flame']), [int(ROOM['lamp']['color'][i:i + 2], 16) / 255 for i in (1, 3, 5)]
    give = ROOM['hand']['bright'] * ROOM['lamp']['spread'] / r ** 2
    return {'type': 'sphere', 'center': [x, float(ROOM['lamp']['height']), z], 'radius': r, 'emitter': {'type': 'area', 'radiance': BR.rgb([give * c ** 2.2 for c in color])}}


def room(matte):
    parts = BR.indoors('autumn', 'night')
    if matte:
        wood = {}
        BR.desk(wood); BR.window(wood); BR.closed_room(wood, 'autumn', 'night')
        for name in wood:
            parts[name] = {**parts[name], 'b': BR.albedo_of(parts[name]['b'])}
    return {k: {m: v for m, v in part.items() if m != 'emitter'} for k, part in parts.items()}


def camera(layout):
    film = BR.camera_film(layout)
    film['film'] = {**film['film'], 'width': film['film']['width'] // SHRINK, 'height': film['film']['height'] // SHRINK}
    return mi.load_dict(film)


def main():
    parser = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    parser.add_argument('--out', type=Path, default=ROOT / '.shots/hand-candle/trace')
    parser.add_argument('--bare', type=Path, default=BR.OUT)
    parser.add_argument('--layout', choices=BR.LAYOUTS, default='wide')
    parser.add_argument('--spp', type=int, default=96)
    parser.add_argument('places', nargs='*', default=[], help=f'of {", ".join(HANDS)}; all of them if none is named')
    args = parser.parse_args()
    args.out.mkdir(parents=True, exist_ok=True)
    BR.TMP = args.out / 'tmp'
    made, cam, table = {matte: room(matte) for matte in (False, True)}, camera(args.layout), {}
    ids = np.asarray(Image.open(args.bare / f'bare.plane.{args.layout}.png'))[SHRINK // 2::SHRINK, SHRINK // 2::SHRINK]
    planes = np.array(json.loads((args.bare / 'bare.json').read_text('utf8'))['planes'])
    facing = np.where(ids == 0, 'none', np.where(ids == 1, 'desk', np.where(planes[ids][..., 1] > .9, 'flat wood', 'upright')))
    rows = []
    for name in args.places or HANDS:
        x, z = HANDS[name]
        t, got = time.time(), {}
        for what, matte, depth in (('full', False, BR.DEPTH), ('direct', False, 2), ('matte', True, 2)):
            scene = mi.load_dict({'type': 'scene', **made[matte], **box(), 'lamp': lamp(x, z)})
            got[what] = BR.trace(scene, cam, args.spp, label=f'{name} {what}', bare=True, integrator={'type': 'path', 'max_depth': depth})
        got['gloss'], got['bounce'] = got['direct'] - got['matte'], got['full'] - got['direct']
        np.savez_compressed(args.out / f'{name}.npz', **{k: v.astype(np.float32) for k, v in got.items()})
        h, w = min(ids.shape[0], got['full'].shape[0]), min(ids.shape[1], got['full'].shape[1])
        table[name] = {where: {k: [round(float(np.percentile((v @ BR.LUMA)[:h, :w][facing[:h, :w] == where], q)), 4) for q in (50, 95, 99.5)] for k, v in got.items()} for where in ('desk', 'flat wood', 'upright')}
        rows.append(np.hstack([np.clip(got[k], 0, 1) ** .4545 for k in ('full', 'matte', 'gloss', 'bounce')]))
        print(name, round(time.time() - t, 1), 's', json.dumps(table[name]), flush=True)
    Image.fromarray((np.vstack(rows) * 255 + .5).astype(np.uint8)).save(args.out / 'board.png')
    (args.out / 'shares.json').write_text(json.dumps(table, indent=1), 'utf8')


if __name__ == '__main__':
    main()
