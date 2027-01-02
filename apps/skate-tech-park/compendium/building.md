# How it is made

For an agent, an artist or a level maker starting work on it.

## What a good level has
`lore` · also: level design, rules for a level, what makes a park fun, five things, first ten seconds, near the start, good route, how many things in a row, total beginner, first points, how quickly, new map, what makes a good map, first score · see: LEVEL_DESIGN.md

Lines, not objects: routes of 6 to 10 beats you can chain without touching the ground. One of each surface within sight of the start (grind, launch, manual, carve), so a new player scores inside ten seconds. A low and a tall version of each feature. One set piece that names the park. Goals that teach the map.

## Two heights for every feature
`lore` · also: easy and hard version, low and tall, come back later, beginner and expert, small one and a big one, reason to come back · see: LEVEL_DESIGN.md

A low version for the first run and a tall or long one to come back for: a flat bar and a sky rail, a kicker and a quarter pipe.

## A set piece for each level
`lore` · also: biggest thing, main attraction, signature, what a level is named for, star of the map, one big thing · see: LEVEL_DESIGN.md

One big feature that names the level and carries its biggest gap or longest grind.

## Lines, as data
`mechanic` · also: route, how do I lay out a run, spacing between ramps, gap between beats, 1.5 seconds, line function, lays obstacles one after another, space between them, how far apart, how does it work out, chain of obstacles · see: src/levels/lines.ts#line

`line(at, steps, { name })` lays beats end to end along a heading. After each it leaves the distance its exit speed covers in {line} s, so one beat feeds the next. A step can set its own `exit` or a `turn`. It also records a route for a goal.

## The line goal
`mechanic` · also: ride a route in order, plateau line, trail, no fall on the way, why didn't my line count, follow the route, finish the whole route, in the right order · see: src/levels/goals.ts, src/levels/lines.ts

Pass the line's points in order, each soon enough after the last, with no fall. Glacier Point has the plateau line, Chiricahua has Up the Stacks, and three parks have a visitor trail.

## Rails that bend
`mechanic` · also: curved rail, kinked rail, drop, wave, s shape, one long grind round a corner, railLine, rail round a corner, bendy, does the grind stop at the joint, one slide · see: src/levels/pieces.ts#railLine

`railLine` walks a path and sets the bar's height and side at each step: `kink` (flat, a drop, flat), `curve` (a quarter turn), `s` and `wave`. It is cut into short segments and a grind carries from one to the next, so a bend is one slide. A third of the scattered rails bend. The view draws one smooth tube.

## Rails in the hillside
`mechanic` · also: embedded rail, set into the slope, flush with the ground, four kinds, long smooth bar, rails on a slope, long rail down a hill, how many in each park, long things to slide along, out in the hills, only near where I start · see: src/levels/embedded.ts#embedded

Three or four long bars or ledges in every park, laid on the finished ground so they sit flush. One follows the slope, one dips to the earth and climbs out, one is a ledge cut along a bank, one leaves the hill and stands on posts. Both ends lift clear so you can ollie on.

## Ledges and blocks to grind
`piece` · also: what can I grind besides rails, hubba, rock ridge, log, stone, blocks, picnic bench, slide on a rock, grind on a tree, what can I slide along · see: src/levels/pieces.ts, LEVEL_DESIGN.md

A ledge (long low block), a hubba (a ledge down beside stairs), a rock ridge or slab, the top of a fallen log, the coping on bowls and quarter pipes, and the steps inside a terraced pool.

## Manual pad
`piece` · also: low box, flat top, something to wheelie across, between two ramps, box to wheelie on, platform · see: src/levels/pieces.ts#manualPad

A short low box with a flat top. The board rolls up onto it. Put it between two bigger features, so the line's speed carries across.

## Bank to ledge and down ledge
`piece` · also: slope with a ledge on top, ledge that slopes down, grind downhill, slope then grind · see: src/levels/pieces.ts#bankLedge, src/levels/pieces.ts#downLedge

A bank to ledge is a slope up to a flat top with a ledge to grind, and a drop off its end. A down ledge falls away along its length, like a handrail beside stairs.

## Ramps in the kit
`piece` · also: list of ramps, kicker, funbox, spine, hip, stairs, bowl, what pieces are there, building blocks, which obstacles, what can I put in a park, all the pieces · see: src/levels/pieces.ts

