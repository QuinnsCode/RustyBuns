| `orders-open` | a battle (not a lesson) that no other scene opened on: battle stations, and the first order on a screen |
| `orders-line` | the Chase's line phase opens |
| `orders-shields` | a Lumidian capital ship's shields first fall |
| `orders-hurt` | your flagship at half hull |
| `orders-wing-lost` | your first wing wiped out |
| `aftermath-won`, `aftermath-costly`, `aftermath-lost` | before that debrief: won clean, won with a ship of yours lost, or your flagship gone |
| `last-stand` | your destroyer is the last of your big ships, against two or more |
| `their-last` | one crippled ship of theirs is left and no more are coming |
| `debrief-won`, `debrief-lost` | a battle (not a lesson) won or lost, over the debrief |

**The bridge at its orders:** the `orders-*` and `debrief-*` scenes are the Commander on the bridge: an officer reads
their screen, asks the obvious thing, and the Commander answers with the cold one; the order goes out as a card of kind
`order` (an officer's console, `src/story/story.css`). The officers stand in pits down the bridge's sides
(`pit.*` in `src/story/anchors.ts`). Lessons play none of them.
# Fleet Commander: Chase to the Core

> **What it proves:** a real-time fleet battle in three.js from one seeded sim with no DOM in it, where the player
> and the AI captains call plays from the same playbook, so the same game runs one level up (a dreadnought commanding
> destroyers). The Theater plays it as a top-down RTS over a whole star system in the fog, with gravity wells that
> speed up what falls along them and rifts that hide hulls from sensors. The design, its parts and the open taste calls
> are in [DESIGN.md](DESIGN.md).

## Play it

**What it is:** a space-fleet battle seen from the bridge of a wedge destroyer. You don't fly; you command. Send wings
of fighters out in plays (a torpedo run, a pincer, a feint), trade broadsides with Lumidian ships, hold the hyperspace lane
against their reinforcements, and burn their base on the world below. Or play the *Theater*: a whole star system in the
fog of war, where you hunt a Lumidian fleet hiding in rifts and in the star's heat, slingshot round gravity wells, and
hold strongpoints for supply.

Start with *Alkatra*: read the cover their fighters fly, pick a carrier, choose one of three plays (or press 1 2 3) and how many wings stay home (4),
and break the Open Hand before she jumps.

**Play:** [fleet-commander.notryanquinn.workers.dev](https://fleet-commander.notryanquinn.workers.dev), or run it yourself: `bun install --frozen-lockfile` at the repo root, then
`cd apps/fleet-commander && bun run dev`.

**How to play the Theater:** press *Theater*. The board is dark: the Liberation is in the system, but you can't see where.
Press **3** to pick your scouts and right-click into the black to send them (they see into rifts; only the sensor
ship, or thermal sensors, sees into the star's heat). Drag a box round your ships and right-click to move or attack, or
right-drag a route that curves round a planet or the star: a hull going round a gravity well low down moves faster, so the
long way round a planet's rim is the quick way. **K** pings with the sensor ship: everything near shows for a few seconds,
mines too, but the Liberation hears it. Park hulls on a strongpoint to take it; each one you hold pays supply, which builds
wings on your flagship's yard and buys thermal sensors (the button at the right of the bar). Hold all four for a minute, burn the base on Datrino,
or break every Lumidian hull to win. Watch for mines round what the Liberation holds, and for ambushers that wait in the
dark and give themselves away when they fire.

**The yards:** your flagship and carriers (and the Liberation's carriers and stations) build wings from supply: a
Dart 4 supply and 25 s, a Maul 6 and 35 s, a Warden 5 and 30 s, a Scob (the scout; short for scout observation) 3 and 20 s (the Theater, the quick battle and the Armada). Pick the ship and its
card grows a row: the queue (up to 5) as craft in progress rings, tap one to take it off with its supply back, and a
button per wing. A finished wing waits on deck until you launch it. A quick battle, the Armada and every Chase battle
start each side with 12 supply; the lessons start with none. Supply only comes in: held strongpoints, and
tenders. Code adds it through one door, `addSupply(w, side, n)` in `src/sim/world.ts`; a yard spends it with
`queueWing` and gives it back with `cancelWing`. The Liberation's yards only replace what it loses (never more wings than it started with), and a carrier spooling its jump drive builds nothing. Hangar spares (`reserve`) still rebuild a wiped wing on top of that.

**Tenders (the supply line):** **Shift+T** (or the parcel button, in any battle with supply) calls a Provender tender;
it comes out of the lane 30 s later (astern of the flagship, or at the lane in the Theater). Calling is free, one on the
way at a time. It has no guns, a thick point-defence screen and a soft hull, and makes for the flagship (else the
nearest yard). Docked beside a slow hull (within 300 m, times the map's spread) it pays its 10 supply into the yards at
1 a second, fills the racks of that hull's bombers within reach, sends wings that land there straight back up, and
patches the hull's shields. The Liberation calls its own when it runs short of supply with a yard left; the comms call it
out of the lane, and one killed before it docks is called out too. Its own tenders never keep a battle going: the win
counts only their fighting hulls. Code: `TENDER`, `callTender`, `stepTenders` in `src/sim/world.ts`, `rimTenders` in
`src/sim/ai.ts`; the hull is a placeholder on the sensor ship's build (`PROVENDER` in `src/view/sheets.ts`).

**Chase to the Core (the campaign):** the Liberation is running down a chain of five systems to its Core. Each system is one
battle in three phases: the **picket** (their scouts; leave them alive and the last phase knows you're coming), **the
line** (a station, a bulwark, mines) and the **anchorage** (their carrier, spooling its jump; hurt, it runs for a
redoubt to buy time). Finish a phase inside its window for a reward. Two clocks run through all three: *patch* (their
shields come back, then hull and engines, the drive last) and *reinforce* (a wave up the lane). Press **Engage** for the
next phase. Break the carrier or leave it dead in the water and you've **caught** them, which cuts a system out of the
chase; let it jump hurt (**crippled**) and the damage goes with it; let it jump whole (**escaped**) and the next system
is stronger. Between systems you choose how long to wait: your refit rises fast then slows, less the deeper you are,
and their rally rises without limit. Jump in before the mark. A chase isn't saved: leaving the page ends it.

**The bonus mission:** once, on the screen after your second system, two cards offer a side battle before the jump
(keys 1 2, or 0 / Jump to skip it). Either one costs a watch: the Liberation rallies half a point while you're at it.
**Raid their convoy** (three laden supply haulers and an escort run for the lane out; each one you kill takes half a
watch off their rally on the next wait) or **rescue the Steadfast** (a destroyer of yours, adrift with her guns and
engines out, and four Lumidian corvettes closing; break them and she sails with you from the next system on, at the hull
she has left). About two minutes each, seeded. `src/chase/mission.ts`; test: `test/mission.test.ts`.

**Reach:** every hull wears its reach on the table as thin rings in its side's fire colour: its guns (`gunRange`), its
point defence and, in the fog, its sensors; faint on every hull, bright on the ones you pick, and a picked wing shows
its guns' reach (`reachRings` in `src/view/scene.ts`). Between systems the refit screen has a sight per hull (the
Relentless, the Anchor and every prize) with three pips: each press buys a reach tier, 12% more gun range from the next
battle on (`REACH`, `Ship.reach`, `buyReach` in `src/chase/campaign.ts`), and costs a watch on their clock (they rally
and patch the carrier, as if you had waited one more). Test: `test/reach.test.ts`.

**The Core** is the last system, and its own three phases: **the line** (thrown up in a hurry, with no picket to warn
it), **the Vox** (the Vox of Lumaria's flagship in an anchorage: not caught, the chase is lost) and **the Director**. Mid
battle the Director drops in by the star in the *Sovereign* dreadnought and orders a close pass, for the show. The
battle holds until you answer (keys 1 2 3): **Obey** (your flagship flies the pass on the Sovereign's beam, through the
star's heat shear), **Cover it** (keep a ship or a wing in the star-side zone, the blue ring, for 20 s of the pass) or
**Refuse** (the Director flies it alone). The shear strips shields and then burns plating, either side; a strike comes
out of the glare behind the star, and a minute into the pass the Liberation gets its shot. Whatever you answer, the
Director dies. The ending card is your record: every slip on the way (scouts away, a line forced, a carrier that jumped
whole, a dropped cover, leaving the pass) is on it, and one slip is enough to be **blamed**; none and you are left
**in command**. `src/chase/core.ts`; test: `test/core.test.ts`.

**The same battle on every machine** (#6909): the sim's trig (`sin`, `cos`, `atan2`, `exp`, `log`, `pow`, `hypot`) goes
through `@rustybuns/util/dmath`, never `Math`. `Math.cos` differed by its last bit between macOS and CI's Linux (the
quick battle on seed 8 parted at its second tick and ended 43 s apart), so a balance tuned on a Mac failed on CI. A
test brain that feeds the sim a route or a position uses `dmath` too.

**Chase balance:** planning pays, and sharp micro can still save a bad start. `bun apps/fleet-commander/scripts/balance.ts`
plays each system over 20 seeds and prints how often the carrier is caught there: a good plan with the plain
commander (target 70% or more), the same commander slow on the picket (30% or less: scouts away, the jump bar 80 s
early; at the Core, which has no picket, a line that had time to set), and the slow start with the sharp-micro brain (`sharpMicro` in `src/sim/ai.ts`: stern drive kills once the
flagship covers the run, zones on a flood, fighters home to patch up; 50% or more). Retune the Chase constants
(`SPOOL`, `BULWARK_RALLY`, the carrier's `TUNE` and where you `DROP` in, in `phases.ts`) against it; `test/chase.test.ts` pins both ends of a slow start on fixed seeds.
On the big map (#6889) the chased carrier's drive is 3× a line carrier's, so a drive kill takes a run of strikes and
sharp stern strikes win by a margin, not a few seconds: from a slow start the plain commander catches her 0-13% of the
time and sharp micro 88-100% (8 seeds), and those hold with the spool 10 s either way. At the Vox's anchorage you
drop in closer, or the Core's patch clock lands on whoever broke its line fastest.
The Chase hunts (#6901) with the spool, the bulwark rally and the drops as they were: on 20 seeds the good plan
catches her 90-100%, the slow start 0-15%, and sharp micro from the slow start 70-100%. Moving the spool moves the
slow start and sharp micro together, and `BULWARK_RALLY` at 2 sinks the good plan at Datrino, so they stay. In the
hunt the sharp brain sends its fighters up to meet a wave, as the by-the-book commander does. Cagey captains in the Chase
still don't probe (#6892): on a probe their hunters give up on your strikes after 20 s, so a slow start catches her 20-75%
of the time, as often as sharp micro, and no spool, drop, shield or drive setting parts the two. Heavier open-space
fire in the Chase alone (5/3) did, on 40 seeds, but not on the test's seeds 1-8 at Corvanth and the Core.
`--mission` plays the bonus mission instead: skipped, won (the plain commander) and lost (nobody at the helm), then the
next system and the rest of the chase. On 12 seeds a won convoy cuts their rally at the next system from 0.8 to 0, and
a lost one costs half a point of rally; on the big map the plain commander catches her and wins the chase every time
either way, so the mission's catch and win columns read 100% throughout.

**High, level and low:** the table stays flat for orders, and every wing flies in one of three layers over or under
it. Capital ships sit at level, and every wing starts there. Pick wings and press **/** to climb or **,** to dive (about
2 s a layer); a wing out of level wears a chevron on its card. Each rule is one line (`LAYER` in `src/sim/world.ts`):
craft only dogfight in their own layer, or one apart at half effect; a zone or a band covers its own layer and half of
the ones next to it, so a high-and-low split is a hole to plug; a torpedo run from low, under a carrier's belly, slips
past half its point defence; a high wing's sensors reach a quarter further. A shadow (man) follows its mark's layer
and an escort its charge's. On a wide screen wings fly above or below the table with a faint drop line to their
shadow, and the zone glows sit in three thin layers; on a phone (under 600 px) everything stays on the table and a
wing out of level gets a chevron badge, up over it or down under it. At the Table, **/** and **,** pick the layer of
the next line you draw (dotted high, dashed low). The Liberation flies its tempers' layers (`TEMPER_LAYERS` in
`src/sim/ai.ts`: a zealot strikes high, a cagey captain sends its Lancers low and holds a band low), and your plain
commanders pick the layer their screen covers least (`strikeLayer`; the sharp one breaks a tie low). The lessons
are flat: their Lumidian keeps every wing level (`w.layers` off), so the levels play as before. Test:
`test/layers.test.ts`.

**Taking a capital ship down:** a Lumidian carrier, cruiser or bulwark has three stages under its guns. Strip the
shields, then the jump drive, then the engines. The drive sits at the stern, so a torpedo run from astern (**C**, hammer
and anvil) hits it with the shields still up. When there's a jump bar at the top, the ship leaves when it fills, damage
and all; a dead drive stops it. With its engines gone a ship is dead in the water: break it. A carrier that loses its
engines goes cornered cat: you get a few seconds' warning, then it launches everything and its first flight rams your
ships, so fall back into your zones. Every battle opens with each side's craft as symbols with counts (not in the fog).

**Boarding:** a ship dead in the water can be taken alive. Mark it and press **O**: your destroyer's two shuttles fly
out slowly, and Lumidian fighters near them turn to shoot them down, as does point defence. Once they dock, a capture
clock runs under the jump bar. Any Lumidian fighter near her breaks it, and so does any flight of her own still in the air,
so a carrier boarded while her last launch is up is a trap. Left adrift with no marines on the way, the chase's quarry
scuttles herself after a while. In the chase a captured carrier or cruiser sails with you from the next system, at
30% hull with an empty hangar, and the debrief counts it under *Boarded*. A ship you break is just gone.

**How to play a quick battle:** press *Quick battle*. Your six wings start selected and the Liberation carrier is marked. **Drag a wing onto a ship** to attack it, to open
space to move it; press **X** and drag onto the carrier for a
pincer on it, **Shift+G** to send your Anchor interdictor to the lane, **B** to broadside the marked ship. When the orbital
bastion falls, **V** rakes the base. Or draw a play: right-drag a route from your wings round to a ship, and Shift+right-drag a
second arm; the arms wait for each other and strike together. Orders to wings take 1 s on the radio, drawn at once as a dim line and a ring where they go (Command Voice, **N**,
makes them instant), and there is no pause. *Campaign* is **Chase to the Core** (below); *Armada* puts you on a
dreadnought whose three destroyers run their own wings. New to it? *Levels* is seventeen short battles, each
teaching one idea; hover a level in the list to read what it teaches. The first six start with three craft a side
(your Darts, Mauls and Wardens against their Hornets, Lancers and Shrikes) and add one thing at a time: **Z** a torpedo
run with Mauls alone, **T** Wardens to clear their Hornets, Darts to hunt their Lancers, your first drawn two-arm play,
then the two defenses, **U** zone and **I** man. Then the takedown: **C** hammer and anvil puts the Mauls astern
to kill a cruiser's drive before it jumps (Drive First), and a carrier whose engines you kill throws its whole deck at
you, so zone the Darts when Tactical warns (Cornered Cat). Then the shape: catch a Lancer flood high with a shape and the bomber press, and drop the line deep when they get through (The Press). Then the hunt: your deck holds until you send it, and open space thins a wave on the way, so close with the destroyer before you launch (Hold the Deck); every lesson after it holds the deck too.

**The battle screen:** the top bar says the time left; under it one plain line says the goal ("Strip the Hearthfire's shields before they jump", then the drive, then the engines, then the kill; `src/view/goal.ts`) and the jump bar says "They jump in 4:21". Ours are listed on the left in white-blue, theirs on the right in orange, with the marked ship ringed in red and their base last. Every control has a short word under its symbol. Test: `test/goal.test.ts`.
It stays calm (#6865): what moves is the goal line, the jump bar, our wings and their capital ships. While the jump bar runs, the battle clock hides until its last minute; the focus meter is gone (each power button lights when there's enough); our ships' bars show on hover, when picked, or under half hull; their list holds only capital ships and the marked one (the rest a count); the radio says one line for 6 s. Drag a row of ours to reorder it for the battle and the number keys follow; click or tap a row to pick that wing (Shift, or more taps, adds). `src/view/roster.ts`; test: `test/roster.test.ts`.

**Drag orders (mouse and finger alike, #6822):** press one of your wings (or ships) and drag. Onto a Lumidian ship
is an attack, onto one of yours a guard, onto open space a move; hold it still a moment first (its ring turns gold)
and the drag is its route. Drag across your wings' paths from open space and they form a battle line there; from open
space anywhere else it's a box that picks. While you drag, a line, a ring and words by the pointer say what letting
go will order; drag back to where you began and it orders nothing. A play or card that needs a target (Z, C, a hand
card) waits after you press it: drag onto a ship, or tap one (press it again to use the marked ship; Esc drops it).
Two fingers move and twist the
view, Q and E turn it, the middle button turns it (sideways) or moves it (up or down), a pinch or the wheel zooms. The code is the pointer handlers in `src/main.ts` and `src/view/drag.ts`;
test: `test/drag.test.ts`.

**The wing is the unit (#6866):** you never steer one fighter. Pick wings (click, Shift-click, a box, the roster rows, the
number keys; picked wings wear a ring on the table and a lit row in the roster), pick a play (its button or key), then
its target: a Lumidian ship, one of their wings, or a place (drag the picked wings there, or tap it). The whole group
runs that play on it. A plain drag is the quick form: it moves or attacks with every picked wing. **How hard** is one
control of three steps, **Shift+A** probe (feel them out, fall back after 20 s in contact or a quarter of the craft lost),
**Shift+S** steady (press a minute, break off at half lost) and **Shift+D** all in (never break off); it also sets how far a wing
reaches for a fight and how hard it hits and is hit. Every order you give carries it, and pressing it re-sets the
picked wings. It replaced the old stances; plain W A S D move the view (#6890). The Lumidian captains use the same steps by temper (`TEMPER_PUSH` in
`src/sim/ai.ts`: a zealot all in, a pragmatist steady; a cagey captain probes in the quick battle, and keeps each play's own in the Chase, where it
never breaks off (the owner's call, #6892). The steps are `PUSH` in `src/sim/world.ts`; tests: `test/push.test.ts`, `test/group-play.test.ts`,
`test/cagey.test.ts`.

**Controls:** Theater, desktop: drag a box to pick, right-click to move or attack, right-drag a route, **K** ping,
the minimap (click to look, right-click to order) and the screen edges, arrows or W A S D move the view, Q and E turn it, wheel to zoom. Every battle, desktop: **1-6** pick a wing (Shift adds), **F** the flagship, **G** the Anchor interdictor; click a Lumidian ship to
mark it, right-click to order the selection there, right-drag to draw it a route (Shift adds an arm; **P** is the pen
for a plain drag). **Z X C R T Y** call plays (torpedo run, pincer, hammer and anvil,
screen, hunt, feint), **U** zone defense (each fighter wing covers a field of space, the faint glow on the table, and picks up what flies into it: fast where the field is thick, slow or never at its edges and seams), **I** man
defense (each shadows one enemy wing, and holds where it is if it loses sight of it), **-** and **=** drop or push up the line your zones hold, **H** recalls. **Shift+A S D** how hard (probe, steady, all in), **Shift+Z X C** formation (tight, screen,
loose). **Space** Foresight, **M** Fleet Trance, **N** Command Voice. The camera rides your flagship: **W A S D** or the arrows (the way they point on screen), screen edges or minimap to
look further out, **Q** and **E** turn it, **F** back on it (north up), wheel to zoom, **L** holo table or cinema, **.** speed, **Tab** next target. · Phone: drag a wing onto a ship or open space (hold first for a route); tap a card to pick it, tap a play and drag onto its target; with a
wing picked, tap open space to send it there; the pen button, then a drag, draws a route (a second route onto the same ship within 10 s is another arm). Two fingers pan, pinch to zoom and twist to turn.

**The big map** (#6823): battles, levels and the Armada start 8× further apart than they did (`BIG` in
`src/sim/world.ts`). Capital ships move and shoot at that scale, so a ship duel keeps its timing; craft fly 3× faster,
so a strike is a long trip you commit to (about a minute across a battle; a level's clocks wait out the extra crossing,
`waitForCrossing` in `src/sim/levels.ts`). The theater, Slingshot and Into the Rift keep the small map; the Chase is on
the big one (`CHASE_MAP`, with its own balance pass, #6889). On the big map **wings fight in lines**: two wings that
meet stand off `LINE.stand` apart, every craft holding its slot (screen a line abreast, tight a wedge, loose a ragged
line) and firing on the nearest of the wing it faces, weaker at the edge of its reach. A wing sent at bombers or scouts
closes to point blank; one near the ship it was sent at breaks into a strafing run. Test: `test/lines.test.ts`.

**The hunt (#6824):** every quick battle and the Armada is a hunt. Their carrier spools its jump and keeps out of
your guns' reach, and its fighters hold you off. Both decks hold their wings until they are launched. Press
**Launch** (↵) to send up the picked wings (all of them with none picked); they go to your line. A play or a drag
sent to a wing on deck launches it too. A wave crossing open space is under the other side's long fire all the way
(`EXPOSE` in `src/sim/world.ts`), so a wave launched from far arrives weaker than the same wave launched near. Close
in first, then launch. The Lumidian captains time their own launch by temper (`TEMPER_LAUNCH` in `src/sim/ai.ts`):
a zealot launches far and early, a pragmatist at middle range, a cagey captain when you are close (1600 in the quick battle, where it probes and falls back). Any captain
scrambles once your wings come near. The goal line opens with the beat: *Decks holding*, *Their wave*, *Hold the
line*, *Our counter*. Hold the deck all battle and the carrier jumps: in the hunt that is a loss. Its jump spools
280 s (`JUMP` in `src/sim/scenarios.ts`). By the book (`autoCommander`, launch `timed`) the strike goes once the
flagship is within `STRIKE` (2000) or their wave reaches our line, the counter, when their carrier is bare, and
from then on whenever the bombers are free. A wave that breaks off pays for it: under fire with its back turned on
the way home (`EXPOSE.back`), then 45 s on deck (`REGROUP`). `bun apps/fleet-commander/scripts/balance.ts --battles
--seeds 40` counts it: on 80 seeds by the book wins 68 of 80 against a zealot, 71 against a pragmatist and 77
against a cagey captain; all at once 15, 55 and 3; never 0. In the Armada your captains launch when you do: until the Sovereign's deck goes
up only a scramble sends theirs, and then only their fighters. A captain of yours hunting the spooling carrier stands
off just outside her guns and sends its wings, because guns don't take a quarry, strikes do. "All at once" launches
the captains' decks too. On 80 seeds the Armada is won 55 by the book, 39 all at once, 0 never. The Chase hunts
too (#6901); the lessons before Hold the Deck and the Theater don't. Test: `test/hunt.test.ts`.

**The view** (#6823): the battles are a big map, so the camera goes from one hull up close out to the whole battle on one
screen (the furthest zoom fits the planet and both fleets, from `mapBounds` in `src/view/minimap.ts`; the theater and
small worlds keep their old reach). Far off, a hull is a chevron and a craft a dot, ours white-blue and theirs orange:
one draw a side, the models not drawn at all (`SWITCH` in `src/view/scene.ts`). **Turn the view**: the middle button
dragged sideways, or a two-finger twist. **Pan**: the arrow keys, the screen edges, the middle button dragged up or
down; along the screen as it is turned. **The minimap** is in every battle: click or drag on it to look there; the
box on it is what the camera sees, its tick the way that is up on screen. **F** is back on the flagship, turned
north again. Test: `test/view.test.ts`.

**The hulls are Blender models:** every hull of both sides is built in Blender from its drawing sheet
(`blender/hulls.py`, the sheets in `src/view/sheets.ts`) and served as `public/ships/<kind>.glb`. Each holds `near`
(every piece) and `far` (the silhouette, under half the triangles). The battle and `ships.html` build the sheet-built
pieces first and swap the GLB in when it loads (`wearHull` in `src/view/hull-glb.ts`). A hull with no GLB keeps its
pieces. The navy builds clean wedges: pale blue-grey armour, chamfered edges, a deep-blue edge band, a chevron on the
bow, ruled panel lines and white-blue drives. The Liberation welds what it has: black-iron girders, rust and grey plate
bay by bay (some bays open), ochre tanks, hazard stripes on the ram, red daubs and orange drives. A material named
`glow-…` is lit and stays lit in the holo look. Rebuild with `bun scripts/hulls.ts [kind...]`. It queues itself on the
builder Mac and writes stills and a triangle report to `blender/out/hulls/`. `ships.html?ship=cruiser&hull=sheet`
shows the old pieces to compare. Test: `test/hull-glb.test.ts`.

**A ship breaks into her own hull** (`src/view/wreck.ts`): when the last blast goes, her model is swapped for three to five
scorched pieces cut from it, which drift apart for 90 seconds among scraps in her side's colours. At most ten wrecks are up
at once. Test: `test/wreck.test.ts`.

**Six plain hulls share one texture sheet** (Anchor, Argus, Provender, Tidewall, Orbital bastion, Sower): 16 squares, each a
surface that repeats (`src/view/ship-sheet.ts`), 2048 px, or 1024 px on a phone. `scripts/hull-cells.ts` says which part
wears which square and never moves a point; `scripts/hulls.ts` runs it after Blender. `&paint=flat` on `ships.html` shows a
hull without the sheet. Films take the hulls apart into flat paints again (`hullOf`) and shade those.

*To paint the ships by hand:* paint over [`art/ship-sheet/template.png`](art/ship-sheet/template.png), save it beside it as
`painting.png`, and run `bun scripts/ship-sheet.ts`. Leave a square alone and it keeps the paint it has.

**Explosions:** read off the sim's own events (`boom`, `torphit`, `bigboom` in `w.fx`), so the sim stays seeded and
DOM-free; the scatter is the view's own, seeded by the event's number, so a replay blows up the same way. A fighter
pops (a flash, sparks, two splinters, as big beside it as the craft are drawn at that zoom); a torpedo hit throws a
shockwave ring; a hull breaks up in blasts walking along it, then a fireball, tumbling debris and a glow that cools.
A destroyer, cruiser, carrier, station, bulwark or dreadnought (`CAPITAL`) goes as a set piece: a core flash, a wide
shockwave, light thrown on the hulls round it, and a short camera shake (as strong as the blast is near the middle of
the view; none at all under *reduce motion*). Its model stays up, listing, until its last blast. Every glow and ring
keeps a few pixels across while fresh, so a pop still reads at RTS zoom. Every piece is in a fixed pool of typed
arrays drawn as one instanced mesh a kind (`src/view/blasts.ts`): no garbage a frame and the same draw calls in a
big battle; the harness's `state().view` has `blasts` (what fired, what is live) and `drawMs` (the view's last 240
draws). Test: `test/blasts-journey.test.ts`.

**Hits you can feel:** a hit on the shield is a pale blue flare on the shell, on the side it came from; a hit on the
hull is orange sparks and fire off the plating, for either side's ships. `hitOn` (`src/view/hits.ts`) says which it is
for the picture and for the sound, so they never disagree. A ship breaks in stages: its shields go in a cold ring, its
drive blows at the stern and burns, and its engines go in a bigger blast, its lights out and fire along the hull. Ships
with no drive and engine in the sim (ours, corvettes, stations) show the last two under 60% and 30% hull and keep their
lights. The big pieces of a dead ship drift where it fell for about 90 s, in a pool of their own (`CAP.wrecks`) that
small splinters can't push them out of. Your flagship's view shakes when she is hit, harder for the hull; not behind the
menu, and not at all under *reduce motion*. Test: `test/hits-journey.test.ts`.

**The Table:** from the menu, and after every battle. Right-drag a line round the dummy target (pick Maul, Warden or
Dart first, or tap the line's badge to change it; Shift adds an arm), name it and keep it. Four cards ride in your hand
on **7 8 9 0**: mark a Lumidian ship, hover a card to see its lines round it, press the key, and the wings hear the
codeword in half a second (a line sketched live takes 1 s). The flask flies the card five times against a screened
carrier and says how many it won, how fast, and what was left of your hull. The debrief lists what you sketched in that
battle; one tap keeps it. On a phone: the pen button, then drag (each line is another arm); in battle, tap a card to see
it and tap again to call it. Cards are kept in this browser.

**Your defense, at the Table:** a shape (**F**: none, or `2-1`, `1-2`, `1-1-1`, your fighter wings in bands from
the back out), a line (**-** deep, **=** high), press triggers (**4** bombers in a band, **5** a wing caught alone, **6** a
launch off their carrier: a wing chases it a few seconds, then goes back) and **D** the danger man, one wing on their
bombers all the time. Zone (**U**) puts it out; a card you keep carries it, and calling the card sets it.

**The huddle** (#7707): at each turn of a battle (a Chase phase opening, the hunt's first wave off their deck, their
first capital ship's shields down) a small sheet over the deck shows three plays the officers suggest from the read:
their temper, what is flying, the ship you go for. Each is its play card and one line. Click one or press **1 2 3**
and it goes out at once on the picked wings (`firePlay`); **Esc** waves it off, and it burns down by itself after 6 s.
The battle never stops under it, and the lessons have none. The read is one pure function, `suggest(world, side)` in
`src/sim/huddle.ts`, which a captain AI can ask too; it offers only plays you have opened.
`fleetCommander.huddle(why)` opens it for a probe. Tests: `test/huddle.test.ts`, `test/huddle-journey.test.ts`.

**Earned plays:** a new save has torpedo run, screen, zone and recall, and the plain ring. Each level won opens what it
taught: Hold the Zone the `2-1` shape, Shadow man and hunt, Drive First hammer and anvil, Cornered Cat `1-2`, The Press
`1-1-1` and the press triggers, Split Shields the pincer, Into the Rift the feint (`EARNS` in `src/sim/earned.ts`). A level
lends what its lesson calls while you fight it. The debrief shows what you opened as a card; the Table shows the rest dim,
with a lock and the level that opens each. Only your keys and buttons ask: the Liberation, the tests and the balance script
call every play. Won levels are kept in the browser; **Unlock every play (testing)** in Cmd+K opens them all.

**Their defense:** the Liberation's captains hold shapes too, each by its temper (`TEMPER_DEFENSE` in `src/sim/shape.ts`):
a zealot `1-1-1` on a high line pressing on everything, a pragmatist `1-2` mid pressing on bombers, a cagey one `2-1`
deep with a danger man, pressing on a wing caught alone. A captain drops its line deep once its ship is under half its
hull. Its fighters take the shape once its bombers are away (or with no bombers and two wings or more; a lone wing
rides out), or when shielding with no station to screen. Their zones show as faint orange clouds where your sensors
see them. A high line is beaten by a long ball: bombers swung wide round the flank (`test/shapes.test.ts`).

**The screens:** controls are symbols. Hover one (or hold a finger on it) for its name, what it does and its key,
which also sits on a small keycap. A play card is its drawing. A wing's card shows its name, its craft left and a symbol
for what it is doing. "Fleet Commander" alone is the battle system: drawing plays and calling them.

**Menu keys:** **1-6** pick a mode, **?** how to play. In the level list **1-9, 0**, then **R T Y U I O P** and on along the letters (skipping the battle's Q W E, A S D and Z X C) start a level and **Esc**
goes back. On the chase screen **Enter** is the big button (Engage, Jump, New chase), **← →** set the wait and **Esc**
goes to the menu. At the debrief **Enter** goes to the Table and **Esc** to the menu. At the Table **1-3** pick who draws, **P**
pen, **Backspace** take back, **C** wipe, **Enter** keep, **T** test, **G** fight. In battle **Esc** twice leaves; with the
flagship or a carrier picked on its own, **1 2 3** queue a Dart, Maul or Warden wing on its yard (**4** a Scob, where there is fog or a mine belt),
and in the Theater **J** buys thermal sensors.

**Account:** not needed.

## Ask it

`bun run compendium fleet-commander "how do I stop a carrier jumping"` answers from [`compendium/`](compendium): short entries on
how it plays today, the story, the look, what the owner has decided and what only they can answer. Ships, craft, plays,
levels, hazards, scenes and people come from the game's own data (`compendium/facts.ts`). Add an entry when you add a
mechanic; a new scene needs its name in `SCENE` there.

## Run it

```
bun install --frozen-lockfile   # at the repo root
bun run dev                     # in the browser
bun test                        # the battles and the campaign, played by the tests
```

Jump links: `/?battle=theater` (or `quick`, `armada`, `campaign`, `levels`), `/?battle=level&level=escort-run` (an id or a number), `&seed=4`, `&look=holo`.

## Story scenes

The story's cutscenes are data: [`scenes/*.json`](scenes) are shot lists (`@rustybuns/util/lab/shotlist`: a cast of
anchors, takes, and events such as lines, cards, dips and game cues), played by the shared Director. Watch one at
`/?scene=hail` (add `&t=6` to hold a second), or from Cmd+K. `window.__scenes` has `list`, `play(name, t)` and
`state`.

The game plays each scene once a run at its moment (`beat()` in `src/story/mount.ts`; a new chase is a new run):

People are dressed from `src/story/wardrobe.json`, one uniform per rank per side
([how to re-dress someone](public/assets/README.md#wardrobe)). Until a person has a GLB, `src/story/crew.ts` draws them:
the shared human in the heroic build their `body` names, with their coat, rank and hat on its bones. `stance` on
their `body` says how they stand (`src/story/stances.ts`: a hand is put at a place on their own body, so one stance fits
every build) and `marks` what tells them apart across a room (`src/story/faces.ts`: a beard, a scar, glasses, what they
carry). A stance lets go when they walk. They stand, breathe and walk by the second, so any second of a scene draws the same. `FACING` in `src/story/anchors.ts` says which way
someone at an anchor looks. `bun run wardrobe lineup` shows everyone at one height line.

| Scene | When |
| --- | --- |
| `bridge-establish` | the chase opens |
| `hail` | before a system's anchorage, its captain (`RIVAL_CAPTAIN` in `src/names.ts`) speaking |
| `launch-reveal` | a battle with a Lumidian carrier starts |
| `film-study` | the Table opens |
| `drive-kill` | the first jump drive killed |
| `cornered-cat` | a carrier's engines die |
| `jump-out` | a capital ship jumps clear |
| `director-audience` | the jump from the second system to the third |
| `lines-meet` | three or more of your big ships and two or more of theirs, the first time both sides' guns land |
| `their-wave` | the first of their reinforcements comes through |
| `sovereign-arrives`, then `core-arrival` | the Sovereign drops in at the Core, and the Director gives the order |
| `the-pass` | the Sovereign is gone after the pass |
| `drill-lesson` | your first battle, as a Recruit: Chief Dayne, your drill instructor |
| `leapfrog` | your first battle as an Officer (Corvanth, or Datrino if you skipped it): you outrank Chief Dayne now |
| `blackwing` | your first battle at the Core: Fleet Admiral Brann makes you a Blackwing strategist |
| `byrne-book` | the second system: your first destroyer lost, Fleet Admiral Brann fighting by the book |
| `corvanth-question` | Corvanth, ten seconds into your first battle there: Captain Ilse Marrow, your flag captain, asks what you see |
| `datrino-broadcast` | the jump into the fourth system: the Vox of Lumaria (`cast.speaker` in the wardrobe) to every ship |
| `datrino-right-call` | the fourth system, their first wing down: the flag captain calls the carrier's next move |
| `last-breath-1`, `-2` | "The Last Breath", the Core's finale: the Morrow, eleven years ago, then the cat in the corner, before the Core's line |
| `last-breath-3` | the Vox's own ship in reach: a white flag |
| `last-breath-4` | her hull under 60%: everything both sides have, and the *Resolute* |
| `the-long-run` | the Vox's ship sunk (not boarded, not jumped): the chase that ends her |
| `alkatra`, `byrne`, `corvanth`, `datrino` | each system's film, before its first battle, after the career scene (`SYSTEM_FILM` in `src/names.ts`) |
| `our-end` | your flagship lost in the chase, which ends it |
| `the-armada` | the chase ends "In command", after `last-order` |
| `last-breath-5` | nothing now (`the-long-run` took its place): `?scene=last-breath-5` still plays it |
| `last-order` | the end of the Core's last battle (the Director's), in place of the debrief: the order that ends the chase |

**The Last Breath** plays from end to end at `/?film=last-breath`, or from Cmd+K "Film: The Last Breath" (about four
minutes; a key skips a chapter). Its battles are staged films, not boxes: see "The war stage" below.

**Over his shoulder:** in these films you follow the Commander and never see his face. `Staging.bridge` puts him at the
window (`src/cinema/watcher.ts`): how tall, how far across, who stands with him, when the lamps go red. As a recruit he
stands behind the Admiral; from Corvanth on the window is his. To change what anyone says, edit the `line` events in
`scenes/<name>.json` (`at` is the second it starts). `Staging.ranks` is a fleet of hundreds (`src/cinema/ranks.ts`), and
`?film=the-war` plays the levels and the win in a row.

**Your career:** a rank a system (`RANKS` in `src/names.ts`): Recruit, Strategist, Officer, Leader, Commander. The
uniforms and their scenes come in three steps (`CAREER`): recruit, combat engineer, Blackwing. Each step is a person in the wardrobe (`cast.recruit`, `cast.engineer`,
`cast.strategist`) with one uniform, and fills the `cast.commander` slot in every scene while it holds. A chase's
debrief shows the rank and that uniform. Test: `test/career.test.ts`.

**The Commander is never seen face on:** from behind, over the right shoulder, or on whoever is being spoken to.
The camera keeps within 40 degrees of straight behind their head, so they turn (a zero `move` clip) to whoever they talk to.
`bridge.flag.turned` and `bridge.aside.turned` face the table's far side, for someone who talks to the Commander. The
scenes held to it are `BEHIND` in `test/scenes.test.ts`; the three career scenes wait on #8672.

Any key or a click skips. The battle waits under a scene: no time builds up while it plays, and
`fleetCommander.run()` stops where one starts. One that would start while another plays waits for its next moment.
Cmd+K "Story scenes: on or off" is the setting (kept in `localStorage`); a page under automation starts with them
off, and `?scenes=on` or `?scenes=off` wins over both. `fleetCommander.scenes(on?)` reads or sets it, with what
has played. Test: `test/beats.test.ts`.

```
bun run scene list fleet-commander
bun run scene check apps/fleet-commander/scenes/hail.json      # shape, names, anchors, assets, cues
bun run scene contact apps/fleet-commander/scenes/hail.json    # nine frames on one PNG
```

The takes' seconds must add up to the scene's. The anchors and cues a scene may name are in `src/story/anchors.ts`
(a moving anchor starts from a cue, so the file owns the timing); asset ids are in `src/story/assets.json`. A scene's
`clips` move and animate its cast ([the block](../stage/README.md#clips)): the crew `salute`, `point` and `nod`, the
hangar has `doors.open` and `doors.close` (`src/story/clips.ts`), and anything but the war stage can be moved, such as
the fighter `prop.fighter` parked at `hangar.pad`. Every
character, set and ship is a placeholder until a GLB named after its id lands in
[`public/assets/`](public/assets/README.md).

## The war stage

`src/cinema/` draws a space battle the way a film would shoot it: the game's own hulls under one hard sun, hulls that
break along a torn, glowing edge, tracers, point defence, flak, fireballs, debris and a camera held by hand. A film is
plain data (`Staging` in `staging.ts`: who is there, who fires on whom, what breaks and when), and every effect is
written once with the second it is born, so a scene can be held at any second (`&t=6`) and a slow take slows the guns
with it. A story scene asks for it by listing the asset `set.war`; its staging is `src/cinema/films/<name>.ts`, and
`war.<scene>.<actor>` is an anchor for the camera.

**What flies off a breaking ship is torn metal** (`shards.ts`): hull plate with its ribs on, crumpled skin, bent beams, snapped
pipes and splinters, and ice off a shelled rock. A piece's size and seed pick its shape, and the shader bends and tears each one
by that seed, so no two match and the same second always draws the same piece. Callers only say `fire.shard(...)`.

**Ships are hard to kill** (the owner's rule). An actor that breaks in a film has a `shield` until one second, then
`armor` (whole plating) until a later one: rounds that land before that spark, scorch and glance off. Only then does a hit
reach what is behind the plate, and she `breaks`. `test/pounding.test.ts` holds every war film to it: at least four hits
on the shield, four on the plating, and twelve seconds from the first hit to the last.

**Three heavy weapons, three jobs** (`GUNS` in `staging.ts`). `phase` is a beam: it drains a shield and only warms plate.
`ballista` throws an iron rod in one side of a ship and out of the other, but a shield stops it dead, so it waits until the
shield is down (`heat`, its slow cousin, splits rock). `missile` steers, and its `tip` says what it is for: `breach`, `ion`,
`cluster`, `thermite` or `nova` (`missiles.ts`). `test/pounding.test.ts` fails if one of our rods or breaching missiles
lands on a shield.

**A ship can't do everything at once.** `power` gives an actor one or two `cores`, and a `plan` of who gets them: shield,
drive or guns. One core runs one of them in full. Lamps and air live on what is left, so a ship that asks for too much
goes dim. Nothing on the picture spells it out: it shows in her drives, her shield and her lamps. The test holds every plan to its cores.

**Drives obey thrust.** `burns` push a ship the way her nose points then, and between burns she coasts; `turns` swing her on
her thrusters. A flight's `quiet` puts its drives out.

**Hazards** (`hazards.ts`, `?film=dead-water`): a black hole that bends what is behind it, clouds with lightning, solar
flares that blind the lens, and old mines that wake and follow.

**Film ships** (`ships/`, `fine.ts`) are built in the page, not fetched. A film wears them for everybody once the owner has approved
it in them: its id goes in `APPROVED` (now only `alkatra`). `?ships=new` puts them on in every film, to look at. Battles never wear them.
On a phone, or a machine that draws in software (`ships/lean.ts`), only the plainer level of each is built, with smaller tiles, and it is freed when the film is left.

**Every shot leaves a real gun** (`mounts.ts`). Each volley's `from: { on }` goes to the nearest turret, rail, missile bay or
guard gun seated on that hull, with its power trunk and capacitors behind it. `ready` is the second a ship's other guns come
round and its bay doors open. `test/steady.test.ts` fails if a round starts where no ship or craft is.

**They fight far off.** Ships are thousands of units apart, and a beam is one steady line on its mark. `fast` is a round's speed when the range is long. A camera that crosses the gap at speed draws
streaks. **A ship that sneaks goes in on `edge`**: bow on and rolled like a blade, dark, in line astern.

**Ships are steady.** `along()` never overshoots a point, and the same test fails on a jump or a spin between two frames.
Keep the camera on one side of a ship from shot to shot, so she keeps her side of the screen.

**A caption is a sentence.** Break a long speech at its full stops, one `line` event each, and cut to what it is about. The
bridge is drawn only while the lens is over the flagship's own keel line, so a cut outside needs no other change. Leave air:
about a second and a half before the first line and before an answer, and half a second between lines. When the talk is longer than the
battle under it, give the take a `slow`.

**How a rock breaks** (`Breaking` in `rocks.ts`): each shell digs a crater and throws small pieces out of it, cracks run
from the craters, then the rock parts into four lumps that crumble as they drift, with dust and stones between them.

**How each side launches** (`src/cinema/launch.ts`, `?film=launch`): a staging's `launches` send craft out of a ship's
tubes (`kind: "tubes"`, Duskwing) or off its open racks (`"racks"`, the Liberation's carrier), and `patrols` are craft
already out. The tubes and cradles are numbers on the hull's sheet (`src/view/launch-gear.ts`), which the hull is built
from and the craft fly from. The Duskwing's craft fall out shut, wrapped in their wings, and open them once they are clear
(`bat.ts`); then they fly as a loose, restless arrowhead (`flock.ts`). Change a number, run `bun scripts/hulls.ts <kind>`, and `test/launch.test.ts` flies every craft
in every film against the built hull.

**The battle's own set pieces.** When something big happens in a battle the same stage films it, for 6 to 8 seconds,
with your ships: a capital ship lost (theirs or yours), a hull on a mine, sappers' charges going off, a torpedo
run that goes home (five hits in three seconds, filmed from among the bombers), a big ship cut to a third of its hull. `moments.ts` watches for one after each tick and rests between them, and `setpiece.ts` turns the
battle as it stands into a staging and a shot list. Headings, wounds, wings and who is shooting are the battle's;
distances are drawn in, as a long lens does. The battle waits, any key cuts it **and still does its own work**, and Cmd+K
"Battle set pieces: on or off" is the setting. They are off in lessons, and off under automation unless `?moments=on`.
`fleetCommander.moments(on?)` reads or sets it; `fleetCommander.moment("lost", id)` puts one up now. Tests:
`test/setpiece.test.ts`, `test/setpiece-journey.test.ts`.

**Sappers** (`src/sim/sappers.ts`): once in each big battle, a slow, cold skiff leaves a Liberation carrier, cruiser or
minelayer for one of your ships, an escort before the flagship. Sensors calls it. Interceptors or escorts near it shoot
it down in seconds. Left alone it clamps on, and nine seconds later its charges take 6% of that ship's hull; they never
sink a ship on their own. Over 24 seeds a system, the plain commander (who ignores them) still catches the carrier 75%
of the time or more in every system.

## Sound

`src/sound/` is all the game's sound, made in code with no audio files. It is heard from inside a hull: low, heavy, and
muffled by distance. The sim knows nothing of it.

| File | What it does |
| --- | --- |
| `kit.ts`, `kit-worker.ts` | every sound as a recipe (`KIT`: length, takes, level, and the arithmetic), rendered once in a worker after the first tap or key |
| `battle.ts` | `BattleEar` reads the world once a frame and says what there is to hear: the sim's `fx`, shields and hulls going down (a ring, a thud), wings launched and lost, an order keyed and answered over the radio, the flagship's alarm (shields gone, half hull, a quarter) |
| `film.ts` | `filmSound` works a film's sound out from its shot list and its `Staging` (craft launching: one sound a tube salvo, one a craft off the racks). The score builds, stops `HUSH` before the worst blow, and leaves a thin tone after it. A ship that goes with no warning (`lead` under 0.5) gets none from the score. Set pieces in a battle have no score |
| `mix.ts` | who gets heard: `VOICES` at most, the important ones first (`RANK`), each turned down as the room fills |
| `sound.ts` | the page's speakers, the engines and the score's bed, the mute buttons and the volume |

**Shift+M** or the speaker button mutes; Cmd+K "Sound: how loud" takes 0 to 100. Both are kept. A film opened from a link has
had no tap yet, so it starts silent: its speaker button (bottom left) opens the sound without skipping the film. A new
sound is a line in `KIT` and a line in `RANK`. `fleetCommander.state().sound` counts what was played by kind, and the film's
cues. Test: `test/sound-journey.test.ts`.

## What's in it

| File | What it does |
| --- | --- |
| `src/sim/world.ts` | the battle: ships, wings (each in a layer: high, level, low), torpedoes, shields by arc, broadsides, point defence, the rake, the lane, one `step`. No DOM. |
| `src/sim/plays.ts` | the playbook: wing plays (`runPlay`), the same plays for a fleet of destroyers (`runFleetPlay`), and the radio |
| `src/sim/playbook.ts`, `src/view/table.ts` | saved cards (arms from the target's bow, who flies each, the 0.5 s call, the stored book's guard, the drill) and the Table screen |
| `src/sim/ai.ts` | the Liberation admiral and its tempers, the captains that run a ship and its wings (the Liberation's in their temper's shape), and `autoCommander` (a by-the-book player for tests, the menu and an empty seat) |
| `src/sim/earned.ts`, `src/view/earned.ts` | earned plays: what each level opens and lends, the save, and each play as a card (open, locked, new) |
| `src/sim/levels.ts` | the levels: each one a battle built as data, the line it teaches, and its intended play as a brain (the test plays it to a win, and a fleet with no orders to a loss) |
| `src/sim/theater.ts` | the Theater: sensors and the fog (rifts, heat shear, pings, firing gives you away outside a rift), mines, strongpoints paying supply, thermal sensors, the Alkatra system. Gravity wells are `wellAt` in `world.ts`. |
| `src/view/fog.ts`, `minimap.ts` | the fog of war over the table (explored, seen, the veils) and the minimap |
| `src/sim/scenarios.ts` | the battles: the assault on a base, a picket, a strike on a half-built base, the Armada |
| `src/sim/alkatra.ts`, `src/view/calls.ts`, `src/view/rocks.ts` | Alkatra: the three calls, the three covers, their captain and the wings kept home; its strip, drawn plays and lines on the table; its asteroid belt (a look only). `scripts/calls.ts` is its balance table (DESIGN.md, "The call") |
| `src/chase/campaign.ts` | Chase to the Core between battles: the chain of systems, caught, crippled and escaped, what carries over, and the race (`refitAt`, `rallyAt`, `mark`). Plain data |
| `src/chase/phases.ts` | a system's three phases as data on the sim (`PHASE`, `phaseWorld`), the patch and reinforce clocks, mines, the kite, and two commanders (`commander`, `sharp` on `sharpMicro`) that the tests and `scripts/balance.ts` play it with |
| `src/chase/mission.ts` | the bonus mission between systems: the convoy raid and the rescue, their rules and what they leave (`missionSetup`, `missionRules`) |
| `src/chase/core.ts` | the Core's last phase: the Director's arrival, the pass through the heat shear, the Liberation's shot, the ending cards (`endingCard`) |
| `src/chase/page.ts`, `chase.css` | the campaign screen, the phase strip over a battle, the Director's order and the ending card |
| `src/view/scene.ts`, `models.ts` | the view: tracer streams, bolts, drive plumes, explosions, the orders overlay, holo and cinema looks |
| `src/view/sheets.ts`, `ships.ts`, `rim-ships.ts` | the hull drawing sheets (our own: size in metres and every named piece) and each of the ten hulls built from its sheet, with a cheap far level for the Theater; `piece.ts` is the shared kit. See them on `/ships.html?ship=destroyer` (`~exploded`, `~<piece>`, `~far`; `&view=three\|top\|side\|front\|below\|stern`) |
| `src/view/craft-sheets.ts`, `craft.ts` | the eight craft's sheets, each baked to one vertex-painted geometry of a few hundred triangles so a wing stays one instanced draw. `/ships.html?ship=rim-scout`, or `?ship=craft` for all eight |
| `src/main.ts` | the page: input, the HUD, the harness |
| `src/view/hud.ts` | the symbol buttons, their keycaps and the one tooltip (`data-tip`, `data-more`, `data-key`) |
| `src/sim/ground.ts`, `src/view/ground.ts` | the ground: lane exits, mine belts and their safe paths, blind spots (DESIGN.md, "The ground"); how it is drawn. Where they are is in `scenarios.ts` (`QUICK_GROUND`, `ARMADA_GROUND`) |
| `src/sim/anomalies.ts`, `src/view/anomalies.ts` | the anomalies: nebulas, ion storms, wrecks, thermal layers, black holes and flaring suns (DESIGN.md, "Anomalies"); how they look on the table, the minimap and the HUD. `src/view/hazard-glsl.ts` is the shaders the films draw them with too |
| `src/sim/sensors.ts` | how far each hull and craft sees, and how deep into a veil |
| `src/view/takedown.ts` | the takedown on the HUD: the launch reveal, their jump bar, the cornered warning, drive and engine bars. The rules are in `world.ts` (`TAKEDOWN`, `Core`, `boardable`, and `BOARD`/`board` for the shuttles and the capture clock); jump times are in `scenarios.ts` (`JUMP`) and each level |
| `src/names.ts` | every faction, hull and wing name the player reads |

## The harness

`window.fleetCommander.state()` returns the screen, the battle (time, outcome, focus, the base, every ship and wing
with its order, the Liberation admiral's temper and doctrine) and the campaign chase. `quick(seed)`, `armada(seed)`, `campaign(seed)`,
`read()` (read every unknown contact),
`engage()` (fight the phase), `jump(watches)` (between systems) and `pass('obey' | 'cover' | 'refuse')` (the Director's order at the Core) start things, and `theater(seed)` the Theater (`ping()`, `buy()` (thermal sensors), `box(x1, y1, x2, y2)` there; its state
has `field`: strongpoints, what you see and last saw); `select(...ids)`, `mark(id)`, `play(id)`, `push(p)`, `formation(f)`,
`flagship('broadside' | 'rake' | 'hold')`, `board(id)` (the shuttles, at a ship dead in the water), `lane()`, `orderAt(x, z)`, `power(p)` command; for cards, `table()`, `cards()`,
`save(name, arms)` (arms: `{role, pts: [toBow, toStarboard][]}`), `call(card, target?)` and `test(card)`; `earned()` and `unlockAll(on)` for earned plays (`play(id)` is never
refused); `queue(role, id?)` and `unqueue(id?, i?)` work a yard (the flagship's by default; the battle's `supply` and each ship's `queue` are in its state), `launch()` presses Launch, `run(seconds, plan?)` plays the battle ahead at once, with a level's own plan flying it when `plan` is true. In the Rusty Buns repo, `bun run probe fleet-commander "/?battle=quick"` reads it from headless
Chrome.
