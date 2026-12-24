// The kit's three.js, served by this app. A sealed frame shares no cache, so each build of a world fetched it from
// esm.sh again: up to 4 s of a 5 s load (#8380). A world still names it by its esm.sh address, and the frame's import
// map (world.ts) sends that address here, so the kit and a world that imports the same address share one three.js.
// scripts/kit-libs.ts makes the files.
export const THREE_URL = "https://esm.sh/three@0.170.0";

export const THREE_PATH = "/lib/three-0.170.0.js", GLTF_PATH = "/lib/three-0.170.0-gltf.js";

/** Each esm.sh address we keep a copy of, and our path for it. The second is what esm.sh's own three add-ons import. */
export const KIT_LIBS: Readonly<Record<string, string>> = {
  [THREE_URL]: THREE_PATH,
  [`${THREE_URL}/es2022/three.mjs`]: THREE_PATH,
  [`${THREE_URL}/examples/jsm/loaders/GLTFLoader.js`]: GLTF_PATH,
};

/** What the files are served with: a sealed frame has no origin, so it may only run a module any origin may read. */
export const LIB_HEADERS = { "Access-Control-Allow-Origin": "*", "Cache-Control": "public, max-age=31536000, immutable" };
