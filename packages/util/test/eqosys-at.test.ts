// A Worker with an EQOSYS service binding checks a token over it, never over the public internet.
import { expect, test } from "bun:test";
import { eqosysAt, jwksOf, newKey, sign, whoIs } from "../src/token.ts";

const LIVE = "https://eqosys.example";

test("a token is checked with keys read over the binding", async () => {
  const conf = { EQOSYS_SIGNING_KEY: await newKey() }, asked: string[] = [];
  const EQOSYS = { fetch: async (url: string) => { asked.push(url); return Response.json(await jwksOf(conf)); } };
  const token = await sign(conf, LIVE, { user: { id: "u1", email: "a@b.c", name: "Ada" }, app: "bound-game", source: "eqosys", access: [] });
  const who = await whoIs(new URL(`https://game/?token=${token}`), { app: "bound-game", ...eqosysAt({ EQOSYS }, LIVE), fallbackName: "x" });
  expect(who).toEqual({ uid: "eq:u1", name: "Ada" });
  expect(asked).toEqual([`${LIVE}/.well-known/jwks.json`]);
});

test("an EQOSYS_URL naming another eqosys is not answered by the bound one", () => {
  const EQOSYS = { fetch: async () => new Response() };
  expect(eqosysAt({ EQOSYS, EQOSYS_URL: "http://127.0.0.1:8787/" }, LIVE)).toEqual({ eqosys: "http://127.0.0.1:8787" });
  expect(eqosysAt({ EQOSYS, EQOSYS_URL: `${LIVE}/` }, LIVE).get).toBeDefined();
  expect(eqosysAt({}, LIVE)).toEqual({ eqosys: LIVE });
});
