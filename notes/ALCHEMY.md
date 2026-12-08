# Alchemy in Rusty Buns

`packages/cli/src/gen/alchemy.ts` writes `.rustybuns/alchemy.run.ts` from `rustybuns.config.ts`, and the CLI runs
`alchemy plan`, `deploy`, `drift`, `destroy` and `dev` on it. The longer map of what Alchemy offers that we don't use
yet was PR #2234 (closed, not merged); its follow-ups are issues. This file keeps what is built.

## Where the state lives

The config's `state` picks the store. One guard reads it, `StateStore` in `packages/cli/src/state-store.ts`, for the
config reader (`config-schema.ts`), the generator and the CLI.

| `state` | Store | Lock |
|---|---|---|
| `"shared"` (default) | `Alchemy.localState()`. `.alchemy/state` is a symlink into `<git common dir>/rustybuns/alchemy/<app path>`, so every worktree on this machine sees one state per app (`state.ts`) | Ours: `<base>/lock`, one `rustybuns` at a time, taken over when its process and its alchemy child are gone |
| `"project"` | `Alchemy.localState()` in this directory's `.alchemy/state` | None |
| `"postgres"` or `{ postgres: { urlOp } }` | `postgresState()` from `@alchemy.run/sql/PostgresState`, URL from `ALCHEMY_STATE_DATABASE_URL` | Alchemy's: a session advisory lock per (stack, stage), taken at the first state operation, checked again from a second connection, released when the connection drops. Ours is not taken |

Why Postgres and not `Cloudflare.state()` (#2237): we already make Neon, the Postgres store's lock is documented, and
the Cloudflare store's Worker sends telemetry even with `DO_NOT_TRACK` set.

What `"postgres"` needs:

- `experimental.wheel`, because `.env.schema` names `ALCHEMY_STATE_DATABASE_URL` (stack only, never bound to the
  app) and varlock resolves it. `urlOp: "op://vault/item/field"` makes that line a 1Password reference; without it
  the value comes from the shell. Never a value in a file.
- `@alchemy.run/sql` and its optional peer `@effect/sql-pg` in the app, pinned to the deploy set
  (`POSTGRES_STATE_DEPS`). `plan` and `deploy` say the install line when either is missing.
- A pool with at least two connections (the store keeps one for the lock). A Neon pooled URL is fine.

Not covered yet with postgres: the helpers that read state files directly (`adoptNote`, `deployedIn`,
`unexportedClasses`, `strayState`, hemyviz) see no local files, so they read as "nothing deployed".

## Moving state between stores

`rustybuns state export [file] [--stage s]` reads the store the config names now and writes one JSON file:
Alchemy's `exportState()` records (`{ stack, stage, fqn, state }`), plus each stage's stack output, encoded as
Alchemy writes state. Secrets are in plain text, so the file is created 0600 and never overwritten. The default file
is `.alchemy/state-export-<app>[-<stage>].json`, which `.gitignore` keeps out.

`rustybuns state import [file] [--stage s]` reads that file through the `StateFile` guard and writes each record into
the store the config names now. It refuses a stage that store already holds anything in. It writes with `set()` and
not `syncState()`: `syncState` makes the destination a mirror, so it deletes every other stack in a shared database.

Both run `.rustybuns/state-move.ts` with the app's own Alchemy, under varlock when the app has a wheel, behind our
lock when the store is the shared local one.

The cutover for one app:

1. `rustybuns state export` with the config still on `"shared"`.
2. Set `state: { postgres: { urlOp: "op://..." } }`, `rustybuns generate`, add the two packages.
3. `rustybuns state import`.
4. `rustybuns plan` shows no creates for what was deployed; then one `deploy`.

The deploy tools are shared, one copy per Alchemy version, in `~/.rustybuns/tools`: [SHARED_TOOLS.md](SHARED_TOOLS.md).
