# What the owner decided

Dated, and where it was said. These win over any note that disagrees.

## Ruling: the war is turns, not real time
`ruling` · also: turn based, pause, real-time, decision · see: notes/game-ideas/2-two-fronts.md · ruled: 2026-10-12

The strategy layer is turn-based, not real-time with a pause (#1053).

## Ruling: one hero battle a turn
`ruling` · also: why can't I play more than one of the fights myself each turn, why only one battle, limit, one hero, decision · see: notes/game-ideas/2-two-fronts.md · ruled: 2026-10-12

You have one hero, who can only be in one place. Every other fight that turn is settled by dice (#1076). It can be a space battle instead of a ground one (#1083).

## Ruling: a full campaign is about thirty worlds
`ruling` · also: size of the map, how big, evenings, decision · see: src/war/galaxy.ts · ruled: 2026-10-12

In six to eight regions, over several evenings. The eight-world map stays as the short one (#1082).

## Ruling: dice under the hood
`ruling` · also: board game, d8 leader, commander, why dice, decision · see: src/war/rules.ts#diceBattle · ruled: 2026-10-27

A commander rolls a d8 and troops roll d6s, unless a card or bonus changes it. Cards help in an area or at one world. If you need to say what it is like, say "a dice-and-territory board game" (#2409).

## Ruling: AI against AI is even, a person faces more
`ruling` · also: fifty fifty, handicap, balance target, difficulty, 40 to 50 percent, decision · see: src/battle/handicap.ts · ruled: 2026-10-27

AI against AI should be 50/50. A person counts for a lot, so the AI side should field about 40 to 50% more against one (#2409). Built: {handicap}% when the person defends, nothing when they attack.

## Ruling: the first map has three places
`ruling` · also: intro map, tutorial, ours theirs and empty, decision · see: src/war/galaxy.ts · ruled: 2026-10-27

Ours, theirs and an empty one between, to learn fighting with ships before landing (#2409).

## Ruling: the sky limits a landing
`ruling` · also: orbit against landings, land in one place, decision · see: src/war/landing.ts · ruled: 2026-10-27

Space decides how many can land, and a side without it lands in one place and fights out of that (#2409).

## Ruling: sending a hero up is a big decision
`ruling` · also: hero on a flagship, lose the hero, breakout is hard, same for both sides, risk, decision · see: src/war/rules.ts#LOST_TURNS · ruled: 2026-10-27

A hero on a capital ship can be lost with it, and breaking out of a blockade is very hard, the same for either side (#2409).

## Ruling: you may land on an enemy's hold
`ruling` · also: drop troops right on top of the enemy's landing spot, why did we let people, already has, assault landing, enemy warren, redesign decision, dislodge · see: docs/REDESIGN.md · ruled: 2026-10-29

Yes. Otherwise the first side down on a world could never be thrown off from the sky (#2693).

## Ruling: buying a card doesn't take it from the other side
`ruling` · also: card market, both get it, deny, tie-break, redesign decision · see: docs/REDESIGN.md · ruled: 2026-10-29

If both buy the same card in one Muster, both get it (#2693).

## Ruling: a crystal field pays more than a capital
`ruling` · also: earn more than the main city, glowing field, why did we make it worth so much, four credits, income, redesign decision, why is it worth more · see: docs/REDESIGN.md · ruled: 2026-10-29

It has no landing place and no shelter, so it is dearer to take and keep, and pays more (#2693).

## Ruling: stories escalate, homes are homely, the radio never notices
`ruling` · also: comedy rule, tone, running gag, decision · see: docs/LORE.md · ruled: 2026-10-29

The three rules every scene obeys. The Marines' stories only grow, the Wooka's scenes are domestic, and nobody puts the two together.

## Ruling: menus were too wordy
`ruling` · also: less text, call sheet, sports play, big picks, armada and invasion separate, simple menus, decision · see: src/ui/call.ts · ruled: 2026-11-04

"So wordy." Orders became big picks like a coach calling a play, and Armada and Invasion are clearly two things (#3561). This replaced the redesign's Fleets and Commit.

## Ruling: menus look like a warship's worn plates
`ruling` · also: distressed metal, menu look approved, eight out of ten, decision · see: scripts/plates.ts · ruled: 2026-11-16

The target was 8 out of 10, and the owner said it "looked nice" (#4211).

## Ruling: a short war is the right length
`ruling` · also: does it feel right, war length, 18 points, 16 turns, decision · see: src/war/objectives.ts#WARS · ruled: 2026-11-17

The owner played the check for a short war ending on points and marked it Yes, after a No the first time (#2735).

## Ruling: the film's words are the owner's
`ruling` · also: opening film script, do not reword, approved stills, angry spaces, decision · see: content/cutscenes.json · ruled: 2026-12-28

The owner wrote the lines and approved the stills. Don't change either, spaces in "a n g r y ." included (#8555).

## Ruling: better models in the film, script first
`ruling` · also: film models, go over the script, landing craft, before a final render, decision · see: src/battle/film.ts · ruled: 2026-12-30

The owner asked for much better models and to go over the script before any final render. The fleet in it is waves of 24-man landing craft, not big capital ships (#8563, still open).
