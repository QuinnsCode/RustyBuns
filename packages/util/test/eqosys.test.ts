// A player goes to eqosys and comes back: the handoff's secrets stay in the tab, the code is traded for a login, and a return that didn't start here is refused.
import { afterAll, beforeEach, expect, test } from "bun:test";
import { checkDpop, dpopProof, EC, newKey, sign } from "../src/token.ts";
import { idbVault, memoryVault, type Vault } from "../src/vault.ts";
import { eqosys } from "../src/eqosys.ts";

const store = () => { const m = new Map<string, string>(); return { getItem: (k: string) => m.get(k) ?? null, setItem: (k: string, v: string) => void m.set(k, v), removeItem: (k: string) => void m.delete(k) }; };
const g = globalThis as Record<string, unknown>;
let went = "", address = "https://game.example/play";
const loc = () => { const u = new URL(address); return { origin: u.origin, pathname: u.pathname, search: u.search, hash: u.hash, assign: (to: string) => { went = to; } }; };
const key = { EQOSYS_SIGNING_KEY: await newKey() };
let exchanged: unknown = null, renewals = 0, refuse = false, proofs: string[] = [];
const who = { user: { id: "u_ada", email: "ada@example.com", name: "Ada" }, app: "game", source: "game", access: ["play"] };
const server = Bun.serve({ port: 0, hostname: "127.0.0.1", fetch: async (req) => {
  const path = new URL(req.url).pathname;
  const jkt = await checkDpop(req.headers.get("dpop"), "POST", req.url);
  if (jkt) proofs.push(jkt);
  if (path === "/health" || path === "/oauth/revoke") return Response.json({});
  if (path === "/oauth/token") {
    if (refuse) return Response.json({ error: "invalid_grant" }, { status: 400 });
    return Response.json({ access_token: await sign(key, "http://eqosys", who), refresh_token: `r${++renewals + 1}` });
  }
  exchanged = await req.json();
  return Response.json({ ...who, token: await sign(key, "http://eqosys", who), refresh: "r1" });
} });
/** A login whose ten minutes ran out an hour ago. */
const stale = async (refresh?: string) => JSON.stringify({ name: "Ada", email: "ada@example.com", token: await sign(key, "http://eqosys", who, Date.now() - 3_600_000), ...(refresh ? { refresh } : {}) });
const until = async (ok: () => unknown) => { for (let i = 0; i < 200 && !ok(); i++) await new Promise((r) => setTimeout(r, 5)); };
afterAll(() => server.stop(true));
const client = (vault?: Vault) => eqosys({ app: "game", url: `http://127.0.0.1:${server.port}/`, from: ["https://game.example"], prefix: "g", ...(vault ? { vault } : {}) });

beforeEach(() => {
  g.localStorage = store(); g.sessionStorage = store(); went = ""; address = "https://game.example/play"; refuse = false; proofs = [];
  g.location = loc(); g.history = { replaceState: (_: unknown, __: string, to: string) => { address = new URL(to, address).href; g.location = loc(); } };
});

test("sign in from a party link, come back to that same link with the name and token kept", async () => {
  const eq = client();
  expect(eq.canSignIn()).toBe(true);
  address = "https://game.example/play?room=A#lobby"; g.location = loc();
  await eq.signIn("play");
  const out = new URL(went), state = out.searchParams.get("state")!;
  expect(out.searchParams.get("app")).toBe("game");
  expect(out.searchParams.get("return")).toBe("https://game.example/play");

  address = `https://game.example/play?code=eq_1&state=${state}`; g.location = loc();
  const back = await eq.finishSignIn();
  expect(back).toMatchObject({ then: "play", login: { name: "Ada", email: "ada@example.com" } });
  expect(exchanged).toMatchObject({ app: "game", code: "eq_1", keep: true });
  expect(eq.login()?.refresh).toBe("r1");
  expect(address).toBe("https://game.example/play?room=A#lobby");
  expect(eq.login()?.name).toBe("Ada");
  expect(eq.fresh(eq.login()!)).toBe(true);
  expect(await eq.finishSignIn()).toBeNull();
  eq.signOut();
  expect(eq.login()).toBeNull();
});

