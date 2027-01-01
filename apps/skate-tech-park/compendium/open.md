# Questions for the owner

What nothing here answers. An answer becomes a ruling, with its date. The first eight are on the owner's decision desk as
mock-up pictures: ideas to choose between, not things in the game.

## What should fill a park?
`open` · also: parks look empty, bare grass, more ramps, more trees, cabins and campfires · see: LEVEL_DESIGN.md

People who watched the trailer said the parks look empty. On the desk: the wild to ride on, ramps everywhere, or people's things that show your size.

## What should ten minutes be?
`open` · also: what do I do in a park, one long ride down, short list, wander, session, main mode · see: src/levels/goals.ts

Today there is a short list and an open map. On the desk: one long ride down a mountain, a short list, or just wandering.

## What keeps you moving down the mountain?
`open` · also: danger behind you, rockslide, bear, clock, pressure · see: src/chaser.ts

If the long ride is picked: a bear, a rockslide, or only the clock. The bear chase is built.

## What light should we ride in?
`open` · also: too dark, sunset, noon, night, lamps, brighter ground · see: src/render/weather.ts#MOODS

Most parks have low light and the ground can go nearly black. On the desk: bright noon, a lighter golden evening, or night under lamps.

## What should the ramps be made of?
`open` · also: look of the ramps, wood, painted, earth, stripes, colour · see: blender/kit.py

If ramps everywhere is picked: plain wood, the land itself, or bright paint.

## Who is at the camp?
`open` · also: crowd, people, spectators, animals, nobody, tiny people · see: src/render/critters.ts

If people's things is picked: a tiny crowd, nobody, or the animals. No people are in the game today.

## What is hidden in a park?
`open` · also: secrets, hidden place, cave, waterfall, empty pool, treetops, easter egg · see: LEVEL_DESIGN.md

If wandering is picked: a cave behind a waterfall, an old swimming pool, or paths in the treetops. Nothing is hidden today.

## What do you win?
`open` · also: reward, prize, unlock, sticker, new board, stamp, keep my points, saved score · see: src/levels/goals.ts, src/shop.ts

Today points, gone when you leave. On the desk: a sticker on your board, a board for each park, or a stamp book.

## Why is the board giant and alone?
`open` · also: story, backstory, plot, who rides it, where did it come from, lore, explain the giant board · see: content/first-screen.json

Nothing says. The only story written is on the title screen: the bear is tired of skaters and wants you off the board. Is there more?

## Will there ever be a rider?
`open` · also: person on the board, character, skater, handplant needs one, anybody standing on it, nobody on it · see: TRICKS.md

The ruling is no rider. Handplants wait for one. Do they stay out for good?

## Should the game have sound?
`open` · also: wheels rolling, music while playing, clack, audio, silent · see: README.md

It has none. The trailer has music and a clack on each landing.

## When do payments go on?
`open` · also: sell finishes, shop open, stripe keys, prices, coming soon · see: src/edge/pay.ts

The shop is built and switched off. It needs the owner's Stripe keys and a yes.

## Which comes first, Race or S.K.A.T.E.?
`open` · also: build next, multiplayer modes, greyed out · see: src/front/menu.ts

Both are on the menu, greyed out. Nobody has said which to build, or if either is still wanted.

## Is the feel good enough now?
`open` · also: owner's score, ride it again, target reached, 5 out of 10, next target · see: src/sim.ts

Judges put it past the target of 5. The owner's own score since then isn't written down, and there is no next target.

## Should the gap in the plaza be possible?
`open` · also: impossible gap, too far, training plaza jump, car clears it · see: src/levels/plaza.ts

It was drawn too far for the board, for the car to clear. Now the car rides exactly like the board, so what is the gap for?
