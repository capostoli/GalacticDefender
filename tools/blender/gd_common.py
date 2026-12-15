"""Shared helpers for the Galactic Defender sprite generator (Blender 5.x, Cycles).

Conventions
-----------
* World +X  = image right (ship noses / barrels point here).
* World +Y  = image up.  Camera looks straight down -Z (orthographic).
* Pivot (rotation centre) = world origin = image centre.
"""
import math
import random

import bpy
import bmesh
import numpy as np
from mathutils import Vector, Matrix, Euler

TAU = math.tau


# --------------------------------------------------------------------------- colours
def srgb_to_lin(c):
    return c / 12.92 if c <= 0.04045 else ((c + 0.055) / 1.055) ** 2.4


def hexc(h):
    h = h.lstrip('#')
    return tuple(srgb_to_lin(int(h[i:i + 2], 16) / 255.0) for i in (0, 2, 4))


def mul(c, k):
    return tuple(min(1.0, x * k) for x in c)


def lerp(a, b, t):
    return tuple(x + (y - x) * t for x, y in zip(a, b))


# --------------------------------------------------------------------------- scene / render
def setup_cycles():
    sc = bpy.context.scene
    sc.render.engine = 'CYCLES'
    prefs = bpy.context.preferences.addons['cycles'].preferences
    ok = False
    for dev in ('OPTIX', 'CUDA'):
        try:
            prefs.compute_device_type = dev
            prefs.get_devices()
            found = False
            for d in prefs.devices:
                d.use = (d.type == dev)
                found = found or d.use
            if found:
                ok = True
                break
        except Exception:
            pass
    sc.cycles.device = 'GPU' if ok else 'CPU'
    sc.cycles.samples = 64
    sc.cycles.use_adaptive_sampling = True
    sc.cycles.adaptive_threshold = 0.02
    sc.cycles.use_denoising = True
    try:
        sc.cycles.denoiser = 'OPENIMAGEDENOISE'
    except Exception:
        pass
    sc.cycles.max_bounces = 6
    sc.cycles.diffuse_bounces = 2
    sc.cycles.glossy_bounces = 2
    sc.cycles.transmission_bounces = 4
    sc.cycles.transparent_max_bounces = 16
    sc.cycles.caustics_reflective = False
    sc.cycles.caustics_refractive = False
    sc.cycles.blur_glossy = 1.0
    sc.render.film_transparent = True
    sc.render.resolution_percentage = 100
    sc.render.use_persistent_data = False
    ims = sc.render.image_settings
    try:
        ims.media_type = 'IMAGE'
    except Exception:
        pass
    ims.file_format = 'PNG'
    ims.color_mode = 'RGBA'
    ims.color_depth = '8'
    ims.compression = 90
    vs = sc.view_settings
    import os as _os
    vs.view_transform = _os.environ.get('GD_VT', 'Khronos PBR Neutral')
    for look in (_os.environ.get('GD_LOOK', 'None'), 'AgX - Medium High Contrast', 'None'):
        try:
            vs.look = look
            break
        except Exception:
            continue
    vs.exposure = 0.0
    vs.gamma = 1.0
    return 'GPU' if ok else 'CPU'


_MATS = {}


def clear_scene():
    for o in list(bpy.data.objects):
        bpy.data.objects.remove(o, do_unlink=True)
    for coll in (bpy.data.meshes, bpy.data.materials, bpy.data.lights, bpy.data.cameras,
                 bpy.data.textures, bpy.data.curves, bpy.data.node_groups):
        for b in list(coll):
            try:
                coll.remove(b)
            except Exception:
                pass
    for w in list(bpy.data.worlds):
        bpy.data.worlds.remove(w)
    _MATS.clear()


def link(ob):
    bpy.context.scene.collection.objects.link(ob)
    return ob


