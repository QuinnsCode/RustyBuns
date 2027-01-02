## Cell dice
`piece` · also: hash, value noise, procedural world, scatter, seed, random by position, terrain · see: packages/util/src/cell.ts, packages/util/pieces/samples/cell.html

Gives each square of the ground its own random number, the same every time. Trees, dens and hills stay put with nothing saved or sent.

- When: a world too big to store, or one that friends must see alike.
- Feel: about 0.3 to 0.4 of the squares filled looks wild, not full. Keep things in the middle half of their square so none touch. For hills, add a big slow noise and a small quick one.
- Wrong: one salt for two questions makes them match (every tall tree is red). Square 0, 0 with salt 0 always rolls 0. Floor a position before you ask.
- Used by: Mythic Masters
