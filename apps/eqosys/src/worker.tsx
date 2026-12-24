import { env } from "cloudflare:workers";
import { except, render, route } from "rwsdk/router";
import { defineApp } from "rwsdk/worker";
import { AppPage, Deleted, DeletePage, ErrorPage, Home, Privacy, SpacesPage, tabOf } from "./app/pages.tsx";
import { DoorPage, EventPage } from "./app/events.tsx";
import { HostPage, MyEvents } from "./app/event-host.tsx";
import { hostView, mineView } from "./event-host.ts";
import { doorView, eventView } from "./event-pages.ts";
import { Login } from "./app/Login.tsx";
import { appView, backCookie, backOf, cameFor, playView } from "./back.ts";
import { phaseAt } from "./app/Sky.tsx";
import { THEME_SCRIPT } from "./app/Theme.tsx";
import { appsOf } from "./listings.ts";
import { NoPlay, PlayPage } from "./app/play.tsx";
import { codeSplitterAt } from "./apps.ts";
import { Document } from "./app/Document.tsx";
import { hostAsks, myHostAsks } from "./host-asks.ts";
import { authOn, isAdmin, meOf, onApple, providers, waysOf } from "./auth.ts";
import { askOf, atHome, handle, invitedBy, knownCookie, knownHere, opensOn } from "./handle.ts";
import { edge } from "./codemode.ts";
import { bridgeCall } from "./tools.ts";
import { hubAsk } from "./qollab/hub.ts";
import { sideOf } from "./qollab/side.ts";
import { link, members } from "./members.ts";
import { countsOf, unlocksOf } from "./achievements.ts";
import { newKey, newPqKey } from "@rustybuns/util/token";
import type { Env as AppEnv } from "./env.ts";
import { house, inStudio, invitesOf, studiosOf } from "./studios.ts";
import { markStaff, tally, visitorsOf } from "./visitors.ts";
import { loadOf } from "./scale.ts";
import { regionAt } from "@rustybuns/util/privacy";
import { pageCsp, spacesConnect } from "./csp.ts";
import { lapseSeats } from "./sso.ts";
import { slotsOf } from "./qollab/saves.ts";
import { spaceOf } from "./qollab/space.ts";

// vite dev gives the Worker the production BETTER_AUTH_URL and no secret: on the dev server the request's own
// origin is the trusted one, a throwaway secret signs sessions, a throwaway key signs tokens, loopback return
// URLs are allowed, and admin@eqosys.local is the super admin.
let devKey: string | undefined, devPqKey: string | undefined;
const e = (req?: Request): AppEnv => {
  // oxlint-disable-next-line anti-slop/no-chained-type-assertions -- Cloudflare's runtime types and ours describe the same object differently
  const base = env as unknown as AppEnv;
  if (!import.meta.env.VITE_IS_DEV_SERVER || !req) return base;
  return {
    ...base, BETTER_AUTH_URL: new URL(req.url).origin, BETTER_AUTH_SECRET: base.BETTER_AUTH_SECRET ?? "dev-only-secret-never-in-production-0000",
    SUPER_ADMIN_EMAIL: base.SUPER_ADMIN_EMAIL ?? "admin@eqosys.local", EQOSYS_SIGNING_KEY: base.EQOSYS_SIGNING_KEY ?? devKey, EQOSYS_PQ_SIGNING_KEY: base.EQOSYS_PQ_SIGNING_KEY ?? devPqKey, LOOPBACK_RETURNS: base.LOOPBACK_RETURNS ?? "1",
    CODESPLITTER_URL: base.CODESPLITTER_URL ?? import.meta.env.VITE_CODESPLITTER_URL,
  };
};

/** Every migration, by file name: a new one is picked up without a line here (five were missed once, and sign-up broke). */
const MIGRATIONS = import.meta.glob<string>("../migrations/*.sql", { query: "?raw", import: "default", eager: true });
// vite dev's local D1 starts empty; the first request applies the migrations itself. Deploys run them through Alchemy.
// One statement at a time, so a column added on an earlier run ("duplicate column") doesn't stop the rest.
let migrated: Promise<unknown> | undefined;
const devMigrate = (db: AppEnv["DB"]) => (migrated ??= (async () => {
  for (const q of Object.entries(MIGRATIONS).sort(([a], [b]) => a.localeCompare(b)).map(([, sql]) => sql).join("\n").split("\n").filter((l) => !l.trimStart().startsWith("--")).join("\n").split(/;\s*\n/)
    .map((q) => q.trim().replace(/;$/, "")).filter(Boolean)
    .map((q) => q.replace(/^create (table|index|unique index) /i, "create $1 if not exists ")))
    await db.prepare(q).run().catch((err: unknown) => { if (!/duplicate column/i.test(String(err))) throw err; });
})());

