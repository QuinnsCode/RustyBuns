// Bursts for the animation and graphics hill climb (#2943): bot fights from the side camera, four frames 0.3 s apart
// starting when a strike goes live (or a flyer is up), one burst of frames 0.1 s apart from the moment a hit lands (its
// sparks and flash last a few tenths, too short for the 0.3 s bursts to catch), plus a three-quarter close-up of the beasts the judge reads
// anatomy and hide on. A fresh judge compares a BEFORE folder with a NOW folder.
//   bun scripts/burst-shots.ts <outdir> [prefix]     prefix names the files (default "now"): <prefix>-<scene>-b<n>.jpg
//   --combat   the combat-feel climb (#3465): one fight per archetype, a burst cued on a wind-up near the other and
//              one cued on a hit landing (a fighter stunned), frames 0.2 s apart, no close-ups; and six frames from a heavy
//              swing locking near the other (its dodge and the punish after, #3511 round 3), shot up to four times and
//              kept from the first try whose defender dashes inside it (#4046 round 5: the sim dashes out about half the
//              time, but one try at random rarely caught it); and a staged ring-out (`--only ringout`), 0.1 s apart
//   --fly      only the winged bipeds held in flight in the gallery, from the side, flying forward at speed: two
//              frames 0.45 s apart each (a bot fight rarely catches a flyer in the air)
//   --feel a|b|c   the page bots' cover after a hit (src/opener.ts FEEL), passed on as `?feel=`
//   --only <scene>  shoot just that fight (`--only skirmisher`)
//   --lock     the fights from the lock camera players fight in (over your shoulder), not the side camera; no close-ups
//   --hit      the heavies struck in the gallery, side on: one hard blow, frames at rest then 0.05, 0.12, 0.2, 0.35, 0.55 and 0.9 s
//              after it, the same blow every run (a bot fight's hits land at random, on random bodies, at random angles)
import { mkdirSync, renameSync, rmSync, writeFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { ROSTER } from "../src/roster.ts";
import { PAGE } from "../src/gallery.ts";
import { launchChrome, load, openTab, startVite, type Tab } from "../../../scripts/chrome.ts";

/** scene name, the pair, what starts a burst, how many bursts */
type Cue = "strike" | "fly" | "stun" | "locked";
const ART: [string, string, string, Cue, number][] = [
  ["wings", "jersey-devil", "wampus-cat", "fly", 2],
  ["contact", "rougarou", "black-shuck", "strike", 2],
  ["dragon", "red-dragon", "champ", "strike", 1],
  ["hit", "rougarou", "black-shuck", "stun", 1],
];
/** One fight per archetype; each scene is shot three times: on a wind-up, on a locked heavy swing, on a landed hit. */
const COMBAT: [string, string, string][] = [
  ["bruiser", "rougarou", "sasquatch"],
  ["tank", "hodag", "yeti"],
  ["skirmisher", "wampus-cat", "black-shuck"],
  ["flyer", "jersey-devil", "rougarou"],
];
const lock = process.argv.includes("--lock"), combat = process.argv.includes("--combat"), fly = process.argv.includes("--fly"), hit = process.argv.includes("--hit");
const only = process.argv[process.argv.indexOf("--only") + 1];
const feel = process.argv.includes("--feel") ? `&feel=${process.argv[process.argv.indexOf("--feel") + 1]}` : "";
const FIGHTS: [string, string, string, Cue[]][] = (fly || hit ? [] : combat
  ? COMBAT.map(([s, a, b]): [string, string, string, Cue[]] => [s, a, b, ["strike", "locked", "stun"]])
  : ART.map(([s, a, b, k, n]): [string, string, string, Cue[]] => [s, a, b, Array<Cue>(n).fill(k)]))
  .filter(([s]) => !process.argv.includes("--only") || s === only);
const CLOSE = lock ? [] : hit ? ["sasquatch", "hodag", "yeti", "rougarou"] : fly ? ["jersey-devil", "mothman", "sasabonsam"] : combat ? [] : ["black-shuck", "rougarou", "jersey-devil"];
const GAP = combat ? 200 : 300, HIT_GAP = 100;

const [dir, prefix = "now"] = process.argv.slice(2).filter((a, k, all) => !a.startsWith("--") && all[k - 1] !== "--only" && all[k - 1] !== "--feel");
if (!dir) throw new Error("usage: bun scripts/burst-shots.ts <outdir> [prefix]");
const out = resolve(dir);
mkdirSync(out, { recursive: true });

const shoot = async (tab: Tab, name: string) => {
  const shot = await tab.call("Page.captureScreenshot", { format: "jpeg", quality: 82 });
  writeFileSync(join(out, `${prefix}-${name}.jpg`), Buffer.from(shot.data, "base64"));
};
/** Waits (up to 15 s) for either fighter to start a strike near the other, lock a heavy swing near a free other (not stunned,
 * not swinging itself, so it can still get out: the dodge the shots are for), or land a hit, or for fighter 0 to be off the
 * ground and flying. */
const cue = (kind: Cue) => `new Promise((ok) => { const end = performance.now() + 15000; const tick = () => {
  const s = mythicMasters.state(); const [a, b] = s?.fighters ?? [];
  const near = a && b && Math.hypot(a.pos.x - b.pos.x, a.pos.z - b.pos.z) < 3.2; // inside melee reach
  const hit = ${JSON.stringify(kind)} === "stun" ? a?.state === "stun" || b?.state === "stun"
    : ${JSON.stringify(kind)} === "locked" ? ((a?.swing === "locked" && b?.state === "free") || (b?.swing === "locked" && a?.state === "free")) && near
    : ${JSON.stringify(kind)} === "strike" ? (a?.state === "attack" || b?.state === "attack") && near : a?.flying && !a.onGround;
  if (hit && ${JSON.stringify(kind)} === "locked") watchDash(a?.swing === "locked" ? 1 : 0);
  if (hit || performance.now() > end) ok(!!hit); else requestAnimationFrame(tick); }; tick(); })`;
/** Set up by a locked cue: notes in `window.__dashed` whether the free defender dashes in the next 1.2 s (the burst's span). */
const WATCH = `window.watchDash = (i) => { window.__dashed = false; const end = performance.now() + 1200;
  const tick = () => { if (mythicMasters.state()?.fighters?.[i]?.state === "dash") window.__dashed = true;
    if (!window.__dashed && performance.now() < end) requestAnimationFrame(tick); }; tick(); }`;
const TRIES = 4;

const vite = await startVite(resolve(import.meta.dir, ".."));
const { cdp, stop } = await launchChrome();
try {
  for (const [scene, a, b, cues] of FIGHTS) {
    const tab = await openTab(cdp, { w: 1280, h: 720 });
    try {
      const fight = async () => {
        await load(cdp, tab, `${vite.url}?a=${a}&b=${b}&skin=stadium&watch=1${feel}`, 2500);
        await tab.eval(`mythicMasters.camera(${JSON.stringify(lock ? "lock" : "side")}); mythicMasters.world?.peace?.(true)`);
        await tab.eval(WATCH);
        await Bun.sleep(2500); // intro, first approach
      };
      await fight();
      for (const [n, kind] of cues.entries()) {
        // A short fight can end before its later cues: start a fresh one rather than shoot nothing.
        if (await tab.eval<boolean>(`!!mythicMasters.state()?.over`)) await fight();
        const name = combat ? `${scene}-${kind === "stun" ? "hit" : kind === "locked" ? "dodge" : "windup"}` : `${scene}${cues.length > 1 ? n + 1 : ""}`;
        const frames = kind === "locked" ? 6 : 4;
        // A locked cue is shot again (to a scratch name) until a try catches the defender dashing out; the last try stands if none does.
        let ok = false, shots = 0, dashed = false, tries = 0;
        while (tries < (kind === "locked" ? TRIES : 1) && !dashed) {
          if (tries > 0 && await tab.eval<boolean>(`!!mythicMasters.state()?.over`)) break;
          tries++;
          ok = await tab.eval<boolean>(cue(kind));
          // A burst stops at the fight's end, so it never shoots the result page.
          shots = 0;
          for (let i = 0; i < frames; i++) {
            if (await tab.eval<boolean>(`!!mythicMasters.state()?.over`)) break;
            await shoot(tab, `try-${name}-b${i}`); shots++; await Bun.sleep(kind === "stun" && !combat ? HIT_GAP : GAP);
          }
          dashed = kind === "locked" && ok && await tab.eval<boolean>(`!!window.__dashed`);
          if (kind === "locked" && !dashed) await Bun.sleep(1000);
        }
        for (let i = shots; i < frames; i++) rmSync(join(out, `${prefix}-try-${name}-b${i}.jpg`), { force: true }); // an earlier, longer try's tail
        for (let i = 0; i < shots; i++) renameSync(join(out, `${prefix}-try-${name}-b${i}.jpg`), join(out, `${prefix}-${name}-b${i}.jpg`));
        const dodge = kind === "locked" ? `, ${dashed ? "dashed out" : "no dash"} on try ${tries} of ${TRIES}` : "";
        console.log(`${name}: ${ok ? "cued" : "timed out, shot anyway"}${dodge}${shots < frames ? `, cut to ${shots} at the fight's end` : ""}`);
        await Bun.sleep(2500);
      }
      if (tab.noise.length) console.log(`${scene} noise: ${[...new Set(tab.noise)].slice(0, 3).join("; ")}`);
    } finally { await tab.close(); }
  }
  // A ring-out, staged (a bot fight throws one out only now and then): the skirmisher knocked off the lip, frames 0.1 s
  // apart until the fight ends on it (#5732 round 12: the side camera used to follow the fall under the pitch).
  if (combat && (!process.argv.includes("--only") || only === "ringout")) {
    const tab = await openTab(cdp, { w: 1280, h: 720 });
    try {
      await load(cdp, tab, `${vite.url}?a=wampus-cat&b=black-shuck&skin=stadium&watch=1${feel}`, 2500);
      await tab.eval(`mythicMasters.camera(${JSON.stringify(lock ? "lock" : "side")}); mythicMasters.world?.peace?.(true)`);
      await Bun.sleep(6000); // past the intro, the clock running
      await tab.eval(`mythicMasters.fall(0)`);
      let shots = 0;
      for (; shots < 8; shots++) {
        if (await tab.eval<boolean>(`!!mythicMasters.state()?.over`)) break;
        await shoot(tab, `ringout-b${shots}`); await Bun.sleep(HIT_GAP);
      }
      console.log(`ringout: ${shots} frames`);
    } finally { await tab.close(); }
  }
  for (const id of CLOSE) {
    const tab = await openTab(cdp, { w: 800, h: 800 });
    try {
      await load(cdp, tab, `${vite.url}?gallery=${Math.floor(ROSTER.findIndex((c) => c.id === id) / PAGE)}`, 1500);
      const ok = await tab.eval<boolean>(`(async () => { const g = mythicMasters.shelf(); await g.ready(); const ok = g.focus(${JSON.stringify(id)}, ${fly || hit ? '"side"' : '"three-quarter"'});
        const s = g.stands.find((x) => x.id === ${JSON.stringify(id)});
        if (${fly} && s) { s.f.flying = true; s.f.onGround = false; s.f.vel = { x: s.f.b.topSpeed * 0.8, y: 0, z: 0 }; }
        return ok; })()`);
      if (!ok) { console.log(`${id}: not found`); continue; }
      await tab.eval(`document.querySelectorAll("#hud, button, .shelf").forEach((e) => e.style.display = "none")`);
      await Bun.sleep(fly ? 3000 : 4000);
      if (fly) for (let i = 0; i < 2; i++) { await shoot(tab, `fly-${id}-${i}`); await Bun.sleep(450); }
      else if (hit) {
        await shoot(tab, `hit-${id}-rest`);
        const at = performance.now();
        await tab.eval(`(() => { const s = mythicMasters.shelf().stands.find((x) => x.id === ${JSON.stringify(id)}); s.f.state = "stun"; s.f.stun = 22; })()`);
        for (const [i, t] of [50, 120, 200, 350, 550, 900].entries()) { await Bun.sleep(Math.max(0, at + t - performance.now())); await shoot(tab, `hit-${id}-${i}`); }
      }
      else await shoot(tab, `close-${id}`);
    } finally { await tab.close(); }
  }
} finally { stop(); vite.stop(); }
console.log(`shots in ${out}`);
