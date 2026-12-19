# Furniture and small props, one object per kind and size, centred on their footprint with the base at z = 0.
# Front faces -y (south in the game). Run inside Blender; exports public/models/props.glb.
import json, math, random
exec(open(r"D:\AWS\unamed_aws_winter_hack_website\web\tools\blendlib.py").read())
L = json.load(open(ROOT + r"\assets\layout.json"))
rnd = random.Random(5)
WOOD, DARK, BRASS, WHITE, STEEL = '#7a4a28', '#43281a', '#c89a3c', '#efe9db', '#aab4be'
BULBS = ['#ff5a5a', '#ffd24a', '#5ab4ff', '#6dff8a']
made = []


def new(name):
    return Builder(name)


def finish(b):
    made.append(b.build())


# ---------- reusable parts ----------
def table_top(b, w, h, top=0.72, color=WOOD):
    b.box((0, 0, top - 0.04), (w - 0.08, h - 0.08, 0.08), color)
    b.box((0, 0, top - 0.12), (w - 0.3, h - 0.3, 0.1), DARK)
    for sx in (-1, 1):
        for sy in (-1, 1):
            b.box((sx * (w / 2 - 0.15), sy * (h / 2 - 0.15), (top - 0.08) / 2), (0.09, 0.09, top - 0.08), DARK)
            b.ball((sx * (w / 2 - 0.15), sy * (h / 2 - 0.15), top - 0.3), 0.07, DARK)  # turned knob


def plate(b, x, y, z, r=0.13, color=WHITE):
    b.cyl((x, y, z), r, 0.02, color, segs=10)


def mug(b, x, y, z):
    b.cyl((x, y, z + 0.06), 0.045, 0.12, STEEL, segs=8)


def bulb_string(b, a, c, n, sag=0.12, size=0.03, z0=0):
    for i in range(n + 1):
        t = i / n
        b.ball((a[0] + (c[0] - a[0]) * t, a[1] + (c[1] - a[1]) * t, a[2] + (c[2] - a[2]) * t - sag * math.sin(t * math.pi)), size, BULBS[i % 4], 'Glow', sub=1)


def cot(w, h):
    b = new(f'cot_{w}x{h}')
    for sx in (-1, 1):
        for sy in (-1, 1):
            b.cyl((sx * 0.9, sy * 0.38, 0.22), 0.045, 0.44, DARK, segs=6)
            b.ball((sx * 0.9, sy * 0.38, 0.46), 0.06, DARK)
    b.box((0, 0, 0.4), (1.96, 0.92, 0.07), WOOD)
    b.box((0, 0, 0.47), (1.88, 0.84, 0.1), '#e8e2d2', 'Cloth')   # mattress
    b.box((-0.96, 0, 0.7), (0.08, 0.92, 0.5), DARK)                 # carved headboard
    for k in range(5):
        b.ball((-0.96, -0.36 + k * 0.18, 0.98), 0.06, BRASS)
    b.box((-0.97, 0, 0.72), (0.05, 0.7, 0.28), '#5a2f1c')
    b.box((0.96, 0, 0.5), (0.07, 0.92, 0.3), WOOD)
    b.box((-0.7, 0, 0.58), (0.38, 0.6, 0.12), '#ffffff', 'Cloth')  # pillow
    b.box((0.35, 0, 0.55), (0.95, 0.88, 0.05), '#9a2b3a', 'Cloth')   # blanket with a border
    b.box((0.35, 0, 0.58), (0.97, 0.12, 0.02), '#e8b04b', 'Cloth')
    b.box((0.35, 0.3, 0.58), (0.97, 0.05, 0.02), '#e8b04b', 'Cloth')
    b.box((0.35, -0.3, 0.58), (0.97, 0.05, 0.02), '#e8b04b', 'Cloth')
    finish(b)


