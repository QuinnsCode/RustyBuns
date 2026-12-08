# @rustybuns/secret-relay

Change a Worker's secret without a redeploy. You post locked, signed notes to a public board, and only your Workers can open them. There is no secrets server.

It is post-quantum from the first note. The board is public, so anyone can collect the notes now and keep them for a quantum computer later. Each note is hybrid, and both halves must hold:

- **Lock:** X25519 + ML-KEM-768 (X-Wing, FIPS 203), then AES-256-GCM.
- **Signature:** Ed25519 + ML-DSA-65 (FIPS 204).

The primitives come from [`@noble/post-quantum`](https://github.com/paulmillr/noble-post-quantum) and [`@noble/curves`](https://github.com/paulmillr/noble-curves), pure TypeScript that runs the same in Workers, Bun and the browser. Nothing in this package is home-made crypto, and there is no classical-only mode.

Each note names the note before it (`prev` is its SHA-256, `seq` is one more) and has an end time (`exp`). A Worker refuses five things:

| Refusal | What it is |
|---|---|
| `replay` | The board goes back to an older note, or an old note is posted again. |
| `signature` | Either signature half is wrong. |
| `fork` | Two notes on one parent. The first one wins. |
| `skipped` | A number is missed (1, then 3). |
| `expired` | The head note is past its end time. |

A refused board does not stop the Worker. It keeps the last value it trusted and says why.

See it working: [apps/secret-relay](../../apps/secret-relay/README.md). Press rotate, and the Worker uses the new value on its next look. Each of the five "try to break it" cards runs the real check.

## Setup in five steps

One env (dev, staging or prod) has its own keys and its own board, so a leak in dev cannot open prod. The commands are the example app's CLI, `apps/secret-relay/src/cli.ts`.

1. **Make keys:** `bun run relay keygen prod`. This writes `.secret-relay/prod.worker` and `.secret-relay/prod.sealer`, readable only by you.
2. **Give the Worker its unlock key:** `bunx wrangler secret put RELAY_WORKER_KEY < .secret-relay/prod.worker`, then delete that file. Keep `prod.sealer` on your own machine only, because it signs every change.
3. **Host the board:** any JSON file served over HTTPS, such as an R2 object, a raw file in a repo, or a static site. Set its URL as the `BOARD_URL` var.
4. **Read it in your code:**

   ```ts
   import { relay } from "@rustybuns/secret-relay";
   import { getJson } from "@rustybuns/util/http";
   import { asRelayBoard, Board } from "./board.ts"; // the guard, from apps/secret-relay/src/board.ts

   const db = relay({
     worker: env.RELAY_WORKER_KEY,
     board: async () => {
       const b = await getJson(env.BOARD_URL, Board);
       if (!b) throw new Error("board unreachable or the wrong shape");
       return asRelayBoard(b);
     },
     every: 30_000, // look at the board at most every 30 s
   });
   const password = await db.value();
   ```

5. **Rotate:** `bun run relay seal prod board.json` adds a note with a fresh random value and prints the value (pipe it to your database). Use `--stdin` to seal a value you already have, and `--ttl-days N` to set the end time (30 by default). Then upload `board.json`.

The board is outside data, so read it with a guard before `open()` sees it. The example's guard is in `apps/secret-relay/src/board.ts`. This package does not depend on any other `@rustybuns` package, so it does not bring its own guard.

## API

- `keygen()` gives `{ worker, sealer }`. Each key is one line of text: `srw1.…` for the Worker, `srs1.…` for the sealer.
- `seal(board, sealer, { value?, ttl?, now? })` gives `{ board, value, note }`, with the new note added to the end.
- `open(board, worker, { seen?, now? })` gives `{ seq, hash, exp, value }` for the head note, or throws `Refused` with `kind` set. Pass the last result as `seen` so that a replay or a fork is caught and checked notes are not checked again.
- `relay({ board, worker, every?, now? })` wraps `open` for a Worker. Use `value()`, `refresh()`, and `state()` (the note in use, when it last looked, and the last refusal).
- `sealNote(sealer, { seq, prev, exp }, value)` makes one note with the number and parent you give, for tools and tests.

## Limits

- **The unlock key is still one secret.** The relay means fewer secrets in the Worker, not zero. To change the unlock key itself, you must deploy.
- **Unlocked values stay in memory.** The Worker keeps the current value in memory until the board changes. Use short-lived database users, so that an old value is soon worth nothing.
- **Each note is about 6 KB.** Most of it is the ML-DSA-65 signature. The board grows with each rotation, and a new isolate checks every note's two signatures (a few ms each). Rotating monthly, that is about 70 KB and well under a second after ten years. To start a long board over, run `keygen` again and deploy the new unlock key.
- **Seal from one place.** Two `seal` runs on the same board at once make a fork, and Workers keep the first note they saw. Run rotations one at a time, for example from one CI job.
- **A new isolate starts from nothing.** On its first look, a Worker checks the whole chain from note 1 and takes the newest good note. It has no earlier note to compare with, so an attacker could show it a valid older note until that note's `exp`. Short end times keep this window small.
- **The Worker polls.** v1 has no push. A change is seen within `every` ms, plus any cache in front of the board.
