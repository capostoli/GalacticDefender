"""Tower bases + turret heads.  Fixed ortho frame of 2.0 units (=128 px) so that
every base and every head of a tower type share one scale and the rotation
axis (world origin) is the image centre."""
import math
import bmesh
from gd_common import *

FRAME = 2.0
ACC = {'pulse': '#5cff8a', 'rail': '#b47cff', 'mortar': '#ff8a3c',
       'cryo': '#7fd4ff', 'tesla': '#ffe14f', 'missile': '#ff4f6a'}
SIDES = {'pulse': 8, 'rail': 6, 'mortar': 8, 'cryo': 6, 'tesla': 8, 'missile': 8}
PI = math.pi


def M(t):
    a = hexc(ACC[t])
    return dict(
        plate=metal('plate', (0.42, 0.44, 0.48), 0.4, 0.36),
        white=metal('white', (0.62, 0.64, 0.68), 0.2, 0.34),
        gun=metal('gun', (0.2, 0.215, 0.245), 0.7, 0.3),
        dark=metal('dark', (0.045, 0.05, 0.06), 0.5, 0.45),
        paint=metal('paint_' + t, mul(a, 0.55), 0.35, 0.38),
        glow=emit('glow_' + t, a, 3.0),
        soft=emit('soft_' + t, a, 1.2),
        hot=emit('hot_' + t, lerp(a, (1, 1, 1), 0.25), 5.0),
        crys=crystal('crys_' + t, a, 0.9),
        acc=a)


# ============================================================================ shared parts
def housing(m, R, z0, z1, sides=8, rot=None, loc=(0, 0), sx=1.0, sy=1.0, taper=0.86, mat='plate', glow=True,
            t1=None):
    bm = bm_cyl(R, z1 - z0, sides, r2=R * taper)
    bmesh.ops.scale(bm, vec=(sx, sy, 1), verts=bm.verts)
    bm.normal_update()
    tf = top_faces(bm, 0.9)
    bmesh.ops.inset_region(bm, faces=tf, thickness=t1 or R * 0.16, depth=0)
    r = bmesh.ops.inset_region(bm, faces=tf, thickness=R * 0.07, depth=-0.012)
    if glow:
        for f in r['faces']:
            f.material_index = 1
    bmesh.ops.inset_region(bm, faces=tf, thickness=R * 0.08, depth=0.02)
    if rot is None:
        rot = PI / sides
    return obj_from_bm('housing', bm, [m[mat], m['glow'], m['gun']], (loc[0], loc[1], (z0 + z1) / 2),
                       (0, 0, rot), bevel=0.012, seg=2)


def barrel(m, x0, x1, r, y, z, coils=(), sleeve=True, strip=True, mat='gun'):
    cyl_x(x0, x1, r, y, z, m[mat], n=14)
    if sleeve:
        cyl_x(x1 - 0.11, x1, r * 1.38, y, z, m['plate'], n=14, bevel=0.006)
        cyl_x(x1 - 0.02, x1 + 0.005, r * 0.8, y, z, m['glow'], n=14)
    for cx in coils:
        torus(r * 1.18, r * 0.3, (cx, y, z), m['glow'], rot=(0, PI / 2, 0), nmaj=16, nmin=6)
    if strip:
        L = (x1 - 0.12) - (x0 + 0.03)
        if L > 0.05:
            box(L, r * 0.45, r * 0.3, ((x1 - 0.12 + x0 + 0.03) / 2, y, z + r * 0.92), m['soft'], bevel=0)


def vent_box(m, sx, sy, sz, loc, rot=0.0, mat='gun'):
    """Armoured block with a glowing recessed slot on top."""
    return box(sx, sy, sz, loc, [m[mat], m['glow']], rot=(0, 0, rot), bevel=0.012,
               inset=(min(sx, sy) * 0.28, -0.01, 1))


def lens(m, r, loc, h=0.03):
    cyl(r * 1.25, h, loc, m['gun'], n=20, bevel=0.005)
    cyl(r, h * 1.2, (loc[0], loc[1], loc[2] + h * 0.2), m['glow'], n=20)


def tube_up(m, x0, length, r, y, z, pitch_deg, cap='glow', mat='gun', lip=True):
    """Tube along local +X pitched up; glowing bore cap visible from above."""
    with Collect() as c:
        cyl_x(0, length, r, 0, 0, m[mat], n=18, bevel=0.006)
        if lip:
            torus(r * 1.02, r * 0.16, (length, 0, 0), m['plate'], rot=(0, PI / 2, 0), nmaj=20, nmin=6)
        cyl_x(length - 0.03, length + 0.004, r * 0.78, 0, 0, m['dark'], n=18)
        cyl_x(length - 0.02, length + 0.006, r * 0.6, 0, 0, m[cap], n=18)
        torus(r * 1.04, r * 0.12, (length * 0.45, 0, 0), m['soft'], rot=(0, PI / 2, 0), nmaj=20, nmin=6)
    return group(c.objs, (x0, y, z), (0, -math.radians(pitch_deg), 0))


