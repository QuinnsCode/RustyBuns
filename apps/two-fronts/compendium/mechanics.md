# Mechanics

What the game does, its numbers and why. A number in braces is taken from the code (`facts.ts`). Sectors, maps, worlds,
cards, modes, orders, units and battlefields write themselves from the game's data there.

## What the game is
`mechanic` · also: about, summary, Two Fronts, Thunderwooka Saga, what kind of game, genre, pitch · see: README.md, src/main.ts

A turn-based war in space and on the ground: tough armoured space marines against a horde of small, furry forest fighters. Fleets fight for the orbit of each world, armies fight for its sectors, and each turn you may fight one battle yourself, on foot or over the planet. You have to win both fronts. Quick play drops you straight into one fight.

## Start playing
`mechanic` · also: need an account, have a go, practise one fight, one fight without a war, title screen, quick play, hold the line, be the horde, first thing to press, skip the campaign, jump into a fight, how do I play, begin · see: README.md, src/main.ts

*Hold the line* is a fight at once: a Thunder Marine guarding the shield generator in the redwoods. *Be the horde* is the same fight as a Wooka chieftain. The rocket button holds an orbit. The round arrow starts a campaign, the long game. No account is needed.

## Who you can play against
`mechanic` · also: three of us, each run our own side, how many players in one war, multiplayer, two players, single player, solo, hotseat, same screen, share a laptop, versus, opponents, with a friend · see: src/war/table.ts, src/net.ts, src/friends.ts

Four ways. The AI. Hotseat: two at one screen, handing it over so neither sees the other's orders. Online: send the other player a link and hand in orders whenever you like; the turn resolves once both are in. With friends: signed in through eqosys, a party link seats each of you. There are two seats, never more.

## Playing online
`mechanic` · also: invite link, async, wait for my friend, party, sign in, account, lobby, seat, another device · see: src/friends.ts, src/net.ts, src/edge/campaign.ts

Online needs no account: you get a link for whoever plays the Wooka, and the page checks back every few seconds. *With friends* needs an eqosys sign-in: they say Ready, you say Start. That seat belongs to the account, so the same party link opens it on another device, and nobody else with the code can take it.

## Where a game is saved
`mechanic` · also: save, load, storage, lose my progress, database, browser, history of turns · see: src/main.ts, src/edge/campaign.ts

A game against the AI or hotseat is saved in the browser. An online one lives on the server in its own Durable Object, with every resolved turn kept: the orders, the hero battle's result and the log.

## The five phases
`mechanic` · also: turn order, steps of a turn, what do I do in a turn, muster, deploy, armada, invasion, battles, order of play · see: src/war/phases.ts, src/ui/call.ts

Muster: spend credits, buy and play cards. Deploy: move troops between your own sectors. Armada: warships into orbits, and bombardments. Invasion: troops on transports onto enemy ground. Battles: pick the one your hero fights and leave the rest to dice. Then both sides' orders resolve together.

## How a turn resolves
`mechanic` · also: sort out the fights, before anybody lands, simultaneous, same time, blind orders, combat order, what happens after I end my turn, collect, which fight is first · see: src/war/rules.ts#resolveTurn

Both sides order at once and blind. Attacks are declared, then each side may retreat. Space battles come first, then landings, then ground battles. A side that took somewhere moves up. Then Collect: income, the storm moves, and every fourth turn points are counted. Every die and card comes off the war's seed, so an online turn replays the same.

## The call sheet
`mechanic` · also: panel, menu, big buttons, pick troops, pick where to, confirm, interface, how do I give orders · see: src/ui/call.ts, src/ui/map.ts

Each phase is a few big picks in a row, like a coach calling a play: which fleet, which orbit, how many. Units are an icon and a number. The last pick shows you against them with the odds as a bar, over one big Confirm. The orange button at the foot moves on, beside who the turn waits on.

## Attack, retreat or hold
`mechanic` · also: run, flee, defend, can I refuse a fight, pull out, save my troops, back out, call off an attack, warned of an attack, declared · see: src/war/rules.ts#checkRetreats

Any move into the enemy's orbit or ground is an attack, and it is declared: you see where and from where, not how many. A defender may pull everything out to a sector it holds on that world or next door, or ships along a hyperlane, giving up the ground to keep the troops. An attacker may call it off and stay home.

