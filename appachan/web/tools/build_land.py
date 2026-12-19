# The world around the compound: the village road, paddy fields, canal with boats, a church and a temple in the
# distance, neighbours' houses, a cowshed, hen coop, haystack, pond, hills, a parked Ambassador car, and garden details.
# Everything is one object 'Land' and exports to public/models/land.glb. Blender y is the game's -z, so the compound is
# x 0..44, y -34..0, and the gate on the south side is at about (22, -33).
import math, random, json
exec(open(r"D:\AWS\unamed_aws_winter_hack_website\web\tools\blendlib.py").read())
L = json.load(open(ROOT + r"\assets\layout.json"))
rnd = random.Random(21)
b = Builder('Land')
WOOD, DARK, THATCH, WASH, BRASS = '#7a4a28', '#43281a', '#b08a45', '#f1ead8', '#c89a3c'
BULBS = ['#ff5a5a', '#ffd24a', '#5ab4ff', '#6dff8a', '#ff8ad8']
STAR_COLORS = ['#ffd45c', '#ff5a4a', '#ffffff', '#5aa8ff', '#ff9a3c']
V = Vector


def fairy(a, c, n, sag=0.3, size=0.05):
    for i in range(n + 1):
        t = i / n
        p = V(a) * (1 - t) + V(c) * t
        b.ball((p.x, p.y, p.z - sag * math.sin(t * math.pi)), size, BULBS[i % 5], 'Glow', sub=1)


def star(c, R, color):
    for ax in ((1, 0, 0), (-1, 0, 0), (0, 1, 0), (0, -1, 0), (0, 0, 1), (0, 0, -1)):
        d = V(ax)
        res = bmesh.ops.create_cone(b.bm, cap_ends=True, cap_tris=False, segments=4, radius1=R * 0.16, radius2=0.0, depth=R,
                                    matrix=Matrix.Translation(V(c) + d * R / 2) @ d.to_track_quat('Z', 'Y').to_matrix().to_4x4())
        b._paint(res['verts'], color, 'Glow', 0)


def palm(px, py, h, lean=0.0, fronds=7):
    dx, dy = math.cos(lean * 3), math.sin(lean * 3)
    segs = 4
    for k in range(segs):
        t = (k + 0.5) / segs
        bend = lean * t * t * h * 0.5
        b.cyl((px + dx * bend, py + dy * bend, h * t), 0.17 - 0.07 * t, h / segs + 0.05, '#6b5a40', segs=5, r2=0.17 - 0.07 * (t + 1 / segs))
    top = V((px + dx * lean * h * 0.5, py + dy * lean * h * 0.5, h))
    for k in range(fronds):
        a = k / fronds * math.tau + rnd.random() * 0.4
        d = V((math.cos(a), math.sin(a), 0))
        p = top + V((0, 0, 0.05))
        mid = p + d * 1.5 + V((0, 0, 0.35))
        q = p + d * 3.0 + V((0, 0, -0.9))
        n = V((-d.y, d.x, 0)) * 0.35
        b.poly([tuple(p), tuple(mid + n), tuple(q), tuple(mid - n)], '#2f6f35', 'Leaf', jitter=0.12)
    for k in range(3):
        b.ball((top.x + math.cos(k * 2) * 0.2, top.y + math.sin(k * 2) * 0.2, h - 0.25), 0.15, '#7a5a20', sub=1)


def lamp_post(x, y):
    b.cyl((x, y, 2.0), 0.07, 4.0, '#3a3a3e', segs=6)
    b.box((x + 0.35, y, 3.95), (0.8, 0.06, 0.06), '#3a3a3e')
    b.ball((x + 0.7, y, 3.85), 0.14, '#ffd28a', 'Glow', sub=1)


