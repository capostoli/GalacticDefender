"""Enemy ships, bosses and the hero interceptor.  All point to +X; auto-framed."""
import math
import bmesh
from gd_common import *
from gd_common import _new_mat, _MATS

PI = math.pi


# ============================================================================ palettes
def E():
    return dict(
        hull=metal('e_hull', (0.30, 0.1, 0.33), 0.45, 0.32),
        hull2=metal('e_hull2', (0.42, 0.07, 0.13), 0.45, 0.34),
        dark=metal('e_dark', (0.11, 0.07, 0.14), 0.55, 0.3),
        bone=metal('e_bone', (0.5, 0.36, 0.46), 0.2, 0.4),
        steel=metal('e_steel', (0.26, 0.22, 0.3), 0.7, 0.3),
        mag=emit('e_mag', (1.0, 0.08, 0.55), 3.5),
        red=emit('e_red', (1.0, 0.07, 0.08), 3.5),
        org=emit('e_org', (1.0, 0.38, 0.03), 3.5),
        hot=emit('e_hot', (1.0, 0.55, 0.35), 6.0),
        cyan=emit('e_cyan', (0.15, 0.85, 1.0), 3.5),
        green=emit('e_green', (0.2, 1.0, 0.35), 3.5),
        blue=emit('e_blue', (0.2, 0.45, 1.0), 4.0),
        teal=emit('e_teal', (0.1, 0.9, 0.8), 3.5),
        violet=emit('e_violet', (0.6, 0.2, 1.0), 4.0),
    )


COL = dict(mag=(1.0, 0.08, 0.55), red=(1.0, 0.07, 0.08), org=(1.0, 0.38, 0.03), cyan=(0.15, 0.85, 1.0),
           green=(0.2, 1.0, 0.35), blue=(0.2, 0.45, 1.0), teal=(0.1, 0.9, 0.8), violet=(0.6, 0.2, 1.0),
           eng=(1.0, 0.3, 0.45), white=(1, 1, 1))


def organic(name, c1, c2, vein, vein_strength=2.0, scale=4.0):
    key = ('org', name)
    if key in _MATS:
        return _MATS[key]
    m = _new_mat(name)
    nt = m.node_tree
    b = nt.nodes.get('Principled BSDF')
    tc = nt.nodes.new('ShaderNodeTexCoord')
    nz = nt.nodes.new('ShaderNodeTexNoise'); nz.inputs['Scale'].default_value = scale
    nz.inputs['Detail'].default_value = 6
    nt.links.new(tc.outputs['Object'], nz.inputs['Vector'])
    ramp = nt.nodes.new('ShaderNodeValToRGB')
    ramp.color_ramp.elements[0].color = (*c1, 1)
    ramp.color_ramp.elements[1].color = (*c2, 1)
    nt.links.new(nz.outputs['Fac'], ramp.inputs['Fac'])
    nt.links.new(ramp.outputs['Color'], b.inputs['Base Color'])
    vo = nt.nodes.new('ShaderNodeTexVoronoi'); vo.feature = 'DISTANCE_TO_EDGE'
    vo.inputs['Scale'].default_value = scale * 1.3
    nt.links.new(tc.outputs['Object'], vo.inputs['Vector'])
    vr = nt.nodes.new('ShaderNodeMapRange')
    vr.inputs['From Min'].default_value = 0.0
    vr.inputs['From Max'].default_value = 0.025
    vr.inputs['To Min'].default_value = vein_strength
    vr.inputs['To Max'].default_value = 0.0
    nt.links.new(vo.outputs['Distance'], vr.inputs['Value'])
    b.inputs['Emission Color'].default_value = (*vein, 1)
    nt.links.new(vr.outputs['Result'], b.inputs['Emission Strength'])
    bump = nt.nodes.new('ShaderNodeBump'); bump.inputs['Strength'].default_value = 0.35
    nt.links.new(nz.outputs['Fac'], bump.inputs['Height'])
    nt.links.new(bump.outputs['Normal'], b.inputs['Normal'])
    b.inputs['Roughness'].default_value = 0.35
    b.inputs['Coat Weight'].default_value = 0.6
    _MATS[key] = m
    return m


# ============================================================================ parts
def engine(m, x, y, z, r, col='eng', mat='mag', plume=2.6, length=0.14):
    cyl_x(x - length, x, r * 1.15, y, z, m['steel'], n=14, r2=r * 1.25, bevel=0.0)
    cyl_x(x - length - 0.012, x - length + 0.01, r * 0.95, y, z, m['hot'], n=14)
    torus(r * 1.05, r * 0.18, (x - length, y, z), m[mat], rot=(0, PI / 2, 0), nmaj=16, nmin=6)
    c = COL[col] if isinstance(col, str) else col
    halo((x - length - r * plume * 0.8, y, z - 0.05), r * plume * 1.1, r * 1.35, color=c, strength=4.5, alpha=1.0,
         power=1.3)
    halo((x - length - r * 0.5, y, z - 0.04), r * 1.2, r * 1.0, color=lerp(c, (1, 1, 1), 0.4), strength=7,
         alpha=1.0, power=1.4)


def wing_pair(half, z0, z1, mat, bevel=0.015, inset=None):
    """half: polygon on +Y side. Creates it and its mirror."""
    plate(half, z0, z1, mat, bevel=bevel, inset=inset)
    plate([(x, -y) for x, y in half], z0, z1, mat, bevel=bevel, inset=inset)


