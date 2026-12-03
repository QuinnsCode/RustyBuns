// The Full Circle loop for one starter game, through the running apps (#6815, notes/FULL_CIRCLE.md): eqosys served on this
// machine (its real routes, its party and friends), the starter game's page on its Vite dev server, and two people in headless
// Chrome, each in a browser context of their own. The maker starts the game from their studio's New game (a draft with no site yet,
// then off to codeSplitter), codeSplitter reports its first real deploy for them with their eqosys token (which fills in its site and
// the Ship door), and it is reviewed onto the Library with its Play and Keep doors; each player signs in from the game's page, the host makes a party, a friend joins it by its code and
// presses Ready, the host starts, and both pages land in the same room, each showing both names. The round over, the game keeps
// the host's progress on her eqosys account, another device brings it back on sign-in, and the Library listing's Keep and Play show it.
// Only eqosys's sign-in page is stood in for (it's a React page the in-process routes don't draw): it posts the real sign-in form.
// The README's "Take it around the loop" walks the same steps by hand.
import { afterAll, beforeAll, expect, setDefaultTimeout, test } from "bun:test";
import { join } from "node:path";
import { applyD1Migrations, d1, durableObject, serve } from "@rustybuns/shell-bun";
import { eqosysRefresh, eqosysSignIn, newKey } from "@rustybuns/util/token";
import { challengeOf } from "../../eqosys/src/members.ts";
import { handle } from "../../eqosys/src/handle.ts";
import type { Env } from "../../eqosys/src/env.ts";
import { Party } from "../../eqosys/src/qollab/party.ts";
import { Hub } from "../../eqosys/src/qollab/hub.ts";
import { ADMIN, PASSWORD } from "../../eqosys/test/kit.ts";
import { chromePath, chromeStartMs, freePort, launchChrome, load, openTab, startVite, waitFor, type Tab } from "../../../scripts/chrome.ts";

setDefaultTimeout(chromeStartMs + 180_000); // Chrome's start, then Vite bundles the page cold

const STARTER = join(import.meta.dir, "../../starter-game");
/** Where the game's first real deploy went (codeSplitter reports it). The pages here run on loopback, which eqosys lets
 *  any listed game sign in from while LOOPBACK_RETURNS is on (as `bun run dev` in apps/eqosys has it). */
const SITE = "https://starter-game.example";

const port = await freePort(), base = `http://127.0.0.1:${port}`;
const conf: Env = { DB: d1(":memory:") as never, BETTER_AUTH_SECRET: "test-secret-".padEnd(40, "x"), BETTER_AUTH_URL: base, SUPER_ADMIN_EMAIL: ADMIN, EQOSYS_SIGNING_KEY: await newKey(), LOOPBACK_RETURNS: "1",
  // The review's machine checks fetch the game's site: here there is none, so they say so without going out to the web.
  OUTBOUND: { fetch: async () => { throw new TypeError("no network in this test"); } } as never };
await applyD1Migrations(conf.DB as never, join(import.meta.dir, "../../eqosys/migrations"));
conf.PARTY = durableObject(Party as never, conf) as never;
conf.HUB = durableObject(Hub as never, conf) as never;

/** Who eqosys's stand-in sign-in page signs in next. */
let next = "";
const route = (path: string, init: { form?: Record<string, string>; json?: unknown; cookie?: string; bearer?: string } = {}) => {
  const headers = new Headers({ origin: base, ...(init.cookie ? { cookie: init.cookie } : {}), ...(init.bearer ? { authorization: `Bearer ${init.bearer}` } : {}) });
  let body: BodyInit | undefined;
  if (init.form) body = new URLSearchParams(init.form);
  if (init.json !== undefined) { body = JSON.stringify(init.json); headers.set("content-type", "application/json"); }
  return handle(new Request(base + path, { method: body ? "POST" : "GET", headers, body }), conf).then((r) => r!);
};
const shell = serve<unknown>({ hostname: "127.0.0.1", port });
shell.mount({ fetch: async (req: Request) => {
  const u = new URL(req.url);
  // The sign-in page, filled in by `next`: the game's ask (app, return, challenge, state) goes through as eqosys's form sends it.
  if (u.pathname === "/login" && req.method === "GET") {
    const ask = Object.fromEntries(["app", "return", "challenge", "state"].map((k) => [k, u.searchParams.get(k) ?? ""]));
    const res = await route("/do/signin", { form: { ...ask, email: next, password: PASSWORD } });
    return new Response(null, { status: 302, headers: { location: res.headers.get("location") ?? "/login?e=in" } });
  }
  return (await handle(req, conf)) ?? new Response("not here", { status: 404 });
} } as never, {});

