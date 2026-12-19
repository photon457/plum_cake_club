# Builds the compound: ground, wall, gate, plants, the Christmas tree and crib outside, stars and lights, and the night sky.
# Run inside Blender after build_structure.py (it reuses its helpers).
import json, math, random
exec(open(r"D:\AWS\unamed_aws_winter_hack_website\web\tools\blendlib.py").read())
L = json.load(open(ROOT + r"\assets\layout.json"))
MAP, OFF, FH, WH = L['map'], L['offset'], L['floorH'], L['wallH']
HX, HY, HW, HH = L['house']['x'], L['house']['y'], L['house']['w'], L['house']['h']
CW, CH = L['compound']
rnd = random.Random(11)
DARK, WOOD, BRASS = '#43281a', '#6e4424', '#c89a3c'
STAR_COLORS = ['#ffd45c', '#ff5a4a', '#ffffff', '#5aa8ff', '#ff9a3c']
BULBS = ['#ff5a5a', '#ffd24a', '#5ab4ff', '#6dff8a', '#ff8ad8']

y = Builder('Yard')


def spike(b, c, d, length, base, color, mat='Glow'):
    d = Vector(d).normalized()
    centre = Vector(c) + d * length / 2
    rot = d.to_track_quat('Z', 'Y').to_matrix().to_4x4()
    m = Matrix.Translation(centre) @ rot
    res = bmesh.ops.create_cone(b.bm, cap_ends=True, cap_tris=False, segments=4, radius1=base, radius2=0.0, depth=length, matrix=m)
    b._paint(res['verts'], color, mat, 0.0)


def star(b, c, R, color, mat='Glow'):
    """A 3D paper star (vellanakshatram): long spikes on the axes and shorter ones on the diagonals."""
    for d in [(1, 0, 0), (-1, 0, 0), (0, 1, 0), (0, -1, 0), (0, 0, 1), (0, 0, -1)]:
        spike(b, c, d, R, R * 0.22, color, mat)
    for sx in (-1, 1):
        for sy in (-1, 1):
            for sz in (-1, 1):
                spike(b, c, (sx, sy, sz), R * 0.62, R * 0.16, color, mat)


def hang(b, c, R, color, cord=1.0):
    star(b, c, R, color)
    b.box((c[0], c[1], c[2] + R + cord / 2), (0.02, 0.02, cord), '#1a1512')


def bulbs(b, pts, size=0.05):
    for i, p in enumerate(pts):
        b.ball(p, size, BULBS[i % len(BULBS)], 'Glow', sub=1)


def string(b, a, c, n, sag=0.25, size=0.05):
    pts = []
    for i in range(n + 1):
        t = i / n
        pts.append((a[0] + (c[0] - a[0]) * t, a[1] + (c[1] - a[1]) * t, a[2] + (c[2] - a[2]) * t - sag * math.sin(t * math.pi)))
    bulbs(b, pts, size)


# ---------- ground ----------
y.box((CW / 2, -CH / 2, -0.1), (150, 150, 0.1), '#ffffff', 'grass', jitter=0.0)
for (x0, x1, y0, y1) in [(20, 24, 25.4, 34), (11, 33, 25.4, 26.6)]:
    y.box(((x0 + x1) / 2, -(y0 + y1) / 2, -0.04), (x1 - x0, y1 - y0, 0.06), '#ffffff', 'earth', jitter=0.1)
for i in range(7):  # stepping stones along the path
    y.box((22 + math.sin(i * 1.7) * 0.5, -(27 + i * 0.95), 0.0), (0.7, 0.5, 0.05), '#ffffff', 'stone', rz=rnd.random())

# ---------- compound wall ----------
for yy in range(CH):
    x = 0
    while x < CW:
        if MAP[yy][x] != 'F':
            x += 1
            continue
        run = 1
        while x + run < CW and MAP[yy][x + run] == 'F':
            run += 1
        y.box((x + run / 2, -(yy + 0.5), 0.85), (run, 0.6 if run > 3 else 1.0, 1.7), '#ffffff', 'stone', jitter=0.08)
        y.box((x + run / 2, -(yy + 0.5), 1.78), (run + 0.04, 0.8 if run > 3 else 1.1, 0.14), '#7a2a1c')
        x += run
for px in list(range(0, CW + 1, 6)):
    for py, ang in ((0.5, 0), (CH - 0.5, 0)):
        if abs(px - 22) < 4 and py > 30:
            continue
        y.box((px + 0.0, -py, 1.0), (0.75, 0.75, 2.0), '#ffffff', 'stone')
        y.box((px, -py, 2.06), (0.9, 0.9, 0.14), '#7a2a1c')
        y.ball((px, -py, 2.28), 0.14, '#ffd36a', 'Glow', sub=1)

