#!/usr/bin/env python3
"""Draws images/linen.webp, the woven background. Needs numpy and Pillow.

Every thread is drawn on its own, passing over and under the ones it crosses, with small differences in
thickness, spacing and shade, lit from the top left. The edges match, so the image can repeat.
"""
from pathlib import Path
import numpy as np
from PIL import Image

SIZE = 1200      # pixels: 400 on screen, at the 3x sharpness of an iPhone
THREADS = 120    # each way; must be even, so the weave matches at the edges
BASE = np.array([240, 233, 220.0])  # the average color
CONTRAST = 0.75  # lower is more faded

rng = np.random.default_rng(11)


def smooth(shape, sigmas):
    """Random unevenness that wraps around at the edges, about -2 to 2."""
    noise = np.fft.fftn(rng.standard_normal(shape))
    for axis, sigma in enumerate(sigmas):
        f = np.fft.fftfreq(shape[axis])
        bell = np.exp(-2 * (np.pi * f * sigma) ** 2)
        noise *= bell.reshape([-1 if a == axis else 1 for a in range(len(shape))])
    noise = np.fft.ifftn(noise).real
    return noise / noise.std()


def threads():
    """Vertical threads: which one each pixel is in, how far across it is (-1 to 1), and the thread's own look."""
    y, x = np.mgrid[0:SIZE, 0:SIZE]
    drift = 0.10 * smooth((SIZE, SIZE), (90, 14)) + 0.05 * smooth((SIZE, SIZE), (25, 6))
    place = x * THREADS / SIZE + drift
    index = np.floor(place).astype(int) % THREADS
    across = (place - np.floor(place)) * 2 - 1
    along = smooth((SIZE, THREADS), (60, 0.01))
    each = rng.standard_normal(THREADS)
    width = np.clip(0.93 + 0.07 * along + 0.07 * each, 0.7, 1.15)[y, index]
    shade = (0.6 * rng.standard_normal(THREADS)[None, :] + 0.5 * smooth((SIZE, THREADS), (110, 0.01)))[y, index]
    fibers = smooth((SIZE, SIZE), (9, 0.7))
    return index, across, width, shade, fibers


up = threads()
over = [a.T for a in threads()]
side = np.where((up[0] + over[0]) % 2 == 0, 1, -1)  # which thread is on top at each crossing


def height(own, other, sign):
    round_ = np.sqrt(np.clip(1 - (own[1] / own[2]) ** 2, 0, 1))
    return np.where(round_ > 0, round_ + 0.75 * sign * np.cos(np.pi * other[1] / 2), -0.8)


h_up, h_over = height(up, over, side), height(over, up, -side)
top_up = h_up >= h_over
h = np.maximum(h_up, h_over)
tone = np.where(top_up, up[3], over[3])
fiber = np.where(top_up, up[4], over[4])

dx = np.roll(h, -1, 1) - np.roll(h, 1, 1)
dy = np.roll(h, -1, 0) - np.roll(h, 1, 0)
light = 9 * np.tanh(1.3 * (dx + dy)) + 13 * (h - h.mean()) + 3.2 * tone + 2.6 * fiber
light -= light.mean()

color = BASE + CONTRAST * light[..., None] * np.array([1, 1.04, 1.14])
image = Image.fromarray(np.clip(color, 0, 255).astype(np.uint8))
out = Path(__file__).resolve().parent.parent / 'images' / 'linen.webp'
out.parent.mkdir(exist_ok=True)
image.save(out, quality=84, method=6)
print(out.stat().st_size // 1024, 'KB')
