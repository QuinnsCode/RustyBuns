# How it works

Written by hand; the numbers in braces come from the code through `facts.ts`, which also writes an entry for every piece
of gear, cable, speaker family, venue and stop of the dial. Ask it with `bun run compendium load-in "..."`.

## What Sound Guy Simulator is
`mechanic` · also: about, what kind of game, pitch, roadie, Load In, different from other music games, rhythm game, hit the note in time · see: README.md

You are the roadie, in first person. Carry in the speakers and cables, wire them, aim them, open the doors, then pack it all back in the truck. The weights, cable lengths, breakers and sound are real numbers. Nothing is scored on hitting a beat: a wiring mistake is a sound you hear. It was called Load In until 2026-11-17, and its folder still is.

## A night, start to finish
`mechanic` · also: what do I do, goal, how to play, the loop, steps · see: README.md, src/tour.ts

Carry the gear in, run power, then signal, set up and aim the speakers, switch on. Enter opens the doors and settles the pay. L starts the load-out: coil the cables, pack the truck, T shuts it before curfew. Then you are at home base with the next gig booked.

## Keys
`mechanic` · also: controls, keyboard, buttons, mouse, shortcuts · see: src/main.ts, README.md

Click to take the mouse. W A S D walk, F picks up, puts down, plugs in and pulls out, G lets go of a cable, Q and E turn what you hold, C crouches, P switches on what you look at, M speakers up or down, Space bowls a cable roll, Y shows your arms, Enter opens the doors, L strikes, T shuts the truck, Esc lets go of the mouse.

## Phone and gamepad
`mechanic` · also: mobile, touch, tablet, controller, joystick · see: src/touch.ts, README.md

On a phone the left half of the screen walks and the right half looks; buttons bottom right do the rest. On a gamepad the left stick walks, the right looks, A grabs, the bumpers turn and B crouches. The cog changes that.

## What to do next
`mechanic` · also: hint, lost, stuck, arrow, help, first minute · see: src/next.ts

One line on the screen says the next job, with a marker over the piece it is about. It moves on by itself as you work: bring in what is outside, take a stand to its tape, lift the speaker onto it, run a cable, switch it on. Then the venue's own card takes over.

## Carrying gear
`mechanic` · also: lift, too slow, why am I walking slowly, pick up, stack, put down · see: src/sim.ts#MAX_LIFT

One piece at a time. The heavier it is, the slower you walk. One person lifts up to {lift.most} kg; past that it needs wheels, a friend or a hired crew. Set it on the floor or on top of another piece.

## Carrying with a friend
`mechanic` · also: lift together, two people, team lift, share the load · see: src/sim.ts#TEAM_KG, src/crew/room.ts

Anything of {lift.team} kg or more can take two. Your F takes one end, your friend's F the other. It moves at the pace of half its weight, and neither of you can walk off from the other.

## Playing together
`mechanic` · also: multiplayer, same game, group game, alone in a party, party, code, join, online, invite, how many players · see: src/crew/room.ts#MAX_CREW, README.md

Sign in, press Make a party and hand out the code; friends type it in Join. Start puts up to {crew} of you in one room on the host's level. Gear, cables, switches and the decks are shared. You don't need an account to play alone. On your own machine `bun run dev` has no crew room: use `bun run edge:dev`.

## Walking on sand
`mechanic` · also: slow in the desert, harder to walk, hard floor, ground, wheels sink · see: src/sim.ts#SAND

Sand slows every step to {lift.sand}% of your pace on a hard floor. Small wheels dig in, so gear crosses on a cart or dolly with balloon tyres. Only the desert has sand.

## Running a cable
`mechanic` · also: plug in, connect, wire up, roll, bowl, throw, unroll, get a wire out of its box, across the room · see: src/cables/cables.ts, src/cables/roll.ts

F at the cable case lifts a roll. F at a jack plugs its end. Hold Space and let go to bowl the roll: it pays out as it goes, and a heavy one stops sooner. Pick it up where it stopped and plug the other end. The spare stays coiled at the jack. At its full length a cable stops you.

## Which hand holds what
`mechanic` · also: two cables, both hands, drop one end · see: src/cables/cables.ts

You can hold a cable end in each hand; a roll always hangs on the right. F at a jack plugs whichever end fits. G lets go of the one you picked up last.

## Power first, then signal
`mechanic` · also: order, which cable first, what goes where, why no sound, speaker silent · see: src/venues/first-gig.ts

Power reaches every box with a mains socket. Signal goes mic, desk, then the speakers: straight to a powered speaker, or through an amp rack to a passive one. A speaker with no cable plays once switched on; once cabled, it plays only when the chain feeds it.

