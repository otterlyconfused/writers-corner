#!/usr/bin/env python3
"""Splits the linen into see-through light and dark threads, and works out how strong each must be on every
color for the weave to show as much (in perceived lightness) as it does on Beige.
Run it after scripts/make-linen.py, or to add a color, and copy the numbers into js/settings.js. Needs numpy and Pillow."""
import os, re
from pathlib import Path
import numpy as np
from PIL import Image

os.chdir(Path(__file__).resolve().parent.parent)

def light(rgb):  # perceived lightness, 0 to 100
    v = rgb / 255
    v = np.where(v <= .04045, v / 12.92, ((v + .055) / 1.055) ** 2.4)
    y = v @ np.array([.2126, .7152, .0722])
    return np.where(y > .008856, 116 * np.cbrt(y) - 16, 903.3 * y)

L = light(np.asarray(Image.open('images/linen.webp').convert('RGB')).astype(float))
d = L - L.mean()
masks = {}
for name, part, value in (('light', d.clip(0), 255), ('dark', (-d).clip(0), 0)):
    top = np.percentile(part, 99.9)
    alpha = (part / top).clip(0, 1)
    out = np.full(alpha.shape + (4,), value, np.uint8); out[..., 3] = np.round(alpha * 255)
    Image.fromarray(out).save(f'images/linen-{name}.webp', quality=50, alpha_quality=30, method=6)
    masks[name] = (alpha.ravel()[::7], np.sqrt((part ** 2).mean()), value)

colors = re.search(r'const BACKGROUNDS = \{(.*?)\n\};', Path('js/settings.js').read_text(), re.S).group(1)
for name, color in re.findall(r"^  '?([\w -]+?)'?: \{ color: '(#\w{6})'(?!.*paper:)", colors, re.M):
    c = np.array([int(color[i:i + 2], 16) for i in (1, 3, 5)], float)
    row = []
    for alpha, target, value in masks.values():
        lo, hi = 0., 1.
        for _ in range(18):
            o = (lo + hi) / 2
            mixed = c + (value - c) * (alpha * o)[:, None]
            if np.sqrt(((light(mixed) - light(c[None])[0]) ** 2).mean()) < target: lo = o
            else: hi = o
        row.append(round(float(o), 3))
    if name != 'Beige': print(f'{name}: linen: {row}')
