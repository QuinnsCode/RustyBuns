// The Full Circle loop for one starter game, through the running apps (#6815, notes/FULL_CIRCLE.md): eqosys served on this
// machine (its real routes, its party and friends), the starter game's page on its Vite dev server, and two people in headless
// Chrome, each in a browser context of their own. The maker names the game in their studio's New game (a draft with no site yet), and
// codeSplitter, in-process here, takes it from there: she signs in with eqosys, picks a handle, the game is made from the starter, her
// agent commits a change, a preview goes up and down, and her first real deploy (the deploy itself left out) is reported to eqosys with
// her refreshed eqosys token (which fills in its site and the Ship door). It is reviewed onto the Library with its Play and Keep doors;
// each player signs in from the game's page, the host makes a party, a friend joins it by its code and
// presses Ready, the host starts, and both pages land in the same room, each showing both names. The round over, the game keeps
// the host's progress on her eqosys account, another device brings it back on sign-in, and the Library listing's Keep and Play show it.
// Only eqosys's sign-in page is stood in for (it's a React page the in-process routes don't draw): it posts the real sign-in form.
// The README's "Take it around the loop" walks the same steps by hand.
import { afterAll, beforeAll, expect, setDefaultTimeout, test } from "bun:test";
import { join } from "node:path";
import { applyD1Migrations, d1, durableObject, serve } from "@rustybuns/shell-bun";
import { newKey } from "@rustybuns/util/token";
import { handle } from "../../eqosys/src/handle.ts";
import type { Env } from "../../eqosys/src/env.ts";
import { Party } from "../../eqosys/src/qollab/party.ts";
import { Hub } from "../../eqosys/src/qollab/hub.ts";
import { ADMIN, PASSWORD } from "../../eqosys/test/kit.ts";
import { chromePath, chromeStartMs, freePort, launchChrome, load, openTab, startVite, waitFor, type Tab } from "../../../scripts/chrome.ts";
import { local } from "../../codesplitter/src/local.ts";
import { begin, finish } from "../../codesplitter/src/deploy.ts";
import { review } from "../../codesplitter/src/deploy-review.ts";
import type { Runner } from "../../codesplitter/src/preview.ts";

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

// codeSplitter, in-process with its local twins (git, D1, Durable Objects), at a loopback address eqosys lets sign in while
// LOOPBACK_RETURNS is on; this eqosys sends New game there (CODESPLITTER_URL), and codeSplitter signs in with it (EQOSYS_ISSUER).
const CS = "http://localhost:4810";
conf.CODESPLITTER_URL = CS;
const cs = await local({ BETTER_AUTH_SECRET: "test-secret-".padEnd(40, "y"), BETTER_AUTH_URL: CS, EQOSYS_ISSUER: base, GH_CLI: "off" });
const cookiesOf = (res: Response) => res.headers.getSetCookie().map((c) => c.split(";")[0]).join("; ");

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
    const ask = Object.fromEntries(["app", "return", "challenge", "state", "nonce"].map((k) => [k, u.searchParams.get(k) ?? ""]));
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
afterAll(() => { chrome?.stop(); vite?.stop(); shell.stop(); cs.close(); });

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

