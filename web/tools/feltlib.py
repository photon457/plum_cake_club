# Needle-felt look for the landing page art: lumpy wool surfaces with short stray fibres, lit like a product photo.
# Used by felt_scenes.py, run headless: blender -b -P tools/felt_scenes.py -- <scene> [draft]
import bpy, math, random, os
from mathutils import Vector

HERE = os.path.dirname(os.path.abspath(__file__))
OUT = os.path.join(HERE, '_renders')
R = math.radians

def lin(c): return c / 12.92 if c <= 0.04045 else ((c + 0.055) / 1.055) ** 2.4
def rgba(h):
    h = h.lstrip('#')
    return tuple(lin(int(h[i:i + 2], 16) / 255) for i in (0, 2, 4)) + (1.0,)

def reset():
    bpy.ops.wm.read_factory_settings(use_empty=True)
    _mats.clear()
    sc = bpy.context.scene
    sc.render.engine = 'CYCLES'
    prefs = bpy.context.preferences.addons['cycles'].preferences
    for kind in ('OPTIX', 'CUDA'):
        try:
            prefs.compute_device_type = kind
            prefs.get_devices()
            for d in prefs.devices: d.use = d.type == kind
            sc.cycles.device = 'GPU'
            break
        except Exception as e:
            print('no', kind, e)
    sc.cycles.use_denoising = True
    sc.view_settings.view_transform = 'AgX'
    sc.view_settings.look = 'AgX - Medium High Contrast'
    sc.world = bpy.data.worlds.new('w')
    sc.world.use_nodes = True
    return sc

def world(color, strength):
    bg = next(n for n in bpy.context.scene.world.node_tree.nodes if n.type == 'BACKGROUND')
    bg.inputs['Color'].default_value = rgba(color)
    bg.inputs['Strength'].default_value = strength

_mats = {}
def mat(color, kind='felt', **kw):
    """felt: matte wool with mottled colour and a soft sheen. smooth, metal, glow, glass: what they say."""
    key = (color, kind, tuple(sorted(kw.items())))
    if key in _mats: return _mats[key]
    m = bpy.data.materials.new(f'{kind}{color}')
    m.use_nodes = True
    nt = m.node_tree
    b = next(n for n in nt.nodes if n.type == 'BSDF_PRINCIPLED')
    I = b.inputs
    I['Base Color'].default_value = rgba(color)
    if kind == 'felt':
        I['Roughness'].default_value = 0.95
        I['Specular IOR Level'].default_value = 0.1
        I['Sheen Weight'].default_value = 0.35
        I['Sheen Roughness'].default_value = 0.5
        tc = nt.nodes.new('ShaderNodeTexCoord')
        n1 = nt.nodes.new('ShaderNodeTexNoise'); n1.inputs['Scale'].default_value = 7; n1.inputs['Detail'].default_value = 8
        mix = nt.nodes.new('ShaderNodeHueSaturation'); mix.inputs['Color'].default_value = rgba(color)
        mr = nt.nodes.new('ShaderNodeMapRange'); mr.inputs['From Min'].default_value = 0.3; mr.inputs['From Max'].default_value = 0.7
        mr.inputs['To Min'].default_value = 0.72; mr.inputs['To Max'].default_value = 1.22
        nt.links.new(tc.outputs['Object'], n1.inputs['Vector']); nt.links.new(n1.outputs['Fac'], mr.inputs['Value'])
        nt.links.new(mr.outputs['Result'], mix.inputs['Value']); nt.links.new(mix.outputs['Color'], I['Base Color'])
        n2 = nt.nodes.new('ShaderNodeTexNoise'); n2.inputs['Scale'].default_value = 38; n2.inputs['Detail'].default_value = 6; n2.inputs['Distortion'].default_value = 1.5
        bump = nt.nodes.new('ShaderNodeBump'); bump.inputs['Strength'].default_value = 0.55; bump.inputs['Distance'].default_value = 0.03
        nt.links.new(tc.outputs['Object'], n2.inputs['Vector']); nt.links.new(n2.outputs['Fac'], bump.inputs['Height']); nt.links.new(bump.outputs['Normal'], I['Normal'])
    elif kind == 'smooth':
        I['Roughness'].default_value = kw.get('rough', 0.35)
    elif kind == 'metal':
        I['Metallic'].default_value = 1; I['Roughness'].default_value = kw.get('rough', 0.25)
    elif kind == 'glow':
        I['Emission Color'].default_value = rgba(color); I['Emission Strength'].default_value = kw.get('power', 5)
    elif kind == 'glass':
        I['Transmission Weight'].default_value = 1; I['Roughness'].default_value = 0.02; I['IOR'].default_value = 1.15
    _mats[key] = m
    return m

