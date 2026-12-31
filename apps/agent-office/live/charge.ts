// The office stops before the battery does (#8657). In the last days of 2026 the office Mac ran flat three times with the
// office still up. Every 30 s this asks what the battery is doing (scripts/battery.ts):
//
//   no power coming in      says so in the office with the charge left, and again at 20% and at 10%. If nobody is in, it
//                           says it once somebody is.
//   a charger that is in    says so too, under 80%: a weak one lets the charge fall. From 80% up a Mac often holds its
//   but doesn't charge      charge on purpose.
//   5% or less and not      closes the office and every worker on every floor, the way Ctrl+C does. Files stay as they are.
//   charging                A send-home under way gets 30 s (live/reaper.ts).
//
// It leaves a note in the office's data folder, and the next start says why the last one closed. The office exits NOT_RUN,
// so office:mama and office:dev don't start another. Started at 5% on battery, it stays closed.
// Built to server/rb-charge.js; scripts/rustybunsify.ts applies CLI_PATCHES to cli.js.
import { existsSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import path from "node:path";
import { NOT_RUN, STOP_PCT, flat, readBattery, type Battery } from "../../../scripts/battery.ts";
import { every } from "./every.ts";

export interface Deps {
  read: () => Promise<Battery>;
  /** Tells everyone in the office; false when nobody is in. */
  tell: (text: string) => boolean;
  log: (text: string) => void;
  close: () => void;
  /** Where the reason for closing is kept for the next start. */
  note: string;
  now: () => Date;
}

/** Over this a charger that is in and doesn't charge is most likely the Mac holding its charge on purpose. */
const HOLDS_PCT = 80;
/** What's wrong with the power, "" for nothing. */
const trouble = (b: Battery) => (!b.onPower ? "No power from the charger" : b.weak && b.pct < HOLDS_PCT ? "Plugged in but not charging" : "");
/** Higher each time it's worth saying again. */
const level = (b: Battery) => (b.pct <= 10 ? 3 : b.pct <= 20 ? 2 : 1);

/** One look at the battery, to be taken again and again. */
export function chargeWatch(d: Deps) {
  let why = existsSync(d.note) ? readFileSync(d.note, "utf8").trim() : "";
  if (why) d.log(why);
  const told = { what: "", level: 0 }, logged = { what: "", level: 0 };
  /** Whether this is news to `heard`: another trouble, or the same one at a lower charge. */
  const news = (heard: typeof told, what: string, l: number) => what !== "" && (what !== heard.what || l > heard.level);
  let closed = false;
  return async () => {
    if (closed) return;
    const b = await d.read();
    if (flat(b)) {
      closed = true;
      const at = d.now().toLocaleString("en-US", { month: "short", day: "numeric", hour: "2-digit", minute: "2-digit", hour12: false });
      const reason = `🪫 The office closed itself on ${at}: the battery was at ${b.pct}% and not charging. Files are as the workers left them.\n`;
      try { writeFileSync(d.note, reason); } catch { /* a full disk loses the note, never the closing */ }
      const line = `🪫 ${b.pct}% left and not charging: the office and every worker are closing now.`;
      d.tell(line);
      d.log(line);
      return d.close();
    }
    if (why && d.tell(why)) {
      rmSync(d.note, { force: true });
      why = "";
    }
    const what = trouble(b), l = level(b), line = `🔌 ${what}: ${b.pct}% left. The office and every worker close at ${STOP_PCT}%.`;
    if (news(logged, what, l)) d.log(line);
    Object.assign(logged, { what, level: l });
    if (!news(told, what, l) || d.tell(line)) Object.assign(told, { what, level: l });
  };
}

/** Why the office can't open now, or undefined. */
export async function tooFlat(read = readBattery): Promise<string | undefined> {
  const b = await read();
  return flat(b) ? `the battery is at ${b.pct}% and not charging, so the office stays closed. Plug in, then start it again.` : undefined;
}

/** What it needs of the running office (server.js). */
interface Office { floors(): { ctx: { clients: { size: number }; toastAll(text: string, level: string): void } }[] }

export function watchCharge(office: Office, dataDir: string, close: () => void) {
  const look = chargeWatch({
    read: readBattery,
    tell: (text) => {
      const ctx = office.floors()[0]?.ctx;
      if (!ctx?.clients.size) return false;
      ctx.toastAll(text, "warn");
      return true;
    },
    log: (text) => console.log(`  ${text}`),
    close: () => { process.exitCode = NOT_RUN; close(); },
    note: path.join(dataDir, "closed-by-battery.txt"),
    now: () => new Date(),
  });
  return every(30_000, look, { name: "battery", first: 0 });
}

/** The edits to upstream's cli.js; each target is checked against the pinned release. */
export const CLI_PATCHES: [from: string, to: string][] = [
  ["let office;\ntry {\n",
    `const __rbFlat = await __rbTooFlat();\nif (__rbFlat) {\n    console.error(\`agent-office: \${__rbFlat}\`);\n    process.exit(${NOT_RUN});\n}\nlet office;\ntry {\n`],
  ["process.on('SIGTERM', stop);\n",
    "process.on('SIGTERM', stop);\n__rbWatchCharge(office, cfg.dataDir, () => closing || stop('SIGINT'));\n"],
];
