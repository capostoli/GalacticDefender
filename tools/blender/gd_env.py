"""Planets (512px) and asteroids (128px)."""
import math
from gd_common import *
from gd_common import _new_mat, _MATS, _mix_in, _mix_out

PI = math.pi
LIGHT_DIR = Vector((-1.0, 1.0, 0.18)).normalized()


# ---------------------------------------------------------------------------- node helpers
class NT:
    def __init__(self, mat):
        self.nt = mat.node_tree
        self.n = self.nt.nodes
        self.b = self.n.get('Principled BSDF')
        self.tc = self.n.new('ShaderNodeTexCoord')

    def new(self, t, **props):
        nd = self.n.new(t)
        for k, v in props.items():
            setattr(nd, k, v)
        return nd

    def L(self, a, b):
        self.nt.links.new(a, b)

    def noise(self, scale, detail=6, rough=0.55, distort=0.0, vec=None, dim='3D', w=None):
        nz = self.new('ShaderNodeTexNoise')
        nz.inputs['Scale'].default_value = scale
        nz.inputs['Detail'].default_value = detail
        nz.inputs['Roughness'].default_value = rough
        nz.inputs['Distortion'].default_value = distort
        self.L(vec if vec is not None else self.tc.outputs['Object'], nz.inputs['Vector'])
        return nz

    def ramp(self, fac, stops):
        r = self.new('ShaderNodeValToRGB')
        el = r.color_ramp.elements
        el[0].position, el[0].color = stops[0][0], (*stops[0][1], 1)
        el[1].position, el[1].color = stops[-1][0], (*stops[-1][1], 1)
        for p, c in stops[1:-1]:
            e = el.new(p)
            e.color = (*c, 1)
        self.L(fac, r.inputs['Fac'])
        return r

    def math(self, op, a, b=None, clamp=False):
        mm = self.new('ShaderNodeMath', operation=op)
        mm.use_clamp = clamp
        for i, v in enumerate((a, b)):
            if v is None:
                continue
            if isinstance(v, (int, float)):
                mm.inputs[i].default_value = v
            else:
                self.L(v, mm.inputs[i])
        return mm.outputs[0]

    def maprange(self, v, a, b, c, d):
        mr = self.new('ShaderNodeMapRange')
        mr.inputs['From Min'].default_value = a
        mr.inputs['From Max'].default_value = b
        mr.inputs['To Min'].default_value = c
        mr.inputs['To Max'].default_value = d
        self.L(v, mr.inputs['Value'])
        return mr.outputs['Result']

    def mixc(self, fac, a, b):
        mx = self.new('ShaderNodeMix', data_type='RGBA')
        if isinstance(fac, (int, float)):
            mx.inputs[0].default_value = fac
        else:
            self.L(fac, mx.inputs[0])
        for name, v in (('A', a), ('B', b)):
            s = _mix_in(mx, name)
            if isinstance(v, tuple):
                s.default_value = (*v, 1)
            else:
                self.L(v, s)
        return _mix_out(mx)

    def bump(self, h, strength=0.3, dist=0.02):
        bp = self.new('ShaderNodeBump')
        bp.inputs['Strength'].default_value = strength
        bp.inputs['Distance'].default_value = dist
        self.L(h, bp.inputs['Height'])
        self.L(bp.outputs['Normal'], self.b.inputs['Normal'])
        return bp


