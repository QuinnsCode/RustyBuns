// public/fm_daw.wasm is git-ignored, so a checkout keeps it when the Rust under native/ moves on, and the tests then run
// an engine from another day (a builder slot's was six weeks old, and read past its memory). The builder runs this in a
// slot before the suites (`load` in scripts/remote-ci-run.ts): it rebuilds the wasm when it isn't the one these sources
// make, and does nothing when it is.
//
//   bun scripts/fresh-wasm.ts
//
// What a wasm was built from is written down in native/dist (not public/, which ships): a hash of the sources, since a
// checkout changes every file's time, and one of the wasm, since a branch from before this rebuilds it and leaves no note.
import { existsSync, readdirSync, readFileSync, statSync } from "node:fs";
import { join, resolve } from "node:path";

const wasm = (app: string) => join(app, "public/fm_daw.wasm"), note = (app: string) => join(app, "native/dist/fm_daw.wasm.from");
/** What cargo writes into native/, not what it reads. */
const BUILT = ["target", "dist"];

/** A hash of every file under native/ that goes into a build: its name and what's in it. */
export function sourcesOf(app: string): string {
  const root = join(app, "native"), hash = new Bun.CryptoHasher("sha256");
  const files = readdirSync(root).filter((f) => !BUILT.includes(f)).flatMap((f) => statSync(join(root, f)).isDirectory()
    ? readdirSync(join(root, f), { recursive: true, withFileTypes: true }).filter((e) => e.isFile()).map((e) => join(e.parentPath, e.name)) : [join(root, f)]);
  for (const f of files.filter((f) => !f.endsWith(".DS_Store")).sort()) { const text = readFileSync(f); hash.update(`${f.slice(root.length)} ${text.length}\n`).update(text); }
  return hash.digest("hex");
}

const noted = (app: string, sources: string) => `${sources} ${new Bun.CryptoHasher("sha256").update(readFileSync(wasm(app))).digest("hex")}\n`;
/** Write down that the wasm there now came from `sources`, read before its build began. */
export const noteWasm = (app: string, sources: string) => Bun.write(note(app), noted(app, sources));

/** Is the wasm there the one these sources make? */
export const isFresh = (app: string): boolean => existsSync(wasm(app)) && existsSync(note(app)) && readFileSync(note(app), "utf8") === noted(app, sourcesOf(app));

/** Build the wasm if it isn't fresh; the build's exit code. A slot that never had one builds it only if it can (`optional`). */
export async function freshen(app: string, build: (optional: boolean) => Promise<number>): Promise<number> {
  if (isFresh(app)) return 0;
  const old = existsSync(wasm(app));
  console.log(old ? "fm_daw.wasm is not from this Rust code: building it again" : "no fm_daw.wasm here: building it");
  return build(!old);
}

if (import.meta.main) {
  const app = resolve(import.meta.dir, "..");
  process.exit(await freshen(app, (optional) => Bun.spawn(["bun", "scripts/build-native.ts", "--wasm", ...(optional ? ["--optional"] : [])], { cwd: app, stdout: "inherit", stderr: "inherit" }).exited));
}
