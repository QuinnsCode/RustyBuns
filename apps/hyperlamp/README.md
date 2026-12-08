# Hyperlamp

> A tesseract traced by rows of lava lamps (512 of them), where every wax bubble holds the tesseract again. A visualizer, no game: one static page, no Worker code.

**Live:** https://hyperlamp.notryanquinn.workers.dev (after the first `bun run deploy`)

## Run it

```
cd apps/hyperlamp
bun run dev       # in the browser
bun run deploy    # build and ship to Workers static assets (the owner's Cloudflare sign-in)
```

## Moving around

Free roam is the default; the layers button switches to tiers (cube, lamp, bubble, one step at a time).

- **Click a lamp** to focus it: the camera locks on and frames it. Click it again to go nearer; about three clicks fall into the universe in its bubble.
- **Tab / Shift+Tab** or **← →** (or the ‹ › buttons) walk to the next lamp along the edges, so walking traces the tesseract.
- **Enter / ↑** steps in, **Backspace / ↓** steps out. Wheel and pinch zoom; drag pans (free roam).
- **Esc** lets go of the lamp; a second Esc hands Tab back to the controls.
- Space spins, `d` auto-dives, `m` swaps modes. Cmd+K lists everything.

## For agents

Every control is a command (`hyperlamp_in`, `_next`, `_mode`, ...) on WebMCP and `window.__commands`. `hyperlamp_state` reads the mode, tier, universe depth and focused lamp number.

The page started as the claude.ai artifact R9hCeAYrnmtb8CStk8yYXd; this folder is now the source.