def planet_mat(kind):
    m = _new_mat('planet_' + kind)
    t = NT(m)
    b = t.b
    b.inputs['Roughness'].default_value = 0.7
    if kind == 'lava':
        warp = t.noise(1.5, 4, 0.5)
        vec = t.new('ShaderNodeVectorMath', operation='ADD')
        t.L(t.tc.outputs['Object'], vec.inputs[0])
        sc = t.new('ShaderNodeVectorMath', operation='SCALE')
        t.L(warp.outputs['Color'], sc.inputs[0]); sc.inputs['Scale'].default_value = 0.35
        t.L(sc.outputs[0], vec.inputs[1])
        crust = t.noise(5, 10, 0.6, vec=vec.outputs[0])
        col = t.ramp(crust.outputs['Fac'], [(0.3, (0.025, 0.018, 0.018)), (0.55, (0.09, 0.05, 0.04)),
                                           (0.75, (0.2, 0.12, 0.09))])
        t.L(col.outputs['Color'], b.inputs['Base Color'])
        vo = t.new('ShaderNodeTexVoronoi', feature='DISTANCE_TO_EDGE')
        vo.inputs['Scale'].default_value = 5.0
        t.L(vec.outputs[0], vo.inputs['Vector'])
        crack = t.maprange(vo.outputs['Distance'], 0.0, 0.045, 1.0, 0.0)
        seas = t.maprange(t.noise(2.2, 6, 0.6, vec=vec.outputs[0]).outputs['Fac'], 0.52, 0.62, 0.0, 1.0)
        em = t.math('MAXIMUM', crack, seas)
        hot = t.ramp(em, [(0.0, (0.0, 0.0, 0.0)), (0.4, (0.8, 0.12, 0.0)), (0.8, (1.0, 0.45, 0.02)),
                          (1.0, (1.0, 0.8, 0.3))])
        t.L(hot.outputs['Color'], b.inputs['Emission Color'])
        b.inputs['Emission Strength'].default_value = 3.0
        t.bump(crust.outputs['Fac'], 0.5)
        return m
    if kind == 'ice':
        nz = t.noise(3, 10, 0.6, distort=0.4)
        col = t.ramp(nz.outputs['Fac'], [(0.35, (0.38, 0.55, 0.75)), (0.55, (0.7, 0.82, 0.92)),
                                         (0.75, (0.93, 0.96, 1.0))])
        vo = t.new('ShaderNodeTexVoronoi', feature='DISTANCE_TO_EDGE')
        vo.inputs['Scale'].default_value = 3.5
        t.L(t.tc.outputs['Object'], vo.inputs['Vector'])
        crack = t.maprange(vo.outputs['Distance'], 0.0, 0.03, 1.0, 0.0)
        c2 = t.mixc(crack, col.outputs['Color'], (0.1, 0.35, 0.65))
        t.L(c2, b.inputs['Base Color'])
        b.inputs['Roughness'].default_value = 0.35
        b.inputs['Coat Weight'].default_value = 0.4
        t.bump(nz.outputs['Fac'], 0.25)
        return m
    if kind == 'gas':
        sep = t.new('ShaderNodeSeparateXYZ')
        t.L(t.tc.outputs['Object'], sep.inputs[0])
        nz = t.noise(4, 6, 0.6, distort=1.5)
        warp = t.math('MULTIPLY', nz.outputs['Fac'], 0.22)
        yv = t.math('ADD', sep.outputs['Y'], warp)
        yv2 = t.math('MULTIPLY', yv, 0.5)
        yv3 = t.math('ADD', yv2, 0.5)
        col = t.ramp(yv3, [(0.0, (0.35, 0.18, 0.08)), (0.12, (0.85, 0.6, 0.35)), (0.2, (0.95, 0.85, 0.65)),
                           (0.3, (0.7, 0.35, 0.15)), (0.38, (0.95, 0.8, 0.55)), (0.46, (0.75, 0.45, 0.25)),
                           (0.54, (0.98, 0.9, 0.75)), (0.62, (0.6, 0.3, 0.12)), (0.7, (0.92, 0.75, 0.5)),
                           (0.8, (0.8, 0.5, 0.28)), (0.9, (0.96, 0.88, 0.7)), (1.0, (0.45, 0.25, 0.12))])
        # storm spot
        mp = t.new('ShaderNodeMapping')
        t.L(t.tc.outputs['Object'], mp.inputs['Vector'])
        mp.inputs['Location'].default_value = (-0.25, 0.22, 0)
        mp.inputs['Scale'].default_value = (0.2, 0.11, 1.0)
        gr = t.new('ShaderNodeTexGradient', gradient_type='SPHERICAL')
        t.L(mp.outputs[0], gr.inputs['Vector'])
        spot = t.maprange(gr.outputs['Fac'], 0.0, 0.3, 0.0, 1.0)
        c2 = t.mixc(spot, col.outputs['Color'], (0.75, 0.22, 0.08))
        t.L(c2, b.inputs['Base Color'])
        b.inputs['Roughness'].default_value = 0.6
        return m
    if kind == 'rock':
        nz = t.noise(4, 10, 0.6)
        col = t.ramp(nz.outputs['Fac'], [(0.3, (0.2, 0.15, 0.12)), (0.5, (0.4, 0.31, 0.25)),
                                         (0.7, (0.58, 0.48, 0.4))])
        h = t.math('MULTIPLY', nz.outputs['Fac'], 0.35)
        dark = None
        for sc, amp in ((3.0, 1.0), (7.0, 0.6), (15.0, 0.35)):
            vo = t.new('ShaderNodeTexVoronoi', feature='F1')
            vo.inputs['Scale'].default_value = sc
            vo.inputs['Randomness'].default_value = 1.0
            t.L(t.tc.outputs['Object'], vo.inputs['Vector'])
            d = vo.outputs['Distance']
            bowl = t.maprange(d, 0.0, 0.32, 0.0, 1.0)            # 0 centre -> 1 rim
            bowl = t.math('POWER', bowl, 2.0)
            rim = t.math('MULTIPLY', t.maprange(d, 0.3, 0.34, 0.0, 1.0), t.maprange(d, 0.34, 0.45, 1.0, 0.0))
            cr = t.math('ADD', t.math('MULTIPLY', bowl, amp), t.math('MULTIPLY', rim, amp * 0.5))
            h = t.math('ADD', h, cr)
            if dark is None:
                dark = t.maprange(d, 0.0, 0.3, 1.0, 0.0)
        c2 = t.mixc(t.math('MULTIPLY', dark, 0.35), col.outputs['Color'], (0.12, 0.09, 0.08))
        t.L(c2, b.inputs['Base Color'])
        b.inputs['Roughness'].default_value = 0.9
        t.bump(h, 0.55, 0.03)
        return m
    if kind == 'ocean':
        nz = t.noise(2.2, 10, 0.62, distort=0.3)
        land = t.maprange(nz.outputs['Fac'], 0.52, 0.56, 0.0, 1.0)
        landc = t.ramp(t.noise(6, 6, 0.6).outputs['Fac'], [(0.3, (0.08, 0.25, 0.06)), (0.6, (0.32, 0.36, 0.14)),
                                                          (0.8, (0.55, 0.45, 0.3))])
        deep = t.ramp(nz.outputs['Fac'], [(0.3, (0.005, 0.03, 0.14)), (0.52, (0.02, 0.15, 0.4))])
        c = t.mixc(land, deep.outputs['Color'], landc.outputs['Color'])
        t.L(c, b.inputs['Base Color'])
        rgh = t.maprange(land, 0, 1, 0.25, 0.85)
        t.L(rgh, b.inputs['Roughness'])
        t.bump(t.math('MULTIPLY', land, nz.outputs['Fac']), 0.3)
        return m


