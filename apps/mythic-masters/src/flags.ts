// What the owner flagged on the fight wall (scripts/matrix.ts): "hodag/light" and why. One guard for the page and the dev server.
import { num, obj, rec, str, type Of } from "@rustybuns/util/guard";

export const Flags = rec(obj({ why: str(400), legs: str(8), at: num(0, 1e14) }), 4000);
export type Flags = Of<typeof Flags>;
