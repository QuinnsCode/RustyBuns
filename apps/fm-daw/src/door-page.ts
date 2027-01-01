// Home (door.html, one page with two names): signed in, the Green Room (green-room.ts) at /green-room; signed out or with
// `?map=1`, the landing page (front.ts) at /; with `?menu=1` the level select the owner is trying out (menu.ts, #6879).
// door.html's head script marks the Green Room's visit (`html.green`) before anything paints. Only the one asked for is loaded.
import { BUILD } from "./build.ts";
import { PAGE, setTitle } from "./page-names.ts";

const green = document.documentElement.classList.contains("green"), page = green ? "green" : "landing";
// whichever address was opened (/door, /door.html, the other one's), the bar ends up with this one's. On the desktop /
// is QDAW, so both stay at /green-room; and an old ?room= belongs to QDAW at / too.
const at = BUILD.on === "desktop" || new URLSearchParams(location.search).has("room") ? PAGE.green.at : PAGE[page].at;
if (location.pathname !== at) history.replaceState(history.state, "", at + location.search + location.hash);
setTitle(page);
if (new URLSearchParams(location.search).get("menu") === "1") void import("./menu.ts");
else if (green) void import("./green-room.ts");
else void import("./front.ts");
