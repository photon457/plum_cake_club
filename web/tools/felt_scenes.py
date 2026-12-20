# The landing page's felt figures. Headless, one or more scenes per run:
#   blender -b -P tools/felt_scenes.py -- appachan [draft]
# Scenes: appachan sleigh bedroom bedroom-awake cousin-a cousin-b chimney baubles scroll clock lantern moon garland digits rocket bottle tin lid seal slip
#   for Chrillion: climber treetop house-a house-b church cloud parachute gingerbread planet summit coal cane bell tinsel
#   for Find the Grinch: snowman-body snowman-scarf snowman-head snowman-cross grinch-mask grinch secret-box secret-lid
#   for the hidden letter on the landing page: note-cake
import sys, os
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import feltlib
from feltlib import *

RED, WINE, CREAM, SNOW, SKIN, GOLD, FIR = '#b5121b', '#6b0d16', '#efe0c6', '#fff8ec', '#a9683f', '#d9a441', '#1f5a3a'
DARK = '#1a0d0a'
BARE = dict(hairy=0, lump=0)


class group:
    """Everything made inside is moved, turned and scaled together."""
    def __init__(self, loc=(0, 0, 0), rot=(0, 0, 0), scale=1): self.t = (loc, rot, scale)
    def __enter__(self): self.before = set(bpy.data.objects); return self
    def __exit__(self, *a):
        bpy.context.view_layer.update()
        e = bpy.data.objects.new('g', None); bpy.context.collection.objects.link(e)
        for o in set(bpy.data.objects) - self.before - {e}:
            if o.parent is None: o.parent = e
        e.location, e.rotation_euler, s = self.t; e.scale = (s,) * 3
        bpy.context.view_layer.update()


def arc(cx, cz, w, y, dip, m, r=0.02):
    rope([(cx - w, y, cz), (cx, y - 0.03, cz - dip), (cx + w, y, cz)], r, m, **BARE)


def point_light(loc, color, energy, soft=0.3):
    d = bpy.data.lights.new('p', 'POINT'); d.color = rgba(color)[:3]; d.energy = energy; d.shadow_soft_size = soft
    o = bpy.data.objects.new('p', d); bpy.context.collection.objects.link(o); o.location = loc
    o.visible_camera = o.visible_transmission = o.visible_glossy = False


def santa_hat(z, r, flop=1, color=RED):
    """Hat sitting at height z on a head of radius r, its tip flopping to one side."""
    pts = [(0, 0, z), (0.04 * flop, 0.03, z + r * 0.62), (0.34 * flop * r, 0.08, z + r * 1.15), (0.95 * flop * r, 0.04, z + r * 1.2), (1.28 * flop * r, 0, z + r * 0.72)]
    rope(pts, r * 0.98, mat(color), radii=[1, 0.82, 0.52, 0.3, 0.16], hairy=0.022, lump=0.04)
    ring((0, 0, z + 0.02), r * 0.95, r * 0.17, mat(SNOW), hairy=0.035, lump=0.06, count=7000)
    wool((1.3 * flop * r, 0, z + r * 0.55), r * 0.24, mat(SNOW), curl=0.05)


def old_head(eyes='open', flop=1):
    """Appachan's head round the origin, radius about 0.75, facing -y."""
    s = mat(SKIN); w = mat(SNOW); dk = mat(DARK, 'smooth', rough=0.15); g = mat(GOLD, 'metal')
    ball((0, 0, 0), (0.76, 0.7, 0.74), s, hairy=0.018, lump=0.04)
    ball((0, -0.12, -0.3), (0.62, 0.6, 0.42), s, hairy=0.018, lump=0.04)
    ball((0, -0.76, -0.08), (0.19, 0.17, 0.17), mat('#b0603c'), hairy=0.012, lump=0.02)
    for d in (-1, 1):
        ball((0.75 * d, 0.02, -0.05), (0.13, 0.1, 0.2), s, hairy=0.012, lump=0.02)
        ball((0.44 * d, -0.56, -0.2), (0.17, 0.1, 0.13), mat('#b85d40'), hairy=0.014, lump=0)
        wool((0.66 * d, 0.14, 0.02), (0.15, 0.28, 0.28), w, curl=0.04)
        wool((0.28 * d, -0.66, 0.31), (0.16, 0.06, 0.045), w, curl=0.04, rot=(0, R(10 * d), 0))
        # the moustache is the whole man
        wool((0.2 * d, -0.74, -0.27), (0.25, 0.11, 0.095), w, curl=0.05, rot=(0, R(18 * d), 0))
        wool((0.46 * d, -0.65, -0.29), (0.15, 0.08, 0.065), w, curl=0.045, rot=(0, R(-28 * d), 0))
        if eyes == 'open':
            ball((0.27 * d, -0.665, 0.1), (0.075, 0.05, 0.09), dk, **BARE)
            ball((0.25 * d, -0.715, 0.135), 0.018, mat('#ffffff', 'glow', power=1.5), **BARE)
            ring((0.27 * d, -0.76, 0.09), 0.185, 0.016, g, rot=(R(90), 0, 0), **BARE)
            rope([(0.45 * d, -0.75, 0.11), (0.68 * d, -0.4, 0.12), (0.76 * d, 0, 0.1)], 0.013, g, **BARE)
        elif eyes == 'wide':
            ball((0.27 * d, -0.63, 0.1), (0.15, 0.09, 0.16), mat('#fffaf0', 'smooth', rough=0.3), **BARE)
            ball((0.27 * d - 0.05, -0.715, 0.08), (0.06, 0.03, 0.065), dk, **BARE)
        else:
            arc(0.27 * d, 0.1, 0.11, -0.69, 0.06, dk, 0.018)
    if eyes == 'open': rope([(-0.09, -0.78, 0.11), (0, -0.8, 0.14), (0.09, -0.78, 0.11)], 0.014, g, **BARE)
    ball((0, -0.685, -0.46), (0.11, 0.05, 0.028), mat('#7a3326'), **BARE)
    with group((0.03 * flop, 0.08, 0.44), (R(-10), R(6 * flop), 0)): santa_hat(0, 0.7, flop)


def plum_cake(r=0.5):
    ball((0, 0, 0), (r * 1.35, r * 1.35, 0.035), mat(GOLD, 'metal'), **BARE)
    lathe((0, 0, 0.03), [(0, 0), (r * 0.95, 0), (r, 0.05), (r, r * 0.75), (r * 0.9, r * 0.88), (0, r * 0.9)], mat('#3b1a10'), hairy=0.018, lump=0.04)
    lathe((0, 0, r * 0.72), [(0, 0.02), (r * 0.98, -0.02), (r * 1.06, r * 0.12), (r * 0.95, r * 0.3), (0, r * 0.34)], mat(SNOW), hairy=0.02, lump=0.06)
    for i in range(7):
        a = i * math.tau / 7
        ball((math.cos(a) * r, math.sin(a) * r, r * (0.66 - 0.12 * (i % 2))), (r * 0.17, r * 0.17, r * (0.2 + 0.1 * (i % 2))), mat(SNOW), hairy=0.016, lump=0.02)
    for i in range(3):
        a = i * math.tau / 3
        ball((math.cos(a) * r * 0.17, math.sin(a) * r * 0.17, r * 1.15), r * 0.15, mat(RED), hairy=0.012, lump=0)
    for d in (-1, 1):
        with group((r * 0.36 * d, 0, r * 1.1), (0, R(16 * d), 0)): ball((0, 0, 0), (r * 0.32, r * 0.13, r * 0.04), mat(FIR), hairy=0.012, lump=0)


def brush_tree(h=2.4, r=0.72, seed=3):
    """A bottle-brush tree with frosted tips, standing on a wooden foot."""
    rnd = random.Random(seed)
    rope([(0, 0, 0), (0, 0, h * 0.5), (0, 0, h)], 0.035, mat('#4a3020', 'smooth', rough=0.8), **BARE)
    lathe((0, 0, -0.12), [(0, 0), (0.26, 0), (0.24, 0.16), (0.08, 0.2)], mat('#5b3a22'), hairy=0.012)
    for m, share, frac in ((mat(FIR, 'smooth', rough=0.7), 1.0, 0), (mat('#e9f2ea', 'smooth', rough=0.7), 0.35, 0.78)):
        V, F = [], []
        for i in range(int(17000 * share)):
            t = rnd.random() ** 1.25
            reach = r * (1 - t) ** 0.85 * (0.78 + 0.22 * math.cos(t * 34)) + 0.05
            a = rnd.uniform(0, math.tau)
            d = Vector((math.cos(a), math.sin(a), rnd.uniform(-0.25, 0.2)))
            p = Vector((0, 0, 0.2 + t * (h - 0.2))); L = reach * rnd.uniform(0.82, 1.05)
            s = p + d * L * frac; e = p + d * L * (1.02 if frac else 1)
            w = Vector((-d.y, d.x, 0)) * 0.008; u = Vector((0, 0, 0.0075))
            k = len(V); V += [s + w, s - w, s + u, e]; F += [(k, k + 1, k + 3), (k + 1, k + 2, k + 3), (k + 2, k, k + 3)]
        me = bpy.data.meshes.new('brush'); me.from_pydata(V, [], F); me.update()
        o = bpy.data.objects.new('brush', me); bpy.context.collection.objects.link(o); me.materials.append(m)


def floor_shadow(z=0):
    bpy.ops.mesh.primitive_plane_add(size=60, location=(0, 0, z)); bpy.context.object.is_shadow_catcher = True


def studio(c=(0, 0, 2), k=1.0):
    world('#7a4a42', 0.55)
    lamp((c[0] - 6, c[1] - 7, c[2] + 6), c, '#fff1df', 1500 * k, 4)
    lamp((c[0] + 7, c[1] - 4, c[2] + 2), c, '#ffb59a', 450 * k, 5)
    lamp((c[0] + 4, c[1] + 6, c[2] + 5), c, '#ffd9b0', 1300 * k, 3)


def gift(s=0.85, paper='#b98a52', ribbon=RED):
    block((0, 0, s * 0.4), (s, s, s * 0.8), mat(paper), hairy=0.012, lump=0.01)
    block((0, 0, s * 0.83), (s * 1.08, s * 1.08, s * 0.18), mat(paper), hairy=0.012, lump=0.01)
    for a, b in ((0.17, 1.1), (1.1, 0.17)): block((0, 0, s * 0.465), (s * a, s * b, s * 0.94), mat(ribbon), round_=0.02, hairy=0.014, lump=0)
    for d in (-1, 1):
        rope([(0, 0, s * 0.95), (0.28 * d * s, -0.03, s * 1.22), (0.42 * d * s, -0.03, s * 1.08), (0.22 * d * s, -0.03, s * 0.96), (0, 0, s * 0.96)], 0.055 * s, mat(ribbon), hairy=0.014, lump=0)


