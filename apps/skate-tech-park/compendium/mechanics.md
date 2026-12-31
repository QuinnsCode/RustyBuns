# How it plays

For a player, and for anyone who has to know what the board does and why.

## What the game is
`lore` · also: what is this game, about, pitch, in one line, giant fingerboard, no rider, who is on the board, person, skater, what does it look like, skate game, who made it, what kind of game, anybody standing on it, nobody on the board, why is it empty · see: README.md, src/front/menu.ts

You ride a giant skateboard with nobody on it across {parks} real national parks. The land is the skate park: cliffs are ramps, canyons are gaps. Jump, spin, grind and land it to score. It plays in the browser, on a phone, and as a desktop app.

## The board's size
`mechanic` · also: how big, how long is the board, metres, as big as a car, giant, scale, toy, how long, compared to me, real life size · see: src/level.ts#BOARD, src/sim.ts#SCALE

{board.long} m long and {board.wide} m wide, about the size of a car. Trees, tents and signs are drawn small beside it so you feel it. It is a toy {board.scale} times the size its numbers were first cut for, so jumps go higher and hang longer.

## Start playing
`mechanic` · also: begin, where do I play, link, address, account, sign up, log in, free, install, download, how do I start, have a go, by myself, do I need to register, membership, open the page, try it, where is it · see: README.md

Open https://skate-tech-park.notryanquinn.workers.dev and pick Single or Multi, then a park. No account is needed. Signing in with eqosys lets you ride with friends and keep badges.

## Keys for riding
`mechanic` · also: controls, keyboard, wasd, buttons, steer, brake, which key, desktop controls, how do I move, what do I press, turn left, turn right, restart, reset, change a key, rebind · see: src/bindings.ts#ACTIONS

W push, S brake, A and D steer (and spin in the air), Space ollie, {key.nollie} nollie, {key.comply} no-comply, {key.jets} jets, {key.manual} and {key.nose} manuals, {key.fan} the suction fan, {key.swap} swaps board and car, R back to the start. Arrow keys work too. Every key can be moved in the Controls cog.

## Keys for flip tricks
`mechanic` · also: keyboard, which key, flip, list of trick keys, letters, what do I press, which button, cheat sheet, trick buttons · see: src/bindings.ts#ACTIONS, src/tricks.ts

In the air: F kickflip, G heelflip, V shove-it, B frontside shove-it, M 360 shove-it, P frontside 360 shove-it, R varial, O varial heel, U hardflip, H 360 hardflip, I inward heel, T tre flip, Y laser flip, J nightmare flip, K double kickflip, L double heelflip.

## Playing on a phone
`mechanic` · also: mobile, touch, thumb stick, two thumbs, how to swipe, tablet, no keyboard, touch screen, fingers, does it work on my phone, left thumb, right thumb, on-screen buttons · see: src/touch.ts, src/flick.ts

One thumb drives a stick: push and steer. The other flicks on a board drawn on the flick pad. Hold buttons do the jets and a manual. The touch controls appear once a finger touches the page.

## The flick pad
`mechanic` · also: footprints, grip tape, dotted lines, orange lines, what do the lines mean, swipe pad, drawn board, path lights up, what is that board drawn on my screen, shoes, feet drawings, arrows, why did it light up, which finger move does which trick, does it show me anywhere, can't remember the swipes · see: src/griptape.ts, src/gesture.ts

A board drawn nose up. Footprints show where fingers go, and a dotted path for each stroke is named at its tip. Orange paths pop the board into the air. The path you matched lights up.

## Mouse and right stick tricks
`mechanic` · also: drag with the mouse, gamepad, controller, right stick, diagonal, long drag, double trick, without a keyboard, how do I do two flips, slide the mouse, do tricks with a mouse · see: src/gesture.ts, src/flick-profiles.ts

Drag, or push the right stick, as on the flick pad. Straight across is a kickflip or heelflip, down a shove-it, the diagonals are the mixed tricks. A long drag doubles it: two flips, or a whole turn. From the tail a drag down goes frontside.

