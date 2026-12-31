# Which models next, and one shared texture sheet or not (study, 2026-12-30)

Nothing here changes a game. Every picture came from the games' own sheet pages, except the before and after pairs, which
`page.ts` draws in one plain light (not the games' own shaders).

**Short answer: give Fleet Commander's hulls one shared sheet. Leave Mythic Masters' creatures on the skins they have.**

## What is there today

- Fleet Commander: 11 hulls, 149 meshes, **no texture at all**, flat colours only.
- Mythic Masters: 80 creature files with 222 maps. Each skin is baked for one body, so none are shared. Only five files have no map: the Flatwoods Monster, the Fresno Nightcrawler, Krampus, Gryla and the Kallikantzaros (and the bearer, on purpose, is black cloth).
- Contact sheets: [hulls](shots/hulls.jpg), [crew](shots/crew.jpg), creatures [1](shots/beasts-0.jpg) [2](shots/beasts-1.jpg) [3](shots/beasts-2.jpg) [4](shots/beasts-3.jpg) [5](shots/beasts-4.jpg), [props](shots/props.jpg). The props are in good shape: none made the list.

## The 12 weakest

My eye on those sheets, worst first. No score is claimed and the owner has not ranked them.
Left out: the five starters (already judged), wingcraft (Gizmo's), and the five hulls with an approved redesign waiting on
`office/gizmo-0f25` (dreadnought, destroyer, Hive, cruiser, corvette): those need carrying into the game, not another design.

| # | Model | What is wrong | Fix |
|---|---|---|---|
| 1 | Anchor interdictor (Fleet) | Four bald grey domes on a bare grey deck. | texture |
| 2 | Tidewall bulwark (Fleet) | A smooth brown egg, with nothing to say how big it is. | texture |
| 3 | Fleet crew, 22 people | Uniforms look like one stretched jumper, with no cloth, seams or belts. | shape, then texture |
| 4 | Fresno Nightcrawler (Mythic) | Reads as wax legs and not a walking sheet. | shape |
| 5 | Flatwoods Monster (Mythic) | A plastic bottle with a paper hexagon for a face. | shape |
| 6 | Leshy (Mythic) | Frosted glass where it should be bark and moss. | texture |
| 7 | Dokkaebi (Mythic) | Lumps like a bunch of grapes, with no muscle or clothes. | shape |
| 8 | Orbital bastion (Fleet) | Plain boxes on a ring, like toy blocks. | texture |
| 9 | Tikbalang (Mythic) | Tube limbs, and the horse head does not read. | shape |
| 10 | Sower minelayer (Fleet) | The mines vanish among same-brown boxes. | texture |
| 11 | Nue (Mythic) | Pale fur balls stuck on its back legs. | shape |
| 12 | Grootslang (Mythic) | Its ear is a flat purple slab with a brick pattern. | shape |

## Three models, now and on a sheet

Same triangles, same camera, same light. The sheets are painted in code by `paint.ts`, so there is no outside art to credit.

| Model | Draw calls | Model file | Texture memory | Verdict |
|---|---|---|---|---|
| [Interdictor](shots/pair-frigate-close.jpg) | 10 to 6 | 88 to 134 KB | 0 to 16.8 MB, shared | clear win: it has a size now |
| [Bulwark](shots/pair-bulwark-whole.jpg) | 7 to 3 | 122 to 233 KB | the same 16.8 MB | clear win, though the nose pinches where the plates wrap |
| [Flatwoods Monster](shots/pair-flatwoods-monster-whole.jpg) | 7 to 3 | 45 to 80 KB | 0 to 4.2 MB, shared | small win, with ragged joins on the arms: its shape is the trouble |

- Both columns of file size are squeezed the same way, so they compare. The hulls as served today are 111 and 152 KB.
- The sheet's own download, all three maps: Fleet (2048 px) about 885 KB, Mythic (1024 px) about 375 KB, once each.
- Texture memory was read on this Mac, where the maps stay compressed at one byte a pixel. Other devices may differ.
- By sum: a 2048 sheet for all 11 hulls is 16.8 MB. A 1024 set for each hull is 46 MB. A shared 1024 sheet is 4.2 MB.
- By sum: a Mythic skin at 512 px is about 0.7 MB, and few are up at once. A shared sheet would save no memory there.
- Not measured: frame time, phones, and the look in a real battle at battle distance.

## The sheets

![Fleet sheet](shots/sheet-fleet.jpg)

4 x 4 cells, each a surface that repeats, with a border of its own repeat (1/32 of a cell). One shader function picks the
cell. The creature sheet is grey, so it multiplies the colours a creature already has.

## Run it

From `apps/fleet-commander`: `bun study/atlas/paint.ts`, `bun study/atlas/build.ts`, then
`bun ../mythic-masters/scripts/heavy.ts chrome bun study/atlas/shoot.ts <outdir>`. `facts.ts` counts every model file.
