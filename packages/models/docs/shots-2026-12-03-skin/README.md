# The skin by zone, round 11 of the people climb (#6405), 2026-12-03

`human()` in `packages/models/src/human.ts`, shot as in rounds 8 to 10 (`scratch/humans/serve.ts` and `scripts/probe.ts`,
5120x2880, `__humans.only(["average"]); __humans.view("face")`) at a turn of 0 (`front`), 35 (`three`) and 80 (`side`),
with the same crops. `cheek` is a close crop of the front shot on the nose and the cheeks (`-c 700 900 --cropOffset 1250 2150`).

- **Zones.** `skinZones()` gives each point of skin three weights, 0 to 1, in a new `zone` attribute. Fine: the lids,
  the cheeks and the lips. Coarse: the nose and the chin. Oily: the forehead and the nose. The weights come from where
  the point sits on the head at rest, measured against the face's canon (`CANON_CM`, the eye's place). The neck, the
  ears and the temples are in no zone.
- **Pores are pits.** The one coarse bump is gone. In its place, pits sit in a fine grain. They are small and shallow
  where the skin is fine, and larger and deeper on the nose and the chin.
- **Sheen.** The T-zone is less rough, in patches, so the forehead and the nose catch a soft highlight.
- **Freckles are rarer.** Under the old bump nobody saw them. On smoother skin, that many of them read as stains.
- Same triangle count (25,148 for `average`). It is shader only, plus one per-vertex attribute.

Blind judge (A/B): BEFORE 2.0, NOW 2.4. Their words: NOW has "fine pores with a soft sheen on the forehead and nose
bridge". BEFORE is "a much coarser, stronger bump that looks like crumpled paper or stucco", which "flattens the
speculars, so B looks drier and more fake". The three biggest gaps left:
1. The forms: a box forehead with a hard hairline, ball nostril wings, slit lips, a flat profile.
2. The hair and the ears: a helmet shell of hair, paddle ears.
3. The skin's colour: no redness at the cheeks, nose or ears, and no light through it.
