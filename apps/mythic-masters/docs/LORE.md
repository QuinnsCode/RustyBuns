# The lore corpus

<!-- Written by `bun scripts/lore.ts` from content/lore/*.json. Edit those, not this. -->

The papers the world has written about each cryptid: case files, field notes, radio logs, Underkin songs, Deepcut memos,
letters, clippings and the real tale, with pictures from Wikimedia Commons. Who the Underkin and the Deepcut Company are:
[UNDERGROUND.md](UNDERGROUND.md). The shape: `src/lore/corpus.ts`.

**Score: 1.27/10** over 79 cryptids (target 8). 10 have papers: 47 papers, 23 credited pictures.

Each cryptid gets two points for each of: 3 papers or more, 3 different groups writing, a real tale with its sources,
a tie to the Underkin or Deepcut, 2 credited pictures.

| Group | Papers |
| --- | --- |
| office | 5 |
| institute | 4 |
| lamplighters | 4 |
| underkin | 10 |
| deepcut | 11 |
| ship-graveyards | 1 |
| lamp-oil | 1 |
| gary | 1 |
| folk | 10 |

| Cryptid | Fate | Papers | Groups | Tale | Under | Pictures | Score |
| --- | --- | --- | --- | --- | --- | --- | --- |
| [Jersey Devil](#jersey-devil) | free | 5 | 5 | yes | yes | 3 | 10 |
| [Mothman](#mothman) | moved | 5 | 5 | yes | yes | 2 | 10 |
| Wampus Cat | | | | | | | 0 |
| Hodag | | | | | | | 0 |
| [Squonk](#squonk) | hidden | 5 | 5 | yes | yes | 2 | 10 |
| Hidebehind | | | | | | | 0 |
| Agropelter | | | | | | | 0 |
| [Sasquatch](#sasquatch) | free | 5 | 5 | yes | yes | 2 | 10 |
| [Champ](#champ) | hidden | 5 | 5 | yes | yes | 2 | 10 |
| [Chupacabra](#chupacabra) | penned | 5 | 5 | yes | yes | 3 | 10 |
| Jackalope | | | | | | | 0 |
| [Rougarou](#rougarou) | missing | 5 | 5 | yes | yes | 2 | 10 |
| [Ozark Howler](#ozark-howler) | penned | 5 | 5 | yes | yes | 3 | 10 |
| Ahuizotl | | | | | | | 0 |
| Cadejo | | | | | | | 0 |
| Mapinguari | | | | | | | 0 |
| Boitatá | | | | | | | 0 |
| Curupira | | | | | | | 0 |
| Lobizón | | | | | | | 0 |
| Camahueto | | | | | | | 0 |
| Sphinx | | | | | | | 0 |
| Sasabonsam | | | | | | | 0 |
| Ninki Nanka | | | | | | | 0 |
| Mokele-mbembe | | | | | | | 0 |
| Emela-ntouka | | | | | | | 0 |
| Kongamato | | | | | | | 0 |
| [Grootslang](#grootslang) | tested | 4 | 3 | yes | yes | 2 | 10 |
| Kelpie | | | | | | | 0 |
| Loch Ness Monster | | | | | | | 0 |
| Púca | | | | | | | 0 |
| Red Dragon | | | | | | | 0 |
| Afanc | | | | | | | 0 |
| Black Shuck | | | | | | | 0 |
| Lambton Worm | | | | | | | 0 |
| Troll | | | | | | | 0 |
| Yule Cat | | | | | | | 0 |
| Wolpertinger | | | | | | | 0 |
| Tatzelwurm | | | | | | | 0 |
| Tarasque | | | | | | | 0 |
| Beast of Gévaudan | | | | | | | 0 |
| Hydra | | | | | | | 0 |
| Minotaur | | | | | | | 0 |
| Chimera | | | | | | | 0 |
| Zmey | | | | | | | 0 |
| Leshy | | | | | | | 0 |
| Kappa | | | | | | | 0 |
| Nine-tailed Fox | | | | | | | 0 |
| Oni | | | | | | | 0 |
| Nue | | | | | | | 0 |
| Tengu | | | | | | | 0 |
| Raijū | | | | | | | 0 |
| Tanuki | | | | | | | 0 |
| Ushi-oni | | | | | | | 0 |
| Dokkaebi | | | | | | | 0 |
| Imugi | | | | | | | 0 |
| Qilin | | | | | | | 0 |
| Nian | | | | | | | 0 |
| Yeti | | | | | | | 0 |
| [Olgoi-khorkhoi](#olgoi-khorkhoi) | unknown | 3 | 3 | yes | yes | 2 | 10 |
| Manticore | | | | | | | 0 |
| Roc | | | | | | | 0 |
| Tikbalang | | | | | | | 0 |
| Bunyip | | | | | | | 0 |
| Ropen | | | | | | | 0 |
| Snallygaster | | | | | | | 0 |
| Flatwoods Monster | | | | | | | 0 |
| Beast of Bray Road | | | | | | | 0 |
| Teakettler | | | | | | | 0 |
| Splintercat | | | | | | | 0 |
| Fur-bearing Trout | | | | | | | 0 |
| Dover Demon | | | | | | | 0 |
| Loveland Frogman | | | | | | | 0 |
| Fresno Nightcrawler | | | | | | | 0 |
| Lizard Man of Scape Ore Swamp | | | | | | | 0 |
| Hoop Snake | | | | | | | 0 |
| Drop Bear | | | | | | | 0 |
| Krampus | | | | | | | 0 |
| Grýla | | | | | | | 0 |
| Kallikantzaros | | | | | | | 0 |

## Jersey Devil

<a id="jersey-devil"></a>Fate: **free**. Under the ground: Its old roost is the deepest room of the bog-iron mine. The Underkin keep it swept and empty, and say it still comes back to sleep when the furnaces would have been lit.

- **underkin**: They keep its roost in the bog-iron mine swept, and count it safe every frost.
- **deepcut**: Seam 1 lies under its roost. Pruitt put off its clearance and kept a second map.
- **office**: Asset 13, opened in 1909 and closed for lack of staff until Agent Quist reopened it.
- **gary**: Gary's first tapes are on its roofs at Leeds Point.

### The thirteenth child

*tale, South Jersey tellers (folk), 1735, and every winter since*

Mother Leeds of Leeds Point already had twelve children. When she found she was carrying a thirteenth she said, so the story goes, that this one could be the devil. It was born a plain baby, then changed in front of the midwives: a horse's head, bat wings, hooves and a forked tail. It beat its way up the chimney and into the pines. In one week of January 1909 people across South Jersey and Philadelphia found hoof tracks on snowy roofs, closed schools and mills, and sat up with shotguns.

Sources: James F. McCloy and Ray Miller Jr., The Jersey Devil (1976); Philadelphia and South Jersey newspapers, January 1909.

### Asset file 13, opened late

*file, Agent Pell (office), January 1909, reopened this year*

Asset 13. Category: winged. First report: 1735. Office response: 1909. Delay: 174 years. NOTE: The delay is within limits for a Category W asset. In January 1909 the Office sent one agent to Camden. He found tracks on a roof. He wrote, quote, tracks on a roof. The file then closed for lack of staff. Agent Quist reopened it this year. Agent Quist added a drawing. The drawing is not standard. The drawing stays in the file.

### Sweeping the roost

*song, Granny Tallow (underkin), Every first frost*

We sweep the roost on the first frost,
we leave the iron warm.
The Leeds child comes when the fires are lit,
though the fires went out in eighteen-forty-some.
We never saw it. We hear it land.
It folds itself like wet washing
and it cries like a kettle left on.
Count it safe. Count it one.
The company man put a stake at the door.
Burr pulled it up and we burned it for light.

### Survey note, Seam 1 (Batsto)

*memo, Pruitt, surveyor (deepcut), Spring, the first year of the lease*

Seam 1 is thin and shallow. Bog iron above, bright seam below at nine metres. The seam is warm to the hand. Overburden: one unit, winged, large, not present at survey. Squatters: one family, candles, uncooperative. Stake set at the mouth. Recommendation: low value, defer clearance. Second map attached for my own records. Do not file the second map.

### Tape 1, side B: the roof

*tape, Gary (gary), The week before you came*

Gary here. Okay. Leeds Point, night three. I found a barn with the tracks on the roof, just like the 1909 papers. Hooves, but in a line, like it walked up the slope. No ladder. No snow, so that is new. I am going up. I am... the shingles are warm. Why are they warm? Something just landed on the other side of the ridge. It is breathing like a kettle. Camera is rolling. Camera is... [tape runs on, hiss, then a long scream a long way off]

Pictures:

- The Philadelphia Post's drawing from the week of the sightings, January 1909 (art). [File:Jersey Devil Philadelphia Post 1909.jpg](https://commons.wikimedia.org/wiki/File:Jersey_Devil_Philadelphia_Post_1909.jpg): Philadelphia Newspaper, Public domain
- A survey drawing of the Leeds house at Leeds Point (place). [File:Japhet Leeds House, Moss Mill Road, Leeds Point, Atlantic County, NJ HABS NJ,1-LEEPO,1- (sheet 6 of 10).png](https://commons.wikimedia.org/wiki/File:Japhet_Leeds_House,_Moss_Mill_Road,_Leeds_Point,_Atlantic_County,_NJ_HABS_NJ,1-LEEPO,1-_(sheet_6_of_10).png): Unknown, Public domain
- Batsto, where the bog-iron furnace stood: the lake the iron was dug from (place). [File:The Batsto Village Lake.jpg](https://commons.wikimedia.org/wiki/File:The_Batsto_Village_Lake.jpg): Secretgem527, CC BY-SA 3.0

## Mothman

<a id="mothman"></a>Fate: **moved**. Under the ground: It nested in the old ammunition igloos by the TNT area until Deepcut opened Seam 2 under the hill. The Underkin walked it out along the river road the night the first charge went off.

- **deepcut**: Seam 2 runs under its nest by the TNT area. Grist's crews fired the charge and found the nest empty.
- **underkin**: Walked down the river road the night of the charge. House name: Old Brights.
- **office**: Agent Quist's off-the-record question, and the Deepcut locks on the igloos.
- **institute**: Its roost was in igloo 7 of the Institute's cold store until Ms. Carrow leased the igloo out.
- **bell-founders**: The Seam 2 charge went off at the waking bell's own note. The Bell-Founders think the bell was rung.

### The red eyes at the TNT area

*tale, Point Pleasant witnesses (folk), 15 November 1966 to December 1967*

Two young couples parked by the old wartime explosives works north of Point Pleasant, the TNT area, saw a grey man-shaped thing with folded wings and red eyes that glowed in their headlights. They drove off at speed and say it kept pace with the car. Over the next thirteen months more than a hundred people reported it along the Ohio River. On 15 December 1967 the Silver Bridge fell into the river at rush hour and forty-six people died. After that the sightings stopped, and the story has held the two things together ever since.

Sources: John A. Keel, The Mothman Prophecies (1975); Point Pleasant Register and Athens Messenger reports, November 1966.

### Off the record, Green Bank

*file, Agent Quist (office), The night after Form 9-C*

NOTE: This page is not for the file. The subject did not answer my question about the Mothman. The subject looked at the Book instead. I went to the igloos at McClintic alone. The igloos are empty. The doors are new. The locks say Deepcut. Agent Pell says the locks are a state matter. The locks are not a state matter. I took one candle stub from the floor. It smells of honey.

### Cold store, igloo 7, handover

*note, Dr. Imogen Vale (institute), Second season*

Igloo 7 is now leased to a second party for storage. Ms. Carrow arranged the lease. Our specimens move to igloos 1 to 4. Toby reports a hum from the floor of igloo 7 at night. The hum is at 41 cycles a second. Mothman roost material in igloo 7 is gone. NOTE: I did not authorize the removal. Ms. Carrow says the second party has a cleaning contract.

### Clearance order, Seam 2

*memo, Foreman Ancel Grist (deepcut), The spring the bell rang*

Seam 2. Charge at 0300, in the low hour. Overburden on the seam: one unit, winged, red-eyed, nesting. CAUTION: The unit tracks vehicles. Crews go on foot. Darts at 10 metres. Pen: cart 4. Result: charge fired. Seam opened. Unit not found. Nest still warm. Candle wax on the river path. Squatters suspected. Clearance of Seam 2 is complete without the unit.

### The river road

*song, Mossback Ode (underkin), Sung walking*

Down from the igloos, left at the bridge that fell,
keep the water on your hand and the eyes behind your back.
The Moth walks slow on the ground, it is shy of its feet,
it holds your shoulder like a coat on a hook.
Forty steps, and the company's thunder.
Sixty steps, and the hill shakes its hair.
We gave it the house name Old Brights.
Count it moved. Count it one. Do not say where.

Pictures:

- The steel Mothman statue in Point Pleasant, West Virginia (art). [File:Mothman Statue.jpg](https://commons.wikimedia.org/wiki/File:Mothman_Statue.jpg): Csassen13, CC0
- The Ohio River at Point Pleasant, where the Silver Bridge stood (place). [File:Silver and Point Pleasant Bridges aerial 2019.jpg](https://commons.wikimedia.org/wiki/File:Silver_and_Point_Pleasant_Bridges_aerial_2019.jpg): Antony-22, CC BY-SA 4.0

## Squonk

<a id="squonk"></a>Fate: **hidden**. Under the ground: The Weeping House in the talus cave. The Underkin hide the squonks there and save their tears in jars, so Deepcut's dogs cannot follow the smell.

- **underkin**: Seven squonks hidden in the Weeping House, their tears saved in jars.
- **deepcut**: Lost their trail at the jars. Dr. Lusk wants tears for the Assay.
- **institute**: Dr. Vale wants a live one for the field-guide protocol; Toby leaves rations instead.
- **lamplighters**: The tall tale is the Lamplighters' cover: nobody believes in a crying beast.

### The squonk, from the lumberwoods

*tale, William T. Cox (folk), 1910*

In the hemlock country of Pennsylvania lives the squonk, whose skin is so ill-fitting and so covered in warts and moles that it spends its life hiding and weeping. Hunters follow it by its trail of tears on frosty nights. A man named J. P. Wentling once caught one near Mont Alto by mimicking its cry and making it hop into a sack. On the walk home the sack went light. When he looked inside there was nothing but tears and bubbles. The squonk had wept itself away.

Sources: William T. Cox, Fearsome Creatures of the Lumberwoods (1910).

### Specimen sheet, squonk tears, sample 3

*note, Toby Reyes (institute), The field guide stop*

Sample 3. Squonk tears, 40 ml, from a jar at the talus cave mouth. The jar was not ours. Somebody labels them by hand: the Weeping One, Tuesday. Salt: high. Dr. Vale wants a live squonk for the protocol. I do not want a live squonk for the protocol. Squonks dissolve when you bag them. NOTE: I left two ration packs at the mouth. The packs were gone in the morning. A jar of honey was there instead.

### The counting at the Weeping House

*song, Granny Tallow (underkin), Every evening*

One for the Weeping One, two for her sister,
three for the small one that cried at the moon.
Jars on the shelf and the lids screwed tight,
the dogs on the ridge can smell sorrow a mile.
Never say ugly. Never hold up a mirror.
Say: you are lovely, and mean it, and blow out the light.
Count them hidden. Count them seven.

### Shift report: tracking dogs

*memo, Site office, Seam 3 (deepcut), Third week of the lease*

Dogs tracked a salt trail to the talus cave. The trail stopped at the mouth. Inside: shelves of sealed jars and one candle. The dogs would not go past the jars. Dr. Lusk requests six jars for the Assay. Tears dissolve the units when bagged. CAUTION: Do not bag. Sedate in place, then crate wet. Overburden count at Seam 3: estimated seven, not found.

### Radio log, Long Haul

*log, Old Dutch (lamplighters), A Thursday*

Long Haul to Sparrow. The camp tale holds. Repeat, the weeper is in the book of tales, so nobody up top believes in it. Good. Hand-off at the talus cave went fine. A kid with a candle took the jars. He says to tell Lamp One the company has dogs now. Out.

Pictures:

- Coert Du Bois's drawing of the squonk for Cox's Fearsome Creatures of the Lumberwoods (1910) (art). [File:Squonk.png](https://commons.wikimedia.org/wiki/File:Squonk.png): Coert Du Bois and by William T. Cox;, Public domain
- The squonk's page in Cox's 1910 book (art). [File:Fearsome Creatures of the Lumberwoods, with a Few Desert and Mountain Beasts (page 36 crop).jpg](https://commons.wikimedia.org/wiki/File:Fearsome_Creatures_of_the_Lumberwoods,_with_a_Few_Desert_and_Mountain_Beasts_(page_36_crop).jpg): William T. Cox / George Bishop Sudworth, Public domain

## Sasquatch

<a id="sasquatch"></a>Fate: **free**. Under the ground: The lava tube. Deepcut blasted the lower tube shut. The upper tube is the Underkin's, and Tall Aunt holds the skylight so nothing comes down it uninvited.

- **underkin**: Tall Aunt holds the lava tube's skylight; the Underkin bring her apples and never count her.
- **deepcut**: Seam 4 is sealed behind the lower tube because the crews will not face her.
- **lamplighters**: The ridge promise: if she is bound, the company walks into the upper tube.
- **office**: Deepcut offers the Office a recording in trade for a permit to the upper tube.

### Ape Canyon and Bluff Creek

*tale, Northwest loggers and miners (folk), 1924 and 1958*

In July 1924 a party of prospectors in a cabin on the east side of Mount St. Helens said tall hairy 'apes' pelted their roof with rocks through the night after one of them shot at a creature by a creek. The gorge was named Ape Canyon. In 1958 a road crew at Bluff Creek in northern California found huge human-shaped footprints around their bulldozer, and a newspaper called the maker Bigfoot. The older name, Sasquatch, came from J. W. Burns's articles of the 1920s, written from the Halkomelem word sásq'ets.

Sources: J. W. Burns, articles in Maclean's (1929); The Oregonian, July 1924 (the Ape Canyon reports); Humboldt Times, October 1958 (the Bluff Creek tracks).

### Notice: lower tube closed

*memo, Site Director Orrin Slake (deepcut), After the second rockfall*

The lower lava tube is closed by charge. Reason: rockfall. The rockfall was not caused by our charge. The rockfall was thrown. Crews report large overburden in the upper tube, two metres and over, on two legs. Crews report the overburden threw the rocks back. Crews will not go up. Clearance of the upper tube is deferred to a larger crew. Seam 4 stays sealed until then.

### Tall Aunt at the skylight

*song, Burr (underkin), Made up on the way, so it rhymes badly*

Tall Aunt sits where the roof fell in,
her feet in the tube and her head in the rain.
The company threw thunder, she threw it back,
and they ran down the tube and they sealed it with tin.
She does not come in. She does not go home.
She minds the hole for us. We bring her apples.
Count her free. She is nobody's to count.

### Why the road west is shut

*log, Wren Ashby (lamplighters), Before Lake Champlain*

Lamp One. We shut the road west because the company is in the lower tube. We keep people off the ridge because the giant up there does not need another visitor. If the bearer asks, the answer is: beat it if you must, do not bind it. The giant holds the top of the tube. If it goes into the Book, the company walks in the next morning.

### Missed evidence, Bluff Creek

*file, Agent Pell (office), Reopened at the film site*

The Office was not present at Bluff Creek in 1958. The Office was not present at the film. The Office will be present next time. NOTE: A contractor has offered the Office a recording of the upper tube. The contractor wants a permit for the upper tube in exchange. Section Chief Brandt is reviewing the offer. Agent Quist objects. The objection is noted.

Pictures:

- Ape Cave, the lava tube on Mount St. Helens named for the 1924 Ape Canyon tale (place). [File:Ape Cave Lava Tube (4100917201).jpg](https://commons.wikimedia.org/wiki/File:Ape_Cave_Lava_Tube_(4100917201).jpg): Greg Willis from Denver, CO, usa, CC BY-SA 2.0
- Lava drips on the roof of Ape Cave (place). [File:Lavacicles in ape cave lava tube Mount St. Helens National Park.jpg](https://commons.wikimedia.org/wiki/File:Lavacicles_in_ape_cave_lava_tube_Mount_St._Helens_National_Park.jpg): Shariemily, CC BY-SA 4.0

## Champ

<a id="champ"></a>Fate: **hidden**. Under the ground: Its young come in under the wreck in the sea cave to sleep. The Ship Graveyards and the Underkin share the wreck as a house, and the cargo in its hold stays down.

- **ship-graveyards**: Its young sleep in the hold of the wreck the keepers guard.
- **underkin**: Share the wreck as a house and sing the young ones down.
- **deepcut**: The wreck carried the company's first cargo of seam ore in 1871, and the company wants it back.
- **institute**: Line 9 of Ms. Carrow's deliverables, asked for by the second funder.

### Champ and the 1977 photograph

*tale, Lake Champlain shore folk (folk), The 1800s to now*

People on the New York, Vermont and Quebec shores of Lake Champlain have reported a long-necked animal in the lake since the 1800s, and towns along the shore put up signs listing sightings. In 1977 Sandra Mansi took a photograph of what looks like a hump and a raised head and neck in the water, and it is still the best-known picture of Champ. The tale that Samuel de Champlain saw it in 1609 is a misreading: his journal describes a large fish.

Sources: Joseph W. Zarzynski, Champ: Beyond the Legend (1984); The Mansi photograph (1977), published 1981.

### To the Underkin, about the house

*letter, Keeper of the wreck in the sea cave (ship-graveyards), Late autumn*

Friends below. The young ones came in under the keel again last night, three of them, curled in the hold where it is dry. We moved the barrels so they have room. The barrels stay. You know which barrels. A man in a clean hard hat came to the boathouse asking what the wreck carried in 1871. We told him timber. He wrote 'timber' and underlined it twice. He knows. Keep the young ones deep.

### Under the keel

*song, Mossback Ode (underkin), A lullaby*

Long neck, long neck, fold it like rope,
the keel is a roof and the barrels are walls.
Your mother is out where the lake goes black,
she sings in the low note the bells cannot ring.
The barrels hum and you sleep against them,
warm as a stove, and nobody knows why.
Count them hidden. Count three.

### Deliverables, line 9

*note, Ms. Carrow (institute), The count at Isle Royale*

Line 9: one juvenile lake serpent, live. Status: not delivered. The second funder has asked for line 9 by name. The second funder has offered to send a crew. NOTE: Dr. Vale is not to see the second funder's letter. Toby is not to see anything.

### Seam 5: the first cargo

*memo, Pruitt, surveyor (deepcut), Copied from the company's oldest ledger*

1871. The company's first shipment, raised from Seam 1 and sent by lake. Twelve barrels. Contents: seam ore, crushed. The ship went down in a squall that came out of a clear sky. The barrels were not recovered. Survey this year: the barrels are still warm. Juvenile overburden sleeps against them. NOTE to myself: the squall in 1871 came out of the lake, not the sky.

Pictures:

- Lake Champlain and Valcour Island from the New York shore (place). [File:Valcour Island and Lake Champlain from Au Sable Marsh, Peru, NY.jpg](https://commons.wikimedia.org/wiki/File:Valcour_Island_and_Lake_Champlain_from_Au_Sable_Marsh,_Peru,_NY.jpg): Daniel Case, CC BY-SA 3.0
- The Bluff Point lighthouse on Valcour Island, Lake Champlain (place). [File:Bluff Point Light on Valcour Island.jpg](https://commons.wikimedia.org/wiki/File:Bluff_Point_Light_on_Valcour_Island.jpg): Mwanner, CC BY-SA 3.0

## Chupacabra

<a id="chupacabra"></a>Fate: **penned**. Under the ground: The pens of the Assay, in the slot canyon mine under the same rock as the Office's Annex 9. Most of the Assay's stock are chupacabras.

- **deepcut**: Forty in the Assay's pens; Dr. Lusk tests what the seam does to them.
- **office**: Seized under Protocol QUIET and marked 'in transfer' to Deepcut.
- **lamplighters**: The Annex raid carries six out and leaves a lamp lit for the rest.
- **underkin**: Keep the count of the thirty-four left and sing it back through the rock.

### The goat-sucker

*tale, Puerto Rican farmers, then ranchers across the Southwest (folk), 1995 on*

In 1995 farmers in Puerto Rico found goats and chickens dead with small puncture wounds, and a witness in Canóvanas described the killer as a spiny, upright, grey thing with big dark eyes. Papers named it the chupacabra, the goat-sucker. Within a few years it had moved north, and in Mexico and Texas it became something different: a hairless, grey, dog-like animal. Most of those turned out, when caught, to be coyotes or dogs with mange.

Sources: Benjamin Radford, Tracking the Chupacabra (2011); El Vocero and other Puerto Rican papers, 1995.

### Assay sheet, units C-1 to C-40

*memo, Dr. Hesper Lusk (deepcut), Week 31*

Units C-1 to C-40. Source: Annex 9, in transfer. Condition at intake: hairless, cold, hungry. Test: one hour on the bright seam, then one hour off. On the seam, units grow spines. Off the seam, spines drop. Units C-12 to C-19 did not come off. NOTE: Units sing at night in a low note. The crews request ear plugs. Request granted. Further tests continue.

### Form 31-T, in transfer

*file, Agent Quist (office), At Annex 9*

Form 31-T. Asset class: canid, small, hairless. Quantity seized: 40. Quantity in Annex 9: 0. Status: in transfer. Destination: blank. I asked Agent Pell where in transfer is. Agent Pell said in transfer is a status, not a place. I found the second door at the back of the Annex. It goes down. The air from it is warm. I did not open it. I am writing that I did not open it.

### Raid log, Annex 9

*log, Pip (lamplighters), The night of the raid*

Sparrow, raid log. 0210 inside. Office cages empty. Lamp One found a second door. 0225 stairs, a lot of stairs. 0240 not Office. Clean hard hats on hooks. Crates with numbers. Pens. Forty of them looking at us. 0242 one of them sang. 0250 Lamp One says we cannot carry forty. We carry six. We leave a lamp lit so the rest know we will come back.

### The low note

*song, Granny Tallow (underkin), Hummed in the slot canyon*

Forty little bald ones under the company floor,
six went out with the lamp folk and thirty-four did not.
They sing in the low note, we sing it back through the rock,
so they know the count is kept and the road is still there.
We have no lamp for a door like that.
We have Upstairs now. Upstairs has a Book.
Count them penned. Count thirty-four. Say it every night.

Pictures:

- A coyote with mange: what most caught chupacabras turned out to be (kin). [File:Coyote with mange.jpg](https://commons.wikimedia.org/wiki/File:Coyote_with_mange.jpg): Unknown, Public domain
- Inside Carlsbad Caverns, New Mexico (place). [File:Carlsbad Caverns National Park CAVE2770.jpg](https://commons.wikimedia.org/wiki/File:Carlsbad_Caverns_National_Park_CAVE2770.jpg): National Park Service Digital Image Archives, Public domain
- An old ladder going down in Carlsbad Caverns (place). [File:Ladder at Carlsbad Caverns.jpg](https://commons.wikimedia.org/wiki/File:Ladder_at_Carlsbad_Caverns.jpg): AmeteurAngeleno, CC0

## Rougarou

<a id="rougarou"></a>Fate: **missing**. Under the ground: The drowned sinkhole. Deepcut drilled into the salt dome under the lake and the lake came in on top of them. The rougarou was in the drill crew's pen when the water came.

- **deepcut**: Held in Pen 7 when the drill broke into the salt dome. Now missing, and a crew man has its curse.
- **institute**: The grant review where Dr. Vale finds Deepcut's name on the grant.
- **underkin**: The Wicks pole the drowned sinkhole looking for it, and for the man.
- **lamp-oil**: Delphine Boudreaux keeps the sinkhole's lamps lit, and sees it go by.

### The loup-garou who keeps Lent

*tale, Cajun and Creole tellers (folk), Told since French Louisiana*

The rougarou is the Cajun loup-garou: a man with a wolf's head, or a wolf with a man's eyes, that walks the bayous at night. In many tellings it hunts Catholics who break Lent. A person becomes one through a curse, and the curse passes to whoever draws the rougarou's blood. The new one must keep the secret for a set time or the curse holds. Parents used it to keep children in after dark.

Sources: Barry Jean Ancelet, Cajun and Creole Folktales (1994).

### Grant review, the rougarou tag

*note, Dr. Imogen Vale (institute), At Okeechobee*

Ms. Carrow requires the rougarou tagged by Friday. The second funder requires the rougarou delivered by Friday. These are different words. I asked Ms. Carrow which one is in the grant. She showed me a page I have not seen before. The page has the second funder's name on it. The name is Deepcut. I have stopped the tag. I have told Toby to go.

### Incident report, Seam 7

*memo, Site office, Seam 7 (deepcut), The night the lake drained*

Drill reached the salt dome at 0412. Drill went through the roof of an old salt room. Lake water entered the room. The lake drained into the dome in three hours. Crew evacuated by the barge channel. Pen 7 was not evacuated. Pen 7 held one unit, wolf-headed, sedated. Pen 7 is under the new lake. Unit status: missing. NOTE: A crew member drew blood from the unit at intake. The crew member has asked for leave.

### Who rides the flood

*song, The Wicks (underkin), Sung in pirogues*

The lake fell down the company's hole,
the barges went with it and came back up as bubbles.
We pole the sinkhole by the oil-lamp light,
we look for a wolf with a man's eyes, and we look for the man.
The Wicks say leave it. The Wicks say it bit the company.
Granny says count it, so we count it: one, missing.
And one more, a crew man, who will not come out of his house.

### To the Hatters, about the oil

*letter, Merchant Delphine Boudreaux (lamp-oil), The week after*

The company bought forty drums of fish oil and paid in scrip. Scrip is no good in my shack, so they will pay again in money or they will burn in the dark. Then the lake fell into the ground. My lamps in the sinkhole stay lit for the cave people's boats. Last night one lamp went out and came back on by itself. Something on four feet, then two, went by it. It did not touch the oil. It looked at me like a man would.

Pictures:

- Honey Island Swamp, Louisiana (place). [File:Honey Island Swamp Tour, Louisiana July 2023 - 9.jpg](https://commons.wikimedia.org/wiki/File:Honey_Island_Swamp_Tour,_Louisiana_July_2023_-_9.jpg): Daniel Lobo, CC0
- The salt mine under Avery Island, one of Louisiana's salt domes, in 1933 (place). [File:Avery Island, Louisiana Salt Mine, USGS, 1933.jpg](https://commons.wikimedia.org/wiki/File:Avery_Island,_Louisiana_Salt_Mine,_USGS,_1933.jpg): United States Department of the Interior, Public domain

## Ozark Howler

<a id="ozark-howler"></a>Fate: **penned**. Under the ground: Kept in the last chamber of the show cave, the head office's front door, so the day tours can hear it howl. Behind the No Entry rope the under-roads go south.

- **deepcut**: Kept, not cleared, in the show cave's last chamber: its howl covers the head office's traffic south.
- **underkin**: Burr walked the road behind its chamber and found it goes south, and under the sea.
- **office**: Section Chief Brandt signs the show cave's two leases, one for passages on no map.
- **lamplighters**: Old Dutch's lamps stop at the Ozarks; the road under its chamber does not.

### The howler

*tale, Ozark and Arkansas tellers (folk), The late 1990s on*

The Ozark howler is a bear-sized black cat with horns and glowing eyes, and a cry that sounds like a wolf and an elk at once. It is said to haunt the hills of Arkansas, Missouri and Oklahoma. It is a young legend: we found no record of it before the late 1990s, and many in the Ozarks hold it to be a modern hoax. Nearby Fouke, Arkansas has the older tale of the Boggy Creek monster, from 1971.

Sources: Texarkana Gazette, May 1971 (the Fouke reports); The howler's own story: no record before the late 1990s.

### Tour script, stop 9

*memo, Site Director Orrin Slake (deepcut), Current season*

Stop 9. Guide turns lamps down. Guide says: Folks, listen. Pause for the howl. Guide says: That is the wind in the lower passages. NOTE: It is not the wind. Do not let guests past the rope. Do not let guests count the eyes. The howl keeps tourists coming and squatters away. Overburden in the last chamber is not to be cleared. It is to be kept.

### Behind the rope

*song, Burr (underkin), Burr's first long road*

Past the gift shop, past the fudge, past the rope that says No,
the Howler is chained in a room full of wet stone.
It howls when the tours come and it howls when they go,
and under its howl the company moves things south.
I went past the rope. I went down the road behind.
It goes and goes. It goes under the sea.
Count it penned. Count it one. Count the road open.

### Radio log, the long haul

*log, Old Dutch (lamplighters), On Route 66*

Long Haul to Lamp One. The lamps stop here. I said it a hundred times and I will say it now: past the Ozarks we have no lamps, no road, no friends. Except the candle kid says there is a road. Under. Behind the show cave. The kid says the company trucks go in at the cave and come out nowhere. I believe the kid. I do not like believing the kid.

### Lease renewal, show cave, two forms

*file, Section Chief Brandt (office), At Texarkana*

The show cave lease crosses a state line. The lease needs two forms. Form 1 renews the contractor's lease for the tours. Form 2 renews the contractor's lease for the lower passages. I sign both. NOTE: The lower passages do not appear on any state map. The Office does not need them to appear. Agent Quist is not to see Form 2.

Pictures:

- Marvel Cave, a show cave in the Missouri Ozarks (place). [File:Marvel Cave.JPG](https://commons.wikimedia.org/wiki/File:Marvel_Cave.JPG): Rklawton, CC BY-SA 2.5
- Meramec Caverns, a show cave on Route 66 in Missouri (place). [File:Meramec Caverns, 2016-07-01.jpg](https://commons.wikimedia.org/wiki/File:Meramec_Caverns,_2016-07-01.jpg): Lewis Hulbert, CC BY-SA 4.0
- A plate from Cave Regions of the Ozarks and Black Hills (1898) (art). [File:Cave regions of the Ozarks and Black Hills (1898) (14595616957) copy.jpg](https://commons.wikimedia.org/wiki/File:Cave_regions_of_the_Ozarks_and_Black_Hills_(1898)_(14595616957)_copy.jpg): S. Fred Prince, Public domain

## Grootslang

<a id="grootslang"></a>Fate: **tested**. Under the ground: Its hole in the Richtersveld is Deepcut's biggest works over the sea. The longest under-road from the Ozark show cave comes up near it.

- **deepcut**: The southern works dig at its hole; Dr. Lusk finds it guards the seam, not the diamonds.
- **underkin**: The end of their longest road. They do not count it.

### The great snake in the diamond hole

*tale, Richtersveld tellers (folk), Told in the Richtersveld; written down in the 20th century*

Long ago, the tale goes, the first great beasts were made too strong: elephants with the bodies of snakes. The makers split them into elephants and snakes, and one escaped whole. That one is the grootslang, the great snake, and it lives in a deep hole or cave in the Richtersveld of the far Northern Cape, sometimes called the Wonder Hole. The hole is said to be full of diamonds, and the grootslang lures greedy people in with them. We found no early written source; the tale is told and retold in travel writing.

Sources: Richtersveld oral tradition, as retold in 20th-century South African travel writing; no early written source found.

### Assay sheet, unit G-1

*memo, Dr. Hesper Lusk (deepcut), Southern works, year four*

Unit G-1. Length: not measured. Unit does not leave the seam. The seam here is not thin. The seam here is the floor of the hole. Diamonds are a by-product. Test: crews remove one diamond a day. Unit takes one crew member a week. CAUTION: Rate is not acceptable. Revised test: crews remove no diamonds. Unit takes no crews. Conclusion: unit is not guarding the diamonds. Unit is guarding the seam.

### The long road's end

*song, Mossback Ode (underkin), Sung only by the oldest*

Behind the howl and under the sea,
the road gets warm and the walls get bright.
At the end of it, the great snake lies
with its trunk on the warm and its tail in the light.
The company digs at its door every day.
The snake does not move. The snake does not need to.
We do not count it. It counts us.

### Second map, sheet 27

*memo, Pruitt, surveyor (deepcut), Not filed*

Sheet 27. Every seam I have surveyed runs this way. Seam 1, Seam 2, Seam 4, Seam 7, the show cave. They all slope down to here. If I lay the sheets end to end the seams are one seam. The company calls this the southern works. The snake is lying across the widest part. I am not filing this sheet. I am giving it to the candle kid.

Pictures:

- Spring flowers in the Richtersveld, Northern Cape (place). [File:Wildflowers-Richtersveld-PICT2449.jpg](https://commons.wikimedia.org/wiki/File:Wildflowers-Richtersveld-PICT2449.jpg): Winfried Bruenken, CC BY-SA 2.5
- Halfmens trees on a rocky slope in the Richtersveld (place). [File:Pachypodium namaquanum PICT2653.jpg](https://commons.wikimedia.org/wiki/File:Pachypodium_namaquanum_PICT2653.jpg): Winfried Bruenken, CC BY-SA 2.5

## Olgoi-khorkhoi

<a id="olgoi-khorkhoi"></a>Fate: **unknown**. Under the ground: Deepcut's dune works in the Gobi lose a drill rig a season. Nobody under the ground goes there; the Underkin say the sand is a road that eats roads.

- **deepcut**: Loses a rig a season at the dune works and stops work in June and July.
- **underkin**: A road that eats roads: the one place they warn their children off.

### The intestine worm

*tale, Gobi herders (folk), Told in the Gobi; written down in 1926*

Herders in the southern Gobi tell of the olgoi-khorkhoi, the intestine worm: a fat red worm about as long as a man's arm that lives under the sand and comes up in the hottest months, after rain. It is said to kill at a distance, by spitting poison or by something like lightning. The American explorer Roy Chapman Andrews wrote that Mongolian officials asked him to catch one on his expeditions of the 1920s. He never saw one.

Sources: Roy Chapman Andrews, On the Trail of Ancient Man (1926).

### Equipment loss, rig 3

*memo, Site office, dune works (deepcut), June, after rain*

Rig 3 lost at 1400. Crew report: the sand moved toward the rig in a line. The line was red at one end. A flash came from the line. Rig 3 electrics failed. Crew withdrew on foot. Overburden: not seen, not counted, not cleared. CAUTION: Dune works stop in June and July from this year. Dr. Lusk requests a live unit. Request denied by the Site Director.

### The road that eats roads

*song, Granny Tallow (underkin), A warning, sung to children*

Under the rock there are roads, and we walk them.
Under the sand there is a road, and it walks.
It goes where it likes and it eats what it meets,
rigs and rails and company men.
It does not hate the company. It does not know them.
Do not go there. Do not count it. It is not ours.

Pictures:

- The singing dunes of Khongoryn Els in the southern Gobi (place). [File:Khongoryn Els 05.jpg](https://commons.wikimedia.org/wiki/File:Khongoryn_Els_05.jpg): Bernard Gagnon, CC0
- Camels below the Khongoryn Els dunes (place). [File:Camels at Khongoryn Els 01.jpg](https://commons.wikimedia.org/wiki/File:Camels_at_Khongoryn_Els_01.jpg): Bernard Gagnon, CC0