## Dice for the battles you don't fight
`mechanic` · also: auto resolve, d8, d6, how is a battle decided, luck, tie, odds, skip the fight, let the game decide · see: src/war/rules.ts#diceBattle

Each side fires up to three dice a round: its leader a d8, the rest d6s. Highest meets highest, the lower loses one, and ties go to the attacker. Rounds go on until one side is gone. Cover adds one to the best die; upgraded guns make every die a d8.

## Cover on the dice
`mechanic` · also: plus one, bonus in a ground battle, edge, advantage, defender bonus, region control · see: src/war/rules.ts#groundEdges

Plus one on a side's best die in a ground battle. Either side has it from the orbit above, or from holding most of a region's worlds. The holder also has it in a jungle, or under the storm. A Dig in card gives it across a region for a turn. It never counts twice.

## Credits and income
`mechanic` · also: earn, buy, how much does a ship cost, how much does an army cost, economy, price, pay, afford · see: src/war/rules.ts#COST, src/war/galaxy.ts#SECTOR_INCOME

A ship costs {cost.ship}, an army {cost.army}. You start with {cost.start}, plus whatever starting fleet you left unplaced. Each sector pays every turn: a crystal field most, then a capital, then a spaceport, the rest one. Hold every capital in a region for its bonus. The income line in the panel opens to show the sum.

## Where things are built
`mechanic` · also: raise troops, make ships, recruit, train, build an army, build a fleet, factory · see: src/war/rules.ts

Armies at a capital. Ships at a spaceport, or at the capital on a world that has none. Nothing is built on a world with an enemy fleet over it: that is a blockade.

## Morale: when you are losing
`mechanic` · also: income halved, falling behind, half pay, why did my income drop, snowball, key sectors · see: src/war/rules.ts#MORALE_SHARE

Hold under {morale}% of the key sectors (capitals and spaceports) and your income halves. It is meant: losing compounds, so a lost war ends instead of dragging on.

## Winning the war
`mechanic` · also: last turn is done, same score, level on points, who wins, victory, win condition, how do I win, how does it end, points, score, tie, draw, end of the game, knock out · see: src/war/objectives.ts#WARS, src/war/rules.ts

On objective points. The first side to the map's target wins; if nobody gets there by the last turn, secret objectives and scored cards are added and the higher total wins. Ties go to more crystal fields, then capitals, then key sectors. Taking every enemy capital wins at once, any turn.

## Objective points
`mechanic` · also: scoring, how do I score, victory points, public goals, secret goal, mission, what is worth points · see: src/war/objectives.ts#POINTS

Counted every Frost, the {year}th turn of a year: {points.field} for each crystal field, {points.objective} for each of the war's {points.public} public objectives you hold, {points.region} for each region. Your one secret objective pays {points.secret}, only at the war's end. Which objectives a war gets comes off its seed, from a list for that map.

## Years and the Frost
`mechanic` · also: seasons, calendar, when are points counted, fourth turn, Thaw, Highsun, Dustfall, winter · see: src/war/objectives.ts#isFrost

Four turns make a year, and the fourth is the Frost, when points are counted. The banner shows year and turn. The redesign also named the other three seasons (Thaw, Highsun, Dustfall); those names were never built.

## Energy
`mechanic` · also: buy cards with, card points, how do I get cards, carry over, capital and spaceport give · see: src/war/rules.ts#ENERGY_CAP

What cards cost. It comes in at Muster: one for each capital, two for each spaceport. It carries over, up to {energy}.

## Command cards
`mechanic` · also: same card this turn, who gets it, spend energy, most cards you can hold, deck, hand, market, how many cards, buy a card, free card, bonus cards, play a card, power up, both buy the same · see: src/war/rules.ts#DECKS

Three decks, Fleet, Ground and Gale, each show their top {market}, the same for both sides. You buy with energy in Muster and hold up to {hand}. If both buy the same card, both get it. Take {places} or more places in a turn and you draw one free. The enemy never sees your hand. A map with no storm has no Gale deck.

## Scored cards
`mechanic` · also: cards worth points, end of war cards, keep in hand, Sky lord, Crystal baron, Eye of the storm · see: src/war/rules.ts#SCORED

Three cards are never played. They sit in your hand, taking one of its places, and pay at the war's end if you hold what they ask for then.

## Fog of war
`mechanic` · also: can't see into a place, see through, spy, blind, can they see me, hidden, question mark, why can't I see how many, enemy numbers, reveal, unknown strength · see: src/war/rules.ts#fogged

