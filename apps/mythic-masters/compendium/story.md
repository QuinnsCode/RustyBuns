# Story and people

What the story data (`content/story.json`, read in by `facts.ts`) leaves to be put in one place.

## The Book
`lore` · also: Eldritch Compendium, what the Book really is, voice, talking book, narrator, contacts · see: docs/MARGIN-NOTES.md, src/demand.ts · ruled: 2026-11-10

A possessed book that wants the earth's cryptids, and asks like a mob boss keeping accounts: numbered items, receipts, no thanks. There is no wizard. Its secret: an eldritch being passed over the earth, and the magic in the land is what it dropped. The Book is that being's contacts list, and each region's boss is a name in it. Every line may only hint, until all eight northern bosses are beaten; then one scene says so and its title reads *Contacts*. Nobody else in the game knows: every faction's theory is wrong.

## You, the bearer
`person` · also: player, main character, hero, who you play · see: src/world/bearer.ts, src/world/bearer-dress.ts

A slouched, long-limbed hiker: yellow rain jacket, blue bell-bottoms, big sneakers, a green pack with a lamp that stays lit, a red mop of hair over a face in shadow with two ember eyes. The Book is in one hand. You have no name. The Office calls you Subject, the Institute Carrier, the Lamplighters Bearer, the Underkin Upstairs and the Deepcut Company Claimant.

## How it begins
`story` · also: opening, intro, abduction, how you got here, woke up in the woods, first scene, Tape 1 · see: content/intro.json, src/saucer.ts

You come to in a chair in a flying saucer. Two greys panic: they took the wrong human. They put you under again, set you down in the Pine Barrens and hand you the Book. Your woods are full of cryptids, they say, and something is waking them; catch them all or it wakes the whole way. Then something frightens them off. You wake alone with the Book on your chest. It opens, says the job, and lets you take three of five creatures: {starters}.

## The greys
`person` · also: aliens, saucer, UFO, little grey men · see: content/intro.json, src/saucer.ts, docs/MARGIN-NOTES.md

Two of them, straight-faced standing still and silly the moment they run. They fled the forces around the Book, not the Book itself. They leave in the opening and are not met again yet: a return at Roswell is written down as an idea.

## Gary
`person` · also: documentary, tapes, cameraman, found footage · see: content/story.json, src/world/view.ts#GARY, src/casefile.ts

He is making a documentary. On your first night he walks the lit path with you, tells you the rule, sees something he has never had a proper look at and goes off after it. You don't see him again. After that he is the voice on the tapes you find, always one region ahead and always just missing the shot. In a creature's first scene he is the one who asks "Are we alright?" Meeting him in person, at Fouke in region 8, is written but not built. Who he is, the game does not say.

## How it ends today
`story` · also: ending, finale, last scene, reveal · see: content/book.json, src/journey.ts#contacted

When all eight northern bosses are beaten, the Book says it outright: "Not a list of monsters. A list of friends. Mine. They stopped answering. You did not catch them. You called them. And they came." Its title now reads *Contacts*. Ask what happens now and it says, "Now I make some calls." There is no scene after that one. Region 9 opens the road south, and nothing finishes it yet.

## The rival ladder
`story` · also: People Who Want Me, rivals, rungs, favours, tips · see: src/ladder.ts, content/ladder.json, docs/LADDER.md

The Book's list of everyone who wants it, feeblest first: eight rungs, one a region. Two quarrelling groups stand on each and you beat one leader. Tell one side something about the other first, and the other's team is a creature shorter. If you then beat the side you told on, the side you told owes you a favour. The last fight, against the Deepcut Company, starts with six creatures, and each favour takes one away.

## The Underkin
`person` · also: cave folk, Granny Tallow, under the ground · see: docs/UNDERGROUND.md, content/under-roads.json

Cave folk who have hidden cryptids in the dark for as long as there have been caves. Pale, soft-spoken, good with knots, candles and echoes, and friendly to anyone who knocks first. They give each cryptid a house name. They call you Upstairs.

## The Deepcut Company
`person` · also: mining company, Orrin Slake, Foreman Grist, villains · see: docs/UNDERGROUND.md, content/under-roads.json

A mining outfit buying the caves out from under the Underkin, to clear the cryptids off a humming seam. Clean hard hats, clipboards, polite on the phone. Site Director Orrin Slake is a voice on a loudspeaker, Foreman Ancel Grist runs the crews and Dr. Hesper Lusk runs the Assay. They call a cryptid overburden, and you Claimant.

## Under the ground
`place` · also: caves, underground, under-roads, pens, great room · see: src/world/caves.ts, src/under-roads.ts, docs/UNDERGROUND.md

Each region with a trail has a cave, with a tape in its deepest room. In the first eight a Deepcut crew holds that room, with cryptids in a pen: win the team fight and they go free. The Underkin's under-roads join the caves. In region 8 a rope hangs at the back of the show cave, and behind it is the world under the world.

## The world under the world
`place` · also: inner world, geode, hollow earth, underground forest · see: src/world/inner.ts, content/inner.json

Behind the rope in the Ozarks' show cave, once its tape is found: a crystal room, a ledge, a forest under a hole in the roof, a river, a beach with no sea and a town of lamps. Three lamps to light, a tape, and beasts to meet.

## The road south
`place` · also: far south, across the sea, southern islands, later regions, level lock, after region nine, regions 10 to 16, gates · see: docs/ROAD-SOUTH.md, src/world/world.ts#GATES

Past the Valley of Mexico the world opens by who walks with you, never by your level. Yucatán, Central America, the Caribbean, the Amazon and the pampas need a swimmer; the high Andes need a flier. The {regions.far} regions there are built, but have only strong wild ones: no trail, no keepers, no boss, nothing to bind. Towns, bosses and a gate for diggers are a plan. The other {regions.soon} regions are coming soon.

## The landmarks of the Valley of Mexico
`place` · also: pyramid, Tula warriors, Cuicuilco, Xochimilco, monarch butterflies, region 9 · see: src/world/props.ts, README.md

Each stands once, by its own stone, at its real size: Tula's four stone warriors, 4.6 m tall; the round pyramid of Cuicuilco, 110 m across, under Xitle's lava; two canals at Xochimilco with a painted boat and wild axolotls; and three firs full of monarch butterflies at Cerro Pelón.
