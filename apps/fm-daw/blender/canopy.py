# The Lakeside Gathering's canopy: kites of two-way stretch lycra tied corner to corner, held far over the dance floor
# on bamboo poles 40 ft (12.2 m) tall, open in the middle. Modelled here, draped once by Blender's cloth solver, and
# written to public/canopy/canopy.glb; src/studio/canopy.ts stands it up and moves it in the wind.
#
#   bun run blender add --out public/canopy --out blender/out blender/canopy.py        (from apps/fm-daw; runs on Bob)
#
# The cloth: RINGS rings of AROUND kites on a polar diamond grid, each kite's four corners on the grid's knots. A knot
# is where four kites are tied together, so it is pinned; the solver shrinks every kite (lycra is cut smaller than its
# span and stretched to its ties) and lets it hang, which pulls each edge into the curve between two ties and opens the
# petal-shaped gaps of sky between kites. Should the solve go wrong (a kite thrown metres from where it was laid), the
# laid shape, which already has the curve and a little belly, is written instead, and the log says so.
#
# What the page needs to move it, in the file: UV 0 is the kite's own (u, v), 0 or 1 at a tie, so the page knows how
# free each point is; UV 1 is (the kite's phase 0..1, its span in metres / 10). Materials are named for the dye
# (lycra-amber, -orange, -red, -crimson, -black) and for the rig (bamboo, rope, steel, lamp); the page paints them.
#
# Blender's frame: z up, metres. The exporter turns it to y up.
import math
import os
import random
import sys

import bmesh
import bpy
from mathutils import Matrix, Vector

HERE = os.path.dirname(os.path.abspath(__file__))
GLB = os.path.join(HERE, "..", "public", "canopy", "canopy.glb")
SHOTS = os.path.join(HERE, "out")

AROUND, RINGS, GRID = 22, 9, 8
R0, R_RIM = 2.0, 22.5                       # the open ring in the middle, and the rim: 45 m (150 ft) across
GROW = (R_RIM / R0) ** (1 / (RINGS + 1))
STEP = math.tau / AROUND
# how high each ring of knots hangs: up to the main poles' ring, down over the outer poles to the rim's ropes
HEIGHT = [10.4, 10.6, 10.9, 11.15, 11.4, 11.55, 11.6, 10.7, 9.7, 9.0, 6.8]
MAIN, OUTER = 6, 9                          # the rings the poles stand in, every second knot of each
POLE_MAIN, POLE_OUTER = 12.2, 9.6           # pole heights: the cloth is lashed a little under each top
SAG = {MAIN: 0.5, OUTER: 0.6}               # a knot between two poles hangs this much lower
STAKE_R = 27.5

DYES = {
    "lycra-amber": (0xF6, 0x94, 0x1F), "lycra-orange": (0xEF, 0x6A, 0x1A), "lycra-red": (0xE2, 0x3A, 0x1F),
    "lycra-crimson": (0xB9, 0x26, 0x1B), "lycra-black": (0x1D, 0x15, 0x17),
}
RIG = {
    "bamboo": ((0xB0, 0x8A, 0x4E), 0.55, 0.0), "rope": ((0xD8, 0xCB, 0xA8), 0.95, 0.0),
    "steel": ((0x8A, 0x8F, 0x98), 0.4, 0.8), "lamp": ((0xFF, 0xE2, 0xA0), 0.3, 0.0),
}


def linear(c):
    c /= 255
    return c / 12.92 if c <= 0.04045 else ((c + 0.055) / 1.055) ** 2.4


def material(name, rgb, rough=0.85, metal=0.0):
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    b = m.node_tree.nodes.get("Principled BSDF")
    if b:
        b.inputs["Base Color"].default_value = (linear(rgb[0]), linear(rgb[1]), linear(rgb[2]), 1)
        b.inputs["Roughness"].default_value = rough
        b.inputs["Metallic"].default_value = metal
    m.diffuse_color = (linear(rgb[0]), linear(rgb[1]), linear(rgb[2]), 1)
    return m


def is_pole(k, i):
    return (k == MAIN and i % 2 == 0) or (k == OUTER and i % 2 == 1)


