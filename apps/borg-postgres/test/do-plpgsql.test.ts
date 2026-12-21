// plpgsql in the preview database's Durable Object, under workerd itself (#7016): Bun compiles plpgsql.so when Postgres
// asks for it and workerd refuses to, so only `wrangler dev` shows whether a migration's functions and triggers run.
import { afterAll, beforeAll, describe, expect, setDefaultTimeout, test } from "bun:test";
import { join } from "node:path";
import { arr, obj, opt, raw, str } from "@rustybuns/util/guard";
import { wranglerDev, wranglerIn, type WranglerDev } from "../../../scripts/wrangler-dev.ts";

setDefaultTimeout(120_000); // slow: setup.ts's initdb, then wrangler dev

const APP = join(import.meta.dir, "..");
const bin = wranglerIn(APP);
const Reply = obj({ error: opt(str(500_000)), rows: opt(arr(raw, 1000)) });

// CI installs wrangler with the lockfile, so there a missing one fails the run instead of skipping it quietly.
describe.skipIf(!bin && !process.env.CI)("under workerd", () => {
  let dev: WranglerDev | undefined;
  beforeAll(async () => {
    const setup = Bun.spawnSync(["bun", "do/setup.ts"], { cwd: APP, stdout: "pipe", stderr: "pipe" });
    if (setup.exitCode !== 0) throw new Error(`do/setup.ts failed:\n${setup.stderr.toString().slice(-2000)}`);
    if (!bin) throw new Error("no wrangler: run bun install");
    dev = await wranglerDev({ bin, cwd: join(APP, "do") });
    const seeded = await fetch(`http://${dev.host}/seed`, { method: "POST", body: Bun.file(join(APP, "do/src/template.data")) });
    expect(seeded.status).toBe(200);
  });
  afterAll(() => dev?.stop());

  const get = async (path: string) => Reply(await (await fetch(`http://${dev!.host}${path}`)).json());
  const q = async (sql: string) => {
    const { error, rows } = await get(`/q?name=a&sql=${encodeURIComponent(sql)}`);
    return error === undefined ? { rows } : { error: error.slice(0, 200) };
  };

  test("a migration's DO block, function and trigger run, and still do after a restart", async () => {
    expect(await q("do $$ begin perform 1; end $$")).toEqual({ rows: [] });
    expect(await q(`create table notes (id serial primary key, body text, shout text);
      create function shout() returns trigger language plpgsql as $$ begin new.shout := upper(new.body); return new; end $$;
      create trigger shout before insert on notes for each row execute function shout();
      insert into notes (body) values ('hi') returning shout;`)).toEqual({ rows: [{ shout: "HI" }] });
    await get("/restart?name=a");
    expect(await q("insert into notes (body) values ('back') returning shout")).toEqual({ rows: [{ shout: "BACK" }] });
  });

  test("an exception in plpgsql comes back as an error or is caught, and the database keeps answering", async () => {
    expect((await q("do $$ begin raise exception 'no such thing'; end $$")).error).toContain("no such thing");
    expect(await q(`create function half(n int) returns int language plpgsql as $$
        begin return n / 0; exception when division_by_zero then return -1; end $$;
      select half(4) as n`)).toEqual({ rows: [{ n: -1 }] });
  });
});
