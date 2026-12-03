// One tool call against a world held as a value: what the page does with a call (ProfilePage.ts), what the server does
// when no page is open (home.ts) and what the tests' stand-in page does (test/app-kit.ts). No DOM, no platform.
import { changed, checked, fileRead, looked } from "./answers.ts";
import { apply, type Page } from "./page.ts";
import { BUILD_TOOLS, decode, decodeReadFile, READ, READ_FILE, type Request, TOOLS } from "./tools.ts";

// A world is up to 5 MB of text, but its versions share the files they didn't change.
export const HISTORY = 20;

/** A tool's request; or a whole world arriving: a person's ready-made one (worlds.ts) or the server's (a build made
 *  while no page was open), which no tool does. */
export type Asked = Request | { readonly _tag: "Load"; readonly files: Page["files"] } | { readonly _tag: "Arrive"; readonly page: Page };

export const samePage = (a: Page, b: Page) => a.backdrop === b.backdrop && Object.keys(a.files).length === Object.keys(b.files).length
  && Object.entries(a.files).every(([path, text]) => b.files[path] === text);

/** One request on the model: the next model and the error to report, if it couldn't be done. */
export function step<M extends { page: Page; past: readonly Page[] }>(m: M, r: Asked): { model: M; error: string | null } {
  if (r._tag === "Undo") {
    const [page, ...past] = m.past;
    return page ? { model: { ...m, page, past }, error: null } : { model: m, error: "nothing to undo" };
  }
  // A status changes no world: the page shows it as its caption (ProfilePage.ts).
  if (r._tag === "Status") return { model: m, error: null };
  if (r._tag === "Arrive" && samePage(m.page, r.page)) return { model: m, error: null };
  const out = r._tag === "Arrive" ? { page: r.page } : r._tag === "Load" ? { page: { ...m.page, files: r.files } } : apply(m.page, r);
  if ("error" in out) return { model: m, error: out.error };
  return { model: { ...m, page: out.page, past: [m.page, ...m.past].slice(0, HISTORY) }, error: null };
}

export interface Held { page: Page; past: readonly Page[] }

/** A call by name on a held world, answered as the page answers it. `said`: what the frame said, or that none ran. */
export function answer(model: Held, name: string, args: unknown, said: readonly string[] = []): { model: Held; ok: boolean; result: unknown; error?: string } {
  if (name === READ.name) return { model, ok: true, result: looked(model.page, said) };
  if (name === READ_FILE.name) {
    const r = fileRead(model.page, decodeReadFile(args).path);
    return "error" in r ? { model, ok: false, result: r, error: r.error } : { model, ok: true, result: r };
  }
  const build = BUILD_TOOLS.find((t) => t.name === name);
  const tool = build ?? TOOLS.find((t) => t.name === name);
  if (!tool) return { model, ok: false, result: null, error: `no tool "${name}"` };
  const out = step(model, decode(tool, args));
  // No frame runs here, so a change that lands has nothing to report.
  if (build) return { model: out.model, ok: true, result: checked(out.error === null ? [] : [out.error]) };
  return { model: out.model, ok: out.error === null, result: changed(out.error, out.model.page), error: out.error ?? undefined };
}
