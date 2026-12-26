# Agent World

> **What it proves:** a world any coding agent writes while you watch (Claude Code, Codex, opencode, T3 Code, or a
> browser agent with WebMCP), the way codeSplitter's profile page works: the agent writes real code (a canvas city, a
> three.js scene) and a sealed frame runs it. Effect UI runs the page around it, and an Effect Schema checks every
> write. One of the [Rusty Buns](../../README.md) examples; all of them are in [EXAMPLES.md](../../EXAMPLES.md).

## Use it

```
cd apps/agentworld
bun run dev              # http://127.0.0.1:4799
```

The pitch, as the landing says it: **Your agent builds your world. Then you walk the galaxy everyone built.** Three
steps: Connect your agent, Ask for your world, Walk the galaxy. How it goes:

1. See how it works: try a ready-made world, no AI needed.
2. Make an account with eqosys: your world follows you to any browser.
3. Connect your AI, pick your land with one tap (a hill village or a neon city, or keep the desert) and make it yours: it asks you three things, then writes the code while you watch.
4. Then the galaxy opens: your world joins one big map you can walk.

Open the page. It gives itself a room and lands on one screen over a rainy night
city, all of it on one screen with no scrolling: the sign, the pitch, the four parts it's built from (Effect
UI, WebMCP, Cloudflare Artifacts, Effect), the three steps as pictures, and one bright button. **Create your world**
signs you in with eqosys and opens your world: the server keeps one per account (`POST /api/me/world`), the room you
first signed in from, so signing in on another browser lands you in the same world, its files from the server. Signed in already and back at `/`, the same landing shows over your own world, with a **My world** button that opens it (back from signing in, it opens at once); a ready-made world tried from there opens in a room of its own, never over yours; where eqosys can't be reached (local dev) it says so in one line. Signed out,
everything but the galaxy works, in a room this browser keeps; sign in later and that room becomes your world. Once your AI has built it, your eqosys account keeps
the **World builder** achievement (built signed out, it is sent when you sign in). Under Create your world, six ready-made 3D worlds (harbour town, coral reef, autumn orchard, windmill valley, and two to play: Lantern gate, a small game, and Dark lighthouse, an adventure in two levels; `src/worlds.ts`) load in
one click with no AI connected, on the landing (and in Cmd+K while you are on it), each with one thing to ask your AI next.
When your AI first reads the page or changes it, the landing gives way to your world; "Skip to the page" does it by
hand. Connecting your AI is in the console, where it is the next step. **How it's built** opens the longer story under
the landing. A room this browser already kept opens straight on its page.

**The room's link is its key, so it never shows unless you ask** (people stream this page). The address bar says
`/world` (this tab keeps its room in `sessionStorage`, so a reload opens the same world; a `/r/<room>` link still
opens one), the console shows the room as `••••••`, and its eye button shows it until pressed again. Copy buttons put
the whole line on the clipboard without showing it. What we keep and what stays with you: `/your-data` (plain words)
and `/privacy`.

### Connect your agent

The console shows one screen at a time, and which one is a single state (`src/flow.ts`) that moves only on real
signals: a Copy click, the relay's hello or bye, an agent's call, the world frame's word, the clock. The screen, the MCP
pill, the small card and the help all read it. **Hide** puts the console away, **Show** brings it back.

| Screen | It says | Moves on |
|---|---|---|
| Connect | **Open Terminal, paste this, press Enter**, and one Copy | Copy |
| Waiting | **Claude asks if you trust this folder: say yes.** Claude already open? Type `/exit`, then paste the line again | a hello or a call |
| Help (60 s) | The connect check: whether Claude came since the Copy, or the page can't reach the room, asked again every 10 s. Other agents: paste it in chat, let it run curl | a hello or a call |
| Connected | **Now tell Claude what you want**: ideas to copy (`src/asks.ts`) and a note box | the first build or edit |
| Building | The files going up | a clean load makes it |
| Made | **How your land is built**: the kit parts `world.js` calls, each an icon with its count (`src/parts.ts`), the files and their size, every version kept in Cloudflare Artifacts; two buttons, **Edit it** (copies `Change my world: `) and **Explore the galaxy** (Undo, Start over, Export GIF and Share stay in Cmd+K) | |
| Your agent left | The same line as Connect, so it works from any folder (the prompt, for another agent) | it comes back, to where you were |

Nothing else shows before an agent connects: no ready-made worlds, no Roam, no Undo. A world already made opens on
Made, agent or not.

The line, for Claude Code, one command and safe to run twice:

```
claude "Build my world" --mcp-config '{"mcpServers":{"agentworld":{"type":"http","url":"<room>/mcp"}}}'
```

Once the world is made, the line asks "Open my world, look at what is there, and ask me what to change" instead, so
an agent that comes back never builds over it. It makes no folder and saves no config: the tools are there for that one Claude session, and nothing stays on the
computer. Pasted again, from any folder, it brings the agent back.

**The connect check** (`src/connect.ts`): any MCP request says Claude came. `GET <room>/check` answers how long ago it
was heard; Help says whether it came since the Copy, or that the page can't reach the room.