def house(x, y, w, d, wall, roof_col, rot_lights=True, floors=1):
    """A small tiled neighbour's house with a lit window and Christmas lights."""
    h = 3.0 * floors
    b.box((x, y, h / 2), (w, d, h), wall, 'plaster')
    b.box((x, y, 0.1), (w + 0.3, d + 0.3, 0.2), '#8a8a85', 'stone')
    for s in (-1, 1):  # gable roof
        b.box((x, y + s * d * 0.27, h + 0.7), (w + 1.0, d * 0.6, 0.14), roof_col, 'roof', rx=s * 0.5)
    b.box((x, y, h + 1.15), (w + 1.0, 0.25, 0.2), '#8a3a24')
    for k, off in enumerate((-w * 0.28, w * 0.28)):
        b.box((x + off, y - d / 2 - 0.02, 1.7), (1.0, 0.06, 1.2), '#ffcf7a' if k == 0 else '#223344', 'Glow' if k == 0 else 'Pal', jitter=0)
        b.box((x + off, y - d / 2 - 0.05, 1.7), (1.2, 0.05, 1.4), DARK)
    b.box((x, y - d / 2 - 0.02, 1.05), (1.0, 0.08, 2.1), WOOD)
    if rot_lights:
        fairy((x - w / 2, y - d / 2 - 0.3, h - 0.2), (x + w / 2, y - d / 2 - 0.3, h - 0.2), 12, 0.25)
        star((x + w / 2 + 0.4, y - d / 2 - 0.3, h + 1.4), 0.5, STAR_COLORS[int(x) % 5])


def tuft_field(x0, x1, y0, y1, step, color, h=0.45):
    for xx in range(int(x0), int(x1), step):
        for yy in range(int(y0), int(y1), step):
            jx, jy = rnd.uniform(-0.6, 0.6), rnd.uniform(-0.6, 0.6)
            b.cyl((xx + jx, yy + jy, h / 2), 0.28, h, color, segs=3, r2=0.02, jitter=0.15)


# ---------- ground details: low mounds so the horizon rolls ----------
for i in range(18):
    a = i / 18 * math.tau + rnd.random() * 0.3
    r = rnd.uniform(58, 80)
    if math.sin(a) < -0.2:   # keep the road and fields open to the south
        continue
    b.ball((22 + math.cos(a) * r, -17 + math.sin(a) * r, -0.4), rnd.uniform(8, 13), '#2f4a2a', sub=1, s=(1.6, 1.2, 0.2), jitter=0.06)
for i in range(6):  # far hills on the northern horizon
    b.ball((-30 + i * 24, 78 + rnd.random() * 8, -4), rnd.uniform(16, 22), '#1e3a30', sub=1, s=(1.8, 1.0, 0.45), jitter=0.05)

# ---------- the village road, south of the gate ----------
b.box((22, -42.5, 0.02), (150, 5.2, 0.06), '#3c3a38', jitter=0.03)
for xx in range(-50, 100, 4):
    b.box((xx, -42.5, 0.06), (1.6, 0.14, 0.02), '#d8d2b8', jitter=0)  # faded centre line
