# Why it is like this

The first plan (`notes/game-ideas/2-two-fronts.md`), the redesign (`docs/REDESIGN.md`) and the tests of what the sky is
worth (`docs/INTERPLAY.md`): what they wanted, what was measured, and what of it the game does today.

## The first plan: what sectors made
`lore` · also: original idea, resources, materials, manpower, what places you own make for you, produce, mines, factories, economy · see: notes/game-ideas/2-two-fronts.md

Credits, materials or manpower, one kind a sector, with shipyards for ships and factories for ground forces. The game kept only credits, and energy for cards.

## The first plan: ships and troops
`lore` · also: original idea, frigates, carriers, artillery, classes of ship, unit types, armour, transports · see: notes/game-ideas/2-two-fronts.md

Fleets in classes (fighters and carriers, frigates, capitals, transports) and armies in kinds (infantry, armour, artillery, air). The game has one kind of ship and one kind of army on the map; the kinds only show up inside a battle.

## The first plan: a planet's sectors
`lore` · also: original idea, how many parts, three to seven, shipyard, wilds, hold part of a world, one tile · see: notes/game-ideas/2-two-fronts.md, src/war/galaxy.ts

A planet isn't one tile: three to seven sectors, so you can hold part of a world. The redesign said four to seven in a ring. Today many worlds are a single capital, and the biggest have six.

## The first plan: ways to play
`lore` · also: original idea, modes, skirmish, practise one fight, single player first, live fight, two players' heroes meet, main characters in the same battle, player against player · see: notes/game-ideas/2-two-fronts.md

A campaign against the AI first. Hotseat or online, each taking turns whenever they like, and if two players' heroes meet, that battle is played live, person against person. And a skirmish: one ground battle on a sector you pick, for practice. The skirmish became quick play. Live battles between two people are not built.

## The first plan: the hero
`lore` · also: original idea, hardcore, permanent death, hero gone for good, stays dead, tougher setting, gear, abilities, main character · see: notes/game-ideas/2-two-fronts.md

A stronger fighter with a few lives, whose level and gear carry over. Lose them and they are out a few turns, or gone for good on a hardcore setting. Levels and time out are in the game. Gear and the hardcore setting are not.

## The first plan: how the two fronts link
`lore` · also: original idea, space helps ground, ground helps space, table of links, shield protects orbit, repair ships · see: notes/game-ideas/2-two-fronts.md

Sky to ground: land and reinforce, bombard, cut off respawns, air support. Ground to sky: spaceports build and repair ships, cannons hurt blockaders, the capital flips the planet. All built but repairs. It also said the shield protects your orbit from bombardment; in the game it protects armies on the ground.

## The first plan: when a world can't be won back
`lore` · also: original idea, point of no return, one in five, threshold, too much ground lost, impossible · see: notes/game-ideas/2-two-fronts.md, src/war/rules.ts

Under about one sector in five and with no orbit, the only way back is a new invasion from space. The game is stricter: a third or less.

## The first plan: how long things take
`lore` · also: original idea, session size, a few minutes a turn, fifteen minutes, many evenings, right size · see: notes/game-ideas/2-two-fronts.md

A turn in a few minutes, a ground battle in 15 to 25, a campaign over many evenings. Battles came out much shorter, about three minutes.

## The first plan: the first thing to build
`lore` · also: original idea, milestone, vertical slice, prototype, start small, first version · see: notes/game-ideas/2-two-fronts.md

Eight systems, two sides and one AI; fleets, armies, building and dice; one planet of three sectors with one battle a turn to play; one ground map with two posts, foot soldiers, one vehicle and an orbital strike; and results that write back to the map.

## The first plan: how to build it
`lore` · also: original idea, tech, technology, engine, server, one durable object per campaign, sqlite, third person, three.js · see: notes/game-ideas/2-two-fronts.md

