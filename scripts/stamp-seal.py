"""Stamps the head's seal (src/bunko-ui.css .app-seal): the character cut away, in one colour of vermilion paste. Only how much of the paste took
varies, so each picture is an alpha, used as a mask; the colour is theme.css's --seal-ink. Needs numpy, scipy, pillow and the font below.

    python scripts/stamp-seal.py        -> src/kiriko/seal.png (the wide head's), src/kiriko/seal-small.png (the phone's), src/opening/seal.webp (the loading page's)
"""
from pathlib import Path
import numpy as np
from PIL import Image, ImageDraw, ImageFont
from scipy.ndimage import distance_transform_edt, gaussian_filter

OUT = Path(__file__).resolve().parents[1] / 'src' / 'kiriko'
FONT, WEIGHT = 'C:/Windows/Fonts/NotoSerifTC-VF.ttf', 900  # Noto Serif TC (OFL), as Windows installs it
SUPER, DPR = 4, 3                 # samples a pixel each way, and pixels a CSS pixel
K = SUPER * DPR
FULL_WIDTH = 35                   # CSS px: a smaller seal's strokes are thinned in proportion
# name: width, height, the character's size (CSS px), and the seed of this one pressing
SEALS = {'seal': (43, 49, 34.4, 11), 'seal-small': (32, 37, 25.5, 5)}
OPENING_SIZE = (112, 128)         # the wide head's again, small enough (< 4 KB) for Vite to write it into index.html


def for_opening():
    path = OUT.parent / 'opening' / 'seal.webp'
    Image.open(OUT / 'seal.png').convert('RGBA').resize(OPENING_SIZE, Image.LANCZOS).save(path, 'WEBP', quality=10, alpha_quality=40, method=6)


def stamp(w, h, size, seed):
    random, shape = np.random.default_rng(seed), (h * K, w * K)
    x, y = np.meshgrid((np.arange(shape[1]) + .5) / K, (np.arange(shape[0]) + .5) / K)

    def noise(px):
        n = gaussian_filter(random.standard_normal(shape), px * K)
        return n / n.std()
    wobble, chip, press, fine, grain = noise(.5), noise(1.4), noise(7), noise(.16), noise(.42)  # the order is part of the seed

    font = ImageFont.truetype(FONT, int(size * K))
    font.set_variation_by_axes([WEIGHT])
    page = Image.new('L', shape[::-1], 0)
    draw = ImageDraw.Draw(page)
    box = draw.textbbox((0, 0), '京', font=font)
    draw.text(((shape[1] - box[2] - box[0]) / 2, (shape[0] - box[3] - box[1]) / 2), '京', font=font, fill=255)
    strokes = np.asarray(page) > 127
    glyph = (distance_transform_edt(strokes) - distance_transform_edt(~strokes)) / K  # px inside the character

    inset, radius = .4, 1.2  # the stone: a rounded block, a hair within the picture
    qx, qy = np.abs(x - w / 2) - (w / 2 - inset - radius), np.abs(y - h / 2) - (h / 2 - inset - radius)
    stone = radius - np.hypot(np.maximum(qx, 0), np.maximum(qy, 0)) - np.minimum(np.maximum(qx, qy), 0)
    nick = np.maximum(chip - 1.25, 0) * .9  # its worn corners and edge
    face = np.minimum(stone + wobble * .14 - nick, -glyph - .10 * min(w / FULL_WIDTH, 1) + wobble * .07)

    rim = np.exp(-(np.maximum(face, 0) / .42) ** 2)      # paste squeezed out along the edges, a paler line just inside
    tilt = (x / w - .5) * .55 + (y / h - .5) * .8        # leaned on the lower right
    near = np.exp(-(np.maximum(-glyph, 0) / 2.2) ** 2)   # round the character it took well: that is what has to be read
    took = .84 + .10 * near + .10 * press + .16 * tilt + .22 * rim - .10 * np.exp(-((face - .95) / .4) ** 2) + .045 * grain
    void = np.clip((fine * .75 + grain * .75 + press * .30 + tilt * 1.5 + 1.85 + rim * 1.3 + near * 1.6) * 1.7, 0, 1)  # where the surface's grain did not take it
    alpha = np.clip(took, .35, 1) * (.10 + .90 * void) * np.clip(face * K / 3.2 + .5, 0, 1)
    alpha = (alpha.reshape(h * DPR, SUPER, w * DPR, SUPER).mean((1, 3)) * 255).round().astype(np.uint8)
    return Image.fromarray(np.dstack([np.full_like(alpha, 255), alpha]), 'LA')


if __name__ == '__main__':
    OUT.mkdir(exist_ok=True)
    for name, seal in SEALS.items():
        stamp(*seal).save(OUT / f'{name}.png', optimize=True)
    for_opening()
