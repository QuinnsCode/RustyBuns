# Under the ground: the Underkin and the Deepcut Company

Two more groups want the cryptids, and both live below the trail. The Underkin are cave folk who have hidden
cryptids in the dark for as long as there have been caves. The Deepcut Company is a mining outfit that is buying
the caves out from under them, clearing every cryptid it finds there and testing the ones it keeps. The bearer is the
first person from up top who can go down, fight a Deepcut team and come back up with the Book.

This page is the bible for both: who they are, what they want, where they stand in each region's cave
(`src/world/caves.ts`, one per playable region) and how they cross the three factions and the eight societies. The
per-cryptid papers that carry their story are in `content/lore/<id>.json` (shape: `src/lore/corpus.ts`), and
`bun scripts/lore.ts` scores the corpus in [LORE.md](LORE.md). The owner said yes to the under-roads
(#7701): each cave's last room is played (`src/under-roads.ts`, words in `content/under-roads.json`). The rest here is still an idea.

Nothing here says what the Book is, or what the seam is. Both are the owner's to write.

## Who they are

| | The Underkin | The Deepcut Company |
| --- | --- | --- |
| id | `underkin` | `deepcut` |
| What they are | Cave folk: a few hundred families in worked-out mines, lava tubes, sinkholes and show caves, joined by the under-roads. Pale, soft-spoken, short-sighted in daylight, good with knots, candles and echoes. Friendly to anyone who knocks first. | A mining and "reclamation" company with leases on every cave on the road and a head office nobody has found. Clean hard hats, clipboards, sedative darts, blasting charges. Polite on the phone. |
| What they do with a cryptid | Hide it, feed it, give it a house name and walk it down the under-roads to a place nobody leases. | Clear it, pen it, assay it. A cleared cave is a cave you can lease. |
| What they call a cryptid | By its house name ("Old Cinders", "the Weeping One", "Tall Aunt") | Overburden: the mining word for what you dig away to reach the ore |
| What they call you | Upstairs | Claimant |
| What they call the others | The suits (Office), the counters (Institute), the lamp people (Lamplighters), the company (Deepcut) | Tenants (Office), clients (Institute), trespassers (Lamplighters), squatters (Underkin) |
| Their theory of the Book (wrong) | A door that forgot which side it is on. | A claim: a deed to everything that lives under the ground, filed before the company's. |
| People | Granny Tallow (candle-maker, keeps the count of who is safe), Burr (a runner, twelve, knows every road), Mossback Ode (keeper of the road songs, blind and proud of it), the Wicks (a family of lamp-trimmers who switch sides once) | Site Director Orrin Slake (a voice on the tannoy: "Surface"), Foreman Ancel Grist (runs the clearance crews, chews nothing, says less), Dr. Hesper Lusk (runs the Assay; asks questions she already knows the answer to), Pruitt (a surveyor who keeps a second map) |
| No | No weapons. They have candles, nets, knots and the dark. | No firearms and no gore. The harm is pens, cold, sedative, silence and blasting; a cull is a line on a form ("cleared: 4"). Never played for laughs. |

### How they talk

The Underkin talk the way they sing: short lines, lots of "we", counts kept on fingers, every cryptid by its house
name. Their papers are **songs** (a road song is a route; a counting song is who is safe and where).

The Deepcut Company talks like a site safety sign. Short sentences, passive when it hurts ("Four units were
cleared."), every cryptid a number with a seam code. Their papers are **memos**: clearance orders, lease notices,
assay sheets, shift reports. The comedy the Office has is gone here; this is the cold room the Institute never
quite builds.

## What Deepcut is after: the seam

Wherever a cryptid dens, there is a seam under it: a thin bright vein in the rock that hums when you put your ear to
it. Deepcut calls it **the bright seam** and wants it. A cryptid on a seam is "overburden", so it is cleared first.
The ones Dr. Lusk keeps go to **the Assay**, where she tests what the seam does to a living thing.

The Underkin call the seam "the warm" and sleep against it. They think it is why the cryptids come to the caves.

What the seam is, why it hums and what it has to do with the Book are the owner's. The papers only show the hum,
the warmth, and that the Book's pages get warm near it.

## The caves, region by region

Each playable region has one cave (`THEMES` in `src/world/caves.ts`). In the story each is a place the two groups
hold or fight over, and the bearer's visit changes who holds it.

| Region | Cave (game) | Real place it borrows from | Who holds it | What is there |
| --- | --- | --- | --- | --- |
| 1 Pine Barrens | The old bog-iron mine | The bog-iron diggings of Batsto and Martha furnace | Underkin, thinly | The first Underkin house: Granny Tallow's candle shop. A Deepcut surveyor's stake at the mouth. The Jersey Devil's old roost, empty since 1909. |
| 2 Appalachian hollows | The played-out coal seam | West Virginia's worked-out drift mines | Deepcut | **Seam 2.** The first clearance site. Carts on the rails go down full of sedative and come up full of crates. The Flatwoods glow is a Deepcut lamp tower. |
| 3 Great North Woods | The talus cave | The boulder caves of the Upper Peninsula and Maine | Underkin | The Weeping House, where the squonks are hidden. The Underkin save their tears in jars so Deepcut's dogs cannot follow the smell. |
| 4 Pacific Northwest | The lava tube | Ape Cave on Mount St. Helens, named for the 1924 Ape Canyon tale | Contested | The longest under-road on the coast. Deepcut has blasted the lower tube shut; the Underkin have the upper. Tall Aunt (a Sasquatch) holds the skylight. |
| 5 Great Lakes | The sea cave and the wreck | Mackinac Island's Skull Cave and the lake wrecks | Ship Graveyards and Underkin | The wreck in the cave carried Deepcut's first cargo, and the wreck-keepers kept it down. Champ's young come in under the wreck to sleep. |
| 6 Southwest desert | The slot canyon mine | Carlsbad Caverns and the desert's dead silver mines | Deepcut, heavily | **The Assay.** Dr. Lusk's labs, under the same rock as the Office's Annex 9. The chupacabras in the pens are the reason the Office's cages are always "in transfer". |
| 7 Bayou | The drowned sinkhole | Louisiana's salt domes, Avery Island and Lake Peigneur | Contested, flooded | Deepcut drilled into a salt dome and the lake came in on top of them. The Underkin ride the flood in pirogues; the Lamp-Oil Merchants keep the lamps in the sinkhole burning. |
| 8 Ozarks | The show cave | Missouri's show caves (Marvel Cave, Meramec Caverns) | Deepcut, open to tourists | **The head office's front door.** Guided tours by day, clearance crews by night. The under-roads south start behind the "No Entry" rope. The Ozark Howler is kept in the last chamber, for the tours to hear. |

### The south

The three factions stop at the Ozarks (docs/FACTIONS.md, "The south"). The under-roads do not. Deepcut's big works
are south and over the sea, where nobody follows the Book: the Grootslang's diamond hole in the Richtersveld, the
death-worm dunes of the Gobi, the Mapinguari's forest over the Amazon's limestone. The Underkin's longest road runs
behind the show cave and comes up in the south, so a southern trail (#4317) can start under the ground.

## Where they cross the others

| Group | The Underkin | The Deepcut Company |
| --- | --- | --- |
| The Office | The suits seal cave mouths with tape; the Underkin use the other door. Agent Quist found an Underkin candle in Annex 9 and kept it. | Deepcut built Annex 9 under lease. Section Chief Brandt signs the leases. "In transfer" on an Office form means "sent to the Assay". |
| The Institute | Toby Reyes leaves spare rations at cave mouths; the Underkin call him "the counter who feeds". | Ms. Carrow's grant has a second funder, and it is Deepcut. Reagent 12 is made in the Assay. Dr. Vale does not know, and finds out at Meteor Crater. |
| The Lamplighters | Allies. The lamps stop at the Ozarks and the candles take over. Wren Ashby and Granny Tallow trade lamp oil for knots. | Wren calls them "the quiet ones". The Annex raid (lamplighters.6) finds Deepcut crates, not Office cages, behind the second door. |
| Salt and Ember | The cooks' back-door plates feed the cryptids the Underkin cannot reach. | Deepcut starves a cave out before it clears it. The cooks notice the plates come back full. |
| Bell-Founders | Mossback Ode can hum every bell. | The waking bell was never rung. It was a Deepcut blast at Seam 2, at the bell's own note. |
| Ice-Cutters | They store the cold blocks for the Underkin's sick ones. | Deepcut buys blocks "with something frozen inside", and pays double. |
| Wild Comb | Sleepy honey goes down the under-roads for frightened cryptids. | Deepcut raids the wild combs for the Assay's sedative. |
| Ship Graveyards | Old friends: the wreck in the sea cave is a shared house. | Deepcut wants the first cargo back up. The wreck-keepers will not say what it was. |
| Long Shadow | The wrong-way hours are when the Underkin move cryptids. | Deepcut blasts in the wrong-way hours, so nobody hears. |
| Lamp-Oil | They keep the drowned sinkhole lit for the pirogues. | Deepcut buys oil by the drum and pays in company scrip. |
| Unmarked Trains | They carry Underkin passengers in the last car. | They have refused Deepcut's "humming cargo" twice. The third time, a train goes missing. |

## The thread the bearer walks

The arc is **The under-roads** in `content/story.json` (sub, built): one beat in each playable region's cave, in road
order. Each cave visit is a rescue or a lease broken: you go down, beat a Deepcut team at the bottom, and the
Underkin take the cryptids in the pens down the road. What the bearer finds in the caves fills the per-cryptid papers:
a clearance order with a house name crossed out, an assay sheet, a counting song with one more name in it.

## Making more of it

- A cryptid's papers: `content/lore/<id>.json`. At least three papers from three groups, one real tale with its
  sources, a tie to the Underkin or Deepcut, and two Commons pictures. That is 10 of 10 on the climb.
- `bun scripts/lore.ts` checks every file and writes [LORE.md](LORE.md); `--photos` fills each picture's credit from
  Commons and refuses a licence we may not show; `--fetch <dir>` saves the pictures to look at (never committed).
- Never name a commercial game, its characters or its studio. Never give a sacred being a paper that makes it a
  fighter or a specimen (the dossier's *Sacred* line says which).