def clouds_mat(color=(1, 1, 1), scale=3.0, cover=0.55):
    m = _new_mat('clouds')
    t = NT(m)
    nz = t.noise(scale, 12, 0.6, distort=0.6)
    a = t.maprange(nz.outputs['Fac'], cover, cover + 0.12, 0.0, 0.95)
    t.b.inputs['Base Color'].default_value = (*color, 1)
    t.b.inputs['Roughness'].default_value = 0.9
    t.L(a, t.b.inputs['Alpha'])
    return m


def atmo_mat(color, strength=3.0, width=3.0):
    m = _new_mat('atmo')
    nt = m.node_tree
    nt.nodes.clear()
    t = NT.__new__(NT)
    t.nt, t.n = nt, nt.nodes
    out = t.new('ShaderNodeOutputMaterial')
    lw = t.new('ShaderNodeLayerWeight')
    lw.inputs['Blend'].default_value = 0.5
    f = t.math('POWER', lw.outputs['Facing'], width)
    geo = t.new('ShaderNodeNewGeometry')
    dot = t.new('ShaderNodeVectorMath', operation='DOT_PRODUCT')
    t.L(geo.outputs['Normal'], dot.inputs[0])
    dot.inputs[1].default_value = tuple(LIGHT_DIR)
    lit = t.maprange(dot.outputs['Value'], -0.35, 0.7, 0.0, 1.0)
    a = t.math('MULTIPLY', f, t.math('POWER', lit, 1.5))
    a = t.math('MULTIPLY', a, t.math('SUBTRACT', 1.0, geo.outputs['Backfacing']))
    tr = t.new('ShaderNodeBsdfTransparent')
    em = t.new('ShaderNodeEmission')
    em.inputs['Color'].default_value = (*color, 1)
    em.inputs['Strength'].default_value = strength
    mx = t.new('ShaderNodeMixShader')
    t.L(t.math('MINIMUM', a, 1.0), mx.inputs[0])
    t.L(tr.outputs[0], mx.inputs[1])
    t.L(em.outputs[0], mx.inputs[2])
    t.L(mx.outputs[0], out.inputs['Surface'])
    return m


