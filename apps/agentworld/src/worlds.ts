// Worlds already written, for a person to try before any AI is connected: one click loads one, as an undoable change.
// Each is real 3D (@world/kit and three.js, no model files), so it stands in Agent Galaxy like any land, and each has
// one thing to ask an AI next.
import { HARBOUR_FILES } from "./harbour.ts";
import { LANTERN_FILES } from "./lanterns.ts";
import { LIGHTHOUSE_FILES } from "./lighthouse.ts";
import { ORCHARD_FILES } from "./orchard.ts";
import { REEF_FILES } from "./reef.ts";
import { WINDMILL_FILES } from "./windmills.ts";

export interface Ready { readonly name: string; readonly ask: string; readonly files: Readonly<Record<string, string>> }

export const READY: readonly Ready[] = [
  { name: "Harbour town", ask: "bring a ghost ship in through the drizzle, glowing from inside", files: HARBOUR_FILES },
  { name: "Coral reef", ask: "add a big slow turtle that swims a circle round the reef", files: REEF_FILES },
  { name: "Autumn orchard", ask: "make it winter, with bare trees, falling snow and a frozen pond", files: ORCHARD_FILES },
  { name: "Windmill valley", ask: "add a red hot air balloon that drifts over the valley", files: WINDMILL_FILES },
  { name: "Lantern gate", ask: "add a second ghost by the flag, and two more lanterns to find", files: LANTERN_FILES },
  { name: "Dark lighthouse", ask: "add a third level at the top of the lighthouse, with a sleepy owl to talk to", files: LIGHTHOUSE_FILES },
];
