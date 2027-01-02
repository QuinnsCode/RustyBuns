# Page Ninja

> **What it proves:** a web page is already a level. The game runs inside the page, so the browser says where every word, button and picture is, and a search that plays the real physics makes sure each level can be finished.

## Use it

**What it is:** a momentum ninja platformer on any web page. Lines of text, buttons and pictures are the floors and walls. Each screenful is one level, and its door scrolls down to the next.

**Use:** in `apps/page-ninja`, `bun run dev`, then open http://127.0.0.1:4710/ and paste a link. A link works after `#` too.

**Account:** none. Nothing is saved.

- **A D or arrows** run, **Space** jumps (hold it to go higher), and Space on a wall jumps off it.
- **Hold click** to swing. The thin curves go to the buttons, links and pictures the rope could catch. The blue line is its best guess from where your cursor is. Hold to wind in, let go to fly. **E** does it without a click.
- Touch the **blue switch**, then the **door**. Gold adds time. Mines, drones and a long fall kill.
- **R** again, **H** shows a way through, **N** skips the level, **Esc** stops.
- **Cmd+K** in the bar above the page has the same.

**Two ways in.** The link box fetches a copy of the page without its scripts, which suits pages that arrive with their words in them (GitHub, Wikipedia, most blogs). For a page that needs you signed in, or that draws itself with scripts, drag **Play here** to your bookmarks bar and press it on that page. Press it again to stop.

## How it's built

- `src/sim.ts`: how he moves, 60 steps a second, nothing random. Also what the rope could catch.
- `src/level.ts`: a level from a list of boxes. It plays the physics from the start until it has been everywhere it can, puts the switch, door and gold where it got to, and keeps mines and drones off the way it went. That way is what H plays. It never uses the rope, so the rope is only ever a shortcut.
- `src/read-page.ts`: the boxes on screen now. No screenshot: the browser knows where each line is to the pixel.
- `src/play.ts`, `src/ninja.ts`: the game drawn over the page, and the ninja.
- `src/serve.ts`: the link box, the game as one script, and the copy. The copy is sandboxed and only this computer's own page may ask for one. It is a local tool: hosting it would make it an open proxy.

`window.pageNinja.state()` in the page says how the game is going; `pageNinja.order("way")` plays the way through.

Not in it yet: touch controls, sound, and best times.