def ring_mat():
    m = _new_mat('pring')
    t = NT(m)
    vl = t.new('ShaderNodeVectorMath', operation='LENGTH')
    t.L(t.tc.outputs['Object'], vl.inputs[0])
    r = t.maprange(vl.outputs['Value'], 0.68, 1.0, 0.0, 1.0)
    col = t.ramp(r, [(0.0, (0.45, 0.35, 0.25)), (0.15, (0.85, 0.72, 0.55)), (0.3, (0.6, 0.48, 0.35)),
                     (0.45, (0.92, 0.82, 0.65)), (0.55, (0.3, 0.24, 0.18)), (0.7, (0.8, 0.68, 0.5)),
                     (0.85, (0.65, 0.55, 0.42)), (1.0, (0.5, 0.42, 0.32))])
    al = t.ramp(r, [(0.0, (0.0, 0.0, 0.0)), (0.04, (0.55, 0.55, 0.55)), (0.3, (0.85, 0.85, 0.85)),
                    (0.5, (0.9, 0.9, 0.9)), (0.55, (0.15, 0.15, 0.15)), (0.6, (0.75, 0.75, 0.75)),
                    (0.95, (0.5, 0.5, 0.5)), (1.0, (0.0, 0.0, 0.0))])
    t.L(col.outputs['Color'], t.b.inputs['Base Color'])
    t.L(al.outputs['Color'], t.b.inputs['Alpha'])
    t.b.inputs['Roughness'].default_value = 0.8
    return m


# ---------------------------------------------------------------------------- builders
ATMO = dict(lava=((1.0, 0.35, 0.1), 2.5, 2.2), ice=((0.5, 0.85, 1.0), 3.0, 2.0), gas=((1.0, 0.8, 0.55), 2.5, 2.2),
            rock=((0.9, 0.7, 0.5), 1.5, 2.8), ocean=((0.3, 0.6, 1.0), 4.0, 1.8))


def planet(kind, R=0.84, loc=(0, 0, 0), ring_=None, tilt=(0.25, 0.0, -0.35)):
    """Builds a planet.  tilt rotates the texture so poles are not facing the camera."""
    with Collect() as c:
        sphere(R, (0, 0, 0), planet_mat(kind), seg=96, rings=48, rot=tilt)
        if kind == 'ocean':
            sphere(R * 1.012, (0, 0, 0), clouds_mat(), seg=96, rings=48, rot=(0.6, 0.3, 0.1))
        if kind == 'gas':
            pass
        col, st, w = ATMO[kind]
        sphere(R * 1.09, (0, 0, 0), atmo_mat(col, st, w), seg=96, rings=48)
        if ring_:
            bm = bm_ring(ring_[0], ring_[1], 0.0005, 128)
            o = obj_from_bm('pring', bm, ring_mat(), (0, 0, 0), (math.radians(-70), 0, math.radians(-12)))
            o.scale = (1, 1, 1)
    return group(c.objs, loc)