You always see who holds every world. You see how many only where you have someone of your own; elsewhere it is a question mark. A Read the weather card, or a Clear skies year, lifts it.

## Open, Held and Contested
`mechanic` · also: can't see into a place, tell that the enemy owns it, who owns it, map colours, crossed swords, shield sign, what do the icons mean, legend, hatch · see: src/war/states.ts

Every orbit and sector is one of three. Open: nobody of the enemy's is there, so moving in is a plain move. Held: theirs, so moving in is an attack. Contested: both sides are there, or a fight is coming this turn. Fog hides counts, never the state.

## The star map
`mechanic` · also: galaxy, hyperlane, lanes, front line, territory, what do I see, region badge, war table, arrows · see: src/ui/map.ts, src/war/galaxy.ts

Stars joined by hyperlanes, grouped in regions. Each side's land runs together in its colour, a lane between two sides burns as the front line, and your orders are arrows with a count. Armies are numbered counters, fleets are chevrons. A region's badge lights for whoever holds every capital in it.

## Planet boards
`mechanic` · also: ring, sectors on one world, how many sectors, next door, neighbours, move around a planet, six sectors, adjacent · see: src/war/galaxy.ts, src/war/rules.ts

Most worlds are one capital. The bigger ones are a ring of up to six sectors, and troops move and attack only to the sector next door. A Sappers card is the one way round that. Kessa and Lumen on the short map are the first ones you meet.

## Landing troops
`mechanic` · also: put soldiers down, set down, come down, invade, beachhead, drop troops, how many can land, attack a planet, where can I land, assault landing, hold, get down · see: src/war/landing.ts, src/war/rules.ts

On a world with a warren or spaceport you come down on one you hold, or next to one; with none, one assault landing goes straight onto a hold, even the enemy's. Under your own orbit any number land, on any sector once you have {land.wide} ships there. Under an empty sky, {land.open}, in one place. Nothing lands under the storm.

## Landing under an enemy fleet
`mechanic` · also: rush, their ships overhead, sealed, blocked, turned back, no orbit, sneak in, why did my troops turn back · see: src/war/landing.ts#LANDING

You can try. Each enemy ship cuts the landing by one from {land.sealed}, so a fleet of {land.sealed} shuts it out, and every {land.siege} turns it keeps the sky it shrinks by one more. The rest turn back. Blockade runner lands you as if nobody held the sky.

## Transports
`mechanic` · also: how do soldiers get to another planet, trip, load, carry troops, how many armies on a ship, cross a lane, move an army to another world, ferry · see: src/war/rules.ts#CARRY

An army crosses between worlds on ships, {carry} to a ship, and the ships fly with it. An order sent with too few ships says so. If they lose the space battle, the troops turn back home.

## Bombardment
`mechanic` · also: shoot at the planet from above, can I win without landing, own troops, attack from orbit, kill the garrison, shell the ground, bomb a planet, win from the sky · see: src/war/rules.ts#BOMBARD_KILLS

Hold an orbit alone and you can train ships on a garrison: each kills {bombard} army before the landings, half as many through a shield generator, and those ships don't sail. A fleet of {blockade} or more also bombards every turn by itself. It never takes ground: you still have to land.

## Blockade
`mechanic` · also: sit over a planet, starve, why can't I build here, enemy fleet over my world, can't build, siege, cut off · see: src/war/rules.ts

An enemy fleet over a world stops all building there and cuts supply through it. A shore cannon on the ground wears that fleet down, {cannon} ship a turn.

## What holding the orbit gives you
`mechanic` · also: why fight for the sky, does space matter, win the orbit, air support, help the ground, orbital strike, what do I get · see: src/war/rules.ts#buildSpec, docs/INTERPLAY.md

Your troops land freely, dice below get cover, and the enemy is blockaded. In a hero battle below you get three orbital strikes (one if they hold the shield), gunships, and drop pods. Tests put it at about 70% to win an even ground fight, against 50% with no sky. In the AI's short wars, the side that lost the first fight over the Narrows lost the war 60% of the time.

## What the ground gives the sky
`mechanic` · also: help my fleet from below, cannon, muster force, ground to orbit, batteries, two fronts link · see: src/war/rules.ts, src/battle/space-picks.ts