## Changing how flicks work
`mechanic` · also: flick profile, twenty layouts, remap swipes, make my own layout, left-handed, custom, json, own swipes, own layout, leave bits out, missing parts, fill in, which stroke does which trick, share my layout, left handed, flip the pad round, other side of the screen · see: src/flick.ts, src/flick-profiles.ts#PROFILES

A flick profile lists strokes: where each starts, which way, how far, and what it does. There are twenty. The footprints button under the pad steps through them and the browser remembers your pick. `?flick=` takes a name, or your own profile as JSON; anything you leave out comes from classic.

## The Controls cog
`mechanic` · also: settings, options, sensitivity, invert, brightness, zoom, tilt the camera, look speed, menu top right, saved settings, gear icon, where are the settings, upside down, too sensitive, too dark, change buttons, left handed, move the pad · see: src/controls.ts, src/controls-extras.ts

Top right of the screen. Look and touch speeds, invert, brightness, camera zoom and tilt, the flick pad's side, size and labels, and every key. Saved in the browser.

## Sound
`mechanic` · also: music, audio, volume, noise, silent, why can't I hear anything, mute, quiet, turn the sound on, broken speakers, volume slider · see: README.md

The game makes no sound at all, so the settings have no volume. Only the trailer has music, made by code.

## Pushing
`mechanic` · also: go, speed up, pedal, top speed, how fast, kick, foot, pedalling, how fast without the jets, is it slow, hard work uphill, tired · see: src/sim.ts

Hold W. Pushing is gentle and tops out at about {speed.push} km/h, a speed you can still steer at. A hill or the jets take you faster, and then only the wheels and the air slow you. Up a rise, a push is only as strong as a real rider's legs. You can't push on a steep curved wall, only pump.

## The jets
`mechanic` · also: shift, rockets, go faster, boost in the air, nothing happens in the air, turbo, speed limit, why doesn't boost work when I jump, go faster than pushing, faster than my foot, extra speed, booster, how do I speed up, quickest, fastest · see: src/sim.ts#JETS

Hold {key.jets} on the ground: speed the way you face, up to about {speed.jets} km/h. In the air they do nothing: boost before the jump, not across the map. They ease off near the top speed and let go on a steep wall.

## Pumping a ramp
`mechanic` · also: gain height, go higher, half pipe, keep going without pushing, legs, transition, swing, higher on each side, back and forth, up and down the ramp, keep my speed in a half pipe, bend my knees · see: src/sim.ts

On a curved wall, hold W and the legs straighten once per curve, so each wall gets a little higher. {key.jets} pumps harder. On flat ground or in the air the legs fold again, ready for the next curve.

## The suction fan
`mechanic` · also: E key, stick to walls, hold to the ground, drive up kerbs, fan, glue, sticky wheels, climb a kerb, stay on the wall · see: src/sim.ts#JETS

Hold {key.fan}: it pulls the board onto banks and walls at speed and lets it drive up low kerbs. It holds you to a bit over half the top speed.

## The ollie
`mechanic` · also: jump, how do I jump, space, pop, how high, hang time, get into the air, get off the ground, how high can I jump, late jump, leave the edge, basic jump · see: src/sim.ts

Space. The tail snaps down, the nose kicks up and the board levels in the air. It rises about {pop.high} m and hangs {pop.hang} s, taken from filmed skaters. It still works {pop.coyote} s after the wheels leave the ground.

## The rings at the feet
`mechanic` · also: circles, pulse, orange ring, white ring, what are the coloured rings, where the foot is, what are the glowing rings, circle on the board, orange and white, feet · see: README.md, src/render/feet.ts

There is no rider, so a ring pulses where each foot would work the board: orange for the back foot, white for the front. Like a screen recording that shows clicks.

## Nollie
`mechanic` · also: jump off the nose, front foot, N key, other end, jump from the front, front end, harder ollie · see: src/sim.ts, TRICKS.md

{key.nollie}, or start a flick on the nose. The front foot pops the nose and the back foot levels it. Any trick after it is named for it, like "nollie kickflip", and pays {points.nollie} more: it is the harder way round.

## No-comply
`mechanic` · also: C key, foot on the ground, plant a foot, step off, boneless, stepping off with one foot, one foot down, holding the board in your hand as you go up, foot on the floor · see: src/sim.ts, TRICKS.md