def sofa(w, h):
    b = new(f'sofa_{w}x{h}')
    b.box((0, 0, 0.2), (w - 0.1, 0.85, 0.28), WOOD)
    b.box((0, 0.3, 0.6), (w - 0.1, 0.22, 0.6), '#3f5d3a', 'Cloth')
    for k in range(3):
        x = -w / 2 + 0.55 + k * (w - 1.1) / 2
        b.box((x, -0.05, 0.42), ((w - 0.5) / 3, 0.62, 0.16), '#4f7a46', 'Cloth')
        b.box((x, 0.2, 0.62), ((w - 0.5) / 3 - 0.05, 0.14, 0.42), '#4f7a46', 'Cloth')
    for s in (-1, 1):
        b.box((s * (w / 2 - 0.1), 0, 0.42), (0.17, 0.88, 0.5), WOOD)
        b.ball((s * (w / 2 - 0.1), -0.4, 0.7), 0.06, DARK)
        b.cyl((s * (w / 2 - 0.2), -0.05, 0.12), 0.05, 0.1, DARK, segs=6)
    b.box((w / 2 - 0.4, -0.05, 0.66), (0.4, 0.14, 0.34), '#b8262f', 'Cloth', rz=0.3)   # a Christmas cushion
    finish(b)


def dining(w, h):
    b = new(f'table_{w}x{h}')
    table_top(b, w, h, 0.74)
    if w >= 3:  # banana leaf mats, plates, a kindi and a jug
        b.box((0, 0, 0.775), (w - 0.8, h - 0.7, 0.01), '#a8262f', 'Cloth')
        for k in range(4):
            plate(b, -w / 2 + 0.6 + k * (w - 1.2) / 3, 0.28 if k % 2 else -0.28, 0.79)
        b.cyl((0, 0, 0.9), 0.07, 0.3, STEEL, segs=8, r2=0.05)
        b.cyl((0.1, 0.0, 0.88), 0.02, 0.16, STEEL, segs=6, rx=0.9)
        for x in (-0.5, 0.5):
            b.cyl((x, 0, 0.84), 0.05, 0.14, BRASS, segs=6, r2=0.03)
            b.ball((x, 0, 0.94), 0.025, '#ffcf6b', 'Glow', sub=1)
    elif w == 2 and h == 2:  # the hall table: lamp and a vase
        b.box((0, 0, 0.775), (1.2, 1.2, 0.01), '#a8262f', 'Cloth')
        b.cyl((0, 0, 0.88), 0.07, 0.2, BRASS, segs=8, r2=0.04)
        b.cyl((0, 0, 1.02), 0.12, 0.14, '#f1d9a0', segs=8, r2=0.1)
        b.cyl((0.35, 0.3, 0.86), 0.06, 0.18, '#2a5aa8', segs=8, r2=0.04)
        for k in range(5):
            b.ball((0.35 + math.cos(k) * 0.04, 0.3 + math.sin(k) * 0.04, 0.98 + k * 0.02), 0.04, ['#ff5a5a', '#ffd24a'][k % 2], sub=1)
    else:
        b.cyl((0, 0, 0.82), 0.07, 0.14, BRASS, segs=8, r2=0.04)
        b.ball((0, 0, 0.92), 0.04, '#ffcf6b', 'Glow', sub=1)
        if w >= 2:
            plate(b, 0.5 if w == 3 else 0.35, 0, 0.775)
    finish(b)


def cupboard(w, h):
    b = new(f'cupboard_{w}x{h}')
    b.box((0, 0, 0.75), (w - 0.06, h - 0.08, 1.5), DARK)
    cells = max(w, h)
    for i in range(cells):
        off = -w / 2 + 0.5 + i if w >= h else 0
        offy = -h / 2 + 0.5 + i if h > w else 0
        fx, fy = (off, -(h / 2) + 0.02) if w >= h else (-(w / 2) + 0.02 + 0.0, offy)
        if w >= h:
            b.box((fx, fy, 0.75), (0.86, 0.04, 1.3), '#6a3f22')
            b.box((fx, fy - 0.03, 0.75), (0.6, 0.02, 1.0), '#7a4a28')
            b.ball((fx + 0.32, fy - 0.04, 0.8), 0.04, BRASS)
        else:
            b.box((fx - 0.0, fy, 0.75), (0.04, 0.86, 1.3), '#6a3f22', rz=0)
    b.box((0, 0, 1.52), (w - 0.0, h - 0.0, 0.05), WOOD)
    finish(b)


