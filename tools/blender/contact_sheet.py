"""Contact sheet of all sprites over #05070f.

  python -I contact_sheet.py <sprites_dir> [--out file.png] [--only a,b,c] [--cell 160] [--cols 10]

Needs Pillow.  blender_fallback() composes an unlabeled sheet with numpy inside Blender.
"""
import os
import sys

BG = (5, 7, 15)


def collect(d, only=None):
    files = sorted(f for f in os.listdir(d) if f.endswith('.png') and not f.startswith('_'))
    if only:
        want = [o if o.endswith('.png') else o + '.png' for o in only]
        files = [f for f in want if f in files]
    return files


def main():
    from PIL import Image, ImageDraw, ImageFont
    args = sys.argv[1:]
    d = args[0]
    out = os.path.join(d, '_contact_sheet.png')
    only, cell, cols, upscale = None, 150, 10, 1
    i = 1
    while i < len(args):
        if args[i] == '--out':
            out = args[i + 1]; i += 1
        elif args[i] == '--only':
            only = args[i + 1].split(','); i += 1
        elif args[i] == '--cell':
            cell = int(args[i + 1]); i += 1
        elif args[i] == '--cols':
            cols = int(args[i + 1]); i += 1
        i += 1
    files = collect(d, only)
    try:
        font = ImageFont.truetype('arial.ttf', 12)
    except Exception:
        font = ImageFont.load_default()
    pad = 18
    rows = (len(files) + cols - 1) // cols
    sheet = Image.new('RGB', (cols * cell, rows * (cell + pad)), BG)
    dr = ImageDraw.Draw(sheet)
    for k, f in enumerate(files):
        im = Image.open(os.path.join(d, f)).convert('RGBA')
        w, h = im.size
        s = min((cell - 8) / w, (cell - 8) / h)
        if s < 1 or only:
            im = im.resize((max(1, int(w * s)), max(1, int(h * s))), Image.LANCZOS)
        cx = (k % cols) * cell
        cy = (k // cols) * (cell + pad)
        # faint cell frame so the image bounds are visible
        dr.rectangle([cx + 2, cy + 2, cx + cell - 3, cy + cell - 3], outline=(18, 22, 38))
        sheet.paste(im, (cx + (cell - im.size[0]) // 2, cy + (cell - im.size[1]) // 2), im)
        label = f[:-4]
        dr.text((cx + 4, cy + cell), f"{label} {w}x{h}", fill=(150, 170, 200), font=font)
    sheet.save(out, optimize=True)
    print('contact sheet ->', out, len(files), 'sprites')


def blender_fallback(d):
    import bpy
    import numpy as np
    files = collect(d)
    cell, cols = 136, 10
    rows = (len(files) + cols - 1) // cols
    W, H = cols * cell, rows * cell
    buf = np.zeros((H, W, 4), np.float32)
    buf[..., 0], buf[..., 1], buf[..., 2], buf[..., 3] = BG[0] / 255, BG[1] / 255, BG[2] / 255, 1
    for k, f in enumerate(files):
        img = bpy.data.images.load(os.path.join(d, f))
        w, h = img.size
        px = np.array(img.pixels[:], np.float32).reshape(h, w, 4)
        step = max(1, int(np.ceil(max(w, h) / (cell - 8))))
        px = px[::step, ::step]
        hh, ww = px.shape[:2]
        x0 = (k % cols) * cell + (cell - ww) // 2
        y0 = H - ((k // cols) * cell + (cell + hh) // 2)
        reg = buf[y0:y0 + hh, x0:x0 + ww]
        a = px[..., 3:4]
        reg[..., :3] = px[..., :3] * a + reg[..., :3] * (1 - a)
        bpy.data.images.remove(img)
    out = bpy.data.images.new('sheet', W, H, alpha=True)
    out.pixels = buf.ravel()
    out.filepath_raw = os.path.join(d, '_contact_sheet.png')
    out.file_format = 'PNG'
    out.save()


if __name__ == '__main__':
    main()