Kicker, roll-in, box, quarter pipe, bowl, funbox, ledge, handrail, flat bar, sky rail, stairs, hubba, hip, spine and a named gap. From the mountains: creek half pipe, tabletop, rollers, fallen log, boulder, rock ridge, rock slab, rock face, rock stack and geyser cone. For visitors: picnic table, bench, boardwalk, lodge.

## A piece is a height function
`mechanic` · also: how is a ramp made, geometry, maths, new piece, add a ramp, how do I make my own ramp, what is a ramp made of in code · see: src/levels/pieces.ts#shape

Each piece gives the height at any point, plus the bars on it. What you see is drawn from the same function you ride, so the two can't disagree.

## Natural pieces
`piece` · also: rocks and logs, boulder, granite, landscape features, rock face, nature, rocks to ride, ride a log, made from nature · see: src/levels/pieces.ts#rockFace

Features a snow park would cut from a mountain. A fallen log has a grind along its top. A rock face curves up to vertical in three tiers with coping on each. A geyser cone has a crater to ride round.

## The giant picnic table
`piece` · also: table, benches, planks, seats, quiet corner, campsite, skate on a table, seats too · see: src/levels/pieces.ts#picnicTable

A top to manual across and grind along, with a seat each side as a low ledge of its own. There is one in the training plaza and on each visitor plaza.

## Boardwalk
`piece` · also: wooden path, plank walk, handrail, hot spring path, geyser path, wooden walkway, planks, bridge · see: src/levels/pieces.ts#boardwalk

A raised plank walk to manual along, a ledge down each edge and a handrail a metre above. Round the spring at Grand Prismatic, the geyser at Old Faithful and between the big trees in Mariposa Grove.

## A park's front door
`piece` · also: visitor center, welcome center, car park, trailhead, entrance, roof gap, grand staircase, lodge, visitor centre, building to jump over, roof, reception, way in · see: src/levels/visitor.ts#visitorArea

A car park to run in from, a welcome center to jump over (28 m of air) or climb by its grand staircase, benches and a picnic table, and a trail that is a line. It turns to fit any flat ground. Yosemite Falls, Old Faithful and Mariposa Grove have one.

## Ribbons round the hills
`mechanic` · also: contour, berm, banked track, follow the land, fill empty slopes, cut bank, whoops, channel, stretch a ramp round a hill, long berm, shapes along the slope, make a new profile, what fills up the bare slopes, between the ramps somebody placed by hand, where is the code for it · see: src/levels/ribbons.ts#fillContours

A ribbon traces a hillside at one height and pulls a shape along it: a berm, a cut bank, a channel, rollers. So it follows the land. One recipe takes a width and height, and `add`, `mirror` and `waves` make new ones. `fill: { lines: 8 }` in a park's file lays them over empty slopes.

## Cuts in the ground
`mechanic` · also: earthworks, dug pools, bowls in the meadow, pump track, dirt jumps, concrete, holes, skate park in the earth, swimming pool shapes, holes in the grass, dig, bmx jumps, turn off the holes · see: src/levels/earthworks.ts#layOut

The earthworks are the ground itself. Bowls, kidney and keyhole pools, terraced pits, storm drains, pump tracks, dirt jumps, mounds and quarter pipes, dug or piled, with coping on their lips. `earthworks: false` in a park's file turns them off.

## Cuts in a hillside
`mechanic` · also: hill quarter, half pipe across a slope, snake run, bank, shelf, slope between, steep ground, ramps on a hill, dug into a mountain, side of a hill · see: src/levels/earthworks.ts#HILL

On slopes from {map.gentle} to {map.steep} the hill is the ramp: a quarter pipe dug into the uphill side, a half pipe across, a steeper bank (some with a hip), a snake run winding down, and a drop-in shelf.

## How many cuts a park gets
`mechanic` · also: limit, too many bowls, hillMax, hillMin, flat park, near the start, hillside cut spawn, most holes, closest one to the start · see: src/levels/earthworks.ts#WORKS

`hillMax` is {map.cuts} hillside cuts for the ground as written, which the wider map turns into up to {map.most}. Each kind comes about as often as the others. Every park has one within {map.near} m of a start; if none is, it gets a start called "hillside cut". A flat park lowers `hillMin`.

