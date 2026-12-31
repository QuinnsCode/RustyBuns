# Mechanics

What the fight and the world do that the rules sheet (`src/rules.ts`, read in by `facts.ts`) doesn't say.
Numbers in braces come from the code, through `facts.ts`.

## The fight in one breath
`mechanic` · also: combat, lose without running out of health, goal of a fight, ring, arena, how a fight is won · see: src/sim.ts, src/moves.ts, docs/ATTACKS.md

Two creatures in a round ring {fight.ring} m across, for up to {fight.seconds} seconds. You lose at zero health, or when you fall off the ring. Few buttons, and the direction you hold picks the move: a quick attack, a strong one, a launcher that goes up, a special, a big move and an ultimate. The ceiling is low and there is a lake on one side. Every arena has this same layout; only its look changes.

## The creatures you start with
`mechanic` · also: starters, first creature, choose, pick · see: src/journey.ts#STARTERS

The Book offers five it caught long ago, all commons: {starters}. You take three of them into your first line-up.

## Quick, strong and big
`mechanic` · also: jab, light attack, heavy attack, charge, counter, rock paper scissors · see: src/sim.ts#poise, src/tells.ts

Three attacks beat each other in a circle. A held strong attack walks through a jab: it takes the light hit and keeps coming. A jab stops a held big move. A held big move beats a held strong. Holding longer hits harder, but a hit that catches you holding does up to {fight.caught}% more. Marks over the head say what a jab is worth right now: a barred fist, it glances off; a fist in a burst, it stops the swing; stars, they can't answer.

## Dodge
`mechanic` · also: dash, evade, roll, perfect dodge · see: src/sim.ts#PERFECT, src/roster.ts#body

A dash is the dodge: for its first frames nothing can hit you. Light, quick bodies are safe for longest and a heavy one for a blink. Dash just as a blow would land and it is a perfect dodge: you are free at once with the dash's stamina back, the attacker overbalances for {fight.late} frames more, and your hits on them do {fight.perfect}% more while the yellow ring closes. A dash costs stamina, and you can't do it exhausted.

## Guard
`mechanic` · also: block, shield, parry, perfect guard · see: src/sim.ts#PERFECT

Holding guard cuts a blow to a small part of its damage, and drains stamina for as long as it is up and with each hit. Out of stamina, the guard breaks and you stand stunned. A strong attack held to full breaks it at once. Raise it no more than {fight.guard} frames before a blow and it is a perfect guard: no damage, the attacker reels, and your hits on them do {fight.perfect}% more. You can only guard on the ground, and you can't walk while you do.

## Why a good match-up helps only a little
`mechanic` · also: fields, right element, type advantage, small bonus · see: src/fields.ts, README.md