# ============================================================================ bases
def build_base(t):
    m = M(t)
    n = SIDES[t]
    R = 0.9
    off = PI / n
    # foundation slab
    bm = bm_cyl(R, 0.12, n, r2=R * 0.96)
    obj_from_bm('found', bm, m['gun'], (0, 0, 0.06), (0, 0, off), bevel=0.03, seg=2)
    # rim light strips on slab (between corners)
    for i in range(n):
        a = TAU * i / n
        rr = R * math.cos(PI / n) * 0.93
        box(0.06, 2 * rr * math.tan(PI / n) * 0.42, 0.02, (rr * math.cos(a), rr * math.sin(a), 0.12),
            m['glow'], rot=(0, 0, a), bevel=0)
    # deck segments with gaps (panel lines)
    r_in, r_out, gap = 0.43, 0.8, 0.035
    for i in range(n):
        a0 = TAU * i / n - PI / n
        a1 = a0 + TAU / n
        ga = gap / r_out
        pts = []
        for rr, aa in ((r_in, a0 + gap / r_in), (r_out, a0 + ga), (r_out, a1 - ga), (r_in, a1 - gap / r_in)):
            pts.append((rr * math.cos(aa), rr * math.sin(aa)))
        deck = metal('deck', (0.3, 0.315, 0.35), 0.55, 0.34)
        deck2 = metal('deck2', (0.2, 0.21, 0.235), 0.6, 0.32)
        bpaint = metal('bpaint_' + t, mul(m['acc'], 0.17), 0.4, 0.38)
        mat = [deck2, bpaint] if i % 2 == 0 else [deck, deck2]
        plate(pts, 0.12, 0.19, mat, bevel=0.012, inset=(0.035, 0.008, 1))
    # corner pylons with lights
    for i in range(n):
        a = TAU * i / n - PI / n + off
        cr = R * 0.86
        p = (cr * math.cos(a), cr * math.sin(a))
        box(0.11, 0.11, 0.14, (p[0], p[1], 0.17), m['gun'], rot=(0, 0, a), bevel=0.015)
        cyl(0.032, 0.03, (p[0], p[1], 0.245), m['hot'], n=12)
        halo((p[0], p[1], 0.24), 0.08, color=m['acc'], strength=3, alpha=0.6)
    # central bearing ring (the turret sits here)
    ring(0.31, 0.43, 0.08, (0, 0, 0.17), m['gun'], n=48, bevel=0.01)
    torus(0.385, 0.012, (0, 0, 0.215), m['glow'], nmaj=48, nmin=6)
    cyl(0.31, 0.05, (0, 0, 0.15), m['dark'], n=32)
    for i in range(12):
        a = TAU * i / 12
        cyl(0.018, 0.03, (0.26 * math.cos(a), 0.26 * math.sin(a), 0.18), m['plate'], n=8)
    # type-specific symmetric decor, 4-fold at diagonals
    for k in range(4):
        a = PI / 4 + k * PI / 2 if n == 8 else k * PI / 2
        if n == 6:
            a = PI / 6 + k * PI / 2
        cx, cy = 0.62 * math.cos(a), 0.62 * math.sin(a)
        if t == 'pulse':
            vent_box(m, 0.16, 0.1, 0.06, (cx, cy, 0.215), a)
        elif t == 'rail':
            box(0.26, 0.04, 0.03, (cx, cy, 0.205), m['gun'], rot=(0, 0, a), bevel=0.006)
            box(0.22, 0.015, 0.02, (cx, cy, 0.222), m['glow'], rot=(0, 0, a), bevel=0)
        elif t == 'mortar':
            cyl(0.07, 0.05, (cx, cy, 0.21), m['gun'], n=16, bevel=0.01, inset=(0.02, -0.01, 1),)
        elif t == 'cryo':
            o = cyl_x(-0.1, 0.1, 0.045, 0, 0, m['white'], n=12)
            o.location = (cx, cy, 0.23)
            o.rotation_euler = (0, PI / 2, a + PI / 2)
            torus(0.05, 0.012, (cx, cy, 0.23), m['glow'], rot=(0, PI / 2, a + PI / 2), nmaj=16, nmin=6)
        elif t == 'tesla':
            cyl(0.03, 0.08, (cx, cy, 0.23), m['gun'], n=10)
            sphere(0.04, (cx, cy, 0.29), m['hot'], seg=14, rings=8)
            halo((cx, cy, 0.28), 0.09, color=m['acc'], strength=3, alpha=0.55)
        elif t == 'missile':
            box(0.15, 0.13, 0.04, (cx, cy, 0.205), [m['gun'], m['glow']], rot=(0, 0, a), bevel=0.01,
                inset=(0.025, -0.006, 1))
    # mortar: material slot fix (cyl with inset uses only first mat) handled by adding glow mat
    for o in bpy.data.objects:
        if o.type == 'MESH' and len(o.data.materials) == 1 and any(p.material_index == 1 for p in o.data.polygons):
            o.data.materials.append(m['glow'])


# ============================================================================ turrets
LV = {1: 0, 2: 1, 3: 2}


