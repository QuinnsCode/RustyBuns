// Builds an app's Blood sim (its blood/) to its src/sim.wasm, which is checked in: CI and `bun run dev` never need Blood.
//
//   bun run wasm                 build it and write src/sim.wasm
//   bun run wasm --check         build it and compare with src/sim.wasm; writes nothing, exits 1 when they differ
//   bun run wasm --time          the README's numbers: Blood beside two of our Rust cores, on this machine, now
//   bun run wasm --app <app>     another app's blood/ (bubbling-muck), in place of this one's
//   bun run wasm --from <file>   use a release archive you already have (its checksum is checked all the same)
//
// It downloads one pinned Blood release into a new temporary folder, checks its SHA-256 before anything in it runs, and
// runs it in a macOS sandbox: an empty HOME, a clean environment, no network, nothing under /Users readable, writes only
// inside its own folder. Nothing is installed, and the folder is deleted at the end.
//
// Needs an Apple silicon Mac with the Xcode Command Line Tools and rustup. Blood wants a clang that knows wasm32, which
// Apple's does not. So Apple's clang turns Blood's LLVM IR into bitcode (CC below) and the rust-lld that ships with Rust
// compiles that to wasm. With Homebrew's llvm and lld none of that would be needed; this way nothing gets installed.
import { chmodSync, cpSync, existsSync, mkdirSync, mkdtempSync, readFileSync, realpathSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { help } from "../../../scripts/help.ts";

help(import.meta.path);
const VERSION = "0.0.22", SHA256 = "c25990eff1787df0a1be04a66173f5f46c32d0c9c90766ec3b28a70d6f17d5c4";
const NAME = `blood-${VERSION}-macos-arm64.tar.gz`, URL_ = `https://github.com/anomalyco/blood/releases/download/v${VERSION}/${NAME}`;
const has = (f: string) => process.argv.includes(f);
const which = has("--app") ? process.argv[process.argv.indexOf("--app") + 1] ?? "" : "blood-game";
if (!/^[a-z0-9-]+$/.test(which)) throw new Error("--app wants the name of a folder in apps/");
const root = join(import.meta.dir, "../../.."), app = join(root, "apps", which), dest = join(app, "src/sim.wasm");
const from = has("--from") ? process.argv[process.argv.indexOf("--from") + 1] : undefined;
if (process.platform !== "darwin" || process.arch !== "arm64") throw new Error("this script builds on an Apple silicon Mac only");

const box = realpathSync(mkdtempSync(join(tmpdir(), "blood-")));
const [tools, home, src] = ["tools", "home", "src"].map((d) => join(box, d)) as [string, string, string];

function run(cmd: string[], opts: { cwd?: string; env?: Record<string, string | undefined> } = {}): { out: string; ms: number; cpu: number } {
  const t = performance.now(), r = Bun.spawnSync(cmd, { ...opts, stdout: "pipe", stderr: "pipe" }), ms = performance.now() - t;
  const out = r.stdout.toString() + r.stderr.toString();
  if (r.exitCode !== 0) throw new Error(`${cmd.join(" ")}\n${out.slice(0, 4000)}`);
  return { out, ms, cpu: Number(r.resourceUsage?.cpuTime.total ?? 0) / 1000 };
}
const script = (path: string, body: string) => { writeFileSync(path, body); chmodSync(path, 0o755); };

const CC = `#!/bin/sh
[ "$1" = --print-targets ] && { printf '  Registered Targets:\\n    aarch64 - AArch64\\n    wasm32 - WebAssembly 32-bit\\n'; exit 0; }
case " $* " in *" --target=wasm32"*) ;; *) exec /usr/bin/clang "$@";; esac
out= in= prev=
for a; do case "$a" in *.ll) in=$a;; esac; [ "$prev" = -o ] && out=$a; prev=$a; done
[ -n "$in" ] && [ -n "$out" ] || { echo "cc: not a compile of one .ll file: $*" >&2; exit 64; }
# memory(...) is an optimizer hint newer than Apple's clang 15; the layout line is what a clang with wasm32 would add.
{ echo 'target datalayout = "e-m:e-p:32:32-p10:8:8-p20:8:8-i64:64-i128:128-n32:64-S128-ni:1:10:20"'
  /usr/bin/sed -E -e '/^target datalayout/d' -e 's/ memory\\([^)]*\\)//g' "$in"; } > "$out.ll" || exit 1
/usr/bin/clang --target=wasm32-unknown-unknown -x ir -c -emit-llvm -O3 -msimd128 -mbulk-memory -mmutable-globals -msign-ext -mnontrapping-fptoint -ffp-contract=off -Wno-override-module -Xclang -disable-llvm-passes "$out.ll" -o "$out"
rc=$?; rm -f "$out.ll"; exit $rc
`;

async function setUp() {
  for (const d of [tools, join(tools, "gcc-ld"), join(box, "blood"), join(home, "tmp"), src]) mkdirSync(d, { recursive: true });
  const bytes = from ? readFileSync(from) : Buffer.from(await (await fetch(URL_)).arrayBuffer());
  const sum = new Bun.CryptoHasher("sha256").update(bytes).digest("hex");
  if (sum !== SHA256) throw new Error(`${NAME}: SHA-256 is ${sum}, not the pinned ${SHA256}. Nothing was run.`);
  writeFileSync(join(box, NAME), bytes);
  run(["/usr/bin/tar", "xzf", join(box, NAME), "-C", join(box, "blood")]);
  const sysroot = run(["rustc", "--print", "sysroot"]).out.trim(), lld = join(sysroot, "lib/rustlib/aarch64-apple-darwin/bin");
  cpSync(join(lld, "rust-lld"), join(tools, "rust-lld")); cpSync(join(lld, "gcc-ld/wasm-ld"), join(tools, "gcc-ld/wasm-ld"));
  // A newer Rust keeps LLVM in a library of its own, which rust-lld looks for in ../lib.
  const llvm = join(sysroot, "lib/libLLVM.dylib");
  if (existsSync(llvm)) cpSync(realpathSync(llvm), join(box, "lib/libLLVM.dylib"));
  script(join(tools, "cc"), CC);
  script(join(tools, "ld"), `#!/bin/sh\nexec ${tools}/gcc-ld/wasm-ld --lto-O3 "$@"\n`);
  writeFileSync(join(tools, "box.sb"), `(version 1)\n(allow default)\n(deny network*)\n(deny file-read-data (subpath "/Users"))\n(deny file-write*)\n(allow file-write* (subpath "${home}") (subpath "${src}") (literal "/dev/null") (literal "/dev/tty") (literal "/dev/dtracehelper"))\n`);
  cpSync(join(app, "blood"), src, { recursive: true });
}
const env = { HOME: home, TMPDIR: join(home, "tmp"), PATH: "/usr/bin:/bin", BLOOD_CC: join(tools, "cc"), BLOOD_WASM_LD: join(tools, "ld") };
const blood = (...args: string[]) => run(["/usr/bin/sandbox-exec", "-f", join(tools, "box.sb"), join(box, "blood/blood"), ...args], { cwd: src, env });
const entry = /entry: "([a-z_.]+)"/.exec(readFileSync(join(app, "blood/package.blood"), "utf8"))?.[1] ?? "";
const build = () => blood("build", entry, "-o", "sim.wasm", "--emit", "cdylib", "--target", "wasm32-unknown-unknown");

type Took = { ms: number; cpu: number };
const median = (xs: number[]) => xs.toSorted((a, b) => a - b)[Math.floor(xs.length / 2)]!;
const s = (ms: number) => (ms / 1000).toFixed(2);
/** Wall and CPU seconds. A busy machine stretches the wall time; the CPU time holds better. */
const show = (t: Took[]) => `${s(median(t.map((x) => x.ms)))} s, cpu ${s(median(t.map((x) => x.cpu)))} s [${t.map((x) => s(x.ms)).join(" ")}]`;
const size = (f: string) => { const b = readFileSync(f); return `${b.length} B (${Bun.gzipSync(b, { level: 9 }).length} gzipped)`; };
const lines = (files: string[]) => files.reduce((n, f) => n + readFileSync(f, "utf8").split("\n").filter((l) => l.trim() && !l.trim().startsWith("//")).length, 0);
/** Cold build, then five builds each after a different one-line change, then the median of those. */
function timed(clean: () => void, make: () => Took, file: string, find: string, put: (i: number) => string) {
  const cold: Took[] = [], line: Took[] = [], text = readFileSync(file, "utf8");
  if (text.split(find).length !== 2) throw new Error(`${file}: "${find}" is not there exactly once`);
  for (let i = 0; i < 3; i++) { clean(); cold.push(make()); }
  for (let i = 0; i < 5; i++) { writeFileSync(file, text.replace(find, put(i))); line.push(make()); }
  writeFileSync(file, text); make();
  return `cold ${show(cold)}; after one line ${show(line)}`;
}

function time() {
  console.log(run(["/usr/bin/sw_vers", "-productVersion"]).out.trim(), run(["/usr/sbin/sysctl", "-n", "machdep.cpu.brand_string"]).out.trim(), "| load", run(["/usr/bin/uptime"]).out.split("averages:")[1]?.trim());
  const sim = join(src, "sim.blood"), wipe = () => { rmSync(join(src, ".blood"), { recursive: true, force: true }); rmSync(home, { recursive: true, force: true }); mkdirSync(join(home, "tmp"), { recursive: true }); };
  const edit = ["let push = 8.5", (i: number) => `let push = 8.${i}1`] as const;
  console.log(`Blood sim.blood: build ${timed(wipe, build, sim, ...edit)}`);
  console.log(`  check: ${timed(wipe, () => blood("check", "."), sim, ...edit)}`);
  build();
  console.log(`  tests in the VM: ${s(blood("test", "--engine", "vm", ".").ms)} s; wasm ${size(join(src, "sim.wasm"))}; ${lines([sim])} lines of code`);
  // Copies, so the one-line changes never touch the repo. Same folders, so hippo_sim finds rb_core.
  const copy = join(box, "rust"), hippo = "apps/hippo-tycoon/native/crates/hippo_sim", target = join(box, "target");
  for (const d of ["native", "apps/hippo-tycoon/native"]) cpSync(join(root, d), join(copy, d), { recursive: true, filter: (f) => !/\/(target|target-wasm|node_modules)$/.test(f) });
  console.log(run(["rustc", "--version"]).out.trim());
  for (const [dir, crate, find, put, files] of [
    ["native/crates/rb_genome", "rb_genome", "const RACY: usize = 5;", (i: number) => `const RACY: usize = 5 + ${i} - ${i};`, ["src/lib.rs"]],
    [hippo, "hippo_sim", "", (i: number) => `pub const TIMED: u32 = ${i};\n`, ["bots", "lib", "math", "rules", "sim"].map((f) => `src/${f}.rs`)],
  ] as const) {
    const lib = join(copy, dir, "src/lib.rs"), at = find || "\n#[no_mangle]";
    let text = readFileSync(lib, "utf8");
    if (!find) { const i = text.indexOf(at); if (i < 0) throw new Error(`${crate}: no export`); text = `${text.slice(0, i)}\n// timed here${text.slice(i)}`; writeFileSync(lib, text); }
    const make = () => run(["cargo", "build", "--release", "--offline", "--target", "wasm32-unknown-unknown", "--target-dir", target], { cwd: join(copy, dir) });
    console.log(`Rust ${crate}: build ${timed(() => rmSync(target, { recursive: true, force: true }), make, lib, find || "// timed here", put)}`);
    console.log(`  wasm ${size(join(target, `wasm32-unknown-unknown/release/${crate}.wasm`))}; ${lines(files.map((f) => join(copy, dir, f)))} lines of code`);
  }
}

try {
  await setUp();
  if (has("--time")) time();
  else {
    blood("check", ".");
    console.log(blood("test", "--engine", "vm", ".").out.trim());
    build();
    const made = readFileSync(join(src, "sim.wasm")), same = existsSync(dest) && made.equals(readFileSync(dest));
    if (!has("--check")) writeFileSync(dest, made);
    console.log(`${made.length} bytes, ${same ? "the same as" : "not the same as"} the src/sim.wasm that was here`);
    if (has("--check") && !same) process.exitCode = 1;
  }
} finally { rmSync(box, { recursive: true, force: true }); }
