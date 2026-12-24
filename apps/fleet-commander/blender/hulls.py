# Every hull of both sides, built in Blender from its drawing sheet (src/view/sheets.ts) and written to
# public/ships/<id>.glb, where the battle and ships.html pick it up in place of the sheet-built pieces
# (src/view/hull-glb.ts). Run through the queue, never on the office Mac:
#
#   bun scripts/hulls.ts [kind...]          (from apps/fleet-commander; queues itself on the builder Mac)
#
# Args after `--`: the sheets as JSON (scripts/hulls.ts writes them), the GLB folder, the shots folder.
#
# Two design languages, one per side:
#   The navy (Duskwing) builds clean wedges: pale blue-grey armour with chamfered edges, a deep-blue edge band and
#   chevrons on the bow, ruled panel lines, gunmetal fittings, square drive bells burning white-blue, warm windows.
#   The Liberation (Lumidian) welds what it has: black-iron girders and ribs, rust and salvage-grey plate bay by bay
#   (some bays left open), ochre tanks, hazard stripes on the ram, daubed red, round drives burning orange.
#
# Each GLB holds two objects: `near` (every piece) and `far` (the silhouette's pieces, cut coarse, under half the
# triangles), in the sheet's frame and metres: x along the hull (+x is the nose), y up, z across. Materials are named
# for what they are; a name starting `glow-` is lit (emissive), and the page keeps those lit in the holo look.
# Blender's frame is z up; the exporter turns it back to y up, so a point goes in as (x, -z, y).
import json
import math
import os
import random
import sys

import bmesh
import bpy
from mathutils import Matrix, Vector
from mathutils.geometry import tessellate_polygon

ARGS = sys.argv[sys.argv.index("--") + 1:] if "--" in sys.argv else []
SHEETS, OUT, SHOTS = ARGS[0], ARGS[1], ARGS[2]


def V(x, y, z):
    return Vector((x, y, z))


def clamp(v, a, b):
    return max(a, min(b, v))


# --- materials -------------------------------------------------------------------------------------------------------
# (sRGB, roughness, metallic); glows are (sRGB, strength).
LOOK = {
    "navy": {
        "hull": ((0xB7, 0xBF, 0xCB), 0.5, 0.25), "plate": ((0x9C, 0xA5, 0xB2), 0.55, 0.2),
        "dark": ((0x3A, 0x41, 0x4C), 0.6, 0.3), "accent": ((0x22, 0x4C, 0xA0), 0.45, 0.15),
        "trim": ((0xE4, 0xE8, 0xEE), 0.45, 0.1),
    },
    "rim": {
        "rust": ((0x80, 0x4C, 0x2C), 0.82, 0.2), "ochre": ((0xB4, 0x80, 0x3A), 0.72, 0.15),
        "iron": ((0x36, 0x2E, 0x28), 0.78, 0.3), "plate": ((0x6A, 0x63, 0x5A), 0.72, 0.25),
        "accent": ((0x93, 0x24, 0x18), 0.62, 0.2),
    },
}
GLOW = {
    "glow-engine": ((0xB4, 0xE2, 0xFF), 9.0), "glow-window": ((0xFF, 0xEC, 0xC4), 4.0),
    "glow-red": ((0xFF, 0x2E, 0x2E), 7.0), "glow-green": ((0x3A, 0xFF, 0x86), 7.0), "glow-white": ((0xF4, 0xF8, 0xFF), 7.0),
    "glow-fire": ((0xFF, 0x96, 0x3C), 9.0), "glow-lamp": ((0xFF, 0xCF, 0x8A), 4.0),
}


def linear(c):
    c /= 255
    return c / 12.92 if c <= 0.04045 else ((c + 0.055) / 1.055) ** 2.4


def material(name, rgb, rough=0.5, metal=0.0, glow=0.0):
    m = bpy.data.materials.get(name)
    if m:
        return m
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    m.use_backface_culling = False
    col = (linear(rgb[0]), linear(rgb[1]), linear(rgb[2]), 1)
    b = m.node_tree.nodes.get("Principled BSDF")
    if b:
        b.inputs["Base Color"].default_value = col if not glow else (0.02, 0.02, 0.02, 1)
        b.inputs["Roughness"].default_value = rough
        b.inputs["Metallic"].default_value = metal
        if glow:
            b.inputs["Emission Color"].default_value = col
            b.inputs["Emission Strength"].default_value = glow
    m.diffuse_color = col
    return m


def materials(side):
    out = {}
    for k, (rgb, rough, metal) in LOOK[side].items():
        out[k] = material(f"{side}-{k}", rgb, rough, metal)
    for k, (rgb, glow) in GLOW.items():
        out[k] = material(k, rgb, glow=glow)
    return out


# --- a piece while it is built: faces in the sheet's frame, each with its material -------------------------------------
class Mesh:
    def __init__(self, weld=False, bevel=0.0, smooth=False):
        self.v, self.f, self.m, self.s = [], [], [], []
        self.weld, self.bevel, self.smooth = weld, bevel, smooth

    def put(self, verts, faces, mat, at=None, smooth=None):
        b = len(self.v)
        for p in verts:
            self.v.append((at @ Vector(p)) if at is not None else Vector(p))
        for f in faces:
            self.f.append([b + i for i in f])
            self.m.append(mat)
            self.s.append(self.smooth if smooth is None else smooth)
        return self

    def tris(self):
        return sum(len(f) - 2 for f in self.f)


def place(at, rot=None):
    m = Matrix.Translation(Vector(at))
    return m @ rot if rot is not None else m


def rot_x(a):
    return Matrix.Rotation(a, 4, "X")


def rot_y(a):
    return Matrix.Rotation(a, 4, "Y")


def rot_z(a):
    return Matrix.Rotation(a, 4, "Z")


def along(a, b, up=V(0, 1, 0)):
    """The frame with its x from a toward b and its y as near `up` as the run allows, set at a; and the run's length."""
    d = b - a
    n = d.length
    x = d / n if n > 1e-9 else V(1, 0, 0)
    z = x.cross(up)
    if z.length < 1e-6:
        z = x.cross(V(0, 0, 1)) if abs(x.z) < 0.9 else x.cross(V(1, 0, 0))
    z.normalize()
    y = z.cross(x)
    return Matrix(((x.x, y.x, z.x, a.x), (x.y, y.y, z.y, a.y), (x.z, y.z, z.z, a.z), (0, 0, 0, 1))), n


def to_x(axis):
    """A rotation taking local +y (the axis primitives are built round) to `axis`."""
    return Vector((0, 1, 0)).rotation_difference(Vector(axis).normalized()).to_matrix().to_4x4()


# --- primitives ------------------------------------------------------------------------------------------------------
def box(M, mat, at, size, rot=None, taper=1.0):
    """A box `size` (x, y, z) centred at `at`; `taper` shrinks its top face's x and z."""
    hx, hy, hz = size[0] / 2, size[1] / 2, size[2] / 2
    t = taper
    v = [(-hx, -hy, -hz), (hx, -hy, -hz), (hx, -hy, hz), (-hx, -hy, hz),
         (-hx * t, hy, -hz * t), (hx * t, hy, -hz * t), (hx * t, hy, hz * t), (-hx * t, hy, hz * t)]
    f = [(0, 1, 2, 3), (4, 7, 6, 5), (0, 4, 5, 1), (1, 5, 6, 2), (2, 6, 7, 3), (3, 7, 4, 0)]
    return M.put(v, f, mat, place(at, rot))


def beam(M, mat, a, b, w, h, up=V(0, 1, 0)):
    """A box from a to b, `w` across and `h` high."""
    m, n = along(Vector(a), Vector(b), up)
    return M.put(*_box_raw(n, h, w, n / 2), mat, m)


def _box_raw(sx, sy, sz, ox=0.0):
    hx, hy, hz = sx / 2, sy / 2, sz / 2
    v = [(ox - hx, -hy, -hz), (ox + hx, -hy, -hz), (ox + hx, -hy, hz), (ox - hx, -hy, hz),
         (ox - hx, hy, -hz), (ox + hx, hy, -hz), (ox + hx, hy, hz), (ox - hx, hy, hz)]
    f = [(0, 1, 2, 3), (4, 7, 6, 5), (0, 4, 5, 1), (1, 5, 6, 2), (2, 6, 7, 3), (3, 7, 4, 0)]
    return v, f


def cyl(M, mat, a, b, r, seg=12, r2=None, cap=True, smooth=True):
    """A cylinder (a frustum when r2 is given) from a to b."""
    a, b = Vector(a), Vector(b)
    m, n = along(a, b)
    r2 = r if r2 is None else r2
    v = []
    for k, (x, rr) in enumerate(((0, r), (n, r2))):
        for i in range(seg):
            t = (i / seg) * math.tau
            v.append((x, math.cos(t) * rr, math.sin(t) * rr))
    f = [(i, (i + 1) % seg, seg + (i + 1) % seg, seg + i) for i in range(seg)]
    M.put(v, f, mat, m, smooth=smooth)
    if cap:
        M.put(v[:seg], [tuple(range(seg))], mat, m, smooth=False)
        M.put(v[seg:], [tuple(range(seg))], mat, m, smooth=False)
    return M


def disc(M, mat, at, r, axis, seg=12):
    """A flat disc facing along `axis`."""
    v = [(math.cos(i / seg * math.tau) * r, 0, math.sin(i / seg * math.tau) * r) for i in range(seg)]
    return M.put(v, [tuple(range(seg))], mat, place(at, to_x(axis)), smooth=False)


def torus(M, mat, at, R, r, axis=(0, 1, 0), seg=16, rseg=4):
    """A ring of radius R round `axis`, its tube r thick."""
    v, f = [], []
    for i in range(seg):
        t = i / seg * math.tau
        for j in range(rseg):
            p = j / rseg * math.tau
            rr = R + math.cos(p) * r
            v.append((math.cos(t) * rr, math.sin(p) * r, math.sin(t) * rr))
    for i in range(seg):
        for j in range(rseg):
            a, b = i * rseg + j, i * rseg + (j + 1) % rseg
            c, d = ((i + 1) % seg) * rseg + (j + 1) % rseg, ((i + 1) % seg) * rseg + j
            f.append((a, b, c, d))
    return M.put(v, f, mat, place(at, to_x(axis)), smooth=True)


def dome(M, mat, at, r, rot=None, seg=12, rings=4, squash=1.0, closed=True):
    """A half sphere standing on its flat face (local +y up)."""
    v = [(0, r * squash, 0)]
    for k in range(rings, 0, -1):
        p = (k / rings) * (math.pi / 2)
        for i in range(seg):
            t = i / seg * math.tau
            v.append((math.cos(t) * math.sin(p) * r, math.cos(p) * r * squash, math.sin(t) * math.sin(p) * r))
    f = [(0, 1 + (i + 1) % seg, 1 + i) for i in range(seg)]
    for k in range(rings - 1):
        a, b = 1 + k * seg, 1 + (k + 1) * seg
        f += [(a + i, a + (i + 1) % seg, b + (i + 1) % seg, b + i) for i in range(seg)]
    M.put(v, f, mat, place(at, rot), smooth=True)
    if closed:
        M.put(v[-seg:], [tuple(range(seg))], mat, place(at, rot), smooth=False)
    return M


