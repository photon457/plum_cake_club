# Builds the house structure from assets/layout.json: floors, walls, doors, windows, stairs, roofs, verandah.
# Run inside Blender with exec(open(...).read()). Leaves objects Shell0, Shell1, Roofs in the scene.
import json
exec(open(r"D:\AWS\unamed_aws_winter_hack_website\web\tools\blendlib.py").read())

L = json.load(open(ROOT + r"\assets\layout.json"))
MAP, OFF, FH, WH = L['map'], L['offset'], L['floorH'], L['wallH']
HX, HY, HW, HH = L['house']['x'], L['house']['y'], L['house']['w'], L['house']['h']
ST = L['stairs']
DOOR_H = 2.15


def P(gx, gy, up=0.0, level=0):
    """Grid position to Blender: x stays, y is the game's z (grid y negated), z is up."""
    return (gx - level * OFF, -gy, up + level * FH)


def cell(gx, gy):
    return MAP[int(gy)][int(gx)] if 0 <= int(gy) < len(MAP) and 0 <= int(gx) < len(MAP[0]) else '#'


# palette
CREAM, CREAM2, SKIRT, WOOD, DARK, BRASS = '#eadfc4', '#e3d3ac', '#6e2218', '#6e4424', '#43281a', '#c89a3c'
TEAL, GLASS, WARM = '#34503f', '#2a3a66', '#ffb561'

shell = [Builder('Shell0'), Builder('Shell1')]
roofs = Builder('Roofs')


def walls(level):
    b = shell[level]
    base = level * OFF
    z0 = level * FH
    for y in range(HY, HY + HH):
        x = HX
        while x < HX + HW:
            if MAP[y][base + x] != '#':
                x += 1
                continue
            run = 1
            while x + run < HX + HW and MAP[y][base + x + run] == '#':
                run += 1
            cx, cy = x + run / 2, y + 0.5
            b.box((cx, -cy, z0 + WH / 2), (run, 1, WH), CREAM, 'plaster')
            b.box((cx, -cy, z0 + 0.09), (run + 0.03, 1.03, 0.18), SKIRT)
            b.box((cx, -cy, z0 + WH - 0.06), (run + 0.03, 1.03, 0.12), WOOD)
            x += run


def floors():
    for level in (0, 1):
        b = shell[level]
        z = level * FH
        if level == 0:
            b.box((HX + HW / 2, -(HY + HH / 2), z - 0.05), (HW, HH, 0.1), '#ffffff', 'oxide', jitter=0.1)
            b.box((HX + 24, -(HY + 3.5), z + 0.004), (5, 6, 0.02), '#ffffff', 'tile', jitter=0.0)
            b.box((HX + 10, -(HY + 3.5), z + 0.004), (3, 6, 0.02), '#ffffff', 'tile', jitter=0.0)
            # verandah floor with a stone edge
            b.box((22, -(23.5), z - 0.05), (25, 3, 0.1), '#ffffff', 'oxide', jitter=0.1)
            b.box((22, -25.1, z + 0.02), (25.4, 0.3, 0.22), '#ffffff', 'stone', jitter=0.05)
            # steps up to the door
            for i in range(3):
                b.box((HX + 14, -(25.6 + i * 0.4), z + 0.14 - i * 0.06), (4.2 - i * 0.0, 0.4, 0.28 - i * 0.12 + 0.0), '#ffffff', 'stone')
    # first floor planks and plank ceiling under the roof are part of the slab, built in slab()