## Filling a park with ramps
`mechanic` · also: scatter, random ramps, empty park, density, cell, how far apart, turn it off, who decides where the ramps go, same every time, spread out, too many ramps, stop the random ramps, stops the ramps landing on top of my starting place, kept away from the start · see: src/levels/scatter.ts#SCATTER

Ramps and rails are scattered from edge to edge, about one every {map.cell} m, on flat ground only, clear of starts, gaps, trees and landmarks. The same seed always gives the same park. `scatter: { cell, fill, slope }` tunes it, `scatter: false` turns it off.

## Adding a new park
`mechanic` · also: make a level, new place, three steps, fetch the ground, how long does it take, steps to add, brand new place, start to finish, my home town, add my own map, somewhere real · see: scripts/fetch-parks.ts, scripts/survey.ts, src/levels/template.ts#streetPark

Three steps. `bun scripts/fetch-parks.ts <id>` fetches 2 km of real ground for a row in `parks.ts`, in about nine seconds. `bun scripts/survey.ts <id>` prints a height map, the flat benches, the drops and a plan. A short file in `src/levels/` turns the plan into a park with `streetPark`.

## What this example proves
`lore` · also: why does this app exist, rusty buns example, showcase, point of it, framework · see: README.md

That one simulation runs the same in the page and in tests with no screen, and that a browser game becomes a desktop app with ten lines of settings.

## What a surveyed park starts with
`mechanic` · also: streetPark, template, what do I get for free, automatic park, basic layout · see: src/levels/template.ts#streetPark

`streetPark` gives a street line, a sky rail, a bowl, a named gap, and a start on level ground facing the place's famous sight. Then you add sites of your own.

## Surveying a place
`mechanic` · also: survey.ts, height map, find flat ground, benches, where are the cliffs, relief option, look at the land first · see: scripts/survey.ts

`bun scripts/survey.ts <id>` prints a height map, the flat benches, the drops a jump can fly off (found by riding them) and a plan. `--relief` tries other heights, `--bench N` other benches.

## Where the ground comes from
`mechanic` · also: real map data, elevation tiles, satellite, latitude, longitude, terrain, anywhere on Earth, is it the real place · see: scripts/fetch-parks.ts, packages/terrain/scripts/fetch-place.ts

From public elevation tiles: 2 km of real ground round the park's famous spot. `packages/terrain/scripts/fetch-place.ts` does it for any latitude and longitude they cover. Each park's ground is a file loaded only when you ride it.

## Standing a mountain at the edge
`mechanic` · also: add a far landmark, farPeak, backdrop, peak option, hide the mountain, see it through fog · see: src/levels/template.ts, src/render/peak.ts

Add `peak: { model, tall, y }` to a surveyed park and `farPeak` stands that landmark past the edge, straight ahead of the view start. `y` is the ground there. Fog doesn't hide it. `?peak=off` does, and `?spawn=view` faces it.

## The cuts and the ground are one surface
`mechanic` · also: does the camera go into the hole, snow in the bowl, concrete in snow, blended edges, heightfield, same ground everywhere · see: src/levels/earthworks.ts, src/levels/ground.ts

The ride, the camera, the drawing and the map all read the same ground, cuts included. A level cut is blended back into the hillside. Its concrete is swept clear of snow, so you can see it on Half Dome.

## Drawing a park cheaply
`mechanic` · also: draw calls, merge, instancing, performance, how is it so quick to draw, triangles of a tree · see: src/render/pieces.ts, src/render/scenery.ts

All the ramps and rails in a tile go in two draw calls. Each kind of plant is one instanced mesh with its colours baked in; a tree is 900, 320 or 110 triangles by quality.

## Running the tests
`mechanic` · also: test suite, check my change, tests without a screen, how do I test, command for the tests · see: test/ride.test.ts, package.json

`bun test test` in the app's folder rides the game with no screen. The slow rides take a sample of parks.

## Setting up payments
`mechanic` · also: stripe keys, webhook endpoint, secrets, what must the owner do, turn on the shop, take real money · see: src/edge/pay.ts, README.md

The owner does it once: a restricted Stripe key and a webhook secret on the Worker, then a deploy, then a webhook at `/api/stripe-webhook` for `checkout.session.completed`. The build must set `VITE_PAYMENTS=1`. Agents never touch the keys.