def gline(p0, p1, z, w, mat, h=0.015):
    p0, p1 = Vector(p0), Vector(p1)
    d = p1 - p0
    return box(d.length, w, h, ((p0.x + p1.x) / 2, (p0.y + p1.y) / 2, z), mat,
               rot=(0, 0, math.atan2(d.y, d.x)), bevel=0)


def gline_pair(p0, p1, z, w, mat, h=0.015):
    gline(p0, p1, z, w, mat, h)
    gline((p0[0], -p0[1]), (p1[0], -p1[1]), z, w, mat, h)


def mini_turret(m, x, y, z, s=1.0, mat='steel', glow='red', twin=True):
    cyl(0.09 * s, 0.06 * s, (x, y, z), m[mat], n=10, bevel=0.01 * s)
    box(0.12 * s, 0.11 * s, 0.05 * s, (x - 0.01 * s, y, z + 0.045 * s), m['dark'], bevel=0.01 * s)
    for k in ((-1, 1) if twin else (0,)):
        cyl_x(x, x + 0.2 * s, 0.017 * s, y + k * 0.032 * s, z + 0.05 * s, m['steel'], n=8)
    cyl(0.025 * s, 0.02 * s, (x - 0.03 * s, y, z + 0.075 * s), m[glow], n=8)


def light_dots(m, pts, z, r, mat):
    for p in pts:
        cyl(r, 0.02, (p[0], p[1], z), m[mat], n=8)


# ============================================================================ enemies
def skitter():
    m = E()
    loft([(1.0, 0, 0, 0.1), (0.55, 0.1, 0.07, 0.1), (-0.2, 0.17, 0.1, 0.1), (-0.65, 0.14, 0.08, 0.1),
          (-0.75, 0.08, 0.05, 0.1)], m['hull2'], n=6, phase=0, bevel=0.012)
    wing_pair([(0.25, 0.1), (-0.55, 0.62), (-0.78, 0.6), (-0.55, 0.12)], 0.06, 0.11, m['hull'],
              inset=(0.03, 0.006))
    gline_pair((0.15, 0.13), (-0.55, 0.55), 0.12, 0.025, m['mag'])
    gline((0.8, 0), (-0.3, 0), 0.2, 0.03, m['mag'])
    sphere(0.06, (0.35, 0, 0.18), m['org'], seg=12, rings=8, scale=(1.8, 1, 0.6))
    engine(m, -0.72, 0, 0.1, 0.08)


def raider():
    m = E()
    loft([(0.75, 0, 0, 0.12), (0.5, 0.14, 0.09, 0.12), (-0.2, 0.25, 0.14, 0.12), (-0.6, 0.22, 0.12, 0.12),
          (-0.75, 0.14, 0.08, 0.12)], m['hull'], n=6, phase=0, bevel=0.015)
    # forward mandibles
    wing_pair([(1.0, 0.22), (0.95, 0.3), (0.2, 0.46), (0.0, 0.3), (0.35, 0.18)], 0.06, 0.16, m['hull2'],
              inset=(0.03, 0.008))
    # swept wings
    wing_pair([(0.0, 0.25), (-0.45, 0.85), (-0.7, 0.88), (-0.62, 0.55), (-0.55, 0.22)], 0.05, 0.12, m['hull'],
              inset=(0.04, 0.008))
    wing_pair([(-0.48, 0.82), (-0.9, 0.95), (-0.95, 0.88), (-0.66, 0.75)], 0.07, 0.13, m['dark'])
    gline_pair((0.3, 0.27), (0.9, 0.25), 0.17, 0.03, m['mag'])
    gline_pair((-0.1, 0.32), (-0.48, 0.78), 0.13, 0.03, m['mag'])
    sphere(0.09, (0.42, 0, 0.22), m['org'], seg=14, rings=8, scale=(1.6, 1, 0.6))
    box(0.3, 0.16, 0.08, (-0.25, 0, 0.26), [m['dark'], m['red']], bevel=0.015, inset=(0.03, -0.01, 1))
    for y in (-0.13, 0.13):
        engine(m, -0.72, y, 0.12, 0.08)


def mite():
    m = E()
    orgm = organic('mite_org', (0.32, 0.09, 0.3), (0.5, 0.14, 0.22), COL['mag'], 0.9, 3)
    sphere(0.42, (0, 0, 0.2), orgm, seg=24, rings=14, scale=(1.15, 0.9, 0.45))
    sphere(0.22, (0.42, 0, 0.22), m['hull2'], seg=20, rings=12, scale=(1, 1.1, 0.6))
    for s in (-1, 1):
        sphere(0.06, (0.55, s * 0.1, 0.3), m['red'], seg=12, rings=8)
        for k, a in enumerate((0.55, 1.35, 2.25)):
            base = Vector((0.15 - k * 0.22, s * 0.3, 0.2))
            knee = base + Vector((math.cos(a) * 0.25, s * math.sin(a) * 0.28, 0.12))
            foot = knee + Vector((math.cos(a) * 0.22, s * 0.25, -0.1))
            cyl_dir(base, knee, 0.035, m['dark'], n=8)
            cyl_dir(knee, foot, 0.025, m['dark'], n=8, r2=0.01)
            sphere(0.035, knee, m['steel'], seg=8, rings=6)
        # mandible
        cyl_dir((0.55, s * 0.12, 0.2), (0.78, s * 0.04, 0.2), 0.03, m['bone'], n=8, r2=0.008)
    for i in range(3):
        torus(0.2 - i * 0.03, 0.012, (-0.1 - i * 0.12, 0, 0.36 - i * 0.03), m['mag'], rot=(0, PI / 2, 0),
              nmaj=24, nmin=4, arc=PI, a0=0)
    halo((-0.48, 0, 0.1), 0.25, 0.15, color=COL['mag'], strength=4, alpha=0.8)