def setup_world(strength=0.35, color=(0.55, 0.6, 0.75), stars=False):
    w = bpy.data.worlds.new('World')
    bpy.context.scene.world = w
    try:
        w.use_nodes = True
    except Exception:
        pass
    nt = w.node_tree
    nt.nodes.clear()
    out = nt.nodes.new('ShaderNodeOutputWorld')
    if not stars:
        bg = nt.nodes.new('ShaderNodeBackground')
        bg.inputs['Color'].default_value = (*color, 1)
        bg.inputs['Strength'].default_value = strength
        nt.links.new(bg.outputs[0], out.inputs['Surface'])
        return w
    # Starfield + faint nebula for the key art.  Lighting uses a separate dim
    # background so stars do not light the scene.
    lp = nt.nodes.new('ShaderNodeLightPath')
    tc = nt.nodes.new('ShaderNodeTexCoord')
    vor = nt.nodes.new('ShaderNodeTexVoronoi')
    vor.inputs['Scale'].default_value = 420.0
    try:
        vor.inputs['Randomness'].default_value = 1.0
    except Exception:
        pass
    nt.links.new(tc.outputs['Generated'], vor.inputs['Vector'])
    ramp = nt.nodes.new('ShaderNodeValToRGB')
    ramp.color_ramp.elements[0].position = 0.0
    ramp.color_ramp.elements[0].color = (1, 1, 1, 1)
    ramp.color_ramp.elements[1].position = 0.06
    ramp.color_ramp.elements[1].color = (0, 0, 0, 1)
    nt.links.new(vor.outputs['Distance'], ramp.inputs['Fac'])
    # star brightness variation
    nz = nt.nodes.new('ShaderNodeTexNoise')
    nz.inputs['Scale'].default_value = 60.0
    nt.links.new(tc.outputs['Generated'], nz.inputs['Vector'])
    m1 = nt.nodes.new('ShaderNodeMath'); m1.operation = 'POWER'
    m1.inputs[1].default_value = 3.0
    nt.links.new(nz.outputs['Fac'], m1.inputs[0])
    m2 = nt.nodes.new('ShaderNodeMath'); m2.operation = 'MULTIPLY'
    nt.links.new(ramp.outputs['Color'], m2.inputs[0])
    nt.links.new(m1.outputs[0], m2.inputs[1])
    m3 = nt.nodes.new('ShaderNodeMath'); m3.operation = 'MULTIPLY'
    m3.inputs[1].default_value = 30.0
    nt.links.new(m2.outputs[0], m3.inputs[0])
    # nebula
    nb = nt.nodes.new('ShaderNodeTexNoise')
    nb.inputs['Scale'].default_value = 1.6
    nb.inputs['Detail'].default_value = 8.0
    nb.inputs['Distortion'].default_value = 0.6
    nt.links.new(tc.outputs['Generated'], nb.inputs['Vector'])
    nr = nt.nodes.new('ShaderNodeValToRGB')
    e = nr.color_ramp.elements
    e[0].position = 0.45; e[0].color = (0.0, 0.0, 0.0, 1)
    e[1].position = 0.85; e[1].color = (0.06, 0.012, 0.09, 1)
    el = e.new(0.68); el.color = (0.008, 0.02, 0.06, 1)
    nt.links.new(nb.outputs['Fac'], nr.inputs['Fac'])
    add = nt.nodes.new('ShaderNodeMix'); add.data_type = 'RGBA'; add.blend_type = 'ADD'
    add.inputs[0].default_value = 1.0
    _mix_in(add, 'A').default_value = (0, 0, 0, 1)
    nt.links.new(nr.outputs['Color'], _mix_in(add, 'A'))
    sv = nt.nodes.new('ShaderNodeCombineColor')
    nt.links.new(m3.outputs[0], sv.inputs[0]); nt.links.new(m3.outputs[0], sv.inputs[1]); nt.links.new(m3.outputs[0], sv.inputs[2])
    nt.links.new(sv.outputs[0], _mix_in(add, 'B'))
    bg_cam = nt.nodes.new('ShaderNodeBackground')
    bg_cam.inputs['Strength'].default_value = 1.0
    nt.links.new(_mix_out(add), bg_cam.inputs['Color'])
    bg_light = nt.nodes.new('ShaderNodeBackground')
    bg_light.inputs['Color'].default_value = (*color, 1)
    bg_light.inputs['Strength'].default_value = strength
    mix = nt.nodes.new('ShaderNodeMixShader')
    nt.links.new(lp.outputs['Is Camera Ray'], mix.inputs[0])
    nt.links.new(bg_light.outputs[0], mix.inputs[1])
    nt.links.new(bg_cam.outputs[0], mix.inputs[2])
    nt.links.new(mix.outputs[0], out.inputs['Surface'])
    return w


