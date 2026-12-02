// A starter game's first real deploy (#6833, #6863): through finish(), with the deploy itself left out, against a stub eqosys.
import { afterAll, expect, test } from "bun:test";
import { check, obj, str } from "@rustybuns/util/guard";
import { handleFor, readText } from "../src/archive.ts";
import { begin, finish } from "../src/deploy.ts";
import { openToken } from "../src/github.ts";
import { hosted, SHA } from "./deploy-kit.ts";

const SITE = "https://lab.ryan.workers.dev";
const asked = { refresh: [] as string[], ship: [] as { auth: string | null; body: unknown }[] };
const stub = Bun.serve({
  port: 0, hostname: "127.0.0.1",
  async fetch(req) {
    const url = new URL(req.url);
    if (url.pathname === "/oauth/token") {
      const form = new URLSearchParams(await req.text());
      asked.refresh.push(form.get("refresh_token") ?? "");
      return form.get("refresh_token") === "r1-refresh" && form.get("client_id") === "codesplitter"
        ? Response.json({ access_token: "at2-fresh-token", refresh_token: "r2-refresh", expires_in: 600 }) : Response.json({ error: "invalid_grant" }, { status: 400 });
    }
    if (url.pathname === "/api/tools/eq_listing_ship") {
      asked.ship.push({ auth: req.headers.get("authorization"), body: await req.json() });
      return Response.json({ result: { listing: { id: "rocket-golf" } } });
    }
    return new Response("not found", { status: 404 });
  },
});
afterAll(() => stub.stop(true));

test("a starter game's first deploy to prod tells eqosys and sets SIGN_IN_FROM; a preview, or a second deploy, does neither", async () => {
  const { env, send } = await hosted({ EQOSYS_ISSUER: stub.url.origin });
  await send("ryan-quinn", "/api/repos/ryan-quinn/lab/files", { path: "src/eqosys.ts", content: 'export const APP = "rocket-golf";\nexport const SIGN_IN_FROM: string[] = [];' });
  await send("ryan-quinn", "/api/repos/ryan-quinn/lab/do/commit?path=src/eqosys.ts", { message: "eqosys" });
  // The maker signed in with eqosys earlier: an access token that has run out, and a refresh token.
  const u = check(obj({ auth_id: str(200) }), await env.DB.prepare("SELECT auth_id FROM users WHERE name = 'ryan-quinn'").first());
  const old = new Date(Date.now() - 3_600_000).toISOString();
  await env.DB.prepare(`INSERT INTO account (id, accountId, providerId, userId, accessToken, refreshToken, accessTokenExpiresAt, createdAt, updatedAt) VALUES ('eq1', 'eq-ryan', 'eqosys', ?, 'at1', 'r1-refresh', ?, ?, ?)`)
    .bind(u!.auth_id, old, old, old).run();

  const deploy = async (stage: string) => {
    const { run } = await begin(env, "ryan-quinn", "lab", "ryan-quinn", "button", "hosted");
    for (const s of run.steps) s.status = "done";
    Object.assign(run, { stage, url: SITE, commit: SHA });
    await finish(env, run);
  };
  const main = async () => {
    const h = await handleFor(env, "ryan-quinn", "lab");
    return ((await readText(h!.handle, "main", "src/eqosys.ts")) as { text: string }).text;
  };

  await deploy("preview");
  expect(asked).toEqual({ refresh: [], ship: [] });
  expect(await main()).toContain("SIGN_IN_FROM: string[] = [];");

  await deploy("prod");
  expect(asked.refresh).toEqual(["r1-refresh"]);
  expect(asked.ship).toEqual([{ auth: "Bearer at2-fresh-token", body: { id: "rocket-golf", origin: SITE, stage: "prod", version: SHA } }]);
  const row = check(obj({ refresh: str(2000) }), await env.DB.prepare("SELECT refreshToken AS refresh FROM account WHERE id = 'eq1'").first());
  expect(await openToken(env, row!.refresh)).toBe("r2-refresh");
  expect(await main()).toContain(`SIGN_IN_FROM: string[] = ["${SITE}"];`);

  // The maker owns SIGN_IN_FROM now: another deploy leaves eqosys and the file alone.
  await deploy("prod");
  expect(asked.ship).toHaveLength(1);
  expect(asked.refresh).toHaveLength(1);
});