def bulwark():
    m = E()
    # main slab
    plate([(0.75, -0.45), (0.95, -0.25), (0.95, 0.25), (0.75, 0.45), (-0.75, 0.6), (-0.9, 0.45), (-0.9, -0.45),
           (-0.75, -0.6)], 0.0, 0.3, m['hull2'], bevel=0.04, inset=(0.06, 0.02))
    # layered armour plates
    for i, (x0, x1, w) in enumerate(((0.55, 0.9, 0.38), (0.05, 0.5, 0.48), (-0.45, 0.0, 0.52))):
        plate([(x1, -w + 0.06), (x1, w - 0.06), (x0, w), (x0, -w)], 0.3, 0.42, m['hull'], bevel=0.03,
              inset=(0.05, 0.01))
        gline((x0 - 0.02, -w + 0.02), (x0 - 0.02, w - 0.02), 0.33, 0.035, m['org'])
    # side sponsons
    for s in (-1, 1):
        plate([(0.5, s * 0.5), (0.6, s * 0.72), (-0.6, s * 0.82), (-0.85, s * 0.68), (-0.7, s * 0.5)], 0.05, 0.28,
              m['dark'], bevel=0.03, inset=(0.04, 0.01))
        gline((0.45, s * 0.64), (-0.6, s * 0.74), 0.29, 0.03, m['red'])
        mini_turret(m, -0.2, s * 0.66, 0.3, 1.0)
    # ram prow
    plate([(1.08, 0), (0.92, 0.3), (0.85, 0.3), (0.85, -0.3), (0.92, -0.3)], 0.08, 0.26, m['steel'], bevel=0.03)
    box(0.22, 0.3, 0.12, (-0.65, 0, 0.47), [m['dark'], m['red']], bevel=0.02, inset=(0.04, -0.01, 1))
    for y in (-0.42, -0.14, 0.14, 0.42):
        engine(m, -0.9, y, 0.15, 0.1, plume=2.2)


def warden():
    m = E()
    loft([(1.0, 0, 0, 0.12), (0.7, 0.12, 0.08, 0.12), (0.2, 0.22, 0.14, 0.14), (-0.5, 0.25, 0.15, 0.14),
          (-0.8, 0.18, 0.1, 0.12)], m['hull'], n=6, phase=0, bevel=0.015)
    for s in (-1, 1):
        plate([(0.2, s * 0.15), (0.05, s * 0.72), (-0.25, s * 0.75), (-0.35, s * 0.15)], 0.08, 0.16, m['hull2'],
              bevel=0.02, inset=(0.04, 0.008))
        box(0.3, 0.14, 0.16, (-0.1, s * 0.78, 0.18), m['steel'], bevel=0.025)
        sphere(0.11, (-0.1, s * 0.78, 0.3), m['cyan'], seg=20, rings=12)
        torus(0.14, 0.02, (-0.1, s * 0.78, 0.28), m['dark'], nmaj=24, nmin=6)
        halo((-0.1, s * 0.78, 0.2), 0.32, color=COL['cyan'], strength=3, alpha=0.7)
        gline((0.15, s * 0.2), (-0.05, s * 0.65), 0.17, 0.03, m['cyan'])
        engine(m, -0.78, s * 0.12, 0.12, 0.08)
    # top shield emitter
    cyl(0.14, 0.08, (-0.15, 0, 0.32), m['steel'], n=8, bevel=0.015)
    cyl(0.08, 0.06, (-0.15, 0, 0.38), m['cyan'], n=16)
    halo((-0.15, 0, 0.3), 0.25, color=COL['cyan'], strength=2, alpha=0.5)
    sphere(0.07, (0.55, 0, 0.22), m['mag'], seg=12, rings=8, scale=(1.6, 1, 0.6))
    gline((0.85, 0), (0.25, 0), 0.25, 0.03, m['mag'])


