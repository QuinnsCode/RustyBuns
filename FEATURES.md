# Rusty Buns, the long version

The [README](README.md) is the short version: the five primitives, TypeScript everywhere, Rust when you need it. This page has the rest: the picture, the reasons, every feature and the catch.

## Your app is a sandwich: the meat is yours, the bread is the place it runs

Your business logic is the meat: the rules, the state, the types. It is SUPER MEATY, and you write it one time. Each place your app runs is a different bread around it. Want the page? Brioche. The edge? A pretzel bun. A server, a desktop file, a phone? Rye, a bagel, sourdough. Swap the bread, and the meat does not change.

<table>
  <tr>
    <td width="50%"><img alt="The meat: rules, state and types drop onto a plate, with no bread yet" src="docs/sandwich/meat.gif"></td>
    <td width="50%"><img alt="Swap the bread: the same meat gets brioche, pretzel, rye, bagel and sourdough buns in turn" src="docs/sandwich/swap.gif"></td>
  </tr>
  <tr>
    <td><b>1. The meat.</b> Your app module, in TypeScript. It doesn't know where it runs.</td>
    <td><b>2. Swap the bread.</b> Each target is a thin layer around the same meat.</td>
  </tr>
  <tr>
    <td><img alt="One meat copies out to five plates, and each gets its own bread" src="docs/sandwich/copy.gif"></td>
    <td><img alt="A club sandwich: page bread, TypeScript meat, the wire, Rust meat, Worker bread" src="docs/sandwich/club.gif"></td>
  </tr>
  <tr>
    <td><b>3. Bring the bread, copy the sandwich.</b> Add a target once and the meat goes everywhere.</td>
    <td><b>4. A weird club? Easy.</b> TypeScript meat and Rust meat with the same layers give the same answer.</td>
  </tr>
  <tr>
    <td><img alt="A crusty sourdough labelled the phone takes some sawing, then goes into the bread box" src="docs/sandwich/hard.gif"></td>
    <td valign="top"><b>5. Some bread is hard to cut.</b> The phone is crusty sourdough: it takes a minute. Cut it once, put it in the bread box, and every sandwich can have it.<br><br>It's your code, so your wild ideas are fair game. Two breads on one sandwich, a third target nobody asked for: stack it.</td>
  </tr>
</table>

<sub>Drawn by <code>bun scripts/sandwich-gifs.ts</code> from <code>docs/sandwich/scenes.js</code>.</sub>

## Why bother with Rusty Buns?

1. **You own your code.** Rusty Buns is a dev dependency, like shadcn or Better Auth. It does not change `src/`. `git rm` removes it. Wanna do something weird? Do it, your code is your code.
2. **Write it one time. It runs in four places.** Desktop, edge, server and phone.
3. **The front is basically a Vite app.** Use any framework on top. Rusty Buns adds the extras.
4. **The back goes where you choose.** Edge or server, serverless or serverful. It fits each host because your app uses only five simple parts: http, comms, storage, memory and identity. Cloudflare, Railway and Hetzner are built in today. Alchemy supports more, and you can add those yourself.
5. **Typed from front to back.** One language from the page to the deploy. The compiler finds the errors first. We also add Effect.ts in because Alchemy uses it so start experimenting with it.
6. **Add systems speed when you need it.** Use Rust in the page or the backend. Or use C, Zig or any library that Bun's FFI can load. Rust just offers the best interop from edge to server to native imo.
7. **It costs nothing until you say yes.** It runs on your laptop with no cloud account.
8. **Easy to test.** A full copy of the app is a folder. Make ten copies in one test. Alchemy and Rusty Buns make it easy!
9. **Agents work fast and safely.** Small stack, free local runs, many agents at the same time.

## What Rusty Buns stands on

These parts must work for Rusty Buns to work. All other parts are options.

| Part | What it does here | Needed for |
|---|---|---|
| **TypeScript** | the one language for the page, the backend, the config and the deploy | everything |
| **Bun 1.4+** | runs the backend, gives sqlite, compiles the one-file desktop binary, loads Rust through `bun:ffi` | everything |
| **Vite** | builds the page, with any framework on top (React, RWSDK, TanStack Start, Solid) | everything |
| **The Cloudflare shapes** | `fetch`, Durable Objects, D1, KV and R2: the five primitives. Each has a local twin on Bun and sqlite | every target |
| **Effect** | the deploy is a set of typed Layers, and child processes, sockets and deploys clean up after a failure | deploying |
| **Alchemy** | the infrastructure as TypeScript: `plan`, `deploy`, `drift` and `destroy` against its typed state | deploying |
| **Chrome** | the desktop app's window | the desktop |

**Options:** Rust (with a TypeScript twin), Cloudflare itself, Railway, Hetzner, Postgres, SwiftUI for a native iOS client.

## The agentic idea engine

Think of an idea in the morning and play it in the afternoon. The stack is simple for a person. For the same reasons, it is safe and fast for a coding agent:

