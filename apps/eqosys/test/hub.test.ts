// Two people in two apps become friends, see each other come and go, and one nudges the other into their game,
// through real sockets on the Rusty Buns host and the same Hub class the edge runs.
import { afterAll, expect, setDefaultTimeout, test } from "bun:test";
import { durableObject, serve } from "@rustybuns/shell-bun";
import { Hub, hubAsk, hubMet, type HubOut, type HubState } from "../src/qollab/hub.ts";
import { handle } from "../src/handle.ts";
import { newKey } from "@rustybuns/util/token";
import { asks, boot, codeIn, PARK, PASSWORD, QCRM } from "./kit.ts";
import { closeMany, deleteAccount, signOutEverywhere } from "../src/members.ts";

setDefaultTimeout(30_000);

const { conf, call } = await boot({ EQOSYS_SIGNING_KEY: await newKey() });
const hubs = durableObject(Hub as never, conf);
conf.HUB = hubs as never;
const shell = serve<unknown>({ hostname: "127.0.0.1", port: 0 });
shell.mount({ fetch: async (req: Request) => (await handle(req, conf)) ?? new Response("no", { status: 404 }) } as never, {});
afterAll(() => shell.stop());

/** Sign up through `app` and trade the code in, as the app does: the token is what the hub wants. */
async function signUp(name: string, app: string, origin: string) {
  const a = await asks(app, origin);
  const up = await call("/do/signup", { form: { ...a.form, name, email: `${name.toLowerCase()}@example.com`, password: PASSWORD } });
  const who = await (await call("/api/exchange", { json: { app, code: codeIn(up.to), verifier: a.verifier } })).res.json() as { user: { id: string }; token: string };
  return { id: who.user.id, token: who.token };
}

/** An app's page holding its hub socket: every state it was sent, and the latest. */
function open(token: string, origin: string) {
  const got: HubOut[] = [];
  const ws = new WebSocket(`ws://127.0.0.1:${shell.port}/hub?token=${token}`, { headers: { origin } } as never);
  ws.onmessage = (e) => got.push(JSON.parse(String(e.data)));
  const state = () => got.filter((m): m is { t: "state" } & HubState => m.t === "state").at(-1);
  return { ws, got, state, say: (m: unknown) => ws.send(JSON.stringify(m)) };
}
const until = async (f: () => unknown) => { const end = Date.now() + 10_000; while (!f()) { if (Date.now() > end) throw new Error("timed out"); await Bun.sleep(10); } };
const op = async (token: string, body: unknown) => {
  const r = await call("/api/hub", { json: body, bearer: token, origin: QCRM });
  return { status: r.res.status, body: await r.res.json() as HubState & { error?: string } };
};

test("friends across apps: ask, accept, see who is on and where, nudge into a game", async () => {
  const ada = await signUp("Ada", "park-hide-seek", PARK);
  const bo = await signUp("Bo", "qcrm", QCRM);

  // Ada has the game open. Bo, in qCRM, asks for her by email from his server.
  const a = open(ada.token, PARK);
  await until(() => a.state()?.me?.name === "Ada");
  // His list shows the email he typed, not her name, until she says yes: a request never tells him an account is there.
  expect((await op(bo.token, { op: "befriend", email: "ADA@example.com" })).body.outgoing.map((p) => p.name)).toEqual(["ADA@example.com"]);
  await until(() => a.state()?.incoming.length === 1);
  expect(a.state()!.notes[0]).toMatchObject({ kind: "ask", from: { id: bo.id, name: "Bo" } });

  // She says yes from the game's page, and says what she's doing.
  a.say({ op: "accept", id: bo.id });
  a.say({ op: "status", doing: "hiding in the hedge" });
  await until(() => a.state()?.friends.length === 1);
  const bos = await op(bo.token, { op: "state" });
  expect(bos.body.friends).toMatchObject([{ id: ada.id, name: "Ada", presence: [{ app: "park-hide-seek", doing: "hiding in the hedge" }] }]);
  expect(bos.body.notes[0]).toMatchObject({ kind: "accept", from: { name: "Ada" } });

  // Bo comes online in qCRM; Ada sees it. He nudges her with a link on his app's own site.
  const b = open(bo.token, QCRM);
  await until(() => a.state()?.friends[0]?.presence[0]?.app === "qcrm");
  // The link is kept as it was checked: typed like this it passes as qCRM's, and as it is would open a page on eqosys itself.
  b.say({ op: "notify", id: ada.id, text: "come look at this deal", link: `https:${new URL(QCRM).host}/deals/7` });
  await until(() => a.state()?.notes[0]?.kind === "app");
  expect(a.state()!.notes[0]).toMatchObject({ app: "qcrm", text: "come look at this deal", link: `${QCRM}/deals/7`, from: { name: "Bo" } });

  // A link off his app's site, or a nudge to someone who isn't a friend, goes nowhere.
  b.say({ op: "notify", id: ada.id, text: "free prize", link: "https://evil.example/" });
  expect((await op(bo.token, { op: "notify", id: "someone-else", text: "hi" })).status).toBe(400);
  // Nor does Ada's link into her game's native app: a note links to the app's pages, never its URL scheme.
  expect((await op(ada.token, { op: "notify", id: bo.id, text: "join me", link: "com.quinnscode.parkhideseek:/party/BCDFGH" })).status).toBe(400);
  await until(() => b.got.some((m) => m.t === "error"));
  expect(a.state()!.notes.filter((n) => n.kind === "app")).toHaveLength(1);

  // He closes the tab: she sees him go. Her hub sleeping and waking keeps everything.
  b.ws.close();
  await until(() => a.state()?.friends[0]?.presence.length === 0);
  a.ws.close();
  await until(async () => (await op(bo.token, { op: "state" })).body.friends[0]?.presence.length === 0);
  hubs.evict(hubs.idFromName(ada.id));
  const woke = (await op(ada.token, { op: "state" })).body;
  expect(woke.friends).toMatchObject([{ name: "Bo", presence: [] }]);
  expect(woke.notes.map((n) => n.kind)).toEqual(["app", "ask"]);

  // Unfriending is both ways.
  expect((await op(ada.token, { op: "drop", id: bo.id })).body.friends).toEqual([]);
  expect((await op(bo.token, { op: "state" })).body.friends).toEqual([]);
});

