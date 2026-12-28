// Mythic Masters as a player walks through it: every screen in the order they meet it, where its buttons lead, how to
// stand on it for a picture, and where its words are written (`file#path`, `*` for anything; see scripts/flow/lines.ts for paths).
// A path takes everything under it; a `!` at the end takes only itself. The first screen to ask for a line gets it. Whatever no screen asks for lands in "Words nobody placed" at the end,
// so a new line shows up here on its own.
import type { Step } from "../../../../packages/cms/src/flow-shapes.ts";
import believers from "../../content/believers.json";
import { REGIONS } from "../../src/regions.ts";
import { ROSTER } from "../../src/roster.ts";

const book = (...ids: string[]) => ids.map((id) => `content/book.json#${id}`);
const main = (...names: string[]) => names.map((n) => `src/main.ts#${n}`);
const view = (...names: string[]) => names.map((n) => `src/world/view.ts#worldView/${n}`);

const WORLD = "/?world=1&a=squonk";
const CALM = "g.world.peace(true); g.director.cut(); g.guides(false); g.world.setHour(11); ";
const at = (n: number, k: number, js = "", settle = 6000) => ({ path: WORLD, js: `${CALM}g.journey.goTo(${n}, ${k}); await wait(1500); g.director.cut(); ${js}`, settle });
const tab = (t: string, js = "") => ({ path: WORLD, js: `${CALM}g.journey.journal(true); await wait(1200); g.journey.tab("${t}"); ${js}`, settle: 1800 });
const FIGHT = `${CALM}g.journey.fight("wild", 0); await wait(3500); g.director.cut(); await wait(2500); `;

