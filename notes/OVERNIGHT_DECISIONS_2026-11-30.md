# Fleet Commander overnight 2026-11-30, summed up (#6711)

[#6711](https://github.com/QuinnsCode/RustyBuns/issues/6711) logged the calls agents made in the owner's place on the
Fleet Commander run of 2026-11-30: 16 lead calls and 28 comments. This is the short version, checked on 2026-12-06.

**Yes, they are merged.** All 20 PRs the log points to have merged (#6712, #6714, #6717, #6718, #6720, #6722, #6723,
#6733, #6734, #6735, #6736, #6737, #6740, #6749, #6765, #6776, #6789, #6791, #6793, #6795). All the issues they
worked on are closed.

Every call is cheap to undo. Each **[log]** link goes to the comment with the other options and the undo cost.

## Look at these first

These change how the game plays, or the agent said it was unsure.

| Call | PR | Why look |
| --- | --- | --- |
| The chase **replaces** the nine-world turn sector, which was deleted [[log]](https://github.com/QuinnsCode/RustyBuns/issues/6711#issuecomment-7274820236) | #6717 | You get it back only by reverting the delete |
| **Clean means zero slips.** One slip (scouts away, a line forced, a whole carrier jumps, a dropped cover, leaving the pass) and the ending says Blamed [[log]](https://github.com/QuinnsCode/RustyBuns/issues/6711#issuecomment-7294838078) | #6789 | Strict. `SLIPS_FORGIVEN = 0` in `campaign.ts` |
| The Director always dies by a scripted shot 60 s into the pass. Your answer changes only what it costs you [[log]](https://github.com/QuinnsCode/RustyBuns/issues/6711#issuecomment-7294838078) | #6789 | A story call |
| A captured carrier or cruiser joins your fleet at 30% hull with no hangar [[log]](https://github.com/QuinnsCode/RustyBuns/issues/6711#issuecomment-7294574108) | #6776 | The other choice was a reward card (intel or supply) |
| New plays open as you win levels; a fresh save starts with no shapes, and the Chase uses only what you earned (four plays) [[log]](https://github.com/QuinnsCode/RustyBuns/issues/6711#issuecomment-7295071771) | #6791 | A player who goes straight to the Chase has few tools |
| The Table's defense is global: Zone (U) puts it out in every battle, levels too [[log]](https://github.com/QuinnsCode/RustyBuns/issues/6711#issuecomment-7292570241) | #6736 | The other choice was defense on cards only |
| Levels play flat: the three layers are on only in the chase, quick, Armada and Theater battles [[log]](https://github.com/QuinnsCode/RustyBuns/issues/6711#issuecomment-7296436056) | #6795 | Levels 1–9 were not retuned for layers |
| The belly rule covers **carriers only**, as the issue said. On every hull it cost the Core's fast chase [[log]](https://github.com/QuinnsCode/RustyBuns/issues/6711#issuecomment-7297156667) | #6795 | A correction to that PR's call 4 |
| All dialogue, cards and framing in the eight story scenes are first drafts by an agent [[log]](https://github.com/QuinnsCode/RustyBuns/issues/6711#issuecomment-7274839251) | #6718 | Your words wanted |
| Known gap in Cornered Cat: sending the Darts with the Mauls also wins [[log]](https://github.com/QuinnsCode/RustyBuns/issues/6711#issuecomment-7292447642); in The Press the press is a weak lever [[log]](https://github.com/QuinnsCode/RustyBuns/issues/6711#issuecomment-7292850040) | #6734 | The lessons don't force their lesson yet |

## Changed or done since

Later work or rulings replaced or finished these. The log is out of date for them.

- **Words came back on the battle HUD.** "Plays and orders are icons only" (#6720) [[log]](https://github.com/QuinnsCode/RustyBuns/issues/6711#issuecomment-7275226409) was relaxed by the owner: every control has a short word, and there is a THEIRS list (#6828, #6821).
- **Keys moved.** Q/E turn the view, W/A/S/D pan; the plays moved to Z X C, how-hard and formation to Shift. The level list keys are now 1-0 then R T Y U I O P and on (#6920). The line (`-` `=`), layers (`/` `,`) and Board (O) are unchanged.
- **The hunt.** Lead call 4's loop still stands, but the 2026-12-02 ruling makes decks hold until launched, in the quick battle, Armada and now the Chase (#6902, #6910). See `apps/fleet-commander/DESIGN.md`.
- **Names ruled, not yet in code.** On 2026-12-02 the owner renamed the systems (Pyre, Vael, Corvanth, Hollow, The Core become Alkatra, Byrne, Corvanth, Datrino, Evercore), the Speaker (Vox of Lumaria) and four of the five rival captains. `src/chase/campaign.ts`, `src/names.ts` and `src/story/wardrobe.json` still use the old names.

- **The soccer layer** was held for the owner's go (lead call 16), then built the same night as shapes, line, press and the danger man (#6736). The calls are below, under Defense.
- **Boarding** went in as #6776, so the `boardable(ship)` stub of #6712 is now used.

## Still open

- **The chase is not saved across reloads** [[log]](https://github.com/QuinnsCode/RustyBuns/issues/6711#issuecomment-7274820236).
- **Balance** was tuned by seeded bots only; a human playthrough is still wanted [[log]](https://github.com/QuinnsCode/RustyBuns/issues/6711#issuecomment-7274820236). The rerun on merged main [[log]](https://github.com/QuinnsCode/RustyBuns/issues/6711#issuecomment-7293314541) changed nothing.
- **The rename above** needs a worker. The captains' new names are not picked yet.

## The rest, by area

### Lead calls before the run (Sprocket)

Three craft a side keep their names; the interdictor became **Anchor**; levels 1–6 are Torpedo Run, The Screen,
Incoming, Draw It, Hold the Zone, Shadow; the loop is Briefing, Table, Battle, Debrief; a saved card lands in 0.5 s,
a sketch in 2 s; a hand of 4 cards on 7 8 9 0; a zone is a field; the drive sits at the stern; only carriers go
cornered cat; three endings (caught, crippled, escaped); Lucide buttons with tooltips and keycaps. All in the issue body.

### Takedown, spool and launch reveal (#6712) [[log]](https://github.com/QuinnsCode/RustyBuns/issues/6711#issuecomment-7274425894)

- Drive and engine damage also counts against the hull (drive 20%, engines 25%).
- One ship a battle spools: the quarry in levels 1, 2, 4; the carrier in quick and campaign battles (300 s); the first carrier in the Armada (360 s); none in the Theater.
- A jump in a quick or Armada battle is not a loss. A waiting group gives up after 45 s, not 18.
- Cornered cat: engines take 6 s to die, the hull holds at 15% meanwhile, then 3 flights launch and the first rams.

### The Table and cards (#6714) [[log]](https://github.com/QuinnsCode/RustyBuns/issues/6711#issuecomment-7274470125)

- The Table comes after the debrief (its button replaces Next / Again), not before a level picked from the list.
- A card takes the flagship's wings, free ones first; every arm ends in an attack and the arms wait for each other.
- A new card goes into the hand while there is room. On touch, the first tap shows a card and the second calls it.
- The board stands bow-up on a tall screen.

### Chase to the Core (#6717, #6722, #6737, #6789, #6793)

- Five systems; caught skips one; at the Core anything but caught loses; caught = sunk or dead in the water for 25 s [[log]](https://github.com/QuinnsCode/RustyBuns/issues/6711#issuecomment-7274820236).
- The chased carrier has 2x hull and 3x shields; your flagship 1.7x shields and 15% hull back between phases.
- Chase screen: Enter is the one big button, Esc the menu, ← → the wait [[log]](https://github.com/QuinnsCode/RustyBuns/issues/6711#issuecomment-7275399864).
- Retune: `SPOOL` 180/80 and the anchorage bulwark at rally 3; sharp micro holds bombers until within 1400 [[log]](https://github.com/QuinnsCode/RustyBuns/issues/6711#issuecomment-7292671836).
- The Core: the battle holds while the Director's order waits; heat shear burns 7%/s shields then 0.2%/s hull; cover is 20 s in the star-side zone; six ending cards [[log]](https://github.com/QuinnsCode/RustyBuns/issues/6711#issuecomment-7294838078).
- Bonus mission: offered once after the second system fought; a convoy kill takes 0.5 rally off; losing costs time, not a slip [[log]](https://github.com/QuinnsCode/RustyBuns/issues/6711#issuecomment-7295684695).

### Defense: shapes, line, press (#6736, #6765)

- Shapes `2-1`, `1-2`, `1-1-1`, plus "no shape" (the old ring) [[log]](https://github.com/QuinnsCode/RustyBuns/issues/6711#issuecomment-7292567524).
- Bands at 300 / 650 / 1000; deep pulls in 180, high pushes out 450 [[log]](https://github.com/QuinnsCode/RustyBuns/issues/6711#issuecomment-7292568219).
- A press chases 6 s then rests 4 s; a launch is pressed within 3000 [[log]](https://github.com/QuinnsCode/RustyBuns/issues/6711#issuecomment-7292568829).
- Table keys: F shape, 4 5 6 triggers, D danger man [[log]](https://github.com/QuinnsCode/RustyBuns/issues/6711#issuecomment-7292569473).
- The Compact's tempers each hold a shape (`TEMPER_DEFENSE`), take it once their bombers are away, and drop to deep under half hull; their cloud is a fainter orange [[log]](https://github.com/QuinnsCode/RustyBuns/issues/6711#issuecomment-7294059955).

### Levels 7–9 (#6734)

Drive First and Cornered Cat go right after Shadow [[log]](https://github.com/QuinnsCode/RustyBuns/issues/6711#issuecomment-7292447642),
then The Press as level 9, a 110 s hold that teaches the bomber press on `1-1-1` [[log]](https://github.com/QuinnsCode/RustyBuns/issues/6711#issuecomment-7292850040).

### Three layers (#6795) [[log]](https://github.com/QuinnsCode/RustyBuns/issues/6711#issuecomment-7296436056)

`/` climbs and `,` dives; zones don't change layer by themselves; high sees 1.25x as far; each temper has its
layers (`TEMPER_LAYERS`); layers are 240 units apart, flattened under 600 px wide.

### Story, scenes and cast (#6718, #6735, #6740)

- Cast: the Director leads, Fleet Admiral Brann is the first boss, the Commander is Sen Arvale by default; three rival tempers [[log]](https://github.com/QuinnsCode/RustyBuns/issues/6711#issuecomment-7274581178). Overnight report: https://claude.ai/artifact/M8w2zGFspE2PFawBFpnnPf
- Shot lists are strict JSON (unknown fields are errors); angles in radians; scenes draw on their own canvas [[log]](https://github.com/QuinnsCode/RustyBuns/issues/6711#issuecomment-7274839251).
- A run is a chase; one invented rival captain a system; a second scene waits for its next moment; a Cmd+K toggle turns scenes off [[log]](https://github.com/QuinnsCode/RustyBuns/issues/6711#issuecomment-7292552712).
- Wardrobe: placeholder colours per uniform, the Speaker in plum, the hail captain stays an orange hologram, the temper picks the face [[log]](https://github.com/QuinnsCode/RustyBuns/issues/6711#issuecomment-7293137040).

### Screens and phones (#6720, #6723, #6733, #6749)

- Two-line title "Fleet Commander:" over "Chase to the Core", controls behind a **?** button [[log]](https://github.com/QuinnsCode/RustyBuns/issues/6711#issuecomment-7275226409).
- Esc leaves a battle only on a second press, and stays on the debrief [[log]](https://github.com/QuinnsCode/RustyBuns/issues/6711#issuecomment-7275448798).
- Phone HUD: roster in two columns sideways, rows of four upright, comms hidden [[log]](https://github.com/QuinnsCode/RustyBuns/issues/6711#issuecomment-7292379380); the banner sits above the minimap [[log]](https://github.com/QuinnsCode/RustyBuns/issues/6711#issuecomment-7293332054).