test("the hub wants an eqosys token, and a socket from the token's own app", async () => {
  const eve = await signUp("Eve", "park-hide-seek", PARK);
  expect((await call("/api/hub", { json: { op: "state" } })).res.status).toBe(401);
  expect((await call("/api/hub", { json: { op: "state" }, bearer: eve.token.slice(0, -4) + "AAAA" })).res.status).toBe(401);
  // Asking for an email nobody has answers like any other request: no telling whether an account exists.
  expect((await op(eve.token, { op: "befriend", email: "nobody@example.com" })).status).toBe(200);
  // A page on another site can't open her socket with her token.
  const res = await fetch(`http://127.0.0.1:${shell.port}/hub?token=${eve.token}`, {
    headers: { upgrade: "websocket", connection: "upgrade", "sec-websocket-key": "dGhlIHNhbXBsZSBub25jZQ==", "sec-websocket-version": "13", origin: "https://evil.example" },
  });
  expect(res.status).toBe(403);
});

test("deleting an account from inside an app: gone everywhere, friends hear, the same email can start over", async () => {
  const cy = await signUp("Cy", "park-hide-seek", PARK);
  const di = await signUp("Di", "qcrm", QCRM);
  await op(cy.token, { op: "befriend", email: "di@example.com" });
  await op(di.token, { op: "accept", id: cy.id });
  expect((await op(cy.token, { op: "state" })).body.friends).toHaveLength(1);
  await op(cy.token, { op: "notify", id: di.id, text: "rematch?" });
  expect((await op(di.token, { op: "state" })).body.notes.some((n) => n.from.id === cy.id && n.kind === "app")).toBe(true);

  // Without her token nothing is deleted; with it, her app's own call does it.
  expect((await call("/api/account/delete", { json: {} })).res.status).toBe(401);
  const gone = await call("/api/account/delete", { json: {}, bearer: cy.token, origin: PARK });
  expect(await gone.res.json()).toEqual({ ok: true });

  // Her friend's list loses her, and every note she left there, and the same email can sign up again as a new person.
  const dis = (await op(di.token, { op: "state" })).body;
  expect([dis.friends, dis.notes.filter((n) => n.from.id === cy.id)]).toEqual([[], []]);
  const again = await signUp("Cy", "park-hide-seek", PARK);
  expect(again.id).not.toBe(cy.id);
  expect((await op(again.token, { op: "state" })).body.friends).toEqual([]);
});

test("deleting from the page an app opens: typing the email confirms, then back to the app", async () => {
  const flo = await asks("qcrm", QCRM);
  const up = await call("/do/signup", { form: { ...flo.form, name: "Flo", email: "flo@example.com", password: PASSWORD } });
  const wrong = await call("/do/delete", { form: { app: "qcrm", confirm: "someone@else.com" }, cookie: up.cookie });
  expect(wrong.to).toBe("/delete?e=confirm&app=qcrm");
  const done = await call("/do/delete", { form: { app: "qcrm", confirm: "FLO@example.com" }, cookie: up.cookie });
  expect(done.to).toBe("/deleted?app=qcrm");
  // Her old session means nothing now, and the password no longer signs in.
  expect((await call("/do/delete", { form: { confirm: "flo@example.com" }, cookie: up.cookie })).to).toBe("/login?e=in");
  expect((await call("/do/signin", { form: { ...flo.form, email: "flo@example.com", password: PASSWORD } })).to).toStartWith("/login?e=bad");
});

