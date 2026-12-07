# Atoms, crystal, junction

Three models for Learn's physics lessons, from `@rustybuns/models/atoms`. Each is a pure function of its options and a
seed, and returns a three.js `Group` with named parts. Nothing is baked, and no textures are needed. The default
colours are the house colours (`LEARN_COLORS`: graphite, clay `#b5774a`, a pine-teal accent). Pass `colors` to change
them. Teal is negative charge (electrons, acceptor ions). Clay is positive charge (protons, holes, donor ions).

Stills: [`docs/shots-learn-atoms/`](shots-learn-atoms/). Remake them with `bun packages/models/scratch/atoms/shoot.ts`.

## `atom({ element, seed })`

An atom. The nucleus holds the protons and neutrons of the element's most common isotope. The electrons are a
probability cloud, one `Points` for each shell, sampled from hydrogen-like orbitals: s is a sphere, p is two lobes, d
is the five d shapes. Slater's rules give each subshell its screened charge. The density falls off with the radius as
the orbital's does.

- **Units:** 1 unit = 1 Å. The nucleus is drawn about 10⁴ times too big, because a real nucleus is too small to see.
- **Elements:** `H`, `B`, `C`, `Si`, `P`, `Ge` (`ELEMENTS` has their counts and configurations).
- **Options:**
  - `valenceOnly`: show only the outer shell's s and p electrons.
  - `guides`: add a faint ring at each shell's mean radius.
  - `pointsPerElectron`: points sampled for each electron (default 600).
  - `nucleusRadius`, `pointSize`: the drawn sizes.
- **Parts:** `nucleus` holds `protons` and `neutrons` (instanced). `cloud` holds `shell-1`, `shell-2` and so on, and
  `guide-<n>` if guides are on. The valence shell is teal.
- **Returns** `shells` (each with `n`, `electrons`, `valence`, `points` and `radius`), plus `protons`, `neutrons` and
  `electrons`.

## `orbital({ n, l, m, zeff, seed })`

One electron's orbital as a probability cloud, one `Points` named `orbital-<n><s|p|d>-<m>`, sampled the way `atom()`
samples its shells. `m` picks the real orbital: p is x, y, z (0, 1, 2); d is xy, yz, xz, x²−y², z² (0 to 4). `zeff`
is the charge the electron feels: 1 for hydrogen, `slaterZeff` for one in a bigger atom. There is no nucleus; draw
one at the origin at the size your view needs.

- **Units:** 1 unit = 1 Å.
- **Options:** `points` (default 600), `reach` (no point farther out, Å), `pointSize`, `color` (default teal),
  `opacity`.
- **Throws** a `RangeError` for an orbital that doesn't exist (l ≥ n, m out of range, zeff ≤ 0).

## `siliconCrystal({ cells, seed, dopants })`

The diamond-cubic lattice: two face-centred cubic lattices, offset by a/4 (1,1,1), with a = 5.431 Å. Each atom bonds
to 4 neighbours, 2.35 Å away, at 109.47°. There are `cells`³ unit cells, and the block is centred on the origin.

- **Units:** 1 unit = 1 Å. Atoms are balls of 0.55 Å (ball and stick), not drawn to their covalent radius.
- **Dopants:** `[{ kind: "P" }, { kind: "B", site: 12 }]`. A dopant without a `site` takes an interior site picked
  from the seed. Phosphorus has a spare electron, placed in the empty tetrahedral space next to it. Boron leaves one of
  its four bonds one electron short, and that missing electron is the hole.
- **Parts:** `atoms-si`, `atoms-p`, `atoms-b`, `bonds`, `bond-electrons` (two dots on each bond), `free-electrons` and
  `holes`. Each part is one `InstancedMesh`.
- **Returns** `sites` (each with `position`, `kind` and `interior`), `bonds` (pairs of site indices), `bondLength`, and
  `electrons` and `holes` (the positions a lesson animates from).
- **Cost at 4×4×4 cells:** 621 atoms and 1024 bonds. With one P and one B, that is 7 draw calls and about 103k
  triangles. `quality: "low"` gives about 62k.

## `pnJunction({ seed, width0, builtIn, dopingRatio })`

An abrupt N/P junction, cut open. The N side is −x and the P side is +x. The block's front half is cut away to show
the face at z = 0, and a faint ghost of the removed half stays in place.

- **Units:** 1 unit = 1 µm. The default block is 12 × 4 × 4. The proportions are schematic.
- **Bias:** call `update(bias)` (in volts, positive is forward). It sets the depletion width to
  W = W0 · √((Vbi − V) / Vbi). The width is split between the sides as xn : xp = N_A : N_D. Forward bias is held at
  0.95 Vbi or below, because past Vbi this picture stops being true. `widthAt(bias)` gives the width without changing
  anything.
- **Parts:** the groups are `n` (`n-block`), `p` (`p-block`), `depletion` (`depletion-region`, `donor-ions` (+) and
  `acceptor-ions` (−)), `contacts` (`contact-n` and `contact-p`), `carriers` (`electrons` and `holes`), and `ghost`.
- **How the parts behave:** each dopant spot is a donor or an acceptor. Outside the depletion region, its carrier shows
  next to it. Inside the region, it shows as a bare ion. So changing the bias only changes the instance counts.
- **Returns** `state` (the bias, the width, xn, xp and the counts), and `visible()`, which gives the carriers showing
  now, for a lesson to animate.
