// The film ships in full are about 190 MB of corners and 84 MB of tiles. A phone closes a page that holds so much, and a
// machine with no graphics chip, drawing in software, stands still for most of a minute over the first frame. For those two
// only the ships' plainer level is built, the tiles are a quarter as wide, and the ships go when the film does. Everywhere
// else they are whole.
import { sniffMachine } from "@rustybuns/util/quality";

const SOFTWARE = /swiftshader|llvmpipe|softpipe|microsoft basic render/i;
let light = false, soft = false;
/** Whether this page builds the light ones. */
export const lean = (): boolean => light;
/** Whether it draws in software: a full-size frame of these ships takes it seconds, and what comes after waits behind it. */
export const software = (): boolean => soft;
/** Settles it, before any ship is built, from the canvas the film is drawn on: a new one would cost seconds in software. */
export function measure(canvas: HTMLCanvasElement) { const { phone, gpu } = sniffMachine(canvas); soft = SOFTWARE.test(gpu); light = !!phone || soft; }
