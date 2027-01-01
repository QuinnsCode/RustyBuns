# Fleet Commander: the design

## Owner's rulings (2026-11-29)

- The full title is "Fleet Commander: Chase to the Core". "Fleet Commander" on its own is the battle system: drawing
  and calling plays as a fleet's commander.
- Three craft a side to start (Dart, Maul, Warden against Hornet, Lancer, Shrike), and one new thing per level.
- Screen text: no more than the plan artifact shows (a short line under each picture). Controls and concepts are symbol
  buttons (Lucide icons), not words.
- Desktop and web first; the phone stays playable but comes second.

You stand on the bridge of a wedge destroyer and run a battle the way a cold, patient admiral would: you read the
enemy, call plays for your wings of fighters, and pick when your guns go on their ships and when they go on the land.
The battle is chaotic and real-time (an RTS), but every order is a play from a short playbook, so the chaos is yours to
call.

Our own setting, no borrowed names: **the Duskwing Fleet** (wedge destroyers, pale grey, white-blue fire) against **the Lumidian
Liberation** (welded industrial hulls, rust and ochre, orange fire). Every word a player reads is in `src/names.ts`.

## Owner's ruling (2026-12-02): the hunt

This replaces the 2026-11-30 carrier-war ruling that both sides launch at the start.

- We are the hunters. The hunted fleet launches fighters to hold us off long enough to spool its jump.
- A battle is a wave crossing open space onto a defensive line, a hold, then a counter-attack ("come over").
- Each deck holds its fighters until launched; launching is an order (per wing, or the picked group). The further a
  wave travels over open space, the more exposed it is, so when to launch is the decision, for both sides.
