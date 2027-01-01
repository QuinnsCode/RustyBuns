# The look

## The look of the war table
`lore` · also: art direction, style, map look, nebula, theme, colours, visual design · see: src/ui/map.ts, src/styles.css

A star map over nebulae, each system a glowing star with a name plate and a dot a sector. Land is one translucent sweep in its holder's colour. Words are kept few: icons and numbers first, a tooltip for the rest.

## Each side's screen
`lore` · also: HUD, skin, plates, hide and bark, metal, menu style, fonts, lettering, interface art · see: src/styles.css, scripts/plates.ts

The Thunder Marines' is black plate with gold rules, clipped corners, Roman capitals and stamped numbers. The menus are a warship's plates: worn, rusted, chipped. The Wooka's is hide and bark with lashed edges and daubed letters.

## How the models are made
`lore` · also: 3D, art files, assets, voxel, textures, three.js, where do the models come from, licence · see: src/battle/models.ts, src/battle/film-sets.ts

In code, from simple shapes, with textures drawn on a canvas: no files to load or license. `/lineup.html` under `bun run dev` turns every one round. Things that die come apart in chunks.

## The two fleets
`lore` · also: furry side's spaceships, drawing, artwork for ships, spaceship design, what do the ships look like, rafts, logs, wedge, sails, village · see: src/battle/models.ts

Built of voxels, like a toy village. The Marines fly long stepped wedges, black with white trim and rows of lit windows, with darts for fighters. The Wooka fly villages on rafts of lashed logs, with huts, a tree, patched sails and a carved head on the bow, and launch hollowed-out logs.

## Seeing the fight
`lore` · also: big screen, letters size, television, readable, laser colours, bolts, red, text size, feedback · see: src/big.css, src/battle/view.ts

Shots are glowing bolts you can follow, red for the Marines, an amber blur for thrown rock. A hit marks the crosshair, being hit reddens the edge, near blasts shake the camera. On a window of 1100 by 600 or more every letter is at least 24 px.
