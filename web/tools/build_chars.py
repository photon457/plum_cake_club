# One modular character kit. Parts are separate objects so the game can swing arms and legs, and swap hair,
# clothes and accessories for customization. Skin, Top, Bottom, Hair and Accent are plain white materials that the
# game tints per player, so one set of meshes makes any look. Base height 1.6 m, facing +x, origin on the ground.
import math, random
exec(open(r"D:\AWS\unamed_aws_winter_hack_website\web\tools\blendlib.py").read())
W = '#ffffff'
made = []


def part(name, loc=(0, 0, 0)):
    b = Builder(name)
    return b, loc


def done(b, loc):
    made.append(b.build(location=loc))


# ---- body: torso, neck, head and the face ----
b, loc = part('ch_body')
b.cyl((0, 0, 1.12), 0.17, 0.5, W, 'Top', segs=10, r2=0.19)
b.cyl((0, 0, 0.9), 0.18, 0.1, W, 'Bottom', segs=10, r2=0.17)       # waist band
for s in (-1, 1):
    b.ball((0, s * 0.225, 1.31), 0.085, W, 'Top', sub=1)               # shoulders
b.cyl((0, 0, 1.43), 0.045, 0.1, W, 'Skin', segs=8)
b.ball((0, 0, 1.56), 0.125, W, 'Skin', sub=2, s=(0.95, 0.9, 1.02))
b.ball((0.115, 0, 1.53), 0.025, W, 'Skin', sub=1)                    # nose
for s in (-1, 1):
    b.ball((0.098, s * 0.047, 1.575), 0.027, '#ffffff', 'Pal', sub=1)   # eyes
    b.ball((0.118, s * 0.047, 1.575), 0.014, '#1b120e', 'Pal', sub=1)
    b.box((0.108, s * 0.047, 1.617), (0.012, 0.05, 0.012), W, 'Hair')    # eyebrows
    b.ball((0, s * 0.118, 1.55), 0.03, W, 'Skin', sub=1)              # ears
b.box((0.118, 0, 1.495), (0.012, 0.045, 0.012), '#7a3b34', 'Pal')     # mouth
done(b, loc)

# ---- arms: sleeve, forearm and hand; the origin is the shoulder ----
for name, s in (('ch_armL', -1), ('ch_armR', 1)):
    b, loc = part(name, (0, s * 0.245, 1.31))
    b.cyl((0, 0, -0.14), 0.062, 0.3, W, 'Top', segs=8, r2=0.055)
    b.cyl((0, 0, -0.38), 0.047, 0.26, W, 'Skin', segs=8, r2=0.04)
    b.ball((0, 0, -0.54), 0.055, W, 'Skin', sub=1)
    done(b, loc)

# ---- legs: trousers and a shoe; the origin is the hip ----
for name, s in (('ch_legL', -1), ('ch_legR', 1)):
    b, loc = part(name, (0, s * 0.1, 0.87))
    b.cyl((0, 0, -0.4), 0.092, 0.8, W, 'Bottom', segs=8, r2=0.066)
    b.box((0.06, 0, -0.82), (0.25, 0.13, 0.08), '#2a1d16', 'Pal')
    b.box((0.0, 0, -0.76), (0.13, 0.13, 0.06), W, 'Skin')
    done(b, loc)

# ---- lower garments, swapped in for customization ----
b, loc = part('ch_mundu')   # the mundu: white cloth with a gold kasavu border
b.cyl((0, 0, 0.5), 0.2, 0.85, W, 'Bottom', segs=12, r2=0.17)
b.cyl((0, 0, 0.11), 0.255, 0.07, '#d4a640', 'Pal', segs=12, r2=0.25)
b.cyl((0, 0, 0.9), 0.185, 0.07, W, 'Bottom', segs=12, r2=0.2)      # tucked-in folds
b.box((0.18, 0, 0.7), (0.05, 0.14, 0.35), W, 'Bottom')
done(b, loc)
b, loc = part('ch_lungi')   # checked lungi, shorter
b.cyl((0, 0, 0.52), 0.2, 0.7, W, 'Bottom', segs=12, r2=0.18)
for z in (0.3, 0.45, 0.6, 0.75):
    b.cyl((0, 0, z), 0.215 - (z - 0.2) * 0.04, 0.02, '#ffffff', 'Accent', segs=12)
done(b, loc)
b, loc = part('ch_skirt')   # a frock or pavada
b.cyl((0, 0, 0.62), 0.17, 0.52, W, 'Bottom', segs=12, r2=0.33)
b.cyl((0, 0, 0.37), 0.33, 0.04, '#d4a640', 'Pal', segs=12, r2=0.335)
done(b, loc)
b, loc = part('ch_saree')   # a saree with a gold border and a pallu over the shoulder
b.cyl((0, 0, 0.48), 0.2, 0.85, W, 'Bottom', segs=12, r2=0.27)
b.cyl((0, 0, 0.1), 0.275, 0.05, '#d4a640', 'Pal', segs=12, r2=0.27)
b.beam((-0.06, -0.13, 1.35), (0.09, 0.12, 0.88), (0.02, 0.25), W, 'Accent')
b.beam((-0.07, -0.13, 1.33), (-0.07, -0.2, 0.7), (0.04, 0.2), W, 'Accent')
b.beam((0.1, 0.12, 0.88), (0.12, 0.12, 0.62), (0.02, 0.2), '#d4a640', 'Pal')
done(b, loc)