A shore cannon knocks ships out of the orbit. A shield generator softens bombardment. A spaceport builds the ships. And your muster force, the armies and guns on that world, feeds the space battle over it: boarding parties go up from it, and batteries add to a screen or a bombardment.

## Drop pods
`mechanic` · also: reinforcements during a battle, trickle, extra troops from space, wave off, more tickets, pods stopped coming · see: src/battle/contract.ts#orbitPods, src/battle/sim.ts#POD_EVERY, docs/INTERPLAY.md

If your fleet holds the orbit, pods land every {pods.every} seconds after the first {pods.after}: {pods.minute} tickets a minute a ship, up to {pods.ship} a ship and {pods.most} in all, at your post nearest the front. Hold no post and they wave off until you retake one.

## Why drop pods trickle
`mechanic` · also: what was wrong with the old way, all the help came down in one go, in one lump, reason, balance test, interplay, one drop, cap, overrun, simulated wars · see: docs/INTERPLAY.md, scripts/interplay.ts

The old way was one drop at the start, and it was not felt: a tenth of a side's tickets. A trickle with a cap is worth about 20 points of win chance. The cap decides how much, not the speed. It stops when you hold no post, so a fast rush that takes them all still wins 96 times in 100.

## Supply
`mechanic` · also: stuck behind enemy ships, stranded, what happens to them each turn, cut off, armies dying, starving, lose one a turn, behind enemy lines, why is my army shrinking · see: src/war/rules.ts#supplied

It runs out from your capitals along the hyperlanes, through any world whose orbit the enemy doesn't hold. Armies it can't reach lose one a turn, down to a last one holding on.

## Stuck on a small part of a planet
`mechanic` · also: can't attack from the surface, one third, foothold lost, win a planet back, few sectors left, push out · see: src/war/rules.ts

Without the orbit, a side holding a third of a planet or less can't push out from the ground. It has to land again from space. This is the rule that makes a lost world really lost. (The first plan said a fifth.)

## The Gale on the map
`mechanic` · also: sandstorm, kills my army, one in three, losing troops to weather, which worlds, how does the storm move, hatched band · see: src/war/gale.ts

A sandstorm sits on one sector of every world with {gale.least} or more and moves one to three on, clockwise, each Collect. Armies under it in the open lose one in three; a warren or shield shelters them. Nothing lands or is bombarded there, and its cannon is silent. A neighbour may still attack in, and the holder has cover. The dotted arc shows the three sectors it could reach next.

## Fighting in the Gale
`mechanic` · also: hero battle in a storm, short sight, can't see far, no strikes, no gunships, sand · see: src/war/rules.ts#buildSpec, src/battle/sim.ts#STORM_SIGHT

A hero battle on the storm's sector has no strikes and no gunships, and everyone sees only {gale.sight} m.

## Choosing a starting fleet
`mechanic` · also: before turn one, setup, place my forces, Armada, Battle line, Vanguard, Horde, custom, opening move, spread · see: src/war/fleet.ts

Before turn 1 you spend a pool worth the same for each preset: Armada is mostly ships, Horde mostly troops, Battle line the map's own mix, Vanguard the same mix all at the front. Or build your own. Then place it on your worlds. Both sides do it blind. What you don't place goes into the treasury.

## The hero battle
`mechanic` · also: more than one of the fights myself each turn, can I play every fight, how many fights can I play myself, leave it to the computer, one battle a turn, fight it myself, which battle should I choose, my hero, pick a fight, both pick · see: src/war/table.ts, src/war/rules.ts

Each turn you may play one battle: a ground fight for a sector or the fight for an orbit. It needs a hero who isn't hurt. If both sides pick one, the Thunder Marines' pick goes first. You can also leave it to the AI from the briefing or partway through.

## Space or ground for your hero
`mechanic` · also: fight on foot or in the ships, smarter, when is it better, which should my hero fight, better choice, orbit or sector, strategy advice, when to fly · see: docs/REDESIGN.md

Space when landings wait on that sky, yours or theirs, or when their fleet would bombard a thin garrison. Ground when a crystal field or an objective would hang on dice, when the orbit is safe already, or when the storm is on the sector: no strikes either way, so your gun matters more.

## If your hero loses
`mechanic` · also: how long until I can play again, miss turns, come back, wounded, hero dies, how long is my hero out, lose all lives, hurt, killed, sidelined, penalty · see: src/war/rules.ts#LOST_TURNS

