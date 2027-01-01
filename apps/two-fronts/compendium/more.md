# Smaller things people ask

## The mission card
`mechanic` · also: what should I do now, marker, waypoint, arrow at the edge, objective in a fight, red warning, leaving the area, lost in battle, corner · see: src/battle/mission.ts

A card in the corner gives you one job: defend a post you hold, take one you don't, walk the champion in or stop them. A marker over it counts down the metres, and points from the screen's edge when it is out of sight. Step out of the area and a red banner warns you. When the job changes, a chime tells you where to go.

## The muster force
`mechanic` · also: armies and guns on a world, who can board, troops from below, boarding strength, number on the orbit row, four or more · see: src/battle/space-picks.ts, src/war/rules.ts

A side's armies on a world, with the cannons, shields and upgraded guns it holds there. They feed the space battle above: boarding needs troops from it, {picks.muster} or more board harder, and the batteries add to a screen or a bombardment. The world's panel shows yours, then theirs, a question mark where you can't count it.

## Are the maps fair?
`mechanic` · also: same for both sides, symmetric, mirror, better start, even ground, one side has it easier, advantage at the start · see: src/war/galaxy.ts

On the short and full maps, yes: turn the map half round and it is the same, forces too. On the Horde the ground is mirrored but the forces are not: the Wooka have far more armies, the Thunder Marines more ships.

## The recap after a turn
`mechanic` · also: what happened last turn, log, report, summary, did I win, news · see: src/war/phases.ts

After each turn: the odds you had in each fight, how it went, and what grew or shrank. The log has every line of it.

## Your worlds at a glance
`mechanic` · also: list of planets, left side, overview, top bar, what do I own, find a world, count my armies · see: src/main.ts, src/ui/map.ts

Down the left is every world you hold, with its sectors, armies and ships; click one to go to it. The bar along the top has credits and income, the score, your armies, ships, regions and hero.

## Talking to your friends
`mechanic` · also: chat, voice, text, Spaces button, groups, message, talk while playing · see: src/friends.ts

Signed in, a Spaces button opens your eqosys groups, with text and voice, beside your name in the panel.

## Why the Horde pays less
`mechanic` · also: income on the biggest map, a third, drown in armies, poor on the large map, low pay · see: src/war/galaxy.ts#GALAXIES

On sixty worlds full pay would bury the map in armies, so each side gets under a third of what its sectors earn.

## Do twin worlds share the weather?
`mechanic` · also: same storm on two planets, storm the same on both, ring, mirrored worlds, luck of the storm · see: src/war/gale.ts

Yes. The storm follows a world's ring of sectors, not its name, so two worlds with the same ring get the same storm. Neither side has worse luck.

## Checking the game still works
`mechanic` · also: tests, test files, run the tests, automated, did I break it, CI · see: package.json, test/rules.test.ts, test/balance.test.ts

The files in `test/` play the rules, the AI, the server and both battles with no screen. `balance.test.ts` holds the odds, `pad.test.ts` plays a turn with a pretend gamepad. CI runs them on every pull request; `package.json` has the command.

## Plants, trees and what blocks a shot
`mechanic` · also: forest floor, does grass hide me, ferns, line of sight, scenery, blocks bullets, decoration · see: src/battle/terrain.ts, src/battle/sim.ts

Trunks, buildings and rock block movement, sight and shots. Walls below eye height give cover but don't block sight. Ferns, grass and rolling ground are only for the eye, so a slow machine can drop them and nobody gains.

## After a space battle
`mechanic` · also: what happens after I win in orbit, landings after, lose the sky, blockaded below, result screen, what did I lose · see: src/war/rules.ts#applySpaceResult

Win and this turn's landings come down under your sky, theirs turn back, and every ground fight there gets your cover. Lose and you see it at once: armies bombarded below, a blockade, and their troops landing, often on a garrison already emptied.

## The five kinds of ground battle
`mechanic` · also: match modes, is every fight on foot the same, different kinds, game types, which mode, list of modes · see: src/ui/vote.ts#MODE_INFO, src/battle/sim.ts

Conquest: every post at once. Assault: one at a time, in order. King of the hill: one post, and it moves. Hold-out: live through growing waves. Escort: walk the champion to the keep. The first is Conquest; after each battle you vote for the next.

## Is this somebody else's world?
`lore` · also: film, book, licence, licensed universe, permission, copyright, based on, original, set in, who owns it · see: notes/game-ideas/2-two-fronts.md, docs/LORE.md

No. All its sides, ships and worlds are our own, with no licensed universe, so nobody's permission is needed. Keep it so: no real brands, and no commercial game's names or words.
