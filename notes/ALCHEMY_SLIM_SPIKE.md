# A slim Alchemy: 29 MB instead of 576 MB, for Cloudflare stacks only (#7302)

**For the owner to decide: is a 95% smaller deploy download worth owning a repackaged Alchemy that we rebuild and recheck on every Alchemy bump?**
Nothing uses the slim copy yet. The spike PR changes no app and no CLI path, as #7302 asked.

## What was measured

`bun scripts/alchemy-slim-spike.ts <out dir> [--min]` builds it from the shared deploy set (`~/.rustybuns/tools/deploy/2.0.0-beta.87`), on a Mac, 2026-12-06.

| | On disk | What it holds |
|---|---|---|
| Shared deploy set today | **576 MB** | `alchemy`, 5 providers, all 442 AWS services, workerd, `effect` |
| Slim bundle | **10.2 MB** (5.7 MB minified) | `alchemy`, `@alchemy.run/cloudflare`, the `effect` modules it reaches: 162 files |
| rolldown + its native binding | 18 MB | Kept whole: Alchemy bundles the Worker with it and loads the stack's TypeScript through its Oxc loader. |
| **Slim copy in all** | **29 MB** (24 MB minified) | |

The "~6 MB" in the issue is the minified bundle alone. rolldown can't be dropped: `plan` needs it, and it's native (one binding per platform).

Where the 547 MB went:

- `@distilled.cloud/aws` (149 MB): Alchemy uses only S3, credentials, endpoint, region and presign (for R2's S3 API). Tree-shaking keeps those.
- workerd (133 MB): imported at load, but only `dev` runs it. The slim copy has a stub with the real compatibility date.
- `@distilled.cloud/cloudflare` (61 MB) and `effect` (63 MB): only the reachable modules remain.
- Hetzner, Railway, Neon, frontend frameworks, esbuild, sharp, redis: not included.

## Does it work?

| Check | Result |
|---|---|
| `alchemy --help` | Works. |
| `plan` of a `.ts` stack shaped like a generated one (Worker + Browser binding, `localState()`), no credentials, `HOME` set to a scratch folder | It imports the stack, resolves services, loads state and computes the plan. Then it stops at `Provider 'Cloudflare' is not configured`, the same place as the full set. It loads in **0.22 s instead of 0.59 s**. |
| `alchemy/State` exports used by `state-store.ts` (`State`, `exportState`, `encodeState`, `reviveStateRecursive`) | Present. |
| `dev` | **Breaks**: `Cannot find module .../node_modules/Local.js`. The local runtime finds its files by relative path, and workerd is a stub. |

**Not checked:** a real `plan` or `deploy` with credentials (the Worker bundle step, the API calls), `destroy`, `drift`, `logs`, `profile`/`login`, `Cloudflare.Container`, Windows and Linux.

## What it would break

| Case | Risk |
|---|---|
| `rustybuns dev` | Breaks: needs workerd and Alchemy's local runtime files. **Fix:** `dev` keeps using the full set. But then the first `dev` downloads 576 MB anyway. |
| Ejected stacks (`rustybuns eject`) | An ejected stack can import any Alchemy or Effect module. The slim copy has only the 4 Alchemy entries and 4 `effect` modules in the script, so any other import fails with `not defined by "exports"`. An ejected stack that pins its own Alchemy is not affected (it never uses the tools folder). |
| `state: "postgres"` | `@alchemy.run/sql` is not in the bundle. These apps already keep their own set (`KEEPS_DEPLOY_SET`), so no change. Adding it would need `@alchemy.run/sql/PostgresState` as an entry and the `pg` driver. |
| Hetzner, Railway, Neon stacks | Not in the slim copy. They don't bundle as they are (a JSX pragma Bun can't read, an optional `mongodb` peer). These apps would keep the full set. |
| `alchemy` CLI commands | The whole CLI is bundled, so every command exists. But any command that runs a file found by path at run time (as `dev` does) breaks only when someone runs it, never at build time. |
| Every Alchemy bump | The entries, the files found by `import.meta.resolve`, and the workerd stub must be checked again by hand. Alchemy is beta and bumps every few days. |
| Generator changes | A new import in `gen/alchemy.ts` (for example `effect/Schedule`) must be added to the entries, or plan fails for apps that use it. A test could compare them. |
| Distribution | Building it on the user's machine first needs the full set, so it saves nothing. To save the download, we must **publish** it (an npm package, with rolldown as a normal dependency for each platform). npm publishing needs the owner. Alchemy is Apache-2.0: the package must carry its NOTICE and third-party licenses. |

## If the owner says yes

1. Publish the slim copy as its own package, versioned with Alchemy (for example `2.0.0-beta.87-slim.1`), built in CI from the script.
2. `DEPLOY_SET` in `packages/cli/src/deploy-tools.ts` installs it for Cloudflare-only apps. `dev`, Postgres state and other providers keep the full set.
3. A test fails when the generator imports a module that is not an entry.
4. One online `plan` and `deploy` of a real app through it before the switch.

## If the owner says no

The shared folder (notes/SHARED_TOOLS.md) already downloads the 576 MB once per Alchemy version, not once per app. A smaller step with less risk: ask Alchemy upstream to make `@distilled.cloud/aws` a per-service import or workerd an optional peer (the owner contacts upstream, not an agent).