// The sky switch's inline script is allowed by its hash, and the commands' module script (app/commands.client.ts,
// with the palette and the WebMCP tools) by the nonce rwsdk puts on it, so the CSP still lets nothing else run.
let scriptSrc: Promise<string> | undefined;
const hashOf = (text: string) => crypto.subtle.digest("SHA-256", new TextEncoder().encode(text)).then((d) => `'sha256-${btoa(String.fromCharCode(...new Uint8Array(d)))}'`);
const themeHash = () => (scriptSrc ??= hashOf(THEME_SCRIPT));

const see = (to: string) => new Response(null, { status: 302, headers: { location: to } });

const app = defineApp([
  async ({ request, response, rw }) => {
    response.headers.set("X-Content-Type-Options", "nosniff");
    // same-origin, not no-referrer: no-referrer makes a browser send Origin: null on our own form posts, which crossSite refuses.
    response.headers.set("Referrer-Policy", "same-origin");
    response.headers.set("X-Frame-Options", "DENY");
    response.headers.set("Cache-Control", "no-store");
    const at = new URL(request.url).pathname;
    // No form-action: Continue's 303 goes on to the app's own origin, and the social buttons to the provider.
    // Nothing leaves the page but /spaces' voice (csp.ts); the fonts are eqosys's own (public/fonts).
    response.headers.set("Content-Security-Policy", pageCsp(`${await themeHash()} 'nonce-${rw.nonce}'`, at === "/spaces" ? spacesConnect(e(request)) : undefined, at.startsWith("/play/") ? new URL(codeSplitterAt(e(request))).origin : undefined));
  },
  async ({ request }) => {
    if (import.meta.env.VITE_IS_DEV_SERVER) { await devMigrate(e().DB); devKey ??= await newKey(); devPqKey ??= await newPqKey(); }
    return (await handle(request, e(request))) ?? undefined;
  },
  except((error, { response }) => {
    console.error("eqosys:", String((error as Error)?.message ?? error));
    response.status = 500;
    return <ErrorPage status={500} />;
  }),
  render(Document, [
    route("/", async ({ request, response }) => {
      const conf = e(request);
      if (!authOn(conf)) { response.status = 503; return <ErrorPage status={503} />; }
      const me = await meOf(request, conf);
      if (!me) return see("/login");
      const tab = tabOf(new URL(request.url).searchParams.get("tab"));
      // Everything the page shows, read at once. Your spaces and party sit beside the library alone.
      const [, [mine], hub, unlocks, everyone, , side, maker] = await Promise.all([
        link(conf, me.id, null, regionAt(request)), members(conf, me.id), conf.HUB ? hubAsk(conf.HUB, atHome(me), { op: "state" }) : null,
        unlocksOf(conf, me.id), isAdmin(me, conf) ? members(conf) : null, isAdmin(me, conf) ? house(conf, me.id) : null,
        tab === "library" ? sideOf(conf, me.id).catch(() => null) : null, tab === "library" ? inStudio(conf, me.id) : false,
      ]);
      const invite = tab === "friends" ? await invitedBy(request, conf) : null;
      const ways = tab === "account" ? await waysOf(request, conf) : null;
      const shown = hub && !("error" in hub) ? hub : null;
      // The super admin's own visits stay out of the counts; the Visitors tab is theirs alone.
      const [counts, visitors, studios, apps, invites, asks, myAsks] = await Promise.all([countsOf(conf, shown?.friends.map((f) => f.id) ?? []),
        everyone ? markStaff(conf, request).then(() => tab === "visitors" ? visitorsOf(conf, Number(new URL(request.url).searchParams.get("days")) || 7) : null) : null,
        tab === "studio" ? studiosOf(conf, me.id) : null, appsOf(conf), tab === "studio" ? invitesOf(conf, me.id) : null,
        tab === "studio" ? hostAsks(conf, me) : null, tab === "studio" ? myHostAsks(conf, me.id) : []]);
      const query = new URL(request.url).searchParams;
      return <Home codesplitter={codeSplitterAt(conf)} ways={ways} social={providers(conf)} invite={invite} origin={new URL(request.url).origin} apps={apps} visitors={visitors} counts={counts} t0={phaseAt(new URL(request.url).searchParams.get("at"))} me={me} mine={mine} hub={shown} side={side} everyone={everyone} unlocks={unlocks}
        error={query.get("e") ?? undefined} tab={tab} studios={studios} invites={invites} maker={maker}
        hosting={{ all: asks, mine: myAsks, said: query.get("asked") ?? "" }} making={query.get("new") === "1"}
        scale={everyone && tab === "scale" ? loadOf(new URL(request.url).searchParams) : null} />;
    }),
    route("/spaces", async ({ request, response }) => {
      const conf = e(request);
      if (!authOn(conf)) { response.status = 503; return <ErrorPage status={503} />; }
      if (!await meOf(request, conf)) return see("/login");
      return <SpacesPage t0={phaseAt(new URL(request.url).searchParams.get("at"))} />;
    }),
    route("/app/:id", async ({ request, params, response }) => {
      const conf = e(request);
      if (!authOn(conf)) { response.status = 503; return <ErrorPage status={503} />; }
      // Signed out, ours and a listed studio game read like a shop page (Play asks for an account first, back.ts).
      const v = await appView(request, conf, params.id), t0 = phaseAt(new URL(request.url).searchParams.get("at"));
      if (v === "login") return see("/login");
      if (!v) { response.status = 404; return <ErrorPage status={404} />; }
      const { app, me } = v;
      if (!me) return <AppPage app={app} mine={undefined} unlocks={new Map()} out t0={t0} />;
      // Back from signing in: the way back is spent. Just made an account: the character maker is offered here once.
      if (backOf(request)) response.headers.append("set-cookie", backCookie(request, null)!);
      const [[mine], unlocks, saves] = await Promise.all([members(conf, me.id), unlocksOf(conf, me.id), slotsOf(conf, me.id, app.id)]);
      return <AppPage app={app} mine={mine?.apps.find((a) => a.app === app.id)} unlocks={unlocks} saves={saves} fresh={new URL(request.url).searchParams.get("new") === "1"} t0={t0} />;
    }),
    // A studio's game before it is deployed, run from its codeSplitter repo in a sandboxed frame (app/play.tsx): its studio, and the
    // friends whose link to one of the studio's parties lets them in.
    route("/play/:id", async ({ request, params, response }) => {
      const conf = e(request), url = new URL(request.url);
      if (!authOn(conf)) { response.status = 503; return <ErrorPage status={503} />; }
      const v = await playView(request, conf, params.id);
      if (v === "login") return new Response(null, { status: 302, headers: { location: "/login", "set-cookie": backCookie(request, url.pathname + url.search) ?? backCookie(request, null)! } });
      if (!v) { response.status = 404; return <NoPlay t0={phaseAt(null)} />; }
      if (backOf(request)) response.headers.append("set-cookie", backCookie(request, null)!);
      return <PlayPage {...v} from={codeSplitterAt(conf)} search={url.searchParams} />;
    }),
    route("/login", async ({ request, response }) => {
      const conf = e(request);
      if (!authOn(conf)) { response.status = 503; return <ErrorPage status={503} />; }
      const q = new URL(request.url).searchParams;
      const ask = await askOf((k) => q.get(k), conf);
      const me = await meOf(request, conf);
      // Back from "Continue with…" on eqosys itself: this browser has an account here now (handle.ts KNOWN_COOKIE).
      if (me && !ask) { const home = see("/"); if (!knownHere(request)) home.headers.append("set-cookie", knownCookie(request)); return home; }
      const apple = onApple(request.headers.get("user-agent"));
      // Someone who opened a friend link (handle.ts /add) is told whose; they and anyone new here see the new-account form first.
      const invited = ask ? null : await invitedBy(request, conf), friend = invited?.name;
      // Play on a game's page (or a friend's link that names one): the page names that game and shows its card (#7118).
      const game = ask ? null : await cameFor(request, conf, invited?.app);
      const error = ask === "bad" ? "app" : q.get("e") ?? undefined;
      return <Login game={game ?? undefined} friend={friend ?? undefined} opens={opensOn({ known: knownHere(request), friend: !!friend, error })} ask={ask === "bad" ? null : ask} me={me} social={providers(conf, apple)} appleTop={apple} error={error} t0={phaseAt(q.get("at"))} />;
    }),
    route("/delete", async ({ request, response }) => {
      const conf = e(request);
      if (!authOn(conf)) { response.status = 503; return <ErrorPage status={503} />; }
      const me = await meOf(request, conf), q = new URL(request.url).searchParams;
      if (!me) return see("/login?e=in");
      return <DeletePage me={me} app={q.get("app") ?? undefined} error={q.get("e") ?? undefined} step={q.get("step") ?? undefined} />;
    }),
    // An event's public page and door (event-pages.ts): the page reads signed out. Seeing it signed in ends the way back to it.
    route("/e/:id", async ({ request, params, response }) => {
      const v = await eventView(request, e(request), params.id);
      if (!v) { response.status = 404; return <ErrorPage status={404} />; }
      if (v.me) response.headers.append("set-cookie", "eqosys.event=; Path=/; Max-Age=0; HttpOnly; SameSite=Lax");
      return <EventPage v={v} />;
    }),
    route("/e/:id/door", async ({ request, params, response }) => {
      const v = await doorView(request, e(request), params.id);
      if (!v) { response.status = 404; return <ErrorPage status={404} />; }
      return <DoorPage v={v} />;
    }),
    // A host's side (event-host.ts): your events, and one event's form and guests.
    route("/events", async ({ request, response }) => {
      const conf = e(request);
      if (!authOn(conf)) { response.status = 503; return <ErrorPage status={503} />; }
      const v = await mineView(request, conf);
      return v ? <MyEvents v={v} /> : see("/login");
    }),
    route("/e/:id/host", async ({ request, params, response }) => {
      const v = await hostView(request, e(request), params.id);
      if (!v) { response.status = 404; return <ErrorPage status={404} />; }
      return <HostPage v={v} />;
    }),
    route("/privacy", () => <Privacy />),
    route("/deleted", ({ request }) => <Deleted app={new URL(request.url).searchParams.get("app") ?? undefined} />),
    route("/*", ({ response }) => { response.status = 404; return <ErrorPage status={404} />; }),
  // No RSC payload: nothing on these pages hydrates (the scripts are plain modules), and it was half of every page's HTML.
  ], { rscPayload: false }),
]);

