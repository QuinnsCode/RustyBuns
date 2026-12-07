# One shared tools folder for the deploy tools

**An app no longer carries Alchemy. One copy per Alchemy version lives in `~/.rustybuns/tools`, and the first `plan` brings it.**
This is the plan #7195 asked for. It was built in #7200 (the folder) and #7215 (36 apps drop the deploy set), and this note now records how it works and what was measured.

```
~/.rustybuns/tools/            (RUSTYBUNS_HOME/tools)
  deploy/2.0.0-beta.87/        alchemy + @alchemy.run/* + effect, 576 MB
  deploy/2.0.0-beta.90/        a newer CLI's set, next to the old one
```

## VoxModel, measured

A slim clone with `bun run get voxmodel`, on a Mac, 2026-12-06:

| | Packages | `node_modules` size | New disk used |
|---|---|---|---|
| Before (#7193, deploy set in the app) | 437 | ~1.1 GB | n/a |
| Now (no deploy set in the app) | 390 | **628 MB** | **135 MB** (free space before and after) |
| Shared folder, once per Alchemy version | n/a | 576 MB | ~6 MB when Bun's cache already has it |

So a fresh VoxModel downloads ~575 MB less. An app that never deploys never downloads the deploy set at all.
On a Mac, Bun installs with `clonefile`, so a copy of a package that is already in its cache uses almost no new disk. The shared folder saves the **download** on every Mac, and it saves **disk** on Linux, on Windows and in CI, where the cache is often on another drive or is new each time.

## The questions in #7195

### Which packages go in the shared folder

Only the deploy set (`DEPLOY_DEPS` in `packages/cli/src/glue/deploy-deps.ts`): `alchemy`, its providers and `effect`.

| Package | Size | Shared? | Why |
|---|---|---|---|
| `alchemy` | 10 MB | yes | The deploy tool. |
| `@distilled.cloud/aws` (through `@alchemy.run/cloudflare`) | 149 MB | yes | All 442 AWS services, as both `src` and `lib`. |
| `@distilled.cloud/cloudflare` | 61 MB | yes | |
| workerd (in the deploy set) | 133 MB | yes, as part of the set | Alchemy needs it. |
| Hetzner, Neon, Railway providers | 32 MB together | kept | Removing them is not worth the risk. |
| workerd (the app's own) | 144 MB | **no** | `@cloudflare/vite-plugin` and `wrangler` need it through miniflare for `dev`. To share it, we would have to patch how miniflare finds it. On a Mac, clonefile already shares its disk. |
| `effect` (the CLI's own) | 63 MB | **no** | `@rustybuns/cli` and `shell-bun` import it, so every app needs it. |
| `@electric-sql/pglite` | 26 MB | **no** | An optional peer of `shell-bun`. It is small and is used when the app runs. |
| `sharp` + libvips | ~20 MB | **no** | A miniflare dependency. It is small. |

### How an app gets the right version

The CLI makes a symlink, `<app>/.rustybuns/node_modules`, to `~/.rustybuns/tools/deploy/<version>/node_modules` (on Windows, a junction).
The generated `.rustybuns/alchemy.run.ts` finds `alchemy`, `@alchemy.run/*` and `effect` through that link first. It finds `@rustybuns/cli` and the app's own code in the app's `node_modules`, as before.
The version is the one this CLI pins, so a CLI upgrade gets a new folder and leaves the old one in place.

### How a version gets added and removed

- **Added:** the first `plan`, `deploy`, `drift`, `destroy` or `dev` that needs it (`ensureDeployTools` in `packages/cli/src/deploy-tools.ts`). It installs into a `<version>.tmp-<pid>` folder and renames that folder only when the install is complete. A stopped or parallel install never leaves half of one.
- **Listed:** `rustybuns tools` shows each set, its size and whether this CLI uses it.
- **Removed:** `rustybuns tools prune` keeps only this CLI's version and deletes half-done installs. `rustybuns tools clean` deletes all of them. Nothing outside the tools folder is deleted. An app linked to a deleted set installs it again on its next plan.

### What breaks, and what we did about it

| Case | What happens |
|---|---|
| An app with its own Alchemy pin (Rat Stack, `add deploy`, an ejected stack) | It keeps its own copy. If our old link is there, the CLI removes it. |
| `state: "postgres"` apps | `@alchemy.run/sql` must sit beside Alchemy, so these apps keep the set (`KEEPS_DEPLOY_SET` in `packages/cli/test/example-deps.test.ts`: borg-postgres, elysia-conduit, plus eqosys and hippo-tycoon for their own reasons). |
| Windows | A junction needs no admin rights. **Not tested yet:** #7301. |
| CI | CI does not run an online `plan`, so it never fills the folder. If it ever does, cache `~/.rustybuns/tools/deploy/<version>` keyed on that version. |
| `rustybuns smoke` | It does not plan, so it is not affected. It still links `@rustybuns/cli` into its scratch copy, as before. |
| A path that is already at `.rustybuns/node_modules` and is not our link | The CLI stops and tells you to move it. It does not delete it. |

## Next

- A slim Alchemy (Cloudflare only) measures 29 MB instead of 576 MB, but `dev` and ejected stacks break and every bump needs a recheck: [ALCHEMY_SLIM_SPIKE.md](ALCHEMY_SLIM_SPIKE.md) (#7302). The owner decides.
- `bun run get`'s slim clone does not check out `scripts/`, so `bun run get` can't find `scripts/get.ts` until you run `git sparse-checkout add scripts` (reported on #7194).