const signUp = async (name: string, email: string) => {
  const res = await route("/do/signup", { form: { name, email, password: PASSWORD } });
  return (res.headers.getSetCookie?.() ?? []).map((c) => c.split(";")[0]).join("; ");
};
const tool = async (name: string, args: unknown, cookie: string) => {
  const res = await route(`/api/tools/${name}`, { json: args, cookie });
  const body = await res.json() as { result?: any; error?: string };
  if (!res.ok) throw new Error(`${name}: ${res.status} ${body.error}`);
  return body.result;
};
const idOf = (email: string) => conf.DB.prepare(`SELECT id FROM "user" WHERE email = ?`).bind(email).first<string>("id");

let chrome: Awaited<ReturnType<typeof launchChrome>> | undefined, vite: Awaited<ReturnType<typeof startVite>> | undefined;
beforeAll(async () => { if (chromePath()) [chrome, vite] = await Promise.all([launchChrome(), startVite(STARTER)]); });
afterAll(() => { chrome?.stop(); vite?.stop(); shell.stop(); });

/** The game's page as a player opens it (at `url`: an invite link, say), pointed at this eqosys (the `starter-game.eqosys` setting), signed in as `email`. */
async function player(email: string, url = vite!.url, signedOut?: (tab: Tab) => Promise<void>): Promise<Tab> {
  const tab = await openTab(chrome!.cdp, { w: 900, h: 700 }, false, true);
  await load(chrome!.cdp, tab, vite!.url, 0);
  await tab.eval(`localStorage.setItem("starter-game.eqosys", ${JSON.stringify(base)})`);
  await load(chrome!.cdp, tab, url, 0);
  await waitFor(tab, "the party buttons", `!document.getElementById("party").hidden && !!document.querySelector("#account button")`);
  await signedOut?.(tab);
  next = email;
  await tab.eval(`[...document.querySelectorAll("#account button")].find((b) => /sign in/i.test(b.textContent)).click()`);
  await waitFor(tab, `${email} signed in`, `window.starterGame?.state().signedIn`, 30_000, "window.starterGame?.state()");
  return tab;
}
const party = (tab: Tab) => tab.eval<{ code: string; names: string[]; host: boolean; room: string | null; seat: number | null } | null>(`window.starterGame.state().party`);
const click = (tab: Tab, id: string) => tab.eval(`document.getElementById(${JSON.stringify(id)}).click()`);

// The loop in three steps, one test each, in order (each reads what the last left): the cookies of the people, and the host's page.
let ada = "", bo = "", host: Tab;
const noChrome = !chromePath();

test("one starter game around the loop: made, deployed, reviewed and listed in the Library", async () => {
  const boss = await signUp("Boss", ADMIN);
  ada = await signUp("Ada", "ada@example.com"); bo = await signUp("Bo", "bo@example.com");

  // The maker's studio starts it with New game: a draft with no site yet, then off to codeSplitter to make it from the starter.
  const studio = (await tool("eq_studio_make", { name: "Ada's Games", kind: "team" }, ada)).id;
  const made = await route("/do/new-game", { form: { studio, starter: "starter-game", title: "Starter Game" }, cookie: ada });
  const to = new URL(made.headers.get("location") ?? "");
  expect([to.searchParams.get("starter"), to.searchParams.get("title"), to.searchParams.get("signin")]).toEqual(["starter-game", "Starter Game", "eqosys"]);
  const draft = () => tool("eq_studios", {}, ada).then((r) => r.studios[0].apps.find((a: { id: string }) => a.id === "starter-game"));
  expect(await draft()).toMatchObject({ name: "Starter Game", state: "draft", shipped: null });
  await expect(tool("eq_listing_send", { id: "starter-game" }, ada)).rejects.toThrow(/no site yet/);

  // Ada is signed in to codeSplitter with eqosys, which kept a refresh token (offline_access) for her. Its first real deploy comes
  // long after the ten-minute token ran out, so codeSplitter refreshes it, then reports the deploy for her.
  const at = { eqosys: base, get: (url: string, init?: RequestInit) => handle(new Request(url, init), conf).then((r) => r!) };
  const signIn = eqosysSignIn(at, "codesplitter", { offline: true }), verifier = "v".repeat(43), back = "https://codesplitter.notryanquinn.workers.dev/api/auth/callback/eqosys";
  const ask = new URL((await route(`/oauth/authorize?${new URLSearchParams({ response_type: "code", client_id: "codesplitter", redirect_uri: back, code_challenge: await challengeOf(verifier), code_challenge_method: "S256", state: "st", scope: signIn.scopes.join(" ") })}`)).headers.get("location")!, base);
  const signedIn = new URL((await route("/do/signin", { form: { ...Object.fromEntries(ask.searchParams), email: "ada@example.com", password: PASSWORD } })).headers.get("location")!);
  const kept = await signIn.getToken({ code: signedIn.searchParams.get("code")!, redirectURI: back, codeVerifier: verifier });
  expect(kept.refreshToken).toBeTruthy();
  const fresh = (await eqosysRefresh(at, "codesplitter", kept.refreshToken!))!;
  const ship = (bearer: string, id = "starter-game") => route("/api/tools/eq_listing_ship", { json: { id, origin: SITE, stage: "prod", version: "abc1234" }, bearer });
  expect((await ship(fresh.accessToken)).status).toBe(200);
  expect(await draft()).toMatchObject({ state: "draft", shipped: { stage: "prod", version: "abc1234" } });
  // That door is codeSplitter's alone, for the maker's own studio: the page's session and another studio's game are refused.
  expect((await route("/api/tools/eq_listing_ship", { json: { id: "starter-game", origin: SITE, stage: "prod", version: "x" }, cookie: ada })).status).toBe(403);
  expect((await ship(fresh.accessToken, "nobodys-game")).status).toBe(404);
  // The deploy filled in its site: now it goes to review, and the review puts it on everyone's shelf.
  await tool("eq_listing_send", { id: "starter-game" }, ada);
  const [queued] = (await tool("eq_listing_review", {}, boss)).queue;
  expect(queued.id).toBe("starter-game");
  expect((await tool("eq_listing_review", { id: "starter-game", verdict: "list", at: queued.at }, boss)).listing.state).toBe("listed");
  expect((await tool("eq_apps", {}, bo)).apps.find((a: { id: string }) => a.id === "starter-game")).toMatchObject({ studio: "Ada's Games" });
  // On the maker's Studio tab, Play goes to its site (Keep, /app/<id>, is a page these in-process routes don't draw).
  const [shelf] = (await tool("eq_studios", {}, ada)).studios;
  expect(shelf.apps.find((a: { id: string }) => a.id === "starter-game")).toMatchObject({ play: expect.stringContaining(SITE) });

});

