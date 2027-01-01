# What the owner has decided

Each with its date. A later one beats an earlier one.

## The battle is being started over
`ruling` · also: rethink, redesign, is the gameplay final, what is changing, new battle, reset · see: DESIGN.md · ruled: 2026-12-30

The owner is rethinking the whole battle and will explain the new one themself. Until then nobody builds towards a guess: not the plasma economy, not more calls for Alkatra. The approved ships don't go into battles, and the phone layouts wait. What the entries here say about battles is what plays today.

## Ships as you can afford
`ruling` · also: ship limit, cap, how many ships, out of fuel, dry wings · see: DESIGN.md · ruled: 2026-12-30

For the new battle: no fixed cap on ships, only what your resources can build. A wing out of fuel becomes a sentry: easy picking if the enemy finds it, refuelled and back with you if you reach it first. Neither is built.

## Lost ships break into their own pieces
`ruling` · also: wreck, explosion, generic debris · see: src/view/wreck.ts · ruled: 2026-12-30

Yes, for both sides. Pieces come from the ship's own hull and look like real breakage, not plain squares.

## The taste picks
`ruling` · also: view, pace, pause, names, shape of our ships, fire colours, camera, settled · see: DESIGN.md · ruled: 2026-11-23

Holo table by default, real time with no pause, the wedge hull, white-blue against orange, three gifts, a card bar plus drawing on the table, and a camera that rides the flagship. DESIGN.md keeps the options that lost.

## The title
`ruling` · also: name of the game, Chase to the Core, full title · see: DESIGN.md · ruled: 2026-11-29

"Fleet Commander: Chase to the Core". "Fleet Commander" alone means the battle system: drawing plays and calling them.

## Symbols, not words, on screen
`ruling` · also: UI, HUD, text on screen, icons, buttons, menu, how much text, interface · see: src/view/hud.ts, DESIGN.md · ruled: 2026-11-29

Controls are symbol buttons, and the screen carries no more than a short line under a picture.

## Units first, controls when you pick something
`ruling` · also: empty screen, bare, hidden UI, select, show don't say, few resources · see: DESIGN.md · ruled: 2026-12-26

At rest the screen is ships and one thin strip. Controls appear when the player selects something. Show it, don't say it.

## Three craft to start, one new thing a level
`ruling` · also: teaching, beginners, only three types of fighter, learning curve, order of levels, tutorial design · see: src/sim/levels.ts, DESIGN.md · ruled: 2026-11-29

Levels start with Dart, Maul and Warden against Hornet, Lancer and Shrike, and each adds one new thing.

## Desktop first, phone second
`ruling` · also: mobile, which device, web · see: DESIGN.md · ruled: 2026-11-29

Desktop and web come first. The phone stays playable but comes second.

## Names of the systems, ranks and people
`ruling` · also: rename, Pyre, Vael, Hollow, Orla Dane, rebel captains' names, old names · see: src/chase/campaign.ts#CHAIN, src/names.ts · ruled: 2026-12-02

The systems are Alkatra, Byrne, Corvanth, Datrino and Evercore. The ranks are Recruit, Strategist, Officer, Leader and Commander. The drill instructor is Chief Oorla Dayne, and the Liberation's leader is the Vox of Lumaria. All of that is in the game. Before, three systems were Pyre, Vael and Hollow, she was Orla Dane and the Vox was the Speaker. Isra Venn stays; the other four rebel captains still need new names. "The Core" is the place the chase runs to; the system there is Evercore.

## The hunt
`ruling` · also: why hold the fighters, who is hunting whom, launch decision, why wait to launch · see: DESIGN.md, src/sim/world.ts#EXPOSE · ruled: 2026-12-02

We are the hunters. They launch to hold us off while their jump charges. When to launch is the decision, because a wave is more exposed the further it flies. It replaced a ruling that both sides launch at the start.

## Supply is the economy
`ruling` · also: why no mining, why tenders, production, economy decision · see: DESIGN.md · ruled: 2026-12-09

The owner asked for production, so carriers and the flagship build wings from supply, and the supply line you have to guard is the economy. It replaced "no economy" of 2026-12-02.

## Who you are in a battle
`ruling` · also: officer, promotion, are we the Commander, role, dare · see: DESIGN.md · ruled: 2026-12-25

You are an officer on the bridge. The Commander gives one order a battle; you do it your way and earn promotion on the result, the ships you bring home and one dare. Not built; most of the game still has you as the Commander.

## The war map
`ruling` · also: hexes, strategy layer, fuel and metal, research, conquer, campaign map · see: DESIGN.md · ruled: 2026-12-25

A map of a thousand hexes or more, in turns, each hex a battle fought live. Two resources, fuel and metal. Research unlocks abilities, and three go into a battle. Not built, and the owner may change it with the new battle.

## The weapon at the Core
`ruling` · also: secret weapon, why they run to the Core, endless power, what are they building · see: DESIGN.md · ruled: 2026-12-25

The Liberation's secret is a power source that never runs out. It would end the Duskwing's hold on the galaxy's energy, and it could end worlds. No scene says so yet.

## How each side jumps
`ruling` · also: escape, spool, pin them, hyperspace · see: DESIGN.md · ruled: 2026-12-25

