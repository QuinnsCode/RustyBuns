// The script /make.html runs (build.ts): opens the game its address names, and `window.maker.state()` says where things stand.
import { openMaker } from "./make.ts";

declare global { interface Window { maker?: Awaited<ReturnType<typeof openMaker>> } }
const root = document.getElementById("maker");
if (root) window.maker = await openMaker(root);
