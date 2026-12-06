# Secret relay

> **What it proves:** a Worker can pick up a rotated secret from a public board, with no redeploy and no secrets server, and post-quantum from the first note. It is the example for [`@rustybuns/secret-relay`](../../packages/secret-relay/README.md).

## Run it

```
cd apps/secret-relay
bun run dev
```

Press **Rotate**. A new locked, signed note lands on the board, and within 1.5 s the Worker panel shows the new note number and a new value fingerprint. Then try the five "Try to break it" cards (replay, fake signature, two changes at once, skip a number, expired note). Each card asks the Worker to run the package's real `open()` on a changed copy of the live board, and is stamped BLOCKED when it is refused for that reason. Cmd+K runs the same buttons.

## Demo and live

- **Demo** (no `RELAY_WORKER_KEY` or `BOARD_URL`): the Worker plays all three parts in one place: sealer, board host and reader. Its keys and board live in memory in one Durable Object (SQLite class, free tier), so every visitor sees the same board even though Cloudflare spreads requests over many isolates. They start over when that object goes idle, or when the board reaches 12 notes, so visitors rotating it can't grow memory or CPU. Rotates run one at a time, so two visitors at once never fork the board. The page only shows a fingerprint (the first 12 hex digits of the SHA-256), never the value.
- **Live:** set `RELAY_WORKER_KEY` (a secret) and `BOARD_URL` (a var). The Worker then only reads. Rotate on your own machine with `bun run relay seal <env> board.json`. The setup is in five steps, in the [package README](../../packages/secret-relay/README.md#setup-in-five-steps).

Nothing here uses KV, a Durable Object or any other paid resource.

## Files

- `src/board.ts`: the board guard (`@rustybuns/util/guard`) and the Worker's replies. The Worker, the page, the CLI and the tests all use it.
- `src/app.ts`: the Worker's routes (`/api/state`, `/api/rotate`, `/api/break/<kind>`, `/board.json`) and the five attacks.
- `src/cli.ts`: `bun run relay keygen <env>` and `bun run relay seal <env> <board.json>`.
- `src/page.ts`: the page. The probe handle is `window.secretRelay` (`bun run probe secret-relay`).