def pulse(lv):
    m = M('pulse')
    z = 0.32
    if lv == 1:
        housing(m, 0.27, 0.22, 0.4, 6, rot=0)
        vent_box(m, 0.14, 0.34, 0.12, (-0.25, 0, 0.3))
        barrel(m, 0.1, 0.66, 0.058, 0, z, coils=(0.3, 0.42))
        lens(m, 0.06, (-0.02, 0, 0.41))
    elif lv == 2:
        housing(m, 0.31, 0.22, 0.4, 6, rot=0)
        vent_box(m, 0.15, 0.42, 0.13, (-0.29, 0, 0.3))
        for y in (-0.1, 0.1):
            barrel(m, 0.1, 0.76, 0.05, y, z, coils=(0.32, 0.44, 0.56))
        for s in (-1, 1):
            box(0.3, 0.1, 0.12, (0.0, s * 0.3, 0.3), [m['white'], m['glow']], bevel=0.015, inset=(0.025, -0.008, 1))
        lens(m, 0.065, (-0.04, 0, 0.41))
    elif lv == 3:
        housing(m, 0.35, 0.2, 0.38, 8)
        housing(m, 0.21, 0.38, 0.46, 8, mat='white')
        for y, L in ((-0.07, 0.86), (0.07, 0.86), (-0.2, 0.72), (0.2, 0.72)):
            barrel(m, 0.12, L, 0.042, y, z + (0.02 if abs(y) < 0.1 else 0), coils=(0.36, 0.5))
        for s in (-1, 1):
            vent_box(m, 0.4, 0.12, 0.15, (-0.05, s * 0.36, 0.3), mat='white')
        for i in range(4):
            box(0.04, 0.42, 0.08, (-0.33 - i * 0.055, 0, 0.27), m['gun'], bevel=0.008)
        lens(m, 0.07, (-0.03, 0, 0.47))
    elif lv == 'A':  # Gatling Laser
        housing(m, 0.37, 0.18, 0.36, 8)
        cyl_x(-0.05, 0.45, 0.22, 0, 0.36, m['gun'], n=24, bevel=0.01)
        for cx in (0.12, 0.3):
            torus(0.225, 0.025, (cx, 0, 0.36), m['glow'], rot=(0, PI / 2, 0), nmaj=24, nmin=6)
        for i in range(6):
            a = TAU * i / 6 + PI / 6
            cyl_x(0.4, 0.92, 0.036, 0.12 * math.cos(a), 0.36 + 0.12 * math.sin(a), m['plate'], n=10)
        cyl_x(0.4, 0.92, 0.05, 0, 0.36, m['gun'], n=12)
        for cx in (0.62, 0.86):
            cyl_x(cx - 0.03, cx + 0.03, 0.175, 0, 0.36, m['gun'], n=24, bevel=0.006)
            torus(0.175, 0.012, (cx + 0.03, 0, 0.36), m['glow'], rot=(0, PI / 2, 0), nmaj=24, nmin=6)
        for s in (-1, 1):
            cyl_x(-0.42, 0.12, 0.1, s * 0.36, 0.3, m['white'], n=16, bevel=0.01)
            for cx in (-0.3, -0.15, 0.0):
                torus(0.103, 0.018, (cx, s * 0.36, 0.3), m['glow'], rot=(0, PI / 2, 0), nmaj=16, nmin=6)
        vent_box(m, 0.2, 0.36, 0.14, (-0.36, 0, 0.3))
        halo((0.86, 0, 0.3), 0.08, color=m['acc'], strength=4, alpha=0.7)
    elif lv == 'B':  # Prism Beam
        housing(m, 0.37, 0.18, 0.36, 8, mat='white')
        housing(m, 0.2, 0.36, 0.44, 8)
        for s in (-1, 1):
            plate([(0.08, s * 0.16), (0.62, s * 0.24), (0.7, s * 0.2), (0.12, s * 0.07)], 0.27, 0.36,
                  [m['plate'], m['glow']], bevel=0.012, inset=(0.025, -0.006, 1))
            box(0.08, 0.06, 0.1, (0.66, s * 0.21, 0.36), m['gun'], bevel=0.01)
        torus(0.2, 0.028, (0.56, 0, 0.36), m['plate'], rot=(0, PI / 2, 0), nmaj=32, nmin=8)
        torus(0.16, 0.012, (0.56, 0, 0.36), m['glow'], rot=(0, PI / 2, 0), nmaj=32, nmin=6)
        octa(0.3, 0.16, 0.16, (0.6, 0, 0.38), m['crys'], back=0.2)
        for a in (0.9, -0.9, 2.4, -2.4):
            octa(0.07, 0.03, 0.03, (0.6 + 0.12 * math.cos(a), 0.12 * math.sin(a), 0.4), m['crys'],
                 rot=(0, 0, a * 0.3))
        sphere(0.035, (0.92, 0, 0.38), m['hot'], seg=12, rings=8)
        halo((0.62, 0, 0.3), 0.36, 0.24, color=m['acc'], strength=3, alpha=0.6)
        halo((0.9, 0, 0.3), 0.1, color=m['acc'], strength=5, alpha=0.9)
        vent_box(m, 0.18, 0.4, 0.12, (-0.36, 0, 0.28))
        lens(m, 0.07, (-0.02, 0, 0.45))


