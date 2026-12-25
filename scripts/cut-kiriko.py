"""Cuts the two patterns of the interface's glass (src/kiriko.css), after Edo kiriko: V grooves, each wall lit by the room's lamps. Only the
cuts are drawn, as light and shade on nothing; the glass's colour is the page's (src/theme.css). Needs numpy and pillow; a second to run.

    python scripts/cut-kiriko.py        -> src/kiriko/kiku.png (kiku-tsunagi, chrysanthemums joined), src/kiriko/rim.png (nanako, the head's foot)
"""
from pathlib import Path
import numpy as np
from PIL import Image

OUT = Path(__file__).resolve().parents[1] / 'src' / 'kiriko'
SUPER, DPR = 4, 2           # samples a pixel each way, and pixels a CSS pixel
WARM, COOL, SHADE = (1., .93, .80), (.93, .94, .95), (.09, .08, .07)  # the candle's side of a groove, the window's, and its dark wall
DARK = .42                  # how opaque the dark walls are
KIKU_PITCH, KIKU_HALF = 44, 1.25   # CSS px: the lattice the grooves cross on, and half a groove's width
KIKU_DIRS = [(1, 0), (0, 1), (1, 1), (1, -1), (1, 2), (2, 1), (1, -2), (2, -1)]  # along these every lattice point is the heart of a flower
RIM_SIZE, NANAKO_PITCH = (56, 15), 7


class Glass:
    """A pane seen from above: at every sample the deepest groove so far, how its wall leans and which wall it is."""

    def __init__(self, w, h):
        k = SUPER * DPR
        self.x, self.y = np.meshgrid((np.arange(w * k) + .5) / k, (np.arange(h * k) + .5) / k)
        self.depth, self.nx, self.ny, self.wall = (np.zeros_like(self.x) for _ in range(4))

    def cut(self, d, ux, uy, half, slope=.8, where=True, key=0.):
        """d: signed distance across the groove; (ux, uy): its direction across; half: half its width."""
        deep = (half - np.abs(d)) * slope
        here, lean = (deep > self.depth) & where, np.sign(d) * -slope
        self.depth = np.where(here, deep, self.depth)
        self.nx, self.ny = np.where(here, lean * ux, self.nx), np.where(here, lean * uy, self.ny)
        self.wall = np.where(here, key * 2 + (d > 0), self.wall)

    def through_lattice(self, pitch, dirs, half):
        """Grooves through every point of a square lattice, along whole-number directions: the pane repeats every pitch."""
        for q, (a, b) in enumerate(dirs):
            length = np.hypot(a, b)
            ux, uy, apart = -b / length, a / length, pitch / length
            p = self.x * ux + self.y * uy
            c = np.round(p / apart)
            self.cut(p - c * apart, ux, uy, half, key=50 * (q + 1) + (c % length ** 2 // 1))

    def nanako(self, pitch, where, oy):
        """Fish roe: two rows of grooves across each other on the slant."""
        for q, (ux, uy) in enumerate(((.7071, .7071), (.7071, -.7071))):
            p, apart = self.x * ux + (self.y - oy) * uy, pitch * .7071
            c = np.round(p / apart)
            self.cut(p - c * apart, ux, uy, apart / 2, .9, where, 1000 * (q + 1) + c)

    def picture(self):
        nz = 1 / np.sqrt(1 + self.nx ** 2 + self.ny ** 2)
        nx, ny = self.nx * nz, self.ny * nz
        rx, ry, rz = 2 * nz * nx, 2 * nz * ny, 2 * nz * nz - 1

        def lamp(toward, tight=3.2):
            d = np.array(toward) / np.linalg.norm(toward)
            return np.exp(tight * (rx * d[0] + ry * d[1] + rz * d[2] - 1))
        hand = (np.sin(np.round(self.wall) * 12.9898 + 4.1) * 43758.5453) % 1  # no two hand-ground walls are alike
        warm = lamp((-.72, -.5, .5)) * (.55 + .6 * hand) + np.clip(nx * .5 + ny * .8, 0, 1) * .45
        cool = lamp((.55, -.75, .4)) * (.4 + .5 * (1 - hand))
        lit = np.clip(warm + cool, 0, 1)
        dark = np.clip(1 - lit * 2.4, 0, 1) * DARK
        light = (warm[..., None] * np.array(WARM) + cool[..., None] * np.array(COOL)) / np.maximum(warm + cool, 1e-3)[..., None]
        color = (light * lit[..., None] + np.array(SHADE) * dark[..., None]) / np.maximum(lit + dark, 1e-3)[..., None]
        alpha = np.clip(lit + dark, 0, 1) * np.clip(self.depth / .35, 0, 1)
        h, w = alpha.shape[0] // SUPER, alpha.shape[1] // SUPER
        mean = lambda a: a.reshape(h, SUPER, w, SUPER, -1).mean((1, 3))
        a = mean(alpha)
        return Image.fromarray((np.dstack([np.clip(mean(color * alpha[..., None]) / np.maximum(a, 1e-4), 0, 1), a]) * 255 + .5).astype(np.uint8), 'RGBA')


if __name__ == '__main__':
    OUT.mkdir(exist_ok=True)
    kiku = Glass(KIKU_PITCH, KIKU_PITCH)
    kiku.through_lattice(KIKU_PITCH, KIKU_DIRS, KIKU_HALF)
    kiku.picture().save(OUT / 'kiku.png', optimize=True)
    rim = Glass(*RIM_SIZE)  # a clean groove over rows of nanako
    rim.nanako(NANAKO_PITCH, rim.y > 4.5, 1)
    rim.cut(rim.y - 1.6, 0, 1, 1.5, 1., key=3)
    rim.picture().save(OUT / 'rim.png', optimize=True)
