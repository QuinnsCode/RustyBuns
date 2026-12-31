# Story scene models

Drop a binary glTF here named after its asset id and the scenes use it in place of the placeholder:
`cast.commander.glb`, `cast.admiral.glb`, `cast.director.glb`, `set.bridge.glb`, `set.hangar.glb`,
`set.flagbridge.glb`, `prop.holotable.glb`, and so on
(every id is in `src/story/assets.json`). Nothing else changes.

A model is scaled to the placeholder's size (characters by height, the rest by their longest side), stands on its
anchor (ships and wings are centred on it) and faces +z. If one faces the wrong way, set `yaw` (radians) on its
line in `assets.json`.

A model plays its own animations: name them as `src/story/clips.ts` does (`salute`, `doors.open`), or a scene's clips do
nothing to it. The console says which are missing.

## Wardrobe

Who wears what is `src/story/wardrobe.json`: one uniform per rank per side, with its exact Meshy words, and one line
per person. Everyone of a rank looks the same.

| Duskwing | Lumidian |
| --- | --- |
| `uni.navy.state` (the Director only) | `uni.rim.speaker` (the Speaker only) |
| `uni.navy.flag` (admirals) | `uni.rim.captain` |
| `uni.navy.command`; your career: `uni.navy.recruit`, `uni.navy.engineer`, `uni.navy.blackwing` | `uni.rim.mate` |
| `uni.navy.officer` (with `dept`: tactical, comms, helm, sensors) | `uni.rim.crew` |
| `uni.navy.drill` (drill instructors) | |
| `uni.navy.crew` | `uni.rim.flight` (job kit) |
| `uni.navy.flight`, `uni.navy.armor` (job kits) | `uni.rim.welder` (job kit) |

**Re-dress someone:** change `"wears"` on their line. `bun run scene check <scene file>` flags a uniform that doesn't
exist or belongs to the other side.

**Change their body:** `"body"` on their line: `build` (`leanTall`, `slimUpright`, `broadBurly`, `compactWiry`, `heavySet`),
`height`, skin, hair, hat, `seed` for the face, `stance` and `marks` (a beard, a scar, glasses). See them with `bun run wardrobe lineup`.

**Models:** `<person>.glb` (`cast.admiral.glb`) is that person. `<uniform>.glb` (`uni.navy.flag.glb`), a mannequin,
stands in for anyone in that uniform who has none of their own. Until then the shared human wears the uniform's colours.
`cast.captain` is a slot: the battle fills it with `cast.zealot`, `cast.pragmatist` or `cast.cagey`, so there is no
`cast.captain.glb`. `cast.commander` is a slot too: you, at your career step (`cast.recruit`, `cast.engineer`, `cast.strategist`).

**Prompts:** `bun run wardrobe <person> [uniform]` prints the person's Meshy prompt and the mannequin's.
