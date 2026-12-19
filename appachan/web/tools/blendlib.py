# Helpers for building the game's 3D models in Blender (run through the Blender MCP with exec(open(path).read())).
# Everything is low poly and uses vertex colours, so a whole house is a handful of draw calls in the browser.
# Axes: Blender (x, y, z) is Babylon (x, z, y). So Blender y is the game's world z (grid y negated), z is up.
import bpy, bmesh, math, random, os
from mathutils import Vector, Matrix

ROOT = r"D:\AWS\unamed_aws_winter_hack_website\web"
OUT = ROOT + r"\public\models"
_rand = random.Random(7)


def srgb_to_linear(c):
    return c / 12.92 if c <= 0.04045 else ((c + 0.055) / 1.055) ** 2.4


def hexc(h):
    # Byte colour layers take sRGB values and hand Blender (and the glTF exporter) the linear ones, so no conversion here.
    h = h.lstrip('#')
    return tuple(int(h[i:i + 2], 16) / 255 for i in (0, 2, 4)) + (1.0,)


# ---------- textures painted in code, so no image files are needed ----------
def make_tex(name, size, fn):
    if name in bpy.data.images:
        return bpy.data.images[name]
    img = bpy.data.images.new(name, size, size, alpha=False)
    px = []
    for y in range(size):
        for x in range(size):
            r, g, b = fn(x / size, y / size, x, y)
            px += [srgb_to_linear(min(1, max(0, r))), srgb_to_linear(min(1, max(0, g))), srgb_to_linear(min(1, max(0, b))), 1.0]
    img.pixels.foreach_set(px)
    img.pack()
    return img


def noise(x, y, seed=0):
    n = math.sin(x * 127.1 + y * 311.7 + seed * 74.7) * 43758.5453
    return n - math.floor(n)


def vnoise(u, v, f, seed=0):
    """Smooth value noise, tiles every 1.0 when f is an integer."""
    x, y = u * f, v * f
    xi, yi = int(math.floor(x)), int(math.floor(y))
    fx, fy = x - xi, y - yi
    fx, fy = fx * fx * (3 - 2 * fx), fy * fy * (3 - 2 * fy)
    h = lambda a, b: noise(a % f, b % f, seed)
    return (h(xi, yi) * (1 - fx) + h(xi + 1, yi) * fx) * (1 - fy) + (h(xi, yi + 1) * (1 - fx) + h(xi + 1, yi + 1) * fx) * fy


def tex_plaster(u, v, x, y):
    n = vnoise(u, v, 8, 1) * 0.5 + vnoise(u, v, 32, 2) * 0.35 + noise(x, y) * 0.15
    s = 0.86 + n * 0.14
    return (0.93 * s, 0.86 * s, 0.70 * s)


def tex_oxide(u, v, x, y):
    n = vnoise(u, v, 6, 3) * 0.6 + noise(x, y, 5) * 0.4
    s = 0.62 + n * 0.5
    seam = 0.7 if (x % 64 < 2 or y % 64 < 2) else 1
    return (0.56 * s * seam, 0.2 * s * seam, 0.15 * s * seam)