- The wing is the unit. This is the loop of every battle, not a mode: on now in the quick battle and the Armada
  (`World.hunt`). The Chase and the lessons from Hold the Deck on
  joined it later (#6901); the earlier lessons and the Theater still launch at the start.

## The owner's turn (2026-12-09): the bridge, the reach, the supply line, the yards

The owner: a cold, patient strategist on the bridge, officers at their screens, and orders that pop up as cutscenes at
each turn of a battle and after it; ranges you can see and grow; resupply ships brought in; and unit production the
big-RTS way. Built so far, and what comes next:

- **The bridge at its orders (built).** Short scenes at battle stations, the Chase's line, their first shields
  down, our hull at half, our first wing lost, and the debrief (`scenes/orders-*.json`, `debrief-*.json`). An officer
  asks the obvious thing; the Commander answers with the cold one; the order goes out on a console card. The voice:
  never raised, never thanks anyone mid-battle, reads the enemy's next move out loud, spends losses as openings, and
  keeps the log by name afterwards.
- **Reach (built).** Every hull shows its reach on the table: gun, point defence and (in the fog) sensor rings, faint
  for all, bright for the picked. Reach is the refit path between systems: each tier (I, II, III) grows the gun ring
  12% and costs a watch of their rally. A torpedo ring is still to come.
- **The supply line (built, #7706).** A tender comes in through the lane when called, docks beside a hull, restocks
  torpedoes, rearms wings on the spot and patches shields; it carries supply. It is slow and soft, so guarding it is a
  play (escort), and killing theirs is one too.
- **The yards (built, #7705).** Carriers and the flagship build wings from a queue (Dart, Maul, Warden, and Scob in the
  Theater), each with a cost in supply and a build time, shown on the ship's card; with one picked, 1 2 3 queue. Up to 5
  queued; a finished wing waits on deck. Supply is `World.supply` in every battle (12 a side to start a quick battle,
  the Armada or the Chase; none in the lessons), and the Liberation's yards queue by temper (`TEMPER_YARD`) to replace what they lose, never past the wings they started with, and not on a carrier spooling its jump. The plain commander (`autoCommander`) keeps the flagship's yard busy too, Mauls and Darts in turn. Supply comes only from tenders, held strongpoints and salvage:
  there is still no mining. This supersedes the 2026-12-02 "no economy" ruling: the owner asked for production, and a
  supply line you have to guard is the economy.

**The story, system by system** (the Chase, Alkatra to Evercore): Alkatra, you stand at the table as a Recruit while
Fleet Admiral Brann fights by the book; Byrne, his book loses a ship and your read would have saved it; Corvanth, the
Director gives you the flag destroyer and a flag captain who has served under three commanders and trusts none of
them; Datrino, the Vox of Lumaria speaks to every ship in the system and you answer with a battle, not a speech, and
the flag captain starts reading the enemy the way you do; Evercore, the Sovereign, the pass, and the order that ends
the chase. Each system adds its own `orders-*` scenes over the shared ones. Built (#7708): `byrne-book`, `corvanth-question`,
`datrino-broadcast`, `datrino-right-call` and `last-order`; the flag captain is Captain Ilse Marrow (`cast.flagcaptain`),
a name the owner may change.

## The owner's turn (2026-12-21): the last breath, and films of your own battle

Two asks. A finale with weight: the group that killed the Commander's family is cornered at the Core, and it has to end
there without the corner cutting your throat. And small films of the battle itself, set off by what you did.

- **The Last Breath** is five short chapters, told on the radio. It never says who is right. The Commander's grief is one
  rule of a child's game ("you have to wave back"); the other side is people too, some of them children, and the last
  shot is one pod with one small life sign. The battle leads into it, and only sinking the Vox's ship earns the end:
  board her, and it stays unsaid.
- **Set pieces** come from what happens, never from a timer: a loss, a mine, sappers, a ship cut to a third. Four to six in a
  battle. They hold the battle, they never eat an order, and one switch turns them off.
- **How it is going** has films too: the lines meet, their wave arrives, you are alone, they are down to one, and what is left
  after a win, a costly win or a loss. Once a run each, and never within twelve seconds of another. In the loss they leave
  without firing on your pods, which is the only kind thing anyone does in the war, and nobody says so.
- **Sappers** are there so a careless screen costs something you can see. The answer is the wing you kept home.

## The call (the owner's turn, 2026-12-25)

What a battle is about, and the war round it. Alkatra is the first battle built to it (`src/sim/alkatra.ts`); everything
under "The war" is decided and not built.

- **You** are an officer on the bridge. The Commander gives one order a battle; you do it your way and earn promotion on
  the result, the ships you bring home and one dare. (Not built.)
- **A battle** never stops. Six wings from two destroyer carriers; the command carrier holds back with the resources.
  You read the cover their fighters fly, make a call, and pick the next one while the wings rearm. You can still grab any
  wing by hand.

| Call | How it goes | Beats |
| --- | --- | --- |
| Hammer | Fighters break the middle, bombers through the hole | Hold ground: each guards its own space |
| Pull apart | Fighters swing wide both ways, bombers up the gap | Shadow: one guard on each of ours |
| Flood and slip | Two fighter wings make noise on one side, every bomber goes low round the other | Hand-off: all of them jump the crowded side |

- **Wings kept home** (none, one or two) decide how badly their counter hurts. Nobody home, and two raids can sink a carrier,
  with the three wings that fly off it. Pull apart spares one at most: it needs three fighter wings out. Her hangar is deep
  enough to keep a cover whole all battle, and Flood's bait only makes noise, so the wrong call stays wrong. Over whole battles a
  commander who reads the cover wins about half with none home and two thirds with one or two; no single call repeated does as well.
- **Units first, controls when you pick something.** At rest the screen is ships and one thin strip: her clock, her strength,
  your wings. Pick a carrier and the three plays appear as drawings; point at one and its path is drawn across the field.
  Their cover is drawn on their fighters: a fence round each, a line to the one it marks, or a chain through them all.
  Names live in tooltips. Hulls and craft are drawn several times life size here (`SHOWN` in `src/view/scene.ts`).
- `bun scripts/calls.ts` plays every call into every cover and prints what each takes.

**The war** (decided, not built)

- A map of a thousand hexes or more, in turns; each hex opens into small ones for its battle, fought live.
- Loud or quiet: ships hide in the plasma, and whoever is found first is hit first.
- Two resources, fuel and metal. Open with a double fleet and rush, or with one fleet and logistics and grow. Fighters
  have their own fuel, so steering them hard by hand burns it.
- Research unlocks abilities; three go into a battle and each recharges.
- The Liberation's weapon at the Core is a power source that never runs out. It ends the Duskwing hold on the galaxy's
  energy, and could end worlds. Their learning speeds up every turn.
- Weapons: a plasma laser strips shields and needs a clear line; bangers are heavy slugs that shred hull up close; quantum
  weapons are for moons and planets.
- Liberation ships jump one by one after about 20 seconds, unless their drive is hit. The Duskwing Fleet jumps together.
- **Capital ships are a wedge of armour** over their core power and engine pods, with room for container-like pods inside:
  the load is the mission. Smaller ships are mostly pod, with parts bolted on.

## How each side launches

**Duskwing: a drill.** Craft go out of round tubes in the belly, a salvo at a time, open as rings, turn as one, then part
into wings. **Liberation: a scramble.** Some craft are always out, loose round their ships; the rest drop off open racks
on the outside, each when it is ready. The films show this now (`?film=launch`); the battle does not yet.

**Proposal for the battle (the owner's pick, nothing changed in the sim):**
- Duskwing: a launch order fires timed salvos (7 craft from a destroyer, 19 from the flagship). A held deck is safe and
  whole, but a carrier-killer that arrives between salvos catches the rest aboard.
- Liberation: about a third of each wing is always up. It screens at once and is never all caught on deck, but it is
  thin, and what drops from the racks arrives in ones and twos.

## Pillars

1. **You are the admiral, not the pilot.** You never fly a fighter. You watch wings go out like sparks and you choose
   what they do.
2. **Plays, not micro.** One key sends six wings into a pincer with its timing built in. You can still grab one wing
   and point it at something (that is the chaos), but the good moves are plays.
3. **Heavy hulls, light craft.** Capital ships are slow, tough and decisive at the end; fighters decide who gets there.
4. **The land matters.** Bases sit on planets in gravity wells. Guns on the land are guns not on ships, and the
   defender chooses between shielding the world and fighting back.
5. **The same game at every scale.** A wing, a ship and a fleet take the same orders. Win a campaign and you command
   destroyers the way you commanded wings (the fractal).

## The primitives (what survives any taste call)

These are the bones. Every taste option below changes how they look or are named, never what they are.

| Primitive | What it is | In the code |
| --- | --- | --- |
| Seeded tick | 10 ticks a second, one `step(world, brains)`, all randomness from the world's seed. Replays, tests and lockstep multiplayer all come from this. | `src/sim/world.ts` `step` |
| Capital ship | Hull, shields, heading, speed, turn rate, gun range, point defence. Orders: hold, move, engage (optionally broadside), flank, rake, lane, guard. | `Ship`, `HULL`, `ShipOrder` |
| Wing | 4-6 craft of one role round an anchor, with how hard it goes, a formation and an order (attack, escort, patrol, return). Launches from a hangar, rearms there. | `Wing`, `CRAFT` |
| Role triangle | Interceptors beat bombers, escorts beat interceptors, bombers beat ships, point defence beats bombers without escorts. | `CRAFT.vs` |
| How hard | Probe (falls back early, takes less, stays near its charge), steady (breaks off at half lost), all in (never breaks off, hits harder, chases further, takes more). Every order carries one. | `Push`, `PUSH` |
| Formation | Tight (fast, focused, easy for point defence), screen (a wall), loose (hard to track, jinks). | `Formation`, `slot` |
| Shield arcs | Shields hold best ahead, less on the flank, least astern. Two hits from far-apart arcs inside 4 s split the shields (both halve) for 6 s. | `hitShip` |
| Broadside | A ship's guns bear fully side-on, partly ahead, barely astern. Broadside order adds 40% while side-on. | `bearFactor` |
| Torpedoes | Real objects with a drive plume; point defence and escorts shoot them down. Mostly soaked by forward shields, deadly from astern or on split shields. | `Torp`, `TORP` |
| Play | A set of wing orders with timing: groups wait at waypoints and go together; a feint holds its real strike. | `src/sim/plays.ts` |
| Doctrine | How a captain AI runs a ship: press, steady, shield. How hard, one level up (probe: shield, all in: press). | `Doctrine`, `captain` |
| Captain / admiral | AIs that call plays from the same playbook. The Liberation admiral has a temper (zealot, pragmatist, cagey) that decides what it does when you rake its world. | `src/sim/ai.ts` |
| Hunt | Decks hold until launched (`ON_DECK`, `launchWings`; any play or route sent to a wing on deck launches it). A wing out in open space (away from its own hulls, short of point defence) takes long fire, so a wave loses more the further it crosses (`EXPOSE`). Captains launch by temper (`TEMPER_LAUNCH`). The spooling quarry keeps off past its hunter's gun range, and its jump is the hunt lost. The HUD names the beat (`phase`). | `World.hunt`, `expose`, `phase`, `launchNow` |
| Takedown and jump | A Lumidian carrier, cruiser or bulwark has a drive and engines under its shields, worn in that order once the shields are down; a torpedo from astern slips onto the drive with the shields up. The flagship (or the level's quarry) spools a jump bar and leaves when it fills, unless the drive is dead. Engines gone, it is dead in the water; a carrier warns, then launches everything, its first flight ramming (`TAKEDOWN`). | `systems`, `stepCore`, `cornered` |
| Gravity well and lane | Every battle is fought over a planet with a base; reinforcements come through a hyperspace lane. An interdictor on the lane pulls them out short, on top of itself: a third of each hull torn away, shields down, guns and hangars dazed for 18 s (`WARDEN`). | `arrive`, `orbitPoint` |
| Rake vs guard | Raking bombards the base from low orbit (your guns stop shooting ships). A bastion's shield lets only a quarter through. Lumidian hulls on the line take 70% of the fire meant for the land. | `rake` |
| Focus | The commander's meter: fills with time and kills. Spent on Foresight (see their next move, weak arcs hit harder), Fleet Trance (your pilots better, theirs worse) or Command Voice (orders land at once). | `usePower`, `FOCUS` |
| The radio | Orders to wings are data on the radio (`Pending`: a play or a route, ids and points) and land `COMMS_LAG` (1 s) later; ships on your own bridge obey at once. The same data is what a lockstep game will send. | `send`, `courier` |
| Drawn route | A play you draw: points to fly through, then an order where the stroke ends. Routes with one group wait for each other at their ends, so two strokes make your own pincer. | `runRoute`, `Wing.route` |
| Chase to the Core | A chain of systems; each is one battle in phases with a patch and a reinforce clock; caught, crippled or escaped carries over; between systems your refit races their rally. | `src/chase/` |
| Gravity well | Round a star, a planet or a rift: a hull or craft inside falls along it, its path bent inward. Going round it is fastest low down near the rim (up to 2.4x), falling in is a little faster, climbing out slower, and a hull flown into a body grinds along its rim and bleeds speed (`WELL`). So a route drawn round the rim (the slingshot) beats both the straight line through the planet and the wide berth round it. In the Theater, and round a black hole in any battle. | `Well`, `wellAt` |
| Sensors and the fog | Every hull and wing sees so far (`SENSOR`), and a held strongpoint listens. Rifts hide what is in them from all but scouts and the sensor ship; the star's heat shear from all but the sensor ship. Point blank, anything shows; firing gives a ship away for 4 s, except in a rift, which swallows the flash. An ambusher sees into the veil it hides in, a mine in a veil shows only to an eye that sees into it, and guns the target can't see hit harder and mostly past its shields (`DARK`): go into a rift blind and you are shot from the dark. What you lost sight of stays as a last-known ring. | `sensors`, `Veil`, `Field.sees`, `Field.known` |
| Ping | The sensor ship lights up everything within 4.2k for 8 s, veils and mines too; the Liberation hears it from anywhere for 15 s. Every 35 s. | `ping` |
| Mines | The Liberation sows them round what it holds; a hull that touches one takes 520 (much of it past the shields). Point defence clears the ones its side can see. | `Mine`, `mines` |
| Strongpoint and supply | Hulls inside, none of theirs: the hold swings your way in 20 s. Held, it pays 0.25 supply a second. Supply builds wings in the yards, or buys thermal sensors (+1 to every sensor). Hold all four for 60 s and the system falls. | `Strongpoint`, `addSupply`, `fitSensors` |
| Yard | A carrier, a station or the flagship builds wings from a queue of up to 5, each paid in supply when queued and built over its time; done, it waits on deck in the hunt. Every battle has supply; the lessons start with none. | `YARD`, `queueWing`, `cancelWing`, `Ship.queue` |

## The ground (the owner's rethink, 2026-12-20, step 1)

Space fought like a trench war starts with ground worth holding. Three things make it, in the quick battle and the
Armada (`World.ground`, `src/sim/ground.ts`). No new controls: every helm uses what its side knows.

- **Lane exits.** One behind each line, a turning ring on the table and the minimap. Their jump ship can only leave
  from its own: once the drive is nearly full it runs there, so the last minute is a fight for the exit. Yours is
  drawn but does nothing yet. The reinforcement lane on the flank is as it was.
- **Mine belts.** A strip of mines with one or two safe paths. Any hull that crosses elsewhere strikes a mine every 200
  units (7% of its strength each, most of it past the shields) and makes less than half speed; craft fly over. The side
  that laid the belt knows its paths. The other learns one by sweeping it with a scout wing or a sensor ship, or by
  seeing an enemy hull use it. Until then the table shows mines there like anywhere else. The flagship's yard builds
  Scobs (scouts; short for scout observation) in these battles for that. A helm takes a known path, or goes round the end, when that is
  not too far; otherwise it goes straight through, and pays (`BELT`).
- **Blind spots.** A planet or a moon blocks sensors. A hull with no clear line from any enemy eye is hidden until it
  fires, then seen for 4 s. The table shades them: blue where yours can hide, orange where theirs can. They move as the
  eyes move, so a wing sent round the side opens one up.

A battle's setup says where they are (`GroundPlan`: `BattleSpec.ground`, `armada(seed, ground)`; null for open space).
A later step makes them come from the sector map. Economy, brigades and new plays are later steps too.

### Anomalies

Weather and wreckage to fight through, on the same ground (`src/sim/anomalies.ts`, numbers at its top). They use the
Theater's veils and wells. Every rule is the same for both sides.

| Kind | What it does for you | What it costs you |
|---|---|---|
| Nebula | Hides a hull until it fires; only a scout or a sensor ship sees in | Shields in it hold half (`NEBULA`) |
| Ion storm | Strips an enemy's shields | Strips yours, doubles the radio from a flagship in it, and drifts (`STORM`) |
| Wreck field | Guns through it do half, and it hides like a nebula | Your guns through it do half too, and a hull in it is slow (`WRECK`) |
| Thermal layer | Cross its edge and long sensors lose you | You can't see out past it either (`THERMAL`) |
| Black hole | Round it is the fast way | Inside the red ring nothing gets out (`HOLE`) |
| Unstable sun | Nobody can aim at you for 6 s | You are blind too; you get 10 s of warning if you have read it, 3 if not (`FLARE`) |

- **Unknown until read.** Each starts as a question mark. A Scob or a sensor ship reads it from far off; any hull reads it
  by flying in. Reading tells you what it is, and what is in it: some are burnt out, some hold salvage (10 supply to the
  side that stays 12 s with no enemy there), and some hide a Liberation corvette with its bombers.
- **Their captains play fair.** Each side reads for itself. A hurt captain hides in a nebula or a wreck field, and a helm
  swings round a storm, only once its side has read it. A captain who loses sight of you goes to where you were, no
  further. Every helm feels a black hole and keeps clear, unless you order a ship into it.
- **Where.** Two or three by seed in the quick battle and the Armada, off the straight road (`QUICK_CHART`,
  `ARMADA_CHART`). The picks have their own dice, so nothing else in a seed moves. The Chase has one new kind a system:
  thermal layer, wrecks, storm, black hole, flaring sun (`STRANGE`), with a nebula in the bonus missions. The lessons have none.

## The Theater (the owner's turn, 2026-11-23)

The owner's direction: "rethink this like a top-down RTS, but with the fighters in gravity well areas". You know the
Liberation is in the system, not where, and you hunt it like a hunted submarine: sensors, scouts and patience. Built:

- **A big board in the fog.** The Alkatra system (16k by 10k): a star, three planets, two rifts, four strongpoints, the
  Liberation's home world Datrino at the east edge and its reinforcement lane. Dark until your sensors have been there,
  dimmed where they were once, clear where they are now. A minimap in the corner; the camera is a free top-down table
  (screen edges, arrows, the minimap, the middle button), not one riding the flagship.
- **Point and click.** Drag a box to pick ships and wings; right-click to move or attack; right-drag a route (ships fly
  routes too, so they can slingshot). The plays, how hard and formations work as everywhere else.
- **Gravity wells.** Falling round a well low down is faster, so the long way round a planet's rim beats the straight line through it; a
  rift's well is a mild pull and a place to hide.
- **Scouts and a sensor ship.** Scouts are fast and unarmed, see into rifts, and run from fighters. The sensor ship
  sees into everything and pings. The star's heat shear (the temperature gradient) is a permanent fog unless you have
  the sensor ship there or buy thermal sensors.
- **A defensive Liberation.** Fewer guns, deep shields and a thick point-defence screen (the Tidewall bulwark), mines round
  what it holds (the Sower minelayer keeps sowing), ambushers that wait in the dark at a post and chase only what they
  see within 3.2k of it.
- **Hold to win.** Strongpoints pay supply; supply buys wings and sensors. Win by holding every strongpoint for a
  minute, burning Datrino's base, or breaking every Lumidian hull.

Next on this line: the Liberation hunting you too (its own scouts, decoys that read as hulls), mining your routes, a
dreadnought in the Theater (the Armada's captains on a big board), a co-op seat per destroyer, and the campaign map
itself as a Theater (real time, not turns).

## Levels (2026-11-26, #6062; the first six rebuilt 2026-11-29)

Short battles, each built round one idea: the starter six, then the rest. The list (menu, *Levels*) shows each one's line before it
starts, and the banner says it again as it does. Each level is data on the seeded sim (`src/sim/levels.ts`): who is
where, and a `goal` that says what the clock running out means (a strike too slow is lost; a defense you outlast is
won) and, for an escort, which ship must reach where. Each also carries `plan`, its intended play as a brain.
`test/levels.test.ts` plays every level with its plan (it wins) and with no orders (it loses), and the levels built on
a choice (Draw It, Hold the Zone, Shadow, Drive First, Cornered Cat, The Press, Hold the Deck, Slingshot, Into the Rift, Hold the Lane) with the obvious wrong play (it
loses too).

The first six start small: three craft a side that beat each other in a circle (Dart, Maul, Warden against Hornet,
Lancer, Shrike), your destroyer and their carriers, and one new thing a level. Everything else (scouts, the sensor
ship, the interdictor, bulwarks, mines) comes after.

| # | Level | Stars | The idea | What it is |
| --- | --- | --- | --- | --- |
| 1 | Torpedo Run | 1 | Call a play | Three Maul wings and a lone carrier with nothing flying, four minutes before it jumps. |
| 2 | The Screen | 1 | Escort beats fighter | A carrier behind three Hornet flights. Hunt them with the Wardens, then the Mauls go in. |
| 3 | Incoming | 2 | Interceptor beats bomber | Lancers off two carriers come for a hurt destroyer. Two Dart wings hunt them. Hold two minutes. |
| 4 | Draw It | 2 | Draw your first play | A deep-shielded carrier in a Shrike screen. Two drawn arms split its shields; the plain torpedo run does not break it. |
| 5 | Hold the Zone | 3 | Zone defense | A carrier on each side of you, Lancers by turns and in twos and threes. Call Zone and hold. Man leaves gaps. |
| 6 | Shadow | 3 | Man defense | Three quick strikes, two Lancer flights and a Hornet flight each. Call Man on each. Zones are too thin. |
| 7 | Drive First | 3 | The stern drive kill | A cruiser with shields no run from ahead breaks before its 75 s spool. Hammer and anvil puts the Mauls astern on the drive; then break it. |
| 8 | Cornered Cat | 3 | Zone the last-gasp launch | A carrier with nothing flying and four Lancer flights kept back. Kill its engines with the Mauls; when Tactical warns, zone the Darts. Darts left on escort lose the destroyer. |
| 9 | The Press | 4 | Shape, press and line | Four Lancer floods off three carriers ahead, against a hurt destroyer and three fighter wings. A 1-1-1 shape on a high line with the bomber press catches them far out; drop the line deep when they get through. The plain Zone ring loses. |
| 10 | Hold the Deck | 2 | The hunt: hold the deck, launch late | A spooling carrier far off, and the deck holds until you launch (#6901). Close with the destroyer, then send the Mauls: launched from the start they cross too much open space and arrive too thin; never launched, she jumps. From here on every lesson holds the deck. |
| 11 | Split Shields | 2 | Shield arcs and the pincer | A bulwark whose deep forward shields soak a straight run. A pincer from both flanks splits them. |
| 12 | Escort Run | 2 | Guarding a ship that isn't yours to fly | The Argus flies itself to a relay while bomber waves come for it from both sides. Fighters on it, hunt the bombers. |
| 13 | Slingshot | 2 | Gravity as a drive | A gate past a planet closes at 4:50. A destroyer with no wings: only a route round the rim gets there. |
| 14 | Into the Rift | 3 | Fog and scouts | Two cruisers and a bulwark posted round a relay in a rift, mines across its mouth. The scouts wait at the start until sent. |
| 15 | Hold the Lane | 4 | The interdictor | A destroyer at half hull, two waves of three through the lane. The interdictor on its mouth drags them out torn and dazed. |
| 16 | Guns or Land | 4 | Rake vs ships | Two bulwarks and a cruiser over a small base, a short clock. Their shields outlast it; the base doesn't. Rake. |
| 17 | Last Stand | 5 | Focus fire and broadsides | A hurt flagship, three cruisers and bomber waves, three minutes until relief. Break the gun line one cruiser at a time. |

**Defense** is two wing orders (`src/sim/plays.ts`, `WingOrder` in `world.ts`). Bombers keep doing what they were doing
under both.

- **Zone** (U) is a field, not a region with an edge: think of an electron's probability cloud. Each fighter wing puts
  out coverage that falls off from an anchor placed off the flagship, in a lobe stretched along the threat axis (the
  bearing to the nearest enemy ship). Its reach is what the wing can do: gun range plus what its speed covers in its
  reaction time (`ZONE`; a wing going harder reacts sooner). `coverage(world, side, x, z)` adds the lobes up, so overlaps are
  strong and a seam is the thin gap between two. A wing's chance of picking an enemy up grows with the coverage where
  that enemy is: sure and fast in the thick of it, and at an edge or in a seam it can slip through. It works blind. The
  table shows each field as a faint glow.
- **Man** (I): each fighter wing shadows one enemy wing, bombers first; once its side can't see that wing (or it is
  gone) it holds a zone where it is.
- **The shape** (`src/sim/shape.ts`), set at the Table and carried on a card, puts Zone in bands down the threat
  axis, the soccer way. A formation number (`2-1`, `1-2`, `1-1-1`; none is the old ring) puts wings in the back,
  middle and front bands (`BAND`); the **line** (deep, mid, high; **-** and **=** in battle) moves every band nearer
  or further. High catches them early and leaves space behind it: against a bomber flood fanning in from three
  carriers, a high `1-1-1` loses the carrier where a deep one keeps it. **Press triggers** send a band's wing to
  man-mark for `PRESS.len` s and then back to its band: a bomber in its band, an enemy wing there alone, a flight just
  off their carrier's deck. The **danger man** (an interceptor if you have one) marks their bombers all the time
  while the rest hold the shape. No shape and a mid line is the old Zone, to the tick.

How much each idea matters, from the intended play against the obvious wrong one over four seeds: Draw It, Hold the
Zone and Shadow are won by their move and lost, in that order, by the plain torpedo run, by calling Man over and over, and by Zone;
Hold the Deck is won by closing and then launching (about 205 s) and lost by launching at once or never;
the pincer wins Split Shields (in about 175 s, the close-in included) where torpedo runs take 230 s or lose; the escort, the rake and the last stand
are lost without their move. Round the rim reaches the Slingshot gate at 268 s of 290; straight through and wide round
are both still short when it closes. Into the Rift with the scouts never sent is lost, and so is Hold the Lane with the
interdictor fighting in the gun line.

## The battle, minute to minute

1. **Drop in.** The fleet comes out of hyperspace over a world. The Liberation has a bastion in orbit, a cruiser, a carrier
   and corvettes, and a lane off to the south that will bring more in 80 s.
2. **Read.** The comms crackle; the Liberation launches. Spend focus on Foresight early to see what its admiral will do.
3. **Call plays.** Each order spends 1 s on the radio, drawn on the table at once. Press X and drag onto the carrier: two arms swing round its flanks, wait for each other, then run in
   together and split its shields (or draw the two arms yourself with right-drags). Meanwhile send the interdictor to the lane (Shift+G), broadside the cruiser (B).
4. **Juggle.** Bombers run dry and come home to rearm. A Lumidian bomber wing goes for your flagship: grab your escorts
   and screen (R). The reinforcements arrive: on top of your interdictor, shields down, if you got it there in time.
5. **Choose the land.** Once the bastion breaks, rake the world (V). A zealot admiral throws its hulls into your fire
   to save its people; a pragmatist forgets the land and turns every gun on your flagship. Raking means your guns are
   not on their ships. Choose the moment.
6. **Win or lose.** The base burns, or every Lumidian hull breaks, or your flagship goes, or the clock (8 min) runs out and
   the Liberation evacuates.

## Progression

| Stage | You command | What it adds | State |
| --- | --- | --- | --- |
| Quick battle | One destroyer, an interdictor, six wings | The whole battle loop | **Built** |
| Campaign: Chase to the Core | The same fleet down a chain of five systems | Phases, two clocks, the jump spool and the kite, the race between systems | **Built (first cut)** |
| Campaign: more chases | The same, with other chains | New Lumidian hulls (a battlecarrier), new craft for you (drone swarms). Built: boarding, a bonus mission in the middle (a convoy raid or a rescue, `src/chase/mission.ts`) | Next |
| Drawn plays | Routes you draw on the table | Right-drag a route for the picked wings; Shift adds an arm that strikes with the last | **Built** |
| The Table (playbook) | Your own plays | A drawn play kept as a card (its arms by role, from the target's bow), four in your hand, a drill to test it, and the debrief to keep what you sketched live. A card is a codeword: it lands in 0.5 s, a sketch in 1 s | **Built** |
| Earned plays | Your own plays | Four plays to start; each level won opens the play or shape it taught, shown as a card on the debrief and locked on the Table until then | **Built** |
| Levels | One idea per battle | Seventeen short battles, each with the line it teaches; a fleet with no orders loses every one | **Built** |
| Armada | A dreadnought, three destroyers with captains, its own wings | The fractal: plays and doctrines now go to captains, who call plays for their own wings | **Built (quick battle)** |
| Theater | The fleet, two destroyers, the interdictor and a sensor ship, over a whole star system | Fog of war, gravity wells, rifts and heat shear, scouts, pings, mines, strongpoints and supply, box select and a minimap | **Built (first cut)** |
| Admiral | Several armadas over a sector | One level further: campaign plays (a pincer of two fleets on one system, a feint on a mine), battles you can fight or let your captains settle by doctrine | Later |

## The fractal

The same five words at every level: **target, play, how hard (doctrine), formation, approach.**

- A **wing** takes them from you (quick battle) or from its captain (Armada).
- A **ship** takes them from you (the flagship's orders) or from its admiral. A captain AI turns a ship's doctrine into
  plays for its wings: press means pincers and torpedo runs on its focus, steady means hammer and anvil, shield means
  screen its charge. `captain` in `src/sim/ai.ts`.
- A **fleet** (the Armada) takes the same plays from you: a pincer of destroyers swings two ships round the flanks
  (`runFleetPlay`). The Liberation admiral runs the same code on its side.
- An **armada of armadas** (Admiral) is the next level: a campaign's systems become plays too.

## The chase (the campaign)

The strategy is time: catch them before they get where they're going.

- **A system is phases**: picket, the line, the anchorage. What you leave alive falls back to the next one; a picket
  that gets away starts the jump bar early; a fast picket finds the line not set up.
- **Two clocks** run through them: patch (shields, then hull and engines, the drive last) and reinforce.
- **Three endings**: caught cuts a system out of the chain, crippled carries the damage on, escaped adds to their rally.
- **A bonus mission**, once, after the second system: a convoy raid (their rally slows) or a rescue (a destroyer joins
  you), for a watch of their rally. Skip it and the timing is the old one.
- **The race** between systems: your refit is fast then slow, and slower the deeper you are; their rally has no
  ceiling. The screen marks where waiting stops paying.
- **Hands count**: a plain commander loses a late anchorage that stern strikes on the drive still win
  (`test/chase.test.ts`).

## Modes

| Mode | Shape | Notes |
| --- | --- | --- |
| Solo campaign | Chase to the Core, then more | Built: one chase |
| Co-op campaign | Each player a destroyer under one dreadnought (the host), or each on their own front of the chase | The Armada is already this battle: each destroyer a seat. A bonus mission mid-campaign, an end battle at the end |
| Co-op battle | Two to four players against the Liberation | Quick battle with seats |
| Versus | Duskwing Fleet against Lumidian Liberation | The Liberation gets its own playbook: hit and run, decoys, suicide rams, hiding in the planet's shadow |

Multiplayer is lockstep: orders are tiny (a play id, a target id, a tick) and the sim is seeded, so every page runs
the same battle. The eqosys sign-in and Qollab party are already wired by the starter (`src/eqosys.ts`). An empty seat
is played by `autoCommander`.

## Look and feel

Grounded naval sci-fi: silent heavy hulls, point-defence cannons that hose tracer streams at incoming torpedoes,
torpedoes with long bright drive plumes, flak bursting round bombers, and a huge capital-ship furball over a world
whose surface lights up where it is raked. The bridge is cold and quiet: glass panels, a fixed-width clock, terse
comms. Two looks (`L`): **holo** (the tactical table in wireframe, the default) and **cinema** (lit hulls on black). The
camera rides your flagship and looks out from it; a pan moves where it sits from the ship.

## Taste calls

The owner picked these on 2026-11-23; each other option is kept here in case one is worth trying later.

| Call | Picked | The others |
| --- | --- | --- |
| T1 The view | **Holo table** (the default look; L switches to cinema) | cinema · the bridge window · split |
| T2 Pace | **Real-time, no pause** (speed up is still there: 1x, 2x, 4x) | pause allowed · slow while a card is held · command points |
| T3 Names | **The Duskwing Fleet vs the Lumidian Liberation** | Concord Navy vs Free Rim · Hegemony vs Kindred · Ascendancy vs Lantern Clans |
| T4 Your hull | **Wedge** | dagger · spine and hammerhead · twin-tower arrowhead |
| T5 Fire colours | **White-blue vs orange** | amber vs cyan · plain yellow tracer |
| T6 Gifts | **Three: Foresight, Fleet Trance, Command Voice** | Foresight only · Trance only · two |
| T7 Calling plays | **Card bar**, plus drawing routes on the table (the owner: "something cool to being able to draw the plays out too") | radial menu · coach's binder |
| T8 Camera | **Ride the flagship** in the older battles; **angled RTS** in the Theater (the owner, later the same day) | straight down · auto-director |

The code still keeps the sides' ids as `navy` and `rim`; only the words changed.

## Balance today (a climb, not settled)

`autoCommander` (a by-the-book player) wins most quick battles it is given (68 to 77 of 80, by their captain's temper:
README, "The hunt"); a fleet with no orders loses every one.
Hangars hold spare craft (`Ship.reserve`): a wing wiped out is rebuilt from them 20 s later, so the Liberation's carriers keep
launching and your own spares are a campaign resource that refits buy back. Over 12 seeds, autoCommander calling one
play all battle: every play wins, each at a different cost. Feint is fastest (4:07) with the most hull left (67%),
torpedo run lands the most torpedoes (68) at 4:22, hammer and anvil and pincer are slow (5:16, 5:38) but split shields
more, and hunt keeps the flagship safest (75%) by killing their bombers. Numbers live in `HULL`, `CRAFT` and `TORP` at
the top of `src/sim/world.ts`, and the spares in `src/sim/scenarios.ts`.
