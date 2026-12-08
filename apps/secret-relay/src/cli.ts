// `bun run relay keygen <env>` and `bun run relay seal <env> <board.json>`: the sealer's side, on your own machine.
// Keys go in ./.secret-relay (git-ignored, readable by you only). Status goes to stderr; stdout is only a new value.
import { chmodSync, existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { keygen, seal } from "@rustybuns/secret-relay";
import { parseJson } from "@rustybuns/util/http";
import { asRelayBoard, Board } from "./board.ts";

const DIR = ".secret-relay";
const say = (s: string) => process.stderr.write(`${s}\n`);
const [cmd, env, boardPath, ...rest] = process.argv.slice(2);
const ENV = /^[a-z0-9-]{1,20}$/;

function usage(): never {
  say("usage: bun run relay keygen <env>                        new keys for dev, staging, prod...");
  say("       bun run relay seal <env> <board.json> [--stdin] [--ttl-days N]");
  say("         appends a note: a fresh random value (printed to stdout) or the one piped in with --stdin");
  process.exit(2);
}

if (!env || !ENV.test(env)) usage();
const file = (kind: "worker" | "sealer") => join(DIR, `${env}.${kind}`);

if (cmd === "keygen") {
  if (existsSync(file("sealer"))) { say(`${file("sealer")} is already there; move it away first to make new keys`); process.exit(1); }
  mkdirSync(DIR, { recursive: true, mode: 0o700 });
  const keys = keygen();
  for (const kind of ["worker", "sealer"] as const) { writeFileSync(file(kind), `${keys[kind]}\n`, { mode: 0o600 }); chmodSync(file(kind), 0o600); }
  say(`Keys for ${env} in ${DIR}/. Next:`);
  say(`  bunx wrangler secret put RELAY_WORKER_KEY < ${file("worker")}     (then delete ${file("worker")})`);
  say(`  keep ${file("sealer")} on this machine only: it signs every change`);
} else if (cmd === "seal") {
  if (!boardPath) usage();
  const ttlAt = rest.indexOf("--ttl-days");
  const days = ttlAt >= 0 ? Number(rest[ttlAt + 1]) : 30;
  if (!(days > 0 && days <= 365)) { say("--ttl-days: a number of days from 1 to 365"); process.exit(2); }
  const board = existsSync(boardPath) ? asRelayBoard(Board(parseJson(readFileSync(boardPath, "utf8")))) : { v: 1 as const, notes: [] };
  const value = rest.includes("--stdin") ? (await Bun.stdin.text()).replace(/\r?\n$/, "") : undefined;
  if (value === "") { say("--stdin: nothing came in"); process.exit(2); }
  const out = await seal(board, readFileSync(file("sealer"), "utf8"), { value, ttl: days * 86_400_000 });
  writeFileSync(boardPath, `${JSON.stringify(out.board, null, 1)}\n`);
  say(`Note ${out.note.seq} on ${boardPath}, good for ${days} days. Upload the file; Workers pick it up on their next look.`);
  if (value === undefined) process.stdout.write(`${out.value}\n`);
} else usage();
