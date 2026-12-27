#!/usr/bin/env python3
"""Draws images/papyrus.webp and its shades: strips of reed laid across each other, their fibers, stains, wear and dark, worn edges.
Needs numpy and Pillow."""
from pathlib import Path
import numpy as np
from PIL import Image

ROOT = Path(__file__).resolve().parent.parent
W, H = 1179, 2556  # one whole phone screen, so nothing repeats
rng = np.random.default_rng(29)
fy, fx = np.fft.fftfreq(H)[:, None], np.fft.fftfreq(W)[None, :]


def smooth(sy, sx):
    noise = np.fft.fft2(rng.standard_normal((H, W))) * np.exp(-2 * np.pi**2 * ((fy * sy) ** 2 + (fx * sx) ** 2))
    noise = np.fft.ifft2(noise).real
    return noise / noise.std()


def step(x, a, b):
    t = np.clip((x - a) / (b - a), 0, 1)
    return t * t * (3 - 2 * t)


y, x = np.mgrid[0:H, 0:W].astype(float)


def strips(place, length, wide, drift):
    """Strips of reed next to each other: a shade for each, and the dark or light seam where two overlap."""
    edges = np.cumsum(rng.uniform(0.7, 1.3, int(length / wide) + 6) * wide) - 2 * wide
    at = place + drift
    index = np.searchsorted(edges, at.ravel()).reshape(at.shape)
    shade = rng.standard_normal(len(edges) + 1)[index]
    start, end = edges[np.clip(index - 1, 0, None)], edges[np.clip(index, 0, len(edges) - 1)]
    seam = np.exp(-((at - start) / 2.2) ** 2) - 0.45 * np.exp(-((end - at) / 3) ** 2)
    return shade, seam


across, seam_h = strips(y, H, 128, 5 * smooth(20, 420))
down, seam_v = strips(x, W, 112, 5 * smooth(420, 20))
fibers_h = 0.6 * smooth(0.9, 150) + 0.5 * smooth(2.2, 260) + 0.4 * smooth(6, 340)
fibers_v = 0.6 * smooth(150, 0.9) + 0.5 * smooth(260, 2.2) + 0.4 * smooth(340, 6)
threads_h = step(smooth(1.3, 90), 1.9, 2.9)   # single dark fibers
threads_v = step(smooth(90, 1.3), 2.1, 3.1)
pale_h = step(smooth(1.5, 70), 2.0, 3.0)      # and dry, pale ones
grain = smooth(0.7, 0.7)

# How light each spot is.
light = (0.020 * across + 0.012 * down - 0.055 * seam_h - 0.018 * seam_v + 0.027 * fibers_h + 0.010 * fibers_v
         - 0.12 * threads_h - 0.05 * threads_v + 0.06 * pale_h + 0.012 * grain)

# Age: broad stains, a few brown spots, worn pale places.
age = 0.028 * smooth(230, 190) + 0.020 * smooth(80, 70) + 0.014 * smooth(22, 22)
spots = step(smooth(13, 11), 2.5, 3.5)
middle = step(np.minimum(x, W - x), 60, 330) * step(H - y, 60, 420)
light += age - 0.11 * spots * (1 - 0.6 * middle)

# Dark, uneven edges at the sides and the bottom. The top blends into the solid color behind the clock.
ragged = 34 * smooth(60, 60) + 12 * smooth(12, 12) + 5 * smooth(3, 3)
from_edge = np.minimum(np.minimum(x, W - 1 - x), H - 1 - y) + ragged * 0.8
edge = np.exp(-np.clip(from_edge, 0, None) / 46)
glow = np.exp(-np.clip(from_edge, 0, None) / 190)
top = step(y, 0, 700)
edge *= 0.35 + 0.65 * top
glow *= 0.35 + 0.65 * top
light -= 0.30 * edge + 0.10 * glow

# Cracks that run in from the edges, along the fibers.
for _ in range(15):
    side, cy, reach = rng.integers(2), rng.uniform(500, H - 60), rng.uniform(50, 210)
    path = cy + 1.6 * np.sin(np.arange(W) / 31 + rng.uniform(0, 6)) + np.cumsum(rng.normal(0, 0.45, W))
    depth = x if side == 0 else W - 1 - x
    inside = np.clip(1 - depth / reach, 0, 1)
    light -= 0.34 * np.exp(-((y - path[None, :]) / (0.7 + 2.4 * inside)) ** 2) * step(inside, 0, 0.35)
    light += 0.05 * np.exp(-((y - path[None, :] - 5) / 2.5) ** 2) * step(inside, 0, 0.35)

mix = step(y, 165, 620)[..., None]  # the top blends into the background's color, which fills the space behind the clock
warm = (0.5 + 0.5 * np.tanh(-6 * light))[..., None]  # darker places are redder and browner
SHADES = {  # the background's color in js/settings.js, and how strong the markings are
    'papyrus-pale': ([230, 216, 186], 0.82),
    'papyrus': ([216, 191, 148], 1),
    'papyrus-dark': ([184, 147, 95], 1.05),
}
for name, (color, strength) in SHADES.items():
    solid = np.array(color, float)
    picture = solid * (1 - warm * np.array([0.02, 0.07, 0.20])) * (1 + strength * light[..., None] * np.array([0.95, 1.08, 1.25]))
    picture = solid * (1 - mix) + picture * mix + (1 - mix) * step(y, 165, 260)[..., None] * 0.5 * (picture - solid)
    Image.fromarray(np.clip(picture, 0, 255).astype('uint8')).save(ROOT / f'images/{name}.webp', quality=74, method=6)