def wraith():
    m = E()
    dk = metal('wraith', (0.17, 0.15, 0.27), 0.75, 0.22, coat=0.6)
    half = [(1.0, 0.0), (-0.25, 0.92), (-0.55, 0.9), (-0.3, 0.42), (-0.55, 0.3), (-0.42, 0.0)]
    pts = half + [(x, -y) for x, y in reversed(half[1:-1])]
    plate(pts, 0.0, 0.09, dk, bevel=0.025)
    loft([(0.85, 0, 0, 0.09), (0.3, 0.12, 0.07, 0.09), (-0.3, 0.16, 0.07, 0.09), (-0.45, 0.1, 0.04, 0.09)], dk,
         n=6, phase=0, bevel=0.01)
    for s in (-1, 1):
        gline((0.9, s * 0.04), (-0.22, s * 0.86), 0.095, 0.022, m['teal'], 0.01)
        gline((-0.3, s * 0.45), (-0.5, s * 0.33), 0.095, 0.02, m['violet'], 0.01)
        gline((0.4, s * 0.22), (-0.1, s * 0.6), 0.095, 0.014, m['violet'], 0.01)
        gline((-0.27, s * 0.88), (-0.5, s * 0.87), 0.095, 0.018, m['teal'], 0.01)
        box(0.05, 0.22, 0.03, (-0.42, s * 0.15, 0.07), m['violet'], bevel=0)
        halo((-0.55, s * 0.15, 0.03), 0.2, 0.12, color=COL['violet'], strength=3, alpha=0.7)
    sphere(0.06, (0.45, 0, 0.16), m['teal'], seg=12, rings=8, scale=(2.2, 1, 0.5))


def brood():
    m = E()
    orgm = organic('brood_org', (0.32, 0.08, 0.28), (0.5, 0.12, 0.2), COL['mag'], 0.9, 2.5)
    sacm = organic('brood_sac', (0.9, 0.3, 0.1), (1.0, 0.5, 0.2), COL['org'], 2.0, 8)
    b = sphere(0.55, (0, 0, 0.2), orgm, seg=32, rings=16, scale=(1.25, 0.95, 0.55))
    displace(b, 0.08, 0.35)
    for (x, y, r) in ((0.55, 0.0, 0.3), (-0.25, 0.45, 0.28), (-0.25, -0.45, 0.28), (-0.6, 0.0, 0.26)):
        o = sphere(r, (x, y, 0.22), orgm, seg=24, rings=12, scale=(1, 1, 0.7))
        displace(o, 0.05, 0.25)
    for (x, y, r) in ((0.12, 0.28, 0.17), (0.12, -0.28, 0.17), (-0.3, 0.0, 0.2), (0.5, 0.18, 0.1),
                      (0.5, -0.18, 0.1), (-0.3, 0.55, 0.11), (-0.3, -0.55, 0.11)):
        sphere(r, (x, y, 0.4), sacm, seg=20, rings=10, scale=(1, 1, 0.6))
        halo((x, y, 0.36), r * 1.7, color=COL['org'], strength=2, alpha=0.5)
    # ribs
    for i in range(5):
        x = 0.35 - i * 0.18
        torus(0.42 - abs(i - 2) * 0.05, 0.03, (x, 0, 0.2), m['dark'], rot=(0, PI / 2, 0), nmaj=24, nmin=6,
              arc=PI * 0.9, a0=PI * 0.05)
    # maw + tendrils
    sphere(0.1, (0.8, 0, 0.25), m['mag'], seg=14, rings=8, scale=(0.6, 1.3, 0.6))
    rng = RNG(3)
    for k, y in enumerate((-0.3, -0.12, 0.12, 0.3)):
        p = Vector((-0.75, y, 0.15))
        r = 0.05
        for j in range(5):
            q = p + Vector((-0.12, y * 0.25 + rng.uniform(-0.05, 0.05), 0))
            cyl_dir(p, q, r, orgm, n=8, r2=r * 0.8)
            p, r = q, r * 0.8
        sphere(0.04, p, m['mag'], seg=8, rings=6)
    halo((-0.85, 0, 0.05), 0.35, 0.3, color=COL['mag'], strength=3, alpha=0.6)


def mender():
    m = E()
    sphere(0.42, (0, 0, 0.15), m['hull'], seg=8, rings=6, scale=(1.1, 1, 0.45), smooth=False)
    for i, a in enumerate((PI / 4, 3 * PI / 4, -3 * PI / 4, -PI / 4)):
        L = 0.85 if i in (0, 3) else 0.8
        p = (L * math.cos(a), L * math.sin(a))
        plate([(0.1 * math.cos(a + 1.2), 0.1 * math.sin(a + 1.2)), (p[0] + 0.12 * math.cos(a + 1.57),
               p[1] + 0.12 * math.sin(a + 1.57)), (p[0] + 0.12 * math.cos(a - 1.57), p[1] + 0.12 * math.sin(a - 1.57)),
               (0.1 * math.cos(a - 1.2), 0.1 * math.sin(a - 1.2))], 0.06, 0.16, m['hull2'], bevel=0.02,
              inset=(0.03, 0.008))
        cyl(0.11, 0.12, (p[0], p[1], 0.18), m['steel'], n=8, bevel=0.015)
        sphere(0.07, (p[0], p[1], 0.26), m['green'], seg=14, rings=8)
        halo((p[0], p[1], 0.16), 0.2, color=COL['green'], strength=3, alpha=0.6)
    # healing dome
    sphere(0.24, (0, 0, 0.28), crystal('mend_dome', COL['green'], 1.3), seg=28, rings=14, scale=(1, 1, 0.55))
    torus(0.25, 0.03, (0, 0, 0.27), m['dark'], nmaj=32, nmin=6)
    box(0.26, 0.07, 0.02, (0, 0, 0.42), m['green'], bevel=0)
    box(0.07, 0.26, 0.02, (0, 0, 0.42), m['green'], bevel=0)
    halo((0, 0, 0.2), 0.55, color=COL['green'], strength=1.5, alpha=0.4, power=1.3)
    plate([(0.75, 0), (0.45, 0.12), (0.4, -0.12)], 0.1, 0.18, m['hull2'], bevel=0.02)
    sphere(0.05, (0.48, 0, 0.22), m['mag'], seg=10, rings=6)
    engine(m, -0.42, 0, 0.12, 0.09)


