# Game pieces: what our games already have

Every mechanic in our games, each place it lives, how the copies differ, and which one to lift (#8636). Read from the code on
2026-12-30. The pieces lifted so far have cards in [packages/util/pieces](../packages/util/pieces/README.md).

**The rule for a lift:** one piece a pull request, a real game moved onto it, its own copy deleted, and the same numbers before and
after. Copies that only look alike are not merged: `min(1, dt * k)` and `1 - exp(-k * dt)` are different curves, so swapping one for the other
changes how a game feels.

## Lift next, in order

| # | Piece | Copies | Why now |
| --- | --- | --- | --- |
| 1 | **Fixed steps** | 6 copies become 1 | Lifted. Every game needs it, and the starter runs without it. |
| 2 | **Cell dice**: the same random number for the same spot | 7 copies become 1 | Lifted. A world that looks the same to everyone starts here. |
| 3 | **Turn toward**: angles the short way round, and a turn with a top speed | 32 lines in 8 games become 1 | Lifted. It was the most copied line we had. |
| 4 | **Off-screen marker**: an arrow at the screen's edge | 3 copies become 1 | Lifted. Sound Guy keeps its own, which pins the arrow flat to a side. |
| 5 | **Shapes on a floor**: how far to a line, inside an outline, pushed out of a box | 12 copies become 1 | Lifted. Every top-down or walking game needs them. |
| 6 | **Neighbour grid**: who is near me, fast | 4 copies become 1 | Lifted. Any game with a crowd or a big map needs it. |
| 7 | **Jump feel**: coyote time, a kept press, a short hop | 3, none complete | Lifted, whole. Git Recon uses it; Mythic's movement and Skate's pop keep their own. |
| 8 | **Sight**: range, cone, cover, crouching | 5 | Park's is the best stealth we have, and tested. |
| 9 | **Smooth friends**: other players drawn a little in the past | 5 | Mythic's is the most careful; four games have weaker ones. |
| 10 | **Shelf save**: a save that is read through a guard and survives a private window | 10 or more | Small, dull, and wrong in one game (Delayed Reaction reads its best score unchecked). |

After those: camera pull-in, view shake, weighted pick, guided steps, balance meter, voice limit.

## Moving

| Mechanic | Where | How they differ | Best, and why |
| --- | --- | --- | --- |
| Ground movement | Mythic [`moveBody`](../apps/mythic-masters/src/sim.ts) · Git Recon [`walk`](../apps/git-recon/src/sim/game.ts) · Skate [`TUNE`](../apps/skate-tech-park/src/sim.ts) · Park [`step`](../apps/park-hide-seek/src/hunt/sim.ts) · Two Fronts [`move`](../apps/two-fronts/src/battle/sim.ts) · Sound Guy [`pace`](../apps/load-in/src/sim.ts) · Hippo [`driveHippo`](../apps/hippo-tycoon/src/sim/step.ts) · Starter [`step`](../apps/starter-game/src/game.ts) | Mythic and Git Recon build up speed; Park, Two Fronts and Sound Guy are at full speed at once; Skate pushes, rolls and carves | **Git Recon** for a person on foot (60 m/s² on the ground, 16 in the air, slower uphill). Skate's is its own thing. |
| Walls and sliding | Park [`tryMove resolve`](../apps/park-hide-seek/src/hunt/sim.ts) · Mythic [`step`](../apps/mythic-masters/src/world/caves.ts) · Mythic [`free`](../apps/mythic-masters/src/world/towns.ts) · Git Recon [`pushOutOfBlocks`](../apps/git-recon/src/sim/game.ts) · Sound Guy [`collide`](../apps/load-in/src/sim.ts) · Two Fronts [`nearestOn`](../apps/two-fronts/src/battle/sim.ts) | Park tries the move, then each axis, then pushes out of round things; Mythic's caves try turned headings; Sound Guy's turned box is now util [`outOfBox`](../packages/util/src/floor.ts), shared with Qollab Studio | **Park** to start from: short, pure, tested. `outOfBox` beside it. |
| Air and falling | Git Recon [`FEEL`](../apps/git-recon/src/sim/game.ts) · Mythic [`moveBody`](../apps/mythic-masters/src/sim.ts) · Skate [`airSpin`](../apps/skate-tech-park/src/sim.ts) | Gravity 26, 22 and 20 m/s². Git Recon falls 1.35 times faster than it rises | **Git Recon** for a person: the faster fall is why it feels crisp. |
| Jump | Git Recon [`FEEL`](../apps/git-recon/src/sim/game.ts) · Mythic [`BUFFER airJumps`](../apps/mythic-masters/src/sim.ts) · Skate [`COYOTE pop`](../apps/skate-tech-park/src/sim.ts) | Git Recon and Skate give 0.12 s of coyote time. Mythic keeps a press for 8 frames, cuts a short hop, and has an air jump, but has no coyote time | **util** [`jump`](../packages/util/src/jump.ts): late and kept presses and the heavier fall from Git Recon, the short hop from Mythic. |
| Dodge and roll | Mythic [`STEP`](../apps/mythic-masters/src/sim.ts) · Git Recon [`ROLL_TIME`](../apps/git-recon/src/sim/game.ts) | Mythic: 12 ticks, and each one in a row is weaker (0.6 times). Git Recon: 0.38 s, safe for the first 60%, then a 1.4 s wait | **Mythic**: growing weaker stops spamming with no timer to read. |
| Flying | Fleet [`steerShip`](../apps/fleet-commander/src/sim/world.ts) · Two Fronts [`fly`](../apps/two-fronts/src/battle/space.ts) · Mythic [`moveBody`](../apps/mythic-masters/src/sim.ts) · Git Recon [`flyHeli`](../apps/git-recon/src/sim/game.ts) | A heading with a top turn speed, then thrust along it | **Two Fronts** `fly`: five lines. Fleet's stays where it is (battle rules). |
| Vehicles | Git Recon [`driveRoadster flyHeli`](../apps/git-recon/src/sim/game.ts) · Mythic [`UP_V`](../apps/mythic-masters/src/world/shay.ts) · Mythic [`floats`](../apps/mythic-masters/src/world/tools.ts) | A car, a helicopter, a train on a rail, a canoe that knows when it floats | **Git Recon's** car, once it is out of the game's class. |

## Seeing

| Mechanic | Where | How they differ | Best, and why |
| --- | --- | --- | --- |
| Follow camera | Skate [`Chase`](../apps/skate-tech-park/src/render/chase.ts) · Git Recon [`placeCamera`](../apps/git-recon/src/ui/main.ts) · Two Fronts [`duckCam`](../apps/two-fronts/src/battle/view.ts) · Park [`place`](../apps/park-hide-seek/src/ui/world3d.ts) · Hippo [`frameCamera`](../apps/hippo-tycoon/src/client/render/index.ts) · Delayed [`chase`](../apps/delayed-reaction/src/hallway.ts) | Skate and Git Recon ease the same at any frame rate; Two Fronts' `min(1, dt * k)` does not; Park's doesn't ease | **Skate**: the gap to the board never stretches with speed, and the board stays one size as the lens widens. |
| Two-fighter camera | Mythic [`DuelCamera frameDuel`](../apps/mythic-masters/src/duel-camera.ts) · Mythic [`lockCamera sideTurn`](../apps/mythic-masters/src/lock-camera.ts) | One game | **Mythic**: pure, no engine in it, tested. |
| Camera and walls | Git Recon [`cameraReach`](../apps/git-recon/src/sim/game.ts) · Park [`boom`](../apps/park-hide-seek/src/ui/world3d.ts) · Skate [`clear`](../apps/skate-tech-park/src/render/chase.ts) · Mythic [`clearBack`](../apps/mythic-masters/src/world/cities.ts) | All walk along the arm and stop before a wall. Git Recon comes in at once and goes back slowly | **Git Recon**: that in-fast, out-slow is the whole trick, and it is tested. |
| Screen shake | Fleet [`shakeAt`](../apps/fleet-commander/src/view/blasts.ts) · Mythic [`shakeOf`](../apps/mythic-masters/src/fx.ts) · Git Recon [`shake`](../apps/git-recon/src/ui/main.ts) · Two Fronts [`shake`](../apps/two-fronts/src/battle/view.ts) · Hippo [`jolt`](../apps/hippo-tycoon/src/client/render/index.ts) | Most use a random jump each frame; Hippo's fades by frame, not by time, so it is shorter on a fast screen | **Fleet**: smooth waves, blasts add up to a limit, softer far away. |
| Off-screen marker | Git Recon [`--arrow`](../apps/git-recon/src/ui/main.ts) · Two Fronts [`wayArrow`](../apps/two-fronts/src/battle/view.ts) · Two Fronts [`arrows`](../apps/two-fronts/src/battle/space-view.ts) · Sound Guy [`toward`](../apps/load-in/src/toward.ts) | Three slide the arrow along the line from the middle; Sound Guy pins it flat to a side | **Git Recon's** maths: it handles a thing behind you and the tag's own size. |
| Map | Fleet [`toSim`](../apps/fleet-commander/src/view/minimap.ts) · Mythic [`explore isSeen`](../apps/mythic-masters/src/world/world.ts) | Fleet's is live; Mythic's fills in as you walk, one bit a square | **Mythic** for a fog that lifts, **Fleet** for a live one. |
| Cutscenes | util [`Director`](../packages/util/src/director.ts) · util [`sweepShot`](../packages/util/src/sweep.ts) · util [`truck`](../packages/util/src/reel.ts) · Two Fronts [`cameraAt`](../apps/two-fronts/src/battle/cutscene.ts) | Already shared by five apps; Two Fronts has its own | **util**. Nothing to lift. |

## Fighting

| Mechanic | Where | How they differ | Best, and why |
| --- | --- | --- | --- |
| Hit timing | Mythic [`frames`](../apps/mythic-masters/src/sim.ts) · Two Fronts [`swing`](../apps/two-fronts/src/battle/sim.ts) · Hippo [`GULP_OUT`](../apps/hippo-tycoon/src/sim/rules.ts) | Mythic has a wind-up, a hit and a recovery worked out from the blow's power; the others are one moment | **Mythic**. |
| Hit stop | Mythic [`hitStop`](../apps/mythic-masters/src/main.ts) | 0.04 s plus damage over 300, at most 0.13 s; 0.16 s for a perfect dodge | **Mythic**, the only one. Its file has an open pull request. |
| Knockback | Mythic [`launch`](../apps/mythic-masters/src/sim.ts) · Git Recon [`knock`](../apps/git-recon/src/sim/game.ts) · Two Fronts [`shove`](../apps/two-fronts/src/battle/sim.ts) | Mythic counts weight, wear and armour; Git Recon falls off with distance | **Git Recon** for a blast, **Mythic** for a blow. |
| Aim help | Two Fronts [`aimTarget`](../apps/two-fronts/src/battle/sim.ts) · Two Fronts [`spaceAimTarget`](../apps/two-fronts/src/battle/space.ts) · Git Recon [`pickTarget`](../apps/git-recon/src/sim/game.ts) · Sound Guy [`aimed`](../apps/load-in/src/sim.ts) | All pick the nearest thing in a narrow cone. Two Fronts widens the cone up close | **Two Fronts**: a cone of a few metres, not a few degrees, so near and far feel the same. |
| Shots | Git Recon [`shoot`](../apps/git-recon/src/sim/game.ts) · Mythic [`loose`](../apps/mythic-masters/src/sim.ts) · Two Fronts [`fire`](../apps/two-fronts/src/battle/space.ts) · Fleet [`stepTorps`](../apps/fleet-commander/src/sim/world.ts) · Disc Golf [`simulateThrow`](../apps/alien-disc-golf/src/flight.ts) · Sound Guy [`throwSpeed`](../apps/load-in/src/cables/roll.ts) | Git Recon flies every round in half-metre steps; Two Fronts rolls the hit as it fires | **Git Recon** for real flight. |
| Health and coming back | Git Recon [`shield`](../apps/git-recon/src/sim/game.ts) · Mythic [`exhausted`](../apps/mythic-masters/src/sim.ts) · Fleet [`hitShip`](../apps/fleet-commander/src/sim/world.ts) · Two Fronts [`mend`](../apps/two-fronts/src/battle/sim.ts) | Git Recon's shield waits 4 s, then fills at 35 a second; Mythic lets you win back half of a hit | **Git Recon's** shield, small and well known; **Mythic's** red health for a duel. |
| Cooldowns | Mythic [`cool`](../apps/mythic-masters/src/sim.ts) · Git Recon [`reload`](../apps/git-recon/src/sim/game.ts) · Two Fronts [`cool`](../apps/two-fronts/src/battle/sim.ts) · Fleet [`gunCd`](../apps/fleet-commander/src/sim/world.ts) | A number that counts down, everywhere | Not worth a piece: it is one line. |

## Others: enemies, crowds, friends

| Mechanic | Where | How they differ | Best, and why |
| --- | --- | --- | --- |
| Being seen and heard | Park [`canSee clearLine sightRange`](../apps/park-hide-seek/src/hunt/sim.ts) · Git Recon [`spot heard`](../apps/git-recon/src/sim/game.ts) · Two Fronts [`blocked sees`](../apps/two-fronts/src/battle/sim.ts) · Mythic [`stalk`](../apps/mythic-masters/src/world/night.ts) · Fleet [`spots`](../apps/fleet-commander/src/sim/theater.ts) | Park has day, torch, rain, bushes and lying down; Git Recon adds noise | **Park**, with Git Recon's hearing. |
| Enemy thinking | Mythic [`bot`](../apps/mythic-masters/src/bot.ts) · Git Recon [`think`](../apps/git-recon/src/sim/game.ts) · Hippo [`bot intercept`](../apps/hippo-tycoon/src/sim/bots.ts) · Park [`LEVEL`](../apps/park-hide-seek/src/hunt/bots.ts) · Two Fronts [`think`](../apps/two-fronts/src/battle/sim.ts) · Mythic [`stepHunt`](../apps/mythic-masters/src/world/titans.ts) | Hippo and Park have clear skill levels made of reaction time and aim error; Git Recon has a pack that flanks | **Hippo's** skill levels: three numbers a maker can turn. The rest is each game's own. See #8639. |
| Finding a way | Git Recon [`reachable`](../apps/git-recon/src/sim/codemap.ts) · Fleet [`wayRound`](../apps/fleet-commander/src/sim/ground.ts) · Two Fronts [`viaDoor`](../apps/two-fronts/src/battle/sim.ts) | A flood over a grid, a way round a belt, the nearest door | **None**: no game has a real path finder. |
| Waves | Two Fronts [`surge`](../apps/two-fronts/src/battle/sim.ts) · Git Recon [`raid reinforce`](../apps/git-recon/src/sim/game.ts) · Hippo [`spawnInterval`](../apps/hippo-tycoon/src/sim/spawn.ts) · Starter [`next`](../apps/starter-game/src/game.ts) · Fleet [`arrive`](../apps/fleet-commander/src/sim/world.ts) | Hippo and the starter speed up as time runs; Two Fronts tops up to a mix | **Hippo's** ramp for a small game, **Two Fronts'** mix for a battle. |
| Who is near | Skate [`gridOf`](../apps/skate-tech-park/src/level.ts) · Skate [`crowd`](../apps/skate-tech-park/src/levels/scatter.ts) · Park [`near`](../apps/park-hide-seek/src/zones/zone.ts) · Git Recon [`near`](../apps/git-recon/src/sim/game.ts) · Hippo [`FluidTS`](../apps/hippo-tycoon/src/client/render/fluid.ts) | All but Hippo's use util [`Near`](../packages/util/src/near.ts) now, in squares of 16, 16, 8 and 4 m; Hippo's is for a fluid, in three directions, and stays its own | **util** `Near`. |
| Drawing other players | Mythic [`Ghost`](../apps/mythic-masters/src/net/party.ts) · Git Recon [`INTERP`](../apps/git-recon/src/net/mirror.ts) · Hippo [`advance`](../apps/hippo-tycoon/src/client/netDriver.ts) · Skate [`turn`](../apps/skate-tech-park/src/render/ghosts.ts) · Park [`tyaw`](../apps/park-hide-seek/src/ui/world3d.ts) | Mythic draws 250 ms behind and coasts for 300 ms; Git Recon 100 ms; Skate and Park only ease toward the last place | **Mythic**: tested, copes with gaps. |
| Fair play over the wire | Mythic [`Lockstep`](../apps/mythic-masters/src/net/duel.ts) · Git Recon [`SNAP_DIST`](../apps/git-recon/src/net/mirror.ts) · Park [`move`](../apps/park-hide-seek/src/hunt/game.ts) | Mythic waits for both hands; Git Recon plays on and corrects; Park's room checks every step | **Mythic** for two players, **Git Recon** for more. |
| Rooms and parties | util [`Sockets`](../packages/util/src/room.ts) · util [`Seats`](../packages/util/src/seats.ts) · util [`lobbyPanel`](../packages/util/src/lobby.ts) · util [`QuickMatch`](../packages/util/src/matchmaker.ts) · Hippo [`join`](../apps/hippo-tycoon/src/engine/match.ts) | Shared already | **util**. Nothing to lift. |

## The world

| Mechanic | Where | How they differ | Best, and why |
| --- | --- | --- | --- |
| Same spot, same dice | Mythic [`hash`](../apps/mythic-masters/src/world/seed.ts) and six more in Mythic · Two Fronts [`noise`](../apps/two-fronts/src/battle/terrain.ts) · terrain [`hash2`](../packages/terrain/src/terrain.ts) | Mythic's are the same to the bit; Two Fronts mixes its seed in differently, so its worlds would move | **Mythic** `seed.ts`. Leave Two Fronts' numbers alone. |
| Day and night | Mythic [`hourAt`](../apps/mythic-masters/src/world/day.ts) · Sound Guy [`NIGHT_HOURS`](../apps/load-in/src/venues/desert.ts) · Park [`clearSky`](../apps/park-hide-seek/src/hunt/sim.ts) | Mythic's runs, 24 minutes a day; Park picks one of three | **Mythic**: one line, the same for everyone. |
| Weather | Mythic [`weather`](../apps/mythic-masters/src/world/nature.ts) · Park [`WEATHER stepReach`](../apps/park-hide-seek/src/hunt/sim.ts) · Sound Guy [`windFor`](../apps/load-in/src/venues/park.ts) · Skate [`lightning`](../apps/skate-tech-park/src/render/weather.ts) | Mythic's drifts and fits the land; in Park rain hides your steps and wind blurs sound | **Mythic** to make it, **Park** to make it matter. |
| Building and placing | Sound Guy [`settle`](../apps/load-in/src/stacker/plan.ts) · Sound Guy [`putDown`](../apps/load-in/src/sim.ts) · Git Recon [`stash`](../apps/git-recon/src/sim/game.ts) · Two Fronts [`deployError`](../apps/two-fronts/src/war/rules.ts) | Sound Guy drops a box on the highest thing under it | **Sound Guy** `settle`: pure, tested. |
| Carrying and shop | Sound Guy [`pickUp`](../apps/load-in/src/sim.ts) · Sound Guy [`buy`](../apps/load-in/src/tour.ts) · Fleet [`queueWing`](../apps/fleet-commander/src/sim/world.ts) · Skate [`wallet`](../apps/skate-tech-park/src/shop.ts) · Two Fronts [`muster`](../apps/two-fronts/src/war/rules.ts) | Sound Guy slows you by weight; each shop is its game's own | **Sound Guy's** carry. No game has a bag with slots. |
| Rewards | Hippo [`pick`](../apps/hippo-tycoon/src/sim/rng.ts) · Mythic [`draw`](../apps/mythic-masters/src/world/flora.ts) · Git Recon [`addWin`](../apps/git-recon/src/sim/heads.ts) · Mythic [`gainXp`](../apps/mythic-masters/src/journey.ts) | Weighted picks in three places; no pity timer anywhere | **Hippo** `pick`, with a pity timer to add. |

## The story and the rest

| Mechanic | Where | How they differ | Best, and why |
| --- | --- | --- | --- |
| Quests | Mythic [`quests`](../apps/mythic-masters/src/quests.ts) · Mythic [`next`](../apps/mythic-masters/src/next.ts) · Sound Guy [`next`](../apps/load-in/src/next.ts) · Git Recon [`opened`](../apps/git-recon/src/sim/campaign.ts) · Skate [`trackRun`](../apps/skate-tech-park/src/levels/goals.ts) · Fleet [`missionRules`](../apps/fleet-commander/src/chase/mission.ts) | Mythic and Sound Guy work the next step out from the save, so it can't get stuck; others keep a list | **Sound Guy**, over gear [`done`](../packages/gear/src/steps.ts): a list of steps, each with a `done` check. |
| Talking | Mythic [`reply`](../apps/mythic-masters/src/world/evenings.ts) · Mythic [`chatter`](../apps/mythic-masters/src/chatter.ts) · Git Recon [`say`](../apps/git-recon/src/sim/director.ts) · Two Fronts [`makeBubbles`](../apps/two-fronts/src/ui/bubbles.ts) | Mythic has answers to choose; the others speak one line | **Mythic**, kept as data. |
| Teaching | util [`tutorial`](../packages/util/src/tutorial.ts) · Mythic [`due`](../apps/mythic-masters/src/guides.ts) · Hippo [`learn`](../apps/hippo-tycoon/src/client/lessons.ts) | Shared by ten games | **util**. Nothing to lift. |
| Scores and combos | Skate [`award`](../apps/skate-tech-park/src/sim.ts) · Delayed [`gradeOf reward`](../apps/delayed-reaction/src/sim.ts) | Skate: up to 8 times, 3 s to keep it. Delayed: up to 4 times | **Delayed** `gradeOf` for anything on a beat, **Skate** for a chain. |
| Balance | Skate [`leanStep`](../apps/skate-tech-park/src/grinds.ts) | One game | **Skate**: numbers in, numbers out, tested. |
| Saves | Git Recon [`store`](../apps/git-recon/src/ui/main.ts) · Mythic [`loadJourney`](../apps/mythic-masters/src/journey.ts) · Sound Guy [`localStorage`](../apps/load-in/src/tour-view.ts) · Two Fronts [`localStorage`](../apps/two-fronts/src/main.ts) · Fleet [`localStorage`](../apps/fleet-commander/src/view/earned.ts) · Skate [`localStorage`](../apps/skate-tech-park/src/controls.ts) · Park [`store`](../apps/park-hide-seek/src/ui/main.ts) · Delayed [`localStorage`](../apps/delayed-reaction/src/main.ts) | Only Mythic and Two Fronts carry a version | **Git Recon** `store`, plus Mythic's version number. |
| Keys, pad and touch | game-controls [`createBindings`](../packages/game-controls/src/bindings.ts) · game-controls [`createPad`](../packages/game-controls/src/gamepad.ts) · util [`stickAxes`](../packages/util/src/index.ts) · Sound Guy [`stick`](../apps/load-in/src/touch.ts) · Park [`radius`](../apps/park-hide-seek/src/ui/controls.ts) · Mythic [`stick`](../apps/mythic-masters/src/controls.ts) | Keys and pads are shared. Four thumb sticks, with different dead zones | **game-controls**; one thumb stick is worth a piece, its dead zone a setting. |
| Sound | Fleet [`Mix`](../apps/fleet-commander/src/sound/mix.ts) · Park [`place`](../apps/park-hide-seek/src/ui/audio.ts) · Git Recon [`place`](../apps/git-recon/src/ui/audio.ts) · Two Fronts [`place`](../apps/two-fronts/src/battle/sfx.ts) · Sound Guy [`gainOf`](../apps/load-in/src/audio/hear.ts) | Fleet keeps the 20 sounds that matter most; Two Fronts stops at 28; Park and Git Recon have the same falloff | **Fleet** `Mix`: no browser in it. |
| Game loop | util [`Steps`](../packages/util/src/steps.ts), in Two Fronts [`Steps`](../apps/two-fronts/src/battle/view.ts), Two Fronts [`Steps`](../apps/two-fronts/src/battle/space-view.ts), Hippo [`Steps`](../apps/hippo-tycoon/src/client/driver.ts), Hippo [`Steps`](../apps/hippo-tycoon/src/client/render/geyser.ts), Mythic [`Steps`](../apps/mythic-masters/src/spar.ts), Blood [`Steps`](../apps/blood-game/src/main.ts). Own loops: Mythic [`hitStop`](../apps/mythic-masters/src/main.ts), Fleet [`acc`](../apps/fleet-commander/src/main.ts), Skate [`acc`](../apps/skate-tech-park/src/main.ts), Git Recon [`TICK`](../apps/git-recon/src/sim/game.ts), Sound Guy [`acc`](../apps/load-in/src/feel/main.ts), Hippo [`TickLoop`](../apps/hippo-tycoon/src/engine/tickLoop.ts) | Git Recon, Skate and Sound Guy cap what is owed, not the frame, so after a long stall they may play one step fewer. The first three are in files with open pull requests | **util** `Steps`. `TickLoop` is a server's clock, a different job. |

## Not in any game

A path finder, a bag with slots, a pity timer, a shuffle bag. If a maker asks for one, it is new work, not a lift.

## Found on the way

- The starter game moves by the length of each frame (Starter [`step`](../apps/starter-game/src/game.ts)), so its stars land a little differently on a slow phone. It is what a maker copies first.
- Delayed Reaction reads its best score with no guard (Delayed [`JSON.parse`](../apps/delayed-reaction/src/main.ts)).
- Park's danger music rises by a share each frame, not each second (Park [`threat`](../apps/park-hide-seek/src/ui/audio.ts)), so it swells faster on a fast screen.
- Hippo's shake fades by frame too (Hippo [`shake`](../apps/hippo-tycoon/src/client/render/index.ts)).

**Read less closely:** Fleet's films, Mythic's city life and inner world, Skate's level builders, Sound Guy's venues, Two Fronts' war table. The lists came from five readers of the code, spot-checked by hand; file and function names here are checked by script.
