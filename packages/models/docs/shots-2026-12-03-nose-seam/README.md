# The nose's seam with the face, round 8 of the people climb (#6405), 2026-12-03

`human()` in `packages/models/src/human.ts`, shot from `bun packages/models/scratch/humans/serve.ts` with
`bun scripts/probe.ts --url http://localhost:<port>/ --size 5120x2880 --js '__humans.only(["average"]); __humans.view("face"); __humans.turn(t)' --shot x.png`
at a turn of 0 (`front`, crop `-c 1300 2000 --cropOffset 800 1560`), 35 (`three`, `-c 1300 1700 --cropOffset 800 1900`)
and 80 (`side`, `-c 1200 1300 --cropOffset 1000 2900`).

- **A head canon, written down as numbers.** `CANON_CM` holds adult averages in cm: hairline to the root of the nose
  6.3, root to base 5.4, base to chin 7.0, base to the lips 2.2, the tip 2.0 out from its base. `CM` turns them into
  head units, from the skull's hairline-to-chin. `NASION`, `SUBNASALE` and `STOMION` come from them.
- **The nose, measured.** It ran 7.2 cm from the root to its base, 1.8 cm too long, and the lips sat 1.1 cm under it.
  Now its length is the canon's and its depth matches (`NOSE_OUT`). The mouth sits where the canon puts it.
- **No seam at the top.** The bridge used to end in a flat-topped tube between the brows. Now it narrows and dives
  under the skin of the brow, the skin rises to meet it from the brow's ridge, and up there it takes the face's own tone.
- **Wings into the cheeks.** Each wing's top goes under the cheek. The cheek fills up to it, and the crease round it is fainter.
- Same ring count (twelve along the ridge), so no new triangles.

Blind judge (A/B): BEFORE 1.1, NOW 1.4. Their words: NOW has "a shorter nose; its bridge blends into the brow"; BEFORE
had "a hard, flat rectangular cut-off between the brows" and "looks stuck onto the face". Biggest gaps left: the
eyebrows (solid wedges floating off the skin), the skin (one coarse bump texture everywhere), the lips and the nostril
wings (round balls on the sides of the nose).