def slab():
    b = shell[1]
    hole = (ST['x'], ST['x'] + ST['length'], ST['y'], ST['y'] + ST['width'])
    parts = [(HX, HX + HW, HY, hole[2]), (HX, HX + HW, hole[3], HY + HH), (HX, hole[0], hole[2], hole[3]), (hole[1], HX + HW, hole[2], hole[3])]
    for x0, x1, y0, y1 in parts:
        b.box(((x0 + x1) / 2, -(y0 + y1) / 2, FH - 0.1), (x1 - x0, y1 - y0, 0.2), '#ffffff', 'planks', jitter=0.08)
    # ceiling under the roof, with beams
    b.box((HX + HW / 2, -(HY + HH / 2), FH + WH + 0.06), (HW, HH, 0.12), '#ffffff', 'planks', jitter=0.08)
    for i in range(0, HW + 1, 4):
        b.box((HX + i, -(HY + HH / 2), FH + WH - 0.06), (0.22, HH, 0.16), DARK)
    # a wooden belt round the outside at floor level
    for (cx, cy, sx, sy) in [(HX + HW / 2, -HY + 0.05, HW + 0.3, 0.3), (HX + HW / 2, -(HY + HH) - 0.05, HW + 0.3, 0.3),
                              (HX - 0.05, -(HY + HH / 2), 0.3, HH + 0.3), (HX + HW + 0.05, -(HY + HH / 2), 0.3, HH + 0.3)]:
        b.box((cx, cy, FH - 0.05), (sx, sy, 0.22), WOOD)


def door_frames():
    for d in L['doors']:
        b = shell[d['level']]
        z0 = d['level'] * FH
        cx, cy = d['x'] + 0.5, -(d['y'] + 0.5)
        along = d['wall'] == 'h'
        sx, sy = (1.0, 1.1) if along else (1.1, 1.0)
        b.box((cx, cy, z0 + (WH + DOOR_H) / 2), (1.0 if along else 1.0, 1.0, WH - DOOR_H), CREAM, 'plaster')
        b.box((cx, cy, z0 + DOOR_H + 0.05), (sx + 0.04, sy + 0.04, 0.12), DARK)
        for o in (-0.47, 0.47):
            b.box((cx + (o if along else 0), cy + (0 if along else o), z0 + DOOR_H / 2), (0.08 if along else 1.1, 1.1 if along else 0.08, DOOR_H), DARK)
        # a little carved crest over each door
        b.box((cx, cy, z0 + DOOR_H + 0.2), (sx * 0.7, sy * 0.7, 0.1), WOOD)


def windows():
    plan = [(0, 'n', [4, 9, 18, 24]), (0, 's', [3, 6, 9, 18, 21, 24]), (0, 'w', [4, 10, 15]), (0, 'e', [4, 10, 15]),
            (1, 'n', [4, 8, 13, 18, 24]), (1, 's', [3, 5, 23, 25]), (1, 'w', [4, 10, 15]), (1, 'e', [4, 10, 15])]
    n = 0
    for level, side, spots in plan:
        b = shell[level]
        z0 = level * FH
        for s in spots:
            lx, ly = {'n': (s, 0), 's': (s, HH - 1), 'w': (0, s), 'e': (HW - 1, s)}[side]
            if MAP[HY + ly][level * OFF + HX + lx] != '#':
                continue
            n += 1
            warm = n % 4 == 1
            cx, cy = HX + lx + 0.5, -(HY + ly + 0.5)
            nx, ny = {'n': (0, 1), 's': (0, -1), 'w': (-1, 0), 'e': (1, 0)}[side]
            px, py = cx + nx * 0.5, cy + ny * 0.5
            flat = nx == 0
            zc = z0 + 1.55
            rz = 0 if flat else math.pi / 2
            def at(along, out, up):
                return (px + (along if flat else 0) + nx * out, py + (0 if flat else along) + ny * out, zc + up)
            sz = (1.0, 0.1, 1.45) if flat else (0.1, 1.0, 1.45)
            b.box(at(0, 0.0, 0), (0.78, 0.05, 1.12) if flat else (0.05, 0.78, 1.12), WARM if warm else GLASS, 'Glow', jitter=0)
            b.box(at(0, 0.05, 0), (1.02, 0.08, 1.38) if flat else (0.08, 1.02, 1.38), DARK)
            b.box(at(0, 0.06, 0.0), (0.8, 0.02, 0.05) if flat else (0.02, 0.8, 0.05), DARK)
            for a in (-0.28, -0.1, 0.1, 0.28):  # the iron bars (kambi) in front of the glass
                b.box(at(a, 0.1, 0), (0.03, 0.03, 1.12) if flat else (0.03, 0.03, 1.12), '#1a1512')
            b.box(at(0, 0.12, -0.78), (1.2, 0.26, 0.07) if flat else (0.26, 1.2, 0.07), '#8a7a60', 'stone')  # sill
            # sun shade (chajja) with tiles
            b.box(at(0, 0.2, 0.82), (1.3, 0.55, 0.06) if flat else (0.55, 1.3, 0.06), '#ffffff', 'roof', jitter=0.1, rx=(0.25 * -ny if flat else 0), ry=(0.25 * nx if not flat else 0))
            for o in (-1, 1):  # shutters, swung open
                b.box(at(o * 0.68, 0.22, 0), (0.46, 0.04, 1.28) if flat else (0.04, 0.46, 1.28), TEAL, rz=o * 0.5 * (-1 if side in ('s', 'w') else 1) if flat else o * 0.5 * (1 if side == 'e' else -1))