# ------------------------------------------------------------------ scenes
def appachan(q):
    studio((0, 0, 2.4)); floor_shadow()
    for d in (-1, 1):
        ball((0.33 * d, -0.33, 0.16), (0.25, 0.4, 0.15), mat(SKIN), hairy=0.014)
        block((0.33 * d, -0.33, 0.045), (0.54, 0.92, 0.09), mat('#3a2016'), round_=0.04, hairy=0.012)
        rope([(0.33 * d - 0.25, -0.25, 0.1), (0.33 * d, -0.45, 0.36), (0.33 * d + 0.25, -0.25, 0.1)], 0.05, mat('#3a2016'), hairy=0.01, lump=0)
    # mundu with its gold kasavu border
    lathe((0, 0, 0.28), [(0.0, 0.0), (0.8, 0.0), (0.84, 0.04), (0.83, 0.5), (0.78, 1.1), (0.7, 1.5)], mat(CREAM), hairy=0.02, lump=0.07)
    lathe((0, 0, 0.36), [(0.858, 0), (0.866, 0.02), (0.862, 0.15), (0.85, 0.17)], mat(GOLD), hairy=0.012, lump=0.07)
    rope([(0.2, -0.845, 0.34), (0.17, -0.83, 0.9), (0.1, -0.76, 1.7)], 0.05, mat(GOLD), hairy=0.012, lump=0)
    # red wool shirt with white trim
    lathe((0, 0, 1.55), [(0.6, 0.0), (0.86, 0.02), (0.88, 0.2), (0.84, 0.75), (0.68, 1.22), (0.4, 1.5), (0.0, 1.56)], mat(RED), hairy=0.024, lump=0.07)
    ring((0, 0, 1.62), 0.83, 0.12, mat(SNOW), hairy=0.04, lump=0.06, count=7000)
    rope([(0, -0.9, 1.72), (0, -0.89, 2.2), (0, -0.62, 2.85)], 0.1, mat(SNOW), hairy=0.035, lump=0.04, count=7000)
    for z, y in ((2.0, -0.99), (2.35, -0.95), (2.65, -0.82)): ball((0, y, z), 0.05, mat(GOLD, 'metal'), **BARE)
    # plum cake held out on one side, tree hugged on the other
    rope([(-0.62, 0, 2.72), (-1.05, -0.25, 2.2), (-1.02, -0.85, 2.02)], 0.25, mat(RED), radii=[1.05, 1, 0.9], hairy=0.024, lump=0.04)
    ring((-1.02, -0.86, 2.02), 0.2, 0.09, mat(SNOW), rot=(R(80), 0, 0), hairy=0.035, count=7000)
    ball((-1.02, -1.05, 2.0), (0.2, 0.2, 0.16), mat(SKIN), hairy=0.014)
    with group((-1.04, -1.2, 2.17), (R(4), 0, 0)): plum_cake(0.5)
    rope([(0.62, 0, 2.72), (1.08, -0.2, 2.2), (1.2, -0.75, 1.95)], 0.25, mat(RED), radii=[1.05, 1, 0.9], hairy=0.024, lump=0.04)
    ring((1.2, -0.76, 1.95), 0.2, 0.09, mat(SNOW), rot=(R(78), 0, R(-8)), hairy=0.035, count=7000)
    ball((1.22, -0.95, 1.92), 0.2, mat(SKIN), hairy=0.014)
    with group((1.3, -1.0, 1.5), (0, R(5), 0)): brush_tree(2.7, 0.78)
    with group((0, -0.08, 3.62), (R(4), 0, R(-6)), 1.12): old_head('open')
    # at his feet
    g = mat(FIR, 'smooth', rough=0.7)
    for i, (x, y, dx, dz) in enumerate([(-0.9, 0.5, -1.9, 0.5), (-0.8, 0.9, -1.7, 1.0), (0.9, 0.5, 1.9, 0.45), (0.8, 0.9, 1.6, 1.1), (-0.6, 0.3, -2.1, 0.15), (0.7, 0.3, 2.2, 0.12)]):
        needles([(x, y, 0.15), (x + dx * 0.5, y - 0.1, 0.25 + dz * 0.6), (x + dx, y - 0.3, 0.15 + dz * 0.75)], g, 0.36, per=150, seed=i)
    ball((1.75, -0.75, 0.36), 0.36, mat('#c2121c', 'metal', rough=0.28), **BARE)
    lathe((1.75, -0.75, 0.7), [(0.1, 0), (0.1, 0.1), (0, 0.1)], mat(GOLD, 'metal'), **BARE)
    with group((-1.75, -0.55, 0), (0, 0, R(24))): gift()
    camera((0.1, -16, 3.1), (0.1, 0, 2.42), 92)
    render('appachan', 1500, 1600, 160 if q else 32, scale=100 if q else 45)


def deer(phase):
    b = mat('#8a5a34'); c = mat('#e6d2b0'); h = mat('#3a2016')
    ball((0, 0, 0), (0.78, 0.36, 0.38), b, hairy=0.022, lump=0.05)
    rope([(0.55, 0, 0.1), (0.85, 0, 0.5), (0.95, 0, 0.82)], 0.21, b, radii=[1.2, 0.9, 0.8], hairy=0.022)
    ball((1.1, 0, 0.95), (0.33, 0.22, 0.22), b, rot=(0, R(18), 0), hairy=0.018)
    ball((1.36, 0, 0.86), (0.13, 0.13, 0.12), c, hairy=0.014, lump=0)
    ball((1.48, 0, 0.9), 0.05, mat(DARK, 'smooth'), **BARE)
    ball((1.17, -0.2, 1.02), 0.035, mat(DARK, 'smooth'), **BARE)
    ball((-0.8, 0, 0.18), (0.14, 0.1, 0.12), c, hairy=0.05, lump=0)
    for d in (-1, 1):
        ball((0.92, 0.22 * d, 1.1), (0.16, 0.06, 0.08), b, rot=(0, R(25), R(40 * d)), hairy=0.014, lump=0)
        base = Vector((0.98, 0.1 * d, 1.12))
        rope([base, base + Vector((-0.16, 0.14 * d, 0.3)), base + Vector((-0.08, 0.26 * d, 0.62))], 0.04, h, radii=[1, 0.9, 0.6], hairy=0.008, lump=0)
        rope([base + Vector((-0.14, 0.13 * d, 0.28)), base + Vector((0.1, 0.18 * d, 0.48))], 0.03, h, hairy=0.008, lump=0)
        for x, reach in ((0.48, 0.55 + 0.15 * phase), (-0.5, -0.5 - 0.15 * phase)):
            y = 0.2 * d; k = reach + 0.12 * d; z = -0.62 if x > 0 else -0.85
            rope([(x, y, -0.15), (x + k * 0.6, y, -0.5), (x + k * 1.15, y, z)], 0.09, b, radii=[1.3, 0.9, 0.65], hairy=0.016, lump=0)
            ball((x + k * 1.2, y, z - 0.02), (0.09, 0.07, 0.07), h, **BARE)
    with group((0.62, 0, 0.18), (0, R(-40), 0)): ring((0, 0, 0), 0.3, 0.05, mat(RED), hairy=0.014, lump=0)
    ball((0.78, -0.2, -0.08), 0.08, mat(GOLD, 'metal'), **BARE)


def sleigh(q):
    """Flies to the right, so the reindeer lead on the right."""
    world('#5a3a52', 0.5)
    lamp((-5, -8, 7), (0, 0, 0), '#fff1df', 1900, 4); lamp((5, 5, 6), (0, 0, 0), '#ffd9a0', 2200, 3); lamp((6, -6, -3), (0, 0, 0), '#ff9a80', 350, 5)
    g = mat(GOLD, 'metal')
    with group((3.9, 0.15, 0.75), (0, R(-9), 0)): deer(0.2)
    with group((1.75, 0.1, 0.35), (0, R(-9), 0)): deer(1)
    rope([(-1.2, -0.3, 0.35), (0.6, -0.36, 0.1), (2.0, -0.36, 0.4), (4.3, -0.3, 0.85)], 0.025, g, **BARE)
    with group((-2.1, 0, 0), (0, R(-6), 0)):
        for y in (-0.55, 0.55):
            V = [(x, y, z) for x, z in [(-1.15, 1.3), (-1.02, 0.25), (-0.5, -0.12), (0.55, -0.12), (0.98, 0.2), (1.3, 0.85), (0.95, 0.72), (0.4, 0.5), (-0.4, 0.62)]]
            me = bpy.data.meshes.new('side'); me.from_pydata(V, [], [tuple(range(len(V)))]); me.update(); me.materials.append(mat(RED))
            o = bpy.data.objects.new('side', me); bpy.context.collection.objects.link(o)
            s = o.modifiers.new('s', 'SOLIDIFY'); s.thickness = 0.12; s.offset = 0
            bv = o.modifiers.new('b', 'BEVEL'); bv.width = 0.04; bv.segments = 3
            rope([(-1.15, y, 1.32), (-0.95, y, 0.9), (-0.4, y, 0.64), (0.4, y, 0.52), (0.95, y, 0.74), (1.32, y, 0.88)], 0.05, g, **BARE)
            rope([(-1.25, y, -0.5), (0.6, y, -0.52), (1.35, y, -0.35), (1.62, y, 0.1), (1.4, y, 0.28)], 0.05, g, **BARE)
            for x in (-0.7, 0.5): rope([(x, y, -0.5), (x, y, -0.1)], 0.04, g, **BARE)
        block((0, 0, 0.0), (1.5, 1.1, 0.16), mat(WINE), hairy=0.014)
        block((-1.05, 0, 0.75), (0.14, 1.1, 1.15), mat(RED), rot=(0, R(8), 0), hairy=0.014)
        ball((-0.55, 0.05, 0.95), (0.52, 0.5, 0.62), mat('#8a6238'), hairy=0.022, lump=0.1)
        with group((-0.35, -0.25, 1.35), (0, 0, R(20)), 0.5): gift(0.8, '#2f6b4a', GOLD)
        # Santa, seen from the side
        ball((0.3, 0, 0.85), (0.46, 0.44, 0.55), mat(RED), hairy=0.022)
        rope([(0.3, -0.36, 1.1), (0.62, -0.45, 0.85), (0.98, -0.36, 0.95)], 0.15, mat(RED), hairy=0.02)
        ball((1.05, -0.36, 0.97), 0.12, mat('#2b1a14'), hairy=0.014)
        with group((0.36, 0, 1.6), (0, R(-6), R(62)), 0.5):
            ball((0, 0, 0), 0.72, mat('#d99a72'), hairy=0.018)
            ball((0, -0.74, -0.02), 0.15, mat('#c0603f'), hairy=0.01, lump=0)
            wool((0, -0.4, -0.5), (0.5, 0.4, 0.42), mat(SNOW), curl=0.06)
            for d in (-1, 1):
                wool((0.2 * d, -0.7, -0.2), (0.2, 0.1, 0.08), mat(SNOW), curl=0.04)
                ball((0.24 * d, -0.66, 0.14), 0.06, mat(DARK, 'smooth'), **BARE)
            with group((0, 0.05, 0.36), (R(-6), 0, R(-62))): santa_hat(0, 0.7, -1)
        rope([(1.05, -0.36, 0.97), (1.3, -0.36, 0.72), (4.5, -0.36, 0.5)], 0.022, g, **BARE)
    camera((1.0, -24, 0.9), (1.0, 0, 0.72), 76)
    render('sleigh', 1500, 640, 128 if q else 32, scale=100 if q else 50)


def paper_star(loc, r):
    import bmesh
    bm = bmesh.new(); bmesh.ops.create_icosphere(bm, subdivisions=1, radius=r * 0.5)
    bmesh.ops.poke(bm, faces=bm.faces[:], offset=r * 0.75)
    me = bpy.data.meshes.new('star'); bm.to_mesh(me); bm.free()
    o = bpy.data.objects.new('star', me); bpy.context.collection.objects.link(o)
    o.location = loc; me.materials.append(mat('#d9140f', 'glow', power=0.5))
    rope([(loc[0], loc[1], loc[2] + r), (loc[0], loc[1], loc[2] + 3), (loc[0], loc[1], loc[2] + 6)], 0.015, mat(GOLD, 'metal'), **BARE)
    point_light((loc[0], loc[1] - 1.2, loc[2]), '#ff6040', 60, r)