# ---------- gate ----------
gz = -(L['gate']['y'] + 0.5)
for gx in (L['gate']['x'] - 0.5, L['gate']['x'] + L['gate']['w'] + 0.5):
    y.box((gx, gz, 1.3), (0.95, 0.95, 2.6), '#ffffff', 'stone')
    y.box((gx, gz, 2.65), (1.12, 1.12, 0.16), '#7a2a1c')
    y.cyl((gx, gz, 2.95), 0.3, 0.45, '#7a2a1c', segs=6, r2=0.05)
    y.ball((gx, gz, 3.25), 0.13, '#ffd36a', 'Glow', sub=1)
    hang(y, (gx, gz - 0.9, 2.0), 0.18, STAR_COLORS[int(gx) % 5], 0.4)
for s in (-1, 1):  # gate leaves, thrown open
    cx = L['gate']['x'] + L['gate']['w'] / 2 + s * (L['gate']['w'] / 2 + 0.05)
    y.box((cx, gz + 0.9, 0.9), (0.08, 1.8, 1.5), DARK)
    for k in range(5):
        y.box((cx, gz + 0.9, 0.3 + k * 0.28), (0.1, 1.8, 0.07), WOOD)
    for k in range(4):
        y.box((cx, gz + 0.2 + k * 0.5, 0.9), (0.09, 0.06, 1.5), WOOD)
y.beam((L['gate']['x'] - 0.5, gz, 3.0), (L['gate']['x'] + L['gate']['w'] + 0.5, gz, 3.0), (0.06, 0.06), '#1a1512')
string(y, (L['gate']['x'] - 0.5, gz - 0.55, 2.9), (L['gate']['x'] + L['gate']['w'] + 0.5, gz - 0.55, 2.9), 14, 0.5)

# ---------- tulsi thara, well ----------
tx, ty = L['tulsi']['x'] + 0.5, -(L['tulsi']['y'] + 0.5)
y.box((tx, ty, 0.2), (1.0, 1.0, 0.4), '#ffffff', 'stone')
y.box((tx, ty, 0.55), (0.8, 0.8, 0.3), '#ffffff', 'stone')
y.box((tx, ty, 0.78), (0.95, 0.95, 0.1), '#ffffff', 'stone')
y.box((tx, ty - 0.41, 0.55), (0.24, 0.05, 0.2), '#1a1512')
y.ball((tx, ty - 0.35, 0.58), 0.05, '#ffcf6b', 'Glow', sub=1)
for k in range(6):
    y.ball((tx + math.cos(k) * 0.14, ty + math.sin(k) * 0.14, 1.0 + (k % 3) * 0.08), 0.15, '#2f6b2a', 'Leaf', sub=1)
wx_, wy_ = L['well']['x'] + 1, -(L['well']['y'] + 1)
y.cyl((wx_, wy_, 0.38), 0.95, 0.76, '#ffffff', 'stone', segs=14)
y.cyl((wx_, wy_, 0.8), 0.72, 0.06, '#0a1420', segs=14)
for s in (-1, 1):
    y.box((wx_ + s * 0.85, wy_, 1.35), (0.12, 0.12, 1.2), DARK)
y.box((wx_, wy_, 2.0), (2.0, 0.12, 0.12), DARK)
y.cyl((wx_, wy_, 1.85), 0.12, 0.14, '#8d9aa6', segs=10, rx=math.pi / 2)
y.box((wx_ + 0.2, wy_, 1.4), (0.02, 0.02, 0.9), '#c9a96a')
y.cyl((wx_ + 0.2, wy_, 0.92), 0.14, 0.24, '#8d9aa6', segs=8, r2=0.1)

