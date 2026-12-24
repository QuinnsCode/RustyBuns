// An app as the screens a person walks through: `bun run flow eqosys` opens http://localhost:4708 with each screen in
// front, the places its buttons lead behind it, a map of them all, and a short read of how each one looks. The app gives
// one file, `apps/<app>/scripts/flow.ts` (an AppFlow: packages/cms/src/flow-shapes.ts); the camera, the words and the
// page are shared. An app that names its word files gets every line beside its screen, and a save writes it back.
//
//   bun run flow <app>                      the page (pictures in ~/.rustybuns/flow/<app>/)
//   bun run flow <app> --shots              take every screen's pictures first, then open the page
//   bun run flow <app> --shots --only login just the screens whose id has "login"
//   bun run flow <app> --devices phone,wide other sizes than the app lists: desktop, wide, tablet, phone, small, sideways
//   bun run flow <app> --list               each screen with its count of lines, and quit
//   bun run flow <app> --port 4800
//   bun run flow <app> --find               no list yet: press every link and button from the front page and draft one
//                                           (--screens 30, --presses 25 on each, --alike 2 pages of one kind)
import { existsSync, mkdirSync, writeFileSync } from "node:fs";
import { homedir } from "node:os";
import { join, resolve } from "node:path";
import { DEVICES, flow, type AppFlow, type Device, type Step } from "../packages/cms/src/flow.ts";
import { localOnly } from "../packages/cms/src/index.ts";
import { onPortOrFree, portArg } from "../packages/util/src/ports.ts";
import { firstLine, onSite, shoot } from "./flow/camera.ts";
import { draft, findScreens } from "./flow/find.ts";
import { script, UNPLACED } from "./flow/words.ts";
import { help } from "./help.ts";

const apps = resolve(import.meta.dir, "../apps");
const quit = (why: string): never => { console.error(why); process.exit(1); };

/** The sizes named in `--devices`, from the app's own and the usual ones. */
export function devicesOf(asked: string | undefined, own: readonly Device[] = [DEVICES.desktop, DEVICES.phone]): readonly Device[] {
  if (!asked) return own;
  const all = new Map<string, Device>([...Object.values(DEVICES), ...own].map((d) => [d.id, d]));
  return asked.split(",").map((id) => all.get(id.trim()) ?? quit(`No device "${id}". There are: ${[...all.keys()].join(", ")}`));
}

if (import.meta.main) {
  help(import.meta.path);
  const argv = process.argv.slice(2), app = argv[0] ?? "", root = join(apps, app), list = join(root, "scripts/flow.ts");
  const flag = (f: string) => { const i = argv.indexOf(f); return i < 0 ? undefined : argv[i + 1]; };
  const has = (f: string) => argv.includes(f), number = (f: string) => { const n = Number(flag(f)); return n > 0 ? n : undefined; };
  if (!/^[\w-]+$/.test(app) || !existsSync(root)) quit("Which app? bun run flow <app>, a folder in apps/");

  if (has("--find")) {
    const { steps, skipped } = await onSite(root, (chrome, url) => findScreens(chrome, url, { screens: number("--screens"), presses: number("--presses"), alike: number("--alike") }, console.log));
    const dir = existsSync(list) ? join(homedir(), ".rustybuns/flow", app) : join(root, "scripts"), to = join(dir, existsSync(list) ? "draft.ts" : "flow.ts");
    mkdirSync(dir, { recursive: true });
    writeFileSync(to, draft(app, app, steps));
    if (skipped.length) console.log(`\nLeft alone:\n${skipped.map((s) => `  ${s}`).join("\n")}`);
    console.log(`\n${steps.length} screens drafted in ${to}${existsSync(list) && to !== list ? ` (${app} has its own list already, which stays as it is)` : `. Fix the names, then: bun run flow ${app} --shots`}`);
    process.exit(0);
  }

  if (!existsSync(list)) quit(`${app} has no list of screens yet (apps/${app}/scripts/flow.ts). Draft one: bun run flow ${app} --find`);
  const is: AppFlow = (await import(list)).default, devices = devicesOf(flag("--devices"), is.devices);
  const out = join(homedir(), ".rustybuns", is.shots ?? join("flow", app)), { words, save } = script(root, is.steps, is.words);
  mkdirSync(out, { recursive: true });
  if (has("--list")) {
    for (const [id, w] of await words()) console.log(`${String(w.length).padStart(5)}  ${id}`);
    process.exit(0);
  }
  const take = (steps: readonly Step[], told: (id: string, no: string | null) => void) => onSite(root, (chrome, url) => shoot(chrome, url, is, steps, devices, out, told));
  if (has("--shots")) {
    const only = flag("--only") ?? "";
    await take(is.steps.filter((s) => s.shot && s.id.includes(only)), (id, no) => console.log(no ? `no picture: ${id} (${no})` : `pictures: ${id}`));
  }
  const stops = [...is.steps, ...((await words()).get(UNPLACED)?.length ? [{ id: UNPLACED, part: "Left over", name: "Words nobody placed", why: "Lines the list of screens does not know yet.", to: [] }] : [])];
  const handle = localOnly(flow({
    title: is.title, stops, devices, shots: out, words, save, canShoot: (id) => !!is.steps.find((s) => s.id === id)?.shot,
    shoot: async (id) => { let no: string | null = "no such screen"; try { await take(is.steps.filter((s) => s.id === id), (_, n) => { no = n; }); } catch (e) { no = firstLine(e); } return no; },
  }));
  const { server } = onPortOrFree(portArg(flag("--port"), "flow"), (port) => Bun.serve({ hostname: "127.0.0.1", port, idleTimeout: 255, fetch: handle }));
  console.log(`${is.title}, every screen: http://localhost:${server.port} (pictures in ${out})`);
}