test("a return that didn't start in this tab is refused, and another origin can't sign in", async () => {
  const eq = client();
  address = "https://game.example/play?code=eq_1&state=forged"; g.location = loc();
  expect((await eq.finishSignIn())?.login).toBeNull();
  address = "http://localhost:3000/"; g.location = loc();
  expect(eq.canSignIn()).toBe(false);
});

test("back after the token ran out: it renews in the background, no trip to eqosys", async () => {
  (g.localStorage as Storage).setItem("g.login", await stale("r1"));
  const eq = client();
  expect(await eq.finishSignIn()).toBeNull();
  expect(went).toBe("");
  expect(eq.fresh(eq.login()!)).toBe(true);
  expect(eq.login()?.refresh).not.toBe("r1");
});

test("renewal refused: one quiet check with eqosys keeps the invite's query, and signed out there the player is a guest", async () => {
  refuse = true;
  address = "https://game.example/play?room=A"; g.location = loc();
  (g.localStorage as Storage).setItem("g.login", await stale("r1"));
  const eq = client();
  void eq.finishSignIn();
  await until(() => went);
  const out = new URL(went);
  expect([out.pathname, out.searchParams.get("prompt"), out.searchParams.get("return")]).toEqual(["/login", "none", "https://game.example/play"]);

  address = `https://game.example/play?error=login_required&state=${out.searchParams.get("state")}`; g.location = loc();
  expect(await eq.finishSignIn()).toBeNull();
  expect(address).toBe("https://game.example/play?room=A");
  expect(eq.login()).toBeNull();
});

test("sign in without leaving the page: eqosys opens in a window, which hands the code back and closes", async () => {
  const eq = client();
  const win = { closed: false, location: { href: "" } };
  let closed = false;
  g.window = { open: () => win, close: () => { closed = true; } };
  const signedIn = eq.signInHere("play");
  while (!win.location.href) await Bun.sleep(5);
  expect(went).toBe(""); // the page itself went nowhere
  const state = new URL(win.location.href).searchParams.get("state")!;

  // The window comes back from eqosys on the game's own address; another page listening without the verifier gets nothing from it.
  address = `https://game.example/play?code=eq_2&state=${state}`; g.location = loc();
  void client().finishSignIn();
  expect(await signedIn).toMatchObject({ then: "play", login: { name: "Ada" } });
  expect(exchanged).toMatchObject({ code: "eq_2" });
  expect(eq.login()?.name).toBe("Ada");
  await Bun.sleep(250);
  expect(closed).toBe(true);
  delete g.window;
});

test("the sign-in window closed with nothing done is no login and no error; a blocked window sends the whole page", async () => {
  const eq = client();
  const win = { closed: false, location: { href: "" } };
  g.window = { open: () => win };
  const waiting = eq.signInHere();
  win.closed = true;
  expect(await waiting).toEqual({ login: null, then: "" });
  g.window = { open: () => null };
  void eq.signInHere("play");
  while (!went) await Bun.sleep(5);
  expect(new URL(went).pathname).toBe("/login");
  delete g.window;
});

test("nothing of a sign-in is left in localStorage: a reload gets it back from the vault and renews with the page's own key", async () => {
  const vault = memoryVault(), eq = client(vault);
  await eq.signIn();
  address = `https://game.example/play?code=eq_1&state=${new URL(went).searchParams.get("state")}`; g.location = loc();
  expect((await eq.finishSignIn())?.login?.name).toBe("Ada");
  expect((g.localStorage as Storage).getItem("g.login")).toBeNull();
  const kept = await vault.load();
  expect(kept.login).toEqual({ name: "Ada", email: "ada@example.com", refresh: "r1" }); // no access token kept
  expect(kept.key?.privateKey.extractable).toBe(false);

  const reloaded = client(vault);
  expect(reloaded.login()).toEqual({ name: "Ada", email: "ada@example.com", token: "" }); // by name only, until the renewal
  expect((g.localStorage as Storage).getItem("g.who")).not.toContain("r1");
  await reloaded.ready;
  expect(reloaded.fresh(reloaded.login()!)).toBe(true);
  expect(proofs.length).toBe(2); // the exchange and the renewal, both signed by the one page key
  expect(new Set(proofs).size).toBe(1);
});