You have {hero.lives} lives in a fight. Lose them all on the ground and your hero is out three turns. Lose an orbit and the hero goes down with the flagship: out {hero.lost} turns, with the blockade and bombardment that follow.

## Hero levels
`mechanic` · also: experience, xp, level up, stronger, progression, carry over, upgrade my hero · see: src/war/rules.ts, src/battle/space.ts

A win gives two experience, a loss one, and every three is a level. It carries from battle to battle and makes the hero tougher. Each side has its own hero.

## Break out of a blockade
`mechanic` · also: one ship, trapped, no fleet, armies under an enemy sky, long odds, escape · see: src/war/rules.ts#BREAKOUT_SHIPS

A side with armies on a world and no ships over it can send its hero up alone: one ship against the whole blockade. It is meant to be very hard, and it is the same for either side.

## What comes back from a battle
`mechanic` · also: worth fighting hard, a battle I'm going to lose anyway, too few left after a short fight, survivors, losses, do my troops come back, result, after I win, army left · see: src/war/rules.ts#applyBattleResult

The winner keeps armies in proportion to the tickets left, pods that landed counted in. The loser's army there is gone, but every ticket it drained first leaves the winner weaker, so a lost battle is worth fighting hard. In space it is ships, by the hull left. You also get a recap: the odds you had, how it went, what changed.

## Tickets
`mechanic` · also: how many respawns, what decides how many lives each side has, starts with, how do I win a ground battle, number at the top, bleed, run out, lives of my army, score in a fight · see: src/battle/sim.ts, src/war/rules.ts#TICKETS_PER_ARMY

A side's fighters still to come: {battle.tickets} for each army. Every trooper lost costs some, and whoever holds fewer posts bleeds the difference every {battle.bleed} seconds. At zero you lose.

## Posts and the keep
`mechanic` · also: take a bunker, flip, claim, own more of them, capture, take a post, glowing bunker, strongpoints, last post, stand near, objective in battle · see: src/battle/sim.ts#POST_RADIUS

Bunkers strung from one spawn to the other, glowing in their holder's colour. Stand close with nobody of theirs there and it turns. The defender starts with the last one, the keep, ringed by turrets. The side with more posts drains the other.

## How long a battle lasts
`mechanic` · also: how long does a fight go on, usual length, AI on both sides, minutes, time limit, clock, session length, quick game, how long does it take · see: src/battle/sim.ts#timeLimit, docs/INTERPLAY.md

A ground fight stops at {battle.minutes} minutes at the latest; hold-out runs {mode.holdout}. AI against AI takes one and a half to five, about three as a rule. The first plan wanted 15 to 25; that is not what was built. A space battle by orders takes a few seconds a round, a flown one at most {fly.minutes} minutes.

## The hero's gun
`mechanic` · also: blaster, overheat, heat, locks up, cool down, stop firing, arc under the crosshair, shoot · see: src/battle/sim.ts#HEAT_PER_SHOT

The blaster heats as it fires, about {hero.heat} shots in a row, and cools when it is quiet. Full, it locks for {hero.overheat} seconds. The arc under the crosshair goes yellow, amber, red. With a heavy weapon in hand the arc counts its shots instead.

## Taking cover
`mechanic` · also: hide, duck, crouch, behind a tree, wall, trench, take less damage, peek, slide · see: src/battle/sim.ts#DUCKED_HIT

Standing close behind a trunk, rock or wall that is between you and the shot halves hits from range. The hero can duck with {key.cover}: only {duck}% as many shots land, and firing pops you up. Sprint into cover from {slide} m and you slide in. Nothing helps against a club at arm's length.

## Grenades
`mechanic` · also: throw, how many grenades, refill, crate, G key, frag · see: src/battle/sim.ts#NADE_MAX

You start with {nades.start} and hold {nades.most} at most. Crates on the field give more and come back after {nades.back} seconds. The key is {key.grenade}.

## Orbital strikes
`mechanic` · also: blast from space, laser from the sky, how many, air strike, Q, call in, bombard in battle, how do I get strikes, three strikes · see: src/war/rules.ts#buildSpec, src/battle/sim.ts#STRIKE_RADIUS

Press {key.strike} where you aim. You have three if your side holds the orbit, one if the enemy holds the world's shield generator, none without the sky or in the storm. Holding a dig-in can earn one more.

