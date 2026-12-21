# The road south

How the world opens after region 8. It opens by **who walks with you**, never by your level: each ring asks for a kind
of beast, and the beast that opens a ring is one you can win in the ring before it. Region 9 is built and is the worked
example; 10 to 16 are the plan. Issue #8241, night plan #8220.

**The one line of story:** the low note under the roads comes from the south, and each ring hears it louder.

## The rings

| Ring | Regions | What opens it | Where you get it |
| --- | --- | --- | --- |
| 1. On foot | 9 | the Ozarks' mythic beaten | region 8's lair |
| 2. Over the gulf | 10, 11, 12 | a **swimmer** in the line-up | the ahuizotl, region 9's mythic (Champ and the Lizard Man do it too) |
| 3. Down the great rivers | 14, 15 | a **swimmer**, and one ring-2 mythic beaten | any ring-2 region |
| 4. Over the passes | 13 | a **flier** in the line-up | the Jersey Devil, or the soucouyant, region 12's mythic |
| 5. Under the ice | 16 | a **digger** in the line-up, and the Andes' mythic beaten | the mapinguari, region 14's mythic: old tunnels in the Amazon were dug by giant sloths, and it is told of as one |

What the game does today: ring 1 (`WAITS` in `src/world/world.ts`), and the swimmer and flier gates (`GATES`). A
digger is not a gate yet, and 10 to 16 have wild ones but no trail. Each region leaves that state when it gets what
region 9 has: see "What a region needs" below.

## The regions

Sacred beings are setting: a carving, a name, a place people keep. They are never fought, bound or penned.

| # | Look and skyline | Two towns | Mythic | Gate | Sacred, setting only | The note |
| --- | --- | --- | --- | --- | --- | --- |
| 9 Valley of Mexico | High dry basin, maguey and red rock, a drowned lake; two snow volcanoes, one smoking | Santa María Regla, Cuicuilco | Ahuizotl | Ozarks' mythic | The feathered serpent | A second signal under the volcano's microphones |
| 10 Yucatán | Flat green canopy to the edge of the sky, pale temple tops above it, round blue sinkholes | Valladolid, Bacalar | La Xtabay (her story, with a Maya reader's check first) | swimmer | The alux | In the cenotes: every pool hums at the same pitch |
| 11 Central American highlands | Cloud forest, a deep lake ringed by three cones, steep maize fields | Panajachel, Antigua | Cadejo, the white and the black | swimmer | Maya ceremonial sites still in use | Dogs on both shores of the lake face south |
| 12 Caribbean isles | Trade-wind cones, sugar-mill towers, reef water in bands of blue | Baracoa, Soufrière | Soucouyant, the ball of fire that flies at night | swimmer | The faiths of the islands: never drawn as creatures | Divers hear it in the blue holes, under the tide |
| 13 The Andes | Bare ridges stacked to white peaks, terraces, thin hard light | Ollantaytambo, Copacabana | Pishtaco | flier | The ukuku, the amaru, and the mountains themselves | It comes up through the snow; the llamas will not cross it |
| 14 Amazon basin | A wall of trees with no top, brown river a kilometre wide, mist at dawn | Iquitos, Tefé | Mapinguari | swimmer | The yacumama and the encantado | The river carries it upstream |
| 15 Pampas and Chaco | One straight line of grass, lone ombú trees, storms you see an hour before they come | San Antonio de Areco, Resistencia | Lobizón | swimmer | Guaraní holy places | The fence wires sing it |
| 16 Chiloé and the southern fjords | Drowned valleys, wooden churches on stilts, ice at the end of every channel | Castro, Puerto Edén | Camahueto | digger | Kawésqar and Mapuche sacred places | It is right underfoot, and it is not one note any more |

The names of 10 to 16's towns and mythics are the plan, not a promise: whoever builds one checks them against the
region's row in `src/lore.ts` and its `folklore` in `src/regions.ts` first, and asks for a reader from the place where a
living belief is involved. What the note is stays the owner's to write.

## What a region needs

Region 9's change is the list. One row or entry in each, and the tests say which one is missing.

- **Open it:** its tier in `src/regions.ts`; its place on `ROAD` in `src/world/seed.ts`; its gate in `src/world/world.ts`.
- **The trail:** twelve rows in `src/sections.ts`, real places, one true fact each, the mythic last.
- **The land:** a biome with its own plants and ground (`flora.ts`, `ground.ts`, `litter.ts`, `nature.ts`, `life.ts`), and a skyline.
- **The rooms:** a lair in `src/pockets.ts`, a ring in `src/arena-sets.ts`, a cave in `src/world/caves.ts`, a town kit in `src/world/town-kits.ts`.
- **The words:** town folk in `content/towns.json`, six tapes in `src/world/tapes.ts`, the Book's two talks in `content/book.json`, its threads in `content/story.json`.
- **What the other regions have:** a city (its words in `content/cities.json`, its plan in `src/world/city-plans.ts`), a case (`content/cases/`), a dungeon (`content/locks.json` and `RAW` in `src/world/locks.ts`), the con artists' show (`content/second-opinion.json`), a meeting or two of its own (`content/chance.json`, `at`), a camp (`content/believers.json`, and its kit in `src/world/rivals-view.ts`) and a lodge (`content/society-<id>.json`).
- **The map:** a dot on the Book's chart (`src/compendium.ts`).
- Then run `bun scripts/dens.ts`, `bun run rules` and `bun run story`.

To stand anywhere on it: `mythicMasters.journey.goTo(9, k)`.
