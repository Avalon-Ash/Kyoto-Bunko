# lid-on-draft.py <draft.png> <picture.png>... : does each picture lie where the draft has it (ADR 0073)? Any sizes of the same 3:2 lid.
# Prints the shift of the whole and of each quarter it covers, in px of a 1536 px wide lid; exit 1 when one is over LIMIT.
import sys
import numpy as np
from PIL import Image, ImageFilter
W, H, LIMIT = 1536, 1024, 3
def edge(p):
    y, x = np.gradient(np.asarray(Image.open(p).convert('L').resize((W, H), Image.LANCZOS).filter(ImageFilter.GaussianBlur(2)), float)); return np.hypot(x, y)
def shift(a, b):
    a, b = a - a.mean(), b - b.mean(); c = np.fft.irfft2(np.fft.rfft2(a) * np.conj(np.fft.rfft2(b)), a.shape); y, x = np.unravel_index(c.argmax(), c.shape)
    return int(x - (a.shape[1] if x > a.shape[1] / 2 else 0)), int(y - (a.shape[0] if y > a.shape[0] / 2 else 0))
draft, bad = edge(sys.argv[1]), False
for p in sys.argv[2:]:
    e = edge(p); near = np.asarray(Image.fromarray((e > 4).astype('uint8') * 255).filter(ImageFilter.MaxFilter(25))) > 0; d = draft * near  # a layer is compared only with what the draft has around it
    parts = [np.s_[j * H // 2:(j + 1) * H // 2, i * W // 2:(i + 1) * W // 2] for j in (0, 1) for i in (0, 1)]
    found = [shift(d, e)] + [shift(d[s], e[s]) if (e[s] > 4).mean() > .02 else None for s in parts]; over = any(f and max(map(abs, f)) > LIMIT for f in found); bad |= over
    print('FAIL' if over else 'ok', p, 'whole', found[0], 'quarters', found[1:])
sys.exit(bad)