const START: Step[] = [
  { id: "title", part: "The first ten minutes", name: "The title page", why: "The first thing anyone sees. What is this, and what do I press?",
    from: ["content/landing.json#title", "src/demand.ts#menuLineOf", "index.html#title", ...main("retitle")], shot: { path: "/", settle: 3500 },
    to: [{ say: "Start New Game", id: "saucer" }, { say: "Continue", id: "arrive" }, { say: "Fight a friend", id: "friends" }, { say: "Versus", id: "versus" }, { say: "The cog", id: "settings" }] },
  { id: "saucer", part: "The first ten minutes", name: "Tape 1: the saucer and the pines", why: "Right after Start New Game. A short film: the greys give you the Book.",
    from: ["content/intro.json", ...main("startOpening"), "src/saucer/things.ts#orderForm", "src/saucer/things.ts#receipt", "index.html#cine"], shot: { path: "/?scene=abduction&t=8", settle: 5000 },
    to: [{ say: "The film ends, or any key", id: "first-talk" }] },
  { id: "first-talk", part: "The first ten minutes", name: "The Book speaks for the first time", why: "It lands on your chest and explains itself. You pick what to say back.",
    from: [...book("open"), ...main("drawTalk")], shot: { path: "/", js: "document.getElementById('newGame').click(); await wait(2500); g.director.cut(); await wait(3000);", settle: 1500 },
    to: [{ say: "Any reply", id: "pick" }] },
  { id: "pick", part: "The first ten minutes", name: "Take three of the Book's five", why: "The first real choice.",
    from: ["content/landing.json#starters", "src/spar.ts", "index.html#starters", ...main("showStarters"), "src/journey.ts#BOOK_PAGE", "src/journey.ts#OLD_PAGE"],
    shot: { path: "/", js: "document.getElementById('newGame').click(); await wait(2500); g.director.cut(); for (let i = 0; i < 14 && document.getElementById('starters').hidden; i++) { await wait(900); const t = g.book.state().open; if (!t) continue; if (t.said === null && t.page < t.lead.length) g.book.turn(); else if (t.said === null) g.book.answer(t.replies[0].id); else g.book.close(); }", settle: 3000 },
    to: [{ say: "Venture forth", id: "arrive" }] },
  { id: "arrive", part: "The first ten minutes", name: "You arrive in the world", why: "Boots on the ground, with a dashed trail ahead. Everything the walking screen can say.",
    from: ["content/landing.json#world", ...main("world/arrived", "whereNow", "drawHints", "moveCard"), ...view("arrive", "say", "drawWhere", "drawTag"), "index.html#worldHud", "content/next.json#next", "content/next.json#recap", "src/next.ts", ...view("enterCave", "startShot", "update", "overlook"), "src/director.ts"],
    shot: { path: WORLD, js: CALM, settle: 6000 },
    to: [{ say: "Tab, or the Book", id: "book-journal" }, { say: "M, or the map", id: "map" }, { say: "Keep walking", id: "chatter" }, { say: "Walk into a wild one", id: "gap" }, { say: "Rest at a fire", id: "fire" }, { say: "The first town", id: "region-1" }] },
  { id: "guide-travel", part: "The first ten minutes", name: "Guide cards: travel and play", why: "Small lessons, one at a time, the first time each one matters.",
    from: ["content/guides.json#tracks/travel", "content/guides.json#tracks/travel", "content/guides.json#tracks/play", "content/guides.json#tracks/play", ...main("showGuide")],
    shot: { path: WORLD, js: "g.world.peace(true); g.world.setHour(11); g.director.cut(); g.guides(true); await wait(4000); g.director.cut();", settle: 4000 },
    to: [{ say: "Got it", id: "arrive" }] },
  { id: "map", part: "The first ten minutes", name: "The map", why: "Where am I, what is open, what opens the next piece?",
    from: [...view("whatOpens", "0", "1", "2", "3"), "src/world/view.ts#TIER", "src/world/view.ts#worldView!"], shot: at(1, 0, "await wait(3000); document.querySelector('#worldHud .map').click(); await wait(900); document.querySelector('#worldHud .map').click();", 2500),
    to: [{ say: "Close the map", id: "arrive" }] },
  { id: "chatter", part: "The first ten minutes", name: "The Book mutters as you walk", why: "Nobody asked it. It speaks up every so often on the trail.",
    from: ["content/chatter.json", "src/told.ts", "content/tape.json#pineBarrensTrail", "content/tape.json#lookout", "content/trail-life.json"], shot: at(1, 1),
    to: [{ say: "A wild one ahead", id: "gap" }, { say: "It gets dark", id: "night" }] },
  { id: "gap", part: "The first ten minutes", name: "The Book weighs a fight", why: "Just before it starts: how their level sits against yours.",
    from: ["src/gap.ts#gapLine", "src/gap.ts#gapTag", ...main("fightTrip", "wildOne"), "src/journey.ts#atLevel"], shot: { path: WORLD, js: `${CALM}g.journey.fight("wild", 0); await wait(3000); g.director.cut();`, settle: 700 },
    to: [{ say: "It begins", id: "fight" }] },
  { id: "fight", part: "The first ten minutes", name: "In a fight", why: "Health, stamina, the buttons, and lessons while things bite you.",
    from: ["content/guides.json#tracks/combat", "content/guides.json#tracks/combat", ...main("coach", "bindView", "inkWord"), "src/hud/skins/00-classic.ts", "src/hud/skin.ts", "src/ink.ts#signs", "src/ink.ts#inkFirst", "src/ink.ts#inkLine", "content/tape.json#gags", "src/controls.ts#TOUCH_BUTTONS"], shot: { path: WORLD, js: FIGHT, settle: 600 },
    to: [{ say: "Wear it down, press bind", id: "bind" }, { say: "You win", id: "won" }, { say: "You lose", id: "lost" }, { say: "Pause", id: "settings" }] },
  { id: "bind", part: "The first ten minutes", name: "Trace its sign to bind it", why: "The Book opens over the fight and you draw.",
    from: [...main("castAt"), "index.html#cast"], shot: { path: WORLD, js: `${FIGHT}g.journey.wear(0.08); await wait(300); g.journey.cast();`, settle: 2200 },
    to: [{ say: "It holds", id: "bound" }, { say: "It tears free", id: "fight" }, { say: "Shut the Book", id: "fight" }] },
  { id: "bound", part: "The first ten minutes", name: "You caught one", why: "The payoff. The page it is written on.",
    from: [...main("captured", "ended"), "src/compendium.ts#captureSheet", "src/journey.ts#boundLine", "content/tape.json#bound", "src/casefile.ts#identified", "src/casefile.ts#identified", "src/casefile.ts#FIGURED", "src/casefile.ts#GARY_FILED", "src/casefile.ts#NARRATOR_FILED", ...book("bind-first", "bind-looked", "bind-eager")],
    shot: { path: WORLD, js: `${FIGHT}g.journey.wear(0.05); g.journey.bind(true); await wait(5000); g.director.cut();`, settle: 2500 },
    to: [{ say: "Back to the world", id: "arrive" }] },
  { id: "won", part: "The first ten minutes", name: "You won", why: "What you got, and what the Book thinks of it.",
    from: [...main("tripOver", "finish"), "src/demand.ts#reactionOf", "src/demand.ts#worldLineOf", "src/demand.ts#demandOf", "src/demand.ts#LOOKS", "content/tape.json#won", "index.html#result"],
    shot: { path: WORLD, js: `${FIGHT}g.fall(1); await wait(5000); g.director.cut();`, settle: 2000 }, to: [{ say: "Back to the world", id: "arrive" }] },
  { id: "lost", part: "The first ten minutes", name: "You lost", why: "The most fragile moment. Do they know what to do next?",
    from: ["content/tape.json#lost", ...book("downed-first", "loss-first", "downed-asked", "downed-plan")],
    shot: { path: WORLD, js: `${FIGHT}g.fall(0); await wait(5000); g.director.cut();`, settle: 2000 }, to: [{ say: "Send in the next", id: "fight" }, { say: "Run back", id: "arrive" }] },
  { id: "fire", part: "The first ten minutes", name: "The first campfire", why: "Rest, save, heal, sleep. The Book gets chatty here.",
    from: [...main("world/places", "world/forage", "world/titans"), ...book("fire-1", "fire-2", "fire-3")], shot: { path: WORLD, js: `${CALM}await wait(5000); g.director.cut(); await wait(500); g.book.say("campfire", {});`, settle: 2500 },
    to: [{ say: "Read the Book", id: "book-lineup" }, { say: "Walk on", id: "arrive" }] },
  { id: "night", part: "The first ten minutes", name: "Night falls", why: "Stay on the lights. Gary walks with you, for a while.",
    from: view("walkGary", "roam", "roam", "drawDread").concat(["src/world/towns.ts"]), shot: { path: WORLD, js: `g.world.peace(true); g.director.cut(); g.guides(false); g.journey.goTo(1, 2); g.world.setHour(23); await wait(1500); g.director.cut();`, settle: 6000 },
    to: [{ say: "Reach a fire", id: "fire" }] },
];