def sphere(M, mat, at, r, seg=10, rings=6):
    v = [(0, r, 0)]
    for k in range(1, rings):
        p = k / rings * math.pi
        for i in range(seg):
            t = i / seg * math.tau
            v.append((math.cos(t) * math.sin(p) * r, math.cos(p) * r, math.sin(t) * math.sin(p) * r))
    v.append((0, -r, 0))
    last = len(v) - 1
    f = [(0, 1 + (i + 1) % seg, 1 + i) for i in range(seg)]
    for k in range(rings - 2):
        a, b = 1 + k * seg, 1 + (k + 1) * seg
        f += [(a + i, a + (i + 1) % seg, b + (i + 1) % seg, b + i) for i in range(seg)]
    a = 1 + (rings - 2) * seg
    f += [(a + i, a + (i + 1) % seg, last) for i in range(seg)]
    return M.put(v, f, mat, place(at), smooth=True)


def lathe(M, mat, prof, at, rot=None, seg=20):
    """A surface of revolution round local +y through `prof`, a list of (radius, height)."""
    v, f = [], []
    for r, y in prof:
        for i in range(seg):
            t = i / seg * math.tau
            v.append((math.cos(t) * r, y, math.sin(t) * r))
    for k in range(len(prof) - 1):
        a, b = k * seg, (k + 1) * seg
        f += [(a + i, a + (i + 1) % seg, b + (i + 1) % seg, b + i) for i in range(seg)]
    return M.put(v, f, mat, place(at, rot), smooth=True)


def prism(M, mat, prof, z0, z1, at=None):
    """A side profile (x, y points, closed, convex) pushed across from z0 to z1."""
    n = len(prof)
    v = [(x, y, z0) for x, y in prof] + [(x, y, z1) for x, y in prof]
    f = [tuple(range(n)), tuple(range(2 * n - 1, n - 1, -1))]
    f += [(i, (i + 1) % n, n + (i + 1) % n, n + i) for i in range(n)]
    return M.put(v, f, mat, at)


def octa(M, mat, at, r):
    v = [(r, 0, 0), (-r, 0, 0), (0, r, 0), (0, -r, 0), (0, 0, r), (0, 0, -r)]
    f = [(0, 2, 4), (4, 2, 1), (1, 2, 5), (5, 2, 0), (0, 4, 3), (4, 1, 3), (1, 5, 3), (5, 0, 3)]
    return M.put(v, f, mat, place(at))


def station_point(st, i, sides):
    x, half, top, bottom = st
    a = (i / sides) * math.tau
    s = math.sin(a)
    return V(x, s * (top if s >= 0 else bottom), math.cos(a) * half)


def loft(M, mat, stations, sides, drop=0.0):
    """A body lofted through its stations along x (stern first), `sides` faces round, its ends closed."""
    v, f = [], []
    for st in stations:
        for i in range(sides):
            v.append(station_point(st, i, sides) - V(0, drop, 0))
    for k in range(len(stations) - 1):
        a, b = k * sides, (k + 1) * sides
        f += [(a + i, a + (i + 1) % sides, b + (i + 1) % sides, b + i) for i in range(sides)]
    M.put(v, f, mat)
    last = (len(stations) - 1) * sides
    M.put(v[:sides], [tuple(range(sides))], mat, smooth=False)
    M.put(v[last:], [tuple(range(sides))], mat, smooth=False)
    return M


# --- the navy's wedges -----------------------------------------------------------------------------------------------
class Wedge:
    """A wedge hull's shape, read off its sheet: how wide it is at x, and where its deck and keel are at (x, z)."""

    def __init__(self, s):
        self.s, self.plan = s, s["plan"]
        self.nose, self.stern = self.plan[0][0], self.plan[-1][0]

    def rise(self, x):
        return clamp((self.nose - x) / (self.nose - self.s["roofFullAt"]), 0, 1)

    def half(self, x):
        z = 0.0
        for (x1, z1), (x2, z2) in zip(self.plan, self.plan[1:]):
            if x < min(x1, x2) or x > max(x1, x2) or x1 == x2:
                continue
            z = max(z, z1 + (x - x1) / (x2 - x1) * (z2 - z1))
        return z

    def share(self, x, z):
        h = self.half(x)
        return clamp(1 - abs(z) / h, 0, 1) if h > 0 else 0

    def deck(self, x, z):
        return self.s["edge"] / 2 + self.s["roof"] * self.rise(x) * self.share(x, z)

    def keel(self, x, z):
        return -self.s["edge"] / 2 - self.s["keel"] * self.rise(x) * self.share(x, z)

    def fall(self, x):
        h = self.half(x)
        return self.s["roof"] * self.rise(x) / h if h > 0 else 0

    def tilt(self, x, z):
        return rot_x(math.copysign(math.atan(self.fall(x)), z) if z else 0)


def open_belly(edge_p, edge_q, keel_q, keel_p, d, side, n=16):
    """One side of the belly between plan points p (fore) and q, left open where the launch drum goes through it."""
    arc = []
    for i in range(n + 1):
        a = math.pi * (1 - i / n)
        x, z = d["x"] + math.cos(a) * d["radius"], math.sin(a) * d["radius"]
        k = (x - edge_q[0]) / (edge_p[0] - edge_q[0])
        mid = keel_q[1] + (keel_p[1] - keel_q[1]) * k
        wide = abs(edge_q[2] + (edge_p[2] - edge_q[2]) * k)
        arc.append((x, mid + (edge_q[1] - mid) * (z / wide), z * side))
    at = lambda e: math.atan2(abs(e[2]), e[0] - d["x"])
    m = round(n * (1 - (at(edge_p) + at(edge_q)) / 2 / math.pi))
    out = [(keel_q, edge_q, arc[0]), (arc[m], edge_q, edge_p)]
    out += [(arc[i], arc[i + 1], edge_q if i < m else edge_p) for i in range(n)]
    if (Vector(edge_p) - Vector(keel_p)).length > 1e-6:
        out.append((arc[n], edge_p, keel_p))
    return out


def tubes_of(t):
    """Each tube's mouth, (x, z): the rings round the drum's axis (`tubesOf` in src/view/launch-gear.ts)."""
    return [(t["x"] + math.cos((i + 0.5) / r["count"] * math.tau) * r["radius"], math.sin((i + 0.5) / r["count"] * math.tau) * r["radius"])
            for r in t["rings"] for i in range(r["count"])]


def launch_drum(s):
    """The launch tubes: a drum let into the belly, a round mouth for each tube in its plate, a ring of light round each
    mouth and another up at the tube's closed end."""
    M, t = Mesh(), s["tubes"]
    at, top, R, y = (t["x"], 0, 0), -s["edge"] / 2, t["radius"], t["mouth"]
    lathe(M, "hull", [(R, y + 6), (R, top)], at, seg=40)
    lathe(M, "accent", [(R - 6, y), (R, y + 6)], at, seg=40)
    lathe(M, "accent", [(R + 1.5, y + 16), (R + 1.5, y + 22)], at, seg=40)
    ring = lambda x, z, r, n: [V(x + math.cos(i / n * math.tau) * r, y, z + math.sin(i / n * math.tau) * r) for i in range(n)]
    loops = [ring(t["x"], 0, R - 6, 40)] + [ring(x, z, t["bore"], 20) for x, z in tubes_of(t)]
    # tessellate_polygon works in the plane it finds; the points here are flat in y.
    flat = [[Vector((p.x, p.z, 0)) for p in loop] for loop in loops]
    M.put([p for loop in loops for p in loop], [tuple(f) for f in tessellate_polygon(flat)], "plate", smooth=False)
    for x, z in tubes_of(t):
        lathe(M, "dark", [(t["bore"], y), (t["bore"], t["breech"])], (x, 0, z), seg=20)
        disc(M, "dark", (x, t["breech"], z), t["bore"], (0, 1, 0), 20)
        torus(M, "dark", (x, y, z), t["bore"] + 6, 3, (0, 1, 0), 20, 4)
        torus(M, "glow-window", (x, y - 1, z), t["bore"] + 2, 1.6, (0, 1, 0), 20, 4)
        torus(M, "glow-window", (x, t["breech"] - 2, z), t["bore"] * 0.7, 1.6, (0, 1, 0), 16, 4)
    return M


def wedge_hull(s, w, lo=False):
    """The slab: the plan at the edge's thickness, roofed up to the spine and keeled down under it; the edge band in
    the side's colour, chamfered where the deck meets it."""
    M = Mesh(weld=True, bevel=0 if lo else s["edge"] * 0.28)
    e = s["edge"] / 2
    for side in (1, -1):
        for p, q in zip(w.plan, w.plan[1:]):
            top = lambda r: (r[0], e, r[1] * side)
            bot = lambda r: (r[0], -e, r[1] * side)
            ridge = lambda r: (r[0], w.deck(r[0], 0), 0)
            keel = lambda r: (r[0], w.keel(r[0], 0), 0)
            quads = [((top(p), top(q), ridge(q), ridge(p)), "hull"), ((bot(p), bot(q), keel(q), keel(p)), "plate")]
            if p[1] > 0 or q[1] > 0:
                quads.append(((top(p), top(q), bot(q), bot(p)), "accent"))
            d = None if lo else s.get("tubes")
            if d and q[0] < d["x"] < p[0]:
                quads.pop(1)
                for t in open_belly(bot(p), bot(q), keel(q), keel(p), d, side):
                    M.put(t, [(0, 1, 2)], "plate", smooth=False)
            for quad, mat in quads:
                pts = []
                for c in quad:
                    if not pts or (Vector(c) - Vector(pts[-1])).length > 1e-6:
                        pts.append(c)
                if len(pts) > 2 and (Vector(pts[0]) - Vector(pts[-1])).length < 1e-6:
                    pts.pop()
                if len(pts) >= 3:
                    M.put(pts, [tuple(range(len(pts)))], mat, smooth=False)
    return M


def deck_ribbon(M, mat, w, a, b, wide, lift=0.6, n=8):
    """A strip laid on the deck from plan point a to b (x, z), `wide` across: livery and panel lines."""
    a, b = Vector((a[0], a[1])), Vector((b[0], b[1]))
    d = b - a
    if d.length < 1e-6:
        return M
    p = Vector((-d.y, d.x)).normalized() * (wide / 2)
    v = []
    for i in range(n + 1):
        c = a + d * (i / n)
        for q in (c + p, c - p):
            v.append((q.x, w.deck(q.x, q.y) + lift, q.y))
    f = [(2 * i, 2 * i + 1, 2 * i + 3, 2 * i + 2) for i in range(n)]
    return M.put(v, f, mat, smooth=False)


def keel_ribbon(M, mat, w, a, b, wide, n=8):
    a, b = Vector(a), Vector(b)
    d = b - a
    p = Vector((-d.y, d.x)).normalized() * (wide / 2)
    v = []
    for i in range(n + 1):
        c = a + d * (i / n)
        for q in (c + p, c - p):
            v.append((q.x, w.keel(q.x, q.y) - 0.6, q.y))
    return M.put(v, [(2 * i, 2 * i + 1, 2 * i + 3, 2 * i + 2) for i in range(n)], mat, smooth=False)


