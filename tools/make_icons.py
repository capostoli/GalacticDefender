"""Build launcher / PWA icons from the Blender sprites. Usage: python tools/make_icons.py"""
import os
from PIL import Image, ImageDraw, ImageFilter

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
SPR = os.path.join(ROOT, 'www', 'assets', 'sprites')

def background(size):
    bg = Image.new('RGBA', (size, size), (3, 6, 15, 255))
    glow = Image.new('RGBA', (size, size), (0, 0, 0, 0))
    d = ImageDraw.Draw(glow)
    for i in range(40, 0, -1):
        r = size * 0.5 * i / 40
        a = int(140 * (1 - i / 40) ** 1.5)
        d.ellipse([size / 2 - r, size * 0.46 - r, size / 2 + r, size * 0.46 + r], fill=(40, 110, 220, a))
    return Image.alpha_composite(bg, glow)

def emblem(size, pad=0.0):
    """Station + interceptor emblem on a transparent canvas."""
    img = Image.new('RGBA', (size, size), (0, 0, 0, 0))
    inner = int(size * (1 - pad * 2))
    off = (size - inner) // 2
    core = Image.open(os.path.join(SPR, 'station_core.png')).convert('RGBA').resize((inner, inner), Image.LANCZOS)
    ring = Image.open(os.path.join(SPR, 'station_ring.png')).convert('RGBA').resize((inner, inner), Image.LANCZOS)
    img.alpha_composite(ring, (off, off)); img.alpha_composite(core, (off, off))
    hero = Image.open(os.path.join(SPR, 'hero.png')).convert('RGBA').rotate(35, resample=Image.BICUBIC, expand=False)
    hs = int(inner * 0.42)
    hero = hero.resize((hs, hs), Image.LANCZOS)
    img.alpha_composite(hero, (off + inner - hs - int(inner * 0.02), off + int(inner * 0.02)))
    return img

def full_icon(size):
    bg = background(size)
    em = emblem(size, 0.08)
    shadow = em.split()[3].filter(ImageFilter.GaussianBlur(size / 40))
    sh = Image.new('RGBA', (size, size), (0, 0, 0, 0)); sh.putalpha(shadow.point(lambda a: a * 0.6))
    bg.alpha_composite(sh, (0, size // 60)); bg.alpha_composite(em)
    return bg

out_web = os.path.join(ROOT, 'www', 'assets', 'icons'); os.makedirs(out_web, exist_ok=True)
for s in (192, 512):
    full_icon(s).save(os.path.join(out_web, f'icon-{s}.png'))
# maskable (extra padding for safe zone)
m = background(512); m.alpha_composite(emblem(512, 0.2)); m.save(os.path.join(out_web, 'icon-maskable-512.png'))

# Android adaptive icon foreground (108dp canvas, content inside the 66dp safe zone) per density
res = os.path.join(ROOT, 'android', 'app', 'src', 'main', 'res')
for dens, px in {'mdpi': 108, 'hdpi': 162, 'xhdpi': 216, 'xxhdpi': 324, 'xxxhdpi': 432}.items():
    d = os.path.join(res, f'mipmap-{dens}'); os.makedirs(d, exist_ok=True)
    emblem(px, 0.2).save(os.path.join(d, 'ic_launcher_foreground.png'))
    legacy = {'mdpi': 48, 'hdpi': 72, 'xhdpi': 96, 'xxhdpi': 144, 'xxxhdpi': 192}[dens]
    full_icon(legacy).save(os.path.join(d, 'ic_launcher_round.png'))
print('icons written')
