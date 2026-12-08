import { expect, setDefaultTimeout, test } from "bun:test";
import { members } from "../src/members.ts";
import { waysOf } from "../src/auth.ts";
import { ADMIN, asks, boot, codeIn, ORIGIN, PARK, PASSWORD, QCRM } from "./kit.ts";
import { Jwks, newKey, newPqKey, sign, TokenChecker, verify } from "@rustybuns/util/token";
import { arr, check, obj, str } from "@rustybuns/util/guard";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { AppPage } from "../src/app/pages.tsx";
import { appView } from "../src/back.ts";
import { forget } from "../src/listings.ts";

setDefaultTimeout(30_000);

test("one account across apps: sign up in a game, carry on into the suite, source and access follow", async () => {
  const { conf, call } = await boot();

  // Signs up through the game: back to the game's own page with a code and its state.
  const park = await asks("park-hide-seek", PARK);
  const up = await call("/do/signup", { form: { ...park.form, name: "Ada", email: "ada@example.com", password: PASSWORD } });
  expect(up.to.startsWith(`${PARK}/?`)).toBe(true);
  expect(new URL(up.to).searchParams.get("state")).toBe("s1");

  // The game trades it in, from its own page: who, where they came from, what they may do.
  const traded = await call("/api/exchange", { json: { app: "park-hide-seek", code: codeIn(up.to), verifier: park.verifier }, origin: PARK });
  expect(traded.res.headers.get("access-control-allow-origin")).toBe(PARK);
  const who = await traded.res.json() as { user: { email: string; name: string }; source: string; access: string[] };
  expect(who).toMatchObject({ user: { email: "ada@example.com", name: "Ada" }, app: "park-hide-seek", source: "park-hide-seek", access: ["play"] });
  // A code is good once.
  expect((await call("/api/exchange", { json: { app: "park-hide-seek", code: codeIn(up.to), verifier: park.verifier } })).res.status).toBe(400);

  // Later, qCRM sends her over; already signed in, she presses Continue. Her source stays the game.
  const crm = await asks("qcrm", QCRM);
  const on = await call("/do/continue", { form: crm.form, cookie: up.cookie });
  expect(on.to.startsWith(`${QCRM}/api/auth/callback/eqosys?`)).toBe(true);
  const second = await (await call("/api/exchange", { json: { app: "qcrm", code: codeIn(on.to), verifier: crm.verifier } })).res.json();
  expect(second).toMatchObject({ app: "qcrm", source: "park-hide-seek", access: ["member"] });

  // The super admin gives her beta in the game and takes play away; signing in again doesn't hand play back.
  const admin = await call("/do/signup", { form: { name: "Boss", email: ADMIN, password: PASSWORD } });
  expect(admin.to).toBe("/?tab=account&new=1"); // someone new on eqosys itself makes their character first
  expect((await call("/do/grant", { form: { email: "ada@example.com", for_app: "park-hide-seek", role: "beta" }, cookie: admin.cookie })).to).toBe("/?tab=people");
  expect((await call("/do/revoke", { form: { email: "ada@example.com", for_app: "park-hide-seek", role: "play" }, cookie: admin.cookie })).to).toBe("/?tab=people");
  const again = await asks("park-hide-seek", PARK);
  const back = await call("/do/signin", { form: { ...again.form, email: "ada@example.com", password: PASSWORD } });
  expect(await (await call("/api/exchange", { json: { app: "park-hide-seek", code: codeIn(back.to), verifier: again.verifier } })).res.json())
    .toMatchObject({ access: ["beta"] });
  // Someone else can't grant.
  expect((await call("/do/grant", { form: { email: ADMIN, for_app: "qcrm", role: "admin" }, cookie: up.cookie })).res.status).toBe(403);

  const everyone = await members(conf);
  expect(everyone.map((m) => [m.email, m.source]).sort()).toEqual([["ada@example.com", "park-hide-seek"], ["boss@example.com", "eqosys"]]);
  expect(everyone.find((m) => m.email === "ada@example.com")!.apps.map((a) => a.app).sort()).toEqual(["park-hide-seek", "qcrm"]);
});