## Switching on in order
`mechanic` · also: thump, pop, bang, loud thud, turn on the amp last · see: src/venues/first-gig.ts

Desk on first and the amp last; off the other way round. Get it wrong and the wedge thumps.

## A mic with no sound
`mechanic` · also: 48 V, phantom power, dead mic, singer silent, V key · see: src/venues/first-gig.ts#phantom

A condenser mic needs 48 V from the desk: press V there. Dynamic mics don't need it. If it is on, look for a dead cable.

## Why the amp rack goes by the stage
`mechanic` · also: long speaker cable, woolly, weak sound, where to put the rack · see: src/venues/first-gig.ts

Speaker cable carries real current, so a long thin run loses level and the amp's grip on the cone, and the speaker sounds soft. A signal cable loses nothing. So: short speaker run, long signal run.

## Hum from a power cable
`mechanic` · also: buzzing, noise in the speakers, interference, mains, cross cables · see: src/cables/alongside.ts

A mic, guitar or snake line that lies within {hum.near} cm of a mains cord for {hum.stretch} m or more, going the same way, hums. Run them apart, and cross them square. Speaker cable doesn't mind.

## Trips and ramps
`mechanic` · also: someone will fall, hazard, walkway, path, cable across the floor, safety · see: src/cables/cables.ts

A cable across a walkway is a trip hazard until a cable ramp goes over it. Your card names them.

## Tripping a breaker
`mechanic` · also: power keeps cutting out, power went out, blackout, overload, too much on one circuit, reset, amps, get the power back, cuts out, panel · see: src/venues/bigger-bar.ts#resetBreaker

Each circuit has a 15 or 20 A breaker. Too much on one and it trips, and everything on it goes quiet. In the bigger bar walk to the panel on the right wall, press B, then move a plug to another circuit. On Cozy they never trip.

## Too many speakers on one amp
`mechanic` · also: ohms, load, amp shut down, how many speakers per channel · see: packages/gear/src/power.ts

Two 8 ohm speakers on one channel make 4 ohms, and the amp works harder. Four boxes on one channel of the rack hold; five shut it down.

## Aiming the speakers
`mechanic` · also: point, tilt, height, raise the stand, turn a speaker · see: src/venues/dive-bar.ts#aim

Look at a top with your hands free. Q and E turn it, R and V tilt it, Z and X move its stand between {bar.low} and {bar.high} m. Get it over the heads and pointed at the crowd, not at the bar or a wall.

## The heat map
`mechanic` · also: colours on the floor, sound map, coverage, H key · see: src/venues/dive-bar.ts#heat

H paints the floor with how loud it is at each spot. At the desert and the festival B shows the bass on its own.

## The volume a room wants
`mechanic` · also: how loud, target, master fader, score, dB, pass mark · see: src/venues/dive-bar.ts#TARGET

In the dive bar the crowd should hear {bar.target} dB, within {bar.window}, and the bar at least {bar.gap} dB less. [ and ] move the master fader. Bigger rooms want their own level, and the card says it. {bar.pass} points pass there.

## The crowd changes the sound
`mechanic` · also: sounded fine at soundcheck, full room, back went quiet, bodies, dull, sounded great empty, packed, everyone inside, can't hear at the back · see: src/crowd/crowd.ts

Bodies soak up the highs and block the way to the back, a full room rings less, and the crowd makes its own noise. So what passed at soundcheck can be too quiet after the doors. Raise the tops over the heads and add a little fader.

## What the crowd does
`mechanic` · also: do they move to the music, people leaving, walking out, dancing, stepping back, mood, too loud · see: src/crowd/crowd.ts#moodOf

Where the sound is right they dance. Too quiet and they drift forward, far too quiet and they leave. Over about {tooLoud} dB the front steps back. They move every few seconds after the doors open.

## Opening late
`mechanic` · also: not ready in time, doors, clock, timer, what do I lose, ran out of time, penalty · see: src/clock.ts#PAY_PER_MIN

Each minute late costs {late.pay}% of the pay and {late.mood} points of the crowd's mood, which scales your score. Crew gives {late.grace} minutes of grace, Sim none, and Cozy has no clock.

## The dial
`mechanic` · also: difficulty, easy, hard, modes, settings, make it easier · see: src/assists.ts, src/dial-view.ts

Under Play: Cozy, Crew or Sim. It changes weights, the clock, breakers, coiling, ramps and hints, never the layout. You start on Crew, and the browser remembers.