def room():
    world('#6a2a30', 0.5)
    block((0, 3.0, 5), (40, 0.2, 14), mat('#5c0c14'), **BARE)
    for i in range(34): block((-16.5 + i, 2.84, 1.05), (0.94, 0.12, 2.1), mat('#4a2316'), round_=0.04, **BARE)
    block((0, 2.75, 2.18), (40, 0.26, 0.16), mat('#5b2d1b'), round_=0.05, **BARE)
    for i in range(13): block((0, 2.6 - i * 0.85, -0.06), (40, 0.82, 0.12), mat('#4e2818' if i % 2 else '#562d1b'), round_=0.03, **BARE)
    # window on the moonlit night
    with group((-5.2, 2.85, 4.4)):
        block((0, -0.02, 0), (2.5, 0.1, 2.9), mat('#3c5c8c', 'glow', power=0.9), **BARE)
        ball((0.45, -0.1, 0.6), (0.38, 0.03, 0.38), mat('#ffe9c0', 'glow', power=4), **BARE)
        for x in (-1.3, 0, 1.3): block((x, -0.14, 0), (0.15, 0.2, 3.0), mat('#6a3a22'), **BARE)
        for z in (-1.5, 0, 1.5): block((0, -0.14, z), (2.75, 0.2, 0.15), mat('#6a3a22'), **BARE)
        for d in (-1, 1): rope([(1.75 * d, -0.3, 1.8), (1.6 * d, -0.35, 0.2), (1.85 * d, -0.3, -1.9)], 0.34, mat(FIR), radii=[0.8, 0.7, 1], hairy=0.03, lump=0.1)
        rope([(-2.3, -0.35, 1.85), (2.3, -0.35, 1.85)], 0.05, mat(GOLD, 'metal'), **BARE)
    lamp((-5.2, 1.5, 5), (-3, -2, 0), '#8fb4ff', 260, 2)
    # red paper star, the sign of a Kerala Christmas
    paper_star((6.0, 1.2, 5.7), 0.6)
    # tree in the corner with lights
    with group((8.0, 1.2, 0.1), (0, 0, 0), 2.2): brush_tree(2.7, 0.85, 8)
    rnd = random.Random(5)
    for i in range(46):
        t = rnd.uniform(0.05, 0.92); a = rnd.uniform(-math.pi * 0.95, -0.05); r = 1.75 * (1 - t) ** 0.9 + 0.1
        p = (8.0 + math.cos(a) * r, 1.2 + math.sin(a) * r, 0.7 + t * 5.0)
        if i % 2: ball(p, 0.06, mat('#ffcf7a', 'glow', power=14), **BARE)
        else: ball(p, 0.16, mat([RED, GOLD, '#f3e2c8'][i % 3], 'metal', rough=0.3), **BARE)
    with group((6.6, -0.3, 0), (0, 0, R(15)), 1.1): gift(0.9, '#8c1620', CREAM)
    with group((9.2, -0.5, 0), (0, 0, R(-20)), 1.0): gift(0.9, '#b98a52', FIR)
    # bedside table with a lamp
    with group((-4.6, 0.9, 0)):
        block((0, 0, 1.5), (1.4, 1.1, 0.12), mat('#6a3a22'), **BARE); block((0, 0, 0.75), (1.1, 0.9, 1.4), mat('#5b2d1b'), **BARE)
        ball((0, -0.48, 1.0), 0.07, mat(GOLD, 'metal'), **BARE)
        lathe((-0.1, 0, 1.56), [(0.0, 0), (0.26, 0), (0.22, 0.1), (0.07, 0.2), (0.07, 0.5), (0, 0.5)], mat(GOLD, 'metal'), **BARE)
        lathe((-0.1, 0, 2.0), [(0.42, 0), (0.24, 0.6)], mat('#ffcf8a', 'glow', power=3.2), **BARE)
        point_light((0.1, -0.9, 2.5), '#ffb65c', 260, 0.4)


def bedroom(q, eyes='closed', name='bedroom'):
    room()
    w = mat('#6a3a22'); quilt = mat('#8c1620')
    for x, h in ((-3.5, 3.0), (3.9, 1.9)):
        for y in (-0.9, 1.6):
            block((x, y, h / 2), (0.24, 0.24, h), w, **BARE); ball((x, y, h + 0.1), 0.18, w, **BARE)
        for k in range(3): block((x, 0.35, 1.1 + k * (h - 1.35) / 2), (0.14, 2.5, 0.2), w, **BARE)
    block((0.2, -0.9, 0.95), (7.4, 0.16, 0.36), w, **BARE)
    block((0.2, 0.35, 1.2), (7.1, 2.4, 0.5), mat(CREAM), round_=0.2, hairy=0.02)
    ball((-2.5, 0.2, 1.75), (0.95, 1.1, 0.36), mat(SNOW), hairy=0.02, lump=0.12)
    # quilt over a sleeping shape, hanging over the edge
    ball((0.7, 0.35, 1.6), (2.5, 1.1, 0.82), quilt, hairy=0.026, lump=0.16)
    ball((2.7, 0.3, 1.65), (0.75, 0.9, 0.72), quilt, hairy=0.026, lump=0.1)
    block((0.95, -0.98, 1.25), (4.9, 0.16, 0.95), quilt, round_=0.08, hairy=0.026, lump=0.1)
    for i in range(9):
        x = -1.25 + i * 0.55
        rope([(x, -1.09, 0.82), (x, -1.1, 1.65), (x + 0.04, -0.72, 2.02 + 0.28 * math.sin(i / 8 * math.pi))], 0.045, mat(GOLD if i % 2 else CREAM), hairy=0.016, lump=0)
    rope([(-1.5, -1.08, 0.8), (1, -1.1, 0.78), (3.4, -1.08, 0.8)], 0.09, mat(CREAM), hairy=0.04, lump=0.03)
    rope([(-1.55, -0.75, 1.5), (-1.6, -0.1, 2.15), (-1.55, 0.8, 1.95)], 0.2, mat(CREAM), hairy=0.04, lump=0.05)
    if eyes == 'closed':
        with group((-2.35, -0.35, 2.25), (R(-4), R(-52), 0), 0.92): old_head('closed', -1)
    else:
        with group((-2.25, -0.4, 2.6), (0, R(-14), 0), 0.92): old_head('wide', -1)
    rope([(-1.5, -0.55, 1.85), (-1.15, -0.95, 1.95), (-0.55, -1.0, 2.0)], 0.2, mat(RED), hairy=0.022)
    ball((-0.42, -1.0, 2.0), (0.2, 0.17, 0.17), mat(SKIN), hairy=0.014)
    # rug for the sneaking
    for z, rx, ry, c in ((0.02, 7.5, 1.25, '#7d1620'), (0.04, 6.6, 0.95, '#a5763a'), (0.06, 6.2, 0.8, '#5c0c14')): ball((0.5, -3.1, z), (rx, ry, 0.05), mat(c), hairy=0.04, lump=0.03)
    lamp((-3, -9, 8), (0, 0, 1.5), '#ffd2a0', 1700, 5); lamp((7, -7, 6), (3, 0, 2), '#ff9a78', 750, 4)
    camera((1.2, -19, 4.0), (1.2, 0, 2.6), 43)
    render(name, 2200, 1150, 160 if q else 32, transparent=False, scale=100 if q else 45)


def cousin(q, pose):
    """The small thief in profile, tiptoeing right with the plum cake. Two poses make a stop-motion walk."""
    studio((0, 0, 1.6), 0.8); floor_shadow()
    s = mat('#b87a50'); teal = mat('#1f6f68'); hair = mat('#1c100c')
    a = pose == 'a'
    for x, y, lift in ((0.5 if a else 0.08, -0.2, 0.28 if a else 0), (-0.42 if a else 0.12, 0.2, 0 if a else 0.34)):
        rope([(0, y, 1.15), (x * 0.5 + 0.12, y, 0.7 + lift * 0.5), (x, y, 0.2 + lift)], 0.16, s, radii=[1.2, 1, 0.8], hairy=0.014)
        rope([(0, y, 1.2), (x * 0.3 + 0.07, y, 0.95 + lift * 0.3), (x * 0.5 + 0.12, y, 0.72 + lift * 0.5)], 0.22, mat('#7a2a20'), radii=[1.1, 1, 0.95], hairy=0.018)
        ball((x + 0.12, y, 0.12 + lift), (0.26, 0.14, 0.1), s, rot=(0, R(-14 if lift else 12), 0), hairy=0.012, lump=0)
    ball((0, 0, 1.22), (0.42, 0.42, 0.34), mat('#7a2a20'), hairy=0.02)
    lathe((0, 0, 1.28), [(0.0, 0), (0.44, 0), (0.45, 0.1), (0.4, 0.55), (0.26, 0.82), (0, 0.86)], teal, rot=(0, R(9), 0), hairy=0.022, lump=0.04)
    for d in (-1, 1):
        rope([(0.12, 0.36 * d, 1.92), (0.42, 0.42 * d, 1.62), (0.86, 0.24 * d, 1.66)], 0.13, teal, hairy=0.02)
        ball((0.97, 0.22 * d, 1.68), 0.12, s, hairy=0.012, lump=0)
    with group((1.18, 0, 1.8), (0, R(-5), 0)): plum_cake(0.4)
    with group((0.26, 0, 2.66), (0, R(6), R(60))):
        ball((0, 0, 0), (0.62, 0.6, 0.6), s, hairy=0.016)
        ball((0, -0.6, -0.06), (0.1, 0.1, 0.09), s, hairy=0.01, lump=0)
        for d in (-1, 1):
            ball((0.6 * d, 0.02, -0.05), (0.09, 0.1, 0.14), s, hairy=0.01, lump=0)
            ball((0.24 * d, -0.52, 0.06), (0.12, 0.08, 0.14), mat('#fffaf0', 'smooth', rough=0.3), **BARE)
            ball((0.24 * d + 0.03, -0.595, 0.06), (0.06, 0.03, 0.08), mat(DARK, 'smooth', rough=0.1), **BARE)
            rope([(0.13 * d, -0.58, 0.28), (0.25 * d, -0.56, 0.33), (0.37 * d, -0.5, 0.29)], 0.024, hair, hairy=0.01, lump=0)
            ball((0.36 * d, -0.46, -0.16), (0.12, 0.07, 0.08), mat('#c96a4a'), hairy=0.012, lump=0)
        arc(0, -0.24, 0.12, -0.55, 0.05, mat('#3a120c', 'smooth', rough=0.9), 0.02)
        wool((0, 0.14, 0.12), (0.6, 0.54, 0.52), hair, curl=0.05)
        with group((0, 0.08, 0.36), (R(-12), 0, R(-60))): santa_hat(0, 0.57, -1)
    camera((0.35, -16, 2.1), (0.35, 0, 1.72), 100)
    render('cousin-' + pose, 900, 1000, 128 if q else 32, scale=100 if q else 45)


def hang(z, x=0):
    """Gold cap and loop, so every ornament hangs from the same string."""
    g = mat(GOLD, 'metal')
    lathe((x, 0, z), [(0, 0), (0.17, 0), (0.17, 0.14), (0.07, 0.17), (0, 0.17)], g, **BARE)
    ring((x, 0, z + 0.26), 0.11, 0.022, g, rot=(R(90), 0, 0), **BARE)


def ornament(name, q):
    studio((0, 0, 0), 0.9)
    camera((0, -16, 0.9), (0, 0, 0), 100)
    render(name, 800, 1000, 128 if q else 32, scale=100 if q else 45)


def chimney(q):
    rnd = random.Random(2)
    with group((0, 0, 0), (0, 0, R(24))):
        block((0, 0, -0.75), (1.5, 1.5, 1.9), mat('#5a1712'), **BARE)
        for side in range(4):
            with group((0, 0, 0), (0, 0, R(90 * side))):
                for row in range(6):
                    for k in range(3):
                        block(((k - 1) * 0.52 + (0.13 if row % 2 else -0.13), -0.76, -1.54 + row * 0.31), (0.48, 0.14, 0.27), mat(rnd.choice(['#a4301f', '#8f2a1c', '#b23a26'])), round_=0.05, hairy=0.014, lump=0.01)
        block((0, 0, 0.3), (1.9, 1.9, 0.26), mat('#7d2419'), hairy=0.014)
        for x, y, s in ((0, 0, 1), (0.5, 0.35, 0.55), (-0.55, -0.4, 0.6), (0.55, -0.5, 0.5), (-0.5, 0.5, 0.5)): ball((x, y, 0.46), (0.75 * s, 0.75 * s, 0.2), mat(SNOW), hairy=0.022, lump=0.08)
    # someone is on the way down
    for d, t in ((-1, -14), (1, 10)):
        with group((0.24 * d, 0, 0.5), (R(-6), R(t), 0)):
            rope([(0, 0, 0), (0, 0, 0.6)], 0.22, mat(RED), hairy=0.02, lump=0)
            ring((0, 0, 0.62), 0.2, 0.09, mat(SNOW), hairy=0.035, lump=0.02, count=7000)
            rope([(0, 0, 0.66), (0, 0, 0.98)], 0.17, mat('#20130f'), hairy=0.014, lump=0)
            ball((0.17 * d, -0.06, 1.06), (0.36, 0.19, 0.15), mat('#20130f'), hairy=0.014, lump=0)
    ornament('chimney', q)


