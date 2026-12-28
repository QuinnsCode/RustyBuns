# The rival ladder: "People Who Want Me"

The Book keeps a list of everyone who wants it, feeblest first (Compendium, Factions chapter). Words and teams: `content/ladder.json`. Rules: `src/ladder.ts`.

- **Eight rungs**, one for each region, in the road's order. Two groups of equal strength stand on each, on opposite sides of the path, once you have reached their section.
- **You beat one leader a rung.** They fight as every rival team does: one creature after another. Lose, and you can try again. Win, and the Book rules the group out in rust and the other leader goes home.
- **One tip a rung.** Tell a leader something about the other side. The other side's team is one creature shorter, and they know who talked.
- **Favours.** The side you told owes you, if it was the other side you then beat. Tell a group and then beat that same group, and nobody owes you.
- **The top.** The Deepcut Company brings six. Each favour takes one away, down to two. The Underkin stand there too and never fight; tell them about the back gate and it is one fewer again.
- **The last line is blank.** It is the owner's to write.

| | Region | One side | The other | Their quarrel |
|---|---|---|---|---|
| 1 | Pine Barrens | The Second Opinion | The Salt and Ember Society | The crew sells the cooks' back-door plates |
| 2 | Appalachian hollows | The Bell-Founders | The Unmarked Trains | Trains shake the bells out of tune |
| 3 | Great North Woods | The Lamp-Oil Merchants | Beekeepers of the Wild Comb | Oil or beeswax in the camps' lamps |
| 4 | Great Lakes | The Ice-Cutters' Union | The Ship Graveyards | What is frozen in the ice came off the wrecks |
| 5 | Pacific Northwest | The Office | The Halloway Institute | Protocol QUIET |
| 6 | Southwest desert | The Deepcut Company | The Lodge of the Long Shadow | Blasting in the wrong-way hours |
| 7 | Bayou | The Office, again | The Lamplighters | The boats at Barataria |
| 8 | Ozarks | The Deepcut Company, head office | The Underkin | The leases |

The ladder does not touch the three factions' own steps (`docs/FACTIONS.md`) or the Second Opinion's shows (`src/road.ts`).

Debug: `mythicMasters.ladder.state()`, `.face(id)`, `.reply("tell")`, `.fight()`, `.fought(id, won)`.
