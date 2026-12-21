// The Durable Object's wire protocol (do/src/wire.ts, #6204), in Bun: postgres.js over the same serveWire and
// SessionQueue the DO runs, each env in its own schema; and a startup message of the wrong shape refused.
import { expect, setDefaultTimeout, test } from "bun:test";
import { EventEmitter } from "node:events";
import { PGlite } from "@electric-sql/pglite";
import { SessionQueue } from "@rustybuns/shell-bun/pglite-session";
import postgres from "postgres";
import { MAX_ENVS } from "../do/memory.ts";
import { envQueue, serveWire, type Queue } from "../do/src/wire.ts";

setDefaultTimeout(60_000); // a PGlite boot

/** A connection into serveWire, as the Node-style socket postgres.js's `socket` option takes. */
function connection(queue: Queue) {
  const up = new TransformStream<Uint8Array, Uint8Array>(), down = new TransformStream<Uint8Array, Uint8Array>();
  void serveWire({ readable: up.readable, writable: down.writable }, queue);
  const writer = up.writable.getWriter();
  const s = Object.assign(new EventEmitter(), {
    readyState: "open",
    write(d: Uint8Array, cb?: () => void) { void writer.write(new Uint8Array(d)).then(() => cb?.()); return true; },
    end(d?: Uint8Array) { void (d ? writer.write(new Uint8Array(d)) : Promise.resolve()).then(() => writer.close()).catch(() => {}); },
    destroy() { s.end(); },
  });
  void (async () => {
    const r = down.readable.getReader();
    for (let got = await r.read(); !got.done; got = await r.read()) s.emit("data", Buffer.from(got.value));
  })().finally(() => { s.readyState = "closed"; s.emit("close"); });
  return s;
}

test("two envs in one database keep their own tables, the same name in each", async () => {
  const db = await PGlite.create();
  const queue = new SessionQueue(db);
  // `socket` is a postgres.js option its types leave out, so it goes in as a spread
  const viaWire = { socket: () => connection(queue) };
  const open = (envName: string) => postgres(`postgres://postgres@me/${envName}`, { max: 2, fetch_types: false, ...viaWire });
  const a = open("pr-1"), b = open("pr-2");
  for (const sql of [a, b]) await sql`create table notes (id serial primary key, body text)`;
  await a`insert into notes (body) values (${"in a"})`;
  await Promise.all([b`insert into notes (body) values (${"in b"})`, b`insert into notes (body) values (${"in b too"})`]);
  expect((await a`select body from notes`).map((r) => r.body)).toEqual(["in a"]);
  expect((await b`select count(*)::int as n from notes`)[0]?.n).toBe(2);
  const where = await a`select table_schema from information_schema.tables where table_name = 'notes' order by 1`;
  expect(where.map((r) => r.table_schema)).toEqual(["env_pr_1", "env_pr_2"]);
  await Promise.all([a.end(), b.end()]);
  await db.close();
});

test("the env past the cap is refused with an error, and the envs already there keep working", async () => {
  const db = await PGlite.create();
  // A new queue by default, as after a restart: the cap counts what the database holds, not what this queue made.
  const ask = async (envName: string, queue = envQueue(db)) => {
    const viaWire = { socket: () => connection(queue) };
    const sql = postgres(`postgres://postgres@me/${envName}`, { max: 1, fetch_types: false, ...viaWire });
    try { return (await sql`select current_schema() as s`)[0]?.s; } finally { await sql.end(); }
  };
  const first = envQueue(db);
  for (let i = 1; i <= MAX_ENVS; i++) expect(await ask(`pr-${i}`, first)).toBe(`env_pr_${i}`);

  const refused = await ask("one-more").then(() => null, (e: unknown) => e);
  expect(refused).toMatchObject({ code: "53400", message: expect.stringContaining(`limit of ${MAX_ENVS} env_* schemas`) });
  expect((await db.query("select 1 from pg_namespace where nspname = 'env_one_more'")).rows).toEqual([]);

  expect(await ask("pr-1")).toBe("env_pr_1");
  await db.exec("drop schema env_pr_2 cascade");
  expect(await ask("one-more")).toBe("env_one_more");
  await db.close();
});

test("a startup message naming a database that isn't an env gets an error and a close, and never reaches PGlite", async () => {
  let reached = false;
  const queue: Queue = { enqueue: async () => { reached = true; return 0; }, clearQueueForHandler: () => {}, scope: () => { reached = true; } };
  const up = new TransformStream<Uint8Array, Uint8Array>(), down = new TransformStream<Uint8Array, Uint8Array>();
  const served = serveWire({ readable: up.readable, writable: down.writable }, queue);
  const body = new TextEncoder().encode("user\0postgres\0database\0../Other DB\0\0");
  const startup = new Uint8Array(8 + body.length);
  new DataView(startup.buffer).setInt32(0, startup.length);
  new DataView(startup.buffer).setInt32(4, 196608);
  startup.set(body, 8);
  const w = up.writable.getWriter();
  await w.write(startup);
  const reply = new Uint8Array(await new Response(down.readable).arrayBuffer());
  await served;
  expect(String.fromCharCode(reply[0]!)).toBe("E");
  const text = new TextDecoder().decode(reply);
  expect(text).toContain("C3D000");
  expect(text).toContain("database");
  expect(reached).toBe(false);
});