def baubles(q):
    """Three the same and one that is not."""
    for x, z, y, c in ((-0.62, -0.1, 0, RED), (0.62, -0.1, 0.05, RED), (0, 0.75, 0.3, RED), (0.02, -0.98, -0.3, '#4f8a35')):
        with group((x, y, z)):
            ball((0, 0, 0), 0.64, mat(c), hairy=0.022, lump=0.04)
            lathe((0, 0, 0.6), [(0.13, 0), (0.13, 0.13), (0, 0.13)], mat(GOLD, 'metal'), **BARE)
            for k in range(8):
                a = k * math.tau / 8
                rope([(0.2 * math.cos(a), -0.63, 0.2 * math.sin(a)), (0, -0.68, 0)], 0.022, mat(CREAM), hairy=0.01, lump=0)
    ring((0, 0.3, 1.58), 0.11, 0.022, mat(GOLD, 'metal'), rot=(R(90), 0, 0), **BARE)
    ornament('baubles', q)


def scroll(q):
    p = mat('#ead6ae'); r = 0.42
    ring((0, 0, 1.46), 0.11, 0.022, mat(GOLD, 'metal'), rot=(R(90), 0, 0), **BARE)
    with group((0.24, 0, 0), (0, R(-10), 0)):
        lathe((0, 0, -1.35), [(0.0, 0.06), (0.2, 0.03), (0.3, 0.05), (0.36, 0.0)] + [(r, 0.04 + 2.62 * i / 24) for i in range(25)] + [ (0.36, 2.7), (0.3, 2.65), (0.2, 2.67), (0.0, 2.64)], p, hairy=0.012, lump=0.03)
        ring((0, 0, 0), 0.44, 0.09, mat(RED), hairy=0.018, lump=0.02)
        ring((0, 0, 0.12), 0.43, 0.07, mat(RED), hairy=0.018, lump=0.02)
        for d in (-1, 1):
            rope([(0, -0.48, 0.05), (0.42 * d, -0.62, 0.36), (0.62 * d, -0.6, 0.1), (0.35 * d, -0.58, -0.06), (0, -0.5, 0.04)], 0.08, mat(RED), hairy=0.018, lump=0)
            rope([(0, -0.5, 0), (0.22 * d, -0.6, -0.4), (0.34 * d, -0.56, -0.8)], 0.07, mat(RED), hairy=0.018, lump=0)
    with group((0.24, -0.62, 0.02), (R(90), 0, 0)): lathe((0, 0, 0), [(0, 0), (0.25, 0), (0.27, 0.05), (0.2, 0.1), (0.17, 0.07), (0, 0.07)], mat(GOLD, 'metal', rough=0.35), hairy=0, lump=0.03)
    ornament('scroll', q)


def clock(q):
    """A clock with its hands gone."""
    g = mat(GOLD, 'metal')
    with group((0, 0, 0), (R(90), 0, 0)):
        lathe((0, 0, -0.25), [(0, 0), (1.15, 0), (1.25, 0.1), (1.25, 0.42), (1.1, 0.55), (1.02, 0.46)], mat(RED), hairy=0.022, lump=0.03)
        lathe((0, 0, 0.18), [(0, 0.02), (1.04, 0.0)], mat(CREAM), hairy=0.014, lump=0.02)
        ring((0, 0, 0.26), 1.03, 0.04, g, **BARE)
        for i in range(12):
            a = i * math.tau / 12; big = i % 3 == 0
            ball((math.cos(a) * 0.82, math.sin(a) * 0.82, 0.24), 0.085 if big else 0.045, mat(RED if big else '#5a2a18'), hairy=0.01, lump=0)
        ball((0, 0, 0.24), 0.07, g, **BARE)
    for d in (-1, 1):
        with group((0.55 * d, 0, 1.2), (0, R(28 * d), 0)): lathe((0, 0, 0), [(0.32, 0), (0.34, 0.06), (0.24, 0.26), (0, 0.34)], g, **BARE)
        rope([(0.6 * d, 0, -1.05), (0.85 * d, -0.05, -1.45)], 0.1, mat('#5a2a18'), hairy=0.014, lump=0)
    hang(1.22)
    ornament('clock', q)


def lantern(q):
    g = mat('#6a1a16'); m = mat(GOLD, 'metal')
    lathe((0, 0, -1.35), [(0, 0), (0.75, 0), (0.78, 0.08), (0.72, 0.2), (0.5, 0.36), (0.5, 0.44), (0, 0.44)], g, hairy=0.018, lump=0.02)
    lathe((0, 0, -0.92), [(0.4, 0), (0.56, 0.3), (0.58, 0.65), (0.48, 1.1), (0.36, 1.35)], mat('#ffe6c0', 'glass'), **BARE)
    lathe((0, 0, -0.62), [(0, 0), (0.12, 0.06), (0.16, 0.18), (0.11, 0.36), (0.03, 0.58), (0, 0.62)], mat('#ff9a2a', 'glow', power=4), **BARE)
    lathe((0, 0, 0.4), [(0, 0), (0.56, 0), (0.58, 0.08), (0.4, 0.26), (0.3, 0.5), (0.16, 0.62), (0, 0.62)], g, hairy=0.018, lump=0.02)
    for a in range(4):
        t = a * math.tau / 4 + 0.6; c, s = math.cos(t), math.sin(t)
        rope([(0.62 * c, 0.62 * s, -1.1), (0.72 * c, 0.72 * s, -0.3), (0.5 * c, 0.5 * s, 0.46)], 0.035, m, **BARE)
    point_light((0, -0.4, -0.3), '#ffc27a', 60)
    for k in (-1, 1): needles([(0, -0.3, 1.0), (0.4 * k, -0.4, 0.95), (0.75 * k, -0.4, 0.7)], mat(FIR, 'smooth', rough=0.7), 0.2, per=150, seed=3 + k)
    for x in (-0.1, 0, 0.1): ball((x, -0.55, 0.95 + (0.12 if x == 0 else 0)), 0.09, mat(RED), hairy=0.01, lump=0)
    hang(1.0)
    ornament('lantern', q)


def moon(q):
    world('#7a5a4a', 0.5); lamp((-4, -8, 4), (0, 0, 0), '#fff3dc', 1100, 3)
    ball((0, 0, 0), 1.5, mat('#f0dcb4'), hairy=0.02, lump=0.05)
    for x, z, r in ((-0.5, 0.45, 0.34), (0.45, -0.2, 0.42), (-0.35, -0.65, 0.24), (0.7, 0.65, 0.2), (0.1, 0.95, 0.14)):
        ball((x, -math.sqrt(2.25 - x * x - z * z) + 0.05, z), (r, 0.07, r), mat('#d8bd8c'), rot=(0, 0, math.asin(x / 1.5)), hairy=0.014, lump=0.03)
    camera((0, -16, 0), (0, 0, 0), 150); render('moon', 700, 700, 96 if q else 32, scale=100 if q else 45)


def garland(q):
    """Fir swags for the coming-soon ornaments to hang from."""
    studio((0, 0, 1), 1.6)
    g = mat(FIR, 'smooth', rough=0.7); rnd = random.Random(4)
    z = lambda x: 0.55 - 0.55 * abs(math.sin((x + 9) * math.pi / 6))
    pts = [(x * 0.25 - 10, 0, z(x * 0.25 - 10)) for x in range(81)]
    for k in range(3): needles([(x, rnd.uniform(-0.1, 0.1), h + rnd.uniform(-0.06, 0.06)) for x, _, h in pts], g, 0.42, per=34, seed=k)
    rope([(x, -0.3 * math.cos(x * 4), h + 0.16 * math.sin(x * 4)) for x, _, h in pts], 0.03, mat(GOLD, 'metal'), **BARE)
    for i in range(34):
        x = -9.9 + i * 0.6; ball((x, -0.34, z(x) + rnd.uniform(-0.14, 0.14)), rnd.uniform(0.07, 0.12), mat(RED if i % 3 else GOLD, 'metal', rough=0.35), **BARE)
    camera((0, -30, 0.1), (0, 0, 0.1), 60); render('garland', 2600, 300, 96 if q else 32, scale=100 if q else 45)


def digits(q):
    """0 to 9 in ten equal cells on one baseline, for the New Year countdown."""
    world('#7a4a42', 0.5)
    # suns, not lamps, so every number is lit the same
    for col, power, rot in (('#fff1df', 3.6, (48, 0, -38)), ('#ffb59a', 0.9, (70, 0, 55)), ('#ffd9b0', 1.6, (-50, 0, 20))):
        d = bpy.data.lights.new('sun', 'SUN'); d.color = rgba(col)[:3]; d.energy = power; d.angle = 0.2
        o = bpy.data.objects.new('sun', d); bpy.context.collection.objects.link(o); o.rotation_euler = [R(a) for a in rot]
    font = bpy.data.fonts.load(os.path.join(feltlib.HERE, '..', 'node_modules', '@fontsource', 'berkshire-swash', 'files', 'berkshire-swash-latin-400-normal.woff'))
    for n in range(10):
        c = bpy.data.curves.new('n', 'FONT'); c.body = str(n); c.font = font; c.size = 2.7; c.extrude = 0.16; c.bevel_depth = 0.05; c.bevel_resolution = 3
        o = bpy.data.objects.new('n', c); bpy.context.collection.objects.link(o)
        bpy.ops.object.select_all(action='DESELECT'); o.select_set(True); bpy.context.view_layer.objects.active = o
        bpy.ops.object.convert(target='MESH'); o = bpy.context.object
        xs = [v.co.x for v in o.data.vertices]; mid = (min(xs) + max(xs)) / 2
        for v in o.data.vertices: v.co.x -= mid
        o.rotation_euler = (R(90), 0, 0); o.location = (-9 + n * 2, 0, 0)
        m = o.modifiers.new('r', 'REMESH'); m.mode = 'VOXEL'; m.voxel_size = 0.035
        k = o.modifiers.new('k', 'SMOOTH'); k.iterations = 6
        bpy.ops.object.modifier_apply(modifier='r'); bpy.ops.object.modifier_apply(modifier='k')
        done(o, mat(SNOW), hairy=0.028, lump=0.05, count=5200)
    cam = camera((0, -30, 0.72), (0, 0, 0.72)); cam.data.type = 'ORTHO'; cam.data.ortho_scale = 20
    render('digits', 3200, 480, 128 if q else 32, scale=100 if q else 45)


def rocket_view(name, q):
    studio((0, 0, 1.6), 0.95); cam = camera((0, -20, 2.6), (0, 0, 2.6)); cam.data.type = 'ORTHO'; cam.data.ortho_scale = 5.6
    render(name, 500, 1000, 128 if q else 32, scale=100 if q else 45)


def rocket(q):
    """Stands in the bottle by its stick; the two pictures share one frame."""
    with group((-0.24, 0, 0), (0, R(4), 0)):
        rope([(0.12, 0, 0.5), (0.12, 0, 2), (0.12, 0, 3.4)], 0.05, mat('#a8763f'), hairy=0.01, lump=0)
        for i in range(5):
            lathe((0, -0.08, 2.45 + i * 0.3), [(0, 0), (0.36, 0), (0.38, 0.04), (0.38, 0.27), (0.36, 0.31), (0, 0.31)], mat(CREAM if i % 2 else RED), hairy=0.02, lump=0.02)
        lathe((0, -0.08, 3.95), [(0, 0), (0.5, 0), (0.5, 0.05), (0.3, 0.45), (0.12, 0.85), (0, 0.98)], mat(GOLD), hairy=0.02, lump=0.02)
        ball((0, -0.08, 4.95), 0.11, mat(RED), hairy=0.02, lump=0)
        for a in (20, 140, 260):
            with group((0, -0.08, 2.5), (0, 0, R(a))): block((0.5, 0, 0), (0.34, 0.07, 0.5), mat(FIR), rot=(0, R(20), 0), hairy=0.016, lump=0)
    rocket_view('rocket', q)