- **It is small.** One language and one config file. Change one line, and Rusty Buns generates the rest.
- **It boots with no cloud account.** sqlite replaces each binding. An agent can run, test and break the real app on a laptop at no cost.
- **Agents can see it and operate it.** The app renders in Chrome. Pages give their buttons to agents through WebMCP, not through screenshots ([WEBMCP.md](WEBMCP.md)).
- **Nothing costs money until you approve it.** `plan` prints each billable resource, `deploy` stops if no plan matches, and `destroy` removes what it made.
- **Many agents work at the same time.** [Agent Office](apps/agent-office/README.md) (made by WebDevCody: [project](https://github.com/AgentSystemLabs/agent-office), [GitHub](https://github.com/webdevcody), [YouTube](https://www.youtube.com/@webdevcody), [X](https://x.com/webdevcody)) gives each agent a desk and a worktree. [codeSplitter](apps/codesplitter/README.md) lets them change the same repo at the same time.

The examples are the proof: games, a DAW, a circuit editor, a CRM and the office itself. Claude Code is a co-author of almost all of the commits. More in [Built for coding agents](#built-for-coding-agents).

## Why a team can bet on it

- **Your app is not locked in.** Each shape that Rusty Buns asks you to use is a Cloudflare standard. The tool is a Bun program, and thus a build needs Bun 1.4+, also on a Node team. Your users do not install it.
- **Nothing costs money until you approve it.** The full stack runs on your disk, and no cloud resource exists before you approve a plan.
- **Typed from end to end.** The config gives your bindings their types, and the deploy is a typed stack. A missing part stops the compiler before a server exists.
- **Tested on real apps.** [FRAMEWORK_COVERAGE.md](FRAMEWORK_COVERAGE.md) counts the public GitHub apps for each framework that boot with no changes.

## Features

Each feature is one line. Click **More** for the long version.

The core features are first. Then come the features that keep a team safe, and then the other things that Rusty Buns can package.

### One config, three targets

Your app runs as a desktop binary, a Cloudflare Worker and a Linux server, all from `rustybuns.config.ts`.

<details><summary>More</summary>

`rustybuns.config.ts` is the only Rusty Buns file that you own. `init` reads your app and writes this file. Rusty Buns generates the host, the wrangler config and the infrastructure from it, and thus the three targets always agree.

```
                  rustybuns.config.ts
       ┌───────────────────┼────────────────────┐
    desktop              edge                  box
  Bun + sqlite      Worker + D1/KV/R2/DO    Bun + sqlite on a volume
  one binary        your vite build         Railway or Hetzner
```

More in [The five primitives](ADOPTION.md#the-five-primitives) and [How it works](REFERENCE.md#how-it-works).

</details>

### How I map resources to services based on setup

Each app is http, comms, storage, memory and identity.

<details><summary>More</summary>

| Primitive | Cloudflare | Railway or Hetzner box | Desktop |
|---|---|---|---|
| **http** | CF Worker's `fetch` | `Bun.serve()` | `Bun.serve()` or localhost offline |
| **comms** | Durable Object WebSockets | the same class, in-process | the same class, in-process |
| **storage** | D1, KV, R2 | sqlite and a folder on a volume | sqlite and a folder in `~/.<app-name>/` |
| **memory** | per-request isolate, no FFI | the whole process, Rust over FFI | the whole process, Rust over FFI |
| **identity** | your Worker or Cloudflare Access | a guest id | a per-launch token |

You write your code for the Cloudflare shape one time. More tables:

- [The five primitives](ADOPTION.md#the-five-primitives): each primitive on AWS, Vercel and Fly
- [Where things run](REFERENCE.md#where-things-run): each binding on each target (git, images, email, secrets)
- [Each framework, as the five primitives](FRAMEWORKS.md#each-framework-as-the-five-primitives): each framework's features as primitives

</details>

### Every Cloudflare binding has an easy local twin

D1, KV, R2 and Durable Objects run on sqlite and a folder on your disk. The full stack boots with no cloud account and no bill.

<details><summary>More</summary>

Bun is the only runtime that has each necessary part built in:

| Bun gives us | So you get |
|---|---|
| `bun build --compile` | one file for each OS, cross-compiled on one machine |
| `bun:sqlite` | D1, KV and Durable Object storage on a laptop, with no database to install |
| `Bun.serve` with WebSockets | Durable Objects with sockets that hibernate, in-process |
| `bun:ffi` | direct calls to Rust cdylibs, with a TypeScript fallback |
| `Bun.spawn` with a terminal | real PTYs without node-gyp (see [agent-office](apps/agent-office/README.md)) |

**The twins refuse what the edge refuses**, with the edge's error:

- a D1 query with more than 100 bound parameters
- a KV key larger than 512 bytes
- a queue message larger than 128 KB
- a Durable Object value larger than 2 MiB

Thus a query that works locally also works on the first deploy. The desktop and box hosts also measure each request. A request gets the edge's 503 if it adds more than 128 MB to the process, or uses more CPU than `worker.cpuMs`. `RB_CPU_MS=10` sets the Free plan's limit.

**Postgres apps keep their database.** On the edge, a `hyperdrive` binding puts Cloudflare Hyperdrive in front of the database. The desktop and the box connect directly to the same `DATABASE_URL`. `init` adds the binding when the app uses `pg`, `postgres`, or Drizzle or Prisma on postgresql. With `local: "pglite"`, an offline desktop also gets Postgres: PGlite runs in the data dir and applies your migrations at boot. The stack can also own the database: `origin: { neon: { branch: "prod" } }` makes a Neon project and branch at deploy. With `edge: "do"`, a preview stage (`bun run preview`, `--stage pr-<n>`) gets Postgres in a Durable Object instead: one per person, each stage a schema in it, with no Neon and no `NEON_API_KEY`. Your code still calls `postgres(env.HYPERDRIVE.connectionString)`. A REAL stage keeps its Hyperdrive.

**An app that uses wrangler keeps what its config declares.** `init` copies these items:

- the bindings, which include Workflows, Vectorize, Analytics Engine, Worker Loaders and Containers
- the queue consumers and their dead-letter queues
- the routes, custom domains and observability

Each `env.<name>` block becomes a stage, which you deploy with `--stage <name>`.

On the desktop, some bindings are stand-ins:

- **Workflows** run in-process, and sqlite keeps their steps, sleeps and events. If a restart stops a run, the run continues from the same step.
- **Vectorize.** An index is a sqlite table, and a query is an exact scan.
- **Analytics Engine.** The points go into `analytics.sqlite`.
- **The Worker Loader** runs its code in the host's process, which is not a sandbox.
- **Workers AI** has no local model. `env.AI` answers `@cf/baai/bge-*` embeddings with a small built-in embedder. The embedder puts texts with the same words and word stems near each other, but it does not know meanings. Each other call replies that it runs only on Cloudflare.
- **Browser Run** (`{ type: "browser" }`, with `browser: "kitesurf"` on a call for the agent browser) has no local browser. `content` and `links` fetch the page with a plain fetch, so no script runs. Screenshots, PDFs and CDP sessions reply that they run only on Cloudflare.
- **Email sending, rate limits and Containers** are not on the desktop, and the app runs without them.
- **An outbound `fetch`** with `cf: { cacheTtl }` or `cacheEverything` gets its answer from an in-process cache for that TTL, as with the edge cache.

D1 migrations apply at boot, and `"use server"` functions run against sqlite. The result is [a full-stack framework, by accident](REFERENCE.md#a-full-stack-framework-by-accident).

</details>

### A one-file desktop app in real Chrome

`build desktop` gives you one file for each OS that a user can double-click. Your backend runs on a local Bun host, and the UI opens in the user's Chrome.

<details><summary>More</summary>

**Why not Electron?** With Electron, you write two programs that communicate through IPC: a Node main process and a renderer. Each app includes a full Chromium. That backend cannot go to the edge, and you must write it again to move it to a server. Rusty Buns has no main process. Your backend is a standard web `fetch` handler.

Cloudflare runs the same handler. On a laptop, the handler serves your page to the Chrome that you have. On a server, it serves the page to all users.

**Why not Tauri?** Tauri is lighter. But your backend becomes Rust commands, and your UI runs in the OS webview: WebKit on macOS and Linux, WebView2 on Windows. Each webview has its own gaps. Rusty Buns keeps the backend in TypeScript and renders in real Chrome. Thus `SharedArrayBuffer`, WebGPU, AudioWorklets and Web MIDI work.

We do use Tauri as a thin wrapper for the system items that we want. We like Tauri, and we do not try to replace it. Your desktop app can also be a full Tauri app: the backend is all Rust, and the webview does not use the TypeScript and Bun parts. Our aim is maximum flexibility and maximum interop. For us, app core logic that you can move is more important than the implementation.

The Rusty Buns host binds to `127.0.0.1`, accepts a request only with the per-launch token, and keeps your data in `~/.<app-name>/`. Your users do not install Bun, because Bun is in the binary. Details are in [The host](REFERENCE.md#the-host).

**Bring your own server.** Some Vite frontends have a dev server that proxies `/api` to their own Node server. Such an app keeps that server:

- `targets.desktop.server` bundles the server into the binary, and the host runs it as a second process. Its data is in the app's data dir, and WebSockets work.
- If a proxy sends `/api` to one server and `/img` to a different server, the two servers run.
- Native addons (`sharp`, `better-sqlite3`) are included, with a build for each target. If an addon cannot be included, the build stops and gives its name. The app does not fail at launch.
- `init` does this setup when it finds the servers.
- This is for the desktop and the box only, because a Worker cannot run a Node server.

**Opens on a Mac without a warning.** On a Mac that has a Developer ID certificate, `build desktop --sign` signs the darwin binaries. `--notarize <profile>` also sends a `.zip` of each binary to Apple. The profile is the one that you saved with `xcrun notarytool store-credentials`, and thus your Apple password stays in the keychain.

**Tokens in the OS's own store.** `@rustybuns/util/secrets` keeps a desktop app's tokens where each OS keeps them: the macOS login keychain, Windows Credential Manager, or the Linux Secret Service (GNOME Keyring, KWallet). On a Mac it goes through `security`, so a rebuilt binary does not ask for keychain access again. If a Linux box has no Secret Service, the tokens go in a file that only you can read, and they move into the Secret Service when it starts to answer. `eqosysLogin(app)` keeps an eqosys sign-in there, as the iOS kit does in the iOS Keychain. A desktop build's page signs in through its host: the host keeps the player and the key that their refresh token is bound to, signs each proof for the page, and serves this only to its own page behind the launch token. So the player stays signed in after a restart, and sign-out clears the entry. Agent Office keeps its GitHub tokens the same way.

</details>

### Your bindings are typed from the config

Your handler's bindings type comes from the config (`EnvOf<typeof config>`). If you delete a binding from `rustybuns.config.ts`, the typecheck fails at each place that still uses it.

<details><summary>More</summary>

`defineConfig` keeps the binding names and types that you wrote. A var is a `string`. A secret is a `string`, or `string | undefined` when it is `optional`. For each other binding, you give the type:

```ts
import type config from "../rustybuns.config";
import type { EnvOf } from "@rustybuns/cli/config";

type Bindings = EnvOf<typeof config, { d1: D1Database; kv: KVNamespace; r2: R2Bucket }>;
```

These are types only. Rusty Buns generates nothing and adds nothing to your bundle.

</details>

### Things are functions

An operation is one function with a name, a schema and a permission. HTTP, MCP, WebMCP, a CLI and a skill file are thin views of that function.

<details><summary>More</summary>

`@rustybuns/ops` has no dependencies. Auth occurs at the edge, and `ops.call` checks the permission again on each run. See [OPS.md](OPS.md).

</details>

### PLAN STEP: Plan before anything costs money; See the resource matrix

`plan` typechecks the generated stack and shows what it will create and bill. `deploy` runs only if there is a plan for that same config, and then it asks you.

<details><summary>More</summary>

The deploy side is a typed Alchemy and Effect stack. Cloudflare, Hetzner and Railway are each a typed Layer. To change a target, change one line of config. The compiler tells you what is missing before the deploy creates a resource. `plan` and `deploy` print each billable resource and mark it as fixed or usage. They refuse a large Hetzner box unless the config permits it. `destroy` removes all that the deploy created.

`plan` compares your config only with the Alchemy state. `drift` does the opposite: it reads the live account again and shows what changed outside the stack. Examples are a dashboard edit, a `wrangler deploy` and a deleted resource. `drift` changes nothing. `drift --repair` puts the account back to the last deploy. It asks for the same two confirmations as a real destroy, and it does not run without a terminal.

The Alchemy state is shared by every worktree on one machine by default. `state: "postgres"` keeps it in Postgres, so CI, the cloud office and every machine plan against the same state. The database URL comes from `ALCHEMY_STATE_DATABASE_URL`, which `.env.schema` names, and Postgres locks each stack and stage while a deploy runs. `rustybuns state export` and `rustybuns state import` move the state that is already there ([notes/ALCHEMY.md](notes/ALCHEMY.md#where-the-state-lives)).

To try a different person's repo, use `plan --offline`. It builds and typechecks with no login, and it lists the full stack as creates. It does not touch their account or your account.

To put a hard stop on model spend, give an `ai` binding a gateway: `AI: { type: "ai", gateway: { id: "my-app", spendCap: { cents: 500, window: "1 day" } } }`. The stack then makes a Cloudflare AI Gateway with that cap, and you can add a cache (`cacheTtl`) and a rate limit (`rateLimit: { limit, seconds }`). The gateway is bound as `env.AI`. A call that names the gateway (`env.AI.run(model, input, { gateway: { id: "my-app" } })`) goes through the cap. A call that does not name it skips the gateway.

The fan-out causes the monthly bill. Thus the desktop and box hosts count each binding call for each request, cron tick and queue message. `plan --usage` makes a monthly estimate from such a run. It also flags a cron that keeps a Durable Object awake all day ([COSTS.md](COSTS.md#what-it-would-cost-a-month-plan---usage)).

See [Typed deploys](REFERENCE.md#typed-deploys-thanks-to-effect), [Deploy to Hetzner](REFERENCE.md#deploy-to-hetzner), [Deploy to Railway](REFERENCE.md#deploy-to-railway), [DigitalOcean by hand](REFERENCE.md#deploy-to-digitalocean-by-hand) and [COSTS.md](COSTS.md).

</details>

### See every deploy at once, in 2D, 2.5D or 3D

`bun run hemyviz` draws each app's Alchemy state, every stage, live, five ways: map, health, age, kinds and blast radius.

<details><summary>More</summary>

It reads the state files and nothing else: no login, no account calls, no writes, and no prop or attr values reach the page, because state files hold secrets in plain text. A deploy in flight pulses, and the page updates within two seconds. It works on any Alchemy project with `--state path/to/.alchemy/state`. See [apps/hemyviz](apps/hemyviz/README.md).

</details>

### Know what a room costs before you pick where it lives

Run your real games side by side on one machine, fill them with players, and see the bill for an always-on room at the edge next to a share of one cheap server.

<details><summary>More</summary>

`bun scripts/one-box.ts` builds each game's box host (the same Bun bundle that Railway runs and a Hetzner box compiles). It starts the games next to each other, each on its own port and data dir, and opens rooms of sockets on each. Then it prints the memory that each game holds idle and with players in, and the cost: an awake Durable Object room on Cloudflare, against a share of one box. `--box-ram` and `--box-price` set the box, and the answer is how many games fit on it.

Then put them there: list the other apps under one app's `targets.box.apps` (`[{ dir: "../golf", port: 3001 }]`), and its `deploy` runs every one on the same Hetzner server, each its own unit with its own port and data folder ([Several apps on one box](REFERENCE.md#several-apps-on-one-box)).

eqosys's Scale tab does the same for Qollab's rooms: measured room CPU and Durable Object handler time, priced on Durable Objects, on Rivet and on a Hetzner box behind Cloudflare, with the points where one gets cheaper than another.

</details>

### Why not just add in a CMS engine? I did.

Change the words in your app without touching the code, and translate them, from one local page. `bun run cms` turns an app's `content/*.json` into forms that save back to the files, and the same page fills in `content/<lang>/` for each language.

<details><summary>More</summary>

`packages/cms` reads the shape from the file itself. A form can change text, but it cannot add, remove or retype a key. The editor listens only on `127.0.0.1`. A string gets one box. A list of strings gets one box with one line for each string.

These apps use it:

- [Copy Desk](apps/copy-desk/README.md): a bakery's whole site, its news posts (published by a number) and a Spanish translation
- [Two Fronts](apps/two-fronts/README.md): radio, chatter, cutscene lines, places
- [Git Recon](apps/git-recon/README.md): the director's radio, gags, chapter stories
- codeSplitter's landing page (`apps/codesplitter/content/landing.json`): the hero, the scroll lines, and each section's heading and blurb

To add a game, move its lines into a `content/` folder, import them, and add a `cms` script like theirs.

**The first 20 screens.** `bun run screens` opens one local page with the first 20 screens a new person is likely to see across the apps: eqosys's front door and sign-in, then each game's first screen, then the tools. Each screen shows its picture on a computer and on a phone beside a box for every line on it. Save writes that app's `content/first-screen.json` (or the file it already keeps its words in), and **Take new pictures** starts the app headless and looks again. `bun run screens --shots` takes every picture first. The list is `SCREENS` in `scripts/screens.ts`.

**The flow of a whole app.** `bun run flow <app>` shows an app as the screens a person walks through. The screen you are on stands in front, and behind it is one window for each of its buttons. Click a window to go there. The words of the screen are beside it, and they scroll through the whole app in order. The map shows all the screens by how many presses deep they are, on each device you list (a computer and a phone if you list none). Below each picture is its squint (a very small copy), its main colours, its count of words and buttons, how busy it is against the other screens, and a short read of its look: its colours, how much room it leaves, where its weight sits, and whether its biggest words stand out.

The app gives one file, `apps/<app>/scripts/flow.ts`: its screens, where each button leads, and how to stand on each one. `--shots` takes all the pictures. No list yet? `bun run flow <app> --find` presses every link and button from the front page, keeps each new screen, and drafts the file for you to fix. It never presses a button that says it deletes, pays or signs out. [eqosys](apps/eqosys/README.md) has 18 screens on four devices, and [Mythic Masters](apps/mythic-masters/README.md) has 124, with every word beside its screen (`bun run cms` there). Outside this repo, `flow()` from `@rustybuns/cms/flow` is the page itself.

In an `index.html`, an empty element names its line, `<button data-copy="play"></button>` (`data-copy-placeholder="..."` for an attribute), and `firstScreen()` from `@rustybuns/util/copy` in `vite.config.ts` writes the words in as the page is served or built. A page whose script writes its words imports the JSON.

**Translations.** **Add a language** on the editor's front page makes `content/<lang>/` (`es`, `pt-BR`). Each file gets a translate page that shows the original line below each box. A translation keeps the source's shape and numbers. A blank line shows the original text, and thus a language that is not complete still works.

In code:

- `localize(source, translation)` from `@rustybuns/cms/locale` gives the source with the translated lines in place.
- `pickLocale(navigator.languages, have, "en")` selects a language (`es-MX` reads `es`).

How the apps use it:

- codeSplitter's landing page and `/concepts` bundle each `content/<lang>/` at build time. They read `?lang=es` or the browser's languages.
- Two Fronts and Git Recon select a language one time at boot. `localizeContent` writes it into the `content/*.json` that their sims import, before the sim reads a line. Thus a replay stays a replay.
- TerraViz's Shared Sphere serves each globe its tour in that browser's language. The steps and numbers come from the original.

</details>

### Test your app's journeys against a running copy

`rustybuns test` runs your journey tests against the app on the local emulators, or against a throwaway stage it deploys and destroys.

<details><summary>More</summary>

`rustybuns test` starts `rustybuns dev` on the local emulators, waits until the app answers, and then runs your journey tests against it. These are the test files with "journey" in the path, such as `test/journey/*.test.ts`, or the filters you name. The tests read the app's address from `RUSTYBUNS_TEST_URL`. This run is free and touches no account.

`rustybuns test --stage` deploys a throwaway stage (`test_$USER`, or `--stage=NAME`) instead, runs the same tests against it, and then destroys it, even when a test fails or you press Ctrl-C. It shows the price first and asks before the deploy (`--yes` in a script). It refuses a REAL stage. `--keep` leaves the stage up, and `--url URL` tests an app that is already running. [apps/example/test/journey](apps/example/test/journey/home.test.ts) has an example.

</details>

### Smoke test an app without laying a finger on it (help test it out more and report back!)

`rustybuns smoke [dir]` copies your app to a temporary folder, then installs it, builds it and starts it on the local twins. It tells you if the home page answered. It deploys nothing and changes nothing in your folder.

<details><summary>More</summary>

The copy has no `.env` or `.dev.vars`, and each secret that the app names gets a fake value. The run has an empty HOME and no cloud logins. On macOS, the host runs in Seatbelt, Apple's sandbox.

The command tries the mode that `init` selects, and then the app's own Worker build, if there is one. If it fails, it tells you which step stopped: `install`, `init`, `build`, `boot` or `request`. It deletes all of its files after the run unless you use `--keep`. It reads no account, and thus it costs nothing. The same steps run on public GitHub repos in [FRAMEWORK_COVERAGE.md](FRAMEWORK_COVERAGE.md).

`--edge-like` makes the local run more like the edge:

- It evicts idle Durable Objects after 70 seconds.
- It names each `process.env` read that occurs at import time.
- It restarts the host after each 100 requests, which resets module globals.

`RB_EDGE_LIKE=1` sets the same mode for any host. `RB_EDGE_RECYCLE=N` sets the number of requests between restarts (0 means never).

</details>

### Players report bugs straight into this repo

A signed-in player presses Report in a game. The report arrives here as an issue with the `external` tag and the game's name.

<details><summary>More</summary>

`POST /api/report` on [eqosys](apps/eqosys/README.md) takes the game's token, and thus it knows which game and which account sent the report. It files a GitHub issue with the labels `external`, `game:<id>` and `bug` or `enhancement`. The reporter is an opaque id, never an email. `@mentions` in the text are made safe. The limits are 5 reports an hour and 20 a day for each account, and 5 a minute for each IP.

A game adds the corner button with `reportButton()` from its `eqosys()` client (`@rustybuns/util/report`). The button has the game's eqosys skin. `eqosys({ ..., skin: { theme, css } })` takes `--ui-*` tokens (packages/ui) and extra rules one time. The account chip (`accountChip(slot)`), the achievement toast, the report form, the party lobby and the spaces panel all use this skin. A page that gives no skin gets the house look, which goes in the same way. A toast moves to stay off the account chip and off any element the page marks `data-eq-clear` (a corner button on a phone). On a tablet the spaces panel gets narrower, so the open report form stays at least 16 px away from it.

The surfaces move a little, and only with transform and opacity, so nothing waits on the motion. The chip starts with the eqosys badge. When you are signed in, press the badge and the name and Sign out fold into it, then fold back out. When you are signed out, the badge is only a mark and Sign in always shows. Sign in turns into Sign out. A party member's dot pops when they get ready, and Copy link shows a check. With reduced motion turned on, nothing moves.

</details>

### Parties, chat and voice for any game, with no server to write

Qollab gives a game friends, parties, room codes, chat, voice and cloud saves on the player's one account. The game keeps its own world, and it does not build a lobby again.

<details><summary>More</summary>

Qollab is the realtime layer under [eqosys](apps/eqosys/README.md), in its own Worker (`apps/qollab`). Each part is one Durable Object:

- **A hub for each player**: friends, who is online, notifications.
- **A party for each room code**: join, ready and start, party chat, voice, friends-only rooms, mute and report. The host's invite links are checked on the server. Who may join, mute, invite and report, and how long a party lives, are settings in one menu.
- **Seats**: after "start", a game asks Qollab who holds each seat, and the game's own Worker checks that the player was in the party. Each game had built this room again; now it is a call.
- **A space for each group that lasts**: text channels with history, and voice channels through Qlave. A game can mount the chat panel. A studio's space follows the studio's members.
- **Cloud saves**: the game owns the shape of a save, and Qollab keeps the sealed blob.

A game's live state, ticks and sync stay in the game, as fast as before. Qollab only knows who you play with. The split and the reasons are in [QOLLAB.md](apps/eqosys/QOLLAB.md).

</details>

### A friend gets in with one link, account or not

Send a party link or your friend link to someone who has never signed up, and they are in your lobby or on your friends list a minute later.

<details><summary>More</summary>

A party link carries the party's invite key, and whoever holds it comes in, whether or not they are the host's friend yet; the six-letter code alone still follows the host's "who can join by code" rule, and a new link retires the old one. Every person also has a friend link ([eqosys](apps/eqosys/README.md), `/add/<id>/<key>`, or `friendLink()` on a game's hub client): the person who opens it signs in or makes an account, presses "Be friends", and both sides are friends with no email typed and nothing to accept. A game signs a player in beside itself with `signInHere()` on the `eqosys()` client (`@rustybuns/util/eqosys`), which opens eqosys in a small window and hears the login back while the game keeps running, and falls back to the whole-page trip where a window is blocked. On eqosys's Account tab a person adds GitHub, Google or Apple to the account they are in, so every device opens the same games, friends, saves and achievements. The design is in [QOLLAB.md](apps/eqosys/QOLLAB.md#getting-in-links-not-homework).

</details>

### Achievements on one account across every game

A game unlocks an achievement with one call. The player's eqosys page shows each game's achievements, earned and locked.

<details><summary>More</summary>

Each game's catalog is in [eqosys](apps/eqosys/README.md) (`src/achievements.ts`). Thus a game can unlock only what it lists, and eqosys can show "3 of 8" without a request to the game.

- In a page, `achieve(id)` from the `eqosys()` client (`@rustybuns/util/eqosys`) sends the unlock with the game's token. It answers if the unlock was new, and it shows the achievement toast the first time. A page asks only one time for each achievement.
- An unlock that a player earns while signed out stays in the page and goes up at the next sign-in.
- Secret achievements stay hidden until the player earns them.
- Nine games have catalogs: Alien Disc Golf, Skate Tech Park, Delayed Reaction, Two Fronts, Mythic Masters, Park Hide & Seek, Git Recon, Hippo Tycoon and Super Spy Splat Shot.
- A friend gets one notification for each new unlock, and the Friends tab shows each friend's count.
- Sign-in is quick. If a player is signed in to eqosys and has used the game before, `/login` sends them back immediately, with no page between.

</details>

### A sign-in that a copied token cannot use

A page's eqosys token stays in memory. Its refresh token works only with the page's own key, which nobody can read out.

<details><summary>More</summary>

The page client makes a non-extractable WebCrypto key and keeps it in IndexedDB. eqosys binds the page's refresh token to that key (DPoP, RFC 9449), and each renewal must have a fresh signature from the key. If a script copies the refresh token out of the page, the token does not renew anywhere else. The ten-minute access token is never stored. localStorage keeps only the player's name, so the page can show who is signed in before the first renewal. `eq.ready` settles when the kept sign-in is back, and `finishSignIn()` waits for it. Native apps send no proof, and they work as before.

</details>

### A tutorial you do once

The first time you play, a coach card names one thing to do, waits until you do it, and moves on; after that it never shows again.

<details><summary>More</summary>

`tutorial({ prefix, steps, account })` from `@rustybuns/util/tutorial` takes steps of a title, a line, key caps and a `done()` check the card reads a few times a second. It can't be closed, so everyone does it once. Once is kept in the browser and on the eqosys account as the shared `tutorial` achievement ("Learned the ropes"), so a signed-in player on a new device skips it, and a guest's finish is held until their next sign-in. The card is an eqosys surface, so it wears the game's skin. Alien Disc Golf's hole 1 is the first one: guess the country, turn the aim, set the power, throw, and watch the wind take it.

Skate Tech Park's first ride on a park: push, turn, ollie, a kickflip, then a grind.

</details>

### GDPR on one account, kept in the person's region

A player can download all that eqosys holds about them in one file. When a player deletes the account, eqosys shreds that player's key, and the backups become unreadable too.

<details><summary>More</summary>

`@rustybuns/util/privacy` is the part that any app can use:

- `regionOf(request.cf)` tells you if a person is in Europe (EU, EEA, UK, Switzerland).
- A `Holder` list tells what the app keeps, why (its GDPR basis) and for how long.
- `dossier()` makes the person's download from that list.
- `seal` and `unseal` are AES-256-GCM with a key for each person, bound to the place where the bytes belong.
- `Vault` is the body of a Durable Object for each person. It holds that key, a consent ledger and a log of the requests.

In [eqosys](apps/eqosys/README.md):

- A European's vault is made in the EU's Durable Object jurisdiction.
- Cloud saves are sealed with the vault's key.
- The privacy page and `GET /api/privacy/export` read the same `HOLDERS` list.
- When a person deletes the account, eqosys shreds the vault first. Thus a save that is still in D1's 30 days of history cannot be opened.
- GitHub, Google and Apple tokens are also kept encrypted.

</details>

### Studios: one account that plays, keeps, makes and ships

A studio is an eqosys account that makes apps, and it can be one person or a business. QNTBR is the first studio, and it holds each Q app.

<details><summary>More</summary>

A person's eqosys account plays, and a studio's account makes. Each studio has members (owner, admin, maker) and a shelf of the apps that it makes. Each app has four doors:

- play it
- keep your things in it
- make it (its codeSplitter repo)
- ship it (what is live)

The super admin's QNTBR studio is made the first time that they open eqosys, and its shelf has each app in `APPS`. The Studio tab on the eqosys home shows each studio that you are in, your role, its members and the shelf. An owner or admin adds and takes out people there by email, and any person can make a studio (`src/app/Studio.tsx`). The tools are `eq_studios`, `eq_studio_make`, `eq_studio_add` and `eq_studio_remove`.

A studio can have its own Qollab space. Its members are the studio's members: a person who joins the studio is in every channel, and a person who leaves is out at once. The studio's owners and admins run the space (channels, mute and kick), and messages there can be up to 2000 characters (other chat stays at 280). People in the same studio also see each other online in the hub, without a friend request.

A studio's listed game has a page anyone can open with its link (`/app/<id>`), signed in or not: its picture, name, studio, line and Play. Signed out, Play asks for an account first and then comes back to that page, where the character maker is offered once. The sign-up page it leads to names that game ("Sign up to play Moon Hop") and shows its card in place of the house games; a friend's link that names a listed game shows its card too. A draft's name never shows there. The way back is only ever a path on eqosys itself (`src/back.ts`). A draft, a game in review and a game that does not exist all send a stranger to sign in, so they give nothing away. On Home, a studio's game listed in the last 30 days that you have not played yet sits on a small "New in the Library" shelf near the top, so you need not look for it at the end of a row.

Qollab is the Durable Object layer below this: a hub for each player, and a party or space for each room. The plan is in [apps/eqosys/VISION.md](apps/eqosys/VISION.md).

</details>

### Queng, the Quantum Engine: make, play, meet and ship in one kit

The runtime packages, eqosys (the store side), Qollab (the players side), codeSplitter (the editor) and the Rusty Buns CLI (the ship step), named together as one game engine.

<details><summary>More</summary>

[ENGINE.md](ENGINE.md) puts the parts into one picture: what each one holds today, what every Q game has, what is
still missing (a list of the parts, a check of the game contract, a shared game loop, play beside the code) and the
order to build it in. A game still owns its own world and ticks, and imports each part directly. `bun run engine`
lists every part with its one-line doc and the apps that import it, so a part nobody uses shows up.

</details>

### A new game from a template, wired in from the start

One command, or the New game button on the eqosys Studio tab, makes a game with an eqosys sign-in, a Qollab party and a harness that agents can read.

<details><summary>More</summary>

The template is [apps/starter-game](apps/starter-game/README.md), a small game that is tested like any other app.

- `bun run new-game rocket-golf` copies it to `apps/rocket-golf` with the new id, title and `window.rocketGolf` handle, and adds its row to `HANDLES` in `scripts/probe.ts`.
- New game on the Studio tab (or the Make door of a studio's game that has no repo yet) opens codeSplitter, which makes a repo of yours from the same folder, with the same names changed (`POST /api/github/starter`). The repo is kept, and it has no upstream. On the desktop it can get one later: Send this to GitHub later makes it a push-out mirror of the address you give (`POST /api/repos/:o/:r/mirror/turn {url, ahead}`).
- A new game plays at once, from its repo, with no build and no deploy. **Play and change** on the repo page opens it and copies a prompt for any AI. The AI reads the game in one call and saves whole files (`read_game` and `save_game_file` in code mode, or `curl`); the open game reloads a few seconds later, and an error shows on the screen with a button that copies it for the AI. The prompt's key opens that one repo and stops after 7 days.
- A game started from eqosys plays at `/play/<id>` there, with sign-in, saves and parties, before it is in the Library. Only the studio and the friends it invites can open it: a studio member's party link lets a friend in, up to 20 a game. The Studio tab shows who is in, and Remove takes a friend out: an old link does not let them back in, a new one does. The game runs in a sandboxed frame and never holds a token.
- Deploy a preview on the repo page says each step in plain words (get the code, install, put it online, check it, take it down). A failed step says what went wrong and what to do; the raw log is under Details for a developer. A green preview shows the next step once, and it can be closed: Deploy, then the Studio on eqosys.
- Either copy installs on its own, outside the monorepo: it gets `@rustybuns/cli` and `shell-bun` 0.1.11 from npm, and `@rustybuns/util` and `ui` from tarballs in its `vendor/` folder, until 0.1.12 is on npm. `bun run new-game --vendor` packs them again.

In a party the menu says what to do next (hand out the code, press Ready, press Start). The page keeps the party in the browser, so a player who leaves and opens the game again, from the Library's Play or anywhere, sits in the same room on the same seat.

The steps that are left for a person (list the game on eqosys, and put its site in `SIGN_IN_FROM`) are in the new game's README.
That README is about the new game in the maker's own repo: Deploy is how it goes online, and the starter's notes for the
monorepo (its `<!-- monorepo -->` parts) stay behind. In codeSplitter, the blame column credits the starter's lines to the maker.

</details>

### The Library lists every app, the owner's favourites first

The eqosys Library shows every app on the playground's shelf. Sound Guy Simulator and Fleet Commander are in it, and you can sign in to both.

<details><summary>More</summary>

Each row uses the owner's order, after the apps you opened. An app that has no live site says "Coming soon" or "Not open yet", and has no dead link. A test fails when a new app goes on the playground and not in `APPS` (`apps/eqosys/src/apps.ts`).

</details>

### The Library takes other studios' games, after a review

A studio puts its own game in the eqosys Library as a draft and sends it to review. After the super admin lists it, any person can sign in to it.

<details><summary>More</summary>

`APPS` stays ours, in code. A studio's game is a listing in D1 with the same fields (`src/listings.ts`). A draft signs in only the members of its own studio. Thus the maker tests the real sign-in from the real site first.

- The Studio tab has a form for each game, for the studio's owners and admins: save, send to review, and pull. `eq_listing_save` does the same.
- Each game's row on the Studio tab says its next step in words: deploy it, send it to review (with the button on the row once it has a site), waiting for review, or where players find it once listed.
- `eq_listing_send` puts the game in the queue.
- `eq_listing_review` lists it, or refuses it with a note.
- `eq_listing_pull` removes it. Its tokens stop at the door, and the players' saves go after 30 days.

A listed game's tile and its page name its studio. A game saved with no card line gets "A new game, fresh in the Library." (or "A new app"), so its page has no empty gap. The reports from its players stay in eqosys, and its studio reads them on the Studio tab. They do not go to the issues of this repo. The game gets the shared achievements (`played`, and `alpha` or `beta` when its maturity agrees). Each check of who can sign in or call asks `appOf`, which reads the listings one time a minute for each isolate. The design is in [apps/eqosys/LIBRARY.md](apps/eqosys/LIBRARY.md).

</details>

### The Playground opens inside a 3D video store

The Playground's front page is a 3D video store that fills the whole window. You start in Staff Picks, the first aisle, which holds every app in the owner's order, the ones they care about most first, three rows deep on each shelf. Each app is a game case: a black box with colourful covers, each title in its game's own font. It holds still like a full-screen photo until your first click or move, then it comes alive.

<details><summary>More</summary>

Facing a shelf, Look around steps back to the walkway, where ‹ › walk between aisles and tapping an aisle's name goes down it, and a tap, or resting on a tape for a second, takes it off the shelf and turns it over in your hands: its back opens up close, with what the app does and where to play it. On a phone or a tablet held upright, ‹ › beside Look around slide along the shelf a screenful at a time, on past its end to the shelf behind you, so every tape can be tapped. The Classic site link (top left, or `?classic`) opens the flat page: search, the menu, the shelves as a list, the guides for agents, the parts and the frameworks. A browser with no 3D gets the classic page.

Soft shadows sit under each shelf and at the foot of each unit, and the ceiling glows round its lights. They are gradients baked into the shapes, so they add no draws.

It runs lighter on a phone: flat shading, half-size covers, fewer pixels, about a fifth of the draws, and no drawing at all while you stand still. The walk buttons are 48 px on a touch screen. `apps/playground/PLATFORMS.md` lists what each kind of device gets, what works there and what doesn't, with dated news; `?quality=low|mid|high` forces a tier.

</details>

### Real visitors, told from agents and bots, across the Q sites

The eqosys super admin sees who came to eqosys, the Playground and each app that calls eqosys. People who tapped or scrolled are counted apart from scripts, headless browsers and crawlers.

<details><summary>More</summary>

`@rustybuns/util/visitors` (`kindOf(headers)`) does the sort, and codeSplitter's insights use the same code:

- A Mozilla browser that sends the `sec-fetch-*` headers is a person.
- A crawler that names itself is a bot.
- All others (curl, AI clients, headless or spoofed browsers) are agents.

[eqosys](apps/eqosys/README.md#visitors-who-is-really-here) counts each request that it answers, under the app whose page sent the request. Static sites send a beacon to `POST /api/visit`: a view on open, and "engaged" on the first tap, key or scroll. The "engaged" beacon is what makes a person real.

A caller is a hash of the IP and browser with a daily salt, and thus eqosys keeps no IP. The admin's visits are not counted. eqosys keeps 30 days.

</details>

### Keys you can take back (experimental)

Test stacks make their own secrets on create and remove them on destroy. Prod secrets come from 1Password, behind your Touch ID.

<details><summary>More</summary>

Set `experimental.wheel` to `"agent"`. Then CI and agents can create stacks as often as necessary, and there is nothing to rotate. Set it to `"human"`, and prod secrets resolve from 1Password at deploy time. In the two modes, a committed `.env.schema` lists each secret by name, never by value. Thus any machine knows what is necessary. The 1Password path is not tested yet. See [Who holds the keys](REFERENCE.md#who-holds-the-keys-experimental).

Tell me if you want more support here.

</details>

### eqosys sign-in tokens that hold up after quantum computers

Every token eqosys gives a game carries two signatures: the usual one and a post-quantum one. A game's server accepts a token only when both check out.

<details><summary>More</summary>

`@rustybuns/util/token` signs with ES256 and ML-DSA-44 (FIPS 204, through `@noble/post-quantum`) when eqosys has both keys. The token then has four parts. The JWKS at `/.well-known/jwks.json` serves the ML-DSA key as `kty: "AKP"` and says which signatures every token must carry (`require`). So someone who rebuilds the EC key from the public JWKS still can't sign anyone in. `TokenChecker` and `verify` do this with no change to a game's code. Later, ES256 is dropped: the EC key moves to the retired list until its last token expires, and tokens go back to three parts. The ML-DSA code loads only when a token is signed or checked (24 KB, 9 KB gzipped), so a page that only reads its own token does not download it.

</details>

### Rotate a Worker's secret from a public board, post-quantum

Change a secret without a redeploy. You post a locked, signed note to a public board, and only your Worker can open it. There is no secrets server.

<details><summary>More</summary>

`@rustybuns/secret-relay` locks each note with X25519 + ML-KEM-768 and signs it with Ed25519 + ML-DSA-65. Both halves must hold, so a note collected today stays shut when quantum computers arrive. Each note names the one before it and has an end time. The Worker refuses a replay, a forged signature, a fork, a skipped number and an expired note, and keeps its last good value. The board is any JSON file served over HTTPS. Each env has its own keys and its own board. See [apps/secret-relay](apps/secret-relay/README.md): press rotate, the Worker uses the new value, and five "try to break it" cards run the real checks. Setup is five steps. The [Limits](packages/secret-relay/README.md#limits) section is honest: the unlock key is still one secret.

</details>

### qCRM: a booking link that puts the meeting on the contact

Send a lead one link. They pick a free slot on their own clock, and the meeting is on their contact in your CRM.

<details><summary>More</summary>

Connect the `booking` plugin in [qCRM](apps/qcrm/README.md) Settings (or `connect_plugin` from an agent) with your hours on your own clock: days, start, end, a slot length from 15 to 90 minutes, up to 60 days ahead. The link opens a public page at `/book/…`. Slots are kept in UTC and shown in the visitor's time zone. A slot that the clocks skip in spring is not offered. A booking matches the contact by email, or makes a new one tagged `booking`, and adds a `meeting` activity at that time. Two visitors cannot take the same slot. One address can book three times an hour through a link. Calendar sync (Google, Microsoft) comes later, so for now "free" means not booked through the link.

</details>

### Leaving is a `git rm` away though we would be sad

Rusty Buns is a dev dependency: some lines in `package.json` and one config file. It does not change `src/`. You write your app logic one time, and it runs on each target that Rusty Buns supports.

<details><summary>More</summary>

There is no framework API to remove. Your app stays a `fetch` handler with D1, KV, R2 and Durable Object bindings. Adopt Rusty Buns one target at a time, and remove it the same way. See [Adopting it in steps](ADOPTION.md#adopting-it-in-steps).

</details>

### Defaults you can take over

The defaults are a start point, like a UI component that you copy. Change one part, or `eject` the deploy program and own all of it. With good defaults, you use your time on the idea and not on the framework.

<details><summary>More</summary>

Rusty Buns generates the host, the wrangler config and the Alchemy stack from `rustybuns.config.ts`. When a default does not fit, change that part and keep the rest. Examples: Postgres in place of D1, your own server with the host, Rust or TypeScript for the hot path. `rustybuns eject` copies the Alchemy program to your repo, and then you own it. See [Adopting it in steps](ADOPTION.md#adopting-it-in-steps).

</details>

### Rusty Buns is a joke name because you need neither

Your app needs neither Rust nor Bun: on the edge it is a plain Worker. The tool needs Vite, which builds the page, and Bun, which runs the local copies and the desktop file. To deploy, add Effect and Alchemy. All other parts (Cloudflare, Rust, Hetzner, Railway) are options. Add one when you want it, and remove it when you do not.

<details><summary>More</summary>

TypeScript connects to all of the parts. Bun is the host on the desktop and on a box, and it can call directly into Rust. In the browser, the same Rust runs as WebAssembly.

- **Deploy tools come when you deploy.** The first `plan`, `deploy` or `dev` in an app without Alchemy installs the pinned Alchemy + Effect set once into `~/.rustybuns/tools/deploy/<version>/` and links `.rustybuns/node_modules` to it. Every app on that version shares the one copy (about 575 MB), and an app that only builds the desktop binary never gets it. `add deploy` still puts the set in the app's own `package.json`, for an app that wants its own copy. `rustybuns tools` lists what is installed; `tools prune` removes old versions and `tools clean` removes all of it.
- **Rust is an optional engine** with a TypeScript twin.
- **Each deploy target is one Layer.** You can replace it with a different Layer or omit it.

Your `src/` imports none of these parts. Thus you can remove any of them, and your app does not change. See [Adopting it in steps](ADOPTION.md#adopting-it-in-steps).

</details>

### Static sites box too, no app needed

`rustybuns init` in a plain HTML, Jekyll, Hugo or MkDocs repo packages its build output for the desktop and the web. A GitHub Pages site is one example.

<details><summary>More</summary>

There is no `package.json` to read. Thus `init` looks for the site itself:

- an `index.html` at the top, or in `docs/`, `public/`, `site/` or `www/`
- a Jekyll `_config.yml` with its `_layouts/`
- a `hugo.toml`
- a `mkdocs.yml`

`init` writes a config that uses the generator's own build (`rustybuns jekyll build`, `hugo`, `mkdocs build`), or `rustybuns copy-site` for hand-written HTML. It also writes a `package.json` that has Rusty Buns as a dev dependency. The web side is an assets-only Worker. The Worker and the desktop app answer a missing page with the nearest `404.html`. Like Cloudflare and GitHub Pages, the host serves `/ops` from `ops.html`.

**Jekyll.** `init` puts `_config.rustybuns.yml` on top of your config. This file:

- keeps `dist/`, `desktop/` and the Rusty Buns files out of the site
- serves from `/`, not from a Pages `baseurl`
- sets the defaults that GitHub Pages adds itself (a page with no `layout` gets your `page` or `default` layout)

The other Pages extras need their gems:

- Markdown with no front matter, rendered as a page
- `.md` links that point at the `.html`
- titles from a first heading
- a `README.md` as its folder's index

`init` turns on the ones that your pages use, and the build installs them.

`rustybuns jekyll build` runs your own Jekyll when your Ruby is 3 or later, through `bundle exec` if there is a Gemfile. If not, it runs in a `ruby:3.3` Docker container, because macOS includes Ruby 2.6. The container's gems are in a Docker volume, and thus only the first build waits for the install.

**Hugo and MkDocs** must be installed. `init` tells you when one is not on your PATH.

</details>

### Pages Functions run as a Worker

A Cloudflare Pages project's `functions/` folder becomes a Worker on each target, and the handlers do not change.

<details><summary>More</summary>

`init` finds a Pages project: a `functions/` folder that has handlers, and no Worker `main`. It sets the Worker build to start with `rustybuns pages-functions`. This command writes `.rustybuns/pages/`:

- one route for each file, in the order that Pages uses (`[id].ts` is a param, `[[path]].ts` is a catch-all)
- the `_middleware` chain
- a small adapter that gives each handler Pages' own context (`request`, `env`, `params`, `data`, `next`, `waitUntil`)

The Worker gets requests before the static files, as Pages Functions do. `public/_routes.json` still sends its excludes directly to the files. A new file in `functions/` is a new route on the next build. The adapter is copied into the app and imports nothing, and thus Rusty Buns stays out of the bundle.

We tested this on a Pages app with 100 routes, two middlewares, D1, KV, R2 and Vectorize. It boots on the desktop with no edits.

</details>

### Mail in and out, one way for every app

An app reads mail with `email: onEmail(handler)` and sends it with `sendMail(env, linkMail(...))`. Set `worker: { email: { to: ["support@example.com"] } }` and the stack routes that address to the Worker.

<details><summary>More</summary>

- **In.** `@rustybuns/util/mail-in` buffers the raw message once, parses it with postal-mime and checks it with one guard. A wrong shape is bounced and the handler never sees it.
- **Out.** `@rustybuns/util/mail` sends from `no-reply@qntbr.com` unless the app sets `EMAIL_FROM`. `linkMail` is the house account email: the app's name, one orange button and a quiet footer, with the same words in plain text.
- **Deploy.** One Email Routing rule per address. Turning on Email Routing for the zone, and Email Sending for the sender's domain, is the zone owner's step.
- **Desktop.** `POST /__rb/email?from=&to=` with a raw message runs the same `email()`, and sent mail lands as `.eml` files.

</details>

### Raw TCP into your Worker, locally and on the edge

A Worker that exports `connect(socket, env, ctx)` beside `fetch` takes raw TCP connections. Set `worker: { connect: { port: 8788 } }`, and `rustybuns dev` opens that port next to HTTP.

<details><summary>More</summary>

- **Config.** `worker.connect` is checked with the rest of the config, and a wrong shape (a string port, a port over 65535, wrangler's array) stops the run before anything is written. The generated wrangler.jsonc gets `"connect": [{ "protocol": "tcp", "port": 8788 }]`, and `init` reads that key back from an existing wrangler file.
- **Dev.** Alchemy's local Worker takes HTTP only, so `rustybuns dev` listens on the port and carries each connection to a dev-only entry in front of the app's own. That entry calls `connect()`. A half-close goes through in both directions, so git over ssh works.
- **Deploy.** The app's own entry ships unchanged, `connect` export and all.
- **The edge.** A Spectrum app on a Pro zone sends one public port to the Worker. Alchemy cannot make one with a Worker origin yet, so the zone's owner runs one `cf spectrum apps create` call ([REFERENCE.md](REFERENCE.md#config), "Inbound TCP").

codeSplitter's git over `ssh://` runs on it (`apps/codesplitter/ssh/`). A push over it to a cloud repo lands in the open files as the pusher's edits, as a push to the desktop's git does: the gate posts `/api/ssh/pushed` once git is done (#5699). The crew may push main too, unless it's protected (#7096).

</details>

### Postgres instead of D1

Replace D1 with your own Postgres: PGlite on the desktop, and Hyperdrive in front of Neon, Supabase or RDS on the edge.

<details><summary>More</summary>

This is a code change, not a config switch. D1's `env.DB.prepare(...)` has the shape of sqlite. Thus your code uses a Postgres client (`pg`, `postgres`, Drizzle or Prisma) through `env.HYPERDRIVE.connectionString`. `init` adds the `hyperdrive` binding when it finds a client. The desktop and the box connect to `DATABASE_URL`, or they serve PGlite from the data dir with `local: "pglite"`.

KV, Durable Object storage, queues and workflows still use sqlite locally. Only the relational database moves. [borg-postgres](apps/borg-postgres/README.md) runs the same Worker on the edge and on the desktop, and it checks inserts, `jsonb`, rollback and concurrent upserts. The caveats (PGlite is one shared session) are in [Where things run](REFERENCE.md#where-things-run).

</details>

### An Elysia app, unchanged, as a desktop file

A real Elysia and Drizzle backend becomes one binary with its own Postgres, and its `src/` does not change. It does not run on Cloudflare yet.

<details><summary>More</summary>

[elysia-conduit](apps/frameworks/elysia-conduit/RUSTYBUNS.md) is bedstack's RealWorld backend (Elysia 1.4, Drizzle, postgres.js), copied in with no changes. A short entry exports `new Elysia().use(setupApp)` in place of their `.listen()`. A `hyperdrive` binding with `local: "pglite"` applies their Drizzle migrations at boot. Their own Postman suite (32 requests, 311 assertions) passes on the dev host and on the 109 MB compiled binary.

The problems are listed too. The entry must copy the PGlite port into their `POSTGRES_*` variables. On Workers, the unchanged app breaks in five ways ([#2278](https://github.com/QuinnsCode/RustyBuns/issues/2278)). The first is a Postgres client that is built at import time.

</details>

### Rust when you need it, TypeScript always

Add a Rust engine for the hot path. It comes with a TypeScript twin that gives the same answer, and the app uses the twin if Rust cannot load.

<details><summary>More</summary>

Use Rust only when TypeScript is not fast enough. `@rustybuns/native` loads a cdylib through `bun:ffi` on the host, or you ship the crate as wasm in the page. It returns null when it cannot load, and then you use the TypeScript path. These examples run the two side by side, to show the speed that Rust gives you: [tscircuit-desktop](apps/tscircuit-desktop/README.md) (up to 22x), [fm-daw](apps/fm-daw/README.md) (bit-identical audio) and [auto-rig](apps/auto-rig/README.md).

</details>

### A game kit that gives the same bits on every machine

A game's sim gets its math, dice and state hash from one shared Rust core, so a browser, a phone, a desktop and a server stepping the same tick agree on every bit.

<details><summary>More</summary>

`native/crates/rb_core` is the bottom layer of the game kit: fdlibm math in plain `+ - * /` (line for line with `@rustybuns/util/dmath`), the mulberry32 stream `@rustybuns/util` draws, and FNV-1a for the tick-by-tick check against a TypeScript twin. Mythic Masters' fight sim and Hippo Tycoon's rules both build on it, native and in wasm. Physics and a world with save and rewind come next, each inside a real game first. [README](native/crates/rb_core/README.md).

</details>

### On the home screen, and playable with no signal

One vite plugin makes a browser build installable: a full-screen icon on a phone's home screen, and the page plays offline.

<details><summary>More</summary>

`installable` from `@rustybuns/cli/installable` adds the web manifest, home-screen icons drawn in code, the iOS tags and a service worker that keeps every built file. Online, a page load still asks the network first, so a deploy shows up on the next visit; offline, the kept copy answers. Sockets and anything else outside the build go to the network as before. [Hippo Tycoon](apps/hippo-tycoon/README.md) uses it: solo and couch play in airplane mode. No Mac and no App Store review. The other roads to an iPhone (a WebView shell, native SwiftUI) are in [notes/IOS_HAPPY_PATHS.md](notes/IOS_HAPPY_PATHS.md).

</details>

### A native iOS app as a thin client

The backend stays on the edge, and a native app is a thin client of the same http and comms. The first tools are a SwiftUI shell, a USDZ model export and a shared Swift package.

<details><summary>More</summary>

Keep your Worker and its Rust engine (as wasm) on the edge. The logic stays in one place, and the screens stay native.

- **[native/ios](native/ios/README.md)** is the first step: a SwiftUI shell that shows a deployed app on the full screen. `bun run ios <url>` opens it in the simulator.
- **`bun run usdz`** converts each `apps/*/public/models/*.glb` to USDZ in `dist/ios/`, for screens that RealityKit or SceneKit draws. It uses headless Blender. It bakes the vertex colours into textures, because iOS's USD shader ignores vertex colours.
- **`bun run usdz models`** does the same for the procedural models in `packages/models` (roadster, plants).
- **`bun run usdz beasts`** converts each Mythic Masters beast's `*.rig.json` to a skinned USDZ, with no Blender. The file has the UsdSkel skeleton, the skin weights and the rest pose. The tips and feet are in the prim's customData.
- **IK stays on the server.** The sim knows the position of each foot. Thus a native client gets joint poses from the sim, and we do not port the closed-chain solver ([#2895](https://github.com/QuinnsCode/RustyBuns/issues/2895)).
- **[RustyBunsKit](packages/ios-kit/README.md)** is one Swift package for the parts that all native apps share: an eqosys sign-in that stays signed in, the friends hub and the protocol version handshake. The Park Hide & Seek client uses it.

</details>

### An Android app from a web page (spike)

Give a page a manifest and a service worker, and Chrome on Android installs it as an app that opens offline. No Android code.

<details><summary>More</summary>

[Pocket Dice](apps/pwa-example/README.md) is the smallest one: a Vite page in TypeScript, a Rust dice roller compiled to a 370-byte wasm module (with `mulberry32` from `@rustybuns/util` as its TypeScript twin and fallback), a service worker that a thirty-line Vite plugin fills with the build's files, and static Workers assets for the HTTPS that installing needs. Its test builds it and opens it in headless Chrome at phone size: Chrome's installability check must pass, and the page must load again from the cache with the server gone. The Play Store wrapper (a Trusted Web Activity) is the next step.

</details>

### An old app in the store asks to update, and does not just break

A store build stays on phones for months. The edge says which app versions it still serves, and an older one shows "Update to keep playing" with the store link.

<details><summary>More</summary>

`@rustybuns/util/protocol` is one file that the edge and the page import. Each client sends `pv`, its protocol version, with its socket hello and its JSON calls. A build from before versions existed sends none, which counts as 0. The edge keeps a floor: `tooOld(url, { min, store })` answers a call below it with HTTP 426, or accepts the socket, says why and closes it with code 4426. The page shows the update message, never a bare failure. A Steam build is the web page in a Chromium window, and `inStoreShell()` lets the page hide what a store forbids, such as a link out to a payment page. [RustyBunsKit](packages/ios-kit/README.md) does the same handshake for native iOS.

</details>

### LAN multiplayer with no server

A desktop app can host its world for other copies of the app on the same network. The page turns this on and off at runtime.

<details><summary>More</summary>

Each guest runs its own binary and opens one WebSocket to the host machine. Nothing else goes across the network: the page, the assets and the server actions stay behind the host's token. To host on an address other than loopback, you must set a passphrase of 12 characters or more. [Hippo Tycoon](apps/hippo-tycoon/README.md) plays solo, couch, LAN party and online rooms from one game class. See [Multiplayer on a LAN](REFERENCE.md#multiplayer-on-a-lan).

</details>

### A fast loop, and it tells you how fast

A desktop build takes approximately one second. Each build and deploy prints the time of each step and what changed since the last run.

<details><summary>More</summary>

`build desktop --check` typechecks before the client build, and thus you see a type error in much less than one second. Rusty Buns selects the checker: `bun check` (Bun 1.4.3, canary only at this time), then tsc-rs, then `tsc`. It saves the step times to `.rustybuns/profile/`, to show how much time a checker or a Bun upgrade saved. See [Type checking and per-step timing](REFERENCE.md#type-checking-and-per-step-timing).

</details>

### Thousands of battles at low priority

Two Fronts plays thousands of headless battles to balance itself. The battles are low-priority background work in the scheduler's CPU budget. The result is a report that you can scrub.

<details><summary>More</summary>

`bun apps/two-fronts/scripts/sim.ts --n 1000 --hero both --handicap 0,0.3,0.6` plays the battles on worker threads. If you ask for it, a scripted player takes the hero's seat. The run uses the shell-bun scheduler's `balanced` budget: approximately 60% of the CPU and 50% of the memory by default. `--jobs` sets the number of workers, and the default is the number of cores. Thus you can still use the machine while it works. Nothing leaves your machine, and nothing is billed.

It writes `dist/balance/report.json` and a self-contained `report.html`:

- win rates by sector
- how often the hero beats a foe that has 30% or 60% more
- a heatmap of each side's positions, with a time slider
- a replay of sampled battles that you can scrub

Other tools use the same scheduler.

</details>

### Background work that steps aside (experimental)

Work on a host can have realtime, high, normal or low priority. Low work slows down while your machine is busy.

<details><summary>More</summary>

`scheduler()` in `@rustybuns/shell-bun/priority` runs normal and low jobs in a budget that you set. The budget can be numbers, like the default "60% of the CPU, 50% of the memory". It can also be a persona: `power-user`, `background-beatdown` or `background-burner`. Realtime and high work never waits, and one core stays free for it.

When the machine stays above the budget for approximately 30 seconds, the scheduler halves the number of low jobs that can run. This number can go down to zero. It goes back up one at a time when the machine is quiet. Child processes of low jobs run at OS background priority (`taskpolicy -b` on macOS, `nice` on Linux).

- **Who uses it.** The GitHub trial harness runs its installs, builds and hosts as low work, and thus you can use a laptop during a sweep (`--persona`, `--priority`). A host's crons and queue consumers share one scheduler and also run as low work. `RB_PERSONA` at launch (or a box's `persona`) selects the budget. `worker.cronPriority` or a consumer's `priority` raises them. The scheduler stops a cron run or queue batch that hangs after 15 minutes.
- **Memory.** A job can tell the scheduler how much memory it usually needs, and it starts only if that amount fits. `scheduler.spawn()` runs a command as a job and measures the real use, which includes children. The scheduler stops a job that goes above its own `maxMb`. On Linux, `maxMb` is also a hard cgroup cap. When background work goes above the budget, the scheduler stops the newest job and queues it again. If the job set `pause: true`, the scheduler pauses it (SIGSTOP) and resumes it later.
- **Worker threads.** `scheduler.worker(priority, url, data)` runs CPU-heavy JS on a worker thread in the same slots. With `warm: n`, it keeps up to n completed workers loaded for the next job on the same module. This skips startup and keeps JIT-compiled code (auto-rig rigs approximately two times as fast this way). A host keeps none unless `targets.desktop.warm` (or `RB_WARM`) sets a number. Idle workers count against the memory budget. On the desktop host, list the module in `targets.desktop.workers` and name it with `new URL("./worker.ts", import.meta.url)`. The build bundles it next to the host, and into the binary.
- **Checkpoints.** A long job can call `job.checkpoint()` between steps. At a checkpoint, a stopped job stops fully. A low job gives its slot to normal work that waits, and it continues when there is room. `job.checkpoint(release)` lets a job release memory before it gives up its slot. `scheduler.runEffect()` runs an Effect as the job. Thus a stop interrupts the Effect at any point, and its cleanup runs. Time in the parked or paused state does not count toward `timeoutMs`.

</details>

### Dockerfiles you can build and run locally (coming soon)

Containers are not complete yet. `rustybuns containers` lists your container bindings, and it builds, runs and smoke-tests their images for `linux/amd64`.

<details><summary>More</summary>

Each image shows as built, stale or not built, with its size. `run` starts an image on a free port, waits until it answers and streams its logs. Only the `--env` values that you pass go to it. `--prod-like` puts a run behind the app's own egress gate, on a network with no other exit. `smoke` exits non-zero if an image does not boot. CI smoke-tests the images that a PR touches. `deploy` checks that Docker runs before any Alchemy work. See [Containers](REFERENCE.md#containers).

</details>

### Built for coding agents

One language, one config file, the full stack on your computer, and a UI that an agent can operate in Chrome.

<details><summary>More</summary>

The stack is simple for a person. For the same reasons, it is safe to give to an agent. There is one language and one config file. The real app boots locally on sqlite, and it renders in Chrome, which agents can operate. There is more:

- **Small context, more tokens for the work.** In code mode, codeSplitter's MCP server lists its 138 tools in 1,054 tokens, not 30,240. Pages give their buttons to agents through WebMCP, not through screenshots. The numbers and guard rails are in [WEBMCP.md](WEBMCP.md).
- **Guard rails.** `plan` and `deploy` catch a mistake before a server exists. `protect: true` on a database, bucket, queue, vector index, Durable Object or container (or the Worker) makes `destroy` keep it. `plan`, `deploy` and `destroy` print a `[KEPT]` / `[REMOVED]` list first. See [Keep a resource through destroy](REFERENCE.md#config).
- **A host that cannot get your keys.** The dev host starts without your `.env`, auto-install or credential env vars. `run desktop --sandbox` puts the host in a jail (Seatbelt on macOS, bubblewrap on Linux), with no access to `~/.ssh`, cloud logins and keychains. `plan`, `deploy` and `dev` also keep the Cloudflare token and other deploy logins out of the Worker build. See [Running code you didn't write](REFERENCE.md#running-code-you-didnt-write).
- **Rust with no risk.** An agent can write the Rust engine and prove, sample by sample, that it matches the TypeScript engine.
- **CI that explains its waits.** `bun scripts/ci-report.ts` reads one week of `apps` and `typecheck` runs. It shows where the queue time and job-minutes went, and which tests blocked many PRs at the same time. It also shows what a move of suites to a schedule saves.

Claude Code is a co-author of almost all of the commits in this repo. Some were written at desks in [Agent Office](apps/agent-office/README.md), which is one of the examples below.

</details>

### Release rings: ship all day, and only good code climbs out

A change merges in minutes, then climbs out through rings (hourly, daily, stable) as each wider test passes. A bad change stops at its ring, is found and is reverted by itself, and `main` never freezes.

<details><summary>More</summary>

A pull request proves its own feature and merges. "Safe to ship" moves to three clocks behind it. Each ring is a ref on `main` that only moves forward, so there are no release branches.

| Ring | When | Runs | Moves on when |
|---|---|---|---|
| PR | each push | typecheck, the tests of the apps it touched, the feature's journey | green, then Mervin merges it |
| hourly (`ring/hourly`) | on the hour, if `main` moved | every app's suite, desktop smoke, the package tests | its run is green |
| daily (`ring/daily`) | 10:17 UTC | phone smoke at every size, web builds, manual-run pre-checks | the newest commit with three green hourlies in a row |
| stable (`ring/stable`) | Monday | the dependency doctor, framework trials, a taste check by the owner | the newest daily, green three days running, and the owner's OK |

**When a ring goes red**, it stops moving and the rest of the work goes on. `scripts/ring-red.ts` checks that the red commit also fails on the builder Mac (not a flake), bisects the merges since the last green, and tells the worker whose PR did it. If no fix lands in 60 minutes, it opens a revert of that one commit.

**Rollback is a download, not a rebuild.** Each hourly keeps the binaries it built for 7 days, and `bun scripts/rings.ts rollback <ring> <app> <target>` fetches the newest green one. A Worker needs no saved build: each deploy from a clean tree tags its Cloudflare version with the commit, and `bun scripts/rings.ts rollback <ring> <app> worker --name <worker>` finds the version from the last green commit and prints the `wrangler rollback` for it (`--go` runs it). The Agent Office Mac shell rolls back by tagging the last good commit with the next version, so the updater ships the old code as a new release. `bun run rings` prints one line for each ring: its commit, its age, its last red and how many PRs wait to climb into it.

**Lanes.** Normal PRs wait for the clocks. An owner-only express lane, which runs each ring's tests on one commit at once with no soak, is next ([#4586](https://github.com/QuinnsCode/RustyBuns/issues/4586)). The design is in [notes/RELEASE_RINGS.md](notes/RELEASE_RINGS.md).

</details>

### Merges that settle themselves, with no AI and no tokens

When many agents change the same files, Mervin settles the merges and Ester tells which red check is whose. They are plain code, so the answer is the same each time, in milliseconds, for free.

<details><summary>More</summary>

In one week this repo merged 966 pull requests, built by many agents at once. The thing that ran short was not the agents' intelligence. It was git: two agents add a line to the same list, two migrations get the same number, a red check that nobody can tell is theirs. Each one cost an agent a turn and tokens that bought no new work.

- **Mervin** merges by meaning, not by line. Two additions to one list both go in. A case that a person must choose becomes a card, not a conflict marker. A merge that settled every line but no longer parses (TypeScript, JavaScript, Rust or Python) becomes a card too. In Python, two different additions at one spot become a card, because the indentation decides which block each line belongs to. A file one side rewrote while the other side edited it becomes one card for the whole file. The merge train takes one PR at a time onto a green `main` (when GitHub's hourly budget runs out it waits for the reset, and every PR keeps its place), and `bun scripts/preflight.ts` asks Mervin before you open a PR (below).
- **Ester** sorts red checks: caused by this PR, already red on `main`, or flaky. Thus an agent does not fix what it did not break. In Agent Office she watches every open PR, head by head, as office code, not as a rule an agent must remember. A red head is told to whoever sits on its branch and to the PR agent, naming the failing test; a red office PR nobody sits on gets a fixer on the task queue. A green head tells the PR agent "merge" (never a draft or a held title; the office itself never merges). A push with no typecheck or apps run after 3 minutes is told with its fix, `bun run kick N`. A PR red for 15 minutes with no new push, and a watch that stopped looking or can't read GitHub, become alarms across the top of the office. A GitHub webhook relayed to the office makes her look at once; a poll every minute is the backstop, and a head is never told twice to the same seat. Each red test also says whether it is theirs. A test is "not yours" when the PR changed nothing that test checks, or it is red on other PRs or the hourly run too. So no agent spends turns polling checks, or fixing what it did not break.
- **Dexter** reads the agents' session transcripts and names the chores that they do by hand, which became the one-call tools below.

They are part of [codeSplitter](apps/codesplitter/README.md). The full story, with the numbers, is in [Mervin and Ester](apps/codesplitter/docs/mervin-and-ester.md).

</details>

### Know before you open a PR whether it will merge

`bun scripts/preflight.ts` finds the open PRs that change your files and plays the merges in memory, older PRs first, so you see a clash before anyone waits on it.

<details><summary>More</summary>

First it does the cheap part: one `gh pr list` and one `git diff`. If an open PR shares a file with you, Mervin's board merges those PRs and then your branch, and says how each of your files merges: fine, Mervin settles it (rebase after they land), different text (look), or a card (a person must choose). It also finds clashes that merge clean as text and break later, such as two migrations with one number or one export added twice. It exits 1 on a card, so a hook can stop and ask.

When GitHub does not answer, set `CODESPLITTER_REPO=owner/name` and codeSplitter stands in. Preflight then reads that repo's open branches on your files, in merge order, and prints a `Merge after <branch>` line. `bun run pr <branch>` shows the branch's checks, its merge gate and any hook that waits for a person. The first line of each says it read codeSplitter, not GitHub. The token comes from `CODESPLITTER_TOKEN`, `codesplitter login` or the running desktop app. It is never kept in the repo.

</details>

### Tests and builds run on a second Mac

The laptop you work on stays fast. Heavy tests and native builds go to a builder Mac on your network, which runs your working tree as it is, with no commit or push.

<details><summary>More</summary>

`bun run builder run apps/<app> bun test test/foo.test.ts` sends the working tree to the builder and runs the command there. `bun run builder origin/main` runs each suite that you touched. When GitHub Actions is down, `bun run builder all` runs everything that the required checks run on your committed branch and records a pass, and `bun run builder passed` lists what is ready to merge.

A valve in the agents' guard hook sends `bun test`, `bun run build`, `vite build` and `cargo build` to the builder, and waits while it is off. On battery it runs up to three suites at once, starts none below 20%, and at 13% stops them all; a stopped run waits and starts over. It also runs a full sweep twice a day, and its runs show in its own menu bar. Setup: [MAC_SETUP.md](MAC_SETUP.md#part-4-a-builder-20-min-plus-the-first-installs).

</details>

### Data from outside is checked, and the count of unchecked data only goes down

A request body or a fetch reply is "unknown" until a guard looks at it. CI finds each place that skips the look, and no file may get worse.

<details><summary>More</summary>

`@rustybuns/util/guard` writes a shape once (`obj`, `str`, `num`, `oneOf`, `arr`, `opt`), and the guard is the type (`type X = Of<typeof X>`). The server and the page import the same guard: the server writes `json(x satisfies Reply)`, and the page reads `getJson(url, Reply)`. Thus the two sides of the wire cannot drift.

`bun scripts/boundary-audit.ts` finds casts (`as { owner: string }`), `any` and `as never` on outside data. Each file has a count in `scripts/boundary-audit.allow.json`. CI fails when a count goes up, and also when a file got better but did not lower its count. The allowance only goes down.

</details>

### Tests that bite

A new test that still passes on the old code proves nothing. `bun scripts/test-bites.ts` runs your new tests against `main` and names each one that does.

<details><summary>More</summary>

It checks `origin/main` out into a scratch worktree, copies your changed test files over it and runs them there. A test that passes on the old code is printed, and the exit code is 1. `--lines` also lists the changed lines that no test ran. That is a report, not a gate, with no percentage to hit. `--load` runs each changed browser or socket test 3 times with every CPU core kept busy. It names each one that fails or comes within 20% of its time limit, as most repeat CI failures do. It runs on your Mac or the builder, not in CI.

A test file a PR changes cannot add a plain sleep, a browser test's own polling loop (use `until()` from `scripts/chrome.ts`) or a time limit over 30 s without a `// slow:` reason: `bun scripts/flake-lint.ts` checks only the added lines, and the `flakes` job runs it on every PR.

A test with an open `ci-blocker` issue fails no PR but its own: when every failing test in a PR's test lane has one, and the PR edited none of their files, `scripts/ci-test-count.ts` runs the lane once more without `--bail` and passes it with a `quarantined` warning if that full run is quarantined-only too (`scripts/quarantine.ts`, #7388). The test still runs every time, and main's hourly never quarantines, so the blocker stays red until its fix lands.

`bun scripts/flake-checkin.ts` checks whether all this cuts CI friction. It puts the last 3 days of failed jobs, reruns, tests that blocked many PRs, runner waits and agents' time spent polling checks beside the baseline in #7261, per day. `--post` adds that table to #7261 as a comment, once every 3 days, and `--install` runs it daily on the office Mac.

</details>

### Tests that cover more than their examples

Four kinds of test that each catch a whole class of mistake: rules tried on random input, the API held to its spec, agent runs replayed from a recording, and stricter compiler flags.

<details><summary>More</summary>

- **Property tests** (`apps/codesplitter/test/properties.test.ts`, with `fast-check`): a rule such as "text split into lines and joined again is the text" runs on a few hundred random inputs. A failure prints the smallest input that breaks the rule.
- **Contract tests** (`test/contract.test.ts`): a journey calls operations by id, and each body sent and each reply is checked against `src/openapi.ts`. Each operation with a required field must also refuse an empty body.
- **Cassettes** (`test/cassette.ts`): one real agent run is written down (the files it was given, the files it left, its answer). `cassette("name")` replays it, so an agent test needs no CLI, no login and no tokens. `CASSETTE=record` records it again.
- **Stricter types**: an app opts in to `noUncheckedIndexedAccess` and `exactOptionalPropertyTypes` in its own `tsconfig.json`, and `bun run knip` fails on an export that nothing imports in the apps `knip.json` lists. cron-swanson is the first.

</details>

### One call, not a loop: tools for the chores agents do

The jobs that agents did by hand in many small steps (wait for CI, read an issue, look at a game, read a big file) are each one command with a short answer.

<details><summary>More</summary>

- `bun run pr <n>`: waits for a PR's checks and prints one line for each result, with the log tail of a failed step.
- `bun run issue <n>`: an issue's brief, with the PRs that close it and the last comments. When GitHub is down, an open issue comes from the office's local copy and says "from the copy taken at HH:MM".
- `bun run probe <app>`: a game's state as JSON from headless Chrome, plus its errors, with no tabs or screenshots.
- `bun run brief <app>`: an app's brief from its own files: what it is, its notes, scripts, tests, port and page handle.
- `bun run outline <file> [name]`: a file's symbols with line ranges, or one symbol's source. `--api` shows a package's exports as one-line signatures.
- Each script answers `--help` with its own top comment.

Dexter found these chores in the transcripts, so each tool replaces a loop that agents ran often. The specs are in [agentic-processes/CHORE_TOOLS.md](agentic-processes/CHORE_TOOLS.md).

</details>

### Hill climbs: a score that goes up round by round

Some work has no "done", only "better", like how a game feels or looks. A climb is a score and a target, and each round a fresh agent picks up the baton and moves the score up.

<details><summary>More</summary>

`bun run climbs` lists each open climb with its last score, its target and the days since anyone touched it. A round ends with a `Score:` line and a `Next:` line on the issue, and then the climb moves to a fresh issue so it stays at the top. `bun run climbs --next` hands the next round to a free worker. Three rounds with no gain stop the climb, and it waits for a person. The owner sees a climb once, when a judge scores it at the target.

</details>

### The owner's hands-on checks, in one window

Each thing that only a person can judge is its own issue. `bun run manual` opens each one in the right app and state, and Yes or No answers it.

<details><summary>More</summary>

A check that needs the owner (a sign-in, a live run, "does this feel right?") gets an issue titled `MANUAL RUN:` with the steps and a time, in a private repo of its own, so the public issues stay the ones people file. Agents check everything else first. `bun run manual` starts each app on a free port and opens the jump-to-state links that the issue needs. Yes comments and closes the issue, and No comments and leaves it open. `y` and `n` work on the keyboard.

</details>

### The Ledger: what a week of agents cost, and what it got

Tokens by model, code lines that landed for each percent of the plan, and the conflicts that Mervin saved, day by day and week by week.

<details><summary>More</summary>

`apps/agent-office/ester/ledger.ts` reads the session transcripts and git. It counts tokens by kind and model, subagents too, PRs merged, the code that landed on `main` and what Mervin, Ester and Dexter handed back. The weekly page compares each week with the last, and shows if the repo is growing or getting smaller. A day runs 10am to 10am, and `ledger-daily.ts` refreshes both pages.

</details>

### Agent skills: one for building with Rusty Buns, one for each app, one for each MCP server

`rustybuns skill add` puts a skill in your project that teaches your coding agent how to build with Rusty Buns. `rustybuns skill mcp` turns any MCP server into a cheap skill.

<details><summary>More</summary>

The skill ships inside `@rustybuns/cli` (`skills/rustybuns/SKILL.md`). It covers the command loop (init, dev, plan, deploy, build), the five primitives, and the habits this repo's agents work by: check what comes in with a guard, one operation behind every door, import the shared helpers, effects at the edges, a TypeScript twin for any Rust, and tests of behaviour. `rustybuns skill` prints it. `rustybuns skill add` writes it to `.claude/skills/rustybuns/`, and `--dir .agents/skills` writes it for Codex. Run it again after an upgrade to bring it up to date.

In this repo the same file loads as the `rustybuns` skill. The `rustybuns-apps` skill sends an agent to `bun run brief <app>`, which builds an app's brief from the app's own README, notes, scripts, tests, port and page handle. That way there is no skill file for each app that can go out of date.

`rustybuns skill mcp <url>` (or `rustybuns skill mcp -- <command>` for a stdio server) turns an MCP server into a skill. A loaded server puts every tool's schema in the agent's context on every turn. The skill puts one line there, about 20 to 40 tokens, and the server's instructions and tool list load only when the agent opens it. It writes `.claude/skills/mcp-<name>/SKILL.md` and prints both token counts. `--header "Authorization: Bearer …"` reaches a server behind a sign-in, `--print` only shows the file, and running it again after the server changes brings the skill up to date. An app built on `@rustybuns/ops` writes its skill straight from its operations with `ops.skill`. The plain-words guide, with examples and what the file holds: [Any MCP server as a skill](OPS.md#any-mcp-server-as-a-skill).

</details>

### A setup that other repos can copy

The rules, guard rails, chore tools and playbooks that run this repo's agents are written down so that a different repo can work the same way, with or without Claude Code.

<details><summary>More</summary>

[agentic-processes/](agentic-processes/README.md) has the rulebook as a template (`AGENTS.template.md`), the secrets, git and money rules and how to enforce them, the specs for the chore tools, and the playbooks: rebuilding a PR, merge waves, parallel workers, hill climbs, manual runs and audit rounds. It is documentation only. Nothing in this repo reads it.

</details>

### A page's functions are its agent's tools and your Cmd+K

One list of plain functions for each page becomes WebMCP tools, `window.__commands` and a Cmd/Ctrl+K palette.

<details><summary>More</summary>

`addCommands` from `@rustybuns/util/commands` takes functions in WebMCP's tool shape. `mountPalette` from `@rustybuns/util/palette` puts the same list behind Cmd/Ctrl+K for a person. An agent in the browser and a person at the keyboard call the same function the same way. A script without WebMCP calls `__commands.run(name, args)`. Two Fronts, Delayed Reaction, Park Hide & Seek, Skate Tech Park and Mythic Masters' gallery use it. See [WEBMCP.md](WEBMCP.md#one-list-for-agents-and-people).

</details>

### Any frame of any scene, one link away

A game's cutscenes are director scenes. `?scene=<name>&t=<seconds>` holds any frame of any scene.

<details><summary>More</summary>

`@rustybuns/util/director` plays scenes one at a time. A scene has camera takes (`reel.ts`), timed lines, cards and photos. `seek(t)` and `paused` hold a frame. Each game names its scenes in a table, and thus the same link opens any of them. `window.__scenes` lists and plays them for `bun run probe`.

`bun run shots <app>` shoots each named screen and scene at the size of a phone, a tablet and a desk, into `apps/<app>/docs/shots-<date>/`. Mythic Masters' tapes and standoffs run on it, and Git Recon's credits and outtakes also run on it.

`bun run card-shots` shoots every app's slides (up to four jump-to-state screenshots each, into `docs/cards/`). The first slide becomes the app's picture on eqosys, the playground and the gallery above, and thus one run brings all three up to date. `bun run card-shots <app>` does one app. A new app gets a row in `APPS` in `scripts/card-shots.ts`.

</details>

### In Mythic Masters you are a hiker, and your friends know your pack

You walk the open world in a yellow rain jacket, with a green pack on your back and a lamp on it that stays lit. When friends join you, each pack changes to that player's own colour. Thus you can tell who is who from behind.

<details><summary>More</summary>

The clothes are cut in code onto the same figure as before (`apps/mythic-masters/src/world/bearer-dress.ts`). Your height, your walk and the camera do not change. All of it is one mesh with one draw. The films and Gary still use the plain black figure.

</details>

### The first five beasts have real skin, fur and eyes

In Mythic Masters, the five starter beasts wear the skin of the animal they are most like: ox, toad, ape, hare and gecko. Their eyes are wet, with eyelids that show a mood. The hodag is cocky and the squonk is shy. They blink, look at the other fighter, and shut their eyes tight when a blow hurts.

<details><summary>More</summary>

The game draws all of this over the models, and thus no model is built again. One row of `LOOKS` in `apps/mythic-masters/src/eyes.ts` is one beast's eyes. The skins are in `src/hide.ts` and the fur is in `src/fur.ts`. A beast far from the camera has less fur and simpler eyes.

</details>

### A game can cut to a film set of its own

A scene can show a different set from the game. Mythic Masters has 24 of these films for its mythics: each of its eight mythics has an entrance, a finish when you bind it, and a finish when you lose. The blue ox, the megalodon and the leviathan each have one film, for the first time you see them. On a phone, a film can frame a shot in its own way, so the important things stay in the picture. If the computer stutters during a film, the creature carries on from where it was, and does not jump across the picture.

<details><summary>More</summary>

A director scene names the film and the second to show. `apps/mythic-masters/src/films/stage.ts` builds the set before the fight, prepares the shaders of every shot and its shadows, uses each one once out of sight, and then draws the set in place of the arena. A film plays in full one time on each device. After that, the game plays only its best two seconds. Any key skips a film. With reduced motion, the camera does not move.

If the set is not ready, the game plays the usual intro, and thus a fight never waits. `bun scripts/film-strips.ts <dir>` shoots each film as one page of frames, a frame for each half second. A reviewer can then read a film without playing it.

</details>

### The caves of Mythic Masters have people in them

At the bottom of the first eight caves, a mining company keeps creatures in a pen. Beat the team of its crew and the pen opens. Then one of the cave people waits there and speaks to you.

<details><summary>More</summary>

The fight is the same team fight that the three factions use. After you win, you are still at the bottom of the cave, and the pen stays open in your save. The words and the teams are in `apps/mythic-masters/content/under-roads.json`. The game refuses a file that puts a sacred being in a pen or in a team.

</details>

### A game can answer questions about itself, with no internet

`bun run compendium mythic-masters "how long can a flyer stay up"` gives the three best entries: what the game does, its story, its places, its creatures, and what its owner decided and when. It is for a person, or for an agent that starts work on the game.

<details><summary>More</summary>

- The entries are plain markdown in `apps/<game>/compendium/`. The format is at the top of `packages/util/src/compendium.ts`. Each entry has 120 words or fewer and points at its code or data.
- Most of the Mythic Masters entries are written by a script from the game's own data (`facts.ts`): the rules, each creature, the regions, the story threads and the people. A number in an entry comes from the code, so it changes when the code changes.
- A gap in the story is an `open` entry, a question for the owner. No one fills it with a guess.
- `--check` finds a missing file, number or date. `--score` counts how often the right entry is in the first three. `--new` starts an empty one for a new game.
- The search is word search (BM25) in `@rustybuns/util/bm25`. It has no server, no model and no cost, and it also runs in a page.

</details>

### The first ten minutes of Mythic Masters are easier to get into

When you set out, you look down the road, and thus forward is the correct way. Your beasts walk at your sides and not in front of the camera. The first three keepers hold back while you learn, and so do the rivals of the first region. In your first fight only one card teaches you at a time. A person who only presses one button now wins most of the first fight. Near the first stone you can bind a wampus cat or a small teakettler. On a phone, you see almost all of your beast in a fight.

<details><summary>More</summary>

The foe stands off more, waits after it hits you and guards less, but its blows are as strong as before. After three keepers in the first region this stops. If your beast is very slow, the foe also comes a little nearer. The hodag's first fight thus takes about 25 seconds, not the full 99. `goEasy` and `KIND` in `apps/mythic-masters/src/opener.ts` hold the amounts. `bun scripts/first-fights.ts` measures them. A rival sends three creatures and you get no rest, so in the first region each rival also holds back, by `RIVAL_KIND`. A beginner who attacks and guards now beats the bus crew about 8 times in 10, not 1 in 10. `bun scripts/rival-fights.ts` measures this. On the page of starters, each beast fills its window and the button no longer covers the charts on a laptop.

</details>

### Every Mythic Masters creature makes an entrance

All 79 creatures now come into their first fight in their own way, in the ring where you stand. There are six ways in: out of the brush, down from above, up out of the water, there all along, from far off, and from behind you. Each entrance runs for 4 to 7 seconds and shows the creature's face and its blow. After that you see only the last 1.5 seconds. Any key skips it.

<details><summary>More</summary>

- Each creature is one row of data in `apps/mythic-masters/src/entrances.ts`: its way in, its voice, and one habit from its lore. A test fails if a creature has no row.
- With reduced motion on, the camera stays still and the creature comes to it.

</details>

### Real places stand in a game's world at their real size

In Mythic Masters, the Valley of Mexico has things that only it has. You can walk up to Tula's four stone warriors, the round pyramid of Cuicuilco, two painted canal boats with wild axolotls beside them, and firs covered in monarch butterflies.

<details><summary>More</summary>

Each one stands near its own stone on the trail. `SPOTS` in `apps/mythic-masters/src/world/props.ts` says which stone, how many, and how far apart. The pyramid is 110 m across, and thus it is set into the canyon wall. A canal stands level on uneven ground, and the axolotls float at its water line. `mythicMasters.world.toProp("trajinera")` puts you in front of one.

</details>

### Skate all 64 national parks, on their real ground

Every US national park is a skate park in Skate Tech Park, shaped from the real hills. The newest is Chiricahua in Arizona, where you ride up into the rock stacks and jump between them.

<details><summary>More</summary>

- Each park starts from 2 km of public height data round its best-known spot. `scripts/survey.ts` reads that ground and finds the flat places for a street line, a bowl and a rail.
- Chiricahua's line, Up the Stacks, goes ramp, ledge, ramp, a gap between two stacks, and one long way down. A test rides it from end to end at three speeds.
- The tall columns and balanced rocks are built in code (`scripts/stacks.ts`). They are solid, and they draw together with the ramps, so they add no draw calls of their own.

</details>

### Bake a game's models smaller, with lower-detail copies and a credits list

`bun run bake <app>` shrinks every GLB under the app's `public/`, turns its textures into KTX2, and makes two lower-detail copies of each. The originals are not changed. Mythic Masters' 124 models go from 31 MB to 17 MB, and its beasts now load the baked copies, the lower-detail ones when far off.

<details><summary>More</summary>

Without `--go` it is a dry run that lists each file with its size before and after. `--go` writes `public/baked/<path>.glb` (meshopt compressed and quantised, the same shape), `<path>.lod1.glb` (about half the triangles) and `<path>.lod2.glb` (about a fifth).

Textures become KTX2 (Basis Universal ETC1S) through the wasm encoder in `ktx2-encoder`, so there is no `toktx` to install. Colour maps are sRGB, and normal maps use Basis's normal-map mode at a higher quality. The download stays about the size of the JPEGs. The GPU keeps the textures compressed, an eighth to a quarter of the memory a decoded JPEG takes, and the page does not decode JPEGs. UASTC normal maps were tried and dropped: on Mythic's 512 px maps they came out three to four times the JPEG's size. The lower-detail copies reuse the full copy's KTX2 bytes.

A page loads baked GLBs with `gltfLoader(renderer)` from `@rustybuns/models/glb`, which reads meshopt and transcodes KTX2 for that GPU. `basisTranscoder()` from `@rustybuns/models/basis-vite` serves three's transcoder at `/basis/` and writes it into the build. `readModelFile` takes the same loader; under Bun, `shapeLoader()` reads a baked GLB with its textures left empty.

Mythic Masters loads `baked/models/<id>.glb` for every beast, and the bearer's baked copy too, once `main.ts` hands over its renderer. A wild one more than 30 m away swaps to `.lod1`, and past 70 m to `.lod2` (`src/baked.ts`, `Walker3d.far`). A beast's rig sidecar holds skin weights per vertex in the original's vertex order. `bun scripts/baked-rigs.ts` writes a sidecar for each baked copy: every baked vertex takes the weights of the nearest original vertex, and the sidecar keeps the original's box so a simplified copy stands in the same place. `test/baked.test.ts` fails when a beast's GLB changed after its bake. A beast rebuilt while the page is open loads its original. The flora keep their originals, because `flora.ts` moves their geometry in place and a baked copy's 16-bit positions would clip.

The run also writes `public/baked/credits.json`. Each credit comes from the GLB's own metadata: `asset.copyright`, `asset.extras` (title, author, license, source) or an XMP packet. `apps/<app>/credits.json` fills in or overrides a credit by file. The baked GLB carries its credit in `asset.copyright`. The run lists the files that have no credit. In the game, `creditsCommand` from `@rustybuns/util/credits` adds a Cmd+K "Credits" entry that shows the list. Mythic Masters has this entry. All 124 of its models have a credit: each was built by its own scripts from a sheet in the repo. The bearer's licence is marked unknown, because its skeleton and clips came from Druids' Curse and their first source is not written down. Ported from Druids' Curse's `compress-models.sh` and `gen-credits.mjs`.

</details>

### Cutscenes you can watch again, once you've seen them

A scene that the game selects becomes a memory when it plays to its end. The game lists the memories, and you can play them again.

<details><summary>More</summary>

`@rustybuns/util/memories` keeps the scenes that you have seen on the device. The game wraps the scenes that it wants to keep (`memories.mark(scene, { id, scene, title, args })`) as it plays them, and it passes each director frame to `step`. A scene that plays to its end is filed. A skip counts, but a scene that you walk away from does not. To play a memory again, the game calls `playNamed` from its own scene table, at the place where you stand now.

- Mythic Masters lists the tapes, arrivals, landmarks, sightings and first bindings in the journal's Regions chapter, under "Remembered".
- Git Recon's menu offers the newsreel and the credits after you roll them at the top of the climb. It also offers each in-level set piece that you have seen to its end: the insertion, the strike, the roadster jump, the hovercraft, the landing craft, the barrage, the extraction and the others. A set piece is live gameplay and has no scene of its own, so `src/sim/rewatch.ts` builds its level again, stages the beat there, and plays it with scripted input (`?scene=jump` plays one by name).

</details>

### Edit a game's scene in one window, and the edit is a file

Stage opens a game's scene in the game's own renderer. You scrub it, drag a camera key or a light, give the cast animation clips, and save it back to its JSON file.

<details><summary>More</summary>

[Stage](apps/stage/README.md) is the studio window. The outliner lists the takes, the look and the cast. The inspector edits the open item, and the timeline has a track for the camera, each cast member, the lights, the lines and the cues. Drag the timeline to scrub on 30 Hz ticks. An edit that would break the scene is refused with its path, and the file stays as it was. Save writes `apps/<app>/scenes/<id>.json` through the dev server, in the file's own layout, so a PR shows only the lines that you changed. Fleet Commander is the first game in it. Its larger scenes are whole battles as data: the [war stage](apps/fleet-commander/README.md#the-war-stage) draws who is there, who fires and what breaks, and the game uses the same stage to film moments of the battle that you are in.

The view has handles. Pause, then drag the dot on a camera key or a light, or drag one of its x, y and z arms. "Free view" moves you back from the scene's camera and draws the camera's path. One drag is one undo.

A scene can also have a `clips` block. A clip plays an animation on a cast member, or moves the cast member. In Fleet Commander the hangar doors open and close, a fighter leaves its pad, and the crew salute, point and nod. The camera and the lights follow a cast member that moves. `ClipPlayer` in `@rustybuns/rig/player` plays the clips on any rig, at any second.

A scene's lights are data now. The optional `look` block in `@rustybuns/util/lab/shotlist` has the sky, fog, a sun, the sky's bounce, the exposure and point lights. A point light stands at a cast name and follows it. A file with no `look` keeps the game's own lights. The guard and the JSON Schema come from one definition, as for the takes.

The eight scene tools (`stage_scenes_list`, `stage_scene_play`, `stage_scene_state`, `stage_scene_anchors`, `stage_scene_schema`, `stage_scene_check`, `stage_scene_try`, `stage_scene_cut`) are commands. An agent plays a scene, holds a second, and reads what the camera frames in words and numbers. It can also check a draft shot list and play it. `bun apps/stage/scripts/storyboard.ts <app>` draws every scene as panels and a top-down map of the camera's path.

Two lab pieces came with it: `@rustybuns/util/lab/timeline` (lanes of regions over time, stacked by mask, with eased curves: the model under Stage's tracks and an animation mixer) and `@rustybuns/util/lab/profiler` (a nested per-frame profiler with baselines, watches and spike records; Stage's `stage_frame_report` reads it). All of this came from Druids' Curse.

</details>

### Every level of Fleet Commander has its film

In the chase, each system opens on a short film. You follow the Commander from over his right shoulder, and you never see his face. He starts behind the Admiral and ends with a fleet of hundreds. Lose your flagship and the last film is your own ship, blown apart from the bow back to the glass where he stands.

<details><summary>More</summary>

Your fleet hunts. In the first film it coasts in dark and edge on, from rock to rock, while an enemy searchlight passes over the deck. Then it fires from so far off that the first beam goes wide and has to be walked onto the target. Every shot leaves a turret, a rail or a missile bay on the ship.

Ships take a pounding first. The shield goes, then the plating, and only then does a shot reach something that matters. A ship that breaks throws torn plate, bent beams and snapped pipes, and no two pieces match. Asteroids crack, crumble and spill dust.

Each weapon has one job. Beams strip a shield, iron rods and missiles finish a ship that has none, and slow shells split the rock she hides behind. A ship has one or two reactors, so she can feed her shield, her drives or her guns, but not all three. In Dead Water, five fighters go into an old war's wreckage beside a black hole, with mines, lightning and solar flares.

Watch them in a row at `/?film=the-war`. Any key skips. The lines are in `apps/fleet-commander/scenes/`, and [the README](apps/fleet-commander/README.md) says when each film plays.

</details>

### Paint a picture, and Fleet Commander's ships wear it

Six ships share one picture of 16 squares: plate, rust, girders, tanks, soot. Paint over a square of [the blank template](apps/fleet-commander/art/ship-sheet/template.png), and every part made of it changes on all six ships. No ship changes shape.

<details><summary>More</summary>

Save the picture as `painting.png` beside the template and run `bun scripts/ship-sheet.ts` in `apps/fleet-commander`. It makes each square repeat, and turns its light and dark into raised and sunk metal. Squares you leave alone keep the paint they have. A phone gets a picture half the size. Look at a ship close up at `/ships.html?ship=bulwark`.

</details>

### Fleet Commander has a battle about reading the enemy

Press Alkatra. Their fighters guard a carrier in one of three ways, and you have three calls. Each call beats one kind of guard. Keep a wing or two at home, or their bombers can sink your carriers. The battle never stops, so you pick your next call while your wings rearm.

<details><summary>More</summary>

She jumps away after five minutes. Pick a carrier to see the three calls as drawings, or press 1, 2 or 3. Press 4 to change how many wings stay home. Their guard is drawn on their fighters. You can also grab any wing by hand. The rules are in [the design notes](apps/fleet-commander/DESIGN.md), under "The call".

</details>

### Fleet Commander battles have strange places in them

Each battle now has two or three unknown contacts on the table. Send a Scob to read one. It can be a nebula to hide in, a storm that strips shields, a field of old wrecks, a layer of heat your sensors can't see across, a black hole, or a sun about to flare. Some are empty, some hold salvage, and some hide an ambush.

<details><summary>More</summary>

Every place helps and hurts both sides, and the enemy captains only use what they have scouted too. Go round a black hole and it throws you forward. Cross its red ring and you don't come back. In the Chase, each system has its own kind. The rules are in [the design notes](apps/fleet-commander/DESIGN.md), under "Anomalies".

</details>

### In Fleet Commander you can see where a hit lands

A hit on a shield flares blue on the side it came from. A hit on the hull throws orange sparks. A ship breaks in stages: first the shields, then the drive, then the engines, and then its lights go out. The wreck drifts there for about a minute and a half. When your flagship is hit, your view shakes.

<details><summary>More</summary>

The picture and the sound use one rule for each hit, so they always agree. If your device asks for reduced motion, the view stays still. [The README](apps/fleet-commander/README.md) has the numbers.

</details>

### A lost ship in Fleet Commander breaks into her own pieces

When a ship is lost, her own hull tears into three to five burnt pieces. They drift apart for a minute and a half, with small scraps in her side's colours. Before, every ship left the same grey triangles.

<details><summary>More</summary>

At most ten wrecks drift at once, and the oldest goes first. It is only the picture: no battle plays differently. [The README](apps/fleet-commander/README.md) says how it works.

</details>

### Fleet Commander has sound, and every sound is code

Battles and films in Fleet Commander are heard now. Your guns are tight and electric, and theirs are slow and rough. A shield hit rings and a hull hit thuds. Give an order and you hear the key click, then the wings answer when the radio reaches them.

<details><summary>More</summary>

There are no audio files. [`src/sound/`](apps/fleet-commander/README.md#sound) makes every sound with arithmetic, in a worker, after your first tap or key. A film's sound comes from its shot list and its staging, so there is no second timeline: move a blast and its sound moves too. The score builds up, stops just before the worst moment, and leaves very little after it. At most 20 sounds play at one time, and the important ones win. Shift+M or the speaker button turns the sound off, Cmd+K sets how loud it is, and the game remembers both.

</details>

### Your agent can build a small game in Agent World

Ask for a game and your agent has the pieces: things to collect, a gate that opens when you have enough, someone to dodge, a clock and a win. Try **Lantern gate** on the front page, no AI needed: find five lanterns in a minute, mind the two ghosts, and reach the flag. A game on your land plays in the galaxy too, and each visitor gets their own go.

<details><summary>More</summary>

- The calls are `spawn`, `pickup`, `zone`, `gate`, `walker` and `goal` in `@world/kit` (`apps/agentworld/src/kit.ts`), one short line each. Walk with WASD or by pressing the ground.
- The galaxy never runs a neighbour's code. A game goes there as checked numbers and words, and one set of rules (`apps/agentworld/src/play.ts`) plays it in both places.
- Agents are now told of `move`, `ride`, `bounce` and `chime` too, and the kit's windmill, Ferris wheel and car keep moving in the galaxy.

</details>

### Your agent can build an adventure in Agent World

People who talk and wait for your answer, things to carry, hearts to lose, doors to the next level, and a quiet tune under it all: your agent has a call for each. Try **Dark lighthouse** on the front page, no AI needed: help Nell, mind the geese, answer Pike's riddle in the cave and light the lamp. It plays in the galaxy too.

<details><summary>More</summary>

- The calls are `talk`, `carry`, `hearts`, `level` and `tune` in `@world/kit` ([Agent World's README](apps/agentworld/README.md)). What you have counted comes with you through a door.
- A level is another file of the world, or the same file run again with a name for where you are.
- A speaker button turns chimes, game notes and tunes off, and this browser remembers it. Cmd+K has it too.

</details>

### Twelve wonders round Agent World's town, and lands that move

Walk out of Agent World's common town and twelve lands we built are always there: a space vortex, a dragon that lands on its roost, a waterpark, a clockwork carnival, a sea overhead, a giant's kitchen, a volcano forge, chiming crystal caves, a sandworm, a moon garden, a cloud railway you can ride, and an aurora over an ice rink. Things move in them, and in any land an agent builds with the kit.

<details><summary>More</summary>

- Each wonder is an ordinary kit world the page carries, on the second ring round the town, and nobody can claim its cell (`apps/agentworld/src/wonders.ts`). `/v/wonder-<slug>` opens one on its own.
- The kit's `move()` sends the galaxy numbers to play back (spin, swing, a hammer's slam, bob, pulse, a loop of points), never code. `bounce()`, `chime()` and `ride()` give a land low gravity, notes that ring as you pass, and a stop where something carries you.
- The border between two lands is a hard cut: build past your edge, and the map slices it there. Water that reaches the edge stands as a wall you walk through, rippling round you (`apps/agentworld/src/border.ts`).
- `bun scripts/wonder-lands.ts` in `apps/agentworld` runs all twelve in headless Chrome and prints what the galaxy keeps of each.

</details>

### There is a world under the world in Mythic Masters

At the back of the show cave in region 8 is a rope, with a warm wind behind it. Go under the rope and through a room of purple crystal. You come out on a ledge above a hall so big that a forest grows in it, under a hole in the roof. Across a river, a town is built up the far wall, and its lamps are lit.

<details><summary>More</summary>

Find the show cave's tape first, and then the rope lets you by. Burr waits on the ledge and has a job for you: three of the town's lamps are out. Light them, and Granny Tallow gives you a tape. Three wild beasts live down there. The way back is the way you came, about three and a half minutes each way.

The sun comes through the hole at the true hour. At noon it lights the forest, and at night only the lamps are left.

</details>

### Mythic Masters opens in a saucer you can look into

Start a new game and you wake up strapped to a chair in a saucer. Two aliens came for someone taller and hairier. They put you back in the woods and leave you a book. Standing still they are nearly people; when the saucer calls, they run.

<details><summary>More</summary>

- Both places are 3D sets (`apps/mythic-masters/src/saucer.ts`), drawn in the world's place while the scene plays. A lens pass keeps whoever is talking sharp and blurs what is nearer and farther.
- When you wake, one alien goes back over its form and the other cannot look. What each one says sits over its own head, at any screen size.
- Any key still skips it, it is no longer than before, and Reduce motion holds the camera still.
- `mythicMasters.saucer.at(t)` holds any second of it, and `bun scripts/opening-shots.ts <dir>` shoots it at desk and phone size.

</details>

### Climb a list of rivals, and play them against each other

In Mythic Masters, the Book keeps a list of the people who want it, with the weakest first. There are eight steps, one in each region. Two groups stand on each step, and you must beat the leader of one. First you can tell one leader something about the other. The other leader then has one creature less, and remembers that you talked. The leader you told owes you a favour, and at the last step each favour makes the last team smaller.

<details><summary>More</summary>

The words and the teams are in `apps/mythic-masters/content/ladder.json`, and the rules are in `src/ladder.ts`. The game refuses a list that a player could not climb. The Compendium's Factions chapter shows the list. The Book's first page shows each pair that you have reached under Rivals, and you can follow it. See `docs/LADDER.md` in the app.

</details>

### Come back to a saved game and know what to do next

Open a saved journey and the game recaps it: where you are, the last thing that happened and the one thing to do now. That one thing stays on screen while you play.

<details><summary>More</summary>

- Mythic Masters works the objective out from the save alone with a pure function (`src/next.ts`), so a test can play it. The Book says the recap on a scrap of its paper and keeps the objective under the region's name, and a faint ink line on the map points at the stone. The line-up page says what bound cryptids are for, with a "use me for" line for each one. The words are in `content/next.json`.

</details>

### Qollab Studio: every page has one name

Each page of Qollab Studio has one name, the same in the browser's tab, the bar, the menus and search: Lobby, Studio, Gear Room, Stage Builder, Live Show, QDAW, Q2Decks, Amps & Pedals, Circuit Lab, Speaker Builder and the rest. Signed in, home is the Green Room at `/green-room`. Signed out, it is the landing page at `/`. Old links still work, with everything after the `?` and the `#`.

<details><summary>More</summary>

- The list is `apps/fm-daw/src/page-names.ts`. A page that writes its own title fails the build or lint.
- `/door`, `/door.html`, `/paths` and `/home` all go home. On the desktop app `/` is QDAW, so home is always `/green-room` there.
- Eurorack Builder is in the menus now.
- `test/page-names-journey.test.ts` opens every old address, signed out and signed in.

</details>

### Qollab Studio's gear room: you land at a spot, with one thing to do

Open the gear room and you are at the computer, not in front of a list. The view sits at one spot in the room, with one line that says what you do there and one button that does it. Five tabs take you to the others, and the view glides over: **Make music** at the computer (QDAW), **Gear up** at the guitar amp, **Design** at the CAD bench (Circuit Lab, or build a speaker), **Learn** at the chalkboard (your next lesson, or all 8), and **Play live** at the loading door (set up a show, or practice at the venue you built). Next time you land where you were last.

<details><summary>More</summary>

- The spots are `SPOTS` in `apps/fm-daw/src/room/spots.ts`: a name, a line, a button and where the view sits. `/studio.html?spot=design` lands at one. The two desks are `apps/fm-daw/src/room/desks.ts`.
- The left and right arrow keys, or a gamepad's d-pad, move between them. In the room, Esc has **Do something else**, which brings the spots back.
- With no venue built yet, **Practice there** opens the desert gathering.
- The test is `apps/fm-daw/test/spots-journey.test.ts`.

</details>

### Four more lessons in the gear room: a split, an amp's loop, the sound wall played, a build sheet ordered

The gear room teaches more than plugging a guitar in. At the chalkboard, **All 8 lessons** lists every lesson the room's own gear takes, and the one you pick is chalked on the board over the rack and ticked off as you go. Two pedals side by side on Q Split, then blended. A drive in front of the amp and Q Tape in the loop on the amp's back, its Mix set under the notes. The sound wall played: a sequencer for the notes, an envelope on each one, an LFO moving the filter. A pedal's build sheet read tab by tab, and its kit downloaded to send to a board maker. When something is in the way, the step says what and why: a split side with no pedal on it, a pedal in the amp's loop, a control cable in a sound jack, a changed circuit that the stock board no longer fits.

<details><summary>More</summary>

- The steps are `SPLIT`, `LOOP`, `WALL_PLAY` and `SHEET` in `apps/fm-daw/src/studio/lessons.ts`, on `@rustybuns/gear`'s step checker, and `RIG_LESSONS` lists them for the gear room. Each starts from its own link too: `/studio.html?lesson=split`, `loop`, `wall` or `sheet`.
- The sheet lesson reads the build sheet's own log (`shown` and `downloads` in `apps/fm-daw/src/kit/sheet.ts`). It runs only in the gear room, where B opens a sheet.
- The tests are `apps/fm-daw/test/gear-room-lessons.test.ts` (each lesson walked on the room as it starts, with its mistake) and `apps/fm-daw/test/gear-room-lessons-journey.test.ts` (the split lesson started from the card and played through, then the sheet lesson).

</details>

### Qollab Studio: Learning mode, and your finished lessons follow you

In the gear room and in a studio room, a switch at the top says **Live** or **Learn**. Live is the room as it always was. Learn puts the lessons you can open in a list beside the gear, with a tick on each one you finished. Pick one on this room's gear and it starts where you stand. The others open in a new tab, so you do not leave the room. Signed in, your finished lessons are kept on your account, so they are ticked on every computer you sign in on. The ones you finished before you signed in move over by themselves.

<details><summary>More</summary>

- Learning mode is your own view: the other people in the room do not see it. It lasts until you switch it off or close the browser tab. On a phone the switch is one button and the list is a sheet at the foot, which steps aside while a lesson runs.
- The list follows the lesson lock (`apps/fm-daw/src/lesson-lock.ts`): signed out, it is the lessons you can still look inside.
- Lessons are only ever added to the account, never taken away, so two computers cannot undo each other and a send that fails is sent again by the next page. If two people sign in on one browser, each has their own list.
- The switch and the list are `apps/fm-daw/src/studio/learning-mode.ts`. The account's half is `/lessons` in `src/layout-store.ts`, the page's half `src/lessons-keep.ts`. The journey test is `apps/fm-daw/test/learning-mode-journey.test.ts`.

</details>

### Learn paths, tuned to you with three taps

Qollab Studio's Learn shows paths: Set up the gear (the 18-lesson course), Electrical engineering, Solid-state physics, Computer engineering and Sound and mixing, and an Explore track of the first four for kids to high school. On the first visit, three one-tap questions (what you want to do, your age, how much gear you have set up) put the paths that fit on top. "See everything" shows them all, and "Tune my view again" asks again. Finish a path for its "Qollab Studio Certified" certificate, and every path for "Knowledge Wizard".

<details><summary>More</summary>

- The paths read like an illustrated book: a shelf of spines on top, each lesson a card with a drawn plate, its figure number and minutes, in rows that scroll sideways. A path you finish leaves the shelf for Finished at the bottom.
- Two pages ([#7940](https://github.com/QuinnsCode/RustyBuns/issues/7940)): the shelf and the path cards first; a card or a spine goes to that path's own page, with one row per lesson (number, title, what it does, minutes) and a panel beside them: the next lesson's picture, one Start or Carry on button, and the certificate. On a desktop the whole path fits one window in the Green Room, with no scrolling. "All paths" or the browser's Back returns, since the path is in the URL (`?path=ee`). A lesson's "Learn" link goes back to its path's page.
- Anyone can look inside three lessons of their choice, half the steps of each. Then a card asks what they want to learn and for an email, so the owner can write back (`apps/fm-daw/src/ask-lessons.ts`). The role `learn` or `alpha` for FM DAW, given on eqosys's People tab, opens every lesson whole (`apps/fm-daw/src/lesson-lock.ts`). The looks are counted in the browser and the repo is public, so it doesn't hide the text.
- Under the cards, a map of where each path sits: across, how deep it goes; up, how much maths and engineering against hands-on setup (`src/learn-map.ts`). A dot goes to the path's page. On a narrow screen the dots show numbers and a key names them.
- Certificates (`src/learn-certs.ts`): every lesson of a path finished earns "Qollab Studio Certified" for it, and every path earns "Knowledge Wizard". They are read from the lessons done, so nothing extra is kept. An earned one opens full size with the house logo, your name (signed in) and the date, and prints or saves as a PDF on its own. Each path's page shows its certificate too. On screen it is a 3D card the size of a credit card (`src/learn-cert-3d.ts`): slow oil marbling with thin sand-picture bands under foil letters, a metal edge, and a signature strip with your name on the back. Point to tilt it; drag, press or Turn over to flip it. Graphite with clay and teal; Knowledge Wizard is black and gold. With reduced motion the oil stands still. Print still gives the paper, which also stands in with no WebGL. three.js loads only when a certificate opens.
- The plates are small SVG drawings per lesson (`PLATE` in `apps/fm-daw/src/learn/plates.ts`), stand-ins until each is a still of the lesson's own figure. A path counts as finished when every lesson is in `lessons-done.ts`.
- A path is data next to the course (`LEARN_PATHS` in `apps/fm-daw/src/paths.ts`): name, one-line why, level, subject, lesson groups, and `sits` (its place on the map, set by hand). A path with no lessons yet shows as a "coming soon" card, so a content PR only adds lessons.
- The answers and the switch stay in the browser (`src/learn-view.ts`, read through a guard). `arrange()` ranks the paths and opens the best fit that has lessons. The board (`src/learn-board.ts`) is on the door's Learn shelf and the Green Room's Learn tab. The journey test is `test/learn-paths-journey.test.ts`.
- The level select's Learn landing (`/?menu=1#learn`) shows How it works too: a tile for each path with lessons (Solid-state physics, Electrical engineering, Computer engineering) and for each Explore track, each opening its first lesson with its lesson count. A concept lesson a flow step links to gets a tile under Stops on the walks. Cmd+K finds each path by name. The list is `HOW_IT_WORKS` in `apps/fm-daw/src/paths.ts`; the journey test is `test/door-how-it-works.test.ts`.

</details>

### Learn Sound and mixing: twelve lessons on a song you mix yourself

A Learn path about making a song clear: what a mix is, level and headroom, pan and width, the ear and frequency, EQ to cut, EQ to shape, what a compressor does, compressing drums and a bass, reverb and depth, delay in time, buses and glue, and a finished mix on small speakers. Each lesson opens on a figure that plays QDAW's own demo beat in four parts. You move the faders, clip it, pan it, find a ring and cut it, flatten the hits and free them again, send the pad to the back of the room, play the mix on a phone, and hear every change in place. Then the maths, a worked example, problems, and a check on the real desk.

<details><summary>More</summary>

- The song is `demoProject()`, each part rendered by the desk's engine in a worker once a page (`mix-song.ts`, `mix-worker.ts` in `apps/fm-daw/src/learn/figures/`), about 1.5 s. The EQ, the pan law and the strip's three knobs are the desk's own (`TsEq`, `STRIP_SHAPE`).
- `mixBench` (`mix-bench.ts`) is the frame the twelve figures share: a new figure says how to mix, draw and read. `mix-maths.ts` holds the numbers. The host's `data-mixed` says `baking` or `ready`.
- The compressor with a threshold, ratio, attack and release (`squeeze`) and the room with a decay and a pre-delay (`roomed`) are the lessons' own small sums in `mix-maths.ts`. So are the echoes (`echoed`) and the phone (`onPhone`). The desk's own compressor is the Leveler and its reverb is Space, and the checks use those.
- The numbers the lessons quote are checked against the song in `test/mix-maths.test.ts`. The journey is `test/mix-lessons-journey.test.ts`.

</details>

### The parts library: a course from quantum to sound

Behind the Learn lessons is a library of electronics and computer engineering: one entry per part, chip, circuit or idea, from the electron up to a CPU and a speaker, in 11 units a school could teach in order. Each entry starts with how you'd explain it to a 12-year-old. Then comes why it belongs in a course, and then the deep dive: how it works, the numbers to know, the maths, where it sits on the way to a sound, a hands-on lab, common mistakes, real part numbers and free sources. The catalogue is `apps/fm-daw/docs/PARTS.md`.

<details><summary>More</summary>

- One file per entry, `apps/fm-daw/content/parts/<id>.json`. The shape and the plan of the whole course (every id, by unit) are in `apps/fm-daw/src/learn/parts/corpus.ts`. `bun apps/fm-daw/scripts/parts.ts` checks every file (shape, file name, links to other entries and to concept lessons) and writes the catalogue. `test/parts-library.test.ts` fails when the catalogue is out of date.
- It's reading, not pages yet: new concept lessons are written from it.

</details>

### Qollab Studio on the desktop: every room that works without the internet

The desktop app has all of Qollab Studio's pages, not only QDAW: the landing page, Learn and the course, Q Builder, Q Amp, the gear room, the studio builder and the jam room, the decks, the speaker plans, the Eurorack builder and the Tour. Your work is kept on your computer. What needs the internet stays online only: signing in, friends, parties, a live set's listen link and the shared seshes.

<details><summary>More</summary>

- The page list is `apps/fm-daw/pages.ts`, read by both `vite.config.ts` (the web) and `vite.desktop.config.ts`, so a new page reaches both. The desktop build writes a `_redirects` file (`DESKTOP_REDIRECTS`): `/desk` and `/sesh/<name>` are the DAW and `/paths` goes to the front door, as the Worker does online. The window opens on the DAW at `/`.
- Build it with `bun run desktop:build` in `apps/fm-daw`. The test is `test/desktop-pages.test.ts`, which serves those pages through the desktop host's own asset server.
- The web and the desktop app carry one version: `package.json`'s number and the commit (`apps/fm-daw/version.ts`). It is the last line of the logo menu, and `/version.json` on either. The desktop app asks the live site for its own when the menu first opens, and says **The web is newer** with a link to the downloads.
- To release both from one commit: change the number in `package.json` (and `bun.lock`), deploy the web, then tag that commit `fm-daw-v<number>`. A tag that names another number fails its build.
- The hourly run builds the desktop app on both Macs and both Linuxes, plays Test Tone through the CLAP and VST3 hosts there, and starts the finished file (`scripts/desktop-smoke.ts`).

</details>

### Sat at an instrument, you have QDAW's controls

In a studio, sitting down puts you on a track of the room's QDAW sesh, and the dock now has QDAW's own controls for it: **Play**, **Rec**, **BPM**, and your track's name in its colour with **M** and **S**. **Open synth** (Tab) opens the track's editor with the dock beside it. **Open in QDAW** opens the whole desk on the track you sat at, and **Back to the room** puts you back in the same seat. The one thing the room adds is **Stand up** (Space), and you are walking in 3D again. A sesh you opened on the desk has **Walk in** at the top left.

<details><summary>More</summary>

- The buttons are `apps/fm-daw/src/ui/Transport.tsx`, used by both the desk (`src/ui/App.tsx`) and the dock (`src/studio/daw-strip.tsx`), so a change to one is a change to both. At the kit, M and S are every drum at once.
- What the leader lets you do holds here too: without edit, Rec and BPM are off; without mix, M and S are.
- On a phone the dock stands on the touch keyboard, with the wheels and the octave buttons above it.
- `?track=<n>` on QDAW's page opens it on that track.
- The tests are `test/studio-screen.test.ts`, `test/jam-touch.test.ts`, `test/jam-record-journey.test.ts` and `test/jam-take.test.ts`.

</details>

### Qollab Studio: Build, pick a room and walk in

The Studio lane is now called **Build**, and it opens like a game's level select. Press a room's picture, switch its drums, keys, bass, guitar, mic or decks on or off, and press **Go**: you are standing in it. The ready-made rooms and the setups you saved are side by side. **Save** keeps what you picked, on your account when you are signed in. Anyone you invite walks into the same room. A setup you saved has **Take it live**: one press makes an event with that gear and gives you the link to send.

<details><summary>More</summary>

- It is on the landing page (**Pick your room** in the Build lane), on the level select's Build page, and first on the Green Room's **Build** tab. That tab took in the old Studio tab, so your tools and the things you made are under it.
- What you add stands on clear floor, never in a wall, on another instrument or in the doorway. In a small room with no space left, it says so.
- The picker is `apps/fm-daw/src/build-start.ts`; what goes in a room is `outfit` in `src/studio/setup.ts`, on the studio builder's own edits. A setup is saved as a design, so Stage Builder opens it too. The lane's id is still `studio`, so old links work. The test is `test/build-start-journey.test.ts`.
- **Take it live** needs an eqosys sign-in. The doors open when you walk in, so a guest who is early waits. If it stops half way it says so, and pressing again finishes the same event. It is in `apps/fm-daw/src/studio/take-live.ts`, and the test is `test/take-live-journey.test.ts`.

</details>

### QDAW: just record

For someone who wants only the DAW. QDAW's Start card asks what you play: **Guitar or mic**, **Synth** or **MIDI keyboard**. One press turns the sound on and puts you on a free track, ready to record. A guitar's input opens and you hear it through the track's amp. A synth plays on the letter keys, and a MIDI keyboard plays as soon as it is plugged in. R records. Every desk is a shared sesh, so **Copy the link** brings friends in to play along live. The landing page's **Just record** row (and the Studio level's) opens a new sesh with that pick ready.

<details><summary>More</summary>

- The picks and the track choice are `apps/fm-daw/src/quick-start.ts`: the first synth track with no notes, no audio and no plugin (a guitar takes the last one, and is named Guitar), so a take never lands over the groove. With no free track, the selected one.
- `/desk?play=guitar` (or `synth`, `midi`) carries the pick through the Worker's new-sesh redirect and puts that button first. `fmdaw.quick("synth")` presses one; `fmdaw.state().quick` reads which. The test is `test/quick-start.test.ts`.

</details>

### QDAW: add a track, pick an instrument

**Add a track**, under the track list, asks what you are adding. **MIDI** gives you a piano you can play at once, on the keys on screen, your letter keys or a MIDI keyboard, with every instrument listed under it. **Audio** opens a mic or a guitar, and **Audio file** brings in a sound you have. The **Instrument** button by a track's name opens the same list, and changing the instrument keeps the notes. The list is by family, with a search: **All** (the sound bank, the recorded grand piano and your plugins), **Mine** (ones you kept with **Keep this one**: in this browser, and signed in, on your account, so they are on your other computers) and **In this sesh** (what people shared here, and what is on the other tracks). In Mine, the people button shares an instrument with the sesh you are in. It stays in that sesh for the next song too. Press it again to take it out: a track that already plays it keeps its sound. Nothing you keep is shared until you press it, and a share is for that one sesh.

<details><summary>More</summary>

- A sesh has a fixed set of tracks, so a new one is the next synth track with no notes, no audio and no plugin. With none left it says so.
- The rules are `apps/fm-daw/src/instrument-pick.ts`, the panel `src/ui/AddTrack.tsx`, and Mine `src/ui/my-instruments.ts` (a `src/ui/kept-list.ts`, as saved pedalboards and amps are). The account keeps 24. What a sesh shares is `src/shared-instruments.ts`, kept by its World beside the groove: up to 64, added by anyone who may edit, taken out by whoever shared it or a leader. Families come from each sound's `group` in `src/sounds.ts`: a new family shows up by itself. The tests are `test/add-track-journey.test.ts`, `test/shared-instruments-journey.test.ts` and `test/shared-instruments.test.ts`.

</details>

### QDAW: the mixer works on recordings, pedals and amps

A recording used to ignore its track's mixer, and a pedalboard or an amp ignored the track's Pan and Space. Now new work follows the whole mixer: the fader, Shape, Pan and Space. Your saved songs sound the same until you press **Use the mixer** on a track.

<details><summary>More</summary>

- **Your saved songs sound the same.** A track that already had a recording, pedals or an amp keeps its old sound, in the page and in a bounce.
- To move an old track over, pick it and press **Use the mixer**, over the grid. Undo brings the old sound back. The button shows only on tracks that need it.
- A new recording is quieter than before when its fader is down. Turn the fader up for more.
- The fader and Shape come before the pedals and the amp, as they do for a synth, so a lower fader also drives the amp less.
- In a shared sesh, everyone hears the same after they reload the page.
- The rule is one mark on the track (`mixed` in `apps/fm-daw/src/project.ts`), and the sound is `src/engine/take-strip.ts` for both the page and the bounce. `test/take-strip.test.ts` checks both.

</details>

### QDAW: stack as many amps and effects as you like

Every QDAW track has a **Stack**: amps and effects in a row, in any order, with no limit. Press **+** in any gap to add QAmps or a web plugin, before the amp, after it, or between two amps. Switch one off, move it, open it for its knobs, or take it off. A meter shows how hard your computer is working. It warns you past 100%, and still lets you add more.

<details><summary>More</summary>

- Notes, recorded audio and your live guitar all go through the stack, and a bounce plays it in the same order.
- Projects saved with one amp or one effect on a track open with it already in the stack.
- The 3D studio plays the whole stack too, for the track and for a guitar plugged into it. A web plugin from a site you haven't allowed is passed by there, and the status line says so: allow it in QDAW. The journey test is `apps/fm-daw/test/studio-stack-journey.test.ts`.
- A friend who doesn't have a track's plugin hears it from you, with the track's Shape, pan and Space reverb.
- Not yet: a desktop plugin's own sound (CLAP, VST3, Audio Units) skips the stack.
- Built in `apps/fm-daw/src/stack.ts`, `src/ui/stack-pump.ts` and `src/ui/StackPanel.tsx`; the journey test is `apps/fm-daw/test/stack-journey.test.ts`.

</details>

### QPedals and QAmps: your pedalboard and your amp, on any track

**QPedals** is a pedalboard you lay out yourself. Drag the pedals where you want them and run cables from jack to jack, in any order. **QAmps** is an amp head, a speaker cab and a microphone you slide across the speaker. Stack as many as you like on a QDAW track: pedals before the amp, inside it, or after it. Every pedal and amp is a real circuit being solved while you play.

<details><summary>More</summary>

- 23 pedals: fuzz, drive, compressor, wah, chorus, tape echo, spring reverb and more. Click a pedal for its knobs, or its footswitch to turn it off.
- **Exciter** and **Leveler**, two studio effects for any track: press **+**, then pick one under Studio effects. The Exciter adds new sparkle above the point you set with Tune. The Leveler is a light-driven compressor: it lets go of a short hit fast and a long phrase slowly, so a voice or a bass sits at one level. Both work on a pedalboard too.
- **Reel Echo** and **Hall**, two more studio effects in the same place. Reel Echo is a tape echo: its repeats cross from side to side, each one softer and darker, and **Age** makes the tape wobble more. Hall is a digital reverb, from a small room (**Decay** down) to a huge hall (Decay up). Both make a mono sound wide, and both go on ringing after the notes stop. Before an amp, or after one on the same board, they play in mono, because an amp hears one side.
- Pedals next to an amp are wired straight into it, so a boost really does push the amp harder.
- **Your own circuit:** a tscircuit board on Q Amp's bench goes on a pedalboard as a pedal, with a knob for each pot. It is saved in the song, so everyone in the sesh hears it.
- **A web plugin inside the amp:** open QAmps and add one after the preamp and before the power tubes, with pedalboards on either side of it.
- Save a pedalboard or an amp by name and put it on another track. Signed in, it's saved to your account: it is in the **+** menu on your other computers, and on a shelf in the Green Room. Signed out, it stays in this browser.
- **Amps & Pedals** on the landing page opens it. Q Amp's own page is still there for the lessons.
- The Exciter and the Leveler are in `packages/gear/src/circuit/outboard.ts`. They keep a stereo track's left and right apart, as every pedalboard with no amp on its track does, live and in the bounce; the Leveler turns both sides down together. A mono sound costs what it did, a stereo one twice that.
- Built in `apps/fm-daw/src/amp/pedals.ts`, `src/amp/stack-rig.ts`, `src/amp/own-circuit.ts`, `src/ui/PedalsWindow.tsx` and `src/ui/AmpWindow.tsx`; the journey tests are `apps/fm-daw/test/qpedals-journey.test.ts` and `qpedals-own-journey.test.ts`.

</details>

### QDAW: Perform, in three layers

Perform plays many tracks at once, and each control sits where it acts. On top, one stutter for the whole song, with its V B N M keys printed. Then a card per track: a pad labelled Wobble (up) and Bright (across), three studio knobs with their values (Tone, Space, Level), and a stutter for that track alone. At the bottom, a strip named for the selected track: a spring bend wheel, the wobble rate, the moves Rec kept and MIDI learn.

<details><summary>More</summary>

- On an FM voice the pad's across moves the track's low-pass, so it does something on every track (on an analog voice, the filter's cutoff).
- The knobs are the Mixer tab's mocha knobs (`src/room/desk.ts` geometry, `desk-knob.css`). **Tone** is flat at twelve o'clock: left makes the track darker, right makes it thinner.
- The bend wheel springs back to the middle on release; half its height is an octave.
- Built in `apps/fm-daw/src/ui/Perform.tsx`; the journey test is `apps/fm-daw/test/perform-columns-journey.test.ts`.

</details>

### QDAW: a sampled grand piano

A track's **Plays** menu has **Grand piano (sampled)**: a real grand piano, recorded, in place of an FM voice. It has three loudness layers, so a harder hit sounds brighter as well as louder, and two takes of each, so a note played twice doesn't play the same recording twice. The recordings stream in when you pick it, the middle layer first, so every key plays early. The track's strip, Shape, bounce and the sesh's live line work as they do for any web plugin.

<details><summary>More</summary>

- The voices are `apps/fm-daw/src/sampler/core.ts`: nearest root, nearest loaded layer, the other take than last time, retuned by playback speed with 4-point Hermite interpolation, 48 voices, a 0.25 s damper on key up. They run on the audio thread as a built-in Web Audio Module (`src/wam/sampler.ts`, `builtin:grand`), and in Bun for renders.
- The recordings are the Salamander Grand Piano V3 (Alexander Holm, CC BY 3.0, credited in `apps/fm-daw/SAMPLES.md`): 30 roots from A0 to C8, 180 files, about 130 MB. They're not in the repo: they sit in the `fm-daw-samples` R2 bucket, at `/samples/grand/<file>` (`src/worker.ts`), $0 a month inside R2's free tier. `scripts/grand-samples.ts` makes them (and `--upload` puts them in the bucket).
- `scripts/sampler-renders.ts` renders the same parts on the bank's FM keys and on the grand, down the same strip and mix chain. `scripts/sampler-check.ts <dir>` plays it in the real desk in Chrome from local files. The test is `test/sampler.test.ts`.

</details>

### QDAW: Warmth, a room and tape on every sound

QDAW's **Feel** panel has a new **Warmth** knob beside Squash. It puts the whole mix through a small room, tape warmth, a wider stereo image and a gentle bus compressor, so the sounds stop playing dry and plain. Each track's **Send** says how far back in the room it stands: a bass on Send 0 stays dry, a pad on 0.6 sits behind the rest. New projects start at 50%. Every sound in the synth bank now also gets brighter the harder you play it.

<details><summary>More</summary>

- The chain is `apps/fm-daw/src/engine/warmth.ts`, after either engine and before Squash and Space, live and in a bounce alike, so the Rust and TypeScript engines stay bit for bit the same. In order: a 4-line room (about 0.55 s) on the send bus, a soft lopsided saturator, the sides widened above 180 Hz and folded to mono below it, and a 2:1 soft-knee compressor with a little makeup. It ends in a limiter at the ceiling. At 0 it is off and costs nothing.
- A project keeps `warmth` only above 0. A project saved before it has none and plays as it did; turn the knob to add it.
- `bun apps/fm-daw/scripts/instrument-renders.ts <dir> [sound...]` renders every bank sound playing a phrase for its kind, and the demo groove, with Warmth off and on, and prints each one's peak, level and stereo width.
- The test is `test/warmth.test.ts`.

</details>

### QDAW: 808 and 909 drum machines

QDAW's **Kit** menu has three new kits: **808** (kick, snare, hat, clap, cowbell), **808 boom** (the two-second trap kick with an open hat) and **909** (kick, snare, hat, clap, ride). **Groove** has four beats to play them with: **Boom bap**, **Trap**, **Electro** and **Techno**. The synth sounds have **808 bass**, a ringing sine you play in tune, and **808 glide**, a driven sub that slides from note to note.

<details><summary>More</summary>

- The kits are `apps/fm-daw/src/drum-machines.ts`, made on the desk's own 4-op voice from the old machines' circuit numbers: an 808 kick near 49 Hz that rings for most of a second, a snare of two tones near 185 and 330 Hz, hats and cowbell from six square waves (205 to 800 Hz) high-passed, a clap of three bursts and a tail. The voice plays no samples, so these are synthesized, not recordings. A patch can now set the track's high-pass and low-pass (`locut`, `hicut` in `src/presets.ts`).
- `bun apps/fm-daw/scripts/drum-samples.ts <dir> [kit...]` renders every kit's hits and the 808 basses to one-shot WAVs and prints each one's pitch, ring time and brightness.
- **808 glide** uses the analog voice's sub, so it sounds an octave under the key you play.
- The test is in `test/drums.test.ts`.

</details>

### QDAW: 808 knobs on the 808 and 909 sounds

A drum track with an 808 or 909 drum has the old machine's knobs above its patch. The kick has **Tune**, **Decay** and **Tone** (the click). The snare has **Tune**, **Tone** and **Snappy**. The hats and the ride have **Decay** and **Tone**. **808 bass** has **Tune**, **Length** and **Drive**. **808 glide** has **Length**, **Glide** and **Drive**. Accent is the step's velocity (X in the groove). One move of a knob is one undo, also when you stop in the middle of a drag.

<details><summary>More</summary>

- The knobs are `apps/fm-daw/src/machine-knobs.ts`. A knob is not a new engine param. It reads one patch value and moves the values behind it together: Tune scales every operator's ratio, Decay scales the decays and releases. The patch editor below shows the values it set.
- A drum gets its knobs from its track's name, which the kit gives it. A bass gets its knobs when its patch still matches the loaded 808 bass or 808 glide, whatever the track is called.
- The FM voice cannot glide, so **808 bass** has no Glide. The analog voice plays the note's own pitch, so **808 glide** has no Tune.
- Each value a knob moves is its own undo step.
- The test is in `test/drums.test.ts`.

</details>

### QDAW: blown brass, and a glide on every voice

**Load a sound** has a **Brass** group: **Trumpets**, **Solo trumpet**, **French horns** and **Low brass**. Play harder and they get brighter, not just louder. Hold a note and the vibrato comes in. **Glide** now slides every kind of sound from one note to the next: a slur on brass, a slide on a string, a bend on an electric piano.

<details><summary>More</summary>

- **Brass** sits beside FM, Analog, String and Bar in the sound panel: how hard it's **Blown**, the **Bell** (trumpet to horn to low brass), the **Section** (a soloist to a group), a player an **Octave down**, and how a note starts (**Attack**, **Crack**, **Scoop**).
- It's a model, with no recordings: a lip buzz through a bell whose resonances stay put whatever note is played, with breath in time with the wave. Players in a section are apart by beats a second, so high notes don't wobble.
- Written twice, in `apps/fm-daw/src/engine/brass.ts` and `native/crates/fm_daw/src/brass.rs`, and the same to the sample (`test/engine.test.ts`).
- `bun apps/fm-daw/scripts/audition.ts <dir> [--shard i/n] [sound...]` renders every bank sound on one line to compare them: short notes, long notes, slides and a run.

</details>

### QDAW: plucked strings and struck bars

A track can be a plucked string or a struck bar as well as FM or analog: **String** and **Bar** beside FM and Analog in its sound panel. They ring the way the real ones do: a string starts bright and mellows, a bar's overtones die before its note, and every note is its own take. **Load a sound** has seven under **Plucked and struck**: **Nylon guitar**, **Steel guitar**, **Harp**, **Synth pluck**, **Marimba**, **Vibraphone** and **Glockenspiel**.

<details><summary>More</summary>

- Both are written twice, in `apps/fm-daw/src/engine/engine.ts` and `native/crates/fm_daw/src/lib.rs`, and play the same to the sample (`test/engine.test.ts`). They're written from the published designs (Karplus and Strong's plucked string as Jaffe and Smith extended it; modal resonators for the bar), with no code copied.
- They reuse the voice's knobs rather than add params (`MODE` in `src/engine/params.ts`): **Pick** or **Mallet** is how bright the hit is (it moves with velocity), **Top rings** sets nylon or steel, wood or metal, **Pick point** is where the string is plucked, the bar is **Tuned** (a marimba's) or **Free** (a glockenspiel's), and **Held** and **Let go** are how long it rings.
- The string's lowest note is about 23 Hz at 48 kHz.

</details>

### QDAW: sounds that drift, move and double like played ones

The keys, pads and leads no longer play every note exactly the same. Each note starts a few cents off and wanders a little, and its envelope runs a touch faster or slower. Pads, keys and leads that held still now open and close slowly. The analog poly, both electric pianos and the string machine play each key twice, a few cents apart, so one key sounds like a doubled part. The organs stay exact. Two new knobs on a patch's **Mix** row set it: **Drift** and **Stack**.

<details><summary>More</summary>

- Drift (param 63) and Stack (64) are in both engines, `apps/fm-daw/src/engine/engine.ts` and `native/crates/fm_daw`, and stay bit for bit the same. Drift is seeded per note from its own generator, so the noise's sounds are untouched. At 0 both play exactly as before, and a project saved before them loads at 0.
- Drift at full: up to 6 cents off, 3 more of wander at 0.1 to 0.33 Hz, the envelope 15% either way. Stack at full: two voices 20 cents either way, each at 75%, the second a quarter turn later so they never cancel. A stacked note takes two of the track's eight voices.
- The slow movement is the track's own LFO (a free sine under a third of a hertz on cutoff or FM depth), only on sounds whose LFO did nothing. The bank's amounts are `FEEL` in `src/sounds.ts`; the classic keys carry theirs in `src/studio/keys-voice.ts`.
- The tests are in `test/engine.test.ts`.

</details>

### Qollab Studio: one switch says what the letter keys do

On every page that plays notes, a switch beside You says what your computer's letter keys do. **Piano** is gold: the letters are notes, and the on-screen keys come up across the whole screen, up to seven octaves. Z and X move your letters along them. **Shortcuts** means they pick tools, and each tool shows its letter. Option+K (Alt+K on Windows) flips it.

<details><summary>More</summary>

- The switch is `mountKeyMode` in `apps/fm-daw/src/key-mode.ts`, on QDAW, the studio rooms (while you sit at an instrument), the gear room and the Eurorack builder. Each page reads `mode()` in its own key handler.
- In QDAW the piano roll's tool keys used to work only while the mouse was over the roll. Now they work anywhere, on Shortcuts.
- In the gear room the other side is **Walk**, and Z still flips it.
- The test is `test/key-mode-journey.test.ts`.

</details>

### Qollab Studio: chat has its own button in the room

Chat used to sit at the foot of the people panel. Now it has its own button beside it. On a computer, chat is a box at the bottom right, and the room plays on beside it. On a phone it slides up over half the screen, so you still see the show. Drag it up for all of it, or down to close it. While you type, it takes the whole screen above the keyboard. While chat is closed, a new message shows under the button for 4 seconds, then a count stays.

<details><summary>More</summary>

- `apps/fm-daw/src/studio/chat-box.ts` and `chat-box.css`. The lines are the room's own (`src/chat.ts`).
- QDAW mounts the same box (`src/ui/RoomChat.tsx`). There it also has your name at the top, and your profile keeps its height, and whether it is wide or open.
- Whoever opened the sesh first can delete a line for everyone, in both places. The line keeps its place, marked deleted.
- The people panel (`src/studio/social.ts`) keeps the room's link, who is here and your friends.
- `test/social-hear.test.ts` types on a phone and reads on a laptop, through the real World. `test/sesh-strip-journey.test.ts` does the same in QDAW.

</details>

### Qollab Studio: Home is small blocks on plates

Signed in, Home shows every app as a small block on its lane's plate, with your own places beside them and what to carry on with underneath. Learn, Build and Event each open on their journeys, step by step, such as World, Sound, Set and Show for your own festival.

<details><summary>More</summary>

- The plate is `plate()` in `apps/fm-daw/src/green-room.ts`. The journeys are `FLOWS` in `src/paths.ts`, the same list the signed-out door shows.
- The app column is narrower, and a small slider on top switches it between words and icons.
- The test is `test/green-room.test.ts`.

</details>

### QDAW: Notes, Quantize and Audio, and studio knobs on the mixer

QDAW's editor has three tabs over it. **Notes** is the piano roll: a note goes exactly where you put it. **Quantize** is the same roll with the grid showing, and every note you draw or move locks to it. **Audio** is the track's recorded sound as clips. Switching tabs never moves a note. A button on the roll stands it up, with the keys along the top and time running down. The Mixer's EQ, pan, gain and send controls are studio knobs. Zero is straight up: turn left to cut and right to boost. A double click sets a knob back to zero.

<details><summary>More</summary>

- The tabs are `EDIT_VIEWS` in `apps/fm-daw/src/ui/App.tsx`. The roll's `lock` and `vertical` are in `src/ui/PianoRoll.tsx`, and a Quantize note's end lands on a line through `drawNote(..., whole)` in `src/roll.ts`. The step grid is gone from the desk: the grid is now the Quantize view of the one roll.
- The knob is `knob` in `src/room/desk.ts`, styled by `src/room/desk-knob.css`, the same on the desk and in the gear room. A range input under each knob keeps the keys, the label and probes working.
- The test is `test/editor-views-journey.test.ts`.

</details>

### The face you make is the face in the room

The character maker and Qollab Studio's rooms show the same person. Pick a face shape, eyes, brows, a nose or a mouth, move a slider, and the 3D figure changes with it. The shapes are pushed far enough to see across a room. What the 3D body can't wear yet says **soon**.

<details><summary>More</summary>

- `avatarBody(avatar, seed)` in `packages/models/src/human.ts` builds the person: the maker (`picker.ts`), the rooms, the menu's crowd and the trailer all use it. The seed only sets how someone stands. The face and the eye colour come from the avatar.
- A face has an optional `cast` (`Cast`, same file): shares and centimetres past a measured face. A face with none is the mesh it always was, so other games' people don't change.
- At low graphics a room's floor lights the people only, not the walls or gear: `floorLight(renderer)` in the same file, set by `dress` in `apps/fm-daw/src/studio/look.ts`. Without it a dark band crosses every face, because all the lamps are overhead. The test is `apps/fm-daw/test/low-room-faces.test.ts`.
- `wearsAsIs(part, choice)` says what the body wears itself. Facial hair, glasses, blush and freckles show on the 2D card only. Skin colour never changes a shape.
- To look: `packages/models/scratch/humans/serve.ts`, then `__humans.view("heads")` and `__humans.cast([{ nose: "pointy" }, { nose: "wide" }])`. The tests are `packages/models/test/human.test.ts` and `apps/fm-daw/test/maker-and-room.test.ts`.

</details>

### Qollab people are painted, and never stand still

The people in Qollab Studio's rooms, the trailer and the menu are drawn like a comic over their real shapes: flat bands of light, cool violet shade, a warm line on skin where light turns, halftone in the dark and an ink line round them. Standing about, they breathe, look around and shift their weight.

<details><summary>More</summary>

- `paintedLook(h)` in `packages/models/src/human.ts` swaps in the painted material and adds the ink line (a second skinned mesh on the same bones). The bands go by how much of the light comes straight from a lamp, so they hold in a dim room and a bright one. Skin's light is also held to a range that follows how light the skin is, so the palest doesn't burn white under strong lamps and the darkest still shows a face in a dim room (#8647); hair and brows stop short of a dark skin's brightness. `paintedSkin(material)` puts the same skin on the studio's hands. The test is `apps/fm-daw/test/skin-light.test.ts`: every skin on offer, drawn from lights out to twenty times a room's light, and its face's pixels read back. Other apps' people (park hide and seek) keep the plain look unless they call it.
- `HEROES` in the same file has five heroic builds (lean and tall, slim, broad and burly, compact and wiry, heavy-set). Each is a `Build` with a `style`: numbers that push the measured body further, on the same mesh and joints. A build with no `style` is the body it always was. Fleet Commander's cast wear them (`apps/fleet-commander/src/story/crew.ts`), each in a stance and with the beard, scar or glasses their line in `wardrobe.json` names, and `bun run wardrobe lineup` shows them side by side. `cut` in a `style` also shapes the arm's muscles. The test is `packages/models/test/human-heroes.test.ts`.
- The idle life is in the walk (`Gait`) for every human: it fades out as the figure walks, crouches or sits, and it is seeded, so a still for a picture is the same each time. The test is `packages/models/test/human-alive.test.ts`.

</details>

### The Qollab Studio Tour: Quantum to stage

The Showcase is a set of pages that show Qollab Studio to someone new, one page for each thing it offers, with live demos inside. The first page, "Quantum to stage", goes from one electron to a band in a room in one scroll: the zoom from a pedal down to one electron, an electron drifting in a wire, an atom's shells, doped silicon, a PN junction you bias, a transistor that amplifies, a gain stage you turn up until it clips (Play to hear it), Q Dist block by block, and a speaker cone pushing air. Each stop says what you see and why it matters, and links to its lesson. The page ends with who it's for and "Walk in and play" into the studio. Open it from "Take the Tour" on the Learn board or Cmd+K on the landing page. Under the hero, a trailer zooms from one electron out to a player in the studio and on to a festival-size live stage at the Desert Gathering. Then the stage, the player and the crowd stay put while the ground turns under them like a lazy susan, through real national park ground (dunes, a canyon rim, a volcano's crater), and each place is bigger and wilder. It is scored with Qollab Studio's own instruments: tap Play to hear it.

<details><summary>More</summary>

- A Tour page is data, one file in `apps/fm-daw/src/tour/pages/<id>.ts` exporting `page: TourPage` (`src/tour/tour.ts`). The index finds the files with `import.meta.glob`, so a new page adds only its own file. One script (`src/tour/page.ts`) draws `/tour.html` (the index) and `/tour.html?page=<id>`.
- The demos are Learn's figures, placed by `src/learn/figure-host.ts` (shared with the lesson page): each loads when it comes on screen and is freed when it goes off. Sound plays only after a tap on a figure's Play.
- The trailer has two cuts: Zoom out (electron, atom, crystal, PN junction, diode, board, pedal, a guitarist in the studio with the apps and the clipped wave behind them, a festival-size live stage at the Desert Gathering: a roofed stage, line arrays, a big screen, beams, speaker walls and thousands in the crowd) and Zoom in (the guitarist down to the electron). A readout shows the view's real width, 100 pm to 60 m, in feet and inches too from the pedal up. The music adds one voice per layer over drones, swells at the studio and turns to a major key at the Desert Gathering. In Zoom out the camera lifts off the stage like a drone with a small wobble as the studio pulls away, hovers over the crowd on the drop, then flies over the crowd toward the stage; fireworks go off over the stage on the drop and on the closing chord. After the drop the ground turns three times (`LOCALES` in scenes.ts), each a place from `@rustybuns/terrain`'s park zones (the ground Skate Tech Park rides) with its own sky, floor and caption. Each turn raises more out of the floor: purple horn stacks and a second row of beams, then sculpted arrays and lasers, then more stacks and side beams, a bigger fireworks volley each time, and a crowd that jumps higher. The crowd up front wears the painted look. Zoom out's words are the owner's script. Nothing loads or sounds until Play is tapped.
- The trailer is code: one scene list (`src/tour/trailer/scenes.ts`) holds the layers, their widths, captions, lengths in beats and music cues. `src/tour/trailer/zoom.ts` draws any moment of a cut from it with the real models (the electron zoom figure's, packages/models' PN junction and gear, the studio's own figure with a guitar), and `src/tour/trailer/score.ts` writes the music from the same cues as a project that fm-daw's own engine renders offline. The score is the 1:49 one (#7643): each layer brings in a voice (`VOICES`), a horn takes up the theme, very wide strings and an airy build swell in the studio, and the Event opens into D major with a brass fanfare. It also opens in the desk as a song, `?song=trailer`, to play and change. `bun scripts/zoom-trailer.ts` renders both cuts to `public/tour/trailer/quantum-{out,in}.mp4` with posters (`--audio-only` writes just the scores to listen to first), stepping `/trailer.html?cut=out` (dev only) frame by frame in headless Chrome. Change a layer, rerun it: the picture and the music move together.
- The share card is `public/tour/share.png` (1200 × 630, the page's own hero). Each page sets its title and description when it loads. `window.qtour` (`bun run probe fm-daw /tour.html`) gives the page, its parts and figures. The journey test is `test/tour-journey.test.ts`.

</details>

### The Qollab Studio Tour: Every dimension

The Showcase page "Every dimension" plays one guitar riff and shows it five ways at once: the wave on a scope, its pitches as bars, the current through a distortion pedal's clipping diodes, a 3D room where a speaker pushes rings of air, and two avatars, you on guitar and a friend nodding to the beat. Each view has a switch. Turn up Drive and watch all five change on the same note; tap Play the riff to hear it. Below the hero, one stop goes deeper on each view with a Learn toy and a link to its lesson, and the page ends in the jam room.

<details><summary>More</summary>

- The page is `apps/fm-daw/src/tour/pages/every-dimension.ts`. The hero is the Learn figure `riff-five` (`src/learn/figures/riff-five.ts`): sixteen notes at 112 BPM through Q Dist's clipper, 1 kΩ into two 1N4148s solved with the solver's own diode. The sound is the same curve as a WaveShaper. Presets: `data-views` and `data-drive`.
- The room and avatars (`riff-room.ts`) load only when Room or Players is on. The bodies are the studio's own (`src/studio/figure.ts`). The journey test is `test/tour-every-dimension.test.ts`.

</details>

### The Qollab Studio Tour: Stack it

The Showcase page "Stack it" lets you wire a speaker stack and then stand in front of it. Pick a box, one to four of them, series or parallel, on the tube head or the rack amp. The load, the watts, each box's share, the power from the wall and the heat change as you wire it, and a wrong load goes quiet with a warning. Turn the master, slide where you stand from 1 m to 40 m, and tap Play the riff: the level at your spot, how late the sound arrives and how long your ears would last there change as you walk back. The stops between go through the speaker as a load, wiring a stack, the tube output stage, power amp classes, and rails and heat, each a Learn figure with its lesson. The page ends in the Event Planner.

<details><summary>More</summary>

- The page is `apps/fm-daw/src/tour/pages/stack-it.ts`. The hero and the last stop are the Learn figure `stack-stage` (`src/learn/figures/stack-stage.ts`). It builds on `stackLoad` from `stack-wiring.ts`, the gear package's own sums. The level is the catalog's sensitivity plus 10·log10 of each box's watts and of the box count, minus 20·log10 of the distance, held at maxSpl. The wall draw is the catalog's idle draw plus the speakers' watts over a typical efficiency (½ for the tube head, ⅘ for the rack amp). The 3D boxes and amps are `@rustybuns/models/gear`.
- Presets: `data-box`, `data-count`, `data-wiring`, `data-amp`, `data-master` and `data-stand`. `data-state` on the host reads them back. The journey test is `test/tour-stack-it.test.ts`.

</details>

### The Qollab Studio Tour: Decks

The Showcase page "Decks" shows how a DJ mix works, with two decks you drive on the page. Each deck plays one of the studio decks' demo tracks, and the beat finder hears 124 and 128 BPM. Both tracks scroll past one playhead with their beats marked, so you can see them drift apart. Move B's tempo fader, nudge it, or press Sync B to A, and the middle shows how many milliseconds apart the kicks land. Slide the crossfader (Smooth or Cut), swap the lows and highs between decks, and jump on B's hot cues at bars 1, 5 and 9 without losing the beat. Nothing plays until you tap Play the decks. The page ends in the decks' guided "Mix two tracks" lesson.

<details><summary>More</summary>

- The page is `apps/fm-daw/src/tour/pages/decks.ts`. Every demo is the Learn figure `deck-mix` (`src/learn/figures/deck-mix.ts`), built on the decks' own parts: `demoTrack`, `detectGrid` (scanned at 48 kHz, where its 10 ms hops come out whole), `syncRate`, `phaseJump`, `snap`, `crossfade` and the mixer's `BANDS` and `bandDb` shelves. The tempo fader is a playback rate, so the pitch moves with it, as on a turntable.
- Presets: `data-show` (all, tempo, match, xf, eq, cue), `data-pitch`, `data-sync`, `data-xf`, `data-curve`, `data-a-low` and `data-b-low`. `data-state` reads them back, and `data-apart` gives B's beat against A's in ms. The journey test is `test/tour-decks.test.ts`.

</details>

### Tour: Why it sounds like that

A Tour page about an amp's voice: soft and hard clipping, the tone stack, and the tube output stage. For each one you bend a curve with a knob, then hear it on a real tube amp. The amp is Q Amp's own Q Brit 3 or Q Triple head, worked out sample by sample: a guitar riff goes through its tubes, tone stack, power tubes and cabinet. Tap Play, turn Gain, and the held note grows corners and its overtones climb. Turn Bass, Mid or Treble and the bars bend the way the tone curve did. Turn up Master at low gain and the level stops climbing as the power tubes run out of swing. It ends with "Open Q Amp". Open it at `/tour.html?page=why-it-sounds` or from the Tour's index.

<details><summary>More</summary>

- The page is `apps/fm-daw/src/tour/pages/why-it-sounds.ts`. Its curves are the lessons' figures (`clip-hard-soft`, `clip-compare`, `tone-bend`, `tube-push-pull`).
- The new figure `amp-hear` (`src/learn/figures/amp-hear.ts`) runs the riff (`circuit/riff.ts`) through `headRig` in a worker (`amp-bake-worker.ts`, shapes in `amp-bake.ts`). A bake takes about 1.5 s, the newest turn wins, and a new bake crossfades into the loop while it plays. Presets: `data-knobs="gain|tone|master"`, `data-head`, and a number for each knob.
- The journey test is `test/tour-why-it-sounds.test.ts`.

</details>

### The Qollab Studio Tour: Build the pedal you played

The Showcase page "Build the pedal you played" starts with Q Dist as a pedal on the floor: two knobs, an LED and a footswitch, with a scope of the guitar going in and the sound coming out. Tap Play the riff, stomp it on and off, and turn Drive up until the tops go flat. Then the page opens the same pedal: its schematic turning into a netlist and a board, the signal traced block by block, the copper laid net by net, the parts list lit on the board, the factory files drawn one command at a time, and a meter checking the board before power. It ends in Q Builder, where you can change Q Dist and download its kit.

<details><summary>More</summary>

- The page is `apps/fm-daw/src/tour/pages/build-the-pedal.ts`. Two new Learn figures: `pedal-play` (`src/learn/figures/pedal-play.ts`), riff-five's riff through Q Dist's gain, diodes, one-pole tone (R5, C3) and log Level pot, or straight through in bypass, with presets `data-on`, `data-drive` and `data-level`; and `pedal-parts` (`pedal-parts.ts`), the kit's own `bom.csv` read as Q Builder's build sheet reads it, with preset `data-kind`.
- The journey test is `test/tour-build-the-pedal.test.ts`.

</details>

### Q Amp: Analyse any pedal

Every pedal on Q Amp's floor, and the bench pedal, has an Analyse button above it. It opens four plots of that pedal, with its knob as you set it and your part changes in. The frequency response shows the gain and phase from 20 Hz to 20 kHz. On a pedal with an LFO or an envelope (Q Phase, Q Vibe, Q Trem, Q Envelope, Q Squeeze) it draws three gain lines, at rest, halfway and at full sweep, from pale to deep clay, so you can see the notch or the peak move. The transfer curve plots the output against the input for a 5 V swing, so you can see where it clips and how hard. The harmonics plot shows the first ten harmonics of a 1 kHz tone at a level you pick, and its THD. The last plot shows THD against input level, so you can see where the pedal starts to break up. Turn the pedal's knob while the panel is open and the plots update. The amp's tile has the button too: it plots the head's tone stack at its Bass, Mid and Treble, so you can see the mid scoop move as you turn them. The Learn lessons on the tone stack and on clipping link straight to the panel.

<details><summary>More</summary>

- The numbers are Q Amp's own circuit solver (`Circuit`, `@rustybuns/gear/circuit`), run on the pedal's netlist in a worker, never on the audio thread: `apps/fm-daw/src/circuit/analyse.ts`. The panel is `src/amp/analyse-panel.ts`, and the worker is `src/amp/analyse-worker.ts`. The messages are read through the guards in `src/amp/analyse-ask.ts`, and runs are cached by pedal, knob, parts and level.
- The response comes from a tiny click and the one second of echo after it. The transfer curve uses a slow sine in the pedal's passband, not a DC ramp, because every pedal is AC coupled. The input is read at the output's phase, so the curve is a line and not a loop. Pedals with an LFO or envelope (phase, vibe, trem, envelope, squeeze) are analysed with it held at rest. The response is also read at 0.5 and 1 of the sweep, each of the pedal's `mods` controls held still there through its own range and curve (`sweep` in `analyse.ts`, #7615). Each extra point costs about one more response, so there are three points, not five, to keep a run under twice the cost.
- The amp tile's ask (`pedal: "amp"`) carries the head and its three tone knobs, and the worker builds `toneStack` with that head's caps and slope resistor. The rest of the head (tubes, power stage, cab) isn't in it.
- Deep link: `/amp.html?analyse=<id>` opens the panel on load, for a pedal id, `bench` or `amp` (#7582).
- Probe handle: `qamp.analyse("dist")` (or `"amp"`) opens the panel and returns what it drew. `qamp.analysed()` reads the panel. The tests are `test/analyse.test.ts` (the tone stack's mid scoop, the amp tile's ask, Q Dist's ±0.6 V clipping, the guards, and Q Phase's notch moving across its sweep) and `test/amp-analyse-journey.test.ts`.

</details>

### Pedals that look like real stomp boxes

Every pedal in Qollab Studio is built like a die-cast stomp box. The case has rounded corners and slightly sloped sides, and sits on a bottom plate with a seam and rubber feet. On top is a chrome footswitch on its hex nut and an LED in a chrome ring. The jacks on each end have their own nuts, and there is a 9 V jack on the back. The knobs are fluted, with skirts and a white pointer line. Each pedal's name is printed on its lid. The paint has a finish: powder coat, hammertone (Q Comp, Q Sustain, Q Split), metal flake (Q Fuzz, Q Octave, Q Ring, Q Bucket) or gloss (Q Boost, Q Germ, Q Vibe), all under a clear coat. The chrome and the clear coat reflect two softboxes over a bench, so the metal looks like metal in any room. The pedals look like this on the gear room's pedal wall, on Q Amp's 3D stage board and on the studios' pedalboards. The collector's shelves in the pedal room get the same clear coat and chrome.

<details><summary>How it works</summary>

- The model is `stompbox()` in `packages/models/src/gear.ts`. Its look is `stompLook(colour, { finish, led })`, which makes one look per colour and finish; every pedal shares the same hardware materials. The knob is `stompKnob()`. The finish maps are normal maps made in code (`finishRelief`), tileable and the same on every run. The reflections are `stompReflections()`, a small half-float equirect map that three.js turns into a PMREM.
- The gear room uses it in `apps/fm-daw/src/room/models.ts`, which also prints the name (`nameDecal`). Q Amp's stage uses it in `src/amp/stage3d.ts`, and the studio pedalboard in `src/studio/look.ts`.
- Test: `packages/models/test/gear.test.ts` (the stompbox's size, jacks and footswitch; each finish's coat and the shared chrome).

</details>

### The Qollab Studio Tour: Wait, is that your robot?

The Showcase page "Wait, is that your robot?" is a jam with a robot drummer, a friend on bass and you. The robot is the desk's own drum machine: pick one of its six grooves and the beat and the tempo change. Tap Play with the band, then tap five pads along with it. Each tap is kept, and from the next time round the robot plays your phrase back, pulled onto its beat by the desk's own Quantize as hard as the Pull slider says. The picture shows each note where you played it and where the robot plays it, and the readout says how far off the beat it was before and after, in milliseconds. Every seat is a switch, so you can hear what each player adds. The stops go through the robot's grooves, the pull on a loose phrase someone already played, you and a friend without the robot, the studio's avatars in a 3D room, and the notes a robot plays as MIDI. The robot has no body in the room yet: a robot avatar look is #7544. The page ends at the desk.

<details><summary>More</summary>

- The page is `apps/fm-daw/src/tour/pages/your-robot.ts`. The hero and three stops are the Learn figure `bot-jam` (`src/learn/figures/bot-jam.ts`). Its band is `bot-band.ts`: the demo beat with a groove from `drums.ts` on its drums, rendered one loop a seat by the desk's engine (`TsEngine` through `renderProject`) in a worker (`bot-jam-worker.ts`), so the page doesn't stall. Your notes are a guitar-like tone; the playback uses `quantizeNote` from `quantize.ts`.
- Presets: `data-seats`, `data-groove`, `data-pull`, `data-grid` and `data-demo`. `data-state` on the host reads them back with the count of kept notes, and `data-band` says `off`, `baking` or `on`. The journey test is `test/tour-your-robot.test.ts`.

</details>

### The Qollab Studio Tour: One account, every room.

The Showcase page "One account, every room." is a map of every place in Qollab Studio you can walk into: each app and each How it works path, as doors under Learn, Build and Event. Tap a door to read what's behind it and open it. Play the map walks every door with a note each. Most doors open signed out. The two rooms you share with other people, the Playground and The Event, show a lock, and Show signed in opens both at once, as one eqosys sign-in does. Next, the Green Room's column is shown on a phone and a laptop: open or star an app on one, and the other follows, because the layout is kept on your account. Then the page walks into a jam (the 3D room), a lesson (the amp, heard as you turn its gain) and an event (a stack on a stage). It ends at the landing page.

<details><summary>More</summary>

- The page is `apps/fm-daw/src/tour/pages/one-account.ts`. The map is the Learn figure `room-map` (`src/learn/figures/room-map.ts`): its doors are `PATHS` and `HOW_IT_WORKS` from `src/paths.ts`, each app with its Green Room rune (`src/runes.ts`), and the locks are each path's `signIn`. Show signed in is a demo: it does not sign you in. Presets: `data-lane="all|learn|studio|event|locked"` and `data-signed="1"`. The host's `data-signed` and `data-picked` read the state back.
- The column is the Learn figure `green-column` (`src/learn/figures/green-column.ts`), on the Green Room's own `appsIn`, `opened`, `starred` and `layoutOf` (`src/green-room-layout.ts`). The trip between the two screens stays in the page; the real one goes through `/layout`. Presets: `data-mode="open|star"` and `data-start`. The host's `data-recent` and `data-favorites` read the state back.
- The jam, lesson and event stops reuse `riff-five`, `amp-hear` and `stack-stage`. The journey test is `test/tour-one-account.test.ts`.

</details>

### The Qollab Studio Tour: What is a sound?

The Showcase page "What is a sound?" follows a sound from the air into a computer and back out. A speaker cone pushes the air into waves. A microphone turns the air into a voltage, and a speaker turns it back. Your ear hears loudness in steps of ten. A converter measures the sound many times a second and rounds each measurement to a level. At the top, tap Play the riff and you hear a guitar riff stored as 48,000 numbers a second at 16 bits. Drag Sample rate and Bits down and it turns harsh, out of tune, then gritty. Later stops let you hear too few bits on their own, and smoothing the steps on the way back out. It ends in the Explore sound lessons. Open it at `/tour.html?page=what-is-a-sound` or from the Tour's index.

<details><summary>More</summary>

- The page is `apps/fm-daw/src/tour/pages/what-is-a-sound.ts`. Its other demos are the Explore toys `toy-air`, `toy-mic` and `toy-loud`, and the adc-dac lesson's `sample-steps`.
- The new figure `sample-hear` (`src/learn/figures/sample-hear.ts`) samples Q Builder's dry riff (`circuit/riff.ts`) at 48,000 down to 1,000 a second with no filter in front, so high pitches fold down. It rounds each sample with the lesson's own `quantise` (16 bits down to 1) and holds it until the next. It can smooth the steps through three `rcIir` stages at 0.4 × the rate. A change crossfades into the loop while it plays. Presets: `data-rate`, `data-bits`, `data-smooth="on|off"`, `data-knobs` (a comma list of rate, bits, smooth).
- The journey test is `test/tour-what-is-a-sound.test.ts`.

</details>

### The Qollab Studio Tour: Built by a room full of agents

The Showcase page "Built by a room full of agents." shows how Qollab Studio is made: AI agents at desks, one pull request each, from the repo's real history. Watch the day the Tour was built on the office floor: a seat is taken when its PR opens, and the desk lights and drops onto main when it merges. Watch one real PR (#7546, the robot page) go green, check by check, until it merges at 9:39. Then see the engine under it all, the app on RustyBuns' packages on Bun and Vite, with real file counts. Drag the clock to any moment, or tap Hear it and the history plays as a tune: a tap for each PR that opens, a note for each check that passes, a chord for each merge. Then play what that PR shipped (the robot drummer) and the amp every room shares. The page ends at the public repo.

<details><summary>More</summary>

- The page is `apps/fm-daw/src/tour/pages/room-of-agents.ts`. Its new Learn figure is `agent-floor` (`src/learn/figures/agent-floor.ts`). It holds a snapshot of the Tour PRs (workers, branches, open and merge times, lines, files) and #7546's check timings, read from GitHub on 2026-12-08, and the stack's file counts from `git ls-files` that day. Refresh them there when they get stale. Two stops are other figures: `bot-jam` and `amp-hear`.
- Presets: `data-view="floor|checks|stack"` and `data-at` (the clock, 0 to 1). `data-state` reads `<view> <done>/<all>`. The journey test is `test/tour-room-of-agents.test.ts`.

</details>

### The Qollab Studio Tour: Practice room

The Showcase page "Practice room." is four friends in one room from four places for an hour, with the jam room's shared clock shown live. You make the room, so your computer keeps the beat. Three friends walk in from across town, two cities over and over the sea, and each one's computer clock starts seconds off. You watch their pings travel and their error fall to a few milliseconds. Then a bar of clicks counts you in and the band plays. You pick how you hear the others: a loop late (on the beat, one loop behind), at the desk (the whole band lined up 150 ms behind) or as it comes (the far friend late). With the shared clock off, each friend counts from their own computer's time and the count-in lights scatter. The stops go through the invite link, joining, the count-in with and without the clock, the three ways to listen, and the studio's 3D room. The page ends in a practice room of your own, with no sign-in.

<details><summary>More</summary>

- The page is `apps/fm-daw/src/tour/pages/practice-room.ts`. The hero and four stops are the Learn figure `jam-clock` (`src/learn/figures/jam-clock.ts`). Each friend runs a real `Clock` from `src/clock.ts` that pings yours over a pretend network (each place has its own trip time and wobble). How you hear them is `playAt`, `LISTENS` and `DESK_MS` from the same file. The seats and the hour are the guest tier's (`src/tiers.ts`), the count-in is `COUNT_IN` (`src/studio/jam-take.ts`), and the link is the door's own `roomId` and `inviteLink` (`src/studio/door.ts`). The last stop is `riff-five`.
- Presets: `data-step` (`invite`, `join` or `play`), `data-listen` and `data-clock="off"`. `data-state` on the host reads back the step, the listening mode, the clock and the people in. `data-clock` says `alone`, `settling` or `settled`. The journey test is `test/tour-practice-room.test.ts`.

</details>

### The Qollab Studio Tour: Bedroom to the big stage

The Showcase page "Bedroom to the big stage" plays one song in four of the studio's rooms: a small carpeted room for a bedroom, the live room, the TV sound stage and an open-air festival field. Tap Play the song and switch rooms while it plays. You see the room from above with the band, the speakers, the crowd and you, plus bars for how long the room keeps ringing. Slide where you stand and how many people are in. Indoors the walls hold the level up wherever you stand. Outside there are no walls, so you hear only the stacks, and the level falls 6 dB each time you double the distance. A crowd soaks up sound, so a full room rings shorter, and you hear them talk. The live room, sound stage and festival stops each link into that room in the studio. The last stop is "Stack it"'s stage, for how loud it is at the back. The page ends in the studio builder.

<details><summary>More</summary>

- The page is `apps/fm-daw/src/tour/pages/bedroom-to-stage.ts`. Every room stop is the new Learn figure `room-hear` (`src/learn/figures/room-hear.ts`).
- The song is `bot-jam`'s band: the desk's drum machine and the demo bass line, rendered by the desk's engine in `bot-jam-worker.ts`. The rooms are `src/studio/rooms` (desk concert, live room, sound stage, Desert Gathering). How each one rings is `studio/sound.ts` (`acoustics`, `impulse`), the same impulse response the jam room plays.
- The speakers are the gear list's (`fill-8-powered`, `top-12-powered`, `top-15-passive`, the horn stack's `stack-mid-high` over `horn-sub-21`). Their sensitivity and watts set the level; their low and high cut set the band you hear.
- The direct sound from each box is mixed against the room's sound, which is level everywhere (the room constant). Outdoors only the ground's share of the surface sends any sound back. People add the gear package's `PERSON_SABINS`, which shortens the ring. A crowd's talk is shaped noise at about 60 dB a person.
- Level steps play at half size (each real 2 dB as 1 dB), so the bedroom is still audible on a laptop.
- Presets: `data-room` (bedroom, live, stage, field), `data-stand`, `data-crowd` and `data-rooms`. `data-state` on the host reads back the room, where you stand and the crowd; `data-db`, `data-share` and `data-rt` read back the level, the room's share and the ring time. The journey test is `test/tour-bedroom-to-stage.test.ts`.

</details>

### The Qollab Studio Tour: Quantum, honestly.

The Showcase page "Quantum, honestly." is for the curious: the quantum rules under every pedal, each with a live picture and an honest "okay, but why?" answer. The hero is an electron at a wall it can't climb. Tap Listen and 400 electrons a second hit the wall, and each one that tunnels through is a click. Make the wall 0.5 nm thicker and the crackle drops to almost nothing, because the chance falls exponentially. The stops cover levels splitting into bands, the gap in a metal, silicon and diamond, why chips are silicon and not copper, tunnelling, and a Zener diode breaking down. The page ends at the energy bands lesson. Open it at `/tour.html?page=quantum-honestly` or from the Tour's index.

<details><summary>More</summary>

- The page is `apps/fm-daw/src/tour/pages/quantum-honestly.ts`. The stops are Learn figures that already exist: `level-splitting`, `band-diagram` (materials), `toy-conduct` and `avalanche`.
- The new figure is `tunnel-hear` (`src/learn/figures/tunnel-hear.ts`). It uses the exact chance for a square barrier, T = 1 / (1 + V₀² sinh²(κa) / (4E(V₀ − E))), for an electron with 1 eV. The wave is drawn by its size, which shrinks exponentially inside the wall. The picture fires five electrons a second, slowed down, and the note under it says so. The sound is a Poisson stream of short clicks at 400 × T a second, through `toySound`, so nothing plays before the tap.
- Presets: `data-width` (nm, 0.1 to 2) and `data-height` (eV above the electron, 0.2 to 5, default 1.12). `data-state` reads back `<width> <height> <chance>`. The journey test is `test/tour-quantum-honestly.test.ts`.

</details>

### The Qollab Studio Tour: The whole chain on one page

The Showcase page "The whole chain on one page" is the front door of the Tour: one zoomable map from a single electron to a crowd at a festival. It has eleven stops along the way: an electron, an atom, silicon, a junction, a transistor, a circuit, a board, a pedal, an amp and a stack, a room, and the crowd. Each stop holds every Tour page and every Learn lesson about that size of thing, and each one is a link. Drag the map, pinch it or use the buttons to zoom, and tap a stop's name to fly into it. Zoomed out, a stop shows its name and how many pages and lessons it holds. An electron runs along the path, and Play the chain makes a note at each stop as it passes. The note starts as a plain tone at the electron and grows richer up to the crowd, where a cheer joins in. Nothing plays before that tap. Below the map, five stops show the same chain live: the zoom down to one electron, the pedal you stomp, one riff seen five ways, a song in a bedroom and on a festival field, and every door one account opens. The page ends at "Quantum to stage". Open it at `/tour.html?page=whole-chain` or as the first card on the Tour's index.

<details><summary>More</summary>

- The page is `apps/fm-daw/src/tour/pages/whole-chain.ts` (order −1, so it comes first on the index). Its stops are figures that already exist: `electron-zoom`, `pedal-play`, `riff-five`, `room-hear` and `room-map`, each linking to the Tour page it comes from.
- The new figure is `chain-map` (`src/learn/figures/chain-map.ts`). Nothing on it is a hand-copied list. The Tour pages come from `TOUR` (the Tour's own `import.meta.glob`), and the lessons come from every `LEARN_PATHS` path (the set-up course, How it works and Explore). A page or lesson added later shows up by itself. `stopOf` places each one by the words in its title (counted three times) and its description, against each stop's word list. A short `PLACED` list covers the few titles that point two ways.
- Presets: `data-stop="<stop id>"` starts flown into that stop. The host's `data-zoom`, `data-stop`, `data-far` and `data-sound` give the state. A plain mouse wheel scrolls the page; Ctrl or a trackpad pinch zooms. The map's keys are + and −, the arrows and 0 (whole chain), and tabbing to a link flies to its stop.
- The journey test is `test/tour-whole-chain.test.ts`.

</details>

### Learn Explore: What's inside a part

Learn's first Explore track, for kids to high school: five short lessons, each built round one toy you play with. Push electrons round a loop of wire and light a lamp. Put copper, silicon or plastic between a battery's ends and see which lets electrons through. Warm silicon, or swap in phosphorus or boron, and watch electrons and holes get loose. Light an LED the right way round, then turn it round and it stays dark. Turn up a drive pedal's diodes on a guitar-like wave and hear it distort. Short words, no formulas, every picture that is not to scale says so, and each lesson ends with "Want the real version?", a link to the full lesson it is the young twin of. No account needed.

<details><summary>More</summary>

- An Explore lesson is data, typed by `ExploreLesson` (`apps/fm-daw/src/learn/explore.ts`), one file each in `src/learn/explore/`. `EXPLORE_LESSONS` is the order each subject's Explore card shows them. The concept lessons' page (`src/learn/page.ts`) draws them: the toy, 3 to 6 steps each with a picture, Try it on a real tool, the real version.
- The toys are `src/learn/figures/toy-*.ts` on the shared figure frame, with big buttons and real sliders (`toy-kit.ts`). The LED and the clipper are worked out by Q Amp's own circuit solver. A step can start any figure with presets (`set`, its data attributes).
- The journey test is `test/explore-journey.test.ts`. The other three tracks are #7421, #7422 and #7423.

</details>

### Learn Explore: Circuits

Learn's second Explore track: six short lessons on circuits, each with a toy. Give a lamp a steady push or a swinging one, and see which way the electrons go and which way current is counted. Pick a resistor and read the meter. Read its value off its colour stripes, every stripe named in words above it (for anyone who can't tell red from brown), with the whole colour code chart under it. Put two lamps in a row or side by side. Fill a capacitor and empty it again, at the real speed for its parts. Turn a tone up 10 dB at a time and hear it, with the power drawn as squares ten times bigger each step. Make a speaker's cone move, and hear the click of a steady push and the buzz of a swinging one. Each ends with "Want the real version?", a link to the Electrical engineering lesson it is the young twin of.

<details><summary>More</summary>

- The lessons are `apps/fm-daw/src/learn/explore/{push-flow,resistor,row-side,capacitor,decibels,speaker}.ts`, on the `explore-ee` card, and their toys are `toy-swing`, `toy-resist`, `toy-lamps`, `toy-fill`, `toy-loud` and `toy-buzz`. Lamps, wires, batteries, flowing electrons, traces and the Play button come from `toy-kit.ts`.
- The tone and the buzz start only on a click, peak at 0.3 or less, and close their audio when the page leaves.
- The colour code chart is the `colour-code` figure (`src/learn/figures/colour-code.ts`), the resistor lesson's last step: an E24 value from 1 Ω to 10 MΩ, 4 or 5 bands (a beige carbon-film body or a blue metal-film one), and a tolerance. The bands come from `bandsFor` and `readBands` in `apps/fm-daw/src/circuit/colour-code.ts`, which the electron zoom's 3D resistor paints from too.
- The journey test (`test/explore-journey.test.ts`) walks back to the board, opens the Circuits card and plays the resistor toy.

</details>

### Learn Explore: Make a board

Learn's Explore track for making boards, for kids to high school: six short lessons on Q Dist, our real distortion pedal board. Pick a net and see which pins it joins, then the copper that really joins them. Lay the board's own copper one net at a time and watch the dashed "still to join" lines go. Show the top or bottom copper, turn the board over and find its vias. Take the board apart into the files a factory gets: the outline, each copper layer and the holes. Heat a solder joint past its melting point and watch the solder flow round the leg, then set solid. The soldering lesson starts with the safety lines, and it explains rather than sends anyone to an iron. Then test the board with the power off: put a meter's two probes on two pads and it beeps when copper joins them, and a blob of solder across two pads makes 9 V to ground beep where it never should. Each lesson ends with a Try it in Q Builder and "Want the real version?", a link to its Computer engineering lesson. No account needed.

<details><summary>More</summary>

- The lessons are `src/learn/explore/schematic.ts`, `route.ts`, `layers.ts`, `fab.ts`, `solder.ts` and `test.ts` in `apps/fm-daw`, on the `explore-boards` card. Their toys are `toy-nets`, `toy-route`, `toy-layers`, `toy-films`, `toy-melt` and `toy-beep`. The five board toys draw Q Dist's kit files through the board lessons' reader (`q-dist.ts`), with `boardView` in `toy-kit.ts`.
- The journey test walks the first lesson from the card: `test/explore-journey.test.ts`.

</details>

### Learn Explore: Make it loud

Learn's sound and signals track for kids to high school: five short lessons, each with a toy you can hear. Watch a speaker cone push air into waves while each bit of air only rocks in place, and change the pitch and the size. Follow a sound into a microphone, along the cable as a signal, and out of a speaker, then pull the cable out. Turn the gain up until the wave is cut off. Hear mains hum ride on a guitar note, and break the ground loop. Put a filter on a buzzy note and watch which pitches it turns down. A sound plays only after you press Play, fades in and out, stays quiet and has a Stop. Each lesson ends with "Want the real version?". No account needed.

<details><summary>More</summary>

- The lessons are `apps/fm-daw/src/learn/explore/{sound,mic,gain,hum,filter}.ts` on the `explore-setup` card. Their toys are `src/learn/figures/toy-{air,mic,gain,hum,filter}.ts`.
- `toy-kit.ts` has what they share: `toySound` (silent until pressed, fades so nothing clicks, never above slice 1's level, closes its AudioContext on dispose), `trace` (a scope's memory, so a change comes in at one end and moves along instead of jumping), `airDots` and `toneWave`.
- The hum lesson shows the `ground-loop` figure in plain mode: no example cut sizes.

</details>

### Learn how it works: What is an electron?

Learn's Solid-state physics path starts with "What is an electron?". It opens on a zoom that plays by itself and that you can scrub: a guitar pedal, its board, a diode, the silicon crystal, one atom, then one electron's cloud, with the size of the view at each stop. The pedal, the board, the diode (cut open, its N and P halves showing), the crystal and the atom are the same models the other Learn lessons use. Then it says the ideas in plain words, shows the maths, works an example (how slowly electrons drift in a wire) and gives a short problem set with folded answers. It ends with a check in Q Builder and two links: "Why does that happen?" and "Where is it in our gear?".

<details><summary>More</summary>

- A concept lesson is data, one file in `apps/fm-daw/src/learn/lessons/`, typed by `ConceptLesson` (`src/learn/concept.ts`). One page draws any of them (`/learn.html?lesson=<id>`), and each one is a normal lesson card in its path's "How it works" group. Finishing it ticks it on the board. The course's "N of 18 done" doesn't count it.
- Menus, the board and the door read only each lesson's head (`src/learn/heads.ts`, written from the bodies by `bun scripts/learn-heads.ts`); the lesson page loads its one body by `import()` (#7441), so no other page downloads a lesson's text. The production build ends on `bun scripts/learn-split-check.ts`, which fails it when a lesson has no chunk of its own or its text sits in what a page loads up front or in the Worker; the Worker names the door and the Green Room's apps without `src/paths.ts`, so it carries no lesson (#7456).
- Figures are a registry (`src/learn/figures/`): each loads when it comes on screen, is freed when it goes off, and draws one still frame for prefers-reduced-motion. three.js loads only for a 3D figure. Formulas are native MathML from a small helper of ours (`src/learn/math.ts`).
- A "Why does that happen?" link to a lesson that isn't built yet says "coming soon", and becomes a link when that lesson's file is added. The journey test is `test/concept-lesson-journey.test.ts`.

</details>

### Learn how it works: Circuit basics, first half

Learn's Electrical engineering path has four lessons on circuit basics: Voltage and current, Ohm's law and power, Series, parallel and the voltage divider, and Decibels. Each one opens on a picture you can play with: charge going round a loop that you turn from DC to AC, a wire you stretch, thin or heat while the current and the heat change, a volume pot that shrinks a wave and gets loaded by the next input, and a ladder from a whisper to a PA stack, where each rung is ten times the power. Then come the plain words, the maths, a worked example with numbers from real gear, problems with folded answers and one check in Q Builder.

<details><summary>More</summary>

- The lessons are `src/learn/lessons/voltage-current.ts`, `ohms-law.ts`, `series-parallel.ts` and `decibels.ts`. Each "Why does that happen?" goes one stop down: to the electron, to bands, and twice to Ohm's law.
- The figures are `src/learn/figures/loop-flow.ts`, `stretch-wire.ts`, `divider-pot.ts` and `db-ladder.ts`. They sit on Learn's shared figure frame (`figure-ui.ts`, through a thin `ee-kit.ts`) and share their maths (`ee-maths.ts`, checked by `test/ee-maths.test.ts`).
- Each simplification is stated in the lesson: a speaker as an 8 Ω resistor, a pickup as a 7 kΩ resistance, an LED's drop as a fixed 2.0 V, lumped circuits at audio frequencies, and "+10 dB sounds about twice as loud" as a rule of thumb.

</details>

### Learn how it works: Circuit basics, second half

Learn's Electrical engineering path goes on with three lessons: Capacitors and RC filters, Inductors, reactance and impedance, and Ground, ground loops and hum. Each opens on a picture you can play with: a capacitor filling through a resistor to 63 % in one RC, then smoothing a bright guitar wave as you turn R; a coil whose field grows, collapses and pushes back, then a pickup and its cable as a peak that slides down as the cable gets longer; and an amp and a desk whose ground loop lights up and hums on a scope until you break it the safe way. Each has the plain words, the maths, a worked example on our own gear (Q Dist's 100 nF into 1 MΩ, a 2.5 H pickup, a 0.1 Ω shield), problems with folded answers and one check in Q Builder or on Q Amp's board.

<details><summary>More</summary>

- The lessons are `src/learn/lessons/capacitors-rc.ts`, `inductors-impedance.ts` and `ground-hum.ts`; the figures `src/learn/figures/rc-charge.ts`, `coil-resonance.ts` and `ground-loop.ts`, on the shared figure frame, with their maths in `circuit-maths.ts` (checked by `test/circuit-maths.test.ts`). Capacitors and RC also uses the shared `rc-filter` figure.
- Each simplification is stated where it is made: the pickup as 2.5 H with 7 kΩ of wire and no eddy losses (so its peak is taller than a real one's), the cable left out of the load sum, a closed ground loop of about 1 Ω against a lift's 1 kΩ.
- Ground and hum says plainly to never cut or lift the mains safety earth; every fix it shows is on the signal side.

</details>

### Learn how it works: power amps, heat, the tube output stage and the speaker

Learn's Electrical engineering path ends at the speaker with four lessons: Power amp classes (A, B, AB and D, and how much of the supply's power each turns to heat), Supply rails, heat and heatsinks (rails with headroom, class B's worst heat at part volume, a heatsink chosen with thermal resistances, and sag), The tube output stage and its transformer (push-pull, the turns ratio, and why a tube amp must never run without a load) and The speaker as a load (its impedance curve, cabs in series and parallel, matching the tap, and load boxes). Each one opens on a picture you can play with: one sine wave carried by the output devices of each class with a meter of watts out against watts of heat, heat flowing from a transistor's silicon to the air with the temperature at each step, two power tubes pulling in turn on a transformer, and a speaker's impedance swept from 20 Hz to 20 kHz. The worked examples use our gear's numbers: the 100 W head, Q Amp's 450 V supply and 2150 Ω plate load, and the speaker plans' drivers.

<details><summary>More</summary>

- The lessons are `src/learn/lessons/power-amp-classes.ts`, `rails-heat.ts`, `tube-output-stage.ts` and `speaker-load.ts`. Each "Why does that happen?" goes one stop down: to how a transistor amplifies, to Ohm's law, to how a tube amplifies, and to a coil's impedance.
- The figures are `src/learn/figures/power-classes.ts`, `heat-chain.ts`, `tube-push-pull.ts` and `speaker-impedance.ts`, on the shared figure frame (`figure-ui.ts`). Their maths is `amp-maths.ts`, checked by `test/amp-maths.test.ts`.
- Each simplification is stated: ideal stages (so the efficiencies are "at best"), an illustrative class D loss model, typical θjc and θcs, an ideal transformer, and an assumed Qms and voice-coil inductance for the drivers. The tube lesson says plainly that a tube amp holds lethal voltages and that it is not a repair guide.

</details>

### Learn how it works: wire a stack, the load an amp channel sees

The Speakers stop on Run the show, for crew: Wire a stack (`/learn.html?lesson=wire-a-stack`). You pick a passive box from our gear list (the 8 Ω guitar cab and 15" top, the 16 Ω horn, the 4 Ω 18" sub, the 8/3 Ω triple 21" sub), one to four of them, wire them in series or in parallel on the tube head (taps for 8 Ω and 4 Ω) or one channel of the rack amp (a 2 Ω floor), and see the load the channel sees, whether it is under the floor or matches a tap, whether our gear can cable it, the watts the channel gives and the watts each box gets against its rating. The current runs along the wires, faster where more flows. The worked example is the triple 21" sub linked twice (1.33 Ω, under the 2 Ω floor) against two in series (5.33 Ω, 600 W each). It sits in the Electrical engineering path after The speaker as a load; "Why does that happen?" goes down to The speaker as a load, and the check is on the Speakers page.

<details><summary>More</summary>

- The Crew flow's Speakers step on the door opens it, and the door's Learn landing lists it under Stops on the walks.
- The lesson is `src/learn/lessons/wire-a-stack.ts`, the figure `src/learn/figures/stack-wiring.ts` on the shared figure frame. Its sums are the gear package's own `series`, `parallel`, `ampWatts` and `minLoad` (the patch checker's), and `sinePower` from `amp-maths.ts` for the volts and amps on the cable: no new maths.
- Each simplification is stated where it is made: nominal ohms (not a box's real lowest impedance), the amp's watts between its ratings estimated on a straight line in 1/Z, and the cable's resistance left out. It says plainly that a load under the floor can overheat or shut down an amp and that a tube head must never run with no load.

</details>

### Learn how it works: atoms, bands, silicon and doping

The Solid-state physics path goes on from the electron with four lessons, each one stop above the last: atoms (shells, the Pauli principle, valence electrons, hydrogen's levels and the colour of a jump), bands (why many atoms make bands, metals, insulators and semiconductors, and why silicon's free electrons are rare but not zero), silicon (its four bonds, the diamond lattice, electron-hole pairs, and why most parts are silicon but a germanium fuzz still sounds different) and doping (N and P type, holes, n·p = n_i², and how one dopant in a million changes conductivity millions of times). Each opens on a picture you can play with: an atom you grow shell by shell, levels that split into bands as atoms come close, a silicon crystal you warm until bonds break, and a doped crystal whose spare electron or hole wanders.

<details><summary>More</summary>

- The lessons are `apps/fm-daw/src/learn/lessons/{atoms,bands,silicon,doping}.ts`. The 3D figures use `@rustybuns/models/atoms` (`atom`, `siliconCrystal`) on a small shared stage (`src/learn/figures/stage3d.ts`). Every number a figure prints comes from `src/learn/figures/physics-maths.ts`, the same numbers the worked steps compute by hand, tested in `test/physics-maths.test.ts`.
- Each lesson's check is on a real tool: the LED and germanium clipper swaps on Q Amp's drive pedal, the Q Germ fuzz's Warm knob, and the clipper net in Q Builder.

</details>

### Learn how it works: making the boards

Learn's Computer engineering path has four lessons on how a circuit becomes a board you can order. Each one runs on Q Dist's own board files. "From a schematic to a netlist" moves every pin from the schematic, to its line in the netlist, to its real pad, with one net lit the whole way. "Placing the parts and routing the copper" sends the signal through the board's copper and sizes a trace for a current you pick. "Ground planes and the way current comes back" shows the return current in the plane: it spreads at low frequency, follows the trace at high frequency, and goes round a slot. "The files a board house needs" reads the board's Gerbers and drill file one command at a time and draws as it reads.

<details><summary>More</summary>

- The figures read the kit in `apps/fm-daw/circuits/q-dist/` (`src/learn/figures/board-data.ts`): pads and copper from `pcb.svg`, the outline from `Edge_Cuts.gbr`, the netlist from `q-dist.circuit.json` through the simulator's own guards. They draw the Gerbers with Q Builder's reader (`src/kit/gerber.ts`). A board's layer stack in 3D (`@rustybuns/models/cutaways`) is a step figure in two of the lessons.
- The maths is in `src/learn/figures/board-maths.ts`: IPC-2221's trace width rule of thumb, a copper sheet's resistance, and how a return current spreads. `test/board-lessons.test.ts` checks it, and checks that Q Dist's copper joins exactly the nets of its netlist.
- Q Dist's board passes a typical low-cost fab: 0.3 mm vias in 0.6 mm pads (a 0.15 mm ring), and C7, its 100 nF, 2.8 mm from U1's V+ pin. `scripts/pcb.ts` fails any pedal or wall board with a smaller via or a pedal chip whose 100 nF is more than 5 mm away (#7394); the other kits are regenerated one board at a time (#7499). The lessons say what the first layout got wrong.

</details>

### Learn how it works: from a bare board to a note

Five more lessons end Learn's Computer engineering path, from a bare board to Q Keys playing a note. "Soldering: how metal joins metal" shows a good joint and a cold one side by side as the iron heats them, with the safety lines first. "Testing a board before and after power" puts a meter's probes on Q Dist's real board, net by net: continuity with the power off, then the voltage each net must show on 9 V. "A microcontroller: a computer on one chip" shows the clock, the program, a pin's two transistors and a key matrix scanned row by row, with the ghost key that diodes stop. "From a smooth voltage to numbers and back" samples a tone into steps: drag the sample rate and the bits, and push a tone past half the rate to hear it fold down. "Firmware: from a key press to a note" follows one press through the bounce, the scan, the debounce and the MIDI wire to Q Keys' gate.

<details><summary>More</summary>

- The numbers are worked in `src/learn/figures/boards-b-maths.ts` and checked by `test/learn-boards-b-maths.test.ts`: Q Dist's first-power voltages and current (D3's drop from the sim's Schottky model, the TL071's typical 1.4 mA), a pad's heat, an LED's resistor, a converter's step and best SNR, an alias, and Q Keys' firmware sums (the same integer maths as `firmware/keys/keys.c`).
- Q Keys has no key matrix and no USB: it gets MIDI on a DIN-style opto input and is programmed over UPDI. The lessons say so, and mark the keyboard in the matrix and firmware figures as an example one.

</details>

### Learn how it works: MIDI, what travels on the wire

One more stop after Firmware on the Computer engineering path. "MIDI: what travels on the wire" opens on one message drawn bit by bit: pick a note-on, a note-off, running status, a clock, start, stop, a song position or a clock landing inside a note-on, and watch each byte's start bit, eight bits smallest first and stop bit go by, with what Q Keys does with it. Then the current loop through Q Keys' own opto input and why it is light, status and data bytes, channels, running status, real-time bytes, the clock at 24 a beat and song position, each worked on Q Keys' real parts and firmware.

<details><summary>More</summary>

- The numbers are in `apps/fm-daw/src/learn/figures/midi-maths.ts`, checked by `test/learn-midi-maths.test.ts`: 32 µs a bit, 320 µs a byte, at most 1 041 three-byte messages a second, about 5.30 mA in the loop (the sender's two 220 Ω and the LED's 1.5 V are typical values, said so), 20.83 ms a clock at 120 bpm, the ATtiny1614's baud register of 2 560.
- The check is in the gear room: Q Keys' Clock into Q Steps, counting steps for each Div setting.

</details>

### Learn how it works: transistors, tubes and clipping

Solid-state physics has four more lessons: "How does a transistor amplify?" (the BJT), "How does a field switch a current?" (the FET), "How does a vacuum tube amplify?" and "Why do tubes and transistors distort differently?". Each opens on a picture you can move. A transistor cut open pours electrons from emitter to collector as you turn up the base current. A MOSFET's channel lights up as the gate passes its threshold. A tube's cathode boils off electrons that the grid steers to the plate, and they stop when you cut the heater. One sine goes through a tube stage and a transistor stage side by side, with each one's harmonics as bars. Each lesson has worked numbers from our own gear and a check on Q Amp or Q Builder.

<details><summary>More</summary>

- The lessons are `bjt`, `fet`, `tube` and `soft-hard-clipping` in `apps/fm-daw/src/learn/lessons/`. Their figures are in `src/learn/figures/` (`bjt-flow`, `fet-channel`, `tube-emission`, `clip-compare`), on packages/models' cut-away transistor and tube.
- The numbers in the figures come from our circuit solver (`@rustybuns/gear/circuit`, in `figures/physics-c.ts`): its 2N3904-like transistor, its 12AX7, and the BJT lesson's common-emitter stage. The test is `test/learn-physics-c.test.ts`.

</details>

### Learn how it works: the PN junction, the diode's drop and breakdown

Three Solid-state physics lessons answer "why does a pedal clip?" one layer at a time. "The PN junction" opens on N and P silicon sliding together: the electrons and holes cross and cancel, and the fixed ions they leave build the field that stops them. It works out the built-in voltage (about 0.72 V) and the depletion width. "Why a diode drops 0.6 V" zooms into Q Dist's clipping diode in 3D while a wave pushes on it, and shows the cut move as you swap silicon, germanium, a red LED or a Schottky. "Leakage, breakdown and heat" turns the voltage up on a 12 V Zener until one fast carrier knocks loose two, then four. It sizes a Zener's resistor from a 9 V battery and explains why heat makes diodes conduct more.

<details><summary>More</summary>

- The lessons are `apps/fm-daw/src/learn/lessons/{pn-junction,diode-drop,breakdown}.ts`, and their wonder figures are `junction-form`, `diode-clip` (`@rustybuns/models/cutaways` `diode`) and `avalanche`. They reuse `iv-curve`, `band-diagram` and `junction-bias` as step figures.
- The clipper's wave comes from Q Amp's own circuit solver (`@rustybuns/gear/circuit` `Circuit`), with the same diode constants as the pedal. The rest of the maths (Vbi, W, leakage growth, Miller's multiplication, the Zener's resistor, and the toy junction that grows and then holds) is in `src/learn/figures/physics-b-maths.ts`, tested in `test/physics-b-maths.test.ts`.

</details>

### Hear a Schottky in Q Dist and Q Drive

The clipping diodes of Q Dist and Q Drive take a Schottky now, next to silicon, germanium, a red LED and a MOSFET. It cuts lowest of them all: about 0.22 V with 4 V in, against silicon's 0.64 V. So the diode-drop lesson's fourth diode is one you can play.

<details><summary>More</summary>

- The part is a B5819W (`SCHOTTKY_JUNCTION` in `apps/fm-daw/src/circuit/tscircuit.ts`, the one the sound wall's gate diode uses too). It is `schottky` in `CLIPPERS` (`src/circuit/circuits.ts`), so the board view's socket menu, the kit's `bom.csv` and a remade board's part number all carry it. `qamp.swap("D1", "schottky")` does it from a probe.
- `test/clipper-swaps.test.ts` solves Q Dist's clipper with each swap part and checks where it cuts.

</details>

### Slow op-amps slew like their datasheets

An op-amp chip now has a top speed, its slew rate, from the maker's datasheet: an LM308 swings 0.3 V a microsecond, a JRC4558 1, a TL072 13. Pushed harder than that, a slow chip's output ramps instead of following: a loud 10 kHz sine through an LM308 comes out a triangle, the edge that makes its distortion sound the way it does. A TL072 or NE5532 is too fast to slew in the audio band, so they sound as they did.

<details><summary>More</summary>

- `OPAMPS` in `packages/gear/src/circuit/mna.ts` has `slew` (V/µs) for every chip. Under `SLEW_AUDIBLE` (2 V/µs) the op-amp's input stage is `Imax·tanh(gm·vd/Imax)`, `Imax = SR·C0`, as a Newton port beside the linear stamp; the Rust solver (`apps/fm-daw/native/crates/q_amp/src/solver.rs`) does the same.
- `apps/fm-daw/test/opamp-chips.test.ts` puts the 10 kHz sine through each; the rust/ts parity test in `test/circuit.test.ts` plays an LM308 driven into its rails.

</details>

### Hear a Zener's breakdown in Q Dist and Q Drive

The clipping diodes of Q Dist and Q Drive take a Zener pair too: two 2.7 V Zeners back to back in each socket. One breaks down while the other conducts forward, so the cut sits at about 3.2 V with 4 V in, just under the op-amp's own 4 V. It is the breakdown lesson's Zener, in a pedal you can play.

<details><summary>More</summary>

- The circuit solver (`packages/gear/src/circuit/mna.ts`) has a Zener now: a "D" part with `bv` (and `pair` for two back to back). It is built from the solver's offset diode, so the Newton loop has no new code and a board without a Zener plays and costs the same as before. A pair is two ports, not four: two junctions in series with the same current are one junction. The costs are on #7403.
- The part is a BZB84-C2V7 dual Zener (`DIODE_PARTS` in `apps/fm-daw/src/circuit/tscircuit.ts`), `zener` in `CLIPPERS`. `qamp.swap("D1", "zener")` does it from a probe. The Rust solver has no Zener yet: `encodeNetlist` says so.
- `packages/gear/test/zener.test.ts` clamps a Zener and a pair in a divider; `test/clipper-swaps.test.ts` checks the swap's cut and that stock Q Dist and Q Drive play as they did.

</details>

### Swap the op-amp in Q Dist, Q Drive, Q Fuzz and Q Boost

The op-amp on these pedals' boards is a socket now, like the clipping diodes. Pick a TL071 (stock), TL072, JRC4558, LM308, NE5532 or OPA2134, and the pedal plays that chip's gain and bandwidth. An LM308 at full Drive in Q Dist is darker: about 1.6 dB down at 3.6 kHz. Your chip goes into the kit's parts list and Q Builder's remade board.

<details><summary>More</summary>

- `CHIPS`, `chipChoices` and `chipPick` are in `apps/fm-daw/src/circuit/circuits.ts`. `swapOptions` returns `chips`, and `BoardOptions.chips` in `src/circuit/tscircuit.ts` gives an op-amp its chip. The chips' numbers are gear's `OPAMPS`.
- The pedals' socket is a single (TL071 pinout), so the LM308 goes in as it is. A dual goes in on a dual-to-single DIP-8 adapter, and the kit's `bom.csv` says so. A board that uses both units of a dual is never offered a single. The effects' boards have no op-amp socket: their kits use one TL074 quad.
- The DIP-8 parts you order are `DIP8` in `src/kit/parts.ts`. `qamp.swap("U1", "LM308")` puts one in. `test/kit.test.ts` checks the sound, the remake and the kit.

</details>

### Learn how it works: op-amps, buffers, tone stacks, clipping and the pedal floor

The Electrical engineering path reaches the gear you play, with five lessons: what an op-amp does, why pedals have buffers and how gain adds up, how a tone stack shapes the sound, where a pedal clips and why it sounds the way it does, and why the order of pedals matters. Each opens on a picture you can play with. An op-amp is a seesaw with a huge lever: its feedback holds the two inputs level while the output wave grows. A pickup sags under a load and goes dull on a long cable, then stands back up behind a buffer. Q Brit 3's tone stack bends under its real Bass, Mid and Treble knobs. One sine rises into Q Dist's diodes and Q Drive's, hard against soft, with the harmonics beside each. And Q Dist's blocks light up in turn, with the wave after each. The worked examples use our own boards' part values: Q Dist's gain of 100, its diodes' 0.64 V, the tone stack's 11.7 dB scoop, and 3.32 mA for each of our pedals.

<details><summary>More</summary>

- The lessons are `op-amp`, `buffers-gain`, `tone-stack`, `clipping` and `pedal-floor` in `apps/fm-daw/src/learn/lessons/`. Each "Why does that happen?" goes one stop down: to the transistor, the op-amp, the RC filter, the diode's drop and clipping.
- The figures are `opamp-seesaw`, `buffer-load`, `tone-bend`, `clip-hard-soft` and `pedal-flow` in `src/learn/figures/`, on the shared frame (`figure-ui.ts`, with `pedal-ui.ts`). Their numbers come from our circuit solver running the boards Q Amp plays (`hardClip` and `overdrive` in `src/circuit/circuits.ts`) and the heads' tone stack, in `figures/pedal-maths.ts`, with the op-amp constants the solver exports. The test is `test/pedal-maths.test.ts`.
- Each simplification is stated in the lesson: the solver's ±4 V rails (a TL071 on 9 V gets about ±3 V), a pickup as Q Amp's 7 kΩ and 2.5 H (`src/amp/pickup.ts`, with its 150 pF of winding and jack) and the guitar's 250 kΩ pots across it, a buffer's 100 Ω out, the tone stack driven from 0 Ω, and the TL071's typical 1.4 mA.

</details>

### See what we are doing, and pick one

In Mythic Masters, the Book's first page now sorts everything you can do into five kinds: Story, Rivals, Side, Hunt and Catch. Tap one, and the line on the trail and the mark on the map point at it. Tap a creature you do not have, and you start to track it. The hunt starts where you stand and goes to the nearest one. At each sign you see its footprints and something it left. Each sign is closer to the creature than the last, and makes the ring on your map smaller. If you meet the creature inside the ring, it is a little easier to bind. When you bind it, the Book says the hunt is done.

<details><summary>More</summary>

- Each line says what to do, where it is, how far off it is and what you get. The nearest come first. When you finish something, the Book says in one line what that opened.
- `src/quests.ts` reads the list from the save and keeps no copy of any quest's state. `src/world/tracks.ts` holds the hunts: a real den, up to three signs and a ring that goes round every den it could still be. The dens include the creatures that live beside the trail. The words are in `content/quests.json`. Agents use `mythicMasters.doing`.
- In the Pine Barrens the Second Opinion now turn up right after your first won fight.

</details>

### Tools of the road

In Mythic Masters, you now carry two tools that change where you can go. Wren's lamp lights itself after dark. It shows marks on the ground that point back to the lit paths, and the wild ones keep back a little. The canoe is yours after you carry it over the portage. Walk into a lake or a slow river, and you paddle across it.

<details><summary>More</summary>

You do not press a key to use a tool, and thus it works the same on a keyboard, a phone and a gamepad. Wren gives you the lamp after the first quest of the Lamplighters. If your saved journey already has the quest or the portage behind it, you get the tool the next time you walk. The words are in `content/tools.json`. Agents read `mythicMasters.world.state().tools`.

</details>

### Evenings beside the trail

In Mythic Masters, eight small stories now wait beside the trail. Two are short and start just after the first stone: a lost dog called Biscuit, and a tea table with no one at it. When you find Biscuit he is sitting by the road, with a tuft of grey fur in his mouth. The other six take about five minutes each. You watch for odd lights from a fire tower. You flood a cranberry bog. You settle a feud, rebuild a wooden hodag for a fair, and carry a canoe on your head. You also ride a slow steam train up a mountain, and fight a snallygaster on its flatcar. Each story leaves something behind that stays on your map.

<details><summary>More</summary>

A story opens when you reach its part of the trail. A gold mark on the map shows where it starts, and the line under the region's name says what to do next. Some steps have an order, some wait for dark, and five of the stories have a fight. A lost fight waits for you to try again. The words are in `content/evenings.json`. Agents use `mythicMasters.evenings`.

</details>

### People and odd things on the road

In Mythic Masters, three con artists called the Second Opinion wait for you once in every region. In the first one, they turn up as soon as you win a fight. One says the Earth is hollow, one says it is flat, and one says there is no Earth. They want the Book for their show. The three look different, dress up for each show, and move and turn to look at you. Between the stones you also find 42 chance meetings, and your answers come back to you later on the road.

<details><summary>More</summary>

Each time the Second Opinion come back, they have a new disguise and a worse vehicle, and they remember how the last fight went. In the last region they help you. The meetings are small things beside the path: a ringing phone box with a cut wire, two raccoons with one pie, footprints that join yours. Some come only at night, and some give you ink. The words are in `content/second-opinion.json` and `content/chance.json`. Agents use `mythicMasters.road`.

</details>

### The Book speaks up while you walk

After you have walked a while, the Book has something to say. Its wheel at the foot of the screen lights up, and nothing covers your walk. Open the Book and it writes the line in its Journal, under what the two of you said before. Sometimes it says where to go next. Sometimes it is only hungry for more creatures. It never speaks close to a fight or a story scene, and it never pauses the game.

<details><summary>More</summary>

- Mythic Masters decides when with a pure, seeded scheduler (`src/chatter.ts`). It counts the steps walked and speaks only in a dead zone, with buffers around a fight, a beast close by, a story beat, an arrival and a lookout. There is a minimum gap and a soft maximum. `murmur` in `src/main.ts` writes each line in the Journal and calls you to it: trail chatter only lights the wheel and keeps the newest line, and its word on something you did (a clue, a shut lair, someone on the road) throbs it. The lines are in `content/chatter.json`. Settings > Controls > Book chatter sets it to often, normal, rare or off.

</details>

### The owner calls one event for everyone playing

The owner of Mythic Masters can call a legend up like a game master: pick the legend, the region and the time from the Cmd+K menu. Every open page warns its player first, then brings it up at the same moment. Nobody else sees the menu entry, and the server refuses anyone else who tries.

<details><summary>More</summary>

- One small Durable Object (`src/edge/event.ts`) holds the next event and the last 50 calls. The Worker checks the eqosys token and that the account is in `OWNERS`, a setting of the deploy. With no `OWNERS`, nobody may call.
- A page asks `/event` once a minute while it is on screen (`src/net/event.ts`) and counts down on the server's clock. "Now" lands 75 seconds later, so every page has asked by then.
- Of two calls at once, one lands. The other gets a 409 with what is there now.

</details>

### The Book teaches one thing at a time

The first time something matters, the Book shows one short card about it: walking and running, the corner map, lit fires, the bog-light curtain, water and gorges, then moving and facing in a fight, the attack and the heavy, guarding, binding a worn-down beast, and what happens when your lead falls. Later it explains the line-up, sighting boards and letting a cryptid go. Each card shows once per journey. "Show me" rings the key or button, or turns the camera to the keeper. On a phone it rings the touch control instead: the move stick or the matching button. A step with nothing on screen to ring shows no "Show me". The Book's Guides chapter lists every step and shows any you have seen again.

<details><summary>More</summary>

- Mythic Masters keeps the steps in `content/guides.json` (checked by `GuideBook`) and picks the step with a pure `due` in `src/guides.ts`. The steps the journey has seen are on the save (`Journey.guides`). A card waits while the first fight's coach is up, and it holds the chatter off while you read. Settings > Controls > Book's guides turns them off.

</details>

### Towns that fit their region

Each region's sighting-board towns are built from that region's own buildings. The Pine Barrens keep the gas station, the diner and the motel. A hollow has a company store, a union hall and a boarding house. The north woods have an outfitter, a logging-camp cookhouse and a bunkhouse. The Pacific coast has a bait shop, a chowder house and a ferry office. The Great Lakes have a tackle shop, a lighthouse keeper's kitchen and a boathouse. The desert has a rock shop, a roadside cafe and a motor court. The bayou has bait and ice, a crawfish shack and a dance hall. The Ozarks have a general store, a fiddle hall and a float outfitter. From the street, each row has its own colours and roofs, and each building has a lit sign with a picture of what it is: a fuel pump, a plate with a fork and knife, a bed, a hook. The lighthouse stands on its own base against the keeper's kitchen, and docks reach out behind, on the water side. Everyone inside talks the way people there do.

<details><summary>More</summary>

- Mythic Masters keeps one building kit per region in `src/world/town-kits.ts`: the rooms, the furniture, the board, where the staff stand, and the look of the fronts. The room names and the staff's lines are in `content/towns.json`. The factions' rumours are passed on by whoever holds the same job in that town. A test walks every kit's floor and checks that the board, every person and the door can be reached. The camera follows you out through a wall, and whatever would stand between it and you there isn't drawn (`clearSight` in `src/world/town-view.ts`).

</details>

### A city in every region

Each of the first eight regions has one city beside its trail, and you can see its landmark over the trees before you reach the gate. Quillpoint is a boardwalk harbour under a big wheel. Black Damp is a coal town so steep that a cable car climbs past the houses. Boomchain floats at its edges on chained logs. Highwalk hangs between giant trees. Cold Harbour is a stone port with a lighthouse at the end of its wall. Last Chance is one long desert road of neon: old cars on the verge, sand blowing over the asphalt, mesas past the last shop, and a concrete dinosaur where the road gives out. Belle Perdue stands on legs in the bayou beside a lit paddle steamer. Echo Bluff is built over a show cave. Walk in through the gate and six people have something to tell you: a doctor, an editor, a barkeep, someone fishing, a kid and a stranger. Other people walk the streets and stop to talk. After dark the shutters close, the lamps and windows come on, fewer people are out, and all six stand somewhere else and say something else.

<details><summary>More</summary>

- Mythic Masters lays each city out in `src/world/city-plans.ts`, as floors, buildings and things on a plan in metres. `src/world/cities.ts` has the walking, the six and the passers-by, with no drawing in it. The names and lines are in `content/cities.json`. A test walks every plan from the gate to each of the six, by day and by night. A shop's awning isn't drawn while it is between the camera and you (`src/world/sight.ts`, shared with the towns).
- `src/world/people.ts` dresses the shared human from `packages/models` by role. The towns and the society lodges use the same people.

</details>

### Beasts that walk their own way

An ape-like beast walks like an ape: low on bent knees, pitched forward, rolling side to side, its arms hanging to the ground ahead and swinging with its steps. The agropelter's long arms flop and trail like rubber hoses. A four-legged beast walks one foot at a time, trots on the diagonals when it speeds up, and gallops faster still. Each moves like the animal its legend draws on: a dog trots light and springy, a cat slinks low, a horse walks level with its head up, a heavy beast rolls onto each leg and rocks as it stands, and a dragon swings its spine side to side, its belly low. They fight that way too: a cat gathers low and pounces, a horse rears to strike down, a heavy beast's weight carries on past its blow and it gets up slowly, and a dragon's tail whips round against its bite. The jackalope and the wolpertinger bound like hares. Two-legged beasts move one of three ways: an upright one walks like a person, its shoulders turning against its hips and its arms swinging; a frog-like hopper pushes off and lands on both feet at once and springs from a deep crouch; and a long-legged one strides pitched forward and rears up to kick. Winged beasts beat their wings their own way: a bat-winged one fast and deep, folding close on the upstroke; a bird steadily; the roc slowly, each stroke heaving its body up. Legless beasts crawl: a serpent in side-to-side waves, a worm stretching long and bunching short, the Lambton worm in folds. The six-legged ushi-oni walks on two tripods, three feet down at a time.

<details><summary>More</summary>

- Four-legged kinds (`QUADS`, `quadOf` in `src/beasts.ts`): canine, feline, hoofed, heavy and sprawl, each a walk (`Gait`) and a stand (`Idle`: breath depth, a slow weight rock, hips settled). Every four-footed beast has one except the trout on legs and the two hopping hares.

- Strikes and hits per kind (`Strike`, `Hit` in `QUADS`, `strikeOf`, `hitOf`): how deep the wind-up coils, how far the front rears, the lunge, the spine's swing, the overshoot, and the tail's follow-through (a loose spring that swings against the wind-up and whips back past rest, every beast); a blow's flinch, shove and sink, the landing's squash, and the time to get up after a stun. The hares bound (`FOOTFALL.bound`, `bounds`).

- Two-legged kinds (`BIPEDS`, `bipedOf` in `src/beasts.ts`): upright, hopper and long-legged (`birdleg`), each a walk, a stand, a strike and a hit, checked beside Muybridge's man walking (plate 44), men boxing (340), kangaroo (752), ostrich (772) and goat (676). Every two-footed walker has one except the two apes; the flyers are their own family. Hoppers lift both feet on one beat.

- Winged, legless and six-legged kinds (`WINGED`, `LEGLESS`, `SIX` in `src/beasts.ts`): bat, bird and soarer each a wingbeat (`Flap`: rate, stroke, fold, heave) and a ground walk, checked beside Muybridge's pigeon (755), cockatoo (759) and vulture (765); serpentine, concertina and worm each a crawl (`Crawl`) on a clock run by the ground covered. Every beast has a kind but the apes, the jackalope and the fur-bearing trout. `bun scripts/bench.ts <ids> --fly` draws the strips; legless crawls from above.

- Footfall patterns (`FOOTFALL` in `src/beasts.ts`): walk, trot and gallop, each foot lifting at its own point on a stride clock, checked against Muybridge's lion (plate 722) and horse (plate 574). The pace follows speed per body height. Two-legged beasts alternate left and right; six legs alternate in two tripods, by row along each side.

- Mythic Masters keeps a table of gaits in `src/beasts.ts` (`gaitOf`), checked frame by frame against Muybridge's baboon walk (plate 747). The sasquatch and the agropelter walk as apes; every other beast keeps the plain walk. Only the drawn puppet changes; the fight sim doesn't.
- In Mythic Masters' open world, creatures ease after where they are told to walk (`src/world/walker3d.ts`): your line-up follows your path without jumps, turns in arcs, leans into slopes, and keeps each planted foot on its own patch of ground. `bun scripts/walk-smooth.ts` measures it for every beast.
- Those walks stand beside real motion plates (#8254): Muybridge's dog (704), elephant (733), man (1), kangaroo (752) and vulture (765), and Marey's lizard and adder (*Movement*, 1895, figs. 186 and 189). A walking creature keeps each foot down about 0.7 of the time, as they do. A leg whose rig gives it no joint of its own swings from the hip in one piece, a lizard bends toward the front foot that reaches, and a hopper's feet leave and land together. `feetDown` in `scripts/walk-smooth.ts` measures it.

</details>

### The road south opens, on foot, into the Valley of Mexico

In Mythic Masters, beating the Ozarks' mythic now opens a road south. You walk over the border into the Valley of Mexico: a high dry basin of maguey and red rock, with two snow volcanoes on the skyline and one of them smoking. It plays end to end. Twelve sections run from the stone warriors of Tula to the last spring under a dry lake, with two towns, a cave and fourteen tapes to find. The ahuizotl waits in the spring, the water beast with a hand on its tail that the Florentine Codex wrote down in the 1570s. Beat it, bind it, and it swims you over the gulf to the next ring of the world.

<details><summary>More</summary>

- The world after region 8 opens in rings, by who is in your line-up and never by level. The plan for regions 9 to 16 is `apps/mythic-masters/docs/ROAD-SOUTH.md`, with the list of what a new region needs.
- A road can wait on one region's mythic from whichever side you come: `WAITS` in `src/world/world.ts`. A save already standing in the valley can still walk there.
- The feathered serpent is sacred, so it is setting only. The nahual is a rumour you never find.
- An agent jumps to any section with `mythicMasters.journey.goTo(9, k)`.

</details>

### Secret society lodges behind small puzzles

In Mythic Masters, a secret society keeps a hidden lodge beside a landmark in every region. From outside it looks like nothing much: a boarded root cellar in the Pine Barrens, an old well in the hollows, an ice house on a north woods lake, a hollow stump in the rainforest, a boathouse on stilts by Niagara, a sundial in the desert, a tin-roofed oil shack in the bayou, a rail switch stand in the Ozarks. Each quest step points to the next region's lodge. Use the things around it in the order its carved sign shows, and it opens. Inside, the members each say a line. The first one you talk to gives you the society's token and a quest step. The Compendium keeps both in its Factions chapter.

<details><summary>More</summary>

Each society is a file, `content/society-<id>.json`, with its name, what it wants, its puzzle pieces and their order, the room's colours, its members' lines, its token and its quest step. A guard checks the file. It must use every piece once, keep the members at the back of the room, and have no faiths, temples or priests. `src/world/lodges.ts` is the pure logic and `src/world/lodge-view.ts` draws it. The room is a pocket like a town's. A new region's society is one more file. Agents use `world.lodges()`, `enterLodge(id)`, `standLodge(x, z)`, `leaveLodge()` and `state().lodge`.

</details>

### A studio's room card has tabs, and a look around before you walk in

A room's link opens on one card at the top left, so you see the room beside it. Its name is on top, then three tabs: Room (whose it is and who's here), People (copy the link, invite friends) and Setup (who can come in, and Build the room), which only the room's owner sees. Turn the tabs with a press, a drag, the wheel or a gamepad's bumpers. Enter, Look around and Leave stay under every tab. Look around puts the card away and takes the camera once round the room.

<details><summary>More</summary>

- `apps/fm-daw/src/studio/card-tabs.ts` is the tabs, `settings.ts` the Setup tab, `sweepOf` and `sweepPose` in `jam.ts` the camera's lap. It stays off the walls in every studio (`test/sweep.test.ts`).
- Room setup in the pause menu opens the card on Setup, and Room and invites opens it on People.
- On a phone held sideways, Enter, Look around and Leave stand beside the tabs.

</details>

### Build your room and watch it go up

On a room's Setup tab, the owner presses Build the room, and a model of the room fills the screen. Pick a place: the old room folds down, the new floor spreads out, its walls rise and its gear drops in. Lock it in, and the camera goes to the speakers, which stack up box by box as you pick a rig and what the tops sit on. Build it moves everyone in the room at once. Close it before that and nothing changes.

<details><summary>More</summary>

- `apps/fm-daw/src/studio/build-mode.ts` is the steps, `build-in.ts` the order the pieces arrive in, and `swap` in `build-view.ts` (the Stage Builder's own view) draws it.
- A room indoors has its own speakers, so Place is its only step.
- Drag the model to turn it. Arrow keys or a gamepad's bumpers turn the cards. With reduced motion on, a pick shows the room already built.

</details>

### The jam room's door loads as the panel that's coming

While the jam room works out who you are, the card already shows the panel you are about to get: a room's link shows that room's card, top left, with its name, and the bare door shows what this browser saw last time (sign in, or the lobby with as many room cards). Its headings and buttons are the real ones, waiting. Only the unknown parts are blocks: your name, your character, your rooms, who's in. A standing wave swings through each block, one a beat behind the next.

<details><summary>More</summary>

- `apps/fm-daw/src/studio/door-wait.ts` picks the panel (`waitFor`); `door()` in `main.ts` ends the wait and keeps what it showed.
- The wave moves only `transform`, so the compositor draws it. It stops with reduced motion.

</details>

### Plug in: add a sound, tap into one, or hook up MIDI

In a Qollab Studio room, the top bar has a **Plug in** button. It opens one panel with three choices. **Add an audio source** puts in your mic, your guitar or a line in. **Tap into a sound** takes the sound of another browser tab. **Hook up MIDI** lists the MIDI gear connected to your computer and says which instrument it plays.

<details><summary>More</summary>

- One sound goes in at a time. A new one takes the place of the one that is in. MIDI works at the same time as a sound.
- When a sound is in, the button is gold. The top of the panel shows its level, **Hear myself**, its settings and **Unplug**.
- **Choose the input and jack** opens the sound card picker. The mic, the guitar and the line in all use that choice.
- If something does not go in, the panel says why. A browser that cannot share a tab's sound or has no MIDI says so too.
- The code is `apps/fm-daw/src/studio/plug-in.ts`. `test/plug-in-journey.test.ts` plugs each one in at three screen sizes.

</details>

### Your own settings in one You menu, on your account

Every Qollab Studio page with the top bar has one chip in the top-right corner: your initial and a short show name. Press it to open your own settings in five sections: Sound, Controls, Look, Character and Interests. Each section has its own name as its title. The pause menu in the jam room has one **You** entry for it. Nothing in You changes the room for other people. Each menu says at the top whose settings it holds: yours, the event's or the admin's.

<details><summary>More</summary>

- **Your settings:** the You menu. They change only what you hear and see, and how you look.
- **Event settings:** the **Show desk** and the **People** panel. They change the room for everyone. The show desk has separate tabs for room lights, stage DMX, sound and connections. The leader decides who can use the lights and the console.
- **Admin settings:** the room's **Setup** tab (studio, speakers, tops, password). Only the owner has them.
- Your choices are kept in one place. When you are signed in, they are kept on your eqosys account, so they follow you to another computer. When you are not signed in, they are kept in this browser. Your sound card and MIDI ports stay in each browser, because they are that computer's hardware.
- The record is `apps/fm-daw/src/you.ts`. Its guard is shared by the page and the Worker. The page keeps it with `src/you-keep.ts`, and the account keeps it at `/you` (`src/layout-store.ts`). When the two differ, the newer change wins.
- The show name has 3 to 8 letters. Until you pick one, the chip shows the first 8 letters of your name. On a phone, the chip shows only your initial.
- The settings that had their own keys before (light or dark, font, music and crowd levels, voice ceiling, graphics) are read in once and then deleted.
- `qjam.you()` reads or opens the menu. `test/you-menu-journey.test.ts` opens it, moves the music level, reloads, and checks that the level is still set.

</details>

### The 3D rooms draw less when you are still or on battery

The jam room, the gear room, Speakers, Q Amp, the DJ decks and the door's spinning scenes stop drawing every screen refresh when nothing needs it. After 8 seconds with no touch, key, mouse or pad, and nothing playing, a room draws 30 times a second (20 on battery). On battery it never draws more than 60 a second, which halves the work on a 120 Hz laptop screen, and it draws at most 1.25 pixels a point. Walking, the clock and the sound still run every frame, and the music is never slowed. Pick **You > Look > Battery**: **Auto** (the default), **Saver** (saves on the mains too) or **Full power** (never saves). A moving figure in a Learn lesson stops while it is scrolled out of view.

<details><summary>More</summary>

- The rule is `apps/fm-daw/src/power.ts` (pure). `src/power-watch.ts` feeds it on the page: your pick from the You record (`power`), the Battery Status API where the browser has it (Chrome; elsewhere Auto saves only while idle), and the last input. A page's own draw loop asks `pacer()`; the jam room's look (`runningLook` in `src/studio/look.ts`) takes the lower of music first's cap and this one.
- Busy means the band or a PA plays, someone holds a note, the camera flies or a guide shows the way (jam room); a patch or the sound wall plays (gear room); the cabinet is being turned (Speakers); sound comes out of the amp (Q Amp); a deck plays, here or someone else's in the room, or a platter is held or coasting (DJ decks). The door's scenes are never busy, and they stay at 30 a second at most.
- Learn figures run their loops through `screenLoop` (`src/learn/figures/figure-ui.ts`, an IntersectionObserver): off screen, no frames at all.
- The room's status lines are written only when their words change: a write every frame cost a style pass every frame (`setText`).
- `qjam.power()` reads the pick, the battery and the cap. `test/power.test.ts` covers the cases; `test/you-menu-journey.test.ts` picks Saver and Full power.

</details>

### A new account says what it's into and walks into a room that fits

The first time a new account opens the Green Room or the studio door, Qollab Studio asks two short questions before anything else. **Pick your interests** (Make beats, Mix, DJ, Play in a band, Sing, Guitar and pedals, Learn the gear, Host nights, Stream a show: any number) and **Who is playing with you?** (Just me, Friends, A class, A crowd: one). Then **Pick your studio** shows two or three ready-made studios that fit, each with its picture and what's in it, **See all**, and **Build your own** (the studio builder, on an empty room). Pick one and **Edit** that studio lists the gear that fits what you picked, already ticked, each as **3D** gear or as its **App** on a screen. Untick what you don't want, press **Add and walk in**, and you walk into a room of your own there with those things standing in it. The first time in, a card says you can add anything, any time: logo menu > **Add**, or Cmd+K "add". It shows once. **Skip** on the first question closes it for good. Change your answers any time in **You > Interests**, or Cmd+K **Change my interests**.

<details><summary>More</summary>

- Which rooms, things to add and lesson each interest leads to is one table, `apps/fm-daw/src/join-picks.ts`: beats to the console room; mix to the mixing room (the console room until #7530 adds it, `MIX_ROOM`); DJ to the desert; band and sing to the live room and the desk concert; guitar to the live room and the gear room; learn to the gear room and lesson 1; host to the desert and the orchestra room; stream to the sound stage. Who is playing with you breaks a tie. The things to add are the Add catalog's ids (`drum-machine`, `decks`, `qdaw-screen`...), which `src/studio/addables.ts` names.
- The answers (`interests`, `who`, and `joined`, when you answered or skipped) are in your You record (`src/you.ts`), on your account. It asks only when your account has answered and says you never have, so a second computer doesn't ask again.
- What you tick is your gear list (`gear` in the You record, #7531), and the Add panel puts it first, marked **Your list**. Finishing a setup lesson in a studio room adds that lesson's gear to the list too (`LESSON_GEAR` in `src/studio/lessons.ts`). The ticked things wait in this browser for that one room, and the room adds them through the Add path when you press Enter and it is online. `addSeen` keeps that the card has shown.
- The flow is `src/join-flow.ts`; `qjoin.state()` and `qjoin.open()` are its probe handle. `test/join-journey.test.ts` picks, sees the rooms and the checklist, walks in and skips, at phone, tablet and laptop sizes; at laptop size it opens the room, finds the ticked things and the card, and sees no card the next time.

</details>

### Build your own starts from an empty room

The studio builder's **Start from** list begins with **Empty room**: four plain walls, a wooden floor, the door and the ceiling lights, with nothing standing in it. Put in only what you want, then press **Enter** to walk into it. **Build your own** on the first visit's **Pick your studio** opens the builder on it. Without that link the builder opens on the room it always did.

<details><summary>More</summary>

- The room is `EMPTY_ROOM` in `apps/fm-daw/src/studio/rooms/empty.ts`. `START_FROM` in `src/studio/rooms/index.ts` is the builder's list, the empty room first and then `ROOM_LIST`. The studio door's list (`ROOM_LIST`) doesn't show it.
- `/rooms.html?start=empty` opens the builder on it, out of any open party; Undo goes back to the room you had. `start` takes any id in `START_FROM`. Enter goes to `/jam.html?studio=empty`.
- `test/empty-room-journey.test.ts` goes from Build your own to the builder and into the room, at a phone and a laptop size.

</details>

### Coming back opens on the room you were last in

When you come back to the Green Room, you get no questions. Under Featured, your feed on Home opens on one big **Back to** card with the room you were last in, its picture and **Go in**. Under it, at most three short lines say what changed since you were last there: a friend who asked you into a room, or a new ready-made room. The rest of Home stays under it.

<details><summary>More</summary>

- The jam room keeps the room you are in as `last` in your You record (`apps/fm-daw/src/you.ts`), on your account, so the card follows you to another computer. It writes it only after your account has answered, so a fresh browser never overwrites your settings.
- The lines come from `src/since.ts`: your eqosys friends' invites, and `ROOMS_ADDED` (a new ready-made room goes on top of that list with the day it came). Takes kept by someone and events you RSVPed to need a feed from the account first (#7541).
- `qgreen.state().back` is the probe handle. `test/back-to-journey.test.ts` makes a first visit, walks into a room, and comes back to the card.

</details>

### Star one studio as your home, and it is always listed first

Every studio you can pick has a star: **Pick your studio** on your first visit, the Green Room's picker, your rooms at the studio door, and the room menu's **Studio** list. Star one and it is your home studio. Wherever studios or rooms are listed, your home studio is on top, and the Green Room's **Back to** card opens it. One star at a time: star another and the star moves there. Press it again and it clears. With nothing starred, every list keeps its usual order and **Back to** opens the last room you were in.

<details><summary>More</summary>

- The star is `home` in your You record (`apps/fm-daw/src/you.ts`), on your account beside `last`, so it follows you to another computer. `homeFirst` puts the home studio's entries on top and keeps the rest in order; `src/home-star.ts` is the one star button every list uses.
- **Back to** with a home studio opens the last room you were in if it is there, else your newest room there, else a new room of your own there.
- `qgreen.state().homeStudio`, `qgreen.picker()` (names and the starred studio per group) and `qjoin.state().rooms[].home` are the probe handles. `test/home-studio-journey.test.ts` stars, reloads, checks each list and the card, and clears it, at phone and laptop size.

</details>

### The Green Room opens on things to try, ticked as you do them

Sign in and the Green Room opens on **Tours**: a list of questions like "Have you built a track in QDAW?", "Have you built a speaker?", "Have you planned a Eurorack?" and "Have you run your own event?", each with a picture of the very place it opens. Each card takes you straight there. It ticks itself once you have really done it, and the tick follows your account. The next one to try says **Start here**. Running a festival is on the list, marked Soon.

<details><summary>More</summary>

The next tab, **News**, has Qollab Studio news and your feed: every app, back to your last room, the next lesson and who's on. Then come **Learn**, **Studio**, **Build** and **Event**. Apps are named for what they are, here and on every page: Stage Builder (was Event Planner), Amps & Pedals (was Q Amps), Circuit Lab (was Q Builder), Speaker Builder (was Speakers) and Live Show (was The Event). They stand in clear groups: the **3D Sandbox** (build a space, build its speakers, jam in it, put on a show), **Make Music** (QDAW and Q2Decks) and the **Circuit Sandbox**. Each says what it is in a few words under its name. **Customize your Green Room**, at the top, picks what is pinned on News.

- The list is `TOURS` in `apps/fm-daw/src/tours.ts`, with the rule that ticks each one. `src/visits.ts` marks an app opened by any door. The done ones are `tours` in the kept layout (`src/green-room-layout.ts`).
- An account that landed on the old Home tab lands on Tours. **Open here** still makes any tab the one you land on.
- `qgreen.state()` gives `tours`, `destinations`, `here` and `tools`. `test/green-room.test.ts` checks them.

</details>

### Host a night: answer When, Who and What on a gig poster

In the Green Room, open **Event**. A poster fills in as you tap: **When** (now, tonight, Friday), **Who** (anyone, RSVP or invite only) and **What** (only artists play, a VIP jam, or everyone). Two taps make the night and open its room. Each level has its own pass to send: promoter, security, crew, artist, VIP and guest.

<details><summary>More</summary>

It works like a club. You open the room first. Those who work it walk in any time after, VIPs 30 minutes before the doors, guests when they open. Security can block people but can't touch the host. **What** is a desk with a fader for each instrument: slide it up and VIPs, then everyone, can play it. **Dial it in** has exact times, doors, the acts in order with their set times, and a fader for each drum. **How the night goes for** tells each level what they do before, during and after, and the event's page tells each person their own.

- Changes save by themselves after the night is made. **Run it again** copies a finished one to next week.
- The room stays open four hours from the first person let in, soundcheck included.
- The plan is `apps/fm-daw/src/event-plan.ts`; the levels and their run sheet are in `packages/util/src/events.ts`.

</details>

### Ask for help in a studio room: type a word, or pick one of two rows

In a studio room, press `?` or the keyboard icon in the logo menu. You get a box to type a word in ("walk", "guitar", "speaker") and two rows: **Move around** and **Place sound equipment**. Each row opens on a little more: the first keys, then the rest; Add and the first lessons, then the harder ones. **Show everything** lists it all at once.

<details><summary>More</summary>

- Sat at an instrument, **Your keys now** comes first. **Lessons** in the pause menu opens straight on Place sound equipment.
- The levels and the search are `apps/fm-daw/src/studio/help-tree.ts` (pure), over the keys in `actions.ts`, the lessons in `lessons.ts` and the gear names in `addables.ts`. A new lesson picks its level there (`SHELF`) or the types fail. `qjam.help()` reads the card; `test/help-journey.test.ts` walks it.

</details>

### Add anything to a studio room, as 3D gear or as its app on a screen

In a studio room, press the logo, then **Add**, or type "add" in Cmd+K. It opens as a shop. Every thing is shown as the 3D model that lands in the room, on three shelves: Instruments, Sound, and Screens and lights (your own gear list comes first). There are a drum machine, sampler, keys, bass synth, drum kit, decks, speaker stack, guitar amp and pedals, synth wall, mixing desk, monitors, mic, cameras and lights, screens for QDAW, Q Amps, QDJs and the Event Planner, and a video screen or wall. Press one and it turns on a stand beside the shelves, with what it does, its size, and a choice of the 3D model or a screen that opens its app when it comes both ways. **Add to room**, or the **+** on its card, stands it on the floor in front of you, facing you. Most 3D things are set pieces: they fill the room and make no sound, and the shop says so. A screen opens that app's full page when you click or tap it. Right-click a thing, or hold a finger on it, to move, turn, lift, copy or remove it. On bare floor that offers **Add here**. **Undo**, or Cmd or Ctrl Z, takes back what you added, moved or removed, one change at a time. It never touches what a friend did. Everyone in the room sees what you add, and it stays with the room. A room has 24 slots, along the bottom of the shop. Press a filled one, then **Take it out**, to remove that thing; a full room takes nothing more until you do. Nothing costs money. A pedalboard or an amp you saved in QDAW is on a shelf of its own, **Your setups**, drawn with its own pedals. Stand at it and plug your guitar in, and you play through it, from there, for everyone in the room.

<details><summary>More</summary>

- The catalog is `apps/fm-daw/src/studio/addables.ts`: each thing's id (the join's checklist ids, `src/join-picks.ts`), name, icon, forms (`3d`, `app`) and the page its screen opens. The 3D forms are built from the gear the rooms already stand (`src/studio/added-3d.ts`); the shop is `src/studio/add-panel.ts`, its pictures `src/studio/add-show.ts`, behind the logo menu's Add tile (`src/studio/curate.ts`).
- What's added rides the sesh as one list, `added` on the project, changed by the `added` edit (24 things at most, needs play), so the World keeps it with the room's other edits and an undo leaves it standing. A new thing takes the nearest clear floor in front of you (`place` in `src/studio/instrument.ts`).
- With a thing picked (Ctrl-click works too, for a Mac), it drags across the floor, a scroll turns it, and you can still walk. Undo is on the bar once you've changed something, and for six seconds after a remove; it goes back 100 changes, until you leave the room. Esc, or a press on bare floor, lets go. The room's owner also gets **Change place** on bare floor.
- Arranging is `apps/fm-daw/src/studio/arrange.ts` (the pointer and the bar) over `arrange-plan.ts` (where a thing may stand, and where a copy goes). A drag moves the model on your page alone, and the room gets one `added` edit when you let go. A thing's height is `y` on `Added`; at 1.9 m or more you walk under it. With one picked, the arrow keys nudge it, Delete removes it and Cmd+D copies it. Agents use `studio_arrange` (`key`, `at`, `turn`, `up`, `copy`) and `studio_undo_added`. Probe: `qjam.arranging()`, `qjam.addedOnPage(key)`; `test/arrange.test.ts` does it all by mouse and by touch.
- Agents use `studio_add` (`thing`, `form`), `studio_added` and `studio_remove`. `qjam.added()` reads the list and how many are drawn, `qjam.addedOnScreen(key)` gives a screen's place on the page. `test/add-to-room-journey.test.ts` adds a drum machine and a QDAW screen, puts the decks' screen in and takes it out, and clicks the QDAW screen into QDAW, at phone, tablet and laptop sizes.

</details>

### Move a piece with the keys, or right-click it for its actions

On `/rooms.html`, open a Stage Builder build and click a stack, a model or the stage. It lifts into a green outline with a ring on the floor round it. **W A S D** or the arrows move it 0.5 m up, down, left or right on the screen, whichever way the view is turned (**Shift** for 2 m). **Q** and **E** turn it, **F** squares it to the nearest 45° from the stage's facing, **Enter** sets it, **Esc** puts it back and **Delete** removes it. Carried near another stack's or model's line, or the stage's middle, across or along the stage, a thin gold guide shows and the piece snaps onto that line within 0.5 m; hold **Alt** to place it freely. Right-click a piece for a small menu: Turn left, Turn right, Square it, Set it here, Duplicate, Put it back and Remove. Cmd+K has the same actions while a piece is picked up, and every other button of the builder whenever it is on screen: New build, Old builds, Carry on, Add a stack, Undo, History, Files, Save as GLB, STL or OBJ, Test it, End the test, Listen here, Stop listening, Measure, Lock in, Open the last order as The Event, Zoom in and out, Turn the view and Close the builder. The first time you pick something up, the keys show under the view.

<details><summary>More</summary>

- The keys, the menu, the bar under the view and Cmd+K all run the same actions. They are one list, `PIECE` in `apps/fm-daw/src/studio/stage-page.ts`, and adding an action there puts it in all of them. The bar's buttons are a second list, `BUILD` in the same file, each with the moment it shows in Cmd+K.
- Once a key has moved a piece, the mouse stops carrying it, so a click or **Enter** sets it where the keys left it. A key typed into a text field or the palette moves nothing.
- The guides and the squaring are `lineUp` and `square` in `apps/fm-daw/src/studio/stage-build.ts`, drawn by `BuildView.guides`. The keys show guides when a piece lands on a line but never snap, so a key can always step a piece off one.
- Agents call `stage_turn_left`, `stage_turn_right`, `stage_square`, `stage_set`, `stage_copy`, `stage_done`, `stage_remove` and `stage_nudge` (`way`, `steps`). `test/stage-page.test.ts` picks a stack up, moves it with D, sets it with Enter, removes the other one from its right-click menu, squares a turned stack with F, and carries it half a metre off the other's line to see it snap on, and with Alt not.

</details>

### Send your agent round the event by name: marks, travel, routines

In a Qollab Studio room or festival field, your agent moves your person with a few cheap calls. `event_marks` lists the places to go: the door, every seat, each stage and the crowd in front of it, each speaker stack, and the places the host named. `event_travel({ to: "crowd" })` walks there round what is in the way and turns to face the stage. `event_routine` takes a list of steps (any `event_*` or `studio_*` tool, and waits) and runs it here, laps and all, from one call. Your keys or a tap take over from the agent at once.

<details><summary>More</summary>

- Marks are anchors in 3D: a place to stand and a way to face. The room fills most of them in (`marksOf` in `apps/fm-daw/src/studio/marks.ts`). A host names more in the Stage Builder: the `mark` and `unmark` edits (`builder.ts`, 24 a build), which `stage_build` takes in a batch of up to 40 builder edits in one call.
- It costs us almost nothing. The tools run in your browser (WebMCP on `/jam.html`) or on your machine (`scripts/studio-mcp.ts`). A trip sends the sesh one `go` (project.ts `Live`) and a body when it ends, one a second on the way, where walking by hand sends ten. Other pages walk you there themselves (`walkOthers` in `jam.ts`).
- Also: `event_face`, `event_stop`, `event_state` (where you are, the trip, the routine's last lines, who is near what). You can travel to a person by name. `test/event-agent.test.ts` walks a bot to a host's mark, checks the sesh heard one `go`, walks it there again on a second page from that `go` alone, and runs a four-step routine.

</details>

### Models in and out: Blender, CAD (SolidCraft, FreeCAD) and VR viewers, and back into your build

On `/rooms.html`, open a Stage Builder build and press **Files**. Bring in a model from Blender, SolidCraft or FreeCAD (GLB, glTF, STL or OBJ, or drop it on the view) and place it like a stack. Or save the build as GLB for Blender and VR viewers, or as STL or OBJ for CAD. On the speaker page, **GLB**, **STL** and **SolidCraft** save one cabinet; the SolidCraft script opens as a design you can edit.

<details><summary>More</summary>

- A model brought in arrives at its real size, standing up. It snaps to 0.5 m and turns in 15° steps; press it later to move it or take it away. It's in History and Undo, and in The Event, where people walk round it.
- Out: GLB is metres and keeps colours; STL and OBJ are millimetres with Z up, shape only. The builder's grid, outlines, crowd floor and coverage map stay out. The SolidCraft script makes every panel a box and cuts the driver and vent holes.
- One module for all of it: `@rustybuns/models/glb` (`saveModel`, `modelFile`, `toGlb`, `toStl`, `toObj`, `bare`, `kindOf`, `readModelFile`, `saveFile`); `solidcraftScript` in `@rustybuns/models/speaker`. Its README has the table of which file opens where and why STL/OBJ are mm and Z up.
- A model brought in is kept by its file's hash in this browser's IndexedDB (`apps/fm-daw/src/studio/model-files.ts`). The build holds only the hash, name, place and size (`models` on the studio, guarded in `builder.ts`; edits `model`, `moveModel`, `unmodel`; 16 a build). Signed in on another device, the build comes along, but the file doesn't: a grey box its size stands in. Files over 25 MB or 500 000 triangles are turned away in words.
- SolidCraft opens STL and OBJ as mesh bodies. Its app can't open a script directly yet: run `solidcraft-cli run <file>.solidcraft.json --out cabinet.sc`, then open the `.sc`. Its MCP server's `batch` takes the file too.
- `qstage.glb()`, `qstage.stl()` and `qstage.bringIn(name, bytes)` drive Files without a download or a file picker. `test/stage-page.test.ts` checks the GLB has no lines and the field's STL is in mm, then brings in a cabinet STL made the way SolidCraft writes one (mm, Z up) and checks it lands standing at 0.6 × 1.2 × 0.5 m. `qspeakers.solidcraft()` lists the script's parts (`test/enclosure.test.ts`), and `packages/models/test/solidcraft.test.ts` checks each panel against the model you see.

</details>

### Measure the PA you built: a mic on the floor, pink noise, the subs lined up

On `/rooms.html`, open a Stage Builder build, press **Test it**, then **Measure**. Press or drag on the floor to set the measurement mic down on its tripod, and press **Pink noise** to play it through the build's own PA. **RTA** shows what the mic hears in 1/3-octave bands. **Transfer** shows the desk's send against the mic: level, coherence and phase. **Subs vs tops** shows the two phase traces and where they cross. The sub channel starts at 0 ms, so the subs land early and the low end is thin. Step **Subs later** until the traces meet: the line says "Subs and tops lined up", and the summed level at the crossover comes up.

<details><summary>More</summary>

- The maths is `@rustybuns/gear/measure` (Sound Guy Simulator's tune step uses it too). The panel is `apps/fm-daw/src/studio/stage-measure.ts`. It reads the boxes from where the stacks stand (`paSources`), the amp channels from `roomCrossover`, and the room's critical distance from its volume and reverb time (`acoustics`). Out of doors there is no reverberant field.
- It measures when the mic or the delay moves, never per frame and never in the audio thread. The pink noise plays through the build's `PaRoom`, with the sub delay as set.
- `qstage.state().test.measure` reads the mic, the delay and the alignment. `test/stage-page.test.ts` drags the mic out front, steps the sub delay and checks the sum comes up.

</details>

### A Video screen in a studio room plays the same video for everyone

In a studio room, add a **Video screen** (on a stand) or a **Video wall** (wall-size) from **Add**. Click or tap it, paste a YouTube link or a video file's address, and press **Show it**. Everyone in the room sees the same video at the same second, and someone who comes in later starts at the right spot. **Pause for everyone** stops it for the whole room, and **Play for everyone** starts it again from there. The sound comes from the screen and gets quieter as you walk away. Nothing makes a sound until you have clicked or pressed a key on the page.

<details><summary>More</summary>

- `src/studio/video-screen.ts`. What a screen plays rides the `added` list (`Added.video` in `src/studio/addables.ts`): the source, the room's clock (ms) at the video's second 0, and the second it stopped at when paused. Each page works out the second from the shared clock (`band.clock`) and seeks when it drifts more than 0.35 s.
- A YouTube frame cannot be a WebGL texture, so its player (`src/dj/youtube.ts`) is laid over the screen with three.js's `CSS3DRenderer` and hidden when the screen faces away, is out of view or is blocked. A video file (.mp4, .webm, https or this site's own path) plays as a `VideoTexture` on the screen and loops. It plays muted until your first press. YouTube waits for that press. Volume is full within 3 m and falls to nothing at 20 m.
- Agents use `studio_video` (`key`, `link`, `playing`). `qjam.videos()` gives each screen's source, the room's second and the player's. `test/video-screen-journey.test.ts` adds a screen at a laptop's size, puts the fixture clip on it, and checks that a phone-sized page that comes in later plays it at the same second, and that pause stops it on both.

</details>

### The room builder shows where the bass builds up

In the room builder (`/rooms.html`), the **What it sounds like** panel now shows the room's low notes. Each mode is a tick from 20 to 300 Hz: wall to wall in clay, round a corner in grey. Shading marks two sizes that ring at one pitch, and a dashed line marks a stretch where nothing rings. A dashed upright line marks where the modes give way to reverb. Under the chart, eight bars show how loud the lowest eight modes are at the picked seat, with grey stubs for nulls. Pick a seat off the middle of a wall and you get fewer nulls. One line says what to do about it, for example "Your 3.0 × 3.0 m floor stacks two modes at 57 Hz: make one wall longer, or a bass trap in a corner."

<details><summary>More</summary>

- The maths is pure, in `apps/fm-daw/src/studio/sound.ts` next to `acoustics`. `roomModes` gives the axial modes, plus the tangential ones with up to two half waves a side, of the box that the picked spot's space fits in (`spaceAt`). `modeClusters` marks axial modes from two sizes within 5% of each other. `modeGaps` marks neighbours more than 20% apart. `schroeder` is 2000·√(RT60 / V), from the 125 Hz band. `modeLevel` is the cosine product at the seat (ears 1.2 m up), and `modeHint` writes the line. `bass(def, spot)` puts them together. The view is `src/studio/bass-view.ts`, and open-air rooms don't show it. It doesn't change the impulse response.
- `test/room-modes.test.ts` checks the numbers (34.3, 42.9 and 57.2 Hz for 5 × 4 × 3 m, a cube's stack, 163 Hz for 0.4 s in 60 m³). It also opens the panel at phone size and checks that the keys, off the middle, have fewer nulls than the bass synth near it.

</details>

### One rule for every Qollab Studio menu: the app is top left, you are top right

On every Qollab Studio page the logo at the top left opens that app's menu. It never takes you away by itself. The menu lists every app under the same headings as the Green Room (Learn, 3D Sandbox, Make Music, Circuit Sandbox), then the two remotes, with the one you are in ringed in gold, and has the Green Room (home) and Search along the bottom. In a studio room, a first tab holds the room's own tools. Your name at the top right opens your own settings: sound, sound card, controls, look and character. If the window is short, the middle of the menu scrolls and the tabs and bottom row stay in place.

<details><summary>More</summary>

- The lobby's menu has no scope, sound or settings icons now. In a room, the scope opens from Cmd+K, the sound card is in You > Sound, and changing the keys is in You > Controls.
- The room pill that listed the other pages is gone. Its list is the Apps tab (`apps/fm-daw/src/menu-apps.ts`), the same on every page, and each link still carries the room you came from. The headings and what is under them come from `src/green-room-layout.ts`, so the menu and the Green Room can't differ.
- A page adds its own tools with `shell.menu.section(title)`; the first tab shows once there is one. `test/lobby-journey.test.ts` opens the menu at a phone's and a laptop's size.

</details>

### The studio room shows one thing at a time; the logo holds the menus

In the studio room, walking around shows only the Qollab logo at the top left, the faces of who is here and your You chip at the top right, and one prompt at the bottom ("E or click: sit at the bass synth"). Press the logo to open one panel over the room. On top is a row for this room: Add, Decks, Mixer, Invite, and Room setup if the room is yours. Under it is every app, on the same coloured plates as the Green Room, with your studio, your pinned places and the remotes, so any app is one press away. The **Studio** tab has the rest: Sources, Pause, Keep that and Record. The Green Room, Search and Keys stay along the bottom. Esc or a click on the room closes it. Sit at an instrument and a small dock comes up at the bottom with the instrument's name, your mic and guitar, the instrument's own button and Keep that / Record. Stand up and it goes. While someone else is at an instrument, or has a mic or guitar in, the dock stays up as you walk, with just Record and Keep that.

<details><summary>More</summary>

- The room clock is hidden until the last 15 minutes, then shows at the top in clay. The key hints show on your first visit only; after that they are behind `?`. A status line fades 4 seconds after it changes. The account is in You > Character, sign-out too, so your name shows once.
- Over a 3D room (the studio, the lobby, the gear room) the logo menu's Apps tab is the Green Room's plates (`apps/fm-daw/src/plate.ts`); on every other page it is the Green Room's sidebar (`apps/fm-daw/src/app-column.ts`). Both are in the order you arranged there, with the app you're in marked.
- The logo menu is in `src/shell.ts`; `mountShell({ menu })` also folds the page's search, tools and sound into it, as the studio, the gear room and QDAW do. QDAW is one slim row with Play, Rec, BPM, Bars and All off, and Master is in its menu. `src/studio/curate.ts` moves the room's own buttons into the menu and the dock. `qjam.screen()` reads it; `test/studio-screen.test.ts` walks, opens the menu, sits and stands at a phone's, a tablet's and a laptop's size.

</details>

### Qollab's logo is the Q Builder chip again, exactly as it was

The Qollab logo is back to the Q Builder's gold circuit-board icon, line for line: gold lines on a clear background, with no tile and no Q. It is the brand's main mark, in the browser tab and the top bar of every Qollab Studio page. The circuit Q is gone. The snare Q is kept for the apps side.

<details><summary>How it works</summary>

- `apps/fm-daw/public/favicon.svg` and `public/brand/qollab-mark.svg` are the exact SVG from `builder.html`'s tab icon; `favicon-32.png` and `favicon-16.png` are rendered from it with `rsvg-convert`.
- The bar's logo button drops its gold fill (`.qs-logo` in `src/shell.css`) so the gold lines show.
- The snare Q is `public/brand/qollab-snare-q.svg`.

</details>

### Qollab Studio wears gold: the circuit Q logo, Golden starberry colours and the studio lair

Qollab Studio's logo is now the circuit Q: a small circuit board drawn in graphite on a gold tile, one trace running from pad to pad and out past the corner as the Q's tail. It's in the top bar and the browser tab. Gold is the main colour on every page (the logo, the tab you're on, progress, the main button), and berry red is the small accent for the one thing to press. The new default colour scheme, **Golden starberry**, runs gold, ember orange and berry red across the tracks; Clay and the other presets are still there to pick.

<details><summary>More</summary>

Every dialog, panel, lesson figure, DJ waveform and app card now draws in the same gold and berry. The pages carry a quiet "studio lair" layer of wireframe detail: a starberry hairline along the foot of the top bar, a blinking block caret in the search box, a graphite pointer with a gold edge, a faint gold wire grid under the Green Room with tick marks and a console clock under its panel title, and gold corner brackets that lock onto the logo menu and onto each door lane you point at.

</details>

<details><summary>How it works</summary>

- The colours are `--qs-*` tokens in `apps/fm-daw/src/brand.css`; the preset is `starberry` in `src/scheme.ts` (now `DEFAULT_PRESET`, with the berry `ACCENT`). Hard-coded clay and pine teal are gone from `src/`: dialogs use `var(--qs-main)` with `--qs-on-main` words, and drawings use gold constants (`GOLD`, `COLOR.gold`, `LOOK.goldLit`).
- The lair kit is in `brand.css`: `--qs-fire`, `--qs-wire` and `--qs-grid` (lay it under a page's background as `var(--qs-grid), var(--qs-bg)`), `.qs-lock` and `.qs-lock-hover` (corner brackets; the host is positioned and `--lock` recolours them), `.qs-ruler`, `.qs-readout`, and the `html` pointer (`public/brand/pointer.svg`). Use at most one of each per page.
- The logo is `public/brand/qollab-mark.svg`; the tab icon is `public/favicon.svg` with `favicon-32.png` and `favicon-16.png` (the 16 px one drops the pads). The colour mockups are on the owner's canvas "Qollab: the Q Builder chip as the logo, gold sunrise".

</details>

### Q Amp: three more pedals, a clean boost, a ring modulator and a sustainer fuzz

Q Amp's floor has three new pedals, each a well-known circuit drawn as a real board. **Q Boost** is a clean op-amp boost: Gain takes it from 0 to +20 dB, and a tilt after it can lift the lows or the highs. **Q Ring** is a diode-ring modulator: four diodes flip the guitar with a sine carrier, the carrier cancels out, and what is left is the sum and difference tones, metallic and bell-like. Rate moves the carrier from 40 Hz to about 1.3 kHz. **Q Sustain** is a four-transistor fuzz: a lift, two stages that clip through diodes, a tone from mid-scoop to flat, and a recovery stage. Sustain sets how hard the clippers are driven. Each has a second knob on its tile, on its face in the pedal rack and on its box in the gear room: Q Boost's Tilt, Q Ring's Mix (dry to wet) and Q Sustain's Tone, kept with the first and turned live. All three are on the pedal wall, on Q Amp's board and in Q Builder, with their schematics and part swaps. Each has an orderable kit too: open its build sheet for the parts list, the board files and a drill template for a 125B box with three knobs.

<details><summary>More</summary>

- The boards are `apps/fm-daw/circuits/boost.tsx`, `ring.tsx` and `sustain.tsx`, rendered by `scripts/boards.ts` into the circuit JSON the solver reads and the schematic and board pictures. The voicings are `cleanBoost` and `sustainer` in `src/circuit/circuits.ts` and `ringMod` in `src/circuit/effects.ts`.
- A second knob turns the same pot (RV2) the kit puts on the board, so the sim and the board agree. A pedal names it in `PedalDef.more`, the parts store keeps it in the knob map as `boost.tilt` and the like, and the live rig sets the pot without a rebuild. The defaults are where the pots sat before: Tilt flat, Mix nearly all wet, Tone halfway. Q Sustain's Volume stays near a volt out; the bench turns it.
- Q Ring's carrier oscillator is off its sim board, as Q Trem's LFO is. In the sim a JFET in a divider across the rails makes it, swept by the rig's sine (control `carrier`), so the carrier is about ±2.5 V.
- The kits are `circuits/q-boost.tsx`, `q-ring.tsx` and `q-sustain.tsx`, each the sim board inside the shared box (`q-box.tsx`), rendered by `bun scripts/pcb.ts boost ring sustain` with 0 DRC errors on 58 × 68 mm. They are the first three-knob boards: `qBox({ mid })` puts a pot between the two the box always has, so the Level becomes RV3. Q Ring's kit has a real carrier: a triangle oscillator with a Rate pot (about 46 Hz to 1.3 kHz), rounded into a near-sine by two diodes. Q Boost's Gain is 10k plus a 250k audio pot, a little hotter at the top than the sim.
- `test/bench.test.ts` puts each board on the bench at every knob down, centred and up. `test/effects.test.ts` plays the riff through Q Ring in Q Amp and checks it sounds different from the plain amp, and turns each second knob end to end: Tilt down lifts 110 Hz against 2.5 kHz. `test/rack-page.test.ts` turns Tilt on the rack while the riff plays and hears the lows and highs trade places (about 17 dB through Q Clean T, `qamp.balance()`: the output's lows over highs less the input's).

</details>

### Qollab Studio: two chip pedals, a PT2399 echo and an LM386 overdrive, with kits you can order

The pedal wall in the gear room has two more pedals, the first built round chips rather than single parts. **Q Echo** is a one-chip digital echo, a PT2399: Time sets the delay from 37 ms to 0.6 s, Repeats feeds it back (past 9 it grows until the chip squashes it), and Mix sets the echo's level. The chip's memory is fixed, so a long Time is a slow converter, and the long echoes come back darker and grittier, as the real chip does. **Q Grit** is a little power-amp chip, an LM386, run as an overdrive: Gain takes it from ×23 to ×200 into the chip's own soft clip, raspy and loose, with a Tone after it. Both are on Q Amp's floor and rack too, and each has a build sheet (B on it in the room) with Gerbers, a parts list with real part numbers and a drill template.

<details><summary>More</summary>

- Try it: `/studio.html`, walk to the pedal wall; they are the teal and the orange pedals with three knobs on the upper ledge. Cable guitar → Q Echo → an amp → the cab, press M for the speakers, and turn Time and Repeats.
- The sim boards are `apps/fm-daw/circuits/echo.tsx` and `grit.tsx`; the kits `q-echo.tsx` and `q-grit.tsx`, rendered by `bun scripts/pcb.ts echo grit` with 0 DRC errors on 58 × 68 mm. Q Echo's kit is the PT2399 datasheet's echo application circuit round the chip, on its own 78L05, with a TL072 as the input buffer and the mixer; its Mix is a trimmer inside the box. Q Grit's kit puts the LM386 straight on the 9 V rail with its own 100 nF and 100 µF.
- How the echo plays: gear's rig `Link` takes an `echo` (`EchoSpec`: the ohms on pin 6, repeats, mix), which `Pt2399Echo` runs on the link's circuit swing. The circuit is the board's buffer and mixer; the delay is read off the board (`echoOhms` on R7 and the Time pot). Turning an echo knob never rebuilds the link, so the repeats stay in the chip's memory.
- The LM386 is read off the board as before (#7680); tscircuit drops `+` and `-` from pin labels, so the reader now also takes its inputs by pin number (3 and 2). Its insides are no sockets on the board view.
- `packages/gear/test/pt2399.test.ts` checks Repeats past one is held by the chip's squash, a quarter dies away, Time keeps the memory and Mix 0 is dry. `test/circuit.test.ts` checks Q Grit's Gain spans about 19 dB. `test/room.test.ts` walks Q Echo off the wall, cables it in front of the lead amp, hears the repeat at the board's delay, turns Repeats in place, and reads its build sheet's part numbers.

</details>

### Eurorack builder: plan a rack at true size, try the demo wall, hear it

A Eurorack planner at `/eurorack.html` works like a music shop's try-it wall. Pick a case (a skiff with one row of 84 HP, the gear room's two rows of 84, a desk with three rows of 104, a wall case with two rows of 126) and a supply. Then put the sound wall's twelve modules, or blank panels, on its rows. Each panel is drawn at true size: rows 133.35 mm apart, 128.5 mm panels, 1 HP = 5.08 mm, rail screws where Doepfer's spec puts them. Knobs, jacks and labels sit where the boards put them. Drag a module along the HP grid, cable jack to jack, and turn the knobs. The side panel shows each row's HP and each rail's draw against the supply, with a mark at 80% for a fifth spare. It also shows the bus headers, the depth behind the panel, and in words anything that won't work. **Hear** plays the plan on the sound wall's own engine, so a patch sounds as it does in the gear room, and the letter row plays Q Keys. The **demo wall** has five cases that are patched and ready: First voice, Acid line, Echo and chorus, Random melody and Wobble drone. Three lessons teach planning a first skiff, patching a voice and budgeting a full case's power. The live room, the default studio, has the same wall at true size down its left wall. Any room can add it from the catalog, and a click on it opens the builder.

<details><summary>More</summary>

- The format, the cases and supplies, and each module's power, are in `apps/fm-daw/src/wall/eurorack.ts`. Power comes from each chip's datasheet supply current at ±12 V, typical and most, plus 1 mA a rail for bias, and a rack is planned on the most (`CHIP_DRAW` says where each number is from, and marks the estimates). The 10-pin and 16-pin header pinouts are there too. `check`, `addModule`, `addCable` and `toSpec` (the plan as the engine's `WallSpec`) are pure.
- The demos are `src/wall/eurorack-demos.ts`. `test/eurorack.test.ts` plays every one through `renderWall` and checks that it fits and stays under its supply.
- The page is `src/eurorack/main.ts`, the lessons `src/eurorack/lessons.ts` (`?lesson=rack-plan|rack-voice|rack-power`), and `?demo=acid-line` opens a demo. A rack goes in a link (Copy link) or a CSV. `window.qrack` and the `rack_*` commands drive it.
- The studio's wall is `src/studio/eurorack-wall.ts`. It is the catalog's `eurorack-wall` (`opens`: a click on the model opens its app). The live room has it in its own `added`, which `roomWith` keeps next to the sesh's. Its cases are drawn by `src/eurorack/face.ts`, which the demo wall's pictures use too.
- Licences: the modules are our own boards. The page's "Open source and licences" fold lists the open-hardware designs we read, with their licences (CC-BY-SA, MIT, CERN-OHL-S, public domain), and what reusing each would oblige.

</details>

### Your sound card's inputs and outputs, on every Qollab Studio page

Plug a guitar into input 2 of an 8-in interface and Qollab Studio hears it. Press the sound card button in the top bar of any page (the jam room, the studio, Q Amp, the decks, the desk). You see a meter for each input, and the one that moves is the jack that has signal. Press it, or pick a stereo pair. Then pick the output device and which of its output pairs to play out of. A Test button beeps from that pair. The browser keeps your choice, and every page follows it straight away, even while it plays.

<details><summary>More</summary>

- It all runs on browser Web Audio (CoreAudio, WASAPI, PulseAudio/PipeWire), with no native drivers and no ASIO. An input asks the device for all its channels, and a `ChannelSplitterNode` takes the channel you picked (`openInput` in `apps/fm-daw/src/sound-card.ts`). Pages play into `speakers(ctx)` instead of `ctx.destination`. It goes to the output you picked with `AudioContext.setSinkId`, and to the pair you picked with a `ChannelMergerNode`. Chrome and Edge can pick an output. Safari and Firefox play to the system's output, and the picker says so.

- The decks' line in takes the stereo pair from the channel you picked, so it can be inputs 3-4 and not only 1-2. The decks' second "master out to" output (for OBS or a stream app) stays as it was. The decks' headphone cue split is its own issue (#7362).

- `window.qsound` (`open`, `state`, `card`) is for probes. An agent sets the channels with the `qs_sound_card_pick` command. `test/sound-card-journey.test.ts` fakes a 4-in interface with a tone in input 2 only and checks that Q Amp hears it after you pick input 2.

</details>

### Build your own deck face on the QDJs

Each QDJs deck is a control surface. Press **Edit layout** (the pencil over a deck) and the controls stop playing. Drag one to move it (the one you moved last sits on top, so a control dropped on another is the one a press takes), pull its corner to resize it, or press its × to take it off. A control you took off waits in the tray: drag it back onto the deck, or press it to put it back where it was. **Reset** brings back the default deck. Both decks share one layout. It is kept on your account when you are signed in, so it follows you to any device, and in this browser when you are not.

<details><summary>More</summary>

- Every control is a signal with an id that never changes (`play`, `cue`, `loop-4`, `tempo`, `hot-cue-1`, and more), listed in `SIGNALS` in `apps/fm-daw/src/dj/surface.ts`. The deck is drawn from a layout, `[{ signal, x, y, w, h }]` in deck px. The default is the owner's own deck, laid out by hand on a drag canvas.
- MIDI learn pairs a controller with a signal (`A: play`), not with a spot on the screen, so a pairing keeps working wherever the control sits. Pairings learned before this move across once.
- One guard (`DeckLayout`) reads a layout in the browser and on the Worker (`GET`/`PUT /deck-layout`, `src/layout-store.ts`). A layout of the wrong shape reads as the default.
- `qdecks.layout()` and `qdecks.editLayout(side, on)` are for probes. `test/deck-layout.test.ts` moves PLAY in Edit layout, reloads, and checks that PLAY stayed where it was put and still plays.

</details>

### CUE and PLAY on the QDJs decks

While a track plays, **CUE** takes it back to the cue point and stops it. Press CUE again and hold it: the track plays until you let go, then goes back to the cue point. Press **PLAY** at any time after CUE and the track plays. Press PLAY while you hold CUE and the track plays on after you let go. With a mouse, hold CUE and slide onto PLAY to do the same. When the track is stopped somewhere else, CUE sets the cue point there.

<details><summary>More</summary>

- The rules are the same for a file and a YouTube video, and for the mouse, touch, keys, a MIDI controller and the phone remote.
- PLAY acts when the press lands, as CUE does, not on the click after it (`cuePlay` in `apps/fm-daw/src/dj/cue-play.ts`). A button redrawn under the pointer can't lose the press.
- `test/cue-play.test.ts` loads a track, sets a cue point, plays it, and presses CUE then PLAY with the icon redrawn under each press.

</details>

### Leave the QDJs decks

**Leave the decks** sits at the bottom right of the decks. On a phone it is a bar along the bottom that stays in reach as you scroll. Press it and the page asks "Leave the decks? Your music keeps playing.", with **Leave** and **Stay**. Esc and the × at the top ask the same question. A second Esc, or Enter, leaves, so you can leave from the keyboard quickly.

<details><summary>More</summary>

- Leaving only hides the decks. A playing deck plays on, and in a room the PA still carries it. The ask is in the page, never a browser dialog (`asking` in `apps/fm-daw/src/dj/panel.ts`).
- `test/dj-leave-page.test.ts` presses Leave, then Stay, then Leave and Leave, and then Esc twice.

</details>

### Build your own mixer face on the QDJs

The Qone mixer is a control surface too. Press **Edit layout** (the pencil over the mixer) and its controls stop working while you move them. Drag one to move it, pull its corner to resize it, or press its × to take it off. Take it back from the tray, as on the decks. **Reset** brings back the mixer as it was. The mixer's layout is its own, kept on your account when you are signed in and in this browser when you are not. On a phone the mixer is scaled to the screen's width, and the page scrolls down. There, a tap anywhere on a flip switch steps it to its next position. On a short, wide screen, like a 1280 × 720 laptop, the default mixer is a shorter one that fills its room: each channel's EQ sits two knobs to a row and the faders are shorter. A layout you saved stays as you left it.

<details><summary>More</summary>

- Every control is a signal (`ch2-fader`, `ch1-low`, `f1-freq`, `crossfader`, `master`, and more), listed in `apps/fm-daw/src/dj/mixer-surface.ts`. The default layout is the face as it stood before, measured at 1440 × 1000. The black panel, the filters' frames and the crossfader's bed are plates: they move like controls and sit under them.
- The short default is `MIXER_SHORT` (486 × 492 mixer px, #7470): each channel's trim and four EQ knobs in one line down, its number and cue button beside them. The face shows it while the layout is still a default (never moved, or Reset) and it draws at least 5% bigger than the tall one. Then a face sized to its lowest control fills the room. Any edit starts from the face you see.
- The deck and the mixer share one kit. `surface()` in `src/dj/surface.ts` makes the signals, guard and default for each, and `keepLayout` and `mountSurface` in `src/dj/surface-face.ts` keep a layout and draw its editor. The guard reads a layout on the Worker too (`GET`/`PUT /mixer-layout`).
- MIDI learn pairs a mixer control by its signal (`mixer: ch2-fader`, a switch's positions `mixer: ch2-xf: OFF`). Pairings learned before this move across once. The sound and the 3D mixer are unchanged.
- `qdecks.mixerLayout()` and `qdecks.editMixer(on)` are for probes. `test/mixer-layout.test.ts` drops channel 2's fader onto channel 3's in Edit layout, reloads, and checks that it stayed where it was put, on top: a drag there turns channel 2 down and leaves channel 3 alone.

</details>

### Drive the QDJs decks from a phone or tablet

Open **Decks Remote** (a door on every Qollab Studio page, `/surface.html?room=<sesh>`) on a phone or tablet in the same room. Pick deck A or B, and its PLAY, CUE, SYNC, hot cues and 4-beat jumps are big pads under your thumb. The track's name, its time, its tempo and key, and its waveform show on top. A press plays on the deck where the DJ loaded it, the way MIDI does. Only people the host lets play the decks can drive them. Everyone else sees the pads greyed out. **Edit layout** works here too, and the remote keeps its own layout in that browser.

<details><summary>More</summary>

- The remote sends the same `press` a hand on someone else's deck sends, over the room socket, to the deck's player. The World checks it with the spin rules (`mayDeck`), as it does a press from the decks. Nothing new goes over the wire.
- It offers only the signals a press carries (`REMOTE_SIGNALS` in `apps/fm-daw/src/dj/remote-surface.ts`). Loops, the tempo fader and the platter stay on the decks for now.
- `qsurface.state()` is for probes. `test/deck-remote-journey.test.ts` has a DJ page with a track on deck A and a phone page that presses PLAY, and checks that the deck plays. It then checks the remote at phone, tablet and laptop sizes.

</details>

### Trailers cut from real play

A script plays each app for real in Chrome, records it, and cuts short reels from it with zooms, slow motion and captions. eqosys plays a reel when you rest the pointer on a tile.

<details><summary>More</summary>

`bun scripts/trailers.ts` opens each app at a jump link in headless Chrome on the GPU and runs a script that plays it: keys held, the app's own `__commands` (a skate line, a shot, a set piece), and clicks. It keeps every frame at 60 fps, as a "take" in `~/.cache/rustybuns-trailers`, with a contact sheet of one frame each second. Then it cuts each "reel" from the takes. A reel is a list of cuts of 3 s or less, with a push or punch zoom, slow motion, a shake, a flash or a glitch. Chrome draws the captions and title cards in Lexend, and ffmpeg joins the cuts into a muted MP4 of 1 or 2 MB in `apps/eqosys/public/trailers/`. The takes and the cuts are in `scripts/trailer-plans.ts`. A reel can also be a film the app shoots itself, a frame at a time with a score made from code: Park Hide & Seek's 40-second trailer is a shot list (`apps/park-hide-seek/trailer/film.json`) drawn by the running game, and `bun scripts/trailers.ts park-hide-seek/trailer` shoots only that one. Skate Tech Park's 38-second trailer works the same way, with every line ridden by the game's own physics. eqosys reads `src/trailers.json`: a tile starts its app's first reel when the pointer rests on it, and an app's page plays all of its reels in turn, with a strip to pick one. With reduced motion or Save-Data turned on, nothing starts by itself.

</details>

### Two Fronts plays with only a gamepad, at arm's length

You can play the full war in Two Fronts with a gamepad: the title, the map, the cards and the battles. Two presses take you from the title to your first move.

<details><summary>More</summary>

- A yellow ring always shows which control is in your hand. It moves the way the screen is laid out. The shoulder buttons go through the phases of the turn.
- At 1280x720, each letter is 24 px or more, and nothing is in the outer 5% of the screen. The phone layout did not change. The label of a far weapon stays inside that edge too, and when two overlap, only the nearest shows. The label of a grenade crate stays inside too, and gives way to a weapon. No label covers the mission card.
- Start or Esc opens the pause menu: resume, how to play, settings and quit.
- A new phase, a played card and a fight result each get one short movement. A fight result also shakes the pad. You can turn off the two effects: use reduced motion for the first and the Rumble setting for the second.

See [the game's README](apps/two-fronts/README.md).

</details>

### Every screen, from a small phone to an open foldable, checked by a robot

One command opens each web app on seven phones and a desktop, and draws a board of screenshots with each place where a layout broke.

<details><summary>More</summary>

`bun scripts/phone-smoke.ts` boots each app's dev server and drives Chrome over CDP at an iPhone SE, an iPhone 15, an iPhone 15 Pro Max, a Pixel 8, a Galaxy S23, a folding phone (outer screen and open, upright and sideways) and a desktop. It writes `dist/phone-smoke/index.html`: a screenshot for each screen, and a finding for a page wider than the screen, or a button that is cut off, covered or gone since the laptop layout. It needs only Chrome. `--shard 2/4` splits the apps across runners, and the daily release ring runs it at every size.

</details>

### Git Recon plays on a gamepad from the title to the debrief

You can play all of Git Recon with a gamepad and never touch the keyboard. One press on the title starts your next level.

<details><summary>More</summary>

- An orange ring shows where you are. It moves the way the screen is laid out, and B goes one step back.
- Start or Esc opens the pause menu: resume, restart, settings and quit.
- At 1280x720, all the text that you must read is 24 px or more, and nothing is in the outer 5% of the screen. The phone layout did not change.
- The pad shakes when you hit, and lightly when you miss. The Rumble setting turns it off.
- `bun run probe git-recon --cmd recon_budget` plays each level and fails one that goes over its frame budget.
- Other games can use the same menu control: `createPadMenu` in `@rustybuns/game-controls`, with `fakePad` for tests.

See [the game's README](apps/git-recon/README.md).

</details>

### One controls menu and one UI kit for every game

Each game gets the same cog menu for controls and gamepads, and the same soft, bold buttons and panels, painted in its own colours.

<details><summary>More</summary>

- **`@rustybuns/game-controls`** is the Controls panel that each game shares: look sensitivity for mouse, stick and touch, invert Y, a key list, gamepad support and profiles, saved for each game. Its sections fold, and a game can wear the house skin or its own theme. A game that passes `quality` gets a Rendering section (Auto, Low, Mid, High, and a Display tab when it uses tabs), and `lean` leaves out the rows it does not honour instead of greying them. `picks` adds a game's own one-of-a-few choices to the Vision section: Mythic Masters uses it for **Fight camera** (Close or Wide).
- **`@rustybuns/ui`** is the house kit: design tokens and small DOM components (button, chip, toggle, slider, tabs, panel, dialog, toast) with no dependencies. A game changes its look with CSS custom properties, not by forking the components. codeSplitter, eqosys, the Playground and the games use it.
- The eqosys surfaces in a game (the account chip, the report form, the lobby, the spaces panel, the tutorial card) take the same tokens, so they look like part of the game.

</details>

### Accessible by default

You can use the docs site with only a screen reader and a keyboard. It has reading settings: dyslexia-friendly fonts (Atkinson Hyperlegible, OpenDyslexic), larger text and wider spacing.

<details><summary>More</summary>

Our aim is WCAG 2.2 AA. The reading settings and the theme are also WebMCP tools, and thus an agent can change them for you. [ACCESSIBILITY.md](ACCESSIBILITY.md) tells you what is covered and how to report a barrier.

</details>

### A path to climb in each region

In each of the first nine regions of Mythic Masters, one side path leaves the trail and climbs for one to two minutes. At the top you see where you go next, and the Book says a line it says nowhere else.

<details><summary>More</summary>

There is a fire tower on a dune, a rope bridge, a walk round a dead cypress, and more. In five of them there is a fast way down: slide on the sand, or jump. You always land in sand or in deep water. The trail stays as it was, and the climb is a choice.

</details>

### Regions you can tell apart by their skyline

In Mythic Masters, each region now has its own kind of land: mesas and arches in the desert, a wall of mountains along the northwest coast, granite domes and lakes in the north woods, giant old cypresses over the bayou, green volcanoes on the islands. In the Maya lowlands and the Amazon, tall kapoks with winged roots stand over feather palms, red heliconias and elephant ears. Rivers fall off cliffs, and tree roots hang over their banks. From the trail you can see one huge landmark far off. Each region also has high places with a red flag on top. Climb one and the map clears round you, and you are told which way the trail goes on.

<details><summary>More</summary>

`src/world/landform.ts` stands one landform per region on the real elevation. It only raises ground, and it keeps back from trails, rivers and places, so an old save finds everything where it was. A cliff slows you to a scramble but never stops you. Lakes have one water level each. Agents use `world.landform(n)` to find the landmark, lookouts, lakes, arches and waterfalls.

</details>

### Caves you walk down into, on real underground ground

In Mythic Masters, each playable region has a cave mouth on its open ground. Walk in and you go down through 3 to 6 chambers. You wade a pool, push through a squeeze and follow a low passage out onto a ledge over the great room: a hall about 15 m high, where the region's wild ones wait a level or two higher beside a cache. In the desert it is 24 m high, daylight falls through a hole in its roof, and at dusk the bats leave by it. A long slope takes you back up.

<details><summary>More</summary>

`src/world/caves.ts` is a pure layout, seeded from the region's number. Chambers are discs and tunnels are lines, and each has its own floor height. A step climbs no more than 45 cm and drops any distance, so a ledge goes one way only. Each region has its own theme: a bog-iron mine, a coal seam with rails and carts, a talus cave, a lava tube with a skylight, a sea cave with a wreck, a slot canyon mine, a drowned sinkhole and a show cave. `src/world/cavity.ts` carves the whole cave as one hollow, so its walls have no gaps, and `src/world/formations.ts` grows the stalagmites, columns, curtains and rimmed pools, always off the floor you walk. `src/world/cave-light.ts` works out the lamplight once as you walk in. Agents use `world.enterCave(id)`, `standCave(x, z)`, `faceCave(x, z)` and `state().cave`.

</details>

### Titans: legends too big to fight, that you run from

In Mythic Masters, some legends are too big to fight. A 60 m megalodon hunts off the Pine Barrens coast, a 300 m leviathan off the Pacific Northwest, and a blue ox 90 m tall walks the Great North Woods. The birds go up, the ground shakes, and it comes. Run, or hide in the trees, at a fire, in a town or at a cave mouth. If it gets you, the Book pulls your soul back to your last fire and complains about it. You lose nothing you bound. A titan of the sea comes up only in deep water. The first time each one finds you, it comes in a film of its own. For the ox, one of the hills across the lake stands up. For the leviathan, two lights out at sea look back at a lighthouse. Running from the ox is a chase: it gets faster, the world shows you which way to run, and getting away pays.

<details><summary>More</summary>

Running from the ox is a chase you play. Smoke stands over every fire, cabin and door it can't follow you to, and birds fly past you toward the one to run for. Its hooves knock the trees down and shake the ground harder as it gets close. It gets faster twice, so running straight away is not enough. Cut through trees to slow it, cross water to bog it down, or run across its path, because it turns slowly. You get away when you reach safety, when it loses you, or when you outlast it. Every beast in your line-up gets XP for the distance you ran, and your best run is kept in the Book.

`src/world/titans.ts` holds the rules with no drawing: the titans as data, the phases (omen, rise, hunt, leave), and one step of a hunt. The world clock and the region decide when one rises, about one day in three, so a party sees the same one. With friends near, one page leads the hunt and tells the room once a second where the titan is, and the others follow it. So it rises in one place and goes for one of you, on every screen. Each titan is faster than you and much slower to turn. The ox aims each hoof at where you stood when it lifted, a shadow shows where it will land, and its print fills to a pond. The film plays when you walk alone, and the hunt waits for it. Any key skips it, and then you have three seconds to run. Live through one and the Book writes its page. The words are in `content/titans.json`. The ox's chase is `stepChase`, `refugeFor` and `GAITS` in `titans.ts`, and `src/world/chase-view.ts` draws the smoke, the birds, its shadow and the falling trees. With friends near, each of you gets away alone and the ox hunts on; alone, it turns to go. Agents use `mythicMasters.titans.summon(id)`, `stage(id)`, `skipTo(phase)` and `state()` (`run` is your metres, near misses and how it ended); a person uses "Summon a titan" in the Cmd+K menu.

</details>

### A puzzle dungeon guards each mythic's lair

In Mythic Masters, the first eight lairs each have a short dungeon in front of the fight. Work the water in a drowned cedar mill, turn a beam of light with mirrors, or knock on a drum to hear your way in the dark. If your party has a swimmer, a flyer, a heavy beast or a quick one, it can open a shorter way. If you are stuck for a minute, the Book gives you a hint. You beat each dungeon once, and then the lair stays open.

<details><summary>More</summary>

The first time you reach the Jersey Devil's lair, a film shows you the way in. You turn an iron wheel, the swamp drains away from a drowned mill, and its doors open. Any key skips the film.

`apps/mythic-masters/src/world/locks.ts` has the rooms and the rules, with no drawing in it. A solver in the same file finds the shortest way out of any state, and a test uses it to prove that no line-up can get stuck. `lock-view.ts` draws the rooms and `lock-sound.ts` makes the sounds. A saved game that already reached a lair keeps it open. Agents use `world.enterLock(n)`, `lockRoom(k)` and `state().lock`.

</details>

### Q Builder: one mode at a time, the whole width each

Q Builder has a rail of four modes on the left: Signal (the scope), Circuit (the schematic you click to swap parts), Edit (add, remove or rewire parts, on a card that floats over the schematic so you see what you change; fold it to its title) and PCB (the board from its Gerbers, Print, the kit, and Remake in tscircuit). Pick one and it fills the page beside the rail. The page opens on the mode you used last. On a phone the rail is a row above the panel.

<details><summary>More</summary>

`apps/fm-daw/src/builder/main.ts`. The rail is a tablist: the arrow keys walk it. Agents use `qbuilder.mode("signal" | "circuit" | "edit" | "pcb")` and `qbuilder.state().mode`.

</details>

### Hide among the stone columns of the newest national park

Park Hide & Seek has all 64 US national parks. The new one is Chiricahua, in Arizona, a national park since October 2026. You land in Echo Canyon, on its real ground, between tall columns of volcanic rock and boulders that balance on thin necks.

<details><summary>More</summary>

- A column hides you. A ranger can't see through it, so you can keep it between you and them and move round it.
- Oaks, junipers, pines and agaves grow between the rocks, and there is always room to walk between two columns.
- The columns are props, not ground: `rocks: "columns"` on a zone's row in `apps/park-hide-seek/src/zones/index.ts` turns on `raiseColumns` in `src/zones/zone.ts`.
- `column`, `balanced`, `oak`, `juniper` and `agave` are in `packages/models/src/flora.ts`, built from a seed, for any app.
- The test is `apps/park-hide-seek/tests/chiricahua.test.ts`: the columns block sight, every bush can be walked to, and bots play a whole match there.

</details>

### A Sound Guy Simulator night runs from load-in to the truck

On tour, every venue's Enter opens the doors and puts the night's pay in the bank, from the first gig to the red-rock amphitheatre. The night isn't over at doors. L strikes the rig, and T shuts the truck. If the truck shuts after curfew, the venue's fine comes off that night's pay. Then you are back at home base, and its last line names the fine.

<details><summary>More</summary>

`apps/load-in/src/main.ts`: `venue()` is the one door for every venue's doors, and `shutTruck()` ends the night. The fine is `settleLoadOut` in `src/tour.ts`. Agents use `loadIn.doors()`, `strike()`, `shut()` and `state().tour`. The journey is `test/tour-night.test.ts`.

</details>

## Nerdy things RustyBuns gets you

The parts that a team will be glad to find in the stack. Each has its own entry above:

- **Your machine stays usable.** [Background work that steps aside](#background-work-that-steps-aside-experimental) runs low work in a CPU and memory budget. [The Two Fronts balance sim](#thousands-of-battles-at-low-priority) uses it for thousands of headless battles.
- **A fast loop, with numbers.** [Build timings](#a-fast-loop-and-it-tells-you-how-fast) are saved for each step.
- **Free local twins.** [Every Cloudflare binding has an easy local twin](#every-cloudflare-binding-has-an-easy-local-twin), and [a plan comes before anything costs money](#plan-step-plan-before-anything-costs-money-see-the-resource-matrix).
- **A swarm of agents that does not jam.** [Release rings](#release-rings-ship-all-day-and-only-good-code-climbs-out) keep `main` moving while a bad change is found and reverted. [Mervin and Ester](#merges-that-settle-themselves-with-no-ai-and-no-tokens) settle merges and sort red checks with plain code, and [preflight](#know-before-you-open-a-pr-whether-it-will-merge) sees a clash before anyone waits on it.

## What's the catch?

- **No native menus, tray, installers or auto-update yet.** If you need a window that feels native today, use Electron or Tauri. Mac signing and notarization are built in (`build desktop --sign`, `--notarize`) and need only an Apple Developer ID. Windows signing is not built yet.
- **The desktop app is a Chrome tab, not its own window.** It renders in the user's Chrome (or default browser), not in a bundled browser. When the user closes the tab, the host does not stop. The app has no dock or taskbar entry, and the user must have Chrome installed. There are no deep links (`myapp://`), file associations, global shortcuts or native file dialogs. System access is not the gap: the Bun host has the filesystem, processes, sqlite and FFI. The window and the OS hooks around it are missing. A thin native window around the same host (Tauri, for example) can add them, and the backend does not move.
- **To update, the user downloads a new binary manually.** The plan: the host fetches a new hashed binary, checks the hash, replaces itself and restarts. A Worker or R2 serves a manifest. On a Mac, the new binary must be signed and notarized, or Gatekeeper can quarantine it. This is not tested.
- **You build on macOS or Linux, not on Windows.** Windows is a target, not a build machine. Build the Windows binary on a Mac or a Linux server. A Rust cdylib cross-compiles only to Linux (in Docker). wasm crates go anywhere.
- **Windows has the fewest tests.** CI boots one app with no backend on Windows on Arm. No app with a backend runs on Windows in CI yet. If you build in WSL or run a binary on Windows (x64 or Arm), [tell us](https://github.com/QuinnsCode/RustyBuns/issues/new) what worked and what did not.
- **The binary is approximately 60 to 110 MB**, because Bun is in it. The size depends on the app. It is one file with no install step, but it is not small.
- **The twins are not workerd.** They are the production runtime for the laptop and the box, not a copy of the Workers runtime. The limits match. Some bindings (Vectorize, Workers AI, the Worker Loader) are stand-ins. `rustybuns dev` still runs workerd for edge work. The full list is in [Where the twins differ from the edge](ADOPTION.md#where-the-twins-differ-from-the-edge).
- **Same code, different assumptions.** The desktop has a long-lived process, one user and a local sqlite file. The edge has isolates that start and stop, many users and D1. There is no sync between them. These differences change app logic, not only bindings: [Where the same code stops being the same](ADOPTION.md#where-the-same-code-stops-being-the-same).
- **Alpha, one maintainer.** The examples are the test bed, not a portfolio. More in [Questions people ask](ADOPTION.md#questions-people-ask).

Do you have a web app with a backend, and do you want it on a laptop, on the edge *and* on a server? No other tool does all three from one codebase.

## Try them

**Say hi:** I am Ryan Quinn, [QuinnsCode](https://github.com/QuinnsCode) on GitHub. Put bugs, ideas and "this broke on my machine" reports in [issues](https://github.com/QuinnsCode/RustyBuns/issues).

**Someone else's app, unchanged:** [TerraViz](https://github.com/zyra-project/terraviz) by The Zyra Project, led by Eric Hackathorn (NOAA Global Systems Laboratory), Apache-2.0. It is a Pages app with a 3D globe, approximately 100 API routes, D1, KV, R2 and Vectorize. `bun apps/terraviz-demo/run.ts` clones it and runs it on Rusty Buns with no code changes. This only shows how Rusty Buns maps an existing app to its primitives. It is not a fork, and TerraViz's code is not in this repo. Credit, license and run instructions: [apps/terraviz-demo](apps/terraviz-demo/README.md).

**Try one with no build:** Download the desktop binary for [Hippo Tycoon](https://github.com/QuinnsCode/RustyBuns/releases?q=hippo-tycoon-v&expanded=true), [Park Hide & Seek](https://github.com/QuinnsCode/RustyBuns/releases?q=park-hide-seek-v&expanded=true), [Super Spy Splat Shot](https://github.com/QuinnsCode/RustyBuns/releases?q=splat-spray-v&expanded=true) or [FM Groovebox](https://github.com/QuinnsCode/RustyBuns/releases?q=fm-daw-v&expanded=true). Each is one file for Mac, Windows or Linux. They are not signed yet:

- **On a Mac**, the first launch needs one Terminal command. The release page has it. [APPLE_SIGNING.md](APPLE_SIGNING.md) is the plan to fix that.
- **On Windows**, click past SmartScreen. [WINDOWS_LINUX_SIGNING.md](WINDOWS_LINUX_SIGNING.md) is that plan, and it tells you that Linux needs no key.

To run them from source, see [EXAMPLES.md](EXAMPLES.md). It has two lines for each app, and you need no experience.


## Read more

- [ABOUT.md](ABOUT.md): why it exists (it started with grass) and who makes it
- [GETTING_STARTED.md](GETTING_STARTED.md): the full procedure, step by step
- [MAC_SETUP.md](MAC_SETUP.md): how to set up a new Mac to run the office and agents, and a second Mac as their test machine
- [AGENT_PROMPTS.md](AGENT_PROMPTS.md): prompts that you paste into your coding agent to try Rusty Buns on your repo
- [REFERENCE.md](REFERENCE.md): each command and config key, the host, the Hetzner and Railway boxes, LAN multiplayer, and who holds the keys to secrets
- [ADOPTION.md](ADOPTION.md): who it is for, and how to adopt it (and remove it)
- [ACCESSIBILITY.md](ACCESSIBILITY.md): what is accessible today, the reading settings, and how to report a barrier
- [COSTS.md](COSTS.md): what each deploy can cost you, and how to set a limit
- [FRAMEWORKS.md](FRAMEWORKS.md): frameworks other than Vite + React
- [FRAMEWORK_COVERAGE.md](FRAMEWORK_COVERAGE.md): how many real GitHub apps for each framework run with no changes
- [notes/ROADMAP.md](notes/ROADMAP.md): the resource matrix, and the build order for what is built and what is not
- [notes/INBOUND_TCP_GRPC.md](notes/INBOUND_TCP_GRPC.md): raw TCP and gRPC into Workers (Cloudflare beta, 2026-11-19), its Pro-zone cost gate, and where it would help (codeSplitter over ssh first)


### The Event Planner is its view, full window, with everything else a button away

On `/rooms.html`, the 3D view (or the blueprint) fills the window under the bar. **Add piece** opens a shop, the same one a studio room's Add is: walls and booths, instruments, furniture, speakers and materials, each shown as the 3D model you get. The one you pick turns on a stand with what it does and how big it is. Press **Place it** and the shop closes with the piece in your hand, shown beside Add piece (press it to put it down). **Turn** and **Remove** are buttons in the bar, and **Furnish it for me** dresses the whole room. Down the right, **Event**, **Sound**, **PA**, **Size** and **Room** open one full-page sheet with a tab each. Each panel's sections are tabs down its side, so one small part shows at a time. The Event tab opens on its name, start time and going live.

<details><summary>More</summary>

- The page is `apps/fm-daw/rooms.html` and `src/studio/page.ts` (`renderTools`, `renderPanels`, `sections`). The shop is `piece-shop.ts`, its catalog `pieces.ts`, and the stand both shops share `shop-kit.ts`. A panel's sections are cut at its headings after each redraw, so the panels keep drawing their HTML as before.
- The plan lesson's steps point at Add piece, at the PA button or at the right sub-tab while what they name is out of sight.
- `test/rooms-full-view.test.ts` opens Add piece and both kinds of tabs at a laptop and a phone size.

</details>

### Two hands on one knob end on the same value for everyone

In a Qollab Studio sesh, two people can turn the same knob at the same moment. Every screen now ends on the same value. The later turn wins, on the sesh's shared clock. For two turns at the same moment (within about 10 ms), the person higher in the room's **queue order** wins. The queue starts as the order people joined. The maker or a leader drags people up and down by the grip in the People panel (or uses the arrow keys on it). On a phone or tablet, where drag does not work on touch, each person has up and down buttons instead. The room keeps the order with its grants.

<details><summary>More</summary>

- `src/stamps.ts`: each last-writer-wins edit (a knob, a global, a track's mute, solo or name, an EQ, a track's notes or automation) carries `{ at, rank }`. `apply` (src/project.ts) puts an edit on only if its stamp beats the one kept for that thing, so the World and every page agree whatever order the edits arrive in.
- The queue order is `order` in the grants (src/grants.ts). The World puts a stamp's rank back to its maker's real place if the stamp claims a higher one. The World drops the stamps when the room empties, so the saved song does not grow.
- The World also puts a stamp's time back to now if it is more than a second (`JUMP_MS`, the clock's error) ahead of the shared clock, so a page can't hold a knob with a time from the future. The World reads the leader's clock from its last answer to a ping. With no leader in, it uses its own clock.
- Edits are stamped only after the page's clock has synced. The desk, the jam room, the gear room's mixer, the phone remote and agents all stamp their own edits. The remote and the gear room keep the shared clock only for the stamps.
- `test/world-fuzz.test.ts`: eight seeds with every player on one knob, and one where the maker reorders the queue mid-sesh.
- `test/agent-stamps.test.ts`: an agent turns a knob first but its edit arrives last, and the World, the page and the agent all keep the page's later turn.

</details>

### Mythic Masters: how a creature is built decides when it can be hit

A light creature swings sooner and dodges for longer. A heavy one plants its feet and walks through a quick hit. Dash or raise your guard just as a blow lands and the attacker is left open: stars circle its head and a yellow ring closes on it while it lasts. A fist over a creature winding up means a jab stops it; a crossed-out fist means it won't. Quick, strong and big moves beat each other in a circle.

<details><summary>More</summary>

- `bun scripts/frames.ts` (in `apps/mythic-masters`) plays every move of every creature and prints its frames, what it is worth on a hit and on a guard, its reach, and its box against the drawn model. `--odd` prints only what breaks a rule, `--circle` plays the circle, `--fights` says what the bots do with it.
- `?a=sasquatch&b=hodag&lab=1` draws the boxes and frame states over a fight, with slow motion and frame step.
- `src/tells.ts` draws the fists and stars. `bun scripts/tell-shots.ts <dir>` stages one still of each.
- `src/shape.json` holds each model's measured reach and width. Run `bun scripts/frames.ts --shapes` after a model is rebuilt.

</details>