def almirah(w, h):
    b = new(f'almirah_{w}x{h}')
    b.box((0, 0, 1.0), (w - 0.1, h - 0.1, 2.0), '#7f8f9c', jitter=0.02)
    b.box((0, 0, 2.02), (w - 0.06, h - 0.06, 0.05), '#5c6a76')
    long_ = h > w
    for s in (-0.25, 0.25):
        if long_:
            b.box((w / 2 - 0.04 + 0.0, s * h * 0.9, 1.0), (0.03, h * 0.42, 1.7), '#6b7a87')
        else:
            b.box((s * w * 0.9, -h / 2 + 0.02, 1.0), (w * 0.42, 0.03, 1.7), '#6b7a87')
    finish(b)


def rice(w, h):
    b = new(f'rice_{w}x{h}')
    b.cyl((0, 0, 0.35), 0.4, 0.7, STEEL, segs=12, r2=0.37)
    b.cyl((0, 0, 0.72), 0.41, 0.05, '#7a8590', segs=12)
    b.ball((0, 0, 0.77), 0.05, DARK)
    finish(b)


def stove(w, h):
    b = new(f'stove_{w}x{h}')
    b.box((0, 0, 0.3), (w - 0.1, 0.85, 0.6), '#7a2b20')
    b.box((0, 0, 0.62), (w - 0.06, 0.9, 0.05), '#4a2018')
    b.cyl((-0.45, 0, 0.7), 0.24, 0.16, '#8a5a3a', segs=10, r2=0.18)  # clay stove
    b.cyl((-0.45, 0, 0.84), 0.22, 0.14, '#2a2420', segs=10, r2=0.2)  # a pot
    b.ball((-0.45, -0.3, 0.3), 0.09, '#ff7a2b', 'Glow', sub=1)
    for k, x in enumerate((0.1, 0.55)):
        b.cyl((x, 0, 0.74), 0.17, 0.2, STEEL if k else '#c89a3c', segs=10, r2=0.15)
        b.cyl((x, 0, 0.86), 0.17, 0.03, '#8d9aa6', segs=10)
    b.beam((0.8, 0.35, 0.9), (0.5, 0.35, 1.3), (0.03, 0.03), DARK)
    finish(b)


def fridge(w, h):
    b = new(f'fridge_{w}x{h}')
    b.box((0, 0, 0.9), (0.78, 0.72, 1.8), WHITE)
    b.box((0, -0.37, 1.35), (0.72, 0.02, 0.02), '#9a9a9a')
    b.box((0.3, -0.38, 1.2), (0.03, 0.03, 0.5), STEEL)
    b.box((0.3, -0.38, 0.6), (0.03, 0.03, 0.4), STEEL)
    b.box((0, -0.37, 1.55), (0.3, 0.02, 0.18), '#b8262f')  # a Christmas magnet
    finish(b)


def counter(w, h):
    b = new(f'counter_{w}x{h}')
    b.box((0, 0, 0.45), (w - 0.1, h - 0.1, 0.9), WOOD)
    b.box((0, 0, 0.92), (w - 0.02, h - 0.02, 0.05), '#ffffff', 'tile', jitter=0.0)
    for k in range(min(5, int(max(w, h) * 2))):
        o = -0.4 + k * 0.4
        b.cyl((o if w >= h else 0, 0 if w >= h else o, 1.02), 0.1, 0.16, ['#8d9aa6', BRASS, '#a85a30'][k % 3], segs=8)
    finish(b)


def bench(w, h):
    b = new(f'bench_{w}x{h}')
    b.box((0, 0, 0.45), (w - 0.1, 0.5, 0.07), WOOD)
    for s in (-1, 1):
        b.box((s * (w / 2 - 0.2), 0, 0.22), (0.08, 0.45, 0.45), DARK)
    b.box((0, 0.22, 0.75), (w - 0.1, 0.05, 0.4), WOOD)
    finish(b)


def trunk(w, h):
    b = new(f'trunk_{w}x{h}')
    b.box((0, 0, 0.27), (w - 0.1, h - 0.15, 0.5), DARK)
    b.box((0, 0, 0.55), (w - 0.14, h - 0.19, 0.08), '#5a2f1c')
    for k in range(int(w) + 1):
        b.box((-w / 2 + 0.2 + k * (w - 0.4) / max(1, w), 0, 0.3), (0.05, h - 0.12, 0.6), BRASS)
    b.ball((0, -(h - 0.15) / 2, 0.42), 0.05, BRASS)
    finish(b)