const CHAPTERS: Step[] = [
  { id: "book-journal", name: "Journal", why: "What we are doing, in five kinds, and what happened.", shot: tab("journal"), from: ["content/quests.json", ...main("journalPage", "TABS", "bookTitle", "calm", "buzz"), "src/happenings.ts", "src/demand.ts#pageLineOf", "src/demand.ts#SIGNATURE", "index.html#journal", "src/journey.ts#bookSays", "src/dial.ts"] },
  { id: "book-lineup", name: "Line-up", why: "Who fights for you, who rests, who to let go.", shot: tab("lineup"), from: [...main("letGo", "drawJournal/rests"), "content/next.json#cryptids", "content/next.json#uses", "content/next.json#ownUses", "src/main.ts#drawJournal"] },
  { id: "book-bestiary", name: "Bestiary", why: "Every cryptid, met or not.", shot: tab("bestiary"), from: ["src/compendium.ts#entry", "src/compendium.ts#cardOf", "src/compendium.ts#marginOf", "src/ornaments.ts#GUESSES"] },
  { id: "book-folio", name: "One beast's page", why: "Open one from the Bestiary: its tale, stats and moves.", shot: tab("bestiary", 'g.journey.folio("squonk");'), from: ["src/compendium.ts#folio", "src/compendium.ts#STAT_SAYS", "src/moveline.ts", "src/lore/papers.ts"] },
  { id: "book-binding", name: "Binding", why: "The signs, and a place to practise them.", shot: tab("binding"), from: main("bindingPage", "practice") },
  { id: "book-regions", name: "Regions", why: "The world on a page, and which pages you have written.", shot: tab("regions"), from: [...main("pagesOf", "drawLore", "TIER_NOTE"), "src/compendium.ts#regionChart", "src/compendium.ts#CHART", "src/compendium.ts#when"] },
  { id: "book-factions", name: "Factions", why: "The three groups following you.", shot: tab("factions"), from: ["src/factions/ledger.ts*", "src/compendium.ts#societyTokens"] },
  { id: "book-guides", name: "Guides", why: "Every lesson again.", shot: tab("guides"), from: main("guidesPage") },
  { id: "book-settings", name: "Settings chapter", why: "The way to the cog and the field chart from inside the Book.", shot: tab("settings"), from: main("settingsPage"), to: [{ say: "Open the settings", id: "settings" }, { say: "Open the chart", id: "chart" }] },
].map((s) => ({ part: "Inside the Book", ...s, to: s.to ?? [] }));
CHAPTERS[0]!.to = [...CHAPTERS.slice(1).flatMap((s) => (s.id === "book-folio" ? [] : [{ say: s.name, id: s.id }])), { say: "Shut the Book", id: "arrive" }];
CHAPTERS[2]!.to = [{ say: "Tap a beast", id: "book-folio" }];
CHAPTERS.push(
  { id: "chart", part: "Inside the Book", name: "The field chart", why: "Fire beats what? Asked and answered.", shot: { path: "/", js: 'g.chart.open(); g.chart.ask(["ember"], ["tide"]);', settle: 1200 }, from: ["src/fieldchart.ts", "src/fields.ts"], to: [] },
  { id: "settings", part: "Inside the Book", name: "Settings, the cog", why: "Keys, sound, picture, account.", shot: { path: "/", js: "await wait(4500); g.settings(true);", settle: 1500 }, from: [...main("controls", "controls", "presetRow", "layoutRows", "huePicker", "accountPane"), "src/demand.ts#settingsLineOf", "src/binds.ts", "src/controls.ts", "src/display.ts"], to: [] });

