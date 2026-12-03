# Clean up a Meshy shape the Asset Queue tags "needs Blender" (#6925): weld doubles, drop loose pieces, close holes,
# point the normals out, put the origin at the bottom centre, and write the GLB back. No textures, rigs or clips:
# Meshy Studio does those after. Each model also gets facts (JSON) and a before and an after picture.
# Runs on the builder Mac only, through the Blender queue (engine/blender-fix.ts sends it):
#   blender -b --factory-startup --python-exit-code 1 -P cleanup.py -- in.glb out.glb facts.json opts.json before.png after.png [...]
# opts.json: {"keepPieces", "keepHoles", "keepOrigin", "flipNormals": bool, "mergeMm": number or null, "note": str}
import bpy, bmesh, sys, os, json, runpy, traceback
from mathutils import Vector

HERE = os.path.dirname(os.path.abspath(__file__))
SHEET = os.path.join(HERE, "..", "..", "codesplitter", "scripts", "glb-sheet.py")


def load_sheet():
    """glb-sheet.py's sheet(): run with no pairs after "--", it only defines it."""
    argv = sys.argv
    sys.argv = [argv[0], "--"]
    try:
        return runpy.run_path(SHEET)["sheet"]
    finally:
        sys.argv = argv


def islands(bm):
    bm.faces.index_update()
    seen, out = set(), []
    for f in bm.faces:
        if f.index in seen:
            continue
        seen.add(f.index)
        group, stack = [f], [f]
        while stack:
            for e in stack.pop().edges:
                for g in e.link_faces:
                    if g.index not in seen:
                        seen.add(g.index); group.append(g); stack.append(g)
        out.append(group)
    return out


def open_edges(bm):
    return [e for e in bm.edges if len(e.link_faces) == 1]


def holes(bm):
    """Rings of open edges: each is one hole."""
    bm.edges.index_update()
    edges = open_edges(bm)
    seen, n = set(), 0
    for e in edges:
        if e.index in seen:
            continue
        n += 1
        seen.add(e.index)
        stack = [e]
        while stack:
            for v in stack.pop().verts:
                for x in v.link_edges:
                    if x.index not in seen and len(x.link_faces) == 1:
                        seen.add(x.index); stack.append(x)
    return n


def stats(bm):
    h = holes(bm)
    return {"verts": len(bm.verts), "faces": len(bm.faces), "pieces": len(islands(bm)), "holes": h,
            "closed": h == 0 and all(len(e.link_faces) == 2 for e in bm.edges)}


def area(group):
    return sum(f.calc_area() for f in group)


def one_mesh():
    """Every mesh in the file joined into one object, transforms applied, nothing else left in the scene."""
    meshes = [o for o in bpy.context.scene.objects if o.type == "MESH"]
    if not meshes:
        raise RuntimeError("no mesh in the file")
    bpy.ops.object.select_all(action="DESELECT")
    for o in meshes:
        o.select_set(True)
    bpy.context.view_layer.objects.active = meshes[0]
    bpy.ops.object.parent_clear(type="CLEAR_KEEP_TRANSFORM")
    bpy.ops.object.transform_apply(location=True, rotation=True, scale=True)
    if len(meshes) > 1:
        bpy.ops.object.join()
    obj = bpy.context.view_layer.objects.active
    for o in list(bpy.context.scene.objects):
        if o is not obj:
            bpy.data.objects.remove(o, do_unlink=True)
    return obj


def clean(src, dst, opts):
    bpy.ops.wm.read_factory_settings(use_empty=True)
    bpy.ops.import_scene.gltf(filepath=src)
    obj = one_mesh()
    bm = bmesh.new()
    bm.from_mesh(obj.data)
    lo = Vector((min(v.co.x for v in bm.verts), min(v.co.y for v in bm.verts), min(v.co.z for v in bm.verts)))
    hi = Vector((max(v.co.x for v in bm.verts), max(v.co.y for v in bm.verts), max(v.co.z for v in bm.verts)))
    mm = opts.get("mergeMm")
    dist = mm / 1000 if mm is not None else max((hi - lo).length * 1e-5, 1e-7)
    facts = {"file": os.path.basename(src), "note": opts.get("note", ""), "rawVerts": len(bm.verts), "mergeDistance": dist}

    # Measured on a welded copy, so split UV seams don't count as holes or pieces.
    look = bm.copy()
    bmesh.ops.remove_doubles(look, verts=look.verts, dist=dist)
    facts["before"] = stats(look)
    look.free()

    # 1 merge doubles
    n = len(bm.verts)
    bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=dist)
    facts["merged"] = n - len(bm.verts)

    # 2 loose pieces: stray verts and edges always go; faces apart from the biggest piece unless the note keeps them
    bmesh.ops.delete(bm, geom=[e for e in bm.edges if not e.link_faces], context="EDGES")
    bmesh.ops.delete(bm, geom=[v for v in bm.verts if not v.link_faces], context="VERTS")
    removed = 0
    if not opts.get("keepPieces"):
        parts = sorted(islands(bm), key=area, reverse=True)
        drop = [f for p in parts[1:] for f in p]
        removed = len(parts) - 1
        if drop:
            bmesh.ops.delete(bm, geom=drop, context="FACES")
    facts["removedPieces"] = removed

    # 3 holes
    filled = 0
    if not opts.get("keepHoles"):
        filled = holes(bm)
        made = bmesh.ops.holes_fill(bm, edges=open_edges(bm), sides=0)["faces"]
        if made:
            bmesh.ops.triangulate(bm, faces=made)
    facts["filledHoles"] = filled

    # 4 normals out (or in, when the note says the model is inside out on purpose)
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    if opts.get("flipNormals"):
        bmesh.ops.reverse_faces(bm, faces=bm.faces)

    # 5 origin at the bottom centre (Blender is Z up; the GLB comes out Y up)
    if not opts.get("keepOrigin") and bm.verts:
        lo = Vector((min(v.co.x for v in bm.verts), min(v.co.y for v in bm.verts), min(v.co.z for v in bm.verts)))
        hi = Vector((max(v.co.x for v in bm.verts), max(v.co.y for v in bm.verts), max(v.co.z for v in bm.verts)))
        shift = Vector(((lo.x + hi.x) / 2, (lo.y + hi.y) / 2, lo.z))
        bmesh.ops.translate(bm, verts=bm.verts, vec=-shift)
        facts["originMoved"] = [shift.x, shift.y, shift.z]

    facts["after"] = stats(bm)
    bm.to_mesh(obj.data)
    bm.free()
    obj.data.update()
    obj.location = (0, 0, 0)
    bpy.ops.export_scene.gltf(filepath=dst, export_format="GLB", use_selection=False)
    return facts


def main():
    args = sys.argv[sys.argv.index("--") + 1:]
    sheet = load_sheet()
    bad = 0
    for i in range(0, len(args) - 5, 6):
        src, dst, facts_out, opts_in, before, after = args[i:i + 6]
        with open(opts_in) as f:
            opts = json.load(f)
        try:
            facts = clean(src, dst, opts)
            sheet(src, before)
            sheet(dst, after)
        except Exception as e:
            traceback.print_exc()
            facts = {"file": os.path.basename(src), "note": opts.get("note", ""), "error": str(e)[:500]}
            bad += 1
        with open(facts_out, "w") as f:
            json.dump(facts, f, indent=2)
        print("cleanup", src, "->", json.dumps(facts.get("after") or facts.get("error")))
    print(f"cleanup: {len(args) // 6 - bad} cleaned, {bad} failed")


main()
