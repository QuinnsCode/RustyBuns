# Physics judge

Scores the skate sim against real footage and cited physics numbers, headless.

```
bun scripts/judge/score.ts [checkout] [--json]   # run from apps/skate-tech-park
bun scripts/judge/play.ts <app dir>              # raw rides: pumping, wall rides, pipe energy
```

- `score.ts` is v2 (with a `pushGrade` guard) and reads `reference.json`. `score.v1.ts` reads `reference.v1.json`: the first scorecard, kept for comparing old scores. Both read their targets through the `Reference` guard in `reference.ts`.
- `reference.json` holds the targets. Each world is Froude-scaled by its own board length and gravity, so a kid-sized rider in the clips maps onto the giant board. Each metric says whether it is measured, cited or an estimate.
- `clips.txt` names the CC BY-SA Wikimedia Commons clips the targets were read from (links in `reference.json`).
- Tighten the scorecard when a gap shows up; never loosen it to raise a score.

Scores: main before the physics loop 53.8 (v1) / 56.5 (v2); after round 1 (#2417) 79.1 / 74.6; main at this commit 77.2 (v2).
Round 7 added `hillRoll` (speed after 50 board lengths down a 6 deg grade, no input): main had climbed to 100 but scored 94.6 with it, since any speed past push top was bled off at half the excess a second; with only the cited rolling and air losses left it scores 100.
Round 8 moved `pumpGain` and `vertAir` out of the game's wide shallow creek pipe into round ramps of real proportions (a mini ramp with a 3 board length transition, a vert ramp 4.25 tall), and `vertAir` became the air a held push settles at. Main scored 93.9: its pump was tied to speed, so it gave 1.06 a wall in the mini ramp and could not hold an air in the vert ramp. With the pump as one leg stroke per curve (0.56 board lengths, slower the harder the floor presses, none past 2.5 g) it scores 100: 1.26 a wall, and a steady air of 0.26 of the wall.
Round 9 found main at 95.2: a feel round had added 60% of a rise's pull to every uphill push at any speed, so `pushGrade` read 1.42 (11 points). The push up a rise is now capped by the rider's leg power (2 W/kg, Froude-scaled, `PUSH_POWER` in `src/sim.ts`): at a cruise it is the flat push, and only at a crawl do the legs make the slope up. `pushGrade` 1.00, total 100, and the dome run from rest still climbs (5.8 m/s after 3 s).
The 2026-12-16 round added `manualSetDown` (a manual leaned forward until its front wheels come down, push held) and `dropLimit` (the highest drop onto flat ridden away from). Main scored 93.3: it bailed a manual tipped either way, pushed it faster while balancing, and rode away from any height. With the wheels set down on the low side, W and S only shifting weight in a manual, and the legs folding past an impact of a 4 m real drop (`LAND_MAX` in `src/sim.ts`), it scores 100.
