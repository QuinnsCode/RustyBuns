# How it looks and sounds

## The two looks
`lore` · also: holo, cinema, wireframe, graphics, table, visual style · see: src/view/scene.ts

L swaps them. Holo is the default: the tactical table in wireframe, seen from above. Cinema is lit hulls on black. Zoomed far out, a ship is a chevron and a craft a dot, ours white-blue and theirs orange.

## Fire colours
`lore` · also: which side is which, tell apart, blue, orange, laser colour · see: src/names.ts, DESIGN.md

The Duskwing fires white-blue, the Liberation orange. The same colours mark every ship, drive, ring and list on the screen.

## How the ships are made
`lore` · also: models, Blender, 3D, hull, drawing sheet, new ship, artist · see: blender/hulls.py, src/view/sheets.ts, public/ships/destroyer.glb

Each hull is built in Blender from its own drawing sheet and saved as `public/ships/<kind>.glb`, with a near model and a far one. Rebuild with `bun scripts/hulls.ts <kind>`, which runs on the builder Mac. See any of them at `/ships.html?ship=destroyer`. Until the file loads, or if there is none, the game draws the sheet's own pieces.

## How the Duskwing's ships look
`lore` · also: navy ship design, wedge, pale, clean · see: src/view/ships.ts

Clean wedges: pale blue-grey armour, chamfered edges, a deep-blue edge band, a chevron on the bow, ruled panel lines and white-blue drives.

## How the Liberation's ships look
`lore` · also: rebel ship design, paint, metal, hull colours, rust, welded, junk, hazard stripes · see: src/view/rim-ships.ts

They weld what they have: black-iron girders, rust and grey plate bay by bay with some bays open, ochre tanks, hazard stripes on the ram, red daubs and orange drives.

## How each side launches its craft
`lore` · also: launch looks different, tubes, racks, drill, scramble, bats · see: DESIGN.md, src/cinema/launch.ts

The Duskwing's is a drill: craft fall out of round belly tubes a salvo at a time, shut like bats, open their wings, turn as one and part. The Liberation's is a scramble: some are always out, loose round their ships, and the rest drop off open racks, each when it is ready. The films show it; the battle doesn't yet.

## A ship breaks into her own hull
`lore` · also: explosion, bits flying off, wreck, debris, destroyed ship, pieces · see: src/view/wreck.ts

When a ship goes, her model is swapped for three to five scorched pieces cut from it. They drift apart for 90 seconds among scraps in her side's colours. In the films what flies off is torn metal: ribbed plate, crumpled skin, bent beams, snapped pipes and splinters, no two alike. The owner chose this for both sides.

## Weapons in the films
`lore` · also: beam, phase gun, ballista, rod, missile types, laser, how guns work in cutscenes · see: src/cinema/staging.ts#GUNS, src/cinema/missiles.ts

Three heavy weapons, three jobs. The phase beam drains a shield and only warms plate. The ballista throws an iron rod right through a ship, but a shield stops it dead. Missiles steer, and the tip says the job: breach, ion, cluster, thermite or nova. The battle itself doesn't have these yet.

## One reactor, one job
`lore` · also: power, cores, shield or drives, energy, trade-off, lamps go dim · see: src/cinema/staging.ts

In the films a ship has one or two cores, and each runs one thing in full: shield, drive or guns. Lamps and air live on what is left, so a ship that asks for too much goes dim. The battle itself doesn't have this yet.

## How the films are made
`lore` · also: edit a cutscene, change a line, shot list, director, dialogue, writer, script · see: scenes/hail.json, src/story/mount.ts

Each film is a shot list in `scenes/<name>.json`: who is there, the camera's takes, and what is said when. To change what someone says, edit its `line` events (`at` is the second it starts). Watch one at `/?scene=hail`, or hold a second with `&t=6`. `bun run scene check` reads it over.

## How the films move
`lore` · also: camera, pacing, steady, captions, distance, naval · see: test/steady.test.ts, test/pounding.test.ts

Long range and steady: ships are thousands of units apart and never jump or spin. The camera keeps to one side of a ship. A caption is a whole sentence. Guns fire from a real gun on the hull. A ship takes at least four hits on the shield and four on the plating before she breaks.

## How it sounds
`lore` · also: audio, music, sound effects, score, muffled, no sound, volume, mute · see: src/sound/kit.ts, src/sound/battle.ts

All of it is made in code; there are no audio files. You hear it from inside a hull: low, heavy and muffled by distance. A film's score builds, stops just before the worst blow and leaves a thin tone after it. Shift+M mutes, and Cmd+K has "Sound: how loud". A film opened from a link starts silent until you tap; its speaker button is at the bottom left.