So that no creature you pick is hopeless. A field only leans a hit a little either way, and two fields that lean the same way count once (#3501). How you move and time a swing matters more.

## Launch
`mechanic` · also: launch percent, knockback, ring out, thrown · see: src/sim.ts#Fighter, src/hud

Each hit takes health and also builds your launch number, a percentage. The higher it is, the further the next hit throws you and the longer you are stunned, so a worn-down fighter is easy to throw off the ring even with health left. A guarded hit adds none. A light body flies further than a heavy one from the same blow.

## Hits from behind
`mechanic` · also: blind spot, back attack, flank, get behind · see: src/sim.ts

A close hit in the back does more damage, stuns longer and ignores the armour that would shrug it off. Thrown and fired moves don't count. Heavy bodies turn slowly, so circling to a big one's blind spot is how a small one wins.

## Size and weight
`mechanic` · also: mass, small beats big, tiny, giant, balance, fair fight, edge · see: src/roster.ts#fightMass, src/roster.ts#body, scripts/tune.ts

Weight is felt, but squashed: a hare and a tonne of lake monster are both fighters. Heavy ones hit through jabs and are hard to throw. Light ones swing sooner, dodge for longer, turn faster and get behind. Then each creature's damage is set by one number, its edge, that a bot-against-bot tuner fits so that every creature wins about half its fights across the roster, whatever its body.

## Flying
`mechanic` · also: flyer, air time, wings, winged, stay up, clipped, take off · see: src/roster.ts#body, src/sim.ts#TAKEOFF

Nothing hides in the air. Flying spends stamina until you fall, faster the heavier the wings, and climbing spends it faster still. From full and level: a 4 kg wolpertinger {fly.wolpertinger} seconds, the Jersey Devil {fly.jersey}, the 900 kg roc {fly.roc}. Only the Mothman never tires. A take-off needs {fly.takeoff}% of the stamina back, so every other flyer has to land and stand a while. A heavy hit on a flyer clips its wings for a few seconds. Its strong attack with down held is a dive: miss, and it is on the ground beside you.

## The edge of the ring
`mechanic` · also: ledge, hang, spike, falling off · see: src/sim.ts#HANG, src/sim.ts#SPIKE

Catch the lip as you go over and you hang there, safe for a moment, the first time only. Climb up, roll in, come up swinging, or let go. A strong blow that lands from above on someone who is off the ring drives them down.

## What a fight feels like
`mechanic` · also: pace, swing speed, weight of combat · see: src/sim.ts#HEAVY

Every wind-up and recovery is {fight.slower}% longer than it first was, so a swing is a commitment with an opening after it. That came from the owner's own feel check (#2964). A press while you are busy is kept for a moment and goes off on the first free frame. A quick hit that lands can go straight into another.

## The computer opponent
`mechanic` · also: bot, AI, enemy behaviour, foe · see: src/opener.ts, src/bot.ts

It waits a person's reaction time at the bell ({bot.min} to {bot.max} s), then opens one of three ways: {bot.read}% of rounds it reads you and comes in, {bot.guard}% it covers up and circles, {bot.knee}% it leaps in with a flying knee. After that it plays its body: a skirmisher hunts your blind spot, a flyer keeps off and dives until its wings tire, a bruiser walks in, a tank guards what it sees coming. It reads painted attacks and steps out of them, the light ones best.

## The first fights are kind
`mechanic` · also: difficulty, easy, beginner, tutorial · see: src/opener.ts#KIND

In the first region only, a keeper or wild one holds back until you have beaten three keepers there: by {kind.first}%, then {kind.second}%, then {kind.third}%, then not at all. It stands off more, lets you up after it lands a hit, and guards less. It hits as hard as ever, so what you learn stays true. Rivals' teams there hold back by {kind.rival}% and the factions' people by {kind.faction}%. A boss, a night stalker and a hunt never do.

## Fighting a friend
`mechanic` · also: duel, versus, PvP, lockstep, online, in sync · see: src/net/duel.ts, src/edge/duel.ts

Sign in with eqosys, pick *Fight a Friend* and send a challenge; you each bring one creature from your line-up. Only the two players' button presses cross the wire. The fight plays the same from the same presses on any machine, {fight.hz} steps a second, so both pages run it themselves, with presses sent {duel.min} to {duel.max} frames ahead to cover the trip. The pages compare a checksum as they go; if they part, or a friend drops out, it is no contest.

## Walking together
`mechanic` · also: co-op, party, multiplayer, play with friends · see: src/net/party.ts, src/edge/region.ts

Signed in with eqosys, *Walk together* makes a party link. Friends ready up in the lobby and land beside you, if the region is open to them. They walk as shadowy figures with the Book, their line-up behind them, and can join a wild one's or a keeper's fight.

## Finding a region's boss
`mechanic` · also: case, mythic, lair, clues, where the boss hides, empty lair, investigation · see: src/cases.ts, content/cases

A boss's lair is empty until you have solved its case: what it is, when it walks and where it sleeps. Each question starts with three answers. People in the towns, signs on the trail and the tape in the cave each back an answer or strike one out. Some are wrong or lying, so only a struck answer counts. The dashed ring on the map closes as places are ruled out. When one answer is left for each question, the lair opens after dark.

## Dungeons under the lairs
`mechanic` · also: puzzle, mechanism, rooms, locks · see: src/world/locks.ts, content/locks.json

At a boss's stone in each region with a trail you first go down through five or six rooms built round one mechanism, and work it to open the way on: walk up to a device to use it. It is water, mirrors, a hoist, a drum in the dark, the tide, sun and shade, roots that hate light, echoes, or one spring for three channels.

## Crossing deep water
`mechanic` · also: canoe, boat, swim, cross a river, lake, wade · see: src/world/tools.ts, content/tools.json

You wade the shallows slowly. The folding canoe is under you by itself in any deep, slow water once you have it: you are handed it at the end of the evening called the Portage, in the Great North Woods. A swimmer in the line-up carries you too. The gulf to the south can't be waded: that road needs a swimmer.

## Wren's lamp
`mechanic` · also: lantern, light in the dark · see: src/world/tools.ts

Wren Ashby of the Lamplighters hands it to you after their first step. It lights itself at dusk. By its light wild ones start for you from {meet.lamp} m off, not {meet.night} (by day it is {meet.day}), and off the lit paths it shows the Lamplighters' marks, which point to the nearest lit path.

## Things to do besides fight
`mechanic` · also: side quests, exploring, evenings, activities · see: src/quests.ts, content/evenings.json

The Book's first page lists what is open in five kinds: Story, Rivals, Side, Hunt and Catch. Away from fights there are {evenings} evenings (a fire tower watch, a flooded bog, a train ride, a lost dog), cities to ask questions in, lodges that open to a small puzzle, caves with a tape at the bottom, high roads to climb, dungeons to work, Gary's tapes to find, letters to carry between the believers, and the world under the world.

## Titans
`mechanic` · also: megalodon, shark, leviathan, sea serpent, blue ox, giant, run away · see: src/world/titans.ts, content/titans.json

Legends tens or hundreds of metres long that you can't fight. Once you have cleared a section, one may rise in its own region one day in {titan.every}: the megalodon at sunset, the leviathan after dark, the blue ox at dawn. The Book warns you {titan.stirs} seconds before the first signs. It hunts for a little over a minute and leaves. Get off the sand, under trees or beside a fire.

## Cities
`mechanic` · also: town, people to talk to, townsfolk · see: src/world/cities.ts, content/cities.json

Each region with a trail has one, through a gate beside the trail's first stretch. Six people live in each: a doctor, an editor, a barkeep, a fisher, a kid and a stranger. What they say changes after dark, and some of it helps the region's case.

## Seasonal packs
`mechanic` · also: Yule Isle, event, winter, Krampus · see: src/packs.ts, packs

A pack is a folder of data: an island off the coast with its own legends, and event creatures that roam the whole continent in season. The first is the Yule Isle, with Krampus, Grýla and the kallikantzaros. Take the boat from the pier of a port town on the Great North Woods coast. The Yule Cat walks every open region in its season.

## Pausing a fight
`mechanic` · also: pause, settings, stop, menu · see: src/main.ts

Open Settings and a fight against the computer pauses. A fight against a friend never does: only your hands stop.