const society = ["salt-and-ember", "bell-founders", "ice-cutters", "wild-comb", "ship-graveyards", "long-shadow", "lamp-oil", "unmarked-trains", "salt-line"];
const LEADER = ["pines", "hollows", "north", "rainforest", "lake", "desert", "bayou", "ozarks", "valley"];
const MYTHIC: Record<number, string> = { 5: "champ", 6: "desert", 7: "bayou", 8: "ozarks", 9: "valley" };
/** One region, in walking order: its stones, city, town, signs, hidden society, cave, dungeon, high road and tapes. */
const COUNTRY: Step[] = REGIONS.slice(0, 9).flatMap((g, i): Step[] => {
  const n = g.n, b = believers.groups.find((x) => x.n === n)?.id, part = `${n}. ${g.name}`;
  return [
    { id: `region-${n}`, part, name: `${g.name}: the trail`, why: "The twelve stones in order, each with its page, then the climb off to the side.", shot: at(n, 3),
      from: [...(n === 1 ? ["src/journey.ts#PINE_BARRENS", "src/world/pines.ts"] : [`src/sections.ts#HAND/${g.id}`]), `content/high-roads.json#tops/${n}`, `src/world/highroad.ts#SPECS/${n}`],
      to: [{ say: "The city", id: `city-${n}` }, { say: "The case", id: `case-${n}` }, { say: "A fire with company", id: `believers-${n}` }, { say: "A found tape", id: `tapes-${n}` }, { say: "The hidden door", id: `society-${n}` }, { say: "The lair", id: `lock-${n}` }, ...(n < 9 ? [{ say: "The road on", id: `region-${n + 1}` }] : [])] },
    { id: `city-${n}`, part, name: `${g.name}: the city and the town`, why: "Everyone you can talk to, by day and by night.", shot: at(n, 0, `await wait(1500); g.world.enterCity(${n});`, 5000), from: [`content/cities.json#cities/${n}`, `content/towns.json#kits/${n}`], to: [{ say: "They know something", id: `case-${n}` }, { say: "Leave", id: `region-${n}` }] },
    { id: `case-${n}`, part, name: `${g.name}: the case`, why: "What is it, when does it walk, where does it sleep? The clues and the wrong turns.", from: [...(n === 1 ? ["src/case-desk.ts", "src/cases.ts"] : []), `content/cases/${g.id}.json`], to: [{ say: "Solved", id: `lock-${n}` }] },
    { id: `believers-${n}`, part, name: `${g.name}: company at the fire`, why: "A friendly crowd with one odd idea.", shot: b ? at(n, 0, `await wait(1000); g.believers.sit("${b}");`, 2500) : undefined, from: b ? [`content/believers.json#groups/${b}`] : [], to: [{ say: "Go on", id: `region-${n}` }] },
    { id: `society-${n}`, part, name: `${g.name}: the hidden society`, why: "A small door, a puzzle, three people and an errand.", from: [`content/society-${society[i]}.json`, ...(n === 1 ? ["src/world/lodges.ts"] : [])], to: [{ say: "The next society", id: `society-${n % 9 + 1}` }] },
    { id: `lock-${n}`, part, name: `${g.name}: the dungeon and the leader`, why: "The rooms under the lair, then the one at the end of the trail.", shot: at(n, 0, `await wait(1500); g.world.enterLock(${n}); await wait(1500); g.director.cut();`, 5000), from: [...(n === 1 ? ["content/locks.json#rude", "content/locks.json#passed", ...view("enterLock")] : []), `content/locks.json#locks/${n}`, `src/world/caves.ts#THEMES/${n}`, `src/pockets.ts#POCKETS/${g.id}*`, ...book(`leader-${LEADER[i]}`, `mythic-${MYTHIC[n] ?? "none"}`)], to: [{ say: "Beat it", id: "won" }] },
    { id: `tapes-${n}`, part, name: `${g.name}: found tapes and the legend`, why: "Tapes on stumps, and the region's page of old stories.", from: [...(n === 1 ? ["src/world/poi.ts", "src/world/caves.ts#layout"] : []), `src/world/tapes.ts#TAPES/${g.id}`, `src/lore.ts#LORE/${g.id}`], to: [{ say: "Tape ends", id: `region-${n}` }] },
  ];
});

