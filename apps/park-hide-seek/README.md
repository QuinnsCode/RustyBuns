# Park Hide & Seek

> **What it proves:** one game runs in the page, on a LAN host or on the edge, and each player is sent only what they can see. [Play it online](https://park-hide-seek.notryanquinn.workers.dev). One of the [Rusty Buns](../../README.md#see-it-work) examples; all of them are in [EXAMPLES.md](../../EXAMPLES.md).

**Live:** https://park-hide-seek.notryanquinn.workers.dev · on [eqosys](https://eqosys.qntbr.com)

## Play it

**What it is:** hide and seek in 3D, in real national parks like Yosemite and Yellowstone.

**Play:** https://park-hide-seek.notryanquinn.workers.dev

**How to play:** campers hide and park rangers seek. As a camper, pick where to land, find cover and stay hidden for three minutes.
As a ranger, catch campers by reaching them. Whoever finds Bigfoot first wins the round for their side.

**Controls:** Desktop: click the view, then WASD move, Shift run, mouse look, C crouch, Esc let go. · Phone: a stick on the left, drag on the right to look, buttons for the rest.

**Account:** not needed. Sign in with eqosys to play under your own name online.

Hide and seek in a real national park, in 3D. Campers drop into a zone around a famous attraction (Half Dome, El Capitan, Yosemite Falls, Glacier Point, the Mariposa Grove sequoias in Yosemite; Old Faithful and Grand Prismatic in Yellowstone; or the signature spot of any of the other 62 national parks, from Angels Landing to Wonder Lake) and hide. Park rangers come looking, with flashlights after dark. Last the whole hunt and you camped out successfully.

- **The ground is real.** Each zone is 2 km of actual park terrain from public elevation data, shrunk six times in every direction: El Capitan is still a sheer wall, just 150 m tall instead of 900. People, trees and tents stay life-size.
- **No find button.** A ranger catches a camper by reaching them. To get there they sweep with a flashlight, listen for footsteps, call out ("Anybody out there?") so nearby campers rustle, and use radio questions that shade the map. Rangers are faster than campers, so a camper who's spotted in the open should run for cover.
- **The real weather, right now.** By default a round plays in the park's actual conditions and time of day: at 3 pm in Yosemite it's day, after sunset it's flashlights. Rain hides footsteps, fog shortens how far anyone sees, wind sways the bushes and makes rustles hard to place, and a cloudy night has no moon. The lobby can pick day, dusk or night by hand instead.
- **Find Bigfoot, or don't get caught.** Bigfoot is hiding in the park. Whoever reaches him first ends the round, like catching the snitch: a camper who finds him wins it for every camper still out, a ranger who finds him wins it for the rangers. Otherwise campers just have to last the three minutes.
- **The search area closes in on him.** During the hunt a circle shrinks towards wherever Bigfoot is hiding. Nobody is told where it ends up, but everyone can watch which way it's heading, rangers included. Campers outside it stand out like a flare, so sooner or later everyone has to move, and moving makes noise.
- **Prop hunt.** The lobby's other mode: a camper next to a bush, boulder or log presses `E` and turns into one. A ranger sees a prop where they'd have seen a person, so they have to spot the bush that wasn't there before, or the boulder that shuffles. A prop is silent and doesn't rustle when called unless it moves, and it can't run.
- **It gets scary.** The rangers aren't monsters, just park rangers out after dark who really want you found. The music is synthesized in the page, so there's nothing to license: a low drone that never resolves, wind in the pines and crickets at night. As the nearest ranger you can see closes in (faster if he's looking your way), high strings swell and a heartbeat quickens, with a jolt when he gets close and a deep hit when you're caught. Ranger calls key up a radio first, then a slow, low voice. `N` mutes the music.
- **It looks like a park poster.** A gradient sky, flat warm colours, and ridge after ridge fading into the haze: the fog is the sky's horizon colour, so far things melt into it. Dusk is orange and purple, night is navy with teal tree silhouettes. The menus are that poster printed in two inks, with a halftone on the paper, and the whole screen behind them is the print too, inside a cream border: the front card is a backcountry permit with the title printed in its poster sky and a tear-off stub, the results card a citation with that park's own embroidered patch, and every button a wooden trail-sign plank. After dark the cards turn to darker kraft stock and a torch beam picks out the plank you chose.
- **Every national park.** All 64 are in the lobby, grouped by region. Yosemite and Yellowstone are surveyed (several zones each, signposted landmarks, a park map) and travel with the page; every other park has one zone, 2 km of real ground round its signature spot (the same ground Skate Tech Park rides), fetched the first time a round lands there: about 90 KB, a second or two of the drop, with the lobby standing on surveyed ground meanwhile.
- **Request a park survey.** *Survey* on the menu (online) lists the parks not surveyed yet. Players vote, one vote each per park, and the menu shows the five most wanted, which is what the next `fetch-zones` run should survey.
- **One button to play.** How to play and the keys sit behind the ? by the title. *Play* drops you straight into a game: online, with whoever else pressed it in the same few seconds and AI in the empty spots; on the desktop, against AI. The zone and the weather are picked for you. *Custom*, *Friends* (a Qollab party: a code or link, everyone readies up, the host starts) and LAN games on the desktop are underneath, with the settings.

Built with [Three.js](https://threejs.org) and [Rusty Buns](../../README.md). More examples: [EXAMPLES.md](../../EXAMPLES.md).

## Run it

```
cd apps/park-hide-seek
bun install
bun run dev              # browser: Play (vs AI here; quick play needs the Worker, see Online)
bun run desktop:dev      # desktop app: Play vs AI, or Host / Join a LAN game
bun test                 # zones, movement, sight, rules, bots
```

## Online

The browser build can also be played online at https://park-hide-seek.notryanquinn.workers.dev. *Request a park* is `/api/parks`: one ParkRequests Durable Object (`src/edge/requests.ts`) keeps a count per park and a mark per voter, under a hash of the player's id. Only parks from the fixed list in `src/parks/nps.ts` that aren't playable yet can be voted for, so there's no free text to moderate, and one address can cast five votes a minute. *Play* asks `/api/match` for a room: one Matchmaker Durable Object (`src/edge/match.ts`) hands everyone who asks within 12 seconds the same code, up to six people. The Matchmaker sets an alarm on that room's World, which fills it out to four with AI and starts it when the 12 seconds are up, so it starts on time even if every player's tab is in the background. *Friends* makes a private room instead: send friends the link (`?room=CODE`) or the code. `src/edge/worker.ts` serves the page and sends `/ws?room=CODE` to that room's Durable Object, which is the same World class the desktop runs for LAN games (`packages/desktop/world.ts`). The Worker vouches each player's id and name; that id is their login, so the world plays them under a hash of it, and the ids in everyone's views can't be used to connect as someone else. The Worker also refuses WebSockets from other sites, and limits how many new rooms one address can open, and how many new players it can bring to quick play, a minute. Those limits are kept per Worker isolate, so they're speed bumps against a script, not global quotas. The world drops messages from any socket sending faster than it should. A player who connects again (a reconnect or a second tab) replaces their older socket. Whoever reaches a room first hosts it, and if they leave, someone else takes over. A room lives in memory, so it ends once everyone leaves.

**Sign in through eqosys.** Online, *Sign in through eqosys* on the menu sends you to [eqosys](../eqosys/README.md), the one account across the Q apps, and brings you back signed in: the name field shows your eqosys name and the Worker takes your id and name from the token eqosys signed, not from the page (`whoIs` in `@rustybuns/util/token`, checking it against eqosys's JWKS, fetched once an isolate and kept a few minutes). An eqosys player's id is the same in every tab and on every device, so a reconnect from your phone is still you. The token lasts ten minutes: when it has run out, *Play* goes through eqosys again (one click there when you're still signed in) and carries on. Nobody has to sign in; the typed name and a browser-made id work as before. The sign-in only shows on the online game, the origin eqosys sends players back to; the desktop app and a LAN host keep the typed name. To try it against an eqosys on this machine (`bun run dev` in `apps/eqosys`, which allows loopback returns), set `localStorage["phs.eqosys"]` to its URL in the page and `EQOSYS_URL` to the same for `wrangler dev`.

```
bun run edge:dev         # the Worker locally (wrangler dev)
bun run deploy           # build and deploy (wrangler deploy)
```

**A round:** *drop* (15 s: click the zone map to pick where you land, or get dropped at random) → *hide* (30 s: rangers count in the cabin) → *hunt* (3 min) → *results*. Everyone takes a turn as ranger; two rangers once there are five players.

| | |
|---|---|
| Move · run · look | `WASD` · `Shift` · mouse (click the view to capture it, `Esc` to let go) |
| Controls | The cog, top right: look X, Y and touch speed (and per touch axis), invert Y, music and effects volume and on/off (and each sound on its own), brightness, camera zoom and tilt, and the key list, saved between visits |
| Camera | `V` switches first and third person |
| Map | `M` (the radio map, for rangers) |
| Camper | `C` crouch; hold it to lie flat (prone: slower, seen from even less far). Hold `X` beside a tree to climb it: hidden in the leaves, but five seconds at most, never in the last 15 s of the hunt. Let go and you slide down with a scrape rangers nearby hear; hold on to the end and you fall with a thud they hear from far off. On a phone the Crouch button works the same held down, and there's a Climb button. Crouched in a bush you can't be seen from more than a few metres, unless a flashlight finds you close up. In prop hunt, `E` turns you into the bush, boulder or log next to you (and back) |
| Music | `N` mutes or unmutes it |
| Ranger | `F` flashlight, `Q` call out (10 s cooldown) |
| Spectating | `Tab` cycles who you follow once you're caught |

**What the HUD tells you:** a camper's line reads how far off a ranger could spot them right now ("crouching · seen from 4 m, 25 m in a flashlight"), worked out by the same rule the host uses (`seenFrom` in `src/hunt/sim.ts`), so you can tell a good spot from a bad one. A ranger's line counts the campers still hiding, and caught campers are struck off the scores even out of sight. The results card says who took the round (Bigfoot decides it, else whether any camper lasted), the round's and the match's points, and counts down to the next round. On a phone the buttons are the ones your role has (a ranger gets Light and Call, a camper Crouch and Climb), and none show over the drop map, the radio map or the results. In third person the camera pulls in rather than sit inside a pine's crown.

**Scoring:** campers get a point per second they last in the hunt, plus 30 for camping out (lasting the whole thing, or still being out when a camper finds Bigfoot). Rangers get 40 per catch. Finding Bigfoot is worth 100 to whoever does it.

**Your camper:** the lobby has a customizer (jacket, pants, skin, hat, build, backpack) with a live preview; it's saved in the browser and everyone in a LAN game sees it. There are ten builds (average, slender, athletic, curvy, heavy, pear, lanky, petite, stocky, strong); they change how you look, never how you move or hide. The hair colour and style (short, curly or long) follow from the picks. Campers wear a puffer jacket, trousers and boots; rangers wear the campaign hat, a tucked-in shirt with a reflective band and a duty belt, and hold a flashlight out where they look. Everyone, Bigfoot included, is a `human()` from `@rustybuns/models/human`: one skinned body grown from a build, with a walk that plants its feet (inverse kinematics), so a stride covers the ground you cover, a sidestep steps sideways and a crouch is the same walk held low. Skin is not one flat colour: cheeks, nose, ears and knuckles are flushed, sockets and the neck under the jaw are shaded, and a shader adds blotches, pores, a few freckles and a warm glow at the edges; eyes have lids and are wet, hair has strands, cloth has a weave. `bun packages/models/scratch/humans/serve.ts` shows every build in a row; pictures are in [docs/shots-2026-11-22-people](docs/shots-2026-11-22-people).

**The plants:** bushes, saguaros, barrel cacti and prickly pear are grown from seeds in TypeScript by the shared `@rustybuns/models` package (`packages/models/src/flora.ts`), so any app can use them. Bushes are clumps of leaves, darker inside and lighter on top: six of them, round, wide and low, or with berries. The desert parks (Saguaro, Joshua Tree, Big Bend) grow saguaros where other parks grow pines, with little cacti between them. Chiricahua grows oaks, junipers and agaves among its pines. Each plant is one geometry with its colours baked in, so a zone draws every copy of it in one call.

**The stone columns:** Chiricahua's zone is Echo Canyon, and its rhyolite columns are too narrow for a height map with a sample every 12.5 m. So they are props (`rocks: "columns"` on the zone's row, `raiseColumns` in `src/zones/zone.ts`): lines of columns and balanced rocks, some with a passage between two lines. They block sight and movement like a tree trunk does, a person always fits between two of them, and brush grows at their feet. The ground is real; where each column stands is made up from the zone's seed. Rock and plants: [nps.gov/chir](https://www.nps.gov/chir/learn/nature/geologicformations.htm).

To try a LAN game on one machine, run two copies on different ports. Each instance has its own token cookie, so they coexist:

```
RB_LISTEN=127.0.0.1:4411 bun .rustybuns/dev/desktop.js     # host: click "Host LAN"
RB_LISTEN=127.0.0.1:4412 bun .rustybuns/dev/desktop.js     # guest: "Join LAN" with the address it shows
```

## The data

All of it is fetched once by scripts and committed, so the game never downloads anything:

- **Terrain:** `bun scripts/fetch-zones.ts` reads the public [AWS Terrain Tiles](https://registry.opendata.aws/terrain-tiles/) (Terrarium PNGs, mostly USGS 3DEP in the US) around each attraction and writes a 161×161 heightmap per zone (`packages/terrain/src/zones`, about 70 KB each). It decodes the PNGs itself, with no image library.
- **Signposts:** named places inside each zone (Diving Board, Lost Arrow Spire, Grizzly Giant…) from [OpenStreetMap](https://www.openstreetmap.org/copyright) via Overpass. Map data © OpenStreetMap contributors, ODbL.
- **Parks:** `bun scripts/fetch-parks.ts` keeps NPS boundaries and OSM features for the eight surveyed parks in `src/parks/data`. Zones are placed with them. To add a zone (in any of those parks), add it to `ZONES` in `scripts/fetch-zones.ts`, run the script with its id, and import the JSON into `ZONE_DATA` in `packages/terrain/src/zones.ts` (`PARKS` in `src/zones/zone.ts` follows from the zones). Overpass often answers 504; the script retries, so expect to run it more than once.

The props (pines, sequoias, bushes, boulders, logs, a campground, the ranger station) are generated from a seed per zone: every player gets the same park, and nothing is placed on rock too steep to stand on. In geyser basins every named geyser gets a sinter cone and every hot spring a pool, with bare ground round them; the geysers erupt on the wall clock (Old Faithful every 90 s), so everyone sees the same eruption.

## How it works

**One game, two hosts.** `src/hunt/game.ts` is the whole game: phases, drops, movement checks, catching, calls, the closing circle, radio questions and scoring. `src/room.ts` adds the bots. Against AI the page runs a Room itself. For LAN games the same Room runs inside the world (`packages/desktop/world.ts`), a Durable Object-shaped class that the Rusty Buns host runs in-process.

**Nobody gets told more than they could see.** Every player gets `view(id)`, built for them by the host. A ranger is sent a camper only if one could actually see the other (`src/hunt/sim.ts`):
- **Range from the light:** 90 m by day, 45 m at dusk, 7 m at night, or 42 m inside a flashlight's 26° beam (less in fog; see Weather below).
- **Hiding:** crouching shortens your range. Crouched in a bush, you're seen only from 3.5 m, or 10 m in the beam.
- **Line of sight:** checked against the terrain and every trunk, boulder, tent and cabin in the way.

So a modified client can't show hidden campers, because their positions never reach it. Bots play from the same views as people.

**Moving feels instant.** Your own body moves in the page every frame, with the same `step()` the host uses: uphill is slower, cliffs can't be climbed, trunks can't be walked through, stamina runs out. The host accepts each position only as far as running could have taken you, and pushes you out of solid objects. The page follows the host only when the host reports a position the page never sent, which means it corrected you, so normal network lag doesn't yank you around.

**Weather** (`src/weather.ts`): when a round starts, whoever hosts it (the page against AI, the world for LAN and online games) asks [Open-Meteo](https://open-meteo.com) (free, no key, for non-commercial use) for the zone's current temperature, weather code, cloud, wind, precipitation and `is_day`, plus today's sunrise and sunset. The half hour or so round sunset and sunrise is dusk. The reading goes out in everyone's view, so guests on a LAN never call the API and everyone plays in the same conditions. It's fetched during the drop; if it hasn't come by the time the hunt starts (offline, slow, refused), the lobby's time of day stands. The effects are in the shared sim (`Sky` and `WEATHER` in `src/hunt/sim.ts`), so visibility filtering and bots respect them:
- **Fog:** sight ranges drop by up to 60%, flashlights by up to 45%.
- **Rain** (or snow): footsteps carry up to 55% less far.
- **Wind:** rustles and footsteps are placed up to 2.5 times more roughly.
- **Cloud:** an overcast night is 30% darker (no moon, no stars).

**Cues.** Running campers make footsteps that rangers within 45 m hear, and walking ones within 14 m. Crouching, standing still and being a prop are silent. A call makes campers within 55 m rustle: always if they're close, sometimes if they're farther, always if they're moving. Rustles and steps are placed roughly, so a ranger has to search round them. Sounds are synthesized, and calls are spoken by the browser.

**Bigfoot** (`src/hunt/game.ts`) hides in a bush near where the circle ends up (within half its final radius of the centre). He's only seen within 6 m, and only in sight (less at night, unless a flashlight finds him), and reaching within 2 m finds him. Once the circle starts closing he howls every 25 s or so, which everyone hears, placed up to 30 m off (more in the wind). Players are only sent the circle as it is now and 3 s ahead, never where it ends up, so his spot stays secret until the circle gives it away. In bot games he's found in about 40% of rounds, about as often by campers as by rangers, usually in the last minute.

**Radio questions** (`src/clues.ts`): radar ("within 300 m of me?"), compass, thermometer and nearest signpost or peak. They're answered truthfully by every camper's radio and shaded on the ranger's map. Answers are worked out on a grid, so the shading and the answer always agree. Campers keep moving, so a clue is true for where they were when it was asked.

**The bots** (`src/hunt/bots.ts`) only know what their view tells them:
- **Ranger bots** sweep bush to bush, preferring where the radio says campers could be and where the circle is heading. They call out now and then, search the bushes round every rustle, and chase anyone their light finds.
- **Camper bots** drop somewhere bushy, crouch in a bush, move well inside the circle before it reaches them, and run for cover on the far side when a ranger gets close. The bolder ones go looking for Bigfoot round the middle of the circle once it's halfway in.
- **Everyone** runs for Bigfoot the moment they see him, and ranger bots chase his howls late in the hunt.

Headless bot-vs-bot rounds: easy rangers catch about a third of the campers, normal about two thirds, and hard most of them.

**Rusty Buns pieces it uses:** spa mode with a `world` class, `guests` opened and closed at runtime with `POST /__rb/host`, `worldSocket()` for guests, and one `desktop.host` route (`GET /api/lan`), because the page can't see the machine's LAN address and the host can.

## Not yet

- More parks: the other 56 national parks are playable as zones from NPS boundaries; only the eight surveyed ones have OSM features.
- No TLS: LAN games are `ws://` on a network you trust.
- The world keeps the match in memory; restarting the host ends it.

## On iPhone and iPad

Testing on a real phone: [TESTFLIGHT.md](TESTFLIGHT.md).

`ios/` is a native SwiftUI + RealityKit client over the same edge World, not a web view. It speaks the existing `/ws`
and draws only what a player is sent; the rules stay in TypeScript. The ground comes from `GET /api/zone?id=`
(`src/edge/zone.ts`), because the props are scattered by `Zone` and the phone must not scatter them again.

- `ios/Sources/ParkKit`: the wire types, terrain mesh, name filter, blocks, room links and movement. Plain Swift:
  `cd apps/park-hide-seek/ios && swift test` (needs full Xcode for XCTest).
- Sign-in, the friends hub and the protocol version (`pv` on every call) come from `RustyBunsKit` (`packages/ios-kit`),
  which every RustyBuns iOS app shares. A player signs in once through eqosys's sheet on the game's own scheme
  (`com.quinnscode.parkhideseek:/eqosys`, any iOS 16 phone) and stays signed in; the account can be deleted in the app.
- `ios/App`: the screens, the RealityKit scene (gradient sky, flat colours, haze), touch and game-controller input.
  `brew install xcodegen && cd ios && xcodegen` makes the Xcode project.
- Offline spike (#2897): "Play offline against AI" runs the same `Room` on the phone. `bun scripts/offline.ts` packs
  `src/offline.ts` into `ios/App/Resources/room.js` (xcodegen runs it before each build); `Engine` runs it in JavaScriptCore
  at `TICK_MS`, with the seven Yosemite and Yellowstone zones inside and no weather fetch. `Store` keeps the name, look and
  a row per round in SQLite, in `schema.sql`, which D1 can run as is.
- App Review: a typed name goes through `NameFilter`; players met in quick play can be reported (`POST /api/report`,
  logged by the Worker) and blocked on the phone; there is an offline screen and an update-required screen (shown on
  a 426 from the edge, see #2878); Play with a name needs no account; no location permission is requested.
  The home screen links the privacy policy (`ParkEdge.privacy`), next to Delete account when signed in.
- Store listing: name, subtitle, description, keywords, age-rating answers and review notes to paste into App Store
  Connect are in `ios/store/listing.md`; edit them there first.

## Ranger voice lines

The eight ranger calls (`CALLS` in `src/ui/audio.ts`) are recorded clips in `public/voices/ranger-<n>.ogg`, played after the radio squelch; the browser's speech synthesis is the fallback if a clip won't load. We made them: the text is ours, spoken offline by [Kokoro-82M](https://huggingface.co/hexgrad/Kokoro-82M) (Apache-2.0, `am_michael` voice, speed 0.85), then pitched down 10% and run through a radio filter (300-3200 Hz band, compression, light bit-crush) with ffmpeg and encoded as 24 kbps Opus in Ogg. Nothing third-party is bundled, so they are safe for commercial use.

## The trailer

A 40-second film shot in the running game: a torch at night, the parks by day, the chase, the find, Bigfoot, friends at the camp, the name. One command, at the repo root, shoots it again and puts it on eqosys (its tile and its page), in two or three minutes:

```
bun scripts/trailers.ts park-hide-seek/trailer
```

- `trailer/film.json` is the shot list (`@rustybuns/util/lab/shotlist`): every camera, cut and caption. `trailer/stage.ts` says who stands where in each shot.
- The page hands over its world (`parkHideSeek.film()`) and the stage draws the film with it, so the ground, plants, sky, torches and walks are the game's own. The players are placed for the camera; no round is being played. A set with `you` is seen through that player's eyes, with the real HUD; `mood` gives someone a face and a gesture (`src/ui/faces.ts`: startled or happy). In a round, a camper you see caught is startled for a moment before they sit down.
- `trailer/score.ts` makes the music from code, on the instruments, room and loudness master in `scripts/studio.ts`. `trailer/timeline.ts` holds the seconds the music turns on: move a cut there and in `film.json` together.
- `bun apps/park-hide-seek/trailer/shoot.ts --stills` draws the middle of every shot on one sheet, and `--at 1,2.5` just those seconds. The 1080p film lands in `trailer/out/`, which git ignores.
- Two Macs: a Mac with no `ffmpeg` shoots the frames (`trailer/shoot.ts --frames`, into `trailer/out/frames`). Copy them over, and `FILM_FRAMES=<folder> bun scripts/trailers.ts park-hide-seek/trailer` joins them with the score, opening no browser.

## Jump to a round

`?role=hider|seeker` (plus `&bots=1..7&level=easy|normal|hard`) opens a solo room against bots with you in that role in round one, so one person can check a round without a second player. `?room=CODE` still joins a live online room and wins when both are given. Agents get the same setter as `window.parkHideSeek.start({ role })` and the `phs_start` WebMCP tool, and `parkHideSeek.skip()` ends a solo round's phase now, to reach the hunt or the results without waiting.