# ---------- plants ----------
def palm(px, py, h, lean=0.0, star_on=False):
    segs = 7
    prev = None
    for i in range(segs):
        t = i / segs
        cx = px + lean * t * t * 1.5
        r = 0.2 - 0.05 * t
        y.cyl((cx, py, (i + 0.5) * h / segs), r, h / segs + 0.02, '#6a5238' if i % 2 else '#5a4630', segs=6, r2=r * 0.93)
    topx = px + lean * 1.5
    for k in range(10):  # fronds: three bent segments each
        a = k / 10 * math.tau + rnd.random() * 0.2
        d = (math.cos(a), math.sin(a))
        p = Vector((topx, py, h))
        for seg in range(3):
            droop = [0.35, 0.1, -0.4][seg]
            q = p + Vector((d[0] * 0.9, d[1] * 0.9, droop * 0.9))
            wid = 0.28 - seg * 0.07
            n = Vector((-d[1], d[0], 0)) * wid
            pts = [p + n, p - n, q - n * 0.8, q + n * 0.8]
            y.poly([tuple(v) for v in pts], '#2a6a33' if seg % 2 else '#1f5a2c', 'Leaf', jitter=0.1)
            p = q
    for k in range(4):
        y.ball((topx + math.cos(k * 1.6) * 0.18, py + math.sin(k * 1.6) * 0.18, h - 0.22), 0.14, '#7a5a20', sub=1)


for p in L['palms']:
    palm(p['x'] + 0.5, -(p['y'] + 0.5), 5.0 + rnd.random() * 1.8, rnd.uniform(-0.4, 0.4))
for i in range(24):  # more beyond the wall, for the horizon
    a = i / 24 * math.tau + rnd.random() * 0.2
    palm(22 + math.cos(a) * (32 + rnd.random() * 10), -17 + math.sin(a) * (24 + rnd.random() * 8), 6 + rnd.random() * 2.5, rnd.uniform(-0.6, 0.6))
for b in L['bananas']:
    bx, by = b['x'] + 0.5, -(b['y'] + 0.5)
    for k in range(3):
        o = (rnd.random() - 0.5) * 0.5, (rnd.random() - 0.5) * 0.5
        h = 1.6 + rnd.random() * 0.8
        y.cyl((bx + o[0], by + o[1], h / 2), 0.1, h, '#79a04a', segs=6, r2=0.07)
        for k2 in range(5):
            a = k2 / 5 * math.tau + rnd.random()
            d = Vector((math.cos(a), math.sin(a), 0))
            p = Vector((bx + o[0], by + o[1], h))
            q = p + d * 0.9 + Vector((0, 0, -0.35))
            nn = Vector((-d.y, d.x, 0)) * 0.22
            y.poly([tuple(v) for v in (p + nn * 0.3, p - nn * 0.3, q - nn, q + nn)], '#3f8a3f', 'Leaf', jitter=0.1)
    y.cyl((bx, by - 0.2, 1.4), 0.04, 0.5, '#79a04a', segs=4)
    y.ball((bx, by - 0.2, 1.1), 0.1, '#6a2a5a', sub=1, s=(0.7, 0.7, 1.4))
    for k in range(5):
        y.ball((bx + (k - 2) * 0.05, by - 0.2, 1.3 - k * 0.04), 0.06, '#e8c83a', sub=1, s=(0.6, 1.0, 1.4))

# ---------- the Christmas tree outside ----------
cx, cy = 30.5, -29.5
y.cyl((cx, cy, 0.45), 0.65, 0.9, '#8a3a1c', segs=10, r2=0.55)                 # tub
y.cyl((cx, cy, 0.95), 0.12, 0.7, DARK, segs=6)
tiers = [(1.45, 1.0, 0.9), (1.2, 1.9, 1.0), (0.95, 2.7, 1.0), (0.7, 3.4, 0.9), (0.45, 4.0, 0.8)]
for r, z, hh in tiers:
    y.cyl((cx, cy, z), r, hh, '#1c5e34', segs=10, r2=0.04, jitter=0.12)
    y.cyl((cx, cy, z - 0.2), r * 0.85, hh, '#2a7a45', segs=10, r2=0.04, jitter=0.12)
n = 90
for i in range(n):  # a spiral of fairy lights
    t = i / n
    z = 1.2 + t * 2.85
    r = 1.3 * (1 - t) + 0.12
    a = t * math.tau * 5
    y.ball((cx + math.cos(a) * r, cy + math.sin(a) * r, z), 0.05, BULBS[i % 5], 'Glow', sub=1)
for i in range(34):  # baubles
    t = rnd.random() * 0.85
    z = 1.1 + t * 2.7
    r = 1.15 * (1 - t) + 0.1
    a = rnd.random() * math.tau
    y.ball((cx + math.cos(a) * r, cy + math.sin(a) * r, z), 0.09, rnd.choice(['#e03a3a', '#ffd24a', '#ffffff', '#4a8ae0']), 'Pal', sub=1)