test("the token an app's server checks on its own: signed, for that app, from eqosys", async () => {
  const { call } = await boot({ EQOSYS_SIGNING_KEY: await newKey() });
  const park = await asks("park-hide-seek", PARK);
  const up = await call("/do/signup", { form: { ...park.form, name: "Ada", email: "ada@example.com", password: PASSWORD } });
  const traded = await (await call("/api/exchange", { json: { app: "park-hide-seek", code: codeIn(up.to), verifier: park.verifier } })).res.json() as { token: string };

  // What the game's server does: fetch the JWKS once, check the token with it. No call back per player.
  const jwks = check(Jwks, await (await call("/.well-known/jwks.json")).res.json())!;
  expect(jwks.keys).toHaveLength(1);
  const want = { iss: ORIGIN, aud: "park-hide-seek" };
  expect(await verify(traded.token, jwks, want)).toMatchObject({ sub: expect.any(String), email: "ada@example.com", name: "Ada", source: "park-hide-seek", access: ["play"] });

  // Another app's, a late one, one with its claims changed, or one checked against some other key: refused.
  const [h, , s] = traded.token.split(".");
  const forged = `${h}.${btoa(JSON.stringify({ ...await verify(traded.token, jwks, want), access: ["admin"] })).replace(/=+$/, "")}.${s}`;
  const other = check(Jwks, await (await (await boot({ EQOSYS_SIGNING_KEY: await newKey() })).call("/.well-known/jwks.json")).res.json())!;
  for (const [token, keys, w, at] of [
    [traded.token, jwks, { ...want, aud: "qcrm" }, Date.now()],
    [traded.token, jwks, want, Date.now() + 11 * 60_000],
    [forged, jwks, want, Date.now()],
    [traded.token, other, want, Date.now()],
  ] as const) expect(await verify(token, keys, w, at)).toBeNull();
});

test("post-quantum: signed in through a game, its server checks a token carrying ES256 and ML-DSA-44, and wants both", async () => {
  const ec = await newKey(), { call } = await boot({ EQOSYS_SIGNING_KEY: ec, EQOSYS_PQ_SIGNING_KEY: await newPqKey() });
  const park = await asks("park-hide-seek", PARK);
  const up = await call("/do/signup", { form: { ...park.form, name: "Ada", email: "ada@example.com", password: PASSWORD } });
  const traded = check(obj({ token: str(8192) }), await (await call("/api/exchange", { json: { app: "park-hide-seek", code: codeIn(up.to), verifier: park.verifier } })).res.json())!;
  expect(traded.token.split(".")).toHaveLength(4);
  expect(check(obj({ id_token_signing_alg_values_supported: arr(str(40), 4) }), await (await call("/.well-known/openid-configuration")).res.json())?.id_token_signing_alg_values_supported).toEqual(["ES256+ML-DSA-44"]);

  // The game's Worker: fetches eqosys's JWKS once, checks the token on its own.
  const game = new TokenChecker(ORIGIN, "park-hide-seek", async (url) => (await call(new URL(url).pathname)).res);
  expect(await game.check(traded.token)).toMatchObject({ email: "ada@example.com", access: ["play"] });
  // Someone who rebuilt the EC key from the JWKS signs their own ES256 token: refused, it has no ML-DSA signature.
  const forged = (await sign({ EQOSYS_SIGNING_KEY: ec }, ORIGIN, { user: { id: "eq:someone", email: "x@example.com", name: "X" }, app: "park-hide-seek", source: "park-hide-seek", access: ["admin"] }))!;
  expect(await game.check(forged)).toBeNull();
});

test("loopback returns, for running an app locally, only with the flag on; no signing key means no token", async () => {
  const { call } = await boot({ LOOPBACK_RETURNS: "1" });
  const local = await asks("qcrm", "http://localhost:5173");
  const up = await call("/do/signup", { form: { ...local.form, email: "dev@example.com", password: PASSWORD } });
  expect(up.to.startsWith("http://localhost:5173/?")).toBe(true);
  const traded = await call("/api/exchange", { json: { app: "qcrm", code: codeIn(up.to), verifier: local.verifier }, origin: "http://localhost:5173" });
  expect(traded.res.headers.get("access-control-allow-origin")).toBe("http://localhost:5173");
  expect(await traded.res.json()).toMatchObject({ app: "qcrm", token: null });
  expect(await (await call("/.well-known/jwks.json")).res.json()).toEqual({ keys: [] });
});

