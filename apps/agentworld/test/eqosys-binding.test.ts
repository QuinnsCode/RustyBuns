// The Galaxy's token check (src/edge/galaxy.ts whoFor) asks eqosys's Worker over the EQOSYS service binding when the
// deploy binds it (wrangler.jsonc, #6750), and fetches EQOSYS_URL when nothing is bound, as in dev and tests.
import { expect, spyOn, test } from "bun:test";
import { jwksOf, newKey, sign } from "@rustybuns/util/token";
import { whoFor } from "../src/edge/galaxy.ts";
import { EQOSYS } from "../src/who.ts";

const who = { user: { id: "u_ada", email: "ada@example.com", name: "Ada" }, app: "agentworld", source: "agentworld", access: ["member"] };
const asked = (token: string) => new Request("https://agentworld.example/api/galaxy/claim", { headers: { authorization: `Bearer ${token}` } });

test("bound: the token's keys come over the EQOSYS binding, not the public URL", async () => {
  const signer = { EQOSYS_SIGNING_KEY: await newKey() }, token = (await sign(signer, EQOSYS, who))!;
  const seen: string[] = [];
  const bound = { fetch: async (url: string) => { seen.push(url); return Response.json(await jwksOf(signer)); } };
  const outside = spyOn(globalThis, "fetch").mockImplementation(Object.assign(async () => { throw new Error("went to the public internet"); }, { preconnect: fetch.preconnect }));
  try {
    expect(await whoFor({ EQOSYS: bound, EQOSYS_URL: EQOSYS })(asked(token))).toBe("eq:u_ada");
    expect(outside).not.toHaveBeenCalled();
  } finally { outside.mockRestore(); }
  expect(seen).toEqual([`${EQOSYS}/.well-known/jwks.json`]);
});

test("unbound: the keys are fetched at EQOSYS_URL", async () => {
  const signer = { EQOSYS_SIGNING_KEY: await newKey() };
  let hits = 0;
  const server = Bun.serve({ port: 0, hostname: "127.0.0.1", fetch: async (req) => {
    if (new URL(req.url).pathname !== "/.well-known/jwks.json") return new Response("no", { status: 404 });
    hits++;
    return Response.json(await jwksOf(signer));
  } });
  try {
    const url = `http://127.0.0.1:${server.port}`, token = (await sign(signer, url, who))!;
    expect(await whoFor({ EQOSYS_URL: url })(asked(token))).toBe("eq:u_ada");
    expect(hits).toBe(1);
  } finally { server.stop(true); }
});
