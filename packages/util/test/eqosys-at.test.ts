// A Worker with an EQOSYS service binding checks a token over it, never over the public internet.
import { expect, test } from "bun:test";
import { eqosysAt, eqosysSignIn, jwksOf, newKey, sign, whoIs } from "../src/token.ts";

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

test("sign-in trades the code and reads userinfo over the binding, and a wrong answer signs nobody in", async () => {
  const asked: string[] = [];
  let traded: unknown = { access_token: "at", id_token: "x.y.z", token_type: "Bearer", expires_in: 300 };
  const EQOSYS = {
    fetch: async (url: string, init?: RequestInit) => {
      asked.push(url);
      if (url.endsWith("/oauth/token")) {
        const form = new URLSearchParams(String(init?.body));
        expect([form.get("grant_type"), form.get("client_id"), form.get("code"), form.get("code_verifier")]).toEqual(["authorization_code", "site", "c1", "v1"]);
        return Response.json(traded);
      }
      return new Headers(init?.headers).get("authorization") === "Bearer at" ? Response.json({ sub: "u1", email: "ada@b.c", email_verified: true }) : new Response(null, { status: 401 });
    },
  };
  const s = eqosysSignIn(eqosysAt({ EQOSYS }, LIVE), "site");
  const tokens = await s.getToken({ code: "c1", redirectURI: "https://site/cb", codeVerifier: "v1" });
  expect(tokens.accessToken).toBe("at");
  expect(await s.getUserInfo(tokens)).toEqual({ id: "u1", email: "ada@b.c", emailVerified: true, name: "ada" });
  expect(asked).toEqual([`${LIVE}/oauth/token`, `${LIVE}/oauth/userinfo`]);
  expect(await s.getUserInfo({ accessToken: "other" })).toBeNull();
  traded = { token_type: "Bearer" };
  await expect(s.getToken({ code: "c1", redirectURI: "https://site/cb", codeVerifier: "v1" })).rejects.toThrow();
});