def _mix_in(node, name):
    for s in node.inputs:
        if s.name == name and s.type == 'RGBA':
            return s
    raise KeyError(name)


def _mix_out(node):
    for s in node.outputs:
        if s.type == 'RGBA':
            return s
    return node.outputs[0]


def sun(direction_from, strength, color=(1, 1, 1), angle_deg=4.0, name='Sun'):
    ld = bpy.data.lights.new(name, 'SUN')
    ld.energy = strength
    ld.color = color
    ld.angle = math.radians(angle_deg)
    ob = link(bpy.data.objects.new(name, ld))
    d = Vector(direction_from).normalized()
    ob.rotation_euler = d.to_track_quat('Z', 'Y').to_euler()
    return ob


def sprite_lights(key=3.0, rim=2.4, fill=0.6, world=0.35):
    sun((-1.0, 1.0, 1.55), key, (1.0, 0.97, 0.92), 6, 'Key')
    sun((1.3, -1.0, 0.55), rim, (0.65, 0.8, 1.0), 4, 'Rim')
    sun((0.8, 1.2, 0.9), fill, (0.85, 0.85, 1.0), 10, 'Fill')
    setup_world(world, (0.55, 0.6, 0.75))


def ortho_camera(scale, z=30.0):
    cd = bpy.data.cameras.new('Cam')
    cd.type = 'ORTHO'
    cd.ortho_scale = scale
    cd.clip_start = 0.1
    cd.clip_end = 100
    cam = link(bpy.data.objects.new('Cam', cd))
    cam.location = (0, 0, z)
    cam.rotation_euler = (0, 0, 0)
    bpy.context.scene.camera = cam
    return cam


def render_to(path, w, h, samples=64):
    sc = bpy.context.scene
    sc.render.resolution_x = w
    sc.render.resolution_y = h
    sc.cycles.samples = samples
    sc.render.filepath = path
    bpy.ops.render.render(write_still=True)


# --------------------------------------------------------------------------- materials
def _new_mat(name):
    m = bpy.data.materials.new(name)
    try:
        m.use_nodes = True
    except Exception:
        pass
    return m


def metal(name, color, metallic=0.3, rough=0.4, coat=0.0):
    key = ('metal', name)
    if key in _MATS:
        return _MATS[key]
    m = _new_mat(name)
    b = m.node_tree.nodes.get('Principled BSDF')
    b.inputs['Base Color'].default_value = (*color, 1)
    b.inputs['Metallic'].default_value = metallic
    b.inputs['Roughness'].default_value = rough
    if coat:
        b.inputs['Coat Weight'].default_value = coat
    m.diffuse_color = (*color, 1)
    _MATS[key] = m
    return m


def emit(name, color, strength=4.0, base=None):
    key = ('emit', name)
    if key in _MATS:
        return _MATS[key]
    m = _new_mat(name)
    b = m.node_tree.nodes.get('Principled BSDF')
    b.inputs['Base Color'].default_value = (*(base or color), 1)
    b.inputs['Roughness'].default_value = 0.3
    b.inputs['Emission Color'].default_value = (*color, 1)
    b.inputs['Emission Strength'].default_value = strength
    _MATS[key] = m
    return m