star(y, (cx, cy, 4.55), 0.42, '#ffd45c')
for i, (dx, dy) in enumerate([(-1.2, -0.9), (1.2, -0.95), (-1.5, 0.3), (1.45, 0.4), (0.2, -1.4)]):  # presents
    c = rnd.choice(['#b8262f', '#2a6aa8', '#e8b04b', '#2a8a4a'])
    s = 0.35 + rnd.random() * 0.2
    y.box((cx + dx, cy + dy, s / 2), (s, s, s), c, rz=rnd.random())
    y.box((cx + dx, cy + dy, s / 2), (s * 1.02, 0.06, s * 1.02), '#f0e0b0')

# ---------- the pulkoodu: a Christmas crib of straw ----------
px, py = 9.5, -29.0
y.box((px, py, 0.08), (3.0, 2.0, 0.16), '#ffffff', 'planks')
for sx in (-1, 1):
    for sy in (-1, 1):
        y.cyl((px + sx * 1.35, py + sy * 0.85, 1.1), 0.07, 2.1, '#b08a4a', segs=6)
for k in range(7):  # straw roof, in layers
    s = 1 - k * 0.13
    y.box((px, py, 2.3 + k * 0.2), (3.5 * s, 2.5 * s, 0.14), '#d8b45a', jitter=0.12)
    for j in range(7):
        y.box((px - 1.6 * s + j * 0.53 * s, py - 1.2 * s, 2.2 + k * 0.2), (0.05, 0.05, 0.22), '#b8923a')
for sy in (-1, 1):
    y.box((px, py + sy * 0.95, 1.5), (2.7, 0.06, 1.0), '#c9a354')   # back and front rail of straw bales
y.box((px, py + 0.92, 0.95), (2.7, 0.08, 1.6), '#b8923a')         # back wall of woven straw
y.box((px + 0.1, py - 0.2, 0.3), (0.9, 0.5, 0.25), WOOD)          # the manger
y.box((px + 0.1, py - 0.2, 0.46), (0.8, 0.4, 0.06), '#e8c85a')
y.cyl((px + 0.1, py - 0.2, 0.55), 0.09, 0.4, '#f4f0e0', segs=6, ry=math.pi / 2)  # baby wrapped in cloth
y.ball((px - 0.12, py - 0.2, 0.58), 0.08, '#e0b08a', sub=1)
y.ball((px - 0.12, py - 0.2, 0.7), 0.1, '#ffe08a', 'Glow', sub=1, s=(1.6, 1.6, 0.25))  # halo glow
def figure(fx, fy, robe, head='#d09a70', h=1.0, kneel=False, hat=None):
    hh = h * (0.6 if kneel else 1.0)
    y.cyl((fx, fy, hh * 0.45 + 0.16), 0.2, hh * 0.9, robe, segs=8, r2=0.12)
    y.ball((fx, fy, hh * 0.9 + 0.3), 0.11, head, sub=1)
    if hat:
        y.cyl((fx, fy, hh * 0.9 + 0.42), 0.12, 0.1, hat, segs=8, r2=0.05)
figure(px - 0.7, py - 0.1, '#2a5aa8', h=1.0, kneel=True, hat='#f4f0e0')  # Mary in blue
figure(px + 0.9, py - 0.25, '#7a4a28', h=1.2)                           # Joseph
y.beam((px + 1.1, py - 0.25, 0.2), (px + 1.15, py - 0.25, 1.4), (0.04, 0.04), WOOD)
figure(px - 1.1, py + 0.5, '#b8262f', h=1.1, hat='#f4f0e0')              # a shepherd
for (ax, ay) in ((px - 1.25, py - 0.55), (px + 1.2, py + 0.4)):          # sheep
    y.ball((ax, ay, 0.3), 0.22, '#f4f0e0', sub=1, s=(1.4, 1.0, 1.0))
    y.ball((ax + 0.28, ay, 0.38), 0.1, '#3a3a3a', sub=1)
    for sx in (-1, 1):
        for sy in (-1, 1):
            y.cyl((ax + sx * 0.12, ay + sy * 0.08, 0.1), 0.03, 0.2, '#3a3a3a', segs=4)
y.ball((px + 0.4, py + 0.55, 0.45), 0.3, '#8a5a3a', sub=1, s=(1.6, 0.9, 1.0))  # cow
y.ball((px + 0.85, py + 0.55, 0.62), 0.15, '#8a5a3a', sub=1)
for sx in (-1, 1):
    for sy in (-1, 1):
        y.cyl((px + 0.4 + sx * 0.2, py + 0.55 + sy * 0.1, 0.15), 0.04, 0.3, '#5a3a22', segs=4)