def planet_scene(kind):
    def build():
        if kind == 'gas':
            planet('gas', R=0.54, ring_=(0.68, 0.98))
        else:
            planet(kind, R=0.8)
        sun(tuple(LIGHT_DIR), 5.0, (1.0, 0.97, 0.92), 1.0, 'Key')
        setup_world(0.06, (0.4, 0.5, 0.8))
    return build


AST_TINT = [(0.24, 0.2, 0.17), (0.2, 0.2, 0.22), (0.28, 0.19, 0.15), (0.22, 0.21, 0.23)]


def asteroid(idx):
    def build():
        rng = RNG(idx * 31 + 5)
        bm = bmesh.new()
        bmesh.ops.create_icosphere(bm, subdivisions=4, radius=0.5)
        shapes = [(1.35, 0.85, 0.7), (1.0, 0.95, 0.75), (1.5, 0.7, 0.65), (1.15, 1.0, 0.8)]
        sx, sy, sz = shapes[(idx - 1) % 4]
        bmesh.ops.scale(bm, vec=(sx, sy, sz), verts=bm.verts)
        ob = obj_from_bm('asteroid', bm, asteroid_mat(idx), (0, 0, 0), (0.0, 0.0, rng.uniform(0, TAU)), smooth=False)
        displace(ob, 0.35 + 0.1 * (idx % 2), 0.5 + 0.1 * idx, 'CLOUDS', 2,
                 seed_off=(rng.uniform(-50, 50), rng.uniform(-50, 50), 0))
        displace(ob, 0.07, 0.12, 'CLOUDS', 3, seed_off=(rng.uniform(-50, 50), rng.uniform(-50, 50), 0))
        displace(ob, 0.12, 0.3, 'VORONOI', 2, seed_off=(rng.uniform(-50, 50), 0, 0), midlevel=0.3)
    return build


def asteroid_mat(idx):
    m = _new_mat('rock%d' % idx)
    t = NT(m)
    base = AST_TINT[(idx - 1) % 4]
    nz = t.noise(6, 12, 0.65)
    col = t.ramp(nz.outputs['Fac'], [(0.3, mul(base, 0.35)), (0.5, base), (0.72, lerp(base, (0.8, 0.75, 0.7), 0.5))])
    vo = t.new('ShaderNodeTexVoronoi', feature='F1')
    vo.inputs['Scale'].default_value = 7.0
    t.L(t.tc.outputs['Object'], vo.inputs['Vector'])
    pit = t.maprange(vo.outputs['Distance'], 0.0, 0.25, 1.0, 0.0)
    c2 = t.mixc(t.math('MULTIPLY', pit, 0.6), col.outputs['Color'], mul(base, 0.3))
    t.L(c2, t.b.inputs['Base Color'])
    t.b.inputs['Roughness'].default_value = 0.88
    h = t.math('ADD', nz.outputs['Fac'], t.math('MULTIPLY', pit, -0.5))
    t.bump(h, 1.0, 0.05)
    return m


def assets():
    A = []
    for k in ('lava', 'ice', 'gas', 'rock', 'ocean'):
        A.append(dict(name=f'planet_{k}', size=(512, 512), group='env', frame=('fixed', 2.0), build=planet_scene(k),
                      lights='none', samples=64, norot=True))
    for i in range(1, 5):
        A.append(dict(name=f'asteroid_{i}', size=(128, 128), group='env', frame=('fit', 0.86), build=asteroid(i),
                      samples=48, light_kw=dict(key=2.6, rim=2.0)))
    return A
