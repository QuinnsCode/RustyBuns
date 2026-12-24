// eqosys as the screens a person walks through, for `bun run flow eqosys`: a stranger at the front door, then the same
// person with an account. The signed-in pictures share one new account made on the dev server (`MEMBER`), so they show
// what somebody sees on their first day. The first three were found by `bun run flow eqosys --find`.
import { DEVICES, type AppFlow, type Pose } from "../../../packages/cms/src/flow-shapes.ts";

const MEMBER = { path: "/privacy", js: `
  const made = await fetch("/do/signup", { method: "POST", body: new URLSearchParams({ name: "Robin", email: "flow-" + crypto.randomUUID() + "@example.com", password: "a-long-enough-one" }) });
  if (!made.ok || made.url.includes("e=")) throw new Error("no account was made: " + made.status + " " + made.url);` };
/** The sky turns from day to night every six minutes: every picture is taken in the same daylight. */
const day = (path: string) => `${path}${path.includes("?") ? "&" : "?"}at=0.2`;
const member = (path: string): Pose => ({ path: day(path), before: MEMBER });

const TABS = [{ say: "Home", id: "home" }, { say: "Trophies", id: "trophies" }, { say: "Friends", id: "friends" }, { say: "Studio", id: "studio" }, { say: "Me", id: "me" }];
const others = (id: string) => TABS.filter((t) => t.id !== id);
const OUT = "Signed out", IN = "Your account", MORE = "Further in";

export default {
  title: "eqosys",
  devices: [DEVICES.desktop, DEVICES.tablet, DEVICES.phone, DEVICES.small],
  words: { files: ["content/first-screen.json", "src/cards.json"] },
  steps: [
    { id: "front", part: OUT, name: "The front door", why: "A stranger follows a link here. What is this, and can I play something without an account?", from: ["content/first-screen.json#home"],
      shot: { path: day("/login") }, to: [{ say: "Make my account", id: "home" }, { say: "Already have one? Sign in", id: "sign-in" }, { say: "Privacy", id: "privacy" }] },
    { id: "sign-in", part: OUT, name: "Sign in", why: "You have been here before.", from: ["content/first-screen.json#login"],
      shot: { path: day("/login"), js: 'press("Sign in");' }, to: [{ say: "Sign in", id: "home" }, { say: "New here? Make an account", id: "front" }, { say: "Privacy", id: "privacy" }] },
    { id: "shop", part: OUT, name: "A game's page, signed out", why: "Someone sent you a link to one game. It reads like a shop page.",
      shot: { path: day("/app/park-hide-seek") }, to: [{ say: "Play it", id: "came-for" }, { say: "Library", id: "front" }] },
    { id: "came-for", part: OUT, name: "Sign up to play that game", why: "You pressed Play. The form names the game you came for.",
      shot: { path: day("/login"), before: { path: "/app/park-hide-seek/signin", js: "" } }, to: [{ say: "Make my account", id: "game" }] },
    { id: "privacy", part: OUT, name: "Privacy", why: "What is kept, why, and for how long.", shot: { path: "/privacy" }, to: [{ say: "Delete your account", id: "delete" }] },
    { id: "lost", part: OUT, name: "No such page", why: "An old or mistyped link.", shot: { path: "/nothing-here" }, to: [{ say: "eqosys", id: "front" }] },

    { id: "home", part: IN, name: "Home", why: "Every app, with your spaces and friends beside them.", from: ["src/cards.json"],
      shot: member("/"), to: [...others("home"), { say: "A game's card", id: "game" }, { say: "Make or join a space", id: "spaces" }, { say: "Want to make an app?", id: "new-game" }] },
    { id: "trophies", part: IN, name: "Trophies", why: "What you have won, in every app.", shot: member("/?tab=achievements"), to: others("trophies") },
    { id: "friends", part: IN, name: "Friends", why: "The same friends in every app. Empty on day one.", shot: member("/?tab=friends"), to: others("friends") },
    { id: "studio", part: IN, name: "Studio", why: "Where you make games of your own.", shot: member("/?tab=studio"), to: [...others("studio"), { say: "New game", id: "new-game" }] },
    { id: "me", part: IN, name: "Me", why: "Your character, how you sign in, and your data.", shot: member("/?tab=account"),
      to: [...others("me"), { say: "Your events", id: "events" }, { say: "What and why", id: "privacy" }, { say: "Remove my account", id: "delete" }] },

    { id: "game", part: MORE, name: "A game's page", why: "Play it, and see your saves and trophies in it.", shot: member("/app/park-hide-seek"), to: [{ say: "Library", id: "home" }] },
    { id: "spaces", part: MORE, name: "Spaces", why: "Groups that last, with rooms to talk in.", shot: member("/spaces"), to: [{ say: "Home", id: "home" }] },
    { id: "new-game", part: MORE, name: "Start a game", why: "The Studio with its form open.", shot: member("/?tab=studio&new=1"), to: others("studio") },
    { id: "character", part: MORE, name: "Make your character", why: "Offered once, right after you join from a game.", shot: member("/?tab=account&new=1"), to: others("me") },
    { id: "events", part: MORE, name: "Your events", why: "Make one, share its page and see who is coming.", shot: member("/events"), to: [{ say: "Home", id: "home" }] },
    { id: "delete", part: MORE, name: "Remove my account", why: "The way out. It has to be plain about what goes.", shot: member("/delete"), to: [{ say: "Keep it", id: "me" }, { say: "Delete", id: "deleted" }] },
    { id: "deleted", part: MORE, name: "Your account is gone", why: "The last thing eqosys says to you.", shot: { path: "/deleted" }, to: [{ say: "eqosys", id: "front" }] },
  ],
} satisfies AppFlow;