# ---- hair styles ----
def hair_cap(b, back=0.0):
    b.ball((-0.022, 0, 1.6), 0.138, W, 'Hair', sub=2, s=(0.97, 0.97, 0.72))
    b.ball((-0.045, 0, 1.56), 0.128, W, 'Hair', sub=1, s=(0.9, 1.0, 0.95))


b, loc = part('ch_hair_short'); hair_cap(b); done(b, loc)
b, loc = part('ch_hair_long'); hair_cap(b)
b.box((-0.085, 0, 1.4), (0.06, 0.25, 0.4), W, 'Hair')
for s in (-1, 1):
    b.box((-0.03, s * 0.12, 1.47), (0.07, 0.04, 0.26), W, 'Hair')
done(b, loc)
b, loc = part('ch_hair_bun'); hair_cap(b)
b.ball((-0.14, 0, 1.64), 0.075, W, 'Hair', sub=1)
done(b, loc)
b, loc = part('ch_hair_curly')
for i in range(14):
    a, e = i * 2.4, 0.2 + (i % 5) * 0.2
    b.ball((-0.03 + math.cos(a) * 0.1 * math.cos(e), math.sin(a) * 0.11 * math.cos(e), 1.58 + math.sin(e) * 0.11), 0.065, W, 'Hair', sub=1)
done(b, loc)
b, loc = part('ch_hair_side')   # a neat side parting
hair_cap(b)
b.box((0.04, 0.07, 1.665), (0.12, 0.05, 0.02), W, 'Hair')
done(b, loc)

# ---- accessories ----
b, loc = part('ch_santa')       # a Christmas cap
b.cyl((-0.03, 0, 1.69), 0.125, 0.18, '#c9303a', 'Pal', segs=10, r2=0.05, rx=0.0)
b.cyl((-0.01, 0, 1.63), 0.14, 0.05, '#ffffff', 'Pal', segs=10)
b.ball((-0.12, 0, 1.73), 0.045, '#ffffff', 'Pal', sub=1)
done(b, loc)
b, loc = part('ch_glasses')
for s in (-1, 1):
    b.cyl((0.12, s * 0.047, 1.575), 0.033, 0.006, '#222222', 'Pal', segs=10, ry=math.pi / 2)
b.box((0.125, 0, 1.58), (0.006, 0.03, 0.006), '#222222', 'Pal')
done(b, loc)
b, loc = part('ch_moustache')
b.box((0.122, 0, 1.512), (0.02, 0.085, 0.017), W, 'Hair')
done(b, loc)
b, loc = part('ch_beard')
b.ball((0.07, 0, 1.47), 0.075, W, 'Hair', sub=1, s=(0.9, 1.0, 1.0))
b.box((0.12, 0, 1.512), (0.02, 0.085, 0.017), W, 'Hair')
done(b, loc)
b, loc = part('ch_bindi')
b.ball((0.123, 0, 1.6), 0.012, '#c01830', 'Pal', sub=1)
done(b, loc)
b, loc = part('ch_flowers')     # jasmine (mulla) garland in the hair
for i in range(9):
    a = -1.2 + i * 0.3
    b.ball((-0.09 + math.cos(a) * 0.02, math.sin(a) * 0.12, 1.62 - abs(a) * 0.04), 0.022, '#ffffff', 'Pal', sub=1)
done(b, loc)
b, loc = part('ch_headband')
b.cyl((0, 0, 1.64), 0.133, 0.03, W, 'Accent', segs=12)
done(b, loc)
b, loc = part('ch_shawl')       # a thorthu (towel) over the shoulder
b.beam((-0.05, -0.19, 1.38), (0.12, 0.12, 0.98), (0.03, 0.09), W, 'Accent')
b.beam((-0.07, -0.19, 1.36), (-0.07, -0.19, 0.95), (0.05, 0.08), W, 'Accent')
done(b, loc)
b, loc = part('ch_chain')       # a gold chain with a cross
b.cyl((0.0, 0, 1.38), 0.1, 0.012, '#d4a640', 'Pal', segs=10)
b.box((0.15, 0, 1.28), (0.012, 0.03, 0.07), '#d4a640', 'Pal')
b.box((0.15, 0, 1.3), (0.012, 0.055, 0.015), '#d4a640', 'Pal')
done(b, loc)
b, loc = part('ch_candle')      # the candle held in the hand: its base is the origin
b.cyl((0, 0, 0.0), 0.035, 0.015, '#c89a3c', 'Pal', segs=8, r2=0.05)
b.cyl((0, 0, 0.07), 0.02, 0.13, '#f4ecd2', 'Pal', segs=8)
done(b, loc)

print(stats(made), [o.name for o in made])