def knot(k, i):
    """Knot `i` of ring `k`: odd rings sit half a step round from even ones."""
    a = (i + (k % 2) / 2) * STEP
    r = R0 * GROW ** k
    z = HEIGHT[k] - (0 if is_pole(k, i) or k not in SAG else SAG[k])
    return Vector((r * math.sin(a), r * math.cos(a), z))


def corners(k, i):
    """Kite `i` of ring `k`: its inner knot, the knot to its right, its outer knot, the knot to its left."""
    right, left = (i, i - 1) if k % 2 == 0 else (i + 1, i)
    return knot(k, i), knot(k + 1, right % AROUND), knot(k + 2, i), knot(k + 1, left % AROUND)


def dye(k, i):
    if k < 3:
        return "lycra-amber" if k % 2 == 0 else "lycra-orange"
    if k % 2 == 1 and (i + k // 2) % 3 == 0:
        return "lycra-black"
    return "lycra-red" if k % 2 == 0 else "lycra-crimson"


def cloth():
    """Every kite as a GRID x GRID sheet, laid with its edges already drawn in a little and a slight belly."""
    names = list(DYES)
    bm = bmesh.new()
    uv, panel = bm.loops.layers.uv.new("uv"), bm.loops.layers.uv.new("panel")
    pins, rnd = [], random.Random(7)
    for k in range(RINGS):
        for i in range(AROUND):
            a, b, c, d = corners(k, i)
            mid, span = (a + b + c + d) / 4, max((c - a).length, (b - d).length)
            phase, grid = rnd.random(), []
            for row in range(GRID + 1):
                v = row / GRID
                for col in range(GRID + 1):
                    u = col / GRID
                    p = a * (1 - u) * (1 - v) + b * u * (1 - v) + c * u * v + d * (1 - u) * v
                    free = 1 - (1 - 4 * u * (1 - u)) * (1 - 4 * v * (1 - v))
                    p = p + (mid - p) * 0.14 * free
                    p.z -= 0.035 * span * 16 * u * (1 - u) * v * (1 - v)
                    vert = bm.verts.new(p)
                    grid.append((vert, u, v))
                    if (row in (0, GRID)) and (col in (0, GRID)):
                        pins.append(vert)
            for row in range(GRID):
                for col in range(GRID):
                    q = [grid[row * (GRID + 1) + col], grid[row * (GRID + 1) + col + 1],
                         grid[(row + 1) * (GRID + 1) + col + 1], grid[(row + 1) * (GRID + 1) + col]]
                    f = bm.faces.new([x[0] for x in q])
                    f.material_index, f.smooth = names.index(dye(k, i)), True
                    for loop, x in zip(f.loops, q):
                        loop[uv].uv = (x[1], x[2])
                        loop[panel].uv = (phase, span / 10)
    bm.normal_update()
    for f in bm.faces:
        if f.normal.z < 0:
            f.normal_flip()
    bm.verts.index_update()
    pinned = [v.index for v in pins]
    me = bpy.data.meshes.new("cloth")
    bm.to_mesh(me)
    bm.free()
    for n in names:
        me.materials.append(material(n, DYES[n], 0.9))
    o = bpy.data.objects.new("cloth", me)
    bpy.context.scene.collection.objects.link(o)
    o.vertex_groups.new(name="pin").add(pinned, 1.0, "REPLACE")
    return o


def drape(o, frames=45):
    """Hang the cloth from its ties. True when the solve held together and the cloth now has its shape."""
    laid = [v.co.copy() for v in o.data.vertices]
    try:
        m = o.modifiers.new("cloth", "CLOTH")
        s = m.settings
        s.vertex_group_mass = "pin"
        s.quality = 10
        s.mass = 0.012
        s.shrink_min = 0.12
        s.tension_stiffness, s.compression_stiffness, s.shear_stiffness, s.bending_stiffness = 12, 12, 4, 0.05
        s.tension_damping, s.compression_damping, s.shear_damping, s.bending_damping = 8, 8, 8, 1
        s.air_damping = 4
        m.collision_settings.use_collision = False
        m.collision_settings.use_self_collision = False
        scene = bpy.context.scene
        scene.frame_start, scene.frame_end = 1, frames
        m.point_cache.frame_start, m.point_cache.frame_end = 1, frames
        for f in range(1, frames + 1):
            scene.frame_set(f)
        hung = o.evaluated_get(bpy.context.evaluated_depsgraph_get())
        now = [v.co.copy() for v in hung.data.vertices]
        o.modifiers.remove(m)
        scene.frame_set(1)
        if len(now) != len(laid):
            print("canopy: the solve changed the point count; keeping the laid shape")
            return False
        moved = [(a - b).length for a, b in zip(now, laid)]
        worst, mean = max(moved), sum(moved) / len(moved)
        print(f"canopy: draped in {frames} frames; points moved {mean:.3f} m on average, {worst:.3f} m at most")
        if not all(math.isfinite(x) for x in moved) or worst > 1.5:
            print("canopy: the solve blew up; keeping the laid shape")
            return False
        for v, p in zip(o.data.vertices, now):
            v.co = p
        o.data.update()
        return True
    except Exception as e:  # a solver setting this Blender doesn't have: say so and keep the laid shape
        print(f"canopy: no cloth solve ({e}); keeping the laid shape")
        for mod in list(o.modifiers):
            o.modifiers.remove(mod)
        return False


def tube(bm, pts, radii, seg, mat, cap=True):
    """A round tube through `pts` (near enough straight), `radii` thick at each."""
    axis = (pts[-1] - pts[0]).normalized()
    ref = Vector((0, 0, 1)) if abs(axis.z) < 0.9 else Vector((1, 0, 0))
    a = axis.cross(ref).normalized()
    b = axis.cross(a)
    rings = [[bm.verts.new(p + (a * math.cos(j * math.tau / seg) + b * math.sin(j * math.tau / seg)) * r)
              for j in range(seg)] for p, r in zip(pts, radii)]
    faces = []
    for r0, r1 in zip(rings, rings[1:]):
        for j in range(seg):
            faces.append(bm.faces.new((r0[j], r0[(j + 1) % seg], r1[(j + 1) % seg], r1[j])))
    if cap:
        faces.append(bm.faces.new(rings[-1]))
        faces.append(bm.faces.new(list(reversed(rings[0]))))
    for f in faces:
        f.material_index, f.smooth = mat, True


def ball(bm, at, radius, mat):
    before = len(bm.faces)
    bmesh.ops.create_icosphere(bm, subdivisions=1, radius=radius, matrix=Matrix.Translation(at))
    bm.faces.ensure_lookup_table()
    for f in list(bm.faces)[before:]:
        f.material_index, f.smooth = mat, True


def bamboo(bm, foot, height, rnd, mat):
    """A bamboo pole: thick at the foot, a ridge at every joint, never quite straight."""
    lean = Vector((rnd.uniform(-1, 1), rnd.uniform(-1, 1), 0)) * 0.1
    pts, radii, z, joint = [], [], 0.0, rnd.uniform(0.3, 0.5)
    def add(z, swell=1.0):
        s = z / height
        pts.append(foot + Vector((0, 0, z)) + lean * math.sin(math.pi * s))
        radii.append((0.115 - 0.05 * s) * swell)
    add(0)
    while joint < height - 0.1:
        add(joint - 0.035)
        add(joint, 1.13)
        add(joint + 0.035)
        joint += rnd.uniform(0.5, 0.68)
    add(height)
    tube(bm, pts, radii, 9, mat)


def rig():
    """The poles, the lashings and ties, the rim's ropes to their stakes, and the lamp mast in the open middle."""
    names = list(RIG)
    B, R, S, L = (names.index(n) for n in ("bamboo", "rope", "steel", "lamp"))
    bm, rnd = bmesh.new(), random.Random(11)
    for k, tall in ((MAIN, POLE_MAIN), (OUTER, POLE_OUTER)):
        for i in range(AROUND):
            if not is_pole(k, i):
                continue
            at = knot(k, i)
            bamboo(bm, Vector((at.x, at.y, 0)), tall, rnd, B)
            # the lashing: rope wound round the pole where the cloth is tied on
            tube(bm, [at + Vector((0, 0, dz)) for dz in (-0.12, 0.12)], [0.1, 0.1], 8, R)
    for k in range(RINGS + 2):
        for i in range(AROUND):
            if not is_pole(k, i):
                ball(bm, knot(k, i), 0.05 + 0.006 * k, R)
    for i in range(AROUND):
        top = knot(RINGS + 1, i)
        out = Vector((top.x, top.y, 0)).normalized()
        peg = out * STAKE_R
        tube(bm, [top, peg + Vector((0, 0, 0.25))], [0.014, 0.014], 5, R, cap=False)
        tube(bm, [peg - out * 0.12 + Vector((0, 0, -0.1)), peg + out * 0.1 + Vector((0, 0, 0.45))], [0.018, 0.018], 6, S)
    mast = 13.4
    tube(bm, [Vector((0, 0, 0)), Vector((0, 0, mast))], [0.07, 0.045], 10, S)
    for side in (-1, 1):
        tube(bm, [Vector((0, 0, mast - 0.1)), Vector((side * 0.7, 0, mast + 0.15))], [0.03, 0.03], 6, S)
        ball(bm, Vector((side * 0.78, 0, mast + 0.08)), 0.16, L)
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces[:])
    me = bpy.data.meshes.new("rig")
    bm.to_mesh(me)
    bm.free()
    for n in names:
        rgb, rough, metal = RIG[n]
        me.materials.append(material(n, rgb, rough, metal))
    o = bpy.data.objects.new("rig", me)
    bpy.context.scene.collection.objects.link(o)
    return o