def indoor_tree(w, h):
    b = new(f'tree_{w}x{h}')
    b.cyl((0, 0, 0.18), 0.28, 0.36, '#8a3a1c', segs=10, r2=0.24)
    for r, z, hh in [(0.62, 0.65, 0.7), (0.5, 1.15, 0.65), (0.38, 1.6, 0.6), (0.26, 1.95, 0.5)]:
        b.cyl((0, 0, z), r, hh, '#1f6b3a', segs=9, r2=0.03, jitter=0.1)
    for i in range(36):
        t = i / 36
        a = t * math.tau * 4
        r = 0.55 * (1 - t) + 0.05
        b.ball((math.cos(a) * r, math.sin(a) * r, 0.55 + t * 1.6), 0.035, BULBS[i % 4], 'Glow', sub=1)
    for i in range(14):
        t = rnd.random()
        a = rnd.random() * math.tau
        r = 0.5 * (1 - t) + 0.05
        b.ball((math.cos(a) * r, math.sin(a) * r, 0.6 + t * 1.4), 0.06, rnd.choice(['#e03a3a', '#ffd24a', '#ffffff']), sub=1)
    Y = '#ffd45c'
    for d in [(1, 0, 0), (-1, 0, 0), (0, 1, 0), (0, -1, 0), (0, 0, 1)]:
        dv = Vector(d)
        rot = dv.to_track_quat('Z', 'Y').to_matrix().to_4x4()
        res = bmesh.ops.create_cone(b.bm, cap_ends=True, cap_tris=False, segments=4, radius1=0.04, radius2=0.0, depth=0.2,
                                    matrix=Matrix.Translation(Vector((0, 0, 2.28)) + dv * 0.1) @ rot)
        b._paint(res['verts'], Y, 'Glow', 0)
    finish(b)


def pooja(w, h):
    """The prayer corner: a small altar with a nilavilakku, a cross and a picture of Mother Mary."""
    b = new(f'pooja_{w}x{h}')
    b.box((0, 0.15, 0.4), (0.9, 0.6, 0.8), '#5a2f1c')
    b.box((0, 0.15, 0.82), (0.96, 0.66, 0.05), '#f4f0e0', 'Cloth')
    b.box((0, 0.4, 1.35), (0.5, 0.04, 0.7), BRASS)
    b.box((0, 0.375, 1.35), (0.42, 0.02, 0.6), '#2a5aa8')
    b.ball((0, 0.36, 1.4), 0.1, '#e8d0b0', sub=1)
    b.box((0, 0.2, 1.0), (0.04, 0.04, 0.3), BRASS)
    b.box((0, 0.2, 1.08), (0.18, 0.04, 0.04), BRASS)
    b.cyl((-0.2, 0.0, 0.9), 0.14, 0.05, BRASS, segs=10, r2=0.08)
    b.cyl((-0.2, 0.0, 1.1), 0.025, 0.4, BRASS, segs=6)
    for k in range(3):
        b.cyl((-0.2, 0.0, 0.95 + k * 0.14), 0.12 - k * 0.025, 0.03, BRASS, segs=10)
    for k in range(5):
        a = k / 5 * math.tau
        b.ball((-0.2 + math.cos(a) * 0.09, math.sin(a) * 0.09, 1.34), 0.03, '#ffd36a', 'Glow', sub=1)
    for x in (0.25, 0.35):
        b.cyl((x, -0.05, 0.9), 0.03, 0.14, '#f4f0e0', segs=6)
        b.ball((x, -0.05, 0.99), 0.02, '#ffd36a', 'Glow', sub=1)
    for k in range(10):  # garland of marigolds
        b.ball((-0.38 + k * 0.085, 0.4, 1.68 - math.sin(k / 9 * math.pi) * -0.06), 0.045, '#ff9a1c', sub=1)
    finish(b)


def swing(w, h):
    """The oonjal: a carved wooden swing on brass chains."""
    b = new(f'swing_{w}x{h}')
    b.box((0, 0, 0.5), (w - 0.3, 0.62, 0.07), WOOD)
    b.box((0, 0.3, 0.85), (w - 0.3, 0.06, 0.65), '#5a2f1c')
    for k in range(7):
        b.ball((-w / 2 + 0.4 + k * (w - 0.8) / 6, 0.3, 1.2), 0.05, BRASS)
    for s in (-1, 1):
        b.box((s * (w / 2 - 0.15), 0, 0.62), (0.07, 0.62, 0.3), DARK)
        for k in range(20):  # chains up to the beam
            b.cyl((s * (w / 2 - 0.15), 0.2, 0.7 + k * 0.1), 0.012, 0.09, BRASS, segs=4)
    b.box((0, 0.0, 0.58), (w - 0.5, 0.5, 0.1), '#9a2b3a', 'Cloth')
    b.box((0, 0.2, 1.0), (w - 0.5, 0.1, 0.35), '#9a2b3a', 'Cloth')
    finish(b)