def rail(lv):
    m = M('rail')
    z = 0.32
    def rails(x0, x1, gap, w, coils, zz=z):
        for s in (-1, 1):
            box(x1 - x0, w, 0.05, ((x0 + x1) / 2, s * gap, zz), m['plate'], bevel=0.008)
        box(x1 - x0 - 0.06, gap * 2 - w, 0.02, ((x0 + x1) / 2 - 0.01, 0, zz - 0.005), m['glow'], bevel=0)
        for cx in coils:
            box(0.05, gap * 2 + w + 0.05, 0.08, (cx, 0, zz), [m['gun'], m['glow']], bevel=0.01,
                inset=(0.012, -0.004, 1))
    if lv == 1:
        loft([(-0.3, 0.05, 0.05, z), (-0.17, 0.2, 0.08, z), (0.12, 0.17, 0.08, z), (0.22, 0.08, 0.06, z)],
             m['white'], n=6, bevel=0.012, phase=0)
        rails(0.05, 0.74, 0.055, 0.035, (0.32, 0.52))
        cyl(0.075, 0.08, (-0.18, 0, 0.4), m['gun'], n=16, bevel=0.01)
        cyl(0.05, 0.09, (-0.18, 0, 0.41), m['glow'], n=16)
    elif lv == 2:
        loft([(-0.34, 0.06, 0.06, z), (-0.2, 0.24, 0.09, z), (0.14, 0.2, 0.09, z), (0.26, 0.09, 0.07, z)],
             m['white'], n=6, bevel=0.012, phase=0)
        rails(0.05, 0.84, 0.06, 0.038, (0.3, 0.48, 0.66))
        for s in (-1, 1):
            cyl_x(-0.3, 0.12, 0.06, s * 0.24, 0.3, m['gun'], n=14, bevel=0.006)
            for cx in (-0.2, -0.06, 0.06):
                torus(0.063, 0.014, (cx, s * 0.24, 0.3), m['glow'], rot=(0, PI / 2, 0), nmaj=14, nmin=6)
        cyl(0.07, 0.06, (-0.18, 0, 0.42), m['glow'], n=16)
    elif lv == 3:
        housing(m, 0.3, 0.2, 0.36, 6, sx=1.15, mat='white')
        rails(0.08, 0.86, 0.065, 0.04, (0.3, 0.46, 0.62, 0.76), zz=0.36)
        for s in (-1, 1):
            plate([(-0.35, s * 0.18), (0.15, s * 0.3), (0.18, s * 0.38), (-0.4, s * 0.3)], 0.24, 0.32,
                  [m['plate'], m['glow']], bevel=0.012, inset=(0.03, -0.006, 1))
            cyl_x(-0.25, 0.1, 0.05, s * 0.21, 0.38, m['gun'], n=12)
        vent_box(m, 0.16, 0.3, 0.14, (-0.38, 0, 0.3))
    elif lv == 'A':  # Tachyon Lance
        housing(m, 0.32, 0.2, 0.36, 6, sx=1.2, mat='white')
        rails(0.05, 0.93, 0.07, 0.045, (), zz=0.36)
        cyl_x(0.1, 0.92, 0.03, 0, 0.37, m['hot'], n=10)
        for cx in (0.3, 0.45, 0.6, 0.75, 0.88):
            torus(0.12 - (cx - 0.3) * 0.05, 0.02, (cx, 0, 0.36), m['glow'], rot=(0, PI / 2, 0), nmaj=20, nmin=6)
        sphere(0.17, (-0.36, 0, 0.32), m['crys'], seg=20, rings=12)
        torus(0.2, 0.025, (-0.36, 0, 0.32), m['gun'], nmaj=32, nmin=6)
        halo((-0.36, 0, 0.28), 0.3, color=m['acc'], strength=3, alpha=0.55)
        for s in (-1, 1):
            plate([(-0.15, s * 0.2), (0.35, s * 0.24), (0.1, s * 0.4), (-0.3, s * 0.42)], 0.24, 0.31,
                  [m['plate'], m['glow']], bevel=0.012, inset=(0.03, -0.006, 1))
        halo((0.86, 0, 0.3), 0.08, color=m['acc'], strength=5, alpha=0.9)
    elif lv == 'B':  # Hunter Sentinel
        housing(m, 0.34, 0.2, 0.36, 8, mat='white')
        rails(0.12, 0.86, 0.06, 0.04, (0.36, 0.56, 0.74), zz=0.34)
        # big sensor eye
        sphere(0.2, (-0.06, 0, 0.42), m['gun'], seg=28, rings=14, scale=(1, 1, 0.55))
        torus(0.2, 0.02, (-0.06, 0, 0.42), m['plate'], nmaj=36, nmin=6)
        sphere(0.13, (-0.06, 0, 0.47), m['crys'], seg=24, rings=12, scale=(1, 1, 0.5))
        torus(0.08, 0.014, (-0.04, 0, 0.53), m['hot'], nmaj=24, nmin=6)
        sphere(0.04, (0.0, 0, 0.53), m['hot'], seg=12, rings=8)
        # side dish
        for s in (-1, 1):
            cyl(0.03, 0.05, (-0.1, s * 0.36, 0.33), m['plate'], n=24, r2=0.12)
            cyl(0.04, 0.02, (-0.1, s * 0.36, 0.36), m['glow'], n=16)
        cyl_x(-0.1, 0.4, 0.035, -0.2, 0.42, m['gun'], n=12)
        halo((-0.05, 0, 0.4), 0.28, color=m['acc'], strength=2.5, alpha=0.4)


