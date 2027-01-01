# Bubbling Muck

> **What it proves:** agents can put every decision that needs a person into one place, and the few that matter most stand out by themselves. You stand inside a sphere of them, and each one is a cloud of dark smoke. The cards' physics are written in [Blood](https://github.com/anomalyco/blood), a pre-alpha systems language, and run as 6 KB of wasm.

## Use it

**What it is:** a stream of what your agents are stuck on. Space is roomy where you look and folds away smaller towards the edge, as in a dream, so far more of them are in sight at once; the furthest are only smoke until you turn to them. Every quest is a column with its name pinned on top and its forks in the road first, or, with the Rows button, a band that runs round you with its forks straight ahead. Each one shows its answers in little, as you will see them when you dive in, and what waits on it. An answer with no `draw` or `img` gets a tick, a cross or its number when its words make one, or else just its words. What presses hardest glows orange. Point at one, or tap it once, and its smoke gathers into a whole cloud a few shades lighter behind the words. What you look at comes near and clear, its own kind stirs with it, and the rest sinks back into a slow storm of smoke and fire. The more that waits, the further round you the wall goes.

**Use:** in `apps/bubbling-muck`, `bun run dev`, then open http://127.0.0.1:4709/ (or `/?sample` for a made-up muck).

**Account:** none. Your muck is one file on your computer: `~/.bubbling-muck/muck.jsonl`.

- **Scroll or drag to look around**, as if you turn your head. F fills the screen.
- **Point at a card** (or tap it) and its column (or row) holds still, while the strip along the bottom tells it in full. **Click it, click the strip or press Enter** to dive in and see its answers as pictures. The one with the outline is the answer the agent leans to. Answer it, and it pops.
- **Steer now** settles this one. **Make it a rule** also tells agents not to ask again about ones like it. **Sink it** pushes it down for later. Or write the answer your own way.
- **Look high or low:** Big picture is one card for each quest. Every decision is all of them.
- **Look down or across:** pick a quest to go down through it, direction to detail. Pick a level to see it across every quest.
- **Font** has 16 open-license fonts, code fonts first.
- **Keys:** arrows walk from card to card, V turns columns into rows and back, Enter dives in. In it, 1 to 4 pick, N steers now, R makes a rule, S sinks. Esc goes back up.
- **Cmd+K has all of it** (on a phone, the button in the top corner): open a decision by its id or its words, the next card each way, each quest and level, the font, full screen, what you steered and undoing the last one. Over an open decision it also has its answers, Steer now, Make it a rule, Sink it and Close.

## Agents

An agent needs only a shell. Nothing has to be running.

```
bun run muck add '{"short":"Red door?","q":"What colour is the door?","area":"House","level":"detail","stuck":2,"pick":"A","options":[{"k":"A","s":"Red"},{"k":"B","s":"Blue"}]}'
bun run muck wait red-door     # until the person answers
bun run muck rules             # what was settled for good: read this before asking
```

`bun run muck --help` has every field, pictures included. Leave `options` out for something a person should only see.

Use the same `id` to change one. If the question or what an answer says changes after the person answered, it comes back up as waiting and shows what they said before.

The page and the command never offer an agent a way to answer. That is a habit, not a lock: the file is plain text on your computer, so an agent with a shell could write an answer into it.

An agent in your browser has the same menu over WebMCP: `muck_state`, `muck_open`, `muck_quest_…`, `muck_level_…` and the rest of what looks or moves the view. Answering, steering, making a rule, sinking, closing and undoing refuse unless you pressed them yourself, and while you have a decision open an agent can't swap it for another.

## What makes one rise

`read` in `src/muck.ts`, in order of weight: how many things wait on it, how high a level it is, and how old it is. It is a **fork in the road** when it has answers to choose between and 6 things wait on it, or 3 if it sets the direction.

Then your answers steer it. Overrule the agents' lean in one place (a quest at a level) and what is left there rises, since they misjudge you there. Agree, and the rest sinks a little. "Steered" shows how hard each place pulls. Undo takes the pull back too.

A question can wait behind another (`after`). It follows its parent, dimmed, until the answer calls for it.

## How it's built

- `src/muck.ts`: what a decision is, and what floats. The file is a list of things that happened, and everything else is worked out from it.
- `src/disk.ts`: that file, and the two calls the page makes. It answers only this computer's own page.
- `src/lay.ts`: where each card is on the wall, and what you see of it when you look some way.
- `blood/sim.blood`: the cards' physics. `src/sim.ts` reads its memory by offset, so change both together. `bun run wasm` rebuilds `src/sim.wasm` with [Five Buoys' script](../blood-game/README.md#run-it); it is checked in, so nothing else needs Blood.
- `src/style.css`: seven parts black, two parts grey to white, one part ember. Ember only marks what matters: big forks, the agent's pick on the one you point at, and the way in.
- `src/storm.ts`: all the smoke and fire, one shader. Without WebGL2 each decision is a plain card.
- `src/draw.ts`: pictures as a line of shapes an agent can type.

A built page (`dist/ui`) has no disk, so it shows the sample and says nothing is saved. Fonts come from Google Fonts when picked.

Not in it yet: reading the decision desk's questions, a hosted muck for a team, and a Claude Code plugin that makes agents use it by themselves.