## Trying a purchase without paying
`mechanic` · also: test card, fake checkout, buy on the dev server, free test, does the desktop app sell, 4242 · see: src/shop.ts, README.md

The dev server has a test checkout that says yes and charges nothing. In Stripe's test mode use card 4242 4242 4242 4242. The desktop app can't sell priced finishes.

## Checking one park
`mechanic` · also: test a level, before it is added, check.ts, does my park work, all parks, slow tests, only that one, before I hook it up, one new map, is my map ok, test every park · see: scripts/check.ts, test/ride.test.ts

`bun scripts/check.ts src/levels/<id>.ts` runs the tests' checks on one park file before it is wired in. The slow rides in the suite use a sample of parks; `ALL_PARKS=1` rides them all.

## What a park's file holds
`mechanic` · also: ParkSpec, fields, options, level format, spawns goals pickups, settings of a level, settings for a map, what goes in the file · see: src/levels/park.ts#ParkSpec

Its sites of ramps, starts, goals, pickups, gaps, trees and landmarks, its weather and biome, and how to fill it (`scatter`, `fill`, `earthworks`). It is written small: a 1 km disc as about 333 m, then laid out {map.wider} times wider.

## Gaps the land makes
`mechanic` · also: natural gap, canyon jump, cliff drop, where you take off and land, bonus, named jump, big jump, jump over a canyon, where do I land · see: src/levels/park.ts, src/levels/pieces.ts#clears

A gap can be just data: where you leave the ground and where you must land. It needs no ramp. Most pay 3,500. Where the land is nearly flat (Biscayne, the Everglades, White Sands) the gap is built from ramps instead.

## Water in a park
`mechanic` · also: sea, lake, ocean, coast, islands, swim, fjord, flat blue, can I drown, ride on water, ride on the sea · see: src/levels/parks.ts

Where the map data carries the sea or a lake floor, the park's `water` level flattens everything under it to a floor at the shore. You ride on it.

## Waterfalls
`mechanic` · also: falling water, spray, Yosemite Falls, how is the water drawn, river, how is the waterfall made, white water · see: src/render/falls.ts

A sheet laid over the real ground: white and streaked where it drops, blue-green where it runs, ragged at the edges, with spray where it lands. One or two draw calls.

## Which models are code and which are Blender
`mechanic` · also: 3d models, how are models made, blender, typescript, edit the board, glb, rebuild models, artist, who draws the 3d stuff, make the models again, do I need blender, what do I need installed, rebuild all the 3d models · see: scripts/fingerboard.ts, blender/kit.py

The board, the car, the landmarks, the rock stacks and the scenery are built in code. Only the ramps' kit is still Blender (`blender/kit.py`). `bun run models` rebuilds them all into `public/models/`, and needs `blender` on your PATH.

## Model detail
`mechanic` · also: polygon budget, triangles, hi mid low, how many polys, level of detail, ?board, ?kit, built, how detailed, lighter model, prettier board, fewer triangles, roughly how many triangles, people normally see, normal one, usual · see: scripts/fingerboard.ts, README.md

Three budgets each: the board has about 24,000 triangles on `hi`, 6,000 on `mid`, 1,500 on `low`. They follow the quality tier: most machines and every phone get `mid` or less, a strong graphics card `hi`. `?board=`, `?kit=`, `?car=`, `?peak=` and `?scenery=` force one; `built` keeps the plain code shapes.

## How a ramp's model fits
`mechanic` · also: stretch, unit box, draped, texture stretching, module, ramp skin, why doesn't the wood stretch, one ramp any size · see: src/render/kit.ts

Each kit model is a unit box. The game fits it to the piece's own height function, so what you see is what you ride, and keeps the edge trim its real size however big the ramp is.

## The kit room
`mechanic` · also: look at a model, kit.html, preview pieces, see one ramp, turntable, inspect, look at one ramp up close, spin round a model, see all the pieces · see: src/kit-room.ts, kit.html

`kit.html` on the dev server shows one of each piece and the board under a circling camera. `?at=2` frames the stairs, `9` to `11` the boulder, log and hip, `12` and `13` the rock face and pool, `14` the picnic table and scenery.

## The showroom
`mechanic` · also: look at the car, reference photos, circle the roadster, ?showroom, see the car up close, spin round the car · see: README.md

`/?showroom` parks the roadster and circles the camera round it, to check the model against photos.

