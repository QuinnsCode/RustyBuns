// Kept instruments on your account and in a sesh (#8417), on the real Worker, World and Profile in headless Chrome: Ana,
// signed in, keeps the Harp and shares it; it is in Mine on her other computer; Bo finds it in the sesh and plays it;
// Ana takes it out, and Bo's track keeps its sound.
import { afterAll, expect, setDefaultTimeout, test } from "bun:test";
import { durableObject, serve } from "@rustybuns/shell-bun";
import { jwksOf, newKey, sign } from "@rustybuns/util/token";
import { load, type Tab } from "../../../scripts/chrome.ts";
import { APP } from "../src/account.ts";
import Profile from "../src/profile.ts";
import worker from "../src/worker.ts";
import World from "../packages/desktop/world.ts";
import { chrome, hasChrome, openTab, useBrowser, vite, waitFor } from "./browser-kit.ts";

setDefaultTimeout(180_000); // slow: three browsers boot the desk through vite
useBrowser("--autoplay-policy=no-user-gesture-required");

const signer = { EQOSYS_SIGNING_KEY: await newKey() };
/** eqosys: its public keys, and Ana's next token for her refresh token, as each page that asks renews it. */
const CORS = { "access-control-allow-origin": "*", "access-control-allow-headers": "*" };
let token = "";
const eqosys = Bun.serve({ port: 0, hostname: "127.0.0.1", fetch: async (req) => {
  if (req.method === "OPTIONS") return new Response(null, { status: 204, headers: CORS });
  return Response.json(new URL(req.url).pathname === "/oauth/token" ? { access_token: token, refresh_token: "again" } : await jwksOf(signer), { headers: CORS });
} });
afterAll(() => void eqosys.stop(true));
const EQ = `http://127.0.0.1:${eqosys.port}`;
const named = (sel: string, text: string) => `[...document.querySelectorAll(${JSON.stringify(sel)})].find((b) => b.textContent.trim() === ${JSON.stringify(text)})`;

test.skipIf(!hasChrome)("an instrument kept on one computer is on the other, and one shared is the sesh's until it's taken out", async () => {
  token = await sign(signer, EQ, { app: APP, user: { id: "ana", email: "ana@b.test", name: "Ana" }, source: "password", access: [] }) ?? "";
  const signIn = `localStorage.setItem("qollab-studio.eqosys", ${JSON.stringify(EQ)}); localStorage.setItem("qollab-studio.login", ${JSON.stringify(JSON.stringify({ name: "Ana", email: "ana@b.test", token, refresh: "first" }))});`;
  const nothing = { idFromName: (n: string) => n, get: () => ({ fetch: async () => new Response("", { status: 404 }) }) };
  const ASSETS = { fetch: (r: Request) => { const u = new URL(r.url); return fetch(`${vite.url.replace(/\/$/, "")}${u.pathname === "/" ? "/index.html" : u.pathname}${u.search}`, { headers: { accept: r.headers.get("accept") ?? "*/*" } }); } };
  const shell = serve<Parameters<typeof worker.fetch>[1]>({ headers: {} });
  shell.mount(worker, { ASSETS, EQOSYS_URL: EQ, WORLD: durableObject(World, { ROOM_SEATS: "16" }), LOBBY: nothing, PROFILE: durableObject(Profile, {}), LISTEN: nothing });
  const desk = async (room: string, signed: boolean) => {
    const tab = await openTab(chrome.cdp, { w: 1280, h: 900 }, false, true); // a browser of their own
    if (signed) await tab.call("Page.addScriptToEvaluateOnNewDocument", { source: `if (!localStorage.getItem("qollab-studio.eqosys")) { ${signIn} }` });
    await load(chrome.cdp, tab, `${shell.url}/?room=${room}`, 0);
    await waitFor(tab, "the desk", "!!window.fmdaw", 60_000);
    await tab.eval("fmdaw.start()");
    await waitFor(tab, "the sound", `fmdaw.state().audio === "running" && !document.querySelector(".gate")`, 60_000);
    return tab;
  };
  const press = async (tab: Tab, what: string, js: string) => { await waitFor(tab, what, `!!(${js})`, 30_000); await tab.eval(`(${js}).click()`); };
  const pick = (name: string) => named(".add-pick > .ghost", name), label = (s: string) => `document.querySelector('[aria-label="${s}"]')`;
  const shelf = async (tab: Tab, name: string) => {
    if (!(await tab.eval<boolean>(`!!document.querySelector(".add-tools")`))) await press(tab, "Instrument", named(".toolbar .ghost", "Instrument"));
    await press(tab, name, named(".add-tools .seg button", name));
  };
  const said = (tab: Tab, text: string) => waitFor(tab, text, `document.querySelector(".add-tools [role=status]").textContent.includes(${JSON.stringify(text)})`, 30_000, `document.querySelector(".add-tools [role=status]").textContent`);
  /** A synth track selected, to give an instrument to. */
  const synth = async (tab: Tab) => { await press(tab, "a track", `document.querySelector('.track-name[data-track="${await tab.eval<number>(`fmdaw.state().tracks.findIndex((t) => t.name === "Bells")`)}"]')`); return tab.eval<number>("fmdaw.state().selected"); };
  try {
    const ana = await desk("band", true), on = await synth(ana);
    await shelf(ana, "All");
    await press(ana, "the Harp", pick("Harp"));
    await press(ana, "Keep", named(".add-tools .ghost", "Keep this one"));
    await said(ana, "Saved as Harp, on your account");
    await shelf(ana, "Mine");
    await press(ana, "Share", label("Share Harp with this sesh"));
    await waitFor(ana, "shared", `${label("Share Harp with this sesh")}.getAttribute("aria-pressed") === "true"`, 30_000);

    const [other, bo] = await Promise.all([desk("elsewhere", true), desk("band", false)]);
    await synth(other);
    await shelf(other, "Mine");
    await waitFor(other, "the Harp on her other computer", `!!(${pick("Harp")})`, 30_000);
    // kept isn't shared: this other sesh was told nothing
    expect(await other.eval<string>(`${label("Share Harp with this sesh")}.getAttribute("aria-pressed")`)).toBe("false");

    // Bo puts it on another track
    await press(bo, "a track", `document.querySelector('.track-name[data-track="${on === 0 ? 1 : on - 1}"]')`);
    const his = await bo.eval<number>("fmdaw.state().selected");
    await shelf(bo, "In this sesh");
    const shared = `document.querySelector('.add-shelf[aria-label="Shared here"] .add-pick > .ghost')`;
    await press(bo, "the shared Harp", shared);
    await waitFor(bo, "Bo plays it", `fmdaw.state().tracks[${his}].name === "Harp"`, 30_000);

    await press(ana, "Stop sharing", label("Share Harp with this sesh"));
    await waitFor(bo, "gone from the sesh", `!${shared}`, 30_000);
    expect(await bo.eval<string>(`fmdaw.state().tracks[${his}].name`)).toBe("Harp");
    expect((await bo.eval<{ l: number }>(`fmdaw.mix(${his}, 1)`)).l).toBeGreaterThan(0.001);
  } finally { await shell.stop?.(); }
});