for sy in (-39.7, -45.3):
    for xx in range(-50, 100, 2):
        b.box((xx, sy, 0.1), (1.9, 0.3, 0.2), '#e8e4d8' if (xx // 2) % 2 else '#3a3a3a', 'stone')  # painted kerb stones
b.box((22, -37, 0.03), (4.2, 6.5, 0.05), '#6a4a30', jitter=0.1)  # the dirt lane up from the gate
lamp_post(10, -39.4)
lamp_post(36, -39.4)
lamp_post(-14, -39.4)
lamp_post(60, -39.4)
b.box((5.5, -39.2, 0.35), (0.45, 0.3, 0.7), '#e8e4d8', 'stone')   # a milestone
b.box((5.5, -39.36, 0.5), (0.3, 0.02, 0.2), '#2a5aa8')

# ---------- a parked Ambassador ----------
cx, cy = 32, -41.2
b.box((cx, cy, 0.55), (4.3, 1.7, 0.6), '#d8d2bc')
b.box((cx - 0.1, cy, 1.05), (2.4, 1.5, 0.5), '#d8d2bc')
b.box((cx - 0.1, cy, 1.07), (2.2, 1.52, 0.38), '#26323f')
for sx in (-1, 1):
    for sy in (-1, 1):
        b.cyl((cx + sx * 1.35, cy + sy * 0.82, 0.3), 0.3, 0.2, '#161616', segs=10, rx=math.pi / 2)
        b.cyl((cx + sx * 1.35, cy + sy * 0.9, 0.3), 0.15, 0.04, '#b8bcc4', segs=8, rx=math.pi / 2)
for sy in (-1, 1):
    b.ball((cx + 2.15, cy + sy * 0.55, 0.65), 0.14, '#fff2c0', 'Glow', sub=1)
    b.ball((cx - 2.15, cy + sy * 0.6, 0.65), 0.1, '#ff3a2a', 'Glow', sub=1)
b.box((cx + 2.16, cy, 0.4), (0.06, 1.3, 0.12), '#b8bcc4')
b.box((cx - 0.8, cy, 1.34), (0.7, 0.4, 0.14), '#b8262f')  # a Santa hat on the roof, because why not
b.ball((cx - 0.8, cy, 1.45), 0.07, '#ffffff', sub=1)

# ---------- a bicycle against the wall by the gate ----------
bx, by = 16.8, -34.5
for sx in (-1, 1):
    b.cyl((bx + sx * 0.5, by, 0.32), 0.32, 0.04, '#1a1a1a', segs=12, rx=math.pi / 2)
b.beam((bx - 0.5, by, 0.32), (bx, by, 0.7), (0.03, 0.03), '#2a5aa8')
b.beam((bx, by, 0.7), (bx + 0.5, by, 0.32), (0.03, 0.03), '#2a5aa8')
b.beam((bx - 0.5, by, 0.32), (bx + 0.5, by, 0.32), (0.03, 0.03), '#2a5aa8')
b.beam((bx + 0.35, by, 0.62), (bx + 0.42, by, 0.95), (0.03, 0.03), '#1a1a1a')
b.box((bx + 0.42, by, 0.97), (0.06, 0.5, 0.04), '#1a1a1a')
b.box((bx - 0.1, by, 0.78), (0.28, 0.12, 0.05), '#1a1a1a')
b.ball((bx + 0.6, by, 0.5), 0.07, '#ffe08a', 'Glow', sub=1)

# ---------- paddy fields beyond the road ----------
b.box((20, -72, 0.03), (160, 52, 0.05), '#6a8a3a', jitter=0.02)
for i in range(7):  # earth bunds and shining flooded plots
    xx = -50 + i * 22
    b.box((xx, -72, 0.1), (0.9, 52, 0.12), '#6a4a30', jitter=0.1)
for j in range(4):
    b.box((20, -50 - j * 13, 0.1), (160, 0.9, 0.12), '#6a4a30', jitter=0.1)
for i in range(6):
    b.box((-39 + i * 22 + rnd.uniform(-3, 3), -56 - rnd.randint(0, 3) * 13, 0.08), (14, 9, 0.02), '#3a5a78', jitter=0.02)
tuft_field(-20, 70, -66, -47, 5, '#78a83a')
sc_x, sc_y = 8, -52   # the scarecrow (pullu manushyan)
b.cyl((sc_x, sc_y, 0.9), 0.04, 1.8, WOOD, segs=5)
b.beam((sc_x - 0.7, sc_y, 1.45), (sc_x + 0.7, sc_y, 1.45), (0.04, 0.04), WOOD)
b.cyl((sc_x, sc_y, 2.0), 0.2, 0.3, '#a8582c', segs=8, r2=0.14)          # a painted pot for a head
b.box((sc_x, sc_y - 0.2, 2.0), (0.2, 0.02, 0.06), '#f1ead8')
b.cyl((sc_x, sc_y, 1.25), 0.2, 0.7, '#c9a24a', segs=6, r2=0.3)           # a lungi
for sx in (-1, 1):
    b.ball((sc_x + sx * 0.7, sc_y, 1.45), 0.06, '#c9a24a', sub=1)
b.cyl((sc_x, sc_y, 2.28), 0.2, 0.06, '#c9303a', segs=8)

# ---------- the canal behind the house, with a vallam and a kettuvallam ----------
b.box((22, 14, 0.0), (160, 8, 0.04), '#102438', jitter=0.02)
for i in range(18):  # the moon's glints on the water
    b.box((-30 + i * 6 + rnd.uniform(-2, 2), 14 + rnd.uniform(-2.5, 2.5), 0.04), (rnd.uniform(0.5, 1.6), 0.07, 0.01), '#cfe0ff', 'Glow', jitter=0)
for sx in (-1, 1):
    b.box((22, 14 + sx * 4.2, 0.12), (160, 0.9, 0.26), '#4a3a28', jitter=0.1)  # banks


def vallam(x, y, length, lantern=True):
    for i in range(7):
        t = i / 6 - 0.5
        lift = 0.55 * (t * 2) ** 4
        b.box((x + t * length, y, 0.12 + lift), (length / 6 + 0.1, 0.9 - 0.5 * abs(t * 2) ** 2, 0.25), '#2a2420', jitter=0.05)
    for i in range(3):
        b.box((x + (i - 1) * length * 0.25, y, 0.33), (0.1, 0.9, 0.06), WOOD)
    b.cyl((x - length * 0.1, y, 0.9), 0.025, 1.3, DARK, segs=4)
    if lantern:
        b.ball((x + length * 0.5, y, 0.95), 0.1, '#ffb561', 'Glow', sub=1)
        b.beam((x + length * 0.5, y, 0.5), (x + length * 0.5, y, 0.85), (0.03, 0.03), DARK)


vallam(28, 13.2, 5.0)
vallam(2, 15.5, 4.0)
kx, ky = 62, 14   # a kettuvallam houseboat with a thatched arch
for i in range(9):
    t = i / 8 - 0.5
    b.box((kx + t * 9, ky, 0.2), (1.2, 2.2, 0.4), '#2a2420', jitter=0.05)
for i in range(11):
    a = (i / 10) * math.pi
    for sy in (-1, 1):
        pass
for i in range(9):
    xx = kx - 4 + i
    for k in range(9):
        a = k / 8 * math.pi
        b.box((xx, ky + math.cos(a) * 1.1, 0.5 + math.sin(a) * 1.15), (0.9, 0.35, 0.12), THATCH, rx=a - math.pi / 2 + 0.0, jitter=0.1)
b.ball((kx - 4.6, ky, 1.0), 0.12, '#ffcf7a', 'Glow', sub=1)
b.ball((kx + 4.6, ky, 1.0), 0.12, '#ffcf7a', 'Glow', sub=1)
fairy((kx - 4.3, ky - 1.3, 1.3), (kx + 4.3, ky - 1.3, 1.3), 14, 0.2)

# ---------- the pond (kulam) by the back wall, with steps and lilies ----------
px, py = 6, 6
b.cyl((px, py, 0.0), 3.6, 0.05, '#12283a', segs=20)
b.cyl((px, py, 0.1), 3.9, 0.2, '#8a8a85', 'stone', segs=20, r2=3.6, cap=False)
for i in range(4):
    b.box((px + 3.4 + i * 0.4, py, 0.04 + 0.1 * (3 - i)), (0.6, 2.0 - i * 0.2, 0.12), '#c9c4b4', 'stone')
for i in range(10):
    a = i * 1.1
    r = rnd.uniform(0.4, 2.8)
    b.cyl((px + math.cos(a) * r, py + math.sin(a) * r, 0.06), 0.28, 0.03, '#3f8a3f', segs=8)
    if i % 3 == 0:
        b.ball((px + math.cos(a) * r, py + math.sin(a) * r, 0.14), 0.1, '#f0a0c0', sub=1, s=(1, 1, 0.8))
b.ball((px - 1.2, py - 1.0, 0.1), 0.18, '#cfe0ff', 'Glow', sub=1, s=(1.5, 1, 0.3))

# ---------- a cowshed and hen coop, outside the west wall ----------
sx0, sy0 = -9, -9
for dx in (-2.5, 2.5):
    for dy in (-1.5, 1.5):
        b.cyl((sx0 + dx, sy0 + dy, 1.2), 0.1, 2.4, WOOD, segs=5)
for s in (-1, 1):
    b.box((sx0, sy0 + s * 0.9, 2.6), (6.0, 2.0, 0.12), THATCH, rx=s * 0.35, jitter=0.12)
b.box((sx0, sy0, 0.05), (5.6, 3.0, 0.1), '#6a4a30', jitter=0.1)
b.box((sx0 - 2.4, sy0, 0.55), (0.3, 2.4, 0.4), WOOD)   # manger
b.box((sx0 - 2.4, sy0, 0.78), (0.2, 2.2, 0.06), '#d8b45a')
b.ball((sx0 + 0.3, sy0, 0.9), 0.55, '#f1ead8', sub=1, s=(1.6, 0.8, 0.9))   # a white cow
b.ball((sx0 + 1.1, sy0, 1.15), 0.28, '#f1ead8', sub=1)
b.box((sx0 + 1.3, sy0, 1.0), (0.3, 0.2, 0.2), '#d09a90')
for s in (-1, 1):
    b.cyl((sx0 + 1.1, sy0 + s * 0.2, 1.5), 0.04, 0.2, '#e8e4d8', segs=4)
    for t in (-1, 1):
        b.cyl((sx0 + 0.3 + t * 0.55, sy0 + s * 0.22, 0.3), 0.07, 0.6, '#d8d2c0', segs=5)
b.ball((sx0, sy0 + 1.3, 1.9), 0.09, '#ffb561', 'Glow', sub=1)
cx2, cy2 = -9, -24     # the hen coop
b.box((cx2, cy2, 0.9), (1.8, 1.2, 0.9), '#8a6a3a')
b.box((cx2, cy2, 1.55), (2.2, 1.5, 0.12), '#5a3a22', ry=0.2)
for k in range(3):
    b.ball((cx2 - 1.6 + k * 0.5, cy2 - 1.4 + (k % 2) * 0.4, 0.2), 0.16, ['#a8582c', '#f1ead8', '#6a3a20'][k], sub=1, s=(1, 0.8, 0.9))
    b.ball((cx2 - 1.5 + k * 0.5, cy2 - 1.4 + (k % 2) * 0.4, 0.38), 0.07, '#c9303a', sub=1)
hx, hy = -14, -16   # a haystack (kolu)
for k in range(5):
    b.cyl((hx, hy, 0.5 + k * 0.5), 1.3 - k * 0.22, 0.55, '#c9a24a', segs=10, r2=1.2 - k * 0.22, jitter=0.12)
b.cyl((hx, hy, 3.0), 0.05, 0.5, WOOD, segs=4)
wx, wy = -4.3, -30   # firewood stack
for i in range(4):
    for j in range(3 - i % 2):
        b.cyl((wx, wy + j * 0.28 - i % 2 * 0.14, 0.12 + i * 0.22), 0.1, 1.1, '#6a4a30', segs=6, ry=math.pi / 2)

# ---------- a clothesline with white mundus and a Santa suit, drying ----------
b.cyl((-3.5, -3, 1.2), 0.05, 2.4, WOOD, segs=5)
b.cyl((-3.5, -13, 1.2), 0.05, 2.4, WOOD, segs=5)
b.beam((-3.5, -3, 2.3), (-3.5, -13, 2.3), (0.015, 0.015), '#c9c4b4')
for k, (c, w) in enumerate([('#f4f1e8', 1.0), ('#c9303a', 0.9), ('#f4f1e8', 1.1), ('#2a5aa8', 0.7)]):
    zc = -4.2 - k * 2.3
    b.box((-3.5, zc, 1.75), (0.03, w, 1.0), c, 'Cloth')

# ---------- neighbours' houses with their own Christmas lights ----------
house(-24, -16, 8, 6, '#e8d8a8', '#ffffff')
house(66, -24, 7, 6, '#bcd8d0', '#ffffff')
house(-40, -30, 6, 5, '#e8b8a0', '#ffffff')
house(86, -10, 8, 6, '#f1ead8', '#ffffff', floors=2)

# ---------- the church (with a lit cross and a big star) and a temple, across the fields ----------
chx, chy = -34, -62
b.box((chx, chy, 2.4), (11, 6, 4.8), WASH, 'plaster')
for s in (-1, 1):
    b.box((chx, chy + s * 1.6, 5.4), (11.6, 3.7, 0.16), '#a8482c', 'roof', rx=s * 0.6)
b.box((chx - 6.5, chy, 5.5), (3.2, 3.2, 11), WASH, 'plaster')
b.cyl((chx - 6.5, chy, 12.8), 2.0, 3.0, '#a8482c', segs=4, r2=0.0, rz=math.pi / 4)
b.box((chx - 6.5, chy, 14.8), (0.16, 0.16, 1.7), '#fff2b0', 'Glow')
b.box((chx - 6.5, chy, 15.2), (0.9, 0.16, 0.16), '#fff2b0', 'Glow')
star((chx - 6.5, chy - 2.2, 9.5), 1.4, '#ffd45c')
for k in range(4):
    b.box((chx - 3.5 + k * 2.3, chy - 3.02, 2.6), (0.9, 0.08, 1.8), ['#ff5a4a', '#5aa8ff', '#ffd45c', '#6dff8a'][k], 'Glow', jitter=0)
b.box((chx - 1.2, chy - 3.02, 1.3), (1.4, 0.08, 2.6), '#ffcf7a', 'Glow', jitter=0)
fairy((chx - 5.2, chy - 3.2, 4.6), (chx + 5.2, chy - 3.2, 4.6), 20, 0.4)
tx, ty = 78, -62
for k in range(5):  # a small gopuram with lamps
    b.box((tx, ty, 1.2 + k * 1.1), (6.5 - k * 1.1, 4.5 - k * 0.8, 1.0), '#d8a86a' if k % 2 else '#a8482c', jitter=0.06)
b.ball((tx, ty, 7.2), 0.5, '#f4c040', sub=1, s=(1, 1, 1.4))
for k in range(12):
    b.ball((tx - 3 + k * 0.55, ty - 2.5, 0.35), 0.1, '#ffb040', 'Glow', sub=1)
b.cyl((tx + 6, ty - 3, 0.5), 0.35, 1.0, '#e8e4d8', 'stone', segs=8)  # deepasthambham, the lamp pillar
for k in range(6):
    b.ball((tx + 6 + math.cos(k) * 0.25, ty - 3 + math.sin(k) * 0.25, 1.2 + (k % 3) * 0.2), 0.07, '#ffcf6b', 'Glow', sub=1)

# ---------- groves: coconut palms and rubber trees, all round ----------
for i in range(34):
    a = rnd.random() * math.tau
    r = rnd.uniform(34, 62)
    x, y = 22 + math.cos(a) * r * 1.4, -17 + math.sin(a) * r * 0.9
    if -40 < y < -30 and abs(x - 22) < 40:   # leave the road and its view clear
        continue
    if y < -44:
        continue
    palm(x, y, rnd.uniform(6, 9), rnd.uniform(-0.5, 0.5))
for i in range(14):   # rubber trees with tapping cups
    x, y = rnd.uniform(-45, 90), rnd.uniform(24, 50)
    b.cyl((x, y, 2.2), 0.14, 4.4, '#8a8a80', segs=6, r2=0.1)
    for k in range(3):
        b.ball((x + rnd.uniform(-0.5, 0.5), y + rnd.uniform(-0.5, 0.5), 4.6 + k * 0.4), 1.1, '#355f33', 'Leaf', sub=1, s=(1, 1, 0.8))
    b.cyl((x + 0.17, y, 0.9), 0.05, 0.1, '#e8e4d8', segs=6)

# ---------- flower beds, a kolam and lamps by the front door (inside the compound) ----------
for sx in (-1, 1):
    for k in range(5):
        fx, fy = 22 + sx * 3.4, -26.2 - k * 1.1
        b.box((fx, fy, 0.14), (0.9, 0.9, 0.28), '#c9c4b4', 'stone')
        for m in range(5):
            col = ['#ff9a1c', '#f1ead8', '#c9303a', '#ffd24a', '#e05a8a'][(k + m) % 5]
            b.ball((fx + rnd.uniform(-0.3, 0.3), fy + rnd.uniform(-0.3, 0.3), 0.36), 0.1, col, sub=1)
kx0, ky0 = 22, -26.9
for ring, (r, n, col) in enumerate([(0.25, 6, '#ffffff'), (0.6, 12, '#f0a0c0'), (0.95, 18, '#ffffff')]):
    for i in range(n):
        a = i / n * math.tau
        b.ball((kx0 + math.cos(a) * r, ky0 + math.sin(a) * r, 0.03), 0.07, col, sub=1, s=(1, 1, 0.3))
for a in (0, math.pi / 2, math.pi, 3 * math.pi / 2):
    b.cyl((kx0 + math.cos(a) * 1.25, ky0 + math.sin(a) * 1.25, 0.06), 0.1, 0.1, BRASS, segs=8, r2=0.07)
    b.ball((kx0 + math.cos(a) * 1.25, ky0 + math.sin(a) * 1.25, 0.14), 0.04, '#ffcf6b', 'Glow', sub=1, s=(1, 1, 1.6))

# ---------- bamboo fence along the back of the pond and a few plantain clumps on the road side ----------
for xx in range(-4, 16, 1):
    b.cyl((xx, 9.8, 0.7), 0.04, 1.4, '#b8a45a', segs=4)
b.beam((-4, 9.8, 0.5), (16, 9.8, 0.5), (0.03, 0.03), '#b8a45a')
b.beam((-4, 9.8, 1.1), (16, 9.8, 1.1), (0.03, 0.03), '#b8a45a')

obj = b.build()
print(stats([obj]), 'KB', export([obj], 'land'))
