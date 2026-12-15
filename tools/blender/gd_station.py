"""Aegis Station (core + separately rotating ring) and the empty build socket."""
import math
import bmesh
from gd_common import *

PI = math.pi
FRAME = 2.0
CYAN = (0.08, 0.8, 1.0)


def S():
    return dict(
        white=metal('s_white', (0.66, 0.68, 0.72), 0.2, 0.32),
        plate=metal('s_plate', (0.44, 0.46, 0.5), 0.45, 0.34),
        gun=metal('s_gun', (0.2, 0.215, 0.245), 0.7, 0.3),
        dark=metal('s_dark', (0.05, 0.055, 0.065), 0.5, 0.45),
        blue=metal('s_blue', (0.12, 0.3, 0.7), 0.4, 0.35),
        solar=metal('s_solar', (0.04, 0.1, 0.32), 0.85, 0.18, coat=1.0),
        cyan=emit('s_cyan', CYAN, 3.5),
        soft=emit('s_soft', CYAN, 1.4),
        warm=emit('s_warm', (1.0, 0.7, 0.35), 3.0),
        red=emit('s_red', (1.0, 0.1, 0.1), 4.0),
        green=emit('s_green', (0.1, 1.0, 0.3), 4.0),
        glass=crystal('s_glass', (0.1, 0.65, 1.0), 1.0),
    )


def segments(m, n, r_in, r_out, z0, z1, gap, mats, inset=None, a_off=0.0):
    out = []
    for i in range(n):
        a0 = a_off + TAU * i / n
        a1 = a0 + TAU / n
        pts = []
        steps = 4
        for k in range(steps + 1):
            a = a0 + gap / r_out + (a1 - a0 - 2 * gap / r_out) * k / steps
            pts.append((r_out * math.cos(a), r_out * math.sin(a)))
        for k in range(steps, -1, -1):
            a = a0 + gap / r_in + (a1 - a0 - 2 * gap / r_in) * k / steps
            pts.append((r_in * math.cos(a), r_in * math.sin(a)))
        out.append(plate(pts, z0, z1, mats(i), bevel=0.01, inset=inset))
    return out


def solar_panel(m, cx, cy, ang, L, W, z):
    """Panel centred at (cx,cy) with long axis along ang."""
    with Collect() as c:
        box(L, W, 0.02, (0, 0, 0), m['gun'], bevel=0.004)
        nx, ny = max(2, int(L / 0.075)), 2
        cw, ch = L / nx, W / ny
        for i in range(nx):
            for j in range(ny):
                box(cw * 0.86, ch * 0.84, 0.012, (-L / 2 + cw * (i + 0.5), -W / 2 + ch * (j + 0.5), 0.012),
                    m['solar'], bevel=0)
    group(c.objs, (cx, cy, z), (0, 0, ang))


def station_core():
    m = S()
    # diagonal solar arms
    for k in range(4):
        a = PI / 4 + k * PI / 2
        ca, sa = math.cos(a), math.sin(a)
        box(0.8, 0.06, 0.05, (0.8 * ca, 0.8 * sa, 0.08), m['gun'], rot=(0, 0, a), bevel=0.01)
        for j, r in enumerate((0.62, 0.88)):
            for s in (-1, 1):
                nx, ny = -sa * s, ca * s
                solar_panel(m, r * ca + nx * 0.15, r * sa + ny * 0.15, a, 0.22, 0.22, 0.08)
        box(0.08, 0.12, 0.08, (1.2 * ca, 1.2 * sa, 0.09), m['white'], rot=(0, 0, a), bevel=0.012)
        cyl(0.02, 0.02, (1.22 * ca, 1.22 * sa, 0.14), m['red'] if k % 2 else m['green'], n=8)
        halo((1.22 * ca, 1.22 * sa, 0.1), 0.06, color=(1, 0.1, 0.1) if k % 2 else (0.1, 1, 0.3), strength=4)
    # axis docking modules (pass under the ring)
    for k in range(4):
        a = k * PI / 2
        ca, sa = math.cos(a), math.sin(a)
        with Collect() as c:
            cyl_x(0.3, 0.7, 0.075, 0, 0, m['white'], n=12)
            for x in (0.45, 0.6):
                torus(0.077, 0.012, (x, 0, 0), m['plate'], rot=(0, PI / 2, 0), nmaj=16, nmin=6)
            box(0.06, 0.18, 0.12, (0.72, 0, 0), m['gun'], bevel=0.012)
            cyl(0.018, 0.02, (0.72, 0, 0.07), m['cyan'], n=8)
        group(c.objs, (0, 0, 0.1), (0, 0, a))
    # hub
    bm = bm_cyl(0.42, 0.12, 12, r2=0.4)
    obj_from_bm('hub', bm, m['gun'], (0, 0, 0.12), (0, 0, PI / 12), bevel=0.02)
    segments(m, 12, 0.24, 0.39, 0.18, 0.24, 0.012,
             lambda i: [m['white'] if i % 2 else m['plate'], m['soft']], inset=(0.025, 0.006))
    for i in range(24):
        a = TAU * i / 24 + PI / 24
        cyl(0.012, 0.02, (0.405 * math.cos(a), 0.405 * math.sin(a), 0.185), m['cyan'] if i % 2 else m['warm'], n=6)
    for i in range(12):
        a = TAU * i / 12 + PI / 12
        box(0.05, 0.022, 0.012, (0.315 * math.cos(a), 0.315 * math.sin(a), 0.245), m['cyan'], rot=(0, 0, a),
            bevel=0)
    # dome
    torus(0.225, 0.025, (0, 0, 0.25), m['gun'], nmaj=40, nmin=8)
    sphere(0.21, (0, 0, 0.25), m['glass'], seg=40, rings=20, scale=(1, 1, 0.55))
    for i in range(6):
        a = TAU * i / 6
        cyl_dir((0.0, 0.0, 0.37), (0.205 * math.cos(a), 0.205 * math.sin(a), 0.26), 0.008, m['white'], n=6)
    sphere(0.06, (0, 0, 0.36), emit('s_core', (0.5, 0.95, 1.0), 6), seg=16, rings=8)
    halo((0, 0, 0.22), 0.36, color=CYAN, strength=3, alpha=0.6, power=1.6)