test("one starter game around the loop: named on eqosys, made and edited in codeSplitter, deployed, reviewed and listed in the Library", async () => {
  const boss = await signUp("Boss", ADMIN);
  ada = await signUp("Ada", "ada@example.com"); bo = await signUp("Bo", "bo@example.com");

  // The maker's studio starts it with New game, asking only its name: a draft with no site yet, then off to this machine's codeSplitter.
  const studio = (await tool("eq_studio_make", { name: "Ada's Games", kind: "team" }, ada)).id;
  const made = await route("/do/new-game", { form: { studio, title: "Starter Game" }, cookie: ada });
  const to = new URL(made.headers.get("location") ?? "");
  expect([to.origin, to.searchParams.get("starter"), to.searchParams.get("title"), to.searchParams.get("signin")]).toEqual([CS, "starter-game", "Starter Game", "eqosys"]);
  const draft = () => tool("eq_studios", {}, ada).then((r) => r.studios[0].apps.find((a: { id: string }) => a.id === "starter-game"));
  expect(await draft()).toMatchObject({ name: "Starter Game", state: "draft", shipped: null });
  await expect(tool("eq_listing_send", { id: "starter-game" }, ada)).rejects.toThrow(/no site yet/);

  // codeSplitter: ?signin=eqosys presses Continue with eqosys, coming back to the same address. eqosys signs her in (its stand-in page)
  // and hands codeSplitter a code; codeSplitter trades it for her tokens, a refresh token (offline_access) among them.
  const back = `${CS}/?starter=starter-game&title=Starter+Game`;
  const start = await cs(null, "/api/auth/sign-in/social", { method: "POST", headers: { "content-type": "application/json", origin: CS }, body: JSON.stringify({ provider: "eqosys", callbackURL: back }) });
  const authorize = new URL((await start.json() as { url: string }).url);
  expect(authorize.origin).toBe(base);
  next = "ada@example.com";
  const login = await fetch(authorize, { redirect: "manual" });
  const code = new URL((await fetch(new URL(login.headers.get("location")!, base), { redirect: "manual" })).headers.get("location")!);
  expect(code.origin + code.pathname).toBe(`${CS}/api/auth/callback/eqosys`);
  const landed = await cs(null, code.pathname + code.search, { headers: { cookie: cookiesOf(start) } });
  expect(landed.headers.get("location")).toBe(back);
  const cookie = cookiesOf(landed);
  // New here: she picks her handle (the page then makes the game, the New game dialog's call).
  expect((await cs(null, "/api/handle", { method: "POST", headers: { cookie }, body: JSON.stringify({ name: "ada-makes" }) })).status).toBe(201);
  const as = (path: string, body?: unknown, auth: Record<string, string> = { cookie }) =>
    cs(null, path, body === undefined ? { headers: auth } : { method: "POST", headers: { "content-type": "application/json", ...auth }, body: JSON.stringify(body) });
  expect((await as("/api/repos/ada-makes/starter-game")).status).toBe(404);
  expect((await as("/api/github/starter", { name: "starter-game", title: "Starter Game" })).status).toBe(201);

  // Her coding agent, with a token she made, changes a file and commits it.
  const { token } = await (await as("/api/tokens", { label: "my agent", scope: "write" })).json() as { token: string };
  const agent = { authorization: `Bearer ${token}` };
  expect((await as("/api/repos/ada-makes/starter-game/files", { path: "src/tune.ts", content: "export const STARS_PER_SECOND = 2;\n" }, agent)).status).toBe(201);
  expect((await as("/api/repos/ada-makes/starter-game/do/commit?path=src/tune.ts", { message: "stars fall twice as fast" }, agent)).status).toBe(200);

  // Ship's preview goes up, answers and comes down (the deploy itself is stood in for: nothing leaves this machine).
  const tip = async () => (await review(cs.env, "ada-makes", "starter-game")).tip!;
  cs.env.PREVIEW_RUNNER = {
    async exec(cmd, _cwd, out) {
      const line = cmd.join(" ");
      if (line.includes("rev-parse")) out(`${await tip()}\n`);
      if (line.includes("bun -e")) out('RB {"adopt":false,"edge":true,"box":false}\n');
      if (line.includes("rustybuns deploy")) out('url: "https://starter-game-preview.ada.workers.dev"\n');
      return 0;
    },
    fetch: async () => ({ status: 200 }),
  } satisfies Runner;
  // Nothing ships that a person hasn't read: her agent's commit waits for her, and its token can't clear it. She reads it and approves.
  expect((await as("/api/repos/ada-makes/starter-game/preview", {})).status).toBe(409);
  const approve = async (auth?: Record<string, string>) => as("/api/repos/ada-makes/starter-game/deploy", { approve: await tip(), approve_only: true }, auth);
  expect((await approve(agent)).status).toBeGreaterThanOrEqual(400);
  expect(await (await approve()).json()).toEqual({ approved: await tip() });
  expect((await as("/api/repos/ada-makes/starter-game/preview", {})).status).toBe(202);
  let preview: { done?: boolean; steps: { status: string }[] } | undefined;
  for (const end = performance.now() + 15_000; !preview?.done && performance.now() < end; await Bun.sleep(10)) // sleep: the preview runs on in the background with nothing to await, so this polls its status, up to 15 s
    preview = (await (await as("/api/repos/ada-makes/starter-game/preview")).json() as { run?: typeof preview }).run;
  expect(preview?.steps.every((s) => s.status === "done")).toBe(true);

  // Her first real deploy (Deploy pressed, the deploy itself left out) comes long after the ten-minute token ran out, so
  // codeSplitter refreshes it, then tells eqosys: the draft gets its site.
  const { run } = await begin(cs.env, "ada-makes", "starter-game", "ada-makes", "button", "hosted");
  for (const s of run.steps) s.status = "done";
  Object.assign(run, { stage: "prod", url: SITE, commit: await tip() });
  await cs.env.DB.prepare("UPDATE account SET accessTokenExpiresAt = ? WHERE providerId = 'eqosys'").bind(new Date(Date.now() - 60_000).toISOString()).run();
  await finish(cs.env, run);
  expect(run.note).toBeUndefined();
  expect(await draft()).toMatchObject({ state: "draft", shipped: { stage: "prod" }, make: "ada-makes/starter-game" });
  // That door is codeSplitter's alone: the page's session is refused.
  expect((await route("/api/tools/eq_listing_ship", { json: { id: "starter-game", origin: SITE, stage: "prod", version: "x" }, cookie: ada })).status).toBe(403);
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
