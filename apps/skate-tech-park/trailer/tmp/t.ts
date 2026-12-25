import { level as lvl } from "../../test/parks.ts";
let a = performance.now(); const l = await lvl("arches"); console.log("build", performance.now() - a, l.pieces.length, l.rails.length);
a = performance.now(); for (let i = 0; i < 20000; i++) l.height(Math.sin(i) * 400, Math.cos(i * 3) * 400); console.log("20k heights", performance.now() - a);
process.exit(0);