def mortar(lv):
    m = M('mortar')
    if lv == 1:
        cyl(0.27, 0.18, (0, 0, 0.29), [m['plate'], m['gun']], n=20, r2=0.24, bevel=0.015, inset=(0.05, -0.01, 1))
        torus(0.21, 0.01, (0, 0, 0.385), m['glow'], nmaj=40, nmin=6)
        tube_up(m, -0.02, 0.48, 0.12, 0, 0.36, 38)
        for s in (-1, 1):
            box(0.2, 0.06, 0.16, (0.06, s * 0.17, 0.4), m['gun'], bevel=0.01)
        vent_box(m, 0.12, 0.26, 0.1, (-0.24, 0, 0.34))
    elif lv == 2:
        cyl(0.31, 0.18, (0, 0, 0.29), [m['plate'], m['gun']], n=24, r2=0.27, bevel=0.015, inset=(0.05, -0.01, 1))
        torus(0.24, 0.01, (0, 0, 0.385), m['glow'], nmaj=40, nmin=6)
        for y in (-0.14, 0.14):
            tube_up(m, -0.04, 0.5, 0.11, y, 0.36, 38)
        for s in (-1, 1):
            box(0.2, 0.05, 0.16, (0.06, s * 0.29, 0.38), m['gun'], bevel=0.01)
        vent_box(m, 0.16, 0.36, 0.12, (-0.3, 0, 0.34), mat='white')
    elif lv == 3:
        housing(m, 0.36, 0.2, 0.36, 8, mat='white')
        for y in (-0.17, 0.17):
            tube_up(m, -0.06, 0.56, 0.135, y, 0.4, 36)
        for s in (-1, 1):
            cyl_x(-0.45, -0.12, 0.08, s * 0.33, 0.32, m['gun'], n=16, bevel=0.008)
            torus(0.083, 0.016, (-0.3, s * 0.33, 0.32), m['glow'], rot=(0, PI / 2, 0), nmaj=16, nmin=6)
        box(0.06, 0.6, 0.18, (0.08, 0, 0.42), m['gun'], bevel=0.012)
        vent_box(m, 0.14, 0.3, 0.12, (-0.32, 0, 0.36))
    elif lv == 'A':  # Nova Artillery
        housing(m, 0.4, 0.18, 0.34, 8, mat='white')
        tube_up(m, -0.12, 0.72, 0.25, 0, 0.42, 30, cap='hot')
        sphere(0.13, (0.52, 0, 0.83), m['hot'], seg=20, rings=12)
        with Collect() as c:
            for i in range(5):
                box(0.035, 0.66, 0.05, (0.08 + i * 0.1, 0, 0.0), m['gun'], bevel=0.006)
                box(0.012, 0.6, 0.02, (0.08 + i * 0.1, 0, 0.03), m['soft'], bevel=0)
        group(c.objs, (-0.12, 0, 0.42), (0, -math.radians(30), 0))
        for s in (-1, 1):
            vent_box(m, 0.36, 0.13, 0.16, (-0.18, s * 0.37, 0.32))
        halo((0.6, 0, 0.75), 0.3, color=m['acc'], strength=4, alpha=0.8)
    elif lv == 'B':  # Cluster Bombard
        housing(m, 0.36, 0.18, 0.34, 8)
        with Collect() as c:
            box(0.5, 0.62, 0.3, (0.18, 0, 0), [m['white'], m['gun']], bevel=0.02, inset=(0.03, -0.01, 1))
            for yy in (-0.1, 0.1):
                box(0.4, 0.02, 0.012, (0.16, yy, 0.152), m['glow'], bevel=0)
            for y in (-0.2, 0, 0.2):
                for zz in (-0.075, 0.075):
                    cyl_x(0.4, 0.5, 0.07, y, zz, m['gun'], n=16)
                    cyl_x(0.48, 0.505, 0.05, y, zz, m['glow'], n=16)
        group(c.objs, (-0.02, 0, 0.42), (0, -math.radians(35), 0))
        for s in (-1, 1):
            box(0.4, 0.06, 0.24, (0.02, s * 0.36, 0.36), m['gun'], bevel=0.012)
        vent_box(m, 0.14, 0.34, 0.12, (-0.36, 0, 0.32))