_tex = None
def lumps(o, amount=0.03, size=0.5):
    """Hand-made unevenness."""
    t = bpy.data.textures.new('lump', 'CLOUDS'); t.noise_scale = size
    d = o.modifiers.new('lump', 'DISPLACE'); d.texture = t; d.strength = amount; d.mid_level = 0.5; d.texture_coords = 'GLOBAL'

FUZZ = 1.0
def fuzz(o, length=0.05, count=2600, curl=1.0):
    """Short stray wool fibres standing off the surface."""
    if FUZZ <= 0: return
    dims = o.dimensions
    area = max(0.05, (dims.x * dims.y + dims.y * dims.z + dims.x * dims.z) * 2)
    bpy.context.view_layer.objects.active = o
    ps = o.modifiers.new('fuzz', 'PARTICLE_SYSTEM').particle_system
    s = ps.settings
    s.type = 'HAIR'
    s.count = int(min(60000, count * area * FUZZ))
    s.hair_length = length
    s.hair_step = 3
    s.factor_random = length * 0.35 * curl
    s.brownian_factor = length * 0.25 * curl
    s.root_radius = 0.45; s.tip_radius = 0.12; s.radius_scale = 0.012
    s.render_step = 3
    s.use_modifier_stack = True
    s.use_scale_instance = False if hasattr(s, 'use_scale_instance') else False
    return s

def done(o, m, hairy=0.05, lump=0.03, count=2600):
    o.data.materials.clear(); o.data.materials.append(m)
    if hasattr(o.data, 'polygons'):
        for p in o.data.polygons: p.use_smooth = True
    if lump: lumps(o, lump)
    bpy.context.view_layer.update()
    if hairy: fuzz(o, hairy, count)
    return o

def apply_scale(o):
    bpy.ops.object.select_all(action='DESELECT'); o.select_set(True); bpy.context.view_layer.objects.active = o
    bpy.ops.object.transform_apply(location=False, rotation=False, scale=True)

def ball(loc, size, m, rot=(0, 0, 0), **kw):
    bpy.ops.mesh.primitive_ico_sphere_add(subdivisions=5, radius=1, location=loc, rotation=rot)
    o = bpy.context.object
    o.scale = size if isinstance(size, (tuple, list)) else (size,) * 3
    apply_scale(o)
    return done(o, m, **kw)

def block(loc, size, m, rot=(0, 0, 0), round_=0.06, **kw):
    bpy.ops.mesh.primitive_cube_add(size=1, location=loc, rotation=rot)
    o = bpy.context.object; o.scale = size; apply_scale(o)
    b = o.modifiers.new('b', 'BEVEL'); b.width = min(round_, min(size) * 0.49); b.segments = 4
    s = o.modifiers.new('s', 'SUBSURF'); s.subdivision_type = 'SIMPLE'; s.levels = s.render_levels = 3 if kw.get('hairy', 0.05) else 1
    return done(o, m, **kw)

def lathe(loc, profile, m, rot=(0, 0, 0), steps=64, **kw):
    """Spins (radius, height) points round z; smoothed, for bodies, hats, bells, pots."""
    verts = []; faces = []
    for r, z in profile:
        for i in range(steps):
            a = math.tau * i / steps
            verts.append((r * math.cos(a), r * math.sin(a), z))
    for j in range(len(profile) - 1):
        for i in range(steps):
            k = (i + 1) % steps
            faces.append((j * steps + i, j * steps + k, (j + 1) * steps + k, (j + 1) * steps + i))
    me = bpy.data.meshes.new('lathe'); me.from_pydata(verts, [], faces); me.update()
    o = bpy.data.objects.new('lathe', me); bpy.context.collection.objects.link(o)
    o.location = loc; o.rotation_euler = rot
    s = o.modifiers.new('s', 'SUBSURF'); s.levels = s.render_levels = 1
    return done(o, m, **kw)

