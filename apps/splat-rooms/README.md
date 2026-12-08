# Splat Rooms

> **What it proves:** big files stay on disk: 30 MB scenes stream from a mounted folder, never embedded in the binary. One of the [Rusty Buns](../../README.md#see-it-work) examples; all of them are in [EXAMPLES.md](../../EXAMPLES.md).

**Live:** https://splat-rooms.notryanquinn.workers.dev · on [eqosys](https://eqosys.qntbr.com)

## Play it

**What it is:** a hunt in real-looking 3D rooms that start dark: light them up and find the thing you are asked for.

**Play:** https://splat-rooms.notryanquinn.workers.dev

**How to play:** press *Quick hunt*. You are told what to find; fire splats to light up the room, then pick the thing.
Fewer seconds, shots and wrong picks score more. *How to play* on the menu shows every control.

**Controls:** Desktop: drag to look, Space fires one splat, Shift and Space sprays twenty. · Phone: drag to look.

**Account:** not needed. Sign in with eqosys to put your name on your score.

Two things: a hunting game in photoreal splat rooms, and a browser for [InteriorGS](https://huggingface.co/datasets/spatialverse/InteriorGS) scenes: flick through rooms, see the splats, and click objects. Every object in these scenes ships with a label and a 3D box, so the room is queryable, not just viewable. This is the groundwork for the splat-gun hunting game.

## Play

The app opens on a menu: **Quick hunt** drops you in a random room, **Choose a room** shows every room with your best score, **Room browser** is the object viewer below, and **How to play** has the controls.

In a hunt, the room blacks out and you're told what to find. Drag to look, space fires one splat, shift-space sprays twenty. Each shot lights the patch of room it lands on, permanently: this is a map you build, not a torch you sweep. Charge holds twelve and refills one every 1.5 s, so a spray costs you the next nine seconds; far hits light less than close ones. When you think you've spotted the thing, hit **P** and click it. A wrong pick tells you what you actually clicked and costs four charge. **Esc** pauses. The cog in the top right opens Controls: look X, Y and touch speed, invert Y and the key list, saved between visits; opening it pauses the hunt.

The menu and the mission board come in four looks, one switch: `?look=c` dark-glass dossier with glowing edges (the default, `DEFAULT_LOOK` in `src/ui/look.ts`), `a` mission select (numbered slots, a difficulty plate), `b` gadget watch (a ticked bezel, pill buttons), `d` control panel (enamel, stencilled label plates, lamp buttons, a needle gauge). Same layout and buttons in each: `src/ui/looks.css` restyles them under `:root[data-look]`, and `LookArt` in `src/ui/lab.tsx` draws each one's ornament.

A find scores 1000, minus 4 per second, 8 per splat and 120 per wrong pick (`src/game/score.ts`); 750+ is three stars. Bests per room live in the app's localStorage.

Rounds are built backwards, which is what makes them fair: pick a target, find a standing spot with clear line of sight to it, then face 22° off it so it's in view but not centred. A round that can't be seen is never offered. Targets prefer rare labels, so you get "find the microwave" rather than "find a cup" in a room holding six hundred cups.

## Get scenes

Scenes go in `~/Documents/SplatRooms/<scene>/` (override with `SPLAT_ROOMS_DIR`), one folder per scene, straight from the dataset. The dataset is gated: accept the terms on its page, then put a read token in `HF_TOKEN` or `~/.cache/huggingface/token`. Then, from this folder:

```
bun scripts/fetch-scenes.ts --list      # what you have, what's next
bun scripts/fetch-scenes.ts             # the next scene after your last one
bun scripts/fetch-scenes.ts --next 5    # the next five
bun scripts/fetch-scenes.ts 0042_840512 # a specific one
```

It resumes: files download as `.part` and only complete ones are kept. New scenes show up when you go back to the menu.

A folder needs `labels.json`; `3dgs_compressed.ply` (~31 MB) adds the visuals, and `occupancy.json` / `structure.json` come along for later. A labels-only folder still opens: you get the boxes and the object list, which is enough to judge whether a room is worth downloading in full.

## Built rooms (no scan, no training, hostable)

InteriorGS can't be served publicly, so `rooms/` builds rooms we may host: CC0 [Poly Haven](https://polyhaven.com/license) models laid out in headless Blender and turned straight into splats. Each surface already knows where its splats go, so there's no photo capture, no training and no GPU. You get a folder in the same format as an InteriorGS scene (`3dgs_compressed.ply`, `labels.json`, `structure.json`, `occupancy.json`) plus `CREDITS.md`, so Splat Rooms and Splat Spray's real-room mode open it unchanged.

```
bun rooms/build.ts --theme parlour --seed 7     # or kitchen, bedroom, cafe, workshop; --preview adds a Cycles render
bun rooms/fronts.ts --theme cafe --out fronts.png   # every model front-on, to check each catalog `turn`
```

On the office Mac (`BUILDER_HOST` set) both run as one Blender queue job on the builder Mac: it fetches the Poly Haven models there, writes under `rooms/out/` in its checkout, and the result comes back and is copied to the scenes folder (or `--out`).

![A built parlour, as splats](docs/built-parlour.jpg)
![A built kitchen, as splats](docs/built-kitchen.jpg)

Both shots are seed 7 from the desktop app's room browser, taken headless: start the host with `RB_NO_BROWSER=1 RB_TOKEN=shot bunx rustybuns run desktop`, then `bun run probe --url <its url> "/?token=shot" --shot out.png` with a `--js` that opens the browser, calls `splatRooms.open("built_parlour_7")` and `splatRooms.orbit({ target: [3, 2.6, 0.9], yaw: 220, pitch: 12, dist: 3.5 })` (from one corner, looking across the room) and hides the rails.

- **Layout** (`rooms/recipe.ts`, pure and seeded): room size, a door and one or two windows, wall furniture packed along the walls (anything taller than the sill steps around a window), a table with seats facing it (the cafe gets a row of them), pictures on stretches where nothing tall stands, and a lamp hung over each light. `structure.json` lists the door and windows as InteriorGS holes. `rooms/catalog.ts` lists the models per theme (parlour, kitchen, bedroom, cafe, workshop), with labels, roles, sizes, which way each one faces and the theme's sky.
- **Fronts** (`rooms/fronts.ts`): renders every catalog model front-on in headless Blender with a red tab on the side that should be the front, and names any model whose real size is off from the catalog by more than 10 cm.
- **Bake** (`rooms/bake.py`, tested on Blender 5.2): imports each glTF, then drops the props onto shelves and table tops by ray casts. A spot counts only if it's flat under all four corners, clear above and free of other props. It builds the walls as meshes with the door and window holes, a short dark corridor behind the door, and the theme's Poly Haven sky outside. Cycles bakes the light (direct and bounced, from the lamps and from the sky through the windows) into two lightmaps: one for every model joined into one mesh, one for the shell. Two objects, because Cycles pays about 0.7 s per object it bakes, so 87 separate ones cost a minute whatever the samples. Then it samples every triangle into flat Gaussians coloured from the model's own texture times that light, with a jittered grid on walls and floor. The light is smoothed per 3 cm cell, exposed like a camera would, and splats no light reaches are dropped. Each window gets a backdrop of sky-coloured splats. `labels.json` boxes come from the real placements, so every round is exact.
- **Pack** (`rooms/pack.ts`): our own writer for splat-transform's compressed PLY (Morton-sorted chunks of 256). splat-transform's current release needs a newer macOS than ours, and the format is small.
- **Numbers** (2026-11-04, M1 Pro, CPU, 128 samples, seed 7): 620k to 700k splats and 10 to 11.5 MB a room, 26 to 37 s in all (the bake itself about 20 s), with 30 to 44 labelled objects. The round planner plans 20 of 20 rounds in every theme, with 10 to 13 different targets. Cycles on Metal hangs for 20+ minutes compiling kernels on this Mac, so `--device` defaults to CPU. Models, textures and skies are fetched once into `~/.cache/splat-rooms`.
- **Not as good as a scan yet:** no reflections (the bake is diffuse only, and glass bakes as opaque, so a clock's hands behind its glass go dark and drop), and flat discs make soft edges. A short training pass seeded from these splats would close more of the gap.

## A scan as a level (spike, #3269)

`bun scripts/scan-level.ts <scene> [--out dir] [--no-structure]` takes a scene folder and cuts every huntable object (`rooms/extract.ts`: each splat goes to the smallest box holding it) into its own compressed PLY, runs 20 seeded rounds through the planner, then does both again with the boxes made rough on purpose, as a vision model's guesses might be. It calls no model, so it costs nothing.

Numbers (2026-11-21, M1 Pro, all 16 local scenes): decode 0.5 s, cut 0.1 to 24 s (it grows with splats times boxes; 4,332 labels was the slow one), cut pieces about 16 bytes a splat (182 objects of one room, 4.4 MB). The planner planned 20 of 20 rounds in every scene, with and without `structure.json`. Rough boxes matter for the cut, not the planner: boxes off by 5 cm / 10% keep a median overlap of 0.5 to 0.8 with the true cut; off by 15 cm / 25% it falls to 0 to 0.6, and the planner still plans 20 of 20, so it can't catch bad labels.

## Run

```
bun install                     # at the repo root
cd apps/splat-rooms
bunx rustybuns build desktop --dev && bunx rustybuns run desktop
```

Drag to orbit, shift-drag to pan, wheel to zoom, click to select. The left rail lists rooms, the right rail lists objects by kind, rarest first, since a category with two instances makes a better hunting target than one with six hundred.

## What's known to work

- The compressed PLY is `splat-transform`'s format (chunked min/max plus 11/10/11-bit packed positions, 256 splats per chunk), which is PlayCanvas's own, so its `gsplat` loader reads it unchanged.
- Splats, label boxes and the occupancy grid share one frame: right-handed, z-up, metres. The viewer hangs the scene under a root rotated -90° about X for PlayCanvas's y-up world, and picks rays in data space so boxes need no conversion.
- Picking is ray vs oriented box, built from the 8 corners. Flat boxes (paintings, labels) get 1 cm of thickness so they stay clickable, and near-ties prefer the smaller object so a mug beats the table under it.
- Serving scenes: `/scenes` is an external mount, read from disk and never embedded, and it honours range requests so a 31 MB PLY streams.

- The blackout is a 2D mask canvas over the render, not a splat shader: reveals are world points re-projected each frame, so they stay stuck to the room as you look around. Shot hit points come from ray vs the round's blockers, so "the centre of the shot" needs no splat raycast.
- Round planning is pure geometry over `labels.json` + `structure.json`, tested against the real scenes: the target is always visible from the vantage, seeds are reproducible, and a scene with no `structure.json` falls back to the objects' own footprint.

**Not yet verified:** actual splat rendering (it works, per your screenshot) at game framerates. This container has no GPU, and 517k splats under software WebGL can't hold a frame, so the PlayCanvas render path is the one part that needs your eyes on real hardware.

## Choosing scenes

`labels.json` is the only file that says what's in a room. A ranking script (not in the repo) scored folders by how many distinct hand-sized categories they hold. Two data points so far: an eyewear shop scored 22 (4 kinds, 340 identical glasses), a café scored 156 (28 kinds: straws, jars, spoons, cup lids, napkins, a coffee maker). Retail with one product is bad; hospitality and homes are good.

## Licensing

InteriorGS ships under its own licence, not CC0, so scenes are downloaded by the user at runtime rather than bundled. Read the terms on the dataset page before shipping anything built on them.