def livery(s, w, rand):
    """The navy's marks: a deep-blue chevron across the bow, a white spine line, ruled panel lines over the deck and
    the keel's strakes. They are what reads as the navy from the top-down camera."""
    M = Mesh()
    L = w.nose - w.stern
    # A chevron pointing at the nose, the bold one in the side's blue and a thin white one behind it.
    for back, wide, mat in ((0.12, 0.04, "accent"), (0.175, 0.012, "trim")):
        x0 = w.nose - L * back
        xe = x0 - L * 0.2
        for side in (1, -1):
            deck_ribbon(M, mat, w, (x0, 0), (xe, side * (w.half(xe) - L * wide * 0.7)), L * wide, lift=0.8 + wide * 20, n=12)
    deck_ribbon(M, "trim", w, (w.nose - L * 0.06, 0), (w.stern + L * 0.12, 0), L * 0.006, lift=0.9, n=16)
    # Panel lines: across the deck at a pitch, and down it at fixed shares of the half beam.
    pitch = L / 11
    x = w.stern + pitch * 0.7
    while x < w.nose - pitch * 0.6:
        h = w.half(x) * 0.93
        if h > L * 0.02:
            deck_ribbon(M, "dark", w, (x, -h), (x, h), L * 0.0025, lift=0.5, n=8)
        x += pitch * (0.8 + rand.random() * 0.4)
    for share in (0.35, 0.68):
        for side in (1, -1):
            pts = []
            for i in range(9):
                xx = w.stern + 20 + (w.nose - w.stern - 60) * i / 8
                if w.half(xx) > L * 0.03:
                    pts.append((xx, side * w.half(xx) * share))
            for a, b in zip(pts, pts[1:]):
                deck_ribbon(M, "dark", w, a, b, L * 0.0025, lift=0.5, n=2)
    for share in (0.0, 0.5):
        for side in ((1, -1) if share else (1,)):
            pts = [(w.stern + 30 + (w.nose - w.stern - 90) * i / 6, 0) for i in range(7)]
            pts = [(x, side * w.half(x) * share) for x, _ in pts]
            d = s.get("tubes")
            for a, b in zip(pts, pts[1:]):
                # The keel's stripe stops either side of the launch drum.
                runs = [(a, b)]
                if d and not share:
                    fore, aft = d["x"] + d["radius"], d["x"] - d["radius"]
                    runs = [(u, v) for u, v in ((a, (min(b[0], aft), 0)), ((max(a[0], fore), 0), b)) if v[0] - u[0] > 1]
                for u, v in runs:
                    keel_ribbon(M, "accent" if not share else "dark", w, u, v, L * (0.01 if not share else 0.003), n=2)
    return M


def spinal_gun(M, s, w, sp, z=0.0, lo=False):
    """A spinal gun `z` out from the spine: a trench lined with rails, the barrel, coil rings, a muzzle collar."""
    def on(x, up=0.0, dz=0.0):
        return V(x, w.deck(x, z) + up, z + dz)
    runs = [(sp["to"], s["roofFullAt"]), (s["roofFullAt"], sp["from"])]
    for a, b in runs:
        if not lo:
            for k in (-1, 1):
                beam(M, "dark", on(a, sp["trenchDeep"] / 2, k * sp["trenchWide"] / 2), on(b, sp["trenchDeep"] / 2, k * sp["trenchWide"] / 2), 7, sp["trenchDeep"])
        cyl(M, "plate", on(a, sp["radius"] * 0.8), on(b, sp["radius"] * 0.8), sp["radius"], 6 if lo else 12)
    if not lo:
        x = sp["to"] - sp["ringPitch"]
        while x > sp["from"] + 20:
            torus(M, "dark", on(x, sp["radius"] * 0.8), sp["radius"] * 1.35, sp["radius"] * 0.3, (1, 0, 0), 12, 4)
            # A glowing coil band in each ring: the gun is charged.
            torus(M, "glow-engine", on(x + sp["radius"] * 0.5, sp["radius"] * 0.8), sp["radius"] * 1.05, sp["radius"] * 0.12, (1, 0, 0), 12, 3)
            x -= sp["ringPitch"]
    cyl(M, "dark", on(sp["to"] - 4, sp["radius"] * 0.8), on(sp["to"] + 26, sp["radius"] * 0.8), sp["radius"] * 1.4, 6 if lo else 12, r2=sp["radius"] * 1.2)
    if not lo:
        disc(M, "glow-engine", on(sp["to"] + 26.5, sp["radius"] * 0.8), sp["radius"] * 0.7, (1, 0, 0), 10)
    return M


def fin_blade(M, f, y, z=0.0, lo=False):
    """A command fin standing at height y, z out from the spine: a swept blade with an accent leading edge, a lit
    window strip under its top and a white strobe at its tip."""
    fa, fb = f["foot"]
    prof = [(fa, 0), (fa - f["sweep"], f["tall"]), (fa - f["sweep"] - f["topLength"], f["tall"]), (fb, 0)]
    prism(M, "hull", prof, z - f["thick"] / 2, z + f["thick"] / 2, place((0, y - 2, 0)))
    if lo:
        return M
    # The leading edge, a slim accent blade along it.
    beam(M, "accent", V(fa + 4, y, z), V(fa - f["sweep"] + 4, y + f["tall"], z), f["thick"] * 1.15, 10)
    wy, wx0, wx1 = y + f["tall"] * 0.82, fa - f["sweep"] * 0.82 - 10, fa - f["sweep"] - f["topLength"] * 0.92
    for i in range(f["windows"]):
        x = wx0 + (wx1 - wx0) * i / max(1, f["windows"] - 1)
        for k in (-1, 1):
            box(M, "glow-window", (x, wy, z + k * f["thick"] / 2 + k * 0.6), (12, 7, 1.5))
    box(M, "dark", (fa - f["sweep"] - f["topLength"] / 2, y + f["tall"] + 1, z), (f["topLength"] + 10, 5, f["thick"] + 6))
    octa(M, "glow-white", (fa - f["sweep"] - f["topLength"] - 4, y + f["tall"] + 6, z), max(4, f["thick"] * 0.25))
    return M


def stern_drives(s, lo=False):
    """The stern block, its square drive bells sunk in its back face, burning white-blue; a dark collar round each."""
    M = Mesh(bevel=0 if lo else s["drives"]["block"][0] * 0.06)
    bl, bw, bh = s["drives"]["block"]
    stern = s["plan"][-1][0]
    back, by, d = stern - bl / 2, bh * 0.32, s["drives"]["depth"]
    box(M, "dark", (stern, by, 0), (bl, bh, bw))
    for z, wd, h in s["drives"]["bells"]:
        if not lo:
            for dy, dz, ww, hh in ((0, (wd + 4) / 2, d, h + 8), (0, -(wd + 4) / 2, d, h + 8), ((h + 4) / 2, 0, wd + 8, d), (-(h + 4) / 2, 0, wd + 8, d)):
                box(M, "plate", (back - d / 2, by + dy, z + dz), (d, 6 if dy else hh, ww if dy else 6))
        box(M, "glow-engine", (back - d + 1, by, z), (2, h * 0.8, wd * 0.8))
        # The burn behind it: a short tapering block of light, what makes a drive read at RTS zoom.
        # (Turned so its narrow end, the box's top, points aft.)
        box(M, "glow-engine", (back - d - h * 0.4, by, z), (h * 0.42, h * 0.8, wd * 0.42), rot_z(math.pi / 2), taper=0.35)
    return M


def hangar_slot(w, hs):
    M = Mesh()
    hx, hl = (hs["from"] + hs["to"]) / 2, abs(hs["from"] - hs["to"])
    belly = w.keel(hx, 0)
    box(M, "dark", (hx, belly + hs["deep"] / 2 - 1.5, 0), (hl, hs["deep"], hs["wide"]))
    for z in (-1, 1):
        box(M, "glow-window", (hx, belly - 1.6, z * (hs["wide"] + 4) / 2), (hl, 2, 4))
    for i in range(5):
        box(M, "glow-white", (hs["to"] - 30 - i * 30, w.keel(hs["to"] - 30 - i * 30, 0) - 1, 0), (6, 2, 6))
    return M


def deck_turrets(s, w):
    M = Mesh()
    t = s["turrets"]
    k = t["base"] / 34
    for x, across in t["at"]:
        for side in (1, -1):
            z = side * across * w.half(x)
            y = w.deck(x, z)
            tilt = w.tilt(x, z)
            seat = place((x, y, z), tilt)
            M.put(*_lathe_raw([(t["base"] / 2 + 3 * k, -1), (t["base"] / 2, 5 * k)], 12), "dark", seat)
            M.put(*_box_raw(t["base"] * 0.8, 11 * k, t["base"] * 0.62), "hull", seat @ Matrix.Translation((0, 9 * k, 0)))
            M.put(*_box_raw(t["base"] * 0.3, 4 * k, t["base"] * 0.66), "accent", seat @ Matrix.Translation((-t["base"] * 0.22, 15 * k, 0)))
            for dz in (-1, 1):
                a = seat @ V(t["base"] * 0.3, 10 * k, dz * t["base"] * 0.16)
                b = seat @ V(t["base"] * 0.3 + t["barrel"], 11 * k, dz * t["base"] * 0.16)
                cyl(M, "dark", a, b, 2.6 * k, 6)
    return M


def _lathe_raw(prof, seg):
    v, f = [], []
    for r, y in prof:
        for i in range(seg):
            t = i / seg * math.tau
            v.append((math.cos(t) * r, y, math.sin(t) * r))
    for kk in range(len(prof) - 1):
        a, b = kk * seg, (kk + 1) * seg
        f += [(a + i, a + (i + 1) % seg, b + (i + 1) % seg, b + i) for i in range(seg)]
    f.append(tuple(range((len(prof) - 1) * seg, len(prof) * seg)))
    return v, f


def edge_defence(s, w, rand):
    M = Mesh()
    pd = s["pointDefence"]
    for (x1, z1), (x2, z2) in zip(s["plan"], s["plan"][1:]):
        if z1 == 0 and z2 == 0:
            continue
        n = max(1, round(math.hypot(x2 - x1, z2 - z1) / pd["pitch"]))
        for k in range(n):
            u = (k + 0.5 + (rand.random() - 0.5) * 0.4) / n
            x, zz = x1 + (x2 - x1) * u, (z1 + (z2 - z1) * u) * 0.94
            for side in (1, -1):
                z = zz * side
                y = w.deck(x, z)
                dome(M, "dark", (x, y, z), pd["size"] / 2, w.tilt(x, z), 8, 2)
                cyl(M, "dark", V(x, y + pd["size"] * 0.3, z), V(x + pd["size"], y + pd["size"] * 0.4, z), 1.2, 4, smooth=False)
    # Navigation lights: red to port, green to starboard at the widest point, white on the nose.
    wide = max(s["plan"], key=lambda p: p[1])
    octa(M, "glow-green", (wide[0], 0, wide[1] + 2), max(5, s["length"] * 0.006))
    octa(M, "glow-red", (wide[0], 0, -wide[1] - 2), max(5, s["length"] * 0.006))
    octa(M, "glow-white", (s["plan"][0][0] + 3, 0, 0), max(4, s["length"] * 0.005))
    return M


def masts_and_dish(a, x0, x1, y):
    M = Mesh()
    for x, k in ((x0, 1), (x1, 0.7)):
        cyl(M, "dark", V(x, y, 0), V(x - 14, y + a["tall"] * k, 0), 1.6, 5, smooth=False)
        octa(M, "glow-red", (x - 14, y + a["tall"] * k + 2, 0), 2.5)
    dome(M, "plate", ((x0 + x1) / 2, y + 4, 0), a["dish"] / 2, rot_z(0.5), 12, 3, 0.35, closed=False)
    return M


