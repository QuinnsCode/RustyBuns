# @rustybuns/models

three.js models apps share, made in code (seeded, no Blender scripts). Each app brings its own materials.
How the parts and atoms fit together: [docs/atoms.md](docs/atoms.md), [docs/cutaways.md](docs/cutaways.md).

## Things for a home

`@rustybuns/models/home` builds what a room needs to be lived in: `home("sofa", { wide: 2.4, colors: { cloth: "#2f6f66" } })`.
Real metres, its front toward -z, on y = 0. `homeSpots(id)` says where a person sits, lies or stands to use it and where
their hands go; `settle(human, spot)` in `@rustybuns/models/home-pose` puts a body there. `homeLod(id)` swaps in the light version from across a room. All of them share one set of materials
(`home-look.ts`), so a new colour is a new material and never a new picture.

`@rustybuns/models/home-ids` is the same list as plain data, with no three.js, for a guard in a Worker: each id, how wide
it comes, where it goes, the triangles it may cost, and the short set of colours it is offered in (`swatches(id)`).

What a home needs, what there is and what is missing is `home-list.ts`. `bun packages/models/scripts/home-list.ts` prints
the counts and what to make next (`--all`: everything, by room). A thing counts as made once `home.ts` builds it.
`bun packages/models/scripts/home-sheet.ts <dir>` takes the pictures, each with a person using it; `--blind 7` shuffles
older models in and shows numbers only, for a judge who shouldn't know which are new.

## Our model to a real tool, and back

Anything made here can go out as a file that someone keeps working on elsewhere, and a file from elsewhere can come
back in. `@rustybuns/models/glb` does both, in a page or under Bun:

| File | Units, up | Opens in | Keeps |
| --- | --- | --- | --- |
| GLB (`toGlb`) | metres, Y up | Blender, game engines, VR viewers, three.js | shape, colours, materials |
| STL (`toStl`, binary) | millimetres, Z up | SolidCraft, FreeCAD, other CAD tools, slicers | shape only |
| OBJ (`toObj`) | millimetres, Z up | most 3D and CAD tools | shape only |
| SolidCraft script (`solidcraftScript` in `./speaker`) | millimetres, Z up | SolidCraft (`solidcraft-cli run`, or its MCP `batch`) | an editable design: each panel a box, holes cut |

- **Out:** `saveModel(object, name, kind)` downloads one in a page; `modelFile(object, kind)` gives the bytes;
  `saveFile(bytes, name, type)` hands over anything else. Pass `bare(object)` to export a scene: it drops lines,
  sprites, points and anything marked `userData.overlay` (grids, outlines, labels). STLExporter and OBJExporter write
  hidden meshes too, so hiding them isn't enough.
- **In:** `kindOf(name)` says what a file is; `readModelFile(bytes, kind)` reads a GLB, glTF (buffers inside), STL or
  OBJ, stands it on y = 0, centres it, and gives its size. It refuses, in words, past `MODEL_LIMITS` (25 MB, 500 000
  triangles), or a file that isn't what its name says.
- **Baked GLBs in a page** (`bun run bake <app>`: meshopt geometry, KTX2 textures): load them with
  `gltfLoader(renderer)`, one per page. It reads meshopt and transcodes KTX2 to whatever the renderer's GPU takes. Add
  `basisTranscoder()` from `@rustybuns/models/basis-vite` to the app's Vite plugins. It serves three's transcoder at
  `/basis/` and writes it into the build. Without a renderer the loader reads meshopt only.
- **Why mm and Z up:** CAD tools read a bare number as millimetres and stand things on the XY plane. So STL and OBJ go out
  ×1000 and turned so our +y is +z, and come back in undone. A round trip lands where it left, and our files stand
  upright in SolidCraft and FreeCAD.
- **SolidCraft** (open-source parametric CAD, solidcraft.io) opens STL, OBJ, 3MF, STEP and IGES, but not glTF. STL/OBJ
  arrive as mesh bodies: you can extrude off a flat face or cut into one, but there's no history. For a speaker cabinet,
  the script is the editable route. Each panel is a named `solid.box` (`center`, `length` along X, `width` along Y,
  `height` along Z). Driver, vent and pipe-mouth holes are `operation: "cut"` with `targets`. A vent tube is a cylinder
  with its bore cut out. `test/solidcraft.test.ts` checks every panel against the model you see. SolidCraft's app
  can't open a script directly (as of its docs on 2026-12-10). Run `solidcraft-cli run cabinet.solidcraft.json --out cabinet.sc`, then open the `.sc`.
- **Where it's wired:** the Stage Builder's **Files** (bring a model in, place it like a stack; GLB/STL/OBJ out:
  `apps/fm-daw/src/studio/stage-page.ts`, `model-files.ts`, `BuildView.file`), and the speaker page's **GLB**, **STL**
  and **SolidCraft** buttons (`apps/fm-daw/src/speakers/main.ts`).