def bottle(q):
    lathe((0, 0, 0), [(0, 0), (0.66, 0), (0.74, 0.08), (0.74, 1.15), (0.66, 1.4), (0.34, 1.68), (0.27, 1.8), (0.27, 2.15), (0.34, 2.18), (0.34, 2.3), (0.2, 2.32), (0.17, 2.1)], mat('#2a6a45'), hairy=0.02, lump=0.03)
    lathe((0, 0, 0.35), [(0.755, 0), (0.775, 0.03), (0.775, 0.6), (0.755, 0.63)], mat(CREAM), hairy=0.016, lump=0.03)
    for k in range(4):
        a = k * math.pi / 4; rope([(0.2 * math.cos(a), -0.79, 0.66 + 0.2 * math.sin(a)), (0, -0.81, 0.66), (-0.2 * math.cos(a), -0.79, 0.66 - 0.2 * math.sin(a))], 0.03, mat(RED), hairy=0.01, lump=0)
    rocket_view('bottle', q)


def tin_view(name, q):
    """The tin and its lid share one frame, seen from 25 degrees above, so the lid fits when laid on top."""
    studio((0, 0, 0.9), 1.15); a = R(25)
    cam = camera((0, -20 * math.cos(a), 0.95 + 20 * math.sin(a)), (0, 0, 0.95)); cam.data.type = 'ORTHO'; cam.data.ortho_scale = 4.4
    render(name, 1000, 1000, 128 if q else 32, scale=100 if q else 45)


def star(loc, r, m, rot=(0, 0, 0)):
    with group(loc, rot):
        for k in range(4):
            a = k * math.pi / 4; s = r if k % 2 == 0 else r * 0.62
            rope([(s * math.cos(a), 0, s * math.sin(a)), (0, -0.015, 0), (-s * math.cos(a), 0, -s * math.sin(a))], 0.035, m, hairy=0.01, lump=0)


def tin(q):
    """The biscuit tin every house keeps and nobody may open."""
    lathe((0, 0, 0), [(0, 0), (1.5, 0), (1.58, 0.05), (1.6, 0.12), (1.6, 0.5), (1.6, 1), (1.6, 1.42), (1.58, 1.5), (1.52, 1.5), (1.49, 1.4), (1.48, 0.7), (1.45, 0.14), (0, 0.12)], mat(RED), steps=96, hairy=0.022, lump=0.02)
    lathe((0, 0, 0.38), [(1.605, 0), (1.63, 0.03), (1.63, 0.6), (1.605, 0.63)], mat(CREAM), steps=96, hairy=0.018, lump=0.02)
    for z in (0.36, 1.03): ring((0, 0, z), 1.615, 0.035, mat(GOLD), hairy=0.014, lump=0)
    for k in range(16):
        a = k * math.tau / 16 + R(11.25)
        star((1.64 * math.cos(a), 1.64 * math.sin(a), 0.69), 0.17, mat(RED if k % 2 else FIR), (0, 0, a + R(90)))
    tin_view('tin', q)


def lid(q):
    lathe((0, 0, 1.3), [(1.63, 0), (1.7, 0.02), (1.71, 0.1), (1.71, 0.3), (1.66, 0.4), (1.5, 0.44), (0.8, 0.46), (0, 0.46)], mat(RED), steps=96, hairy=0.022, lump=0.02)
    ring((0, 0, 1.34), 1.7, 0.04, mat(GOLD), hairy=0.014, lump=0)
    ring((0, 0, 1.75), 1.3, 0.04, mat(GOLD), hairy=0.014, lump=0)
    with group((0, 0, 1.78), (R(-90), 0, 0)): star((0, 0, 0), 0.95, mat(CREAM)); star((0, 0, 0), 0.5, mat(GOLD))
    tin_view('lid', q)


def seal(q):
    """Poured wax with a star pressed into it."""
    w = mat('#8c0f18', 'smooth', rough=0.28); rnd = random.Random(4)
    with group((0, 0, 0), (R(90), 0, 0)):
        o = lathe((0, 0, 0), [(0, 0), (1, 0), (1.1, 0.06), (1.08, 0.17), (0.95, 0.22), (0.8, 0.2), (0.74, 0.12), (0, 0.12)], w, hairy=0, lump=0.1)
        for k in range(9):
            a = k * math.tau / 9 + rnd.random() * 0.4; ball((math.cos(a) * 1.03, math.sin(a) * 1.03, 0.08), (0.2 + rnd.random() * 0.14, 0.2 + rnd.random() * 0.12, 0.085), w, **BARE)
        for k in range(4):
            a = k * math.pi / 4; s = 0.6 if k % 2 == 0 else 0.38
            rope([(s * math.cos(a), s * math.sin(a), 0.13), (0, 0, 0.16), (-s * math.cos(a), -s * math.sin(a), 0.13)], 0.055, w, **BARE)
    studio((0, 0, 0), 0.8); cam = camera((0, -20, 0), (0, 0, 0)); cam.data.type = 'ORTHO'; cam.data.ortho_scale = 2.9
    render('seal', 500, 500, 128 if q else 32, scale=100 if q else 60)


def slip(q):
    """A folded note tied with red thread."""
    p = mat('#f0dfbd')
    with group((0, 0, 0), (R(8), R(-6), 0)):
        block((0, 0, 0), (2, 0.05, 1.15), p, round_=0.02, hairy=0, lump=0.05)
        block((0, -0.1, 0.03), (1.96, 0.05, 1.12), p, rot=(R(5), 0, 0), round_=0.02, hairy=0, lump=0.05)
        ring((0.3, -0.06, 0), 0.61, 0.028, mat(RED), rot=(0, R(90), 0), hairy=0.012, lump=0)
        for d in (-1, 1): rope([(0.3, -0.68, 0), (0.3 + 0.24 * d, -0.74, 0.17), (0.3 + 0.34 * d, -0.72, 0), (0.3, -0.68, -0.01)], 0.028, mat(RED), hairy=0.012, lump=0)
    studio((0, 0, 0), 0.8); cam = camera((0, -20, 0), (0, 0, 0)); cam.data.type = 'ORTHO'; cam.data.ortho_scale = 2.6
    render('slip', 600, 420, 128 if q else 32, scale=100 if q else 60)


# ------------------------------------------------------------------ Chrillion: things you pass on the way up
def front(name, w, h, size, q, z=0, k=1.0):
    studio((0, 0, z), k); cam = camera((0, -20, z), (0, 0, z)); cam.data.type = 'ORTHO'; cam.data.ortho_scale = size
    render(name, w, h, 128 if q else 32, scale=100 if q else 45)


def plump_star(r=1.0, waist=0.56, thick=0.34):
    """A stuffed five-pointed star facing -y."""
    V, F, n = [(0, -thick, 0), (0, thick, 0)], [], 10
    for i in range(n):
        a = i * math.pi / 5 + math.pi / 2; d = r if i % 2 == 0 else r * waist
        V.append((math.cos(a) * d, 0, math.sin(a) * d))
        V.append((math.cos(a) * d * 0.62, -thick * 0.86, math.sin(a) * d * 0.62))
        V.append((math.cos(a) * d * 0.62, thick * 0.86, math.sin(a) * d * 0.62))
    for i in range(n):
        j = (i + 1) % n; o, f, b, o2, f2, b2 = 2 + i * 3, 3 + i * 3, 4 + i * 3, 2 + j * 3, 3 + j * 3, 4 + j * 3
        F += [(0, f, f2), (1, b2, b), (f, o, o2, f2), (o, b, b2, o2)]
    me = bpy.data.meshes.new('star'); me.from_pydata(V, [], F); me.update()
    o = bpy.data.objects.new('star', me); bpy.context.collection.objects.link(o)
    bpy.context.view_layer.objects.active = o; o.select_set(True)
    bpy.ops.object.mode_set(mode='EDIT'); bpy.ops.mesh.select_all(action='SELECT'); bpy.ops.mesh.normals_make_consistent(inside=False); bpy.ops.object.mode_set(mode='OBJECT')
    m = o.modifiers.new('s', 'SUBSURF'); m.levels = m.render_levels = 4
    return o


def climber(q):
    """The player's star. Cream, because the game dyes it a different colour for everyone."""
    done(plump_star(1.62, 0.43, 0.46), mat('#fff3dc'), hairy=0.028, lump=0.03, count=6000)
    dk = mat(DARK, 'smooth', rough=0.12)
    with group((0, -0.09, 0), (0, 0, 0), 1.12):
      for d in (-1, 1):
          ball((0.2 * d, -0.43, 0.06), (0.062, 0.04, 0.082), dk, **BARE)
          ball((0.2 * d - 0.018, -0.47, 0.092), 0.016, mat('#ffffff', 'glow', power=1.5), **BARE)
          ball((0.36 * d, -0.385, -0.08), (0.085, 0.03, 0.06), mat('#e58f78'), hairy=0.01, lump=0)
      arc(0, -0.075, 0.085, -0.44, 0.06, dk, 0.016)
    front('climber', 700, 700, 2.75, q, 0)


def treetop(q):
    """The top of the tree, where every climb starts."""
    brush_tree(4.6, 1.75, 5)
    rnd = random.Random(8)
    for i in range(34):
        t = 0.1 + 0.8 * i / 34; z = 4.4 * (1 - t) * 0.98 + 0.2; reach = 1.62 * t ** 0.85 + 0.02
        a = -math.pi / 2 + math.sin(i * 2.4) * 1.25
        p = (math.cos(a) * reach, math.sin(a) * reach, z); c = (RED, GOLD, CREAM)[i % 3]
        ball(p, 0.1 + 0.05 * rnd.random(), mat(c, 'metal', rough=0.3) if i % 3 == 1 else mat(c), **({} if i % 3 == 1 else dict(hairy=0.014, lump=0)) | (BARE if i % 3 == 1 else {}))
        if i % 2: ball((p[0] + 0.24, p[1] - 0.05, p[2] - 0.12), 0.045, mat('#ffcf7a', 'glow', power=9), **BARE)
    front('treetop', 1000, 1250, 5.2, q, 2.35)


def house(w, h, wall, roof, seed, church=False):
    rnd = random.Random(seed); glow = mat('#ffb84d', 'glow', power=3.4); frame = mat(CREAM)
    block((0, 0, h / 2), (w, 1.2, h), mat(wall), hairy=0.016, lump=0.02)
    for d in (-1, 1):
        a = R(42); L = w * 0.5 / math.cos(a) + 0.22
        x = d * (w * 0.25 + 0.03); z = h + w * 0.25 * math.tan(a) + 0.03
        block((x, 0, z), (L, 1.5, 0.16), mat(roof), rot=(0, d * a, 0), hairy=0.016, lump=0.02)
        block((x, -0.02, z + 0.13), (L * 0.98, 1.54, 0.17), mat(SNOW), rot=(0, d * a, 0), round_=0.08, hairy=0.022, lump=0.08)
    V = [(-w / 2, -0.58, h), (w / 2, -0.58, h), (0, -0.58, h + w * 0.45)]; me = bpy.data.meshes.new('gable'); me.from_pydata(V, [], [(0, 1, 2)]); me.update()
    o = bpy.data.objects.new('gable', me); bpy.context.collection.objects.link(o); me.materials.append(mat(wall))
    def window(x, z, ww=0.3, hh=0.4):
        block((x, -0.62, z), (ww + 0.12, 0.06, hh + 0.12), frame, round_=0.02, hairy=0.01, lump=0)
        block((x, -0.66, z), (ww, 0.04, hh), glow, round_=0.01, **BARE)
        block((x, -0.69, z), (0.035, 0.03, hh), frame, round_=0.01, **BARE); block((x, -0.69, z), (ww, 0.03, 0.035), frame, round_=0.01, **BARE)
        block((x, -0.7, z - hh / 2 - 0.08), (ww + 0.2, 0.14, 0.08), mat(SNOW), round_=0.04, hairy=0.014, lump=0.02)
    if church:
        window(0, h * 0.72, 0.36, 0.62)
        block((0, -0.64, 0.36), (0.46, 0.08, 0.72), mat('#4a2418'), round_=0.05, hairy=0.01)
        block((0, 0, h + w * 0.45 + 0.45), (0.62, 0.62, 1.1), mat(wall), hairy=0.014, lump=0.02)
        block((0, -0.33, h + w * 0.45 + 0.52), (0.26, 0.04, 0.4), glow, round_=0.02, **BARE)
        lathe((0, 0, h + w * 0.45 + 0.96), [(0.56, 0), (0.5, 0.06), (0.2, 0.62), (0.03, 1.1), (0, 1.12)], mat(SNOW), hairy=0.02, lump=0.04)
        g = mat(GOLD, 'metal'); top = h + w * 0.45 + 2.02
        rope([(0, 0, top), (0, 0, top + 0.28), (0, 0, top + 0.52)], 0.03, g, **BARE); rope([(-0.15, 0, top + 0.33), (0, 0, top + 0.33), (0.15, 0, top + 0.33)], 0.03, g, **BARE)
    else:
        block((-w * 0.24, -0.64, 0.4), (0.44, 0.08, 0.8), mat(FIR if wall != FIR else RED), round_=0.05, hairy=0.01)
        ring((-w * 0.24, -0.71, 0.56), 0.12, 0.04, mat(GOLD), rot=(R(90), 0, 0), hairy=0.014, lump=0)
        window(w * 0.23, h * 0.44, 0.42, 0.42); window(0, h + w * 0.12, 0.26, 0.3)
        block((w * 0.27, 0.15, h + w * 0.42), (0.28, 0.28, 0.8), mat('#7a2a20'), hairy=0.012, lump=0.02)
        block((w * 0.27, 0.15, h + w * 0.42 + 0.42), (0.36, 0.36, 0.14), mat(SNOW), round_=0.06, hairy=0.02, lump=0.04)


