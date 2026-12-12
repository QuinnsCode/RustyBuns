# Coffee Visualizer

> Coffee and cream marbling live in dark oil-painting swirls across the whole screen. Roast it light or dark, pour in creamer, stir it with a drag, or put it in a lava lamp.

One static page, drawn live by one WebGL shader. No game, no account, no server code.

## Run it

```
cd apps/coffeelamp
bun run dev       # wrangler dev, bundles the Cmd+K menu
bun run deploy    # ships to Workers static assets (the owner's Cloudflare sign-in)
```

## What it does

- **The full screen** is where it opens: the coffee fills the window (the browser can only go truly full screen after a tap).
- **The lava lamp** (the round button, which shows a little lamp, or F). A glass on a brass base and cap, lit from the bulb below. The coffee inside is noise warped by noise warped by noise, drifting slowly up, with thin sand-painting veins along the flow. It is the same oil look as the Learn certificate card in `apps/fm-daw` (`learn-cert-3d.ts`), tuned for coffee.
- **Roast** (a fader) runs from light, amber with gold veins, to dark, near black with bronze veins. The colour eases to the new roast.
- **Creamer** (a fader). Raising it pours, by real physics. In the air the stream falls under gravity (head and tail both speed up), thins as it speeds up, and necks into beads on a long fall (surface tension's Rayleigh-Plateau ripple). In the glass a small fluid simulation takes over (stable fluids: advection, a pressure solve, vorticity confinement): the jet lands and rolls into a vortex ring, cold cream sinks and billows, and the bulb's heat turns the glass over slowly. Cream goes in at about 12% a second; what fades from the plumes marbles through the whole glass. Lowering the fader clears it quickly.
- **Stir**: a drag pushes the simulated fluid itself (and nudges the marble), so you can swirl a plume of cream.
- **Back to the full screen** (the same button, now arrows, or F): the coffee fills the screen again and the browser goes full screen where it allows. Leaving full screen (Esc) goes back to the lamp. Both icons sit in one centred cell, so swapping them never shifts the button.
- **The controls are a marshmallow.** The pale panel sinks out of sight after a few still seconds (six the first time) and bubbles back up with a squash and a bob when you move the pointer, tap or press a key. It stays up while the pointer is on it. With reduced motion it only fades, and the coffee stands still.
- The faders are remembered in the browser. Cmd/Ctrl+K: set the roast, pour creamer, swap to the lamp and back.

## For a probe or an agent

`window.coffeeLamp`:

- `set({ roast, cream })`: either fader, 0 to 100.
- `fill(on)`: fill the screen (where it opens), or go to the lamp.
- `wake()`: bring the controls up.
- `state()`: `{ roast, cream, inGlass, mixed, pouring, full }`. `inGlass` is how much creamer has been poured so far, `mixed` how much of it has marbled through (the rest is still plume).

## The trailer

A 46-second film: a slow drift low over a landscape of coffee (the lamp's marble as a glossy height field), under slow pads and a heartbeat of bass, all made from code. `bun apps/coffeelamp/trailer/shoot.ts` renders it to `trailer/out/coffee-lamp-trailer.mp4` (`--stills` for six frames first). `timeline.ts` is shared by the picture (`film.html`) and the music (`score.ts`), so chords, the cream bloom and the title land together. Output is not committed.

## Link preview

`public/og.png` (1200x630) is what X, Slack and iMessage show for a link: the visualizer itself, filling the frame at a medium roast with medium creamer, and the name in dark brown on a marshmallow plate in the middle (X lays the site name over the bottom-left corner, and square crops keep the middle). `bun apps/coffeelamp/og.ts` reshoots it. The `og:` and `twitter:` tags in `index.html` point at the live address (`coffeelamp.notryanquinn.workers.dev`), because X only reads an absolute image URL. The card shows once the page is deployed.

## Files

- `public/index.html`: the page, its shader and its controls.
- `menu.ts`: the Cmd+K commands, bundled by wrangler to `public/menu.js` (not committed).