## Squad orders
`mechanic` · also: boss my own troops around in the middle of a fight, give orders, tell them, command my troops, tell them where to go, follow me, focus fire, forward, hold, fall back, keys 1 to 4, how long do orders last · see: src/battle/sim.ts#ORDER_FOR

Keys 1 to 4 order everyone of yours within {squad.near} m: forward to where you point, hold, fall back, or focus fire on what is round your aim. An order lasts {squad.last} seconds, then they fight their own way.

## Heavy weapons
`mechanic` · also: pick up a weapon, beacon, big gun, crate, special weapon, out of ammo, power weapon · see: src/battle/sim.ts#HEAVY

Three lie out in the open under a beacon: a rail lance, a plasma mortar, a repeater. Walk over one to take it. It never overheats, but runs out, and you drop it when you go down. The crate fills again after {cache} seconds.

## Vehicles
`mechanic` · also: drive, get in, tanks, how do I get a tank, why have I no gunship, Wooka vehicles, E key · see: src/war/rules.ts#vehiclePool

One for every two armies, up to three, and which ones comes from the map: tanks and speeders always, gunships if you hold the orbit, walkers if you hold the world's capital. {key.use} gets you in and out. The Wooka have none: their share comes as more Wooka.

## Champions
`mechanic` · also: boss, big fighter, comes in late, become Warbur, become Gumpert, how do I turn into the champion · see: src/battle/sim.ts#CHAMP_AT