const factions = (["office", "institute", "lamplighters"] as const).map((f): Step => ({ id: `faction-${f}`, part: "Who you meet on the road", name: { office: "The Office", institute: "The Institute", lamplighters: "The Lamplighters" }[f], why: "Everyone in this faction, at every mood, before and after a fight.",
  shot: at(1, 2, `await wait(800); g.factions.approach("${f}");`, 2500), from: [`content/faction-${f}.json`], to: [{ say: "Fight their team", id: "fight" }, { say: "Walk on", id: "arrive" }] }));

const MEETINGS: Step[] = [
  { id: "talks", name: "The rest of the Book's talks", why: "After binds, losses, streaks, fires, bosses and stones. Your replies too.", shot: { path: WORLD, js: `${CALM}await wait(5000); g.director.cut(); await wait(500); g.book.say("streak", { n: 3 });`, settle: 2500 }, from: ["content/book.json", "src/book.ts"], to: [{ say: "Any reply", id: "arrive" }] },
  { id: "road", name: "Strangers on the road", why: "Pedlars, hikers, ringing phones. Each one offers you a choice.", shot: at(1, 1, 'await wait(800); g.road.meet("pedlar");', 2500), from: ["content/chance.json", ...main("faceMeeting", "drawSheet", "answerSheet")], to: [{ say: "Walk on", id: "arrive" }] },
  { id: "evenings", name: "Evenings beside the trail", why: "Small stories you play from start to end: a watch, a flood, a feud, a fair, a canoe.", shot: at(1, 6, 'await wait(800); g.evenings.face("flood-the-bog/job");', 2500), from: ["content/evenings.json", "content/tools.json", "src/evening-desk.ts"], to: [{ say: "Fight it", id: "fight" }, { say: "Walk on", id: "arrive" }] },
  { id: "opinion", name: "The Second Opinion", why: "Three people, three planets, one bad disguise per region.", shot: at(1, 1, "await wait(800); g.road.crew(1);", 2500), from: ["content/second-opinion.json", ...main("faceCrew", "rivalSays"), "src/road.ts"], to: [{ say: "Fight them", id: "fight" }] },
  { id: "believers", name: "The first convention", why: "All the campfire crowds round one fire, once you know them all.", from: ["content/believers.json", ...main("stepRivals")], to: [] },
  ...factions,
  { id: "weave", name: "When the factions cross", why: "Lines that only show when two stories have touched.", from: ["content/faction-weave.json", "src/factions/engine.ts"], to: [] },
].map((s) => ({ part: "Who you meet on the road", ...s }));

