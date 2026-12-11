# @rustybuns/models

three.js models apps share, made in code (seeded, no Blender scripts). Each app brings its own materials.
How the parts and atoms fit together: [docs/atoms.md](docs/atoms.md), [docs/cutaways.md](docs/cutaways.md).

## From our model to a real tool

Anything made here can go out as a file someone keeps working on elsewhere. `@rustybuns/models/glb` does it, in a page or
under Bun:

| File | Units | Opens in | Keeps |
| --- | --- | --- | --- |
| GLB (`toGlb`) | metres | Blender, game engines, VR viewers, three.js | shape, colours, materials |
| STL (`toStl`, binary) | millimetres | SolidCraft, FreeCAD, other CAD tools, slicers | shape only |
| OBJ (`toObj`) | millimetres | most 3D and CAD tools | shape only |

- In a page, `saveModel(object, name, kind)` downloads it. `modelFile(object, kind)` gives the bytes.
- Pass `bare(object)` to export a scene: it drops lines, sprites, points and anything marked `userData.overlay`
  (grids, outlines, labels). STLExporter and OBJExporter write hidden meshes too, so hiding them isn't enough.
- CAD tools read a bare number as millimetres, so STL and OBJ are scaled by 1000. A 60 m field is 60 000 mm across.
- SolidCraft opens STL, OBJ and 3MF as mesh bodies. You can extrude off a flat face or cut into one, but there's no
  history to edit. An editable hand-off (a SolidCraft command script per speaker panel) is #7911.
- Where it's wired: the Stage Builder's **Export** (`apps/fm-daw/src/studio/stage-page.ts`, `BuildView.file`) and the
  speaker page's **GLB** and **STL** buttons (`apps/fm-daw/src/speakers/main.ts`).
- Bringing a file back in (GLB into the Stage Builder) is #7907.