def crystal(name, color, glow=1.2):
    key = ('crystal', name)
    if key in _MATS:
        return _MATS[key]
    m = _new_mat(name)
    b = m.node_tree.nodes.get('Principled BSDF')
    b.inputs['Base Color'].default_value = (*lerp(color, (1, 1, 1), 0.35), 1)
    b.inputs['Roughness'].default_value = 0.08
    b.inputs['Metallic'].default_value = 0.2
    b.inputs['Coat Weight'].default_value = 1.0
    b.inputs['Emission Color'].default_value = (*color, 1)
    b.inputs['Emission Strength'].default_value = glow
    _MATS[key] = m
    return m


def halo_mat(color, strength=3.0, alpha=0.85, power=2.0):
    key = ('halo', tuple(round(c, 3) for c in color), strength, alpha, power)
    if key in _MATS:
        return _MATS[key]
    m = _new_mat('halo')
    nt = m.node_tree
    nt.nodes.clear()
    out = nt.nodes.new('ShaderNodeOutputMaterial')
    tc = nt.nodes.new('ShaderNodeTexCoord')
    gr = nt.nodes.new('ShaderNodeTexGradient'); gr.gradient_type = 'SPHERICAL'
    nt.links.new(tc.outputs['Object'], gr.inputs['Vector'])
    pw = nt.nodes.new('ShaderNodeMath'); pw.operation = 'POWER'; pw.inputs[1].default_value = power
    nt.links.new(gr.outputs['Fac'], pw.inputs[0])
    mu = nt.nodes.new('ShaderNodeMath'); mu.operation = 'MULTIPLY'; mu.inputs[1].default_value = alpha
    nt.links.new(pw.outputs[0], mu.inputs[0])
    tr = nt.nodes.new('ShaderNodeBsdfTransparent')
    em = nt.nodes.new('ShaderNodeEmission')
    em.inputs['Color'].default_value = (*color, 1)
    em.inputs['Strength'].default_value = strength
    mx = nt.nodes.new('ShaderNodeMixShader')
    nt.links.new(mu.outputs[0], mx.inputs[0])
    nt.links.new(tr.outputs[0], mx.inputs[1])
    nt.links.new(em.outputs[0], mx.inputs[2])
    nt.links.new(mx.outputs[0], out.inputs['Surface'])
    try:
        m.blend_method = 'BLEND'
    except Exception:
        pass
    _MATS[key] = m
    return m


# --------------------------------------------------------------------------- mesh building
def obj_from_bm(name, bm, mats, loc=(0, 0, 0), rot=(0, 0, 0), bevel=0.0, seg=2, smooth=False,
                subsurf=0, angle=40, nofit=False):
    me = bpy.data.meshes.new(name)
    bm.normal_update()
    bm.to_mesh(me)
    bm.free()
    ob = link(bpy.data.objects.new(name, me))
    if not isinstance(mats, (list, tuple)):
        mats = [mats]
    for m in mats:
        me.materials.append(m)
    ob.location = loc
    ob.rotation_euler = rot
    if smooth:
        me.shade_smooth()
    if bevel > 0:
        md = ob.modifiers.new('bevel', 'BEVEL')
        md.width = bevel
        md.segments = seg
        md.limit_method = 'ANGLE'
        md.angle_limit = math.radians(angle)
        md.use_clamp_overlap = True
        try:
            md.harden_normals = False
        except Exception:
            pass
    if subsurf:
        md = ob.modifiers.new('subsurf', 'SUBSURF')
        md.levels = subsurf
        md.render_levels = subsurf
    if nofit:
        ob['nofit'] = True
    return ob


def bm_box(sx, sy, sz):
    bm = bmesh.new()
    bmesh.ops.create_cube(bm, size=1.0)
    bmesh.ops.scale(bm, vec=(sx, sy, sz), verts=bm.verts)
    return bm