const BIG: Step[] = [
  { id: "grounds", name: "A beast's own ground", why: "Signs you are walking where one lives.", shot: at(2, 6), from: ["content/grounds.json"] },
  { id: "hunts", name: "Sighting boards and contracts", why: "Take one, follow three signs, find the lair.", from: ["src/world/hunts.ts"] },
  { id: "casefile", name: "The case-file intro to a boss", why: "The film before a big fight.", shot: { path: WORLD, js: `${CALM}g.journey.fight("mythic"); await wait(4500);`, settle: 600 }, from: ["src/casefile.ts", "content/films.json", ...main("rollFilm", "rollFilm")] },
  { id: "titans", name: "The titans", why: "Too big to bind. Run.", shot: { path: WORLD, js: `${CALM}g.journey.goTo(3, 2); await wait(3000); g.director.cut(); g.titans.summon("blue-ox");`, settle: 8000 }, from: ["content/titans.json", "src/world/titan-view.ts", "content/legend-calls.json", "content/undertow.json", ...book("stir-ox", "stir-meg", "stir-lev")] },
  { id: "props", name: "Things you walk up to", why: "What the Book says about each, and what each is called.", shot: at(1, 6, 'await wait(500); g.world.toProp("cranberry-cart");', 5000), from: ["content/props.json", "src/world/props.ts", "src/world/nature.ts#FORAGE"] },
  { id: "later-tapes", name: "Gary's story tapes", why: "Tapes the storylines leave for you.", from: ["content/story.json#arcs/*/tape", "content/tape.json", "src/world/tapes.ts"] },
  { id: "ferry", name: "The ferry to the island", why: "The winter island, its own small story.", from: [...main("world/ferry"), ...view("sail", "onIsle"), "packs/yule-isle/director.json", "packs/yule-isle/poi.json", "packs/yule-isle/lore.json", "packs/yule-isle/pocket.json"] },
].map((s) => ({ part: "The big and the strange", to: [{ say: "Walk on", id: "arrive" }], ...s }));

const FRIENDS: Step[] = [
  { id: "versus", name: "Versus: pick your fighters", why: "From the title. Any two beasts, any ring.", shot: { path: "/?versus=1", settle: 3000 }, from: ["content/landing.json#versus", "index.html#select", ...main("drawPicker"), "src/grimoire.ts"], to: [{ say: "Fight", id: "versus-end" }, { say: "Bestiary", id: "cards" }, { say: "Back", id: "title" }] },
  { id: "versus-end", name: "The end of a versus fight", why: "Who won and how. Again?", shot: { path: "/?a=squonk&b=hodag&skin=stadium", js: "await wait(5000); g.director.cut(); g.fall(1);", settle: 5000 }, from: ["src/arena.ts"], to: [{ say: "Rematch", id: "versus-end" }, { say: "Pick again", id: "versus" }] },
  { id: "cards", name: "The bestiary deck", why: "Every beast as a trading card.", shot: { path: "/?cards=1", settle: 4000 }, from: ["index.html#deck", "src/card.ts", "src/demand.ts#deckDemandOf", "src/main.ts#card"], to: [{ say: "Back", id: "versus" }] },
  { id: "friends", name: "Fight a friend", why: "Signed out, no friends yet, challenged, waiting, called off.", shot: { path: "/?vs=1", settle: 2500 }, from: ["src/versus.ts", ...main("duelOver", "versus", "versus")], to: [{ say: "Accept", id: "fight" }, { say: "Back", id: "title" }] },
  { id: "together", name: "Walking together", why: "Friends in your world: joining, helping, sleeping, losing touch.", from: [...main("online", "joinHunt", "drawTogether", "drawTogether", "askCoop", "shareLair", "coopOver", "coopOver", "drawReaders"), ...view("drawFriends", "friendMet"), "src/coop.ts", "src/net/*", "src/main.ts#!"], to: [{ say: "Join the fight", id: "fight" }] },
].map((s) => ({ part: "With friends, and off the books", ...s }));