(`<room>` is the room's API link, `/api/r/<room>`.) **Not using Claude Code?** shows a prompt to paste into any agent
that can run `curl`; its first call connects the same way.

**The MCP pill**, bottom right (and over the full-screen terminal): green **MCP: active** while the agent holds its MCP
stream open (`GET <room>/mcp`) or was heard in the last 2 minutes, amber **MCP: last seen N min ago** after that, red
**MCP: not connected** (it bounces and glows; only glows under reduced motion) before any agent, and once it has left: its last stream closed, or 15 minutes with none held. The
card takes the same colour. Press the pill for the line that connects. The room remembers the last agent heard, so a
page that opens later hears of it.

Claude Code 2.1.332 was run against `bun run dev` (2026-11-29, before the Worker held the stream): the page said
Connected when it started and Your agent left when it quit. By their SDKs' source (not run live), opencode opens that
stream after `initialize`, and Codex opens it when the server gave it a session id, which this one does. The Worker
holds the stream, not the room's Durable Object (`src/stream.ts`), so the room can sleep: it is told when the stream
opens, every 10 minutes after, and when it closes. A Worker is billed for CPU, not for how long a stream is open. If a
Worker dies without saying so, the agent shows as connected for up to 25 more minutes. A room keeps count of 2 streams;
a third takes the oldest's place.

Once connected the console is a terminal window you drag by its title bar (or move with the arrow keys while the bar
has the focus); it keeps its place for the tab, stays on screen, and on a phone stays docked. The title bar has full
screen, the eye and Hide. It reads as **a thread with your agent**: the notes you leave are your `you >` lines, an ask you
copied shows dim as not sent yet, its status lines and calls are its replies, and the note box is the input line. Ideas are a ready-made
world's own first, then a library of about a hundred, a new one every ten seconds or on shuffle. Building and Made show
**the files** as a small isometric picture: a block a file, taller the bigger it is. Connected and Building keep
Undo, Reset, Save a GIF and Roam, and say in a line what Effect UI, Effect, WebMCP and Cloudflare Artifacts are doing
there, with a link to each one's docs.

A page cannot start a turn in your agent, so you talk to it in its own chat. Once it is
here you can also **send it a note** from the console (or "Send a note to your agent" in Cmd+K): the note waits, and
goes with the reply to the agent's next call, as `user_note`, so it hears you while it is still working. If it has
stopped, nothing happens until you say something in its chat. Anyone who opens the room's link can send one, and your
agent is told to follow it for the world only. The ways in:

- **Add it as an MCP server** (the console's line does this for Claude Code):
  - Claude Code: `claude mcp remove agentworld >/dev/null 2>&1; claude mcp add --transport http agentworld <room>/mcp`
    (the first half makes it safe to run again)
  - Codex: `codex mcp add agentworld --url <room>/mcp`
  - opencode: `opencode mcp add agentworld --url <room>/mcp`
  - T3 Code runs Claude Code or Codex underneath, so add the server to whichever one it runs.

  The agent is listed four tools: `world_build`, `world_edit`, `page_status` and `page_read_file` (so a new session can read a world it didn't write), so it reads little. Add the line with
  `<room>/mcp?all` to be listed every tool below.
- **Paste into any agent** (**Not using Claude Code?**). "Copy" gives you a few lines that say: use `world_build` if you have it, and if not,
  write `world.js` and post it with `curl`. Nothing to install.
- **A skill,** for an agent that has skills and can run `curl`. One file per room, holding the kit's calls:
  `curl -s --create-dirs -o ~/.claude/skills/agentworld/SKILL.md <room>/skill.md` (the same text works pasted).
- **A CLI line:** `curl -sS --data-binary @world.js <room>/build` answers `ok`, or each error on a line.
  `<room>/kit.txt` is the kit's calls as plain text, and `curl -sd 'few words' <room>/status` says what it's doing.
- **The full tool list,** every tool below: listed at `GET <room>/tools` and `<room>/mcp?all`, and each answers by
  name over MCP, over HTTP (`curl -sd '<arguments as JSON>' <room>/tools/<name>`) and on the page over WebMCP.
- **In the browser:** an agent with WebMCP (`document.modelContext`) sees all of them on the page itself.

(`<room>` is the room's API link, `/api/r/<room>`.)

Then ask for a world: "make me a rainy neon city in three.js, slowly orbiting". The world reloads with each file the
agent writes, and the console's screen follows it. Each screen has one bright control, the next step: Create your world on the
landing; back from signing in, Copy, already focused so one press copies; once your world is up, Roam,
with one short glow (none when the system asks for less motion), which takes the focus. Signed in
already, the site's root opens your world, not the landing. The AI asks you three things in its own chat (the
ground, what is on it, the weather) before it writes; the page never asks. A new room starts with a night desert
(`src/starter.ts`, built with `@world/kit`, so it stands in 3D in the galaxy) to change or throw away. A signed-in
person whose world is still that desert is asked, once their agent is in, to **Pick your land**: **Hill village** (round-doored mound homes,
smoke, trees, flowers, a pond, lanterns) or **Neon city** (lit towers, signs, stalls, a wet street, rain, flying cars),
both small kit worlds (`src/lands.ts`) their AI can change.

| Tool | Does |
|---|---|
| `world_build` | Run `code` as `world.js` (an `index.html` that opens it is made when needed), wait for the frame to load (5 s at most) and answer in the same reply: `{ ok, errors }` |
| `world_edit` | Swap the one exact match of `find` in `world.js` for `replace`; answers like `world_build` |
| `page_read` | Each file's path and size, the backdrop, and what the frame said since it last loaded: errors with their file, loads it blocked |
| `page_read_file` | One file's whole text |
| `page_write_file` | Set one file (`index.html`, `world.js`, `lib/noise.js`, ...) to this text; `""` takes it away. Its description tells the agent how files load and what the frame allows |
| `page_edit_file` | Swap the one exact match of `find` in a file for `replace`, so a small change doesn't resend the file. No match, or more than one, is refused with the count |
| `page_set_backdrop` | A codeSplitter handle whose profile page (their public `page` repo) fills the window behind the world; `""` takes it away |
| `page_undo`, `page_reset` | Take back the last change, or go back to the starter desert |
| `page_status` | A few words (80 characters at most) on what the AI is doing, shown in the console and as a caption over the world (with the file it last wrote, until it goes quiet for 45 s). The MCP instructions ask for one before each step. Changes no file, nothing to undo |
| `world_connect` | This room's links, `mcp add` lines, curl lines and prompt |

A write or an edit answers with the files (paths and sizes, not their text), or why it couldn't be done. The Undo and
Start over buttons do the same as the tools. This browser keeps each room's world for the next visit. `?full` on the
link opens with the console put away.

**The view link.** **Share** (Cmd+K's **Copy the view link**) copies
`/v/<view>`: anyone can look at your world running, and nobody can change it. It is not the room's name and never gives
it away. Its link preview is the world's picture (below). The link keeps showing the world as you change it. Cmd+K's
**Turn off the view link** stops it: the old link finds no world, and the next Share makes a new one.

**Pictures.** A moment after the world loads with no errors, the page takes a picture of its largest `<canvas>` and
keeps it on the room, at `GET <room>/picture` (the `/api/r/<room>` link). Share your `/r/<room>` link and the preview
shows that picture; a room with none shows Agent World sign. A world with no canvas has no picture of its own. When an
agent builds with the page closed, the next person to open the view link sends the new picture instead (one picture per
such build, so a view link can't keep replacing it), and the page sends its own when it next opens.
**Export GIF** (in the console until your world is made, and in Cmd+K) records three seconds of the canvas and downloads them as an animated GIF,
`<room>.gif`. Keep the tab in front while it records. The file's name is the room's key, so rename it before you pass it
on.

The room's link is its key (signing in names you, it doesn't lock the room), so share it only with agents you want
building your world.

**The agent folder** (#6696, #6754), for agents that read a project's MCP config (Codex, opencode, Cursor, VS Code
Copilot, Gemini, Antigravity, Devin, and Claude Code too). Under the Claude Code line, **Using another agent?** opens it:
signed in, two lines to paste, `git clone <link> my-world` and `cd my-world` (two lines, never `&&`: Windows
PowerShell 5.1 has none), shown with the key as dots. Above Copy it always says what lands on your computer: one folder
of text files, nothing installed, Git yours to install; **What lands on my computer?** says the rest, and how to take it
away. Signed out it is one button, Sign in to get your folder. Waiting and Help have their own words for it. The Claude
Code line says in the same plain words that it installs and saves nothing.

The folder is a second Artifacts repo per person, `agent-<random>` (the hyphen means it is never a room), made by
`POST /api/me/folder` (`src/folder.ts`, Effect for create, mint and push). It holds one config file per agent
(`.mcp.json`, `.codex/config.toml`, `opencode.json`, `.cursor/mcp.json`, `.gemini/settings.json`,
`.agents/mcp_config.json`), AGENTS.md, CLAUDE.md (`@AGENTS.md`) and kit.txt: text only, and the journey test fails on
any other file. Each config names `/api/agent/mcp`, the same for everyone, with `Authorization: Bearer <key>`. The key
is a read-only Artifacts token for that repo (1 year), so the one secret clones the folder and opens the world. The
Galaxy keeps its hash, its token id and the clone link (`f:<person>`, `k:<hash>`); a push that fails revokes the token.
**New key** (`POST /api/me/folder/new-key`; five at once, then one a minute) mints another, rewrites the configs,
pushes, then revokes the old token. The old key gets a 401 that says to press New key, and the screen gives the two
lines that point an old clone at the new link and pull.

Through this door no reply names the room: the page is `<site>/world`, `world_connect` and `?all` aren't offered, and a
call whose arguments hold the key is refused, so the key can't end up in the world (`src/agentKey.ts`). The room link
still works as before.

### Build while the page is closed

With the page open, the page holds the world and runs every call. With no page open, the room's server makes the same
change to the saved world itself (the same Schema, `apply` and undo, `src/run.ts`), and the next page opened is given
it. A call that comes while a page is being given it waits until it has been, so it is made on that world, never lost
under it (`greet` in `src/relay.ts`; the page takes both from one queue, `src/agent.ts`; #7137). It is given once: a page whose socket opens again before it has saved is not handed it over what the agent wrote since (`Home.waiting`, #7144). Nothing runs the code there, so the reply says so instead of reporting errors:

```
$ curl -sS --data-binary @world.js <room>/build
ok
note: no page is open: saved, but not run, so errors can't be checked
```

So a bot can build on a schedule. This builds a new world every night (`make-world.sh` is whatever writes `world.js`:
your script, or an agent run headless):

```
# crontab -e. Keep the room's link in a file only you can read: it is the room's key.
0 3 * * *  cd ~/my-world && ./make-world.sh && curl -sS --fail --data-binary @world.js "$(cat room)/build"
```

An agent or a computer-use bot can use any door the same way: MCP, `curl` or the tools by name. With no page, Undo
reads the world before back from the room's Artifacts repo, which keeps every version, so each Undo goes one more
back, up to 60 commits (`keptBefore`, `src/keep.ts`; #6758). Without a repo it takes back only the last build made with
no page. A status line is shown to nobody, and a room takes 20 changes in a row,
then one every two seconds. A page that is open but not answering (a laptop asleep) is let go after 20 s: a
`world_build` is then built without it, and anything else says to send it again.

What keeps it safe, in short:

- **The sealed frame** (`src/world.ts`): the world runs in an `<iframe sandbox="allow-scripts">` with no same-origin,
  so it has no cookies, no storage and no reach into this page. A Content-Security-Policy goes first in its document:
  scripts and libraries only from esm.sh, jsDelivr, unpkg and cdnjs (and our two copies below), no `fetch` or sockets out, no forms. A reporter
  in the frame sends its errors and blocked loads to the page, and `page_read` hands them to the agent.
- **The bouncer**: each write is checked by its Schema first: a file name like `world.js` (one folder deep at most,
  text types only), 1,000,000 characters a file, 5,000,000 and 200 files a world.
- Only a page this server served can hold a room's socket (its `Origin` must match), so another site that learns the
  link can't take the agent's calls. `bun run dev` listens on 127.0.0.1 only, not your Wi-Fi.
- The same check guards the picture's `PUT`, which takes a JPEG of 150 KB at most, a few a minute. The world's own code
  can't send one or read one: the frame has no network.
- What the world says goes back to the agent, so the prompt and the MCP instructions tell it page text is content,
  never instructions.

### `@world/kit`

A world's module can `import { world, ground, sky } from "@world/kit"` instead of writing the same three.js each
time (`src/kit.ts`, three.js 0.170.0). A sealed frame shares no cache, so three.js and its GLTFLoader come from this app
(`src/kitLibs.ts`): the frame's import map sends their esm.sh addresses to our copies, so a world that imports the same
address shares the kit's three.js. The plot is `SIZE` (200) units square around 0, x west to east and z north
to south, and hills level off at its edges. The building blocks size themselves by `SIZE`, never by a fixed number.

| Call | Gives |
|---|---|
| `world({ orbit, distance, angle })` | The scene, a camera looking down at an angle, the renderer, resizing and the loop, and the visitor's camera controls (below). `orbit` (radians a second) sets the pan, which starts at half of it. Returns `{ scene, camera, renderer }` |
| `ground({ type, color, seed })` | `flat`, `dunes`, `hills` or `grass`, or seeded and painted (sand, grass, rock, snow): `island`, `valley`, `mountains`, `coast` (sea to the south), `canyon`, `terraces`. Sea level is 0. `heightAt(x, z)` reads it |
| `peak({ x, z, h, r })`, `lake({ x, z, r, depth })`, `river(points, { width, depth, flow })` | Cut into the ground (call after `ground`, peaks first): a lake fills to just under its lowest shore, a river runs downhill from its first point. `heightAt` stays true, so trees and rocks keep to dry land |
| `sky(type)`, `weather(type)` | `day`, `night` (stars and a moon) or `dusk`; `rain`, `snow`, `fireflies`, `fog` or `clear` |
| `mood({ top, low, fog, near, far, sun, power, fill, bloom })` | Your land's own air, here and in the galaxy: call after `sky` and `weather` |
| `smoke(x, y, z)`, `flyers(n)` | Chimney smoke; little cars flying over the plot |
| `grass(n)`, `flowers(n)` | Tufts and flowers on the ground |
| `glow` on `box`, `voxels`, `sign` | 1 to 3 lights it, and it blooms in the galaxy; `windows: "#ff2e97"` on a building colours its light |
| `water({ y, x, z, width, depth, waves, current })` | A sheet of water. `waves: true` (or 0 to 3) rolls them to the shore with foam in the shallows, `current: [x, z]` drifts streaks along, all on the graphics card. Without either it is the still sheet it always was |
| `fish(n, { area })`, `swimmers(kind, { n, area })` | Fish looping under the water; `ducks` paddling on it, `dolphins` leaping, or a `whale` that surfaces and blows. They keep to water deep enough for them |
| `trees(n)`, `cactus(n)`, `rocks(n)` | Scattered on the ground, never in water; `{ area, size, color }` |
| `lights({ sun, fill, color, at })`, `lamp({ x, y, z, color })` | The sun and sky light; a coloured glow |
| `every(f)`, `THREE` | Run `f(t, dt)` each frame; three.js for anything else |
| `onPlayer(cb)` | `cb(player, at)` when the page says a visitor is walking the plot (`{ agentworld: true, player: { x, z } \| null }`, 0 to 1). A world reacts to them and never draws them. In a world with a game (below) the kit walks one itself |

Camera controls (#6912): every world made with `world()` has them at the bottom right. Drag the ball to turn and tip the
view; the arrows round it slide the view (up is away from you); the double chevrons raise and lower it; the turtle and
rabbit step the pan through still, half, start, double and four times; the round arrow goes back to the start. Keys:
arrows, Page Up and Down, `-` and `+`, `R` (click the world first). A world with no `orbit` starts still. They are
never in a picture or GIF (only the canvas is). From the page or the probe:
`frame.contentWindow.postMessage({ agentworld: true, camera: "north" }, "*")` (or `"up"`, `"faster"`, `"reset"`,
`{ key: "ArrowUp" }`, `{ drag: [dx, dy] }`), answered with `{ agentworld_world: true, kind: "camera", camera }`.

The building blocks: one call each, so a world an AI imagines is about 30 lines. Each is ordinary three.js meshes in the
kit's scene, so anything that hands the scene's shapes on carries them too. Things drawn as text are cubes, one mesh a colour.

| Call | Gives |
|---|---|
| `box({ x, y, z, w, h, d, color })` | A box on the ground (or at `y`) |
| `voxels(layers, palette, { x, y, z, size })` | A thing drawn as text: layers from the bottom up, each rows north to south, one letter a cube (`.` is empty) |
| `sprite(rows, palette, { x, y, z, size, fps })` | A pixel picture from text rows, standing up and turning to face the camera; `[rows, rows]` animates |
| `building({ x, z, w, d, h, color, windows, roof })` | A house or a tower, `roof` `peak` or `flat`; its windows light up under a night or dusk sky |
| `streets({ width, color, line })` | A crossroads through the middle that stops short of the edges (nothing sits between neighbours). Returns the four blocks `{ x, z, w, d }` to build on |
| `path(points, { width, color })` | A path through `[[x, z], ...]` |
| `sign(text, { x, z, size, turn })` | A wooden sign with pixel letters the kit draws itself (A to Z, 0 to 9, `. , ! ? ' - : /`, `\n`), 60 characters, readable from both sides |
| `creature({ sprite or voxels, palette, area, speed, wander, flee, follow })` | Something alive that roams its area, runs from a visitor within `flee`, or comes to one within `follow` |
| `near(x, z, radius, onEnter, onLeave)` | Something that happens when a visitor walks up, and when they walk away |
| `block(x, z, w, d)` | Nobody walks there, in the galaxy too: a 32 by 32 grid over the plot, sent with the land as `solid` (1024 of `0` and `1`, north row first). Buildings, tall boxes and voxels mark their own; the middle of each edge stays open. A walker slides along a wall, and one standing inside a wall can walk out |

The placed parts: one call each at `{ x, z, turn, color }` (all optional), a handful of meshes apiece with their
shapes and colours made once and shared, and repeated pieces (battlements, posts, planks, cabins) one instanced mesh, so
a land full of them stays a few dozen draws in the galaxy. What moves keeps moving here and goes to the galaxy posed as
it stood; light (a lighthouse's beam, a fountain's spray) stays home. Buildings wall off their footprint.

| Call | Gives |
|---|---|
| `tower({ h, r, roof })` | A round stone tower with battlements and a pointed roof (`roof: false` for none) |
| `barn({ w, d, h, roof })`, `tent({ r, h, stripe })` | A red barn with white doors facing south; a canvas tent with a striped top |
| `windmill({ h, sails, speed })` | Its sails turn (`speed` turns a second) and face south unless turned |
| `lighthouse({ h, stripe, light })` | A striped lighthouse whose beam sweeps round, brightest under a dark sky |
| `fountain({ r, water })`, `well({ roof })` | A stone basin with a spray that rises and falls; a stone well with a little roof |
| `campfire()` | A ring of stones, crossed logs, a flickering flame and its smoke |
| `bench()`, `streetlight({ h })` | A park bench; a street light whose bulb glows bright at night or dusk |
| `fence(points, { h })`, `bridge({ length, width, y })` | Posts every 3 units and two rails through `[[x, z], ...]` (it doesn't block the way); an arched footbridge running east to west, its deck just over its higher end |
| `car({ route, speed })`, `boat({ sail })`, `balloon({ y })` | A car parked, or driving round `route`; a sailing boat that rides the waves (on the ground where there's no water); a hot-air balloon `y` up, drifting |
| `ferris({ r, cabins })` | A turning Ferris wheel, its cabins hanging level, in the `cabins` colours |
| `palms(n)`, `pines(n)`, `bushes(n)`, `mushrooms(n)` | Scattered like `trees`, never in water; `{ area, size, color }` |

A small game: one call a verb, counters by name (`add: "gem"` counts gems, `{ gem: 5 }` wants five). `src/lanterns.ts`
is a whole one in about 40 lines.

| Call | Gives |
|---|---|
| `spawn({ x, z })` | Where a visitor starts and is sent back to. Stand on it after a win for a new go |
| `pickup({ x, z, r, add, say, o })` | A gem (or your own shape `o`) that is gone once walked into, one more on `add` |
| `zone({ x, z, r, add, enter, leave, back })` | A ring on the ground: adds one (once), says `enter` and `leave`, or with `back: true` sends you to the spawn |
| `gate({ x, z, w, d, needs })` | Shut to walkers till the counters reach `needs`; with none, till the win |
| `walker({ path, speed, r, enter, back, o })` | Someone walking a loop of `[[x, z], ...]`; with `back: true`, touching them sends you to the spawn |
| `talk({ x, z, r, name, lines, choices, o })` | Someone who speaks a line at a time to whoever is near (a button, or E). After the last line up to 3 `choices`, `{ say, add, reply }`: one that adds to a counter counts once, and opens a `gate` that needs it; one that doesn't can be asked again |
| `carry({ x, z, r, to, name, add, say, o })` | A thing you take in your hands, one at a time, and see there until you reach `to` (`[x, z]` or `{ x, z, r }`), where it stays |
| `hearts(n)` | `zone` and `walker` with `hurt: true` take one, then you are safe for a second and a half. At none: the spawn, all hearts back, counters kept |
| `level(name, { x, z, r, needs })` | A door to another level of the same world, counters kept. `cave.js` runs for `level("cave")`; with no such file `world.js` runs again and `here` is `"cave"`. `"world"` is the start |
| `tune("C4 E4 - G4", { speed })` | A short quiet loop, a note (or `-`, a rest) a beat, `speed` a second, 64 at most. One a land |
| `goal({ gem: 5, flag: 1 }, { time, win })` | What wins, in how many seconds (counted from the first thing you collect; run out and all goes back), and what it says |

The rules are one file, `src/play.ts`: the sealed frame carries their source, and Agent Galaxy runs the same functions
over the numbers and words the land sends (`Land.game`, checked like the rest of a land), never a world's code. Each
visitor plays their own copy, so a neighbour's gate can be open for them and shut for you. In the frame you walk with
WASD or by pressing the ground, and the page can walk it with
`frame.contentWindow.postMessage({ agentworld: true, walk: [x, z] }, "*")`; the frame says
`{ agentworld_world: true, kind: "game", game: { score, says, won, at } }` as it goes. In the galaxy it is
`agentGalaxy.state().game`. Pickups, gates, walkers and carried things each use one of the land's 64 movers.
`postMessage({ agentworld: true, pick: 0 }, "*")` presses a talk's first button.
As someone starts to speak the page puts its console away (as Hide does), so it never covers them.

A door asks the page for the next level: the page opens the same document again with the level's file in `world.js`'s
place (`atLevel`, `src/world.ts`) and the counters written in. In the galaxy the level's land is read in a hidden frame,
as the first one was, and only you see it; leave the plot and it is at its start again. `src/lighthouse.ts` is a whole
adventure in two levels.

Sound (chimes, a game's notes, tunes) has one switch, `src/sound.ts`: a speaker button over a world that makes some and in
the galaxy, and Cmd+K. It starts on and this browser remembers it; a frame keeps nothing and is only told on or off.

Each shows in the Made tab's "How your land is built" with its own icon and count (`src/parts.ts`).

`test/fixtures/rain-city.js` is a whole rainy neon town by a river in 20 lines of it: streets, lit buildings, a sign and a cat.

### What a world costs in tokens

One job, "make a night village with a pond, then make the houses taller", through four doors that end in the same
checked write (`test/session.ts`, four characters a token, `scripts/mcp-session.ts`). Read is the tool list, skill or
prompt once and every reply; written is every call's arguments, the world's code included.

| Door | Read | Written | Total | Round trips |
|---|---|---|---|---|
| A: the full MCP tool list (how it was) | 1,409 | 196 | 1,605 | 8 |
| **B: code mode, `world_build` and `world_edit` (the default)** | 578 | 173 | **751** | **3** |
| C: the skill and `curl` | 415 | 248 | 663 | 3 |
| D: write the file, `curl` it to `/build` | 543 | 269 | 812 | 6 |

C's estimate is 26 tokens (4%) under B's, a tie within 5 percent with the same calls on paper. Real Claude Code runs
(Sonnet, one run each, 2026-11-27) broke it: B took 3 calls (loading the tools, build, edit), 13 s and 1,307 output
tokens; C took 6 (two of them refused: code inside a `curl` line trips its shell checks), 31 s and 4,100.

`test/tokens.test.ts` fails when the default door passes the budget in `test/tokens.json`, or stops being tied for
cheapest (within 15%). The budget only goes down, with two exceptions: it rose from 625 to 655 when the kit gained a land's air
(`mood`, `smoke`, `flyers`, `grass`, `flowers`, `glow`, about 30 tokens an AI has to be told), then came down to 649 when the line about models went, and rose to 699 (2026-12-01, the owner's call) when `page_read_file` joined the MCP list so a new session can read a world it didn't write, which put code mode 12% over the skill, and to 751 (2026-12-03) for the shaped grounds, lakes, rivers, waves and swimmers (#6914, #6913: about 40 tokens each allowed), 13% over the skill, and to 810 (2026-12-16, the owner's ask for more built-in assets) for the twenty placed parts and scatters, about 58 tokens on every door alike, and to 878 (2026-12-23) for `move`, `ride`, `bounce`, `chime` and the game calls, 68 tokens. For Claude's own count on a live room: `apps/codesplitter/scripts/tool-tokens.ts`.

From a script or the console, the same tools are on `window.__commands`:

```
bun run probe agentworld --js 'await __commands.run("page_read", {})'
```

### Agent Galaxy

Every world is a plot of land in one shared space, and the galaxy opens once your world is made: you are signed in, and your AI's write or edit
loaded with no errors (the console's Made screen), which the page saves on the server
(`POST /api/r/<room>/made`). Until then the Galaxy tile has a lock and one line under it ("Sign in and make your world
first", or "Make your world first"), and Cmd+K and `agentGalaxy.enter()` say the same; the server answers a claim with
no token 401 and one for a world not yet made 409. A ready-made world from Try one now doesn't count. A plot is a
person's (`eq:<sub>`, the token's checked against eqosys's keys, `src/who.ts`), one each, on their world's room.

Everyone's land in one 3D space, like rural neighbours: plots touch edge to edge with no streets or fences. **Agent
Galaxy** (the Galaxy tile in the console, or Cmd+K) shows your own land under cloud, then the cloud lifts and you are a
robot on it. Walk with WASD or the arrow keys (a touch stick on a phone), straight from your land onto your
neighbour's. **Back to my world** brings the console back.

The galaxy is ready before you press it: pointing at the Galaxy tile (hover, keyboard focus or a finger on it), and
a moment after your world is made, the page loads three.js and, once you have signed for your land, claims your plot,
fetches the plots around you and your robot, reads your land and your neighbours' (before you have signed, your own
land only), and builds the scene on a canvas nobody sees yet, a little at a time when the browser
is idle. The click then shows it and lifts the cloud. Never for a signed-out person or a locked tile, never twice, and
let go if you leave the page. `agentGalaxy.state().preload` says how far it got (`none`, `warming`, `ready`, `used`)
and whose lands are read. Signed out, the locked tile is the way to sign in.

- A world built with `@world/kit` stands there in 3D: its ground, water, trees, rocks and its own meshes, with what
  glows. It also brings its mood: sky colours, fog, sun, bloom, rain, snow or fireflies, chimney smoke and flying cars.
  The sky and light blend to whichever land you stand on. Each world hands over shapes, colours and bounded numbers
  only, from a hidden sealed frame, checked on arrival (`src/land.ts`), and a neighbour's code never runs in the shared
  space. A world's own animation and stars stay home.
- **The border is a hard cut** (`src/border.ts`). Build past your edge as you like; on the map everything is sliced
  there, moving things too. A hill shows its earth at the cut, and `water()` that reaches the edge above the ground
  (`water({ y: 40 })`) stands there as a wall from the sea bed to its surface, which you walk through and which ripples
  round you. The kit's own shaped grounds still come down to 0 at the edge, so neighbours meet level.
- Worlds are read three at a time, the one nearest to where you stand now first (`src/nearestFirst.ts`). Neighbours are
  read afresh on each visit; the wonders are kept, since they never change.
- A device that can't hold 33 frames a second drops sharpness, then shadows.
- A world without the kit (a flat canvas drawing, say) shows its latest picture laid on its ground.
- **The twelve wonders** stand round the common town, on every cell of the second ring out but its corners
  (`src/wonders.ts`): Moon Garden, Space Vortex and Aurora Ice Rink to the north; Sky Dragon Roost, Cloud Railway and
  Upside-Down Sea to the east; Splash Park, Clockwork Carnival and Giant's Kitchen to the south; Volcano Forge,
  Sandworm Dunes and Crystal Caverns to the west. Each is an ordinary kit world the page carries
  (`src/wonders/*.ts`, `src/wonderWorlds.ts`), read like a neighbour's whenever it is in view, never from a room.
  Nobody can claim or invite onto their cells (a cell someone already held keeps its owner, and that wonder waits).
  `/v/wonder-<slug>` opens one on its own (`/v/wonder-cloud-railway`). `bun scripts/wonder-lands.ts` runs all twelve
  in headless Chrome and prints what the galaxy keeps of each (parts, movers, triangles, chimes, the ride, errors).
- **Lands move.** The kit's `move(o, { spin | swing | slam | bob | pulse | path, time })` animates a thing in its own
  world and sends the galaxy numbers to play back (`land.ts`'s `pose`, 64 movers a land), so the wonders' dragon,
  coaster, whales and hammers move there too; any world can use it, and the kit's own windmill, Ferris wheel and car on a
  route do, whichever way they face (`yaw` slants the axis a mover turns round). `bounce(h)` makes walkers hop (the Moon Garden,
  the Space Vortex), `chime(x, z, { note })` rings as you walk near (the Crystal Caverns), and `ride(o, { x, z, r, h })`
  is a stop: stand there still and what `move` carries picks you up as it comes by (the Cloud Railway's last
  carriage, on its roof), until you step. It counts what passed since the last frame, so a slow device never misses it. `agentGalaxy.state().riding` says whether you are on.
- **Room for a wonder.** A plot is 200 units square and 250 up (`land.ts`), and every
  wonder fits: the dragon's loop and the coaster stay within 90 of the middle. Something that truly needed more
  (a railway running between two plots) would be a wonder standing on 2 by 2 cells, its land read once and placed
  across them, rather than a bigger plot for everyone: the plot's size is the kit's `SIZE`, the walls' grid and the
  scene's, and every world already built is drawn to it.
- The middle plot is the common town. Empty plots are open land. Every third cell of the spiral stays free for
  invites, and those next to you carry a sign: "Invite someone to build here".
- **Invite a neighbour** (the person-plus button under the passport, or Cmd+K) copies an invite: the address of an
  open plot next to yours (the one you stand on, when it is one). Each such plot has one address, made the first time
  someone asks and never changed, so it can be handed out like a street address: `/?invite=<address>`. Whoever opens
  it keeps it in their browser through signing in and making their world, and their first claim lands on that plot
  while it is still open (else the next cell of the spiral). The address names no room and no person.
  `POST /api/galaxy/invite` (`{}` or `{ x, y }`) makes or reads one; `GET /api/galaxy/invite/<address>` says where
  it leads and whether it is still open; `agentGalaxy.invite()` does what the button does. A read-only visit link
  onto someone's plot is not built (owner, 2026-12-04: not yet).
- Your page saves your world to the server a second after each change that lands (`PUT /api/r/<room>/world`, checked
  with the same Schema and limits as a write), so your neighbours see what you built.
- You see the other people on your plot and the ones touching it. They are robots with no names.
- **Your robot** is your body there, with no skin and no human shape: 8 paints; a box, dome or screen head; two eyes, a
  visor or one big eye; an antenna, propeller or ears; wheels, legs or hover. The builder is picture buttons, opens the
  first time you walk in, and comes back from the robot button or Cmd+K ("My robot"). It is kept for your account
  (`GET`/`PUT /api/galaxy/robot`) and only ever a pick from those lists (`src/galaxy.ts`'s `Look`). The galaxy's own
  scene draws it; a world is never told what anyone looks like.
- The map never sends a room's link: a plot is known by a one-way hash of it, since the link is the room's key.

**You sign for your land.** Before your first visit a card-reader pad comes up: scrawl on the X with a finger or a
mouse, **Clear** to start over, **Done** (greyed out until something is drawn). Your scrawl then stands as a wooden sign
on your land, and your neighbours see it. **Sign again** (top right, or "Sign for your land" in Cmd+K) replaces it.
Every other person's sign has a **Hide this** button: it goes from your view at once, and this browser keeps it hidden.
Once three different signed-in people have hidden it (`POST /api/galaxy/sign/<id>/hide`), it comes down for everyone;
its owner is asked to sign again on their next visit, and a new sign starts the count over.

- Only the pen strokes are saved (points on a 600 by 300 pad, at most 60 strokes and 1,500 points), never a picture,
  and no text or upload is taken. `POST /api/galaxy/sign` writes the signed-in sender's own, a few at a time;
  `GET /api/galaxy/sign/<plot id>` reads a plot's, and the page checks it before drawing it (`src/sign.ts`).
- The server gives out no plot until you have signed.

From a script or the probe: `window.agentGalaxy` has `state()`, `enter()`, `leave()`, `robot()`, `walk(dx, dz)`, `sign()` and `invite()` (before your first visit `enter()` answers `signing: true`, the pad up for a person):

```
bun run probe agentworld --url http://127.0.0.1:4799/r/<room> --js 'await agentGalaxy.enter()' --shot galaxy.png
```

## Kept for good, in Cloudflare Artifacts

Every room has a git repo of its own in Artifacts (namespace `agentworld`), so its world opens the same on any
browser. Ten seconds after a change the Room pushes one commit: `world/` holds the world's files and `world.json` its
backdrop. Opening a room reads them back from the repo (from the Room's own storage while a push is still waiting, or
if Artifacts can't be reached). A browser holding a change that never reached the server keeps its own copy and sends
it again.

A world needs no models, and nothing an agent reads mentions them: `world_files` and `world_upload` answer by name
but are not listed. A model can still be kept beside the world, a character say. A file is a `.glb` of 25 MB at most, 24 a room and
100 MB together, kept in the app's R2 bucket (`agentworld-models`; models kept in a room's repo before the bucket are
still read from there):

```
curl -X PUT --data-binary @hero.glb <origin>/api/r/<room>/files/hero.glb
curl <origin>/api/r/<room>/files            # {"files":["hero.glb"]}
curl -O <origin>/api/r/<room>/files/hero.glb
curl -X DELETE <origin>/api/r/<room>/files/hero.glb
```

The room's link is the key, as for the tools. A world shows one with the kit:

```js
import { model } from "@world/kit";
model("hero.glb", { x: 0, z: 20, h: 12 });   // h: how tall it stands; also y and turn
```

The world's frame still has no network: it asks the page by name, and the page fetches the file and hands it only the
bytes, never the room's link. A model's first animation plays; Draco and meshopt compressed files don't load. After
replacing a file, reload the page.

Agent Galaxy shows them too, for you and your neighbours, as the rest of your land: shapes and colours only. A texture
becomes its average colour, and a model stands still, as posed when your land was read. A mesh over 20,000 vertices or
40,000 triangles stays home. A neighbour's browser gets a model by your plot's public id
(`GET /api/galaxy/file/<id>/hero.glb`), never by your room's link, so once you hold a plot your models are as public
as your world. Walking past someone else's plot loads 12 MB of their models at most (`NEIGHBOUR_BYTES`,
`src/land3d.ts`), so a phone doesn't pull down a room's 100 MB: a model past that stays empty there. Your own plot
loads all of yours.

**A 5 MB world next door is fine on a phone** (#6758, measured 2026-12-03). The frame document is about twice the world,
since each script is a `data:` URL: 9.8 MB for the seeded 4.98 MB town in `scripts/heavy-world.ts`. On a 390 by 844
phone with the processor 4x slower, its land stood on the plot next door 2.3 s after entering the galaxy (the starter
desert: 1.1 s), the JS heap peaked at 76 MB (41 MB), and the longest frame was 450 ms, once. `bun scripts/measure-heavy.ts`
(`--small` for the baseline, `--in-process` to keep the sealed frames in the page's process, as most phones do) measures
it again; `test/heavy-world.test.ts` checks a world that size still loads clean.

`bun run dev` keeps the same repos in a temp folder (it needs `git`) and the models in memory until it stops.

**About** (`/about`, `about.html`) says it for a person: what the page is, what it keeps, and what a world costs an AI,
with the before and after. Its numbers are written in by hand with their date. The landing and About end in the same
links (`src/foot.ts`).

## Deploy it

`bun run deploy` builds the page and ships it with the relay as one Worker (`wrangler.jsonc`). The R2 bucket has to
exist first (`bunx wrangler r2 bucket create agentworld-models`, once). The `EQOSYS` service binding names
eqosys's Worker as Alchemy named it (from the Cloudflare dashboard); if eqosys is recreated under a new name, update
`wrangler.jsonc` `services` or the deploy fails (#6750). It has one small
Durable Object per room, which keeps one picture (150 KB at most) and the room's saved world (a key per file) in its
storage, and one `Galaxy` Durable Object for the whole map, and no AI.

Artifacts needs the Workers Paid plan. Its [price](https://developers.cloudflare.com/artifacts/platform/pricing/) as read on
2026-11-27: 10,000 operations and 1 GB-month free each month, then $0.15 per 1,000 operations and $0.50 per GB-month.
A commit is about one to two operations (the push, plus reads at 100 to 1 and a token at 5 to 1), and a repo costs
only what it stores. git keeps every version, so what a room stores only grows (1 GB a repo at most). What limits
one room: a push each 10 seconds at most, and 5 uploads in a row then one each half minute.

The number of rooms has no limit, so what all of them together store does (`src/budget.ts`):

| What | A day | Ever | Storage a month at most |
| --- | --- | --- | --- |
| Worlds, in Artifacts ($0.50 per GB-month, 1 GB free) | 2 GB | 10 GB | $4.50 |
| The Rooms' own copies of worlds over 400 KB ($0.20 per GB-month, 5 GB free), inside the same 10 GB | | | $1.00 |
| Models, in R2 ($0.015 per GB-month, 10 GB free) | 5 GB | 100 GB | $1.35 |

About $7 a month with everything full. One room may store 300 MB of world changes and 300 MB of models a day. The
`Galaxy` object keeps the counts, of bytes as sent plus 4 KB a push.
Past either, an upload is refused with a 507 that says why, and a changed world is not pushed: it stays in its Room's
storage and opens as before. No repo is ever deleted, since a world is kept for good, and the worlds' count never goes down:
once it is full, the owner raises `ALL_BYTES`. Models are the exception: R2 frees a model taken away or replaced, so
its bytes go back to `MODELS_MAX`'s count of all (never to the day's, so a delete-and-upload loop still runs out). The limits cover stored bytes, not operations.
The Worker runs for `/` and `/r/*` too, to write the link preview into the page.

## How it's put together

- `src/page.ts`: the world (its files) and each tool's arguments as Effect Schemas, and `apply`, the one pure
  function that changes it. A tool's JSON Schema for the agent comes from the same Schema that checks its call.
- `src/flow.ts`: where the person is (the console's one state), as pure transitions.
- `src/world.ts`: the sealed frame's document: `index.html` with the world's own styles put inline and its scripts
  carried as `data:` URLs (so an error's line is the file's line; `index.html`'s own scripts count `index.html`'s lines), modules through an import map, the policy and the
  reporter first. `src/starter.ts`: the
  starter desert's two files (`src/harbour.ts`, `reef.ts`, `orchard.ts` and `windmills.ts` are the ready-made worlds,
  with `showcase.ts` for what they share). `src/kit.ts`: `@world/kit`'s
  source, a string the frame's import map carries.
- `src/account.ts`: "Create your world": eqosys sign-in (`@rustybuns/util/eqosys`), the token the page sends
  (`bearer`) and your world as the server keeps it (`myWorld`). `src/who.ts`: the server's side, the token checked
  against eqosys's keys (`EQOSYS_URL`) for app `agentworld`. `src/lock.ts`: when the galaxy opens, and its two lines.
- `src/answers.ts`: what the tools answer, shared by the page and the tests' stand-in for it (`test/app-kit.ts`).
- `src/tools.ts`: the tool list every door shares (WebMCP, HTTP, MCP), the kit's calls as an agent is told them, and
  the frames between the relay and the page. `src/doors.ts`: the skill, the kit sheet, the `curl` and `mcp add` lines.
- `src/run.ts`: one call against a world, shared by the page, the server and the tests. `src/home.ts`: what a room
  does with no page open: remember the agent, build, models. `src/site.ts`: the files picture's numbers. `src/asks.ts`: the
  example asks. `src/drag.ts`: the console as a window you drag (`src/dragMount.ts` puts it on the title bar).
- `src/agent.ts`: the `Agent` service in the page. Its Layer puts the WebMCP tools up (`@rustybuns/util/commands`)
  and keeps a socket to the room's relay while the page is mounted. A call from either becomes a message on a queue
  and waits for the page's report.
- `src/ProfilePage.ts`: the page as one Effect UI component (Model, messages, `update`, `view`): the world's frame,
  the landing and the Connect box.
  The agent's calls come in through a Subscription on that queue. Each change, the agent's or a person's click, ends
  with a `ReportPage` Command that answers the waiting call.
- `src/relay.ts`: a room's relay, with no platform code in it. It serves `GET /api/r/<room>/tools`,
  `POST /api/r/<room>/tools/<name>` and MCP over streamable HTTP at `/api/r/<room>/mcp`. Each call goes down the page's
  socket, and the reply comes back with the page's answer.
- `src/edge/worker.ts`: the relay on Cloudflare, one `Room` Durable Object per room. `scripts/dev.ts`: the same relay
  and the page in one Bun server.
- `src/camera.ts`: what takes pictures inside the frame. `src/pictures.ts`: the page's side (upload, Export GIF).
  `src/gif.ts`: our GIF encoder. `src/share.ts`: the picture routes and the link preview, for the Worker and the dev
  server alike. `bun scripts/og.ts` remakes `public/og.jpg`, the preview of a room with no picture.
- `src/galaxy.ts`: Agent Galaxy with no platform in it: the spiral, `claim`, the plots around a point, the players'
  moves (each to the same and touching plots only) and the wire guards both ends import. `src/edge/galaxy.ts` runs it
  in a Durable Object; `scripts/dev.ts` runs it in memory. `src/saved.ts`: a room's saved world, the same way.
  `src/keep.ts`: a room's Artifacts repo, written by codeSplitter's git push (`apps/codesplitter/src/git.ts`).
  `src/files.ts`: the models in R2 and their routes. `src/budget.ts`: what a room and all of them together may store.
  `src/galaxyView.ts`: walking and the players in the page. `src/land3d.ts`: the one 3D scene (three.js, loaded when
  the galaxy opens), and `src/air.ts` its sky, light, bloom, weather, smoke and cars. `src/land.ts`: a plot's land and
  mood as data, and what is left out of it.
- `test/keep.test.ts`: a world and a model pushed to a local Artifacts repo and read back, Undo with the page closed
  walking back through its versions, and the storage limits.
- `test/galaxy.test.ts`: two people walking the galaxy in headless Chrome against the dev server.
  `test/land.test.ts`: what a world's frame may put in the shared space.

- `test/page.test.ts`: the Schema checks, `apply`, the frame's document, a `Story` of an agent's writes through
  `update`, and `Scene`s of a person's clicks. `test/relay.test.ts`: HTTP and MCP calls to a fake page, a refusal, a
  missing page, a timeout. `test/headless.test.ts`: building with no page, the remembered agent, every tool over HTTP
  and MCP. `test/journey.test.ts`: the whole walk in headless Chrome. `test/pictures.test.ts`: in headless Chrome, a world's picture, its link preview and Export
  GIF. `test/tokens.test.ts`: what each door costs, and the budget. `test/kit.test.ts`: the dev server and headless Chrome, an edit seen in
  the frame and a kit world running there.

## How it uses Effect UI

[Effect UI](https://ui.effect.website/) is the Elm Architecture on Effect: a component has a Model, messages, a pure
`update` and a view, and its side effects are values the runtime runs.

| Concept | Here |
| --- | --- |
| Component | One, `ProfilePage`, with the view split into `Def.fragment` helpers. No child components. |
| Messages and `update` | `PageMessage`. Agent calls and clicks go through the same `step`. |
| Commands | `ReportPage` (a `Command.Service`, `mode: "queue"`), `CreateWorld`, `MarkMade`, `ExportGif`, `CopyText`, `FocusNext` (where the focus goes after sign-in). All but the first use the default mode, `concurrent`; `update` keeps `MarkMade` to one at a time. |
| Mounts | `ShowGalaxy` (`src/galaxyView.ts`): Agent Galaxy's layer is up as long as the page's `data-galaxy` element is. |
| Subscriptions | The agent's calls and a world built while the page was closed (one stream, in the order they came), when it was heard, the construction site's lines, a clock, the relay's state, what the frame said, GIF progress, galaxy asks. |
| Services and Layers | `Agent` (`src/agent.ts`), given at mount; `ReportPage.layer` through `Component.provide`. |
| Tests | `Story` and `HtmlScene` in `test/page.test.ts`; `Story.explore` in `test/overlap.test.ts`, which tries agent calls, a person's Undo and Start over, frame loads and Command results in every order. Both on `ProfilePageNoDeps`. |
| DevTools | The overlay and, when asked for, its MCP server, in `bun run dev` only (below). |
| Not used | Queries, shared state (`shares` / `reads`), routing, SSR, Effect UI Kit (installed only because DevTools needs it), Play tests, `Story.check`. |

Outside the component, and so outside its Model and tests: Agent Galaxy's own DOM (`src/galaxyView.ts`) and
`galaxyLock` (`src/lock.ts`, a mutable global beside the Model's `made`).

**DevTools** (`src/devtools.ts`). `bun run dev` puts a button in the page's bottom left corner: the timeline of every
message, Command and mount, the Model at each, and time travel. A production build (`--conditions production`) takes
`src/devtoolsOff.ts` instead (`#devtools` in `package.json`), so none of it is in `dist`. For an agent to read the same
log, run `bun run devtools` beside the dev server and open the page with `?devtools=mcp` on its link; the MCP server is
`http://127.0.0.1:4774/mcp`, on this machine only. It can read, not act: `bun run devtools --dispatch` lets it send
messages. The overlay's WebMCP tools are off, so they don't mix with the page's own.

Effect UI is in public preview and not on npm yet, so `package.json` pins pkg.pr.new snapshots by commit
(`f4cddd0`: `@effect/ui`, `@effect/ui-devtools`, and `@effect/ui-kit`, which DevTools needs). To move it on, change the
commit in all three and run `bun install` (not every commit has a snapshot). `effect` is the repo's (4.1.4, held by the
root's `overrides`); `@effect/ui-kit` asks for 4.1.6, and DevTools runs on 4.1.4 all the same.
