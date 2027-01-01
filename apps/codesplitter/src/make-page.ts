// The script /make.html runs (build.ts): opens the game its address names, and `window.maker.state()` says where things stand.
import { openMaker } from "./make.ts";

declare global { interface Window { maker?: Awaited<ReturnType<typeof openMaker>> } }
// Not called "maker": a browser gives an element's id a global of that name, and window.maker would be the empty div until this is done.
const root = document.getElementById("making");
if (root) window.maker = await openMaker(root);