def carrier():
    m = E()
    plate([(0.7, -0.75), (0.85, -0.5), (0.85, 0.5), (0.7, 0.75), (-0.55, 0.95), (-0.75, 0.8), (-0.75, -0.8),
           (-0.55, -0.95)], 0.0, 0.2, m['hull'], bevel=0.035, inset=(0.06, 0.015))
    # hangar bay (glowing recess)
    box(0.7, 0.46, 0.05, (0.5, 0, 0.22), m['dark'], bevel=0.01)
    box(0.6, 0.36, 0.02, (0.52, 0, 0.24), emit('hangar', (1.0, 0.45, 0.1), 2.5), bevel=0)
    for k in range(5):
        box(0.03, 0.4, 0.02, (0.3 + k * 0.1, 0, 0.255), m['dark'], bevel=0)
    halo((0.85, 0, 0.18), 0.3, 0.3, color=COL['org'], strength=2.5, alpha=0.6)
    # flight decks
    for s in (-1, 1):
        plate([(0.6, s * 0.3), (0.65, s * 0.85), (-0.5, s * 0.95), (-0.55, s * 0.3)], 0.2, 0.27, m['hull2'],
              bevel=0.02, inset=(0.03, 0.006))
        light_dots(m, [(0.55 - i * 0.12, s * 0.6) for i in range(9)], 0.28, 0.018, 'org')
        gline((0.6, s * 0.88), (-0.48, s * 0.97), 0.28, 0.03, m['mag'])
    # bridge tower
    box(0.3, 0.2, 0.25, (-0.35, 0, 0.3), [m['steel'], m['red']], bevel=0.03, inset=(0.04, -0.01, 1))
    for y in (-0.6, -0.2, 0.2, 0.6):
        engine(m, -0.75, y, 0.1, 0.09, plume=2.2)


def lancer():
    m = E()
    loft([(0.3, 0, 0, 0.12), (0.12, 0.16, 0.1, 0.12), (-0.5, 0.22, 0.12, 0.12), (-0.8, 0.16, 0.09, 0.12)],
         m['hull'], n=6, phase=0, bevel=0.012)
    wing_pair([(0.05, 0.14), (-0.15, 0.32), (-0.4, 0.3), (-0.3, 0.14)], 0.1, 0.17, m['dark'], inset=(0.02, 0.005))
    # giant spike
    cyl_x(0.0, 1.15, 0.11, 0, 0.14, m['bone'], n=8, r2=0.003)
    cyl_x(0.05, 0.95, 0.05, 0, 0.2, m['mag'], n=6, r2=0.003)
    for x in (0.15, 0.35):
        torus(0.1 - x * 0.1, 0.022, (x, 0, 0.14), m['dark'], rot=(0, PI / 2, 0), nmaj=12, nmin=6)
    halo((0.9, 0, 0.05), 0.35, 0.1, color=COL['mag'], strength=3, alpha=0.6)
    wing_pair([(-0.2, 0.12), (-0.7, 0.55), (-0.92, 0.55), (-0.62, 0.12)], 0.06, 0.12, m['hull2'],
              inset=(0.03, 0.006))
    gline_pair((-0.25, 0.18), (-0.7, 0.5), 0.125, 0.03, m['mag'])
    engine(m, -0.8, 0, 0.12, 0.09)


def disruptor():
    m = E()
    loft([(0.75, 0, 0, 0.12), (0.45, 0.2, 0.12, 0.12), (-0.3, 0.28, 0.14, 0.12), (-0.6, 0.18, 0.1, 0.12)],
         m['hull'], n=6, phase=0, bevel=0.015)
    torus(0.68, 0.05, (0, 0, 0.18), m['steel'], nmaj=64, nmin=8)
    torus(0.68, 0.018, (0, 0, 0.23), m['blue'], nmaj=64, nmin=6)
    for i in range(8):
        a = TAU * i / 8 + PI / 8
        p = (0.68 * math.cos(a), 0.68 * math.sin(a))
        box(0.12, 0.08, 0.1, (p[0], p[1], 0.2), m['dark'], rot=(0, 0, a), bevel=0.012)
        cyl_dir((p[0], p[1], 0.22), (0.9 * math.cos(a), 0.9 * math.sin(a), 0.22), 0.016, m['steel'], n=6,
                r2=0.006)
        sphere(0.03, (0.9 * math.cos(a), 0.9 * math.sin(a), 0.22), m['blue'], seg=8, rings=6)
        halo((0.9 * math.cos(a), 0.9 * math.sin(a), 0.18), 0.08, color=COL['blue'], strength=4, alpha=0.7)
    for a in (PI / 2, -PI / 2, PI * 0.15, -PI * 0.15, PI * 0.85, -PI * 0.85):
        cyl_dir((0.2 * math.cos(a), 0.2 * math.sin(a), 0.15), (0.64 * math.cos(a), 0.64 * math.sin(a), 0.18),
                0.025, m['dark'], n=6)
    sphere(0.16, (0, 0, 0.27), m['blue'], seg=20, rings=10, scale=(1, 1, 0.6))
    torus(0.18, 0.025, (0, 0, 0.26), m['dark'], nmaj=24, nmin=6)
    halo((0, 0, 0.2), 0.35, color=COL['blue'], strength=2.5, alpha=0.6)
    sphere(0.05, (0.55, 0, 0.2), m['mag'], seg=10, rings=6, scale=(1.6, 1, 0.6))
    for y in (-0.1, 0.1):
        engine(m, -0.58, y, 0.12, 0.07)


