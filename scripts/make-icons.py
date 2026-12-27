#!/usr/bin/env python3
"""Draws the app's icon on every background color, as icons/NAME.png, each with a manifest that names it.

The book is icons/icon.svg. The colors, and how strong the linen threads are on each, are read from js/settings.js.
Run it again after changing the drawing or a background. Needs rsvg-convert, and Python with Pillow.
"""
import io
import json
import re
import subprocess
from pathlib import Path

from PIL import Image

ROOT = Path(__file__).resolve().parent.parent
DRAWN, SIZE = 1024, 180  # drawn large, then made the size iPhones use
LINEN = round(DRAWN * 1.9)

book = Image.open(io.BytesIO(subprocess.run(
    ['rsvg-convert', '-w', str(DRAWN), ROOT / 'icons/icon.svg'], check=True, capture_output=True).stdout)).convert('RGBA')


def linen(name):
    start = (LINEN - DRAWN) // 2
    return Image.open(ROOT / f'images/{name}.webp').convert('RGBA').resize((LINEN, LINEN)).crop((start, start, start + DRAWN, start + DRAWN))


beige, light, dark = linen('linen'), linen('linen-light'), linen('linen-dark')


def fainter(threads, strength):
    copy = threads.copy()
    copy.putalpha(threads.getchannel('A').point(lambda value: round(value * strength)))
    return copy


source = (ROOT / 'js/settings.js').read_text()
colors = re.search(r'const BACKGROUNDS = \{\n(.*?)\n\};', source, re.S)[1]
for line in colors.splitlines():
    name, color = re.match(r"\s*'?([^':]+)'?: \{ color: '(#\w{6})'", line).groups()
    threads = re.search(r'linen: \[([\d.]+), ([\d.]+)\]', line)
    icon = Image.new('RGBA', (DRAWN, DRAWN), color)
    paper = re.search(r"paper: '([\w-]+)'", line)
    if paper:
        width = round(DRAWN * 0.98)
        sheet = Image.open(ROOT / f'images/{paper[1]}.webp').convert('RGBA')
        icon.paste(sheet.crop((80, 900, 80 + width, 900 + width)).resize((DRAWN, DRAWN)))
    elif threads:
        icon.alpha_composite(fainter(light, float(threads[1])))
        icon.alpha_composite(fainter(dark, float(threads[2])))
    else:
        icon.alpha_composite(beige)
    icon.alpha_composite(book)
    file = ROOT / f"icons/{name.lower().replace(' ', '-')}.png"
    icon.convert('RGB').resize((SIZE, SIZE), Image.LANCZOS).save(file, optimize=True)
    manifest = json.loads((ROOT / 'manifest.webmanifest').read_text())
    manifest |= {'start_url': '../', 'scope': '../', 'background_color': color, 'theme_color': color}
    manifest['icons'] = [{'src': file.name, 'sizes': f'{SIZE}x{SIZE}', 'type': 'image/png'}]
    file.with_suffix('.webmanifest').write_text(json.dumps(manifest, indent=2, ensure_ascii=False) + '\n')
    print(file.name)