def cryo(lv):
    m = M('cryo')
    def tank(x0, x1, r, y, z):
        cyl_x(x0, x1, r, y, z, m['white'], n=16, bevel=0.01)
        for k in range(2):
            cx = x0 + (x1 - x0) * (0.3 + 0.4 * k)
            torus(r * 1.03, r * 0.22, (cx, y, z), m['glow'], rot=(0, PI / 2, 0), nmaj=16, nmin=6)
    if lv == 1:
        housing(m, 0.26, 0.22, 0.38, 6, rot=0, mat='white')
        for s in (-1, 1):
            tank(-0.26, 0.12, 0.07, s * 0.2, 0.32)
        cyl_x(0.12, 0.5, 0.1, 0, 0.32, m['gun'], n=14, r2=0.055)
        octa(0.1, 0.055, 0.055, (0.56, 0, 0.32), m['crys'], back=0.06)
        halo((0.56, 0, 0.28), 0.12, color=m['acc'], strength=4, alpha=0.8)
        lens(m, 0.06, (-0.05, 0, 0.39))
    elif lv == 2:
        housing(m, 0.3, 0.22, 0.38, 6, rot=0, mat='white')
        for s in (-1, 1):
            tank(-0.3, 0.1, 0.065, s * 0.2, 0.34)
            tank(-0.26, 0.06, 0.055, s * 0.32, 0.28)
        cyl_x(0.12, 0.55, 0.11, 0, 0.32, m['gun'], n=14, r2=0.06)
        torus(0.1, 0.02, (0.3, 0, 0.32), m['glow'], rot=(0, PI / 2, 0), nmaj=16, nmin=6)
        cyl_x(0.5, 0.58, 0.05, 0, 0.32, m['plate'], n=20, r2=0.15)
        octa(0.14, 0.06, 0.06, (0.66, 0, 0.32), m['crys'], back=0.08)
        halo((0.64, 0, 0.28), 0.17, color=m['acc'], strength=4, alpha=0.8)
    elif lv == 3:
        housing(m, 0.34, 0.2, 0.38, 6, rot=0, mat='white')
        for s in (-1, 1):
            tank(-0.36, 0.08, 0.07, s * 0.22, 0.36)
            tank(-0.3, 0.04, 0.06, s * 0.36, 0.3)
        cyl_x(0.14, 0.6, 0.12, 0, 0.36, m['gun'], n=16, r2=0.07)
        torus(0.21, 0.03, (0.6, 0, 0.36), m['plate'], rot=(0, PI / 2, 0), nmaj=32, nmin=8)
        torus(0.17, 0.014, (0.61, 0, 0.36), m['glow'], rot=(0, PI / 2, 0), nmaj=32, nmin=6)
        octa(0.17, 0.07, 0.07, (0.68, 0, 0.36), m['crys'], back=0.1)
        for a in (0.7, -0.7):
            octa(0.1, 0.035, 0.035, (0.66, 0.1 * math.sin(a) * 1.4, 0.4), m['crys'], rot=(0, 0, a * 0.6))
        halo((0.68, 0, 0.3), 0.22, color=m['acc'], strength=4, alpha=0.8)
    elif lv == 'A':  # Absolute Zero
        housing(m, 0.38, 0.18, 0.34, 6, rot=0, mat='white')
        for s in (-1, 1):
            tank(-0.46, -0.04, 0.08, s * 0.26, 0.34)
        cyl(0.24, 0.08, (0.1, 0, 0.38), m['gun'], n=6, bevel=0.01)
        octa(0.55, 0.13, 0.13, (0.38, 0, 0.5), m['crys'], back=0.25, rot=(0, -math.radians(10), 0))
        for a, L, zz in ((0.55, 0.3, 0.45), (-0.55, 0.3, 0.45), (1.2, 0.22, 0.42), (-1.2, 0.22, 0.42),
                         (2.3, 0.16, 0.4), (-2.3, 0.16, 0.4)):
            octa(L, 0.06, 0.06, (0.12 + 0.12 * math.cos(a), 0.12 * math.sin(a), zz), m['crys'],
                 back=0.04, rot=(0, -0.3, a))
        halo((0.4, 0, 0.3), 0.55, 0.3, color=m['acc'], strength=2.5, alpha=0.55)
        halo((0.9, 0, 0.45), 0.1, color=m['acc'], strength=5, alpha=0.9)
    elif lv == 'B':  # Entropy Field
        torus(0.56, 0.055, (0, 0, 0.32), m['white'], nmaj=64, nmin=10)
        torus(0.51, 0.014, (0, 0, 0.34), m['glow'], nmaj=64, nmin=6)
        torus(0.62, 0.012, (0, 0, 0.32), m['soft'], nmaj=64, nmin=6)
        for i in range(6):
            a = TAU * i / 6
            box(0.1, 0.1, 0.12, (0.56 * math.cos(a), 0.56 * math.sin(a), 0.34), m['gun'], rot=(0, 0, a), bevel=0.012)
            sphere(0.04, (0.56 * math.cos(a), 0.56 * math.sin(a), 0.42), m['hot'], seg=12, rings=8)
            halo((0.56 * math.cos(a), 0.56 * math.sin(a), 0.36), 0.1, color=m['acc'], strength=3, alpha=0.6)
            if i % 2 == 1:
                box(0.4, 0.04, 0.03, (0.36 * math.cos(a), 0.36 * math.sin(a), 0.3), m['gun'], rot=(0, 0, a), bevel=0)
        housing(m, 0.26, 0.2, 0.38, 6, rot=0, mat='white')
        sphere(0.12, (0, 0, 0.42), m['crys'], seg=24, rings=12)
        cyl_x(0.1, 0.85, 0.035, 0, 0.36, m['gun'], n=10)
        octa(0.1, 0.05, 0.05, (0.88, 0, 0.36), m['crys'], back=0.05)
        halo((0, 0, 0.3), 0.45, color=m['acc'], strength=1.5, alpha=0.35, power=1.2)


