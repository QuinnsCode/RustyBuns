// The files of src/kitLibs.ts, from the pinned `three-kit` package (three.js 0.170.0). The dev server serves them from
// memory; run as a script (`bun run build`) it writes them into dist/ui, with the _headers file Cloudflare serves them by.
import { join } from "node:path";
import { GLTF_PATH, LIB_HEADERS, THREE_PATH, THREE_URL } from "../src/kitLibs.ts";

/** Each path and its JavaScript. */
export async function kitLibs(): Promise<Record<string, string>> {
  const three = await Bun.file(join(import.meta.dir, "../node_modules/three-kit/build/three.module.min.js")).text();
  // GLTFLoader with its helpers in one file. Its `three` stays an import, by the address the frame's map sends to ours.
  const built = await Bun.build({ entrypoints: [Bun.resolveSync("three-kit/examples/jsm/loaders/GLTFLoader.js", import.meta.dir)], external: ["three"], minify: true });
  const gltf = (await built.outputs[0]!.text()).replace(/from\s*"three"/g, `from"${THREE_URL}"`);
  if (!gltf.includes(THREE_URL)) throw new Error("GLTFLoader no longer imports three by name");
  return { [THREE_PATH]: three, [GLTF_PATH]: gltf };
}

if (import.meta.main) {
  const out = join(import.meta.dir, "../dist/ui");
  for (const [path, text] of Object.entries(await kitLibs())) await Bun.write(join(out, path), text);
  await Bun.write(join(out, "_headers"), `/lib/*\n${Object.entries(LIB_HEADERS).map(([k, v]) => `  ${k}: ${v}\n`).join("")}`);
}