const NAMES: Step[] = [
  { id: "names-beasts", name: "Beasts: names, signature moves, tales", why: "Used wherever the game says a name itself. Stories that spell it out keep their own copy.", from: ["src/creatures.ts"] },
  { id: "names-moves", name: "Moves", why: "The words on the fight buttons and cards.", from: ["src/moves.ts", "src/giants.ts"] },
  { id: "names-regions", name: "The far regions", why: "The other 55 regions, their names and legends.", from: ["src/regions.ts", "src/lore.ts"] },
  { id: "names-arenas", name: "Signs on the arena walls", why: "Tiny jokes in the background.", from: ["src/arena-sets.ts"] },
].map((s) => ({ part: "Names and small print", to: [], ...s }));

/** The long shelf: each beast's papers, the ones you can catch first in front. */
const PAPERS: Step[] = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10].map((n) => ({ id: `papers-${n}`, part: "The long shelf: each beast's papers", why: "Read on a beast's page in the Bestiary. Long, and few people get here: do it last.",
  name: n < 10 ? `Papers: ${REGIONS[n - 1]!.name}` : "Papers: the rest of the world", to: [{ say: "Turn back", id: "book-folio" }],
  from: ROSTER.filter((c) => (n < 10 ? c.region === n : c.region >= 10)).flatMap((c) => [`content/lore/${c.id}.json#docs`, `content/lore/${c.id}.json`]) }));

CHAPTERS.find((s) => s.id === "book-folio")!.to = PAPERS.slice(0, 1).map((p) => ({ say: "Its papers", id: p.id }));
START.find((s) => s.id === "chatter")!.to!.push(...MEETINGS.slice(1, 3).concat(factions, BIG.slice(0, 5)).map((s) => ({ say: s.name, id: s.id })));

export const STEPS: Step[] = [...START, ...CHAPTERS, ...COUNTRY, ...MEETINGS, ...BIG, ...FRIENDS, ...NAMES, ...PAPERS];

/** Strings that read like words but no player sees: tools for us, checks, shaders, wordings only a `?gap=` link shows.
 *  `rest:` leaves out only what no screen asked for (the storylines' own notes, not the tapes in them). */
export const NOT_SHOWN = [
  "src/art.ts*", "src/beasts.ts*", "src/crowd.ts*", "src/edge/*", "src/effects.ts*", "src/factions/check.ts*", "src/factions/ste.ts*", "src/films/*", "src/gallery-agent.ts*", "src/hide.ts*", "src/lab.ts*",
  "src/loose.ts*", "src/overflow.ts*", "src/page.ts*", "src/rules.ts*", "src/story/*", "src/saucer/pines.ts*", "src/saucer/ship.ts*", "src/saucer/things.ts#FACE", "src/world/ink-map.ts*", "src/world/landform.ts*", "src/world/poi-view.ts*",
  "src/world/props-view.ts*", "src/world/rivals-view.ts*", "src/world/road-view.ts*", "src/world/stony.ts*", "src/world/titan-models/*", "src/world/world.ts*", "src/legend.ts*", "src/world/town-kits.ts*",
  "src/gap.ts#*take-*", "src/ink.ts#*take-*", "src/main.ts#mythicMasters*", "src/main.ts#showCrowd", "src/main.ts#chooser", "src/main.ts#0", "src/main.ts#22", "rest:content/story.json", "packs/*/pack.json",
  ...Array.from({ length: 25 }, (_, i) => `src/hud/skins/${String(i + 1).padStart(2, "0")}-*`), // only `?hud=` wears them
];