{key.comply} from the ground: the front foot steps off and plants, and the board pops {comply}% as hard as an ollie. {points.comply} points more. Hold a grab through it and it is called a boneless. In the air the key does an ollie's job instead.

## Footplant and fastplant
`mechanic` · also: foot on the coping, plant off a ledge, C key on a ramp, stall and jump, kick off the edge, step on the lip · see: src/sim.ts, TRICKS.md

Press {key.comply} while stalled on a ramp's coping or grinding a ledge: the foot plants there and shoves the board back in. {points.plant} points more. With a grab held it is a fastplant.

## Landing a trick
`mechanic` · also: land, not quite round, half a flip, caught, still turning, clean landing, touch down, nearly finished flip, come down, does it count, close enough · see: src/sim.ts

Tricks score only when you land on your wheels. Sideways or mid-flip and you fall. If less than {fall.caught}% of the flip is left as you touch down, the board is caught flat and it counts.

## Falling off
`mechanic` · also: bail, crash, wipe out, why did I fall, how long, get up, lose my score, combo gone, keep wiping out, every time I come back down, what am I doing wrong, why do I keep falling, what happens when I crash, stand back up · see: src/sim.ts#BAIL_TIME

You fall when you land sideways, mid-flip, from too high onto flat ground, or square into a wall at speed. You keep your momentum, slide and tumble, and stand up after {fall.down} s. The trick chain is lost; points already scored are not.

## How far you can drop
`mechanic` · also: biggest drop, height, cliff, fall damage, too high, jump off, landing on flat, land on a slope, jump off a cliff, survive a fall, how high is too high, big drop · see: src/sim.ts#LAND_MAX

About {fall.lengths} board lengths, {fall.drop} m, onto flat ground. Any more and the legs fold. A bank or a curved wall under the landing takes the fall, so you can drop much further onto a slope.

## Hitting a wall
`mechanic` · also: crash into a box, bump, side of a ramp, stop dead, bounce, thrown, slide along, run into something, smack into a ramp, does it bounce back, go through it, inside a ramp · see: src/sim.ts

The board never goes inside a ramp. Square on at pushing speed it stops at the face. Glancing, it slides on along it. Square on faster than about {speed.slam} km/h, the rider is knocked back off it. Pieces are solid from nose to tail.

## Clipping a low edge at speed
`mechanic` · also: hit a small box, kerb, knee high, trip, hop over, thrown over the top, catch the edge of a box, small step, bump into a kerb fast · see: src/sim.ts

Going faster than a push, an edge no higher than an ollie is hopped, keeping {clip}% of your speed. One up to half a board above that throws the rider on across the top. A taller one knocks them back.

## Coming down beside a ramp
`mechanic` · also: side of a piece, ?feel, three feels, a b c, scrub, land half inside, land on the edge of a ramp, half on half off, half in it · see: src/sim.ts#SIDE_FEELS

The board turns to follow the side and rolls on along it, keeping {feel.keep}% of its speed; {feel.back}% of the speed into the side bounces back. That is feel `c`, picked by the judge. `?feel=a` or `b` tries the others: a clean glance, or more rub.

## Score
`mechanic` · also: points, how do I score, what counts, what gives points, get points, what is worth the most, how are points worked out · see: src/sim.ts, src/tricks.ts

Landed tricks pay: air time, every half turn you spin, flips, grabs, grinds, stalls, wallrides, manuals, and riding away backwards. Clearing a park's named gap adds its bonus. Harder tricks pay more.

## Chaining tricks
`mechanic` · also: combo, multiplier, x2, x8, link, string together, how long do I have, most, one after another, times two, how long between tricks, keep it going, biggest multiplier · see: src/sim.ts, TRICKS.md

Land another trick within {chain.window} s and the chain grows, up to x{chain.most}. A different kind from the last one (air, grind, manual, lip, wall) is a link and pays {chain.link} times as much. The park's combo goal counts everything with under {chain.combo} s between tricks.

## Manual
`mechanic` · also: wheelie, balance on two wheels, back wheels, front wheels, nose manual, Q, Z, keep the combo alive, only my back wheels, only two wheels, roll on the back, front wheels up, tip up, hold still · see: src/sim.ts

