// The friends a studio let into its draft (listings.ts), taken back from the Studio tab: Remove shuts the game to them and frees their
// place, the link they came by doesn't let them in again, and a link the studio made after that does. The whole loop in a browser is
// apps/qollab/test/play-link.test.ts.
import { afterAll, expect, setDefaultTimeout, test } from "bun:test";
import { durableObject, serve } from "@rustybuns/shell-bun";
import { party } from "@rustybuns/util/eqosys";
import { newKey } from "@rustybuns/util/token";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { boot, ORIGIN, PASSWORD } from "./kit.ts";
import { Studios } from "../src/app/Studio.tsx";
import { playView } from "../src/back.ts";
import { handle } from "../src/handle.ts";
import { GUESTS_MAX, setPlay } from "../src/listings.ts";
import { Party } from "../src/qollab/party.ts";
import { studiosOf } from "../src/studios.ts";

setDefaultTimeout(30_000);

const { conf, call } = await boot({ EQOSYS_SIGNING_KEY: await newKey() });
conf.PARTY = durableObject(Party as never, conf) as never;
const shell = serve<unknown>({ hostname: "127.0.0.1", port: 0 });
shell.mount({ fetch: async (req: Request) => (await handle(req, conf)) ?? new Response("no", { status: 404 }) } as never, {});
afterAll(() => shell.stop());
const base = `http://127.0.0.1:${shell.port}`;

const signUp = async (name: string) => {
  const email = `${name.toLowerCase()}@example.com`, { cookie } = await call("/do/signup", { form: { name, email, password: PASSWORD } });
  return { cookie, email, id: (await conf.DB.prepare(`SELECT id FROM "user" WHERE email = ?`).bind(email).first<string>("id"))! };
};
const until = async (f: () => unknown) => { const end = Date.now() + 10_000; while (!f()) { if (Date.now() > end) throw new Error("timed out"); await Bun.sleep(10); } };

test("Remove takes a friend out of a draft: their old link is no way back, their place is free, a new link lets them in", async () => {
  const [ada, mo, bo, cy] = [await signUp("Ada"), await signUp("Mo"), await signUp("Bo"), await signUp("Cy")];
  await call("/do/studio-make", { form: { name: "Ada Works", kind: "solo" }, cookie: ada.cookie });
  const studio = (await studiosOf(conf, ada.id))[0]!.id;
  await call("/do/studio-add", { form: { studio, email: mo.email, role: "maker" }, cookie: ada.cookie });
  await call("/do/studio-join", { form: { studio, answer: "yes" }, cookie: mo.cookie });
  await call("/do/new-game", { form: { studio, starter: "comet-cup", title: "Comet Cup" }, cookie: ada.cookie });
  expect((await setPlay(conf, ada.id, "comet-cup", "ada-makes/comet-cup")).ok).toBe(true);

  // Ada holds a party in it, and hands out its link.
  const tokenFor = async (who: { cookie: string }) => (await (await call("/api/play-token?app=comet-cup", { cookie: who.cookie })).res.json() as { token?: string }).token;
  const token = (await tokenFor(ada))!;
  const { code } = await (await fetch(`${base}/q/party`, { method: "POST", headers: { authorization: `Bearer ${token}`, "cf-connecting-ip": "203.0.113.38" } })).json() as { code: string };
  const host = party({ url: () => base, token: () => token });
  let key = "";
  host.onRules((m) => { key = m.invite ?? ""; });
  host.join(code);
  await until(() => key);
  const link = () => `?party=${code}&invite=${key}`;
  const opens = async (who: { cookie: string }, search = "") => !!await playView(new Request(`${ORIGIN}/play/comet-cup${search}`, { headers: { cookie: who.cookie } }), conf, "comet-cup");
  const page = async (who: { id: string }) => renderToStaticMarkup(createElement(Studios, { studios: await studiosOf(conf, who.id), unlocks: new Map() }));
  const remove = async (who: { cookie: string }) => (await call("/do/listing-uninvite", { form: { id: "comet-cup", guest: bo.id }, cookie: who.cookie })).to;

  // Bo is in, and the last of the game's places: Cy's link has no room.
  expect(await opens(bo, link())).toBe(true);
  await conf.DB.batch(Array.from({ length: GUESTS_MAX - 1 }, (_, i) => conf.DB.prepare("INSERT INTO listing_guests (app, user_id, at) VALUES ('comet-cup', ?, 1)").bind(`filler-${i}`)));
  expect(await opens(cy, link())).toBe(false);

  // Ada, who runs the studio, sees him with a Remove button and no email. Mo, a maker there, sees no list and can't remove him.
  expect(await page(ada)).toContain('aria-label="Remove Bo from Comet Cup"');
  expect(await page(ada)).not.toContain(bo.email);
  expect(await page(mo)).not.toContain("Friends let in");
  expect(await remove(mo)).toBe("/?tab=studio&e=gameowner");
  expect(await opens(bo)).toBe(true);

  // Removed: the page, its token and the link he came by are all shut to him, and Cy has his place.
  expect(await remove(ada)).toBe("/?tab=studio");
  expect(await page(ada)).not.toContain("Remove Bo");
  expect([await opens(bo), await opens(bo, link()), await tokenFor(bo)]).toEqual([false, false, undefined]);
  expect(await opens(cy, link())).toBe(true);

  // Ada makes a new link in the same party: with a place free again, it lets him back in.
  await conf.DB.prepare("DELETE FROM listing_guests WHERE user_id = 'filler-0'").run();
  const old = key;
  host.relink();
  await until(() => key !== old);
  expect(await opens(bo, link())).toBe(true);
  host.leave();
});
