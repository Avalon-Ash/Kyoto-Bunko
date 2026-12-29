"""The site's icons from one picture (scripts/icon/app-icon.webp: a five-storied pagoda in black lacquer before a gold moon; made with Nano Banana 3, 2026-12-29).

    python scripts/make-icons.py        -> public/icon/tab.png, home.png, 192.png, 512.png, mask.png
Which of them is for what is in index.html and public/manifest.webmanifest. Needs numpy and pillow.
"""
from pathlib import Path
import numpy as np
from PIL import Image, ImageDraw

HERE = Path(__file__).resolve().parent
OUT = HERE.parent / 'public' / 'icon'
MOON = (.075, .025, .925, .875)   # the moon with a little of the ground, shares of the picture: all a tab has room for
TAB, TAB_ROUND = 96, .2           # px (a multiple of 48, as search engines ask), and its corners' radius: a tab cuts none
HOME = 180                        # iOS cuts its own corners, and shows what is clear as black
SAFE = .84                        # of a masked icon, what the picture takes: with that the spire is inside the circle of 80 % that no launcher cuts


def save(picture, name, size):
    small = picture.resize((size, size), Image.LANCZOS)
    small = small.quantize(256, method=Image.Quantize.FASTOCTREE if small.mode == 'RGBA' else Image.Quantize.MEDIANCUT, dither=Image.Dither.FLOYDSTEINBERG)
    small.save(OUT / f'{name}.png', optimize=True)


def tab(picture):
    n = picture.width
    moon = picture.crop([round(v * n) for v in MOON]).convert('RGBA').resize((TAB * 4,) * 2, Image.LANCZOS)
    corners = Image.new('L', moon.size, 0)
    ImageDraw.Draw(corners).rounded_rectangle((0, 0, moon.width - 1, moon.height - 1), TAB * 4 * TAB_ROUND, fill=255)
    moon.putalpha(corners)
    return moon


def masked(picture):
    """The same with more of its ground round it: the sprinkled lacquer at the edge goes on, mirrored."""
    more = round(picture.width * (1 / SAFE - 1) / 2)
    return Image.fromarray(np.pad(np.asarray(picture), ((more, more), (more, more), (0, 0)), mode='reflect'))


if __name__ == '__main__':
    OUT.mkdir(parents=True, exist_ok=True)
    whole = Image.open(HERE / 'icon' / 'app-icon.webp').convert('RGB')
    save(tab(whole), 'tab', TAB)
    save(whole, 'home', HOME)
    for size in (192, 512):
        save(whole, str(size), size)
    save(masked(whole), 'mask', 512)
