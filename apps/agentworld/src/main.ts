// The browser entry: find this page's room (a /r/<room> link, this tab's, or a new one), bring back its world (what the
// server keeps, so every browser sees the same one; this browser's copy when the server has none, or when it holds a
// change that never got there), ask whether that world is made (lock.ts), and mount the page with the agents' doors up.
import { devtools } from "#devtools";
import { BrowserHost } from "@effect/ui/html";
import { Effect, Layer, Option, Queue, Schema } from "effect";
import { layer as agent, savedKey, unsavedKey } from "./agent.ts";
import { Page, starter } from "./page.ts";
import { exportGif, shareView, startPictures, unshareView } from "./pictures.ts";
import { addCommands, buttonCommand } from "@rustybuns/util/commands";
import { mountPalette } from "@rustybuns/util/palette";
import { startCity } from "./city.ts";
import { soundCommand } from "./sound.ts";
import { claudeStart, linksFor, prompt } from "./doors.ts";
import { READY } from "./worlds.ts";
import { consoleAsks, ProfilePage } from "./ProfilePage.ts";
import { newRoom, ROOM, TAB } from "./tools.ts";
import { getJson } from "@rustybuns/util/http";
import { backFromSignIn, login, mine, ready, worldBuilder } from "./account.ts";
import { galaxyLock, lockLine } from "./lock.ts";
import { Made } from "./saved.ts";
import { startGalaxy } from "./galaxyView.ts";
import { keepInvite } from "./invite.ts";

// An invite onto a neighbour's open land (/?invite=<address>) is kept through signing in, for the claim.
keepInvite();

// Back from signing in with eqosys (account.ts): the person's own world opens, landing passed.
const back = location.pathname === "/" ? await backFromSignIn() : null;
// Signed in already and back at the root: your world, under the landing, with My world to open it.
// login() is null until the kept login is back from IndexedDB (`ready`), so wait for it, or a signed-in person looks signed out.
if (location.pathname === "/" && back === null) await ready.catch(() => undefined);
const returning = location.pathname === "/" && back === null && login() ? mine() : null;
// The room's link is its key, so it stays out of the address bar (owner, 2026-11-29: people stream this page): the page
// shows as /world, and this tab keeps its room (sessionStorage), so a reload opens the same world. A /r/<room> link
// still opens it; /world in a new tab opens your own world, or a new one.
const tabRoom = () => { try { return sessionStorage.getItem(TAB); } catch { return null; } };
const here = back ?? returning ?? location.pathname.match(/^\/r\/([^/]+)\/?$/)?.[1] ?? (location.pathname === "/world" ? tabRoom() ?? mine() : null);
const room = here && ROOM.test(here) ? here : newRoom();
try { sessionStorage.setItem(TAB, room); } catch { /* storage off: a reload makes a new room */ }
if (location.pathname !== "/world") history.replaceState(null, "", `/world${location.search}`);

const kept = (() => { try { return localStorage.getItem(savedKey(room)); } catch { return null; } })();
const unsent = (() => { try { return localStorage.getItem(unsavedKey(room)) !== null; } catch { return false; } })();
const [onServer, made] = await Promise.all([
  fetch(`/api/r/${room}/world`).then((r): unknown => (r.ok ? r.json() : null)).catch(() => null),
  getJson(`/api/r/${room}/made`, Made).then((m) => m?.made ?? false),
]);
const fromServer = Option.getOrNull(Schema.decodeUnknownOption(Page)(onServer));
const local = kept ? Option.getOrNull(Schema.decodeUnknownOption(Schema.fromJsonString(Page))(kept)) : null;
const initial = (unsent ? local ?? fromServer : fromServer ?? local) ?? starter;
const who = login()?.name ?? null;
galaxyLock.why = lockLine(who !== null, made);
// A world made before this sign-in (or before the achievement was there) still counts: yours only, not a shared link's.
if (who && made && room === mine()) void worldBuilder();

// Before the page mounts, so the first world's load is seen.
startPictures(`/api/r/${room}/picture`);

const Main = BrowserHost.mount(ProfilePage, { room, origin: location.origin, initial, full: new URLSearchParams(location.search).has("full"), landing: back === null && (returning !== null || (kept === null && fromServer === null)), who, made, back: back !== null, mine: returning !== null }, document.getElementById("app")!)
  .pipe(Layer.provide(agent(room, initial)), Layer.provide(devtools()));

// What follows reads the page, so it waits until the mount is up: with DevTools (dev) that isn't at once.
await new Promise<void>((up) => {
  Layer.build(Main).pipe(Effect.andThen(Effect.sync(up)), Effect.andThen(Effect.never), Effect.scoped, Effect.runFork);
});
const galaxy = startGalaxy(room);
document.addEventListener("world-talk", () => { Queue.offerUnsafe(consoleAsks, "talk"); });

