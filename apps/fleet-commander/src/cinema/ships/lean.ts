// A phone closes a page that holds too much. The film ships in full are about 190 MB of corners and 84 MB of tiles, so on a
// phone only their plainer level is built, the tiles are a quarter as wide, and the ships go when the film does. A phone's
// picture is so small that the full level shows next to nothing more. Everywhere else they are whole.
import { sniffMachine } from "@rustybuns/util/quality";

let phone: boolean | undefined;
/** Whether this page builds the light ones: asked once, the same answer for as long as it is open. */
export const lean = (): boolean => (phone ??= sniffMachine().phone ?? false);