## Line check
`mechanic` · also: test the mics, find the fault, dead cable, crackle, wrong channel · see: src/venues/band-night.ts#faultsFor

L at the desk has each player play alone, so you hear what their channel carries. One to three faults a night: nothing comes up (dead cable: swap it), a crackle (swap it), the kick on the wrong channel (two inputs crossed: repatch), or a hum on the bass (press the DI's lift, K).

## Feedback
`mechanic` · also: howling, squealing, ringing, screech, notch, wedge too loud · see: packages/gear/src/feedback.ts, src/venues/show.ts

The mic hears its own wedge, and past a point one note rings. It is worked out, not scripted. Turn the wedge (Q and E beside it), lower the send, or at the desk find the note with J and K and notch it with N. {show.notches} notches a channel.

## Mixing the band
`mechanic` · also: faders, channels, run the show, solo, crowd meter, balance, singer wants to hear their own voice, more of me, send · see: src/venues/show.ts

At the desk 1 to 5 pick a channel, [ and ] its fader, ; and ' its send to the singer's wedge (how much they hear of themselves), comma and full stop its trim. The crowd meter climbs while each part is within {show.window} dB of what the song wants; push the guitar {show.solo} dB for its solo. Only at `?level=show`: a tour night doesn't put you on the desk yet.

## Tuning the PA
`mechanic` · also: measurement mic, pink noise, subs late, thin low end, alignment, delay · see: src/venues/tune.ts

Before doors at the show, O sets a measuring mic out front, V at the desk opens the screen, B plays pink noise. The subs start 5 ms late from the last gig: step them with [ and ] until they line up with the tops. A lined-up system makes the crowd happier.

## The guitar amp at soundcheck
`mechanic` · also: gain, tone, knobs, guitar sound · see: src/audio/amp.ts, src/venues/show.ts

At the show's guitar amp 1 to 5 pick a knob (gain, bass, mid, treble, master) and [ and ] turn it. The guitar you hear all night is a clean recording run through that amp's real circuit, in a Web Worker so the picture never stutters.

## Fuel
`mechanic` · also: petrol, top up, fill the tank, makes electricity, music died in the night, generator ran out, jerry can, power died, how long will it run · see: src/venues/park.ts#pour, src/venues/desert.ts

The card shows the hours left at the load you have plugged in; more load burns faster. F on the generator with a can in your hands pours it in. The park's day is {park.hours} hours, the desert's night {desert.hours}. Out of fuel, the music stops and the score drops: the desert's own tank dies at about 3 am.

## Neighbours
`mechanic` · also: noise complaint, houses, too loud outside, limit, spill · see: src/venues/park.ts#SPILL_LIMIT, src/venues/festival.ts, src/venues/desert.ts

The park's houses allow {park.limit} dB, the desert's camp {desert.camp}, the festival's houses {fest.house}, the amphitheatre's {amphi.house}. Aim, tilt and turn away from them before you pull the fader down.

## The third speaker in the park
`mechanic` · also: spare speaker, fill, extra top, grass, back rows can't hear · see: src/venues/park.ts, README.md

The two tops at the tent can't reach the back rows through the crowd without the houses hearing more. Set the third past the lakeside path, turned back toward the stage with its back to the road. It takes the generator's spare outlet and the mixer's third output, with a ramp where the cable crosses the path.

## Bins in a line
`mechanic` · also: where to put the subs, bass is patchy, no bass in the middle, spread subs · see: src/venues/desert.ts

Bass bins shoulder to shoulder add up over the whole floor. Split them or stagger them and parts of the floor lose the bass. B shows it.

## Dust
`mechanic` · also: crackle in the desert, sand in the plugs, tape, cover a plug · see: src/venues/desert.ts#dusty

At the desert a plugged joint within {desert.dust} cm of the sand fills with dust by sunrise and crackles. Each costs {desert.dustCost} points, {desert.dustMost} at most. Tape it (G), or stand the gear on a case or the cart.

## The generator is noisy too
`mechanic` · also: where to put the generator, drone, engine noise · see: src/venues/desert.ts#GEN_QUIET

It makes about {desert.gen} dB at 7 m, falling 6 dB each time you double the distance. Keep it under {desert.quiet} dB at the dance floor, or it drones in every quiet part.

## Quiet behind the subs
`mechanic` · also: cardioid, bass off the musicians, keep the lows off the band, bass on stage, boomy, flip polarity, second sub · see: src/venues/arena.ts, src/venues/festival.ts

Put a second sub behind the first, flip its polarity (I) and delay it by the gap (2.3 ms for 0.8 m). The bass cancels behind and adds in front. The arena wants the stage {arena.gap} dB quieter in the lows. K does it at the festival, V at the amphitheatre.

## Delay towers
`mechanic` · also: echo, speakers halfway back, out of time, timing · see: src/venues/arena.ts#LAG, src/venues/amphitheatre.ts

Speakers down the floor for the back rows. Sound takes time to reach them, so delay them to land 0 to {arena.lag} ms after the mains: about 65 ms on the arena's towers. At the arena comma and full stop step it; at the amphitheatre the crew puts them up at row {amphi.row} with G and U and J time them.

## Hanging speakers
`mechanic` · also: fly, rigging, motor, chain, pins, splay, weight limit, stand clear · see: src/venues/small-arena.ts

At the small arena carry a box under a point and press G to pin it. K sets the pins, I checks the weight against the roof's limit, O runs the motor, and only with you {small.clear} m clear. Eight boxes fit a main point; nine don't.

## The arena's crew
`mechanic` · also: hired hands, helpers, send them, workers, too heavy, do they get paid, wages · see: src/venues/arena.ts#crewTick

Four hired hands in hi-vis. 1 to 6 pick a hanging point, then K on a box sends them there with it, two to a box. K on anything else tags it, and K again sends it to where you stand. Nobody is hired or paid on the tour yet.

## Three power legs
`mechanic` · also: company switch, share the load, balance phases, distro · see: src/venues/arena.ts#LEGS, src/venues/festival.ts

The arena's switch has {arena.legs} legs of {arena.amps} A. Everything on one trips it. At the right wall 1 to 7 pick a feed and L moves it. At the festival you put each load on a phase at the compound and pick a feeder thick enough for its length.

## Two stages at once
`mechanic` · also: festival sound bleed, stages too close, turn the stage, licence · see: src/venues/festival.ts

Each audience should hear the other stage {fest.bleed} dB under its own. [ and ] turn a stage, K makes its subs cardioid, U lifts its tops, - and = its fader, G runs its snake at the desk. The licence is {fest.mix} dB at the desk and {fest.fence} dB of bass at the fence.

## Thin mountain air
`mechanic` · also: dull at the back, highs die, altitude, amphitheatre top rows · see: src/venues/amphitheatre.ts#ALTITUDE

The amphitheatre is at {amphi.high} m, and thin dry air eats over 20 dB of the top octave in 100 m. B adds highs to the long-throw boxes, N swaps to {amphi.horns}-degree horns, and < and > toe the hang in off the rock.

## Coiling a cable
`mechanic` · also: over under, wrap, tangle, twist, knot, untangle · see: src/cables/cables.ts#twistsIn

Unplug it, carry an end to the case, press F, then Q (over) and E (under) in turn. Two the same way make a twist, and each twist costs {untangle} seconds the next time that cable comes out. On Cozy they coil themselves.

## Packing the truck
`mechanic` · also: load the van, gear slides, crushed, fit it all in, order · see: src/strike.ts#braced

Front to back, each piece tight against the wall or the piece in front, heavy under light. One with a gap in front slides on the drive, and a heavy one on a lighter one crushes it. Step out and press T. The card says what slid; today that costs you nothing.

## Where the truck waits
`mechanic` · also: parked, lorry, dock, trailer, where is the truck · see: README.md, src/venues/arena.ts, src/venues/small-arena.ts

Outside with its back open. At the two arenas it is backed up to the dock, a trailer at the big one. In the park it is at the gate, and at the desert it stops at the end of the track.

## Curfew
`mechanic` · also: out late, still loading, not gone in time, fine, load-out timer, how long to pack · see: src/clock.ts#curfew

L starts the load-out and its clock. Each minute past curfew the venue takes a fine out of that night's pay. Your own garage has none.

## The tour
`mechanic` · also: career, progress, next gig, unlock, fail a gig, book · see: src/tour.ts#record

{rungs} venues, small to huge. A show that passes books the next; one that doesn't books the same place again. The top one books itself for ever: there is no ending yet.

## Your following
`mechanic` · also: fans, crowd size, grow, why so few people, reputation · see: src/tour.ts#HOUSE

You start with {tour.first} friends. The room brings {tour.house}% of what it holds, and your following fills the rest. A good night adds up to {tour.grow}% of tonight's crowd; a poor one loses {tour.shrink}% of your following. Pay goes by the heads in the room.

## Rent or buy
`mechanic` · also: missing gear, shop, afford, cash, own, home base, don't own the kit, stuck without gear, next job · see: src/tour.ts#ready

A new tour has ${tour.cash}, the garage's gear and a hatchback. Gear you lack is rented for the night at {tour.rent}% of its price, and a bigger truck at {tour.truckRent}%, out of the pay. Buy at home base in the menu. Nothing wears out or sells back.

## Your own tattoo and shoes
`mechanic` · also: customise, look, picture, sneakers, sleeve, arms · see: src/you/ink.ts, src/you/shoes.ts

The Ink scrap on the menu takes one picture of yours for a forearm; it stays in this browser. The high-tops come in {shoes}. Hold Y to look at your arms, and look down for your feet.

## The DJ booth
`mechanic` · also: turntables, decks, play records, DJ, mix two songs · see: src/venues/dj-booth.ts, src/venues/dj-booth-view.ts

`?level=dj-booth`, or `dj-booth-media` for media players. 1 and 2 start and stop the decks, Z and X move the crossfader, 3 and 4 cue in your headphones, comma and full stop the booth monitors. `&wired=1` opens it already wired.

## Mixing two tracks
`mechanic` · also: beat match, trainwreck, floor empties, dead air, pitch · see: src/audio/set-mood.ts

The decks hold {decks.tracks}. Matched tempos lift the floor, clashing ones clear it, and after {decks.dead} seconds of silence it drops fast. The pitch fader moves a track {decks.pitch}% either way.

## Decks that hum or distort
`mechanic` · also: turntable buzz, low drone, ground wire, phono, wrong input · see: src/venues/dj-booth.ts#judgeBooth

A turntable goes into a phono input with its ground wire on the mixer's post, or it hums. A media player goes into a line input; phono distorts it.

## Your own music on the decks
`mechanic` · also: custom song, load a track, FM DAW, sesh · see: src/audio/sesh-track.ts

Type an FM DAW sesh's name or paste its link in the booth's box and press 1 or 2: the deck plays its last bounce. In a crew everyone hears the same.

## The DJ seat
`mechanic` · also: DJ with friends, who plays, take over, live set · see: src/crew/room.ts, src/audio/decks.ts

In a crew room one player at a time has the decks, and everyone hears the same mix from where they stand. Handing over doesn't restart the track, and a late joiner lands in time.

## The stack builder
`mechanic` · also: design a wall of speakers, plan a stage, drag boxes, CAD · see: src/stacker/plan.ts, stack.html

`/stack.html`: drag boxes into a stack seen from the front, then set stacks round a stage from above. It says the height, weight, amp channels and how loud the back of the floor is. "Just do it" builds a sensible one.

## The cable test room
`mechanic` · also: practise cables, feel page, try the roll · see: feel.html, src/feel/main.ts

`/feel.html`: one room, a desk, a rack, a wedge and rolls of cable at their real weight. It is where the feel of cable is tuned before the game takes it.

## Saving
`mechanic` · also: save game, lose progress, continue, account, do I have to sign up · see: src/tour.ts#TourSave

The tour, the dial and your look are kept in this browser; no account. A page opened with `?level=` leaves the tour alone.

## Playing it by script
`mechanic` · also: harness, probe, window.loadIn, automate, test · see: README.md, src/main.ts

`window.loadIn` walks, carries, plugs and strikes, and `state()` says everything about the level. From the repo: `bun run probe load-in "/?level=dive-bar"`.

## Running it on your own machine
`mechanic` · also: install, start it, run locally, what do I type, developer, desktop app · see: README.md, package.json

In `apps/load-in`: `bun install`, then `bun run dev` for the browser or `bun run desktop:dev` for the desktop app. For a crew room use `bun run edge:dev`.

## What runs on a server
`mechanic` · also: hosting bill, cost to run, cloud, swamp the server, endless rooms, abuse, limits · see: src/edge/worker.ts, src/edge/world.ts, notes/game-ideas/3-studio-and-roadie.md, notes/SECURITY_AUDIT.md

Almost nothing: the page is static files, and the sound and circuits run on the player's machine. The plan put nothing new on the bill. Only a party uses the server: one crew room for each level and code. It opens rooms only on the game's own levels and limits how many new ones an address can open, so nobody can make endless ones.

## Where the code is
`mechanic` · also: which file handles lifting, vehicle prices, order of jobs, audience, speaker models, shapes, files, source, developer, which file, add a venue · see: README.md, src/sim.ts

`src/sim.ts` is walking and carrying; `src/cables/` cables; `src/venues/` one file for each venue's rules and one `-view` for its page; `src/tour.ts` the ladder, truck prices and money; `src/crowd/crowd.ts` whether people come closer, step back or leave; `src/crew/`, `src/audio/`. The gear and the sound maths are `packages/gear`; what a speaker looks like is `packages/models`.
