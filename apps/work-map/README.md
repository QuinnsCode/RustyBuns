# Work Map

> **What it proves:** a small local model can read a whole repo's docs and issues, say where the open work is, who should take it and what overlaps, for $0. No API, no vector database, nothing native installed. One of the [Rusty Buns](../../README.md#see-it-work) examples; all of them are in [EXAMPLES.md](../../EXAMPLES.md).

## Use it

**What it is:** a command that turns `notes/`, every app's README and the open issues into a list of work items, each with a topic, who should take it (an agent or a person) and the other items it overlaps.

**Use:** `cd apps/work-map && bun run map` (add `--out file.json`, or `--no-issues` to skip GitHub). Prints the top items; writes `work-map.json`.

**Account:** none. Open issues come through your own `gh`.

## How it works

Four passes, each cheaper than the next would be, so a large model would only ever see the short list:

1. **Static, no model** (`src/static.ts`). Markdown is cut at headings, long sections at blank lines; an issue is one chunk. Each chunk records its open and ticked boxes, TODOs, questions, `#123` references, repo paths, and gate words that mean a person decides (deploy, secret, money, taste, manual run). Each chunk is keyed by a hash of its text.
2. **Embed** (`src/embed.ts`). all-MiniLM-L6-v2, quantized (23 MB, 384 dimensions), on onnxruntime-web's wasm build with `@huggingface/tokenizers`. The model downloads once into `~/.cache/rustybuns/work-map/`. Vectors are cached by text hash there too, so a rerun embeds only chunks that changed. Each chunk's address is its 384 sign bits: 48 bytes.
3. **Classify** (`src/classify.ts`). Kind is one of todo, question, decision, spec, log. Plain facts decide first (an open box is a todo); otherwise the nearest of four example sentences per kind, with no training. Topic is the app the chunk's folder, title, paths or text names, else the app whose README opening it is nearest. A margin under 0.03 between the best two kinds marks the chunk **unsure**: those are what a larger model would read.
4. **Decide, by rules** (`src/decide.ts`). Open todos and questions become items. A question, or any gate word but deploy, sends it to a person; deploy, secret or money make it high risk. Items from different files whose vectors are 0.6 or closer are linked as overlapping (MiniLM puts related work at about 0.6 to 0.75).

Output (`src/map.ts`): `counts`, `items`, `points` (every chunk on a flat 0..1 map, by its two main axes) and `addresses`.

## First run on this repo (2026-12-03)

220 docs (notes, 49 READMEs, 133 open issues) gave 1,266 chunks. The first run embedded them in 204 s on the office Mac with one wasm thread; a rerun takes 0.5 s from cache. 46 chunks were labelled from plain facts and 1,220 by the model, 405 of them unsure. 158 work items came out, 50 for a person, and 22 overlap other work (for example ShareSplat's README "Next" and issue #5558).

**What's weak:** the model's topic guess, when nothing names an app, is often wrong. Kinds from example sentences are rough, which is why a third come out unsure. Both are what a larger model pass, or a classifier trained on its answers, would fix.

## Tests

`test/map.test.ts` runs all four passes over a README, two issues and a note, with a word-hashing stand-in for the model, so CI downloads nothing.
