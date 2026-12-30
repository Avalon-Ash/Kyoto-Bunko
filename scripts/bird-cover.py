"""How much of each bird on a lid, and of its head, lies under the pieces round it: python scripts/bird-cover.py [ward ...]

Every ward by default, in every season that changes it, from the pieces as the site places them (scripts/relief-places.mjs) and the height and
covers of their atlas. Exits 1 when more than HEAD_MOST of a head is under something. What lifts a bird is the last number of its perch
(reliefs.js reliefBird); the last column is how much more it needs to have 95% of its head clear.
"""
import ast
import json
import re
import subprocess
import sys
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path

import numpy as np
from PIL import Image

ROOT = Path(__file__).resolve().parent.parent
RELIEFS = ROOT / 'src/studies/toji/plate/reliefs'
SEASONS = ('autumn', 'spring', 'summer', 'winter')  # the first is a ward's own
COVERS = list(ast.literal_eval(re.search(r'^COVERS = ({.*?})', (ROOT / 'scripts/build-reliefs.py').read_text('utf8'), re.M)[1]).values())
NOWHERE = -1e9     # the height of a piece where it is not
SAMPLES = 4        # a plate unit: about the atlas's own texels
HEAD = (.62, .45)  # of a bird facing right: past this share of its width, above this share of its height
HEAD_SAID = .05    # from here a bird is worth a line
HEAD_MOST = .3     # the three seen sunk in the needles had .38 to .59, those that look right .22 at most (2026-12-30)


def surface(atlas, part, X, Z):
    """How high a piece stands at each point, NOWHERE where it is not."""
    (x, z, w, h), (u, v, du, dv), rows, cols = part['rect'], part['tile'], atlas.shape[0] // 3, atlas.shape[1]
    a, b = (X - x) / w, (Z - z) / h
    i, j = np.clip((v + dv * b) * 3 * rows - .5, 0, rows - 1.001), np.clip((u + du * a) * cols - .5, 0, cols - 1.001)
    i0, j0 = i.astype(int), j.astype(int)
    fi, fj = i - i0, j - j0

    def read(plane, channel):
        at = lambda di, dj: atlas[plane * rows + i0 + di, j0 + dj, channel]
        return (at(0, 0) * (1 - fj) + at(0, 1) * fj) * (1 - fi) + (at(1, 0) * (1 - fj) + at(1, 1) * fj) * fi

    height, top = read(2, 0) * part['rise'], np.full(X.shape, NOWHERE)
    inside = (a >= 0) & (a <= 1) & (b >= 0) & (b <= 1)
    for _, channel, lift in part['layers']:
        top = np.where(inside & (read(*COVERS[channel]) >= .5), np.maximum(top, height + lift), top)
    return top


def places(job):
    ward, season = job
    asked = ['node', str(ROOT / 'scripts/relief-places.mjs'), f'W_{ward.upper()}', *([] if season == SEASONS[0] else [season])]
    site = json.loads(subprocess.run(asked, capture_output=True, text=True, encoding='utf8', check=True).stdout)
    return site['atlas'], [p for p in site['parts'] if not p['powder']]


def birds(ward, season, atlas_file, parts):
    atlas = np.asarray(Image.open(RELIEFS / atlas_file).convert('RGB'), np.float32) / 255
    pieces = (RELIEFS / f'{Path(atlas_file).stem}.js').read_text('utf8')
    for bird in (p for p in parts if p['flits']):
        x, z, w, h = bird['rect']
        X, Z = np.meshgrid(x + (np.arange(int(w * SAMPLES)) + .5) / SAMPLES, z + (np.arange(int(h * SAMPLES)) + .5) / SAMPLES)
        own = surface(atlas, bird, X, Z)
        over = np.max([surface(atlas, p, X, Z) for p in parts if not p['flits'] and p['rect'][0] < x + w and p['rect'][0] + p['rect'][2] > x
                       and p['rect'][1] < z + h and p['rect'][1] + p['rect'][3] > z] or [np.full(X.shape, NOWHERE)], 0)
        name = re.search(r'"([\w-]+)":\s*\{[^{}]*?"tile":\s*\[' + re.escape(str(bird['tile'][0])) + r',\s*' + re.escape(str(bird['tile'][1])) + r'\b', pieces)[1]
        along = (X - x) / w if not name.endswith('-left') else 1 - (X - x) / w
        there = own > NOWHERE
        head = there & (along > HEAD[0]) & ((Z - z) / h < HEAD[1])
        sunk = (over - own)[head]
        yield ward, season, bird['id'], (over > own)[there].mean(), (sunk > 0).mean(), max(0, np.percentile(sunk, 95))


def main(wards):
    wards = wards or sorted(p.stem for p in RELIEFS.glob('*.json') if '-' not in p.stem)
    jobs = [(ward, season) for ward in wards for season in SEASONS]
    with ThreadPoolExecutor(6) as pool:
        found = dict(zip(jobs, pool.map(places, jobs)))
    rows = [row for (ward, season), site in found.items() if season == SEASONS[0] or site != found[ward, SEASONS[0]] for row in birds(ward, season, *site)]
    for ward, season, bird, body, head, more in sorted((row for row in rows if row[4] >= HEAD_SAID), key=lambda row: -row[4]):
        print(f'{"SUNK" if head > HEAD_MOST else "    "} {ward:12s} {season:7s} {bird:10s} covered {body:4.0%}, its head {head:4.0%}; to clear it {more:.1f}')
    sunk = sum(row[4] > HEAD_MOST for row in rows)
    print(f'{len(rows)} birds, {sunk} with more than {HEAD_MOST:.0%} of the head covered')
    return bool(sunk)


if __name__ == '__main__':
    sys.exit(main(sys.argv[1:]))
