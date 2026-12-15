"""Main-menu key art (1280x720, opaque, perspective)."""
import math
from gd_common import *
import gd_env
import gd_ships
import gd_station

PI = math.pi


def place(fn, loc, rotz=0.0, scale=1.0, tilt=(0.0, 0.0)):
    with Collect() as c:
        fn()
    return group(c.objs, loc, (tilt[0], tilt[1], rotz), scale)


def glow_tube(color):
    from gd_common import _new_mat
    m = _new_mat('glowtube')
    nt = m.node_tree
    nt.nodes.clear()
    out = nt.nodes.new('ShaderNodeOutputMaterial')
    lw = nt.nodes.new('ShaderNodeLayerWeight')
    inv = nt.nodes.new('ShaderNodeMath'); inv.operation = 'SUBTRACT'; inv.inputs[0].default_value = 1.0
    nt.links.new(lw.outputs['Facing'], inv.inputs[1])
    pw = nt.nodes.new('ShaderNodeMath'); pw.operation = 'POWER'; pw.inputs[1].default_value = 3.0
    nt.links.new(inv.outputs[0], pw.inputs[0])
    mu = nt.nodes.new('ShaderNodeMath'); mu.operation = 'MULTIPLY'; mu.inputs[1].default_value = 0.6
    nt.links.new(pw.outputs[0], mu.inputs[0])
    tr = nt.nodes.new('ShaderNodeBsdfTransparent')
    em = nt.nodes.new('ShaderNodeEmission')
    em.inputs['Color'].default_value = (*color, 1)
    em.inputs['Strength'].default_value = 3.0
    mx = nt.nodes.new('ShaderNodeMixShader')
    nt.links.new(mu.outputs[0], mx.inputs[0])
    nt.links.new(tr.outputs[0], mx.inputs[1])
    nt.links.new(em.outputs[0], mx.inputs[2])
    nt.links.new(mx.outputs[0], out.inputs['Surface'])
    return m


def beam(p0, p1, color, r=0.012, strength=8.0):
    mat = emit('beam_%d_%d_%d' % tuple(int(c * 99) for c in color), color, strength)
    cyl_dir(p0, p1, r, mat, n=8)
    o = cyl_dir(p0, p1, r * 4, glow_tube(color), n=12, smooth=True)
    o.visible_shadow = False


def build():
    key_dir = Vector((-1.0, -0.35, 0.6)).normalized()
    psun_dir = Vector((-0.75, 0.85, 0.2)).normalized()
    # background planet, lit from the left so a terminator crosses it
    old = gd_env.LIGHT_DIR
    gd_env.LIGHT_DIR = psun_dir
    p = gd_env.planet('ocean', R=1.0, tilt=(0.4, 0.2, 0.3))
    p.location = (7.2, 12.0, -7.8)
    p.scale = (6.8, 6.8, 6.8)
    planet_objs = set(o.name for o in p.children_recursive)
    gd_env.LIGHT_DIR = old
    # station: core + ring
    place(gd_station.station_core, (-2.6, 0.2, 0.0), 0.3, 2.3)
    place(gd_station.station_ring, (-2.6, 0.2, 0.0), 0.75, 2.3)
    # hero in the foreground, banking toward the enemies
    place(gd_ships.hero, (0.75, -2.7, 1.5), 0.25, 0.9, tilt=(0.4, -0.08))
    # enemy wing coming from the right
    place(gd_ships.titan, (4.2, 2.1, 0.6), PI + 0.3, 1.7, tilt=(0.0, 0.08))
    place(gd_ships.raider, (2.7, 0.0, 0.8), PI + 0.35, 0.65, tilt=(-0.25, 0))
    place(gd_ships.raider, (3.5, -1.3, 1.0), PI + 0.15, 0.65, tilt=(-0.15, 0))
    place(gd_ships.skitter, (2.2, 1.4, 0.9), PI + 0.5, 0.5, tilt=(-0.3, 0))
    place(gd_ships.raider, (4.6, 0.1, 0.8), PI + 0.2, 0.65, tilt=(-0.2, 0))
    place(gd_ships.wraith, (5.0, -2.2, 1.3), PI + 0.1, 0.75)
    # weapons fire
    beam((1.6, -2.4, 1.55), (2.45, -0.15, 0.85), (0.2, 1.0, 0.45))
    beam((1.55, -2.8, 1.52), (2.5, -0.4, 0.82), (0.2, 1.0, 0.45))
    beam((2.95, -0.2, 0.75), (1.8, -0.8, 1.0), (1.0, 0.1, 0.4), r=0.01)
    beam((3.2, -1.35, 1.0), (1.9, -1.9, 1.2), (1.0, 0.1, 0.4), r=0.01)
    beam((3.5, 1.5, 0.6), (-0.9, 0.1, 0.3), (1.0, 0.1, 0.4), r=0.012)
    # lights
    key = sun(tuple(key_dir), 3.4, (1.0, 0.96, 0.9), 3, 'Key')
    psun = sun(tuple(psun_dir), 5.0, (1.0, 0.96, 0.9), 1, 'PlanetSun')
    rim = sun((0.9, 0.8, 0.35), 2.2, (0.55, 0.65, 1.0), 4, 'Rim')
    front = sun((0.2, -1.0, 0.6), 0.9, (0.75, 0.75, 0.95), 10, 'Front')
    # rim/front lights do not touch the planet (keeps a clean terminator)
    coll = bpy.data.collections.new('not_planet')
    for o in bpy.context.scene.objects:
        if o.type == 'MESH' and o.name not in planet_objs:
            coll.objects.link(o)
    pcoll = bpy.data.collections.new('planet')
    for o in bpy.context.scene.objects:
        if o.type == 'MESH' and o.name in planet_objs:
            pcoll.objects.link(o)
    for L, cc in ((rim, coll), (front, coll), (key, coll), (psun, pcoll)):
        try:
            L.light_linking.receiver_collection = cc
        except Exception as e:
            print('light linking unavailable:', e)
    setup_world(0.1, (0.5, 0.55, 0.8), stars=True)
    cd = bpy.data.cameras.new('Cam')
    cd.lens = 30
    cd.clip_start = 0.05
    cd.clip_end = 300
    cam = link(bpy.data.objects.new('Cam', cd))
    cam.location = (0.8, -8.6, 4.6)
    target = Vector((1.0, 0.0, 0.4))
    cam.rotation_euler = (target - cam.location).to_track_quat('-Z', 'Y').to_euler()
    bpy.context.scene.camera = cam


def assets():
    return [dict(name='keyart', size=(1280, 720), group='keyart', frame=('custom',), build=build, lights='none',
                 samples=160, opaque=True)]