def house_a(q): house(2.2, 1.5, '#9c2a22', '#5b1216', 1); front('house-a', 900, 1000, 3.5, q, 1.5)
def house_b(q): house(2.5, 1.2, '#d8b98a', '#7a1a1e', 2); front('house-b', 1000, 900, 3.7, q, 1.35)
def church(q): house(1.9, 1.8, '#efe0c6', '#6b0d16', 3, True); front('church', 800, 1400, 6.0, q, 2.75)


def cloud(q):
    rnd = random.Random(6); m = mat('#f6e6d6')
    for x, z, r in ((-1.5, -0.1, 0.62), (-0.75, 0.25, 0.85), (0.2, 0.42, 1.0), (1.1, 0.12, 0.8), (1.75, -0.18, 0.5), (0.1, -0.2, 0.75), (-0.8, -0.25, 0.62), (0.9, -0.3, 0.6)):
        o = ball((x, rnd.uniform(-0.2, 0.2), z), (r * 0.86, r * 0.7, r * 0.8), m, hairy=0, lump=0.05); fuzz(o, 0.045, 6000, 2.0)
    front('cloud', 1200, 700, 5.2, q, 0.1, 0.9)


def parachute(q):
    with group((0, 0, -1.75)): gift(0.95, CREAM, RED)
    for i in range(8):
        a = i * math.tau / 8 + R(22)
        V, F = [], []
        for j in range(9):
            t = j / 8 * math.pi / 2; rr = 1.35 * math.sin(t); zz = 0.45 + 1.1 * math.cos(t)
            for k in range(7):
                b = a + (k / 6) * math.tau / 8; puff = 1 + 0.05 * math.sin(k / 6 * math.pi)
                V.append((rr * math.cos(b) * puff, rr * math.sin(b) * puff, zz))
        for j in range(8):
            for k in range(6): c = j * 7 + k; F.append((c, c + 1, c + 8, c + 7))
        me = bpy.data.meshes.new('silk'); me.from_pydata(V, [], F); me.update(); o = bpy.data.objects.new('silk', me); bpy.context.collection.objects.link(o)
        s = o.modifiers.new('t', 'SOLIDIFY'); s.thickness = 0.05
        done(o, mat(RED if i % 2 else CREAM), hairy=0.016, lump=0.01)
        rope([(1.36 * math.cos(a), 1.36 * math.sin(a), 0.46), (0.75 * math.cos(a), 0.75 * math.sin(a), -0.25), (0, 0, -0.82)], 0.014, mat(GOLD), **BARE)
    front('parachute', 800, 1000, 4.0, q, 0.0)


def gingerbread(q):
    m = mat('#a8602c'); ic = mat(SNOW)
    ball((0, 0, 0.95), (0.62, 0.26, 0.6), m, hairy=0.012, lump=0.03); ball((0, 0, 0.0), (0.5, 0.24, 0.62), m, hairy=0.012, lump=0.03)
    for d in (-1, 1):
        rope([(0.25 * d, 0, 0.3), (0.65 * d, 0, 0.42), (1.02 * d, 0, 0.72 if d > 0 else 0.2)], 0.22, m, hairy=0.012, lump=0.02); ball((1.04 * d, 0, 0.74 if d > 0 else 0.18), 0.22, m, hairy=0.012, lump=0)
        rope([(0.2 * d, 0, -0.35), (0.34 * d, 0, -0.75), (0.45 * d, 0, -1.05)], 0.24, m, hairy=0.012, lump=0.02); ball((0.46 * d, 0, -1.08), 0.24, m, hairy=0.012, lump=0)
        ball((0.2 * d, -0.25, 1.06), (0.06, 0.04, 0.075), mat(DARK, 'smooth', rough=0.15), **BARE)
        rope([(0.3 * d, -0.23, -0.82), (0.4 * d, -0.26, -0.88), (0.56 * d, -0.22, -0.8)], 0.03, ic, hairy=0.01, lump=0)
        ball((0.36 * d, -0.2, 0.9), (0.09, 0.05, 0.065), mat('#cf6f55'), hairy=0.01, lump=0)
    arc(0, 0.86, 0.16, -0.25, 0.09, ic, 0.026)
    for z in (0.28, 0.02, -0.24): ball((0, -0.24, z), 0.065, mat(RED), hairy=0.01, lump=0)
    ring((0, 0, 0.5), 0.36, 0.1, mat(FIR), hairy=0.02, lump=0.03); rope([(0.2, -0.3, 0.48), (0.42, -0.34, 0.3), (0.62, -0.3, 0.36)], 0.09, mat(FIR), hairy=0.02, lump=0.02)
    front('gingerbread', 800, 900, 3.4, q, 0.1)


def planet(q):
    ball((0, 0, 0), 1.0, mat(FIR), hairy=0.022, lump=0.03)
    for z, c in ((0.42, CREAM), (-0.05, RED), (-0.5, CREAM)): ring((0, 0, z), math.sqrt(1 - z * z) * 1.0, 0.055, mat(c), hairy=0.014, lump=0.01)
    lathe((0, 0, 0.95), [(0, 0), (0.17, 0), (0.17, 0.16), (0, 0.18)], mat(GOLD, 'metal'), **BARE); ring((0, 0, 1.24), 0.11, 0.028, mat(GOLD, 'metal'), rot=(R(90), 0, 0), **BARE)
    with group((0, 0, -0.02), (R(18), R(-14), 0)): ring((0, 0, 0), 1.62, 0.07, mat(GOLD), hairy=0.014, lump=0.01); ring((0, 0, 0), 1.42, 0.035, mat(CREAM), hairy=0.012, lump=0)
    front('planet', 1000, 800, 3.7, q, 0.1)


def coal(q):
    rnd = random.Random(12)
    for x, z, r in ((-0.62, -0.42, 0.62), (0.6, -0.45, 0.58), (0, -0.5, 0.6), (0.02, 0.32, 0.62)):
        bpy.ops.mesh.primitive_ico_sphere_add(subdivisions=2, radius=r, location=(x, rnd.uniform(-0.25, 0.05), z), rotation=(rnd.random() * 3, rnd.random() * 3, 0))
        o = bpy.context.object
        for v in o.data.vertices: v.co *= rnd.uniform(0.84, 1.08)
        b = o.modifiers.new('b', 'BEVEL'); b.width = 0.04; b.segments = 2; u = o.modifiers.new('u', 'SUBSURF'); u.subdivision_type = 'SIMPLE'; u.levels = u.render_levels = 2
        done(o, mat('#2a2224'), hairy=0.016, lump=0.05, count=4000)
    for x, z, r in ((0.05, 0.86, 0.36), (-0.75, 0.12, 0.22), (0.78, 0.06, 0.2)): ball((x, -0.1, z), (r * 1.3, r, r * 0.42), mat(SNOW), hairy=0.022, lump=0.05)
    front('coal', 600, 600, 2.9, q, 0, 1.5)


def cane(q):
    """Two candy canes tied with a green bow."""
    for d in (-1, 1):
        with group((0.0, -0.12 * d, 0), (0, R(24 * d), 0)):
            pts = [(0, 0, -1.25 + 0.16 * i) for i in range(13)] + [(-d * (0.42 - 0.42 * math.cos(a)), 0, 0.72 + 0.46 * math.sin(a)) for a in [R(20 * k) for k in range(1, 10)]] + [(-d * 0.84, 0, 0.5)]
            for i in range(len(pts) - 1):
                a, b = Vector(pts[i]), Vector(pts[i + 1])
                rope([tuple(a), tuple((a + b) / 2), tuple(b)], 0.17, mat(RED if i % 2 else SNOW), hairy=0.014, lump=0)
            ball(pts[0], 0.17, mat(SNOW), hairy=0.014, lump=0); ball(pts[-1], 0.17, mat(RED), hairy=0.014, lump=0)
    for d in (-1, 1): rope([(0, -0.4, -0.28), (0.36 * d, -0.44, 0.0), (0.56 * d, -0.42, -0.26), (0.3 * d, -0.42, -0.46), (0, -0.4, -0.3)], 0.085, mat(FIR), hairy=0.016, lump=0)
    ball((0, -0.46, -0.29), 0.14, mat(FIR), hairy=0.016, lump=0)
    front('cane', 600, 600, 3.0, q, 0)


def bell(q):
    silver = mat('#cfd2d8', 'metal', rough=0.22)
    with group((0, 0, 0), (0, R(-12), 0)):
        lathe((0, 0, -0.9), [(0.0, 1.72), (0.3, 1.7), (0.56, 1.5), (0.66, 1.1), (0.72, 0.6), (0.9, 0.22), (1.12, 0.06), (1.12, 0), (1.0, 0.02), (0.6, 0.5), (0, 1.5)], silver, **BARE)
        ring((0, 0, -0.82), 1.08, 0.055, silver, **BARE); ball((0, -0.1, -1.0), 0.2, mat(GOLD, 'metal'), **BARE)
        ring((0, 0, -0.16), 0.75, 0.055, mat(RED), hairy=0.016, lump=0)
        for d in (-1, 1):
            rope([(0, -0.25, 0.9), (0.4 * d, -0.3, 1.2), (0.66 * d, -0.28, 0.94), (0.36 * d, -0.28, 0.72), (0, -0.25, 0.88)], 0.1, mat(RED), hairy=0.016, lump=0)
            rope([(0, -0.3, 0.86), (0.2 * d, -0.5, 0.6), (0.34 * d, -0.62, 0.3)], 0.075, mat(RED), hairy=0.016, lump=0)
        ball((0, -0.36, 0.9), 0.16, mat(RED), hairy=0.016, lump=0)
    front('bell', 600, 600, 2.9, q, 0.05)


def tinsel(q):
    """A loop of tinsel with three baubles in it."""
    g = mat(GOLD, 'metal', rough=0.3); ringpts = [(0.86 * math.cos(a), 0, 0.86 * math.sin(a)) for a in [math.tau * k / 40 for k in range(41)]]
    needles(ringpts, g, 0.34, 46, 0.011); needles(ringpts, mat('#f3dfae', 'metal', rough=0.35), 0.24, 22, 0.011, 5)
    for a, c in ((90, RED), (210, FIR), (330, CREAM)): ball((0.86 * math.cos(R(a)), -0.26, 0.86 * math.sin(R(a))), 0.22, mat(c), hairy=0.016, lump=0)
    front('tinsel', 600, 600, 2.75, q, 0)


