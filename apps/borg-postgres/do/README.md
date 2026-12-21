# Postgres in a Durable Object: the spike

> **What it asks:** can a preview's Postgres be a Durable Object instead of a Neon branch: made by its first
> request, branched with one call, gone with the stage, with no API key and no extra resources in the deploy?

Real Postgres 18.3 (PGlite 0.5.8, the same package the desktop twin uses) runs in a SQLite-backed Durable Object,
one per database name. It works in local workerd today. It doesn't deploy as is: see "Before it can go live".

## Run it

```sh
cd apps/borg-postgres
bun do/setup.ts                                        # PGlite's files, an empty cluster, the callback modules
(cd do && bunx wrangler@4.156.0 dev --port 8799)      # leave running
bun do/bench.ts                                        # seeds the template, then times five runs
```

Then `curl '127.0.0.1:8799/q?name=pr-12&sql=select%20version()'` makes database `pr-12` and asks it.
`/branch?name=pr-12-b&from=pr-12` copies one, `/restart?name=pr-12` throws the instance away as an eviction would.

**The app on it, over the wire protocol (#6204).** borg-postgres's own `src/worker.ts`, unchanged, with its postgres.js
connections opened on the DO:

```sh
(cd do && bunx wrangler@4.156.0 dev -c app.jsonc -c wrangler.jsonc --port 8798)   # both Workers, one workerd
curl -X POST --data-binary @do/src/template.data 127.0.0.1:8798/seed
bun story.ts http://127.0.0.1:8798                                                   # insert, types, transaction, concurrent
```

`/q?sql=...` on 8798 asks the person's DO directly (`select * from pg_prepared_statements`, say).

## What it measured

Local workerd on the office Mac (M-series, 16 GB), five runs, milliseconds. The first column is the stock spike
(2026-11-24); the second is after the memory fit (2026-11-26, #6203, below):

| Step | Stock, median (max) | Fitted, median (max) |
|---|---|---|
| New database, first query | 315 (571) | 148 (283) |
| Warm query | 7 (39) | 5 (8) |
| 10k rows written and saved | 530 (578) | 237 (297) |
| After a restart (eviction, deploy), first query | 391 (474) | 143 (164) |
| Branch of a database holding 10k rows | 342 (660) | 157 (182) |
| WASM memory with 10k rows | 184 MB | 64 MB |

A saved database is 2.4 MB (gzip tarball of the data dir, mostly the empty cluster; 4.8 MB stock).

**With page saving (PageFS, #5866 step 2), 2026-11-26, same Mac, five runs:**

| Step | Median | Max |
|---|---|---|
| New database, first query | 683 | 785 |
| Warm query | 4 | 6 |
| 10k rows written and saved | 96 | 116 |
| One row written and saved (1 page) | 4 | 5 |
| After a restart, first query | 145 | 159 |
| Branch of a database holding 10k rows | 1226 | 1454 |

Writes now cost the pages they change, and a restart reads only the pages Postgres asks for. The price: a new
database or a branch unpacks the template's tarball into page rows (about 33 MB stored, uncompressed, against the
4.8 MB gzip dump), so it is about twice as slow to make and holds seven times the storage. These numbers predate the slimmed cluster
(step 1, below: no template0/template1, a 1 MB WAL segment), which shrinks what each copy unpacks; copying page rows
between DOs instead of a tarball is the other fix.
The Worker uploads at 3.5 MB gzip (10.6 MB raw; it was 5.5 MB gzip, 16.4 MB raw, before the slim `pglite.data`, #6252,
`wrangler deploy --dry-run`, 2026-12-03): under the paid plan's 10 MB, still just over the free plan's 3 MB.

**What a deploy does differently.** A Neon-backed stage (`origin: { neon }`) creates a Neon branch and a Hyperdrive
config at deploy and deletes both at destroy, behind `NEON_API_KEY`. Here a deploy creates nothing: the database is
made by the first request (about 0.3 s), a branch is one HTTP call, and `destroy` takes it with the DO namespace. No
secret, no Touch ID, no API calls for an agent to make or wait on. The cost moves into the Worker upload, which is
3.5 MB bigger on each deploy.

## What it costs

Durable Objects on Workers Paid ($5 a month already paid): requests $0.15 per million (1 million included),
duration $12.50 per million GB-s (400,000 GB-s included), SQLite storage $0.20 per GB-month (5 GB included).
Rates from Cloudflare's Durable Objects pricing page; check it before relying on them.

| Use | Per preview database |
|---|---|
| Storage, 5 MB | 1,000 of them fit in the included 5 GB |
| Awake time, billed at 128 MB while it handles requests (asleep when idle) | 1 hour of use = 450 GB-s; the included 400,000 GB-s cover about 890 hours a month |
| Requests | a busy preview's few thousand are lost in the included million |

So a preview database is $0 on the current plan unless previews run hundreds of active hours a month. Neon's free tier
(0.5 GB a project, 100 compute-hours a month, per `packages/cli/src/costs.ts`) is also $0 at this size. The gain isn't
the bill: it's no second vendor, no key, and a database that exists 0.3 s after you name it.

## How many envs fit

One person's DO holds at most **100 envs** (`MAX_ENVS` in `memory.ts`). The next new one is refused before its
`create schema`, with Postgres error 53400 naming the limit; envs already there keep working. The count is read from
Postgres, so it survives a restart, and `drop schema env_<name> cascade` makes room.

Why 100: a Durable Object has 128 MB for everything. PGlite starts with 64 MB of that as WASM memory, and the rest goes
to up to 8 MB of clean pages, 5.2 MB of PGlite's buffers, the Worker's 10.6 MB of code, the JS heap, and up to 32 MB of
unsaved pages during a big write. That leaves no safe room for WASM memory to grow, and its first growth is 13 MB. An empty
env costs next to nothing; what adds up is each table an env has touched, which Postgres's one session keeps in its
caches. Measured in Bun on the fitted build over PageFS, 2026-12-20, each table with three indexes, a check and 20 rows:

| Every env has | WASM memory grows past 64 MB at env | At 100 envs |
|---|---|---|
| no tables | not by 1,000 | 64 MB |
| 20 tables | 241 (to 77 MB) | 64 MB, 233 MB stored |
| 50 tables | 140 (to 77 MB) | 64 MB, 588 MB stored, plus about 5 MB of JS heap for PageFS's 35,564 file entries (measured in Node) |

So 100 stays under the first growth even when every env has 50 tables, with 40 envs to spare. It counts envs, not what is
in them: one env with far more tables, or a query that sorts a lot, can still grow the memory. A deployed DO hasn't
confirmed these numbers yet (the live check, #6203).

## How it works, and the three things workerd needed

- **No initdb in workerd.** Emscripten's `addFunction` compiles a tiny WASM module at runtime for each JS callback,
  and workerd forbids compiling WASM at runtime. So `setup.ts` runs initdb once in Bun and saves the empty cluster.
  The Worker keeps it in a `__template` DO (`POST /seed`), and every new database starts as a copy. A branch is the same copy, from another database.
- **Precompiled modules.** PGlite itself also uses `addFunction` (two trampolines), and the first plpgsql function or
  `DO` block loads `plpgsql.so`, a WASM file it compiles on the spot. `setup.ts` records the bytes of all three, the
  bundle ships them as `.wasm` modules, and `src/shim.ts` hands back the precompiled one when
  `new WebAssembly.Module(bytes)` asks for the same bytes (matched by size, then a digest). Another Postgres extension
  needs its `.so` in `MODULES` (`slim-data.ts`) and a line in `setup.ts`'s boot that loads it; `setup.ts` fails if one
  didn't load. `test/do-plpgsql.test.ts` runs plpgsql under `wrangler dev`.
- **No `nodejs_compat`, and a fixed `import.meta.url`.** With the flag, Emscripten takes its Node path and calls
  `process.binding`. Without it, it reads `self.location`, which the shim fills.

A failure inside PGlite (initdb, a refused compile) hung the request at 100% CPU instead of throwing. In production
the CPU limit would end it, but look for a hang first when this breaks.

## Before it can go live

1. **Memory (done locally, #6203; the live check is still to run).** Stock PGlite asks for 128 MB of WASM memory at start
   (smaller fails to link), and Postgres's default 128 MB of shared buffers grows it to 184 MB at boot: past a whole
   Durable Object's 128 MB before the JS heap. `memory.ts` fixes both without a source build. The wasm imports its
   memory, so Emscripten's `INITIAL_MEMORY` only sets that import's floor (static data ends near 3 MB, the heap grows on
   demand), and `setup.ts` rewrites the floor to 64 MB in the copied `pglite.wasm`. The template is slimmed before
   it's saved: 1 MB WAL segments (`--wal-segsize=1`), only the `postgres` database (template0 and template1 dropped;
   each preview env is a schema), and `shared_buffers = 16MB` in `postgresql.auto.conf`, so every copy boots with
   it. With 10k rows WASM memory stays at 64 MB (`bench.ts` prints it from each reply's `memoryBytes`).
   **The slim `pglite.data` (#6252).** Stock PGlite's 6 MB `pglite.data` stays in the JS heap whole (Emscripten
   hands each file a `subarray` of one buffer). `slim-data.ts` cuts it to 206 KB, 30 of its 699 files: no initdb
   inputs (a copy boots from the template, made with stock PGlite), no ICU (the cluster collates with libc C.UTF-8), 18
   time zones (`ZONES`: UTC and its aliases, America/New_York and other common ones) and the `Default` abbreviations,
   and of `lib/postgresql` only `plpgsql.so`. PGlite reads its file list from its own `index.js`, so `setup.ts`
   also writes a copy of that with the new list into `src/pglite/` (beside a `package.json` carrying the stock
   `browser` map), and `wrangler.jsonc` aliases `@electric-sql/pglite` to it. In Bun, on the Worker's path, the
   array buffers PGlite holds outside WASM memory went from 16.9 MB to 5.2 MB and the JS heap from +169 MB to +151 MB.
   What the cut refuses, with an error and not a hang: another time zone (`invalid value for parameter "TimeZone"`;
   add it to `ZONES`), full text search with a language config (`could not access file "dict_snowball"`; `simple`
   works; add `dict_snowball.so` and the stop files back for it), ICU collations such as `"unicode"`, and client
   encodings other than UTF8.
   plpgsql functions, triggers and `DO` blocks run in workerd (#7016, "Precompiled modules" above).
2. **Saving.** Done: `src/pagefs.ts` keeps Postgres's 8 KB pages as DO SQLite rows (all-zero pages take no row),
   written in one `transactionSync` after each query, before the reply goes out. Tested in Bun over bun:sqlite
   (`test/pagefs.test.ts`) and run in local workerd by `bench.ts` (numbers above).
3. **How an app reaches it (done locally, #6204).** One DO per person, each env a schema in it (the owner's design on
   #5866). `Pg.connect()` serves the Postgres wire protocol on a stub's TCP `connect()` (`src/wire.ts`): it answers
   the startup phase itself (no password: only code holding the binding can connect), reads the env from the
   StartupMessage's `database` (lowercase letters, digits, dashes; anything else gets a 3D000 error and a close), and
   hands each message to the desktop's `SessionQueue` (`@rustybuns/shell-bun/pglite-session`, the same class, moved out
   of `pglite.ts` so it imports no Node). The queue makes schema `env_<name>` once and sets it as `search_path` at the
   start of each of the connection's turns. For local runs `app.jsonc` hosts the app: wrangler aliases its
   `import postgres from "postgres"` to `src/postgres-do.ts`, which passes postgres.js a `socket` that is the stub's
   `connect()`; the URL's host names the person, its database the env. `bun story.ts` passes 4 of 4 against it in
   local workerd (2026-12-03), warm requests 8 to 60 ms.
   Two things it found: PGlite 0.5.8 hands an `execProtocolRaw` reply to the last stream's `onRawData` as well, so the
   queue's own messages (the `SET`, a leaving connection's rollback) now go through a stream that drops them; and a
   leaving connection's statements were dropped with a plpgsql `DO` block, which couldn't load here then, so 21
   statements stayed behind per story run. Parse statements now close with Close messages (0 left); SQL `PREPARE`
   still uses the `DO` block, which loads since #7016.
4. **The binding.** A `hyperdrive` binding with an edge twin (the DO, in place of Neon) that the Alchemy stack emits
   instead of `Neon.Branch` plus `Hyperdrive`.

psql from outside (the demo's orange button) needs Spectrum to bring TCP in, priced separately. Previews don't need it.
