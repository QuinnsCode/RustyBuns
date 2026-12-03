// Booking links (src/booking.ts): the journey a lead takes through the page, and the corners people hit.
import { afterAll, expect, test } from "bun:test";
import { join } from "node:path";
import { openSlots } from "../src/booking.ts";
import { BookingConfig } from "../src/booking-shapes.ts";
import { local, person, post } from "./app-kit.ts";

type App = Awaited<ReturnType<typeof local>>;
/** Every day, around the clock: open slots whenever the test runs. */
const ALWAYS = { title: "Intro call", tz: "America/New_York", days: [0, 1, 2, 3, 4, 5, 6], start: "00:00", end: "23:00", minutes: 60 };

async function link() {
  const app = await local();
  const { cookie, org } = await person(app, "rep@qcrm.test");
  const made = await post(app, cookie, `/api/orgs/${org}/plugins/booking`, ALWAYS, "PUT");
  expect(made.status).toBe(200);
  const url: string = (await made.json()).inbound_url;
  expect(url).toMatch(/\/book\/in_[A-Za-z0-9_-]{32}$/);
  const token = url.split("/").pop()!;
  const slots: number[] = (await (await app("", `/api/book/${token}`)).json()).slots;
  return { app, cookie, org, token, slots };
}
const book = (app: App, token: string, body: unknown) => post(app, "", `/api/book/${token}`, body);
const meetings = async (app: App, cookie: string, org: string) =>
  (await (await app(cookie, `/api/orgs/${org}/activities?type=meeting`)).json()).items as { contact_id: string; at: number; body: string }[];

const browser = typeof Bun.WebView === "function";
let stop = () => {};
afterAll(() => stop());

test.skipIf(!browser)("a lead opens the link, picks a slot on their own clock, and the meeting lands on their contact", async () => {
  const { app, cookie, org, token, slots } = await link();
  const built = await Bun.build({ entrypoints: [join(import.meta.dir, "booking-entry.tsx")], target: "browser", define: { "process.env.NODE_ENV": '"production"' } });
  expect(built.success).toBe(true);
  const js = await built.outputs[0]!.text();
  const server = Bun.serve({
    port: 0,
    fetch: (req) => {
      const { pathname, search } = new URL(req.url);
      if (pathname.startsWith("/book/")) return new Response(`<!doctype html><link rel="stylesheet" href="/styles.css"><div id="root"></div><script type="module" src="/page.js"></script>`, { headers: { "content-type": "text/html" } });
      if (pathname === "/page.js") return new Response(js, { headers: { "content-type": "text/javascript" } });
      if (pathname === "/styles.css") return new Response(Bun.file(join(import.meta.dir, "../src/app/styles.css")));
      return app("", pathname + search, { method: req.method, body: req.body, headers: { "content-type": req.headers.get("content-type") ?? "application/json" } });
    },
  });
  const view = new Bun.WebView({ width: 1100, height: 800 });
  stop = () => { try { view.close(); } catch { /* already gone */ } server.stop(true); };
  await view.navigate(`http://localhost:${server.port}/book/${token}?tz=Asia/Tokyo&look=b`);
  const ev = (src: string) => view.evaluate(src);
  const until = async (src: string, what: string) => {
    for (let i = 0; i < 150; i++) { if (await ev(src)) return; await Bun.sleep(100); }
    throw new Error(`never saw ${what}: ${await ev("document.body.innerText.slice(0, 400)")}`);
  };
  await until(`!!document.querySelector("[data-slot]")`, "an open slot");
  // The page shows the visitor's clock, not the rep's: the first slot reads as Tokyo time.
  const first = slots[0]!;
  const tokyo = new Intl.DateTimeFormat(String(await ev("navigator.language")), { timeZone: "Asia/Tokyo", hour: "numeric", minute: "2-digit" }).format(first);
  expect(await ev(`document.querySelector("[data-slot]").dataset.slot`)).toBe(String(first));
  expect(await ev(`document.querySelector("[data-slot]").textContent`)).toBe(tokyo);
  expect(await ev(`document.body.innerText.includes("Asia/Tokyo")`)).toBe(true);
  await ev(`document.querySelector("[data-slot]").click()`);
  await until(`!!document.querySelector("#book-form")`, "the booking form");
  await ev(`(() => { const f = document.querySelector("#book-form");
    f.elements.name.value = "Lena Ito"; f.elements.email.value = "Lena@Example.com"; f.elements.message.value = "About the spring order"; f.requestSubmit(); })()`);
  await until(`!!document.querySelector("[data-booked]")`, "the booking confirmed");

  // On the rep's side: a contact for Lena and a meeting at the slot's moment, saying her clock.
  const [m] = await meetings(app, cookie, org);
  expect(m!.at).toBe(first);
  expect(m!.body).toContain("Asia/Tokyo");
  expect(m!.body).toContain("About the spring order");
  const contact = await (await app(cookie, `/api/orgs/${org}/contacts/${m!.contact_id}`)).json();
  expect(contact).toMatchObject({ first_name: "Lena", last_name: "Ito", email: "lena@example.com" });
  // The slot is gone for the next visitor.
  expect((await (await app("", `/api/book/${token}`)).json()).slots).not.toContain(first);
}, 60_000);

test("a slot books once; a wrong shape, a made-up time and a fourth booking in an hour are refused", async () => {
  const { app, cookie, org, token, slots } = await link();
  const who = { name: "Sam Lee", email: "sam@example.com" };
  const [a, b] = await Promise.all([book(app, token, { ...who, start: slots[0] }), book(app, token, { name: "Kim", email: "kim@example.com", start: slots[0] })]);
  expect([a.status, b.status].sort()).toEqual([201, 409]);
  expect((await meetings(app, cookie, org)).length).toBe(1);
  // The wrong shape, and a time that isn't one of the slots.
  expect((await book(app, token, { name: "Sam", email: "not an email", start: slots[1] })).status).toBe(400);
  expect((await book(app, token, { name: "Sam", start: "tomorrow" })).status).toBe(400);
  expect((await book(app, token, { ...who, start: slots[1]! + 60_000 })).status).toBe(400);
  expect((await post(app, cookie, `/api/orgs/${org}/plugins/booking`, { minutes: 7, tz: "Mars/Olympus" }, "PUT")).status).toBe(400);
  // Three an hour from one address however it is typed, then a wait.
  const sam = a.status === 201 ? 1 : 0;
  for (let i = sam; i < 3; i++) expect((await book(app, token, { ...who, email: i ? "SAM@example.com" : who.email, start: slots[1 + i] })).status).toBe(201);
  expect((await book(app, token, { ...who, start: slots[5] })).status).toBe(429);
  // A paused link books nothing.
  await post(app, cookie, `/api/orgs/${org}/plugins/booking`, { disabled: true }, "PUT");
  expect((await app("", `/api/book/${token}`)).status).toBe(404);
});

test("slots sit on the rep's clock through a clock change, stored as UTC", () => {
  // New York springs forward at 02:00 on 8 March 2026: 02:30 doesn't happen that day, and after it the clock is UTC-4.
  const c = BookingConfig({ tz: "America/New_York", days: [0], start: "01:00", end: "10:00", minutes: 90, ahead: 1 });
  const slots = openSlots(c, Date.UTC(2026, 2, 8, 5, 0)); // midnight in New York
  expect(slots.map((t) => new Date(t).toISOString().slice(11, 16))).toEqual(["06:00", "08:00", "09:30", "11:00", "12:30"]);
});
