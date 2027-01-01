// Bubbling Muck from a shell: how an agent puts a decision in front of a person, and hears back.
//
//   bun run muck add '<json>'     add one, or change it by the same id (new words ask again); `-` reads it from stdin
//   bun run muck list             what waits, most pressing first
//   bun run muck answers [id]     what was decided: this once, or as a rule
//   bun run muck rules            only the rules: follow these without asking again
//   bun run muck wait <id>        wait for one answer and print it (--minutes 30)
//
// A decision: { "short": "Red or blue door?", "q": "What colour is the front door?", "area": "House", "level": "detail",
//   "why": "...", "by": "Dot", "stuck": 3, "pick": "A", "pickWhy": "...",
//   "options": [{ "k": "A", "s": "Red", "t": "what it means", "draw": "rect 40 10 80 90 blood; dot 105 55 4 bone" }] }
//
// level is direction, approach or detail. stuck is how many things wait on it. No options means "just see this".
// draw is a picture (src/draw.ts). `after: { id, in: ["A"] }` asks it only when `id` was answered that way.
// It all lives in ~/.bubbling-muck/muck.jsonl, or MUCK_FILE.
import { Bad, isRecord } from "@rustybuns/util/guard";
import { parseJson } from "@rustybuns/util/http";
import { help } from "../../../scripts/help.ts";
import { append, load } from "../src/disk.ts";
import { decision, inWords, read, type Item } from "../src/muck.ts";

help(import.meta.path);
const [what = "list", arg] = process.argv.slice(2);
const stop = (why: string): never => { console.error(why); process.exit(1); };
const now = () => read(load(), Date.now());
const answer = (i: Item) => `${i.d.id} [${i.steer?.reach === "rule" ? "RULE, from here on" : "this once"}] ${i.d.q} -> ${inWords(i)}`;
const show = (rows: string[], none: string) => console.log(rows.join("\n") || none);

if (what === "add") {
  const v = parseJson(arg === "-" ? await Bun.stdin.text() : arg);
  if (!isRecord(v)) stop("add wants one decision as JSON: see --help");
  else try {
    const slug = typeof v.short === "string" ? v.short.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "") : "";
    const d = decision({ id: slug, ...v });
    if (d.pick && !d.options.some((o) => o.k === d.pick)) stop(`pick: no option ${d.pick}`);
    append({ do: "add", d, at: Date.now() });
    console.log(d.id);
  } catch (e) { if (!(e instanceof Bad)) throw e; stop(e.message); }
} else if (what === "list") {
  show(now().items.filter((i) => i.state === "waiting").map((i) => `${i.press.toFixed(2)}  ${i.d.id}  ${i.d.area}/${i.d.level}  ${i.d.q}  (${i.because.join(", ")})`), "Nothing waits.");
} else if (what === "answers") {
  show(now().items.filter((i) => i.steer && (!arg || i.d.id === arg)).map(answer), "No answer yet.");
} else if (what === "rules") {
  show(now().rules.map(answer), "No rules yet.");
} else if (what === "wait") {
  const m = process.argv.indexOf("--minutes"), until = Date.now() + (m > 0 ? Number(process.argv[m + 1]) || 30 : 30) * 60_000;
  const find = () => now().items.find((i) => i.d.id === arg);
  if (!find()) stop(`nothing in the muck is called ${arg}`);
  let i = find();
  while (!i?.steer && Date.now() < until) { await Bun.sleep(1000); i = find(); }
  if (i?.steer) console.log(answer(i)); else stop("No answer yet.");
} else stop(`no such thing: ${what}. See --help`);