Hold {key.manual} for the back wheels or {key.nose} for the front, on the ground. On the pad, hold still for a moment. W and S shift your weight, they don't push. {points.manual} points a second, and it keeps a chain alive between ramps.

## Tipping out of a manual
`mechanic` · also: loop out, fall backwards, lean too far, wheels come down, lose balance in a wheelie, tip over backwards, fell off a wheelie, tip too far · see: src/sim.ts, scripts/judge/README.md

Too far back past the tail and you loop out and fall. Too far forward and the lifted wheels just come down and you roll on.

## Balance
`mechanic` · also: meter, bar under the combo, wobble, lean, keep steady, how do I stay on a rail, tips over, stay up, why do I tip, little bar, keeps falling off the rail, does speed help · see: src/grinds.ts#leanStep

Grinds, stalls and manuals all have a lean to hold with the stick; a small meter under the combo shows it. Speed steadies you, a sloped bar pulls you, and the stick takes a moment to act, so you rock before you settle.

## How a grind gets its name
`mechanic` · also: which grind did I do, land on a rail, angle, front truck, back truck, why was it called, what was that slide called, what did I just do, difference between smith and feeble, grid · see: src/grinds.ts#grindFor, TRICKS.md

By which part of the board is over the bar and at what angle, and whether a manual key held one end high as it caught. One truck and nearly across gives four: smith and feeble (back), crooked and overcrook (front). On a ledge most are called slides.

## Getting onto a rail
`mechanic` · also: catch a bar, miss the rail, how high can a rail be, ollie onto, go over it, why do I miss, jump on a bar, tip of the board touches, catch it from below · see: src/grinds.ts#landing, src/sim.ts

Ollie and come down with any part of the board over the bar, even just the tip of the nose or tail. Flying fast straight across it, you go over instead. Rails near the ground are kept under the ollie's {pop.high} m.

## Spinning onto a rail
`mechanic` · also: 180 before the bar, turn then grind, spin in, turn round before a grind, spin first · see: TRICKS.md, src/sim.ts

A half turn in the air before the bar goes in the name, like "frontside 180 50-50 grind".

## Grabs
`mechanic` · also: hold the board, hand, tail grab, nose grab, indy, stalefish, mute, melon, japan, method, tweak, hold on to the board, catch it with my hand, eight grabs, which hand, touch the board in the air · see: src/sim.ts, TRICKS.md

In the air hold {key.manual} for a tail grab or {key.nose} for a nose grab. Steer as well and the hand takes a side: back hand is an indy or a stalefish, front hand a mute or a melon. Held {tweak} s, a mute becomes a japan and a melon a method. {points.grab} points a second.

## Letting go of a grab
`mechanic` · also: grab then flip, land holding, grab into a manual, still holding when I land, keep holding the key · see: README.md, src/sim.ts

A flick lets go of the grab first. If you still hold the key as the wheels touch, you land in a manual.

## Spins
`mechanic` · also: 180, 360, 540, turn in the air, rotate, spin round, turn round in mid-air, whole turn, spinning, twist · see: src/sim.ts, TRICKS.md

Steer in the air. Every half turn scores. A spin already started by a carve on the ground carries on into the air.

## Frontside and backside
`mechanic` · also: which way, left or right, regular, goofy, stance, foot forward, side of a spin, other foot in front, front foot, choose the foot, does the stance change the ride, spin called, how does the code decide · see: src/tricks.ts#sideOf

They say which way you turned against your stance. For a regular rider a spin to the left is backside; goofy is the mirror. With no rider to see, stance changes only the name. The goofy flick layouts set it.

## Big flip and bigspin
`mechanic` · also: flip while spinning, rider turns too, 180 on top, two names, flip and turn my body, spin with the board · see: src/tricks.ts#WITH_HALF_TURN

Turn yourself half way round during a tre flip and it lands as a big flip. During a 360 shove-it it is a bigspin. Any other flick just gets the degrees in front, like "180 kickflip".

## Fakie, switch and revert
`mechanic` · also: backwards, ride away backwards, wrong foot, steer and brake as you land, pivot on the ground, face the other way, whip the board round, as I touch down, turn round as I land, rolling backwards, wheels touch · see: src/sim.ts, TRICKS.md