test("a handoff that isn't the app's own goes nowhere", async () => {
  const { call } = await boot();
  const park = await asks("park-hide-seek", PARK);
  const up = await call("/do/signup", { form: { ...park.form, email: "eve@example.com", password: PASSWORD } });
  const code = codeIn(up.to);

  // A return URL on someone else's origin, or an app that isn't ours: no code minted, back to the login page.
  for (const form of [{ ...park.form, return: "https://evil.example/steal" }, { ...park.form, app: "nope" }, { ...park.form, challenge: "short" }])
    expect((await call("/do/continue", { form, cookie: up.cookie })).to).toBe("/login?e=app");
  // A cookie-carrying form from another site is refused.
  expect((await call("/do/continue", { form: park.form, cookie: up.cookie, origin: "https://evil.example" })).res.status).toBe(403);

  // Trading in for another app, with a wrong verifier, or with no body: refused, and the code is spent by the try.
  expect((await call("/api/exchange", { json: { app: "qcrm", code, verifier: park.verifier } })).res.status).toBe(400);
  expect((await call("/api/exchange", { json: { app: "park-hide-seek", code, verifier: park.verifier } })).res.status).toBe(400);
  for (const json of [null, [], { app: "park-hide-seek" }]) expect((await call("/api/exchange", { json })).res.status).toBe(400);
  // A page on this machine isn't the app's own either, unless the loopback flag is on.
  const local = { ...park.form, return: "http://localhost:5173/" };
  expect((await call("/do/continue", { form: local, cookie: up.cookie })).to).toBe("/login?e=app");
  // A wrong password goes back to the login page with the ask still on it.
  const bad = await call("/do/signin", { form: { ...park.form, email: "eve@example.com", password: "wrong wrong wrong" } });
  expect(bad.to.startsWith("/login?e=bad&app=park-hide-seek&")).toBe(true);
});

test("another page on the app's own site gets no code, even for someone who uses the app: only its registered callback does", async () => {
  const { conf, call } = await boot();
  const { handle } = await import("../src/handle.ts");
  const SPLIT = "https://codesplitter.notryanquinn.workers.dev";
  const split = await asks("codesplitter", SPLIT);
  const up = await call("/do/signup", { form: { ...split.form, email: "ada@example.com", password: PASSWORD } });
  expect(up.to.startsWith(`${SPLIT}/?`)).toBe(true);

  // A page any codeSplitter account writes, on the same origin: GET /login (which would go straight on for her) and Continue both refuse it.
  const theirs = { ...split.form, return: `${SPLIT}/api/users/eve/page` };
  const login = await handle(new Request(`${ORIGIN}/login?${new URLSearchParams(theirs)}`, { headers: { cookie: up.cookie } }), conf);
  expect(login!.headers.get("location")).toBe("/login?e=app");
  expect((await call("/do/continue", { form: theirs, cookie: up.cookie })).to).toBe("/login?e=app");

  // The code knows where it went: a trade that names another return is refused, the right one goes through.
  const again = await call("/do/continue", { form: split.form, cookie: up.cookie });
  expect((await call("/api/exchange", { json: { app: "codesplitter", code: codeIn(again.to), verifier: split.verifier, return: theirs.return } })).res.status).toBe(400);
  const last = await call("/do/continue", { form: split.form, cookie: up.cookie });
  expect((await call("/api/exchange", { json: { app: "codesplitter", code: codeIn(last.to), verifier: split.verifier, return: `${SPLIT}/` } })).res.status).toBe(200);
});

test("a sign-in that brings no name gets one friends can read, and Apple's hidden relay a friendly one that stays the same", async () => {
  const { nameFor } = await import("../src/auth.ts");
  expect(nameFor("ada@example.com")).toBe("ada");
  const hidden = nameFor("x7k2p9qz4m@privaterelay.appleid.com");
  expect(hidden).toMatch(/^[A-Z][a-z]+ [A-Z][a-z]+ \d\d$/);
  expect(nameFor("x7k2p9qz4m@privaterelay.appleid.com")).toBe(hidden);
});

