# What the owner decided

Dated, and where it was said. These win over any note that disagrees.

## Ruling: a giant fingerboard with no rider
`ruling` · also: why is nobody on the board, skater, person, character, decision · see: src/models.ts · ruled: 2026-10-16

The game is a giant fingerboard with nobody on it.

## Ruling: the park is the skate park
`ruling` · also: use the land, cliffs as ramps, national park features, decision · see: src/levels/park.ts · ruled: 2026-10-16

You skate real national park ground, and the park's own features are the ramps: cliffs as quarter pipes, canyons as gaps.

## Ruling: the car is a skin
`ruling` · also: roadster rides the same, one physics, two vehicles, should the car drive differently, decision · see: src/sim.ts, src/render/skins.ts · ruled: 2026-10-16

One ride, not two. The rocket roadster only changes the look, its thrusters fire in time with each trick as if they did it, and Tab swaps back.

## Ruling: our own mechanics
`ruling` · also: copy other skate games, like another game, inspiration, hold to charge, borrowed ideas, decision · see: TRICKS.md · ruled: 2026-10-16

"we dont have to coopy them we are our own thing i have created". Start from how a real board behaves or from the toy's size, never from the habits of commercial skate games.

## Ruling: never name the toy or the car maker
`ruling` · also: brand, trademark, what do we call the car, forbidden words, say, decision · see: README.md · ruled: 2026-10-16

Say "fingerboard" and "rocket roadster". No brands, and no commercial game's name.

## Ruling: every US national park
`ruling` · also: how many parks, all of them, sixty-three, sixty-four, decision · see: src/levels/parks.ts · ruled: 2026-10-21

The owner asked for the rest of the US national parks, and for ramps set into hillsides. There are {parks} now.

## Ruling: smooth rails set into the land
`ruling` · also: one-piece rails, embedded rails, grinds named by where the board lands, better balance, better vert, decision · see: src/levels/embedded.ts, src/grinds.ts · ruled: 2026-10-26

Rails in one smooth piece set into the ground, better vert, grinds named by where the board lands, and much better balance.

## Ruling: tune the ride against real footage
`ruling` · also: who judges the physics, free video, realistic, iterate, decision · see: scripts/judge/README.md · ruled: 2026-10-27

"iterate on the physics more and more", scored by a fresh judge against freely licensed skate video.

## Ruling: 1.3 out of 10, aim for 5
`ruling` · also: owner's score, what was wrong, board sank into ramps, maps too small, boost in the air, decision · see: src/sim.ts, src/levels/park.ts#MAP · ruled: 2026-11-02

The owner scored the feel 1.3 of 10: the board sank into ramps, the maps were too small and boosting in the air warped the board. The aim was 5. All three were changed the same day.

## Ruling: judges' scores count half
`ruling` · also: halved, why is the score half, judges run high, decision · see: scripts/feel-rides.ts · ruled: 2026-11-05

Every climb score was halved, and each round adds only half of what its judge gives.

## Ruling: keep the menus minimal
`ruling` · also: redesign the ui, menu style, plain, house look, decision · see: src/eqosys.ts · ruled: 2026-11-04

"pretty good and minimal". Leave them near the house look.

## Ruling: the first screen's words are the owner's
`ruling` · also: may I edit the text, wording, menu text, typo, decision · see: content/first-screen.json · ruled: 2026-12-10

In a conflict, keep the owner's line.

## Ruling: the real ollie, then fix the parks
`ruling` · also: lower jump, keep the pop, rails too high, forty percent fewer grinds, decision · see: src/sim.ts#OLLIE_AIR, src/levels/pieces.ts · ruled: 2026-12-13

Asked whether to take the filmed ollie though it lost grinds, the owner said: merge it, then fix the parks. So lower the rails; don't raise the pop.

## Ruling: Chiricahua and its stacks
`ruling` · also: 64th park, crazy stacks, new park, ramp up the rocks, decision · see: src/levels/chiricahua.ts · ruled: 2026-12-30

The owner chose the park, the "crazy stacks", and a way to ramp up to them. The names "Up the Stacks" and "Balanced Rock Gap" were the maker's picks.

## Ruling: the trailer's music needs more layers
`ruling` · also: soundtrack, new music, guitar solo, not yet, chorus, phaser, decision · see: trailer/score.ts · ruled: 2026-12-30

Not yet, on the second version: "a lot more layering and purposeful tasteful chorusing and phasing", width, moving filters, and "The solo should punch". A third version is waiting to be heard.
