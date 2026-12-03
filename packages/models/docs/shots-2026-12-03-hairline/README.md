# The hairline, round 12 of the people climb (#6405), 2026-12-03

`human()` in `packages/models/src/human.ts`, shot as in rounds 6 and 11 (`scratch/humans/serve.ts` and `scripts/probe.ts`,
5120x2880, `__humans.only(["average"]); __humans.view("face")`) at a turn of 0 (`front`), 35 (`three`), 80 (`side`) and
60 (`temple`, `-c 1500 2000 --cropOffset 300 1700`), shrunk to 1400 px.

- **Strands at the edge.** The hair sheet now starts about 2.5 mm under the hairline. On hair, the `zone` attribute's x
  is how thin the hair is: 1 at its edge, 0 where it is full. The shader keeps only some strands there, fewer the
  thinner the hair is, and cuts out the rest. The skin shows between the strands, and a few stray hairs reach past
  the line. Far off, it falls back to a soft line, so it doesn't shimmer.
- **A rounded, receding line.** `HAIRLINE` goes back about 7 mm at each temple and rounds the corner into the
  sideburn. The middle of the front is where it was, so the face canon (`CM`) is unchanged.
- Same triangle count (25,148 for `average`). The change is in the shader and one attribute's values.

Blind judge (A/B): BEFORE 2.5, NOW 2.8. Their words: NOW ends the hair in "a jagged, comb-tooth fringe of separate dark
strands" that "reads roughly as hair, though too regular and spiky". BEFORE is "a soft, blurred tan-to-brown fade"
with "a hard, squared-off, box-shaped forehead cutout" and a sideburn like "a flat, hard-edged triangular blade". The
three biggest gaps left:
1. The hair is one rigid, glossy shell with ridges like carved plastic. There are no flyaways, no loose volume and no
   scalp showing through.
2. The forms: a slit mouth (no Cupid's bow, philtrum or vermilion border), blob nostrils, paddle ears.
3. The skin's colour and light: no redness, no light through it, and flat studio lighting.
