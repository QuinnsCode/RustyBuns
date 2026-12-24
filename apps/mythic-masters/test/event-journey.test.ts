// The owner calls a legend up and another player sees it (#8242), through the running app: two pages, the dev server and
// the real Worker under workerd (scripts/edge.ts). The owner opens the sheet from the Cmd+K menu; the other player has no
// such menu entry, is warned by the Book with a ring on the map, is told when it is called off, and is there when the next one rises.
import { afterAll, expect, setDefaultTimeout, test } from "bun:test";
import { jwksOf, newKey, sign } from "@rustybuns/util/token";
import { serveEdge, wranglerPath } from "../scripts/edge.ts";
import { APP } from "../src/account.ts";
import { chromePath, freePort, launchChrome, load, openTab, startVite, waitFor, type Tab } from "./chrome-kit.ts";

setDefaultTimeout(180_000); // slow: two pages open the world in headless Chrome, and wrangler dev starts workerd
const stops: (() => unknown)[] = [];
afterAll(async () => { for (const s of stops.reverse()) await s(); });

test.skipIf(!chromePath() || !wranglerPath())("the owner calls a legend up from the menu, and a second page is warned, told it is off, and there when the next one rises", async () => {
  const key = await newKey(), port = await freePort();
  const eqosys = Bun.serve({ port: 0, hostname: "127.0.0.1", fetch: async (r) => new URL(r.url).pathname === "/.well-known/jwks.json" ? Response.json(await jwksOf({ EQOSYS_SIGNING_KEY: key }), { headers: { "access-control-allow-origin": "*" } }) : new Response("no", { status: 404, headers: { "access-control-allow-origin": "*" } }) });
  stops.push(() => eqosys.stop(true));
  const iss = `http://127.0.0.1:${eqosys.port}`;
  const edge = await serveEdge(port, { eqosys: iss, owners: "ada" });
  stops.push(() => edge.stop());
  process.env.MM_PARTY = String(port);
  const vite = await startVite(new URL("..", import.meta.url).pathname);
  stops.push(() => vite.stop());
  const chrome = await launchChrome();
  stops.push(() => chrome.stop());

  /** A tab with its own storage, signed in as `id`, in the open world with nothing over it. */
  const player = async (id: string) => {
    const t = await openTab(chrome.cdp, { w: 1280, h: 720 }, false, true);
    await load(chrome.cdp, t, vite.url, 500);
    const token = await sign({ EQOSYS_SIGNING_KEY: key }, iss, { user: { id, email: `${id}@example.com`, name: id }, app: APP, source: "eqosys", access: [] }, Date.now());
    await t.eval(`localStorage.setItem("mythic-masters.controls.guides", "off"); localStorage.setItem("mm.eqosys", ${JSON.stringify(iss)}); localStorage.setItem("mm.login", ${JSON.stringify(JSON.stringify({ name: id, email: `${id}@example.com`, token }))})`);
    await load(chrome.cdp, t, new URL(`?world=1&a=hodag&event=1${process.env.CI ? "&draw=0&quality=low" : ""}`, vite.url).href, 3000);
    await t.eval(`mythicMasters.world.peace(true)`);
    return t;
  };
  const legend = "mythicMasters.legend.state()", toast = `document.querySelector("#worldHud .toast").textContent`;
  const [ada, bo] = [await player("ada"), await player("bo")];

  // Ada's menu has the sheet, because the edge said so. Bo's has not.
  await waitFor(ada, "Ada known as the owner", `${legend}.offered`, 20_000, legend);
  expect(await bo.eval<boolean>(`${legend}.offered`)).toBe(false);
  const menu = (t: Tab) => t.eval<string>(`(() => { window.dispatchEvent(new KeyboardEvent("keydown", { key: "k", code: "KeyK", metaKey: true, bubbles: true })); const i = document.querySelector(".rb-pal input"); i.value = "Call a legend"; i.dispatchEvent(new Event("input")); return document.querySelector(".rb-pal-list").textContent; })()`);
  expect(await menu(bo)).not.toContain("Call a legend up");
  expect(await menu(ada)).toContain("Call a legend up");
  await ada.eval(`document.querySelector(".rb-pal-list li[data-i]").click()`);
  await waitFor(ada, "the sheet", `!!document.querySelector(".legend-call[open] form")`);

  // She calls the ox up in the Pine Barrens, where Bo is, now. Bo's page asks, and the Book gets nervous.
  const call = `(() => { const f = document.querySelector(".legend-call form"); f.querySelector("[value=blue-ox]").click(); f.querySelector("select").value = "1"; f.querySelector("button.go").click(); })()`;
  await ada.eval(call);
  await waitFor(ada, "it is called", `${legend}.next?.what === "blue-ox"`, 10_000, legend);
  await bo.eval(`mythicMasters.legend.poll()`); // the minute's ask, without the minute
  await waitFor(bo, "Bo warned", `${legend}.said.length > 0 && ${toast}.includes("Pine Barrens")`, 30_000, `[${legend}, ${toast}]`);
  expect(await bo.eval<number>(`mythicMasters.legend.pins().length`)).toBe(1);

  // Called off, then called again: Bo hears both, and is there when it rises (her clock moved on, not waited out).
  await ada.eval(`document.querySelector(".legend-call [data-clear]").click()`);
  await waitFor(ada, "it is cleared", `${legend}.next === null`, 10_000, legend);
  // One of the Book's guide cards is up as the news comes (it stays 11 s, longer on a slow page): the line doesn't wait for it to go.
  const card = `mythicMasters.guides().up === "travel.walk"`;
  await bo.eval(`(mythicMasters.guides(true), 0)`);
  await waitFor(bo, "a guide card", card, 10_000, "mythicMasters.guides()");
  await bo.eval(`mythicMasters.legend.poll()`);
  await waitFor(bo, "Bo told it is off, the card still up", `${card} && ${toast}.includes("False alarm")`, 10_000, `[mythicMasters.guides(), ${toast}]`);
  await ada.eval(call);
  await waitFor(ada, "called again", `!!${legend}.next`, 10_000, legend);
  await bo.eval(`(async () => { await mythicMasters.legend.poll(); const d = Date.now; Date.now = () => d() + 80_000; })()`);
  await waitFor(bo, "it rose for Bo", `${legend}.done && mythicMasters.titans.state().hunt?.id === "blue-ox"`, 10_000, `[${legend}, ${toast}]`);
  expect(bo.noise.filter((n) => !/favicon|api\/|oauth|40[14]/.test(n))).toEqual([]);
});