Rules as a repeatable engine over plain JSON, one Durable Object a campaign with its history in SQLite, a three.js third-person shooter, and two small JSON types between them so either side can be built and tested alone. That is how it is built.

## Why space battles come before landings
`mechanic` · also: order of fights, ship fights first, before anybody lands, sort out, pause the turn, who gets down · see: notes/game-ideas/2-two-fronts.md, src/war/rules.ts

Where troops can land depends on who wins the orbit. So a turn settles the sky first, and waits there if a hero is fighting for it.

## How the sky's worth was tested
`mechanic` · also: method, how were the numbers found, quick model, maths version, simulation, checked against real battles, headless, sixty battles, how many fights, two hundred wars · see: docs/INTERPLAY.md, scripts/interplay.ts

A quick sum of a battle, not the real one, played hundreds of times a setting, with its numbers set against 60 real battles of AI against AI. Then the real war engine, 200 AI wars a setting on the short map. `bun scripts/interplay.ts` runs it all in about 16 seconds.

## How far to trust those tests
`mechanic` · also: limits, reliable, real person playing, caveats, wrong, accuracy, only AI, what they leave out · see: docs/INTERPLAY.md

Only AI played both sides, and a person changes the shape. The quick model has no vehicles, surges or champions of its own, and overruns posts more often than the real one, so its rushes look stronger. No war in it had a hero battle, so what pods do to a whole war is a guess from single battles.

## Why the pods stop at 100 tickets
`mechanic` · also: cap, limit on extra troops, not 150, why not more, feels like a lock, too strong, how much help · see: docs/INTERPLAY.md, src/battle/contract.ts#orbitPods

At 150 the side with the sky wins about 76% of even fights, and it starts to feel locked. At 100 it is about 69%. The owner's band was 50 to 100. If three or more ships should feel like a wall, 150 for them is the number to try.

## Why the pods wait a minute
`mechanic` · also: first help, delay, does the wait change who wins, turn up late, not from the start, head start · see: docs/INTERPLAY.md, src/battle/sim.ts#POD_AFTER

For feel. Any wait from none to 90 seconds changed nothing measurable. After a minute the sides have met, so the first pod reads as an answer, not a head start. What keeps a rush alive is the cut-off when you hold no post.

## Why faster pods don't help
`mechanic` · also: rate, speed of reinforcements, tickets a minute, cap over rate, surprising · see: docs/INTERPLAY.md

Past about 10 tickets a minute a ship, landing them faster doesn't raise the chance to win. Pods decide only the close battles, and those last long enough to land the lot at any speed. The rate was set at {pods.minute}.

## What pods do for the outnumbered
`mechanic` · also: equal armies, how much better are my chances on the ground with two ships overhead, half as many troops, attacking a bigger army, did anyone win, fewer troops, two against three, underdog, chances when smaller, odds with the sky, win chance · see: docs/INTERPLAY.md

At two against three, the sky about doubles the chance to win: from about 10% to 20%. At one against two it stays poor, near one in ten at best, and in the 60 real battles no attacker with two armies against four ever won. At even numbers it goes from 50% to about 70%. One ship brings an army's worth of tickets, two or more bring two.

## The dig-in's own drop
`mechanic` · also: small delivery, eight tickets, did we scrap it, kept, earned on the ground, either side · see: docs/INTERPLAY.md, src/battle/sim.ts

It stayed when the pods came in. Holding a dig-in still drops {surge.drop} tickets, to whichever side earns it, sky or no sky.

## Why landing rules barely matter to the AI
`mechanic` · also: computer played itself, trying different landing numbers, no difference, computer against itself, variants, thinnest sector, tested settings · see: docs/INTERPLAY.md, src/war/landing.ts

Over 1,200 AI wars, no other set of landing numbers changed anything. The AI puts every transport into the one thinnest sector, behind a fleet it just won with, so it hardly ever lands through an enemy's sky. They are a lever for people, to judge by feel.

