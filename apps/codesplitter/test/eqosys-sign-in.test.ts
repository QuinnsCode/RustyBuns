// "Continue with eqosys" (#6700): the whole round through a stub OpenID provider on loopback,
// the page's ?signin=eqosys, and nothing of it when EQOSYS_ISSUER is unset.
import { afterAll, describe, expect, test } from "bun:test";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { b64url, digest } from "../src/util.ts";
import { accounts } from "./app-kit.ts";

const origin = "http://codesplitter.local";
const page = readFileSync(join(import.meta.dir, "../src/client.html"), "utf8");
const src = page.slice(page.indexOf("// Sign in from a link"), page.indexOf("function signInDrawer("));
const signinLink = new Function(`${src}; return signinLink;`)() as (href: string, session: unknown) => { clean: string; start: boolean } | null;

const keys = await crypto.subtle.generateKey({ name: "ECDSA", namedCurve: "P-256" }, true, ["sign", "verify"]);
const jwk = { ...(await crypto.subtle.exportKey("jwk", keys.publicKey)), kid: "k1", alg: "ES256", use: "sig" };
const part = (o: unknown) => b64url(new TextEncoder().encode(JSON.stringify(o)));

/** Who the stub says is signing in, and what each code it handed out was asked with. */
let who = { sub: "eq-ana", email: "ana@example.com", email_verified: true, name: "Ana" };
const asked = new Map<string, URLSearchParams>();

const stub = Bun.serve({
  port: 0, hostname: "127.0.0.1",
  async fetch(req) {
    const url = new URL(req.url), iss = url.origin;
    if (url.pathname === "/.well-known/openid-configuration") return Response.json({
      issuer: iss, authorization_endpoint: `${iss}/oauth/authorize`, token_endpoint: `${iss}/oauth/token`, userinfo_endpoint: `${iss}/oauth/userinfo`,
      jwks_uri: `${iss}/jwks`, id_token_signing_alg_values_supported: ["ES256"], token_endpoint_auth_methods_supported: ["none"],
    });
    if (url.pathname === "/jwks") return Response.json({ keys: [jwk] });
    if (url.pathname === "/oauth/authorize") {
      const code = crypto.randomUUID(), back = new URL(url.searchParams.get("redirect_uri")!);
      asked.set(code, url.searchParams);
      back.searchParams.set("code", code);
      back.searchParams.set("state", url.searchParams.get("state")!);
      return Response.redirect(back.href, 302);
    }
    if (url.pathname === "/oauth/token") {
      const form = new URLSearchParams(await req.text()), ask = asked.get(form.get("code") ?? "");
      // As eqosys does: the client_id it knows, no secret, and the verifier behind the S256 challenge.
      if (!ask || form.get("client_id") !== "codesplitter" || form.has("client_secret") || b64url(await digest(form.get("code_verifier") ?? "")) !== ask.get("code_challenge"))
        return Response.json({ error: "invalid_grant" }, { status: 400 });
      const now = Math.floor(Date.now() / 1000);
      const body = `${part({ alg: "ES256", kid: "k1" })}.${part({ ...who, iss, aud: "codesplitter", iat: now, exp: now + 300, nonce: ask.get("nonce") })}`;
      const sig = await crypto.subtle.sign({ name: "ECDSA", hash: "SHA-256" }, keys.privateKey, new TextEncoder().encode(body));
      return Response.json({ access_token: "at", id_token: `${body}.${b64url(new Uint8Array(sig))}`, token_type: "Bearer", expires_in: 300 });
    }
    // As eqosys does: who the access token is for, and whether their email is verified, said live.
    if (url.pathname === "/oauth/userinfo") return req.headers.get("authorization") === "Bearer at" ? Response.json(who) : Response.json({ error: "invalid_token" }, { status: 401 });
    return new Response("not found", { status: 404 });
  },
});
afterAll(() => stub.stop(true));

const cookiesOf = (res: Response) => res.headers.getSetCookie().map((c) => c.split(";")[0]).join("; ");

/** The button's two calls and the browser's two redirects. Returns eqosys's authorize address and what coming back answered. */
async function press(call: Awaited<ReturnType<typeof accounts>>["call"], callbackURL = `${origin}/#/me`) {
  const start = await call(null, "/api/auth/sign-in/social", { method: "POST", headers: { "content-type": "application/json", origin }, body: JSON.stringify({ provider: "eqosys", callbackURL }) });
  expect(start.status).toBe(200);
  const authorize = new URL(((await start.json()) as { url: string }).url);
  const redirect = new URL((await fetch(authorize, { redirect: "manual" })).headers.get("location")!);
  const back = await call(null, redirect.pathname + redirect.search, { headers: { cookie: cookiesOf(start) } });
  return { authorize, redirect, back };
}