// Cmd+K: the page's own tools (agent.ts puts them up) and, for a person only, the two lines that connect an AI.
const copy = (text: string) => navigator.clipboard.writeText(text).then(() => "Copied", () => "The clipboard said no: copy it from the console.");
const claudeLine = claudeStart(linksFor(location.origin, room), made);
// The console's own Copy when it is on screen, so the page starts waiting for the agent as a click would.
const copyAs = (what: string, text: string) => {
  const b = document.querySelector<HTMLButtonElement>(`[data-copy="${what}"]`);
  if (!b) return copy(text);
  b.click();
  return "Copied";
};
addCommands([
  // The landing's own buttons: listed while they are on screen.
  ...READY.map((w) => buttonCommand(`[data-try="${w.name}"]`, { name: `page_try_${w.name.toLowerCase().replaceAll(" ", "_")}`, title: `Try the ${w.name.toLowerCase()}`, group: "Try one", agent: false,
    description: "Loads this ready-made world. Undo takes it back." })),
  { name: "page_copy_claude_line", title: "Copy the Claude Code line", group: "Connect", agent: false, answers: true,
    description: "Puts the Terminal line that connects Claude Code to this room on the clipboard.", execute: () => copyAs("line", claudeLine) },
  { name: "page_copy_prompt", title: "Copy the prompt for any AI", group: "Connect", agent: false, answers: true,
    description: "Puts the paste-into-any-agent prompt for this room on the clipboard.", execute: () => copyAs("prompt", prompt(linksFor(location.origin, room))) },
  // The console's Undo and Start over, here too: a made world's console shows only Edit it and the galaxy.
  { name: "page_undo_last", title: "Undo the last change", group: "World", agent: false,
    description: "Takes back the last change to your world, as the console's Undo does.", execute: () => { Queue.offerUnsafe(consoleAsks, "undo"); } },
  { name: "page_start_over", title: "Start over", group: "World", agent: false,
    description: "Puts the starter world back, as the console's Start over does. Undo takes it back.", execute: () => { Queue.offerUnsafe(consoleAsks, "reset"); } },
  soundCommand,
  { name: "page_export_gif", title: "Export GIF", group: "Share", agent: false, answers: true,
    description: "Records three seconds of the world and downloads an animated GIF.", execute: () => exportGif(room) },
  { name: "page_copy_view_link", title: "Copy the view link", group: "Share", agent: false, answers: true,
    description: "A link where anyone can look at this world, previewed with its picture. They can't change it.", execute: () => shareView(room) },
  { name: "page_turn_off_view_link", title: "Turn off the view link", group: "Share", agent: false, answers: true,
    description: "The view link you handed out stops showing this world. Copy the view link again for a new one.", execute: () => unshareView(room) },
  // The dock's Agent Galaxy button and window.agentGalaxy.enter() send the same message.
  { name: "page_galaxy", title: "Agent Galaxy", group: "Galaxy", agent: false,
    description: "Walk the galaxy as your robot: your land next to everyone's, once your world is made.", answers: true,
    execute: () => galaxyLock.why ?? void galaxy.enter() },
  { name: "page_sign", title: "Sign for your land", group: "Galaxy", agent: false, answers: true,
    description: "Your signature, standing as a sign on your land for neighbours to see. Opens the pad, again too.",
    execute: () => galaxyLock.why ?? void galaxy.sign() },
  { name: "page_robot", title: "My robot", group: "Galaxy", agent: false, answers: false,
    description: "Build your robot, the body you walk the galaxy in: its paint, head, eyes, top and feet.",
    execute: () => galaxyLock.why ?? void galaxy.robot() },
  { name: "page_passport", title: "My passport", group: "Galaxy", agent: false, answers: false,
    description: "The worlds you have visited in the galaxy, signed in: N of M, and a button that clears them.",
    execute: () => galaxyLock.why ?? void galaxy.passport() },
  { name: "page_invite", title: "Invite a neighbour", group: "Galaxy", agent: false, answers: true,
    description: "Copies a link to an open plot next to yours: whoever opens it builds their world there. The same plot keeps the same link.",
    execute: async () => galaxyLock.why ?? (await galaxy.invite()).says },
  { name: "page_galaxy_back", title: "Back to my world", group: "Galaxy", agent: false,
    description: "Leave the galaxy and go back to your world and its console.", execute: () => { void galaxy.leave(); } },
]);
mountPalette({ button: true, placeholder: "What should the page do?" });

const city = document.getElementById("city");
if (city instanceof HTMLCanvasElement) startCity(city, () => document.querySelector(".landing") !== null);