def shots():
    """Two stills to judge it by: from the floor looking out under the cloth, and from the air."""
    scene = bpy.context.scene
    for engine in ("BLENDER_EEVEE_NEXT", "BLENDER_EEVEE"):
        try:
            scene.render.engine = engine
            break
        except TypeError:
            pass
    scene.render.resolution_x, scene.render.resolution_y = 1280, 720
    world = bpy.data.worlds.new("world")
    world.color = (0.62, 0.74, 0.86)
    scene.world = world
    sun = bpy.data.objects.new("sun", bpy.data.lights.new("sun", "SUN"))
    sun.data.energy = 4
    sun.rotation_euler = (math.radians(40), 0, math.radians(30))
    scene.collection.objects.link(sun)
    ground = bpy.data.meshes.new("ground")
    g = bmesh.new()
    bmesh.ops.create_circle(g, cap_ends=True, segments=48, radius=60)
    g.to_mesh(ground)
    g.free()
    ground.materials.append(material("grass", (0xB7, 0x9A, 0x4E), 1))
    floor = bpy.data.objects.new("ground", ground)
    scene.collection.objects.link(floor)
    cam = bpy.data.objects.new("cam", bpy.data.cameras.new("cam"))
    cam.data.lens = 20
    scene.collection.objects.link(cam)
    scene.camera = cam
    os.makedirs(SHOTS, exist_ok=True)
    for name, where, look in (("under", (3, -19, 1.7), (0, 2, 9.5)), ("air", (34, -40, 30), (0, 0, 6))):
        cam.location = where
        cam.rotation_euler = (Vector(look) - cam.location).to_track_quat("-Z", "Y").to_euler()
        scene.render.filepath = os.path.join(SHOTS, f"canopy-{name}.png")
        bpy.ops.render.render(write_still=True)
    bpy.data.objects.remove(floor)
    bpy.data.objects.remove(sun)
    bpy.data.objects.remove(cam)


def main():
    bpy.ops.wm.read_factory_settings(use_empty=True)
    print(f"canopy: Blender {bpy.app.version_string}")
    sheet = cloth()
    draped = drape(sheet)
    poles = rig()
    try:
        shots()
    except Exception as e:  # no display to render with: the model is still written
        print(f"canopy: no stills ({e})")
    os.makedirs(os.path.dirname(GLB), exist_ok=True)
    bpy.ops.object.select_all(action="DESELECT")
    sheet.select_set(True)
    poles.select_set(True)
    bpy.ops.export_scene.gltf(filepath=GLB, export_format="GLB", use_selection=True, export_apply=True, export_yup=True)
    tris = sum(len(p.vertices) - 2 for o in (sheet, poles) for p in o.data.polygons)
    print(f"canopy: {RINGS * AROUND} kites, {tris} triangles, {'draped by the solver' if draped else 'laid shape'} -> "
          f"{os.path.relpath(GLB)} ({os.path.getsize(GLB) // 1024} KB)")


main()
sys.stdout.flush()