describe("sign in with eqosys", () => {
  test("press it, come back signed in", async () => {
    const { call, session, claim } = await accounts({ EQOSYS_ISSUER: stub.url.origin });
    expect((await session()).providers).toContain("eqosys");

    const { authorize, redirect, back } = await press(call);
    expect(authorize.origin).toBe(stub.url.origin);
    expect(authorize.searchParams.get("client_id")).toBe("codesplitter");
    expect(authorize.searchParams.get("code_challenge_method")).toBe("S256");
    // The callback eqosys has registered for codeSplitter (apps/eqosys/src/apps.ts).
    expect(redirect.origin + redirect.pathname).toBe(`${origin}/api/auth/callback/eqosys`);
    expect(back.headers.get("location")).toBe(`${origin}/#/me`);

    const cookie = cookiesOf(back);
    expect((await session(cookie)).pick?.email).toBe("ana@example.com");
    expect((await claim(cookie, "ana-eqosys")).status).toBe(201);
    expect((await session(cookie)).user).toBe("ana-eqosys");
  });

  test("an email eqosys hasn't verified never opens an account that is already here", async () => {
    const { call, session, person } = await accounts({ EQOSYS_ISSUER: stub.url.origin });
    await person("bo@example.com", "bo-first");
    who = { sub: "eq-bo", email: "bo@example.com", email_verified: false, name: "Bo" };
    const { back } = await press(call);
    expect(back.headers.get("location")).toContain("error=");
    expect((await session(cookiesOf(back))).user).toBeNull();
  });

  test("?signin=eqosys starts it for someone signed out, and keeps the rest of the address", async () => {
    const { call, session } = await accounts({ EQOSYS_ISSUER: stub.url.origin });
    const link = signinLink(`${origin}/?starter=pong&signin=eqosys#/me`, await session())!;
    expect(link).toEqual({ clean: `${origin}/?starter=pong#/me`, start: true });
    who = { sub: "eq-cy", email: "cy@example.com", email_verified: true, name: "Cy" };
    const { authorize, back } = await press(call, link.clean);
    expect(authorize.pathname).toBe("/oauth/authorize");
    expect(back.headers.get("location")).toBe(link.clean);
    // Signed in (handle or not), the link only tidies the address.
    expect(signinLink(`${origin}/?signin=eqosys`, await session(cookiesOf(back)))?.start).toBe(false);
    expect(signinLink(`${origin}/`, await session())).toBeNull();
  });

  test("with EQOSYS_ISSUER unset there is no button, and the link does nothing", async () => {
    const { call, session } = await accounts();
    const s = await session();
    expect(s.providers).toEqual(["email"]);
    expect(signinLink(`${origin}/?signin=eqosys`, s)?.start).toBe(false);
    const start = await call(null, "/api/auth/sign-in/social", { method: "POST", headers: { "content-type": "application/json", origin }, body: JSON.stringify({ provider: "eqosys", callbackURL: "/" }) });
    expect(start.status).toBe(404);
  });
});

// The page's own two functions, lifted out as the link above is: what landing in codeSplitter from eqosys's New game does.
const lift = (name: string) => { const at = page.indexOf(`function ${name}(`); return page.slice(at, page.indexOf("\n}\n", at) + 2); };
type Page = { session: { user: string | null; pick?: { email: string } }; location: { search: string; pathname: string; hash: string }; said: string[]; tidied: number; asked: string[]; opened: string[][]; onOpen?: () => void };
function pageWith(p: Page) {
  const parts = {
    p, header() {}, route() {}, heldInvite: () => null, toast: (m: string) => p.said.push(m), starterDialog: (...a: string[]) => { p.opened.push(a); p.onOpen?.(); },
    history: { replaceState: () => { p.tidied++; p.location.search = ""; } },
    api: (path: string) => { p.asked.push(path); return Promise.reject(new Error("not found")); },
  };
  return new Function("parts", `const { p, header, route, heldInvite, toast, starterDialog, history, api } = parts; const location = p.location, session = p.session; const me = () => session.user;
    ${lift("landHome")}${lift("starterLink")} return { landHome, starterLink };`)(parts) as { landHome(): void; starterLink(): boolean };
}

test("from eqosys's New game with no handle yet: picking one goes straight on to making the game, not to an empty profile", async () => {
  const p: Page = { session: { user: null, pick: { email: "mo@example.com" } }, location: { search: "?starter=moon-golf&title=Moon+Golf", pathname: "/", hash: "" }, said: [], tidied: 0, asked: [], opened: [] };
  const app = pageWith(p);
  expect(app.starterLink()).toBe(true);
  expect(p.said).toEqual(["Pick your handle, then Moon Golf is made."]);
  expect(p.location.search).toBe("?starter=moon-golf&title=Moon+Golf");
  // The handle claimed, the page lands: it asks whether that game is made yet, and with none, opens New game for it.
  p.session.user = "mo-maker"; delete p.session.pick;
  const shown = new Promise<void>((r) => { p.onOpen = r; });
  app.landHome();
  await shown;
  expect([p.tidied, p.asked, p.opened, p.location.hash]).toEqual([1, ["/repos/mo-maker/moon-golf"], [["moon-golf", "Moon Golf"]], ""]);
  // Any other landing goes home as before.
  app.landHome();
  expect(p.location.hash).toBe("#/u/mo-maker");
});
