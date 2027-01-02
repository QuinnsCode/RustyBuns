# How it plays

The battle and the campaign as they are today. On 2026-12-30 the owner said they are starting the battle over, so
every entry here ends with `{today}`; when the new battle is written down, these go. Ships, craft, plays, levels and
hazards come from `facts.ts`. Ask it with `bun run compendium fleet-commander "..."`.

## What Fleet Commander is
`mechanic` · also: about, genre, what kind of game, pitch, do I fly · see: README.md

A space-fleet battle seen from the bridge of a wedge destroyer. You don't fly a fighter; you command. You send wings of craft out in plays, trade broadsides, hold the lane against reinforcements and burn a base on the world below. {today}

## Modes
`mechanic` · also: game modes, menu, single player, what can I play, start here, Alkatra, Armada, Quick battle · see: README.md, src/sim/scenarios.ts

Alkatra (start here: one carrier, three calls), Quick battle (one destroyer, six wings, a base), Levels ({levels} short lessons), Campaign (the Chase to the Core, {chase.systems} systems), Armada (you on a dreadnought, three destroyers with their own captains) and the Theater (a whole star system in the fog). All are for one player. {today}

## Playing with other people
`mechanic` · also: multiplayer, co-op, online, versus, friends, two players · see: DESIGN.md

Not built. The plan is lockstep: every page runs the same seeded battle and only the orders are sent. Co-op would give each player a destroyer under one dreadnought; an empty seat is played by the computer. No account is needed to play. {today}

## Winning and losing a battle
`mechanic` · also: win condition, how do I win, lose, time limit, clock, defeat, flagship dies · see: src/sim/world.ts

You win when their base burns or every Lumidian fighting ship is broken. You lose if your flagship goes, or if the carrier you hunt jumps. A quick battle's carrier jumps after {jump.battle} seconds, the Armada's after {jump.armada}. If the whole clock runs out, they evacuate and it is a draw. {today}

## Giving orders by dragging
`mechanic` · also: mouse, controls, move, send my fighters at a ship, attack, touch, select, box select, right-click · see: src/view/drag.ts, src/main.ts

Press one of your wings or ships and drag. Onto an enemy ship is an attack, onto one of yours a guard, onto open space a move. Hold still a moment first and the drag is its route. A drag from open space is a box that picks. Words by the pointer say what letting go will order; drag back to the start and it orders nothing. {today}

## Keys
`mechanic` · also: controls, keyboard, shortcuts, which button, camera, zoom, speed up, mute · see: README.md

1 to 6 pick a wing, F the flagship, G the Anchor. Z X C R T Y U I H call plays. Enter launches. Shift+A S D is how hard, Shift+Z X C the formation, / and , climb and dive. Space, M and N are the three gifts. W A S D or the arrows move the view, Q and E turn it, the wheel zooms, L swaps the look, a full stop changes speed, Tab the next target. O boards, V rakes, B broadsides, Shift+T calls a tender, Shift+M mutes. {today}

## Playing on a phone
`mechanic` · also: mobile, touch, tablet, fingers, tap, small screen · see: README.md

