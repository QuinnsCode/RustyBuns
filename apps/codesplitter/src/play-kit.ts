// Builds /play-kit/<name>.js, the parts of @rustybuns/util a game may import from its Play link (play.ts KIT). build.ts and the tests run it.
import { join } from "node:path";
import { KIT } from "./play.ts";

const UTIL = join(import.meta.dir, "../../../packages/util/src"), HERE = join(import.meta.dir, "play-eqosys.ts");

export async function buildPlayKit(outdir: string) {
  // One build for all of them, so what two parts share is one file and one copy of it (a guard's error class, the open palette).
  const names = new Map(KIT.map((k) => [k === "eqosys" ? HERE : join(UTIL, `${k}.ts`), k]));
  const r = await Bun.build({ entrypoints: [...names.keys()], outdir, target: "browser", format: "esm", minify: true, splitting: true, root: join(import.meta.dir, "../../.."),
    naming: { entry: "[name].js", chunk: "kit-[hash].js" } });
  if (!r.success) throw new AggregateError(r.logs, "the play kit didn't build");
  // The stand-in goes by the name of the part it stands in for.
  const from = join(outdir, "play-eqosys.js");
  await Bun.write(join(outdir, "eqosys.js"), Bun.file(from));
  await Bun.file(from).delete();
}