def bm_cyl(r, h, n=16, r2=None):
    bm = bmesh.new()
    bmesh.ops.create_cone(bm, cap_ends=True, cap_tris=False, segments=n, radius1=r,
                          radius2=r if r2 is None else r2, depth=h)
    return bm


def top_faces(bm, nz=0.7):
    return [f for f in bm.faces if f.normal.z > nz]


def inset_faces(bm, faces, thick, depth=0.0, mat_index=None, individual=True):
    if not faces:
        return faces
    if individual:
        bmesh.ops.inset_individual(bm, faces=faces, thickness=thick, depth=depth, use_even_offset=True)
    else:
        bmesh.ops.inset_region(bm, faces=faces, thickness=thick, depth=depth, use_even_offset=True)
    if mat_index is not None:
        for f in faces:
            f.material_index = mat_index
    return faces


def box(sx, sy, sz, loc, mat, rot=(0, 0, 0), bevel=0.012, seg=2, inset=None, name='box', **kw):
    """Box centred on loc. inset=(thick, depth, mat_index) insets the top face."""
    bm = bm_box(sx, sy, sz)
    if inset:
        bm.normal_update()
        inset_faces(bm, top_faces(bm), inset[0], inset[1], inset[2] if len(inset) > 2 else None)
    return obj_from_bm(name, bm, mat, loc, rot, bevel=bevel, seg=seg, **kw)


def cyl(r, h, loc, mat, n=16, rot=(0, 0, 0), r2=None, bevel=0.0, inset=None, name='cyl', smooth=False, **kw):
    bm = bm_cyl(r, h, n, r2)
    if inset:
        bm.normal_update()
        inset_faces(bm, top_faces(bm), inset[0], inset[1], inset[2] if len(inset) > 2 else None)
    return obj_from_bm(name, bm, mat, loc, rot, bevel=bevel, smooth=smooth, **kw)


def cyl_x(x0, x1, r, y, z, mat, n=14, r2=None, bevel=0.0, **kw):
    """Cylinder along +X from x0 to x1 (r at x0, r2 at x1)."""
    L = x1 - x0
    # cone radius1 is at -Z; rotate +90deg about Y maps -Z -> -X
    return cyl(r, L, ((x0 + x1) / 2, y, z), mat, n, rot=(0, math.pi / 2, 0), r2=r2, bevel=bevel, **kw)


def cyl_dir(p0, p1, r, mat, n=10, r2=None, **kw):
    p0, p1 = Vector(p0), Vector(p1)
    d = p1 - p0
    L = d.length
    q = d.normalized().to_track_quat('Z', 'Y')
    bm = bm_cyl(r, L, n, r2)
    ob = obj_from_bm('rod', bm, mat, (p0 + p1) / 2, (0, 0, 0), **kw)
    ob.rotation_mode = 'QUATERNION'
    ob.rotation_quaternion = q
    return ob


def sphere(r, loc, mat, seg=20, rings=12, scale=(1, 1, 1), smooth=True, rot=(0, 0, 0), **kw):
    bm = bmesh.new()
    bmesh.ops.create_uvsphere(bm, u_segments=seg, v_segments=rings, radius=r)
    bmesh.ops.scale(bm, vec=scale, verts=bm.verts)
    return obj_from_bm('sphere', bm, mat, loc, rot, smooth=smooth, **kw)


def ico(r, loc, mat, sub=1, scale=(1, 1, 1), rot=(0, 0, 0), smooth=False, **kw):
    bm = bmesh.new()
    bmesh.ops.create_icosphere(bm, subdivisions=sub, radius=r)
    bmesh.ops.scale(bm, vec=scale, verts=bm.verts)
    return obj_from_bm('ico', bm, mat, loc, rot, smooth=smooth, **kw)


