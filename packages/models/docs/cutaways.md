# Diode, transistor, tube, board

Four cut-away models for Learn's lessons on parts and boards, from `@rustybuns/models/cutaways`. Each is a pure
function of its options and a seed. Each returns a three.js `Group` with named parts, so a lesson can light, hide or
label one. There are no textures. The default colours are the house colours (`LEARN_COLORS` in
[atoms](atoms.md)) plus the materials (`CUTAWAY_COLORS`: copper, glass, a moulded body, FR-4, solder mask). Pass
`colors` to change any of them. Teal is negative (N-type silicon), and clay is positive (P-type).

Every model takes `view`:

- `"whole"`: the model as you hold it.
- `"cutaway"`: a quarter of the shell is taken off, facing +z, so the inside shows.
- `"exploded"`: the parts are pulled apart.

The cut is not a boolean. Each shell is lathed over three quarters of a turn.

Stills: [`docs/shots-learn-cutaways/`](shots-learn-cutaways/). Remake them with
`bun packages/models/scratch/cutaways/shoot.ts`. `cost(group)` gives the draw calls and triangles.

## `diode({ kind, seed, view })`

A through-hole diode standing on its leads, anode up.

- **Units:** 1 unit = 1 mm. The die is drawn about 3 times its real size.
- **Kinds:**
  - `"silicon"` (default): a signal diode in a glass body, with a P region over an N region.
  - `"germanium"`: a glass point-contact diode. A fine wire (the whisker) presses on an N-type germanium chip.
  - `"led"`: a 5 mm LED. The die sits in the reflector cup on the cathode post, and a bond wire runs to the anode
    post.
  - `"schottky"`: a moulded body, with metal straight on N silicon and no P region.
- **Parts:** `body`, `band` (axial kinds), `lead-anode`, `lead-cathode`, `die` with `n-region` and `p-region` (or
  `metal-contact` on the Schottky), and `bond-anode` and `bond-cathode`. Also `whisker` (germanium), and `lens`, `cup`,
  `bond-wire` and `cathode-flat` (LED).
- **Returns** `forwardDrop`, the typical drop in volts at about 1 mA: germanium 0.3, Schottky 0.3, silicon 0.65,
  red LED 1.8. These match Q Amp's clipper swaps. It also returns `flow`, conventional current from anode to cathode.
- The seed bends the leads a little.

## `transistor({ die, seed, view })`

A small plastic transistor (the D-shaped three-lead package). The flat face points to +z, and the die sits on the
middle lead's paddle.

- **Units:** 1 unit = 1 mm. The die is drawn about 4 times its real size.
- **`die: "bjt"`** (default): a vertical NPN. The parts are `layer-collector` (the bulk), `layer-base` (a thin P
  layer; being thin is what lets most of the emitter's electrons cross it) and `layer-emitter` (an N+ well). The leads
  are `lead-emitter`, `lead-collector` (the middle lead, under the die) and `lead-base`. The bond wires are
  `bond-emitter` and `bond-base`.
- **`die: "mosfet"`**: an N-channel enhancement MOSFET. The parts are `body` (the P substrate), `source` and `drain`
  (N+ wells), `oxide`, `gate` and `channel`. The channel is see-through until a lesson lights it. Its leads are
  `lead-source`, `lead-drain` and `lead-gate`. The plastic package is named `package`, because `body` is taken.
- **Returns** `leads`, the lead names left to right.

## `tube({ kind, seed, view })`

A glass vacuum tube standing on its pins.

- **Units:** 1 unit = 1 mm.
- **Kinds:**
  - `"triode"` (default): a small 9-pin preamp tube with two triode units side by side.
  - `"pentode"`: a power tube on an 8-pin base with a key post.
  - `"beam-tetrode"`: a power tube on an 8-pin base with a key post.
- **Parts:** `envelope`, `getter` and `getter-flash` (the seed sets how far the flash reaches down the glass),
  `pins`, `mica-top`, `mica-bottom`, and `base` and `key` on power tubes. Each unit is a group, `unit-1` and `unit-2`.
  A unit holds `heater` (it warms the cathode but gives no electrons), `cathode`, `control-grid` (a wound helix on two
  side rods) and `plate`. A power unit adds `screen-grid`. A pentode adds `suppressor-grid`. A beam tetrode adds
  `beam-plates` instead of a third grid.
- **Returns** `units`. Each unit has its `axis` and `height`, and its `radii`: heater, cathode, grid, screen,
  suppressor and plate. A lesson can fly electrons out from the cathode, past the grids, to the plate.

## `boardStack({ layers, seed, explode, exaggeration })`

A 20 by 12 mm piece of a circuit board. Its front edge cuts one plated via (0.3 mm drill) and one through-hole pad
(1.0 mm drill) in half, so both barrels show.

- **Units:** 1 unit = 1 mm. The real thicknesses are a 1.6 mm board and 35 µm (1 oz) copper. The solder mask is
  25 µm and the silkscreen 15 µm. The thin layers (copper, mask, silkscreen) are drawn `exaggeration` times thicker
  (default 6), so they show. The core and prepreg are drawn true. `BOARD_THICKNESS` has the numbers.
- **Layers**, top first: `silkscreen-top`, `mask-top`, `copper-top` (traces and pads, not a full sheet),
  `core`, `copper-bottom` (the ground plane) and `mask-bottom`. On a 4-layer board, `prepreg-top`,
  `copper-inner-1`, `core`, `copper-inner-2` and `prepreg-bottom` sit between the outer coppers.
- **Other parts:** `via`, `through-hole` and `pad-bottom`.
- **Returns** `layers` in stack order (each with `name`, `kind`, `real` and `drawn` thickness, and `object`),
  `thickness` and `exaggeration`.
- **`setExplode(t)`** pulls the layers apart from 0 to 1 without a rebuild. The plating stretches to reach both
  coppers.
- The seed moves the holes and routes the traces a little. The traces never cross, because one copper layer can't.