star(y, (px, py - 0.1, 3.8), 0.5, '#ffd45c')
y.box((px, py - 0.1, 3.3), (0.02, 0.02, 0.9), '#1a1512')
string(y, (px - 1.7, py - 1.2, 2.45), (px + 1.7, py - 1.2, 2.45), 14, 0.15)
y.ball((px - 1.4, py - 1.0, 1.9), 0.1, '#ffb561', 'Glow', sub=1)

# ---------- stars, lights and wreath on the house ----------
for i, xx in enumerate((14.5, 22.0, 29.5)):
    hang(y, (xx, -24.8, 1.85 if i != 1 else 1.7), 0.32 if i != 1 else 0.45, STAR_COLORS[i], 0.55 if i != 1 else 0.7)
hang(y, (HX + 14, -(HY + HH + 0.5), FH + 2.2), 0.6, '#ffd45c', 0.7)
hang(y, (HX + 6, -(HY + HH + 0.5), FH + 2.0), 0.35, '#ff5a4a', 0.6)
hang(y, (HX + 22, -(HY + HH + 0.5), FH + 2.0), 0.35, '#5aa8ff', 0.6)
for p, c in zip(L['palms'][:5], STAR_COLORS):
    hang(y, (p['x'] + 0.5, -(p['y'] + 0.5) + 0.0, 3.0), 0.28, c, 0.5)
string(y, (9.7, -24.75, 2.45), (34.3, -24.75, 2.45), 60, 0.22)
x0, x1, base = HX - 1.0, HX + HW + 1.0, FH + WH - 0.1
string(y, (x0, -(HY + HH + 1.0), base - 0.35), (x1, -(HY + HH + 1.0), base - 0.35), 70, 0.2)
for i in range(7):  # lanterns along the path
    yy_ = 27 + i * 1.0
    for sx in (-1, 1):
        lx = 22 + sx * 2.1
        y.cyl((lx, -yy_, 0.3), 0.03, 0.6, DARK, segs=5)
        y.box((lx, -yy_, 0.7), (0.18, 0.18, 0.26), '#ffb561', 'Glow', jitter=0.0)
        y.box((lx, -yy_, 0.88), (0.24, 0.24, 0.05), DARK)
wz = -22.08  # wreath on the front door
for k in range(14):
    a = k / 14 * math.tau
    y.ball((22 + math.cos(a) * 0.38, wz, 1.85 + math.sin(a) * 0.38), 0.1, '#1f6b3a', 'Leaf', sub=1)
    if k % 3 == 0:
        y.ball((22 + math.cos(a) * 0.38, wz - 0.05, 1.85 + math.sin(a) * 0.38), 0.05, '#e03a3a', sub=1)
y.box((22, wz - 0.06, 1.47), (0.2, 0.04, 0.12), '#b8262f', rz=0.0)

# ---------- the night sky ----------
sky = Builder('Sky')
for i in range(420):
    a, e = rnd.random() * math.tau, math.asin(rnd.uniform(0.04, 1.0))
    r = 85
    c = Vector((22 + math.cos(a) * math.cos(e) * r, -17 + math.sin(a) * math.cos(e) * r, math.sin(e) * r))
    d = Vector((22, -17, 0)) - c
    d.normalize()
    u = d.cross(Vector((0, 0, 1))).normalized()
    v = d.cross(u)
    s = rnd.uniform(0.12, 0.42) * (1.4 if rnd.random() < 0.05 else 1)
    col = rnd.choice(['#ffffff', '#cfe0ff', '#fff2c0'])
    sky.poly([tuple(c + u * s), tuple(c - u * s * 0.5 + v * s), tuple(c - u * s * 0.5 - v * s)], col, 'Glow', jitter=0.2, flip=True)
moon = Vector((-16, 52, 62))
dm = (Vector((22, -17, 0)) - moon).normalized()
def disc(b, c, d, r, color):
    rot = Vector(d).to_track_quat('Z', 'Y').to_matrix().to_4x4()
    res = bmesh.ops.create_cone(b.bm, cap_ends=True, cap_tris=False, segments=24, radius1=r, radius2=r, depth=0.3, matrix=Matrix.Translation(c) @ rot)
    b._paint(res['verts'], color, 'Glow', 0.0)


disc(sky, moon * 0.99, dm, 7.5, '#4a5a98')
disc(sky, moon, dm, 4.2, '#fff6d8')
objs = [y.build(), sky.build()]
print(stats(objs))