// Hub, Party and Space live in Qollab's Worker (apps/qollab, #3816); this one binds them there. The Vault stays: privacy is eqosys's.
export { Vault } from "./vault.ts";
// The EQ binding of an eq_execute program (codemode.ts): a stub of this class, made for the caller, runs each tool call as them.
// oxlint-disable-next-line anti-slop/no-chained-type-assertions -- cloudflare:workers has no types in this app; only the class it uses is named
const cf = await import("cloudflare:workers").then((m) => m as unknown as { WorkerEntrypoint: new (ctx: unknown, env: unknown) => { env: unknown; ctx: { props: unknown } }; exports: Record<string, ((o: { props: unknown }) => object) | undefined> });
export class EQBridge extends cf.WorkerEntrypoint {
  call(name: string, json: string) { return bridgeCall(this.env as AppEnv, this.ctx.props, name, json); }
}
edge.stub = (props) => cf.exports.EQBridge?.({ props });
// Every answered request is counted for the Visitors tab (visitors.ts), written a second later off the answer's path.
type Ctx = { waitUntil(p: Promise<unknown>): void };
export default {
  async fetch(req: Request, env: unknown, ctx: Ctx) {
    const res = await (app.fetch as (r: Request, e: unknown, c: Ctx) => Promise<Response>)(req, env, ctx);
    ctx.waitUntil(Promise.resolve(tally(e(req), req, res.status, (p) => ctx.waitUntil(p))).catch(() => undefined));
    return res;
  },
  // The daily Cron Trigger (rustybuns.config.ts): company sign-in seats not renewed lapse, and each one's sockets in the
  // studio's space close (space.ts /gone), so someone the company turned off is out of every channel.
  async scheduled(_c: unknown, _env: unknown, ctx: Ctx) {
    const conf = e();
    ctx.waitUntil(lapseSeats(conf, async (studio, user) => {
      const sid = conf.SPACE && await conf.DB.prepare("SELECT id FROM spaces WHERE studio_id = ?").bind(studio).first<string>("id");
      if (sid) await spaceOf(conf.SPACE!, sid).fetch(new Request(`https://space/gone?${new URLSearchParams({ id: user, sid })}`));
    }));
  },
};