Fakie is rolling backwards. Land a half turn rolling backwards and you are riding switch until you land forwards again. Hold steer and brake together as the wheels touch, without a spin, for a revert: the board pivots half round on the ground, {points.revert} points, and the chain goes on.

## Vert airs
`mechanic` · also: fly off the ramp, straight up, big air, quarter pipe, come back down the wall, how high, fly out of a ramp, shoot off the top, how high above the ramp, roll onto the deck · see: src/sim.ts

Leave a vertical lip fast and you go straight up and come back onto the wall, rolling backwards unless you turned. With only a little speed to spare you roll over onto the deck instead. At full speed it is a big air, about {vert} m over the lip, not a launch.

## Stalls on the coping
`mechanic` · also: lip trick, stop at the top, sit on the edge, how do I stall, stay on top, stop on the edge, balance on the lip, pause at the top, get back down · see: src/sim.ts, src/grinds.ts#stallFor

Ride up slowly, so your air only just clears the coping (within {stall.reach} m), and don't push. The board stops there. Hold it with the stick; jump or brake to drop back in backwards. After {stall.most} s it drops in by itself. {points.stall} points a second held.

## Wallrides
`mechanic` · also: ride on a wall, along a cliff, sideways on a wall, straight-up wall, at a slant, skate along a wall, sheer face, stick to a cliff · see: src/sim.ts, TRICKS.md

Meet a sheer face while going along it faster than {wall.least} m/s and the board lies on the wall for up to {wall.most} s. {points.wall} points a second, scored when the wheels come down. Fly in square and fast and it throws you.

## Swapping to the car
`mechanic` · also: tab, rocket roadster, drive, does the car handle differently, faster, vehicle, change skin, turned into a car, how do I get my board back, change to the car, little rocket car, key by accident · see: src/render/skins.ts, src/sim.ts

{key.swap} swaps at any moment and the ride carries on. The car is only a look: the same speed, tricks and landings as the board.

## The car's thrusters
`mechanic` · also: ten rockets, flames, which jets fire when, exhaust, nozzles, smoke, why does it puff, gas, fire out of the back, corners · see: src/sim.ts, src/render/plumes.ts

Ten cold-gas thrusters fire in time with the board, as if they did the tricks. Four at the back on a push, pump or boost; four under the corners on a pop, and unevenly through a flip; two at the nose on a spin; a short burst on a landing. They change nothing in the ride.

## Goals in a park
`mechanic` · also: list in the corner, what should I do, objectives, missions, finish a park, tasks, collect, what am I supposed to do, list on the screen, things to do, win, complete, targets · see: src/levels/goals.ts

Each park has a short list: reach a score, land a combo, clear its named gap, collect the pickups. Some have a line to ride or a wall to climb. A fall breaks the combo and starts a line again.

## Run from the bear
`mechanic` · also: chase, animal behind me, bear mode, moose, bigfoot, escape, how do I lose, caught, head start, timed run, monster, sets off, run away, thing running after me, how near, how close, got me, catch me, does it wait, chasing me, get away, head start before, fall over while I'm being hunted, is that it, game over, end of the run · see: src/chaser.ts, src/front/menu.ts

An animal starts {chase.start} m behind you, watches for {chase.wait} s, then runs straight at you, over the ground, through ramps and trees. Within {chase.caught} m it has you. Fall with it closer than {chase.close} m and the run ends. It is slower than the jets. `?chase=moose`, `bear` or `bigfoot`.

## Free skate
`mechanic` · also: no timer, just ride, practice, relax, sandbox, no pressure, chill, just skate about · see: content/first-screen.json

Any park, no clock. Alone, or with up to {riders} riders in one park.

## Race and S.K.A.T.E.
`mechanic` · also: greyed out, coming soon, letters, first to the finish, copy my trick, why can't I click, grey buttons, not ready, compete, beat my friend · see: src/front/menu.ts, content/first-screen.json

Both are on the Multi menu, greyed out: not built yet. Race: first through the finish, landing a set trick inside a ring on the way. S.K.A.T.E.: set a trick, the next rider lands it or takes a letter.