test("already signed in: an app she uses, or any of our games, gets her straight back with no page; a suite she never opened, or switching account, shows it", async () => {
  const { conf, call } = await boot();
  const { askOf, handle, opensOn, socialMark, KNOWN_COOKIE, SOCIAL_COOKIE } = await import("../src/handle.ts");
  const login = (form: Record<string, string>, cookie: string) =>
    handle(new Request(`${ORIGIN}/login?${new URLSearchParams(form)}`, { headers: { cookie } }), conf);
  const park = await asks("park-hide-seek", PARK);
  const up = await call("/do/signup", { form: { ...park.form, name: "Ada", email: "ada@example.com", password: PASSWORD } });
  // This browser has an account here now: the next sign-in page opens on Sign in, not the new-account form a stranger sees.
  expect(up.cookie).toContain(`${KNOWN_COOKIE}=1`);
  expect([{ known: false, friend: false }, { known: true, friend: false }, { known: true, friend: true }, { known: false, friend: false, error: "bad" }, { known: true, friend: false, error: "taken" }].map(opensOn))
    .toEqual(["new", "in", "new", "in", "new"]);

  // Her game's token ran out and it sends her back through eqosys: a code comes straight back, and it trades in.
  const again = await asks("park-hide-seek", PARK);
  const quick = (await login(again.form, up.cookie))!;
  expect(quick.status).toBe(303);
  const to = quick.headers.get("location")!;
  expect(to.startsWith(`${PARK}/?`)).toBe(true);
  expect(new URL(to).searchParams.get("state")).toBe("s1");
  expect((await call("/api/exchange", { json: { app: "park-hide-seek", code: codeIn(to), verifier: again.verifier } })).res.status).toBe(200);

  // One of our games she has never opened: she pressed Sign in in it, so the code comes straight back, no Continue.
  const golf = { ...again.form, app: "alien-disc-golf", return: "https://alien-disc-golf.notryanquinn.workers.dev/" };
  const first = (await login(golf, up.cookie))!;
  expect(first.status).toBe(303);
  expect(codeIn(first.headers.get("location")!)).toMatch(/^eq_/);
  // A suite she has never opened, from a link: the page (null here) asks first. Signed out: the page. "Switch account": the page.
  const crm = await asks("qcrm", QCRM);
  expect(await login(crm.form, up.cookie)).toBeNull();
  expect(await login(again.form, "")).toBeNull();
  expect(await login({ ...again.form, prompt: "select_account" }, up.cookie)).toBeNull();
  // A game checking quietly on load (prompt=none): a code for her, straight back as a guest when signed out or never used, never a page.
  expect(codeIn((await login({ ...again.form, prompt: "none" }, up.cookie))!.headers.get("location")!)).toMatch(/^eq_/);
  for (const [form, cookie] of [[again.form, ""], [crm.form, up.cookie]] as const) {
    const back = new URL((await login({ ...form, prompt: "none" }, cookie))!.headers.get("location")!);
    expect([back.origin, back.searchParams.get("error"), back.searchParams.get("state"), back.searchParams.has("code")]).toEqual([new URL(form.return).origin, "login_required", "s1", false]);
  }

  // Back from "Continue with Google" for qCRM, the mark /do/social left in her browser sends her straight on, once; it
  // doesn't carry to another app. Bo, handed a link with that mark in it, sees the page and isn't linked to qCRM.
  const ask = await askOf((k) => ({ ...crm.form } as Record<string, string>)[k], conf);
  if (!ask || ask === "bad") throw new Error("ask");
  const marked = `${up.cookie}; ${SOCIAL_COOKIE}=${await socialMark(conf, ask)}`;
  expect(await login({ ...crm.form, app: "qntbr", return: "https://qntbr.com/api/auth/callback/eqosys" }, marked)).toBeNull();
  const on = (await login(crm.form, marked))!;
  expect(on.status).toBe(303);
  expect(on.headers.getSetCookie().some((c) => c.startsWith(`${SOCIAL_COOKIE}=;`) && c.includes("Max-Age=0"))).toBe(true);
  const bo = await call("/do/signup", { form: { ...park.form, name: "Bo", email: "bo@example.com", password: PASSWORD } });
  const boId = await conf.DB.prepare(`SELECT id FROM "user" WHERE email = ?`).bind("bo@example.com").first<string>("id");
  expect(boId).toBeTruthy();
  expect(await login({ ...crm.form, via: await socialMark(conf, ask) }, bo.cookie)).toBeNull();
  expect(await conf.DB.prepare("SELECT 1 AS n FROM links WHERE user_id = ? AND app = ?").bind(boId, "qcrm").first<number>("n")).toBeNull();
});

