# Playground

One static page that lists every app with a way to try it: **Play** where there is a live browser build, **Download** where there is a desktop release, **Source** always. The list is `public/apps.json`; add a line when an app goes live. Each entry also carries `stage` (1 Sketch, 2 Alpha, 3 Beta, 4 Solid, drawn as a four-pip meter) and `best`, the systems it plays best on (`phone`, `tablet`, `desktop`, `gamepad`), drawn as slow lava-lamp Lucide icons. Once an app is on the App Store, add its listing as `store` and the phone icon becomes a store link; `note` replaces "Coming soon" on an app with no play link ("Parked for now"), and `soon: true` holds a deployed app back as coming soon (no Play link here or in the README) until the owner says it is ready. `group` says which shelf it stands on: `gateway` (codeSplitter and eqosys, the Staff picks shelf on top), `games` (the eqosys game suite) or `apps` (the app suite); the order inside a group is the file's order. A menu down the left (search, Surprise me, a link per section with its count), laid out as eqosys's home lays out its own, becomes a pane over the list on a phone.

**Products and their pitch.** An entry with a `why` (`solves`, `need`, `better`: the problem it takes away, when you need it, why it beats the usual answer) is a product: it sits in **Products** above the games with those three lines on its card. Write what it does for a person, never how it is built. `agents` is the link to its guide for AI agents (its own `AGENTS.md`, or a live page) and `calls` the ways an agent can call it; both show under **For agents**. `bun run llms` retells the whole list as `public/llms.txt`, the page an agent reads first; the test fails when it is out of step.

**Live:** https://rustybuns-playground.notryanquinn.workers.dev · on [eqosys](https://eqosys.qntbr.com)

Below the cards, a strip that scrolls sideways shows each framework example rated Fresh, Warm, Day-old or Stale: the framework version it pins against npm's latest (on it, a patch behind, a minor behind, a major behind). `public/frameworks.json` is written by `bun run fresh`; run it after bumping an example, and add a new example to `FRAMEWORKS` in `scripts/fresh.ts`.

```bash
bun run dev       # the page on localhost
bun run deploy    # your Cloudflare account, static assets only
```

It is assets only, no Worker code, so it bills nothing past the free static tier. Visits are counted on eqosys instead: the page sends a beacon to `eqosys.qntbr.com/api/visit` when it opens and on the first tap, key or scroll (not from localhost), and the super admin reads them on eqosys's Visitors tab.

## The video store

The apps sit in a 90s-style video store of our own (Rusty Buns Video, not any real chain's name or logo), set in a plain, well-lit office space of the empty-yellow-rooms kind: a drop ceiling of grey tiles with recessed light panels, yellowed wallpaper lit flat and even, a drywall soffit over each section with stand-off letters (Staff Picks, Whats Hot for the products, Games, Apps) and old TVs set in it playing the apps, a paper sign taped under it, office shelving, laminate cabinets, a brown rubber baseboard and beige loop carpet. The shelving and the TVs follow the owner's photo of a real store. Every app is a tape box standing face out on a shelf, and short rows are filled out with empty shelf as a real wall is. The box front is the app's screenshot as a poster, with a coloured title (its colour comes from the name) and a round "Play now" sticker when it is live. The yellow price tag on the shelf lip is its stage. Tap a box and it turns over: the back has the one line, the pitch, the credit, the systems it plays best on, and the buttons. A walk-around 3D store, with a ramp up to a second level, comes next.

## The shelf

After the apps, **Parts on the shelf** lists the packages a game can add (models, rigs, terrain, controls, the UI kit, the native renderer): a picture, what it does, the line that adds it (`bun add @rustybuns/<part>` for the published ones, a `workspace:*` line for the rest) with a copy button, and the apps that use it. `public/shelf.json` is written by `bun run shelf` from each package's own `package.json`: its `description` is what it does, and a `shelf` field (`{ "name": "Models", "picture": "skate-tech-park" }`) puts it on the shelf, the picture being the screenshot of an app that uses it. A package without that field stays off. Run it after adding a part or changing a description; the test fails when the file is stale. A maker's own parts, published from their studio, come later.

## Putting an app on it

A browser app with no host needs a `wrangler.jsonc` with `"assets": { "directory": "<its dist>" }` and a `deploy` script (`splat-spray` and `hello-world` are the smallest). Deploy it, then add its `play` URL to `apps.json`. An app with "use server" actions (`fm-daw`, `auto-rig`, `splat-rooms`, `motion-midi`) runs `rustybuns boundary` before its `vite build`, so those actions become proxies that fail on the web and the page falls back. Those and `mythic-masters` and `hippo-tycoon` deploy through `rustybuns`: in the app's folder, `bunx rustybuns plan`, then `bun run deploy`. Each pins its Worker's name (`targets.edge.workerName`), so the URL is `<app>.<subdomain>.workers.dev`. Apps that need their desktop host (`tscircuit-desktop`, `meshy-studio`) take more work first.

## Look

Brawler type, paper buttons and orange (the kit's `.ui-btn` from `packages/ui`, themed with `--ui-*` tokens on `main`; `public/ui.js` is that kit bundled by `bun run ui`, rerun it when the kit changes), and eqosys's day-and-night sky behind it. The sky is baked into `public/index.html` between the `sky` markers; after changing `apps/eqosys/src/app/Sky.tsx`, run `bun run sky` to refresh it. A System / Day / Night switch sits top right (and double-clicking the sun or the moon swaps day and night), as on eqosys; its script and buttons (`Theme.tsx`) are baked in by the same command. eqosys, the account layer, shows a pocket copy of its sky on the same clock instead of a screenshot. Every other card carries the screenshot eqosys shows for that app, or, when there is none, its entry's `image` (Druids Curse uses its site's og:image): `bun run card-shots` at the repo root shoots an app and writes `apps/eqosys/public/cards/<app>.jpg` and the same picture into `public/shots/`, and an app with none just has no picture.

## Checking screen sizes

`bun run dev`, then `bun run sizes <page url>` (open http://localhost:8800) shows the page at once in real-size frames: iPhone SE, 15 and Pro Max, iPhone Duo (outer and open, each both ways), iPad and laptop. Look at it after any layout change; the list is `SIZES` in `scripts/sizes.ts`.