## Riding with friends
`mechanic` · also: multiplayer, online, how many players, room code, invite, link, four riders, join, together, how many of us, skate in the same place at once, same time, with my mates, how many people, join a game, crew, party, two players · see: src/net/room.ts#MAX_RIDERS, src/edge/world.ts

The users button opens a room for up to {riders} riders on the park you are in; send the link. `?room=ABCD` joins one: a code is 4 to 8 letters or numbers. Everyone rides their own board and sees the others with name tags. There is no room on the dev server or in the desktop app.

## Bumping into friends
`mechanic` · also: collide, pass through, ghost, shield button, pve, pvp, turn off collisions, knock, crash into my friend, knock each other over, stop them hitting me, go through each other · see: src/net/bump.ts, src/net/room.ts

Boards push each other apart and bounce. The shield button switches to a room where they pass through (`&pve=1`). That is a different room from the same code with bumping on.

## Your first ride
`mechanic` · also: tutorial, coach, teach me, beginner, hints, learn, new player, how do I learn, show me how, help for new players, steps · see: src/coach.ts

Five steps, each ticked off when you do it: push, turn, ollie, flip, grind. Do one early and it is skipped. The board keeps a foot down at the start until your first key.

## Badges
`mechanic` · also: achievements, awards, metal on metal, stick it, unlock, trophies, prizes, medals · see: src/main.ts, src/eqosys.ts

Kept by eqosys. The game's own are "Metal on metal" (grind a rail or a ledge) and "Stick it" (land after being airborne), beside the ones every game has.

## Buying finishes
`mechanic` · also: shop, pay, money, real money, locked, coming soon, stripe, does it make me faster, cosmetics, spend money, fancy wheels, go faster if I pay, pay to win, why is it locked, can't click · see: src/shop.ts, src/edge/pay.ts

A few deck, truck and wheel finishes have a price. They are looks only: no part changes the ride. Today they show locked as "coming soon" and can't be bought, because payments are off.

## Losing what you bought
`mechanic` · also: clear my browser, purchases gone, guest, new computer, keep my wheels, cookies, cleared my history, where did my wheels go, new phone, get them back · see: README.md, src/shop.ts

Players are guests, and the id that owns a purchase is kept in the browser. Clear the site's data and the purchases are gone, until accounts exist.

## The title screen
`mechanic` · also: logo, redwood, tree, opening film, intro, skip, first thing you see, menu, single, multi, big tree, sit through, every time I open it, bit at the start, wood, name at the start · see: src/front/logo.ts, src/front/front.ts

A redwood whose trunk runs down into a skateboard, bark and all. The view drifts down it like a nature film, the name is skated in, and the menu opens: Single or Multi. Any key or click skips it, and reduced motion goes straight to the menu.

## The flight behind the menu
`mechanic` · also: home page, camera flying, video behind, which park is that, tour, background, next park, is that a video, moving picture, actual game, recording · see: src/render/tour.ts

A slow camera flies over a park picked at random, about {tour} s at each stop, ending with a wide pan from the highest ground. It is the live game, not a video. Ride starts that park; Next park flies over another. `?tour=half-dome` picks one, `?at=40` starts forty seconds in.

## Choosing a park
`mechanic` · also: list of parks, picker, cards, filter, region, find a park, map picture on the card, picture on each card, little map, how do I change park, switch map, sort · see: src/levels/picker.ts, src/levels/thumb.ts

A card for each, grouped by region with a filter strip. The picture on a card is that park's own ground as a small shaded contour map, and it tilts with the pointer.

## The first park you ride
`mechanic` · also: default level, El Capitan, no level in the link, which park first, which place first, default map · see: src/levels/index.ts#pick

A bare address opens the title screen. Once you ride without naming a park, it is El Capitan Meadow. The training plaza is only by `?level=plaza`.

## Training Plaza
`place` · also: practice, learn, small level, walled, first level, kicker, funbox, impossible gap, street spot at sunset, practice area, somewhere easy, beginner's place, can anyone jump the big gap · see: src/levels/plaza.ts

An 80 m walled plaza to learn on: a kicker, a funbox, a rail, a giant picnic table and a wide gap. It is the one level that isn't a national park. A push can't carry you over the gap, on the board or as the car.

