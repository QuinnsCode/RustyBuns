# Artifacts: say less, show more

Artifacts get wordy because we write down what we did. The owner wants what it means.

## Before you write

Answer these. If you can't, you are not ready to publish.

1. **What is the one thing the reader should know?** One sentence. That is the title.
2. **What should they do next?** Decide, try, approve, nothing. One line.
3. **What are the 3 to 5 points that prove it?** More than 5 means two pages, or cuts.

## The page

- **Top:** the answer and the ask. Nothing above them.
- **Points:** one box each. A picture (screenshot, diagram, chart, before/after) and one short sentence under it. The picture carries the point; the words label it.
- **Bottom:** details folded away (`<details>`): file paths, issue numbers, numbers, how it works.
- **Words:** short sentences, one idea each, everyday words ([STE](https://en.wikipedia.org/wiki/Simplified_Technical_English)). No code names above the fold.
- **Size:** under about 150 words before the fold.

## Cut test

Read each sentence and ask: does the reader know or do something different without it? If not, delete it.
Delete especially: how hard it was, what you tried first, what you checked, thanks, recaps of the request.

## Not this

> I investigated the mixer routing and found that the bus assignment in `routeBus()` was reading stale state from the previous frame, so I refactored it to...

## This

> **The mixer now plays the deck you picked.** [before/after clip]
> Try it: open QDJs, pick deck 2, press play.