## The roadster's look
`mechanic` · also: car model, 2026 reveal, facets, wing, white paint, canopy, prototype, which version, what car is it, new car, old car · see: scripts/roadster.ts

Built as the October 2026 reveal shows it, not the 2017 prototype: flat facets, hard creases, white over a dark sill, a gold visor canopy, a tail light bar over four rear nozzles, and a wing up on struts.

## Trees and tents
`mechanic` · also: scenery, sixteen kinds, plants, why is everything small, rocks, signs, props, cairn, tiny trees, little props, decorations, flowers, campsite · see: scripts/scenery.ts, src/render/scenery.ts

Sixteen small things strewn over a park, from pines to tents, so the board reads as giant. They thin out near the ramps and thicken into groves past them, and shrink away as you near. A park's biome picks which grow.

## Chiricahua's rock stacks
`piece` · also: rock towers, columns, balanced rock, stacks.ts, Up the Stacks, climb, ride on the rocks, tall rocks · see: scripts/stacks.ts, src/levels/chiricahua.ts

A flat-topped stack to ride over, a tall column and a balanced rock on a thin neck, solid to the top. Up the Stacks climbs them: ramp, ledge, ramp, a jump between two stacks, and a long way down.

## Links straight to a state
`mechanic` · also: scenarios page, test link, skip the menu, jump to a rail, query string, address options, debug, cheat links, jump straight to, shortcuts in the address, web address, all the options · see: src/scenario.ts, scenarios.html

`/scenarios.html` builds a link for any state and lists every park. `?level=` picks the park, `?spawn=` the start, `?quality=` the tier, `?controls=touch` or `desktop` the controls.

## Starting in front of a rail or a wall
`mechanic` · also: ?spawn=rail, balance, vert, test grinds, nearest bar, tallest wall, start right by a rail, practise grinding, practise vert, begin next to · see: src/scenario.ts#SPOTS

`?spawn=rail` starts 14 m before the nearest bar, `balance` before the longest gentle bar, `vert` 12 m from the tallest wall you can ride. Any start's own name works too.

## Pretending to be a slow computer
`mechanic` · also: ?weak, test a slow machine, simulate lag, burn frame time, old laptop, ?fps, frame counter, see it on a bad computer, fake lag, show frame rate · see: src/scenario.ts

`?weak` burns {weak} ms every frame, like a slow graphics chip; start on `high` and watch it step down. `?weak=80` picks the time. `?fps` shows the frame time and tier, and is always on with `?weak`.

## An agent can ride
`mechanic` · also: webmcp, ai plays, tools, skate_look, skate_ride, skate_line, bot, automate, drive by code, my bot, whole run of moves in one go, one at a time, robot, let an ai have a go, script the moves · see: src/agent.ts

In a browser with WebMCP the page gives an agent the board: `skate_look`, `skate_ride` (hold one move), `skate_line` (a whole run as a list), `skate_snapshot` (a picture), `skate_reset`, `skate_swap`, `skate_parks`, `skate_go`, `skate_start` and `skate_perf`. Its moves go through the same step as the keys. They are also the Cmd+K commands.

## The ride is a pure simulation
`mechanic` · also: sim.ts, physics code, how does the code work, 60 steps a second, headless, architecture, where do I start, without opening a browser, test the skating, how many times a second, movement get worked out, no screen, fixed step, same code · see: src/sim.ts

`src/sim.ts` steps the ride 60 times a second with no drawing and no page. So the same code runs in the game, in tests and under the judge. `src/main.ts` holds the scene, camera, keys and screen.

## Energy
`mechanic` · also: speed from height, going up slows you, momentum, half pipe wall to wall, v squared, why do I slow down going up, get my speed back, how does speed work · see: src/sim.ts

The board keeps its energy: every height gained is paid for in speed, and given back coming down. So a half pipe rides wall to wall. Only the wheels and the air slow you.

## Where things live in the code
`mechanic` · also: files, folder, which file, map of the code, structure, where is, which file do I open, where do I find, new to the code · see: README.md, src/main.ts

`src/sim.ts` the ride, `src/tricks.ts` and `src/grinds.ts` the names, `src/levels/` the parks and pieces, `src/render/` everything drawn, `src/flick.ts` the phone's strokes, `src/net/` and `src/edge/` playing online, `src/front/` the title screen.