def bm_torus(R, r, nmaj=32, nmin=8, arc=TAU, a0=0.0):
    bm = bmesh.new()
    closed = abs(arc - TAU) < 1e-6
    nseg = nmaj if closed else nmaj + 1
    rings = []
    for i in range(nseg):
        a = a0 + arc * i / nmaj
        ca, sa = math.cos(a), math.sin(a)
        ring = []
        for j in range(nmin):
            b = TAU * j / nmin
            rr = R + r * math.cos(b)
            ring.append(bm.verts.new((rr * ca, rr * sa, r * math.sin(b))))
        rings.append(ring)
    for i in range(nseg if closed else nseg - 1):
        r0, r1 = rings[i], rings[(i + 1) % nseg]
        for j in range(nmin):
            bm.faces.new((r0[j], r1[j], r1[(j + 1) % nmin], r0[(j + 1) % nmin]))
    if not closed:
        bm.faces.new(list(reversed(rings[0])))
        bm.faces.new(rings[-1])
    return bm


def torus(R, r, loc, mat, rot=(0, 0, 0), nmaj=32, nmin=8, smooth=True, arc=TAU, a0=0.0, **kw):
    return obj_from_bm('torus', bm_torus(R, r, nmaj, nmin, arc, a0), mat, loc, rot, smooth=smooth, **kw)


def bm_ring(r_in, r_out, h, n=48):
    """Flat annulus (washer) of height h centred on z=0."""
    bm = bmesh.new()
    vs = []
    for z in (-h / 2, h / 2):
        layer = []
        for r in (r_in, r_out):
            layer.append([bm.verts.new((r * math.cos(TAU * i / n), r * math.sin(TAU * i / n), z)) for i in range(n)])
        vs.append(layer)
    (bi, bo), (ti, to) = vs
    for i in range(n):
        j = (i + 1) % n
        bm.faces.new((ti[i], to[i], to[j], ti[j]))      # top
        bm.faces.new((bi[j], bo[j], bo[i], bi[i]))      # bottom
        bm.faces.new((to[i], bo[i], bo[j], to[j]))      # outer
        bm.faces.new((ti[j], bi[j], bi[i], ti[i]))      # inner
    return bm


def ring(r_in, r_out, h, loc, mat, n=48, rot=(0, 0, 0), bevel=0.0, **kw):
    return obj_from_bm('ring', bm_ring(r_in, r_out, h, n), mat, loc, rot, bevel=bevel, **kw)


def bm_plate(pts, z0, z1):
    """Extrude a 2D polygon (CCW list of (x,y)) between z0 and z1."""
    bm = bmesh.new()
    # ensure CCW
    area = sum(pts[i][0] * pts[(i + 1) % len(pts)][1] - pts[(i + 1) % len(pts)][0] * pts[i][1] for i in range(len(pts)))
    if area < 0:
        pts = list(reversed(pts))
    bot = [bm.verts.new((x, y, z0)) for x, y in pts]
    top = [bm.verts.new((x, y, z1)) for x, y in pts]
    n = len(pts)
    bm.faces.new(top)
    bm.faces.new(list(reversed(bot)))
    for i in range(n):
        j = (i + 1) % n
        bm.faces.new((bot[i], bot[j], top[j], top[i]))
    return bm


def plate(pts, z0, z1, mat, bevel=0.01, inset=None, loc=(0, 0, 0), rot=(0, 0, 0), seg=2, **kw):
    bm = bm_plate(pts, z0, z1)
    if inset:
        bm.normal_update()
        inset_faces(bm, top_faces(bm), inset[0], inset[1], inset[2] if len(inset) > 2 else None, individual=False)
    return obj_from_bm('plate', bm, mat, loc, rot, bevel=bevel, seg=seg, **kw)


def mirror_outline(half):
    """half: points from the nose (y>=0 side) going back. Returns a closed symmetric outline."""
    pts = list(half)
    back = [(x, -y) for x, y in reversed(half) if abs(y) > 1e-9]
    if abs(half[0][1]) < 1e-9:
        pass
    return pts + back