// Its own limit, which CI's timing check reads (it can't read the file's, a sum; nor a limit after `skipIf(f())`): a minute, well past a cold Vite bundle.
test.skipIf(noChrome)("two friends in one room by its code", async () => {
  // Ada and Bo are friends (the starter's party lets the host's friends in with the code).
  await route("/do/befriend", { form: { email: "ada@example.com" }, cookie: bo });
  await route("/do/accept", { form: { id: (await idOf("bo@example.com"))! }, cookie: ada });

  host = await player("ada@example.com");
  const guest = await player("bo@example.com");
  await click(host, "make");
  await waitFor(host, "a party code", `window.starterGame.state().party?.names.length === 1`, 15_000, "window.starterGame.state()");
  const { code } = (await party(host))!;
  expect(code).toMatch(/^[A-Z]{6}$/);

  await guest.eval(`document.getElementById("joincode").value = ${JSON.stringify(code.toLowerCase())}; document.getElementById("join").requestSubmit()`);
  for (const tab of [host, guest]) await waitFor(tab, "both in the party", `window.starterGame.state().party?.names.length === 2`, 15_000, "window.starterGame.state()");
  // Only the host has Start; the friend has Ready, and Start waits on it.
  expect(await host.eval<boolean[]>(`[document.getElementById("start").hidden, document.getElementById("ready").hidden]`)).toEqual([false, true]);
  expect(await guest.eval<boolean[]>(`[document.getElementById("start").hidden, document.getElementById("ready").hidden]`)).toEqual([true, false]);
  await click(guest, "ready");
  await waitFor(host, "Bo ready", `document.getElementById("crew").textContent.includes("Bo (ready)")`);
  await click(host, "start");

  for (const tab of [host, guest]) await waitFor(tab, "in the room", `window.starterGame.state().party?.room && window.starterGame.state().phase === "play"`, 15_000, "window.starterGame.state()");
  const [a, b] = [(await party(host))!, (await party(guest))!];
  expect(a.room).toBe(code);
  expect(b.room).toBe(code);
  expect([a.seat, b.seat].sort()).toEqual([0, 1]);
  expect(a.names.sort()).toEqual(["Ada", "Bo"]);
  expect(b.names.sort()).toEqual(["Ada", "Bo"]);
  for (const tab of [host, guest]) expect(tab.noise.filter((n) => n.startsWith("uncaught"))).toEqual([]);
}, 60_000);

test.skipIf(noChrome)("the game keeps Ada's progress on eqosys, and another device brings it back", async () => {
  // Ada's round ends, and the game keeps her progress on her eqosys account (PUT /q/save/progress with her token).
  await waitFor(host, "Ada's round over and saved", `window.starterGame.state().phase === "over" && window.starterGame.state().progress.saved > 0`, 60_000, "window.starterGame.state()");
  const played = await host.eval<{ best: number; rounds: number }>(`window.starterGame.state().progress`);
  expect(played.rounds).toBe(1);
  // On another device (a browser of its own, nothing kept in it), signing in brings the save back.
  const other = await player("ada@example.com");
  await waitFor(other, "the save back", `window.starterGame.state().progress.rounds === 1`, 15_000, "window.starterGame.state()");
  expect(await other.eval<{ best: number }>(`window.starterGame.state().progress`)).toMatchObject({ best: played.best });
  expect(other.noise.filter((n) => n.startsWith("uncaught"))).toEqual([]);
}, 60_000);

