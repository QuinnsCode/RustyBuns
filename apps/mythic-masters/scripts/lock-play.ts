// A lair's dungeon played cold, by somebody who sees only the screen (#8244): `bun scripts/lock-play.ts <region> <dir>` goes down into it
// and waits. Each move is a file, <dir>/move.txt, of a few words; it is played, the game stops dead again, and <dir>/seen.txt says
// what lines came up, with a picture beside it. The game's clock runs only while a move does, so however long the player
// thinks, the Book's hints come when they would. <dir>/log.jsonl keeps every move; `--sum` reads it back as times.
// Moves: `walk 2`, `run 2`, `back 1`, `left 1`, `right 1` (seconds), `turn-left 45`, `turn-right 90` (degrees), `wait 2`, `look`.
import { existsSync, mkdirSync, readFileSync, rmSync, writeFileSync, appendFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { launchChrome, load, openTab, startVite, waitFor } from "../../../scripts/chrome.ts";
import { arr, check, num, obj, str } from "@rustybuns/util/guard";
import { LOCKS } from "../src/world/locks.ts";

const [region = "1", dir = "lock-play"] = process.argv.slice(2).filter((a) => !a.startsWith("--")), n = Number(region), out = resolve(dir), log = join(out, "log.jsonl"), READ = 200 / 60; // words a second
const Move = obj({ move: str(60), secs: num(0, 60), room: num(-1, 9), lines: arr(str(600), 40) });
if (process.argv.includes("--sum")) {
  const moves = readFileSync(log, "utf8").trim().split("\n").map((l) => check(Move, JSON.parse(l))!), rooms = LOCKS.get(n)!.words.rooms, by = new Map<number, { played: number; read: number; moves: number }>();
  let room = 0; const told = new Set<string>();
  for (const m of moves) { const b = by.get(room) ?? { played: 0, read: 0, moves: 0 }; by.set(room, b); b.played += m.secs; b.moves++; for (const l of m.lines) if (!told.has(l)) { told.add(l); b.read += l.split(/\s+/).length / READ; } if (m.room >= 0) room = m.room; }
  const all = [...by.values()], sum = (k: "played" | "read" | "moves") => all.reduce((s, b) => s + b[k], 0);
  for (const [k, b] of by) console.log(`${rooms[k]!.name}: ${b.played.toFixed(0)} s played, ${b.read.toFixed(0)} s to read what it says, ${b.moves} moves`);
  console.log(`all: ${(sum("played") / 60).toFixed(1)} min played, ${(sum("read") / 60).toFixed(1)} min reading, ${sum("moves")} moves`);
  process.exit(0);
}
/** In the page before the game: `__go()` lets its frames and its clock run, `__stop()` holds both. */
const CLOCK = `(() => { const raf = requestAnimationFrame.bind(window), now = performance.now.bind(performance); let off = 0, held = null, kept = [];
  performance.now = () => (held ?? now()) - off;
  window.requestAnimationFrame = (f) => { if (held !== null) { kept.push(f); return 0; } return raf((t) => { if (held !== null) kept.push(f); else f(t - off); }); };
  window.__stop = () => { if (held === null) held = now(); };
  window.__go = () => { if (held === null) return; off += now() - held; held = null; const k = kept; kept = []; for (const f of k) requestAnimationFrame(f); }; })()`;
const KEYS: Record<string, string[]> = { walk: ["KeyW"], run: ["KeyW", "ShiftLeft"], back: ["KeyS"], left: ["KeyA"], right: ["KeyD"], "turn-left": ["ArrowLeft"], "turn-right": ["ArrowRight"], wait: [], look: [] };
rmSync(out, { recursive: true, force: true }); mkdirSync(out, { recursive: true });
const [vite, chrome] = await Promise.all([startVite(join(import.meta.dir, "..")), launchChrome()]);
try {
  const tab = await openTab(chrome.cdp, { w: 1000, h: 640 });
  await tab.call("Page.addScriptToEvaluateOnNewDocument", { source: CLOCK });
  await load(chrome.cdp, tab, `${vite.url}?world=1&a=jackalope`, 2000);
  await waitFor(tab, "the world", "!!mythicMasters.world.state()", 60_000);
  await tab.eval(`(() => { const m = mythicMasters; m.book.close(); m.director.cut(); m.world.peace(true); m.guides(false); m.journey.clearTo(${n}, 10); })()`);
  await waitFor(tab, "the dungeon", `(mythicMasters.director.cut(), mythicMasters.world.state()?.lock || mythicMasters.world.enterLock(${n}), !!mythicMasters.world.state()?.lock)`, 30_000);
  let step = 0;
  const play = async (text: string): Promise<boolean> => {
    const [verb = "look", amount = "0"] = text.trim().toLowerCase().split(/\s+/), keys = KEYS[verb], turn = verb.startsWith("turn");
    if (!keys) { writeFileSync(join(out, "seen.txt"), `I don't know "${verb}". Moves: ${Object.keys(KEYS).join(", ")}.`); return true; }
    const secs = verb === "look" ? 0 : Math.min(turn ? (Number(amount) || 0) / (1.8 * 180 / Math.PI) : Number(amount) || 0, 8);
    const did = await tab.eval<{ lines: string[]; room: number; secs: number; done: boolean }>(`new Promise((ok) => {
      const keys = ${JSON.stringify(keys)}, press = (t) => { for (const c of keys) window.dispatchEvent(new KeyboardEvent(t, { code: c, key: c, bubbles: true })); }, lines = [];
      __go(); const t0 = performance.now(); if (${secs}) press("keydown");
      const step = () => { const s = mythicMasters.world.state()?.lock, el = document.querySelector("#worldToast:not([hidden]), .toast:not([hidden])"), t = el?.innerText.replace(/\\s+/g, " ").trim(), past = (performance.now() - t0) / 1000;
        if (t && !lines.includes(t)) lines.push(t);
        if (!s || past >= ${secs} + 0.05) { press("keyup"); if (s) __stop(); ok({ lines, room: s ? s.room : -1, secs: past, done: !s }); } else requestAnimationFrame(step); };
      requestAnimationFrame(step); })`);
    step++;
    if (!did.done) { const shot = await tab.call("Page.captureScreenshot", { format: "jpeg", quality: 80 }); writeFileSync(join(out, `screen-${step}.jpg`), Buffer.from(shot.data, "base64")); }
    appendFileSync(log, `${JSON.stringify({ move: text.trim().slice(0, 60), secs: +did.secs.toFixed(2), room: did.room, lines: did.lines })}\n`);
    writeFileSync(join(out, "seen.txt"), did.done ? "You are out of the dungeon. Finished." : `picture: ${join(out, `screen-${step}.jpg`)}\n${did.lines.map((l) => `on screen: ${l}`).join("\n")}`);
    return !did.done;
  };
  await play("look"); writeFileSync(join(out, "ready"), "");
  for (let idle = 0; idle < 6000; idle++) {
    const f = join(out, "move.txt");
    if (existsSync(f)) { const t = readFileSync(f, "utf8"); rmSync(f); idle = 0; if (!await play(t)) break; writeFileSync(join(out, "ready"), ""); }
    await Bun.sleep(100);
  }
} finally { chrome.stop(); vite.stop(); }