def tesla(lv):
    m = M('tesla')
    def coil(R0, h0, rings_, top_r, z0=0.2):
        cyl(R0, 0.1, (0, 0, z0 + 0.05), [m['gun'], m['glow']], n=24, bevel=0.015, inset=(R0 * 0.2, -0.01, 1))
        cyl(R0 * 0.45, h0, (0, 0, z0 + 0.1 + h0 / 2), m['plate'], n=16, r2=R0 * 0.3)
        zt = z0 + 0.1 + h0
        for i, (R, zz) in enumerate(rings_):
            torus(R, 0.035, (0, 0, zz), m['gun'] if i % 2 == 0 else m['paint'], nmaj=40, nmin=8)
            torus(R, 0.011, (0, 0, zz + 0.032), m['glow'], nmaj=40, nmin=6)
        sphere(top_r, (0, 0, zt + top_r * 0.6), m['glow'], seg=24, rings=14)
        sphere(top_r * 0.55, (0, 0, zt + top_r * 1.25), m['hot'], seg=16, rings=10)
        halo((0, 0, zt - 0.2), top_r * 2.4, color=m['acc'], strength=3, alpha=0.6)
        return zt
    def prong(x1, z):
        box(x1 - 0.12, 0.07, 0.06, ((x1 + 0.12) / 2, 0, z), m['gun'], bevel=0.01)
        cyl_x(x1 - 0.02, x1 + 0.05, 0.04, 0, z, m['plate'], n=12)
        sphere(0.035, (x1 + 0.06, 0, z), m['hot'], seg=12, rings=8)
        halo((x1 + 0.06, 0, z - 0.02), 0.08, color=m['acc'], strength=4, alpha=0.8)
    if lv == 1:
        prong(0.46, 0.3)
        coil(0.25, 0.22, [(0.17, 0.4)], 0.08)
    elif lv == 2:
        prong(0.56, 0.3)
        coil(0.28, 0.26, [(0.22, 0.38), (0.15, 0.48)], 0.09)
        for i in range(3):
            a = PI / 3 + TAU * i / 3
            p = (0.32 * math.cos(a), 0.32 * math.sin(a))
            cyl(0.025, 0.14, (p[0], p[1], 0.32), m['gun'], n=8)
            sphere(0.04, (p[0], p[1], 0.41), m['hot'], seg=12, rings=8)
    elif lv == 3:
        prong(0.66, 0.32)
        coil(0.32, 0.3, [(0.27, 0.38), (0.2, 0.47), (0.13, 0.55)], 0.1)
        for i in range(4):
            a = PI / 4 + TAU * i / 4
            p = (0.4 * math.cos(a), 0.4 * math.sin(a))
            box(0.24, 0.05, 0.04, (0.27 * math.cos(a), 0.27 * math.sin(a), 0.26), m['gun'], rot=(0, 0, a), bevel=0)
            cyl(0.03, 0.16, (p[0], p[1], 0.32), m['gun'], n=8)
            sphere(0.05, (p[0], p[1], 0.43), m['hot'], seg=12, rings=8)
            halo((p[0], p[1], 0.38), 0.1, color=m['acc'], strength=3, alpha=0.6)
    elif lv == 'A':  # Storm Spire
        prong(0.84, 0.32)
        zt = coil(0.4, 0.42, [(0.38, 0.36), (0.3, 0.46), (0.22, 0.56), (0.15, 0.65), (0.09, 0.72)], 0.12)
        top = Vector((0, 0, zt + 0.07))
        rng = RNG(7)
        for i in range(6):
            a = TAU * i / 6 + PI / 6
            p = Vector((0.62 * math.cos(a), 0.62 * math.sin(a), 0.0))
            box(0.42, 0.06, 0.04, (0.4 * math.cos(a), 0.4 * math.sin(a), 0.22), m['gun'], rot=(0, 0, a), bevel=0)
            cyl(0.035, 0.24, (p.x, p.y, 0.32), m['plate'], n=8, r2=0.02)
            sphere(0.055, (p.x, p.y, 0.46), m['hot'], seg=12, rings=8)
            halo((p.x, p.y, 0.4), 0.12, color=m['acc'], strength=3, alpha=0.7)
            if i % 2 == 0:
                # zig-zag arc from top sphere to pylon
                end = Vector((p.x, p.y, 0.46))
                pts = [top]
                for k in range(1, 5):
                    q = top.lerp(end, k / 5)
                    q += Vector((rng.uniform(-.04, .04), rng.uniform(-.04, .04), rng.uniform(0, .05)))
                    pts.append(q)
                pts.append(end)
                for p0, p1 in zip(pts[:-1], pts[1:]):
                    cyl_dir(p0, p1, 0.009, m['hot'], n=6)
    elif lv == 'B':  # EMP Nexus
        prong(0.3, 0.3)
        cyl(0.3, 0.12, (0, 0, 0.26), [m['gun'], m['glow']], n=6, bevel=0.015, inset=(0.06, -0.01, 1))
        def dish(a, d, R, tilt):
            with Collect() as c:
                cyl(0.04, 0.08, (0, 0, 0.04), m['gun'], n=10)
                cyl(R * 0.25, 0.06, (0, 0, 0.1), m['plate'], n=24, r2=R)
                cyl(R * 0.8, 0.012, (0, 0, 0.13), m['dark'], n=24)
                torus(R * 0.55, 0.01, (0, 0, 0.136), m['glow'], nmaj=28, nmin=6)
                torus(R * 0.95, 0.014, (0, 0, 0.13), m['white'], nmaj=32, nmin=6)
                cyl_dir((0, 0, 0.13), (0, 0, 0.13 + R * 0.6), 0.01, m['gun'], n=6)
                sphere(0.035, (0, 0, 0.13 + R * 0.62), m['hot'], seg=12, rings=8)
            g = group(c.objs, (d * math.cos(a), d * math.sin(a), 0.3), (0, 0, 0))
            g.rotation_euler = Euler((0, math.radians(tilt), a))
        dish(0.0, 0.42, 0.27, 40)
        dish(TAU / 3, 0.38, 0.2, 35)
        dish(-TAU / 3, 0.38, 0.2, 35)
        sphere(0.11, (0, 0, 0.42), m['hot'], seg=20, rings=12)
        torus(0.16, 0.02, (0, 0, 0.38), m['white'], nmaj=32, nmin=6)
        halo((0, 0, 0.36), 0.32, color=m['acc'], strength=3, alpha=0.6)


