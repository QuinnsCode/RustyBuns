// "Want us to host your game?" (#6701) and the loop's next steps on eqosys (#6702, #6703), the way a maker meets them: Home asks if
// they want to make an app, New game opens on the Studio tab and goes to codeSplitter signed in with eqosys, their own game offers
// both ways to ship, and what they ask reaches the super admin's list and nobody else's.
import { expect, setDefaultTimeout, test } from "bun:test";
import { renderToStaticMarkup } from "react-dom/server";
import { Home } from "../src/app/pages.tsx";
import { mountClosers } from "../src/app/folds.client.ts";
import { meOf } from "../src/auth.ts";
import { deleteAccount } from "../src/members.ts";
import { hostAsks, myHostAsks } from "../src/host-asks.ts";
import { setPlay, ship } from "../src/listings.ts";
import { studiosOf } from "../src/studios.ts";
import { ADMIN, boot, ORIGIN, PASSWORD } from "./kit.ts";

setDefaultTimeout(30_000);

test("a maker asks us to host their game, changes it, and only the super admin sees it", async () => {
  const { conf, call } = await boot();
  const signUp = async (name: string, email: string) => {
    const { cookie } = await call("/do/signup", { form: { name, email, password: PASSWORD } });
    return { cookie, me: (await meOf(new Request(ORIGIN, { headers: { cookie } }), conf))! };
  };
  const boss = await signUp("Boss", ADMIN), ada = await signUp("Ada", "ada@example.com"), bo = await signUp("Bo", "bo@example.com");

  // The Studio tab as worker.tsx draws it for each of them.
  const page = async (who: typeof ada, o: { tab?: "library" | "studio"; making?: boolean; said?: string } = {}) =>
    renderToStaticMarkup(<Home counts={new Map()} t0={0} me={who.me} mine={undefined} hub={null} everyone={null} unlocks={new Map()} tab={o.tab ?? "studio"} making={o.making}
      studios={await studiosOf(conf, who.me.id)} hosting={{ all: await hostAsks(conf, who.me), mine: await myHostAsks(conf, who.me.id), said: o.said ?? "" }} />);

  // Home asks; with no studio yet, the New game form is there all the same, and it goes to codeSplitter asking for the eqosys sign-in.
  expect(await page(ada, { tab: "library" })).toMatch(/href="\/\?tab=studio&amp;new=1"><b>Want to make an app in the eqoverse\?/);
  const making = await page(ada, { making: true });
  expect(making).toContain('aria-label="A new game from the starter"');
  expect(making).toMatch(/<form aria-label="A new game from the starter" title="[^"]*" action="\/do\/new-game" method="post">/);
  // With no studio yet, New game makes a solo one, keeps the game there as a draft, and goes on to codeSplitter with the eqosys sign-in.
  const cy = await signUp("Cy", "cy@example.com");
  const { to } = await call("/do/new-game", { form: { starter: "comet-cup", title: "Comet Cup" }, cookie: cy.cookie });
  expect(to).toMatch(/\?starter=comet-cup&title=Comet\+Cup&signin=eqosys$/);
  expect((await studiosOf(conf, cy.me.id)).map((s) => s.kind)).toEqual(["solo"]);
  // The form asks only for a name: the id is made from it. Too short a name, or one another studio's game has, says so on the form.
  expect(making).not.toContain('name="starter"');
  const solo = (await studiosOf(conf, cy.me.id))[0]!.id, named = (title: string) => call("/do/new-game", { form: { studio: solo, title }, cookie: cy.cookie });
  expect((await named("Moon Golf!")).to).toMatch(/\?starter=moon-golf&title=Moon\+Golf%21&signin=eqosys$/);
  expect((await named("?!")).to).toBe("/?tab=studio&new=1&e=newgame");
  const di = await signUp("Di", "di@example.com");
  expect((await call("/do/new-game", { form: { title: "Comet Cup" }, cookie: di.cookie })).to).toBe("/?tab=studio&new=1&e=newtaken");
  // An eqosys with CODESPLITTER_URL set (one on this machine) sends New game there, not to the live codeSplitter.
  conf.CODESPLITTER_URL = "http://localhost:4810";
  expect((await named("Moon Golf")).to).toBe("http://localhost:4810/?starter=moon-golf&title=Moon+Golf&signin=eqosys");
  delete conf.CODESPLITTER_URL;

  // Her own studio and game: New game opens in the studio, and the game offers both ways to ship, with the Qollab line.
  await call("/do/studio-make", { form: { name: "Ada Works", kind: "solo" }, cookie: ada.cookie });
  const [works] = await studiosOf(conf, ada.me.id);
  await call("/do/listing-save", { form: { studio: works!.id, id: "rocket-golf", name: "Rocket Golf", genre: "Games", origins: "https://rocket-golf.example" }, cookie: ada.cookie });
  expect(await page(ada, { making: true })).toMatch(/<details class="add" open="">/);
  const shelf = await page(ada);
  for (const words of ["Deploy to my own Cloudflare", "Host it for me", "Want us to host your game? Talk with us.", "Add friends and parties in one call: Qollab"]) expect(shelf).toContain(words);
  // Her deploy link: the guide while eqosys doesn't know the game's repo, then that repo, from its play link or its first deploy; never ours.
  const deployLink = async () => (await page(ada)).match(/href="([^"]*)">Deploy to my own Cloudflare/)?.[1];
  expect(await deployLink()).toEndWith("/GETTING_STARTED.md#3-cloudflare");
  expect((await setPlay(conf, ada.me.id, "rocket-golf", "ada-makes/rocket-golf")).ok).toBe(true);
  expect(await deployLink()).toEndWith("/map.html?repo=ada-makes%2Frocket-golf&amp;signin=eqosys");
  expect((await ship(conf, bo.me.id, "rocket-golf", "https://rocket-golf.example", "bo/theirs")).ok).toBe(false);
  expect((await ship(conf, ada.me.id, "rocket-golf", "https://rocket-golf.example", "ada-makes/golf-two")).ok).toBe(true);
  expect(await deployLink()).toEndWith("/map.html?repo=ada-makes%2Fgolf-two&amp;signin=eqosys");
  expect(await page(ada)).toMatch(/href="[^"]*\/\?signin=eqosys#\/r\/ada-makes\/golf-two"[^>]*>Make</);
  expect(shelf).toMatch(/starter=rocket-golf&amp;title=Rocket\+Golf&amp;signin=eqosys/);

  const ask = (who: { cookie: string }, form: Record<string, string>) => call("/do/studio-host", { form: { game: "rocket-golf", players: "under-100", places: "web", ...form }, cookie: who.cookie });
  const first = await ask(ada, { note: "for a jam" });
  expect(first.to).toBe("/?tab=studio&asked=rocket-golf");
  expect(await page(ada, { said: "rocket-golf" })).toContain("Thanks, we&#x27;ll be in touch.");
  // Sent again, it is the same ask, changed. A note's line ends count once, as the box counted them.
  await ask(ada, { players: "over-1000", places: "phone", note: "a\r\n".repeat(200).slice(0, 600) });
  const rows = (await hostAsks(conf, boss.me))!;
  expect(rows).toMatchObject([{ title: "Rocket Golf", studio: "Ada Works", email: "ada@example.com", players: "over-1000", places: ["phone"] }]);
  expect(rows).toHaveLength(1);
  const list = await page(boss);
  expect(list).toContain("Hosting asks");
  expect(list).toContain("mailto:ada@example.com");

  // Nobody else reads it, and nobody asks for a game outside their studios.
  expect(await hostAsks(conf, bo.me)).toBeNull();
  expect(await page(bo)).not.toContain("Hosting asks");
  expect((await ask(bo, {})).res.status).toBe(403);

  // A body of the wrong shape is refused, and keeps what was there.
  const wrong: Record<string, string>[] = [{ players: "millions" }, { places: "fridge" }, { note: "x".repeat(501) }, { game: "" }];
  for (const bad of wrong) expect({ bad, status: (await ask(ada, bad)).res.status }).toEqual({ bad, status: 400 });
  expect(await hostAsks(conf, boss.me)).toMatchObject([{ players: "over-1000" }]);

  // Her account goes, and the ask with it.
  await deleteAccount(conf, ada.me.id, ORIGIN);
  expect(await hostAsks(conf, boss.me)).toEqual([]);
});

test("a closed next step stays closed in this browser", () => {
  const kept = new Map<string, string>();
  const draw = () => {
    let press = () => {};
    const line = { hidden: false, dataset: { closable: "qollab:rocket-golf" }, querySelector: () => ({ addEventListener: (_: string, f: () => void) => { press = f; } }) };
    mountClosers({ querySelectorAll: () => [line] } as never, { getItem: (k) => kept.get(k) ?? null, setItem: (k, v) => void kept.set(k, v) });
    return { line, press: () => press() };
  };
  const once = draw();
  expect(once.line.hidden).toBe(false);
  once.press();
  expect([once.line.hidden, draw().line.hidden]).toEqual([true, true]);
});