def deck_panels(s, w, rand):
    """Armour plates on the deck in two shades, each laid on the deck's fall, and machinery boxes clustered aft."""
    M = Mesh()
    p = s["panels"]
    for i in range(p["count"]):
        x = w.stern + 40 + rand.random() * (w.nose - w.stern - 160)
        h = w.half(x)
        across = 0.12 + rand.random() * 0.72
        if h < 60:
            continue
        wd, dp = p["size"] * (0.4 + rand.random() * 0.6), p["size"] * (0.3 + rand.random() * 0.5)
        mat = "plate" if rand.random() < 0.7 else "trim"
        for side in (1, -1):
            z = side * across * h
            box(M, mat, (x, w.deck(x, z) + 0.6, z), (wd, 1.6, dp), w.tilt(x, z))
    for i in range(p["count"] // 3):
        x = w.stern + 30 + rand.random() * (w.nose - w.stern) * 0.3
        z = (rand.random() * 2 - 1) * w.half(x) * 0.6
        sz = p["size"] * (0.15 + rand.random() * 0.25)
        box(M, "dark" if rand.random() < 0.5 else "plate", (x, w.deck(x, z) + sz * 0.3, z), (sz, sz * 0.8, sz * 0.7), w.tilt(x, z))
    return M


def deck_lights(s, w, rand):
    M = Mesh()
    li = s["lights"]
    for i in range(li["count"]):
        k = math.sqrt(rand.random())
        x = w.nose - 80 - k * (w.nose - w.stern - 120)
        z = (rand.random() * 2 - 1) * w.half(x) * 0.85
        box(M, "glow-window", (x, w.deck(x, z) + 0.5, z), (li["size"] * 1.6, 1.6, li["size"] * 0.6), w.tilt(x, z))
    return M


def lance(s):
    w, rand = Wedge(s), random.Random(s["seed"])
    deck_top = s["edge"] / 2 + s["roof"]
    f = s["fin"]
    back = f["foot"][0] - f["sweep"]
    return {
        "hull": lambda lo: wedge_hull(s, w, lo),
        "livery": lambda lo: livery(s, w, rand),
        "spinal": lambda lo: spinal_gun(Mesh(), s, w, s["spinal"], 0, lo),
        "fin": lambda lo: fin_blade(Mesh(bevel=0 if lo else 3), f, deck_top, 0, lo),
        "drives": lambda lo: stern_drives(s, lo),
        "hangar": lambda lo: hangar_slot(w, s["hangar"]),
        "tubes": lambda lo: launch_drum(s),
        "turrets": lambda lo: deck_turrets(s, w),
        "pointDefence": lambda lo: edge_defence(s, w, rand),
        "antennae": lambda lo: masts_and_dish(s["antennae"], back - f["topLength"] * 0.2, back - f["topLength"] * 0.8, deck_top + f["tall"] + 3),
        "panels": lambda lo: deck_panels(s, w, rand),
        "lights": lambda lo: deck_lights(s, w, rand),
    }


def dreadnought(s):
    w, rand = Wedge(s), random.Random(s["seed"])
    deck_top = s["edge"] / 2 + s["roof"]
    tiers = s["citadel"]["tiers"]

    def spinal(lo):
        M = Mesh()
        for side in (1, -1):
            spinal_gun(M, s, w, s["spinal"], side * s["spinal"]["z"], lo)
        return M

    def fins(lo):
        M = Mesh(bevel=0 if lo else 5)
        for side in (1, -1):
            fin_blade(M, s["fins"], w.deck(s["fins"]["foot"][1], s["fins"]["z"]), side * s["fins"]["z"], lo)
        return M

    def citadel(lo):
        """Terraces stepping up aft of the middle, each tier trimmed in accent with a lit gallery down each flank."""
        M = Mesh(bevel=0 if lo else 6)
        top = deck_top
        for i, (x, ln, wide, high) in enumerate(tiers):
            bottom = top if i else w.deck(x - ln / 2, wide / 2) - 6
            top += high
            # Each tier leans in a little at the top, so the stack reads as one stepped mass.
            box(M, "hull", (x, (top + bottom) / 2, 0), (ln, top - bottom, wide), taper=0.94)
            if lo:
                continue
            box(M, "accent" if i % 2 == 0 else "dark", (x, top, 0), (ln * 0.95 + 12, 8, wide * 0.95 + 12))
            for k in range(s["citadel"]["windows"]):
                wx = x - ln * 0.42 + ln * 0.84 * k / max(1, s["citadel"]["windows"] - 1)
                for side in (1, -1):
                    box(M, "glow-window", (wx, top - high * 0.4, side * (wide * 0.96 / 2 + 1)), (18, 12, 2))
            for side in (1, -1):
                box(M, "glow-window", (x + ln / 2 * 0.95 + 1, top - high * 0.45, side * wide * 0.2), (2, 10, wide * 0.25))
        return M

    tx, tl = tiers[-1][0], tiers[-1][1]
    top = deck_top + sum(t[3] for t in tiers)
    return {
        "hull": lambda lo: wedge_hull(s, w, lo),
        "livery": lambda lo: livery(s, w, rand),
        "spinal": spinal,
        "citadel": citadel,
        "fins": fins,
        "drives": lambda lo: stern_drives(s, lo),
        "hangar": lambda lo: hangar_slot(w, s["hangar"]),
        "tubes": lambda lo: launch_drum(s),
        "turrets": lambda lo: deck_turrets(s, w),
        "pointDefence": lambda lo: edge_defence(s, w, rand),
        "antennae": lambda lo: masts_and_dish(s["antennae"], tx + tl * 0.3, tx - tl * 0.3, top + 4),
        "panels": lambda lo: deck_panels(s, w, rand),
        "lights": lambda lo: deck_lights(s, w, rand),
    }


def interdictor(s):
    w, rand = Wedge(s), random.Random(s["seed"])

    def wells(lo):
        M = Mesh()
        for x, z, r in s["wells"]["at"]:
            for side in (1, -1):
                zz = side * z
                y = w.deck(x, zz) + r * 0.16
                M.put(*_lathe_raw([(r * 1.08, -r * 0.55), (r, r * 0.15)], 10 if lo else 18), "dark", place((x, y, zz)))
                dome(M, "plate", (x, y + r * 0.15, zz), r * 0.82, None, 10 if lo else 18, 2 if lo else 5)
                if not lo:
                    # The well's eye: a lit cap on the dome.
                    dome(M, "glow-engine", (x, y + r * 0.15 + r * 0.78, zz), r * 0.22, None, 10, 2, 0.4)
        return M

    def coils(lo):
        M = Mesh()
        for x, z, r in s["wells"]["at"]:
            for side in (1, -1):
                zz = side * z
                y = w.deck(x, zz) + r * 0.16
                torus(M, "glow-engine", (x, y + r * 0.18, zz), r * 0.94, r * 0.07, (0, 1, 0), 24, 4)
                for i in range(s["wells"]["coils"]):
                    a = i / s["wells"]["coils"] * math.tau
                    box(M, "hull", (x + math.cos(a) * r, y + r * 0.2, zz + math.sin(a) * r), (r * 0.18, r * 0.38, r * 0.18), rot_y(-a))
                cyl(M, "dark", V(x, y + r * 0.9, zz), V(x, y + r * 1.4, zz), r * 0.05, 6)
        return M

    def bridge(lo):
        M = Mesh(bevel=0 if lo else 3)
        bl, bh, bw = s["bridge"]["size"]
        bx = s["bridge"]["x"]
        by = w.deck(bx, bw / 2) - 4
        high = w.deck(bx, 0) + bh - by
        box(M, "hull", (bx, by + high / 2, 0), (bl, high, bw), taper=0.85)
        if lo:
            return M
        box(M, "accent", (bx, by + high + 2, 0), (bl * 0.85 + 6, 5, bw * 0.85 + 8))
        for i in range(s["bridge"]["windows"]):
            z = -bw * 0.36 + bw * 0.72 * i / max(1, s["bridge"]["windows"] - 1)
            box(M, "glow-window", (bx + bl * 0.85 / 2 + 2, by + high - 10, z), (1.5, 6, 7))
        return M

    return {
        "hull": lambda lo: wedge_hull(s, w, lo),
        "livery": lambda lo: livery(s, w, rand),
        "wells": wells,
        "coils": coils,
        "bridge": bridge,
        "drives": lambda lo: stern_drives(s, lo),
        "turrets": lambda lo: deck_turrets(s, w),
        "pointDefence": lambda lo: edge_defence(s, w, rand),
        "panels": lambda lo: deck_panels(s, w, rand),
        "lights": lambda lo: deck_lights(s, w, rand),
    }


def sensor(s):
    w, rand = Wedge(s), random.Random(s["seed"])
    d, b, a = s["dish"], s["booms"], s["aerials"]

    def dish(lo):
        M = Mesh()
        foot = w.deck(d["x"], 0)
        hub = V(d["x"], foot + d["lift"], 0)
        tip = rot_z(-d["tilt"])
        up = tip @ V(0, 1, 0)
        bowl = [(d["radius"] * i / 5, d["radius"] * 0.34 * (i / 5) ** 2) for i in range(6)]
        lathe(M, "trim", bowl, hub, tip, 12 if lo else 28)
        if not lo:
            torus(M, "accent", hub + up * d["radius"] * 0.34, d["radius"], 4, tuple(up), 28, 4)
            feed = hub + up * d["radius"] * 0.8
            for k in range(3):
                t = k / 3 * math.tau
                rim = hub + up * d["radius"] * 0.34 + (tip @ V(math.cos(t), 0, math.sin(t))) * d["radius"] * 0.95
                cyl(M, "dark", rim, feed, 1.6, 4, smooth=False)
            sphere(M, "glow-window", feed, 9, 8, 5)
        beam(M, "dark", V(d["x"], foot - 4, 0), hub, 24, 24)
        return M

    def booms(lo):
        M = Mesh()
        for side in (1, -1):
            beam(M, "dark", V(b["x"], 0, 0), V(b["x"], 0, side * (b["span"] - 4)), 8, 8)
            inner = w.half(b["x"]) + 6
            for i in range(b["plates"]):
                z = side * (b["span"] - b["plate"] / 2 - i * (b["span"] - b["plate"] - inner) / max(1, b["plates"] - 1))
                box(M, "plate" if i % 2 else "trim", (b["x"], 0, z), (b["plate"] * 1.5, 3, b["plate"]))
                if not lo:
                    box(M, "glow-window", (b["x"], 0, z), (b["plate"] * 0.5, 4, b["plate"] * 0.2))
            if not lo:
                octa(M, "glow-green" if side > 0 else "glow-red", (b["x"], 0, side * (b["span"] + 2)), 5)
        return M

    def aerials(lo):
        M = Mesh()
        for i in range(a["count"]):
            x = a["from"] + (a["to"] - a["from"]) * i / max(1, a["count"] - 1)
            y = w.deck(x, 0)
            tall = a["tall"] * (0.5 + 0.5 * (i + 1) / a["count"])
            cyl(M, "dark", V(x, y - 2, 0), V(x, y + tall, 0), 1.8, 5, smooth=False)
            for k in (0.6, 0.9):
                box(M, "plate", (x, y + tall * k, 0), (2, 2, tall * 0.35 * (1.5 - k)))
            octa(M, "glow-white", (x, y + tall + 2, 0), 2.2)
        return M

    def whiskers(lo):
        M = Mesh()
        nose = s["plan"][0][0]
        for dy, dz in ((0, 0), (10, 14), (10, -14)):
            cyl(M, "dark", V(nose - 50, dy / 2, dz / 2), V(nose + s["whiskers"]["length"] - (24 if dz else 0), dy, dz), 2.2, 5, smooth=False)
        return M

    return {
        "hull": lambda lo: wedge_hull(s, w, lo),
        "livery": lambda lo: livery(s, w, rand),
        "dish": dish,
        "booms": booms,
        "aerials": aerials,
        "whiskers": whiskers,
        "drives": lambda lo: stern_drives(s, lo),
        "turrets": lambda lo: deck_turrets(s, w),
        "pointDefence": lambda lo: edge_defence(s, w, rand),
        "panels": lambda lo: deck_panels(s, w, rand),
        "lights": lambda lo: deck_lights(s, w, rand),
    }


# --- the Liberation's yard work --------------------------------------------------------------------------------------
def hazard(M, x0, x1, y, z, high, n):
    """Hazard stripes: ochre and iron blocks in turn, slanted, laid on a flank from x0 to x1."""
    step = (x1 - x0) / n
    for i in range(n):
        box(M, "ochre" if i % 2 == 0 else "iron", (x0 + step * (i + 0.5), y, z), (step * 0.98, high, 1.6))
    return M


def girder(s):
    rand = random.Random(s["seed"])
    sp, r = s["spine"], s["ribs"]
    hw, hh = sp["wide"] / 2, sp["high"] / 2
    rib_x = [r["from"] + (r["to"] - r["from"]) * i / max(1, r["count"] - 1) for i in range(r["count"])]
    prof = s["prow"]["profile"]
    p_from, p_to = min(x for x, _ in prof), max(x for x, _ in prof)

    def spine(lo):
        M = Mesh()
        for y, z in ((hh, hw), (hh, -hw), (-hh, hw), (-hh, -hw)):
            beam(M, "iron", V(sp["from"], y, z), V(sp["to"], y, z), sp["bar"], sp["bar"])
        if not lo:
            bay = (sp["to"] - sp["from"]) / sp["bays"]
            for i in range(sp["bays"]):
                x0, x1, up = sp["from"] + i * bay, sp["from"] + (i + 1) * bay, 1 if i % 2 else -1
                for z in (hw, -hw):
                    beam(M, "iron", V(x0, -hh * up, z), V(x1, hh * up, z), sp["bar"] * 0.6, sp["bar"] * 0.6)
                for y in (hh, -hh):
                    beam(M, "iron", V(x0, y, -hw * up), V(x1, y, hw * up), sp["bar"] * 0.6, sp["bar"] * 0.6)
            # Pipe runs down the keel's flanks: the plumbing nobody boxed in.
            for k, (y, z) in enumerate(((hh * 0.6, hw + sp["bar"]), (-hh * 0.5, -hw - sp["bar"]), (hh + sp["bar"], hw * 0.4))):
                cyl(M, "ochre" if k == 1 else "plate", V(sp["from"] + 10, y, z), V(sp["to"] - 20, y, z), sp["bar"] * 0.32, 6)
        # The core inside the truss, so it reads solid from afar.
        box(M, "iron" if not lo else "rust", ((sp["from"] + sp["to"]) / 2, 0, 0), (sp["to"] - sp["from"], sp["high"] * 0.7, sp["wide"] * 0.7))
        return M

    def prow(lo):
        """The ram: the side profile pushed across and chamfered, a seam of iron round its waist, hazard stripes down
        each cheek and the red the Liberation daubs on its bows."""
        M = Mesh(bevel=0 if lo else s["prow"]["wide"] * 0.06)
        prism(M, "rust", prof, -s["prow"]["wide"] / 2, s["prow"]["wide"] / 2)
        if lo:
            return M
        M2 = Mesh()
        box(M2, "iron", ((p_from + p_to) / 2 - 15, 0, 0), (p_to - p_from - 30, 10, s["prow"]["wide"] + 22))
        top = max(y for _, y in prof)
        for side in (1, -1):
            hazard(M2, p_from + 10, p_to - 40, top * 0.45, side * (s["prow"]["wide"] / 2 + 1.2), top * 0.3, 7)
        box(M2, "accent", (p_from + (p_to - p_from) * 0.45, top + 1, 0), ((p_to - p_from) * 0.5, 2.4, s["prow"]["wide"] * 0.7))
        octa(M2, "glow-lamp", (p_to + 2, 0, 0), max(4, s["prow"]["wide"] * 0.05))
        return [M, M2]

    def ribs(lo):
        M = Mesh()
        for x in rib_x:
            w2, h2 = r["wide"] / 2, r["high"] / 2
            box(M, "iron", (x, h2, 0), (r["bar"], r["bar"], r["wide"] + r["bar"]))
            box(M, "iron", (x, -h2, 0), (r["bar"], r["bar"], r["wide"] + r["bar"]))
            for z in (w2, -w2):
                box(M, "iron", (x, 0, z), (r["bar"], r["high"], r["bar"]))
            if not lo:
                for z in (1, -1):
                    beam(M, "iron", V(x, hh, z * hw), V(x, h2, z * w2 * 0.6), r["bar"] * 0.8, r["bar"] * 0.8)
                    beam(M, "iron", V(x, -hh, z * hw), V(x, -h2, z * w2 * 0.6), r["bar"] * 0.8, r["bar"] * 0.8)
        return M

    def plating(lo):
        """Plate hung bay by bay on the ribs' flanks and tops, each its own shade, a few bays left open to the
        girder: the patchwork that is the Liberation's look."""
        M = Mesh(bevel=0 if lo else 1.5)
        w2, h2 = r["wide"] / 2, r["high"] / 2
        for a, b in zip(rib_x, rib_x[1:]):
            ln = (b - a) - r["bar"] * 1.4
            cx = (a + b) / 2
            for face in range(4):
                if rand.random() < 0.22:
                    continue
                mat = rand.choice(("rust", "rust", "plate", "ochre"))
                bulge = 1 + rand.random() * 0.12
                if face < 2:
                    y = (1 if face == 0 else -1) * (h2 - r["bar"] * 0.2)
                    box(M, mat, (cx, y, 0), (ln * (0.86 + rand.random() * 0.12), r["bar"] * 0.6 * bulge, r["wide"] * (0.7 + rand.random() * 0.2)))
                else:
                    z = (1 if face == 2 else -1) * (w2 - r["bar"] * 0.2)
                    box(M, mat, (cx, rand.uniform(-0.1, 0.1) * r["high"], z), (ln * (0.86 + rand.random() * 0.12), r["high"] * (0.55 + rand.random() * 0.3), r["bar"] * 0.6 * bulge))
            if not lo and rand.random() < 0.4:
                side = rand.choice((1, -1))
                box(M, "accent", (cx, rand.uniform(-0.2, 0.2) * r["high"], side * (w2 + r["bar"] * 0.3)), (ln * 0.3, r["high"] * 0.18, 1.5))
        return M

    def modules(lo):
        M = Mesh(bevel=0 if lo else 1.2)
        bays = r["count"] - 1
        bw = (r["to"] - r["from"]) / bays
        for i in range(s["modules"]["count"]):
            b = int(rand.random() * bays)
            x, face = r["from"] + bw * (b + 0.5), int(rand.random() * 4)
            ln = bw * (0.5 + rand.random() * 0.4)
            a = s["modules"]["size"] * (0.5 + rand.random() * 0.5)
            d = s["modules"]["size"] * (0.4 + rand.random() * 0.6)
            mat = "ochre" if rand.random() < 0.3 else ("plate" if rand.random() < 0.4 else "rust")
            # Never further out than the sheet's overall size allows.
            d = min(d, (s["height"] - r["high"]) / 2 if face < 2 else (s["beam"] - r["wide"]) / 2)
            if face < 2:
                y = (1 if face else -1) * (r["high"] / 2 + d / 2)
                box(M, mat, (x, y, (rand.random() - 0.5) * (r["wide"] - a) * 0.8), (ln, d, a))
            else:
                z = (1 if face == 2 else -1) * (r["wide"] / 2 + d / 2)
                box(M, mat, (x, (rand.random() - 0.5) * (r["high"] - a) * 0.6, z), (ln, a, d))
        return M

    def tanks(lo):
        M = Mesh()
        t = s["tanks"]
        for z in (t["z"], -t["z"]):
            cyl(M, "ochre", V(t["from"], t["y"], z), V(t["to"], t["y"], z), t["radius"], 8 if lo else 16, cap=False)
            for x, way in ((t["from"], -1), (t["to"], 1)):
                dome(M, "ochre", (x, t["y"], z), t["radius"], rot_z(-way * math.pi / 2), 8 if lo else 16, 2 if lo else 4, 0.6, closed=False)
            if lo:
                continue
            for k in range(t["bands"]):
                x = t["from"] + (t["to"] - t["from"]) * (k + 0.5) / t["bands"]
                torus(M, "iron", (x, t["y"], z), t["radius"] + 1, 3, (1, 0, 0), 16, 4)
            beam(M, "iron", V((t["from"] + t["to"]) / 2, t["y"] + t["radius"], z), V((t["from"] + t["to"]) / 2, -r["high"] / 2, math.copysign(r["wide"] / 2, z)), 8, 8)
        return M

    def bridge(lo):
        M = Mesh(bevel=0 if lo else 2)
        bl, bh, bwid = s["bridge"]["size"]
        by, bx = hh + s["bridge"]["lift"] + bh / 2, s["bridge"]["x"]
        box(M, "rust", (bx, by, 0), (bl, bh, bwid), taper=0.88)
        box(M, "iron", (bx - bl * 0.1, by + bh / 2 + 4, 0), (bl * 0.7, 8, bwid * 0.8))
        for dx, dz in ((1, 1), (1, -1), (-1, 1), (-1, -1)):
            box(M, "iron", (bx + dx * bl * 0.35, hh + s["bridge"]["lift"] / 2, dz * bwid * 0.35), (8, s["bridge"]["lift"], 8))
        if not lo:
            for i in range(s["bridge"]["windows"]):
                z = -bwid * 0.36 + bwid * 0.72 * i / max(1, s["bridge"]["windows"] - 1)
                box(M, "glow-lamp", (bx + bl * 0.88 / 2 + 1.5, by + bh * 0.15, z), (1.5, 7, 6))
            cyl(M, "iron", V(bx - bl * 0.3, by + bh / 2, 0), V(bx - bl * 0.3, by + bh / 2 + bh * 0.4, 0), 2.5, 5, smooth=False)
            octa(M, "glow-red", (bx - bl * 0.3, by + bh / 2 + bh * 0.4 + 3, 0), 3)
        return M

    def guns(lo):
        M = Mesh()
        g = s["guns"]
        for x in g["at"]:
            for side in (1, -1):
                z, y = side * (r["wide"] / 2 + g["block"] * 0.3), r["high"] / 2 + g["block"] * 0.35
                box(M, "iron", (x, r["high"] / 2 - 2, side * r["wide"] / 2), (g["block"] * 1.6, g["block"] * 0.3, g["block"] * 1.4))
                box(M, "rust", (x, y, z), (g["block"] * 1.2, g["block"] * 0.6, g["block"]), taper=0.8)
                cyl(M, "iron", V(x + g["block"] * 0.4, y + 2, z), V(x + g["block"] * 0.4 + g["barrel"] * 0.8, y + 6, z + side * g["barrel"] * 0.25), 4, 6)
        return M

    def drive(lo):
        """One big drive behind the keel, its bell flared and burning orange, a small drive either side."""
        M = Mesh()
        d = s["drive"]
        x0, x1 = sp["from"], sp["from"] - d["length"]
        seg = 10 if lo else 18
        cyl(M, "rust", V(x0 + 10, 0, 0), V(x1, 0, 0), d["radius"], seg)
        if not lo:
            for x in (x0 - d["length"] * 0.25, x0 - d["length"] * 0.75):
                torus(M, "iron", (x, 0, 0), d["radius"] + 2, 4, (1, 0, 0), seg, 4)
        cyl(M, "iron", V(x1, 0, 0), V(x1 - d["bell"], 0, 0), d["radius"] * 0.8, seg, r2=d["radius"] * 1.15, cap=False)
        disc(M, "glow-fire", (x1 - 2, 0, 0), d["radius"] * 0.78, (1, 0, 0), seg)
        # The burn: a cone of fire out of the bell, what makes the drive read at RTS zoom.
        cyl(M, "glow-fire", V(x1 - d["bell"] * 0.6, 0, 0), V(x1 - d["bell"] * 1.6, 0, 0), d["radius"] * 0.6, seg, r2=d["radius"] * 0.1)
        for z, rr in d["aux"]:
            cyl(M, "rust", V(x0 + 40, 0, z), V(x1 + 20, 0, z), rr, 8 if lo else 12)
            if not lo:
                beam(M, "iron", V(x0 + 10, 0, z), V(x0 + 10, 0, math.copysign(hw, z)), 10, 10)
            disc(M, "glow-fire", (x1 + 19, 0, z), rr * 0.8, (1, 0, 0), 10)
            cyl(M, "glow-fire", V(x1 + 18, 0, z), V(x1 - rr * 1.6, 0, z), rr * 0.55, 8, r2=rr * 0.1)
        return M

    def patches(lo):
        M = Mesh()
        for i in range(s["patches"]["count"]):
            x = sp["from"] + rand.random() * (sp["to"] - sp["from"])
            wd, h = s["patches"]["size"] * (0.4 + rand.random() * 0.6), s["patches"]["size"] * (0.3 + rand.random() * 0.5)
            top, side = rand.random() < 0.5, 1 if rand.random() < 0.5 else -1
            if top:
                box(M, "ochre", (x, side * (r["high"] / 2 + r["bar"] * 0.2), (rand.random() - 0.5) * r["wide"] * 0.5), (wd, 1.2, h))
            else:
                box(M, "ochre", (x, (rand.random() - 0.5) * r["high"] * 0.4, side * (r["wide"] / 2 + r["bar"] * 0.2)), (wd, h, 1.2))
        return M

    def lights(lo):
        M = Mesh()
        for i in range(s["lights"]["count"]):
            x = sp["from"] + rand.random() * (p_to - 40 - sp["from"])
            side, sz = 1 if rand.random() < 0.5 else -1, s["lights"]["size"]
            box(M, "glow-lamp", (x, (rand.random() - 0.5) * r["high"] * 0.5, side * (r["wide"] / 2 + r["bar"] * 0.5)), (sz * 1.4, sz * 0.7, 1.4))
        # Furnace vents: a row of fire-lit slits down each flank aft.
        for side in (1, -1):
            for k in range(3):
                box(M, "glow-fire", (sp["from"] + 30 + k * sp["bar"] * 2.2, 0, side * (r["wide"] / 2 + r["bar"] * 0.4)), (sp["bar"] * 1.2, r["high"] * 0.3, 1.2))
        return M

    return {
        "spine": spine, "prow": prow, "ribs": ribs, "plating": plating, "modules": modules, "tanks": tanks,
        "bridge": bridge, "guns": guns, "drive": drive, "patches": patches, "lights": lights,
    }


def corvette(s):
    p = girder(s)
    c = s["cannon"]

    def cannon(lo):
        M = Mesh()
        cyl(M, "iron", V(c["from"], c["y"], 0), V(c["to"], c["y"], 0), c["radius"], 8 if lo else 12)
        cyl(M, "ochre", V(c["to"] - 20, c["y"], 0), V(c["to"] + 4, c["y"], 0), c["radius"] * 1.5, 8 if lo else 12)
        box(M, "rust", (c["from"] + 25, c["y"], 0), (50, c["radius"] * 3, c["radius"] * 3))
        for x in (c["from"] + 30, (c["from"] + c["to"]) / 2):
            box(M, "iron", (x, (c["y"] - s["spine"]["high"] / 2) / 2, 0), (10, -c["y"] - s["spine"]["high"] / 2 + c["radius"], 10))
        if not lo:
            disc(M, "glow-fire", (c["to"] + 4.5, c["y"], 0), c["radius"] * 0.6, (1, 0, 0), 10)
            for k in range(4):
                torus(M, "accent", (c["from"] + 70 + k * 40, c["y"], 0), c["radius"] * 1.15, 1.6, (1, 0, 0), 10, 3)
        return M

    return {**p, "cannon": cannon}


def mine(M, at, r):
    at = Vector(at)
    octa(M, "ochre", at, r * 0.72)
    for d in (V(1, 0, 0), V(0, 1, 0), V(0, 0, 1)):
        cyl(M, "iron", at - d * r, at + d * r, r * 0.09, 4, smooth=False)
    octa(M, "glow-fire", at + V(0, r * 0.75, 0), r * 0.14)


def minelayer(s):
    p = girder(s)
    k, c = s["racks"], s["chute"]
    pitch = (k["to"] - k["from"]) / k["count"]

    def racks(lo):
        M = Mesh()
        for side in (1, -1):
            z = side * k["z"]
            for dy in (-k["mine"], k["mine"]):
                beam(M, "iron", V(k["from"], k["y"] + dy, z), V(k["to"], k["y"] + dy, z), 6, 6)
            if not lo:
                for i in range(k["count"] + 1):
                    box(M, "iron", (k["from"] + i * pitch, k["y"], z), (5, k["mine"] * 2, 5))
            for i in range(k["count"]):
                at = V(k["from"] + (i + 0.5) * pitch, k["y"], z)
                if lo:
                    octa(M, "ochre", at, min(k["mine"], pitch / 2) * 0.7)
                else:
                    mine(M, at, min(k["mine"], pitch / 2) * 0.9)
            for x in (k["from"], (k["from"] + k["to"]) / 2, k["to"]):
                beam(M, "iron", V(x, k["y"], z), V(x, 0, side * s["spine"]["wide"] / 2), 8, 8)
        return M

    def chute(lo):
        M = Mesh()
        x0, y0 = s["spine"]["from"] - s["drive"]["length"], -s["spine"]["high"] / 2

        def at(u, z):
            return V(x0 + 60 - c["length"] * u, y0 - c["drop"] * u, z)
        for z in (-24, 24):
            beam(M, "iron", at(0, z), at(1, z), 7, 7)
        if not lo:
            for i in range(6):
                beam(M, "iron", at(i / 5, -24), at(i / 5, 24), 5, 5)
            for i in range(c["count"]):
                mine(M, at((i + 0.6) / c["count"], 0) + V(0, 20, 0), 18)
            hazard(M, x0 + 60 - c["length"], x0 + 40, y0 - c["drop"] * 0.5, 30, 5, 6)
        return M

    return {**p, "racks": racks, "chute": chute}


def hive(s):
    rand = random.Random(s["seed"])
    k, c = s["keel"], s["combs"]
    ln, mid = c["to"] - c["from"], (c["from"] + c["to"]) / 2

    def keel(lo):
        M = Mesh(bevel=0 if lo else 6)
        box(M, "rust", ((k["from"] + k["to"]) / 2, 0, 0), (k["to"] - k["from"], k["high"], k["wide"]))
        if lo:
            return M
        M2 = Mesh()
        x = k["from"] + k["bands"] / 2
        while x < k["to"]:
            box(M2, "iron", (x, 0, 0), (18, k["high"] + 14, k["wide"] + 14))
            x += k["bands"]
        # A red spine stripe along the keel's top.
        box(M2, "accent", ((k["from"] + k["to"]) / 2, k["high"] / 2 + 1, 0), (k["to"] - k["from"] - 40, 2, k["wide"] * 0.3))
        return [M, M2]

    def head(lo):
        M = Mesh(bevel=0 if lo else s["head"]["wide"] * 0.05)
        prism(M, "rust", s["head"]["profile"], -s["head"]["wide"] / 2, s["head"]["wide"] / 2)
        if lo:
            return M
        M2 = Mesh()
        front = max(x for x, _ in s["head"]["profile"])
        box(M2, "iron", (front - 5, 0, 0), (14, 10, s["head"]["wide"] + 16))
        top = max(y for _, y in s["head"]["profile"])
        back = min(x for x, _ in s["head"]["profile"])
        for side in (1, -1):
            hazard(M2, back + 20, front - 90, top * 0.4, side * (s["head"]["wide"] / 2 + 1.2), top * 0.35, 6)
        octa(M2, "glow-lamp", (front + 3, 0, 0), 6)
        return [M, M2]

    def combs(lo):
        M = Mesh(bevel=0 if lo else 4)
        for side in (1, -1):
            z = side * c["z"]
            box(M, "ochre", (mid, 0, z), (ln, c["high"], c["wide"]))
            if lo:
                continue
            for y in (c["high"] / 2, -c["high"] / 2):
                box(M, "iron", (mid, y, z), (ln + 16, 12, c["wide"] + 12))
            for x in c["pylons"]:
                beam(M, "iron", V(x, 0, side * k["wide"] / 2), V(x, 0, z), 46, 36)
            # Running lights along the comb's outer top edge, red to port and green to starboard at its tips.
            octa(M, "glow-green" if side > 0 else "glow-red", (c["to"] + 10, c["high"] / 2, z + side * c["wide"] / 2), 7)
        if lo:
            for side in (1, -1):
                for x in c["pylons"]:
                    beam(M, "iron", V(x, 0, side * k["wide"] / 2), V(x, 0, side * c["z"]), 46, 36)
        return M

    def cells(lo):
        M = Mesh()
        rows, cols, rad = s["cells"]["rows"], s["cells"]["columns"], s["cells"]["radius"]
        step = ln / (cols + 0.5)
        for side in (1, -1):
            face = side * c["z"] + side * c["wide"] / 2
            for row in range(rows):
                for col in range(cols):
                    at = V(c["from"] + step * (col + 0.5 + (row % 2) * 0.5), -c["high"] / 2 + c["high"] / rows * (row + 0.5), face)
                    cyl(M, "iron", at, at + V(0, 0, side * 10), rad, 6, cap=False, smooth=False)
                    disc(M, "iron", at + V(0, 0, side * 1), rad * 0.94, (0, 0, side), 6)
                    if rand.random() < 0.7:
                        box(M, "glow-lamp", tuple(at + V(0, -rad * 0.45, side * 2)), (rad * 0.9, 4, 2))
        return M

    def racks(lo):
        """Open cradles on the slabs' tops and undersides: a prong either side of each craft, off a pair of rails."""
        M, r = Mesh(), s["cradles"]
        face, tip, long = c["high"] / 2 + 6, r["y"] + 8, r["count"] * r["pitch"]
        for side in (1, -1):
            for up in (1, -1):
                for dz in (-r["apart"] / 2, r["apart"] / 2):
                    z = side * r["z"] + dz
                    box(M, "iron", (r["from"] + long / 2 - r["pitch"] / 2, up * (face + 3), z), (long + r["prong"], 6, 8))
                    for i in range(r["count"] + 1):
                        x = r["from"] + (i - 0.5) * r["pitch"]
                        box(M, "iron" if i % 3 else "accent", (x, up * (tip + face) / 2, z), (r["prong"], tip - face, 8))
                        if dz * side > 0:
                            box(M, "glow-lamp", (x, up * (tip + 2), z), (r["prong"], 4, 6))
        return M

    def bridge(lo):
        M = Mesh(bevel=0 if lo else 4)
        bl, bh, bw = s["bridge"]["size"]
        by, bx = k["high"] / 2 + s["bridge"]["lift"] + bh / 2, s["bridge"]["x"]
        box(M, "rust", (bx, by, 0), (bl, bh, bw), taper=0.86)
        box(M, "iron", (bx - bl * 0.15, k["high"] / 2 + s["bridge"]["lift"] / 2, 0), (bl * 0.6, s["bridge"]["lift"], bw * 0.4))
        if not lo:
            cyl(M, "iron", V(bx - bl * 0.3, by + bh / 2, 0), V(bx - bl * 0.3, by + bh / 2 + 50, 0), 4, 6, smooth=False)
            octa(M, "glow-red", (bx - bl * 0.3, by + bh / 2 + 54, 0), 4)
            for i in range(s["bridge"]["windows"]):
                z = -bw * 0.36 + bw * 0.72 * i / max(1, s["bridge"]["windows"] - 1)
                box(M, "glow-lamp", (bx + bl * 0.86 / 2 + 1.5, by + bh * 0.1, z), (2, 11, 9))
        return M

    def drives(lo):
        M = Mesh()
        d = s["drives"]
        x1 = k["from"] - d["length"]
        seg = 10 if lo else 16
        for z, y, r in d["at"]:
            cyl(M, "rust", V(k["from"] + 30, y, z), V(x1, y, z), r, seg)
            if not lo:
                torus(M, "iron", (x1 + 18, y, z), r + 2, 6, (1, 0, 0), seg, 4)
            cyl(M, "iron", V(x1, y, z), V(x1 - r * 0.6, y, z), r * 0.85, seg, r2=r * 1.1, cap=False)
            disc(M, "glow-fire", (x1 - 1, y, z), r * 0.78, (1, 0, 0), seg)
            cyl(M, "glow-fire", V(x1 - r * 0.4, y, z), V(x1 - r * 2.2, y, z), r * 0.55, seg, r2=r * 0.1)
            if abs(z) > k["wide"] / 2 + r:
                beam(M, "iron", V(k["from"] + 30, y, z), V(k["from"] + 30, y, math.copysign(k["wide"] / 2, z)), 30, 30)
        return M

    def patches(lo):
        M = Mesh()
        for i in range(s["patches"]["count"]):
            x = k["from"] + 30 + rand.random() * (k["to"] - k["from"] - 60)
            w, h = s["patches"]["size"] * (0.4 + rand.random() * 0.6), s["patches"]["size"] * (0.3 + rand.random() * 0.5)
            side = 1 if rand.random() < 0.5 else -1
            if rand.random() < 0.5:
                box(M, "ochre" if rand.random() < 0.6 else "plate", (x, side * (k["high"] / 2 + 1), (rand.random() - 0.5) * (k["wide"] - h)), (w, 2, h))
            else:
                box(M, "rust" if rand.random() < 0.6 else "accent", (mid + (rand.random() - 0.5) * (ln - w), (rand.random() - 0.5) * (c["high"] - h) * 0.5, side * (c["z"] - c["wide"] / 2 - 1)), (w, h, 2))
        return M

    def lights(lo):
        M = Mesh()
        for i in range(s["lights"]["count"]):
            side, sz = 1 if rand.random() < 0.5 else -1, s["lights"]["size"]
            box(M, "glow-lamp", (k["from"] + 20 + rand.random() * (k["to"] - k["from"] - 40), (rand.random() - 0.5) * (k["high"] - 20), side * (k["wide"] / 2 + 1)), (sz * 1.4, sz * 0.6, 2))
        return M

    return {"keel": keel, "head": head, "combs": combs, "cells": cells, "racks": racks, "bridge": bridge, "drives": drives, "patches": patches, "lights": lights}


def section_at(stations, x):
    i = 0
    for kk in range(len(stations) - 1):
        if x <= stations[kk + 1][0]:
            i = kk
            break
    else:
        i = len(stations) - 2
    a, b = stations[i], stations[i + 1]
    u = (x - a[0]) / (b[0] - a[0])
    return [x] + [a[n] + (b[n] - a[n]) * u for n in (1, 2, 3)]


def bulwark(s):
    rand = random.Random(s["seed"])
    ROUND = 12

    def skin(x, a):
        st = section_at(s["body"], x)
        face = a / math.tau * ROUND
        kk = math.floor(face)
        at = station_point(st, kk, ROUND).lerp(station_point(st, kk + 1, ROUND), face - kk)
        return at, V(0, at.y / st[2] ** 2, at.z / st[1] ** 2).normalized()

    def stand(out):
        return V(0, 1, 0).rotation_difference(out).to_matrix().to_4x4()

    def outward(p, q):
        """Out from the body's axis between two points of a belt."""
        o = V(0, p.y + q.y, p.z + q.z)
        return o.normalized() if o.length > 1e-6 else V(0, 1, 0)

    def body(lo):
        # Smooth: it looks grown more than built.
        return loft(Mesh(smooth=True), "rust", s["body"], 10 if lo else 24)

    def belly(lo):
        return loft(Mesh(smooth=True), "iron", s["belly"]["stations"], 8 if lo else 16, s["belly"]["drop"])

    def belts(lo):
        M = Mesh()
        for i in s["belts"]["at"]:
            st = s["body"][i]
            n = 12 if lo else 24
            for kk in range(n):
                p, q = station_point(st, kk, n), station_point(st, kk + 1, n)
                beam(M, "iron", p, q, s["belts"]["bar"], s["belts"]["bar"], up=outward(p, q))
            if not lo and i % 2 == 0:
                # A red band daubed beside the belt.
                for kk in range(n):
                    p, q = station_point(st, kk, n) + V(s["belts"]["bar"] * 1.6, 0, 0), station_point(st, kk + 1, n) + V(s["belts"]["bar"] * 1.6, 0, 0)
                    beam(M, "accent", p, q, s["belts"]["bar"] * 0.8, s["belts"]["bar"] * 0.3, up=outward(p, q))
        return M

    def blisters(lo):
        M = Mesh()
        size = s["blisters"]["size"]
        for x, count in s["blisters"]["rings"]:
            for i in range(count):
                at, out = skin(x, (i + 0.5) / count * math.pi)
                r = size * (0.7 + rand.random() * 0.3)
                dome(M, "ochre", at, r, stand(out), 8 if lo else 12, 2 if lo else 3, 0.6)
                if not lo:
                    torus(M, "iron", at, r, r * 0.12, tuple(out), 12, 4)
                    dome(M, "glow-lamp", at + out * r * 0.55, r * 0.18, stand(out), 8, 2, 0.5)
        return M

    def horns(lo):
        M = Mesh()
        for x in s["horns"]["at"]:
            for a in (math.pi / 4, math.pi * 3 / 4):
                at, out = skin(x, a)
                end = at + out * s["horns"]["tall"]
                cyl(M, "iron", at - out * 10, end, 12, 6 if lo else 8, r2=7)
                if not lo:
                    torus(M, "ochre", at.lerp(end, 0.75), 30, 6, tuple(out), 12, 4)
                    torus(M, "ochre", at.lerp(end, 0.5), 24, 5, tuple(out), 12, 4)
                sphere(M, "glow-lamp", end, 17, 8, 5)
        return M

    def guns(lo):
        M = Mesh()
        g = s["guns"]
        for x in g["at"]:
            for a in (0.12, math.pi - 0.12):
                at, out = skin(x, a)
                seat = at + out * g["block"] * 0.2
                box(M, "iron", seat, (g["block"], g["block"] * 0.7, g["block"]), taper=0.8)
                for dz in (-1, 1):
                    cyl(M, "iron", seat + V(0, 0, dz * g["block"] * 0.18), seat + V(g["barrel"], 8, dz * g["block"] * 0.18), 7, 6)
        return M

    def drives(lo):
        M = Mesh()
        d = s["drives"]
        stern = s["body"][0][0]
        seg = 10 if lo else 18
        for z, r in d["at"]:
            cyl(M, "iron", V(stern + 30, 0, z), V(stern - d["length"], 0, z), r, seg)
            if not lo:
                torus(M, "ochre", (stern - d["length"], 0, z), r, 9, (1, 0, 0), seg, 4)
            disc(M, "glow-fire", (stern - d["length"] - 4, 0, z), r * 0.8, (1, 0, 0), seg)
            cyl(M, "glow-fire", V(stern - d["length"] - 4, 0, z), V(stern - d["length"] - r * 2.4, 0, z), r * 0.6, seg, r2=r * 0.1)
        return M

    first, last = s["body"][1][0], s["body"][-3][0]

    def patches(lo):
        M = Mesh()
        for i in range(s["patches"]["count"]):
            at, out = skin(first + rand.random() * (last - first), rand.random() * math.tau)
            w = s["patches"]["size"] * (0.4 + rand.random() * 0.6)
            box(M, "ochre" if rand.random() < 0.4 else ("plate" if rand.random() < 0.5 else "iron"), at, (w, 6, w * 0.7), stand(out))
        return M

    def lights(lo):
        M = Mesh()
        for i in range(s["lights"]["count"]):
            at, out = skin(first + rand.random() * (last - first), rand.random() * math.tau)
            box(M, "glow-lamp", at + out, (s["lights"]["size"] * 1.4, 6, s["lights"]["size"] * 0.7), stand(out))
        return M

    return {"body": body, "belly": belly, "belts": belts, "blisters": blisters, "horns": horns, "guns": guns, "drives": drives, "patches": patches, "lights": lights}


def station(s):
    rand = random.Random(s["seed"])
    sp, r = s["spindle"], s["ring"]

    def round_(a, radius, y=0.0):
        return V(math.cos(a) * radius, y, math.sin(a) * radius)

    def spindle(lo):
        M = Mesh(bevel=0 if lo else 4)
        cyl(M, "rust", V(0, sp["from"], 0), V(0, sp["to"], 0), sp["radius"], 8 if lo else 16)
        for i in range(sp["collars"]):
            y = sp["from"] + (sp["to"] - sp["from"]) * (i + 0.5) / sp["collars"]
            cyl(M, "iron" if i % 2 else "accent", V(0, y - 15, 0), V(0, y + 15, 0), sp["radius"] * 1.25, 8 if lo else 16)
        if not lo:
            for y, way in ((sp["from"], -1), (sp["to"], 1)):
                dome(M, "plate", (0, y, 0), sp["radius"] * 0.9, rot_z(math.pi) if way < 0 else None, 16, 3, 0.35)
        return M

    def ring(lo):
        M = Mesh(bevel=0 if lo else 3)
        for i in range(r["sides"]):
            a, b = i / r["sides"] * math.tau, (i + 1) / r["sides"] * math.tau
            beam(M, "rust" if i % 3 else "ochre", round_(a, r["radius"]), round_(b, r["radius"]), r["wide"], r["high"])
            if not lo:
                box(M, "iron", tuple(round_(a, r["radius"])), (r["wide"] * 1.2, r["high"] * 1.2, 30), rot_y(-a))
        return M

    def spokes(lo):
        M = Mesh()
        for i in range(s["spokes"]["count"]):
            a = i / s["spokes"]["count"] * math.tau
            beam(M, "iron", round_(a, sp["radius"] * 0.8), round_(a, r["radius"]), s["spokes"]["wide"], s["spokes"]["wide"])
            if not lo:
                beam(M, "iron", round_(a, sp["radius"] * 0.9, sp["to"] * 0.7), round_(a, r["radius"] * 0.72), 10, 10)
                cyl(M, "plate", round_(a + 0.03, sp["radius"]), round_(a + 0.03, r["radius"] * 0.95), 5, 5)
        return M

    def modules(lo):
        M = Mesh(bevel=0 if lo else 2)
        m = s["modules"]
        for i in range(m["count"]):
            a = (i + rand.random() * 0.6) / m["count"] * math.tau
            w, h = m["size"] * (0.5 + rand.random() * 0.5), m["size"] * (0.4 + rand.random() * 0.8)
            up = 1 if rand.random() < 0.65 else -1
            box(M, "ochre" if rand.random() < 0.3 else ("plate" if rand.random() < 0.4 else "rust"), tuple(round_(a, r["radius"], up * (r["high"] / 2 + h / 2 - 4))), (r["wide"] * (0.7 + rand.random() * 0.4), h, w), rot_y(-a))
        return M

    def docks(lo):
        M = Mesh()
        dk = s["docks"]
        for i in range(dk["count"]):
            a = i / dk["count"] * math.tau
            beam(M, "iron", round_(a, r["radius"]), round_(a, dk["reach"] - 20), dk["wide"], dk["wide"])
            box(M, "rust", tuple(round_(a, dk["reach"] - 10)), (20, dk["wide"] * 0.8, dk["wide"] * 3), rot_y(-a))
            box(M, "glow-lamp", tuple(round_(a, dk["reach"] + 1)), (2, 8, dk["wide"] * 2.4), rot_y(-a))
            if not lo:
                for k in range(4):
                    octa(M, "glow-green", round_(a, r["radius"] + (dk["reach"] - r["radius"]) * (k + 0.5) / 4, dk["wide"] * 0.6), 4)
        return M

    def guns(lo):
        M = Mesh()
        g = s["guns"]
        for i in range(g["count"]):
            a = (i + 0.5) / g["count"] * math.tau
            y = r["high"] / 2 + g["block"] * 0.4
            box(M, "iron", tuple(round_(a, r["radius"], y)), (g["block"], g["block"] * 0.8, g["block"]), rot_y(-a), taper=0.75)
            for off in (-0.012, 0.012):
                cyl(M, "iron", round_(a + off, r["radius"] + 20, y), round_(a + off, r["radius"] + g["barrel"], y + 6), 8, 6)
        return M

    def dish(lo):
        M = Mesh()
        d = s["dish"]
        hub = V(sp["radius"] * 0.9, d["y"], 0)
        tip = rot_z(-0.55)
        bowl = [(d["radius"] * i / 4, d["radius"] * 0.35 * (i / 4) ** 2) for i in range(5)]
        lathe(M, "ochre", bowl, hub, tip, 10 if lo else 20)
        beam(M, "iron", V(0, sp["to"], 0), hub, 26, 26)
        cyl(M, "iron", hub, hub + tip @ V(0, d["radius"] * 0.7, 0), 6, 6)
        if not lo:
            sphere(M, "glow-lamp", hub + tip @ V(0, d["radius"] * 0.7, 0), 10, 8, 5)
        return M

    def mast(lo):
        M = Mesh()
        cyl(M, "iron", V(-40, sp["to"], 0), V(-40, sp["to"] + s["mast"]["tall"], 0), 10, 6)
        for u in (0.45, 0.75):
            box(M, "iron", (-40, sp["to"] + s["mast"]["tall"] * u, 0), (12, 8, 120 * (1.4 - u)))
        sphere(M, "glow-red", V(-40, sp["to"] + s["mast"]["tall"], 0), 14, 8, 5)
        return M

    def lights(lo):
        M = Mesh()
        for i in range(s["lights"]["count"]):
            a, sz = rand.random() * math.tau, s["lights"]["size"]
            if rand.random() < 0.7:
                box(M, "glow-lamp", tuple(round_(a, r["radius"] * math.cos(math.pi / r["sides"]) + r["wide"] / 2 + 3, (rand.random() - 0.5) * r["high"] * 0.6)), (2, sz * 0.7, sz * 1.4), rot_y(-a))
            else:
                box(M, "glow-lamp", tuple(round_(a, sp["radius"] + 1, sp["from"] + rand.random() * (sp["to"] - sp["from"]))), (2, sz, sz * 0.7), rot_y(-a))
        return M

    return {"spindle": spindle, "ring": ring, "spokes": spokes, "modules": modules, "docks": docks, "guns": guns, "dish": dish, "mast": mast, "lights": lights}


BUILD = {
    "dreadnought": dreadnought, "destroyer": lance, "frigate": interdictor, "sensor": sensor, "tender": sensor,
    "corvette": corvette, "cruiser": girder, "carrier": hive, "station": station, "bulwark": bulwark, "minelayer": minelayer,
}
# What the far level keeps: the pieces that make the silhouette from above (the same as src/view/ships.ts's FAR, with
# the navy's livery added: its chevron is what says navy from the top-down board).
FAR = {
    "dreadnought": ["hull", "spinal", "citadel", "fins", "drives"],
    "destroyer": ["hull", "spinal", "fin", "drives"],
    "frigate": ["hull", "wells", "bridge", "drives"],
    "sensor": ["hull", "dish", "booms", "drives"],
    "tender": ["hull", "booms", "drives"],
    "corvette": ["spine", "prow", "drive", "cannon"],
    "cruiser": ["spine", "prow", "ribs", "plating", "drive"],
    "carrier": ["keel", "head", "combs", "drives"],
    "station": ["spindle", "ring", "spokes", "docks"],
    "bulwark": ["body", "belly", "belts", "drives"],
    "minelayer": ["spine", "prow", "ribs", "drive"],
}


# --- out to Blender --------------------------------------------------------------------------------------------------
def to_bmesh(M, names):
    """One piece as a bmesh in Blender's frame: welded where asked, normals out, chamfered where asked."""
    bm = bmesh.new()
    vs = [bm.verts.new((p.x, -p.z, p.y)) for p in M.v]
    for f, mat, sm in zip(M.f, M.m, M.s):
        try:
            face = bm.faces.new([vs[i] for i in f])
        except ValueError:  # a face already there (two primitives share it)
            continue
        face.material_index = names.index(mat)
        face.smooth = sm
    if M.weld:
        bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=0.01)
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    if M.bevel:
        edges = [e for e in bm.edges if len(e.link_faces) == 2 and e.calc_face_angle(0) > math.radians(28)]
        if edges:
            bmesh.ops.bevel(bm, geom=edges, offset=M.bevel, offset_type="OFFSET", segments=1, profile=0.5, affect="EDGES", clamp_overlap=True)
    # A smooth face meeting a flat one (a cylinder's cap) keeps a hard edge.
    for e in bm.edges:
        lf = e.link_faces
        if len(lf) == 2 and lf[0].smooth != lf[1].smooth:
            e.smooth = False
    return bm