## Finding your way in a big park quickly
`mechanic` · also: fast lookups, grid, cells, performance, tiles, how does it stay fast, near on demand, massive maps, forever to load, how come it's quick, loading time, why is it not slow · see: src/level.ts#gridOf, src/levels/ground.ts

Heights look only at the pieces filed under their 16 m cell. The ground's fine mesh is built a tile at a time as the camera nears. A park's ground is loaded only when you ride it.

## Running it
`mechanic` · also: dev server, start the game locally, commands, desktop app, install, build, just got the code, what do I type, get it going in my browser, set up, start it, on my machine · see: package.json

In `apps/skate-tech-park`: `bun install`, then `bun run dev` for the browser or `bun run desktop:dev` for the desktop app. `bun run edge:dev` runs rooms and all, locally.

## Putting it online
`mechanic` · also: deploy, cloudflare, publish, who can deploy, server cost, worker, make it live, push to the site, release, who is allowed · see: src/edge/worker.ts, README.md

`bun run deploy`, and only the owner runs it. One Worker serves the page and the rooms. The server only passes positions along, so it costs next to nothing when idle.

## How rooms work
`mechanic` · also: durable object, server, netcode, cheating, relay, who runs the physics, multiplayer code, what does the server do, can somebody cheat, lag, costs · see: src/edge/world.ts, src/net/room.ts

Each rider's own page runs their ride and sends where they are; the room only passes it on. One `World` Durable Object for each park and code. The worst a bad player can do is draw themself somewhere odd.

## How paying works
`mechanic` · also: stripe, checkout, webhook, who sets the price, fake purchase, secure, payments flag, VITE_PAYMENTS, pay a penny, editing the page, cheeky, change the price, hack, steal, stop somebody, too many tries · see: src/edge/pay.ts

The page asks the Worker for a Stripe page; the Worker sets the price from its own list. Only Stripe's signed message records a purchase. One address gets ten checkouts and sixty look-ups a minute. All of it is off unless the build sets `VITE_PAYMENTS=1`, and the owner sets up the keys.

## The trailer
`lore` · also: video, how long, make the film again, shoot, render, promo, advert, advert for the game, make the video again · see: trailer/film.json, trailer/rides.ts

38 seconds shot in the running game: the board over a volcano, a line in each of four parks, six quick tricks, the swap to the car in mid-air, and the name. `bun scripts/trailers.ts skate-tech-park/trailer` at the repo root shoots it again in about two minutes.

## How the trailer is made
`mechanic` · also: shot list, cameras, stills, one frame, music timing, a trick failed in the film, are the tricks in the video real, faked, change a shot, who made the music · see: trailer/shoot.ts, trailer/timeline.ts, trailer/score.ts

`rides.ts` holds the moves, and the real ride does them, so each trick named on screen really happened. `film.json` is the shot list. `score.ts` makes the music, with a clack on each pop. Move a cut in `timeline.ts` and `film.json` together. `--stills` draws the middle of every shot on one sheet.

## The look of the menus
`lore` · also: stickers, eqosys skin, style, chip, paper, cut-out, ui design, colours of the interface, why are the buttons crooked, tilted · see: src/eqosys.ts

Every eqosys panel is a sticker slapped on a deck: a white cut edge, a bright print colour, a slight tilt. `?stickers=a` or `c` shows them at full tilt; the default tilts half as much and keeps a strip of board between them.

## The look of the world
`lore` · also: art style, sky, colours, hazy mountains, painted, palette, grey concrete, wood, why does it look painted, mountains in the distance, far away trees · see: src/render/sky.ts, src/render/pieces.ts

A painted-looking sky with a warm wash round the sun, and layers of tree-toothed ridges fading into haze. Ramps are painted wood and concrete with colour-blocked edges; rails are steel with wax on them.

## The camera
`mechanic` · also: view, follow, field of view, behind the board, zoom out at speed, chase camera, how far behind, why does it zoom out, stay behind me · see: src/render/chase.ts

It sits about 10 m behind, keeps the board one size on screen at any speed by widening the view as you go faster, and never goes under the ground.

## Words on the first screen
`mechanic` · also: change the text, menu words, edit copy, bun run screens, blurbs, fix a typo on the menu, change what it says · see: content/first-screen.json

They are in `content/first-screen.json`, edited with `bun run screens`. The wording there is the owner's.
