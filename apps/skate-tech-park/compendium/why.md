# Why it rides like this

The physics judge, the rounds that tuned the ride, the tricks that are missing and why, and where the notes disagree.

## The physics judge
`lore` · also: score.ts, scorecard, is it realistic, compare with real skating, how good is the physics, marks out of 100, get a mark, how true to life, is the skating realistic, test the physics, what do I run, rate the physics · see: scripts/judge/score.ts, scripts/judge/README.md

A script that rides the game with no screen and scores it against real footage and published numbers. From `apps/skate-tech-park`: `bun scripts/judge/score.ts`. Add `--json` for data.

## How a toy is compared with a real board
`lore` · also: froude, scaling, different size, gravity, kid in the clip, fair comparison, board lengths, different sizes, a kid's board, is it fair, bigger than real · see: scripts/judge/reference.json

By Froude scaling: lengths count in board lengths, and times by board length and gravity. So a child on a real board and this giant toy can be measured on one scale.

## Where the real footage comes from
`lore` · also: clips, video source, licence, wikimedia, allowed to use, copyright, what footage, are the videos free, who filmed it, where did the numbers come from, which videos, compare the skating with, are the numbers properly measured, some of them guesses, numbers we aim for, estimates · see: scripts/judge/clips.txt, scripts/judge/reference.json

Freely licensed clips on Wikimedia Commons, named in `clips.txt` with links in `reference.json`. Each target says if it was measured from a clip, cited from a paper, or is an estimate.

## The judge's one rule
`lore` · also: cheat the score, loosen, make the test easier, raise the score, can I change a target, make it easier to pass, change the target, fiddle the score, allowed · see: scripts/judge/README.md

Tighten the scorecard when a gap shows up. Never loosen it to raise a score.

## Two versions of the scorecard
`lore` · also: v1, v2, old scores, score.v1.ts, first scorecard, compare old, old first version, scoring script, bin it, delete it, why are there two · see: scripts/judge/score.v1.ts, scripts/judge/README.md

`score.ts` is version 2, which adds a guard on pushing uphill. `score.v1.ts` is the first, kept only to compare old scores. Before any tuning the game scored 53.8 on the first and 56.5 on the second; after round 1, 79.1 and 74.6.

## Raw rides without a score
`mechanic` · also: play.ts, see the numbers, pumping test, energy in a pipe, just watch the numbers, no marks · see: scripts/judge/play.ts

`bun scripts/judge/play.ts <app dir>` prints plain rides: pumping, wall rides and the energy kept in a pipe.

## Physics round 7: rolling down hills
`lore` · also: hill, downhill speed lost, hillRoll, slowed on a slope, coasting down a long hill, what was wrong, got its own check, hill slowed me down, bled off · see: scripts/judge/README.md

The game took speed off anyone going faster than a push, so no hill could carry you. A new measure showed it (94.6, not 100). Now only the wheels and the air slow you, and it scores 100.

## Physics round 8: pumping
`lore` · also: pump tied to speed, mini ramp, vert ramp, leg stroke, why was pumping changed, what was wrong with pumping, half pipe didn't work · see: scripts/judge/README.md

Pumping and vert airs moved from the game's wide creek pipe to round ramps of real proportions. The pump had been tied to speed and barely gained height. Now it is one leg stroke per curve, and each wall gains about a quarter.

## Physics round 9: pushing uphill
`lore` · also: too easy to climb, leg power, 2 watts, hill push, crawl, such hard work pushing up a hill, too strong uphill, why is it hard to climb, legs · see: scripts/judge/README.md, src/sim.ts#PUSH_POWER

A feel change had made pushing uphill too strong at any speed. It is now capped by a rider's leg power. At a cruise it equals a push on the flat; only at a crawl do the legs make up the slope.

## Physics round 12: the ollie's real height
`lore` · also: lower jump, why did jumps get lower, ollie changed, hang time from clips, fewer grinds, why can't I jump as high as before, jumps feel smaller · see: src/sim.ts#OLLIE_AIR

The pop was a tuned number. It now comes from three filmed clips that hang 0.38 s. Jumps got lower, and about 40% of grinds were lost because rails had been built for the old height. So the parks' rails were lowered afterwards.

## The manual and drop round
`lore` · also: 2026-12-16, survive any fall, rode away from any height, both ends bailed, used to land from any height, could never fall · see: scripts/judge/README.md

The game used to fall whichever way a manual tipped, sped up while balancing, and rode away from any height. All three were fixed, and two measures were added so they stay fixed.

## The feel climb
`lore` · also: feel score, out of ten, how good does it feel, rounds, owner's hands, 5 out of 10, second score, does it feel good, marks for feel, how is feel scored · see: scripts/feel-rides.ts, src/sim.ts

