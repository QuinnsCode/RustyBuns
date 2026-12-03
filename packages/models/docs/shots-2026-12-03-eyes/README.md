# The eyes, round 10 of the people climb (#6405), 2026-12-03

`human()` in `packages/models/src/human.ts`, shot as in rounds 8 and 9 (`scratch/humans/serve.ts` and `scripts/probe.ts`,
5120x2880, `__humans.only(["average"]); __humans.view("face")`) at a turn of 0 (`front`), 35 (`three`) and 80 (`side`),
with the same crops. `eyes` is a close crop of the front shot across both eyes (`-c 300 1000 --cropOffset 1270 2060`).

- **The eye in the canon.** `CANON_CM` now has the eye's opening, corner to corner (en-ex, 3.0 cm), and the gap between
  the two inner corners (en-en, 3.2 cm). Before, the eyes had been placed by eye: 2.5 cm wide and 4.4 cm apart, too small
  and too far apart. The ball's size and where it sits now come from those two numbers. The ball moves back by as much
  as it grew, so its front stays where it was, and the socket grows with it.
- **The iris.** The shader reads each point's place on its own ball (a new `ownGrain` tube option). Fibres run out from
  the pupil, with a paler ring round the pupil, darker toward the rim and a soft dark limbus where the iris meets the
  white. The pupil is smaller (a cut at 0.99 of the ball, not 0.972) and the shader softens its edge, so it is no longer
  a hard black disc. The white turns a touch greyer and pinker toward the corners.
- **Wet, and under the lid.** A small catchlight of the sky, up and to one side, and a sheen where the ball turns away
  from the camera. The upper lid and its lashes shade the top of the ball, and the lower lid shades its bottom a little.
- Same triangle count (25,148 for `average`). The ball has one more control ring, but the old pupil cut is gone.

Blind judge (A/B): BEFORE 2.1, NOW 2.6. Their words: NOW's irises have "radial fibre detail, a darker limbal ring and a
bright specular catchlight, so the eyes look wet and alive". BEFORE's are "flat, evenly coloured teal discs with oversized
pure-black pupils and no catchlight". The three biggest gaps left: the skin (one coarse stucco bump everywhere), the hair
and hairline (a solid shell with a hard square edge), and the crude forms (a lozenge mouth, paddle ears, ball nostrils).