test("on a desktop host the host signs the proofs, so a restart on a new origin renews with the same key", async () => {
  const hostKey = await crypto.subtle.generateKey(EC, false, ["sign", "verify"]);
  const held = memoryVault();
  const host: Vault = { ...held, prove: (htm, url) => dpopProof(hostKey, htm, url) };
  const eq = client(host);
  await eq.signIn();
  address = `https://game.example/play?code=eq_1&state=${new URL(went).searchParams.get("state")}`; g.location = loc();
  expect((await eq.finishSignIn())?.login?.name).toBe("Ada");
  expect((await held.load()).key).toBeNull(); // the page made no key of its own

  g.localStorage = store(); // a new port is a new origin: nothing of the page's own storage comes along
  const restarted = client(host);
  await restarted.ready;
  expect(restarted.fresh(restarted.login()!)).toBe(true);
  expect(proofs.length).toBe(2);
  expect(new Set(proofs).size).toBe(1);
});

test("a login handed over in localStorage leaves only once the vault has it, and every client on the page sees it (#7443)", async () => {
  const handed = JSON.stringify({ name: "Ada", email: "ada@example.com", token: "x" });
  (g.localStorage as Storage).setItem("g.login", handed);
  const down: Vault = { load: () => Promise.reject(new Error("no answer")), save: () => Promise.reject(new Error("no answer")) };
  const first = client(down), second = client(down); // a page builds two: the page's own and the account chip's
  expect([first.login()?.name, second.login()?.name]).toEqual(["Ada", "Ada"]);
  await Promise.all([first.ready, second.ready]);
  expect(first.login()?.name).toBe("Ada"); // signed in from memory for this page
  expect((g.localStorage as Storage).getItem("g.login")).toBe(handed); // and kept for the next one

  const vault = memoryVault(), next = client(vault);
  await next.ready;
  expect((await vault.load()).login?.name).toBe("Ada");
  expect((g.localStorage as Storage).getItem("g.login")).toBeNull();
});

test("an IndexedDB open that never answers fails in time instead of hanging the sign-in (#7443)", async () => {
  g.indexedDB = { open: () => ({}) }; // no success, error or blocked event, ever
  try {
    const vault = idbVault("g", { wait: 20 })!;
    expect(await vault.load().then(() => "answered", () => "gave up")).toBe("gave up");
  } finally { delete g.indexedDB; }
});

test("a page that leaves while it creates the IndexedDB database calls the creation off, so the next page's open isn't stuck behind it (#7372)", async () => {
  const heard = new Map<string, () => void>();
  const listen = g.addEventListener;
  g.addEventListener = (type: string, f: () => void) => void heard.set(type, f);
  let aborted = 0, opens = 0;
  const r: { result: { createObjectStore(): void; close(): void }; transaction: { abort(): void } | null; onupgradeneeded?: () => void; onerror?: () => void; error: Error | null } =
    { result: { createObjectStore: () => {}, close: () => {} }, transaction: { abort: () => { aborted++; } }, error: null };
  g.indexedDB = { open: () => { opens++; return r; } };
  try {
    const vault = idbVault("g", { wait: 5_000 })!;
    const loading = vault.load().then(() => "loaded", () => "failed");
    r.onupgradeneeded?.(); // the database is being made
    heard.get("pagehide")?.(); // and the page leaves (into the back/forward cache) mid-way
    expect(aborted).toBe(1);
    r.error = new Error("AbortError");
    r.onerror?.(); // the browser ends the open with the abort
    expect(await loading).toBe("failed");
    heard.get("pageshow")?.();
    void vault.load().catch(() => {}); // back again: it opens afresh
    expect(opens).toBe(2);
    r.onerror?.();
  } finally { delete g.indexedDB; g.addEventListener = listen; }
});