A second score, for how it feels, apart from the physics one. It began at the owner's 1.3 of 10, halved to 0.65, with a target of 5. Fresh judges brought it to 6.15 by round 12 (2026-12-24). The owner's own later score isn't written down.

## What the feel rounds fixed
`lore` · also: jets too fast, 244 km/h, launched 31 m, stopped dead, changes to the ride, what got better, used to be, improvements · see: src/sim.ts

The jets went from 244 to about {speed.jets} km/h. A stair no longer throws you 31 m up. A full-speed vert air rises about 10 m, not 31. Hitting a low edge fast hops it. Coming down beside a ramp rolls on. Slamming square into a wall knocks you back.

## Why jets don't work in the air
`lore` · also: boost across the map, hold shift in the air, fly, warped, nothing when I press shift in the air, why can't I fly · see: src/sim.ts#JETS

They did once, and it let you push across the map and warped the board. Now a boost is speed you take into a jump.

## Why the mountains are squashed
`lore` · also: lower than real, cliffs not steep, height scale, relief, why are the hills smaller, not as tall as real · see: src/levels/park.ts#RELIEF

At true height a cliff is a sheer face. Pressed to about a third, it curves enough to ride up like a quarter pipe.

## Tricks that are missing
`lore` · also: not in the game, can't do, what tricks are left out, future tricks, impossible, darkslide, primo, pressure flip, late flip, why can't I do, trick I can't find, which tricks aren't there, slide along upside down, why hasn't anyone made, board on its side, yet · see: TRICKS.md

Handplants, and tricks where the board turns about an axis the game doesn't have: pressure flips, impossibles, late flips, primo and darkslide. Those last two also need the board to ride on its edge or upside down.

## Why there are no handplants
`lore` · also: invert, hand on the ramp, upside down, stand on your hand, balance on one hand, handstand · see: TRICKS.md

A handplant is a stall with the rider upside down. The stall is there, but there is no rider to pose.

## How a trick gets added
`lore` · also: new trick, what a trick needs, can I add, naming, numbers, trick is data, put in my own trick, make up a trick, how does it know which trick · see: TRICKS.md, src/tricks.ts#TRICKS

The game names a trick from numbers it already keeps: how far the board turned and flipped, how far you spun, what touched the bar. A trick those numbers can tell apart is easy to add. One that needs a new number isn't. A flip trick is one line of data in `src/tricks.ts`.

## Where the trick names come from
`lore` · also: skatebench, naming grid, benchmark, board and flip, credit, open source, who named the tricks, who decided the names · see: src/tricks.ts

A flat-ground trick is named by two things: how far the board turns and which way it flips. That is the grid of SkateBench, an open test (MIT) that asks AI models to name tricks.

## Why the key is read and not the tilt
`lore` · also: bluntslide, hold the manual key, pitch, levels off in the air, nose up on a rail, which key is down, look at the key, how far the board is tipped, when the board lands on a rail, instead of the angle · see: TRICKS.md

To tell a bluntslide from a tailslide the game reads the manual key as you catch the bar. The board's own tilt levels out within a few tenths of a second in the air, so it would say nothing.

## Where chase came from
`lore` · also: bigfoot, hide and seek game, animal idea, moose, checkpoints, whose idea was the bear, other game, reach the next checkpoint · see: LEVEL_DESIGN.md, src/chaser.ts

Park Hide & Seek has Bigfoot hiding. Here an animal runs the other way round: it hunts you, so standing still or falling costs you. Checkpoints ("outrun it to the next one") aren't built.

## Levels still to do
`lore` · also: unfinished, todo, not built yet, forked rail, trail between, plans for levels, rail that splits into two, fork, two ways, not done, missing from levels, next for the maps, own rail shape, welcome building looks like a plain box, proper model of the building, is it done · see: LEVEL_DESIGN.md

A rail that forks, a gap onto a ledge, spacing worked out from a ramp's real throw, a front door in every park, trails that fork, footbridges, and a modelled lodge in place of a plain block.

## On a phone, what is still for desktop
`lore` · also: mobile problems, small screen, too much on screen, hud, not needed on a phone, what looks wrong on my phone, too cluttered · see: LEVEL_DESIGN.md

The heads-up display, the parts picker and the key list. A phone doesn't need them.

## Where the notes and the game disagree
`lore` · also: wrong documentation, out of date, contradiction, which is right, mistake, which one do I trust, notes are wrong, old numbers · see: README.md, LEVEL_DESIGN.md, src/sim.ts

The code wins. The level guide gives the chaser "just under cruising speed"; it runs faster than any push. The judge's notes give 77.2 as today's score; later rounds reached 100. The README called the board plain code shapes; it loads a model.