def crib(w, h):
    """A small straw Christmas crib for the hall."""
    b = new(f'crib_{w}x{h}')
    b.box((0, 0, 0.05), (1.7, 0.9, 0.1), '#5a3a22')
    for sx in (-1, 1):
        for sy in (-1, 1):
            b.cyl((sx * 0.7, sy * 0.35, 0.55), 0.03, 1.0, '#b08a4a', segs=5)
    for k in range(5):
        s = 1 - k * 0.17
        b.box((0, 0, 1.1 + k * 0.1), (1.8 * s, 1.0 * s, 0.08), '#d8b45a', jitter=0.1)
    b.box((0, 0.4, 0.5), (1.5, 0.05, 0.8), '#b8923a')
    b.box((0, -0.1, 0.2), (0.45, 0.28, 0.15), WOOD)
    b.cyl((0, -0.1, 0.32), 0.05, 0.22, '#f4f0e0', segs=6, ry=math.pi / 2)
    b.cyl((-0.45, -0.05, 0.3), 0.1, 0.4, '#2a5aa8', segs=8, r2=0.06)
    b.ball((-0.45, -0.05, 0.55), 0.06, '#d09a70', sub=1)
    b.cyl((0.45, -0.1, 0.4), 0.1, 0.55, '#7a4a28', segs=8, r2=0.06)
    b.ball((0.45, -0.1, 0.72), 0.06, '#d09a70', sub=1)
    b.ball((0.65, 0.1, 0.18), 0.12, '#f4f0e0', sub=1, s=(1.3, 1, 1))
    for d in [(1, 0, 0), (-1, 0, 0), (0, 0, 1), (0, 1, 0), (0, -1, 0)]:
        dv = Vector(d)
        res = bmesh.ops.create_cone(b.bm, cap_ends=True, cap_tris=False, segments=4, radius1=0.03, radius2=0.0, depth=0.16,
                                    matrix=Matrix.Translation(Vector((0, 0, 1.75)) + dv * 0.08) @ dv.to_track_quat('Z', 'Y').to_matrix().to_4x4())
        b._paint(res['verts'], '#ffd45c', 'Glow', 0)
    bulb_string(b, (-0.85, -0.45, 1.05), (0.85, -0.45, 1.05), 12, 0.06)
    finish(b)


def clock(w, h):
    b = new(f'clock_{w}x{h}')
    b.box((0, 0, 1.05), (0.46, 0.34, 2.1), DARK)
    b.box((0, 0, 2.12), (0.55, 0.42, 0.08), '#5a2f1c')
    b.cyl((0, -0.18, 1.72), 0.15, 0.03, '#f1e6c8', segs=14, rx=math.pi / 2)
    b.box((0, -0.2, 1.74), (0.02, 0.02, 0.12), '#222222')
    b.box((0, -0.2, 1.72), (0.1, 0.02, 0.02), '#222222')
    b.box((0, -0.18, 1.05), (0.3, 0.02, 0.9), '#2a1a10')
    b.cyl((0, -0.2, 0.9), 0.07, 0.03, BRASS, segs=10, rx=math.pi / 2)
    b.box((0, -0.2, 1.1), (0.02, 0.01, 0.4), BRASS)
    finish(b)


def armchair(w, h, name='armchair'):
    b = new(f'{name}_{w}x{h}')
    b.box((0, 0, 0.45), (0.66, 0.62, 0.07), WOOD)
    b.box((0, 0.3, 0.78), (0.66, 0.05, 0.6), WOOD, rx=-0.15)
    for s in (-1, 1):
        b.box((0, s * 0.33, 0.7), (0.9 if name == 'easychair' else 0.66, 0.06, 0.06), DARK)  # long arms
        for sx in (-1, 1):
            b.cyl((sx * 0.28, s * 0.28, 0.22), 0.035, 0.45, DARK, segs=6)
    b.box((0, 0, 0.5), (0.58, 0.5, 0.06), '#9a2b3a', 'Cloth')
    for k in range(4):
        b.box((0, 0.3, 0.58 + k * 0.1), (0.5, 0.02, 0.04), '#b08a4a')
    finish(b)