def build_lod(kind, sheet, lo, mats):
    names = list(mats)
    whole = bmesh.new()
    pieces = BUILD[kind](sheet)
    tris = {}
    for name, make in pieces.items():
        if lo and name not in FAR[kind]:
            continue
        made = make(lo)
        for M in (made if isinstance(made, list) else [made]):
            bm = to_bmesh(M, names)
            tmp = bpy.data.meshes.new("tmp")
            bm.to_mesh(tmp)
            bm.free()
            whole.from_mesh(tmp)
            bpy.data.meshes.remove(tmp)
            tris[name] = tris.get(name, 0) + M.tris()
    me = bpy.data.meshes.new(f"{kind}-{'far' if lo else 'near'}")
    whole.to_mesh(me)
    whole.free()
    for n in names:
        me.materials.append(mats[n])
    o = bpy.data.objects.new("far" if lo else "near", me)
    bpy.context.scene.collection.objects.link(o)
    return o, tris


def count_tris(o):
    return sum(len(p.vertices) - 2 for p in o.data.polygons)


# --- stills to judge it by -------------------------------------------------------------------------------------------
def shots(kind, sheet, near, far):
    scene = bpy.context.scene
    for engine in ("BLENDER_EEVEE_NEXT", "BLENDER_EEVEE"):
        try:
            scene.render.engine = engine
            break
        except TypeError:
            pass
    scene.render.resolution_x, scene.render.resolution_y = 960, 600
    scene.render.film_transparent = False
    if not scene.world:
        scene.world = bpy.data.worlds.new("space")
    scene.world.color = (0.004, 0.006, 0.012)
    try:
        scene.eevee.use_bloom = True
    except AttributeError:
        pass
    if not bpy.data.objects.get("sun"):
        sun = bpy.data.objects.new("sun", bpy.data.lights.new("sun", "SUN"))
        sun.data.energy = 3.5
        sun.rotation_euler = (math.radians(50), math.radians(10), math.radians(35))
        scene.collection.objects.link(sun)
        fill = bpy.data.objects.new("fill", bpy.data.lights.new("fill", "SUN"))
        fill.data.energy = 0.8
        fill.data.color = (0.6, 0.8, 1.0)
        fill.rotation_euler = (math.radians(-60), 0, math.radians(200))
        scene.collection.objects.link(fill)
        cam = bpy.data.objects.new("cam", bpy.data.cameras.new("cam"))
        cam.data.lens = 50
        cam.data.clip_end = 100000
        scene.collection.objects.link(cam)
        scene.camera = cam
    cam = scene.camera
    r = max(sheet["length"], sheet["beam"], sheet["height"]) * 0.62
    os.makedirs(SHOTS, exist_ok=True)
    views = (("three", (0.75, -0.85, 0.55), near, 2.2), ("top", (0.0, -0.001, 1.0), near, 2.2), ("belly", (0.45, -0.5, -0.8), near, 1.5), ("rts", (0.0, -0.6, 1.0), near, 7.0), ("far", (0.75, -0.85, 0.55), far, 2.2))
    for name, d, show, dist in views:
        near.hide_render, far.hide_render = show is not near, show is not far
        dv = Vector(d).normalized()
        cam.location = dv * r * dist
        cam.rotation_euler = (-dv).to_track_quat("-Z", "Y" if name != "top" else "Y").to_euler()
        scene.render.filepath = os.path.join(SHOTS, f"{kind}-{name}.png")
        bpy.ops.render.render(write_still=True)
    near.hide_render = far.hide_render = False