Drag a wing onto a ship or open space; hold first for a route. Tap a card to pick it, tap a play and drag onto its target. The pen button lets a drag draw a route. Two fingers pan, pinch to zoom and twist to turn. The panels still cover much of the battle on a small phone (#8588), and that fix waits for the owner's new battle. {today}

## Pausing and speed
`mechanic` · also: pause, slow down, faster, real time, turn based · see: DESIGN.md

There is no pause: it is real time. You can speed it up to 2x or 4x with the full stop key. Films do hold the battle while they play, and any key skips them. {today}

## How hard a wing goes
`mechanic` · also: probe, steady, all in, stance, aggression, retreat, break off, push · see: src/sim/world.ts#PUSH

Three steps, carried by every order. Probe (Shift+A): feel them out, fall back after {push.probe} seconds or {push.probeLoss}% losses. Steady (Shift+S): press for {push.steady} seconds, break off at {push.steadyLoss}% losses. All in (Shift+D): never break off, hit harder, be hit harder and chase further. It replaced the old stances. {today}

## Formations
`mechanic` · also: tight, screen, loose, spacing, how a wing flies · see: src/sim/world.ts#Formation

Tight (Shift+Z) is fast and focused, and easy for point defence. Screen (Shift+X) is a wall. Loose (Shift+C) is hard to track. {today}

## The wing is the unit
`mechanic` · also: control one fighter, micro, group, craft lost, rebuilt · see: src/sim/world.ts#Wing

You never steer one craft. You pick wings of three to six craft and give the group an order or a play. A wing wiped out is rebuilt from spare craft in its ship's hangar 20 seconds later, while there are spares. {today}

## The radio delay
`mechanic` · also: why don't they obey at once, lag, wait, comms, order takes time · see: src/sim/world.ts#COMMS_LAG

An order to your wings spends {radio} second on the radio before they act; your ships obey at once. A saved card is a codeword and lands in {card} seconds. An ion storm round your flagship doubles the wait, and the gift Command Voice takes it away. {today}

## The three gifts
`mechanic` · also: powers, abilities, focus meter, special, Foresight, Fleet Trance, Command Voice, ultimate · see: src/sim/world.ts#FOCUS, src/names.ts#POWER_NAME

Paid from focus, which fills with time and kills. Foresight (Space, {focus.foresight} focus) shows their next move for {focus.foresightS} seconds and makes weak sides hurt more. Fleet Trance (M, {focus.trance}) makes your pilots better and theirs worse for {focus.tranceS}. Command Voice (N, {focus.voice}) lands orders at once for {focus.voiceS}. {today}

## The hunt, and when to launch
`mechanic` · also: launch wings, why they don't just leave, deck, hold fighters, open space, wave, too early, timing · see: src/sim/world.ts#EXPOSE, src/sim/ai.ts#TEMPER_LAUNCH

Their carrier is charging its jump and their fighters hold you off. Every deck keeps its wings until you launch them (Enter). A wave crossing open space is shot at all the way, so one launched from far arrives weaker, and one that turns its back pays double. So close in first, then launch. Never launching loses: she jumps. {today}

## Shields and where to hit
`mechanic` · also: weak spot, weakest side, which side to hit, arcs, split shields, flank, stern, behind, front · see: src/sim/world.ts#hitShip

Shields hold best ahead, less on the side and least astern. Two hits from far-apart sides within a few seconds split them, and both halves hold half as well for 6 seconds. That is what a pincer is for. {today}

## Broadsides
`mechanic` · also: side-on, turn the ship, big guns, gun line, cannon · see: src/sim/world.ts#bearFactor

A ship's guns bear fully side-on, partly ahead and barely astern. The broadside order (B) adds 40% while she is side-on to her target. {today}

## Torpedoes
`mechanic` · also: missiles, shoot down, bombs, point defence · see: src/sim/world.ts#TORP

Each does {torp.dmg} damage and is a real thing in flight: point defence and escorts can shoot it down. Forward shields soak most of it; from astern or on split shields it is deadly. {torp.bypass}% always gets past the shield. {today}

## Taking a big ship down
`mechanic` · also: kill a carrier, destroy, stop the jump, stop her getting away, drive, engines, cornered cat, disable · see: src/sim/world.ts#TAKEDOWN

A Lumidian carrier, cruiser or bulwark goes in stages: shields, then the jump drive at the stern, then the engines. A torpedo run from astern hits the drive with the shields still up. A dead drive stops the jump; dead engines leave her adrift. A carrier that loses her engines warns for {takedown.warn} seconds, then throws everything she has, ramming: pull back into your zones. {today}

## Boarding
`mechanic` · also: capture a ship, marines, shuttles, steal, take alive, prize · see: src/sim/world.ts#BOARD

Mark a ship dead in the water and press O. Your destroyer's {board.shuttles} shuttles fly out slowly, and enemy craft and point defence shoot at them. Docked, a {board.clock}-second clock runs; any enemy craft near breaks it. In the Chase a captured ship sails with you from the next system at {board.hull}% hull with an empty hangar. {today}

## The lane and the interdictor
`mechanic` · also: reinforcements, enemy backup, stop help arriving, Anchor, hyperspace lane, ambush · see: src/sim/world.ts#WARDEN

Enemy help comes in through a hyperspace lane. Send the Anchor interdictor to sit on it (Shift+G) and it drags them out early: each loses {warden.tear}% of its hull, has its shields down and can't shoot for {warden.stun} seconds. {today}

## Raking the base
`mechanic` · also: bombard, planet, attack the ground, burn, land · see: src/sim/world.ts#rake

V turns your guns on the base below. While you rake you aren't shooting ships, and while the orbital bastion stands only a quarter gets through. So break the bastion first, then choose the moment. {today}

## High, level and low
`mechanic` · also: height, altitude, 3D, layers, climb, dive, above, below · see: src/sim/world.ts#LAYER

Orders are on a flat table, and each wing flies in one of three layers over or under it. / climbs and , dives, about {layer.shift} seconds a layer. Craft only fight in their own layer, or one apart at half effect. A torpedo run from low halves a carrier's point defence. A high wing sees {layer.sees}% further. The lessons stay flat. {today}

## Shapes and the line
`mechanic` · also: defense formation, 2-1, 1-2, 1-1-1, bands, press, danger man, high line, deep line · see: src/sim/shape.ts

A shape puts your Zone fighters in bands from the back out: 2-1, 1-2 or 1-1-1. The line moves every band nearer (-) or further (=). High catches bombers early and leaves space behind it. A press trigger sends a wing after something for {press} seconds, then back. The danger man stays on their bombers all the time. {today}

## The Table and your own plays
`mechanic` · also: draw a play, make up my own attack, playbook, saved moves, my own moves, cards, custom play, save a play, hand, drill, practise, route · see: src/sim/playbook.ts, src/view/table.ts

Between battles you draw plays with no clock: a line round a dummy target for each arm. Name it and keep it. {hand} cards ride in your hand on {handKeys}. The flask flies a card five times and says how often it won. In battle, right-drag draws a route, and Shift adds a second arm that strikes with the first. {today}

## Earned plays
`mechanic` · also: unlock, locked plays, new plays, starting plays, progress · see: src/sim/earned.ts#EARNS

A new save has the torpedo run, screen, zone and recall. Each level you win opens the play or shape it taught, shown as a card afterwards. "Unlock every play (testing)" in the Cmd+K menu opens them all. The enemy always has every play. {today}

## The huddle
`mechanic` · also: suggestions, hints, advice, officers suggest, help me choose · see: src/sim/huddle.ts

At a turn of the battle a small sheet offers three plays the officers suggest. Press 1, 2 or 3 to send one out, Esc to wave it off; it goes by itself after 6 seconds and the battle never stops. It offers only plays you have opened. {today}

## How their captains think
`mechanic` · also: enemy AI, computer, temper, zealot, pragmatist, cagey, personality, difficulty · see: src/sim/ai.ts, src/sim/shape.ts#TEMPER_DEFENSE

Each has a temper. A zealot launches early, goes all in, strikes from high and throws ships in to save a base. A pragmatist launches at middle range, stays steady and forgets the land. A cagey one waits until you are close, probes and strikes low. They call plays from the same playbook as you, and only know what their sensors have seen. {today}

## Supply and the yards
`mechanic` · also: economy, build wings, cost, refund, cancel a build, queue, production, how do I get more fighters, earn · see: src/sim/world.ts#YARD

Pick your flagship or a carrier to build wings. A Dart costs {yard.dart} supply and {yard.dartS} seconds, a Maul {yard.maul} and {yard.maulS}, a Warden {yard.warden} and {yard.wardenS}, a Scob {yard.scob} and {yard.scobS}. Up to {yard.queue} queue; tap one to cancel it and get its supply back. A battle starts with {yard.start}. More comes from tenders, held strongpoints and salvage; there is no mining. Lessons start with none. {today}

## Calling a tender
`mechanic` · also: resupply, refill, restock torpedoes, supply line, reload, repair shields · see: src/sim/world.ts#TENDER

Shift+T calls one; it is free, one at a time, and arrives {tender.lead} seconds later. Docked beside a slow ship it pays in {tender.load} supply, refills bombers, sends landed wings straight back up and patches shields. It is slow and soft, so guard it, and kill theirs. {today}

## Mine belts
`mechanic` · also: minefield, mines, safe path, get through, sweep · see: src/sim/ground.ts#BELT

A strip of mines with one or two safe paths. A ship that crosses elsewhere loses {belt.share}% of its strength every {belt.gap} units and makes under half speed; craft fly over. Find a path by sweeping with a Scob or a sensor ship, or by watching an enemy ship use it. {today}

## Blind spots and lane exits
`mechanic` · also: hide behind a planet, moon, line of sight, hidden, where they jump from · see: src/sim/ground.ts

A planet or moon blocks sensors. A ship no enemy can see is hidden until it fires, then shows for 4 seconds. The table shades it blue where you can hide and orange where they can. Behind each line is a lane exit: their carrier can only jump from hers, so the last minute is a fight for it. {today}

## Which craft beats which
`mechanic` · also: triangle, kind of fighter, counter, strong against, weak against, rock paper scissors · see: src/sim/world.ts#CRAFT

Interceptors (Dart, Hornet) beat bombers. Escorts (Warden, Shrike) beat interceptors. Bombers (Maul, Lancer) beat ships. A big ship's point defence beats bombers that come without escorts. Scouts (Scob, Moth) beat nothing: they see. {today}

## Hangar spares
`mechanic` · also: lost wing comes back, replace losses, reserve, respawn · see: src/sim/world.ts#Ship, src/sim/scenarios.ts#FULL_FLEET

A ship's hangar holds spare craft. A wing that is wiped out is rebuilt from them 20 seconds later, for either side, until they run out. In the Chase your spares are something a refit buys back. {today}

## The battle screen
`mechanic` · also: HUD, what am I looking at, goal line, roster, list of ships, timer, top bar · see: src/view/goal.ts, src/view/roster.ts

The top bar has the time left and one plain line with the goal; the jump bar says when they leave. Your ships are listed on the left in white-blue, theirs on the right in orange, the marked one ringed in red. Drag your rows to reorder them and the number keys follow. The radio shows one line at a time. {today}

## The camera and the minimap
`mechanic` · also: look around, pan, rotate, zoom out, find my ship, lost · see: src/view/minimap.ts, src/view/scene.ts

The camera rides your flagship. Pan with the arrows, W A S D or the screen edges, turn with Q and E or the middle button, zoom with the wheel until the whole battle fits. Click the minimap to look there. F is back on the flagship, north up. In the Theater the camera is free. {today}

## Reach rings
`mechanic` · also: circles round ships, range, how far can it shoot, gun range · see: src/view/scene.ts#reachRings

Thin rings round every ship show how far its guns, its point defence and, in the fog, its sensors reach. They are faint on all, bright on the ones you pick. {today}

## The Theater's controls
`mechanic` · also: right-click, drag a box, scouts, RTS controls, send ships · see: README.md

Drag a box to pick, right-click to move or attack, right-drag a route. 3 picks your scouts. K pings. J buys thermal sensors. Click the minimap to look, right-click it to order. {today}

## The Armada
`mechanic` · also: dreadnought, command captains, several destroyers, doctrine, big fleet battle · see: src/sim/scenarios.ts#armada, src/sim/ai.ts#captain

You command from a dreadnought. Three destroyers have captains of their own: give each a target and a doctrine (press, steady or shield) and it calls plays for its own wings. They launch when you do. It is the same game one level up: wings, ships and fleets take the same orders. {today}

## Hits and explosions
`mechanic` · also: shake, flare, sparks, feedback, how do I know I am hurting it, reduce motion · see: src/view/hits.ts, src/view/blasts.ts

A hit on the shield is a pale blue flare on the side it came from; on the hull, orange sparks. A ship breaks in stages: a cold ring as the shields go, a blast at the stern for the drive, a bigger one for the engines. Your view shakes when your flagship is hit, and never under "reduce motion". {today}

## Reading an anomaly
`mechanic` · also: question mark, unknown, salvage, trap, scan · see: src/sim/anomalies.ts

Each hazard starts as a question mark. A Scob or a sensor ship reads it from far off; any ship reads it by flying in. Some are burnt out, some hide a corvette, and some hold salvage: {salvage.supply} supply for the side that stays {salvage.takes} seconds with no enemy there. {today}

## Sappers
`mechanic` · also: limpet, bomb, plants bombs, sneaky boat, sabotage, charges, skiff, clamps on · see: src/sim/sappers.ts

Once in a big battle a slow, cold skiff leaves a Liberation ship for one of yours. Interceptors or escorts near it shoot it in seconds. Left alone it clamps on, and {sapper.fuse} seconds later its charges take {sapper.share}% of that ship's hull. They never sink a ship alone. They are there so a careless screen costs something you can see. {today}

## Alkatra's three calls
`mechanic` · also: Hammer, Pull apart, Flood and slip, rock paper scissors, which play beats which, cover · see: src/sim/alkatra.ts#CALLS, DESIGN.md

Read the cover their fighters fly, then call. Hammer (everyone up the middle) beats Hold ground, where each guards its own space. Pull apart (fighters wide, bombers up the gap) beats Shadow, one guard on each of yours. Flood and slip (noise on one side, bombers low round the other) beats Hand-off, where all of them jump the crowded side. {today}

## Wings kept home at Alkatra
`mechanic` · also: defend carriers, how many stay, counter-attack, raid, protect the decks · see: src/sim/alkatra.ts

Keep none, one or two back. Their bombers come {alkatra.counter} seconds after your call, and with nobody home two raids can sink a carrier and the three wings that fly off it. Pull apart can spare one at most. Both your carriers lost is a defeat; the Open Hand jumps after {jump.alkatra} seconds. {today}

## The Theater
`mechanic` · also: fog of war, big map, strategy mode, explore, find the enemy, win the Theater · see: src/sim/theater.ts

You know the Liberation is in the system, not where. Win by holding all four strongpoints for {theater.win} seconds, burning the base on Datrino, or breaking every ship. Send scouts first: the board is dark until sensors have been there. A ship that fires gives itself away. What you lose sight of stays as a last-known ring. {today}

## Strongpoints
`mechanic` · also: capture points, hold, territory, income · see: src/sim/theater.ts#HOLD

In the Theater, a ship of yours inside with none of theirs takes one in {theater.take} seconds. Held, it pays {theater.pay} supply a second. {theater.sensors} supply buys thermal sensors, which see into the star's heat. {today}

## Pinging
`mechanic` · also: sonar, scan, reveal, active sensors, K · see: src/sim/theater.ts#PING

K makes the sensor ship light up everything near it, hidden or not, mines too, for {theater.pingLasts} seconds. The Liberation hears it from anywhere and knows where it is for {theater.pingLoud}. Every {theater.pingEvery} seconds. {today}

## Gravity wells and the slingshot
`mechanic` · also: planet, orbit, faster, curve round, shortcut, speed boost · see: src/sim/world.ts#WELL

Round a star, a planet or a rift a ship falls along the well. Low round the rim is the fastest way, up to 2.4 times its speed, so the long way round beats the straight line through. Climbing out is slow. {today}

## The big map
`mechanic` · also: scale, distance, how far, why so big, lines · see: src/sim/world.ts#BIG

Battles are {big.spread} times wider than they first were, and craft fly {big.craft} times faster, so a strike is a trip of about a minute that you commit to. Wings that meet stand off and fight in lines, not a tangle. The Theater keeps the small scale. {today}

## The chase, phase by phase
`mechanic` · also: campaign, how the campaign works, picket, line, anchorage, stages · see: src/chase/phases.ts, src/chase/campaign.ts

Each system is one battle in three phases: the picket (their scouts: let them go and the last phase is warned), the line (a station, a bulwark, mines) and the anchorage (the carrier, charging her jump for {chase.spool} seconds). Finish one inside its window for a reward. All the while they patch up every {chase.patch} seconds and send a wave at {chase.first} seconds, then every {chase.every}. {today}

## Caught, crippled or escaped
`mechanic` · also: carrier got away, what if they jump, result, skip a system · see: src/chase/campaign.ts#finishPhase

Break the carrier or leave her adrift and she is caught: one system drops out of the chase. Let her jump hurt and she is crippled: the damage goes with her. Let her jump whole and she has escaped, and the next system is stronger. {today}

## Waiting between systems
`mechanic` · also: refit, repair, rest, rally, how long to wait, when to jump, upgrade, reach · see: src/chase/campaign.ts

Wait up to {chase.wait} watches. Your repairs come fast, then slow, and less the deeper you are; their rally grows and never stops. Jump before the mark on the screen. A refit can also buy a ship a reach tier: {reach.step}% more gun range, up to {reach.top} times, for a watch each. {today}

## The bonus mission
`mechanic` · also: side mission, convoy, rescue, Steadfast, optional · see: src/chase/mission.ts

Once, after your second system, for one watch of theirs. Raid the convoy: each of three haulers you kill takes half a watch off their next rally. Or rescue the Steadfast, a destroyer of yours adrift with four corvettes closing: save her and she sails with you. You may skip it. {today}

## The Director's order at the Core
`mechanic` · also: obey, cover, refuse, final choice, ending, blamed, in command, close pass · see: src/chase/core.ts

In the last battle the Director orders a close pass by the star. Obey: fly it beside them. Cover it: hold the star side for {chase.held} seconds. Refuse: they fly it alone. Whatever you answer, the Director dies. Then your record decides: one slip anywhere in the chase and you are blamed; none and you are left in command. {today}

## Saving
`mechanic` · also: save game, progress lost, continue, resume, leave the page · see: README.md

A chase isn't saved: leaving the page ends it. Levels you have won, your cards and your settings are kept in this browser. {today}

## Set pieces in a battle
`mechanic` · also: film in the middle of a battle, mid-battle movie, timer, does the shooting stop, turn off cutscenes, skip, camera takes over · see: src/cinema/moments.ts

When something big happens (a big ship lost, a mine, sappers, a torpedo run that goes home) the game films it for 6 to 8 seconds with your own ships, never on a timer. The battle waits, as it does under a story scene. Any key cuts it and still does its own work. "Battle set pieces: on or off" and "Story scenes: on or off" are in the Cmd+K menu. {today}

## Same battle every time
`mechanic` · also: seed, random, replay, deterministic, dmath · see: src/sim/world.ts

A battle is worked out from one seed, ten steps a second, so the same seed and orders give the same battle on every machine. Its sums use `@rustybuns/util/dmath`, never `Math`, whose last digit differs between a Mac and Linux. {today}

## Where the code is
`mechanic` · also: files, source, developer, start here, which file · see: README.md, src/sim/world.ts

`src/sim/` is the battle with no page in it: `world.ts` the rules and numbers, `plays.ts` the plays, `ai.ts` the captains, `levels.ts` the lessons. `src/chase/` is the campaign, `src/view/` what you see, `src/story/` and `scenes/` the films, `src/cinema/` the war stage, `src/sound/` the sound. Every name a player reads is in `src/names.ts`.

## Playing it by script
`mechanic` · also: test handle, harness, probe, automate, window.fleetCommander, bot, agent · see: src/main.ts, README.md

`window.fleetCommander` starts and plays any mode: `quick(seed)`, `armada(seed)`, `theater(seed)`, `play(id)`, `run(seconds)`, and `state()` says everything about the battle. From the repo: `bun run probe fleet-commander "/?battle=quick"`.

## Testing the balance
`mechanic` · also: fair, too hard, win rate, tune, simulate, developer · see: scripts/balance.ts, scripts/calls.ts

`bun apps/fleet-commander/scripts/balance.ts` plays each campaign system over 20 seeds: a good plan should catch the carrier 70% of the time or more, a slow start 30% or less, and sharp play from a slow start 50% or more. Add `--battles` for quick battles. `scripts/calls.ts` plays every Alkatra call into every cover. {today}