test("ways to sign in: the Account tab's list, a provider added from there goes off to it, and the last way in can't be taken off", async () => {
  const { conf, call } = await boot({ GITHUB_CLIENT_ID: "gh-id", GITHUB_CLIENT_SECRET: "gh-secret" });
  const up = await call("/do/signup", { form: { name: "Ada", email: "ada@example.com", password: PASSWORD } });
  const ways = () => waysOf(new Request(ORIGIN, { headers: { cookie: up.cookie } }), conf);
  expect((await ways()).map((w) => w.provider)).toEqual(["credential"]);

  // Adding GitHub starts GitHub's own sign-in, coming back to the Account tab; a provider that isn't switched on here doesn't.
  const off = await call("/do/link", { form: { provider: "github" }, cookie: up.cookie });
  expect(new URL(off.to).hostname).toBe("github.com");
  expect((await call("/do/link", { form: { provider: "google" }, cookie: up.cookie })).to).toBe("/?tab=account&e=provider");
  expect((await call("/do/link", { form: { provider: "github" } })).to).toBe("/login?e=in");

  expect((await call("/do/unlink", { form: { id: (await ways())[0]!.id }, cookie: up.cookie })).to).toBe("/?tab=account&e=last");
  expect((await ways()).map((w) => w.provider)).toEqual(["credential"]);
});

test("a stranger with a link to a studio's game: its page reads signed out, Play makes an account and comes back to it; a draft's stays shut", async () => {
  const { conf, call } = await boot();
  // Moonlight Games has one game listed and one still a draft (their review run is library.test.ts's).
  const now = Date.now(), row = (id: string, name: string, state: string) => conf.DB.prepare(`INSERT INTO listings (id, studio_id, name, kind, genre, origins, blurb, state, made_at, at)
    VALUES (?, 'moon', ?, 'game', 'Games', '["https://moon-hop.example"]', ?, ?, ?, ?)`).bind(id, name, `${name}, by moonlight.`, state, now, now).run();
  await conf.DB.prepare(`INSERT INTO studios (id, name, kind, at) VALUES ('moon', 'Moonlight Games', 'team', ?)`).bind(now).run();
  await Promise.all([row("moon-hop", "Moon Hop", "listed"), row("night-kite", "Night Kite", "draft")]);
  forget(conf);
  const view = (id: string, cookie = "") => appView(new Request(`${ORIGIN}/app/${id}`, { headers: { cookie } }), conf, id);

  // Signed out, the listed game's page shows: its name, its line and Play, which asks for an account first. Nobody's Keep.
  const open = await view("moon-hop");
  if (!open || open === "login") throw new Error("the listed game's page didn't read signed out");
  expect(open.me).toBeNull();
  const page = renderToStaticMarkup(createElement(AppPage, { app: open.app, mine: undefined, unlocks: new Map(), out: true, t0: 0 }));
  expect(page).toContain("Moon Hop");
  expect(page).toContain("Moon Hop, by moonlight.");
  expect(page).toContain('href="/app/moon-hop/signin"');
  expect(page).not.toContain('aria-label="Keep"');

  // Play: on to sign-up with the way back kept; the new account lands on the game, not the character maker (offered there once).
  const play = await call("/app/moon-hop/signin");
  expect(play.to).toBe("/login");
  const up = await call("/do/signup", { form: { name: "Rue", email: "rue@example.com", password: PASSWORD }, cookie: play.cookie });
  expect(up.to).toBe("/app/moon-hop?new=1");
  const mine = await view("moon-hop", up.cookie);
  expect(mine !== "login" && mine?.me?.name).toBe("Rue");
  expect(renderToStaticMarkup(createElement(AppPage, { app: open.app, mine: undefined, unlocks: new Map(), fresh: true, t0: 0 }))).toContain('href="/?tab=account&amp;new=1"');

  // A draft, and a game that doesn't exist, look the same to a stranger: the sign-in page, and no way back kept to either.
  expect(await view("night-kite")).toBe("login");
  expect(await view("no-such-game")).toBe("login");
  const shut = await call("/app/night-kite/signin");
  expect(shut.cookie).toBe("");
  expect((await call("/do/signup", { form: { name: "Sol", email: "sol@example.com", password: PASSWORD }, cookie: shut.cookie })).to).toBe("/?tab=account&new=1");
});
