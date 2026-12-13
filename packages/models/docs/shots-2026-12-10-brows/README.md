# The brows and the lids lie in the skin, round 24 of the people climb (#7847), 2026-12-10

`human()` in `packages/models/src/human.ts`, shot with `scratch/humans/serve.ts` and `scripts/probe.ts` at 2560x1440:
`__humans.only(["average"]); __humans.outfit({ top: "tee" }); __humans.freeze(0); __humans.view("face")`, at a turn of
0 (`front`), 35 (`three`), 80 (`side`) and -60 (`jaw`), shrunk to 1400 px. BEFORE is origin/main, shot the same way.
`*-brows.jpg` is a 700 by 500 crop of the 2560 front shot.

- **No raised rim round the brows.** Each brow is a sheet laid on the face. Its normals came from its own triangles,
  and at its open edge they tilted, so the brow read as a pale clay ledge with a light top edge and a dark lower one.
  The rim was the two rings of skin past the hair (painting them as skin didn't hide it). The brow's points now take
  the face's own normal under them (`faceNormal`, from the slope of `surf`), the two skin rings are gone, and the sheet
  ends a hair over the skin instead of diving under it.
- **The edge is ragged.** The hair thins to its edge with a few strays past it. Points where under a fifth of the hair
  grows are the face's skin (flushed and with pores, as the face is), not thin brow, which had left a pale halo.
- **The head fades in.** The brow's inner end by the nose was a cut end. It now thins in over a few millimetres.
- **No ring round each eye.** The lids' outer rings had the same tilted normals where they dive under the face. From
  ring 0.2 out they now blend to the face's normal, so the lid meets the face with no outline.
- `Builder.sheet` takes an optional `normal(i, j, out)` that returns how much of it to use over the computed one.
- The shot figure loses 384 triangles (34,716 to 34,332).

A fresh blind judge, NOW as B: 3.4 → 3.7. "A's brows sit on raised clay ledges, and each eye has a puffy rim around
the socket. Together they read as stuck-on parts, which you can see even in the full front view. B lays the brows flat
into the skin as painted, tapered strokes and drops the socket rims, so the upper face looks calmer and more like real
skin."

The gain is 0.3, so the score is 4.1 + 0.15 = 4.25/10.

The judge's gaps, in order:
1. The mouth and lower face: glossy, bright salmon-pink lips with no philtrum or corners blending into the cheeks; a
   muzzle that juts; in profile a weak, sagging jowl line.
2. The neck and head: the neck is too long and too thick, it meets the jaw with no real underside, and the cheek to jaw
   plane is a flat slab.
3. The hair (a stiff shell with comb-like fringe cards, a bald strip at the temples) and the nose (a dowel-like bridge,
   a blunt bulb tip, no shape where it meets the brow).
