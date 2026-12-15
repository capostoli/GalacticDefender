"""Galactic Defender sprite generator - entry point.

Usage (from any folder):
  "C:\\Program Files\\Blender Foundation\\Blender 5.1\\blender.exe" -b --factory-startup ^
      -P tools/blender/render_sprites.py -- [--only name1,name2] [--group towers|enemies|bosses|specials|env|keyart]
      [--samples-scale 1.0] [--no-sheet] [--list]

Every asset is rebuilt procedurally and rendered to www/assets/sprites/<name>.png.
After rendering, manifest.json and _contact_sheet.png are (re)written.
"""
import json
import os
import subprocess
import shutil
import sys
import time

HERE = os.path.dirname(os.path.abspath(__file__))
if HERE not in sys.path:
    sys.path.insert(0, HERE)

import importlib
import bpy

import gd_common as C
for _m in ('gd_common', 'gd_towers', 'gd_ships', 'gd_station', 'gd_env', 'gd_keyart'):
    if _m in sys.modules:
        importlib.reload(sys.modules[_m])
import gd_towers, gd_ships, gd_station, gd_env, gd_keyart

ROOT = os.path.abspath(os.path.join(HERE, '..', '..'))
OUT = os.path.join(ROOT, 'www', 'assets', 'sprites')


def all_assets():
    """Each asset: dict(name, size=(w,h), build=callable, group, frame=('fixed', ortho)|('fit', fill)|('custom',),
    lights='sprite'|'none', samples=int)."""
    A = []
    A += gd_towers.assets()
    A += gd_ships.assets()
    A += gd_station.assets()
    A += gd_env.assets()
    A += gd_keyart.assets()
    return A


def parse_args():
    argv = sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else []
    opts = {'only': None, 'group': None, 'ss': 1.0, 'sheet': True, 'list': False}
    i = 0
    while i < len(argv):
        a = argv[i]
        if a == '--only':
            opts['only'] = set(argv[i + 1].split(',')); i += 1
        elif a == '--group':
            opts['group'] = set(argv[i + 1].split(',')); i += 1
        elif a == '--samples-scale':
            opts['ss'] = float(argv[i + 1]); i += 1
        elif a == '--no-sheet':
            opts['sheet'] = False
        elif a == '--list':
            opts['list'] = True
        i += 1
    return opts


def render_asset(a, ss):
    C.clear_scene()
    bpy.context.scene.render.film_transparent = not a.get('opaque', False)
    a['build']()
    lights = a.get('lights', 'sprite')
    if lights == 'sprite':
        C.sprite_lights(**a.get('light_kw', {}))
    fr = a['frame']
    w, h = a['size']
    if fr[0] == 'fixed':
        C.ortho_camera(fr[1])
        ext = C.radial_extent()
        if ext > fr[1] / 2 * 0.97 and not a.get('norot'):
            print(f"WARNING {a['name']}: radial extent {ext:.3f} exceeds frame half {fr[1] / 2:.3f}")
    elif fr[0] == 'fit':
        C.ortho_camera(C.fit_scale(fr[1], recenter=fr[2] if len(fr) > 2 else True))
    # 'custom': builder created its own camera
    path = os.path.join(OUT, a['name'] + '.png')
    C.render_to(path, w, h, max(8, int(a.get('samples', 64) * ss)))
    return path


def write_manifest(assets):
    man = {'generator': 'tools/blender/render_sprites.py', 'sprites': {}}
    for a in assets:
        p = os.path.join(OUT, a['name'] + '.png')
        if os.path.exists(p):
            man['sprites'][a['name'] + '.png'] = {'w': a['size'][0], 'h': a['size'][1], 'group': a['group']}
    with open(os.path.join(OUT, 'manifest.json'), 'w') as f:
        json.dump(man, f, indent=2)


def make_sheet():
    script = os.path.join(HERE, 'contact_sheet.py')
    py = shutil.which('python') or shutil.which('python3') or shutil.which('py')
    if py:
        try:
            r = subprocess.run([py, script, OUT], capture_output=True, text=True, timeout=300)
            print(r.stdout, r.stderr)
            if r.returncode == 0:
                return
        except Exception as e:
            print('contact sheet via system python failed:', e)
    # fallback: numpy compose in Blender (no labels)
    try:
        import contact_sheet
        contact_sheet.blender_fallback(OUT)
    except Exception as e:
        print('contact sheet skipped:', e)


def main():
    opts = parse_args()
    os.makedirs(OUT, exist_ok=True)
    assets = all_assets()
    if opts['list']:
        for a in assets:
            print(a['group'], a['name'], a['size'])
        return
    dev = C.setup_cycles()
    print('Cycles device:', dev)
    sel = [a for a in assets
           if (opts['only'] is None or a['name'] in opts['only'])
           and (opts['group'] is None or a['group'] in opts['group'])]
    t0 = time.time()
    times = []
    for a in sel:
        t = time.time()
        render_asset(a, opts['ss'])
        dt = time.time() - t
        times.append((a['name'], dt))
        print(f"[render] {a['name']:<22} {a['size'][0]}x{a['size'][1]}  {dt:5.1f}s", flush=True)
    total = time.time() - t0
    write_manifest(assets)
    if opts['sheet'] and opts['only'] is None:
        make_sheet()
    print(f"[done] {len(sel)} sprites in {total:.1f}s")


if __name__ == '__main__':
    main()