def tex_planks(u, v, x, y):
    row = int(v * 6)
    shade = 0.8 + noise(row, 0, 9) * 0.35
    grain = vnoise(u * 0.5, v, 24, row) * 0.25
    edge = 0.55 if (y * 6 // 256 != (y + 2) * 6 // 256) else 1.0
    s = (shade - grain) * edge
    return (0.42 * s, 0.26 * s, 0.14 * s)


def tex_roof(u, v, x, y):
    rows = 8
    r = int(v * rows)
    fu = (u * 8 + (0.5 if r % 2 else 0)) % 1.0
    fv = (v * rows) % 1.0
    base = 0.75 + noise(int(u * 8 + (0.5 if r % 2 else 0)), r, 3) * 0.4
    shade = 0.45 + 0.55 * min(1, fv * 1.6) * (0.65 + 0.35 * math.sin(fu * math.pi))
    s = base * shade
    return (0.72 * s, 0.27 * s, 0.16 * s)


def tex_stone(u, v, x, y):
    rows = 4
    r = int(v * rows)
    fu = (u * 3 + (0.5 if r % 2 else 0)) % 1.0
    fv = (v * rows) % 1.0
    mortar = fu < 0.04 or fv < 0.06
    s = 0.62 + noise(int(u * 3 + (0.5 if r % 2 else 0)), r, 8) * 0.3 + noise(x, y, 4) * 0.08
    if mortar:
        return (0.3, 0.29, 0.26)
    return (0.62 * s, 0.6 * s, 0.54 * s)


def tex_tile(u, v, x, y):
    f = 4
    gx, gy = (u * f) % 1.0, (v * f) % 1.0
    grout = gx < 0.04 or gy < 0.04
    s = 0.88 + noise(int(u * f), int(v * f), 6) * 0.2
    return (0.4, 0.38, 0.33) if grout else (0.82 * s, 0.76 * s, 0.62 * s)


def tex_grass(u, v, x, y):
    n = vnoise(u, v, 16, 4) * 0.5 + vnoise(u, v, 64, 5) * 0.35 + noise(x, y, 2) * 0.15
    s = 0.5 + n * 0.8
    return (0.16 * s, 0.34 * s, 0.17 * s)


def tex_earth(u, v, x, y):
    n = vnoise(u, v, 12, 6) * 0.6 + noise(x, y, 7) * 0.4
    s = 0.6 + n * 0.6
    return (0.55 * s, 0.43 * s, 0.28 * s)


TEXTURES = {'plaster': tex_plaster, 'oxide': tex_oxide, 'planks': tex_planks, 'roof': tex_roof,
            'stone': tex_stone, 'tile': tex_tile, 'grass': tex_grass, 'earth': tex_earth}
# metres covered by one repeat of each texture
TEX_SCALE = {'plaster': 3.0, 'oxide': 3.0, 'planks': 2.0, 'roof': 2.4, 'stone': 2.4, 'tile': 2.0, 'grass': 6.0, 'earth': 3.0}


def get_mat(name):
    """'Pal' is the lit vertex-colour material, 'Glow' shines by itself, the rest are textured."""
    if name in bpy.data.materials:
        return bpy.data.materials[name]
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    nt = m.node_tree
    for n in list(nt.nodes):
        nt.nodes.remove(n)
    out = nt.nodes.new('ShaderNodeOutputMaterial')
    bsdf = nt.nodes.new('ShaderNodeBsdfPrincipled')
    bsdf.inputs['Roughness'].default_value = 0.85
    nt.links.new(bsdf.outputs['BSDF'], out.inputs['Surface'])
    attr = nt.nodes.new('ShaderNodeAttribute')
    attr.attribute_name = 'Col'
    color = attr.outputs['Color']
    if name in TEXTURES:
        tex = nt.nodes.new('ShaderNodeTexImage')
        tex.image = make_tex('tex_' + name, 256, TEXTURES[name])
        mix = nt.nodes.new('ShaderNodeMix')
        mix.data_type = 'RGBA'
        mix.blend_type = 'MULTIPLY'
        mix.inputs['Factor'].default_value = 1.0
        nt.links.new(tex.outputs['Color'], mix.inputs['A'])
        nt.links.new(color, mix.inputs['B'])
        color = mix.outputs['Result']
    nt.links.new(color, bsdf.inputs['Base Color'])
    if name == 'Glow':
        bsdf.inputs['Emission Strength'].default_value = 1.0
        nt.links.new(attr.outputs['Color'], bsdf.inputs['Emission Color'])
    if name in ('Leaf', 'Cloth', 'Glow'):
        m.use_backface_culling = False
    return m


class Builder:
    """Collects boxes, cylinders and so on into one mesh object, one material slot per material used."""

    def __init__(self, name):
        self.name = name
        self.bm = bmesh.new()
        self.col = self.bm.loops.layers.color.new('Col')
        self.uv = self.bm.loops.layers.uv.new('UVMap')
        self.slots = []

    def _slot(self, mat):
        if mat not in self.slots:
            self.slots.append(mat)
        return self.slots.index(mat)

    def _paint(self, verts, color, mat, jitter):
        faces = {f for v in verts for f in v.link_faces}
        idx = self._slot(mat)
        rgba = hexc(color) if isinstance(color, str) else color
        for f in faces:
            k = 1 + (_rand.random() - 0.5) * 2 * jitter
            c = (rgba[0] * k, rgba[1] * k, rgba[2] * k, 1.0)
            f.material_index = idx
            n = f.normal
            ax = max(range(3), key=lambda i: abs(n[i]))
            scale = TEX_SCALE.get(mat, 1.0)
            for l in f.loops:
                l[self.col] = c
                p = l.vert.co
                uv = (p.y, p.z) if ax == 0 else (p.x, p.z) if ax == 1 else (p.x, p.y)
                l[self.uv].uv = (uv[0] / scale, uv[1] / scale)
            f.smooth = False

    @staticmethod
    def _m(c, rz=0.0, rx=0.0, ry=0.0, s=(1, 1, 1)):
        m = Matrix.Translation(Vector(c)) @ Matrix.Rotation(rz, 4, 'Z') @ Matrix.Rotation(ry, 4, 'Y') @ Matrix.Rotation(rx, 4, 'X')
        return m @ Matrix.Diagonal((s[0], s[1], s[2], 1.0))

    def box(self, c, size, color, mat='Pal', rz=0.0, rx=0.0, ry=0.0, jitter=0.05):
        r = bmesh.ops.create_cube(self.bm, size=1.0, matrix=self._m(c, rz, rx, ry, size))
        self._paint(r['verts'], color, mat, jitter)

    def cyl(self, c, r, h, color, mat='Pal', segs=10, r2=None, rz=0.0, rx=0.0, ry=0.0, jitter=0.04, cap=True):
        r2 = r if r2 is None else r2
        res = bmesh.ops.create_cone(self.bm, cap_ends=cap, cap_tris=False, segments=segs, radius1=r, radius2=r2, depth=h,
                                    matrix=self._m(c, rz, rx, ry))
        self._paint(res['verts'], color, mat, jitter)

    def ball(self, c, r, color, mat='Pal', sub=1, s=(1, 1, 1), jitter=0.03):
        res = bmesh.ops.create_icosphere(self.bm, subdivisions=sub, radius=r, matrix=self._m(c, s=s))
        self._paint(res['verts'], color, mat, jitter)

    def poly(self, pts, color, mat='Pal', jitter=0.03, flip=False):
        vs = [self.bm.verts.new(Vector(p)) for p in pts]
        f = self.bm.faces.new(vs[::-1] if flip else vs)
        self._paint(vs, color, mat, jitter)
        return f

    def beam(self, a, b, thick, color, mat='Pal', jitter=0.04):
        a, b = Vector(a), Vector(b)
        d = b - a
        mid = (a + b) / 2
        rot = d.to_track_quat('X', 'Z').to_matrix().to_4x4()
        m = Matrix.Translation(mid) @ rot @ Matrix.Diagonal((d.length, thick[0], thick[1], 1.0))
        r = bmesh.ops.create_cube(self.bm, size=1.0, matrix=m)
        self._paint(r['verts'], color, mat, jitter)

    def build(self, location=(0, 0, 0), collection=None):
        me = bpy.data.meshes.new(self.name)
        bmesh.ops.remove_doubles(self.bm, verts=self.bm.verts, dist=0.0005)
        self.bm.to_mesh(me)
        self.bm.free()
        for mat in self.slots:
            me.materials.append(get_mat(mat))
        ob = bpy.data.objects.new(self.name, me)
        ob.location = location
        (collection or bpy.context.scene.collection).objects.link(ob)
        return ob


def clear():
    for ob in list(bpy.data.objects):
        bpy.data.objects.remove(ob, do_unlink=True)
    for me in list(bpy.data.meshes):
        bpy.data.meshes.remove(me)


def export(objects, name):
    """Writes the objects to public/models/<name>.glb and returns its size in KB."""
    os.makedirs(OUT, exist_ok=True)
    bpy.ops.object.select_all(action='DESELECT')
    for ob in objects:
        ob.select_set(True)
    bpy.context.view_layer.objects.active = objects[0]
    path = OUT + '\\' + name + '.glb'
    kw = dict(filepath=path, export_format='GLB', use_selection=True, export_apply=True, export_yup=True,
              export_cameras=False, export_lights=False, export_image_format='JPEG', export_jpeg_quality=80)
    try:
        bpy.ops.export_scene.gltf(**kw, export_vertex_color='NAME', export_vertex_color_name='Col')
    except TypeError:
        try:
            bpy.ops.export_scene.gltf(**kw, export_active_vertex_color_when_no_material=True)
        except TypeError:
            bpy.ops.export_scene.gltf(**kw)
    return os.path.getsize(path) // 1024


def stats(objects):
    tris = sum(sum(len(p.vertices) - 2 for p in ob.data.polygons) for ob in objects)
    return {'objects': len(objects), 'tris': tris}
