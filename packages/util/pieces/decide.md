## Characters that decide
`piece` · also: game AI, utility AI, bot, brain, enemy thinking, choose, npc · see: packages/util/src/decide.ts, packages/util/pieces/samples/decide.html

A character picks what to do from what it can see and what it can do, and can tell you why. It runs on the player's machine and costs nothing.

- When: bots, guards, wingmen, animals, people in a room. Anything with three or more things it could do next.
- Feel: think every 0.3 to 3 seconds, not every frame. Give what it is already doing a small bonus (about 0.3), or it dithers. Slower thinking and fewer facts make an easier bot.
- Wrong: a bad choice is more often a missing fact than a wrong number. Read `why()` first. A fact must mean the same thing near and far: yes or no hides too much, 0 to 1 is better.
- Together: same inputs give the same choice on every machine, so two players stay in step. Work the facts out with `@rustybuns/util/dmath`, never `Math.sin` or the clock.