def titan():
    m = E()
    loft([(1.05, 0, 0, 0.15), (0.8, 0.18, 0.1, 0.15), (0.3, 0.38, 0.18, 0.15), (-0.5, 0.42, 0.2, 0.15),
          (-0.85, 0.32, 0.15, 0.15)], m['hull'], n=6, phase=0, bevel=0.02)
    for s in (-1, 1):
        plate([(0.55, s * 0.3), (0.3, s * 0.62), (-0.6, s * 0.7), (-0.75, s * 0.4)], 0.08, 0.22, m['hull2'],
              bevel=0.025, inset=(0.04, 0.01))
        gline((0.45, s * 0.42), (-0.55, s * 0.62), 0.23, 0.025, m['red'])
        for x, y in ((0.35, 0.6), (-0.65, 0.68)):
            box(0.14, 0.14, 0.12, (x, s * y, 0.25), m['steel'], bevel=0.02)
            sphere(0.07, (x, s * y, 0.33), m['cyan'], seg=14, rings=8)
            halo((x, s * y, 0.25), 0.18, color=COL['cyan'], strength=3, alpha=0.7)
    # armour spine
    for i, x in enumerate((0.55, 0.2, -0.15, -0.5)):
        plate([(x + 0.15, -0.18), (x + 0.15, 0.18), (x - 0.15, 0.24), (x - 0.15, -0.24)], 0.3, 0.36, m['steel'],
              bevel=0.02, inset=(0.03, 0.006))
    mini_turret(m, 0.55, 0, 0.36, 1.3)
    mini_turret(m, 0.2, 0, 0.36, 1.3)
    mini_turret(m, 0.0, 0.42, 0.24, 1.0)
    mini_turret(m, 0.0, -0.42, 0.24, 1.0)
    box(0.25, 0.22, 0.14, (-0.35, 0, 0.42), [m['dark'], m['red']], bevel=0.02, inset=(0.04, -0.01, 1))
    gline((1.0, 0), (0.75, 0), 0.24, 0.03, m['mag'])
    for y in (-0.22, 0, 0.22):
        engine(m, -0.85, y, 0.15, 0.1)


# ============================================================================ bosses
def ravager():
    m = E()
    plate([(1.15, 0), (0.6, 0.38), (0.2, 0.5), (-0.5, 0.62), (-0.8, 0.58), (-0.9, 0.3), (-0.9, -0.3),
           (-0.8, -0.58), (-0.5, -0.62), (0.2, -0.5), (0.6, -0.38)], 0.0, 0.25, m['hull2'], bevel=0.035,
          inset=(0.06, 0.02))
    plate([(0.95, 0), (0.5, 0.26), (-0.6, 0.4), (-0.7, 0.0), (-0.6, -0.4), (0.5, -0.26)], 0.25, 0.38, m['hull'],
          bevel=0.03, inset=(0.05, 0.01))
    plate([(0.6, 0), (0.25, 0.14), (-0.5, 0.22), (-0.55, -0.22), (0.25, -0.14)], 0.38, 0.48, m['steel'],
          bevel=0.025, inset=(0.03, 0.008))
    # side wings
    for s in (-1, 1):
        plate([(0.1, s * 0.45), (-0.2, s * 0.95), (-0.55, s * 1.0), (-0.65, s * 0.6)], 0.05, 0.2, m['hull'],
              bevel=0.03, inset=(0.04, 0.01))
        gline((0.05, s * 0.52), (-0.22, s * 0.9), 0.21, 0.025, m['red'])
        gline((0.85, s * 0.12), (0.2, s * 0.47), 0.26, 0.022, m['org'])
        gline((-0.55, s * 0.95), (-0.6, s * 0.62), 0.21, 0.025, m['red'])
        for k in range(4):
            mini_turret(m, 0.45 - k * 0.28, s * (0.33 + k * 0.06), 0.25, 0.75)
        mini_turret(m, -0.35, s * 0.8, 0.2, 0.75)
    mini_turret(m, 0.5, 0, 0.48, 1.0)
    mini_turret(m, 0.25, 0, 0.48, 1.0)
    # bridge
    box(0.22, 0.24, 0.16, (-0.3, 0, 0.56), [m['dark'], m['red']], bevel=0.025, inset=(0.04, -0.01, 1))
    for i in range(5):
        box(0.04, 0.3, 0.02, (-0.05 - i * 0.07, 0, 0.49), m['org'], bevel=0)
    for y in (-0.42, -0.21, 0, 0.21, 0.42):
        engine(m, -0.9, y, 0.13, 0.09 if y else 0.11, plume=2.4)


