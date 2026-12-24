# The walk-in store on each platform

What the 3D store (`store.ts`) does on each kind of device, what works there and what doesn't. Keep it current: when you change a tier, run `bun run platforms` (the table below comes from `quality.ts`, and `test/quality.test.ts` fails when it is stale). When you learn something about a platform (a browser update, a bug report, a real-device check), add a line under **News** with the date and fix the platform's row.

## Tiers

The store picks one tier at load: phones low, tablets and small machines mid, everything else high. `?quality=low|mid|high` forces one. The page notes the tier on `#walkin` as `data-quality` and the draws in the last frame as `data-calls`.

<!-- tiers -->
| Tier | Who | Max pixel ratio | MSAA | Textures | Anisotropy | Pictures | Shading | View | Steps down under (fps) |
|---|---|---|---|---|---|---|---|---|---|
| low | Phones (touch, short side under 600 px), or ?quality=low | 1.5 | off | 50% | 2x | small | lambert | 16 m | 40 |
| mid | Tablets, small laptops (4 cores or 4 GB or fewer), or ?quality=mid | 1.75 | off | 75% | 4x | full | standard | 19 m | 45 |
| high | Desktops and laptops, or ?quality=high | 2 | on | 100% | 8x | full | physical | 22 m | 50 |
<!-- /tiers -->

- **Shading.** lambert lights by colour only (no PBR maths per pixel). standard is PBR. physical adds a clearcoat to the tape cases, desktop only.
- **Level of detail.** The two copies of the store either side (it loops) draw each tape as one box with its cover all round, not four draws. Nothing past the haze is drawn: the camera's far plane sits just past the haze's end, and the phone's view is shortest.
- **Draws.** Shelving, the back wall, the ceiling, signs and the TV bezels are merged into one mesh per material for each 4.2 m stretch of floor. A tape is four draws (spine, plastic, cover, back), not six.
- **Soft light.** The shadows under shelves and at the units' feet, and the glow round the ceiling lights, are vertex colours (`tint` in `store.ts`), the same on every tier. They add corners to the shapes, not draws, textures or lights.
- **Render on demand.** A frame is drawn only when the camera or a tape is moving or a picture just came in. Standing still costs no GPU time.
- **Loading.** The landing aisle's pictures are fetched first (high priority); the rest of the catalog's wait until those are in, or two seconds. Covers and signs draw at once in the fallback fonts and again when the brand fonts land, so Google Fonts never holds the shelves blank. The page fetches its four JSON files at once. A phone loads `shots/sm/` (longest side 280 px, about 10 KB each; `bun run small-shots` after `card-shots`).
- **Pixel step-down.** While moving, if the frame rate stays under the tier's floor for 60 frames, the pixel ratio drops by 0.25, down to 1 at the least (shown as `data-ratio`).

Measured in headless Chrome (SwiftShader), the fullest aisle then the walkway, 2026-12-12:

| | Draws a frame, moving | Draws in 2 s standing still |
|---|---|---|
| Phone 393x852, before | 756 | 129,360 |
| Phone 393x852, low | 135 | 0 |
| Laptop 1440x900, before | 1,152 | 138,240 |
| Laptop 1440x900, high | 201 | 0 |

Load on an iPhone XR as Chrome emulates it (414x896, CPU 4x slower, slow 4G: 1.6 Mbps, 150 ms), local HTTP/1.1 server with gzip, 2026-12-12:

| | Store on screen | Landing aisle's covers in | Bytes by then |
|---|---|---|---|
| Before | 1.7 s | 9.7 s | 1.6 MB |
| After | 1.7 s | 4.5 s | 450 KB |

The store's script (three.js, 146 KB gzipped) is most of the first 1.7 s. Cloudflare serves over HTTP/2 or 3, where the landing pictures share one connection, so the real figure should be lower; check on a real phone.

## Platforms

| Platform | Tier | Works | Doesn't, or watch for |
|---|---|---|---|
| iPhone, Safari and every iOS browser (all WebKit) | low | WebGL 2 (iOS 15 and up), touch swipes, the ‹ › slide along a shelf, 48 px walk buttons, small pictures. iPhone XR (A12, 3 GB) is the slowest phone we aim at. | Reports 3 device pixels per CSS pixel, so full resolution is 9x the pixels: capped at 1.5. Safari caps total canvas memory, so the covers are drawn at half size. Low Power Mode holds frames to 30 fps, which trips the step-down to ratio 1. No `navigator.deviceMemory`. `viewport-fit=cover` is not set, so the page stays clear of the notch and home bar. |
| iPad, Safari | mid | As iPhone, with a whole shelf on screen held sideways | iPadOS Safari may say it is a Mac; it still reports a coarse pointer, which is what picks mid. |
| Android phone, Chrome | low | WebGL 2, touch | GPUs vary most here: the step-down is the safety net. `deviceMemory` is read but only affects non-phones. |
| Android tablet, foldable open | mid | | A foldable's open screen (short side over 600) counts as a tablet. |
| Desktop Chrome, Edge | high (mid on 4 cores or 4 GB) | Everything | |
| Desktop Safari | high (mid on 4 cores) | Everything | No `deviceMemory`, so only cores can drop it to mid. |
| Desktop Firefox | high (mid on 4 cores) | Everything | No `deviceMemory`. |
| No WebGL (old devices, locked-down browsers) | none | The page drops to `?classic`, the flat wall | No 3D. |

On a real device, open the page with `?hud`: a box top right shows the tier, frames a second (counted while something moves; 0 standing still is right), draws, pixel ratio and when the landing covers came in. Put those under News.

Not checked yet: a real iPhone or Android phone. The numbers above are from emulation; add a real device's frame rate under News when someone has one.

## News

- 2026-12-13: No more 404s for pictures that don't exist. Most apps have no `-tall` key art, and the store and the flat wall each paid a round trip (about 150 ms on a slow line) before trying the wide picture: 21 404s on a landing load, now 0. `bun run small-shots` writes the list (shots.json for the store, the `/*shots*/` markers in index.html for the wall), and `bun run card-shots` runs it.
- 2026-12-13: The owner's iPhone: "nearly no different, slow" after the tiers shipped. Found: the sky's clock (an inherited animated property on `body`) restyled the whole page every frame behind the store, and the walk bar's frosted blur was redone every frame. The sky now stops inside the store, the blur is off on touch screens; `?hud` added for real-device numbers.
- 2026-12-12: Load path: small pictures on phones, landing aisle first, no waiting on fonts, JSON fetched at once. Throttled XR: covers in 4.5 s, was 9.7 s.
- 2026-12-12: Tiers added. Phones went from about 756 draws a frame to 135 and stop drawing when still; covers are half size; flat shading on phones; walk buttons 48 px on touch screens.