def rope(points, radius, m, radii=None, **kw):
    """A thick smooth strand through the points, turned into mesh so wool fibres can grow on it."""
    c = bpy.data.curves.new('rope', 'CURVE'); c.dimensions = '3D'; c.bevel_depth = radius; c.bevel_resolution = 8; c.use_fill_caps = True; c.resolution_u = 16
    s = c.splines.new('BEZIER'); s.bezier_points.add(len(points) - 1)
    for i, (p, v) in enumerate(zip(s.bezier_points, points)):
        p.co = v; p.handle_left_type = p.handle_right_type = 'AUTO'; p.radius = radii[i] if radii else 1
    o = bpy.data.objects.new('rope', c); bpy.context.collection.objects.link(o)
    bpy.ops.object.select_all(action='DESELECT'); o.select_set(True); bpy.context.view_layer.objects.active = o
    bpy.ops.object.convert(target='MESH')
    return done(bpy.context.object, m, **kw)

def ring(loc, major, minor, m, rot=(0, 0, 0), **kw):
    bpy.ops.mesh.primitive_torus_add(major_radius=major, minor_radius=minor, major_segments=72, minor_segments=20, location=loc, rotation=rot)
    return done(bpy.context.object, m, **kw)

def wool(loc, size, m, curl=0.12, n=40, seed=1, rot=(0, 0, 0)):
    """A tuft: beard, pompom, fur trim."""
    o = ball(loc, size, m, rot=rot, hairy=0, lump=0.08)
    s = fuzz(o, curl, 7000, 1.6)
    return o

def lamp(loc, target, color, power, size):
    d = bpy.data.lights.new('l', 'AREA'); d.color = rgba(color)[:3]; d.energy = power; d.size = size
    o = bpy.data.objects.new('l', d); bpy.context.collection.objects.link(o)
    o.location = loc; o.rotation_euler = (Vector(target) - Vector(loc)).to_track_quat('-Z', 'Y').to_euler()
    return o

def camera(loc, target, lens=85):
    c = bpy.data.cameras.new('c'); c.lens = lens
    o = bpy.data.objects.new('c', c); bpy.context.collection.objects.link(o)
    o.location = loc; o.rotation_euler = (Vector(target) - Vector(loc)).to_track_quat('-Z', 'Y').to_euler()
    bpy.context.scene.camera = o
    return o

def needles(points, m, length=0.28, per=26, thick=0.012, seed=2):
    """A fir branch: needles all round a stem that runs through the points."""
    rnd = random.Random(seed)
    stem = rope(points, 0.03, mat('#4a3020', 'smooth', rough=0.8), hairy=0, lump=0)
    verts = []; faces = []
    pts = [Vector(p) for p in points]
    for a, b in zip(pts, pts[1:]):
        seg = b - a; n = int(per * seg.length * 4)
        d = seg.normalized()
        for i in range(n):
            p = a + seg * rnd.random()
            side = Vector((rnd.gauss(0, 1), rnd.gauss(0, 1), rnd.gauss(0, 1))); side -= side.dot(d) * d
            if side.length < 1e-3: continue
            side.normalize()
            tip = p + (side * 0.8 + d * 0.65).normalized() * length * rnd.uniform(0.7, 1.1)
            w = d.cross(side).normalized() * thick; u = side * thick
            k = len(verts); verts += [p + w, p - w, p + u, tip]
            faces += [(k, k + 1, k + 3), (k + 1, k + 2, k + 3), (k + 2, k, k + 3)]
    me = bpy.data.meshes.new('needles'); me.from_pydata(verts, [], faces); me.update()
    o = bpy.data.objects.new('needles', me); bpy.context.collection.objects.link(o); me.materials.append(m)
    return o

def render(name, w, h, samples=96, transparent=True, scale=100):
    sc = bpy.context.scene
    sc.render.resolution_x, sc.render.resolution_y = w, h
    sc.render.resolution_percentage = scale
    sc.render.film_transparent = transparent
    sc.cycles.samples = samples
    sc.cycles.use_adaptive_sampling = True
    sc.render.image_settings.file_format = 'PNG'
    sc.render.image_settings.color_mode = 'RGBA' if transparent else 'RGB'
    sc.render.filepath = os.path.join(OUT, name + '.png')
    bpy.ops.render.render(write_still=True)
    print('RENDERED', name)
