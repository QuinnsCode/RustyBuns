# The brows, round 9 of the people climb (#6405), 2026-12-03

`human()` in `packages/models/src/human.ts`, shot as in round 8 (`scratch/humans/serve.ts` and `scripts/probe.ts`,
5120x2880, `__humans.only(["average"]); __humans.view("face")`) at a turn of 0 (`front`), 35 (`three`) and 80 (`side`),
with the same crops. `brow` is a close crop of the front shot (`-c 260 460 --cropOffset 1150 2040`).

- **The brow in the canon.** `BROW_CM` holds the brow's numbers in cm over the pupil line: its lower edge 1.5 at the
  head, 0.35 higher at the peak (a woman's brow arches 1.6 times as much), 1.0 tall at the head, 0.8 at the peak and
  0.25 at the tail. The face sets where it runs. The head starts 0.3 in from the eye's inner corner, the peak sits over
  the iris's outer edge, and the tail ends on the line from the nose's wing through the eye's outer corner.
- **On the skin, not a slab.** Each brow is a sheet of rings round its spine that lies just off the face. Rings of skin
  past its edge dive under the face further out. The hair is thick in the middle and thins out to the edges, sparse at
  the head and gone at the tail's tip, so its colour comes in from the skin's own and it has no outline. Its strands run
  the way brow hair grows: up at the head, then out toward the temple.
- **The shader.** Each bump pattern's own slope (pores, strands, weave) is weighted by how much of that surface a point
  is, so where hair thins onto skin no line is lit. Hair now has the surface id next to skin's (2), and eyes have 3, so a
  blend from hair to skin no longer passes through the eye's wet look. The lashes keep a tone of 0 and stay solid.
- The old brow was 2 tubes. The new one is 2 sheets of 11 by 48 points, about 2,000 more triangles.

Blind judge (A/B): BEFORE 1.6, NOW 2.4. Their words: NOW's brows are "shaped into the skin", with "hair-coloured streaks
that fade into the forehead". BEFORE had "solid dark-brown wedges", and in profile "a black block sticking out from the
brow ridge". The three biggest gaps left: the eyes (flat discs, no wet shine, no lash line), the skin (one coarse
sandpaper bump, a hard square hairline, a slit mouth), and the hair shell and the nose's wings (round lumps).