def thinna(w, h):
    """The raised seat at the end of a Kerala verandah, with a woven mat and a cushion."""
    b = new(f'thinna_{w}x{h}')
    b.box((0, 0, 0.25), (w - 0.1, h - 0.1, 0.5), '#ffffff', 'stone')
    b.box((0, 0, 0.52), (w - 0.04, h - 0.04, 0.06), '#7a2a1c')
    b.box((0, 0, 0.56), (w - 0.5, h - 0.5, 0.02), '#b69a52', 'Cloth')
    b.box((0, -h / 2 + 0.02, 0.28), (w - 0.5, 0.04, 0.2), '#5a2f1c')
    b.box((-w / 2 + 0.45, 0.2, 0.7), (0.5, 0.4, 0.22), '#3f7fa8', 'Cloth', rz=0.2)
    finish(b)


def uruli(w, h):
    b = new(f'uruli_{w}x{h}')
    b.cyl((0, 0, 0.05), 0.3, 0.1, BRASS, segs=14, r2=0.35)
    b.cyl((0, 0, 0.2), 0.42, 0.2, BRASS, segs=14, r2=0.5)
    b.cyl((0, 0, 0.3), 0.46, 0.04, '#1a3a2a', segs=14)
    for k in range(12):
        a = k * 1.9
        r = 0.05 + (k % 4) * 0.08
        b.ball((math.cos(a) * r, math.sin(a) * r, 0.32), 0.06, ['#ff9a1c', '#ffd24a', '#e03a5a', '#ffffff'][k % 4], sub=1, s=(1, 1, 0.5))
    b.cyl((0, 0, 0.36), 0.03, 0.06, '#f4f0e0', segs=6)
    b.ball((0, 0, 0.41), 0.025, '#ffd36a', 'Glow', sub=1)
    finish(b)