def bm_loft(stations, n=8, phase=None, profile=None):
    """Loft a hull along X.  stations: list of (x, half_width, half_height, zc).
    A station with w==h==0 collapses to a single tip vertex."""
    bm = bmesh.new()
    if phase is None:
        phase = math.pi / n if n in (4, 8) else 0.0
    rings = []
    for (x, w, h, zc) in stations:
        if w <= 1e-6 and h <= 1e-6:
            rings.append([bm.verts.new((x, 0, zc))])
            continue
        ring = []
        for i in range(n):
            a = phase + TAU * i / n
            ca, sa = math.cos(a), math.sin(a)
            if profile:
                ca, sa = profile(a)
            ring.append(bm.verts.new((x, w * ca, zc + h * sa)))
        rings.append(ring)
    for a, b in zip(rings[:-1], rings[1:]):
        if len(a) == 1 and len(b) == 1:
            continue
        if len(a) == 1:
            for i in range(n):
                bm.faces.new((a[0], b[(i + 1) % n], b[i]))
        elif len(b) == 1:
            for i in range(n):
                bm.faces.new((a[i], a[(i + 1) % n], b[0]))
        else:
            for i in range(n):
                j = (i + 1) % n
                bm.faces.new((a[i], a[j], b[j], b[i]))
    if len(rings[0]) > 1:
        bm.faces.new(list(rings[0]))
    if len(rings[-1]) > 1:
        bm.faces.new(list(reversed(rings[-1])))
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    return bm


def loft(stations, mat, n=8, loc=(0, 0, 0), rot=(0, 0, 0), bevel=0.0, smooth=False, subsurf=0, profile=None,
         phase=None, **kw):
    return obj_from_bm('hull', bm_loft(stations, n, phase, profile), mat, loc, rot, bevel=bevel,
                       smooth=smooth, subsurf=subsurf, **kw)


def displace(ob, strength, size=0.5, kind='CLOUDS', depth=2, seed_off=(0, 0, 0), midlevel=0.5, subdiv=0):
    if subdiv:
        sd = ob.modifiers.new('sub', 'SUBSURF')
        sd.levels = sd.render_levels = subdiv
    tex = bpy.data.textures.new('dtex', kind)
    if kind == 'CLOUDS':
        tex.noise_scale = size
        tex.noise_depth = depth
        tex.noise_basis = 'ORIGINAL_PERLIN'
    elif kind == 'VORONOI':
        tex.noise_scale = size
        tex.distance_metric = 'DISTANCE'
    md = ob.modifiers.new('disp', 'DISPLACE')
    md.texture = tex
    md.strength = strength
    md.mid_level = midlevel
    md.texture_coords = 'GLOBAL'
    # offset by moving a helper empty
    if any(seed_off):
        e = link(bpy.data.objects.new('dtex_off', None))
        e.location = seed_off
        md.texture_coords = 'OBJECT'
        md.texture_coords_object = e
    return md


HALO_GAIN = 0.55


def halo(loc, rx, ry=None, color=(1, 1, 1), strength=3.0, alpha=0.85, power=2.0, rot=0.0):
    """Soft emissive glow disc (fake bloom).  Not used for framing, casts no shadow."""
    ry = rx if ry is None else ry
    bm = bmesh.new()
    bmesh.ops.create_grid(bm, x_segments=1, y_segments=1, size=1.0)
    ob = obj_from_bm('halo', bm, halo_mat(color, strength * HALO_GAIN, alpha, power), loc, (0, 0, rot), nofit=True)
    ob.scale = (rx, ry, 1)
    ob.visible_shadow = False
    ob.visible_diffuse = False
    ob.visible_glossy = False
    return ob


# --------------------------------------------------------------------------- framing
def mesh_objects():
    return [o for o in bpy.context.scene.objects if o.type == 'MESH']