def missile(lv):
    m = M('missile')
    def pod(x0, x1, y, w, h, z, nmis, mr):
        box(x1 - x0, w, h, ((x0 + x1) / 2, y, z), m['white'], bevel=0.015, inset=(0.025, -0.006))
        box(x1 - x0 - 0.12, 0.022, 0.012, ((x0 + x1) / 2 - 0.04, y, z + h / 2), m['glow'], bevel=0)
        box(0.04, w + 0.01, h + 0.01, (x1 - 0.03, y, z), m['gun'], bevel=0.008)
        box(0.05, w * 0.7, 0.01, (x0 + 0.05, y, z + h / 2), m['paint'], bevel=0)
        for k in range(nmis):
            yy = y + (k - (nmis - 1) / 2) * (w / nmis)
            cyl_x(x1 - 0.06, x1 + 0.08, mr, yy, z + 0.01, m['plate'], n=12)
            cyl_x(x1 + 0.08, x1 + 0.17, mr, yy, z + 0.01, m['hot'], n=12, r2=0.004)
    if lv == 1:
        housing(m, 0.22, 0.22, 0.38, 8)
        for s in (-1, 1):
            pod(-0.16, 0.3, s * 0.21, 0.13, 0.13, 0.33, 1, 0.042)
    elif lv == 2:
        housing(m, 0.25, 0.22, 0.38, 8)
        for s in (-1, 1):
            pod(-0.2, 0.36, s * 0.25, 0.19, 0.14, 0.34, 2, 0.04)
    elif lv == 3:
        housing(m, 0.28, 0.22, 0.4, 8)
        for s in (-1, 1):
            pod(-0.26, 0.42, s * 0.3, 0.27, 0.15, 0.35, 3, 0.04)
        cyl(0.03, 0.12, (-0.1, 0, 0.45), m['gun'], n=8)
        cyl(0.03, 0.04, (-0.1, 0, 0.52), m['plate'], n=24, r2=0.11)
        cyl(0.03, 0.01, (-0.1, 0, 0.545), m['glow'], n=16)
    elif lv == 'A':  # Swarm Rack
        housing(m, 0.26, 0.2, 0.38, 8)
        for s in (-1, 1):
            box(0.62, 0.34, 0.16, (0.04, s * 0.3, 0.32), m['white'], bevel=0.02)
            box(0.56, 0.3, 0.02, (0.04, s * 0.3, 0.405), m['dark'], bevel=0)
            for i in range(5):
                for j in range(3):
                    x = -0.2 + i * 0.12
                    y = s * 0.3 + (j - 1) * 0.095
                    cyl(0.038, 0.05, (x, y, 0.42), m['gun'], n=12)
                    cyl(0.026, 0.04, (x, y, 0.455), m['hot'], n=12, r2=0.004)
        plate([(0.36, -0.2), (0.62, 0), (0.36, 0.2), (0.3, 0)], 0.26, 0.36, [m['gun'], m['glow']], bevel=0.015,
              inset=(0.03, -0.006, 1))
        halo((0.04, 0, 0.3), 0.6, 0.6, color=m['acc'], strength=1.2, alpha=0.3, power=1.0)
    elif lv == 'B':  # Annihilator
        housing(m, 0.34, 0.18, 0.34, 8)
        cyl_x(-0.45, 0.62, 0.19, 0, 0.4, m['white'], n=24, bevel=0.01)
        for cx in (-0.25, 0.05, 0.35):
            torus(0.195, 0.022, (cx, 0, 0.4), m['glow'], rot=(0, PI / 2, 0), nmaj=28, nmin=6)
        cyl_x(0.56, 0.66, 0.22, 0, 0.4, m['gun'], n=24, bevel=0.01)
        cyl_x(0.6, 0.78, 0.15, 0, 0.4, m['plate'], n=20)
        cyl_x(0.78, 0.96, 0.15, 0, 0.4, m['hot'], n=20, r2=0.01)
        torus(0.15, 0.012, (0.74, 0, 0.4), m['glow'], rot=(0, PI / 2, 0), nmaj=24, nmin=6)
        for s in (-1, 1):
            vent_box(m, 0.5, 0.12, 0.16, (-0.05, s * 0.3, 0.32))
            box(0.2, 0.04, 0.06, (-0.52, s * 0.12, 0.4), m['gun'], bevel=0.008)
        halo((0.84, 0, 0.32), 0.1, color=m['acc'], strength=5, alpha=0.9)


SCALE = {1: 1.15, 2: 1.12, 3: 1.08, 'A': 1.0, 'B': 1.0}


SHADOW = {1: 0.36, 2: 0.42, 3: 0.48, 'A': 0.56, 'B': 0.56}


def build_turret(t, lv):
    with Collect() as c:
        BUILDERS[t](lv)
        # soft contact shadow so the head separates from its base when composited
        halo((0.0, 0, 0.12), SHADOW[lv], color=(0, 0, 0), strength=0.0, alpha=0.55, power=1.2)
    group(c.objs, scale=SCALE[lv])


BUILDERS = dict(pulse=pulse, rail=rail, mortar=mortar, cryo=cryo, tesla=tesla, missile=missile)


def assets():
    A = []
    for t in ('pulse', 'rail', 'mortar', 'cryo', 'tesla', 'missile'):
        A.append(dict(name=f'base_{t}', size=(128, 128), group='towers', frame=('fixed', FRAME),
                      build=(lambda t=t: build_base(t)), samples=64))
        for lv in (1, 2, 3, 'A', 'B'):
            A.append(dict(name=f'turret_{t}_{lv}', size=(128, 128), group='towers', frame=('fixed', FRAME),
                          build=(lambda t=t, lv=lv: build_turret(t, lv)), samples=64))
    return A