Kill enough (about {battle.champion} tickets' worth) and your side's champion takes the field: Warbur for the Wooka, Gumpert for the Thunder Marines. If the hero is on that side they become the champion. Otherwise one walks in.

## Surges, dig-ins and fall-backs
`mechanic` · also: waves, siren, countdown, rhythm of a fight, shovel, evacuate, overrun, all Wooka at once, left behind, pace · see: src/battle/sim.ts

Wooka pour out of the trees at {surge.first} seconds and every {surge.every} after. In between the radio calls a dig-in: hold a post {surge.dig} seconds with two of yours for {surge.drop} tickets, or on the next one a strike. When a post is overrun it calls a fall-back: get out within {surge.window} seconds and it costs {surge.out} tickets, stay and it costs {surge.lost}.

## How the horde fights
`mechanic` · also: packs, flank, surrounded, tear apart, three on one, pull the marine down, enemy behaviour, tactics · see: src/battle/sim.ts

In packs: one up the middle, two swinging round the sides, and when one Wooka is on someone, its pack comes to help. Three on one Thunder Marine tear them apart. Trenches and sharpened stakes cross their half of the field.

## Beating the Wooka
`mechanic` · also: tips, advice, how do I survive, stay alive, strategy in battle, too many of them · see: src/battle/sim.ts

Don't be alone: stay near your squad, who feel less of each hit close to you. Keep range, because cover does nothing against clubs. Shoot Boomies while they are among their own. Save rockets, strikes and heavy weapons for a Mossback. Answer the dig-ins: they pay in troops and strikes.

## Big battles
`mechanic` · also: larger map, six armies, bigger field, huge fight, big map · see: src/battle/contract.ts#BIG_BATTLE

With {battle.big} or more armies between the two sides, five of the six kinds of ground use another field, with three or four posts. The station's, the desert's and the jungle's are about half as wide again. The forest's and the city's are no bigger than the usual {battle.across} m, though they are called big maps too. The beach has none.

## The vote after a battle
`mechanic` · also: choose the next mode, rematch, vote, how do I change mode, pointer, split vote · see: src/ui/vote.ts, src/war/table.ts#castVote

After a ground battle each side votes once for how the next one is fought, and you see the other's pointer move. The AI votes too. A split goes one way by the match's id, the same on both screens. In quick play the pick is the rematch.

## Space battles by picking orders
`mechanic` · also: how does a space battle work, four rounds, fight in orbit, rock paper scissors, fleet battle, choose an order, ship fight · see: src/battle/space-picks.ts

The usual way. {picks.rounds} rounds: both sides pick one of five orders, hidden until both are in, and never the same twice running. Each order beats some and loses to others. Every hit grows with the fleet's hull, {picks.hull} a ship. More hull at the end holds the orbit; the defender wins a tie.

## Flying the space battle
`mechanic` · also: fly it, fighter, dogfight, pilot, capital ships, torpedo, bombers, shields come back, cockpit, spaceship controls · see: src/battle/space.ts, src/battle/space-view.ts

*Fly it* on the briefing puts you in a fighter, seen from above at an angle. Each ship on the map is a capital ship of {fly.hull} hull with {fly.wing} fighters to launch, a third of them bombers. Break off and your shields come back. Lose every cruiser and you lose the orbit; at {fly.minutes} minutes the side with more hull keeps it. You have {hero.lives} lives.

## Controls on a keyboard
`mechanic` · also: keys, buttons, WASD, mouse, shoot, move, sprint, mute, rebind, what does Q do · see: src/settings.ts#DEFAULTS

Click the field, then W A S D to move, mouse to look, click to fire. {key.strike} strike, {key.use} vehicle or champion's special, {key.cover} cover, {key.grenade} grenade, {key.mute} mute, 1 to 4 squad orders, F focus fire, Esc lets the mouse go. {key.rewind} goes back 3 seconds, in practice only. Run straight ahead without firing to sprint.

## Controls when flying
`mechanic` · also: fly, boost, brake, steer a fighter, zoom, arrows at the edge, gold bracket · see: src/battle/space-view.ts

The fighter turns towards the mouse. Hold the button to fire, W boosts, S brakes, the wheel zooms. Arrows at the edge point to enemy cruisers, and a gold bracket marks what you would hit. Too far out and it turns itself back.

## Settings
`mechanic` · also: options, gear, invert, sensitivity, field of view, left handed, change keys, rebind, accessibility, rumble · see: src/settings.ts, src/ui/controls-panel.ts

The gear on every screen: invert, mouse and touch speed, field of view ({fov} as it comes), click-to-toggle fire, a left-handed touch layout and your own keys. It works mid-battle, is saved in the browser, and Reset undoes it.

## On a gamepad
`mechanic` · also: controller, joypad, sofa, console, sticks, triggers, rumble, handheld, TV · see: src/pad.ts, src/ui/pad-nav.ts

The whole game works. On the map a yellow ring moves: A picks, B backs, Y goes on, LB and RB step the phases, Start pauses. In a battle RT fires, A vehicle, B cover, X grenade, Y strike, d-pad orders the squad. In orbit RT fires, RB boosts, LB brakes. Rumble can be turned down.

## On a phone
`mechanic` · also: mobile, touch, tablet, small screen, finger, portrait, stick · see: README.md, src/main.ts

Everything works in one column, 390 px wide being the size it is drawn for first. Battles get a stick, drag to look or steer, and buttons. `?touch=1` shows them on a desktop.

## On a slow computer
`mechanic` · also: lag, low quality, frame rate, performance, choppy, foliage, runs badly, graphics · see: README.md, src/battle/view.ts

Add `?quality=low` for fewer pixels and no shadows, or `?foliage=low` to thin the plants. The level is guessed from the graphics chip and steps down by itself when frames stay slow. Plants never block a shot or a step.

## The human handicap
`mechanic` · also: difficulty, easy, hard, is the AI cheating, more enemies, unfair, balance, 45 percent, assist · see: src/battle/handicap.ts#HUMAN_HANDICAP, test/balance.test.ts

When you hold a sector, the AI attacking it fields {handicap}% more, because a person is worth that much. When you attack you get no such foe: the dug-in defender is hard enough, and at even forces a scripted attacker wins about a third. AI against AI gets nothing. A quiet assist also makes the losing side a little tougher.

## Who wins at even forces
`mechanic` · also: balanced, defender advantage, attacker win rate, fair, percent, statistics · see: test/balance.test.ts, docs/INTERPLAY.md, scripts/climb.ts

The documents disagree. The README says the balance test holds AI against AI near even, the defender winning about 60%. INTERPLAY's 60 real battles had the attacker winning 58% at three armies each. They were taken at different times; `scripts/climb.ts` gives today's answer.

## How the AI plays
`mechanic` · also: computer opponent, what does the enemy buy, AI cards, enemy strategy, does it cheat · see: src/war/ai.ts

It plays the turn when you hand yours in. It buys Ground cards first, Fleet cards once it holds two orbits over your ground, and Gale cards when the storm is a move from its crystal field. It leaves traps under a lone army. It lands behind a fleet that just won.

## Jump to any state
`mechanic` · also: debug, test link, url, address bar, parameters, skip to a battle, query, war link, world link, try a map · see: src/jump.ts, README.md

In the address: `?battle=1&world=desert&side=wooka` starts a ground fight, with `mode`, `map`, `gale`, `near`, `end` and `seed` if you want. `?orbit=1&ships=3v2` flies one. `?war=short` starts a war (`intro`, `short`, `full`, `horde`). From code it is `window.twoFronts.jump(...)`.

## The first-time tutorial
`mechanic` · also: teach, coach, new player, help, onboarding, learn, tips, how to play · see: src/main.ts, content/first-screen.json

A first visit walks you through picking a side, a fleet, placing a unit and pressing ready. *First contact* is the map to learn on: three places, where you win the empty sky between before you land.

## Sound
`mechanic` · also: noises, recordings, where did the noises come from, music, audio, noise, what do the Wooka sound like, mute, roar, volume · see: README.md

All made in the page, no files. Blasters pew, cannons boom, strikes rumble. Wooka sound like gorillas crossed with howler monkeys, deeper the bigger they are. Everything is quieter with distance and comes from its own side. {key.mute} mutes, and it is remembered.

## Running the game
`mechanic` · also: dev server, install, start it locally, develop, desktop app, build, commands, cost to host · see: package.json, README.md

In `apps/two-fronts`: `bun install`, then `bun run dev` for the browser, `bun run desktop:dev` for a window, `bun run edge:dev` for online play on your own machine. Only online games need a server: everything else runs in the page. Putting it live is the owner's call.

## Where the code is
`mechanic` · also: files, folders, source, which file, architecture, how is it built, modules, change a rule · see: src/war/rules.ts, src/battle/sim.ts, src/battle/contract.ts

`src/war` is the strategy: `rules.ts`, `galaxy.ts` (maps), `gale.ts`, `landing.ts`, `objectives.ts`, `ai.ts`, `table.ts` (seats and turns). `src/battle` is the fights: `sim.ts` ground, `space.ts` flown, `space-picks.ts` picked, `view.ts` draws. `src/ui` is the panels, `src/edge` the server. `contract.ts` is the only file both layers share.

## How the two halves talk
`mechanic` · also: BattleSpec, BattleResult, contract, link between map and battle, json, separate, how does the map start a battle · see: src/battle/contract.ts

The map hands a battle a small JSON note: armies, vehicles, strikes, pods, turrets, sector, seed. The battle hands one back: who won and what is left. Neither knows more of the other, so each is built and tested alone.

## Why a battle can be replayed
`mechanic` · also: stop someone sending a made-up win, honest, verify a result, replay, deterministic, cheating, fake result, trust, server check, input log, same in every browser, seed · see: src/battle/replay.ts, src/war/table.ts, src/battle/fmath.ts

Both sims take fixed steps off a seed, with their own trigonometry so every browser rounds alike. A played battle carries its inputs, and the server plays them again and keeps that result, never the one it is sent. A battle left to the AI is run again too.

## What the server keeps hidden
`mechanic` · also: online cheating, seat link, can my opponent see my orders, security, private link, hash · see: src/edge/campaign.ts

Each seat has a private code in the part of its link browsers don't send; the server stores only a hash of it. A seat gets the map through its own fog, and never the other side's orders before the turn resolves.

## Balance tools
`mechanic` · also: scripts, simulate, test the balance, thousands of battles, report, heatmap, climb · see: scripts/sim.ts, scripts/balance.ts, scripts/climb.ts, scripts/interplay.ts

`scripts/balance.ts` plays every sector both ways, `sim.ts` thousands at a time with a report you can scrub, `climb.ts` scores the balance, and `interplay.ts` weighs what the sky is worth below.

## Cutscenes
`mechanic` · also: intro, skip, watch again, scene before a battle, title card, how to add a scene, story scenes, turn off · see: src/battle/cutscenes.ts, src/battle/cutscene.ts

A battle opens with one, each once a browser: the drop, the briefing, the Wooka's evening, their war council. After that every Thunder Marine battle opens on the ride down with a new story. Space, Enter, Esc or a click skips. `?cutscenes=always` or `off`. Each is a list of cues, so a new one is only data.

## Changing the words
`mechanic` · also: change what the characters say, easy way to edit, dialogue text, edit text, script, dialogue, write a new line, cms, content files, add a story, radio lines · see: content/dialogStories.json, content/radio.json, docs/LORE.md

Radio, chatter, cutscenes, ride-down stories and places are in `content/*.json`. `bun run cms` opens them as text boxes; reload the game to see them. Read the running gag's three rules first.