def scene_bounds(include_nofit=False):
    bpy.context.view_layer.update()
    dg = bpy.context.evaluated_depsgraph_get()
    mins = np.array([1e9, 1e9, 1e9])
    maxs = -mins
    for o in mesh_objects():
        if o.get('nofit') and not include_nofit:
            continue
        eo = o.evaluated_get(dg)
        me = eo.to_mesh()
        n = len(me.vertices)
        if n:
            co = np.empty(n * 3, dtype=np.float64)
            me.vertices.foreach_get('co', co)
            co = co.reshape(-1, 3)
            M = np.array(eo.matrix_world)
            w = co @ M[:3, :3].T + M[:3, 3]
            mins = np.minimum(mins, w.min(0))
            maxs = np.maximum(maxs, w.max(0))
        eo.to_mesh_clear()
    # soft glows count partially so engine plumes are not hard-cropped
    for o in bpy.context.scene.objects:
        if o.name.startswith('halo') and not include_nofit:
            M = o.matrix_world
            for dx, dy in ((-0.7, 0), (0.7, 0), (0, -0.7), (0, 0.7)):
                w = M @ Vector((dx, dy, 0))
                mins = np.minimum(mins, np.array(w))
                maxs = np.maximum(maxs, np.array(w))
    return mins, maxs


def recenter_xy():
    mins, maxs = scene_bounds()
    c = (mins + maxs) / 2
    for o in bpy.context.scene.objects:
        if o.parent is None and o.type in ('MESH', 'EMPTY'):
            o.location.x -= c[0]
            o.location.y -= c[1]


def radial_extent():
    bpy.context.view_layer.update()
    """Max distance from origin in XY over fit geometry (for rotating sprites)."""
    dg = bpy.context.evaluated_depsgraph_get()
    best = 0.0
    for o in mesh_objects():
        if o.get('nofit'):
            continue
        eo = o.evaluated_get(dg)
        me = eo.to_mesh()
        n = len(me.vertices)
        if n:
            co = np.empty(n * 3); me.vertices.foreach_get('co', co)
            co = co.reshape(-1, 3)
            M = np.array(eo.matrix_world)
            w = co @ M[:3, :3].T + M[:3, 3]
            best = max(best, float(np.sqrt(w[:, 0] ** 2 + w[:, 1] ** 2).max()))
        eo.to_mesh_clear()
    return best


def fit_scale(fill, recenter=True):
    if recenter:
        recenter_xy()
    mins, maxs = scene_bounds()
    ext = max(maxs[0] - mins[0], maxs[1] - mins[1])
    return ext / fill


class RNG(random.Random):
    pass


# --------------------------------------------------------------------------- grouping
class Collect:
    """with Collect() as c: ...build...  ->  c.objs = new parentless objects."""
    def __enter__(self):
        self.before = set(bpy.data.objects.keys())
        self.objs = []
        return self

    def __exit__(self, *a):
        self.objs = [o for o in bpy.data.objects if o.name not in self.before and o.parent is None]
        return False


def group(objs, loc=(0, 0, 0), rot=(0, 0, 0), scale=1.0, name='grp'):
    e = link(bpy.data.objects.new(name, None))
    e.location = loc
    e.rotation_euler = rot
    e.scale = (scale, scale, scale)
    for o in objs:
        if o is not e and o.parent is None:
            o.parent = e
    bpy.context.view_layer.update()
    return e


def octa(rx, ry, rz, loc, mat, rot=(0, 0, 0), back=None, **kw):
    """Elongated octahedron (crystal).  back: rear length (defaults rx)."""
    bm = bmesh.new()
    b = rx if back is None else back
    v = [bm.verts.new(p) for p in ((rx, 0, 0), (-b, 0, 0), (0, ry, 0), (0, -ry, 0), (0, 0, rz), (0, 0, -rz))]
    for a, c in ((2, 4), (4, 3), (3, 5), (5, 2)):
        bm.faces.new((v[0], v[a], v[c]))
        bm.faces.new((v[1], v[c], v[a]))
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    return obj_from_bm('crystal', bm, mat, loc, rot, **kw)