# ---------- single items the game moves around ----------
def small():
    b = new('tin')  # the cake tin: gold with a red lid
    b.cyl((0, 0, 0.1), 0.17, 0.2, '#d4ab2c', segs=12)
    b.cyl((0, 0, 0.215), 0.18, 0.05, '#a8262f', segs=12)
    b.cyl((0, 0, 0.25), 0.04, 0.03, BRASS, segs=8)
    b.box((0, 0, 0.12), (0.36, 0.01, 0.07), '#f4f0e0', jitter=0)
    finish(b)
    b = new('cake')  # a plum cake on a plate
    b.cyl((0, 0, 0.02), 0.22, 0.04, WHITE, segs=12)
    b.cyl((0, 0, 0.1), 0.17, 0.14, '#4a2412', segs=12, r2=0.15)
    for k in range(10):
        a = k * 0.63
        b.ball((math.cos(a) * 0.1, math.sin(a) * 0.1, 0.18), 0.03, ['#b8262f', '#2a8a4a', '#e8b04b'][k % 3], sub=1)
    b.ball((0, 0, 0.19), 0.04, '#b8262f', sub=1)
    finish(b)
    b = new('tumblers')
    for x, y, z in [(-0.12, 0, 0), (0.12, 0.05, 0), (0, -0.14, 0), (0, 0, 0.22)]:
        b.cyl((x, y, z + 0.11), 0.07, 0.22, STEEL, segs=10, r2=0.09)
    finish(b)
    b = new('chappals')
    for i, c in enumerate(['#2e6fb0', '#2e6fb0', '#c2452d', '#c2452d']):
        b.box((0.0 + (i % 2) * 0.18 - 0.09, i * 0.12 - 0.18, 0.025 + i * 0.012), (0.3, 0.13, 0.04), c, rz=i * 0.7)
    finish(b)
    b = new('chairs')  # stacked red plastic chairs
    for k in range(3):
        b.box((0, 0, 0.42 + k * 0.1), (0.46, 0.46, 0.04), '#d8342c')
    for sx in (-1, 1):
        for sy in (-1, 1):
            b.cyl((sx * 0.2, sy * 0.2, 0.2), 0.025, 0.4, '#d8342c', segs=6)
    b.box((0, 0.22, 0.75), (0.46, 0.04, 0.4), '#d8342c')
    finish(b)
    b = new('scraper')  # the coconut scraper (chiruka): a low wooden seat with a serrated blade
    b.box((0, 0, 0.1), (0.62, 0.2, 0.08), '#7a4a26')
    for sx in (-1, 1):
        b.box((sx * 0.25, 0, 0.04), (0.06, 0.18, 0.08), '#5a2f1c')
    b.cyl((0.27, 0, 0.2), 0.07, 0.04, STEEL, segs=12, rx=math.pi / 2)
    b.ball((0.27, 0, 0.12), 0.01, STEEL, sub=1)
    finish(b)
    b = new('door')  # a creaky door, ajar
    b.box((-0.36, 0.1, 0.95), (0.07, 0.7, 1.9), '#7a4b28', rz=0.12)
    b.ball((-0.28, 0.34, 0.95), 0.05, BRASS)
    b.box((0, 0, 0.01), (0.95, 0.95, 0.02), '#3a2415')
    finish(b)
    b = new('shelf')  # a wall shelf with brackets, above Appachan's cot
    b.box((0, 0, 0.0), (0.8, 0.4, 0.05), DARK)
    for s in (-1, 1):
        b.box((s * 0.3, 0.15, -0.12), (0.04, 0.12, 0.22), DARK)
    b.cyl((-0.2, 0, 0.12), 0.05, 0.14, BRASS, segs=8)
    b.ball((0.25, 0, 0.08), 0.06, '#e8e2d2', sub=1)
    finish(b)
    b = new('cat')
    b.ball((0, 0, 0.22), 0.2, '#3b3b44', sub=1, s=(1.4, 0.8, 0.9))
    b.ball((0.3, 0, 0.32), 0.11, '#3b3b44', sub=1)
    for s in (-1, 1):
        b.cyl((0.3, s * 0.06, 0.45), 0.04, 0.08, '#3b3b44', segs=4, r2=0.0)
        b.ball((0.39, s * 0.04, 0.34), 0.02, '#ffe08a', 'Glow', sub=1)
        b.cyl((s * 0.14 + 0.1, s * 0.08, 0.06), 0.03, 0.12, '#17171c', segs=5)
    b.beam((-0.25, 0, 0.25), (-0.5, 0, 0.45), (0.04, 0.04), '#3b3b44')
    finish(b)
    b = new('dog')
    fur, dark = '#b0793c', '#5a3a1c'
    b.ball((0, 0, 0.32), 0.21, fur, sub=1, s=(1.6, 0.85, 0.85))
    b.ball((0.38, 0, 0.5), 0.14, fur, sub=1)
    b.box((0.5, 0, 0.46), (0.14, 0.09, 0.07), dark)
    for s in (-1, 1):
        b.cyl((0.36, s * 0.1, 0.62), 0.05, 0.14, dark, segs=4, r2=0.01, rx=s * 0.5)
        b.ball((0.46, s * 0.06, 0.55), 0.02, '#ffffff', 'Glow', sub=1)
        for sx in (-1, 1):
            b.cyl((sx * 0.22, s * 0.11, 0.11), 0.045, 0.22, dark, segs=6)
    b.beam((-0.3, 0, 0.36), (-0.52, 0, 0.5), (0.05, 0.05), fur)
    finish(b)


sizes = {}
for it in L['furniture']:
    sizes.setdefault(it['kind'], set()).add((it['w'], it['h']))
builders = {'cot': cot, 'sofa': sofa, 'table': dining, 'cupboard': cupboard, 'almirah': almirah, 'rice': rice, 'stove': stove,
            'fridge': fridge, 'counter': counter, 'bench': bench, 'trunk': trunk, 'tree': indoor_tree, 'pooja': pooja,
            'swing': swing, 'crib': crib, 'clock': clock, 'armchair': armchair, 'thinna': thinna, 'uruli': uruli,
            'easychair': lambda w, h: armchair(w, h, 'easychair')}
for kind, fn in builders.items():
    for (w, h) in sorted(sizes.get(kind, [])):
        fn(w, h)
small()
print(stats(made), [o.name for o in made])