def stairs():
    b = shell[0]
    n = 24
    rise, run = FH / n, ST['length'] / n
    cy = -(ST['y'] + ST['width'] / 2)
    for i in range(n):
        top = (i + 1) * rise
        b.box((ST['x'] + (i + 0.5) * run, cy, top / 2), (run + 0.005, ST['width'], top), '#ffffff', 'planks', jitter=0.1)
    for side in (-0.05, ST['width'] + 0.05):
        y = -(ST['y'] + side)
        a, c = (ST['x'], y, 0.95), (ST['x'] + ST['length'], y, FH + 0.95)
        b.beam(a, c, (0.07, 0.07), DARK)
        for i in range(0, 13):
            t = i / 12
            b.cyl((ST['x'] + t * ST['length'], y, t * FH + 0.45), 0.03, 0.9, WOOD, segs=6)
        for t in (0, 1):  # carved newel posts
            b.box((ST['x'] + t * ST['length'], y, t * FH + 0.55), (0.12, 0.12, 1.1), DARK)
            b.ball((ST['x'] + t * ST['length'], y, t * FH + 1.17), 0.09, BRASS)


def railings():
    b = shell[1]
    for y in range(len(MAP)):
        for x in range(OFF, OFF + 44):
            if MAP[y][x] != 'r':
                continue
            gx, gy = x - OFF + 0.5, y + 0.5
            balcony = y == HY + HH - 1
            for dx, dy in ((0, -1), (0, 1), (-1, 0), (1, 0)):
                nb = cell(x + dx, y + dy)
                if (nb != 'X') if balcony else (nb != '.'):  # no rail across the top of the stairs (D)
                    continue
                ex, ey = gx + dx * 0.46, -(gy + dy * 0.46)
                along = dx == 0
                size = (1, 0.07, 0.07) if along else (0.07, 1, 0.07)
                b.box((ex, ey, FH + 0.95), size, DARK)
                b.box((ex, ey, FH + 0.18), (size[0] * 1.0, size[1], 0.07) , DARK)
                for o in (-0.4, -0.2, 0, 0.2, 0.4):
                    b.cyl((ex + (o if along else 0), ey + (0 if along else o), FH + 0.55), 0.035, 0.75, WOOD, segs=6)
                b.box((ex + (0.5 if along else 0), ey + (0 if along else 0.5), FH + 0.55), (0.11, 0.11, 1.1), DARK)
                b.ball((ex + (0.5 if along else 0), ey + (0 if along else 0.5), FH + 1.16), 0.08, BRASS)


def verandah():
    b = shell[0]
    for px in L['pillars']:
        cx, cy = px + 0.5, -24.5
        b.box((cx, cy, 0.18), (0.55, 0.55, 0.36), '#ffffff', 'stone')
        b.cyl((cx, cy, 0.46), 0.22, 0.2, DARK, segs=8)
        b.cyl((cx, cy, 1.5), 0.15, 2.0, WOOD, segs=8)
        b.cyl((cx, cy, 2.42), 0.2, 0.16, DARK, segs=8)
        b.box((cx, cy, 2.56), (0.5, 0.5, 0.12), DARK)
        for o in (-1, 1):  # carved brackets
            b.box((cx + o * 0.3, cy, 2.36), (0.42, 0.08, 0.1), WOOD, ry=o * 0.7)
    b.box((22, -24.5, 2.64), (25.6, 0.22, 0.2), DARK)  # beam on top of the pillars
    # the lean-to roof (tiled) over the verandah
    r = roofs
    x0, x1 = 9.2, 34.8
    pts = [(x0, -21.9, 3.15), (x1, -21.9, 3.15), (x1, -25.6, 2.55), (x0, -25.6, 2.55)]
    r.poly(pts, '#ffffff', 'roof', jitter=0.08, flip=True)
    r.poly([(p[0], p[1], p[2] - 0.12) for p in pts], '#ffffff', 'planks', jitter=0.08)
    r.beam((x0, -25.6, 2.55), (x1, -25.6, 2.55), (0.2, 0.2), DARK)


