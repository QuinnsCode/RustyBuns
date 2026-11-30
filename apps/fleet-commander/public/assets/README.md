# Story scene models

Drop a binary glTF here named after its asset id and the scenes use it in place of the placeholder:
`cast.commander.glb`, `cast.captain.glb`, `cast.director.glb`, `set.bridge.glb`, `set.hangar.glb`,
`set.flagbridge.glb`, `prop.holotable.glb`, `ship.ours.glb`, `ship.enemy.glb`, `ship.carrier.glb`, and so on
(every id is in `src/story/assets.json`). Nothing else changes.

A model is scaled to the placeholder's size (characters by height, the rest by their longest side), stands on its
anchor (ships and wings are centred on it) and faces +z. If one faces the wrong way, set `yaw` (radians) on its
line in `assets.json`.