def hivemother():
    m = E()
    orgm = organic('hive_org', (0.22, 0.05, 0.22), (0.4, 0.08, 0.16), COL['mag'], 0.9, 2.0)
    sacm = organic('hive_sac', (1.0, 0.35, 0.1), (1.0, 0.15, 0.4), COL['org'], 2.0, 7)
    body = sphere(0.75, (0, 0, 0.2), orgm, seg=40, rings=20, scale=(1.25, 0.95, 0.5))
    displace(body, 0.12, 0.4)
    head = sphere(0.32, (0.85, 0, 0.22), orgm, seg=28, rings=14, scale=(1.1, 1, 0.6))
    displace(head, 0.05, 0.25)
    rng = RNG(11)
    for i in range(30):
        a = TAU * i / 30 * 2.618 + rng.uniform(-0.3, 0.3)
        rr = 0.75 * math.sqrt((i + 0.5) / 30)
        x, y = rr * math.cos(a) * 1.15, rr * math.sin(a) * 0.85
        r = rng.uniform(0.07, 0.16)
        ex = (x / 0.94) ** 2 + (y / 0.71) ** 2
        zt = 0.2 + 0.375 * math.sqrt(max(0.0, 1 - ex)) + r * 0.25
        sphere(r, (x, y, zt), sacm, seg=18, rings=10, scale=(1, 1, 0.7))
        if r > 0.11:
            halo((x, y, zt - 0.05), r * 1.8, color=COL["org"], strength=2, alpha=0.45)
    # maw with glowing teeth
    sphere(0.14, (1.12, 0, 0.25), m['mag'], seg=16, rings=8, scale=(0.5, 1.4, 0.6))
    for s in (-1, 1):
        for k in range(3):
            cyl_dir((1.0, s * (0.12 + k * 0.08), 0.25), (1.2, s * (0.06 + k * 0.05), 0.25), 0.025, m['bone'],
                    n=6, r2=0.004)
        sphere(0.045, (0.92, s * 0.18, 0.38), m['red'], seg=10, rings=6)
    # tentacles
    for k, y in enumerate((-0.6, -0.35, -0.12, 0.12, 0.35, 0.6)):
        p = Vector((-0.8, y, 0.15))
        r = 0.07
        ang = math.atan2(y, -1) + rng.uniform(-0.2, 0.2)
        for j in range(6):
            ang += rng.uniform(-0.35, 0.35)
            q = p + Vector((math.cos(ang) * 0.13, math.sin(ang) * 0.13, 0))
            cyl_dir(p, q, r, orgm, n=8, r2=r * 0.82)
            p, r = q, r * 0.82
        sphere(0.035, p, m['mag'], seg=8, rings=6)
    halo((-0.95, 0, 0.05), 0.4, 0.5, color=COL['mag'], strength=2.5, alpha=0.5)


def leviathan():
    m = E()
    plate_m = metal('lev', (0.2, 0.15, 0.3), 0.7, 0.25, coat=0.5)
    fin_m = metal('lev_fin', (0.3, 0.12, 0.38), 0.5, 0.3)
    core = emit('lev_core', COL['violet'], 5.0)
    pts = []
    N = 20
    for i in range(N):
        t = i / (N - 1)
        x = 0.95 - t * 1.75
        y = 0.62 * math.sin(t * TAU * 0.85 + 0.15) * (0.25 + 0.75 * t)
        pts.append(Vector((x, y, 0.15)))
    for i in range(N - 1):
        t = i / (N - 1)
        r = 0.27 * (1 - t) ** 0.9 + 0.035
        p, q = pts[i], pts[i + 1]
        d = (q - p)
        ang = math.atan2(d.y, d.x)
        sphere(r, (p + q) / 2, plate_m, seg=8, rings=5, scale=(max(1.0, d.length / r * 0.75), 1.0, 0.6),
               rot=(0, 0, ang), smooth=False)
        if 1 < i < N - 2:
            box(d.length * 0.45, 0.03, 0.02, ((p.x + q.x) / 2, (p.y + q.y) / 2, 0.15 + r * 0.6), core,
                rot=(0, 0, ang), bevel=0)
        if 1 < i < N - 3 and i % 2 == 0:
            for s in (-1, 1):
                nrm = Vector((-math.sin(ang), math.cos(ang), 0)) * s
                a = p + nrm * r * 0.7
                b = p + nrm * (r * 1.9 + 0.08) + d.normalized() * 0.12
                c = q + nrm * r * 0.6
                plate([(a.x, a.y), (b.x, b.y), (c.x, c.y)], 0.12, 0.16, fin_m, bevel=0.01)
                gline((a.x, a.y), (b.x, b.y), 0.165, 0.014, core, 0.008)
    c = pts[7]
    sphere(0.2, (c.x, c.y, 0.3), core, seg=24, rings=12)
    torus(0.23, 0.035, (c.x, c.y, 0.28), m['dark'], nmaj=32, nmin=6)
    for k in range(6):
        a = TAU * k / 6
        cyl_dir((c.x + 0.24 * math.cos(a), c.y + 0.24 * math.sin(a), 0.28),
                (c.x + 0.36 * math.cos(a), c.y + 0.36 * math.sin(a), 0.2), 0.03, m['bone'], n=6, r2=0.005)
    halo((c.x, c.y, 0.22), 0.55, color=COL['violet'], strength=3, alpha=0.75)
    h = pts[0]
    sphere(0.3, (h.x + 0.05, h.y, 0.2), plate_m, seg=10, rings=6, scale=(1.4, 1.05, 0.6), smooth=False)
    for s in (-1, 1):
        plate([(h.x + 0.1, s * 0.1 + h.y), (h.x + 0.55, s * 0.06 + h.y), (h.x + 0.4, s * 0.22 + h.y),
               (h.x + 0.0, s * 0.32 + h.y)], 0.12, 0.2, m['bone'], bevel=0.015)
        plate([(h.x - 0.1, s * 0.2 + h.y), (h.x - 0.5, s * 0.55 + h.y), (h.x - 0.25, s * 0.24 + h.y)], 0.2,
              0.26, fin_m, bevel=0.01)
        sphere(0.04, (h.x + 0.22, h.y + s * 0.13, 0.33), core, seg=10, rings=6)
    sphere(0.09, (h.x + 0.12, h.y, 0.36), core, seg=14, rings=8, scale=(1.3, 1, 0.6))
    sphere(0.035, (h.x + 0.17, h.y, 0.4), emit('lev_eye', (1, 0.85, 1), 8), seg=10, rings=6)
    halo((h.x + 0.12, h.y, 0.3), 0.25, color=COL['violet'], strength=4, alpha=0.8)
    tail = pts[-1]
    halo((tail.x - 0.05, tail.y, 0.1), 0.14, color=COL['violet'], strength=3, alpha=0.6)


