// The front door's page (door.html): signed in, the Green Room (green-room.ts); signed out or with `?map=1`, the door
// itself (front.ts); with `?menu=1` the level select the owner is trying out (menu.ts, #6879). door.html's head script
// marks the Green Room's visit (`html.green`) before anything paints. Only the one asked for is loaded.
if (new URLSearchParams(location.search).get("menu") === "1") void import("./menu.ts");
else if (document.documentElement.classList.contains("green")) void import("./green-room.ts");
else void import("./front.ts");
