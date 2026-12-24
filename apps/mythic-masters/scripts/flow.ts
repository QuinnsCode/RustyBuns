// Every word of Mythic Masters beside the screen it shows on, in the order a player meets them, for `bun run flow
// mythic-masters` (here: `bun run cms`, on http://localhost:4705). Each save changes those few characters in
// `content/*.json` or `src/*.ts`; reload the game to see them. The screens and where their buttons lead are cms/steps.ts.
import type { AppFlow } from "../../../packages/cms/src/flow-shapes.ts";
import { NOT_SHOWN, STEPS } from "./cms/steps.ts";

export default {
  title: "Mythic Masters",
  steps: STEPS,
  words: { files: ["index.html", "content/**/*.json", "packs/*/*.json", "src/**/*.ts"], skip: NOT_SHOWN },
  ready: "!!window.mythicMasters",
  setup: "const g = mythicMasters;",
  shots: "mythic-cms",
} satisfies AppFlow;