Liberation ships jump one by one after about 20 seconds, unless their drive is hit. The Duskwing jumps all together, beside the command carrier. For the war to come; not built.

## Over his right shoulder, never his face
`ruling` · also: camera in films, why can't we see him, show the Commander's face, point of view · see: src/cinema/watcher.ts, test/scenes.test.ts#BEHIND · ruled: 2026-12-24

You are the voice on the Commander's shoulder. The films see him from behind his right shoulder, whenever he is in frame, and never show his face. A test holds the hail and the other bridge scenes to it. The three career scenes still show your face and wait for the owner (#8672). Win, and he takes the armada; lose, and the ship goes up around you from the same place.

## Ships take a pounding
`ruling` · also: die too fast, tough, how long to sink, films · see: test/pounding.test.ts · ruled: 2026-12-24

In the films a ship is worn down properly before she burns: shield, then plating, then a hit on something vital. Rocks break up like rocks. It was said of the films, not of the battle's balance.

## Storyboards before a render
`ruling` · also: approve a film, render, stills first, how do films get made · see: src/cinema/staging.ts · ruled: 2026-12-24

No film is rendered in full until the owner has approved its stills, one a shot, with the line under each. Fewer, longer shots. The gun and its target share a frame.

## The Alkatra film is final
`ruling` · also: finished film, change Alkatra, script, more realism, realistic · see: scenes/alkatra.json · ruled: 2026-12-30

Its script and staging are final. More realism is still wanted, in it and in Byrne: the owner said both "were fine they just need more and more realism". The plan is on #8459. This is about the film, not the Alkatra battle.

## Byrne's sniper
`ruling` · also: stealth ship, ice, needle, camera shake, beacon, slug, hidden enemy · see: scenes/byrne.json · ruled: 2026-12-29

A slow, dark ship that drifts in the ice and slings heavy slugs round gravity, hard to trace back. The slug goes through a shield like a needle through a finger. No lights on her, no beacon and no shaking camera: a big hit is shown by its precision and what it leaves.

## Square guns, no bells
`ruling` · also: barrels, muzzle, turret design, gun look, recoil, steam, flared · see: src/view/sheets.ts · ruled: 2026-12-26

Guns look like something a yard would find easy to build: square, industrial, high tech but worn. No flared or bell-shaped tips on either side. They recoil and then vent steam; the cannon kicks hardest. Each is shaped by how the real thing works.

## Wear is the same for both sides
`ruling` · also: rust, shiny, dirty, scratches, texture, paint, hot rods, surface · see: src/view/sheets.ts · ruled: 2026-12-26

Not very rusty, and not shiny metal: plasma burns, sun and cosmic rays. Both sides wear alike, with soft, natural edges, never jagged. The rebels are rustier, but they are hot rods and not to be underestimated.

## Guns against small craft
`ruling` · also: anti-fighter, close-in, slag, defend a big ship · see: DESIGN.md · ruled: 2026-12-26

Big ships carry two small kinds besides their main guns: slag throwers that spray wide against craft, and close-in guns against missiles, rockets and craft. In the film models; not in the battle.

## Wedges sliced like a sandwich
`ruling` · also: command carrier design, destroyer design, new navy ships, armour, pods, turtle · see: DESIGN.md · ruled: 2026-12-27

Keep the old wedge. Slice it flat into a top and a bottom of armour, with the power, engine, crew and supply pods in the gap between. Sleek: thin edges, a sharp nose, low lines. An open-backed hull is not these ships.

## Searchlights and big guns
`ruling` · also: lamps, spotlight, light beam, bowl lights, oversized weapons · see: DESIGN.md · ruled: 2026-12-27

Each side is told apart by its lamps: the rebels one narrow, strong beam, the Duskwing four wide bowls, two above and two below. At some points of the war huge makeshift weapons are strapped to rockets.

## Rebels fly on stolen engines
`ruling` · also: engine colour, orange and blue flame, exhaust, overfed, blimp, bolted block · see: DESIGN.md · ruled: 2026-12-28

They steal the Duskwing's engine pods and overfeed them: an orange cone inside a smaller blue one. One or two to a ship, seldom more. The housings are square bolted blocks; nothing round like a blimp.

## The Hive is every rebel carrier
`ruling` · also: rebel carrier design, which carrier in films · see: src/view/sheets.ts · ruled: 2026-12-29

The Hive carrier is right for every film that has a rebel carrier.

## The station is not the command carrier
`ruling` · also: command center, replaced, mix up · see: src/names.ts · ruled: 2026-12-26

The command center and the command carrier are two different things. One never takes the other's place.

## The small craft are being redesigned
`ruling` · also: fighters look, wingcraft, new fighters, Slice, Strongback, Gate, Dragster · see: src/view/craft-sheets.ts · ruled: 2026-12-30

All of them, pictures first (#8501). Approved so far: the Duskwing's fighter, escort and bomber and the rebel fighter. The rebel escort and bomber wait for the owner's pick. No new craft goes into a battle or a film yet.

## Our own ships and names
`ruling` · also: copy, inspiration, borrowed, original, other games · see: DESIGN.md · ruled: 2026-11-23

Everything is our own: no borrowed names, ships or characters. Draw on a feeling, never on a known design, and never write down what something was inspired by.