## The edge of a park
`mechanic` · also: end of the map, orange posts, white wall, chevrons, invisible wall, how far can I go, out of bounds, end of the world, what happens at the edge, can I leave, fall off the map · see: src/render/barrier.ts

A paper-white wall with orange chevrons at its foot and an orange post every {fence.posts} m, {fence.tall} m tall. It glows solid as you come within {fence.glow} m, and it stands exactly where the board stops.

## How big a park is
`mechanic` · also: size, kilometres, how far across, huge, real size, long to cross, massive, how wide, how many miles, small maps, forever to load · see: src/levels/park.ts#MAP

About 2 km across, edge to edge, laid out {map.wider} times wider than its file is written. Ramps, rails and cuts fill all of it. A big park loads as fast as a small one, because ground is built a tile at a time as you near it.

## Real heights
`mechanic` · also: mountain button, ?real, true height, steep, squashed, are the mountains real, flat, true size, are the hills the real height, make the mountains taller, full height · see: src/levels/index.ts#wantsReal, src/levels/park.ts

The ground is each park's real ground, pressed lower so cliffs are friendly to ride. The mountain button, or `?real`, gives the true height.

## Sky rails
`mechanic` · also: impossible rail, very long bar, rail on stilts, climbs into the sky, highest rail, rail up in the sky, crazy long rail, longest grind, why is there a rail that high · see: src/levels/pieces.ts#skyRail

A bar on stilts, 100 to 160 m long, fed by a ramp, in every park. It climbs away from the ground and still catches you from below. It isn't meant to be possible: it's a toy, and the landscape is the toy box.

## Going up stairs
`mechanic` · also: steps, ride up steps, climb a staircase, do steps stop me, stair set, handrail beside steps · see: src/sim.ts, src/levels/pieces.ts#stairSet

Stairs are climbed one step at a time, not a wall. Ride down them, jump them, or grind the rail or the ledge (a hubba) beside them.

## Carving
`mechanic` · also: lean, turn on the ground, corner, how sharp can I turn, wind up a spin, steer at speed · see: src/sim.ts

Steer on the ground and the board leans into the turn. The turn carries into the air as spin, so carve into a jump to spin further.

## Jumping high on a wall
`mechanic` · also: ollie on a steep wall, jump on a quarter pipe, bigger air, pop near the top, thrown off the ramp · see: src/sim.ts

An ollie high on a steep wall drives the board on up the face for a bigger air. It doesn't throw you out over the deck.

## A manual with a mouse or a gamepad
`mechanic` · also: triggers, hold the mouse still, no Q key, right trigger, left trigger, controller wheelie · see: src/gesture.ts

Hold the mouse still for 0.3 s, nudged down for the nose. On a gamepad hold the right trigger, or the left for the nose.

## Painting your board
`mechanic` · also: parts picker, wrench button, change the colour, make it mine, wheels, trucks, grip, customise, skin, look of my board · see: src/parts-picker.ts, src/parts.ts

The wrench button opens the parts picker: deck, trucks, wheels and grip, each with its colours. It paints the model you ride.

## Flames and smoke
`mechanic` · also: exhaust, fire from the car, plume, thruster effect, how is the fire drawn · see: src/render/plumes.ts

The car's thrusters burn with a core of flame and leave smoke past its tip, out of each nozzle. One or two draw calls.

## Links that skip the title
`mechanic` · also: old link, share a park, link to a level, does my old address still work, mode, carry · see: src/front/menu.ts

Any link that names a level or a room goes straight in, past the film and the menu. A choice on the menu adds `?mode=`, and `room` or `chase`, and the picker carries them on.

## If the game runs slowly
`mechanic` · also: laggy, slow laptop, frame rate, fps, quality, low mid high, graphics settings, runs badly, stutter, choppy, jerky, sort itself out, freezes, turn the graphics down, make it look better, old laptop, runs slowly, bad graphics · see: src/perf.ts, src/scenario.ts

There are three quality tiers. The first is guessed from your graphics chip. A ride under 24 frames a second for a few seconds steps down a tier by itself. `?quality=low`, `mid` or `high` forces one and is remembered; `?quality=auto` forgets.
