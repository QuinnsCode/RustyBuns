# WebMCP and code mode

An agent's context is its budget. Tokens spent reading tool schemas, screenshots or a whole file it
needed three lines of are tokens it doesn't spend on the feature or on checking its work. Rusty Buns
apps hand agents their actions in the smallest shape the job needs: a CLI first, an MCP server in
**code mode**, and **WebMCP** tools in the page for whatever needs the signed-in person. This page has
the numbers we can show and how to reproduce them. codeSplitter shows the same as a page at
[`/webmcp`](https://codesplitter.notryanquinn.workers.dev/webmcp).

## The numbers

| | Without | With | |
|---|---|---|---|
| Listing codeSplitter's MCP tools | 30,240 tokens (all 138) | 1,054 tokens (code mode's 4) | 29× less |
| Clearing 20 TODOs in a 300-line file, listing included | 36,822 tokens, tool by tool | 1,220 tokens, one program | 30× less |
| One eqosys browser task: achievements unlocked in each Sports & Skate game | ~6,830 tokens, 5 screenshots (764 as page text) | 205 tokens, one `eq_batch`; 93, one `eq_execute` | 33× / 73× less |
| Share of a typical session's peak context (86k, the median here) taken by the tool list | 35% | 1.2% | |

Across this repo's own agents, 2 to 27 October 2026: 1,687 sessions, 8.27B input tokens, 97.8% of
them read from cache, and 62,749 shell calls against 774 on-demand tool loads (the
[token ledger](notes/TOKEN_LEDGER.md)). 1,490 commits landed on main in the same days.

## Code mode