# ============================================================================ hero
def hero():
    wht = metal('h_white', (0.82, 0.84, 0.88), 0.25, 0.28, coat=0.5)
    blu = metal('h_blue', (0.08, 0.25, 0.75), 0.4, 0.3, coat=0.5)
    gun = metal('h_gun', (0.2, 0.22, 0.26), 0.7, 0.3)
    cy = emit('h_cyan', (0.1, 0.85, 1.0), 4.0)
    glass = crystal('h_glass', (0.1, 0.6, 1.0), 0.6)
    loft([(1.0, 0, 0, 0.12), (0.7, 0.08, 0.06, 0.12), (0.2, 0.17, 0.11, 0.13), (-0.5, 0.2, 0.12, 0.13),
          (-0.75, 0.17, 0.1, 0.13)], wht, n=8, bevel=0.012)
    sphere(0.1, (0.35, 0, 0.23), glass, seg=20, rings=10, scale=(2.2, 0.9, 0.6))
    # wings
    for s in (-1, 1):
        plate([(0.25, s * 0.12), (-0.45, s * 0.78), (-0.62, s * 0.8), (-0.55, s * 0.15)], 0.06, 0.12, wht,
              bevel=0.015, inset=(0.035, 0.006))
        plate([(-0.12, s * 0.38), (-0.45, s * 0.74), (-0.56, s * 0.74), (-0.5, s * 0.4)], 0.12, 0.13, blu, bevel=0)
        # canards
        plate([(0.62, s * 0.07), (0.42, s * 0.3), (0.35, s * 0.3), (0.4, s * 0.08)], 0.1, 0.14, blu, bevel=0.01)
        # wingtip cannons + light
        cyl_x(-0.55, 0.05, 0.025, s * 0.79, 0.1, gun, n=8)
        cyl(0.025, 0.02, (-0.55, s * 0.8, 0.14), cy, n=8)
        halo((-0.56, s * 0.8, 0.1), 0.07, color=(0.1, 0.85, 1.0), strength=4, alpha=0.8)
        # engine pods
        cyl_x(-0.82, -0.25, 0.085, s * 0.17, 0.12, wht, n=12, bevel=0.0)
        box(0.4, 0.02, 0.01, (-0.5, s * 0.17, 0.21), blu, bevel=0)
        cyl_x(-0.88, -0.8, 0.075, s * 0.17, 0.12, gun, n=12, r2=0.085)
        cyl_x(-0.9, -0.87, 0.065, s * 0.17, 0.12, cy, n=12)
        halo((-1.05, s * 0.17, 0.06), 0.24, 0.09, color=(0.1, 0.85, 1.0), strength=5, alpha=0.9, power=1.6)
        halo((-0.93, s * 0.17, 0.07), 0.09, color=(0.6, 0.95, 1.0), strength=7, alpha=0.95, power=1.5)
    box(0.5, 0.03, 0.012, (0.05, 0, 0.255), blu, bevel=0)
    gline((0.85, 0), (0.62, 0), 0.19, 0.025, blu)


# ============================================================================ registry
def assets():
    S = []
    def add(name, fn, size=128, fill=0.85, group_='enemies', samples=64):
        S.append(dict(name=name, size=(size, size), group=group_, frame=('fit', fill), build=fn, samples=samples))
    add('skitter', skitter, fill=0.8)
    add('raider', raider)
    add('mite', mite, fill=0.55)
    add('bulwark', bulwark)
    add('warden', warden)
    add('wraith', wraith)
    add('brood', brood)
    add('mender', mender)
    add('carrier', carrier)
    add('lancer', lancer)
    add('disruptor', disruptor)
    add('titan', titan, fill=0.87)
    add('ravager', ravager, 256, 0.86, 'bosses', 64)
    add('hivemother', hivemother, 256, 0.86, 'bosses', 64)
    add('leviathan', leviathan, 256, 0.86, 'bosses', 64)
    add('hero', hero, 128, 0.84, 'specials')
    return S