def main():
    with open(SHEETS) as f:
        sheets = json.load(f)
    print(f"hulls: Blender {bpy.app.version_string}, {len(sheets)} hulls")
    os.makedirs(OUT, exist_ok=True)
    report = []
    for sheet in sheets:
        kind = sheet["id"]
        bpy.ops.wm.read_factory_settings(use_empty=True)
        mats = materials(sheet["side"])
        near, near_tris = build_lod(kind, sheet, False, mats)
        far, _ = build_lod(kind, sheet, True, mats)
        n, fr = count_tris(near), count_tris(far)
        if fr * 2 >= n:
            raise SystemExit(f"hulls: {kind}'s far level has {fr} triangles, not under half its near {n}")
        try:
            shots(kind, sheet, near, far)
        except Exception as e:  # no way to render here: the model is still written
            print(f"hulls: {kind}: no stills ({e})")
        bpy.ops.object.select_all(action="DESELECT")
        near.select_set(True)
        far.select_set(True)
        path = os.path.join(OUT, f"{kind}.glb")
        bpy.ops.export_scene.gltf(filepath=path, export_format="GLB", use_selection=True, export_apply=True, export_yup=True,
                                  export_normals=True, export_texcoords=False, export_meshopt_compression_enable=True)
        heavy = sorted(near_tris.items(), key=lambda kv: -kv[1])[:3]
        line = f"{kind}: near {n} tris, far {fr}, {os.path.getsize(path) // 1024} KB; heaviest {', '.join(f'{a} {b}' for a, b in heavy)}"
        print("hulls: " + line)
        report.append(line)
    with open(os.path.join(SHOTS, "report.txt"), "w") as f:
        f.write("\n".join(report) + "\n")


main()
sys.stdout.flush()
