## Characters that decide
`piece` · also: game AI, utility AI, bot, brain, enemy thinking, choose, npc · see: packages/util/src/decide.ts, packages/util/pieces/samples/decide.html

A character picks what to do from what it sees and can do, and can say why. It runs on their own machine, free.

- When: bots, guards, animals: anything with three or more things to do next.
- Feel: think every 0.3 to 3 seconds. Give what it is doing now a bonus (about 0.3), or it dithers. Slower thinking makes an easier bot.
- Wrong: a bad choice is usually a missing fact, so read `why()` first. Facts from 0 to 1 beat yes or no.
- Learned: start with rules. `Learner` can teach a `network` once the rules stop changing.
- Together: every machine chooses the same, if facts come from `@rustybuns/util/dmath`, never `Math.sin` or the clock.
