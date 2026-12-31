// A game played before it is deployed, through the running apps (notes/FULL_CIRCLE.md, "Play before you ship"): a maker names a game
// on eqosys, codeSplitter makes it from the starter, and it plays at once at /play/<id>. An AI's save with the pasted key shows in the
// open game. A friend with no part in the studio is turned away, then let in by the maker's party link, and both land in one room.
// The maker removes the friend: the page they have open loses the party, and neither the address nor the old link lets them in again.
import { afterAll, beforeAll, expect, setDefaultTimeout, test } from "bun:test";
import { chromePath, chromeStartMs } from "../../../scripts/chrome.ts";
import { playRig } from "./play-rig.ts";

setDefaultTimeout(chromeStartMs + 90_000);
let rig: Awaited<ReturnType<typeof playRig>>;
beforeAll(async () => { rig = await playRig(); });
afterAll(() => rig.stop());
const noChrome = !chromePath();

// Its own limit, which CI's timing check reads (it can't read the file's, a sum; nor a limit after `skipIf(f())`).
test.skipIf(noChrome)("named, made, played, changed by an AI and joined by a friend, with nothing deployed", async () => {
  const { maker, player, signUp, base, CS } = rig;
  const ada = await maker("Ada", "ada@example.com", "Moon Golf");
  expect(ada.play).toBe(`${base}/play/moon-golf`);
  await signUp("Bo", "bo@example.com");

  // Signed out, she signs in and lands on the game, which knows who she is and holds no token.
  const host = await player("ada@example.com", ada.play), state = "window.moonGolf?.state()";
  await host.game.wait("signed in", `${state}?.signedIn`, 8_000, state);
  expect(await host.game.run<string>("self.origin")).toBe("null");
  expect(await host.game.run<string[]>("window.__playErrors")).toEqual([]);

  // A tap that never slides sends the basket there, and it stops when an arrow key is let go.
  await host.game.run(`(() => { window.moonGolf.start(); const c = document.getElementById("stage"), r = c.getBoundingClientRect(); c.dispatchEvent(new PointerEvent("pointerdown", { clientX: r.left + r.width / 4 })); })()`);
  await host.game.wait("the basket under the tap", `Math.abs(${state}.x - 100) < 3`, 5_000, state);
  await host.game.run(`document.dispatchEvent(new KeyboardEvent("keydown", { key: "ArrowRight" }))`);
  await host.game.wait("the basket on its way", `${state}.x > 150`, 5_000, state);
  const [stopped, later] = await host.game.run<number[]>(`(async () => { document.dispatchEvent(new KeyboardEvent("keyup", { key: "ArrowRight" })); const x = ${state}.x; await new Promise((r) => setTimeout(r, 300)); return [x, ${state}.x]; })()`); // sleep: standing still is only seen over time
  expect(later).toBe(stopped!);

  // Her AI saves a file with the pasted key: the open game reloads into it.
  const at = `${CS}/api/repos/${ada.repo}/play/src/style.css`, css = await (await fetch(`${at}?source`)).text();
  const saved = await (await fetch(at, { method: "PUT", headers: { authorization: `Bearer ${ada.key}` }, body: `${css}\n#title { letter-spacing: 9px; }` })).json();
  expect(saved).toMatchObject({ changed: true, problems: [] });
  await host.game.wait("the change", `getComputedStyle(document.getElementById("title")).letterSpacing === "9px" && ${state}?.signedIn`);

  // Progress goes to her account through the page around the game.
  const kept = await host.game.run<number>(`fetch("https://eqosys.play/q/save/progress", { method: "PUT", body: '{"best":7,"rounds":1}' }).then((r) => r.status)`);
  expect(kept).toBe(200);
  expect(await rig.conf.DB.prepare("SELECT app FROM saves").first<string>("app")).toBe("moon-golf");

  // Bo isn't in her studio: the bare address turns him away. Her party's link lets him in, signing in on the way.
  const stranger = await player("bo@example.com", ada.play);
  expect(await stranger.tab.eval<string>("document.body.innerText")).toBe("You need a fresh link");
  await host.game.run(`document.getElementById("make").click()`);
  await host.game.wait("a party with its link", `${state}.party?.link?.includes("invite=")`, 15_000, state);
  const link = await host.game.run<string>(`${state}.party.link`);
  expect(link).toStartWith(`${base}/play/moon-golf?party=`);
  const wrong = await player("bo@example.com", link.replace(/invite=.*/, "invite=nope"));
  expect(await wrong.tab.eval<string>("document.body.innerText")).toBe("You need a fresh link");
  const guest = await player("bo@example.com", link);
  for (const p of [host, guest]) await p.game.wait("both in the party", `${state}?.party?.names.length === 2`, 20_000, state);
  await guest.game.run(`document.getElementById("ready").click()`);
  await host.game.wait("Bo ready", `document.getElementById("crew").textContent.includes("Bo (ready)")`);
  await host.game.run(`document.getElementById("start").click()`);
  for (const p of [host, guest]) await p.game.wait("in one room", `${state}?.party?.room && ${state}.phase === "play"`, 15_000, state);
  expect(await guest.game.run<string>(`${state}.party.room`)).toBe(await host.game.run<string>(`${state}.party.room`));

  // She takes him out from her studio's list: his seat goes, and the address and the same link turn him away like a stranger.
  const guests = async () => (await ada.tool("eq_studios", {})).studios[0].apps[0].guests;
  const [bo] = await guests();
  expect(bo.name).toBe("Bo");
  await ada.tool("eq_listing_uninvite", { id: ada.id, guest: bo.id });
  expect(await guests()).toEqual([]);
  await host.game.wait("Bo gone", `${state}?.party?.names.length === 1`, 15_000, state);
  for (const url of [ada.play, link]) {
    const back = await player("bo@example.com", url);
    expect(await back.tab.eval<string>("document.body.innerText")).toBe("You need a fresh link");
  }
}, 30_000);
