# Starter Game: for the agent changing it

A small game that already runs: stars fall, a basket catches them, three misses end the round. The person you work for
may never have made a game. Talk in plain words, make one change at a time, and say what to look for on screen.
Asked for a whole new game, get the smallest version that plays on screen first, then add to it.

## Where things are

| You want to change | File |
| --- | --- |
| the rules, speeds, lives, what falls | `src/game.ts`: plain data and one `step(world, dt, aim)`. No page or drawing in it. Start here |
| how it looks, and the mouse, touch and keys | `src/main.ts`: `draw()` is the picture |
| the place behind it: the hour, the houses and trees | `content/world.json` says what stands where; `src/scene.ts` draws it. The person moves these themselves in their World panel, so read the file again before you save it |
| the words on the menu | `content/first-screen.json`. `data-copy="play"` in `index.html` shows its `play`, so a new word is a new line there and an element that names it |
| words during a round | `src/main.ts`, with the drawing |
| the page around it | `src/style.css`, `index.html` |
| sign-in, saves, parties | `src/eqosys.ts`: use it, leave it as it is |
| the test of a round | `test/game.test.ts`. It is about stars and a basket, so new rules need it rewritten |

## See what you did

`window.starterGame` is how you look at the running game without a screenshot. `state()` says what is on screen
(phase, score, lives, stars), `start()` begins a round, `aim(x)` sends the basket towards x (0 to 400), at the speed `step()`
allows. While the game plays from its repo, `play-now` gives you that `state()` and any error from the person's screen. With the repo on your own machine, `bun install`, then `bun run dev` shows it and `bun test` plays a round.

## Keep these true

- Keep `window.starterGame.state()` true to what is on screen: add what you add.
- It works with a mouse, with the arrow keys and with a finger on a phone.
- When the rules or the controls change, so do the menu's words, the `_state` command's description at the end of
  `src/main.ts`, and the rules in `README.md`.
- `index.html` keeps the ids `goal`, `desktop`, `phone` and `play`: the how-to-play command reads them.
- A best score is kept on the player's account, and the higher one wins. Where fewer is better, like golf, set `FEWER_IS_BETTER` in `src/game.ts`. If new rules make old scores mean nothing, ask before you drop them.
- In `step()`, random numbers come from `world.rand`, never `Math.random`, so a round can be played again the same.
- The page runs `step()` in steady steps of a sixtieth of a second (`advance`), so every screen plays the same round. Multiply all
  that moves by `dt`. `draw()` adds the bit of time since the last step (`since`), so new moving things look smooth too.
- Import the game's own files by their full name (`./game.ts`).

## Friends

`const p = party()` from `./eqosys.ts`. `p.onStart(({ room, seat }) => …)` runs for everyone when the host starts, and
`room` is the same text for all, so seed `world.rand` from it when the round starts and everyone gets the same one. The
starter doesn't do that yet: each player gets their own stars. `p.say(text)` sends up to 280 characters to everyone, at most
once a second, and `p.onSay(({ from: { id, name }, text }) => …)` hears it.
`p.game(text)` and `p.onGame(…)` are the same for the host alone. `p.me()` is your own id. This carries scores, turns
and races, not players moving in one shared world.

## Three good first asks

If they don't know where to start, offer these. Each is one small change you can see at once. They fit a game of stars and a
basket: once the game is something else, write three new ones here in the same shape, because the maker is shown them.

1. **"Make it snow at night."** Dark sky, falling snow behind the stars. Only `draw()` changes.
2. **"Let me catch with a fox."** Draw a fox where the basket is, the same width. Only `draw()` changes.
3. **"Add a star that gives a life back."** A `kind` on `Star`, one rule in `step()`, its own colour, a line on the menu.

## As it grows

Write down here, in `AGENTS.md`, what the next agent needs to know, one entry for each: a rule of the game, a number that took a while to
get right, a place, a creature, what the person decided. A `##` title, one line saying what kind it is and where it lives,
then at most 120 words. This one is only an example, so put your own in its place:

```
## Falling speed
`mechanic` · also: how fast stars fall · see: src/game.ts#step

A star starts at 120 to 180 a second, plus 4 for each second played. A new one comes every 0.9 s at first, never faster than 0.25 s.
```

A rule you add gets its entry in the same go. Never make up a story or a reason: ask the person, and write what they say.