test("signed out everywhere (Apple's consent-revoked), the hub tabs that person's tokens opened close, and the token opens no more", async () => {
  const gus = await signUp("Gus", "park-hide-seek", PARK);
  // A page offers the token as a subprotocol (SOCKET_PROTOCOL), so no access log keeps it in a URL.
  const tab = new WebSocket(`ws://127.0.0.1:${shell.port}/hub`, { headers: { origin: PARK }, protocols: ["eqosys", gus.token] } as never);
  const states: unknown[] = [];
  let closed = 0;
  tab.onmessage = (e) => states.push(e.data);
  tab.onclose = (e) => { closed = e.code; };
  await until(() => states.length);
  expect(tab.protocol).toBe("eqosys");
  await signOutEverywhere(conf, gus.id);
  await until(() => closed);
  expect(closed).toBe(4003);
  const knock = await fetch(`http://127.0.0.1:${shell.port}/hub`, {
    headers: { upgrade: "websocket", connection: "upgrade", "sec-websocket-key": "dGhlIHNhbXBsZSBub25jZQ==", "sec-websocket-version": "13", "sec-websocket-protocol": `eqosys, ${gus.token}`, origin: PARK },
  });
  expect(knock.status).toBe(401);
});

test("closing many people's sockets at once (a company's domain): one order reaches every one of their hubs", async () => {
  const people = await Promise.all(["Hy", "Io", "Jy"].map((n) => signUp(n, "park-hide-seek", PARK)));
  const tabs = people.map((p) => open(p.token, PARK)), closed: number[] = [];
  tabs.forEach((t, n) => { t.ws.onclose = (e) => { closed[n] = e.code; }; });
  await until(() => tabs.every((t) => t.state()));
  // Only Hy's and Jy's: Io's tab stays.
  await closeMany(conf, [people[0]!.id, people[2]!.id], "*");
  await until(() => closed[0] && closed[2]);
  expect([closed[0], closed[1], closed[2]]).toEqual([4003, undefined, 4003]);
  tabs[1]!.ws.close();
});

test("the home's folded rows live on the person's hub: saved, read back on the next state, cleared when none are folded", async () => {
  const cy = await signUp("Fen", "qcrm", QCRM);
  expect((await op(cy.token, { op: "fold", rows: ["Games", "Business", "Games"] })).status).toBe(200);
  expect((await op(cy.token, { op: "state" })).body.folded).toEqual(["Games", "Business"]);
  expect((await op(cy.token, { op: "fold", rows: ["Nope"] })).status).toBe(400);
  await op(cy.token, { op: "fold", rows: [] });
  expect((await op(cy.token, { op: "state" })).body.folded).toBeUndefined();
});

test("deleting an account ends its sessions and tokens before the sweep, so nothing still open writes behind it", async () => {
  const other = await boot({ EQOSYS_SIGNING_KEY: await newKey() });
  const a = await asks("park-hide-seek", PARK);
  const up = await other.call("/do/signup", { form: { ...a.form, name: "Di", email: "di@example.com", password: PASSWORD } });
  const who = await (await other.call("/api/exchange", { json: { app: "park-hide-seek", code: codeIn(up.to), verifier: a.verifier } })).res.json() as { user: { id: string }; token: string };
  const status = async () => (await other.call("/api/privacy", { bearer: who.token, origin: PARK })).res.status;
  const seen: number[] = [];
  // A hub that tries the person's token each time deletion reaches it.
  other.conf.HUB = { idFromName: (n: string) => n, get: () => ({ fetch: async () => { seen.push(await status()); return new Response("{}"); } }) } as never;
  expect(await deleteAccount(other.conf, who.user.id, "http://eqosys.local")).toBe(true);
  expect(seen.length).toBeGreaterThan(1);
  expect(new Set(seen)).toEqual(new Set([401]));
});

test("a studio's own game gets no friend link and decides no friendship; one of our apps still does", async () => {
  const zed = { id: "zed", name: "Zed", app: "rocket-golf" };
  expect(await hubAsk(conf.HUB!, zed, { op: "state" })).not.toHaveProperty("link");
  for (const op of [{ op: "befriend", email: "ada@example.com" }, { op: "accept", id: "x" }, { op: "drop", id: "x" }, { op: "relink" }, { op: "clear" }] as const)
    expect(await hubAsk(conf.HUB!, zed, op)).toHaveProperty("error", expect.stringContaining("studio's game"));
  expect(await hubAsk(conf.HUB!, { ...zed, app: "qcrm" }, { op: "state" })).toHaveProperty("link");
});

test("a party's friend button in a studio's game asks nobody, as befriend there doesn't (round 23g)", async () => {
  const yan = { id: "yan", name: "Yan", app: "rocket-golf" }, wu = { id: "wu", name: "Wu" };
  expect(await hubMet(conf.HUB!, yan, wu)).toContain("studio's game");
  const theirs = await hubAsk(conf.HUB!, { ...wu, app: "qcrm" }, { op: "state" });
  expect("incoming" in theirs && theirs.incoming.some((a) => a.id === "yan")).toBe(false);
  expect(await hubMet(conf.HUB!, { ...yan, app: "qcrm" }, wu)).toBeNull();
});