## Making the sky matter more for landings
`mechanic` · also: which setting should I change, tune, SEALED_BY, knob, stricter, stronger blockade, balance change · see: src/war/landing.ts#SEALED_BY, docs/INTERPLAY.md

Try `SEALED_BY` at 2 first (it is {land.sealed}): one enemy ship then cuts a landing to one, and two seal the world. It is one line, and a war can carry its own landing rules, so it can be tried without touching the rest.

## How AI wars go
`mechanic` · also: after somebody grabs the sky, how often do their troops get down there soon after, average war length, how many turns, who wins the war, first fight over the Narrows, statistics of campaigns, how often do they land · see: docs/INTERPLAY.md

On the short map, about ten turns, and the Thunder Marines win about half. Every war had a fight over the Narrows, and whoever lost the first lost the war 60% of the time. After 93% of won orbits, the winner had landed by the next turn.

## The banner
`mechanic` · also: top line, whose turn is it, waiting on, what am I doing now, sub-step, year and turn, status bar · see: docs/REDESIGN.md, src/main.ts

One line on every screen: year, turn, your side, the phase and what you are doing in it, and who the turn waits on. It folds up on a phone. The redesign's version also named the season; that part isn't built.

## The redesign's old phase names
`lore` · also: steps in a turn got new names, two of them, after the plan was written, Fleets, Commit, renamed, phase three, phase four, which name is right, documents disagree · see: docs/REDESIGN.md, src/war/phases.ts

Its tables say Fleets and Commit. The game says Armada and Invasion: the owner wanted the two plainly apart. Trust the game's names.

## What the redesign has that the game hasn't
`lore` · also: not built, left out, later, out of scope, missing, star on the best battle, planned features · see: docs/REDESIGN.md

Season names, a star on the battle that moves the most points, a third party on the planet board, more than two seats, storms in space or on small worlds, and trading cards. The storm's radio lines and the Wooka's evening were on that list and are in now. A flank gives +1 on the best die, not +1 hull.

## Why winning is on points
`mechanic` · also: 75 percent, old win rule, why points, when does a close war end, how it used to end · see: docs/REDESIGN.md, src/war/objectives.ts

A war used to be won by holding 75% of the key sectors. Points, counted once a year, end it at a known time and give both sides somewhere to fight. On the short map a side makes about six a year, so a close war ends between turn 12 and 16.

## A turn, step by step
`mechanic` · also: which fight does the player take on in person, example turn, worked example, walk me through, what a good turn looks like, sample · see: docs/REDESIGN.md

Collect energy. Buy a card or two. Raise troops at a capital, ships at a spaceport. Play a Shelter where the storm is. Move the new troops next to what you want. Send ships at their orbit, bombard with the ones that stay. Attack the crystal field from the warren beside it. Pick your hero's battle, answer the retreats, fight, then move up. In the redesign's own example the hero takes the ground fight for Lumen's crystal field, at 55% odds, over the sky at Kessa, because the field pays points every year.

## Cards the AI never buys
`mechanic` · also: computer leaves these, never bothers with, ignores, AI market, which cards does it skip · see: src/war/ai.ts, docs/REDESIGN.md

Sappers, Read the weather and Forecast. It walks round the ring and sees the whole map, so they are no use to it. It keeps scored cards for when it holds the condition, from year three.

## Can the AI see through the fog?
`mechanic` · also: does the computer cheat, sees the whole map, hidden from me, unfair, knows my numbers · see: src/war/ai.ts, docs/REDESIGN.md

Yes. It reads the whole map, where you see question marks. It never sees your orders before it gives its own.

## Moving up after a fight
`mechanic` · also: deploy after battle, occupy, advance, leave one behind, follow up, after I take somewhere, second move · see: src/war/rules.ts#planDeploys

If you took somewhere this turn, you move again: armies to a sector you hold on that world or next door, ships to an orbit you hold next door. One must stay behind to hold each place.
