// The front door's page (door.html): the door itself (front.ts), or with `?menu=1` the level select the owner is trying
// out (menu.ts, #6879). Only the one asked for is loaded.
if (new URLSearchParams(location.search).get("menu") === "1") void import("./menu.ts");
else void import("./front.ts");