def summit(q):
    """A Kerala paper star with the light on: the top of the climb."""
    for i in range(9):
        a = i * math.tau / 9 + math.pi / 2; L = 2.2 if i % 1 == 0 else 1.6; base = 0.52; n = 4
        d = Vector((math.cos(a), 0, math.sin(a))); side = Vector((-d.z, 0, d.x))
        P = [d * 0.62 + side * base, d * 0.62 + Vector((0, -0.46, 0)), d * 0.62 - side * base, d * 0.62 + Vector((0, 0.46, 0))]; tip = d * L
        for k in range(n):
            me = bpy.data.meshes.new('cone'); me.from_pydata([P[k], P[(k + 1) % n], tip], [], [(0, 1, 2)]); me.update()
            o = bpy.data.objects.new('cone', me); bpy.context.collection.objects.link(o); me.materials.append(mat('#ffb547' if k % 2 else '#ffd78a', 'glow', power=1.25 if k % 2 else 1.7))
        rope([P[1], (P[1] + tip) / 2, tip], 0.022, mat(RED), hairy=0, lump=0)
        ball(tuple(tip), 0.07, mat(RED), hairy=0.02, lump=0)
    ball((0, -0.2, 0), (0.72, 0.5, 0.72), mat('#ffcf74', 'glow', power=1.6), **BARE)
    with group((0, -0.74, 0)): star((0, 0, 0), 0.5, mat(RED))
    front('summit', 1200, 1200, 5.0, q, 0)


# ------------------------------------------------------------------ Find the Grinch: every player is a snowman, and one of them is a costume
# The snowman's parts share one frame, so the page can stack them, dye the scarf and lift the head off.
def part(name, q): front(name, 1000, 1150, 4.45, q, 0.76)


def snowman_body(q):
    w = mat(SNOW); tw = mat('#4a2f1e'); dk = mat('#241a1c')
    ball((0, 0, -0.02), (1.18, 1.05, 1.08), w, hairy=0.03, lump=0.05, count=9000)
    for z in (0.42, 0.06, -0.3): ball((0, -1.02 + 0.1 * abs(z), z), (0.085, 0.05, 0.085), dk, hairy=0.01, lump=0.02)
    for d in (-1, 1):
        hand = (1.5 * d, -0.22, 0.86 if d > 0 else 0.62)
        rope([(0.98 * d, -0.1, 0.34), (1.26 * d, -0.18, 0.5), hand], 0.055, tw, radii=[1.1, 1, 0.8], hairy=0.008, lump=0.01)
        for k in (-0.17, 0.02, 0.2): rope([hand, (hand[0] + 0.09 * d + k * 0.3, -0.22, hand[2] + 0.1), (hand[0] + 0.14 * d + k * 0.5 * d, -0.22, hand[2] + 0.22 - abs(k) * 0.3)], 0.032, tw, hairy=0.006, lump=0)
    part('snowman-body', q)


def snowman_scarf(q):
    """Cream, because the game dyes it a different colour for everyone."""
    c = mat('#fff3dc')
    ring((0, -0.02, 0.98), 0.6, 0.19, c, rot=(R(5), 0, 0), hairy=0.026, lump=0.05, count=7000)
    with group((0.36, -0.76, 0.84), (R(-8), R(-10), 0)):
        rope([(0, 0, 0.06), (0.05, -0.08, -0.32), (0.07, -0.08, -0.74)], 0.15, c, radii=[0.8, 1.05, 1.15], hairy=0.026, lump=0.04)
        for k in range(5): rope([(-0.07 + 0.07 * k, -0.08, -0.78), (-0.08 + 0.075 * k, -0.08, -0.98)], 0.022, c, hairy=0.01, lump=0)
    ball((0.33, -0.74, 0.9), (0.2, 0.14, 0.17), c, hairy=0.024, lump=0.03)
    part('snowman-scarf', q)


def snow_head(cross):
    w = mat(SNOW); dk = mat('#241a1c')
    with group((0, 0, 1.56), (0, R(-5 if cross else 3), 0)):
        ball((0, 0, 0), (0.78, 0.72, 0.72), w, hairy=0.028, lump=0.045, count=8000)
        rope([(0, -0.68, 0.0), (0.22, -0.92, -0.02), (0.5, -1.05, -0.09)], 0.125, mat('#d9752c'), radii=[1, 0.62, 0.2], hairy=0.012, lump=0.02)
        for d in (-1, 1):
            ball((0.28 * d, -0.65, 0.17), (0.085, 0.05, 0.05 if cross else 0.1), dk, hairy=0.008, lump=0)
            ball((0.44 * d, -0.6, -0.14), (0.13, 0.05, 0.08), mat('#e7a28f'), hairy=0.014, lump=0)
            if cross: rope([(0.12 * d, -0.71, 0.25), (0.28 * d, -0.7, 0.34), (0.44 * d, -0.6, 0.4)], 0.034, dk, hairy=0.01, lump=0)
        for k in range(5):
            t = (k - 2) / 2
            ball((0.27 * t, -0.68 + 0.05 * abs(t), (-0.4 + 0.1 * (1 - t * t)) if cross else (-0.26 - 0.1 * (1 - t * t))), 0.038, dk, hairy=0.006, lump=0)
        # a wine bowler with holly in the band
        with group((0.05, 0.04, 0.56), (R(-6), R(7), 0)):
            lathe((0, 0, 0), [(0, 0.02), (0.82, 0.0), (0.85, 0.06), (0.56, 0.1), (0.54, 0.5), (0.4, 0.64), (0, 0.68)], mat('#7a1219'), hairy=0.018, lump=0.03)
            ring((0, 0, 0.16), 0.55, 0.06, mat(GOLD), hairy=0.012, lump=0)
            for d in (-1, 1):
                with group((-0.3 + 0.12 * d, -0.55, 0.22), (0, R(35 * d), 0)): ball((0, 0, 0), (0.17, 0.05, 0.075), mat(FIR), hairy=0.012, lump=0)
            ball((-0.3, -0.62, 0.19), 0.065, mat(RED), hairy=0.01, lump=0)


def grinch_head():
    """Round the origin, radius about 0.78, facing -y. Our own rascal: round, woolly, with ears, one fang and far too much eyebrow."""
    g = mat('#6f9a38'); deep = mat('#4c7426'); pale = mat('#a3bf66'); dk = mat(DARK, 'smooth', rough=0.2)
    ball((0, 0, 0), (0.8, 0.68, 0.7), g, hairy=0.055, lump=0.05, count=15000)
    ball((0, -0.42, -0.2), (0.56, 0.42, 0.36), pale, hairy=0.028, lump=0.03, count=7000)
    ball((0, -0.84, 0.02), (0.12, 0.09, 0.085), mat('#5b2430'), hairy=0.01, lump=0)
    rope([(-0.5, -0.64, -0.06), (-0.32, -0.81, -0.23), (0, -0.87, -0.3), (0.32, -0.81, -0.21), (0.53, -0.62, 0.02)], 0.034, mat('#2a1208'), hairy=0, lump=0)
    with group((0.2, -0.88, -0.3), (0, R(8), 0)): rope([(0, 0, 0.02), (0, -0.01, -0.06), (0, 0, -0.13)], 0.05, mat(SNOW, 'smooth', rough=0.4), radii=[1, 0.8, 0.1], **BARE)
    for d in (-1, 1):
        ball((0.27 * d, -0.68, 0.19), (0.185, 0.1, 0.165), mat('#f0cf4e', 'smooth', rough=0.3), **BARE)
        ball((0.27 * d + 0.05, -0.775, 0.16), (0.06, 0.03, 0.08), dk, **BARE)
        ball((0.27 * d + 0.03, -0.81, 0.19), 0.016, mat('#ffffff', 'glow', power=1.5), **BARE)
        rope([(0.05 * d, -0.8, 0.3), (0.28 * d, -0.78, 0.42), (0.6 * d, -0.6, 0.6)], 0.085, deep, radii=[0.8, 1.1, 0.5], hairy=0.035, lump=0.03)
        rope([(0.64 * d, 0, 0.2), (0.98 * d, -0.04, 0.36), (1.26 * d, -0.04, 0.62)], 0.19, g, radii=[1.1, 0.8, 0.12], hairy=0.05, lump=0.02)
        rope([(0.78 * d, -0.14, 0.24), (0.98 * d, -0.17, 0.36), (1.12 * d, -0.14, 0.5)], 0.08, mat('#c98c7c'), radii=[1, 0.8, 0.2], hairy=0.015, lump=0)
        wool((0.62 * d, -0.22, -0.26), (0.2, 0.2, 0.24), g, curl=0.05)


def grinch_mask(q):
    """His head where the snowman's was."""
    with group((0, 0, 1.58), (0, R(-4), 0)):
        grinch_head()
        for x, h, l in ((-0.12, 0.42, -0.2), (0.02, 0.56, 0.06), (0.14, 0.4, 0.28)): rope([(x, 0, 0.6), (x + l * 0.4, -0.02, 0.6 + h * 0.6), (x + l, -0.02, 0.6 + h)], 0.085, mat('#6f9a38'), radii=[1.2, 0.8, 0.1], hairy=0.05, lump=0)
    part('grinch-mask', q)


def grinch(q):
    """The whole rascal, creeping off with a sack of other people's presents."""
    g = mat('#6f9a38'); sack = mat('#a5733f')
    studio((0, 0, 1.6), 0.95); floor_shadow()
    for x, y, lift in ((0.55, -0.25, 0.2), (-0.35, 0.15, 0)):
        rope([(x * 0.55, y, 1.0), (x * 0.9, y - 0.05, 0.6 + lift * 0.5), (x, y, 0.22 + lift)], 0.19, g, radii=[1.15, 1, 0.8], hairy=0.06, lump=0.02)
        ball((x + 0.13, y - 0.16, 0.14 + lift), (0.34, 0.27, 0.15), g, rot=(0, R(-12 if lift else 0), 0), hairy=0.05, lump=0.02)
    ball((0, 0, 1.42), (0.72, 0.62, 0.78), g, rot=(0, R(8), 0), hairy=0.08, lump=0.05, count=16000)
    ball((0.06, -0.3, 1.32), (0.54, 0.46, 0.6), mat('#a3bf66'), hairy=0.03, lump=0.03, count=7000)
    with group((0.2, -0.16, 2.6), (0, R(6), R(14))):
        grinch_head()
        with group((0.0, 0.06, 0.46), (R(-8), R(-8), 0)): santa_hat(0, 0.6, 1)
    # a finger to his lips, and the sack over the other shoulder
    rope([(0.6, -0.1, 1.85), (1.05, -0.45, 1.65), (0.78, -0.98, 2.02)], 0.15, g, radii=[1.1, 1, 0.8], hairy=0.06, lump=0.02)
    ball((0.72, -1.04, 2.1), (0.17, 0.14, 0.15), g, hairy=0.04, lump=0)
    rope([(0.68, -1.08, 2.14), (0.6, -1.12, 2.3), (0.55, -1.12, 2.42)], 0.06, g, hairy=0.03, lump=0)
    rope([(-0.5, -0.15, 1.9), (-0.95, -0.45, 2.0), (-0.98, -0.25, 2.45)], 0.15, g, radii=[1.1, 1, 0.85], hairy=0.06, lump=0.02)
    ball((-0.98, -0.22, 2.5), 0.17, g, hairy=0.04, lump=0)
    ball((-1.35, 0.45, 1.72), (0.95, 0.75, 1.02), sack, hairy=0.02, lump=0.07, count=8000)
    rope([(-1.2, 0.15, 2.45), (-1.0, -0.15, 2.58), (-0.9, -0.28, 2.86)], 0.2, sack, radii=[1.3, 0.8, 1.5], hairy=0.02, lump=0.04)
    ring((-0.99, -0.2, 2.62), 0.17, 0.04, mat(GOLD), rot=(R(25), R(10), 0), hairy=0.01, lump=0)
    with group((-1.6, -0.35, 1.55), (R(20), R(-14), R(12)), 0.5): gift(0.9, CREAM, RED)
    camera((0, -17, 2.2), (-0.22, 0, 1.72), 118)
    render('grinch', 1000, 1100, 128 if q else 32, scale=100 if q else 45)


