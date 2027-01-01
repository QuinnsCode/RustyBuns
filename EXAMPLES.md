# Examples

Games, music makers and 3D tools you can run on your own computer. This page covers the ones made to play with; every app, frameworks and test fixtures included, is in the [README](README.md#see-it-work). Pick one, paste two lines into the terminal, and it opens in a window.

(These live in `apps/`; the framework samples, which prove `rustybuns init` reads each framework, sit apart in [`apps/frameworks/`](apps/frameworks/README.md). They are not part of any published package: installing `@rustybuns/cli` never downloads them.)

## Before your first app (do this once)

1. **Install Bun** (the program that runs everything). On a Mac or Linux, paste this into the terminal and press Enter (on Windows, paste `powershell -c "irm bun.sh/install.ps1 | iex"` instead):
   ```
   curl -fsSL https://bun.sh/install | bash
   ```
   Then close the terminal and open a new one.
2. **Get a small copy of the code.** This downloads the shared parts only, not all 50 apps:
   ```
   git clone --depth 1 --filter=blob:none --sparse https://github.com/QuinnsCode/RustyBuns.git
   cd RustyBuns
   git sparse-checkout add scripts
   ```

That's it. Now pick an app. Under each app, the **Start it** box begins with `bun run get <app>`. That line downloads that app (and any app it needs), and installs only its parts. You can get as many apps as you want, one at a time. To see the list, type `bun run get`.

**Want every app at once?** Use `git clone https://github.com/QuinnsCode/RustyBuns.git`, then `cd RustyBuns` and `bun install`. This is a big download: more than 1 GB of code and many GB of packages.

**Just want to play?** Hippo Tycoon, Park Hide & Seek, Super Spy Splat Shot and FM Groovebox also come as a ready-made download: no Bun, no clone. Use the **Download** link under the app, pick the file for your computer, and follow the steps on that page to open it (it's not signed yet, so your Mac or Windows will ask once).

## How every app works

- **Start:** paste the lines under **Start it**, from the `RustyBuns` folder. A window opens by itself.
- **Stop:** click the terminal and press <kbd>Ctrl</kbd> + <kbd>C</kbd>.
- **Try a different app:** type `cd ../..` to go back to the `RustyBuns` folder, then start the next one.
- **Stuck?** Every app has a **Full guide** link with all the details.

## Pick one

| App | What you do | Setup |
|---|---|---|
| [Hippo Tycoon](#hippo-tycoon) | Be a greedy hippo and chomp the most oil money | ⭐ Easy |
| [Park Hide & Seek](#park-hide--seek) | Hide from park rangers in any of the 64 national parks (or be the ranger), and find Bigfoot first | ⭐ Easy |
| [Super Spy Splat Shot](#super-spy-splat-shot) | Find hidden things in a pitch-dark room with a scanner | ⭐ Easy |
| [FM Groovebox](#fm-groovebox-fm-daw) | Make beats and songs with your computer keyboard | ⭐ Easy |
| [Auto Rig](#auto-rig) | Give a 3D model bones, then pose it like a puppet | ⭐ Easy |
| [Motion MIDI](#motion-midi) | Press play and race two music engines | ⭐ Easy |
| [Git Recon](#git-recon) | Fight a toy-soldier battle inside a real codebase | ⭐ Easy |
| [Two Fronts](#two-fronts) | Lead the Thunder Marines against the Wooka horde | ⭐ Easy |
| [Skate Tech Park](#skate-tech-park) | Ride a giant fingerboard, or a rocket roadster | ⭐ Easy |
| [Mythic Masters](#mythic-masters) | Brawl as a beast from folklore, from a jackalope to a lake monster | ⭐ Easy |
| [Delayed Reaction](#delayed-reaction) | Answer the beat a bar late, on your phone | ⭐ Easy |
| [Alien Disc Golf](#alien-disc-golf) | Throw a disc around the planet on today's real wind | ⭐ Easy |
| [Excalibrawl](#excalibrawl) | Watch two AI models fight a drawing battle every hour | ⭐ Easy |
| [What Would Fantano Say?](#what-would-fantano-say) | Get a joke review of your favourite song | ⭐ Easy |
| [AT Lens](#at-lens) | See how a social network finds your account, step by step | ⭐ Easy |
| [GeoBoxQ](#geoboxq) | Find the smallest box that fits all your stuff, boxes inside boxes too | ⭐ Easy |
| [VoxModel](#voxmodel) | Hear how a comma or a "..." changes the pace of a spoken line, in your own cloned voice | ⭐ Easy (⭐⭐ for your own voice) |
| [codeSplitter](#codesplitter) | Watch AI helpers edit the same file at the same time | ⭐⭐ Takes a minute |
| [qCRM](#qcrm) | Keep track of customers, with AI helpers that can use it too | ⭐⭐ Takes a minute |
| [Splat Desktop](#splat-desktop) | Edit 3D scans of real places | ⭐⭐ Takes a minute |
| [Meshy Batch Studio](#meshy-batch-studio) | Turn a folder of drawings into 3D game models | ⭐⭐ Needs a Meshy account |
| [tscircuit Desktop](#tscircuit-desktop) | Design real circuit boards | ⭐⭐⭐ Needs Rust |
| [Splat Rooms](#splat-rooms) | Hunt objects in photo-real 3D rooms | ⭐⭐⭐ Needs a grown-up account |
| [Agent Office](#agent-office) | Run a 3D office where AI helpers write code at desks | ⭐⭐⭐ Needs a grown-up's Claude account |

---

## Hippo Tycoon

**Four angry, greedy hippos around a pan of oil. Slide, chomp the drops, get rich.** Black oil is $1M and gold is $3M. Dodge the brown sludge and the spiky bolts.

![Four hippos chomping oil drops in the pan](apps/hippo-tycoon/docs/gulp.gif)

**Download:** [hippo-tycoon for Mac, Windows and Linux](https://github.com/QuinnsCode/RustyBuns/releases?q=hippo-tycoon-v&expanded=true), or build it yourself:

**Start it:**
```
bun run get hippo-tycoon
cd apps/hippo-tycoon
bun run desktop:dev
```

| Do this | Player 1 | Player 2 |
|---|---|---|
| Slide left / right | <kbd>A</kbd> / <kbd>D</kbd> | <kbd>←</kbd> / <kbd>→</kbd> |
| Chomp | <kbd>W</kbd> or <kbd>Space</kbd> | <kbd>↑</kbd> or <kbd>Enter</kbd> |
| Bellow (scare the others) | <kbd>Q</kbd> | <kbd>/</kbd> |

Gamepads work too.

**Menu:** the game opens on it. Pick **Solo** to play against 3 bots, or **Couch** to share one keyboard with friends. Change the bot difficulty and round length there too. During a game, click **Menu** at the top to go back. **Host a LAN game** lets friends on the same Wi-Fi join from their own computers.

[Full guide →](apps/hippo-tycoon/README.md)

## Park Hide & Seek

**Hide and seek in a real national park, any of the 64.** Campers drop in and hide. Park rangers hunt them with flashlights, and at night it gets spooky. Bigfoot is hiding out there too, where the search area closes in: whoever finds him first wins the round for their side.

**Play it online, no install:** https://park-hide-seek.notryanquinn.workers.dev. Press **Create an online room** and send friends the link, or just press **Play vs AI**.

**Download:** [park-hide-seek for Mac, Windows and Linux](https://github.com/QuinnsCode/RustyBuns/releases?q=park-hide-seek-v&expanded=true), or build it yourself:

**Start it:**
```
bun run get park-hide-seek
cd apps/park-hide-seek
bun run desktop:dev
```

| Do this | Keys |
|---|---|
| Move / run | <kbd>W</kbd> <kbd>A</kbd> <kbd>S</kbd> <kbd>D</kbd> / hold <kbd>Shift</kbd> |
| Look around | Click the game, then move the mouse (<kbd>Esc</kbd> gets your mouse back) |
| Crouch (hide in a bush) | <kbd>C</kbd> |
| First person / third person | <kbd>V</kbd> |
| Map | <kbd>M</kbd> |
| Ranger only: flashlight / call out | <kbd>F</kbd> / <kbd>Q</kbd> |
| Watch someone else after you're caught | <kbd>Tab</kbd> |

**Menu:** type your name and press **Play vs AI**. In the lobby, dress up your camper, pick a place and a time of day (try **Night**), then press **Start the hunt**. The keys are always shown at the bottom of the screen during a game.

[Full guide →](apps/park-hide-seek/README.md)

## Super Spy Splat Shot

**Like I Spy in the dark.** A kid's room with 100 things in it is totally black. Every shot from your scanner lights up a few dots. Find the thing it asks for in the fewest shots. [Play it online](https://supersplatspyshot.notryanquinn.workers.dev): quick play against whoever is on, or With friends through an eqosys party.

**Download:** [splat-spray for Mac, Windows and Linux](https://github.com/QuinnsCode/RustyBuns/releases?q=splat-spray-v&expanded=true), or build it yourself:

**Start it:**
```
bun run get splat-spray
cd apps/splat-spray
bun run desktop:dev
```

| Do this | Keys |
|---|---|
| Scan (shoot dots) | Hold the left mouse button |
| Look around | Right-click and drag, or the arrow keys |
| Pick the thing you found | Hold <kbd>Shift</kbd> and click |
| Next round | <kbd>Space</kbd> |

**Menu:** there isn't one. You start playing right away, and the banner at the top tells you what to find. The **Pick mode** button does the same thing as holding <kbd>Shift</kbd>.

[Full guide →](apps/splat-spray/README.md)

## FM Groovebox (fm-daw)

**Make a beat.** Five drums and three synths, a grid to click in beats, and your computer keyboard turns into a piano. **Turn your speakers down first!**

**Download:** [fm-daw for Mac, Windows and Linux](https://github.com/QuinnsCode/RustyBuns/releases?q=fm-daw-v&expanded=true), or build it yourself:

**Start it:**
```
bun run get fm-daw
cd apps/fm-daw
bun run desktop:dev
```

| Do this | Keys |
|---|---|
| Play / stop | <kbd>Space</kbd> |
| Play notes like a piano | The middle row of letters, <kbd>A</kbd> <kbd>S</kbd> <kbd>D</kbd> <kbd>F</kbd>… (the row above is the black keys) |
| Lower / higher notes | <kbd>Z</kbd> / <kbd>X</kbd> |
| Pick an instrument | <kbd>1</kbd> to <kbd>8</kbd> |
| Record | <kbd>R</kbd> |
| Undo | <kbd>⌘</kbd> + <kbd>Z</kbd> (<kbd>Ctrl</kbd> + <kbd>Z</kbd> on Windows) |
| **Too loud? Stop everything!** | <kbd>Esc</kbd> |

On drums, click squares in the grid to add hits. On synths, drag to draw notes.

**Menu:** there isn't one. Click past the "speakers down" screen and press <kbd>Space</kbd> to hear the demo song.

[Full guide →](apps/fm-daw/README.md)

## Auto Rig

**Give a 3D model a skeleton, then pose it like a puppet.** It works out where the arms, legs and head are all by itself.

**Start it:**
```
bun run get auto-rig
cd apps/auto-rig
bun run desktop:dev
```

| Do this | How |
|---|---|
| Move a hand or foot | Click a dot on the model, then drag the arrows |
| Let the whole body move | Uncheck **Pin the root** |
| Make two hands hold each other | Click one hand, then <kbd>Shift</kbd> + click the other |

**Menu:** it starts on a gingerbread man that's already rigged. The panel on the side has more models (try **Fox**) and **Race the engines**, which shows the Rust and TypeScript versions racing. Drag in your own `.glb` model file to rig it.

[Full guide →](apps/auto-rig/README.md)

## Motion MIDI

**A synthesizer built twice, once in Rust and once in TypeScript.** Press play to hear a song, then see which one is faster.

**Start it:**
```
bun run get motion-midi
cd apps/motion-midi
bun run desktop:dev
```

**Controls:** click **Render and play**, then click **Compare engines**. That's the whole app!

[Full guide →](apps/motion-midi/README.md)

## Splat Desktop

**A 3D editor for "splats"** (3D scans of real places and things). Clean them up, recolor them, and save them.

**Start it** (the first time takes a minute or two):
```
cd apps/splat-desktop
bun scripts/make-test-splat.ts ~/Splats/ring.ply
bun run desktop:dev
```

**Controls:** click **Open folder…**, pick the `Splats` folder in your home folder, then click a scene to edit it. Use Chrome or Edge.

**Menu:** once a scene is open, you're in the full SuperSplat editor, and its menus are at the top.

[Full guide →](apps/splat-desktop/README.md)

## Meshy Batch Studio

**Turn a folder of drawings into 3D models for a game.** Name a picture `flora_oak_h12.png` and you get back a 12 m tall oak tree, ready to drop into a game.

**Needs a Meshy API key** (a paid Meshy plan, and every model costs credits). Then:
```
cd apps/meshy-studio
bun run desktop:dev
```

**Controls:** paste your key, pick a folder, drop pictures on the window, and press **Send**. The finished models land in `002_ready`.

[Full guide →](apps/meshy-studio/README.md)

## tscircuit Desktop

**Design real electronic circuit boards with code**, see them in 3D, and export the files a factory needs to make them.

**Parked for now** (see [its README](apps/tscircuit-desktop/README.md)): tscircuit needs a zod 3 patch upstream, so it won't install.

**Needs Rust first.** Install it from [rustup.rs](https://rustup.rs), then:
```
cd apps/tscircuit-desktop
bun native/build.ts
bun run desktop:dev
```

**Controls:** open the `fixtures` folder inside `apps/tscircuit-desktop` to see a sample board. <kbd>⌘</kbd> + <kbd>S</kbd> (<kbd>Ctrl</kbd> + <kbd>S</kbd> on Windows) saves. Click **Compare engines** to race Rust and TypeScript on your board.

[Full guide →](apps/tscircuit-desktop/README.md)

## Splat Rooms

**Hunt objects in photo-real rooms, in the dark.** Each shot lights up a patch of the room.

**Needs a grown-up:** the rooms come from a dataset that needs a free Hugging Face account and token. See the [full guide](apps/splat-rooms/README.md) for setup, then:
```
cd apps/splat-rooms
bun scripts/fetch-scenes.ts --next 3
bun run desktop:dev
```

| Do this | Keys |
|---|---|
| Look around | Drag the mouse |
| Shoot one splat / spray twenty | <kbd>Space</kbd> / <kbd>Shift</kbd> + <kbd>Space</kbd> |
| Pause | <kbd>Esc</kbd> |

**Menu:** the app opens on it. **How to play** has all the controls. **Quick hunt** drops you in a random room.

## Agent Office

**The cartoon office that helped build Rusty Buns, as one file.** AI helpers sit at desks and write code while you walk around and watch their screens.

**Needs a grown-up:** the helpers are [Claude Code](https://claude.com/claude-code), so someone has to be signed in to it first. Then:
```
cd apps/agent-office
bun run office
```

| Do this | Keys |
|---|---|
| Walk / run | <kbd>W</kbd> <kbd>A</kbd> <kbd>S</kbd> <kbd>D</kbd> / hold <kbd>Shift</kbd> |
| Hire a helper, open its screen, ride the elevator | Walk up and press <kbd>E</kbd> |
| Give a helper a job | <kbd>P</kbd> |
| Close a window | <kbd>Esc</kbd> |

**Menu:** <kbd>Tab</kbd> opens it. The first time, the office shows its password once (write it down), then asks you to ride the elevator and add a project. `bun run desktop:build` makes the one-file version.

[Full guide →](apps/agent-office/README.md)

## Git Recon

**A toy-soldier shooter where the level is a codebase.** Its biggest folders are enemy compounds and its files are buildings: the bigger the file, the taller the building. Play alone, or up to 64 to a battle.

**Play it in your browser:** [https://git-recon.notryanquinn.workers.dev](https://git-recon.notryanquinn.workers.dev), or run it yourself:

**Start it:**
```
bun run get git-recon
cd apps/git-recon
bun run desktop:dev
```

In the desktop app, **Host** opens a battle to friends on the same Wi-Fi, and they pick **Join**.

[Full guide →](apps/git-recon/README.md)

## Two Fronts

**A turn-based war across the galaxy, then real-time battles on the ground and in orbit.** Play the computer, pass one screen around, or play a friend online.

**Play it in your browser:** [https://two-fronts.notryanquinn.workers.dev](https://two-fronts.notryanquinn.workers.dev), or run it yourself:

**Start it:**
```
bun run get two-fronts
cd apps/two-fronts
bun run desktop:dev
```

[Full guide →](apps/two-fronts/README.md)

## Skate Tech Park

**A giant fingerboard with no rider, on a real skate park.** Push, pump, grind the rails and fly the vert. Press <kbd>Tab</kbd> and the board becomes a rocket roadster whose jets fire with every trick. All 64 US national parks are in it, each on its own real ground.

**Play it in your browser:** [https://skatetechpark.notryanquinn.workers.dev](https://skatetechpark.notryanquinn.workers.dev), or run it yourself:

**Start it:**
```
bun run get skate-tech-park
cd apps/skate-tech-park
bun run desktop:dev
```

[Full guide →](apps/skate-tech-park/README.md)

## Mythic Masters

**A 3D arena brawler with 79 beasts from folklore around the world.** Size and weight are real, so a 6 kg jackalope and a tonne of lake monster fight very differently, and flyers have to come down sometime.

**Start it:**
```
bun run get mythic-masters
cd apps/mythic-masters
bun run dev
```

Open the address it prints in your browser.

[Full guide →](apps/mythic-masters/README.md)

## Delayed Reaction

**A rhythm game for your phone.** Sprint down a neon tunnel: a ring calls a note, and you answer it a bar later on one of four thumb pads while your answers echo back through a dub delay.

**Start it:**
```
bun run get delayed-reaction
cd apps/delayed-reaction
bun run dev
```

It prints a LAN address: open it on your phone (same Wi-Fi). `bun run desktop:dev` opens it as a desktop app instead.

[Full guide →](apps/delayed-reaction/README.md)

## Alien Disc Golf

**Disc golf where the course is the whole planet.** Nine holes between random countries on a 3D globe, and the disc rides NOAA's real wind right now. Guess which country you're teeing off from to win a stroke back.

**Play it in your browser:** [https://alien-disc-golf.notryanquinn.workers.dev](https://alien-disc-golf.notryanquinn.workers.dev), or run it yourself:

**Start it:**
```
bun run get alien-disc-golf
cd apps/alien-disc-golf
bun run desktop:dev
```

The desktop app plays on made-up wind; the browser version has the real forecast.

[Full guide →](apps/alien-disc-golf/README.md)

## Excalibrawl

**An AI drawing fight, every hour on the hour.** Two models get the same thing to draw and share one canvas; a third model referees and picks the winner. Watch it live, or replay any old fight.

**Watch it in your browser:** [https://excalibrawl.notryanquinn.workers.dev](https://excalibrawl.notryanquinn.workers.dev), or run it yourself:

**Start it:**
```
bun run get excalibrawl
cd apps/excalibrawl
bun run dev
```

Open the address it prints. Fights start on the hour; open `/api/practice` on that address to start one now.

[Full guide →](apps/excalibrawl/README.md)

## What Would Fantano Say?

**A joke music review for any song you have.** Pick a track, drag to your best 15 seconds, and get a score, a verdict and the best and worst bits. It's a parody, not the real critic. Your phone does the listening; only the short clip is sent.

**Play it in your browser:** [https://what-would-fantano-say.notryanquinn.workers.dev](https://what-would-fantano-say.notryanquinn.workers.dev), or run it yourself:

**Start it:**
```
bun run get what-would-fantano-say
cd apps/what-would-fantano-say
bun run dev
```

Open the address it prints. Run on your own computer, the reviews are guesses from the numbers alone (no AI, and free).

[Full guide →](apps/what-would-fantano-say/README.md)

## AT Lens

**See how a social network finds your account.** Type a handle and watch each step light up: the name points to an ID, the ID to a server, and the server hands back your posts. Then watch the account live as new posts come in.

**Start it:**
```
bun run get at-lens
cd apps/at-lens
bun run edge:dev
```

Open [http://localhost:8787](http://localhost:8787).

[Full guide →](apps/at-lens/README.md)

## GeoBoxQ

**Will it fit in the box?** Make your shipping boxes, make your products, and GeoBoxQ picks the smallest box that takes the lot. Mark a product as one that opens, and smaller things ride inside it, like nesting dolls.

**Try it in your browser:** [https://geoboxq-worker-live-ryanquinn-tjhne4lpmumy6kz5.notryanquinn.workers.dev](https://geoboxq-worker-live-ryanquinn-tjhne4lpmumy6kz5.notryanquinn.workers.dev), or run it yourself:

**Start it:**
```
bun run get geoboxq
cd apps/geoboxq
bun run dev
```

Turn **Box in a box** off to see the answer a tool that treats everything as solid would give.

[Full guide →](apps/geoboxq/README.md)

## VoxModel

**Hear how a comma changes a computer voice.** Type a line and click **Render**. The computer reads it to you. Change a comma to "..." and listen again. Each line shows its sound as a wave, and a line moves across the wave while it plays.

**Start it:**
```
bun run get voxmodel
cd apps/voxmodel
bun run dev
```

Open the address it shows (`http://localhost:5173/`). Click **Render** on a line. You hear soft hums with silences between them. This is correct: with no voice model, the app plays the timing only.

**Want your own voice?** The app can copy your voice from a 10-second recording. You need Python and about 20 minutes. Do part 4 of the full guide.

**Also in the full guide:** how to make it a desktop app (part 5), how to put it on the internet (part 6), and what to do if something goes wrong.

[Full guide →](apps/voxmodel/README.md)

## codeSplitter

**A place to keep code where AI helpers can all edit at once.** Every line knows who wrote it, so three helpers can change one file at the same time without stepping on each other.

**Use it in your browser:** [https://codesplitter.notryanquinn.workers.dev](https://codesplitter.notryanquinn.workers.dev) (sign in with GitHub), or run it yourself:

**Start it:**
```
bun run get codesplitter
cd apps/codesplitter
bun run welcome
```

That brings in a small app and has three helpers edit one file at once, on your computer, for free. `bun run desktop` opens the full app in a window.

[Full guide →](apps/codesplitter/README.md)

## qCRM

**A customer list your AI helpers can use too.** Contacts, companies, deals and notes for a real shop, with a door built in for AI helpers, and every row yours to export or delete.

**Use it in your browser:** [https://qcrm.qntbr.com](https://qcrm.qntbr.com), or run it yourself:

**Start it:**
```
bun run get qcrm
cd apps/qcrm
bun run dev
```

Open the address it prints. Everything lives in memory, so it starts empty each time; `bun run seed` fills one with 100,000 contacts.

[Full guide →](apps/qcrm/README.md)

---

## For developers: what each example shows

| Example | Shows | Install size |
|---------|-------|--------------|
| [tscircuit desktop](apps/tscircuit-desktop/README.md) | A real, heavy Vite app as one self-contained binary, with a Rust engine and a TypeScript fallback | Large (the tscircuit toolchain) |
| [fm-daw](apps/fm-daw/README.md) | An FM groovebox: Rust as wasm in the audio thread, the same crate over FFI on the host, a world DO that saves the project | Small |
| [hippo-tycoon](apps/hippo-tycoon/README.md) | A four-player arcade game: solo, couch, LAN party and online rooms from one codebase; the room is a Durable Object on Cloudflare and runs in-process in the binary | Small (three.js) |
| [auto-rig](apps/auto-rig/README.md) | Drop in a model, get a skeleton, skin weights and draggable closed-chain IK; the rigger in Rust and TypeScript with identical results | Small |
| [park-hide-seek](apps/park-hide-seek/README.md) | 3D hide and seek on real Yosemite terrain: campers vs park rangers in a race to find Bigfoot, vs AI bots, in online rooms, or with friends on a LAN | Small |
| [git-recon](apps/git-recon/README.md) | A third-person shooter where a repo is the level: the snapshot of a codebase laid onto a real heightmap or authored stamps, played in the page alone, as a LAN battle for up to 64 in the desktop host's world, or online in a room | Small (three.js) |
| [two-fronts](apps/two-fronts/README.md) | A turn-based strategy engine and three.js battles built apart and joined by small JSON types; online, each campaign is a Durable Object keeping its turns in SQLite | Small (three.js) |
| [skate-tech-park](apps/skate-tech-park/README.md) | A three.js game on a pure fixed-step sim, so the same physics runs in the page and in headless tests; no backend | Small (three.js) |
| [mythic-masters](apps/mythic-masters/README.md) | A deterministic 60 Hz brawler sim that a headless bot-vs-bot tuner plays thousands of times a second to keep 79 fighters balanced | Medium (beast models) |
| [delayed-reaction](apps/delayed-reaction/README.md) | A phone-first rhythm game: a synth on the audio clock, presses judged after output latency, and a sim with no page that a test plays through | Small |
| [alien-disc-golf](apps/alien-disc-golf/README.md) | A game on live science data: the Worker relays NOAA's GFS wind grid, the page decodes the GRIB2 | Small (three.js) |
| [excalibrawl](apps/excalibrawl/README.md) | Workers AI decision models that can only pick from buckets drawing on one canvas; a cron starts the fight and every replay lands in R2 | Small |
| [what-would-fantano-say](apps/what-would-fantano-say/README.md) | A paid model open to the public at about $5 per 100,000 uses: analysis on the phone, then a rate limit, Turnstile, an edge cache and a daily budget in front of one Workers AI call | Small (ffmpeg.wasm only on a failed decode) |
| [at-lens](apps/at-lens/README.md) | The AT Protocol in one small Worker: handle to DID to PDS, the public firehose, and OAuth writing a record back, with no keys or bindings | Small |
| [work-map](apps/work-map/README.md) | A small local model on wasm reads a repo's notes, READMEs and issues and lists the open work, who takes it and what overlaps, for $0 with no API or vector database | Small (23 MB model, downloaded once) |
| [geoboxq](apps/geoboxq/README.md) | A Rust packing engine as wasm, nested boxes included, that also runs on a plain Bun server | Small |
| [codesplitter](apps/codesplitter/README.md) | A code host for agents: every file a Durable Object, line-by-line concurrent edits, real git on Cloudflare Artifacts | Medium |
| [qcrm](apps/qcrm/README.md) | A CRM on one Worker and one D1 database with an MCP server built in, a Rust analysis engine in the browser and signed webhooks | Medium |
| [agent-office](apps/agent-office/README.md) | Someone else's Node server (PTYs, WebSockets, a 3D client) as one binary for macOS and Linux: a native addon swapped for Bun's PTY, assets embedded, nothing forked | Medium (downloads the release) |
| [splat-desktop](apps/splat-desktop/README.md) | PlayCanvas' SuperSplat editor on a folder of scenes: a plain Vite app, a `desktop.host` for file routes, `headers` for CDN assets | Medium |
| [splat-rooms](apps/splat-rooms/README.md) | A splat hunting game: a world class, and a `mounts` folder streamed from disk with range requests, never embedded | Small (scenes download separately) |
| [splat-spray](apps/splat-spray/README.md) | A three.js SPA made a desktop app by a short config; online play is a Worker with a World Durable Object | Small |
| [spa-example](apps/frameworks/spa-example/README.md) | A test fixture, not an app: a slice of a real RWSDK game that `glue.test.ts` uses to check `init` and the boundary report | None (never built) |
| [example](apps/example/README.md) | Worker mode: a hand-written Worker with D1, KV and a Durable Object as a binary, plus a probe for the sample Rust crate | Small |
| [TerraViz](apps/terraviz-demo/README.md) | A demonstration, not ours: The Zyra Project's Pages app (Apache-2.0, led by Eric Hackathorn), cloned and run with its code unchanged by `bun apps/terraviz-demo/run.ts`. It drove `rustybuns pages-functions` and several Pages fixes | Large (its own toolchain) |
| [elysia-conduit](apps/frameworks/elysia-conduit/RUSTYBUNS.md) | A demonstration, not ours: bedstack's RealWorld backend (MIT, Elysia + Drizzle + postgres.js) with no source edits, as a desktop binary on PGlite that passes their Postman suite; what breaks on Workers is written down | Medium (PGlite adds about 17 MB) |

For demo scripts, the optional Rust engines and troubleshooting, see [DEMO.md](DEMO.md).

### tscircuit desktop

- **Build with Bun, ship without it.** The binary carries the UI, the backend, and both engines.
- **Two engines, same answers.** Rust is up to 22x faster on large boards; TypeScript takes over if Rust can't load.
- **Uses:** a plain Vite app (no Cloudflare), `desktop.host` for backend routes, `desktop.native` to embed a Rust library, `desktop.headers` for CDN assets.

### fm-daw

- **One Rust crate, two builds.** `wasm32` renders live audio in the AudioWorklet; the cdylib runs on the host over `bun:ffi`. Both match the TypeScript engine bit for bit, and you can switch engines mid-groove. `bun run build:native` builds them (optional).
- **Speaker-safe by construction.** Params are clamped in the engine and a limiter holds every sample under −1 dBFS; the tests try to break it.
- **Uses:** spa mode with a world (`desktop.world`) that saves the project to sqlite, `"use server"` actions for bounces, and the same world class as a Durable Object for shared studios on Cloudflare.

### auto-rig

- **Rigging from geometry alone.** Voxelize, take geodesic slices from the thickest point (a Reeb graph), then bind skin weights by voxel distance.
- **Two engines, identical rigs.** The Rust cdylib (over bun:ffi, built by the optional `bun run build:native`) and the TypeScript twin agree bit for bit. *Race the engines* times both.
- **Uses:** a `"use server"` action that calls `desktop.native`, a Web Worker fallback in the plain browser, and [closed-chain-ik](https://github.com/gkjohnson/closed-chain-ik-js) for the IK.

### hippo-tycoon

- **One world, two homes.** The room is a single class: a Durable Object per room code on Cloudflare, and the same class in-process in the desktop binary, where `desktop.guests` opens it to friends on the LAN.
- **A game with no assets.** The hippos, the town and the drops are three.js primitives, the textures are drawn at startup and the sounds are synthesised.
- **Uses:** `desktop.world`, `desktop.guests`, `/__rb/host` and `/__rb/info` (with the host's LAN addresses), a Worker that vouches identity, a pure deterministic sim with a test that holds it to that.

### park-hide-seek

- **One game, three hosts.** Single player runs the game in the page. A LAN game runs the same code in the world on the host's machine, and an online room runs that same world as a Durable Object on Cloudflare (`src/edge/worker.ts`).
- **Each player is sent only what they could see:** the host checks light, range and line of sight past terrain and props, so a ranger's client never receives a hidden camper. Bots play from the same views.
- **Uses:** spa mode with a world class, `guests` opened and closed at runtime with `POST /__rb/host`, `worldSocket()` for guests, a `desktop.host` route for the LAN address, and a Worker that vouches identity and routes room codes to Durable Objects.

### spa-example

A test fixture, not an app you run: a slice of Druids Curse, the live RWSDK game Rusty Buns was first built to box. `packages/cli/test/glue.test.ts` reads it to check that `init` finds the framework, migrations and bindings, and that the boundary report sorts client, leaky client, action and server-only files correctly.

### example

The framework's worker-mode test app: a hand-written Worker (D1 visit counter, KV, a hibernating Durable Object) running under Bun as one binary, with a native probe that loads the sample Rust crate or takes the TypeScript path.

## Coming next

A minimal `vite-desktop` template: the smallest app that shows every piece (a Vite page, a host route, and a Rust function with a TypeScript fallback). It installs and builds in seconds, and it's the one to copy.