def roof():
    r = roofs
    x0, x1 = HX - 1.0, HX + HW + 1.0
    yN, yS = -(HY - 1.0), -(HY + HH + 1.0)
    yM = (yN + yS) / 2
    base = FH + WH - 0.1
    inset = (yN - yS) / 2
    top = base + 3.6
    # lower skirt roof and upper roof, as a Kerala double roof
    def hip(x0, x1, yN, yS, base, top, inset):
        yM = (yN + yS) / 2
        faces = [[(x0, yS, base), (x1, yS, base), (x1 - inset, yM, top), (x0 + inset, yM, top)],
                 [(x1, yN, base), (x0, yN, base), (x0 + inset, yM, top), (x1 - inset, yM, top)],
                 [(x0, yN, base), (x0, yS, base), (x0 + inset, yM, top)],
                 [(x1, yS, base), (x1, yN, base), (x1 - inset, yM, top)]]
        for f in faces:
            r.poly(f, '#ffffff', 'roof', jitter=0.1, flip=True)
            r.poly([(p[0], p[1], p[2] - 0.14) for p in f], '#ffffff', 'planks', jitter=0.08)
    hip(x0, x1, yN, yS, base, top, inset)
    # ridge cap and finials
    r.beam((x0 + inset, yM, top + 0.08), (x1 - inset, yM, top + 0.08), (0.34, 0.2), '#7a2a1c')
    for x in (x0 + inset, x1 - inset):
        r.cyl((x, yM, top + 0.45), 0.09, 0.6, BRASS, segs=8, r2=0.03)
        r.ball((x, yM, top + 0.82), 0.1, BRASS)
    # eave boards
    r.beam((x0, yS, base), (x1, yS, base), (0.2, 0.2), DARK)
    r.beam((x0, yN, base), (x1, yN, base), (0.2, 0.2), DARK)
    r.beam((x0, yS, base), (x0, yN, base), (0.2, 0.2), DARK)
    r.beam((x1, yS, base), (x1, yN, base), (0.2, 0.2), DARK)
    # two small dormers (mukhappu) on the front slope
    for cx in (HX + 7, HX + 21):
        y = yS + 2.6
        z = base + 2.6 * 0.36
        r.box((cx, y + 0.4, z + 0.5), (1.5, 1.0, 1.0), CREAM, 'plaster')
        r.box((cx, y - 0.05, z + 0.45), (0.8, 0.06, 0.55), '#1a120d')
        for k in range(4):
            r.box((cx, y - 0.1, z + 0.25 + k * 0.12), (0.8, 0.05, 0.03), WOOD)
        a = (cx - 0.9, y - 0.2, z + 1.0), (cx + 0.9, y - 0.2, z + 1.0), (cx, y - 0.2, z + 1.65)
        r.poly([a[0], a[1], a[2]], '#8b3422', jitter=0.02, flip=True)
        r.beam((cx - 0.85, y + 0.5, z + 1.1), (cx, y + 0.5, z + 1.7), (0.1, 0.1), '#8b3422')
        r.beam((cx + 0.85, y + 0.5, z + 1.1), (cx, y + 0.5, z + 1.7), (0.1, 0.1), '#8b3422')
        r.box((cx, y + 0.5, z + 1.15), (1.9, 1.1, 0.08), '#ffffff', 'roof', jitter=0.1)


clear()
walls(0); walls(1); floors(); slab(); door_frames(); windows(); stairs(); railings(); verandah(); roof()
objs = [b.build() for b in (shell[0], shell[1], roofs)]
print(stats(objs))