test.skipIf(noChrome)("the Library listing has Keep and Play for it", async () => {
  // The Library's listing: Keep (its page lists what eqosys keeps of her in it, saves.ts slotsOf, which eq_saves reads too),
  // and it's on her shelf now that she has played it; Play goes to its site.
  expect((await tool("eq_saves", { app: "starter-game" }, ada)).saves).toMatchObject([{ app: "starter-game", slot: "progress", versions: 1 }]);
  expect((await tool("eq_apps", {}, ada)).apps.find((a: { id: string }) => a.id === "starter-game").mine).not.toBeNull();
  expect((await tool("eq_studios", {}, ada)).studios[0].apps.find((a: { id: string }) => a.id === "starter-game").play).toContain(SITE);
});

// Invite (#6876): a link out of the party, straight into it once the friend is signed in, no code to type. Cy isn't Bo's friend:
// the link carries the party's invite key (the door's own party link), which lets them in where the code alone wouldn't.
let inviter: Tab, invitee: Tab, invited = "";
test.skipIf(noChrome)("Invite copies a link that signs a friend in straight into the party", async () => {
  await signUp("Cy", "cy@example.com");
  inviter = await player("bo@example.com");
  await click(inviter, "make");
  await waitFor(inviter, "a party with its link", `window.starterGame.state().party?.names.length === 1 && window.starterGame.state().party.link.includes("invite=")`, 15_000, "window.starterGame.state()");
  const { code, link } = (await inviter.eval<{ code: string; link: string }>(`window.starterGame.state().party`));
  invited = code;
  expect(await inviter.eval<boolean>(`document.getElementById("invite").hidden`)).toBe(false);
  const u = new URL(link);
  expect(u.searchParams.get("party")).toBe(code);
  expect([...u.searchParams.keys()].sort()).toEqual(["invite", "party"]); // nothing of Bo's account rides along
  // Cy opens it signed out: the page says what the link is for, and signing in lands Cy in Bo's party.
  invitee = await player("cy@example.com", link, async (tab) => {
    expect(await tab.eval<string>(`document.getElementById("note").textContent`)).toMatch(/invited to a party: sign in/);
  });
  for (const tab of [inviter, invitee]) await waitFor(tab, "both in the party", `window.starterGame.state().party?.names.length === 2`, 15_000, "window.starterGame.state()");
  expect((await party(invitee))?.code).toBe(code);
}, 60_000);

test.skipIf(noChrome)("the invited friend plays in the inviter's room", async () => {
  await click(invitee, "ready");
  await waitFor(inviter, "Cy ready", `document.getElementById("crew").textContent.includes("Cy (ready)")`);
  await click(inviter, "start");
  for (const tab of [inviter, invitee]) await waitFor(tab, "in the room", `window.starterGame.state().party?.room && window.starterGame.state().phase === "play"`, 15_000, "window.starterGame.state()");
  const [a, b] = [(await party(inviter))!, (await party(invitee))!];
  expect([a.room, b.room]).toEqual([invited, invited]);
  expect(b.names.sort()).toEqual(["Bo", "Cy"]);
  for (const tab of [inviter, invitee]) expect(tab.noise.filter((n) => n.startsWith("uncaught"))).toEqual([]);
}, 60_000);

// Both leave (the tab goes elsewhere) and come back to the game's plain address, as the Library's Play opens it: no link, no
// code to type, and each sits in the same room on the same seat. The host had no link to come back by before (the party was lost).
test.skipIf(noChrome)("leaving and coming back, both are still in the room, on their own seats", async () => {
  const before = await Promise.all([inviter, invitee].map(async (tab) => (await party(tab))!));
  for (const tab of [inviter, invitee]) { await load(chrome!.cdp, tab, "about:blank", 0); await load(chrome!.cdp, tab, vite!.url, 0); }
  for (const tab of [inviter, invitee]) await waitFor(tab, "back in the room", `window.starterGame?.state().party?.room`, 15_000, "window.starterGame?.state()");
  const after = await Promise.all([inviter, invitee].map(async (tab) => (await party(tab))!));
  expect(after.map((p) => [p.room, p.seat, p.host])).toEqual(before.map((p) => [p.room, p.seat, p.host]));
  for (const tab of [inviter, invitee]) expect(tab.noise.filter((n) => n.startsWith("uncaught"))).toEqual([]);
}, 60_000);