def secret_box(q):
    """The box everyone peeps into. Its lid is a picture of its own, so it can be lifted."""
    block((0, 0, 0.6), (2.0, 2.0, 1.3), mat(CREAM), hairy=0.014, lump=0.012)
    block((0, 0, 0.6), (0.34, 2.06, 1.31), mat(RED), round_=0.02, hairy=0.016, lump=0)
    for x, z in ((-0.68, 0.95), (0.62, 0.3), (-0.6, 0.25), (0.7, 0.92)): star((x, -1.02, z), 0.15, mat(GOLD))
    front('secret-box', 900, 900, 3.0, q, 1.05)


def secret_lid(q):
    block((0, 0, 1.38), (2.2, 2.2, 0.36), mat(CREAM), hairy=0.014, lump=0.012)
    block((0, 0, 1.38), (0.36, 2.26, 0.37), mat(RED), round_=0.02, hairy=0.016, lump=0)
    for d in (-1, 1):
        rope([(0, -0.5, 1.64), (0.46 * d, -0.55, 2.16), (0.78 * d, -0.55, 1.9), (0.42 * d, -0.55, 1.66), (0, -0.5, 1.66)], 0.11, mat(RED), hairy=0.02, lump=0)
        rope([(0, -0.6, 1.64), (0.3 * d, -0.95, 1.6), (0.5 * d, -1.16, 1.4)], 0.085, mat(RED), hairy=0.018, lump=0)
    ball((0, -0.62, 1.7), (0.17, 0.14, 0.15), mat(RED), hairy=0.018, lump=0)
    front('secret-lid', 900, 900, 3.0, q, 1.05)


# ------------------------------------------------------------------ Christmas Friend: presents by post, and a stocking for everyone
def parcel_box(w, d, h, paper='#b98a52', twine=CREAM):
    """Standing on the floor at the origin."""
    block((0, 0, h / 2), (w, d, h), mat(paper), round_=0.05, hairy=0.02, lump=0.02)
    t = mat(twine)
    x = -w * 0.16
    rope([(x, -d / 2 - 0.03, 0.02), (x, -d / 2 - 0.035, h / 2), (x, -d / 2 - 0.02, h + 0.02), (x, 0, h + 0.035), (x, d / 2, h + 0.02)], 0.028, t, hairy=0.006, lump=0)
    rope([(-w / 2 - 0.02, -d / 2 - 0.03, h * 0.52), (0, -d / 2 - 0.045, h * 0.52), (w / 2 + 0.02, -d / 2 - 0.03, h * 0.52)], 0.028, t, hairy=0.006, lump=0)
    for k in (-1, 1): rope([(-w * 0.16, -d / 2 - 0.06, h * 0.52), (-w * 0.16 + 0.16 * k, -d / 2 - 0.1, h * 0.52 + 0.13), (-w * 0.16 + 0.24 * k, -d / 2 - 0.1, h * 0.52 - 0.02), (-w * 0.16, -d / 2 - 0.07, h * 0.52)], 0.024, t, hairy=0.006, lump=0)


def stamp(x, y, z, colour=RED, s=0.3):
    block((x, y, z), (s, 0.03, s * 1.2), mat(SNOW), round_=0.01, hairy=0.006, lump=0)
    block((x, y - 0.02, z), (s * 0.74, 0.03, s * 0.92), mat(colour), round_=0.01, hairy=0.006, lump=0)
    star((x, y - 0.05, z), s * 0.27, mat(GOLD))


def letterbox(q):
    """A red pillar box in the snow with too many parcels for its slot."""
    red = mat('#b3161d'); dk = mat('#241a1c')
    studio((0, 0, 1.7), 1.0); floor_shadow()
    with group((-0.35, 0.1, 0), (0, R(-2), R(7))):
        lathe((0, 0, 0), [(0, 0), (0.98, 0), (1.0, 0.08), (0.98, 0.42), (0.9, 0.5), (0, 0.5)], dk, hairy=0.018, lump=0.02)
        lathe((0, 0, 0.46), [(0, 0), (0.86, 0), (0.84, 0.2), (0.83, 2.35), (0.86, 2.4), (0, 2.4)], red, hairy=0.026, lump=0.03)
        ring((0, 0, 1.0), 0.85, 0.05, red, hairy=0.02, lump=0); ring((0, 0, 2.78), 0.88, 0.06, red, hairy=0.02, lump=0)
        lathe((0, 0, 2.82), [(0, 0), (1.04, 0), (1.08, 0.1), (1.0, 0.24), (0.72, 0.44), (0.35, 0.55), (0, 0.58)], red, hairy=0.026, lump=0.03)
        # snow on the cap, sliding over one side
        ball((0.02, 0, 3.22), (0.92, 0.86, 0.3), mat(SNOW), hairy=0.03, lump=0.09, count=8000)
        ball((0.56, -0.5, 3.08), (0.36, 0.28, 0.2), mat(SNOW), hairy=0.028, lump=0.06); ball((-0.45, -0.62, 3.06), (0.26, 0.2, 0.15), mat(SNOW), hairy=0.028, lump=0.06)
        # the slot, with an envelope that did not quite make it
        block((0, -0.84, 2.36), (0.98, 0.14, 0.3), red, round_=0.05, hairy=0.018, lump=0)
        block((0, -0.92, 2.36), (0.78, 0.05, 0.13), dk, round_=0.02, hairy=0.004, lump=0)
        with group((0.08, -1.04, 2.28), (R(-28), R(7), 0)):
            block((0, 0, 0), (0.6, 0.04, 0.4), mat(CREAM), round_=0.015, hairy=0.008, lump=0)
            for d in (-1, 1): rope([(0.28 * d, -0.03, 0.17), (0.13 * d, -0.035, 0.06), (0, -0.035, -0.03)], 0.012, mat('#a5733f'), hairy=0, lump=0)
            ball((0, -0.05, -0.03), (0.07, 0.03, 0.07), mat(RED), hairy=0.008, lump=0)
        # the plate and its star, and a wreath round them
        block((0, -0.84, 1.55), (0.66, 0.1, 0.74), mat(CREAM), round_=0.04, hairy=0.014, lump=0)
        star((0, -0.94, 1.55), 0.24, mat(GOLD))
    with group((1.15, -0.5, 0), (0, 0, R(-13))): parcel_box(1.35, 0.95, 0.8); stamp(0.42, -0.52, 0.56)
    with group((1.1, -0.42, 0.82), (0, 0, R(9))): parcel_box(0.95, 0.75, 0.58, '#efe0c6', RED); stamp(0.27, -0.42, 0.38, FIR, 0.24)
    with group((1.14, -0.4, 1.42), (0, R(-4), R(-16))): parcel_box(0.56, 0.5, 0.4, '#7a1219', GOLD)
    with group((-1.5, -0.75, 0), (0, 0, R(19))): parcel_box(0.8, 0.66, 0.56, '#3f6b3a', CREAM)
    for x, y, r in ((-0.9, -1.0, 0.34), (0.2, -1.15, 0.28), (2.0, -0.9, 0.32), (-2.1, -0.5, 0.26)): ball((x, y, 0.02), (r * 1.7, r, r * 0.42), mat(SNOW), hairy=0.028, lump=0.07)
    camera((0, -17, 2.5), (0.0, 0, 1.6), 114)
    render('letterbox', 1100, 1100, 128 if q else 32, scale=100 if q else 45)


# The sock and its trim share one frame: the page dyes the sock for each person and lays the trim on top.
SOCK = [(-0.34, 0, 1.15), (-0.34, 0, 0.6), (-0.34, 0, 0.0), (-0.3, 0, -0.55), (-0.02, 0, -1.0), (0.42, 0, -1.14), (0.86, 0, -1.16)]
def sock_part(name, q): front(name, 900, 1200, 4.5, q, 0.12)


def stocking(q):
    rope(SOCK, 0.6, mat('#fff3dc'), radii=[1.0, 0.97, 0.94, 0.98, 1.0, 0.92, 0.84], hairy=0.034, lump=0.04, count=14000)
    ball((0.9, 0, -1.16), (0.52, 0.5, 0.5), mat('#fff3dc'), hairy=0.034, lump=0.03)
    sock_part('stocking', q)


def stocking_trim(q):
    c = mat(CREAM)
    rope([(-0.34, 0.1, 1.75), (-0.5, 0.1, 2.1), (-0.34, 0.1, 2.27), (-0.18, 0.1, 2.1), (-0.34, 0.1, 1.75)], 0.045, c, hairy=0.014, lump=0)
    lathe((-0.34, 0, 0.98), [(0.0, 0.0), (0.62, 0.0), (0.74, 0.08), (0.77, 0.4), (0.74, 0.74), (0.62, 0.82), (0, 0.8)], c, hairy=0.05, lump=0.05, count=12000)
    ball((0.98, -0.12, -1.15), (0.5, 0.5, 0.515), c, hairy=0.03, lump=0.03)
    ball((-0.58, -0.22, -0.93), (0.4, 0.46, 0.4), c, hairy=0.03, lump=0.03)
    sock_part('stocking-trim', q)


def parcel(q):
    with group((0, 0, -0.75), (R(8), 0, R(-18))): parcel_box(2.0, 1.4, 1.3); stamp(0.66, -0.75, 0.95, RED, 0.42)
    front('parcel', 900, 900, 3.1, q, 0)


def note_cake(q):
    """Plum Cake Club's own cake, with a letter tucked into the icing."""
    with group((0, 0, -0.95), (R(13), 0, 0)):
        plum_cake(1.25)
        with group((0.3, 0.42, 1.95), (R(-6), R(13), R(-5))):
            block((0, 0, 0), (1.35, 0.06, 0.92), mat(CREAM), round_=0.02, hairy=0.01, lump=0)
            for d in (-1, 1): rope([(0.64 * d, -0.045, 0.42), (0.3 * d, -0.05, 0.14), (0, -0.05, -0.06)], 0.018, mat('#a5733f'), hairy=0, lump=0)
            ball((0, -0.08, -0.04), (0.14, 0.05, 0.14), mat(RED), hairy=0.01, lump=0)
    front('note-cake', 1000, 900, 4.1, q, 0.1)


args = sys.argv[sys.argv.index('--') + 1:]
quality = 'draft' not in args
feltlib.FUZZ = 1.0 if quality else 0.5
SCENES = {
    'appachan': appachan, 'sleigh': sleigh, 'bedroom': bedroom, 'bedroom-awake': lambda q: bedroom(q, 'wide', 'bedroom-awake'),
    'cousin-a': lambda q: cousin(q, 'a'), 'cousin-b': lambda q: cousin(q, 'b'),
    'chimney': chimney, 'baubles': baubles, 'scroll': scroll, 'clock': clock, 'lantern': lantern, 'moon': moon, 'garland': garland, 'digits': digits, 'rocket': rocket, 'bottle': bottle,
    'tin': tin, 'lid': lid, 'seal': seal, 'slip': slip,
    'climber': climber, 'treetop': treetop, 'house-a': house_a, 'house-b': house_b, 'church': church, 'cloud': cloud, 'parachute': parachute, 'gingerbread': gingerbread, 'planet': planet, 'summit': summit, 'coal': coal, 'cane': cane, 'bell': bell, 'tinsel': tinsel,
    'snowman-body': snowman_body, 'snowman-scarf': snowman_scarf, 'grinch-mask': grinch_mask, 'grinch': grinch, 'secret-box': secret_box, 'secret-lid': secret_lid,
    'note-cake': note_cake, 'letterbox': letterbox, 'stocking': stocking, 'stocking-trim': stocking_trim, 'parcel': parcel,
    'snowman-head': lambda q: (snow_head(False), part('snowman-head', q)), 'snowman-cross': lambda q: (snow_head(True), part('snowman-cross', q)),
}
for name in [a for a in args if a != 'draft']:
    reset()
    SCENES[name](quality)