codeSplitter's MCP server lists four tools instead of 138: `search_tools` and `describe_tools` find
and explain the rest on demand, `execute` runs a JavaScript program the agent writes (each tool is
`await tools.<name>({...})`), and `call_tool` is the door to the risky ones. The file's lines stay in
the program, and only what it returns comes back. A program that worked can be saved by name and
rerun with new input. Add `?mode=tools` to the server's URL for the plain list. See
[codeSplitter's README](apps/codesplitter/README.md) and `apps/codesplitter/src/codemode.ts`.

## WebMCP

[WebMCP](https://webmachinelearning.github.io/webmcp/) lets a page register its actions as tools
(`document.modelContext`), so an agent in the browser calls them and reads a small JSON answer instead
of taking a screenshot (roughly width × height / 750 tokens on Claude, about 1,400 for 1280 × 800),
finding a button and taking another to check. Where we use it:

- **codeSplitter.** Every ⌘K palette command on the current page is a tool, plus `current_page`,
  `open_page`, `list_files`, `read_file`, line picking and `list_conflicts` / `settle_conflict`. They
  are added again on every route, so an agent sees only this page's tools (and `window.__commands` has them). Risky commands carry
  `destructiveHint`, so the client can ask first. See [the audit](apps/codesplitter/docs/webmcp-audit.md).
- **Agent Office.** Its triage tools (`mem_stats`, `mem_history`, `take_cpu_profile`, `list_profiles`,
  `read_profile`, `heap_snapshots`) answer in text, the hottest frames of a profile rather than the
  `.cpuprofile` itself. See [Agent Office](apps/agent-office/README.md).
- **Skate Tech Park.** Eight tools; `skate_line` rides a whole line of moves in one call, code mode for
  a game. See [its README](apps/skate-tech-park/README.md).
- **eqosys.** Its functions (`src/tools.ts`) are WebMCP tools in every page, `POST /api/tools/<name>` for scripts and `scripts/eq.ts` for a shell; `eq_batch` runs up to 12 reads in one call and `pick`s the fields wanted; `eq_execute` is code mode (a program in a no-network Dynamic Worker over the read tools, only its return comes back; `bun test test/tools.test.ts` prints the token comparison, `test/agent-cost.test.tsx` the one against screenshots). `GET /agents` is the guide. See [its README](apps/eqosys/README.md).
- **Games.** Two Fronts, Delayed Reaction, Park Hide & Seek and Mythic Masters' beast gallery, on
  `@rustybuns/util/commands` (below).
- **Any Rusty Buns server.** `targets.box.webmcp: true` adds `mem_stats`, `take_cpu_profile` and
  `mem_history` to the box's pages. See [the reference](REFERENCE.md).
- **This docs site.** The reading settings and theme are tools, so an agent can change them for you
  ([ACCESSIBILITY.md](ACCESSIBILITY.md)).

WebMCP runs as the signed-in person, in their page, so the agent never holds a token or a password.
Use it for what needs that page; the CLI and MCP cover the rest ([OPS.md](OPS.md)).

## One list for agents and people

`@rustybuns/util/commands` holds a page's commands: plain functions tied to what the page does, each in
a WebMCP tool's shape (`name`, `title`, `description`, `inputSchema`, `annotations`, `execute`). One
`addCommands([...])` puts them behind three doors, and the `off()` it returns takes them away:

- **WebMCP** tools, when the browser has `document.modelContext` (or `navigator.modelContext`).
- **`window.__commands`**: `list()` and `run(name, args)`, for `bun run probe <app> --js "__commands.list()"`,
  a test or the console, where there is no WebMCP.
- **The Cmd/Ctrl+K palette**, `mountPalette()` from `@rustybuns/util/palette`: the same list for a person,
  searched by title. A read-only command shows its answer there; `ask: "..."` prompts for one line first.

```ts
import { addCommands } from "@rustybuns/util/commands";
import { mountPalette } from "@rustybuns/util/palette";

addCommands([{ name: "tf_state", title: "Look at the battle", group: "Battle", description: "World, side and tickets of the battle on screen.",
  annotations: { readOnlyHint: true }, execute: () => state() }]);
mountPalette({ button: true }); // the house look; { skin: false } for none, or theme it with --rb-pal-* tokens. button: a corner icon for a phone with no keyboard
```

`palette: false` keeps a command for agents only, `agent: false` for people only. Name tools with an
app prefix (`tf_`, `skate_`) so two pages' tools don't collide. A command's `execute(args, via)` hears
whether a person (`"palette"`) or an agent (`"agent"`) called it. codeSplitter's palette came first and is
now this one too, loaded as `/commands.js`: its commands carry an `icon` and a `note` (the API call), the
palette's `onOpen` adds the page's commands afresh, and `fallback` turns words that match nothing into a
code search.

## Blender and 3D asset work

Measured on this repo's own agents (120 sessions to 14 December 2026 that made at least five Blender,
GLB or model-build calls): code mode cuts the text an agent reads, but in model work the pictures cost
more, and code mode doesn't touch them.

| In those 120 sessions | Tokens |
|---|---|
| Text that 279 code mode programs read inside the program (each read capped at 30,000 characters, a shell call's limit) | 1.57M |
| What those programs gave back | 0.43M (3.6× less) |
| Round trips saved: 1,094 reads and greps in 279 calls | 815 fewer calls |
| Images the agents opened (910 renders and shots, at the image-token rate) | 0.95M |
| All shell output (about 7,400 calls) | 2.7M |

- **The saving is lopsided.** The median program read 1.4× what it returned; the top 10% of programs
  made 82% of the saving (a file list or a long log turned into one line). A program that reads one
  short file saves nothing.
- **Pictures can't be summed up in a program.** A model is judged by looking. What keeps pictures out
  of the builder's context is a fresh judge: `bun scripts/beasts.ts --judge` and `bun run flora --judge`
  show BEFORE and NOW to a separate `claude -p` and hand back a score table as text
  ([BLENDER-TOOLS.md](apps/mythic-masters/docs/BLENDER-TOOLS.md)).
- **Blender stays out of the context.** Builds are scripts (`bun run beasts`); the Blender MCP answers
  stats as text and one PNG only when asked.
- **Image size is the other lever.** An image costs by its area, up to about 1,600 tokens. 72% of those
  910 images had a long edge over 1,024 px (1280 × 720 shots, 2000 × 500 strips). Shrunk to a long edge
  of 1,024 they would have cost 0.61M (36% less), at 768 0.40M (58% less), at 512 0.19M (80% less).

## The guard rails

The tokens saved go to reading the diff, running the test and reviewing the change. Making agents
this capable is only worth it with limits they can't talk past:

- A code mode program runs in a Worker of its own with no network (`globalOutbound: null`); its only
  way out is the tools.
- It acts as the token that ran it, with that token's scope and rate limits, and never sees the token.
- Tools that ship code, change who can get in or see what, or can't be undone aren't callable from a
  program. They go through `call_tool`, so the person is asked.
- A program naming a tool that doesn't exist is refused before it runs, and every call's arguments
  are checked against the tool's schema.
- At most 100 tool calls, 20 seconds and 20,000 characters back per program.
- A box's profiling secret is handed to the page once, kept in that tab, and never shown to the agent.

## How we measured, and what we haven't

- Code mode: `cd apps/codesplitter && bun test test/codemode.test.ts` prints both comparisons. Tokens
  are counted as characters ÷ 4 on the exact JSON sent and received. Last run 27 October 2026.
- Sessions and cache: every assistant turn's usage in this machine's transcripts
  ([method](notes/TOKEN_LEDGER.md#method)).
- eqosys: `cd apps/eqosys && bun test test/agent-cost.test.tsx` prints one task four ways. The Trophies tab is loaded in
  headless Chrome at 1280 × 800 and measured (2,795 px tall: the home page plus four screens, five screenshots). Its
  `innerText` stands in for a read-the-page tool and covers that tab alone (it doesn't name genres, so a real run reads the
  library too). `eq_batch` and `eq_execute` are real calls. Last run 21 November 2026.
- Screenshots: the count is measured, the tokens per screenshot are the published image-token rate. No model did the task.
- Blender and 3D assets: this machine's transcripts, sessions with five or more tool calls naming Blender, a GLB,
  Meshy or a model build. Every recorded `mcp__repo__execute` program was run again read-only against the tree of
  14 December 2026, counting what its `read`, `grep`, `files` and safe `sh` calls produced; 279 of 650 ran cleanly
  (the rest wrote, ran a command not on the read-only list, or read a file since gone), and only those are counted.
  Files changed since, so it's an estimate. Images are counted from their size at the published rate (about
  width × height ÷ 750, at most about 1,600). A resumed session repeats earlier results in its transcript; each
  tool call is counted once.

Not shown yet: the same side by side for a codeSplitter task, and a model doing the task by screenshot (five is the fewest
screens it takes, not what an agent clicking around spends); the live walk of every codeSplitter view is still open
([#1424](https://github.com/QuinnsCode/RustyBuns/issues/1424)). Locally, the shell still does most of the
work: in the Blender sessions above, about 7,400 shell calls against 650 code mode programs.