def station_ring():
    m = S()
    n = 16
    segs = segments(m, n, 0.6, 0.8, 0.04, 0.14, 0.008, lambda i: [m['white'] if i % 2 else m['plate'], m['gun']],
                    inset=(0.03, 0.01, 1))
    for i in range(n):
        a = TAU * (i + 0.5) / n
        ca, sa = math.cos(a), math.sin(a)
        if i % 4 == 0:
            # habitat dome
            sphere(0.07, (0.7 * ca, 0.7 * sa, 0.13), m['glass'], seg=20, rings=10, scale=(1, 1, 0.6))
            torus(0.075, 0.012, (0.7 * ca, 0.7 * sa, 0.13), m['gun'], nmaj=20, nmin=6)
        elif i % 4 == 2:
            box(0.12, 0.08, 0.05, (0.7 * ca, 0.7 * sa, 0.15), [m['gun'], m['warm']], rot=(0, 0, a), bevel=0.01,
                inset=(0.018, -0.005, 1))
        else:
            for k in range(5):
                t = (k - 2) / 2 * 0.09
                aa = a + t / 0.7
                cyl(0.011, 0.02, (0.665 * math.cos(aa), 0.665 * math.sin(aa), 0.13), m['warm'], n=6)
                cyl(0.011, 0.02, (0.735 * math.cos(aa), 0.735 * math.sin(aa), 0.13), m['cyan'], n=6)
    torus(0.805, 0.012, (0, 0, 0.09), m['cyan'], nmaj=96, nmin=6)
    torus(0.598, 0.01, (0, 0, 0.09), m['soft'], nmaj=96, nmin=6)
    # bearing ring + spokes
    ring(0.44, 0.5, 0.06, (0, 0, 0.09), m['gun'], n=64, bevel=0.008)
    torus(0.47, 0.008, (0, 0, 0.125), m['cyan'], nmaj=64, nmin=6)
    for k in range(4):
        a = PI / 8 + k * PI / 2
        ca, sa = math.cos(a), math.sin(a)
        box(0.13, 0.07, 0.05, (0.55 * ca, 0.55 * sa, 0.09), m['plate'], rot=(0, 0, a), bevel=0.01)
        box(0.1, 0.015, 0.01, (0.55 * ca, 0.55 * sa, 0.12), m['cyan'], rot=(0, 0, a), bevel=0)


def socket():
    m = S()
    n = 6
    bm = bm_cyl(0.8, 0.08, n, r2=0.76)
    obj_from_bm('pad', bm, m['gun'], (0, 0, 0.04), (0, 0, 0), bevel=0.025)
    segments(m, n, 0.58, 0.74, 0.08, 0.12, 0.03, lambda i: [m['plate'], m['soft']], a_off=-PI / 6 + 0.0)
    cyl(0.58, 0.02, (0, 0, 0.085), m['dark'], n=6)
    # faint inner hex grid
    faint = emit('s_faint', CYAN, 0.3, base=(0.02, 0.06, 0.08))
    for r in (0.22, 0.42):
        bm = bm_ring(r - 0.004, r + 0.004, 0.01, n)
        obj_from_bm('grid', bm, faint, (0, 0, 0.1), (0, 0, 0))
    for k in range(n):
        a = TAU * k / n
        cyl_dir((0.22 * math.cos(a), 0.22 * math.sin(a), 0.1), (0.56 * math.cos(a), 0.56 * math.sin(a), 0.1),
                0.004, faint, n=4)
        p = (0.76 * math.cos(a), 0.76 * math.sin(a))
        cyl(0.03, 0.03, (p[0], p[1], 0.12), m['cyan'], n=10)
        halo((p[0], p[1], 0.1), 0.09, color=CYAN, strength=3, alpha=0.6)
    torus(0.665, 0.01, (0, 0, 0.125), m['cyan'], nmaj=6, nmin=6, rot=(0, 0, PI / 6))
    halo((0, 0, 0.09), 0.62, color=CYAN, strength=0.8, alpha=0.18, power=0.7)


def assets():
    return [
        dict(name='station_core', size=(384, 384), group='specials', frame=('fixed', 2.0), norot=True, build=station_core,
             samples=96),
        dict(name='station_ring', size=(384, 384), group='specials', frame=('fixed', 2.0), norot=True, build=station_ring,
             samples=96),
        dict(name='socket', size=(128, 128), group='specials', frame=('fixed', FRAME), build=socket, samples=64),
    ]
