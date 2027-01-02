// Mythic Masters: pick two creatures and an arena, then fight a bot (or watch two), or walk the open world
// between the arenas (src/world). The sim runs at a fixed 60 Hz; this file draws it and turns the keyboard,
// a touch screen or a gamepad into an Input.
// `?a=<id>&b=<id>&skin=<name or region id>&watch=1` skips the picker, `?world=1&a=<id>` walks the world;
// `window.mythicMasters` has `state()`, `start(a, b, skin, watch)`, `hold(keys)` and `world` for an agent's browser.
import { pipOf } from "./tiles.ts";
import LANDING from "../content/landing.json";
import * as THREE from "three";
import { RoomEnvironment } from "three/examples/jsm/environments/RoomEnvironment.js";
import { EffectComposer } from "three/examples/jsm/postprocessing/EffectComposer.js";
import { ShaderPass } from "three/examples/jsm/postprocessing/ShaderPass.js";
import { OutputPass } from "three/examples/jsm/postprocessing/OutputPass.js";
import { RenderPass } from "three/examples/jsm/postprocessing/RenderPass.js";
import { UnrealBloomPass } from "three/examples/jsm/postprocessing/UnrealBloomPass.js";
import { type Bindings, keyName, loadPad, mountControls, parseSettings, volumeOf } from "@rustybuns/game-controls";
import { ACTIONS, actionOf, keymap, KEY, moveKeys, PRESETS } from "./binds.ts";
import { clamp, esc } from "@rustybuns/util";
import { field as arg, check, obj, oneOf, str } from "@rustybuns/util/guard";
import { buildArena, crowdOf, floorOf, gradeOf, OUTSIDE, SKINS, tickArena, type Skin } from "./arena.ts";
import { beastSources, forgetBeast, loadBeast, Puppet } from "./beasts.ts";
import { DETAILS, useBaked, type Detail } from "./baked.ts";
import { bot, type Bot } from "./bot.ts";
import { closeIn, DEFAULT_FEEL, FEELS, goEasy, kindnessOf, temper } from "./opener.ts";
import { DEFAULT_GAP, GAP_TAKES, gapLine, gapTag } from "./gap.ts";
import { frontier, cryptidLines, next as nextStep, recap, usesOf } from "./next.ts";
import { metAt, WORDS as QUESTS } from "./quests.ts";
import { askedFor, drop as dropTrack } from "./world/tracks.ts";
import { DEFAULT_INK, INK_TAKES, inkFirst, inkLine, type InkSay } from "./ink.ts";
import { coopTeams, mountVersus } from "./versus.ts";
import { coopCode, duelCode, mintDuel, sum } from "./net/duel.ts";
import { coopBind, recordCoop, type CoopAt } from "./coop.ts";
import { buttons, NO_STICK, PAD_ACTIONS, PAD_START, PAD_ZONE, push, readPad, touchStick, TOUCH_BUTTONS, type Stick } from "./controls.ts";
import { icon } from "./icons.ts";
import { ART, radar, tradingCard } from "./card.ts";
import { moveLine, shapeSvg } from "./moveline.ts";
import { captureSheet, entry, folio, friendsOf, halves, neighbour, notePlate, ordinal, regionChart, societyTokens, spread, stepTo, type Dir, type Known } from "./compendium.ts";
import { passed } from "./world/locks.ts";
import { tokensOf } from "./world/lodges.ts";
import { FIELDS, hex, type Field } from "./fields.ts";
import { mountFieldChart } from "./fieldchart.ts";
import { MAX_LIVE, MAX_LIVE_PHONE, MoveFx, shakeOf } from "./fx.ts";
import { gallery, PAGE } from "./gallery.ts";
import { sparring, STATS, type Stat } from "./spar.ts";
import { mountLegend } from "./legend.ts";
import { BELIEVERS, CAMPS, campers, campOf, carrying, conventionHints, visit as visitCamp } from "./believers.ts";
import { TRAILS } from "./world/trail.ts";
import { mountAgent } from "./gallery-agent.ts";
import { addCommands, howToPlay, wordsOf } from "@rustybuns/util/commands";
import { creditsCommand } from "@rustybuns/util/credits";
import { mountPalette } from "@rustybuns/util/palette";
import { creatureModel } from "./model.ts";
import { ALL_SKINS, fightSkin, REGIONS, type Region } from "./regions.ts";
import { body, creature as rosterCreature, learnset, ROSTER, teach, type Creature } from "./roster.ts";
import { worldView, type Foe } from "./world/view.ts";
import { caveOf } from "./world/caves.ts";
import { road as roadOrder, travelOf } from "./world/world.ts";
import { plantBudget, setPlantBudget } from "./world/flora.ts";
import { applyQuality, budgetQuality, type Quality, QUALITY } from "@rustybuns/util/quality";
import { CHOICES, type Choice, choose, FIGHT_VIEWS, fightView, keepFightView, looksOf, qualityNote, startChoice } from "./display.ts";
import { FUR } from "./fur.ts";
import { music as score, SCORE, type Cue } from "./music.ts";
import { tutorial } from "@rustybuns/util/tutorial";
import { accountChip, achieve, achievements, canSignIn, finishSignIn, fresh, login, ready, reportButton, SIGN_IN_FROM } from "./account.ts";
import { asCreature, atLevel, bind, boundLine, elusive, PARTY_MAX, downed, heal, hpOf, wound, bindBelow, bindEase, logged, clearSection, cleared, earnXp, shareXp, INK, loadJourney, moveUp, mythicOf, newJourney, nextUp, call, owns, OWN_MAX, PICKS, release, rest, roomLeft, SAVE_KEY, SECTIONS, sections, see, slots, STARTERS, TRAIL_REGIONS, toNext, bookSays, type Journey, mend, maul, contacted } from "./journey.ts";
import { LORE } from "./lore.ts";
import { Lore as LoreGuard, type Lore as LoreFile } from "./lore/corpus.ts";
import { papersOf, sealedBy } from "./lore/papers.ts";
import { Bout, circleLineOf, handOf, knownOf, PAGE_INK, poolOf, ribbonsOf, summon, type Summoned } from "./grimoire.ts";
import { deckDemandOf, demandOf, menuLineOf, pageLineOf, reactionOf, settingsLineOf, SIGNATURE, thumbAt, worldLineOf, type Back, type MenuWord, type Outcome } from "./demand.ts";
import { tierOf } from "./tiers.ts";
import { menuDir, menuStep } from "./menu-nav.ts";
import { dial, dialRest, HOLD_MS } from "./dial.ts";
import { mark } from "./symbols.ts";
import { book3d, leavesFor, letGo as leafTimes } from "./book3d.ts";
import { pad as signPad, rite, type Hand } from "./cast.ts";
import { happenings } from "./happenings.ts";
import { questDesk } from "./quest-desk.ts";
import { marker } from "./markers.ts";
import { BALK, keepTold, living, mustAnswer, shrugOf, type Told } from "./told.ts";
import { SIGILS, pathOf, signsFor, type SigilId } from "./sigils.ts";
import { book, cardTurn, fly, embody, penSound, pressed, riffle, soak, stillPages, stopRiffle, thumb, turnCover, turnLeaf } from "./page.ts";
import { inkOff, openPages } from "./overflow.ts";
import { emblem, frame as ring, inkUrl, seal, tear } from "./ornaments.ts";
import { quill } from "./quill.ts";
import { caseDesk } from "./case-desk.ts";
import { solved } from "./cases.ts";
import { CITIES } from "./world/cities.ts";
import { chatter, CHATTER, type Chatter, type Hold } from "./chatter.ts";
import { ALL as GUIDE_STEPS, byKey, due, GUIDES, mark as markGuide, seen as guideSeen, touchTargets, type Cue as GuideCue, type Due, type Where as GuideWhere } from "./guides.ts";
import { wearSkin } from "@rustybuns/util/skin";
import { answer as answerBook, holdOf, ignored, lossBeats, momentFor, notesOf, signedOf, spendInk, tally, type Beat, type Ctx, type Moment } from "./book.ts";
import { bookParty, type Seat } from "./book-party.ts";
import { peek } from "@rustybuns/util/token";
import { party } from "./account.ts";
import { choosing, dress as dressHud, ring as hudRing, SKINS as HUD_SKINS, skinNow, stepSkin, useSkin } from "./hud/index.ts";
import { crewHtml, newMemory, pairOf, remember as rememberHud, viewOf } from "./hud/skin.ts";
import { FX_AMOUNT } from "./effects.ts";
import { CosmicSky } from "./cosmic.ts";
import { giantOf } from "./giants.ts";
import { darken, warmWith } from "./world/walker3d.ts";
import { abduction, arrival, Director, faceoff, found, freeze, lookout, SCENES, trail, type Scene as CutScene, type Stage, type VsCard, type Where } from "./director.ts";
import { opening as opening3d } from "./saucer.ts";
import { sitCaption } from "./saucer/captions.ts";
import { mountScenes, playNamed, sceneLink } from "@rustybuns/util/director";
import { Memories } from "@rustybuns/util/memories";
import { identified, intro, type Subject } from "./casefile.ts";
import { entrance, ENTRANCES, entranceSeconds, entranceSounds } from "./entrances.ts";
import { ownSize, reachOf, turnTo, type View } from "./framing.ts";
import { EntranceView } from "./entrance-view.ts";
import { drowner } from "./drown.ts";
import { calledOf, film, filmed, isLair, isLegend, lairOf, type Part, seenFilms, type Star, STARS } from "./films/script.ts";
import { filmSound, heardIn } from "./films/sound.ts";
import { filmStage } from "./films/stage.ts";
import { firstUses } from "./films/warm.ts";
import { ambience } from "./world/ambience.ts";
import { findTape, ISLE_N, isleTapesFound, lightFire, sight, tapeOf, tapesFound, type Poi } from "./world/poi.ts";
import { lairLook, PACKS, type Pack } from "./packs.ts";
import { approach as approachFaction, arrived as arrivedFactions, back as backAgain, deed, FACTION, factionsOf, fought as foughtFaction, hail as hailPost, postFought, postsIn, record as questRecord, reply as replyFaction, sectionCleared, waitingAll, type Ctx as FactionCtx, type Foe as FactionFoe, type Manned, type Scene } from "./factions/engine.ts";
import { postSpot, stageSpot, walkedUp } from "./world/posts.ts";
import { answer, CREW_K, crewK, crewFought, crewSpot, crewTeam, giveInk, hail, MEETINGS, meetingsIn, metBefore, OPINION, showIn, type Meeting, type Show } from "./road.ts";
import { roadView, type RoadThing } from "./world/road-view.ts";
import { dueled, ladderPage, leaderOf, leadersIn, meetLeader, rungOf, teamOf, tellLeader, type Side } from "./ladder.ts";
import { crewOf, freed, penFought, penTeam, type Crew as DeepCrew } from "./under-roads.ts";
import { COAT_CSS, facing as facingOf, rivalsView, type Figure } from "./world/rivals-view.ts";
import { FACTIONS, type FactionId } from "./factions/model.ts";
import { bandOf, pressure, reading, trendOf } from "./factions/read.ts";
import { ledgerOf, type Ledger } from "./factions/ledger.ts";
import { jumpTo, stepOf } from "./factions/jump.ts";
import { eveningDesk } from "./evening-desk.ts";
import { eveningGoal, foughtAt } from "./world/evenings.ts";
import { close as closeHunt, HUNTS, huntOf, isleHunts, stageOf, take, CLUES } from "./world/hunts.ts";
import { FORAGE_MEND } from "./world/nature.ts";
import { MIN_RUN, payOf, titanOf, TITANS, WORDS } from "./world/titans.ts";
import { Online, roomCode, uid } from "./net/online.ts";
import { COOP_MS, HURT_FULL } from "./net/party.ts";
import { COLOURS, css as hueCss, firstColour, wornColour } from "./world/hues.ts";
import { freshTicket, invitedBy, joinParty, openParty, partyCode, signInToJoin } from "./net/lobby.ts";
import type { Friend } from "./world/view.ts";
import { ARENA, foeOf, head, held as holding, HZ, IDLE, poise, swingPhase, warning, type Fighter, type Input, type Match } from "./sim.ts";
import { face, Lab } from "./lab.ts";
import { lockCamera, sideTurn } from "./lock-camera.ts";
import { DuelCamera } from "./duel-camera.ts";
import { DuelLook, SOFT } from "./duel-look.ts";
import { handsOf, type Moment as Staged, MOMENTS, stand } from "./duel-stage.ts";
import { tsSim, wasmSim, type Live, type Sim } from "./sim-wasm.ts";
import simWasm from "./sim.wasm?url";

const $ = <T extends HTMLElement>(sel: string) => document.querySelector<T>(sel)!;
const canvas = $<HTMLCanvasElement>("#view");
// The quality tier (@rustybuns/util/quality: ?quality=low|mid|high, remembered, else guessed from the GPU): the canvas's pixel
// ratio, antialiasing and shadows, whether the bloom passes run, and how far the open world's plants reach (src/world/flora.ts).
// Settings > Display picks it by hand (src/display.ts) or leaves it on Auto, where the frame budget below steers it.
const started = startChoice(), tier = started.tier, QUAL = QUALITY[tier];
let qualityChoice: Choice = started.choice, drawn: Quality = tier;
// The view's looks from Settings > Display (looksOf): read by frame(), draw() and the bloom pass.
let looks = { brightness: 1, shake: 1, still: false, bloom: true };
// Reduce motion: every check of the OS setting on this page (page.ts stillPages, util/morph.ts) answers "reduce" while
// the switch is on, and body.still carries the same for the CSS (tome.css, at the end).
const STILL_QUERY = /^\(\s*prefers-reduced-motion\s*:\s*reduce\s*\)$/, askMedia = window.matchMedia.bind(window);
const osStill = askMedia("(prefers-reduced-motion: reduce)");
window.matchMedia = (q: string): MediaQueryList => {
  const real = askMedia(q);
  if (!looks.still || !STILL_QUERY.test(q.trim())) return real;
  return new Proxy(real, { get: (t, k) => { if (k === "matches") return true; const v: unknown = Reflect.get(t, k, t); return typeof v === "function" ? v.bind(t) : v; } });
};
// `?draw=0`: the page plays (the world, its fights, the party's socket) but draws nothing, for a machine whose GL is software
// (a CI runner draws the open world at a frame a second): the two-page journey runs there this way (test/together.test.ts).
const DRAW = new URLSearchParams(location.search).get("draw") !== "0";
setPlantBudget(tier);
// A logarithmic depth buffer: the open world draws water a few metres under the ground and coasts at 8 km, which a
// linear buffer with a 0.1 m near plane fights over at that range.
const renderer = new THREE.WebGLRenderer({ canvas, antialias: QUAL.antialias, logarithmicDepthBuffer: true });
renderer.setPixelRatio(Math.min(QUAL.pixelRatio, devicePixelRatio));
useBaked(renderer); // beasts load their baked copies (KTX2 textures need the renderer to pick a GPU format)
renderer.shadowMap.enabled = QUAL.shadows;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
// One frame's counts across every pass the composer renders, reset by frame() (mythicMasters.perf, scripts/walk-budget.ts).
renderer.info.autoReset = false;
// filmic roll-off so a lit hide keeps its shading instead of clipping flat, and a soft room of light around
// everything (a dim studio, not a mirror) so a dark beast still shows its shape on its shadowed side
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.0;
const scene = new THREE.Scene();
scene.environment = new THREE.PMREMGenerator(renderer).fromScene(new RoomEnvironment(), 0.04).texture;
scene.environmentIntensity = 0.35;
const camera = new THREE.PerspectiveCamera(55, 1, 0.1, 300);
camera.position.set(-14, 7, 0);
// On a desktop the brightest things (eyes, flames, shots, hit sparks) bloom into the air around them; a phone
// skips the extra passes and draws straight to the screen, until Settings > Display turns Bloom on there.
const PHONE = matchMedia("(max-width: 700px), (pointer: coarse)").matches;
const grade = new ShaderPass({
  uniforms: { tDiffuse: { value: null }, tint: { value: new THREE.Color(1, 1, 1) }, saturation: { value: 1 }, ...SOFT.uniforms },
  vertexShader: "varying vec2 vUv; void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }",
  fragmentShader: SOFT.pars + "uniform sampler2D tDiffuse; uniform vec3 tint; uniform float saturation; varying vec2 vUv; void main() { vec4 c = look(tDiffuse, vUv); float l = dot(c.rgb, vec3(0.2126, 0.7152, 0.0722)); gl_FragColor = vec4(mix(vec3(l), c.rgb, saturation) * tint, c.a); }",
});
let composer: EffectComposer | null = null;
/** The bloom chain: made at load on a desktop not on Low, else the first time Bloom is wanted on a tier that has it. */
function composeBloom() {
  if (composer) return composer;
  const c = (composer = new EffectComposer(renderer));
  c.addPass(new RenderPass(scene, camera));
  c.addPass(new UnrealBloomPass(new THREE.Vector2(innerWidth, innerHeight), 0.45, 0.5, 0.88));
  c.addPass(grade);
  c.addPass(new OutputPass());
  // the picture's depth, for the grade pass to soften what stands well behind a fight (src/duel-look.ts)
  for (const t of [c.renderTarget1, c.renderTarget2]) t.depthTexture = new THREE.DepthTexture(t.width, t.height);
  const plain = grade.render.bind(grade);
  grade.render = (r, write, read, dt, mask) => { grade.uniforms.tDepth!.value = read.depthTexture; grade.uniforms.px!.value.set(1 / read.width, 1 / read.height); plain(r, write, read, dt, mask); };
  c.setPixelRatio(renderer.getPixelRatio()); c.setSize(innerWidth, innerHeight);
  return c;
}
if (tier !== "low" && !PHONE) composeBloom();
// Compiles the shader programs `o` needs before it is drawn, for the target the scene is really drawn into (the
// composer's, when there is one: tone mapping and colour space are part of a program). A GPU with parallel compiling
// does it off the page. Software GL (a CI runner) has none: there the first draw waited on every program in one go, and
// the open world's 50-odd held the page 48 s on New game (#5719). So all of them go to the GPU process at once, and
// each is first used in a task of its own: the page answers between them while the rest compile.
const PARALLEL = renderer.extensions.has("KHR_parallel_shader_compile");
const nextTask = () => new Promise((ok) => setTimeout(ok, 0));
function compileFor(o: THREE.Object3D, by: THREE.Camera = camera, lit: THREE.Scene = scene): Promise<unknown> {
  if (!DRAW) return Promise.resolve();
  const was = renderer.getRenderTarget();
  renderer.setRenderTarget(composer ? composer.readBuffer : null);
  try {
    if (PARALLEL) return renderer.compileAsync(o, by, lit);
    const materials = [...renderer.compile(o, by, lit)];
    renderer.getContext().flush();
    return materials.reduce<Promise<unknown>>((p, m) => p.then(nextTask).then(() => {
      // three's first use of a program reads its link status and uniforms: the wait for that one program
      const program = arg(renderer.properties.get(m), "currentProgram"), uniforms = arg(program, "getUniforms");
      if (typeof uniforms === "function") uniforms.call(program);
    }), Promise.resolve());
  } finally { renderer.setRenderTarget(was); }
}
// A wild one's beast compiles its shaders before it swaps in for its capsule (walker3d.ts).
warmWith((o) => compileFor(o));
// The open world compiles its programs the first time it is shown, and draws once they're in. Tape 1 opens in the
// saucer, drawn over the canvas, so nobody sees the wait.
let worldWarm: "cold" | "warming" | "warm" = "cold";
/** Puts a new light in the open world with no frame held up. Every lit material needs another program once there is one more
 *  light, and the first draw after it waited on all of them (750 ms when Wren hands you her lamp). So they are asked for
 *  a few a frame, for a stand-in of the scene with copies of its lights and this one (the real scene's lights changing
 *  back and forth would have every material looked at again each frame), and it goes in once the GPU has them. */
async function slipIn(light: THREE.Light, to: THREE.Object3D) {
  if (!DRAW || worldWarm !== "warm") { to.add(light); return; } // the world's first compile is still to come, and takes it in
  const had = new Set<unknown>(renderer.info.programs), seen = new Set<string>(), parts: THREE.Object3D[] = [];
  scene.traverse((o) => {
    if (!(o instanceof THREE.Mesh || o instanceof THREE.Points || o instanceof THREE.Line || o instanceof THREE.Sprite)) return;
    const k = [[o.material].flat().map((m: THREE.Material) => m.uuid), o.type, o.receiveShadow, o instanceof THREE.InstancedMesh && !!o.instanceColor].join();
    if (!seen.has(k)) { seen.add(k); parts.push(o); }
  });
  const nextFrame = () => new Promise((ok) => requestAnimationFrame(ok)), like = new THREE.Scene();
  Object.assign(like, { environment: scene.environment, environmentIntensity: scene.environmentIntensity, background: scene.background, fog: scene.fog });
  scene.traverseVisible((o) => { if (o instanceof THREE.Light) like.add(o.clone()); });
  like.add(light.clone());
  while (parts.length) {
    const was = renderer.getRenderTarget(), t0 = performance.now();
    renderer.setRenderTarget(composer ? composer.readBuffer : null);
    while (parts.length && performance.now() - t0 < 3) renderer.compile(parts.pop()!, camera, like);
    renderer.setRenderTarget(was);
    await nextFrame();
  }
  await firstUses(renderer, had);
  to.add(light);
}
/** The arena skin's light colour grade (gradeOf): a tint and saturation on the linear image, before tone mapping. */
function setGrade(skin: Skin) {
  const g = gradeOf(skin);
  grade.uniforms.tint!.value.copy(g.tint); grade.uniforms.saturation!.value = g.saturation;
}
const resize = () => { renderer.setSize(innerWidth, innerHeight, false); composer?.setSize(innerWidth, innerHeight); camera.aspect = innerWidth / innerHeight; camera.updateProjectionMatrix(); };
addEventListener("resize", resize); resize();
// The frame budget (#3664): the tier read above (one read: ?quality=, the saved one, else the machine's guess, a phone at
// mid at most) drops a tier when frames miss the 60 Hz beat for a few seconds, and climbs
// back, no higher than it started, once they're calm: the pixel ratio and shadows follow, and low turns the bloom off. Its
// own rAF callback, so it reads the same timestamps as the game's loop without living in it.
// A tier picked in Settings is held: the budget only steers on Auto.
/** What a tier change touches past the renderer: the plants, the composer's size, and whether bloom runs. */
function onTier(q: Quality) {
  drawn = q;
  FUR.share = q === "low" ? 0.4 : q === "mid" ? 0.7 : 1;
  setPlantBudget(q); // the plant ring shrinks or grows at the next re-plant
  composer?.setPixelRatio(renderer.getPixelRatio()); resize();
  setBloom();
}
/** Bloom runs when Settings wants it and the tier has it (Low never does); the chain is made the first time it is needed. */
function setBloom() {
  const on = looks.bloom && drawn !== "low";
  if (on) composeBloom();
  for (const p of composer?.passes ?? []) if (p instanceof UnrealBloomPass) p.enabled = on;
}
let tiers = budgetQuality(renderer, [], { quality: tier, onChange: onTier });
/** Settings > Display > Quality: Auto starts the budget again from the machine's guess; a tier applies now and is remembered. */
function pickTier(c: Choice) {
  qualityChoice = c;
  try { choose(c, localStorage); } catch { /* this session only */ }
  if (c === "auto") { const guess = startChoice({ search: "", store: null }).tier; tiers = budgetQuality(renderer, [], { quality: guess, onChange: onTier }); onTier(guess); }
  else { applyQuality(c, renderer); onTier(c); }
}
const watchTier = (now: number) => { if (qualityChoice === "auto") tiers.tick(now); requestAnimationFrame(watchTier); };
requestAnimationFrame(watchTier);

// --- the picker -------------------------------------------------------------------------------------
const aOrAn = (word: string) => (/^[aeiou]/i.test(word) ? "an" : "a");
function card(c: Creature, side: "A" | "B", on: boolean) {
  const b = body(c);
  // written as an entry in the versus book (#3671 round 85), not a stat card: what it is, what it weighs and how it
  // moves, its engraved radar, and its moves named in a sentence
  return `<button class="card${on ? " on" : ""}" data-side="${side}" data-id="${esc(c.id)}">
    <b>${esc(c.name)}</b><small>${aOrAn(c.archetype)} ${esc(c.archetype)} of ${c.fields.join(" and ")}</small>${radar(c)}
    <span class="body">${c.massKg} kg, ${c.heightM} m tall; it ${b.air === "flight" ? "flies" : "walks and hops"} ${b.air === "flight" ? icon("feather", "Flies") : icon("footprints", "Hops")}</span>
    <span class="moves"><em>Its moves:</em> ${c.moves.map((m, k) => `<i title="${esc(`${m.slot}, ${m.field}: ${moveLine(m)}`)}">${m.delivery.shape === "touch" ? "" : shapeSvg(m.delivery)}${esc(m.name)}</i>${k < c.moves.length - 2 ? "," : k === c.moves.length - 2 ? " and" : "."}`).join(" ")}</span></button>`;
}

// What each creature has been taught (the harness's `teach`); everyone else fights with what it was born knowing.
const taught = new Map<string, Creature>();
const creature = (id: string) => taught.get(id) ?? rosterCreature(id);

const params = new URLSearchParams(location.search);
/** How the page's bots cover up after a hit (`?feel=a|b|c`, src/opener.ts FEEL): a for the most guard, c for the most circling. */
const feel = oneOf(FEELS, DEFAULT_FEEL)(params.get("feel"));
/** How the Book words a fight's level gap (`?gap=a|b|c`, src/gap.ts): a the accountant, b the gleeful, c the terse. */
const gapTake = oneOf(GAP_TAKES, DEFAULT_GAP)(params.get("gap"));
/** How the Book words the bind rules on its scrap (`?ink=a|b|c`, src/ink.ts): a the accountant, b the gleeful, c the terse. */
const inkTake = oneOf(INK_TAKES, DEFAULT_INK)(params.get("ink"));
// Walking together (#3663): `?room=CODE` (the room an eqosys party started) shares the world with the party; without it
// there is no socket and the world is yours alone.
const room = roomCode(location.search);
/** The friends' fights this page heard of lately, newest last: who walked into which den, and how it went once told. */
const fights: { who: string; den: string; c: string; lv?: number; won?: boolean; bound?: boolean }[] = [];
/** A contract's lair holds one creature, whoever fights it (#4063): what each friend there has taken off its health so
 *  far (thousandths, net/party.ts HURT_FULL), by lair and friend, as the room tells it. */
const lairHurt = new Map<string, Map<string, number>>();
const online = room ? new Online(room, {
  onChange: () => drawTogether(),
  ticket: freshTicket,
  opened: () => world.opened(),
  posed: () => world.pose(), // a den or contract taken mid-frame is checked where you stand now, not a frame ago
  onDen: (den, who, c) => { fights.push({ who, den, c }); fights.splice(0, fights.length - 8); world.friendMet(den, who, c); },
  onHunt: (h, s, who) => joinHunt(h, s, who),
  // a faction's team is made from the friend's own save, so there is no den to share: who, and whose team
  onCoop: (c) => askCoop(c),
  onRival: (f, who) => { fights.push({ who, den: `rival:${f}`, c: "" }); fights.splice(0, fights.length - 8); world.note(`${icon("users")} ${esc(who || "A friend")} is fighting a team of ${esc(FACTION[f].name.replace(/^The /, "the "))}.`); },
  onHurt: (den, id, d) => { let by = lairHurt.get(den); if (!by) lairHurt.set(den, (by = new Map())); by.set(id, Math.max(d, by.get(id) ?? 0)); },
  onFought: (f) => {
    const at = fights.findLast((x) => x.who === f.who && x.c === f.c && x.won === undefined);
    if (at) Object.assign(at, { lv: f.lv, won: f.won, bound: f.bound });
    world.note(`${icon("users")} ${esc(f.who || "A friend")} ${f.bound ? "bound" : f.won ? "beat" : "lost to"} ${esc(creature(f.c).name)} (Lv ${f.lv}).`);
  },
  onCompany: () => { shareHunts(); online?.seen(world.seen()); },
  onRest: (who, n, of) => { if (who) world.note(`${icon("moon")} ${esc(who)} lies down for the night: ${n} of ${of} resting.`); },
  onDawn: () => { world.woke(); world.note(`${icon("sunrise")} The whole party rested. Dawn.`); },
  onSeen: (s) => world.seenHeard(s),
  onLife: (k, id, h, at) => world.lifeHeard(k === "pick" ? { k, id } : { k, id, h }, at),
  onStir: (id, h) => world.stirHeard(id, h),
  onTitan: (id, told) => world.titans.hear(id, told),
  // Start sends everyone to the room from their own save: walk over to the friend already here, if their region is open to you.
  onLand: (r, x, z, name) => {
    if (world.pose().region !== r) world.travel(r);
    if (world.pose().region === r) world.teleport(x + 2, z + 2);
    else world.note(`${icon("users")} ${esc(name || "Your friend")} is in ${esc(REGIONS[r - 1]?.name ?? "another region")}. Open its road to walk with them.`);
  },
}) : null;
/** The contracts under way in this region, told to whoever is here now, so they can follow the same signs. */
function shareHunts() {
  if (!online || !journey) return;
  const n = world.pose().region;
  for (const [h, s] of Object.entries(journey.hunts ?? {})) if (s <= CLUES && HUNTS.get(h)?.n === n) online.hunt(h, s);
}
/** A friend took a contract or read a sign: you are on it with them, as far as they have got (never past the lair, and
 *  never back: your own fight still closes it). */
function joinHunt(h: string, s: number, who: string) {
  const hunt = HUNTS.get(h);
  if (!journey || !hunt || s > CLUES) return;
  const mine = stageOf(journey, h);
  if (mine !== undefined && mine >= s) return;
  journey.hunts = { ...journey.hunts, [h]: s }; saveJourney();
  world.note(`${icon("footprints")} ${esc(who || "A friend")} ${s === 0 ? "took the contract" : `read sign ${s} of ${CLUES}`}: ${esc(hunt.title)}. You're on it too.`);
}
// `?party=CODE`: an eqosys party's lobby over the world; the host's Start sends everyone to `?world=1&room=ROOM`.
const partyId = room ? null : partyCode(location.search);
/** Who sent the party link, read before the world puts its own address up. */
const partyFrom = invitedBy(location.search);
let lobbyOpen = false, askedIn = false;
/** Whether the kept login is back from the vault yet (`ready`): until then the party chip waits. */
let loginBack = false;
/** The world HUD's party chip: the room and who is here (or why nobody is); with no room, "Walk together" for a signed-in player. */
function drawTogether() {
  const el = document.querySelector<HTMLElement>("#worldHud .together"), box = document.querySelector<HTMLElement>("#worldHud .lobby");
  if (!el || !box) return;
  // Until the kept login is back (and renewed) nobody is known to be signed in or out: drawn again once it is.
  if (!loginBack) { void ready.then(() => { loginBack = true; drawTogether(); }); return; }
  if (partyId && !lobbyOpen && login()) { lobbyOpen = true; box.hidden = false; joinParty(partyId, box); }
  // Signed out at the link: "Sign in to join Ada's party" first, then this again with the login (heardLogin).
  else if (partyId && !lobbyOpen && !askedIn) { askedIn = true; signInToJoin(box, partyId, partyFrom, heardLogin); }
  if (!online) {
    const l = login(), can = !partyId && !!l && fresh(l);
    el.hidden = !can;
    if (can && !el.querySelector("button")) {
      el.className = "together";
      el.innerHTML = `<button type="button" title="Make a party: friends who open its link walk this world with you">${icon("users")}<b>Walk together</b></button>`;
      el.querySelector("button")!.addEventListener("click", () => void openParty());
    }
    return;
  }
  el.hidden = false;
  const here = world.pose().region, all = online.where(), n = all.filter((w) => w.region === here).length;
  const away = all.filter((w) => w.region !== here).map((w) => `${esc(w.name || "a friend")} in ${esc(REGIONS[w.region - 1]?.name ?? "the wilds")}`).join(", ");
  const say = { in: n ? `${n} here with you${away ? `; ${away}` : ""}` : away || "nobody else here yet", joining: "joining...", offline: "offline, walking alone, trying again", full: "room full (six), trying again", signin: "sign in again to walk together", off: "open in another tab", outside: "not in this party: open its link again" }[online.status];
  el.className = `together s-${online.status}`;
  el.innerHTML = `${icon(online.status === "in" ? "users" : "wifi-off")}<b>${online.room}</b><small>${say}</small>`;
}
/** The party's others where they are this frame, in the region you stand in. */
const friendsNow = (o: Online, region: number, now: number): Friend[] => [...o.ghosts.values()].flatMap((g) => {
  const at = g.at(now);
  return at && at.region === region ? [{ id: g.id, name: g.name, lead: at.lead, follow: at.follow, x: at.x, z: at.z, yaw: at.yaw, colour: at.colour ?? firstColour(g.id), train: at.train }] : [];
});
/** The colour your ground hums in (world/hues.ts): the one you picked in Settings (saved per browser; until then one seeded
 *  from this browser), unless a friend in the room was wearing it first. */
const HUE_KEY = `${KEY}.colour`;
let hueChosen = (() => { try { const n = Number(localStorage.getItem(HUE_KEY)); if (localStorage.getItem(HUE_KEY) !== null && Number.isInteger(n) && n >= 0 && n < COLOURS) return n; } catch { /* first visit below */ } return firstColour(uid()); })();
const hueWorn = () => (online ? wornColour(hueChosen, online.you, online.colours()) : hueChosen);
let pickA = creature(params.get("a") ?? "").id, pickB = creature(params.get("b") ?? ROSTER[1]?.id ?? "").id;
if (!params.get("b") && pickB === pickA) pickB = ROSTER[1]?.id ?? pickA;
const skinSel = $<HTMLSelectElement>("#skin");
// The arenas: the exhibition skins, then every region on the route; the 48 not built yet show as coming soon.
const TIER_NOTE = { playable: "", "high-level": " (deadly wilds)", "coming-soon": " (coming soon)" } as const;
skinSel.innerHTML = `<optgroup label="Exhibition">${Object.entries(SKINS).map(([k, s]) => `<option value="${k}">${esc(s.name)}</option>`).join("")}</optgroup>`
  + [...new Set(REGIONS.map((r) => r.block))].map((block) => `<optgroup label="${esc(block)}">${REGIONS.filter((r) => r.block === block).map((r) =>
    `<option value="${r.id}"${r.skin ? "" : " disabled"} title="${esc(r.folklore.map((b) => b.name).join(", "))}">${r.n} · ${esc(r.name)}${TIER_NOTE[r.tier]}</option>`).join("")}</optgroup>`).join("");
skinSel.value = ALL_SKINS[params.get("skin") ?? ""] ? params.get("skin")! : "stadium";
$<HTMLInputElement>("#watch").checked = params.get("watch") === "1";
// A built region shows its lore page under the arena list: the legend, where it comes from, what is sacred.
function drawLore() {
  const lore = REGIONS.find((r) => r.id === skinSel.value)?.lore, el = $("#lore");
  el.hidden = !lore;
  if (lore) el.innerHTML = `<p>${esc(lore.legend)}</p><p><b>From</b> ${esc(lore.from)}</p><p><b>Sacred</b> ${esc(lore.sacred)}</p>`
    + `<p class="src"><b>Sources</b> ${lore.sources.map(esc).join(" · ")}</p>`;
}
// The arena is written into the terms as a word (#3671 round 112): the plain name, the list's numbering left out.
const arenaName = (id: string) => SKINS[id]?.name ?? REGIONS.find((r) => r.id === id)?.name ?? id;
const drawArena = () => { $("#arenaWord").textContent = arenaName(skinSel.value); };
skinSel.addEventListener("change", () => { drawArena(); drawLore(); });
drawArena();
drawLore();
// Each side: the pick's full card, then every fighter as a small tile (a dot per field), narrowed by the field chips.
let only: Field | null = null;
const tile = (c: Creature, side: "A" | "B", on: boolean) => `<button class="tile${on ? " on" : ""}" data-side="${side}" data-id="${esc(c.id)}"
  title="${esc(c.archetype)} · ${c.fields.join(" / ")}">${c.fields.map((f) => `<i style="background:${hex(f)}"></i>`).join("")}${esc(c.name)}</button>`;
// The book: your hand is the line-up's ribbons and the opponent is summoned for ink. The Librarian's key (the lock,
// or ?admin=1) turns it back into the whole roster for debugging.
const ADMIN_KEY = "mythic-masters.librarian";
let librarian = params.get("admin") === "1" || (() => { try { return localStorage.getItem(ADMIN_KEY) === "1"; } catch { return false; } })();
let pageInk = PAGE_INK, summoned: Summoned | null = null, inking = false, bareLine = false;
// The last practice bout or duel, so the circle can bring it up next time (circleLineOf, #4276 round 11).
const BOUT_KEY = "mythic-masters.lastBout";
let lastBout = (() => { try { return check(Bout, JSON.parse(localStorage.getItem(BOUT_KEY) ?? "null")); } catch { return null; } })();
function remember(b: Bout) { lastBout = b; try { localStorage.setItem(BOUT_KEY, JSON.stringify(b)); } catch { /* this session only */ } }
const art = (id: string) => { const p = ART[id], pic = p?.color ?? p?.bw; return pic ? `/${pic.src}` : ""; };
const pageTile = (c: Creature, on: boolean) => `<button class="tile ribbon-tile${on ? " on" : ""}" data-side="A" data-id="${esc(c.id)}" title="${esc(c.archetype)} · ${c.fields.join(" / ")}">
  <span class="pic" style="background-image:url('${art(c.id)}')"></span><b>${esc(c.name)}</b><small>${c.fields.join(" and ")}</small></button>`; // its fields written under its name (#3671 round 110), not coloured status dots
// The grimoire breathes: smoke curls up off the pages and embers drift in an evil aura. Spawned once; the motion is CSS.
{
  const r = (a: number, b: number) => (a + Math.random() * (b - a)).toFixed(2);
  $("#miasma").innerHTML = Array.from({ length: 9 }, () => `<i class="smoke" style="--x:${r(0, 100)}%;--s:${r(180, 340)}px;--d:${r(9, 16)}s;--w:${r(-9, 0)}s;--dx:${r(-80, 80)}px"></i>`).join("")
    + Array.from({ length: 28 }, () => `<i class="mote" style="--x:${r(0, 100)}%;--s:${r(2, 5)}px;--d:${r(5, 11)}s;--w:${r(-11, 0)}s;--dx:${r(-60, 60)}px"></i>`).join("");
}
function drawPicker() {
  const sel = $("#select");
  sel.classList.toggle("book", !librarian);
  $("#admin").innerHTML = `${icon("lock")}${librarian ? "Librarian's key: on" : "Librarian's key"}`;
  $("#admin").setAttribute("aria-pressed", String(librarian));
  $("#fields").innerHTML = FIELDS.map((f) => `<button class="chip${only === f ? " on" : ""}" data-field="${f}"><i style="background:${hex(f)}"></i>${f}</button>`).join("");
  if (librarian) {
    const shown = ROSTER.filter((c) => !only || c.fields.includes(only));
    for (const [side, id] of [["A", pickA], ["B", pickB]] as const)
      $(`#pick${side}`).innerHTML = card(creature(id), side, true) + `<div class="tiles">${shown.map((c) => tile(c, side, c.id === id)).join("")}</div>`;
    $("#bookTag").textContent = LANDING.versus.librarianTag;
    return;
  }
  const mine = handOf(journey), n = ribbonsOf(journey);
  if (!params.get("a") && !mine.includes(pickA)) pickA = mine[0] ?? pickA; // your first ribbon leads, unless a link named someone
  $("#bookTag").textContent = LANDING.versus.bookTag;
  $("#pickA").innerHTML = card(creature(pickA), "A", true)
    + `<h3 class="sub">Your ribbons · ${mine.length} of ${n}</h3><div class="tiles hand">${mine.map((id) => pageTile(creature(id), id === pickA)).join("")}${Array.from({ length: Math.max(0, n - mine.length) }, () => `<span class="tile empty">an empty ribbon</span>`).join("")}</div>`;
  const said = circleLineOf(summoned, bareLine, pageInk, lastBout);
  const pots = Array.from({ length: PAGE_INK }, (_, i) => `<i class="pot${i < pageInk ? " full" : ""}"></i>`).join("");
  $("#pickB").innerHTML = card(creature(pickB), "B", true)
    + `<h3 class="sub">The circle${only ? ` of ${only}` : ""}</h3><div class="circle"><div class="pots" title="Ink left">${pots}</div>
      <button id="summon" class="go"${pageInk > 0 ? "" : " disabled"}>Summon${only ? ` from ${only}` : " anything"}</button>
      <p class="margin">${hand(said.ask, said.signed)}</p></div>${pagesOf()}`;
  $("#pickB").classList.toggle("inking", inking);
  inking = false;
}
// The pages of the circle's field, filling in as the journey goes on: unmet beasts stay ink-smoke (src/compendium.ts).
function pagesOf(): string {
  if (!journey) return "";
  const j = journey, all = ROSTER.filter((c) => !only || c.fields.includes(only)), written = all.filter((c) => knownOf(j, c.id, tierOf(c.id)) !== "unknown").length;
  const sub = `<h3 class="sub">Pages written · ${written} of ${all.length}</h3>`;
  return only ? sub + `<div class="entries pages">${all.map((c) => entry(c, knownOf(j, c.id, tierOf(c.id)), tierOf(c.id), "", j.seen.includes(c.id))).join("")}</div>` : sub;
}
$("#select").addEventListener("click", (e) => {
  const t = e.target as HTMLElement;
  if (t.closest("#admin")) { librarian = !librarian; try { localStorage.setItem(ADMIN_KEY, librarian ? "1" : "0"); } catch { /* this session only */ } drawPicker(); return; }
  if (t.closest("#summon")) {
    if (pageInk <= 0) return;
    const s = summon(only, Math.random, poolOf(journey, ROSTER, tierOf));
    bareLine = !s;
    if (s) { pageInk--; summoned = s; pickB = s.id; inking = true; }
    drawPicker();
    return;
  }
  const chip = t.closest<HTMLElement>(".chip");
  if (chip) { const f = FIELDS.find((x) => x === chip.dataset.field) ?? null; only = only === f ? null : f; drawPicker(); return; }
  const b = t.closest<HTMLElement>(".tile[data-id]");
  if (!b) return;
  if (b.dataset.side === "A") pickA = b.dataset.id!; else pickB = b.dataset.id!;
  drawPicker();
});
$("#fight").addEventListener("click", () => {
  pageInk = PAGE_INK; summoned = null;
  const watch = $<HTMLInputElement>("#watch").checked;
  start(pickA, pickB, skinSel.value, watch);
  if (!watch) coach.start();
});
$("#pickerBack").addEventListener("click", () => showTitle());

// The bestiary (src/card.ts): every beast's card, its pictures, its radar with the numbers, its signature.
const deck = $("#deck");
// Every menu screen is a page of one book (src/page.ts), in reading order: changing screen turns a leaf.
const pages = book(["#title", "#starters", "#select", "#deck", "#journal", "#result", "#friends"].map((id) => $(id)));
function showDeck(open: boolean) {
  if (open && !deck.querySelector(".tcard")) $("#deckCards").innerHTML = ROSTER.map(tradingCard).join("");
  if (open) { const d = deckDemandOf(journey); $("#deckDemand").innerHTML = hand(d.ask, d.signed); }
  pages.show(open ? deck : $("#select"));
  history.replaceState(null, "", open ? "?cards=1" : location.pathname);
}
$("#cards").addEventListener("click", () => showDeck(true));
deck.addEventListener("click", (e) => {
  const t = e.target as HTMLElement;
  if (t.closest("#deckClose")) return showDeck(false);
  const b = t.closest<HTMLElement>(".swap button"), card = b?.closest<HTMLElement>(".tcard");
  if (b && card) card.dataset.show = b.dataset.show;
});

// The creature's beast (public/models/<id>.glb, src/beasts.ts) replaces the capsule when it loads; the capsule
// stays for a beast whose files haven't been built.
/** The foe is an unknown you haven't bound: it fights as a shrouded shape, its name hidden (src/tiers.ts). */
let shroudFoe = false;
function wearBeast(f: Fighter, g: THREE.Group, i: number) {
  void loadBeast(f.c.id.replace(/^wild-/, "")).then((beast) => {
    if (!beast || models[i] !== g) return;
    const p = new Puppet(beast, f.b, f.c.archetype, f.c.fields, FX_AMOUNT[tierOf(f.c.id.replace(/^wild-/, ""))]);
    const other = m?.f[1 - i];
    p.wearTile(f.c.fields, other ? pipOf(f.c.fields, other.c.fields) : 0);
    if (i === 1 && shroudFoe) p.materials.forEach(darken);
    p.onStep = (at, speed) => moveFx.step(at, speed, f.b.radius);
    for (const o of g.children) o.visible = false;
    scene.add(p.group);
    puppets[i] = p;
  });
}

// --- a match --------------------------------------------------------------------------------------
// Fights play on the Rust sim (sim-rs/, #3657) once its wasm is in, and on sim.ts until then or if it won't load: the
// same fight either way, tick for tick (test/sim-rust.test.ts). `live` steps it; `m` is the Match everything reads.
let sim: Sim = tsSim, live: Live | null = null;
fetch(simWasm).then((r) => r.arrayBuffer()).then(wasmSim).then((s) => { sim = s; }, (e) => console.warn("sim.wasm didn't load; fights stay on sim.ts", e));
/** A fight with friends is on (`versus`), and which fighter is you: seat 1 sees the fight from the other side. In a
 * co-op round (#4400) `wildBot` is the wild one's hands, the same seeded bot on every page. */
let versusOn = false, mine = 0, wildBot: Bot | null = null;
/** The arena look the fight is in (an ALL_SKINS key), for state(). */
let arenaLook = "stadium";
let m: Match | null = null, arena: THREE.Group | null = null, models: THREE.Group[] = [], puppets: (Puppet | null)[] = [null, null], bots: (Bot | null)[] = [null, null];
const moveFx = new MoveFx(scene, Math.random, matchMedia("(max-width: 700px)").matches ? MAX_LIVE_PHONE : MAX_LIVE);
/** A giant's sky (src/cosmic.ts): off unless a fighter is one. */
const cosmic = new CosmicSky(scene);
/** The frame lab (`?lab=1`, src/lab.ts); null when it is not asked for. */
let lab: Lab | null = params.get("lab") === "1" ? new Lab(scene) : null;
let hitStop = 0; // seconds the fight holds still after a big hit lands, so the blow reads
let shove = { x: 0, z: 0 }; // a heavy hit's push on the camera along the blow, metres, easing back
let shake = 0; // how hard the camera is shaking after a hit, in metres, easing off
let camMode: "lock" | "side" = "lock"; // behind you looking at them, or side-on to both (for judging the art)
let fightShot = fightView(((): Storage | null => { try { return localStorage; } catch { return null; } })()); // Settings > Display > Fight camera
const duelCam = new DuelCamera();
let closeness = 0; // 1 the close camera, 0 the wide one: eased, so a ring-out or a pick in Settings glides over
let duelLook: DuelLook | null = null;
/** A moment being set up for a harness (src/duel-stage.ts): the ticks it has run, whether it holds still now, and who waits for that. */
let staged: { mo: Staged; n: number; still: boolean; ready: () => void } | null = null;
const keys = new Set<string>(); // the keys and mouse buttons down, by code; `actionOf` reads them as actions
let held: Set<string> | null = null; // the actions an agent asked to hold, instead of the keyboard
// --- the director's scenes (src/director.ts): the tape, the standoffs, the freeze frames --------------------------
const director = new Director();
// The scenes you've seen to their end, kept on this device across journeys so the journal can play them again
// (@rustybuns/util/memories). Only what is wrapped in memories.mark below is kept: the tapes, the arrivals, the
// landmarks, a first binding. A passing gag or a fight's faceoff never is.
const memories = new Memories("mythic-masters.memories");
// The mythics' films (src/films/): a set built while you are on the last stretch of its trail, never waited for.
const films = filmStage({ renderer, tier: () => drawn, env: () => scene.environment, still: () => matchMedia("(prefers-reduced-motion: reduce)").matches, low: () => drawn === "low", blind: !DRAW, screen: () => composer ? composer.readBuffer : null });
const filmsSeen = seenFilms(localStorage);
/** Plays `id`'s film if its set is up: whole the first time, its two seconds after that. False: the plain scene plays instead. */
function rollFilm(id: string, part: Part): boolean {
  if (!(filmed(id) || isLegend(id) || isLair(id)) || !films.ready(id)) return false;
  const short = filmsSeen.has(id, part), s = film(id, part, short), name = filmed(id) ? creature(id).name : calledOf(id);
  if (!director.play(short ? s : memories.mark(s, { id: `film:${id}:${part}`, scene: `${id}-${part}`, title: { entrance: isLair(id) ? `${name}: how you got in` : `${name}: how it came in`, bind: `${name}: how it went into the Book`, loss: `${name}: what it did with you` }[part], sub: "Film" }))) return false;
  filmsSeen.add(id, part);
  return true;
}
/** Every other creature's way in (src/entrances.ts), drawn on the fight's own scene from the first one on. */
let entering: EntranceView | null = null;
/** The foe of the fight on now, coming in: whole the first time it is met on this device, its end after that. */
function rollEntrance(short?: boolean): boolean {
  if (!m) return false;
  const you = m.f[mine]!, f = m.f[foeOf(m, mine)]!, id = f.c.id.replace(/^wild-/, ""), seen = `met:${id}`, body = (x: Fighter) => ({ pos: { ...x.pos }, tall: x.b.height, round: x.b.radius });
  const s = entrance(id, { foe: body(f), you: body(you), aspect: camera.aspect }, { short: short ?? filmsSeen.has(seen, "entrance"), still: matchMedia("(prefers-reduced-motion: reduce)").matches });
  if (!s || !director.play(s)) return false;
  filmsSeen.add(seen, "entrance");
  return true;
}
/** How the camera sees fighter `f` in the ring (src/framing.ts): from its face, never through you, and clear of the words. */
const eyeOn = (f: Fighter): View => ({ yaw: f.yaw, reach: reachOf(f.b), screen: { w: innerWidth, h: innerHeight }, within: ARENA.radius - 1, still: stillPages(), ...(m && { you: { ...m.f[mine]!.pos } }) });
let poke = false; // a key or a tap this frame, to cut a scene short
let skipped: CutScene | null = null; // the scene a key cut short, while it fades out on real time (frame)
let pending: { m: Match; bound: boolean } | null = null; // a fight over, its result waiting on a freeze frame
const talked = new Set<string>(); // the trail sections that have had their line on tape this session
let worldUp = false; // the world view is built (its hooks can run while it builds)

// --- the journey: your line-up, the Eldritch Compendium, how far each trail goes (src/journey.ts) ---------------------
let journey: Journey | null = (() => { try { return loadJourney(localStorage.getItem(SAVE_KEY)); } catch { return null; } })();
/** False for a jump link's scratch journey (src/factions/jump.ts): played, never kept over your own. */
let keepJourney = true;
const saveJourney = () => { try { if (journey && keepJourney) localStorage.setItem(SAVE_KEY, JSON.stringify(journey)); } catch { /* a private window: this session only */ } };
if (journey?.factions) { backAgain(journey, Date.now()); saveJourney(); } // the factions notice a long time away (src/factions/engine.ts)
drawPicker(); // after the journey is loaded: the book's ribbons are its line-up

// A fight the world started. `slot` is the line-up member fighting, `out` the ones already down; a keeper guards
// section k of the region's trail, a mythic its arena, a wild one roams; "deadly" is the high-level south's ambush.
// `known` is how well you knew the foe walking in: never met, met before, or bound (its intro's case file, src/casefile.ts).
// A "rival" is a faction's team (src/factions/engine.ts): its creatures come at you one after another, and none of them can be bound.
interface Trip { region: Region; kind: "keeper" | "wild" | "mythic" | "deadly" | "rival"; k: number; foe: Foe; slot: number; out: Set<number>; ink: number; foeHp: number | null; known: "new" | "met" | "known"; friendsHp: number; rival?: Rival }
/** A faction's fight: a quest step's (`stage`) or a post's, its team, and which of them is up. */
interface Rival { faction?: FactionId; stage?: string; post?: Manned; /** The Second Opinion's show in this region (src/road.ts). */ crew?: number; /** The crew holding region n's cave (src/under-roads.ts). */ pen?: number; /** An evening's spot (src/world/evenings.ts), "story/spot". */ evening?: string; /** A leader on the rival ladder (src/ladder.ts), by id. */ leader?: string; team: FactionFoe[]; i: number }
let trip: Trip | null = null;
/** Its foe stays put (a stone's keeper, a lair's mythic): losing to it leaves you a few steps short of it. */
const nearBy = (t: Trip) => t.kind === "keeper" || t.kind === "mythic";
/** The Book's word on the fight's level gap: shown for GAP_SHOW ms once the HUD is up after the intro (src/gap.ts). */
let weighed: { line: string; at: number | null; n: number } | null = null;
const kindness = () => (trip && journey ? kindnessOf({ region: trip.region.n, kind: trip.kind, faction: trip.rival?.faction, hunt: trip.foe.hunt, caught: trip.foe.caught }, journey.cleared[1] ?? 0) : 0);
let yourHand: ReturnType<typeof closeIn> | null = null;
const bindable = (t: Trip | null) => !!t && t.kind !== "deadly" && t.kind !== "rival";
/** A faction's creature as the fight names it: what its holder calls it, then what it is ("Asset 14, Wampus Cat"). */
const rivalFoe = (f: FactionFoe): Foe => ({ id: f.id, level: f.level, ...(f.at && { at: f.at }), title: f.title ? `${f.title}, ${creature(f.id).name}` : undefined });

/** A practice fight: `a` (you, unless `watch`) against `b`. With `mates` (`?with=`) or `foes` (`?and=`) it's a team
 * fight, every fighter but you a bot, the way a co-op round against a wild one plays (#4401). */
function start(a: string, b: string, skin: string, watch = false, mates: string[] = [], foes: string[] = []) {
  trip = null; shroudFoe = false; bindNote = ""; inkSaid = ""; inkTell = false; crowdView = false; crowdOf(arena)?.play(null);
  const teams: [Creature[], Creature[]] | undefined = mates.length || foes.length ? [[creature(a), ...mates.map(creature)], [creature(b), ...foes.map(creature)]] : undefined;
  fight(creature(a), creature(b), skin, watch, false, teams);
  faceUp();
  history.replaceState(null, "", `?${new URLSearchParams({ a, b, ...(mates.length ? { with: mates.join(",") } : {}), ...(foes.length ? { and: foes.join(",") } : {}), skin, ...(watch ? { watch: "1" } : {}), ...(lab ? { lab: "1" } : {}) })}`);
}
/** `?with=` and `?and=`: the teammates and extra foes a practice link names, at most three each (four a side). */
const matesOf = (v: string | null) => (v ?? "").split(",").filter(Boolean).slice(0, 3).map((id) => creature(id).id);
function fight(a: Creature, b: Creature, skin: string, watch = false, vs = false, teams?: [Creature[], Creature[]]) {
  versusOn = vs; if (!vs) mine = 0;
  if (!teams || !vs) wildBot = null;
  const night = trip || coopAt ? world.ambient().night : 0; // read before the world is put away
  staged = null; world.hide(); shelf?.dispose(); shelf = null;
  for (const o of [arena, ...models, ...puppets.map((p) => p?.group)]) o?.removeFromParent();
  puppets = [null, null]; moveFx.clear();
  const look = ALL_SKINS[skin] ?? SKINS.stadium!;
  arenaLook = ALL_SKINS[skin] ? skin : "stadium";
  arena = buildArena(scene, look); setGrade(look); duelLook = new DuelLook(scene, arena, look, night); duelCam.reset(); closeness = 1; moveFx.setGround(floorOf(look));
  camera.far = 300; camera.updateProjectionMatrix();
  // A team fight plays on sim.ts (#4400; sim.wasm plays teams too since #4412, a later step).
  if (teams) live = tsSim(teams[0], teams[1]);
  else try { live = sim(a, b); } catch (e) { console.warn("sim.wasm couldn't start this fight; it plays on sim.ts", e); live = tsSim(a, b); }
  m = live.m; cosmic.start(m);
  if (!watch) void achieve("played");
  hudMem.now = newMemory();
  models = m.f.map((f, i) => { const g = creatureModel(f.c); scene.add(g); wearBeast(f, g, i); return g; });
  const seed = Math.floor(Math.random() * 1e6) + 1;
  // One on one, each bot is tempered with an opening (src/opener.ts, two fighters only); in a team fight they fight plain.
  // The first three fights of a journey the foe holds back, and your attack waits until you are in reach (opener.ts).
  const kind = teams || versusOn || watch ? 0 : kindness();
  yourHand = kind > 0 ? closeIn() : null;
  const hands = (k: number) => (teams ? bot(k, seed + k) : goEasy(temper(bot(k, seed + k), k ? 1 : 0, seed + k, undefined, feel), k ? 1 : 0, seed + k, k ? kind : 0));
  bots = versusOn ? [null, null] : m.f.map((_, k) => (k || watch ? hands(k) : null));
  pages.show(null); $("#hud").hidden = false;
}

// --- the open world -------------------------------------------------------------------------------------
// A region's champion is a creature from its own legends (or, where none fights, the next one along the
// route), and a wild creature of the deadly south is one of them grown far past you.
const champion = (g: Region) => {
  const lead = journey?.party[0]?.id ?? pickA, others = ROSTER.filter((c) => c.id !== lead), home = others.filter((c) => c.region === g.n);
  return creature((home[(g.n - 1) % Math.max(1, home.length)] ?? others.find((c) => c.region >= g.n) ?? others[0]!).id);
};
const wildOne = (g: Region): Creature => {
  const c = champion(g), big = (v: number) => Math.min(255, Math.round(v * 1.8));
  return { ...c, id: `wild-${c.id}`, name: `Wild ${c.name}`, stats: { vigor: big(c.stats.vigor), might: big(c.stats.might), guard: big(c.stats.guard), focus: big(c.stats.focus), will: big(c.stats.will), speed: big(c.stats.speed) },
    moves: c.moves.map((mv) => ({ ...mv, power: Math.min(300, Math.round(mv.power * 1.4)) })) };
};
function setOut(region: Region, kind: Trip["kind"], foe: Foe, k = 0, rival?: Rival) {
  if (!journey) return;
  const known = owns(journey, foe.id) ? "known" : journey.seen.includes(foe.id) ? "met" : "new";
  const spare = spendInk(journey); // a drop the Book handed over at a talk (src/book.ts)
  // A lair walked into afresh: what friends did to it on an earlier trip is gone; the room tells what they have done now.
  if (foe.hunt) lairHurt.delete(`hunt:${foe.hunt}`);
  if (foe.caught) maul(journey); // the night's stalker strikes before the fight starts (#4387)
  trip = { region, kind, k, foe, slot: nextUp(journey, downed(journey)), out: downed(journey), ink: INK + spare, foeHp: null, known, friendsHp: 0, rival };
  // A wild one goes to the party from the world (hooks.met); a keeper's stone and the arena's mythic from here.
  if (kind === "keeper" || kind === "mythic") online?.met(kind === "mythic" ? `mythic:${region.n}` : `keeper:${region.n}:${k}`, foe.id, foe.level);
  if (kind !== "deadly") see(journey, foe.id);
  if (kind !== "deadly" || spare) saveJourney();
  // Walking together, a friend in this region can join (#4413): you wait for them in a co-op room, or fight alone.
  const code = (kind === "wild" || kind === "keeper") && !foe.hunt && keepJourney && online ? mintDuel() : null, den = code ? online!.coop(code) : null;
  if (code && den) {
    coopAt = { region, kind: kind === "keeper" ? "keeper" : "wild", k, foe, host: true };
    world.hide();
    versus.enter(code, "coop", { foe: den, host: true, alone: () => { coopAt = null; fightTrip(); } });
    return;
  }
  fightTrip();
}
/** A den's co-op fight with friends, from walking in (or joining) until its result is written (src/coop.ts). */
let coopAt: CoopAt | null = null;
/** Binding in a co-op fight (#4430): this page's ink, a press waiting for the next input sampled, the room's seed the
 *  dice roll from, the seats' names, and the seat that bound it once someone has. */
const coop = { ink: 0, press: false, seed: 1, names: [] as string[], bound: null as number | null };
/** In a den's co-op fight now. */
const inCoop = () => versusOn && !!coopAt;
/** The one a bind is aimed at: a world fight's foe, or a co-op round's wild one (the last fighter). */
const bindFoe = (m: Match) => (inCoop() ? m.f[m.f.length - 1]! : m.f[1]);
/** How easy the foe's signs are to trace as it stands, or null when none holds: it is too strong yet, or a region's boss met
 *  away from its lair (journey.ts `elusive`). */
const foeElusive = (m: Match) => !!journey && trip?.kind !== "mythic" && elusive(journey, plain(bindFoe(m).c.id));
const easeOf = (m: Match) => { const f = bindFoe(m); return foeElusive(m) ? null : bindEase(f.hp / f.b.hp, trip?.kind === "mythic", !!trip?.foe.tracked); };
/** The signs it takes. */
const signsOf = (m: Match) => signsFor(bindFoe(m).c, trip?.kind === "mythic");
/** Ink left to bind with in the fight on now, or null when it is no fight you can bind in. */
const inkNow = () => (inCoop() ? coop.ink : trip && bindable(trip) ? trip.ink : null);
/** "Join the fight": a friend in this region walked into a den or a keeper and is waiting in a co-op room. */
const coopAsk = Object.assign(document.createElement("aside"), { className: "coop-ask", hidden: true, role: "status" });
document.body.append(coopAsk);
let coopAskTimer: ReturnType<typeof setTimeout> | undefined;
function askCoop(c: { who: string; den: string; c: string; lv: number; code: string }) {
  if (!journey || !keepJourney || !world.shown || trip || versusOn || coopAt) return; // busy with a fight of your own
  const keeper = /^keeper:(\d+):(\d+)$/.exec(c.den), named = tierOf(c.c) !== "unknown" || owns(journey, c.c), name = named ? creature(c.c).name : "something nameless";
  coopAsk.innerHTML = `<p>${icon("users")} <b>${esc(c.who || "A friend")}</b> walked into ${keeper ? `the keeper, ${esc(name)}` : `a wild ${esc(name)}`} (Lv ${c.lv}).</p><button class="go">${icon("swords")} Join the fight</button>`;
  coopAsk.hidden = false;
  clearTimeout(coopAskTimer);
  coopAskTimer = setTimeout(() => { coopAsk.hidden = true; }, 2 * COOP_MS);
  coopAsk.querySelector("button")!.onclick = () => {
    coopAsk.hidden = true;
    const n = keeper ? +keeper[1]! : world.pose().region, region = REGIONS[n - 1];
    if (!journey || !region || trip || versusOn) return;
    coopAt = { region, kind: keeper ? "keeper" : "wild", k: keeper ? +keeper[2]! : 0, foe: { id: c.c, level: c.lv }, host: false };
    world.hide();
    versus.enter(c.code, "coop", { foe: { den: c.den, c: c.c, lv: c.lv }, host: false, alone: () => { coopAt = null; enterWorld(); } });
  };
}
/** At a contract's lair with friends: their blows come off this page's copy of the creature (the room's word for how much,
 *  never more than it believes), and ours go to them. Every frame of a lair trip; a message only when a share grew. */
function shareLair() {
  if (!trip?.foe.hunt || !online || !m || versusOn) return;
  const full = m.f[1].b.hp, by = lairHurt.get(`hunt:${trip.foe.hunt}`);
  const theirs = Math.min(full, ([...(by?.values() ?? [])].reduce((a, b) => a + b, 0) * full) / HURT_FULL), more = theirs - trip.friendsHp;
  // Between rounds (the result's up) it waits: the next round starts from the foe's health then, and takes it off.
  if (more > 0 && !m.over) {
    m.f[1].hp = Math.max(0, m.f[1].hp - more); trip.friendsHp = theirs;
    if (!bindNote) bindNote = `${[...(by?.keys() ?? [])].map((id) => online.ghosts.get(id)?.name || "A friend").join(" and ")} fighting it too`;
  }
  online.hurt(((full - Math.max(0, m.f[1].hp) - trip.friendsHp) / full) * HURT_FULL);
}
/** The trip's next round: the line-up member up now against the foe, its health carried over from the last round. */
function fightTrip() {
  if (!trip || !journey) return;
  const { region, kind, foe } = trip, me = asCreature(journey.party[trip.slot]!);
  shroudFoe = kind !== "deadly" && tierOf(foe.id) === "unknown" && !owns(journey, foe.id);
  const met = kind === "deadly" ? wildOne(region) : atLevel(creature(foe.id), foe.level, kind === "wild");
  const them = kind === "mythic" ? giantOf(met) : met; // a few lairs' mythics are giants, a boss fight (#7206)
  // A sighting board's creature goes by what the witnesses call it, known or not.
  fight(me, foe.title ? { ...them, name: foe.title } : shroudFoe ? { ...them, name: kind === "wild" ? "Wild ???" : "???" } : them, foe.at ?? fightSkin(region, kind === "rival" ? "wild" : kind));
  if (m && trip.foeHp !== null) m.f[1].hp = trip.foeHp;
  if (m) m.f[0].hp = m.f[0].b.hp * hpOf(journey.party[trip.slot]!); // health carries between fights; a campfire clears it
  bindNote = foe.caught && trip.foeHp === null ? `It had you in the dark: ${me.name} starts hurt.` : "";
  inkSaid = "";
  // The first fight with ink on a journey, the Book says what ink is (src/ink.ts), once.
  if (trip.foeHp === null && bindable(trip) && !journey.inked) { journey.inked = 1; inkTell = true; saveJourney(); }
  // The director's: a keeper or a mythic gets its intro the first round, and so does a wild one you've never met;
  // the last of the line-up gets a word.
  const f = m?.f[1];
  if (f && trip.foeHp === null && !(kind === "mythic" && rollFilm(foe.id, "entrance")) && (kind === "keeper" || kind === "mythic" || (kind === "wild" && (trip.known === "new" || !!foe.title)))) {
    const place = kind === "keeper" ? sections(region)[trip.k]!.name : region.name;
    const sub = kind === "mythic" ? `The mythic of ${region.name} · Lv ${foe.level}` : kind === "keeper" ? `Keeper of ${place} · Lv ${foe.level}` : foe.title ? `${foe.title} · Sighting · Lv ${foe.level}` : `Wild · Lv ${foe.level}`;
    rollEntrance(); // then its case file
    director.play(intro(subject(foe.id, region, { kind, known: trip.known, asked: askedFor(journey, foe.id), bound: boundCount(journey), place, sub }), f.pos, f.b.height, trip.k, eyeOn(f)));
  }
  // The Book weighs the fight before it starts (src/gap.ts): its level against the one you sent in, on a scrap of its paper.
  if (trip.foeHp === null && kind !== "deadly") {
    const name = foe.title ?? (shroudFoe ? "nameless one" : creature(foe.id).name);
    weighed = { line: gapLine(gapTake, name, foe.level, me.name, journey.party[trip.slot]!.level, trip.rival ? trip.rival.team.length - trip.rival.i - 1 : 0), at: null, n: foe.level + trip.k };
  }
  faceUp(trip.foeHp === null ? "" : `Round ${trip.out.size + 1}`);
  if (shroudFoe) director.gag("nameless");
  else if (trip.out.size && trip.out.size === journey.party.length - 1) director.gag("lastUp");
}
/** Every fight's start: the two cards meet at the middle while the camera spirals down onto the pair. */
function faceUp(round = "") {
  if (!m) return;
  // You and the one you face: one on one, the two fighters; in a team fight, the first foe you lock on (hud/skin.ts pairOf).
  const pair = pairOf(m, mine), [p, q] = [m.f[pair[0]]!, m.f[pair[1]]!], card = (k: 0 | 1): VsCard => {
    const c = (k ? q : p).c, hidden = k === 1 && shroudFoe, tier = hidden ? "unknown" : tierOf(plain(c.id));
    return { name: c.name, sub: [round, hidden ? "" : tier[0]!.toUpperCase() + tier.slice(1)].filter(Boolean).join(" · "), art: hidden ? null : artOf(c.id), tier };
  };
  director.play(faceoff(card(0), card(1), { x: (p.pos.x + q.pos.x) / 2, y: 0, z: (p.pos.z + q.pos.z) / 2 }, m.tick + (trip?.k ?? 0)));
}
/** How many different creatures the totem holds: the intros get louder with it (src/casefile.ts). */
const boundCount = (j: Journey) => new Set([...j.party, ...j.journal, ...(j.released ?? [])].map((mm) => mm.id)).size;
/** Where you sat down at a campfire last: the Compendium's resting ones are in reach while you stay by it (#3031). */
let fireAt: { x: number; z: number } | null = null, restedAt: string | null = null;
const FIRE_NEAR = 15;
const atFire = () => { if (!fireAt) return false; const h = world.here(); return Math.hypot(h.x - fireAt.x, h.z - fireAt.z) < FIRE_NEAR; };
/** The intro's subject: creature `id` met in `region`. */
function subject(id: string, region: Region, o: Pick<Subject, "kind" | "known" | "asked" | "bound" | "place" | "sub">): Subject {
  const c = creature(id);
  return { id, name: c.name, region: region.name, tier: tierOf(id), heightM: c.heightM, massKg: c.massKg, ...o,
    signature: c.moves.find((mv) => mv.slot === "ultimate")?.name ?? c.moves[0]?.name ?? "", origin: (region.lore ?? LORE[region.id])?.from ?? "" };
}
/** How the world starts a fight with what you walk into; `mythicMasters.journey.fight` starts the same ones for a harness. */
const meet = {
  arena: (g: Region) => {
    const boss = g.tier === "playable" ? mythicOf(g) : champion(g); setOut(g, "mythic", { id: boss.id, level: sections(g)[SECTIONS - 1]!.level }, SECTIONS - 1);
  },
  wild: (g: Region, foe?: Foe) => setOut(g, foe ? "wild" : "deadly", foe ?? { id: champion(g).id, level: 30 }),
  keeper: (g: Region, k: number) => { const s = sections(g)[k]!; setOut(g, "keeper", { id: s.keeper, level: s.level }, k); },
  /** Pack p's lair on its island: who pack.json says waits there, met as a wild one (the island has no trail to clear),
   *  in the pocket's look. */
  lair: (p: Pack) => {
    // Its board's contract, every sign read: the one in the lair is the one on the board, and beating or binding it closes it.
    const h = isleHunts(p).find((c) => !!journey && stageOf(journey, c.id) === CLUES);
    setOut(isleRegion(p), "wild", { id: p.lair.foe, level: p.lair.level, at: lairLook(p), ...(h && { hunt: h.id, title: h.title }) });
  },
};
/** A pack's island as a fight's region: its name on the intro and the bind, region number ISLE_N, no trail. */
const isleRegion = (p: Pack): Region => ({ n: ISLE_N, id: p.id, name: p.name, block: p.name, tier: p.tier, biome: "tundra", folklore: [] });
// The boat to a pack's island (world/ferry.ts): its lines play as a tape where you stand, and the view swaps once they end
// (or are skipped, or cut); a page waits for the camera to turn the same way (`turnThen`). `started` because a scene can wait behind one already playing.
let boat: { s: CutScene; then: () => void; started: boolean } | null = null;
/** The Book's chatter on the trail (src/chatter.ts), seeded per session; made before the world, whose arrivals hush it. */
const chat = chatter((Math.random() * 2 ** 32) >>> 0);
/** The region's case at play (src/case-desk.ts): clues into the journey, the Book's word on each. */
const desk = caseDesk(() => journey, (line) => { murmur(line); chat.mark("beat"); }, () => saveJourney());
/** What we are doing (src/quest-desk.ts): the Book's page of it, what you follow, what you track. */
const doing = questDesk({ journey: () => journey, pose: () => world.pose(), when: () => ({ now: Date.now(), night: world.ambient().night > 0.5 }), saved: () => saveJourney(),
  say: (line) => { murmur(line); world.note(`${icon("book-open")}${esc(line)}`, 6500); chat.mark("beat"); } });
/** The one line on what to do: what you follow, a story you are in the middle of, else the road. */
const objective = (j: Journey) => doing.goal() ?? ((worldUp && eveningGoal(j, world.pose())) || nextStep(j));
const world = worldView(scene, camera, {
  ferry: (p, lines, then) => {
    const s = found(p.name, p.director[lines], world.here(), lines === "arrival" ? 1 : 0, lines === "crossing" ? "THE CROSSING" : lines === "arrival" ? "LANDED" : "LEAVING");
    if (!director.play(s)) { then?.(); return; }
    if (then) boat = { s, then, started: false };
  },
  // Walking into a fight in your own journey is where the tutorial starts (a jump link's scratch journey never does).
  arena: (g) => {
    // the lair stays empty until the case says who, when and where (src/cases.ts); then, alone, you wait for its hour
    const shut = desk.shut(g.n), hour = desk.hour(g.n);
    if (shut) { murmur(shut); return; }
    if (hour !== undefined && !online) world.waitFor(hour);
    // the first time, the way to a region's mythic is its lair's dungeon (world/locks.ts); its last door comes back here
    if (journey && !passed(journey, g.n) && world.enterLock(g.n)) { const way = lairOf(g.n); if (way && !filmsSeen.has(way, "entrance")) rollFilm(way, "entrance"); return; }
    meet.arena(g); learn();
  },
  wild: (g, foe) => { meet.wild(g, foe && doing.tracked(foe.id) ? { ...foe, tracked: true } : foe); learn(); },
  keeper: (g, k) => { meet.keeper(g, k); learn(); },
  lair: (p) => { meet.lair(p); learn(); },
  met: (den, id, level) => online?.met(den, id, level),
  life: (e) => online?.life(e.k, e.id, e.k === "flush" ? e.h : 0),
  stir: (id, h) => online?.stir(id, h),
  cleared: (n) => (journey ? cleared(journey, n) : 0),
  stood: (at) => { const was = journey?.at; if (!journey || (was?.x === at.x && was.z === at.z)) return; journey.at = at; saveJourney(); },
  owns: (id) => !!journey && owns(journey, id),
  knows: (id) => !journey || owns(journey, id) || journey.seen.includes(id) || askedFor(journey, id),
  next: () => (journey ? objective(journey) : null),
  cases: doing.hooks(desk.hooks),
  penOpen: (n) => freed(journey, n),
  gapTag: (level) => { const lead = journey?.party[0]; return lead ? gapTag(gapTake, level, lead.level) : ""; },
  released: () => journey?.released ?? [],
  rumours: () => (journey?.factions?.met ?? []).flatMap((f) => FACTION[f].rumours),
  lodges: { log: () => journey, saved: () => saveJourney() },
  tools: { log: () => journey, saved: () => saveJourney(), light: (l, to) => void slipIn(l, to) },
  locks: { log: () => journey, saved: () => saveJourney(), loud: () => (paused ? 0 : volumeOf(controls.get(), "sfx", "wild")) },
  firstNight: () => { if (!journey || journey.nights) return false; journey.nights = 1; saveJourney(); return true; },
  arrived: (g, fresh) => {
    landedAt = performance.now();
    if (journey?.factions && arrivedFactions(journey, g.n)) saveJourney(); // the factions stop at the Ozarks
    if (fresh) chat.mark("arrival");
    if (fresh && worldUp && world.shown && journey && !world.hunted) director.play(memories.mark(arrival(g.n, world.here(), world.vista()), { id: `arrival:${g.n}`, scene: "arrival", title: `Arriving in ${g.name}`, args: { n: g.n } })); },
  places: {
    log: () => journey,
    // A tape plays where it lies, once, and the journal keeps it. A fire is where you rest: lit the first time, saved every time.
    // Resting also mends the line-up (`heal`), since health carries between fights.
    reach: (p) => {
      if (!journey) return;
      if (p.kind === "tape") {
        const t = tapeOf(p);
        if (journey.found.includes(p.id) || !director.play(memories.mark(found(t.title, t.lines, world.here(), p.tape ?? 0), { id: `tape:${p.id}`, scene: "found", title: t.title, sub: "Found tape", args: { name: t.title, lines: t.lines, k: p.tape ?? 0 } }))) return;
        findTape(journey, p); saveJourney();
        return `Found a tape: ${t.title}`;
      }
      // A sighting board: the first visit takes its contract and plays the report; after that, where it stands.
      if (p.kind === "board") {
        cue("board");
        const h = huntOf(p.id), st = stageOf(journey, p.id);
        if (!h) return;
        if (st === undefined) {
          take(journey, p.id); saveJourney(); online?.hunt(p.id, 0);
          director.play(memories.mark(found(h.title, h.report, world.here(), p.k, "SIGHTING"), { id: `sighting:${p.id}`, scene: "found", title: h.title, sub: "Sighting", args: { name: h.title, lines: h.report, k: p.k, label: "SIGHTING" } }));
          return `Contract taken: ${h.title}. Follow the signs.`;
        }
        return st > CLUES ? `${h.title}: closed.` : st === CLUES ? `${h.title} waits at its lair.` : `${h.title}: ${st} of ${CLUES} signs read.`;
      }
      // A cabin or a fire at night: alone, you sleep till dawn; a party lies down, and once all of it has, the room moves
      // its clock on to dawn for everyone (#4383).
      const night = () => !online ? (world.sleep() ? " You sleep till dawn." : "")
        : world.restful() ? (online.rest(), " You lie down for the night. It passes once the whole party rests.") : "";
      if (p.kind === "cabin") {
        const first = sight(journey, p); saveJourney();
        return (first ? "An old cabin. The door bars from inside, and nothing comes in after dark." : "The old cabin.") + night();
      }
      const fresh = lightFire(journey, p), mended = heal(journey); saveJourney();
      cue("fire");
      fireAt = world.here(); restedAt = p.id;
      if (CAMPS.has(p.id)) sitAtCamp(p.id);
      else if (fresh) {
        // An island's fire is the island's (its pack id is the Book's region), not the port region the boat left from.
        const { region: n, isle } = world.state(), pk = isle && PACKS.find((q) => q.id === isle.id);
        say("campfire", pk ? { n, regionId: pk.id, region: pk.name } : { n, regionId: REGIONS[n - 1]?.id });
      }
      const rested = mended ? ` ${mended} mended.` : "";
      return (fresh ? "Campfire lit. You rest, and the journey is saved." : "You rest by the fire. Saved.") + rested + night();
    },
    // A landmark seen the first time: the slow-motion look round, unless a scene is on already.
    sight: (p) => {
      if (!journey || !sight(journey, p)) return;
      saveJourney();
      if (!director.beat) { const view = { x: p.x, y: world.groundAt(p.x, p.z) + 6, z: p.z }, k = journey.sights.length;
        director.play(memories.mark(lookout(p.name, world.here(), view, k), { id: `lookout:${p.id}`, scene: "lookout", title: p.name, sub: "Landmark", args: { name: p.name, k, vx: view.x, vy: view.y, vz: view.z } })); }
    },
    // Down a cave: its mouth goes in the journey's sights, which opens that region's cave papers (lore/papers.ts sealedBy).
    down: (p) => { if (journey && sight(journey, p)) saveJourney(); },
    // Travelling to a believers' camp sits you down with them too.
    travelled: (p) => { if (sitAtCamp(p.id)) return p.name; },
    sign: (h) => { saveJourney(); const s = journey && stageOf(journey, h.id); if (s != null) online?.hunt(h.id, s); },
  },
  // A titan (src/world/titans.ts): never in the first section of a new journey, nor over a scene. Living through one
  // writes its page; being taken costs you nothing but the Book's good opinion.
  titans: {
    ready: () => !!journey && Object.values(journey.cleared).some((k) => k > 0) && !director.beat && !m,
    shake: () => looks.shake,
    tell: (told) => online?.titan(told),
    // whole, once: after that it rises where you stand (titan-view.ts)
    film: {
      want: (id) => { if (isLegend(id) && !filmsSeen.has(id, "entrance")) void films.want(id); },
      roll: (id) => isLegend(id) && !filmsSeen.has(id, "entrance") && rollFilm(id, "entrance"),
      on: () => director.beat?.id === "film",
      drop: (id) => { if (films.state().wanted === id) films.drop(); },
    },
    fire: () => (journey && restedAt && journey.fires.includes(restedAt) ? restedAt : journey?.fires.at(-1) ?? null),
    stirs: (id) => {
      const g = REGIONS[(titanOf(id)?.region ?? 1) - 1];
      if (!say("stir", { n: g?.n, regionId: g?.id })) { tell("book", WORDS[id].stir); buzz("dread"); }
    },
    omen: (id, near) => { tell("book", near ? WORDS[id].omen : WORDS[id].far); buzz(near ? "dread" : "word"); },
    over: (id, how, run) => {
      // a run from the ox that got away pays the whole line-up, and the longest is kept
      const m = Math.round(run?.m ?? 0), old = journey?.titans?.[id]?.best ?? 0, away = !!run && how === "lived" && m >= MIN_RUN, xp = away ? payOf(run) : 0;
      const words = WORDS[id], was = journey?.titans?.[id] ?? { lived: 0, taken: 0 }, line = words[how][was[how] % words[how].length]!;
      if (journey) { (journey.titans ??= {})[id] = { ...was, [how]: was[how] + 1, ...(away && { best: Math.max(old, m) }) }; if (xp) for (const b of journey.party) earnXp(b, xp); saveJourney(); }
      tell("book", line);
      if (how === "taken") return `<p class="demand">${hand(line, true)}</p>`; // while it has you, there is no Book to open
      if (!was.lived) tell("book", `I have given ${words.name.replace(/^The /, "the ")} a page. It is under its region.`);
      buzz("word");
      return away ? `${icon("footprints")} <span><b>You got away.</b> You ran ${m} m${run.near ? ` past ${run.near} near ${run.near === 1 ? "miss" : "misses"}` : ""}${m > old ? ", your best run" : `. Your best is ${old} m`}. Each of your line-up gets ${xp} XP.</span>` : "";
    },
  },
  book: (line, how = "soft") => { tell("book", line, how === "soft"); if (how !== "quiet") buzz(how); },
  section: (g, k) => {
    if (!journey || world.hunted) return; // a new game's Tape 1 has the pines to itself, and nothing talks over a titan
    const key = `${g.n}:${k}`;
    if (!talked.has(key) && director.play(trail(g.id, k))) talked.add(key);
    // the Book's monologue for the region's mythic (#3279), else its trail's-end line
    const end = { n: g.n, regionId: g.id, region: g.name, mythic: mythicOf(g).name };
    if (k === SECTIONS - 1 && !say("leader", end)) say("trail-end", end);
  },
  // Wild food: a quarter of their health back to whoever is hurt.
  forage: (p) => {
    if (!journey) return;
    const helped = mend(journey, FORAGE_MEND); saveJourney();
    return `${p.name}. ${helped ? `${helped} of the line-up ${helped === 1 ? "feels" : "feel"} better.` : "Nobody was hungry."}`;
  },
});
worldUp = true;
/** The menu page open now (the title, the Book's five, a result note, the versus book, the Book talking), when no fight, walk, scene or compendium has the keys. */
function menuPage(): HTMLElement | null {
  if (talking && !talkEl.hidden && !director.skippable) return talkEl; // the Book's talk stops the walk and the fight: the arrows walk its replies
  if (camp && !director.skippable) return campEl; // so does sitting at a believers' camp
  if ((m && !m.over) || world.shown || journalOpen || director.skippable) return null;
  return pages.open();
}
/** Close the fight and the cut-scene, and turn to `page` (or close the book on the scene). */
function hideScreens(page: HTMLElement | null = null) { director.cut(); pending = null; $("#hud").hidden = true; document.getElementById("gapNote")?.toggleAttribute("hidden", true); pages.show(page); }
/** The fight's stage (the arena, its beasts) and the screens put away, for the world. */
function clearStage() {
  for (const o of [arena, ...models, ...puppets.map((p) => p?.group)]) o?.removeFromParent();
  arena = null; models = []; puppets = [null, null]; m = null; trip = null;
  moveFx.clear();
  hideScreens();
}
function enterWorld() {
  if (!journey) { showStarters(); return; }
  clearStage();
  world.show(journey.party.map(asCreature));
  drawTogether();
  history.replaceState(null, "", room ? `?world=1&room=${room}` : partyId ? `?world=1&party=${partyId}` : "?world=1");
}
/** Back to a saved journey: into the world, and the Book has written where you were in its Journal (src/next.ts, #7208). */
function comeBack() {
  const there = !journey || world.resume(journey.at);
  enterWorld();
  // No place saved: the world opens in region 1, so go on to the region the recap names, at your next stone there (#8259).
  const at = journey ? frontier(journey).n : undefined;
  if (!there && at !== undefined && world.pose().region !== at) world.travel(at);
  if (journey) { for (const l of recap(journey, objective(journey).line)) tell("book", l, false); buzz("word"); }
  recapUntil = performance.now() + RECAP_MS;
}
/** Until when nobody else talks: you have just come back, and the Book wants you first. */
let recapUntil = 0;
const RECAP_MS = 6000;

// --- the title, a new game's opening, the Book's five, the Eldritch Compendium ------------------------------------------------------------
let startingOver = false, signInNote = "";
/** The title's sign-in row: the eqosys name once signed in. */
function drawAccount() {
  accountChip($("#account"), { note: signInNote, onSignIn: heardLogin });
}
/** A login came back from eqosys's window beside the game: everything that reads it, again, and no reload. */
function heardLogin() {
  signInNote = "";
  legend.signedIn();
  drawAccount(); drawReaders();
  if (world.shown) drawTogether();
  if (askedParty && !readersCode) joinReaders(askedParty);
}
/** The book's standing demand, in its own hand on the title scroll and the compendium (src/demand.ts). */
function drawDemand() {
  const note = notesOf(journey).at(-1); // the last thing it wrote about you, under what it wants
  for (const p of document.querySelectorAll("[data-demand]")) p.innerHTML = hand(demandOf(journey), true) + (note ? `<span class="ledger">${esc(note)}</span>` : "");
  retitle();
}
/** The Book's title: "The Compendium" until every trail's mythic is beaten, then what it always was (#3279). */
const bookTitle = () => (contacted(journey) ? "Contacts" : "The Compendium");
/** Writes the title on the open book's running head and on the button that opens it. */
function retitle() {
  const t = bookTitle(), head = document.querySelector("#journal h1 .rh:not(.chapter)"), btn = document.querySelector("#openJournal");
  if (head) head.textContent = t;
  btn?.setAttribute("title", `${t} (Tab)`); btn?.setAttribute("aria-label", t);
}
/** A line in the scribe's own hand, word by word (#7775 round 130): each word is its own span, so the pen can wander off
 *  the baseline (src/tome.css `.w`). The ink runs in dips (#7789 round 131): the pen is dipped at the start of the line
 *  and after each stop (`.`, `,`, `:`, `;`, `!`, `?`, a dash), never mid-phrase (#7811 round 133). The word just after a
 *  dip is `.dip`, heavy with ink (#7796 round 132). Through the run the quill dries a little with every letter: each
 *  letter carries `--ink`, how far it has faded, so the fade runs smoothly along the letters across the whole run, not
 *  one flat tone per word. Letters, not a text-clipped gradient: Chromium drops that under the rotated `.w`.
 *  Escapes the text. */
const STEP = 0.05, DRY = 0.36;
/** A pen never makes the same letter twice (#7839 round 135): the common letters (e, a, s, o, n, r) take one of three
 *  forms by how many times they have come up in the passage, `.f1` or `.f2` in src/tome.css (the first stays plain).
 *  Never t, whose altered forms read as a mark over it, nor an r before an n, which bent into "m" ("tum") (#7861 round 138). */
const FORMS = /^[easonr]$/i;
/** Only the open letters (e, a) borrow the other hand (#7855 round 137): a borrowed s, o, n or r brought its own side bearings and
 *  split words ("s tone", "skirmishe r"), so those keep their own font and take only the bent third form. */
const BORROW = /^[ea]$/i;
let words = 0;
const scrawl = (s: string) => {
  let i = 0;
  const seen = new Map<string, number>();
  // A pen never leaves a lone "I" or "a" at the end of a line (#7855 round 137): a one-letter word is written in one
  // span with the next, joined by a no-break space (the browser breaks between the inline-block words whatever the space).
  return s.split(" ").reduce<string[]>((all, w) => {
    const last = all.at(-1);
    if (last?.length === 1) all[all.length - 1] = `${last}\u00a0${w}`; else all.push(w);
    return all;
  }, []).map((w) => {
    const dip = i === 0, letters = [...w];
    const inked = letters.map((ch, j) => {
      const ink = Math.min(DRY, STEP * (i + j / letters.length));
      let form = "";
      // The no-break space joining a one-letter word keeps a full word gap (round 138: "I hit" had none).
      if (ch === "\u00a0") return `<span class="sp">\u00a0</span>`;
      if (FORMS.test(ch) && !(/r/i.test(ch) && /n/i.test(letters[j + 1] ?? ""))) {
        const k = ch.toLowerCase(), n = seen.get(k) ?? 0;
        seen.set(k, n + 1);
        if (n % 3 === 2 || (n % 3 === 1 && BORROW.test(ch))) form = ` class="f${n % 3}"`;
      }
      return `<span${form} style="--ink:${ink.toFixed(3)}">${esc(ch)}</span>`;
    }).join("");
    i = /[.,:;!?—-]$/.test(w) ? 0 : i + 1;
    // The pen never spaces two words alike (#7849 round 136): each word's letters sit up to 0.04em looser or tighter.
    const ls = 0.04 * wob(++words * 3.7);
    return `<span class="w${dip ? " dip" : ""}" style="--ls:${ls.toFixed(3)}em">${inked}</span>`;
  }).join(" ");
};
/** Each written line keeps its own hand (#7823 round 134): the scribe's wrist sits a little differently on every line, so
 *  a whole line rides a hair high or low (up to about 1.2px), climbs or sinks a little along its length (about 0.6°) and
 *  leans its own way. Measured after layout, since only the browser knows where a line wraps: every `.w` word on the same
 *  line gets that line's `--ly` (drift plus slope at its distance along) and `--lk` (lean), read by src/tome.css `.w`. */
const wob = (n: number) => { const s = Math.sin(n * 12.9898) * 43758.5453; return (s - Math.floor(s)) * 2 - 1; };
function hands(root: Element) {
  root.querySelectorAll<HTMLElement>("ol.lineup .entry .prose, .book-says p, p.jot").forEach((p, pi) => {
    let top = NaN, n = -1, x0 = 0, drift = 0, slope = 0, lean = 0;
    for (const w of p.querySelectorAll<HTMLElement>(".w")) {
      if (!(Math.abs(w.offsetTop - top) < 4)) {
        top = w.offsetTop; x0 = w.offsetLeft; n++;
        const k = pi * 31 + n * 7 + 1;
        drift = 1.2 * wob(k); slope = Math.tan((0.6 * wob(k + 0.5) * Math.PI) / 180); lean = 1.2 * wob(k + 0.25);
      }
      w.style.setProperty("--ly", `${(drift + (w.offsetLeft - x0) * slope).toFixed(2)}px`);
      w.style.setProperty("--lk", `${lean.toFixed(2)}deg`);
    }
  });
}
/** Lines only wrap once the page is laid out (and again when it is resized), so the hand is set then. */
let handsOn: ResizeObserver | null = null;
const handsLater = (root: Element) => {
  handsOn ??= new ResizeObserver((all) => all.forEach((e) => hands(e.target)));
  handsOn.observe(root);
  requestAnimationFrame(() => hands(root));
};
function hand(ask: string, signed: boolean) {
  // a short ask is underlined whole; in a longer note only the sentence that says what to press
  const said = ask.length <= 120 ? `<span class="ask">${esc(ask)}</span>` : `<span class="ask long">${ask.split(/(?<=[.!?:]) /).map((s) => (/\bpress\b/i.test(s) ? `<span class="do">${esc(s)}</span>` : esc(s))).join(" ")}</span>`;
  return `${said}${signed ? `<span class="sig">${esc(SIGNATURE)}</span>` : ""}`;
}
/** The book's line on a result note, under its heading (src/demand.ts reactionOf). */
const reaction = (o: Outcome) => { const r = reactionOf(o, journey); return `<p class="demand">${hand(r.ask, r.signed)}</p>`; };
// --- the Book talks back (src/book.ts): at a beat the journey stops until you answer ------------------------------
// A beat queues a moment. Once you are back on your feet in the world the Book asks it in its Journal, in its own blood:
// a beat the story turns on opens the Book itself and holds it open until you answer; anything else only buzzes, and
// waits for you to open it (src/told.ts). The walk waits while it is open. In a party only the host's buttons work; the rest see who it waits on.
/** `page` counts the lead-in pages already turned (book.ts `lead`): the Book asks once they all are. */
let talking: { m: Moment; said: string | null; page: number } | null = null;
/** The party the Book answers to (src/book-party.ts), joined from `?party=CODE`; `talkParty` set by the harness overrides its seat. */
let readers: ReturnType<typeof bookParty> | null = null, readersCode: string | null = null, talkParty: Seat | null | undefined;
const talkSeat = () => (talkParty !== undefined ? talkParty : readers?.seat() ?? null);
const talkHold = () => holdOf(talkSeat(), !!readers?.freed());
const talks: Moment[] = [];
/** What the Book is buzzing to ask you: yours to open, or to leave. */
let waiting: Moment | null = null;
const talkEl = Object.assign(document.createElement("div"), { id: "bookTalk", className: "booktalk" });
talkEl.hidden = true;
document.body.append(talkEl);
/** A beat happened: queue what the Book has to say about it, if anything. True when it had something. */
function say(beat: Beat, ctx: Ctx = {}): boolean {
  const j = journey ?? opening;
  if (!j) return false;
  const mo = momentFor(beat, j, { name: login()?.name, ...ctx });
  if (!mo || talking?.m.talk.id === mo.talk.id || talks.some((t) => t.talk.id === mo.talk.id)) return false;
  talks.push(mo);
  return true;
}
/** Lines this sitting only (where you were when you came back); the ink not yet written in; the last line's time. */
const asides: Told[] = [], wet = new Set<number>();
let lastTold = 0;
/** The Book writes a line in its Journal, or your answer after it. `keep` false: gone once you leave the page. */
function tell(by: Told["by"], line: string, keep = true) {
  if (!journey) return;
  const t: Told = { at: (lastTold = Math.max(Date.now(), lastTold + 1)), by, line };
  if (keep) { keepTold(journey, t); saveJourney(); } else asides.push(t);
  wet.add(t.at);
}
/** The Book remarks on something: written in its Journal for you to open and read, never over the walk. `idle` is trail
 * chatter, which only lights the wheel, and of which only the newest waits unread. */
let idleAt = 0;
function murmur(line: string, idle = false) {
  if (!journey) return;
  const drop = asides.findIndex((t) => wet.has(t.at) && (t.line === line || (idle && t.at === idleAt)));
  if (drop >= 0) wet.delete(asides.splice(drop, 1)[0]!.at);
  tell("book", line, false);
  if (idle) idleAt = lastTold;
  buzz(idle ? "soft" : "word");
}
/** The Book wants you. You feel it: the edge of what you see goes red with your pulse, and its wheel throbs until you
 * open it. `soft` only lights the wheel; `dread` is for something waking. */
const psychic = Object.assign(document.createElement("div"), { id: "psychic", className: "psychic", hidden: true });
psychic.setAttribute("aria-hidden", "true");
psychic.addEventListener("animationend", (e) => { if (e.target === psychic) psychic.hidden = true; });
document.body.append(psychic);
let buzzing: "soft" | "word" | "dread" | null = null;
function buzz(how: "soft" | "word" | "dread") {
  const rank = { soft: 1, word: 2, dread: 3 } as const, b = $("#openJournal");
  if (!buzzing || rank[how] > rank[buzzing]) buzzing = how;
  b.dataset.buzz = buzzing; b.dataset.key = touchy ? "" : keyName(keymap.get("journal")[0] ?? "");
  b.setAttribute("aria-label", "The Book wants you: open it");
  if (how === "soft") return;
  psychic.hidden = true; psychic.className = `psychic ${how}`; void psychic.offsetWidth; psychic.hidden = stillPages();
  pen.hum(how === "dread");
  if (navigator.userActivation?.hasBeenActive) navigator.vibrate?.(how === "dread" ? [70, 90, 120, 420, 70, 90, 120] : [40, 90, 70]);
}
function calm() {
  buzzing = null; psychic.hidden = true;
  const b = $("#openJournal"); delete b.dataset.buzz; b.setAttribute("aria-label", "The Compendium");
}
/** Take up a moment: its story pages first, then what it asks goes in the Journal. */
function read(mo: Moment) { talking = { m: mo, said: null, page: 0 }; keys.clear(); if (!mo.lead.length) pose(mo); }
function pose(mo: Moment) { if (mo.recall) tell("book", mo.recall); tell("book", mo.ask); }
/** The next of its story pages, or the Journal after the last. */
function turnStory() {
  if (!talking || talking.said !== null || talking.page >= talking.m.lead.length) return;
  const was = tomeNow();
  if (++talking.page === talking.m.lead.length) pose(talking.m);
  if (journalOpen) { drawJournal(false); turnPage(true, was); }
}
/** The Book will not shut on this one. */
const holdsYou = () => !!journey && !!talking && talking.said === null && mustAnswer(talking.m.talk);
let balked: Moment | null = null;
function balk() {
  const tome = $("#journal").querySelector<HTMLElement>(".tome");
  if (tome && !stillPages()) tome.animate([0, -7, 6, -4, 2, 0].map((x) => ({ transform: `translateX(${x}px)` })), { duration: 320 });
  if (!talking || balked === talking.m || talking.page < talking.m.lead.length) return;
  balked = talking.m; tell("book", BALK, false); drawJournal();
}
/** Draws what the Book is saying: in its Journal, or over a new game, which has no Journal yet, on its first spread. */
function drawTalk() {
  if (journey || !talking) { talkEl.hidden = true; talkEl.innerHTML = ""; if (journalOpen && tab === "journal") drawJournal(); return; }
  const { m: mo, said } = talking, h = talkHold();
  const lead = said === null ? mo.lead[talking.page] : undefined;
  const buttons = lead !== undefined ? `<button data-next>${icon("arrow-right")} Go on</button>`
    : said !== null
    ? `<button class="go" data-go>${icon("arrow-right")} Go on</button>`
    : mo.talk.replies.map((r) => `<button data-r="${esc(r.id)}"${h.canAnswer ? "" : " disabled"}>${esc(r.say)}</button>`).join("");
  const lines = `<p class="demand">${lead !== undefined ? hand(lead, false) : said !== null ? hand(said, false) : hand(mo.ask, signedOf(mo.talk))}</p>`;
  const wait = h.note && said === null && lead === undefined ? `<p class="wait">${esc(h.note)}</p>` : "";
  // the whole spread, like the title: a plate facing its words
  const again = talkEl.dataset.open === mo.talk.id;
  talkEl.dataset.open = mo.talk.id;
  talkEl.classList.add("first-open");
  talkEl.innerHTML = `<div class="title" role="dialog" aria-label="The Book"><div class="tome paper opening-spread${again ? " again" : ""}"><i class="boards" aria-hidden="true"></i><div class="leaf">`
      + `<div class="page recto"><p class="imprint-head">The Compendium</p>${lines}<hr class="flourish" /><div class="menu replies">${buttons}</div>${wait}</div>`
      + `<div class="page verso"><figure class="plate" aria-hidden="true"><div class="frontis">${emblem("title")}</div><span class="ring">${ring()}</span></figure><p class="plate-caption">It fell on your chest. It is warm.</p></div></div></div></div>`;
  talkEl.hidden = false;
  const paper = talkEl.querySelector<HTMLElement>(".paper");
  if (paper) thumb(paper, 0);
  if (paper?.parentElement && !again) void turnCover(paper.parentElement, paper, true, 1500, 550);
}
/** Answer the open moment with reply `id`: this page's click, or the host's answer arriving at a guest's page. A click
 * on a held page does nothing; the host's own answer goes out to the party. */
function replyBook(id: string, fromHost = false): string | null {
  const j = journey ?? opening;
  if (!talking && waiting && fromHost) { read(waiting); waiting = null; } // the host answered before you had opened yours
  if (!talking || talking.said !== null || !j || (!fromHost && !talkHold().canAnswer)) return null;
  const mo = talking.m, talk = mo.talk.id, got = answerBook(j, mo, id);
  if (!got) return null;
  if (talking.page < mo.lead.length) { talking.page = mo.lead.length; if (journey) pose(mo); }
  if (!fromHost) readers?.answered(talk, id);
  tell("you", mo.talk.replies.find((r) => r.id === id)!.say); tell("book", got.said);
  saveJourney(); talking.said = got.said; drawTalk(); drawDemand();
  if (got.named) say("named", mo.ctx);
  if (journey && !journalOpen) { talking = null; buzz("word"); }
  return got.said;
}
talkEl.addEventListener("click", (e) => {
  const b = (e.target as Element).closest<HTMLButtonElement>("button");
  if (!b || b.disabled) return;
  if (b.dataset.r) replyBook(b.dataset.r);
  else if (b.dataset.next !== undefined && talking) { talking.page++; drawTalk(); }
  else if (b.dataset.go !== undefined) { talking = null; drawTalk(); afterTalk(); }
});
/** The Book has had its say: in a new game's opening, its five come next. */
function afterTalk() { if (!journey && opening && !talking && !talks.length) showStarters(); }
/** A jump link (`?faction=office.3`): a scratch journey at that step, the regions before it won, and you a few steps
 * from whoever waits there. Nothing of it is saved over your own journey. */
function jumpToStage(id: string) {
  const at = stepOf(id), j = jumpTo(id);
  if (!at || !j) return;
  keepJourney = false; world.scratch();
  journey = j;
  enterWorld();
  for (let n = 1; n < at.stage.n; n++) world.beat(n);
  world.travel(at.stage.n);
  const spot = stageSpot(at.faction, at.stage.n, at.stage.k);
  if (spot && !world.teleport(spot.x - 9, spot.z)) world.teleport(spot.x, spot.z); // a few steps off, or on them if that is water
  history.replaceState(null, "", `?world=1&faction=${id}`);
}

// --- the three factions behind you (src/factions/engine.ts): walk up to one, hear them out, answer, fight their team ------
/** The step you have walked up to, between its hail and the end of its fight. */
let facing: Scene | null = null;
/** The sheet over the world while someone of a faction has the floor: who, what they have said so far, your replies (a
 * quest step's question), the team waiting when a fight is on offer, and whose fight that is. */
let sheet: { who: string; said: string[]; replies: { id: string; say: string }[]; team: FactionFoe[] | null; rival: Pick<Rival, "faction" | "stage" | "post" | "crew" | "pen" | "evening" | "leader">; n: number; k: number;
  /** A chance meeting's answer (src/road.ts): what comes of reply `id`. Yours alone, party or not. */ take?: (id: string) => string[] } | null = null;
const factionEl = Object.assign(document.createElement("div"), { id: "factionTalk", className: "booktalk" });
factionEl.hidden = true;
document.body.append(factionEl);
/** What a faction's moment knows of the world: the time, where you stand on the trail, the hour, how many of you there
 * are (the friends walking this region with you, or the party reading the Book with you, whichever is more). */
function factionCtx(): FactionCtx {
  const n = world.pose().region, walking = 1 + (online ? friendsNow(online, n, performance.now()).length : 0);
  return { now: Date.now(), n, k: Math.min(SECTIONS - 1, journey ? cleared(journey, n) : 0), night: world.ambient().night > 0.5, party: Math.max(walking, readers?.size() ?? 1) };
}
/** In a party the host answers a faction's question for everyone (book-party.ts), as they answer the Book. */
const sheetHold = () => holdOf(talkSeat(), !!readers?.faction.freed(), facing?.who.name);
const postAt = (id: string): Manned | undefined => (journey ? postsIn(journey, Number(id.split(":")[1]), factionCtx()).find((p) => p.id === id) : undefined);
/** The camera has turned to what the page is about, so the page sits beside it (.booktalk.beside) and the view holds. */
let beside = false;
/** Turns the camera to a thing on the trail, then opens its page beside it (src/framing.ts); `missed` when a chase began meanwhile. */
function turnThen(to: { x: number; z: number; yaw: number }, size: { tall: number; reach: number; up: number }, page: () => void, missed: () => void, again = false) {
  // close up, one of your own could stand right in front of it
  const pack = size.reach < 1 ? world.walkers().filter((q) => !q.den).map((q) => ({ x: q.x, z: q.z, reach: reachOf(body(creature(q.id))) })) : [];
  const p = world.pose(), s = turnTo({ at: { x: to.x, y: Math.max(0, world.groundAt(to.x, to.z)), z: to.z }, tall: size.tall, reach: size.reach, yaw: Math.PI / 2 - to.yaw },
    { yaw: 0, reach: size.reach, screen: { w: innerWidth, h: innerHeight }, you: { x: p.x, y: 0, z: p.z }, pack, still: stillPages() }, size.up, LENS, world.groundAt, again);
  if (!director.play(s)) { page(); return; }
  boat = { s, started: false, then: () => { if (world.hunted) { missed(); return; } beside = true; page(); if (!sheet) beside = false; } };
}
/** Someone on foot: their hat, and the diamond over one who waits. */
const PERSON = { tall: 2.3, reach: 0.7, up: 0.12 };
/** The camera turns to a faction's or a leader's person, then `page` opens: in full the first time `who` is met on this device, quickly after that (#8542). */
function hello(who: string, f: Figure, page: () => void) {
  const key = `hello:${who}`;
  turnThen({ ...f, yaw: facingOf(f) }, PERSON, () => { filmsSeen.add(key, "entrance"); page(); }, () => rivalsReached.delete(f.id), filmsSeen.has(key, "entrance"));
}
function drawSheet() {
  factionEl.hidden = !sheet;
  if (!sheet) beside = false;
  factionEl.classList.toggle("beside", beside);
  if (!sheet) { factionEl.innerHTML = ""; return; }
  const h = sheet.replies.length && !sheet.take ? sheetHold() : { canAnswer: true, note: null };
  const buttons = sheet.replies.length ? sheet.replies.map((r) => `<button data-r="${esc(r.id)}"${h.canAnswer ? "" : " disabled"}>${esc(r.say)}</button>`).join("")
    : sheet.team?.length ? `<button class="go" data-fight>${icon("shield")} ${sheet.rival.evening ? "Fight it" : `Fight their ${sheet.team.length}`}</button><button data-go>${icon("map")} Walk on</button>`
    : `<button class="go" data-go>${icon("arrow-right")} Go on</button>`;
  factionEl.innerHTML = `<div class="note paper" role="dialog" aria-label="${esc(sheet.who)}"><h2>${esc(sheet.who)}</h2>${sheet.said.map((s) => `<p class="spoken">${esc(s)}</p>`).join("")}<div class="replies">${buttons}</div>${h.note ? `<p class="wait">${esc(h.note)}</p>` : ""}</div>`;
}
const spoken = (...said: (string | null)[]) => said.filter((s): s is string => !!s);
/** Walk up to faction f's waiting step: they meet you (the first time), say their piece and ask. False when nothing of theirs waits. */
function faceStage(f: FactionId): boolean {
  if (!journey || sheet) return false;
  const sc = approachFaction(journey, f, factionCtx());
  if (!sc) return false;
  facing = sc; saveJourney(); keys.clear();
  sheet = { who: `${sc.who.name}, ${FACTION[f].short}`, said: spoken(sc.aside, sc.hail, sc.ask), replies: sc.replies, team: sc.team, rival: { faction: f, stage: sc.stage.id }, n: sc.stage.n, k: sc.stage.k };
  drawSheet();
  if (sc.replies.length) readers?.faction.opened();
  return true;
}
/** Walk up to a post: the line about the place, the rank's hail, and its team unless it is resting. */
function facePost(p: Manned): boolean {
  if (!journey || sheet) return false;
  const h = hailPost(journey, p, factionCtx());
  saveJourney(); keys.clear();
  sheet = { who: `${p.rank.title}, ${FACTION[p.faction].short}`, said: spoken(h.aside, h.line, h.hail), replies: [], team: h.team, rival: { faction: p.faction, post: p }, n: p.post.n, k: p.post.k };
  drawSheet();
  return true;
}
/** A leader on the rival ladder has the floor (src/ladder.ts): fight them, or tell them something about the other side. */
function faceLeader(s: Side): boolean {
  if (!journey || sheet) return false;
  const j = journey, r = rungOf(s.id)!, m = meetLeader(j, s);
  keys.clear();
  sheet = { who: `${s.leader}, ${s.group}`, said: m.said, replies: m.replies, team: null, rival: { leader: s.id }, n: r.n, k: r.k, take: (id) => {
    if (id === "fight") { if (sheet) sheet.team = teamOf(j, s); return ["Right, then."]; }
    const got = tellLeader(j, s);
    saveJourney();
    return spoken(got);
  } };
  drawSheet();
  return true;
}
/** The Deepcut crew at the bottom of a cave has the floor (src/under-roads.ts), or, their pen open, the Underkin by the cache. */
function facePen(c: DeepCrew): boolean {
  if (!journey || sheet) return false;
  const open = freed(journey, c.n);
  keys.clear();
  sheet = { who: open ? `${c.kin}, the Underkin` : `${c.leader}, ${c.crew}`, said: [open ? c.thanks : c.hail], replies: [], team: open ? null : penTeam(c), rival: { pen: c.n }, n: c.n, k: SECTIONS - 1 };
  drawSheet();
  return true;
}
/** Who stands at the bottom of the cave you are down: its crew, or one of the Underkin once you have won. Nobody until you are near the great room. */
function caveFolk(j: Journey, down: NonNullable<ReturnType<typeof world.cave>>): Figure[] {
  const { pen, n, chambers } = down.c, c = crewOf(n), deep = chambers.at(-1)!;
  if (!pen || !c) return [];
  const mid = down.spot({ x: deep.x, z: deep.z, yaw: 0 });
  if (Math.hypot(down.me.x - mid.x, down.me.z - mid.z) > deep.r + 6) return [];
  if (freed(j, n)) return [{ id: `kin:${n}`, faction: "underkin", name: c.kin, sub: "The Underkin", ...down.spot(pen.kin) }];
  return pen.crew.map((at, i) => ({ id: i ? `crew:${n}:${i}` : `pen:${n}`, faction: "deepcut", ...(!i && { quest: true, name: c.leader, sub: c.crew }), ...down.spot(at) }));
}
/** Answer the step's question with reply `id`: what they say back, and their team if that starts the fight. This page's
 * click (held in a party until the host answers), or the host's answer arriving; the host's own goes out to the party. */
function answerSheet(id: string, fromHost = false): string | null {
  if (sheet?.take) { const was = sheet, said = was.take!(id); if (sheet === was) { was.said = said; was.replies = []; delete was.take; } drawSheet(); return said.join(" "); } // a wrong answer puts up a sheet of its own
  if (!journey || !sheet || !facing || !sheet.replies.length || (!fromHost && !sheetHold().canAnswer)) return null;
  const got = replyFaction(journey, facing, id, factionCtx());
  if (!got) return null;
  if (!fromHost) readers?.faction.answered(facing.stage.id, id);
  saveJourney();
  sheet.said = spoken(got.said, got.ink ? `They hand you ${got.ink === 1 ? "a drop" : `${got.ink} drops`} of ink for your next fight.` : null);
  sheet.replies = []; sheet.team = got.team;
  drawSheet();
  return got.said;
}
/** Take the fight on offer: their team, one after another, where their section's fights happen. */
function fightSheet(): boolean {
  const s = sheet, region = s && REGIONS[s.n - 1];
  if (!s?.team?.length || !region || !journey) return false;
  sheet = null; drawSheet();
  setOut(region, "rival", rivalFoe(s.team[0]!), s.k, { ...s.rival, team: s.team, i: 0 });
  if (s.rival.faction) online?.rival(s.rival.faction);
  return !!trip;
}
/** You beat the crew in region n's cave: you are still down there, before the open pen. */
function backDown(n: number) {
  const c = caveOf(n), deep = c?.chambers.at(-1);
  if (!c?.pen || !deep || !world.enterCave(c.id)) return;
  world.standCave(deep.x, deep.z); world.faceCave(c.pen.kin.x, c.pen.kin.z);
}
/** A faction's fight is over, won or lost: the engine keeps it, and what they say goes on the result note. */
function rivalSays(r: Rival, won: boolean): string {
  if (!journey) return "";
  if (r.crew !== undefined) { const said = crewFought(journey, r.crew, won); saveJourney(); return `<b>${esc(OPINION.name)}.</b> ${esc(said)}`; }
  const held = r.pen !== undefined && crewOf(r.pen);
  if (held) { const said = penFought(journey, held, won); saveJourney(); return `<b>${esc(held.leader)}.</b> ${esc(said)}${won ? " The pen is open." : ""}`; }
  if (r.evening) { const said = foughtAt(journey, r.evening, won); saveJourney(); evenings.again(); return esc(said); }
  const side = r.leader ? leaderOf(r.leader) : undefined;
  if (side) {
    const said = dueled(journey, side, won); saveJourney(); figuresAt = -1e9;
    if (won) murmur(rungOf(side.id)!.book);
    return `<b>${esc(side.leader)}.</b> ${esc(said)}${won ? ` <s class="rust">${esc(side.group)}</s>` : ""}`;
  }
  if (!r.faction) return "";
  const ctx = factionCtx(), said = r.stage ? foughtFaction(journey, r.faction, r.stage, won, ctx) : r.post ? postFought(journey, r.post, won, ctx) : "";
  return `<b>${esc(FACTION[r.faction].short)}.</b> ${esc(said || "They say nothing.")}`;
}
factionEl.addEventListener("click", (e) => {
  const b = (e.target as Element).closest<HTMLButtonElement>("button");
  if (!b || b.disabled) return;
  if (b.dataset.r) answerSheet(b.dataset.r);
  else if (b.dataset.fight !== undefined) fightSheet();
  else { sheet = null; drawSheet(); }
});

// --- the believers (src/believers.ts): a crowd of friendly conspiracy folk at each region's first campfire ----------
let camp: { who: string; said: string[]; list?: string[] } | null = null;
const campEl = Object.assign(document.createElement("div"), { id: "campVisit", className: "booktalk" });
campEl.hidden = true;
document.body.append(campEl);
function drawCamp() {
  campEl.hidden = !camp;
  campEl.innerHTML = !camp ? ""
    : `<div class="note paper" role="dialog" aria-label="${esc(camp.who)}"><h2>${esc(camp.who)}</h2>${camp.said.map((s) => `<p class="spoken">${esc(s)}</p>`).join("")}${camp.list?.length ? `<ul class="marks">${camp.list.map((s) => `<li>${esc(s)}</li>`).join("")}</ul>` : ""}<div class="replies"><button class="go" data-go>${icon("arrow-right")} ${esc(BELIEVERS.goOn)}</button></div></div>`;
}
/** Sit at a believers' camp (fire id): who they are the first time, their line for the keepers you've beaten in their
 * region and a hint, saved as seen. False when it is not a camp or there is no journey. */
function sitAtCamp(id: string): boolean {
  const g = CAMPS.get(id);
  if (!journey || !g) return false;
  const v = visitCamp(journey, g);
  camp = { who: v.convention ? BELIEVERS.convention.title : g.name, said: v.said, ...(v.convention && { list: conventionHints(journey).map((h) => h.line) }) }; saveJourney(); keys.clear(); drawCamp();
  figuresAt = -1e9; // the convention's marks go on the map at once
  return true;
}
campEl.addEventListener("click", (e) => { if ((e.target as Element).closest("[data-go]")) { camp = null; drawCamp(); } });

// The faction people on the ground (src/world/posts.ts, rivals-view.ts): a quest step's person by the stone of its section,
// the posts round the stones behind you. Who stands where changes slowly, so it is worked out twice a second; the one
// you walk up to speaks, once a visit. The believers sit round their camp's fire in the region you are in (they speak
// when you sit at the fire, not when you walk up).
const rivals = rivalsView(scene, (x, z) => world.groundAt(x, z), camera, $("#worldHud"));
const rivalsReached = new Set<string>();
let figures: (Figure & { stage?: FactionId; post?: Manned; leader?: Side })[] = [], figuresAt = -1e9;
function stepRivals(now: number) {
  if (!journey) { rivals.hide(); return; }
  const j = journey, down = world.cave();
  if (down) { // down a cave there is nobody but who stands at the bottom of it
    figures = caveFolk(j, down); figuresAt = -1e9;
    rivals.update(figures, now / 1000, down.me);
    const c = crewOf(down.c.n);
    if (c && !sheet && !talking && !director.beat && walkedUp(down.me, figures.slice(0, 1), rivalsReached).length) facePen(c);
    return;
  }
  const p = world.pose();
  if (now - figuresAt > 500) {
    figuresAt = now;
    const ctx = factionCtx();
    const waits = waitingAll(j, ctx);
    const who = (f: FactionId, id: string) => FACTION[f].people.find((x) => x.id === id)?.name ?? FACTION[f].short;
    figures = [
      ...waits.filter((w) => w.stage.n === p.region).flatMap((w) => { const at = stageSpot(w.faction, w.stage.n, w.stage.k); return at ? [{ id: `stage:${w.faction}`, faction: w.faction, quest: true, stage: w.faction, name: who(w.faction, w.stage.who), sub: `${FACTION[w.faction].short} · ${w.stage.title}`, ...at }] : []; }),
      ...postsIn(j, p.region, ctx).flatMap((post) => { const at = postSpot(post.id); return at ? [{ id: post.id, faction: post.faction, resting: post.resting, post, name: post.rank.title, sub: FACTION[post.faction].short, ...at }] : []; }),
      ...leadersIn(j, p.region).map(({ side, at }) => ({ id: `leader:${side.id}`, faction: side.wear, quest: true, leader: side, name: side.leader, sub: side.group, ...at })),
      ...BELIEVERS.groups.filter((g) => g.n === p.region).flatMap((g) => campers(g).map((c, i) => ({ ...c, faction: g.id, ...(i === 0 && { name: g.name, sub: g.camp === g.name ? "Believers" : g.camp }) }))),
    ];
    // the map marks every step waiting behind you, wherever it is, and the posts of the region you are in
    world.pins([
      ...waits.flatMap((w) => { const at = stageSpot(w.faction, w.stage.n, w.stage.k); return at ? [{ ...at, colour: COAT_CSS[w.faction], quest: true }] : []; }),
      ...figures.filter((f) => f.post).map((f) => ({ x: f.x, z: f.z, colour: COAT_CSS[f.faction], dim: f.resting })),
      ...figures.filter((f) => f.leader).map((f) => ({ x: f.x, z: f.z, colour: COAT_CSS[f.faction], quest: true })),
      ...evenings.pins(),
      ...legend.pins(), // a legend on its way, or up
      // after the convention, every believer's hint at once: a gold ring on the stone of the section they point at
      ...conventionHints(j).flatMap((h) => { const at = TRAILS.get(h.n)?.stones[h.k]; return at ? [{ x: at.x, z: at.z, colour: "#d4a73a", hint: true }] : []; }),
    ]);
  }
  rivals.update(figures, now / 1000, p);
  if (sheet || talking || director.beat || world.hunted) return;
  const up = walkedUp(p, figures, rivalsReached)[0];
  if (!up) return;
  const { stage, post, leader } = up;
  if (stage) hello(`${stage}:${up.name}`, up, () => faceStage(stage)); else if (post) hello(post.id, up, () => facePost(post)); else if (leader) hello(leader.id, up, () => faceLeader(leader));
}

// Who you meet on the road (src/road.ts): the Second Opinion's show in this region, and a chance meeting in some sections.
const road = roadView(scene, (x, z) => world.groundAt(x, z), camera, $("#worldHud"));
const roadReached = new Set<string>();
let roadAt = -1e9, onRoad: RoadThing[] = [], show: Show | undefined, showAt: ReturnType<typeof crewSpot>, meetings: ReturnType<typeof meetingsIn> = [];
/** The Second Opinion have the floor: their piece, then their fight; at the last one, their ink. */
function faceCrew(s: Show): boolean {
  if (!journey || sheet) return false;
  const k = crewK(journey, s.n) ?? CREW_K;
  keys.clear();
  sheet = { who: OPINION.name, said: hail(journey, s), replies: [], team: s.help ? null : crewTeam(s, k), rival: { crew: s.n }, n: s.n, k };
  if (s.help) { giveInk(journey, 3); crewFought(journey, s.n, true); saveJourney(); sheet.said.push("They hand you 3 drops of ink for your next fight."); }
  drawSheet(); murmur(s.book); roadAt = -1e9;
  return true;
}
function faceMeeting(m: Meeting, n: number, k: number): boolean {
  if (!journey || sheet) return false;
  keys.clear();
  sheet = { who: m.who, said: [...m.says], replies: m.replies, team: null, rival: {}, n, k, take: (id) => {
    const got = journey && answer(journey, m, id);
    if (!got) return [];
    metAt(journey!, n, k); saveJourney(); murmur(m.book);
    return spoken(got.said, got.ink ? `You have ${got.ink === 1 ? "a drop" : `${got.ink} drops`} more ink for your next fight.` : null);
  } };
  drawSheet();
  return true;
}
/** The three of them and what they came in. */
const CREW_SIZE = { tall: 2.6, reach: 3.6, up: 0.14 };
function stepRoad(now: number) {
  if (!journey) { road.hide(); return; }
  const p = world.pose(), j = journey;
  if (now - roadAt > 500) {
    roadAt = now;
    // a meeting stays put while you are near it, though it is done or the sun goes down
    const fresh = meetingsIn(j, p.region, world.ambient().night > 0.5), near = meetings.filter((q) => Math.hypot(q.at.x - p.x, q.at.z - p.z) < 60);
    meetings = [...near, ...fresh.filter((q) => !near.some((o) => (o.k === q.k && o.at.x === q.at.x) || o.m.id === q.m.id))];
    // beaten, they stand there arguing until you have walked away
    const k = crewK(j, p.region), next = k === undefined ? undefined : showIn(j, p.region), stay = !next && show && showAt && Math.hypot(showAt.x - p.x, showAt.z - p.z) < 60;
    if (!stay) { show = next; showAt = next && crewSpot(next.n, k); }
    const at = showAt;
    onRoad = [...(show && at ? [{ id: `crew:${show.n}`, crew: show.vehicle, name: OPINION.name, sub: show.disguise, ...at }] : []),
      ...meetings.map((q) => ({ id: q.m.id, prop: q.m.prop, name: q.m.who, sub: "", ...q.at }))];
  }
  road.update(onRoad, now / 1000, p, world.ambient().night);
  if (sheet || talking || camp || director.beat || world.foe() < 40 || roadAt === Infinity) return;
  const up = walkedUp(p, onRoad, roadReached)[0];
  if (!up) return;
  const mt = meetings.find((q) => q.m.id === up.id);
  if (mt) {
    if (j.road?.met[mt.m.id] !== undefined) return;
    const own = road.size(up.id) ?? { ...mt.at, ...PERSON };
    turnThen({ x: own.x, z: own.z, yaw: mt.at.yaw }, ownSize(own), () => faceMeeting(mt.m, p.region, mt.k), () => roadReached.delete(up.id), metBefore(mt.m));
  }
  else if (show && up.id === `crew:${show.n}` && j.road?.crew[show.n] !== "won") { const s = show; turnThen(showAt ?? { ...p, yaw: 0 }, CREW_SIZE, () => faceCrew(s), () => roadReached.delete(up.id)); }
}

// The evenings (src/evening-desk.ts): stories beside the trail.
const evenings = eveningDesk(scene, (x, z) => world.groundAt(x, z), camera, $("#worldHud"), {
  journey: () => journey, pose: world.pose, dark: () => world.ambient().night > 0.5,
  busy: (aboard) => !!(sheet || talking || camp || director.beat || world.hunted) || !world.shown || (!aboard && world.foe() < 25),
  ride: world.ride, say: (l) => world.note(esc(l), 6000), riders: (now) => (online ? friendsNow(online, world.pose().region, now).filter((f) => f.train) : []),
  wait: () => (online ? undefined : () => world.waitFor(21)),
  turn: turnThen, show: (t) => { keys.clear(); sheet = t; drawSheet(); }, saved: () => saveJourney(), murmur: (line) => murmur(line),
});

/** Takes up the next queued moment when nothing else has the screen: the story opens the Book, the rest buzzes. */
function nextTalk() {
  if (talking || !talks.length || director.beat) return;
  if (!journey) { talking = { m: talks.shift()!, said: null, page: 0 }; keys.clear(); drawTalk(); readers?.opened(); return; }
  // on your feet, with nothing else to look at: a fight, its result, a scene or someone talking comes first
  if (!world.shown || world.hunted || m || paused || journalOpen || sheet || camp || bookDial.shown || !cineEl.hidden || !$("#result").hidden) return;
  const story = talks.findIndex((t) => mustAnswer(t.talk));
  if (story >= 0) {
    const mo = talks.splice(story, 1)[0]!;
    // you feel it, you stop, and it opens
    buzz("dread"); read(mo); readers?.opened();
    setTimeout(() => { if (talking?.m === mo && !journalOpen) openJournal(true); }, stillPages() ? 0 : 1100);
    return;
  }
  if (waiting) return;
  const held = talks.some((t) => t.talk.beat === "bind"); // it held in the end: "it broke free" is stale
  waiting = talks.shift()!;
  if (held && waiting.talk.beat === "bind-fail") { waiting = null; return; }
  buzz(waiting.talk.beat === "stir" ? "dread" : "word"); readers?.opened();
}
// The title's party row, under the account row: signed in, a button makes a party (or, in one, copies its link) and a
// line says who answers the Book for everyone.
const readersEl = Object.assign(document.createElement("div"), { id: "readers", className: "account" });
$("#account").after(readersEl);
let readersNote = "";
function drawReaders() {
  const s = readers?.seat(), label = readersCode ? "Copy the party link" : "Read the Book with a party";
  const line = readersCode ? `Party ${readersCode}: ${s ? (s.host ? "you answer the Book for everyone" : `${s.hostName} answers the Book for everyone`) : "waiting for someone to join"}` : "";
  readersEl.innerHTML = login() ? `<button data-readers title="${label}" aria-label="${label}">${icon("users")}</button>${line || readersNote ? `<small class="note">${esc(readersNote || line)}</small>` : ""}` : "";
}
readersEl.addEventListener("click", async (e) => {
  if (!(e.target as Element).closest("[data-readers]")) return;
  if (!readersCode) {
    const code = await party().make();
    if (!code) { readersNote = "eqosys would not make a party just now."; drawReaders(); return; }
    joinReaders(code);
  }
  readersNote = "";
  await navigator.clipboard?.writeText(`${location.origin}${location.pathname}?party=${readersCode}`).then(() => { readersNote = "Party link copied."; }, () => {});
  drawReaders();
});
/** Read the Book with a party: `?party=CODE` once signed in (the party row's button makes one and joins it here). */
function joinReaders(code: string) {
  readers?.leave();
  readersCode = code;
  readers = bookParty(party(), code, {
    // eqosys's party knows each member by the id its token carries, so the seat is found by that, not by a name two friends may share
    name: () => login()?.name, id: () => { const l = login(); return l ? peek(l.token)?.sub : undefined; },
    open: () => (talking ? (talking.said === null ? talking.m.talk.id : null) : waiting?.talk.id ?? null),
    answer: (r) => void replyBook(r, true), changed: () => { drawTalk(); drawSheet(); drawReaders(); },
    faction: { open: () => (sheet?.replies.length && facing ? facing.stage.id : null), answer: (r) => void answerSheet(r, true) },
  });
}
/** The landing's printed words (content/landing.json, `bun run cms`): each `data-copy="section.key"` in index.html; a list is one line each. */
function printLanding() {
  const copy = new Map<string, unknown>(Object.entries(LANDING).flatMap(([s, o]) => Object.entries(o).map(([k, v]) => [`${s}.${k}`, v] as const)));
  for (const el of document.querySelectorAll<HTMLElement>("[data-copy]")) {
    const words = copy.get(el.dataset.copy ?? "");
    if (typeof words === "string") el.innerHTML = words.split("\n").map(esc).join("<br />"); // Enter in the cms is a line break
    else if (Array.isArray(words)) el.innerHTML = words.map((w) => esc(String(w))).join("<br />");
  }
}
printLanding();
function showTitle() {
  drawAccount(); drawDemand();
  world.hide(); m = null; startingOver = false;
  const lead = journey?.party[0];
  $("#continue").hidden = !journey;
  if (lead) $("#continue").innerHTML = `${esc(LANDING.title.continue.replace("{name}", creature(lead.id).name).replace("{level}", String(lead.level)))}`;
  $("#newGame").innerHTML = esc(LANDING.title.newJourney); // written words, no icons in front (#5120 round 116)
  $("#newGame").classList.toggle("go", !journey);
  $("#duelBtn").innerHTML = esc(LANDING.title.duel);
  hideScreens($("#title"));
  history.replaceState(null, "", location.pathname);
}
// --- a new game (#4671): Tape 1, then the Book opens and says the job, then its five, then the world ----------------
/** A new game before the pick: the Book's talk has no journey to write into yet, so its reply is held here and
 * written into the journey in begin(). `burnt` is the journey you burned, for what the Book says over its five. */
let opening: Pick<Journey, "talk"> | null = null, burnt: Journey | null = null;
function startOpening() {
  burnt = journey; journey = null; opening = {}; chosen.length = 0;
  try { localStorage.removeItem(SAVE_KEY); } catch { /* a private window */ }
  talks.length = 0; talking = null; waiting = null; asides.length = 0; wet.clear(); calm(); drawTalk();
  world.reset(); clearStage(); world.show([]); // the pines, and nobody in them but you
  director.play(memories.mark(abduction(), { id: "abduction", scene: "abduction", title: "Tape 1: the saucer", sub: "Nobody will believe this" }));
  say("open", { n: 1, regionId: REGIONS[0]?.id }); // opens once the tape ends or is skipped
}
// You take three of the Book's five; the first one you take leads.
const chosen: string[] = [];
function showStarters() {
  world.hide();
  drawDemand(); // the Book's first demand, in its own hand, over the three you pick (with no journey yet: all of them, start with three)
  $("#starterCards").innerHTML = STARTERS.map((id) => {
    const c = creature(id), at = chosen.indexOf(id);
    const last = journey ?? burnt, said = bookSays(id, last), took = !!last && owns(last, id); // on a second journey, what became of the ones you took is on the card
    return `<button class="card starter${at >= 0 ? " on" : ""}" data-id="${id}" aria-pressed="${at >= 0}" title="${esc(said)}"><b>${esc(c.name)}${at >= 0 ? `<i class="pick">${at + 1}</i>` : ""}</b><small>${esc(c.archetype)} · ${c.fields.join(" / ")}</small><span class="spar-win" aria-hidden="true"></span><em class="spar-says"></em>${radar(c)}${took ? `<p>${esc(said)}</p>` : ""}</button>`;
  }).join("");
  const go = $("#setOut") as HTMLButtonElement;
  go.disabled = chosen.length !== PICKS;
  go.innerHTML = `${icon("footprints")} ${esc(chosen.length === PICKS ? LANDING.starters.setOut : LANDING.starters.chooseMore.replace("{n}", String(PICKS - chosen.length)))}`;
  hideScreens($("#starters"));
  spar ??= sparring(STARTERS.map(creature), (id) => $("#starterCards").querySelector<HTMLElement>(`.starter[data-id="${CSS.escape(id)}"] .spar-win`));
}
/** The Book's five shadow-boxing on their cards (src/spar.ts), made the first time its page opens. */
let spar: ReturnType<typeof sparring> | null = null;
// a pointer on a stat's word keeps that beast on the stat's drill
$("#starterCards").addEventListener("pointerover", (e) => {
  const t = e.target instanceof Element ? e.target : null, stat = t?.closest("[data-stat]")?.getAttribute("data-stat");
  const id = t?.closest<HTMLElement>(".starter")?.dataset.id ?? null;
  spar?.hold(id, STATS.find((s): s is Stat => s === stat) ?? null);
});
$("#starterCards").addEventListener("pointerleave", () => spar?.hold(null, null));
function begin(picks: readonly string[]): boolean {
  const j = newJourney(picks);
  if (!j) return false;
  // the Book's open talk was had before there was a journey: what you said to it goes in now
  if (opening?.talk) j.talk = opening.talk;
  const opened = !!opening;
  journey = j; opening = null; burnt = null; chosen.length = 0; saveJourney();
  if (!opened) world.reset(); // a harness's begin() with no opening still starts in the pines
  enterWorld();
  return true;
}
$("#continue").addEventListener("click", () => comeBack());
$("#newGame").addEventListener("click", () => {
  if (director.beat?.id === "abduction") return; // Tape 1 already plays: a second press must not start it over
  if (journey && !startingOver) { startingOver = true; $("#newGame").innerHTML = esc(LANDING.title.startOver); answerMenu($("#newGame")); return; }
  startOpening();
});
$("#duelBtn").addEventListener("click", () => versus.open());
// The Book answers the title's menu (#5120 round 116): the line in the margin under the words is about the one under the
// pen (a pad's or keyboard's focus) or the pointer, and goes back to its standing demand when neither is on a word.
const MENU_WORDS: readonly MenuWord[] = ["continue", "new", "duel", "versus", "info"];
function answerMenu(b: Element | null) {
  const w = MENU_WORDS.find((k) => k === b?.closest("[data-says]")?.getAttribute("data-says"));
  if (!w) { drawDemand(); return; }
  $("#titleSays").innerHTML = hand(menuLineOf(w, journey, startingOver), true);
}
for (const ev of ["focusin", "pointerover"] as const) $("#title").addEventListener(ev, (e) => { if (e.target instanceof Element && e.target.closest("[data-says]")) answerMenu(e.target); });
$("#title").addEventListener("pointerout", (e) => { if (!(e.relatedTarget instanceof Element && e.relatedTarget.closest("[data-says]"))) answerMenu(document.activeElement?.closest("#title [data-says]") ?? null); });
$("#title").addEventListener("focusout", (e) => { if (!(e.relatedTarget instanceof Element && e.relatedTarget.closest("#title [data-says]"))) answerMenu(null); });
$("#versus").addEventListener("click", () => { hideScreens($("#select")); history.replaceState(null, "", location.pathname); });
$("#starterCards").addEventListener("click", (e) => {
  const id = (e.target as HTMLElement).closest<HTMLElement>(".starter")?.dataset.id;
  if (!id) return;
  const at = chosen.indexOf(id);
  if (at >= 0) chosen.splice(at, 1); else if (chosen.length < PICKS) chosen.push(id);
  const keyed = (e as MouseEvent).detail === 0; // Enter, Space or a pad's A, not a click: the focus stays on the card
  showStarters();
  if (keyed) $("#starterCards").querySelector<HTMLElement>(`.starter[data-id="${CSS.escape(id)}"]`)?.focus();
});
$("#setOut").addEventListener("click", () => begin(chosen));

type Tab = "journal" | "binding" | "settings" | "lineup" | "bestiary" | "regions" | "factions" | "guides";
let tab: Tab = "journal", picked = -1, journalOpen = false;
/** A release asked once and waiting for the second press that makes it so ("party:2", "journal:0"). */
let letting: string | null = null;
/** The mark that lets a cryptid go, for good: the first press asks, the second releases it where you stand. */
const letGo = (from: "party" | "journal", i: number, can: boolean) => {
  const asked = letting === `${from}:${i}`, say = asked ? "Press again to let it go for good" : "Release it into the wild here";
  return `<button data-act="release" data-from="${from}" data-i="${i}" class="${asked ? "asked" : ""}" title="${say}" aria-label="${say}"${can ? "" : " disabled"}>${icon(asked ? "triangle-alert" : "feather")}</button>`;
};
/** The chapter the book's front matter (engraving, vine rule, the inscription) was printed over: only its first
 * opening has it (#3747); a turned page, a folio or a shut book ends it (null), and every page after starts on the
 * Book's demand in one line, so the chapter starts at the top of the leaf. */
let front: Tab | null | undefined;
const TABS: [Tab, string][] = [["journal", "Journal"], ["lineup", "Line-up"], ["bestiary", "Bestiary"], ["binding", "Binding"], ["regions", "Regions"], ["factions", "Factions"], ["guides", "Guides"], ["settings", "Settings"]];
/** The leaf each chapter starts on, of the Book's 600 (book3d.ts): what you owe at the front, binding in the middle, the
 * works at the back. How far apart two are is how many leaves go by between them, and how thick the Book lies each side. */
const LEAF: Record<Tab, number> = { journal: 9, lineup: 84, bestiary: 172, binding: 300, regions: 372, factions: 440, guides: 508, settings: 588 };
/** The numbers at the foot of the open pages. */
const folioNos = (el: Element, at: number) => el.querySelectorAll(":scope > .folio-no").forEach((p, i) => { p.textContent = String(at * 2 + i); });
/** To another chapter: the Book is flipped there, back or forward, more leaves the further it is (page.ts `riffle`). */
let flipping = false;
function flipTo(to: Tab, then?: () => void) {
  const host = $("#journal"), tome = host.querySelector<HTMLElement>(".tome");
  if (!tome || to === tab) { then?.(); return; }
  if (holdsYou()) { balk(); return; }
  const was = tomeNow(), from = LEAF[tab], at = LEAF[to], n = leavesFor(at - from);
  openFolio = null; practise?.stop(); practise = null; tab = to; flipping = true; drawJournal(false); flipping = false;
  if (!stillPages()) { const ms = 130 + n * 14; pen.leaves([0, ...leafTimes(n).map((t) => 184 + t * ms)], 184 + ms + 480); }
  void riffle(host, tome, was, from, at, innerWidth >= 960, n, () => { soak($("#journalBody")); if (tab === "binding") practice(); if (tab === "journal") void scribe(); then?.(); });
}
/** A leaf of the tome swings over on its spine when you change chapter, the whole page you were reading on its front
 * and the next one's facing half on its back: forward from the right, back from the left (a phone's single page
 * turns from its left edge). */
function turnPage(forward: boolean, was: Node | null) {
  const tome = $("#journal").querySelector(".tome");
  if (tome) turnLeaf($("#journal"), tome.getBoundingClientRect(), was, tome, forward, innerWidth >= 960);
}
/** The whole tome as it is now (header, chapter and all), for the leaf that turns away once it is redrawn. */
const tomeNow = () => { const t = $("#journal").querySelector(".tome"); return t ? pressed(t) : null; };
const dots = (c: Creature) => c.fields.map((f) => `<i style="background:${hex(f)}" title="${f}"></i>`).join("");
function openJournal(open = !journalOpen, to: Tab = "journal", anyway = false) {
  if (!journey || (open && !world.shown)) return;
  const host = $("#journal"), was = journalOpen;
  if (!open && was && !anyway && holdsYou()) { balk(); return; }
  if (open && !was && to === "journal") { if (!talking && waiting) { read(waiting); waiting = null; } calm(); }
  if (!open && was && talking) {
    // shut on its question: it won't ask twice, and it minds
    if (talking.said === null && !anyway) { ignored(journey, talking.m); tell("book", shrugOf(journey.talk?.heard.length ?? 0)); }
    talking = null; balked = null;
  }
  journalOpen = open; keys.clear();
  practise?.stop(); practise = null; clearTimeout(flipLater);
  stopRiffle(host, LEAF[tab]);
  if (open && !was) {
    // it always opens at the front, on what you owe and what has happened; asked for another chapter, it flips on there
    tab = "journal"; openFolio = null; embody(book3d());
    lands = performance.now() + (stillPages() ? 0 : 820);
    host.hidden = false; book3d()?.lie(host, host.querySelector<HTMLElement>(".tome")!, LEAF.journal); host.hidden = true;
  }
  pages.show(open ? host : null);
  if (open && to !== tab) { if (stillPages()) tab = to; else flipLater = window.setTimeout(() => { if (journalOpen) flipTo(to, to === "settings" ? () => controls.open() : undefined); }, 640); }
  if (open) drawJournal(false);
  else if (front !== undefined) front = null;
}
/** When the cover has swung open: the pen waits for it. */
let flipLater = 0, lands = 0;
/** The first pages: what we are doing (src/quest-desk.ts), and the Journal the Book never stops writing (src/told.ts). At a story beat, first
 * the pages it tells it on, one to a leaf. */
function journalPage(j: Journey) {
  const lead = talking && talking.said === null ? talking.m.lead[talking.page] : undefined;
  if (lead !== undefined) return spread(`<div class="story-plate" aria-hidden="true"><span class="ring">${ring()}</span>${emblem("title")}</div>`,
    `<p class="story">${esc(lead)}</p><p class="speak"><button type="button" class="go" data-turn>Turn the page</button></p>`);
  const day = (at: number | null) => (at === null ? "" : new Date(at).toLocaleDateString(undefined, { day: "numeric", month: "short" }));
  const MARK = { bound: "bound", released: "pack", keeper: "keeper", lost: "rest", begun: "folio" } as const;
  const h = talkHold();
  const answers = !talking ? "" : talking.said !== null ? `<button type="button" class="go" data-shut>Shut the Book</button>`
    : talking.m.talk.replies.map((r) => `<button type="button" data-reply="${esc(r.id)}"${h.canAnswer ? "" : " disabled"}>${esc(r.say)}</button>`).join("") + (h.note ? `<span class="wait">${esc(h.note)}</span>` : "");
  return spread(`<h2>${mark("quest")}What we are doing</h2>${doing.page(j, objective(j).line, scrawl)}`,
    `<h2>${mark("notes")}What has happened</h2><ol class="living" aria-live="polite">${living(happenings(j), [...(j.told ?? []), ...asides]).map((e) => e.by === "page"
      ? `<li class="happened"><time>${esc(day(e.at))}</time>${mark(MARK[e.kind])}<span>${esc(e.line)}</span></li>`
      : `<li class="${e.by === "you" ? "yours" : "says"} inks${wet.has(e.at ?? -1) ? " fresh" : ""}" data-at="${e.at}"><p>${esc(e.line)}</p></li>`).join("")}</ol>`
    + (answers ? `<div class="speak later">${answers}</div>` : ""));
}
/** The Book writes in what it has not written yet, a line at a time at the foot of the page, and the page slides up
 * under its pen. On one leaf (a phone) that foot is a screen or two down, past what we are doing, so there the page stays
 * where it opened, at its top, unless the Book is talking to you. A press on the page hurries it. */
let scribing = 0, hurry = false;
async function scribe() {
  const me = ++scribing, body = $("#journalBody"), still = stillPages();
  const here = () => me === scribing && journalOpen && tab === "journal";
  const foot = (el: Element | null | undefined, smooth: boolean) => (innerWidth >= 960 || talking) && el?.scrollIntoView({ block: "nearest", behavior: smooth && !still ? "smooth" : "auto" });
  const beat = async (ms: number) => { for (const t = performance.now(); here() && !hurry && performance.now() - t < ms;) await new Promise(requestAnimationFrame); };
  hurry = still;
  const fresh = [...body.querySelectorAll<HTMLElement>(".living > .fresh")], answers = body.querySelector<HTMLElement>(".speak.later");
  foot([...body.querySelectorAll(".living > li:not(.fresh)")].at(-1), false);
  await beat(Math.max(0, lands - performance.now()));
  for (const li of fresh) {
    if (!here()) return;
    li.classList.remove("fresh"); wet.delete(Number(li.dataset.at));
    soak(li); foot(li, true);
    await beat(500 + Math.min(2200, (li.textContent?.length ?? 0) * 20));
  }
  if (!here()) return;
  if (answers) { answers.classList.remove("later"); foot(answers, true); }
}
$("#journalBody").addEventListener("pointerdown", () => { hurry = true; });
$("#journalBody").addEventListener("scroll", (e) => { if (e.target instanceof HTMLElement) e.target.classList.toggle("scrolled", e.target.scrollTop > 6); }, true);
$("#journalBody").addEventListener("click", (e) => {
  const b = (e.target as Element).closest<HTMLButtonElement>(".speak button");
  if (!b || b.disabled) return;
  if (b.dataset.reply) replyBook(b.dataset.reply); else if (b.dataset.turn !== undefined) turnStory(); else openJournal(false);
});
/** The middle of the Book: every sign it knows, and one to practise on. The signs of what you have met are named. */
let practise: ReturnType<typeof signPad> | null = null, practised: SigilId = "stone";
function bindingPage(j: Journey) {
  const uses = (id: SigilId) => (id === "seal" ? "a region's boss, on top of its own" : ROSTER.filter((c) => (c.fields as readonly string[]).includes(id) && (j.seen.includes(c.id) || owns(j, c.id))).slice(0, 3).map((c) => c.name).join(", ") || "none you have met");
  return spread(`<h2>${mark("bound")}The signs</h2><p class="dim">Wear a beast down, call me with ${esc(bindPress())}, and draw a sign for each of its fields. Near the line will do, nearer the stronger it is. Stray and you spill my ink.</p>
    <div class="signs">${SIGILS.map((id) => `<button type="button" data-sign="${id}" aria-pressed="${id === practised}" title="Practise the ${id} sign"><svg viewBox="0 0 100 100" aria-hidden="true"><path d="${pathOf(id)}"/></svg><b>${id === "seal" ? "my seal" : id}</b><small>${esc(uses(id))}</small></button>`).join("")}</div>`,
    `<h2>${mark("folio")}Practise</h2><div class="pad practise"></div><p class="dim cast-says">Trace it. No ink is spent here.</p>`);
}
function practice() {
  practise?.stop(); practise = null;
  const at = document.querySelector<HTMLElement>("#journalBody .pad"), says = document.querySelector<HTMLElement>("#journalBody .cast-says");
  if (!at || !says || tab !== "binding" || !journalOpen) return;
  const p = (practise = signPad(at, practised, { ease: 0.5, boss: practised === "seal", endless: true, hand: () => null }));
  void p.done.then((r) => { if (r !== "held") return; says.textContent = "That would hold."; setTimeout(() => { if (practise === p) practice(); }, 1300); });
}
/** The last pages: the works. Each word opens Settings, which lies on this same spread. */
const settingsPage = () => spread(`<h2>${mark("notes")}The works</h2><p class="dim">How I sound, how I look, and which key does what.</p><p class="row"><button class="go" type="button" data-works="settings">Open the settings</button></p>`,
  `<h2>${mark("folio")}The field chart</h2><p class="dim">Which field beats which. Worth a look before a fight.</p><p class="row"><button class="go" type="button" data-works="chart">Open the chart</button></p><i class="vignette rest" aria-hidden="true">${emblem("settings")}</i>`);
/** The Book's Guides chapter: the three tracks, each step it has shown you with a replay mark, the rest still to come. */
function guidesPage(j: Journey) {
  const track = (t: (typeof GUIDES.tracks)[number]) => `<h2>${mark(({ travel: "travel", combat: "combat", play: "play" } as const)[t.id])}${esc(t.title)}</h2><ol class="guides">${GUIDE_STEPS().filter((d) => d.track === t).map((d) => guideSeen(j, d.key)
    ? `<li><b>${esc(d.step.title)}</b> <button data-guide="${esc(d.key)}" title="Show it again" aria-label="Show ${esc(d.step.title)} again">${icon("rotate-ccw")}</button></li>`
    : `<li class="dim">${esc(d.step.title)} <small>when it matters</small></li>`).join("")}</ol>`;
  const [travel, combat, play] = GUIDES.tracks;
  const off = guidesOn ? "" : `<p class="dim">The guides are off. Turn them back on under Settings, Controls.</p>`;
  return spread(track(travel!) + track(combat!), track(play!) + `<div class="book-says"><p>I teach one thing at a time, the first time you need it. Read it again here.</p>${off}</div>`);
}
/** Draws the open chapter (or the folio). An `edit` (a row moved, the quill's pick) rewrites only the lines that changed. */
function drawJournal(edit = true) {
  const j = journey;
  if (!j) return;
  drawDemand();
  // each chapter's marker sticks out at its own height: from the right while it is ahead of you, from the left once it is behind
  const here = TABS.findIndex(([id]) => id === tab);
  $("#journalTabs").innerHTML = TABS.map(([id, label], i) => `<button class="marker r-${id}${tab === id ? " on" : ""} ${i <= here ? "turned" : "ahead"}" style="--slot:${i}" data-tab="${id}" aria-pressed="${tab === id}" title="${label}" aria-label="${label}">${marker(id)}<span>${label}</span></button>`).join("");
  folioNos($("#journal").querySelector(".tome")!, LEAF[tab] + (tab === "journal" ? talking?.page ?? 0 : 0));
  $("#runningHead").textContent = TABS.find(([id]) => id === tab)?.[1] ?? ""; // the bookmark takes the chapter's colour
  for (const [c] of TABS) $("#journal").querySelector(".tome")?.classList.toggle(`c-${c}`, c === tab);
  const said = pageLineOf(tab, j);
  for (const p of $("#journal").querySelectorAll("[data-page]")) p.innerHTML = hand(said.ask, said.signed);
  const body = $("#journalBody");
  body.classList.toggle("folio-on", !!openFolio && tab === "bestiary");
  if (tab === "bestiary" && openFolio) {
    front = null;
    const id = openFolio, known: Known = knownOf(j, id, tierOf(id)), c = creature(id);
    const owned = [...j.party, ...j.journal], at = owned.findIndex((mm) => mm.id === id), slot = j.party.findIndex((mm) => mm.id === id);
    body.innerHTML = folio(c, known, { tier: tierOf(id), member: owned[at] ?? null, item: at + 1, rests: slot >= 0 ? `in the line-up, slot ${slot + 1}${slot ? "" : " (it leads)"}` : "in these pages", fol: ROSTER.indexOf(c) + 1, friends: contacted(j) ? friendsOf(c) : undefined, papers: papersFor(id, known === "seen") });
    soak(body, edit);
    return;
  }
  if (tab === "guides") { letting = null; body.innerHTML = guidesPage(j); if (!flipping) soak(body, edit); return; }
  if (tab === "journal" || tab === "binding" || tab === "settings") {
    letting = null; body.innerHTML = tab === "journal" ? journalPage(j) : tab === "binding" ? bindingPage(j) : settingsPage();
    if (tab === "binding" && !flipping) practice();
    if (tab === "journal" && !flipping) void scribe();
  } else if (tab === "lineup") {
    const row = (mm: Journey["party"][number], i: number) => {
      const c = creature(mm.id);
      // written as an entry in the book, not a row of a form (#3662 round 79): its name, a sentence on what it is and how
      // it is, the ink still owed underlined in that sentence; raising and resting it are small marks in the margin
      const hp = hpOf(mm), health = hp >= 1 ? "" : hp > 0 ? `, wounded (${Math.round(hp * 100)}% of its health)` : ", down, and waiting to be woken";
      return `<li class="${picked === i ? "on" : ""}" data-pick="${i}"><span class="mini" aria-hidden="true">${notePlate(c, hp <= 0)}</span><p class="entry"><b>${esc(c.name)}</b>${i ? "" : `<span class="gloss">it leads</span>`}
        <span class="prose">${scrawl(`${aOrAn(c.archetype)} ${c.archetype} of ${c.fields.join(" and ")}, at its ${ordinal(mm.level)} level${health};`)} <span class="xp" title="${mm.xp} / ${toNext(mm.level)} to the next level"><i style="width:${((mm.xp / toNext(mm.level)) * 100).toFixed(0)}%"></i><em>${mm.xp} of ${toNext(mm.level)}</em></span> ${scrawl(`drops of ink toward the ${ordinal(mm.level + 1)}.`)}<span class="use">${scrawl(usesOf(c))}</span></span></p>
        <span class="marks"><button data-act="up" data-i="${i}" title="Move up (the top one leads)" aria-label="Move up"${i ? "" : " disabled"}>${icon("arrow-up")}</button>
        <button data-act="rest" data-i="${i}" title="Rest it in the compendium" aria-label="Rest it in the compendium"${j.party.length > 1 ? "" : " disabled"}>${icon("book-open")}</button>
        ${letGo("party", i, j.party.length > 1)}</span></li>`;
    };
    const fire = atFire();
    body.innerHTML = spread(`<h2>${mark("three")}Line-up · ${j.party.length} of ${slots(j)}</h2><ol class="lineup">${j.party.map(row).join("")}</ol><div class="book-says">${cryptidLines(j).map((l) => `<p>${scrawl(l)}</p>`).join("")}</div><p class="catch" aria-hidden="true">Drawn</p>`,
      // the line-up drawn from life across the facing leaf (#3671 round 90): each in its thorn ring, one that is down struck through
      `<h2>${mark("folio")}Drawn from life</h2><div class="drawn">${j.party.map((mm) => `<div>${notePlate(creature(mm.id), hpOf(mm) <= 0)}<p>${esc(creature(mm.id).name)}</p></div>`).join("")}</div>`
      + `<h2>${mark("rest")}Resting in these pages · ${j.journal.length}</h2>${j.journal.length && !fire ? `<p class="dim jot">${scrawl("Sit at a lit campfire to call one up or let one go.")}</p>` : ""}`
      + (j.journal.length ? `<ul class="resting">${j.journal.map((mm, e) => { const c = creature(mm.id); return `<li><span class="who">${dots(c)}<b>${esc(c.name)}</b><small>Lv ${mm.level}</small><small class="use">${esc(usesOf(c))}</small></span>
        <button data-act="call" data-e="${e}" title="${!fire ? "Only at a lit campfire" : j.party.length < slots(j) ? "Call it into the line-up" : `Swap it with ${esc(creature(j.party[picked >= 0 ? picked : j.party.length - 1]!.id).name)}`}" aria-label="Call it into the line-up"${fire ? "" : " disabled"}>${icon("arrow-left-right")}</button>
        ${letGo("journal", e, fire)}</li>`; }).join("")}</ul>`
        : `<p class="dim jot">${scrawl("Nothing resting yet. Bind one when the line-up is full and the compendium keeps it.")}</p>`
          // the scribe ruled the blanks ahead of time (#7875 round 140), so the bare lower leaf reads as a page kept waiting
          + `<ol class="blanks" aria-hidden="true">${["j", "ij", "iij", "iv"].map((n) => `<li><i>${n}.</i></li>`).join("")}</ol>`)
      // the letter you carry between the believers' fires (believers.ts `carrying`)
      + (carrying(j) ? `<h2 class="of-you">${mark("pack")}In your pack</h2><p class="spoken">${esc(carrying(j)!)}</p>` : "")
      // the Book's ledger on you, every note it has kept, newest first, in its own hand
      + (notesOf(j).length ? `<h2 class="of-you">${mark("notes")}What the Book has written of you</h2><ol class="book-notes">${[...notesOf(j)].reverse().map((n) => `<li>${esc(n)}</li>`).join("")}</ol>` : "")
      + `<i class="vignette rest" aria-hidden="true">${emblem("cauldron")}</i>`);
  } else if (tab === "bestiary") {
    letting = null;
    const owned = new Set([...j.party, ...j.journal].map((mm) => mm.id));
    const groups = [...new Set(ROSTER.map((c) => c.region))].sort((a, b) => a - b);
    const known = (c: Creature): Known => knownOf(j, c.id, tierOf(c.id));
    // a region of one or two beasts leaves bare paper beside them: the scribe filled it with a small engraving, one of
    // the book's own, picked by the region's number (it says nothing of the beasts)
    const VIGNETTES = ["lineup", "regions", "title", "cauldron", "bestiary"] as const;
    const region = (n: number) => { const here = ROSTER.filter((c) => c.region === n);
      const met = here.filter((c) => known(c) !== "unknown").length; // a gloss in the Book's hand: how much of this country you know
      return `<h3>${n}. ${esc(REGIONS[n - 1]!.name)}<small class="gloss">${met ? `${met} of ${here.length} met` : "none met"}</small></h3><div class="entries">${here.map((c) => entry(c, known(c), tierOf(c.id), dots(c), j.seen.includes(c.id))).join("")}`
        + `${here.length <= 2 ? `<i class="vignette" aria-hidden="true" style="--va:${["start", "center", "end"][n % 3]};--vj:${["start", "center", "end"][(n >> 1) % 3]};--vr:${(n % 9) - 4}deg;--vw:${140 + (n % 4) * 20}px">${emblem(VIGNETTES[n % VIGNETTES.length]!)}</i>` : ""}</div>`; };
    const [l, r] = halves(groups, (n) => 1 + ROSTER.filter((c) => c.region === n).length);
    body.innerHTML = spread(`<h2>${mark("bound")}Bound ${owned.size} · ${mark("seen")}seen ${j.seen.length} · of ${ROSTER.length}</h2><p class="dim">What you have not met is a blot on the page. Meet it in the wild and its shape shows through the stain; bind it and the ink holds it. The arrows or a d-pad walk the quill; Enter or A opens a page, Esc or B turns back.</p>${l.map(region).join("")}`,
      r.map(region).join(""));
    markCursor();
  } else if (tab === "factions") {
    // the three behind you (src/factions/ledger.ts): where you stand with each, their steps you have done, the next
    const book = ledgerOf(j);
    const side = (l: Ledger) => `<h3>${esc(l.name)}<small class="gloss">they call you ${esc(l.calls)}</small></h3><p class="dim">${esc(l.standing)}</p>`
      + (l.done.length ? `<ol class="pages">${l.done.map((d) => `<li><b>${esc(d.title)}</b> ${esc(d.log)}</li>`).join("")}</ol>` : "")
      + (l.next ? `<p class="unwritten">${mark("quest")}Next: ${esc(l.next.title)}, at ${esc(l.next.where)}.</p>` : `<p class="unwritten">Their quest is closed.</p>`);
    const [l, r] = halves(book, (x) => 2 + x.done.length);
    body.innerHTML = spread(`<h2>${mark("met")}Behind you · ${book.length} of ${FACTIONS.length} met</h2>`
      + (book.length ? "" : `<p class="dim">Nobody has stepped out of the trees yet. Clear a few sections and look behind you.</p>${ladderPage(j)}`) + l.map(side).join(""),
      r.map(side).join("") + (book.length && book.length < FACTIONS.length ? `<p class="unwalked">${FACTIONS.length - book.length === 1 ? "One more has" : "Two more have"} not shown themselves yet.</p>` : "") + (book.length ? ladderPage(j) : "") + societyTokens(tokensOf(j)) + `<i class="vignette rest" aria-hidden="true">${emblem("factions")}</i>`);
  } else {
    const reel = (p: Poi) => { const t = tapeOf(p); return `<li><b>${esc(t.title)}</b> ${esc(t.lines.join(" "))}</li>`; };
    /** The titans you lived through in region n: too big to bind, so a page is all the Book gets. */
    const titanPages = (jj: Journey, n: number) => {
      const met = TITANS.filter((t) => t.region === n && (jj.titans?.[t.id]?.lived ?? 0) > 0);
      return met.length ? `<p class="dim">${mark("titan")}Too big to bind</p><ol class="pages">${met.map((t) => { const s = jj.titans![t.id]!; return `<li><b>${esc(WORDS[t.id].name)}</b> ${esc(WORDS[t.id].page)}${s.taken ? ` It has had you ${s.taken === 1 ? "once" : `${s.taken} times`}.` : ""}${s.best ? ` Your best run from it: ${s.best} m.` : ""}</li>`; }).join("")}</ol>` : "";
    };
    // a pack's island (src/packs.ts): its tapes found there, under its name, once you've found one
    const isles = PACKS.map((pk) => ({ pk, reels: isleTapesFound(j, pk) })).filter((i) => i.reels.length)
      .map(({ pk, reels }) => `<h3>${esc(pk.name)}</h3><p class="dim">${mark("tape")}Found tapes · ${reels.length}</p><ol class="pages">${reels.map(reel).join("")}</ol>`).join("");
    const page = (g: (typeof TRAIL_REGIONS)[number]) => {
      const done = cleared(j, g.n), secs = sections(g);
      const reels = tapesFound(j, g.n);
      if (!done && !reels.length && !j.pages.some((p) => p.startsWith(`${g.n}:`))) return ""; // named once, under the chart
      const lore = done >= SECTIONS ? LORE[g.id] : undefined;
      // the pages written, the one you are on, and the rest noted once as a scribe would ("and 7 pages still unwritten")
      const blank = secs.filter((sec) => !j.pages.includes(`${g.n}:${sec.k}`) && sec.k !== done).length;
      return `<h3>${g.n}. ${esc(g.name)} · ${done} of ${SECTIONS}</h3><ol class="pages">${secs.map((sec) =>
        j.pages.includes(`${g.n}:${sec.k}`) ? `<li><b>${esc(sec.name)}</b> ${esc(sec.lore)}</li>` : sec.k === done ? `<li class="dim">${esc(sec.name)}</li>` : "").join("")}`
        + `${blank ? `<li class="unwritten">and ${blank} ${blank === 1 ? "page" : "pages"} still unwritten</li>` : ""}</ol>`
        + titanPages(j, g.n)
        + (reels.length ? `<p class="dim">${mark("tape")}Found tapes · ${reels.length}</p><ol class="pages">${reels.map(reel).join("")}</ol>` : "")
        + (lore ? `<div class="lore"><p>${esc(lore.legend)}</p><p><b>From</b> ${esc(lore.from)}</p></div>` : "");
    };
    // the case you are on opens the chapter; the ones behind you stand with their region
    const open = TRAIL_REGIONS.find((g) => cleared(j, g.n) < SECTIONS && (j.cases?.[g.n]?.length || cleared(j, g.n))) ?? TRAIL_REGIONS[0]!;
    const walked = (g: (typeof TRAIL_REGIONS)[number]) => !!(cleared(j, g.n) || tapesFound(j, g.n).length || j.pages.some((p) => p.startsWith(`${g.n}:`)));
    const [l, r] = halves(TRAIL_REGIONS, (g) => (walked(g) ? SECTIONS : 1));
    // the right leaf opens on the trail drawn as a traveller's chart: walked regions inked in, the rest unknown country
    const chart = () => regionChart(TRAIL_REGIONS.map((g) => ({ n: g.n, done: cleared(j, g.n), walked: walked(g) })), SECTIONS); // each copy its own ids
    // on one page (a phone) the chart opens the chapter; across two leaves it heads the right one (src/tome.css shows one)
    // the country not walked yet, written once as a line under the chart instead of a heading each
    const unknown = TRAIL_REGIONS.filter((g) => !walked(g));
    const still = unknown.length ? `<p class="unwalked"><b>Not yet walked:</b> ${unknown.map((g) => `${g.n}.&nbsp;${esc(g.name)}`).join("; ")}.</p>` : "";
    // what you've seen to its end, kept to watch again (memories): a tape, an arrival, a landmark, a first binding
    const kept = memories.list();
    const recalled = kept.length ? `<h3>${mark("remembered")}Remembered · ${kept.length}</h3><ol class="pages memories">${kept.map((mm) => `<li><button data-recall="${esc(mm.id)}" title="Watch it again" aria-label="Watch ${esc(mm.title)} again">${icon("play")}</button><b>${esc(mm.title)}</b>${mm.sub ? ` <span class="dim">${esc(mm.sub)}</span>` : ""}</li>`).join("")}</ol>` : "";
    body.innerHTML = spread(chart().replace('class="chart"', 'class="chart one-page"') + still.replace('class="unwalked"', 'class="unwalked one-page"') + desk.page(open.n) + recalled + l.map(page).join(""),
      chart().replace('class="chart"', 'class="chart two-leaves"') + still.replace('class="unwalked"', 'class="unwalked two-leaves"') + r.map(page).join("") + isles);
  }
  if (front === undefined) front = tab;
  else if (front !== tab) front = null;
  // each chapter's head is the Book's line on your record there (src/demand.ts pageLineOf), not the title's demand
  drawDemand();
  if (!flipping) soak(body, edit);
  handsLater(body);
}

// --- the bestiary's folio, and a quill the d-pad walks over the entries (src/compendium.ts) ------------------------------
/** The beast whose folio is open, and the entry the quill rests on. */
let openFolio: string | null = null, cursor: string | null = null;
// A cryptid's papers (content/lore, #7798 round 10), read when its folio first opens so the 79 files stay out of the first load.
const LORE_FILES = import.meta.glob<unknown>("../content/lore/*.json", { import: "default" });
const loreRead = new Map<string, LoreFile | null>();
function papersFor(id: string, seen: boolean): string | undefined {
  const l = loreRead.get(id);
  if (l !== undefined) return l ? papersOf(l, seen, sealedBy(l, journey?.sights ?? [])) : undefined;
  const load = LORE_FILES[`../content/lore/${id}.json`];
  if (!load) { loreRead.set(id, null); return undefined; }
  load().then((raw) => LoreGuard(raw), () => null).catch(() => null).then((got) => {
    loreRead.set(id, got);
    if (got && openFolio === id && journalOpen) drawJournal();
  });
  return undefined;
}
/** The entries you can open, in the book's order. */
const knownIds = () => (journey ? ROSTER.filter((c) => knownOf(journey!, c.id, tierOf(c.id)) !== "unknown").map((c) => c.id) : []);
function markCursor() {
  for (const el of $("#journalBody").querySelectorAll<HTMLElement>(".entry.cur")) el.classList.remove("cur");
  const on = cursor && $("#journalBody").querySelector<HTMLElement>(`.entry[data-id="${CSS.escape(cursor)}"]`);
  if (on) { on.classList.add("cur"); on.scrollIntoView({ block: "nearest", behavior: "smooth" }); } else cursor = null;
}
/** Opens a beast's page over the bestiary (a leaf turns forward and its plate lifts off the entry and grows into the
 * folio's top left), or turns back to the bestiary with `null` (the plate shrinks back onto its entry). */
function showFolio(id: string | null) {
  if (!journey || tab !== "bestiary" || (id && knownOf(journey, id, tierOf(id)) === "unknown")) return;
  const body = $("#journalBody"), was = tomeNow(), forward = !!id, beast = id ?? openFolio;
  const plate = (big: boolean) => (beast ? body.querySelector<HTMLImageElement>(big ? ".folio .plate.big img" : `.entry[data-id="${CSS.escape(beast)}"] .plate img`) : null);
  const lift = plate(!forward), from = lift?.getBoundingClientRect();
  if (!id) cursor = openFolio;
  openFolio = id;
  drawJournal(); turnPage(forward, was);
  for (const el of [$("#journal"), $("#journalBody")]) el.scrollTo({ top: 0 }); // the page, or on a wide screen the leaves that scroll inside the book
  const land = plate(forward);
  if (!land || !lift) return;
  if (!forward) land.closest(".entry")?.scrollIntoView({ block: "center" });
  land.classList.add("landing");
  fly(lift.currentSrc || lift.src, from, land.getBoundingClientRect(), () => land.classList.remove("landing"));
}
// a swipe across a folio turns to the next beast (or the one before)
let swipeX: number | null = null;
$("#journalBody").addEventListener("pointerdown", (e) => { swipeX = openFolio && e.pointerType === "touch" ? e.clientX : null; });
$("#journalBody").addEventListener("pointerup", (e) => { if (swipeX !== null && Math.abs(e.clientX - swipeX) > 60) journalNav(e.clientX < swipeX ? "right" : "left"); swipeX = null; });
/** One press of the d-pad, the arrows or a button while the compendium is open: the quill moves (or the folio
 * flips a page), `ok` opens the entry under it, `back` turns the folio back or shuts the book, `prev` / `next` change chapter. */
function journalNav(cmd: Dir | "ok" | "back" | "prev" | "next"): boolean {
  if (!journalOpen || !journey) return false;
  if (cmd === "prev" || cmd === "next") {
    const at = TABS.findIndex(([id]) => id === tab), to = TABS[at + (cmd === "next" ? 1 : -1)];
    if (!to) return true;
    flipTo(to[0]);
    return true;
  }
  if (openFolio) {
    if (cmd === "back") showFolio(null);
    else if (cmd === "left" || cmd === "right" || cmd === "up" || cmd === "down") {
      const to = neighbour(knownIds(), openFolio, cmd === "right" || cmd === "down" ? 1 : -1);
      if (to && to !== openFolio) { const was = tomeNow(); openFolio = to; drawJournal(); turnPage(cmd === "right" || cmd === "down", was); }
    }
    return true;
  }
  if (cmd === "back") { openJournal(false); return true; }
  if (tab === "lineup") {
    // up and down pick a row of the line-up; ok moves the picked one up (the top one leads)
    if (cmd === "up" || cmd === "down") { picked = Math.max(0, Math.min(journey.party.length - 1, (picked < 0 ? (cmd === "down" ? -1 : journey.party.length) : picked) + (cmd === "down" ? 1 : -1))); drawJournal(); return true; }
    if (cmd === "ok" && picked > 0) { moveUp(journey, picked); picked--; saveJourney(); drawJournal(); world.show(journey.party.map(asCreature)); return true; }
    return cmd === "ok";
  }
  if (tab === "journal") {
    // the arrows walk what you can say to it, else what there is to do
    const speak = [...$("#journalBody").querySelectorAll<HTMLButtonElement>(".speak:not(.later) button:not([disabled])")], bs = speak.length ? speak : [...$("#journalBody").querySelectorAll<HTMLButtonElement>("[data-follow]")], at = bs.findIndex((b) => b === document.activeElement), step = cmd === "up" ? -1 : 1;
    if (cmd === "ok") { hurry = true; (bs[at] ?? (bs.length === 1 ? bs[0] : undefined))?.click(); if (at < 0 && bs.length > 1) bs[0]!.focus(); return true; }
    if (bs.length && (cmd === "up" || cmd === "down")) { bs[at < 0 ? 0 : (at + step + bs.length) % bs.length]!.focus(); return true; }
    if (cmd === "up" || cmd === "down") { $("#journalBody .page:has(.living)").scrollBy({ top: step * 200, behavior: "smooth" }); }
  }
  if (tab !== "bestiary") { if (cmd === "up" || cmd === "down") $("#journal").scrollBy({ top: cmd === "up" ? -240 : 240, behavior: "smooth" }); return true; }
  if (cmd === "ok") { if (cursor) showFolio(cursor); return true; }
  const spots = [...$("#journalBody").querySelectorAll<HTMLElement>(".entry[data-id]")].map((el) => { const r = el.getBoundingClientRect(); return { id: el.dataset.id!, x: r.left + r.width / 2, y: r.top + r.height / 2 }; });
  const to = stepTo(spots, cursor, cmd);
  if (to) { cursor = to; markCursor(); }
  return true;
}
/** A key while the book is open, as a nav command: the move keys and arrows walk, Enter, Space or the attack key open, Esc or Backspace turn back, [ and ] change chapter. */
function journalKey(e: KeyboardEvent): boolean {
  const id = actionOf(e.code);
  const cmd = id === "forward" ? "up" : id === "back" ? "down" : id === "left" || id === "turnLeft" ? "left" : id === "right" || id === "turnRight" ? "right"
    : id === "light" || id === "jump" || e.code === "Enter" || e.code === "NumpadEnter" ? "ok" : e.code === "Escape" || e.code === "Backspace" ? "back"
    : e.code === "BracketLeft" ? "prev" : e.code === "BracketRight" ? "next" : null;
  return cmd ? journalNav(cmd) : false;
}
$("#journalTabs").addEventListener("click", (e) => {
  const t = (e.target as HTMLElement).closest<HTMLElement>("[data-tab]")?.dataset.tab;
  const next = TABS.find(([id]) => id === t)?.[0];
  if (!next || next === tab) return;
  flipTo(next, next === "settings" ? () => controls.open() : undefined);
});
$("#journalBody").addEventListener("click", (e) => {
  const j = journey, el = e.target as HTMLElement, b = el.closest<HTMLButtonElement>("button[data-act]");
  if (!j) return;
  const again1 = el.closest<HTMLElement>("[data-guide]")?.dataset.guide, d = again1 ? byKey(again1) : null;
  if (d) { replayGuide = d; openJournal(false); return; }
  const sign = SIGILS.find((s) => s === el.closest<HTMLElement>("[data-sign]")?.dataset.sign), works = el.closest<HTMLElement>("[data-works]")?.dataset.works;
  if (sign) { practised = sign; for (const s of document.querySelectorAll<HTMLElement>("#journalBody [data-sign]")) s.setAttribute("aria-pressed", String(s.dataset.sign === sign)); practice(); return; }
  if (works) { if (works === "settings") controls.open(); else chart.open(); return; }
  if (el.closest(".pad")) return;
  const quest = el.closest<HTMLElement>("[data-follow]")?.dataset.follow;
  if (quest) { const on = doing.follow(quest); drawJournal(); $("#journalBody").querySelector<HTMLElement>(`[data-follow="${CSS.escape(quest)}"]`)?.focus({ preventScroll: !on }); return; }
  const go = el.closest<HTMLElement>("[data-go]")?.dataset.go;
  if (go) { journalNav(go === "back" ? "back" : go === "next" ? "right" : "left"); return; }
  const again = el.closest<HTMLElement>("[data-recall]")?.dataset.recall;
  if (again) { recall(again); return; }
  if (!b) { const en = el.closest<HTMLElement>(".entry[data-id]"); if (en?.dataset.id) { cursor = en.dataset.id; showFolio(en.dataset.id); return; } }
  if (!b) { const li = el.closest<HTMLElement>("[data-pick]"); if (li) { picked = Number(li.dataset.pick) === picked ? -1 : Number(li.dataset.pick); drawJournal(); } return; }
  const i = Number(b.dataset.i), ei = Number(b.dataset.e);
  if (b.dataset.act === "up") moveUp(j, i);
  if (b.dataset.act === "rest") rest(j, i);
  if (b.dataset.act === "call" && atFire()) call(j, ei, picked >= 0 && picked < j.party.length ? picked : j.party.length - 1);
  if (b.dataset.act === "release") {
    const from = b.dataset.from === "journal" ? "journal" : "party", key = `${from}:${i}`;
    if (letting !== key) { letting = key; drawJournal(); return; }
    letting = null;
    const gone = (from === "party" || atFire()) && release(j, from, i, world.state().region);
    if (gone) world.note(`${icon("feather")} ${esc(creature(gone.id).name)} goes off into ${esc(REGIONS[world.state().region - 1]?.name ?? "the wild")}. The wild ones there will know it.`);
  } else letting = null;
  picked = -1; saveJourney(); drawJournal();
  world.show(j.party.map(asCreature));
});
// closing the compendium breaks its wax seal: a lump of red wax, a pressed ring and the Book's eye in it, not a glyph
$("#closeJournal").innerHTML = `<svg class="seal" viewBox="0 0 40 40" aria-hidden="true"><defs><radialGradient id="mmSeal" cx="38%" cy="34%" r="70%"><stop offset="0" stop-color="#b23a26"/><stop offset=".55" stop-color="#7d1a10"/><stop offset="1" stop-color="#4a0d07"/></radialGradient></defs>`
  + `<path fill="url(#mmSeal)" d="M20 2.5c3.2-.3 5.6 1.8 8.4 2.6 2.9.9 5.4 2.6 6.3 5.6.8 2.6 2.9 4.6 2.6 7.8-.3 2.9-.4 5.3-1.9 7.7-1.5 2.5-2.4 5.3-5.1 6.8-2.6 1.5-5.2 3.4-8.6 3.3-3.1-.1-5.7-1.3-8.2-2.8-2.7-1.6-5.4-3-6.6-6-1.1-2.7-1.9-5.2-1.6-8.3.3-3 .6-5.9 2.4-8.2 1.9-2.4 4.2-4 6.9-5.2 2-.9 3.4-2.1 5.4-3.3z"/>`
  + `<circle cx="20" cy="20.5" r="11.5" fill="none" stroke="#3d0a05" stroke-width="1.6" opacity=".7"/><circle cx="20" cy="20" r="11.5" fill="none" stroke="#d9654c" stroke-width=".7" opacity=".55"/>`
  + `<path d="M12.5 20.5q7.5-6.5 15 0q-7.5 6.5-15 0z" fill="none" stroke="#2e0703" stroke-width="1.7"/><path d="M12.5 19.8q7.5-6.5 15 0" fill="none" stroke="#e8866a" stroke-width=".8" opacity=".75"/><circle cx="20" cy="20.5" r="2.8" fill="#2e0703"/><circle cx="19.2" cy="19.6" r=".8" fill="#f0a088" opacity=".8"/></svg>`;
for (const [id, c] of [["#titleFrontis", "title"], ["#bookFrontis", "title"], ["#versusFrontis", "title"], ["#youEmblem", "lineup"], ["#foeEmblem", "bestiary"]] as const) $(id).innerHTML = emblem(c); // the title scroll's, the Book's five's and the versus book's engravings
$("#titleRing").innerHTML = ring(); // the thorn ring round the title page's frontispiece (#3662 round 74)
// the facing leaves of the Settings and result spreads carry an engraving each, in a thorn ring (#3671 round 81)
for (const [name, c] of [["--verso-hands", "title"], ["--verso-rest", "cauldron"]] as const) document.documentElement.style.setProperty(name, `${inkUrl(emblem(c))} 50% 132px / 150px 80px no-repeat, ${inkUrl(ring())} 50% 64px / 216px 216px no-repeat`);
// the result spread is drawn to the screen's size (#3963), so it places the same two engravings itself, in its own units
document.documentElement.style.setProperty("--ink-cauldron", inkUrl(emblem("cauldron")));
document.documentElement.style.setProperty("--ink-ring", inkUrl(ring()));
$("#closeJournal").addEventListener("click", () => openJournal(false));
// the Book from the walk: the little wheel, its key or Start brings up the dial, a tap of the key the Book itself
const bookDial = dial(TABS, (i) => openJournal(true, TABS[i]?.[0]));
const dialAllowed = () => world.shown && !!journey && !journalOpen && !talking && !paused && cineEl.hidden;
// A press is timed by when the key moved, not by when a slow frame got round to it (#8357). `held`: long enough for the dial.
let bookKey: { code: string; at: number; timer: number; held: boolean } | null = null;
const bookHeld = () => {
  if (!bookKey || bookKey.held) return;
  bookKey.held = true;
  if (dialAllowed()) bookDial.open(TABS.findIndex(([t]) => t === tab), true);
};
/** `at`: the event's own time. Start has no events, so no timer either: `padEdges` calls it held once a poll still finds it down. */
const holdBook = (code: string, at: number) => {
  if (bookKey) return;
  bookKey = { code, at, held: false, timer: code === "pad" ? 0 : window.setTimeout(bookHeld, Math.max(0, HOLD_MS - (performance.now() - at))) };
};
const letBook = (at: number) => {
  if (!bookKey) return;
  const tap = !bookKey.held || at - bookKey.at < HOLD_MS; // the timer can beat a key up that was already waiting
  clearTimeout(bookKey.timer); bookKey = null;
  if (tap) { bookDial.close(); openJournal(true); } else bookDial.letGo(); // held and put away with Esc: nothing opens
};
$("#openJournal").innerHTML = dialRest(TABS.length);
for (const b of document.querySelectorAll<HTMLElement>("button.info")) b.innerHTML = icon("circle-help"); // each opens its screen's words (a popover)
$("#openJournal").addEventListener("click", () => { if (buzzing) openJournal(true); else if (dialAllowed()) bookDial.open(TABS.findIndex(([t]) => t === tab), false); });

// --- binding: the Book's ink, B in a fight ---------------------------------------------------------------------------
/** A word under the bind box that is not a rule (a friend fighting it too, caught in the dark). */
let bindNote = "";
/** The Book open at its middle over the fight, a hand on its signs (src/cast.ts), or null. The fight waits, but for a
 *  co-op one: there your beast stands while your friends hold the foe off. */
let casting: { rite: ReturnType<typeof rite>; m: Match } | null = null;
/** The keys or a pad as the nib: the move keys or the left stick push it, Space, Enter or A puts it down. */
function castHand(): Hand | null {
  const st = pad.poll(), k = keyActions(), kx = +k.has("right") - +k.has("left"), ky = +k.has("back") - +k.has("forward");
  const live = Math.hypot(st.left.x, st.left.y) > 0.2;
  return { x: kx || (live ? st.left.x : 0), y: ky || (live ? st.left.y : 0), down: keys.has("Space") || keys.has("Enter") || pad.down().includes(0) };
}
/** Opens the Book on the foe's signs. True when every one held, false when the ink ran dry, null when it was shut (or the
 *  fight moved on) with nothing drawn. */
async function castAt(cur: Match, ease: number): Promise<boolean | null> {
  const host = $("#cast"), tome = host.querySelector<HTMLElement>(".tome")!, foe = bindFoe(cur).c, boss = trip?.kind === "mythic", signs = signsOf(cur);
  const says = host.querySelector<HTMLElement>(".cast-says")!, name = host.querySelector<HTMLElement>(".cast-name")!, c = creature(plain(foe.id));
  host.querySelector(".cast-foe")!.innerHTML = `<h2>${mark("unmet")}${esc(foe.name)}</h2><div class="drawn cast-plate"><div>${notePlate(c, false)}</div></div><ol class="cast-signs">${signs.map((s) => `<li><svg viewBox="0 0 100 100" aria-hidden="true"><path d="${pathOf(s)}"/></svg><b>${s === "seal" ? "my seal" : s}</b></li>`).join("")}</ol>`;
  says.textContent = "Trace it before the ink runs dry."; name.textContent = "";
  keys.clear(); fingers.clear(); document.body.classList.add("casting");
  host.hidden = false; folioNos(tome, LEAF.binding);
  embody(book3d()); book3d()?.lie(host, tome, LEAF.binding);
  void turnCover(host, tome, true, 560);
  const steps = [...host.querySelectorAll(".cast-signs li")];
  const r = rite(host.querySelector<HTMLElement>(".pad")!, signs, { ease, boss, hand: castHand, on: (i) => { steps.forEach((li, k) => { li.classList.toggle("on", k === i); li.classList.toggle("done", k < i); }); name.textContent = signs[i] === "seal" ? "My seal" : `The ${signs[i]} sign`; } });
  casting = { rite: r, m: cur };
  const held = await r.over;
  casting = null; keys.clear();
  steps.forEach((li) => { li.classList.remove("on"); if (held) li.classList.add("done"); });
  await turnCover(host, tome, false, 420);
  host.hidden = true; document.body.classList.remove("casting");
  return held === null && r.touched ? false : held;
}
$("#castAway").addEventListener("click", () => casting?.rite.stop());
/** The Book's last word on a try (src/ink.ts): with the Book full (#3031), pressed too early (#5386, dropped once the
 *  ink can hold), torn free, the ink spent. Empty: it says what to do next instead. */
let inkSaid: InkSay | "" = "";
/** This fight is the journey's first with ink, so the Book says what ink is. */
let inkTell = false;
function tryBind(hand?: (cur: Match, ease: number) => Promise<boolean | null>) {
  if (casting) return;
  if (inCoop()) { coopTry(); return; }
  if (!m || m.over || !trip || !journey || !bindable(trip) || trip.ink <= 0) return;
  const cur = m, t = trip, ease = easeOf(m);
  if (foeElusive(m)) return; // the Book has been saying so all fight
  if (!roomLeft(journey)) { inkSaid = "full"; return; }
  if (ease === null) { inkSaid = "early"; return; }
  void (hand ?? castAt)(cur, ease).then((held) => {
    if (held === null || m !== cur || cur.over || trip !== t) return;
    t.ink--;
    if (held) { cur.over = true; cur.winner = 0; ended(cur, true); return; }
    inkSaid = t.ink ? "tore" : "spent";
    director.gag(t.ink ? "inkMissed" : "inkSpent");
    say("bind-fail", { n: t.region.n, regionId: t.region.id });
  });
}
/** A bind in a co-op fight: the ink is spent here, and signs that held ride the next input out, so every page hears of
 *  them on the same tick (`coopHeld`). */
function coopTry() {
  if (!m || m.over || coop.ink <= 0 || coop.press) return;
  if (foeElusive(m)) return;
  if (journey && !roomLeft(journey)) { inkSaid = "full"; return; }
  const cur = m, ease = easeOf(m);
  if (ease === null) { inkSaid = "early"; return; }
  void castAt(cur, ease).then((held) => {
    if (held === null || m !== cur || cur.over) return;
    coop.ink--; inkSaid = "";
    if (held) { coop.press = true; return; }
    inkSaid = coop.ink ? "tore" : "spent";
    director.gag(coop.ink ? "inkMissed" : "inkSpent");
  });
}
/** The tick just played brought signs that held (`pressed`, seats): every page gives it to the same one. */
function coopHeld(cur: Match, pressed: readonly number[]) {
  if (cur.over || !pressed.length) return;
  const f = bindFoe(cur), by = coopBind(pressed, f.hp / f.b.hp);
  if (by !== null) { coop.bound = by; cur.over = true; cur.winner = 0; return; }
  if (!pressed.includes(mine)) return;
  inkSaid = coop.ink ? "tore" : "spent";
  director.gag(coop.ink ? "inkMissed" : "inkSpent");
}

window.addEventListener("keydown", (e: KeyboardEvent) => {
  if (paused) return; // the Controls dialog is open: a key there may be a new binding, not a move
  if (casting) { if (e.code === "Escape") casting.rite.stop(); else if (!e.repeat && document.activeElement?.id !== "castAway") keys.add(e.code); if (e.code !== "Tab" && document.activeElement?.id !== "castAway") e.preventDefault(); return; }
  if (director.skippable && !e.repeat) poke = true;
  const id = actionOf(e.code); // the key pressed, as the action it is bound to
  if (id === "journal" && (world.shown || journalOpen)) {
    e.preventDefault();
    if (e.repeat) return;
    if (dialAllowed()) holdBook(e.code, e.timeStamp); else if (!bookKey) openJournal();
    return;
  }
  if (journalOpen && !e.repeat && !(e.target instanceof HTMLInputElement) && journalKey(e)) { e.preventDefault(); return; }
  const page = menuPage(), dir = page && !(e.target instanceof HTMLInputElement) ? menuDir(e.code) : null;
  if (page && dir) { e.preventDefault(); menuStep(page, dir); return; } // a menu: the arrows walk its buttons, Enter or Space presses one
  if (id === "bind" && m && !m.over && !e.repeat) tryBind();
  keys.add(e.code);
  if (m && !m.over && id && id !== "journal") e.preventDefault(); // Space, the arrows, ; and ' don't scroll or search the page
});
window.addEventListener("keyup", (e: KeyboardEvent) => { keys.delete(e.code); if (e.code === bookKey?.code) letBook(e.timeStamp); });
addEventListener("pagehide", () => world.stood()); // where you are goes in the save as the page goes
addEventListener("blur", () => { if (bookKey) { clearTimeout(bookKey.timer); bookKey = null; } keys.clear(); fingers.clear(); stickFinger = null; lookFinger = null; mouseLook = false; });
/** The actions the keyboard and mouse hold now. Read through the bindings each frame, so a rebind mid-hold just works. */
const keyActions = () => { const out = new Set<string>(); for (const c of keys) { const a = actionOf(c); if (a) out.add(a); } return out; };

// --- mouse and trackpad: a click attacks and a right click (two-finger click) is strong; in the world a drag turns ------
const MOUSE = ["MouseLeft", "MouseMiddle", "MouseRight"];
let mouseLook = false;
canvas.addEventListener("mousedown", (e) => {
  if (paused || !MOUSE[e.button]) return;
  if (world.shown) { if (e.button === 0) mouseLook = true; return; }
  keys.add(MOUSE[e.button]!);
});
addEventListener("mouseup", (e: MouseEvent) => { keys.delete(MOUSE[e.button] ?? ""); if (e.button === 0) mouseLook = false; });
addEventListener("mousemove", (e: MouseEvent) => { if (mouseLook && world.shown) lookTurn += e.movementX * LOOK * lookScale; });
canvas.addEventListener("contextmenu", (e) => e.preventDefault());

// --- touch: a floating stick on the left half, buttons on the right ------------------------------------
// A thumb can roll from one button to the next without lifting. In the open world the buttons shrink to Run, and a
// drag on the right half turns the camera.
const touchEl = $("#touch"), stickEl = $("#stick"), knob = $("#stick .knob");
$("#buttons").innerHTML = TOUCH_BUTTONS.map((b) =>
  `<button class="${b.size}" data-id="${b.id}" title="${b.label}" aria-label="${b.label}">${icon(b.icon)}</button>`).join("");
const fingers = new Map<number, string>(); // pointer id -> the action its button holds
let stickFinger: { id: number; x: number; y: number } | null = null, touchMove: Stick = NO_STICK;
let touchy = matchMedia("(pointer: coarse)").matches;
const STICK_R = 56;
window.addEventListener("pointerdown", (e: PointerEvent) => { if (e.pointerType === "touch") touchy = true; }, { capture: true });
$("#stickzone").addEventListener("pointerdown", (e) => {
  if (stickFinger) return;
  stickFinger = { id: e.pointerId, x: e.clientX, y: e.clientY };
  stickEl.style.transform = `translate(${e.clientX - STICK_R}px, ${e.clientY - STICK_R}px)`; stickEl.classList.add("on");
  (e.target as HTMLElement).setPointerCapture(e.pointerId);
});
$("#stickzone").addEventListener("pointermove", (e) => {
  if (stickFinger?.id !== e.pointerId) return;
  let dx = e.clientX - stickFinger.x, dy = e.clientY - stickFinger.y;
  // Dragged past the rim, the stick follows the thumb, so turning back is instant instead of a long drag home.
  const n = Math.hypot(dx, dy);
  if (n > STICK_R * 1.4) { const k = STICK_R * 1.4 / n; stickFinger.x = e.clientX - dx * k; stickFinger.y = e.clientY - dy * k; dx *= k; dy *= k; stickEl.style.transform = `translate(${stickFinger.x - STICK_R}px, ${stickFinger.y - STICK_R}px)`; }
  const r = Math.max(1, Math.hypot(dx, dy) / STICK_R);
  knob.style.transform = `translate(${dx / r}px, ${dy / r}px)`;
  touchMove = touchStick(dx, dy, STICK_R);
});
const stickUp = (e: PointerEvent) => {
  if (stickFinger?.id !== e.pointerId) return;
  stickFinger = null; touchMove = NO_STICK; knob.style.transform = ""; stickEl.classList.remove("on");
};
$("#stickzone").addEventListener("pointerup", stickUp); $("#stickzone").addEventListener("pointercancel", stickUp);
let lookFinger: { id: number; x: number } | null = null, lookTurn = 0; // radians the drag turned since the last frame
const LOOK = 0.008; // radians a pixel of drag turns the camera
$("#lookzone").addEventListener("pointerdown", (e) => {
  if (lookFinger) return;
  lookFinger = { id: e.pointerId, x: e.clientX };
  (e.target as HTMLElement).setPointerCapture(e.pointerId);
});
$("#lookzone").addEventListener("pointermove", (e) => {
  if (lookFinger?.id !== e.pointerId) return;
  lookTurn += (e.clientX - lookFinger.x) * LOOK * lookScale; lookFinger.x = e.clientX;
});
const lookUp = (e: PointerEvent) => { if (lookFinger?.id === e.pointerId) lookFinger = null; };
$("#lookzone").addEventListener("pointerup", lookUp); $("#lookzone").addEventListener("pointercancel", lookUp);
const paintFingers = () => { const on = new Set(fingers.values()); touchEl.querySelectorAll<HTMLElement>("[data-id]").forEach((b) => b.classList.toggle("down", on.has(b.dataset.id!))); };
const buttonAt = (x: number, y: number) => document.elementFromPoint(x, y)?.closest<HTMLElement>("#buttons button[data-id]") ?? null;
$("#buttons").addEventListener("pointerdown", (e) => {
  const b = (e.target as HTMLElement).closest<HTMLElement>("button");
  if (!b?.dataset.id) return;
  e.preventDefault(); fingers.set(e.pointerId, b.dataset.id); paintFingers();
  if (b.dataset.id === "bind") tryBind();
});
addEventListener("pointermove", (e: PointerEvent) => {
  const was = fingers.get(e.pointerId);
  if (!was) return;
  const b = buttonAt(e.clientX, e.clientY);
  if (b?.dataset.id && b.dataset.id !== was && b.dataset.id !== "bind") { fingers.set(e.pointerId, b.dataset.id); paintFingers(); }
});
const fingerUp = (e: PointerEvent) => { if (fingers.delete(e.pointerId)) paintFingers(); };
addEventListener("pointerup", fingerUp); addEventListener("pointercancel", fingerUp);
touchEl.addEventListener("contextmenu", (e) => e.preventDefault());

// --- gamepad: polled once a frame ----------------------------------------------------------------------
let padKeys: string[] = [], padMove: Stick = NO_STICK, padAim: Stick = NO_STICK;
// buttons rebind in the Controls dialog and save under `${KEY}.pad`; Start (the journal), the d-pad (walking, the menus)
// and Home (the system's) are the game's own, so no action can be moved onto them
const pad = loadPad(KEY, PAD_ACTIONS, PAD_ZONE, [PAD_START, 12, 13, 14, 15, 16]);
let padDown: number[] = [];
function pollPad() {
  const st = pad.poll();
  padDown = st.connected ? pad.down() : [];
  ({ keys: padKeys, stick: padMove, aim: padAim } = readPad(st.held, st.left, st.right, padDown));
}

/** Buttons that act once when pressed: Start opens or closes the journal, the bind button inks a wild one. With the
 * book open the d-pad and the left stick walk the quill, A opens, B turns back, and the bumpers change chapter. */
let padHeld = new Set<string>();
const PAD_NAV: Record<number, Dir | "ok" | "back" | "prev" | "next"> = { 12: "up", 13: "down", 14: "left", 15: "right", 0: "ok", 1: "back", 4: "prev", 5: "next" };
function padEdges() {
  const now = new Set<string>(), down = paused ? [] : pad.down();
  if (down.includes(PAD_START)) now.add("start");
  if (down.includes(pad.binds.get("bind"))) now.add("bind");
  if (now.has("start") && !padHeld.has("start")) { if (dialAllowed()) holdBook("pad", performance.now()); else if (!bookKey) openJournal(); }
  if (bookKey?.code === "pad") { if (!now.has("start")) letBook(performance.now()); else if (performance.now() - bookKey.at >= HOLD_MS) bookHeld(); }
  if (bookDial.shown) { const { left, right } = pad.poll(); bookDial.push(left.x, left.y, 0.4); bookDial.push(right.x, right.y, 0.4); }
  if (casting && down.includes(1)) casting.rite.stop();
  if (now.has("bind") && !padHeld.has("bind") && !journalOpen) tryBind();
  if (journalOpen && !paused) {
    const { left } = pad.poll(); // the sim is not reading the pad while the book is open
    for (const i of down) { const c = PAD_NAV[i]; if (c) now.add(c); }
    if (Math.abs(left.y) > 0.6) now.add(left.y < 0 ? "up" : "down"); else if (Math.abs(left.x) > 0.6) now.add(left.x < 0 ? "left" : "right");
    for (const c of now) if (c !== "start" && c !== "bind" && !padHeld.has(c)) journalNav(c as Dir | "ok" | "back" | "prev" | "next");
  }
  const page = paused ? null : menuPage();
  if (page) {
    // a menu: the d-pad or the left stick walks its buttons, A presses the one with the focus
    const { left } = pad.poll();
    for (const i of down) { const c = PAD_NAV[i]; if (c === "up" || c === "down" || c === "left" || c === "right" || c === "ok") now.add(`menu-${c}`); }
    if (Math.abs(left.y) > 0.6) now.add(left.y < 0 ? "menu-up" : "menu-down"); else if (Math.abs(left.x) > 0.6) now.add(left.x < 0 ? "menu-left" : "menu-right");
    for (const c of now) {
      if (!c.startsWith("menu-") || padHeld.has(c)) continue;
      const cmd = c.slice(5);
      if (cmd === "ok") { const at = document.activeElement; if (at instanceof HTMLElement && page.contains(at)) at.click(); else menuStep(page, "down"); }
      else menuStep(page, cmd as Dir);
    }
  }
  padHeld = now;
}

/** Every action held, from the keyboard, the mouse, the touch buttons and a gamepad (or what an agent holds). */
const actions = () => held ?? new Set([...keyActions(), ...fingers.values(), ...padKeys]);
function playerInput(): Input {
  const k = actions();
  const analog = held ? NO_STICK : stickFinger ? touchMove : padMove;
  // Moves and the sticks are camera-relative: forward (or stick up) pushes away from the camera.
  const { fx, sx } = push(k, analog);
  const fw = new THREE.Vector3(); camera.getWorldDirection(fw); fw.y = 0; fw.normalize();
  const rt = new THREE.Vector3(-fw.z, 0, fw.x);
  const b = buttons(k, held ? NO_STICK : padAim);
  // What the player has done in a fight so far, for the tutorial: each flag stays true once it is.
  did.move ||= fx !== 0 || sx !== 0; did.jump ||= b.up; did.attack ||= b.light || b.heavy; did.guard ||= b.guard; did.special ||= b.special;
  return { mx: fw.x * fx + rt.x * sx, mz: fw.z * fx + rt.z * sx, ...b };
}

// --- drawing ----------------------------------------------------------------------------------------
const hudMem = { now: newMemory() };
const plain = (id: string) => id.replace(/^wild-/, "");
const artOf = (id: string) => { const p = ART[plain(id)]; const pic = p?.color ?? p?.bw; return pic ? `/${pic.src}` : null; };
/** What to press to bind, as its own box says it. A phone has no keys: its bind button is a chain. */
const bindKey = () => (touchy ? "chain" : keymap.get("bind").map(keyName).join(" / ") || "?");
/** The same, in the middle of a line the Book says. */
const bindPress = () => (touchy ? "the chain" : bindKey());
/** The bind box: the key, the odds and the drops left. The rules (what to do while the foe is too strong, a call to act
 *  once the ink can hold) are the Book's, on its scrap (`inkWord`). A knockout can't be bound. */
function bindView(m: Match) {
  const ink = inkNow();
  if (ink === null) return null;
  const ease = easeOf(m);
  return { ease, word: ease === null ? "not yet" : "ready", ink, key: bindKey(), note: bindNote };
}
/** The Book's word on binding right now, in its voice (src/ink.ts), or "" when there is no ink in this fight. */
function inkWord(m: Match): string {
  const ink = inkNow();
  if (ink === null) return "";
  const mythic = trip?.kind === "mythic", ready = easeOf(m) !== null;
  if (ready && inkSaid === "early") inkSaid = ""; // worn down since: that word no longer holds
  const say: InkSay | "" = foeElusive(m) ? "elusive" : inkSaid || (!ink ? "" : ready ? "now" : "wear");
  const c = { key: bindPress(), pct: Math.round(bindBelow(mythic) * 100), left: ink, drops: INK, max: OWN_MAX, signs: signsOf(m).length };
  const line = say ? inkLine(inkTake, say, c) : "";
  return inkTell ? `${inkFirst(inkTake, c)} ${line}`.trim() : line;
}
const GAP_SHOW = 7000, INK_FIRST = 60 * 9; // ticks
const gapEl = Object.assign(document.createElement("aside"), { id: "gapNote", className: "gapnote paper", hidden: true });
gapEl.setAttribute("role", "status");
document.body.append(gapEl);
/** The Book has yet to weigh this fight, or its word on it is still up. */
const weighing = () => !!trip && !!weighed && (weighed.at === null || performance.now() - weighed.at < GAP_SHOW);
/** The Book's scrap under the bind box: its word on the level gap for GAP_SHOW ms once the HUD is up (src/gap.ts), then
 *  its word on binding (src/ink.ts) for as long as the fight has ink. */
function drawGap() {
  const live = !!trip && !!m && !m.over && director.stage.hud > 0.5;
  const w = live ? weighed : null;
  if (w && w.at === null) w.at = performance.now();
  const gapOn = !!w && weighing();
  if (inkTell && live && m && m.tick > INK_FIRST) inkTell = false; // what ink is, once; then only what to do
  const teaching = (coach.state().running || (!!guideUp && !guideUp.el.hidden && !gapOn)) && !(m && inkNow() && bindView(m)!.ease !== null); // the keys first; the ink speaks up when it can hold, and the coach waits for it
  const line = !live || !m || teaching || document.querySelector(".eq-coach-done") ? "" : gapOn ? w!.line : inkWord(m);
  if (line && gapEl.dataset.line !== line) {
    const t = thumbAt(weighed?.n ?? 0);
    gapEl.dataset.line = line;
    gapEl.innerHTML = `<p class="demand">${hand(line, true)}</p><i class="thumb" aria-hidden="true" style="left: ${t.x}%; top: ${t.y}%; width: ${Math.round(t.size * 0.6)}px; transform: translate(-50%, -50%) rotate(${t.turn}deg)"></i>`;
  }
  gapEl.hidden = !line;
}
function hud(m: Match) {
  const root = $("#hud");
  dressHud(root);
  root.style.setProperty("--hud-in", director.stage.hud.toFixed(3));
  const party = trip && journey ? { size: journey.party.length, down: [...trip.out], up: trip.slot } : null;
  // A bot plays a fighter when this page runs one for it, or it is a co-op round's wild one (the last fighter).
  const view = viewOf(m, hudMem.now, {
    party: [party, null], bots: m.f.map((_, k) => !!bots[k] || (!!wildBot && k === m.f.length - 1)), art: artOf, tier: (id) => tierOf(plain(id)),
    bind: bindView(m), you: mine,
  });
  root.innerHTML = skinNow().render(view) + crewHtml(view);
  root.classList.toggle("bind-ready", (inkNow() ?? 0) > 0 && easeOf(m) !== null);
  if (choosing) chooser();
}
/** ?hud=: a chip in the bottom left that names the skin and steps through them. */
function chooser() {
  let c = document.querySelector<HTMLElement>("#hudChooser");
  if (!c) {
    c = document.createElement("nav"); c.id = "hudChooser"; c.className = "hud-chooser";
    c.innerHTML = `<button data-by="-1" title="Previous HUD" aria-label="Previous HUD">&lsaquo;</button><span></span><button data-by="1" title="Next HUD" aria-label="Next HUD">&rsaquo;</button>`;
    c.addEventListener("click", (e) => { const b = e.target instanceof Element ? e.target.closest<HTMLElement>("[data-by]") : null; if (b && stepSkin(Number(b.dataset.by)) && m) hud(m); }); // redraw now: a paused or finished fight doesn't tick
    document.body.append(c);
  }
  c.hidden = $("#hud").hidden;
  const s = skinNow(), r = hudRing(), label = `${HUD_SKINS.indexOf(s)} ${s.name} · ${r.indexOf(s) + 1}/${r.length}`;
  const span = c.querySelector("span")!;
  if (span.textContent !== label) { span.textContent = label; span.title = s.idea; }
}

/** The height a fighter is drawn at. The sim's ring stands over a drop; where the arena has grass out there instead,
 *  whoever goes over lands on it and isn't seen sinking through (#8259). */
let lawn: { of: THREE.Object3D; y: number } | null = null;
function shownY(f: Match["f"][number]): number {
  if (arena && lawn?.of !== arena) lawn = { of: arena, y: arena.getObjectByName(OUTSIDE)?.position.y ?? -Infinity };
  return f.state !== "ledge" && Math.hypot(f.pos.x, f.pos.z) > ARENA.radius ? Math.max(f.pos.y, lawn?.y ?? -Infinity) : f.pos.y;
}
function draw(m: Match, alpha: number) {
  const enter = director.stage.enter, newcomer = enter ? foeOf(m, mine) : -1;
  if (!enter && entering?.on) entering.off(m.f[foeOf(m, mine)]);
  m.f.forEach((f, i) => {
    const g = models[i]!;
    g.position.set(f.pos.x, shownY(f), f.pos.z);
    g.rotation.y = -f.yaw;
    for (const w of g.children) if (w.name === "wing") w.rotation.x = f.flying ? Math.sin(m.tick / 4) * 0.5 : 0.9 * Math.sign(w.position.z);
    // A hit flashes white for a few ticks and fades; holding the flash through the stun hid the creature's colours.
    // Peaks well short of white: a full flash washed the hide out to a plaster cast. Invulnerability is a flicker.
    // A faint, quick pulse: the hit reads at the contact point (fx.ts), not as the whole body turning one colour (#4645).
    const struck = moveFx.flashOf(i, m.tick) ** 2 * 0.1;
    const armoured = poise(f) === "armour"; // planted behind its swing: the hide goes gold, and a jab glances off
    const tempo = f.act?.move.tempo, full = tempo?.kind === "charge" ? Math.min(1, holding(f) / (tempo.full * HZ)) ** 2 : 0; // a held swing pales as it fills, so you see it is about to go: a full strong breaks a guard
    const flash = Math.max(struck, armoured ? 0.15 + 0.2 * full : holding(f) > 0 ? 0.3 : f.invuln ? (m.tick % 8 < 4 ? (f.state === "ledge" ? 0.2 : 0.12) : 0) : 0); // brighter in the lip's shadow
    const p = puppets[i];
    if (p && enter && i === newcomer) { p.flash(0xffffff, 0); (entering ??= new EntranceView(scene)).pose(enter, f, p, m.f[mine]!.pos, lawn?.y ?? 0); return; }
    // a blow lands as a hot pulse in the hide, not a white wash: white on a grey hide reads as the texture failing
    if (p) { const foe = m.f[foeOf(m, i)]!; p.square = m.over ? 0 : clamp((Math.hypot(foe.pos.x - f.pos.x, foe.pos.z - f.pos.z) - f.b.radius - foe.b.radius - 0.8) / 1.2, 0, 1); p.update(f, alpha, m.tick, foe.pos, foe.b.radius); if (shownY(f) > f.pos.y) p.group.position.y = shownY(f); p.flash(armoured ? (full > 0.6 ? 0xffee88 : 0xe8a020) : holding(f) > 0 ? 0xffee88 : struck > 0.01 ? 0xff6a30 : 0xffe8d0, flash); return; }
    const torso = g.children[0] as THREE.Mesh, mat = torso.material as THREE.MeshStandardMaterial;
    mat.emissive.setHex(holding(f) > 0 ? 0xffee88 : 0xffffff); mat.emissiveIntensity = flash;
  });
  moveFx.draw(m);
  lab?.draw(m, !$("#hud").hidden);
  // Soft lock: behind you, looking past you at them, high enough to see a flyer.
  const me = m.f[mine]!, them = m.f[foeOf(m, mine)]!;
  const dx = them.pos.x - me.pos.x, dz = them.pos.z - me.pos.z, d = Math.hypot(dx, dz) || 1;
  // side-on far enough back that both bodies and a flyer overhead fit, however close they stand
  const tall = Math.max(me.b.height, them.b.height);
  const side = 2.2 + tall * 1.05 + d * 0.45 + Math.abs(me.pos.y - them.pos.y) * 0.45;
  // the side camera turns round them no faster than SIDE_TURN, slowest when they stand close (a new fight starts square)
  const falling = m.f.some((f) => f.pos.y < 0 && Math.hypot(f.pos.x, f.pos.z) > ARENA.radius); // a ring-out follows the drop at once
  sideLine = sideOf === m && camMode === "side" && !falling ? sideTurn(sideLine, Math.atan2(dz, dx), d, alpha) : Math.atan2(dz, dx);
  sideOf = m;
  const ux = Math.cos(sideLine), uz = Math.sin(sideLine);
  const want = camMode === "side"
    ? new THREE.Vector3((me.pos.x + them.pos.x) / 2 - uz * side, (me.pos.y + them.pos.y) / 2 + 1.4, (me.pos.z + them.pos.z) / 2 + ux * side) // you on the left, as the bars are
    : new THREE.Vector3().copy(lockCamera(me.pos, them.pos, me.b, them.b));
  // Against a giant (giants.ts) the camera pulls back and drops to about your head, to look up at it (#7206).
  const boss = !!them.c.giant && !me.c.giant;
  if (boss) {
    want.x = me.pos.x + (want.x - me.pos.x) * GIANT_SHOT.back; want.z = me.pos.z + (want.z - me.pos.z) * GIANT_SHOT.back;
    want.y = me.pos.y + me.b.height * GIANT_SHOT.eye;
  }
  // A body going off the ring falls to ARENA.fallKo: the camera rises over the lip as it drops and stands out over the
  // drop, looking down at it, rather than following it under the pitch, where all you see is the ring's underside, or
  // staying over the ring, where the lip hides it (#5732 round 12).
  const low = me.pos.y < them.pos.y ? me : them, fr = Math.hypot(low.pos.x, low.pos.z);
  if (low.pos.y < 0 && fr > ARENA.radius) {
    const wr = Math.hypot(want.x, want.z) || 1;
    if (wr < fr) { want.x *= fr / wr; want.z *= fr / wr; }
    want.y = Math.max(want.y, CAM_FLOOR - low.pos.y * 1.5);
  }
  want.y = Math.max(want.y, CAM_FLOOR);
  // Past saving, the shot cuts to the lip where they went, high and a step to the side, looking down at them (#8259).
  // From further in, the lip hides the drop; from outside it, the trees round the ring do.
  const gone = low.pos.y < FALL_CUT && fr > ARENA.radius, cutTo = gone && fallShot !== m;
  if (gone) { const r = (ARENA.radius - 1.6) / fr, up = 3.4 + low.b.height * 0.8; want.set(low.pos.x * r - (low.pos.z / fr) * 3, up, low.pos.z * r + (low.pos.x / fr) * 3); }
  fallShot = gone ? m : null;
  // The close camera (src/duel-camera.ts) has its own easing; the wide one still takes a giant and a fall off the ring.
  const closeUp = fightShot === "close" && camMode === "lock" && !boss && !falling;
  closeness = closeUp || closeness > 0.001 ? closeness + ((closeUp ? 1 : 0) - closeness) * (1 - Math.exp(-5 * alpha)) : 0;
  if (closeness > 0.99 && closeUp) closeness = 1;
  const close = closeness > 0 ? duelCam.step(me, them, camera.aspect, alpha, looks.still) : null;
  if (!close) duelCam.reset();
  else if (closeness === 1) shove = { x: 0, z: 0 }; // it has kicks of its own
  if (cutTo) { camera.position.copy(want); if (shownY(low) > low.pos.y) moveFx.dust({ x: low.pos.x, y: shownY(low), z: low.pos.z }, 14, 1.2); }
  camera.position.lerp(close ? want.lerp(inRing(close.pos), closeness) : want, close ? clamp(alpha * 6, 0, 1) * (1 - closeness) + closeness : clamp(alpha * 6, 0, 1));
  // a hit shakes the camera, hardest on the tick it lands
  shake *= Math.exp(-9 * alpha);
  shove.x *= Math.exp(-7 * alpha); shove.z *= Math.exp(-7 * alpha);
  // the shove never carries the view further out past the ring's edge: its outward part is dropped there (#5198)
  const cr = Math.hypot(camera.position.x, camera.position.z), out = cr > 0.01 ? (shove.x * camera.position.x + shove.z * camera.position.z) / cr : 0;
  const cut = out > 0 && cr > ARENA.radius - 2 ? out / cr : 0;
  camera.position.x += shove.x - camera.position.x * cut; camera.position.z += shove.z - camera.position.z * cut;
  const sk = shake * looks.shake * (1 - 0.5 * closeness); // half as much from half as far // Settings > Display > Screen shake (none with Reduce motion)
  if (sk > 0.002) camera.position.add(new THREE.Vector3((Math.random() - 0.5) * sk, (Math.random() - 0.5) * sk, (Math.random() - 0.5) * sk));
  // at chest height, a little past the middle toward them: you stay at the frame's edge, they hold its centre
  const aim = camMode === "side" ? 0.5 : 0.58, chest = 0.3 + tall * 0.35;
  const lookY = boss ? them.pos.y + them.b.height * GIANT_SHOT.up : me.pos.y + (them.pos.y - me.pos.y) * aim + chest;
  const look = new THREE.Vector3(me.pos.x + dx * aim, lookY, me.pos.z + dz * aim);
  if (gone) look.set(low.pos.x, shownY(low) + low.b.height * 0.5, low.pos.z);
  camera.lookAt(close ? look.lerp(lookTo.copy(close.look), closeness) : look);
  if (close) camera.rotateZ(close.roll * closeness);
  duelLook?.update(camera, me.pos, them.pos, tall, alpha);
  grade.uniforms.soft!.value = duelLook?.soft ?? 0;
  grade.uniforms.focus!.value = camera.position.distanceTo(lookTo.set(them.pos.x, them.pos.y, them.pos.z)) + 5;
}
const lookTo = new THREE.Vector3();
/** Kept off the scenery round the ring: past this far out, the camera is slid back in and lifted a little to look over your shoulder. */
const CAM_OUT = ARENA.radius + 2.6;
function inRing(p: { x: number; y: number; z: number }) {
  const r = Math.hypot(p.x, p.z), over = r - CAM_OUT;
  return over > 0 ? { x: (p.x * CAM_OUT) / r, y: p.y + over * 0.35, z: (p.z * CAM_OUT) / r } : p;
}
/** What just happened, as the close camera feels it: a blow you land or take, one you guard, a dodge that slips a swing. */
function camKicks(cur: Match) {
  const me = cur.f[mine]!, foe = cur.f[foeOf(cur, mine)]!, side = me.vel.x * Math.sin(foe.yaw) - me.vel.z * Math.cos(foe.yaw) > 0 ? 1 : -1;
  for (const e of cur.events) if (e.kind === "hit" && (e.by === mine || e.on === mine)) {
    if (e.guarded) { if (e.on === mine) duelCam.kick("guard", 0.7 + Math.min(0.3, e.damage / 30)); }
    else duelCam.kick(e.by === mine ? "land" : "hurt", Math.min(1, 0.25 + e.damage / 22), e.at.x * 7.3 + e.at.z * 3.1 > 0 ? 1 : -1);
  }
  if (me.state === "dash" && me.t === 1 && foe.state === "attack") duelCam.kick("dodge", 1, side);
}
/** The boss shot against a giant: how much further back than the lock camera, its eye height in your own heights, and
 *  how far up the giant it looks (in its heights). */
const GIANT_SHOT = { back: 1.3, eye: 1.2, up: 0.55 } as const;
/** The side camera's line round the two (`sideTurn`), and the match it was turned in. */
let sideLine = 0, sideOf: Match | null = null;
/** The lowest the fight camera stands: over the ring's top (y 0), and higher by about the drop of a body below it. */
const CAM_FLOOR = 1.2;
/** A body this far below the ring's top isn't coming back; and the match whose fall is being shown. */
const FALL_CUT = -1.2;
let fallShot: Match | null = null;

/** A fight is over: a keeper's or a mythic's end, a bind or the whole line-up down holds still on a freeze frame
 * first, then the result. */
function ended(m: Match, bound = false) {
  const t = trip, won = m.winner === 0, loser = m.f[won ? 1 : 0];
  if (!bots[0] || versusOn) tune.sting(bound ? "bind" : m.winner === m.f[versusOn ? mine : 0]!.team ? "win" : "loss"); // a watched bout has no side to cheer
  const wiped = !!t && !won && journey !== null && nextUp(journey, new Set([...t.out, t.slot])) < 0;
  const big = !!t && (bound || wiped || (won && (t.kind === "keeper" || t.kind === "mythic")));
  if (!big) {
    const ko = m.events.find((e) => e.kind === "ko");
    if (t && ko?.kind === "ko" && ko.how === "ring-out" && director.edge(won)) { pending = { m, bound }; return; }
    finish(m, bound); return;
  }
  // The first of its kind the totem binds is the moment you find out what it was (src/casefile.ts).
  const first = bound && journey && !owns(journey, t.foe.id) && t.kind !== "deadly" ? journey : null;
  // A mythic goes into the Book its own way, and does its own thing with you (src/films/); a first bind's name comes after it.
  const own = t.kind === "mythic" && (bound ? rollFilm(t.foe.id, "bind") : wiped && rollFilm(t.foe.id, "loss"));
  if (first || !own) director.play(first ? memories.mark(identified(t.foe.id, creature(t.foe.id).name, boundCount(first) + 1, { ...loser.pos }, loser.b.height, askedFor(first, t.foe.id), eyeOn(loser)), { id: `identified:${t.foe.id}`, scene: "identified", title: creature(t.foe.id).name, sub: "Bound for the first time", args: { creature: t.foe.id, name: creature(t.foe.id).name, n: boundCount(first) + 1, k: t.k } }) : freeze(bound ? "bound" : won ? "won" : "lost", { ...loser.pos, y: shownY(loser) }, t.k, loser.b.height, { ...eyeOn(loser), you: { ...m.f[won ? 0 : 1]!.pos } }));
  pending = { m, bound };
}
function finish(m: Match, bound = false) {
  const ko = m.events.find((e) => e.kind === "ko");
  const w = m.f.find((f) => f.team === m.winner && !f.down) ?? m.f[m.winner!]!, how = ko?.kind === "ko" ? { hp: "was knocked out", "ring-out": "was pushed out of the ring", time: "had less health when time ran out" }[ko.how] : "";
  const lost = bound ? "" : `${esc(m.f[ko?.kind === "ko" ? ko.who : m.winner ? 0 : 1]!.c.name)} ${how}.`;
  if (trip && journey) { tripOver(m, bound, lost, ko?.kind === "ko" && ko.how === "ring-out"); return; }
  const you = versusOn ? mine : 0;
  const won = m.winner === m.f[you]!.team;
  remember({ kind: versusOn ? "duel" : bots[0] ? "watched" : "practice", you: m.f[you]!.c.name, foe: m.f[foeOf(m, you)]!.c.name, won, how: ko?.kind === "ko" ? ko.how : "none" });
  if (versusOn && wildBot && coopAt) { coopOver(m, won, w.c.name); return; }
  if (versusOn && wildBot) { duelOver(won ? "You win together" : `${w.c.name} wins`, `${esc(w.c.name)} ${won ? "stands" : "wins"}. ${lost}`); return; }
  if (versusOn) { duelOver(won ? "You win" : `${versus.friend() ?? "Your friend"} wins`, `${esc(w.c.name)} wins. ${lost}`); return; }
  delete $("#result").dataset.verso;
  $("#result").innerHTML = `<div class="note paper"><h2>${esc(w.c.name)} wins</h2>${reaction({ kind: "versus" })}<p>${lost}</p>
    <div class="row"><button class="go" id="again">${icon("rotate-ccw")} Rematch</button><button id="pick">${icon("users")} Pick again</button></div></div>`;
  pages.show($("#result"));
  const them = m.f.filter((f) => f.team === 1).map((f) => f.c.id), mates = m.f.filter((f, k) => k > 0 && f.team === 0).map((f) => f.c.id);
  $("#again").onclick = () => start(m.f[0].c.id, them[0]!, skinSel.value, !!bots[0], mates, them.slice(1));
  $("#pick").onclick = () => { $("#hud").hidden = true; drawPicker(); pages.show($("#select")); };
}

// --- fighting a friend (src/versus.ts): Qollab friends, challenges, and a duel's room --------------------------------
const versus = mountVersus($("#friends"), {
  show: (el) => hideScreens(el),
  title: () => showTitle(),
  lineUp: () => journey?.party ?? null,
  fight: (go, you, names, kind) => {
    trip = null; shroudFoe = false; bindNote = ""; inkSaid = ""; inkTell = false; crowdView = false;
    mine = you; acc = 0; hitStop = 0;
    if (kind === "coop") {
      const teams = coopTeams(go), wild = teams[0].length;
      if (!go.foe) coopAt = null; // the room didn't believe the den: a seeded wild one, nobody's journey to write
      fight(teams[0][0]!, teams[1][0]!, coopAt ? fightSkin(coopAt.region, coopAt.kind) : "stadium", false, true, teams);
      wildBot = bot(wild, go.seed);
      Object.assign(coop, { ink: INK, press: false, seed: go.seed, names, bound: null });
      faceUp(`${names.join(", ")} vs ${teams[1][0]!.name}`);
      return;
    }
    const [a, b] = go.picks as [typeof go.picks[0], typeof go.picks[0]];
    fight(atLevel(creature(a.c), a.lv), atLevel(creature(b.c), b.lv), "stadium", false, true);
    faceUp(`${names[0]} vs ${names[1]}`);
  },
  broken: (why) => {
    if (!versusOn || !m || m.over) return;
    m.over = true;
    if (!coopAt) { duelOver("No contest", esc(why)); return; }
    // A den's fight called off: nothing to write, and the walk goes on.
    coopAt = null; delete $("#result").dataset.verso;
    $("#result").innerHTML = `<div class="note paper"><h2>No contest</h2><p>${esc(why)}</p><div class="row"><button class="go" id="back">${icon("map")} Back to the world</button></div></div>`;
    pages.show($("#result"));
    $("#back").onclick = () => { versus.drop(); trip = null; enterWorld(); };
  },
});
/** A den's co-op fight is over (#4413): this page writes what it gave back into its own journey, and the walk goes on. */
function coopOver(m: Match, won: boolean, winner: string) {
  const at = coopAt!, j = journey, i = versus.picked(), me = j && i !== null ? j.party[i] : undefined, by = coop.bound;
  coopAt = null; coop.bound = null;
  const bound = by === null ? undefined : { mine: by === mine, who: coop.names[by] || "Your friend" };
  if (at.host) online?.fought(at.foe.id, at.foe.level, won, !!bound, m.tick / HZ); // the room checks it against the den we walked into
  if (bound?.mine) void achieve("first-bind");
  const lines = j && me ? recordCoop(j, me, at, won, m.f[mine]!.hp / m.f[mine]!.b.hp, bound) : [];
  saveJourney();
  delete $("#result").dataset.verso;
  const head = bound ? `${esc(creature(at.foe.id).name)} is bound` : won ? "You win together" : `${esc(winner)} wins`;
  $("#result").innerHTML = `<div class="note paper o-${bound?.mine ? "bound" : won ? "won" : "down"}"><h2>${head}</h2>${lines.map((l) => `<p>${esc(l)}</p>`).join("")}
    <div class="row"><button class="go" id="back">${icon("map")} Back to the world</button></div>${bound?.mine ? `<i class="seal">${seal()}</i>` : ""}</div>`;
  pages.show($("#result"));
  $("#back").onclick = () => { versus.drop(); trip = null; enterWorld(); world.afterFight(won, at.kind === "keeper" ? { n: at.region.n, k: at.k } : undefined); };
}
/** A duel is over (or off): who won, and a rematch, another pick, or home. */
function duelOver(head: string, line: string) {
  delete $("#result").dataset.verso;
  $("#result").innerHTML = `<div class="note paper"><h2>${esc(head)}</h2><p>${line}</p>
    <div class="row"><button class="go" id="again">${icon("rotate-ccw")} Rematch</button><button id="pick">${icon("users")} Pick again</button><button id="home">${icon("x")} Leave</button></div></div>`;
  pages.show($("#result"));
  $("#again").onclick = () => versus.rematch();
  $("#pick").onclick = () => { $("#hud").hidden = true; versus.room(); };
  $("#home").onclick = () => { $("#hud").hidden = true; versus.leave(); };
}

/** The page facing a bind's note (compendium.ts `captureSheet`): the new creature against your line-up, the lead
 * first; a chip picks who it is set against. */
function captured(foe: Creature, level: number, went: "party" | "journal") {
  cue("bound");
  const j = journey!, mine = went === "party" ? j.party.slice(0, -1) : j.party;
  const vs = mine.map((m) => ({ name: creature(m.id).name, level: m.level, stats: asCreature(m).stats }));
  const sheet = Object.assign(document.createElement("div"), { className: "note paper capture-sheet" });
  const draw = (at: number) => {
    sheet.innerHTML = captureSheet(foe, level, { went, used: j.party.length, slots: slots(j), max: PARTY_MAX, travel: travelOf(foe), vs, at, tier: tierOf(foe.id) });
    sheet.querySelectorAll<HTMLElement>("[data-vs]").forEach((b) => { b.onclick = () => draw(Number(b.dataset.vs)); });
  };
  draw(0);
  $("#result").append(sheet);
}

/** A world fight ended: XP, a bound creature into the line-up or the journal, a section cleared and its page written,
 * a region's roads opened; or, lost, the next of the line-up steps in, until none is left. */
function tripOver(m: Match, bound: boolean, how: string, ringOut = false) {
  const t = trip!, j = journey!, won = m.winner === 0, me = j.party[t.slot]!, foe = creature(t.foe.id);
  if (!won && nextUp(j, new Set([...t.out, t.slot])) < 0) logged(j, { at: Date.now(), kind: "lost", n: t.region.n, id: foe.id }); // for the Book's journal
  online?.fought(foe.id, t.foe.level, won, bound, m.tick / HZ); // the room checks it against the den we walked into
  void achieve("first-fight");
  if (won) void achieve("first-win");
  if (bound) void achieve("first-bind");
  const lines: string[] = [], repeat = owns(j, foe.id);
  let onward: Region | undefined; // a region won: the next one, a button away (its first stone is miles off, #8259)
  // beaten but not bound (and not a sighting closed for good), nothing goes into the Compendium: the page says it got away
  const loose = won && !bound && !t.foe.hunt && (t.kind === "wild" || t.kind === "mythic");
  let title = "", outcome: Outcome = t.kind === "rival" ? { kind: "rival", more: !!t.rival?.team[t.rival.i + 1] } : { kind: "won", foe: t.kind === "wild" && elusive(j, t.foe.id) ? "elusive" : t.kind }, go = `${icon("map")} Back to the world`, again: (() => void) | null = null, back: Back | null = null;
  /** What you notice behind you once a section is cleared: a faction's next step now waits at that stone (src/factions/engine.ts). */
  let behindYou: string[] = [];
  /** Where a bind put the new creature: the line-up or the Compendium. */
  let went: "party" | "journal" | "full" | null = null;
  if (won) {
    tally(j, false);
    // the beast that fought gets all the XP, the rest of the line-up half (before a bind adds the new one)
    const grew = shareXp(j.party, me, t.foe.level), ups = grew[t.slot]!, had = slots(j);
    const watched = j.party.filter((o, i) => o !== me && grew[i]).map((o) => `${esc(creature(o.id).name)} to ${o.level}`);
    wound(me, m.f[0].hp / m.f[0].b.hp);
    // the section clears first, so a mythic's new line-up slot is there for the mythic itself when it's bound
    if (t.kind === "keeper" || t.kind === "mythic") { clearSection(j, t.region.n, t.k); behindYou = sectionCleared(j, t.region.n, t.k, Date.now());
      // the case is told on the road by its city, at the first stone: by the lair the city is miles behind you (#8259)
      const city = CITIES.get(t.region.n);
      if (t.k === 0 && city && !solved(j, t.region.n)) behindYou.push(`Nobody agrees what lives at the end of this trail. Ask in ${city.name}, the town by this stone, or tap it on the map later.`);
    }
    title = bound ? `${esc(foe.name)} is bound` : loose ? `${esc(foe.name)} got away` : `${esc(creature(me.id).name)} wins`;
    if (bound) { const sec = sections(t.region)[t.k]; went = bind(j, foe.id, t.foe.level, sec ? `${sec.name}, ${t.region.name}` : t.region.name); lines.push(boundLine(esc(foe.name), t.foe.level, went)); if (t.foe.tracked) lines.push(esc(QUESTS.easier)); dropTrack(j, foe.id); }
    else lines.push(how);
    if (bound && roomLeft(j) === 0) lines.push(`That makes ${OWN_MAX}, and ${OWN_MAX} is all I hold. Release one at a lit fire, or I can't take the next.`);
    if (ups) lines.push(`${esc(creature(me.id).name)} grows to level ${me.level}.`);
    if (grew.length > 1) lines.push(`The rest of the line-up watched and gets half the XP${watched.length ? `: ${watched.join(", ")}` : ""}.`);
    if (t.kind === "keeper" || t.kind === "mythic") {
      const sec = sections(t.region)[t.k]!;
      lines.push(`<span class="page">${icon("book-open")}<b>${esc(sec.name)}</b> ${esc(sec.lore)}</span>`);
      if (t.kind === "mythic") { world.beat(t.region.n); const on = roadOrder(), ahead = REGIONS.find((g) => g.n === on[on.indexOf(t.region.n) + 1]); const w = world.state(), to = on.find((n) => w.open.includes(n) && !w.beaten.includes(n)); // not one whose gate your line-up cannot cross
        onward = REGIONS.find((g) => g.n === to);
        lines.push(`${ahead ? "" : `The roads out of ${esc(t.region.name)} are open.`}${bound ? "" : ` ${esc(foe.name)} ran into the dark. It waits for you at the arena: go back and bind it.`}${slots(j) > had ? ` Your line-up has room for ${slots(j)} now.` : ""}`); }
      else lines.push(`The bog-light lifts. Section ${t.k + 2} of ${SECTIONS} is open.`);
    }
    // the factions hear of it (src/factions/model.ts HOOKS): a mythic bound or let go, a contract closed, the Book's count
    if (t.kind === "mythic") deed(j, bound ? "mythic-bound" : "mythic-loose");
    if (bound && !repeat && boundCount(j) === 8) deed(j, "binds-8");
    if (bound && !repeat && boundCount(j) === 16) deed(j, "binds-16");
    if (t.foe.hunt && closeHunt(j, t.foe.hunt)) { deed(j, "hunt-closed"); lines.push(`The sighting is closed: ${esc(t.foe.title ?? foe.name)} won't trouble ${esc(HUNTS.has(t.foe.hunt) ? sections(t.region)[HUNTS.get(t.foe.hunt)!.k]!.name : t.region.name)} again.`); }
    else if (t.kind === "wild" && elusive(j, t.foe.id)) lines.push("It runs off into the trees. The ink can't hold it until you have beaten it in its own lair.");
    else if (t.kind === "wild" && !bound) lines.push(`It runs off into the trees. You cannot bind a beast that is ${ringOut ? "out of the ring" : "knocked out"}. Next time, get its health under ${Math.round(bindBelow(false) * 100)}%. Then press ${esc(bindKey())} before it ${ringOut ? "goes over the edge" : "falls"}.`);
    if (bound) outcome = { kind: "bound", item: boundCount(j), repeat };
    if (bound) back = { kind: "bound", repeat };
    else if (t.kind === "keeper" || t.kind === "mythic") back = { kind: "cleared", section: sections(t.region)[t.k]!.name, k: t.k, of: SECTIONS, mythic: t.kind === "mythic" ? foe.name : mythicOf(t.region).name, beat: t.kind === "mythic" };
    // a faction's team: the next of them steps in, or, with none left, the fight is theirs to answer for
    if (t.rival) {
      const r = t.rival, next = r.team[r.i + 1];
      title = `${esc(m.f[1].c.name)} is beaten`;
      if (next) {
        lines.push(`They send in ${esc(rivalFoe(next).title ?? creature(next.id).name)} (Lv ${next.level}). ${r.team.length - r.i - 1} to go.`);
        go = `${icon("arrow-left-right")} Fight on`;
        again = () => { r.i++; t.foe = rivalFoe(next); t.foeHp = null; fightTrip(); };
      } else lines.push(rivalSays(r, true));
    }
    if (bound && !repeat) say("bind", { n: t.region.n, item: boundCount(j) });
    const at = { n: t.region.n, regionId: t.region.id, region: t.region.name };
    if (t.kind === "mythic") say("mythic", { ...at, mythic: foe.name, item: boundCount(j) });
    // every trail's mythic beaten: the Book reads as its Contacts, and says so (#3279)
    if (t.kind === "mythic" && t.region.block === "North America" && contacted(j)) { say("contacts", at); void achieve("contacts"); }
    if (t.kind === "keeper" && t.k === SECTIONS - 2) say("last-stone", { ...at, mythic: mythicOf(t.region).name });
  } else {
    t.out.add(t.slot);
    wound(me, 0);
    const next = nextUp(j, t.out);
    const left = next >= 0 && t.kind !== "deadly";
    outcome = { kind: "down", next: left, deadly: t.kind === "deadly", near: nearBy(t) };
    title = left || t.kind === "deadly" ? `${esc(creature(me.id).name)} is knocked out` : "Your whole team is knocked out";
    lines.push(how);
    const lost = tally(j, true), at = { n: t.region.n, regionId: t.region.id, down: creature(me.id).name };
    lossBeats(lost, left).some((b) => say(b, at));
    if (left) {
      cue("fell");
      const up = creature(j.party[next]!.id);
      lines.push(`${esc(m.f[1].c.name)} still has ${Math.round(m.f[1].hp)} health. Send in your next creature to keep fighting, or run back to the world.`);
      go = `${icon("arrow-left-right")} Send in ${esc(up.name)}`;
      again = () => { t.slot = next; t.foeHp = m.f[1].hp; fightTrip(); };
    } else {
      heal(j); // waking mends the line-up, or nobody could fight again
      if (t.rival) lines.push(rivalSays(t.rival, false));
      lines.push(t.kind === "deadly"
        ? "You lost this fight. Your team is healed, and you are back outside the arena you came from."
        : `None of your creatures can fight now. Your team is healed, and you are ${nearBy(t) ? `a few steps short of the ${t.kind === "keeper" ? "keeper" : "lair"}. Try again when you like.` : "back at the last stone you lit."}`);
    }
  }
  saveJourney();
  // the note carries the outcome in art: a bind is sealed in wax, a loss tears its corner away (src/ornaments.ts)
  const torn = outcome.kind === "down" ? tear(j.journal.length + t.region.n * 7 + t.k) : null, mark = outcome.kind === "bound" ? `<i class="seal">${seal()}</i>` : torn ? `<i class="tear">${torn.svg}</i>` : "";
  const plate = outcome.kind === "bound" ? notePlate(foe, false) : outcome.kind === "down" ? notePlate(creature(me.id), true) : "";
  // no folio on a page that kept nothing, and the facing leaf says why
  if (loose) $("#result").dataset.verso = "This page stays empty.\nI only keep what you bind.\n\n\u2014\u00a0the Book";
  else delete $("#result").dataset.verso;
  $("#result").innerHTML = `<div class="note paper o-${outcome.kind}"${torn ? ` style="--tear: ${torn.clip}"` : ""}>${mark}<p class="leaf-head" aria-hidden="true">${loose ? "Field notes" : bookTitle()}<span></span></p>${plate}<h2>${title}</h2>${reaction(outcome)}${lines.map((l) => `<p>${l}</p>`).join("")}<div class="row">${onward ? `<button class="go" id="onward">${icon("footprints")} Set out for ${esc(onward.name)}</button>` : ""}<button${onward ? "" : ' class="go"'} id="back">${onward ? "Stay here" : go}</button>${again ? `<button id="flee">${icon("map")} Run back</button>` : ""}</div></div>`;
  $("#result").classList.toggle("capture", !!went && went !== "full");
  if (went && went !== "full") captured(foe, t.foe.level, went);
  pages.show($("#result"));
  const by = nearBy(t) ? { n: t.region.n, k: t.k } : undefined;
  const home = (fled = false) => { trip = null; enterWorld(); world.afterFight(won || fled, by); if (won && t.rival?.pen) backDown(t.rival.pen); if (back) { tell("book", worldLineOf(back, journey).ask); buzz("soft"); } for (const line of behindYou) world.note(`${icon("footprints")}${esc(line)}`); };
  $("#back").onclick = again ?? (() => home());
  const road = onward, leave = document.querySelector<HTMLElement>("#onward");
  if (road && leave) leave.onclick = () => { home(); world.travel(road.n); };
  const flee = document.querySelector<HTMLElement>("#flee");
  if (flee) flee.onclick = () => home(true); // you ran: you are still where you met it
}

// --- the key hints under the picker and on the world map, and the movement card, written from the bindings as they are now ---
// Only the few keys you need to get going show on screen; every key sits in Settings under Moving, Fighting and Open world.
const cap = (id: string) => `<b>${keymap.get(id).map((c) => esc(keyName(c))).join("</b> / <b>") || "?"}</b>`;
const walk = () => { const f = (id: string) => keyName(keymap.get(id)[0] ?? ""); return `<b>${esc(["forward", "left", "back", "right"].map(f).join(""))}</b>`; };
/** The first-time tutorial (@rustybuns/util/tutorial): a first fight's five things to do, each ticked once the player
 *  has done it (`did`, set from their own input in playerInput). It starts with the first fight you pick or walk into. */
let coached = 0; // seconds of fight the step on screen has had: a step you never do gives way, so the card can't follow you about
const COACH_SECS = 10;
const did = { move: false, jump: false, attack: false, guard: false, special: false };
const caps = (...ids: string[]) => ids.map((id) => keyName(keymap.get(id)[0] ?? "")).filter(Boolean);
const late = () => { if (coached < COACH_SECS) return false; coached = 0; return true; };
const coach = tutorial({
  prefix: "mm",
  account: { achieve, achievements },
  steps: [
    { title: "Move", keys: caps("forward", "left", "back", "right"), say: "Or the stick. Moves go from the camera: forward is away from you.", done: () => did.move || late() },
    { title: "Jump", keys: caps("jump"), say: "Tap for a hop, hold to go higher.", done: () => did.jump || late() },
    { title: "Attack", keys: caps("light"), say: "Or click. A right click is a strong swing that costs stamina.", done: () => did.attack || late() },
    { title: "Guard", keys: caps("guard"), say: "Hold it as they swing: a guarded hit does a fraction.", done: () => did.guard || late() },
    { title: "A special", keys: caps("special"), say: "Every beast has its own. It costs energy: land hits, or stand still, to fill it back up.", done: () => did.special || late() },
  ],
});
/** A fight you walked into from your own journey: the tutorial, if this is the first. */
const learn = () => { if (m && keepJourney) coach.start(); };
/** The movement card over the fight and the world: shown unless it is switched off in Settings (saved per browser). */
const MOVE_CARD = `${KEY}.moveCard`;
let moveCardOn = (() => { try { return localStorage.getItem(MOVE_CARD) !== "off"; } catch { return true; } })();
const moveCard = Object.assign(document.createElement("aside"), { id: "moveKeys", className: "move-keys", hidden: true, ariaLabel: "Movement keys" });
document.body.append(moveCard);
const cineEl = $("#cine");
// The Book speaks up on the trail (src/chatter.ts says when, `murmur` writes it in the Journal): Settings > Controls
// > Book chatter (saved per browser). Seeded per session; a step is STRIDE metres walked.
const CHATTER_KEY = `${KEY}.chatter`, STRIDE = 0.8;
let chatterPace: Chatter = (() => { try { const v = localStorage.getItem(CHATTER_KEY); return CHATTER.find((c) => c === v) ?? "normal"; } catch { return "normal"; } })();
let strode: { x: number; z: number } | null = null;
/** One frame of the Book's chatter: what holds it quiet, the steps walked, and a line when it speaks. */
let landedAt = -1e9;
/** The name of the place stands alone this long (ms) before the Book says anything about it. */
const HUSH = 4600;
function chatterFrame(dt: number) {
  const fighting = !!m && !m.over && !world.shown;
  const hold: Hold | null = fighting ? "fight" : versusOn || params.has("duel") || !world.shown ? "menu"
    : !cineEl.hidden || director.holding || world.hunted || performance.now() < Math.max(recapUntil, landedAt + HUSH) ? "beat" : paused || journalOpen || !!talking || !!sheet || !!camp ? "menu" : world.foe() < 40 ? "foe" : null;
  let walked = 0;
  if (world.shown) { const p = world.pose(); if (strode) walked = Math.min(5, Math.hypot(p.x - strode.x, p.z - strode.z)) / STRIDE; strode = { x: p.x, z: p.z }; } else strode = null;
  // whose land you are on comes before anything else it might say, foe near or not (src/world/ground-of.ts, #8262)
  const told = chatterPace !== "off" && (!hold || hold === "foe") && !guideUp ? world.told() : null;
  // It senses what lives here: written in its pages, and it calls you to them harder with every ring you cross.
  if (told) { tell("book", told, false); buzz((["soft", "word", "word", "dread"] as const)[world.state()?.land.den?.ring ?? 0] ?? "soft"); chat.mark("arrival"); return; }
  const said = chat.tick({ dt, walked, hold }, chatterPace, () => (journey ? objective(journey).line : null));
  if (said) murmur(said.line, true);
}

// --- the Book's guides (src/guides.ts, content/guides.json): one idea at a time, the first time it matters -------------
// A cue is raised when something first happens; `due` picks the step, which shows only when the
// first fight's coach is done and nothing else holds the screen. Shown once per save; the Book's Guides page replays any
// seen step. Settings > Controls > Book's guides turns them off (saved per browser, as the chatter is).
const GUIDES_KEY = `${KEY}.guides`, GUIDE_SECS = 11, GUIDE_WALK = 60;
let guidesOn = (() => { try { return localStorage.getItem(GUIDES_KEY) !== "off"; } catch { return true; } })();
/** What has happened this session. A cue whose step never got shown before a reload is raised again when it recurs. */
const cues = new Set<GuideCue>();
const cue = (c: GuideCue) => { cues.add(c); };
let guideUp: { d: Due; el: HTMLElement; left: number; where: GuideWhere } | null = null, replayGuide: Due | null = null;
/** The fight the coach taught in: it has that one to itself, and the Book's cards start with the next. */
let coachedIn: Trip | null = null;
let guideWalk = 0, guideAt: { x: number; z: number } | null = null, guideLook = 0, fightT = 0, fightHp = 0;
let keeperStones: ReturnType<typeof world.trails> | null = null;
/** The next keeper's stone in the region you stand in, or null when its trail is walked. */
function keeperStone() {
  const j = journey;
  if (!j) return null;
  const { region } = world.pose(), t = (keeperStones ??= world.trails()).find((x) => x.n === region);
  return t?.stones[cleared(j, region)] ?? null;
}
/** Rings a thing on screen for a moment (a concentric outline, never a scale): the corner map, the Book's button, a key cap. */
function ringIt(el: Element | null) { if (!el) return; el.classList.remove("guide-ring"); void (el as HTMLElement).offsetWidth; el.classList.add("guide-ring"); setTimeout(() => el.classList.remove("guide-ring"), 2600); }
function closeGuide() { guideUp?.el.remove(); guideUp = null; }
/** The move stick floats where a thumb lands, so until then it is not on screen: Show me sets it down low on the left,
 *  where a thumb goes (clear of the Book button on the trail, of the fight buttons in a fight), and rings it. */
function ringStick(where: GuideWhere) {
  if (!stickFinger) {
    stickEl.style.transform = `translate(${where === "world" ? 64 : 16}px, ${innerHeight - STICK_R * 2 - 40}px)`; stickEl.classList.add("on");
    setTimeout(() => { if (!stickFinger) stickEl.classList.remove("on"); }, 2600);
  }
  ringIt(stickEl);
}
const TOUCH_IDS = TOUCH_BUTTONS.map((b) => b.id);
function showGuide(d: Due, where: GuideWhere) {
  closeGuide();
  wearSkin();
  const el = Object.assign(document.createElement("aside"), { className: `eq eq-coach mm-guide${where === "fight" ? " in-fight" : ""}` });
  el.setAttribute("role", "status"); el.setAttribute("aria-live", "polite");
  el.dataset.guide = d.key;
  const kc = caps(...(d.step.keys ?? [])).map((k) => `<kbd>${esc(k)}</kbd>`).join("");
  // on a phone the key caps hide (the coach's skin), so Show me rings the touch controls instead, or does not show
  const touch = touchy ? touchTargets(d.step.keys, where, TOUCH_IDS) : null;
  const canShow = !!d.step.show && (d.step.show !== "keys" || (touch ? touch.length > 0 : !!kc));
  el.innerHTML = `<small>${esc(d.track.title)} · ${d.n} of ${d.of}</small><b>${esc(d.step.title)}</b><p>${kc ? `${kc} ` : ""}${esc(d.step.say)}</p>`
    + `<span class="mm-guide-acts">${canShow ? `<button type="button" data-g="show">${icon("binoculars")}Show me</button>` : ""}<button type="button" data-g="ok">Got it</button></span>`;
  el.addEventListener("click", (e) => {
    const g = (e.target as HTMLElement).closest<HTMLElement>("[data-g]")?.dataset.g;
    if (g === "ok") closeGuide();
    if (g !== "show") return;
    const show = d.step.show, stone = show === "keeper" ? keeperStone() : null;
    if (show === "keys" && touchy) for (const t of touchTargets(d.step.keys, where, TOUCH_IDS)) { if (t === "stick") ringStick(where); else ringIt(document.querySelector(`#buttons [data-id="${t}"]`)); }
    else if (show === "keys") el.querySelectorAll("kbd").forEach(ringIt);
    if (show === "map") ringIt(document.querySelector("#worldHud .map"));
    if (show === "book") ringIt(document.querySelector("#openJournal"));
    if (stone) world.face(stone.x, stone.z);
  });
  document.body.append(el);
  guideUp = { d, el, left: GUIDE_SECS, where };
  if (journey) { markGuide(journey, d.key); saveJourney(); }
  chat.mark("guide");
}
/** One frame of the guides: raise what just happened, then show the step that is due, if the screen is free for it. */
function guideFrame(dt: number) {
  const j = journey, fighting = !!m && !m.over && !world.shown;
  const busy = paused || journalOpen || !!talking || !!sheet || !!camp || director.holding || !cineEl.hidden || versusOn || params.has("duel");
  const where: GuideWhere | null = busy ? null : fighting ? "fight" : world.shown && world.foe() >= 40 ? "world" : null;
  // a card on screen waits, hidden, under the Book, a menu or a scene, and its time runs only while you can read it
  if (guideUp) { chat.mark("guide"); guideUp.el.hidden = busy; if (!busy) guideUp.left -= dt; if (guideUp.left <= 0 || (where !== guideUp.where && !busy)) closeGuide(); return; }
  if (!j || !keepJourney) return;
  if (fighting && m) {
    const me = m.f[mine];
    if (fightT === 0) fightHp = me.hp;
    fightT += dt;
    cue("fight");
    if (fightT > 5) cue("fought");
    if (me.hp < fightHp - 1) cue("hurt");
    if ((bindView(m)?.ease ?? null) !== null) cue("worn");
  } else fightT = 0;
  if (world.shown && !fighting) {
    cue("world");
    const p = world.pose();
    if (guideAt) guideWalk += Math.min(5, Math.hypot(p.x - guideAt.x, p.z - guideAt.z)) / STRIDE;
    guideAt = { x: p.x, z: p.z };
    if (guideWalk > GUIDE_WALK) cue("strode");
    if ((guideLook -= dt) <= 0) {
      guideLook = 1;
      const st = keeperStone();
      if (st && Math.hypot(st.x - p.x, st.z - p.z) < 30) cue("keeper");
      if (world.ambient().water > 0.25) cue("water");
      if (j.journal.length) cue("resting");
      if (roomLeft(j) <= 1) cue("full");
    }
  } else guideAt = null;
  if (where === "fight" && coach.state().running) coachedIn = trip;
  if (!where || (where === "fight" && (coach.state().running || weighing() || (!!trip && trip === coachedIn)))) return;
  if (replayGuide && where === "world") { const d = replayGuide; replayGuide = null; showGuide(d, where); return; }
  const d = due(j, cues, where, guidesOn);
  if (d) showGuide(d, where);
}
let moveCardFor: "fight" | "hunt" | "world" | null = null;
function drawMoveCard(where: "fight" | "hunt" | "world") {
  moveCardFor = where;
  moveCard.classList.toggle("world", where === "world");
  moveCard.innerHTML = moveKeys(where).map((k) => `<span><kbd>${esc(k.keys)}</kbd>${esc(k.does)}</span>`).join("");
}
function drawHints() {
  const fight = document.querySelector("#fightKeys"), roam = document.querySelector("#worldKeys");
  if (fight) fight.innerHTML = `${walk()} move · ${cap("jump")} jump · ${cap("dash")} dash · ${cap("light")} attack · ${cap("heavy")} strong · ${cap("special")} special · ${cap("guard")} guard. More keys in Settings.`;
  if (roam) roam.innerHTML = `Follow the dashed trail. Beat the keeper on each lit stone to open the next part; the mythic waits at the end. ${cap("map")} map · ${cap("journal")} book. More keys in Settings.`;
  if (moveCardFor) drawMoveCard(moveCardFor);
}

// --- the cog: every key, in the fight and in the world, plus how far a finger drag turns the camera ----------
let paused = false, lookScale = 1; // the Controls dialog is open: the fight and the walk wait
/** The Controls tab's layouts: one click puts every key where a laptop, a mouse or the arrow keys want it. */
function presetRow(pane: HTMLElement) {
  const box = Object.assign(document.createElement("div"), { className: "presets" });
  const note = Object.assign(document.createElement("p"), { className: "gc-note preset-note" });
  const paint = () => {
    const norm = (b: Bindings) => JSON.stringify(ACTIONS.map((a) => b[a.id] ?? null)), now = norm(keymap.toJSON());
    const on = PRESETS.find((p) => norm(p.keys) === now);
    box.querySelectorAll<HTMLElement>("button").forEach((b) => b.setAttribute("aria-pressed", String(b.dataset.preset === on?.id)));
    note.textContent = on ? `${on.label}: ${on.hint}.` : "Your own layout.";
  };
  for (const p of PRESETS) {
    const b = Object.assign(document.createElement("button"), { type: "button", className: "gc-key", textContent: p.label, title: p.hint });
    b.dataset.preset = p.id;
    b.onclick = () => {
      if (p.id === "laptop") keymap.resetAll(); else keymap.apply(p.keys);
      try { localStorage.setItem(`${KEY}.keys`, JSON.stringify(keymap.toJSON())); } catch { /* this session only */ }
      controls.refresh(); drawHints();
    };
    box.append(b);
  }
  pane.prepend(Object.assign(document.createElement("h3"), { className: "gc-sub", textContent: "Layout" }), box, note);
  paint();
  return paint;
}
/** The Controls tab's extras: the layout presets (the gamepad block is the shared one). */
function layoutRows(pane: HTMLElement) {
  const presets = presetRow(pane);
  const box = Object.assign(document.createElement("input"), { type: "checkbox", checked: moveCardOn, name: "moveCard" });
  box.onchange = () => { moveCardOn = box.checked; try { localStorage.setItem(MOVE_CARD, moveCardOn ? "on" : "off"); } catch { /* this session only */ } };
  // the panel's own switch row (a label with its words in .gc-lab, then the box), so it sits like Toggle instead of hold
  const row = document.createElement("label");
  row.append(Object.assign(document.createElement("span"), { className: "gc-lab", textContent: "Movement keys on screen" }), box);
  pane.append(row);
  // how often the Book speaks up on the trail, unasked (src/chatter.ts)
  const talk = Object.assign(document.createElement("select"), { name: "bookChatter" });
  talk.append(...CHATTER.map((c) => Object.assign(document.createElement("option"), { value: c, textContent: c[0]!.toUpperCase() + c.slice(1), selected: c === chatterPace })));
  talk.onchange = () => { chatterPace = CHATTER.find((c) => c === talk.value) ?? "normal"; try { localStorage.setItem(CHATTER_KEY, chatterPace); } catch { /* this session only */ } };
  const talkRow = document.createElement("label");
  talkRow.append(Object.assign(document.createElement("span"), { className: "gc-lab", textContent: "Book chatter" }), talk);
  pane.append(talkRow);
  // the Book's guides (src/guides.ts): one idea at a time, the first time it matters
  const teach = Object.assign(document.createElement("input"), { type: "checkbox", checked: guidesOn, name: "bookGuides" });
  teach.onchange = () => { guidesOn = teach.checked; if (!guidesOn) closeGuide(); try { localStorage.setItem(GUIDES_KEY, guidesOn ? "on" : "off"); } catch { /* this session only */ } };
  const teachRow = document.createElement("label");
  teachRow.append(Object.assign(document.createElement("span"), { className: "gc-lab", textContent: "Book's guides" }), teach);
  pane.append(teachRow);
  return { sync: () => { presets(); box.checked = moveCardOn; talk.value = chatterPace; teach.checked = guidesOn; drawHints(); } };
}

/** Your ground's colour, under the Account tab: the 64 as swatches, the ones friends in your room wear taken. */
function huePicker(pane: HTMLElement) {
  const taken = new Set(online?.colours().flatMap((o) => (o.colour === undefined ? [] : [o.colour])) ?? []), worn = hueWorn();
  const box = Object.assign(document.createElement("div"), { className: "hues", role: "group", ariaLabel: "Your ground's colour" });
  box.innerHTML = Array.from({ length: COLOURS }, (_, i) => {
    const gone = taken.has(i) && i !== worn;
    return `<button type="button" data-hue="${i}" style="--hue:${hueCss(i)}" aria-pressed="${i === worn}"${gone ? " disabled" : ""} title="${gone ? `Colour ${i + 1}, a friend's` : `Colour ${i + 1}`}" aria-label="${gone ? `Colour ${i + 1}, a friend's` : `Colour ${i + 1}`}"></button>`;
  }).join("");
  box.onclick = (e) => {
    const b = e.target instanceof Element ? e.target.closest<HTMLButtonElement>("button[data-hue]") : null;
    if (!b || b.disabled) return;
    hueChosen = Number(b.dataset.hue);
    try { localStorage.setItem(HUE_KEY, String(hueChosen)); } catch { /* this session only */ }
    box.querySelectorAll("button").forEach((x) => x.setAttribute("aria-pressed", String(x === b)));
  };
  pane.append(Object.assign(document.createElement("p"), { textContent: "Your ground: the colour the waves round your feet hum in, which friends know you by. A colour a friend in your room wears is taken." }), box);
}

function pickView(id: string) {
  fightShot = id === "wide" ? "wide" : "close";
  try { keepFightView(fightShot, localStorage); } catch { /* this session only */ }
}

/** The Account tab: the shared eqosys chip (who is signed in, the way in or out) under a line of the Book's, and your ground's colour. */
function accountPane(pane: HTMLElement) {
  pane.classList.add("gc-acct");
  const draw = () => {
    const who = login(), can = canSignIn();
    const say = who ? "Signed in through eqosys: your name goes with you across the Q games."
      : can ? "Sign in through eqosys to carry your name across the Q games."
        : "Signing in opens once Mythic Masters is online. Until then you play under a local name, and your save stays in this browser.";
    pane.replaceChildren(Object.assign(document.createElement("p"), { textContent: say }));
    if (who || can) pane.append(accountChip(document.createElement("div"), { note: signInNote, onSignOut: () => { draw(); drawAccount(); }, onSignIn: () => { draw(); heardLogin(); } }));
    huePicker(pane);
  };
  draw();
  return { sync: draw };
}

// A phone draws without the bloom chain unless asked: its Bloom row starts off there (written before the panel reads it).
if (PHONE) try { const s = parseSettings(JSON.parse(localStorage.getItem(KEY) ?? "null")); if (s.more.bloom === undefined) localStorage.setItem(KEY, JSON.stringify({ ...s, more: { ...s.more, bloom: false } })); } catch { /* defaults */ }
const controls = mountControls({
  key: KEY, parent: $("#controls-host"), tabs: true, title: "Settings", bindings: keymap, show: ["audio", "view"],
  sounds: [["stings", "Music stings"], ["drown", "Muffled", "Drowned-out noises"], ["wild", "Wilds", "The wilds (wind, birds, rain)"], ["quill", "Quill", "The quill (the book writing itself)"]],
  hide: ["lookX", "lookY", "invertY", "zoom", "tilt"], labels: { touch: "Camera turn by touch" },
  // Settings > Display: the quality picker heads Rendering (with Bloom); Vision has brightness, shake and reduce motion
  enable: ["bloom", "shake", "reduceMotion"], lean: true, // a row the game doesn't honour isn't shown at all
  picks: [{ id: "fightCamera", label: "Fight camera", icon: "Camera", tiers: FIGHT_VIEWS, get: () => fightShot, set: pickView, note: () => (fightShot === "close" ? "Low, over your shoulder." : "Further back and higher: more of the ring.") }],
  quality: { tiers: CHOICES, get: () => qualityChoice, set: (id) => { const c = CHOICES.find(([k]) => k === id); if (c) pickTier(c[0]); }, note: () => qualityNote(drawn, qualityChoice, QUAL.antialias) },
  account: accountPane,
  extras: layoutRows, pad,
  onChange: (s) => {
    lookScale = s.touch; drawHints();
    looks = looksOf(s, osStill.matches); setBloom();
    document.body.classList.toggle("still", looks.still);
  },
  onToggle: (open) => {
    const over = (!!m && !m.over) || world.shown; // opened over a fight or the walk, Settings is the pause
    paused = open; keys.clear(); fingers.clear();
    const d = document.querySelector<HTMLElement>("body > .gc-dialog");
    if (open && d) settingsNote(d, over);
    if (d) cardTurn(d, open);
  },
});

/** The Book's margin note on the Settings card, under its heading, and a thumbprint somewhere new each opening. */
let settingsOpens = 1; // from 1, so the first opening is one that carries a print (page.ts thumb skips some)
function settingsNote(dialog: HTMLElement, over: boolean) {
  const card = dialog.querySelector<HTMLElement>(".gc-card");
  if (!card) return;
  let p = card.querySelector<HTMLElement>(":scope > .demand");
  if (!p) { p = Object.assign(document.createElement("p"), { className: "demand" }); card.querySelector(".gc-head")?.after(p); }
  p.innerHTML = hand(settingsLineOf({ paused: over, quillMuted: volumeOf(controls.get(), "sfx", "quill") === 0 }), false);
  thumb(card, settingsOpens++);
}

// The field chart, under the cog on every screen: a modal over where you are, and the fight waits while it is up.
const chart = mountFieldChart($("#controls-host"), (open) => { paused = open; keys.clear(); fingers.clear(); });

const drown = drowner(() => volumeOf(controls.get(), "sfx", "drown"));
const filmNoise = filmSound(() => volumeOf(controls.get(), "sfx", "wild"));
const wilds = ambience(() => (world.shown && !paused ? volumeOf(controls.get(), "sfx", "wild") : 0));
const pen = quill(() => volumeOf(controls.get(), "sfx", "quill"));
penSound((lines, step) => pen.write(lines, step));
// The Book's music (src/music.ts), at Settings' Music volume; its stings can be switched off on their own.
const tune = score(() => volumeOf(controls.get(), "music"), { stings: () => volumeOf(controls.get(), "music", "stings") > 0 });
let forcedCue: Cue | null = null; // mythicMasters.music(cue) holds one for a harness
/** The cue for what is on screen: a fight, the world by day or night, else the Book (title, its pages, a result). */
function cueNow(night: number): Cue {
  if (forcedCue) return forcedCue;
  if (m && !m.over && !world.shown) return "fight";
  if (world.shown && !journalOpen) return night > 0.5 ? "night" : "day";
  return "book";
}
/** Someone in the fight on now is under a quarter of their health: the fight music lifts. */
function nearTheEnd() {
  if (!m || m.over) return false;
  for (const f of m.f) if (!f.down && f.hp < f.b.hp * 0.25) return true;
  return false;
}

// --- the director's stage: its camera over yours, the saucer, the bars, the tape, the freeze frame ------------------
const shotAt = new THREE.Vector3(), shotTo = new THREE.Vector3(), shotQ = new THREE.Quaternion(), shotM = new THREE.Matrix4(), LENS = camera.fov;
function frameShot(shot: Stage["shot"]) {
  // A shot's lens, eased in by how much of the view it has; the page's own when there is none.
  const fov = shot?.fov ? LENS + (shot.fov - LENS) * shot.mix : LENS;
  if (Math.abs(camera.fov - fov) > 1e-3) { camera.fov = fov; camera.updateProjectionMatrix(); }
  if (!shot || shot.mix <= 0) return;
  shotAt.set(shot.from.x, shot.from.y, shot.from.z);
  shotM.lookAt(shotAt, shotTo.set(shot.at.x, shot.at.y, shot.at.z), camera.up);
  shotQ.setFromRotationMatrix(shotM);
  camera.position.lerp(shotAt, shot.mix);
  camera.quaternion.slerp(shotQ, shot.mix);
  if (shot.roll) camera.rotateZ(shot.roll * shot.mix);
  camera.updateMatrixWorld();
}
/** Tape 1's sets (src/saucer.ts): the saucer's room and the pines, drawn in the world's place while the scene plays. */
const tape = opening3d({ renderer, env: () => scene.environment, still: () => matchMedia("(prefers-reduced-motion: reduce)").matches, tier: () => drawn, warm: (s, c) => compileFor(s, c, s) });
/** Points the page's drawing at the world and its camera, or at a set and its own (tape 1's, or a mythic's film); the answer draws it. */
function onStage(set: { scene: THREE.Scene; camera: THREE.PerspectiveCamera } | null) {
  const { scene: s, camera: c } = set ?? { scene, camera }, pass = composer?.passes[0];
  if (pass instanceof RenderPass) { pass.scene = s; pass.camera = c; }
  return () => { if (composer) composer.render(); else renderer.render(s, c); };
}
/** The overlay: letterbox bars, a caption, a name slammed in, the camcorder's REC light and timecode, the freeze frame. */
let lastFilter = "";
function cinema(st: Stage) {
  const cine = $("#cine");
  const on = st.bars > 0.001 || st.tape > 0.001 || st.freeze > 0.001 || st.dip > 0.001 || st.flash > 0.001 || st.speed > 0.001 || !!st.caption || !!st.title || !!st.versus || !!st.pov;
  cine.hidden = !on;
  document.body.classList.toggle("cine-hold", director.holding);
  document.body.classList.toggle("filming", !!st.film);
  const filter = [st.tape > 0.01 ? `saturate(${(1 - 0.5 * st.tape).toFixed(2)}) contrast(${(1 + 0.2 * st.tape).toFixed(2)}) sepia(${(0.15 * st.tape).toFixed(2)})` : "",
    st.muffle > 0.01 || st.whip > 0.01 ? `blur(${(3 * st.muffle + 7 * st.whip).toFixed(2)}px)` : "", // you can't make it out either; or the camera whipped round
    st.freeze > 0.01 ? `sepia(${(0.75 * st.freeze).toFixed(2)}) contrast(${(1 + 0.12 * st.freeze).toFixed(2)})` : ""].filter(Boolean).join(" ");
  if (filter !== lastFilter) canvas.style.filter = lastFilter = filter;
  if (!on) return;
  cine.style.setProperty("--bars", st.bars.toFixed(3));
  cine.style.setProperty("--tape", st.tape.toFixed(3));
  cine.style.setProperty("--dip", st.dip.toFixed(3));
  cine.style.setProperty("--flash", st.flash.toFixed(3));
  cine.style.setProperty("--speed", st.speed.toFixed(3));
  cine.classList.toggle("frozen", st.freeze > 0.5);
  cine.classList.toggle("hold", director.holding);
  cine.classList.toggle("taped", st.tape > 0.5);
  const pov = cine.querySelector<HTMLElement>(".pov")!;
  pov.hidden = !st.pov;
  pov.style.setProperty("--lids", (st.pov?.lids ?? 1).toFixed(3));
  cine.querySelector<HTMLElement>(".label")!.textContent = st.label;
  cine.querySelector<HTMLElement>(".timecode")!.textContent = st.timecode;
  const cap = cine.querySelector<HTMLElement>(".caption")!, said = st.caption ? `${st.caption.who}|${st.caption.text}` : "";
  cap.hidden = !st.caption;
  // A drowned-out line: the noise blurred, and under it the reminder that you don't know what that is yet.
  const drowned = !!st.caption && st.muffle > 0.05 && st.caption.who === "???";
  cap.classList.toggle("muffled", drowned);
  if (st.caption && cap.dataset.said !== said) {
    cap.dataset.said = said;
    const [heard, ...why] = drowned ? st.caption.text.split(" · ") : [st.caption.text];
    cap.innerHTML = `${st.caption.who ? `<b>${esc(st.caption.who)}</b>` : ""}<span>${esc(heard!)}</span>${why.length ? `<small>${esc(why.join(" · "))}</small>` : ""}`;
  }
  sitCaption(cap, st.seat, st.pov ? tape.heads() : null);
  // The case file (src/casefile.ts): typed rows, stamps slammed on, the scan across the screen.
  const file = cine.querySelector<HTMLElement>(".file")!, scan = cine.querySelector<HTMLElement>(".scan")!, f = st.file;
  file.hidden = !f;
  scan.hidden = !f || f.scan < 0;
  if (f) {
    const typed = `${f.head}|${f.rows.join("|")}|${f.stamps.join("|")}`;
    if (file.dataset.typed !== typed) {
      file.dataset.typed = typed; file.dataset.level = String(f.level);
      file.innerHTML = `<header>${esc(f.head)}</header><ol>${f.rows.map((r) => `<li>${esc(r)}</li>`).join("")}</ol>`
        + f.stamps.map((x, i) => `<b class="stamp" style="--i:${i}">${esc(x)}</b>`).join("");
    }
    file.style.setProperty("--glitch", f.glitch.toFixed(2));
    file.classList.toggle("glitchy", f.glitch > 0);
    if (f.scan >= 0) scan.style.setProperty("--scan", f.scan.toFixed(3));
  }
  const card = cine.querySelector<HTMLElement>(".title-card")!, named = st.title ? `${st.title.text}|${st.title.sub}` : "";
  card.hidden = !st.title;
  card.classList.toggle("redacted", !!st.title?.text.includes("█"));
  if (st.title && card.dataset.named !== named) { card.dataset.named = named; card.innerHTML = `<b>${esc(st.title.text)}</b><small>${esc(st.title.sub)}</small>`; }
  // The faceoff: two cards slide in from the edges to meet at the middle, VS between them.
  const vs = cine.querySelector<HTMLElement>(".versus")!, v = st.versus;
  vs.hidden = !v;
  if (v) {
    const both = `${v.a.name}|${v.a.sub}|${v.a.art}|${v.b.name}|${v.b.sub}|${v.b.art}`;
    if (vs.dataset.both !== both) {
      vs.dataset.both = both;
      const card = (f: VsCard, k: string) => `<div class="card ${k}" style="--tier:var(--t-${esc(f.tier)})"><span class="pic"${f.art ? ` style="background-image:url('${esc(f.art)}')"` : ""}>${f.art ? "" : "?"}</span><b>${esc(f.name)}</b>${f.sub ? `<small>${esc(f.sub)}</small>` : ""}</div>`;
      vs.innerHTML = `${card(v.a, "a")}<b class="vs">VS</b>${card(v.b, "b")}`;
    }
    vs.style.setProperty("--vin", v.in.toFixed(3));
    vs.style.setProperty("--vs", v.vs.toFixed(3));
  }
  cine.querySelector<HTMLElement>(".skip")!.hidden = !director.skippable;
}
addEventListener("pointerdown", () => { if (director.skippable) poke = true; });

/** Plays a director's scene by name where you stand (or over the fight), cutting whatever was on: for a look at one.
 *  A second `t` jumps there and holds it. No name: the scenes' names. */
function playScene(name: string | undefined, k = 0, t: number | null = null): boolean | string[] {
  if (!name) return Object.keys(SCENES);
  const id = STARS.find((m) => name.startsWith(`${m}-`));
  // a film asked for by name waits for its set; the fights never do
  if (id && Object.hasOwn(SCENES, name) && !films.ready(id)) { void films.want(id).then((up) => { if (up) playNamed(director, SCENES, name, whereNow(k), t); }); return true; }
  return playNamed(director, SCENES, name, whereNow(k), t);
}
/** Where a scene played by name happens: where you stand in the world, or over the fight. */
function whereNow(k = 0): Where {
  const inWorld = world.shown, at = inWorld ? world.here() : m ? { ...m.f[1].pos } : { x: 0, y: 0, z: 0 };
  const view = inWorld ? world.vista() : { x: at.x, y: at.y + 2, z: at.z - 60 };
  return { at, view, n: inWorld ? world.state().region : 1, k, name: inWorld ? world.state().name : "The Arena" };
}
/** Watches a memory again (memories above): its scene from SCENES, where you stand now, with what it was (a tape's
 *  lines, a landmark's place). Only one you've seen to its end is there to play. A second `t` holds that frame. */
function recall(id: string, t: number | null = null): boolean {
  const mem = memories.get(id);
  if (!mem) return false;
  const a = mem.args ?? {}, w = whereNow(typeof a.k === "number" ? a.k : 0);
  const n = (key: string) => typeof a[key] === "number" ? a[key] : undefined, txt = (key: string) => typeof a[key] === "string" ? a[key] : undefined;
  const vx = n("vx"), vy = n("vy"), vz = n("vz"), lines = a.lines;
  const where: Where = { ...w, n: n("n") ?? w.n, name: txt("name") ?? w.name, label: txt("label"), creature: txt("creature"),
    ...(Array.isArray(lines) ? { lines } : {}), ...(vx !== undefined && vy !== undefined && vz !== undefined ? { view: { x: vx, y: vy, z: vz } } : {}) };
  if (journalOpen) openJournal(false, "journal", true);
  return STARS.some((m) => mem.scene.startsWith(`${m}-`)) ? playScene(mem.scene, 0, t) === true : playNamed(director, SCENES, mem.scene, where, t);
}
mountScenes({ list: () => Object.keys(SCENES), play: (name, t) => playScene(name, 0, t ?? null) === true, state: () => ({ beat: director.beat, paused: director.paused, ...director.stage }) });

let last = performance.now(), acc = 0;
function frame(now: number) {
  const raw = (now - last) / 1000; last = now;
  let dt = Math.min(0.1, raw);
  padEdges();
  spar?.show(!$("#starters").hidden);
  // the keys to fight with, only while you can use them
  const card = document.querySelector<HTMLElement>(".eq-coach:not(.mm-guide):not(.eq-coach-done)");
  if (card) { const up = !!m && !m.over && !world.shown && !paused && !director.holding && !versusOn && cineEl.hidden && gapEl.hidden; card.hidden = !up; if (up) coached += dt; }
  crowdOf(arena)?.update(dt);
  tickArena(arena, performance.now() / 1000);
  const moving = world.shown || (!!m && !m.over && !bots[0]);
  document.body.classList.toggle("in-fight", !!m && !m.over && !world.shown);
  touchEl.hidden = !(touchy && moving);
  const where = world.shown ? "world" : inkNow() !== null ? "hunt" : "fight";
  if (moveCardFor !== where) drawMoveCard(where);
  moveCard.hidden = !moveCardOn || world.shown || touchy || !moving || paused || journalOpen || !!talking || !cineEl.hidden;
  touchEl.classList.toggle("world", world.shown);
  touchEl.classList.toggle("bindable", inkNow() !== null);
  touchEl.classList.toggle("ult-ready", !!m && m.f[mine].energy >= 100);
  if (padKeys.length && director.skippable) poke = true;
  // A skip jumps the scene to its last `fade` seconds; those run on real time, not the 0.1 s cap, so a skipped tape
  // ends after its fade however slowly frames come (on CI's software GL, four capped frames outlasted a 30 s wait).
  if (poke && director.skippable) skipped = director.scene;
  memories.step(director.step(skipped && director.scene === skipped ? Math.max(dt, raw) : dt, poke)); poke = false;
  if (skipped && director.scene !== skipped) skipped = null;
  if (boat) { if (director.scene === boat.s) boat.started = true; else if (boat.started || !director.beat) { const b = boat; boat = null; b.then(); } }
  if (pending && !director.holding) { const p = pending; pending = null; finish(p.m, p.bound); }
  nextTalk();
  chatterFrame(dt);
  drawGap(); // every frame, not with the HUD: a film and a result page have no HUD, and its scrap must not stay on them
  guideFrame(dt);
  const step =versusOn ? versus.link()?.step ?? null : null;
  shareLair();
  // A fight against a friend never pauses: a menu open over it only stops your hands.
  if (lab && m && !step) dt = lab.pace(dt); // the frame lab's slow motion and step: the fight and its drawing run on this
  if (casting && (casting.m !== m || casting.m.over)) casting.rite.stop(); // a friend finished it, or the fight is gone
  if (m && live && !m.over && !staged?.still && (step || ((!paused && !journalOpen && !casting) && !versusOn)) && !director.holding && !talking) {
    pollPad();
    // Paused in the frame lab, a step is that many ticks: a blow's hold, from before the pause or in the step, takes none of them.
    const stepping = !!lab && !step && lab.speed === 0;
    if (stepping) { hitStop = 0; acc = Math.max(acc, 0); }
    if (hitStop > 0) hitStop -= dt; else acc += dt;
    while (acc >= 1 / HZ && !m.over && hitStop <= 0) {
      const cur = m, left = acc;
      const seats = step ? step.next(() => { if (paused || journalOpen) return IDLE; const bind = coop.press; if (casting) return IDLE; coop.press = false; return { ...playerInput(), bind }; }) : null;
      const both: Input[] | null = step ? seats && (wildBot ? [...seats, wildBot(cur)] : seats) : cur.f.map((_, k) => { const b = bots[k]; return b ? b(cur) : k === 0 ? (yourHand ? yourHand(cur, playerInput()) : playerInput()) : IDLE; });
      if (!both) { acc = Math.min(acc, 0.25); break; } // the friend's input isn't in yet: wait a frame, never guess
      live.step(both);
      if (step && coopAt) coopHeld(cur, step.binds);
      moveFx.events(cur, cur.events); cosmic.events(cur, cur.events); camKicks(cur);
      rememberHud(hudMem.now, cur);
      // a perfect dodge or guard holds the fight a longer beat than any hit: the beat to see the opening and take it
      for (const e of cur.events) if (e.kind === "perfect") { hitStop = Math.max(hitStop, 0.16); shake = Math.max(shake, 0.12); acc = 0; crowdOf(arena)?.cheer(0.8); }
      for (const e of cur.events) if (e.kind === "hit" && !e.guarded) {
        if (trip && e.by === 1 && cur.f[0].hp < cur.f[0].b.hp * 0.3) director.gag("hurt");
        shake = Math.max(shake, shakeOf(e.damage, e.slot));
        crowdOf(arena)?.cheer(Math.min(1, 0.3 + e.damage / 25));
        if (e.damage >= 10 || e.slot === "heavy" || e.slot === "ultimate") { // a solid blow shoves the view along the way it went
          const o = cur.f[e.by], t = cur.f[e.on], dx = t.pos.x - o.pos.x, dz = t.pos.z - o.pos.z, l = Math.hypot(dx, dz) || 1, push = Math.min(0.7, 0.15 + e.damage / 70);
          shove = { x: (dx / l) * push, z: (dz / l) * push };
        }
        // every clean blow holds the fight a beat, a heavy one longer; the sim waits, nothing it decides changes
        hitStop = Math.max(hitStop, Math.min(0.13, 0.04 + e.damage / 300)); acc = 0;
      }
      if (stepping) { hitStop = 0; acc = left; }
      acc -= 1 / HZ;
      if (staged && staged.n > 0 && (staged.mo.until?.(cur) || staged.n >= staged.mo.ticks)) { staged.still = true; staged.ready(); break; }
      if (cur.over) ended(cur);
    }
    if (step) versus.link()?.flush(m);
    hud(m);
  }
  if (!m) cosmic.stop();
  if (!world.shown) { rivals.hide(); road.hide(); doing.step(now, false); }
  if (world.shown && !paused && !journalOpen && !talking && !sheet && !camp) {
    if (!world.revealing) { stepRivals(now); stepRoad(now); evenings.step(now); doing.step(now, !director.beat && !world.hunted); } // a page stops the world, and would leave the camera up there
    pollPad();
    const still = director.holding, turn = held || still ? 0 : padAim.sx * 1.8 * dt + lookTurn;
    lookTurn = 0;
    const shared = online?.clock(now);
    if (shared != null) world.share(shared); // the party's one clock: the same wilds, sun and weather for everyone
    world.update(dt * director.stage.slow, still ? new Set() : actions(), held || still ? NO_STICK : stickFinger ? touchMove : padMove, turn);
    const hue = hueWorn();
    world.hue(hue);
    if (online) { const p = world.pose(); online.update(p.region, p.x, p.z, p.yaw, p.lead, now, p.follow, hue, p.train); if (online.you) world.seat(online.you); world.friends(friendsNow(online, p.region, now), dt); }
  }
  else if (m) { const t = director.stage.freeze > 0.5 || staged?.still ? 0 : dt * director.stage.slow; draw(m, t); moveFx.update(t); cosmic.update(m, t); } else if (titans) titans.update(dt); else if (shelf) shelf.update(dt); else if (crowdView) crowdCam(now); else if (!world.shown) { camera.position.set(Math.cos(now / 4000) * 22, 9, Math.sin(now / 4000) * 22); camera.lookAt(0, 0, 0); }
  frameShot(director.stage.shot);
  cinema(director.stage);
  drown.update(director.stage);
  const { film: rolling, enter: comer } = director.stage;
  filmNoise.update(director.paused ? null : rolling ? heardIn(rolling) : comer && { key: `in ${comer.id}`, t: comer.t, sounds: entranceSounds(comer.id) });
  // (never while a film is on: a new set takes the place of the one that is playing)
  if (world.shown && journey && !world.hunted && director.beat?.id !== "film") { const g = REGIONS[world.pose().region - 1]; if (g?.tier === "playable" && cleared(journey, g.n) >= SECTIONS - 1) {
    // the way in to its lair comes first, while that is still to see; once you are down there, or through, it is the mythic's own
    const way = passed(journey, g.n) || world.state().lock ? undefined : lairOf(g.n), id = way && !filmsSeen.has(way, "entrance") ? way : mythicOf(g).id;
    if (isLair(id) || filmed(id)) void films.want(id);
  } }
  const reel = films.step(director.stage.film, dt, camera.aspect);
  const wild = world.ambient();
  wilds.update(wild, dt);
  tune.tick(cueNow(wild.night), nearTheEnd(), paused || !!director.stage.film);
  const rim = arena?.getObjectByName("rim");
  if (rim && duelLook?.kind !== "duel") rim.position.set(-camera.position.x, Math.max(6, camera.position.y * 0.6 + 6), -camera.position.z); // behind what you see, edging it
  const st = director.stage, set = reel ? { scene: reel, camera: films.camera } : DRAW && tape.step(st.pov, st.seat, st.saucer?.beam ?? 0, dt) ? tape : null, draws = onStage(set);
  // the world's ground was coloured for a straight render; filmic lifts its midtones, so it walks a stop darker
  renderer.toneMappingExposure = (world.shown && !set ? 0.62 : 1) * looks.brightness; // Settings > Display > Scene brightness
  // what glows is what is brighter than the screen can show, so the bar moves with the exposure: a fixed one made plain sunlit sand glow and hid you in it
  for (const p of composer?.passes ?? []) if (p instanceof UnrealBloomPass) p.threshold = 0.88 / renderer.toneMappingExposure;
  if (!m) grade.uniforms.soft!.value = 0;
  grade.enabled = !world.shown && !set; // the open world is graded by its own ground; only an arena wears its skin's grade
  renderer.info.reset();
  if (world.shown && worldWarm === "cold") { worldWarm = "warming"; void compileFor(scene).finally(() => { worldWarm = "warm"; }); }
  if (DRAW && (set || worldWarm !== "warming")) draws();
  requestAnimationFrame(frame);
}
if (!arena) { const look = ALL_SKINS[skinSel.value] ?? SKINS.stadium!; arena = buildArena(scene, look); setGrade(look); }
// The gallery (src/gallery.ts): a page of 16 beasts standing in a grid, names in the HUD in the same order.
let shelf: ReturnType<typeof gallery> | null = null, shelfPage = 0, shelfDetail: Detail = 0;
function showGallery(page: number, detail: Detail = shelfDetail) {
  shelfPage = page; shelfDetail = detail; crowdView = false;
  shelf?.dispose();
  for (const o of [...models, ...puppets.map((p) => p?.group)]) o?.removeFromParent();
  m = null; world.hide(); moveFx.clear();
  shelf = gallery(scene, camera, ROSTER, page, detail);
  pages.show(null); $("#hud").hidden = false;
  $("#hud").innerHTML = `<div class="shelf">${shelf.names.map((n) => `<span>${esc(n)}</span>`).join("")}</div>`;
}
// `bun scripts/beasts.ts --watch <id>` rebuilds a beast on a sheet save; the dev server (vite.config.ts) says so and the gallery re-stands it.
const BeastChanged = obj({ id: str(40) });
import.meta.hot?.on("beast-changed", (...a: unknown[]) => { try { forgetBeast(BeastChanged(a[0]).id); } catch { return; } if (shelf) showGallery(shelfPage); });
// `?crowd=<clip>`: the stadium's stands up close, everyone doing one recorded cheer (src/crowd.ts), to approve a take.
let crowdView = false;
const crowdCam = (now: number) => { const t = now / 9000; camera.position.set(Math.cos(t) * 13, 2.6, Math.sin(t) * 13); camera.lookAt(Math.cos(t) * 24, 3.4, Math.sin(t) * 24); };
function showCrowd(clip: string | null) {
  shelf?.dispose(); shelf = null;
  for (const o of [...models, ...puppets.map((p) => p?.group)]) o?.removeFromParent();
  m = null; world.hide(); moveFx.clear();
  if (!crowdOf(arena)) { if (arena) scene.remove(arena); arena = buildArena(scene, SKINS.stadium!); setGrade(SKINS.stadium!); }
  const crowd = crowdOf(arena)!;
  crowdView = true;
  crowd.play(clip ?? crowd.state().clips[0]!);
  pages.show(null); $("#hud").hidden = false;
  const now = crowd.state();
  $("#hud").innerHTML = `<div class="shelf">${[...now.clips, "mixed"].map((c) => `<button data-clip="${esc(c)}"${(now.playing ?? "mixed") === c ? " aria-pressed=\"true\"" : ""}>${esc(c)}</button>`).join("")}<span>${now.people} people, ${now.cast} cast, ${now.draws} draws</span></div>`;
  $("#hud").querySelectorAll<HTMLButtonElement>("[data-clip]").forEach((b) => b.addEventListener("click", () => {
    const c = b.dataset.clip!;
    if (c === "mixed") { crowd.play(null); crowd.cheer(1); } else crowd.play(c);
    $("#hud").querySelectorAll("[data-clip]").forEach((x) => x.setAttribute("aria-pressed", String(x === b)));
  }));
}
// `?titan=<id>`: the titans' bench (src/world/titan-models/bench.ts), one at full size beside a 2 m person.
let titans: ReturnType<typeof import("./world/titan-models/bench.ts").titanBench> | null = null;
async function showTitan(id: string | null) {
  const { titanBench } = await import("./world/titan-models/bench.ts");
  shelf?.dispose(); shelf = null; crowdView = false;
  for (const o of [...models, ...puppets.map((p) => p?.group), arena]) o?.removeFromParent();
  arena = null; m = null; world.hide(); moveFx.clear(); titans?.dispose();
  pages.show(null); $("#hud").hidden = false;
  titans = titanBench(scene, camera, $("#hud"), id);
  return titans.state();
}
// Back from eqosys with ?code=&state=: read the handoff before any screen below puts its own address up (the title wipes
// the query), or the code is lost and the title still offers Sign in. It reads the address now; the login lands later.
const signedIn = finishSignIn();
if (params.get("cards") === "1") showDeck(true);
else if (params.get("titan") !== null) void showTitan(params.get("titan"));
else if (params.get("crowd") !== null) showCrowd(params.get("crowd") || null);
else if (params.get("gallery") !== null) {
  mountAgent({ shelf: () => shelf, page: () => shelfPage, pages: Math.ceil(ROSTER.length / PAGE), show: showGallery });
  mountPalette();
  showGallery(clamp(Number(params.get("gallery")) || 0, 0, Math.ceil(ROSTER.length / PAGE) - 1), DETAILS.find((d) => String(d) === params.get("detail")) ?? 0);
}
else if (params.get("faction") && stepOf(params.get("faction")!)) jumpToStage(params.get("faction")!);
else if (params.get("world") === "1") { const a = STARTERS.find((s) => s === params.get("a")) ?? STARTERS[0]; if (!journey && params.get("a")) { journey = newJourney([a, ...STARTERS.filter((s) => s !== a)].slice(0, PICKS)); saveJourney(); enterWorld(); } else comeBack(); }
else if (params.get("a") && params.get("b")) start(pickA, pickB, skinSel.value, params.get("watch") === "1", matesOf(params.get("with")), matesOf(params.get("and")));
else if (params.get("versus") !== null) pages.show($("#select"));
else if (duelCode(location.search)) versus.enter(duelCode(location.search)!);
else if (coopCode(location.search)) versus.enter(coopCode(location.search)!, "coop");
else if (params.get("vs") === "1") versus.open();
else showTitle();
// ?scene=<name>&t=<seconds> (@rustybuns/util/director): one of the director's scenes over a fight (the a and b of the
// link, or the first two), held at second t, for a look at one frame without playing to it.
const link = sceneLink(params.toString()); // params: the title has put its own address up by now
if (link) {
  if (!m && !world.shown) start(pickA, pickB, skinSel.value, true);
  playScene(link.name, 0, link.t);
}
reportButton();
// Opened from a party link (?party=CODE): read the Book with that party once signed in.
const askedParty = (params.get("party") ?? "").toUpperCase().match(/^[A-Z0-9]{4,12}$/)?.[0] ?? null;
// Signed in: redraw the title's chip with the name.
void signedIn.then((back) => {
  if (back) { signInNote = back.error ?? ""; drawAccount(); }
  if (back?.login && back.then === "versus") versus.open(); // signed in from Fight a Friend: back to the friends list
  // Signed in from a party link the long way round (the window was blocked): back to that party's lobby; its invite key waited.
  const backTo = back?.login && back.then.startsWith("party:") ? partyCode(`?party=${back.then.slice(6)}`) : null;
  if (backTo && backTo !== partyId) { location.search = `?world=1&party=${backTo}`; return; }
  if (askedParty && login()) joinReaders(askedParty);
  else if (askedParty) { signInNote = "Sign in to read the Book with this party."; drawAccount(); }
  drawReaders();
});
// The event the whole game shares (src/legend.ts). /event is only behind the live page (or a local edge, `?event`);
// anywhere else nothing asks. `onEvent` is the one hook: once titans are in, it is `(what) => world.titans.summon(what)`.
const legend = mountLegend({
  here: () => (journey && world.shown && !m && !director.beat && !paused && !journalOpen && !talking && !sheet && !camp ? world.pose().region : null), // a guide card up doesn't hold it: the toast moves aside for one (styles.css)
  say: (line) => { tell("book", line); buzz("dread"); },
  startle: () => world.startle(),
  onEvent: (what) => world.titans.summon(what),
  meet: (what, region) => world.titans.stage(what, region),
  me: () => world.pose(),
  token: () => { const l = login(); return l && fresh(l) ? l.token : null; },
});
legend.start(SIGN_IN_FROM.includes(location.origin) || params.has("event"));
void Promise.all([ready, signedIn]).then(() => legend.signedIn());
requestAnimationFrame(frame);

const view = (f: Fighter, at?: Fighter) => ({
  id: f.c.id, hp: Math.round(f.hp), launch: Math.round(f.launch), stamina: +f.stamina.toFixed(2), energy: Math.round(f.energy),
  state: f.state, swing: swingPhase(f, at), heat: +f.heat.toFixed(2), flying: f.flying, onGround: f.onGround, invuln: f.invuln, open: f.open, poise: poise(f), clipped: f.clipped > 0, pos: { x: +f.pos.x.toFixed(2), y: +f.pos.y.toFixed(2), z: +f.pos.z.toFixed(2) },
});
const fightState = () => m && { tutorial: coach.state(), engine: live?.engine, arena: arenaLook, tick: m.tick, over: m.over, winner: m.winner, fighters: m.f.map((f, k) => view(f, m!.f[foeOf(m!, k)])), shapes: m.areas.map((a) => ({ by: a.owner, shape: a.d.shape, move: a.move.name, head: head(a) })), warnings: ([0, 1] as const).map((i) => warning(m!, i)?.d.shape ?? null), ringRadius: ARENA.radius };
const tripState = () => trip && { ...trip, out: [...trip.out], region: trip.region.n };
Object.assign(window, {
  mythicMasters: {
    state: fightState,
    /** Fighting a friend: the duel's link, who sits where, the round, the tick it plays next and how long it's waited,
     *  and the fight's hash (net/duel.ts `sum`), the same on both pages while they play the same fight. */
    duel: () => { const l = versus.link(); return l && { code: l.code, status: l.status, seats: l.seats, round: l.step?.r ?? null, next: l.step?.tick ?? null, waited: l.step?.waited ?? 0, delay: l.step?.delay ?? null, mine, on: versusOn, tick: m?.tick ?? null, over: m?.over ?? null, sum: m ? sum(m) : null, screen: document.querySelector("#result:not([hidden]) h2")?.textContent ?? null }; },
    /** Pick line-up member `i` in the duel's room (what a tap on its card does). */
    /** Leave the duel (the room's Leave button), and open or close the Settings menu (the pause menu, over a fight). */
    duelLeave: () => versus.leave(),
    settings: (open = true) => { if (open) controls.open(); else controls.close(); return controls.isOpen(); },
    // ink off the page (#7210): every title, line or picture on an open page of the Book whose box goes past the paper; [] is right
    overflow: () => ({ pages: openPages().map((p) => (p.closest("section, dialog") ?? p).id || p.className), spills: inkOff() }),
    duelPick: (i: number) => { const b = document.querySelector<HTMLElement>(`#friends [data-pick="${i}"]`); b?.click(); return !!b; },
    /** The last frame's draw calls and triangles (every pass), the geometries and textures the GPU holds, and the shader programs compiled so far: for scripts/walk-budget.ts. */
    perf: () => { const { render, memory, programs } = renderer.info; return { calls: render.calls, triangles: render.triangles, geometries: memory.geometries, textures: memory.textures, programs: programs?.length ?? 0, particles: moveFx.count, cap: moveFx.cap }; },
    /** The field chart: open() / close() it, ask(you, them) sets its asker (one or two fields a side), state() reads it. */
    chart,
    start: (a: string, b: string, skin = "stadium", watch = false) => start(a, b, skin, watch),
    /** The movement card: whether it shows, and the keys on it (`moveKeys(false)` switches it off as Settings does). */
    /** The Book's chatter on the trail: its pace (`chatter("often")` sets it as Settings does), steps and quiet owed. */
    /** The Book's guides: whether they are on, the step on screen, the cues raised, and the steps this save has seen. */
    guides: (on?: boolean) => { if (on !== undefined) guidesOn = on; return { on: guidesOn, up: guideUp?.d.key ?? null, cues: [...cues], seen: journey?.guides ?? [] }; },
    chatter: (pace?: Chatter) => { if (pace) chatterPace = pace; return { pace: chatterPace, ...chat.state }; },
    moveKeys: (on?: boolean) => { if (on !== undefined) moveCardOn = on; return { shown: !moveCard.hidden, on: moveCardOn, where: moveCardFor, keys: moveKeys(moveCardFor ?? "fight") }; },
    /** Hold these key codes or action ids (["KeyW", "KeyJ"] or ["forward", "light"]) in place of the keyboard; `null` gives it back. */
    hold: (codes: string[] | null) => { held = codes ? new Set(codes.map((c) => actionOf(c) || c)) : null; },
    /** The frame lab over the fight (src/lab.ts; `?lab=1` opens it): `speed` 1 to 0 (0 is paused), `step` plays that many
     *  frames from a pause, `gap` stands the two that many metres apart, facing. Reads back each fighter's move, frames and phase. */
    lab: (o: { on?: boolean; speed?: number; step?: number; gap?: number } = {}) => {
      if (o.on !== false) lab ??= new Lab(scene);
      if (!lab || !m) return null;
      if (o.speed !== undefined) lab.play(o.speed);
      if (o.gap !== undefined) face(m, o.gap);
      if (o.step) lab.step(o.step);
      return { speed: lab.speed, tick: m.tick, worth: lab.worth(), fighters: lab.read(m) };
    },
    /** Puts fighter `side` just below the ring's lip, rising, so it catches the ledge a few ticks later (the setup the ledge tests use). */
    ledge: (side: 0 | 1 = 0) => {
      if (!m) return null;
      const f = m.f[side], a = Math.atan2(f.pos.z, f.pos.x) || Math.PI, r = ARENA.radius + f.b.radius * 0.6;
      Object.assign(f, { pos: { x: Math.cos(a) * r, y: -0.6, z: Math.sin(a) * r }, vel: { x: 0, y: 0.5, z: 0 }, onGround: false, state: "free", act: null, drop: 0, fresh: true });
      return view(f);
    },
    /** Knocks fighter `side` off the ring for good: just past the lip, thrown outward, stunned through the drop and with
     * its jumps and rising strike spent, so it falls to a ring-out in about a second (the combat climb's ring-out shot). */
    fall: (side: 0 | 1 = 0) => {
      if (!m) return null;
      const f = m.f[side], a = Math.atan2(f.pos.z, f.pos.x) || Math.PI, r = ARENA.radius + f.b.radius + 0.4;
      Object.assign(f, { pos: { x: Math.cos(a) * r, y: 0.4, z: Math.sin(a) * r }, vel: { x: Math.cos(a) * 3, y: 2, z: Math.sin(a) * 3 }, onGround: false, flying: false, state: "stun", stun: 120, act: null, airJumps: 0, rise: false });
      return view(f);
    },
    /** Each loaded beast's GLB, by id (`.lodN` for a lower-detail copy): `baked/models/...` once the page reads baked copies. */
    beasts: beastSources,
    /** Where fighter `side`'s puppet has its feet and hips right now, in the world (null before its model loads). */
    body: (side: 0 | 1 = 0) => {
      const p = puppets[side], at = (v: THREE.Vector3) => ({ x: +v.x.toFixed(2), y: +v.y.toFixed(2), z: +v.z.toFixed(2) });
      return p && { feet: p.feetWorld().map(at), hips: at(p.rootWorld()) };
    },
    /** A giant's fight (src/giants.ts, src/cosmic.ts): each fighter's drawn height (null before its model loads), and the
     *  sky: how far a cosmic move has charged, its look, and how many went off. `fill` tops the giant's energy up, as
     *  `journey.wear` sets health, so its bot reaches for its ultimate. */
    giant: (fill = false) => {
      if (!m) return null;
      const g = m.f.find((f) => !!f.c.giant);
      if (fill && g && !m.over) g.energy = 100;
      return { scale: g?.c.giant ?? null, tall: puppets.map((p) => (p ? +p.tall.toFixed(2) : null)), sky: cosmic.state() };
    },
    /** The fight as it is shot (#8261). `camera` picks Settings' close or wide, `light: false` puts the arena's own light back,
     *  and `moment` (`moments` lists them) stands two fighters, plays them to that moment and holds the picture there until
     *  the next fight. Reads back where each body sits in the frame (0 to 1, from the top left). */
    shoot: async (o: { camera?: string; light?: boolean; moment?: string; skin?: string } = {}) => {
      if (o.camera) { pickView(o.camera); controls.refresh(); }
      const mo = o.moment === undefined ? undefined : MOMENTS[o.moment];
      if (mo) {
        start(mo.a, mo.b, o.skin ?? "pine-barrens"); director.cut();
        for (let i = 0; i < 200 && !(puppets[0] && puppets[1]); i++) await new Promise((ok) => setTimeout(ok, 50));
        const cur = m;
        if (!cur) return null;
        stand(cur, mo.gap); duelCam.reset(); held = new Set();
        bots[1] = (x) => {
          const s = staged;
          if (!s) return IDLE;
          if (++s.n < 0) { stand(x, mo.gap); return IDLE; } // the camera settles first
          held = new Set(typeof mo.hold === "function" ? mo.hold(x) : mo.hold);
          return handsOf(mo, x, s.n);
        };
        if (o.light !== undefined) duelLook?.light(o.light);
        await new Promise<void>((ready) => { staged = { mo, n: -110, still: false, ready }; });
        held = null;
      } else if (o.light !== undefined) duelLook?.light(o.light);
      const at = (f: Fighter) => {
        const mid = new THREE.Vector3(f.pos.x, f.pos.y, f.pos.z), side = new THREE.Vector3(1, 0, 0).applyQuaternion(camera.quaternion).setY(0).setLength(f.b.radius);
        const on = (v: THREE.Vector3) => { const p = v.project(camera); return [+((p.x + 1) / 2).toFixed(3), +((1 - p.y) / 2).toFixed(3)] as const; };
        const head = on(mid.clone().setY(f.pos.y + f.b.height)), feet = on(mid.clone()), l = on(mid.clone().sub(side)), r = on(mid.clone().add(side));
        return { id: f.c.id, left: l[0], right: r[0], top: head[1], bottom: feet[1] };
      };
      return { camera: fightShot, light: duelLook?.soft === 1 ? duelLook.kind : "plain", lead: +duelCam.lead.toFixed(2), tick: m?.tick ?? null, moments: Object.keys(MOMENTS), you: m && at(m.f[mine]!), foe: m && at(m.f[foeOf(m, mine)]!) };
    },
    /** Where the camera stands in a fight: "lock" (behind you) or "side" (side-on to both, to judge a move). */
    camera: (mode: "lock" | "side") => { camMode = mode; },
    /** Pixels the scene draws that are not a number: the bloom spreads even one into a black block. 0 is right. */
    badPixels: () => {
      const [w, h] = [innerWidth, innerHeight], rt = new THREE.WebGLRenderTarget(w, h, { type: THREE.FloatType }), px = new Float32Array(w * h * 4), was = renderer.getRenderTarget();
      renderer.setRenderTarget(rt); renderer.render(scene, camera); renderer.readRenderTargetPixels(rt, 0, 0, w, h, px); renderer.setRenderTarget(was); rt.dispose();
      let n = 0;
      for (let i = 0; i < px.length; i += 4) if (!Number.isFinite(px[i]! + px[i + 1]! + px[i + 2]!)) n++;
      return n;
    },
    /** The fight HUD's skins (src/hud/skins/): `hud()` lists them and names the one showing, `hud(id)` wears one (an id or its index). */
    /** The quality tier drawn at `now` (low, mid or high), each step the frame budget took to get there (`?quality=` sets where it starts), and the plant budget that tier set. */
    /** `choice` is Settings > Display's pick (auto, low, mid, high; `quality(choice)` picks as its buttons do); `bloom`, `pixelRatio`, `shadows` and `exposure` what the renderer does now, `looks` the Display rows. */
    quality: (choice?: Choice) => {
      if (choice && CHOICES.some(([k]) => k === choice)) { pickTier(choice); controls.refresh(); }
      return { now: drawn, choice: qualityChoice, steps: tiers.steps, plants: plantBudget(), bloom: !!composer?.passes.some((p) => p instanceof UnrealBloomPass && p.enabled), pixelRatio: renderer.getPixelRatio(), shadows: renderer.shadowMap.enabled, antialias: QUAL.antialias, exposure: +renderer.toneMappingExposure.toFixed(3), looks: { ...looks }, still: matchMedia("(prefers-reduced-motion: reduce)").matches };
    },
    /** The Book's music (src/music.ts): the cue playing, whether it is heard, the level asked of its gain and the gain now; `music("fight")` holds a cue (book, day, night, fight), `music(null)` lets the screen pick again, `music("win")` plays a sting (win, loss, bind). */
    music: (cue?: Cue | "win" | "loss" | "bind" | null) => {
      if (cue === "win" || cue === "loss" || cue === "bind") tune.sting(cue);
      else if (cue === null || (cue !== undefined && Object.hasOwn(SCORE, cue))) forcedCue = cue;
      return tune.state();
    },
    hud: (id?: string) => { if (id !== undefined && !useSkin(String(id))) return null; if (id !== undefined && m) hud(m); return { now: skinNow().id, skins: HUD_SKINS.map((s) => ({ id: s.id, name: s.name, idea: s.idea })) }; },
    /** The open world: `enter()`, `state()` (where you are, what you've beaten, what's open and rising), `travel(n)` to an open region n's arena, `highroad(n?)` the climb beside the trail (its line, slide and jump, and how high you stand), `steer(x, z)` turns you a little toward a spot, `landform(n?)` where its far landmark, lookouts, lakes, arches and waterfalls stand, `places(n?)` the region's tapes, campfires, landmarks and sighting boards (also in `state().places`), `hunts(n?)` its sighting-board contracts (stage, next sign, lair; also `state().hunts`), `fastTravel(id)` to a lit campfire, `enterCity(n)` into region n's city (`state().cities` where their gates are, `state().city` where you stand in it, its six and what was last said), `standCity(x, z, y?)` or `standCity("doctor")` in it, `faceCity(a)`, `leaveCity()`, `enterCave(id)` down a cave (`standCave(x, z)`, `leaveCave()`), `enterTown(id)` into a sighting board's town (its door does it too; `state().town` says where you stand inside, the board and the people), `standInside(x, z)` there in the town's own metres and `leaveTown()`, `lodges()` the secret society lodges (door, pieces, the order, how far along), `enterLodge(id)` into an open one (`state().lodge`), `standLodge(x, z)` and `leaveLodge()`, `enterLock(n)` into the dungeon before region n's lair (`state().lock`: its rooms, devices, state and the shortest way on from where you stand), `lockRoom(k)` jumps to its room k, `standLock(x, z)`, `leaveLock()`, `ferry()` takes the boat to the Yule Isle or back (`state().isle` on the island: where you stand, its slip and landing fire; `state().ports` the piers) and `standIsle(x, z)` on it, `teleport(x, z)` onto open ground or a port town's pier, `face(x, z)` to turn the camera toward a spot (`state().wilds` says where the wild ones roam, `trails()` where each keeper's stone is), `walkers()` every creature walking (your line-up, then the wild ones: heading, speed, how far its planted feet are off the ground), `setHour(h)` for the time of day, `setWeather({ rain, snow, mist })` (or null) to hold the weather, `layer(name, on)` to hide a drawn layer, `beat(n)` as if you won its arena, `reset()`. */
    /** Walking together, for an agent or the two-page journey: the party's view, and a contract told to the room. */
    together: {
      state: () => online && { room: online.room, status: online.status, where: online.where(), fights: fights.map((f) => ({ ...f })), lair: trip?.foe.hunt && m ? { den: `hunt:${trip.foe.hunt}`, hp: m.f[1].hp / m.f[1].b.hp, friends: Object.fromEntries(lairHurt.get(`hunt:${trip.foe.hunt}`) ?? []) } : null },
      hunt: (h: string, s: number) => online?.hunt(h, s),
      /** As if you had picked patch `id` (a grid cell, `gx,gz`), for the two-page journey. */
      pick: (id: string) => { world.lifeHeard({ k: "pick", id }); online?.life("pick", id); },
      seen: () => world.seen(),
    },
    /** The titans (src/world/titan-view.ts): `summon("blue-ox" | "megalodon" | "leviathan")` near you now, `stage(id)` a spot
     *  in its own region to meet it from (teleport there first), `skipTo("hunt")`, `clear()`, `state()`. */
    titans: world.titans,
    /** The event the whole game shares (src/legend.ts): `preview(what, region, inMs)` plays one on this page only, `off()`
     *  calls it off, `state()`; `open()` the owner's sheet, `call(what, region, at)` and `clear()` ask the edge, which
     *  refuses anyone but an owner. */
    legend,
    world: { enter: enterWorld, state: world.state, note: world.note, inner: world.inner, friends: world.friends, company: world.company, online: () => online && { room: online.room, status: online.status, clock: online.clock(performance.now()), sentBytes: online.sentBytes, friends: friendsNow(online, world.pose().region, performance.now()) }, travel: world.travel, beat: world.beat, teleport: world.teleport, face: world.face, ground: (id: string, metres?: number) => world.ground(id, metres), eye: world.eye, setHour: world.setHour, peace: world.peace, walkers: world.walkers, setWeather: world.setWeather, layer: world.layer, reset: world.reset, trails: world.trails, places: world.places, landform: world.landform, highroad: world.highroad, steer: world.steer, hunts: world.hunts, props: world.props, under: world.under, toProp: (kind: string, back?: number) => world.toProp(kind, back), fastTravel: world.fastTravel, enterTown: world.enterTown, standInside: world.standInside, leaveTown: world.leaveTown, enterCity: world.enterCity, leaveCity: world.leaveCity, standCity: world.standCity, faceCity: world.faceCity, enterCave: world.enterCave, standCave: world.standCave, faceCave: world.faceCave, leaveCave: world.leaveCave, enterLodge: world.enterLodge, standLodge: world.standLodge, leaveLodge: world.leaveLodge, lodges: world.lodges, enterLock: world.enterLock, lockRoom: world.lockRoom, standLock: world.standLock, faceLock: world.faceLock, leaveLock: world.leaveLock, ferry: world.ferry, standIsle: world.standIsle },
    /** The journey: `state()` (line-up, journal, sections cleared, pages), `begin([a, b, c])` a fresh one with three starters, `bind()` tries the ink
     * in a world fight, `journal(open)`, `trip()` what the current world fight is. */
    /** What we are doing (src/quest-desk.ts): `state()` everything open by kind, what is followed and each hunt; `follow(id)` as a tap on
     *  the page does; `read(id)` finds a hunt's next sign without walking to it. */
    doing: { state: doing.state, follow: (id: string) => { const on = doing.follow(id); if (journalOpen) drawJournal(); return on; }, read: doing.read },
    /** The region cases (src/case-desk.ts): `cases.state(n)`, `cases.hear(n, clueId)`, `cases.solve(n)`. */
    cases: { state: desk.state, hear: desk.hear, solve: desk.solve },
    journey: {
      state: () => journey, trip: tripState,
      begin,
      bind: (held = true) => tryBind(() => Promise.resolve(held)),
      /** Opens the Book on the foe's signs, as its key does. `signs()` is what is being traced: the signs, how far in. */
      cast: () => tryBind(), signs: () => (m && casting ? { signs: signsOf(m), ease: easeOf(m) } : null),
      /** The bind box the HUD shows in the current fight (odds, ink, key, note), with `word`, the Book's line on binding
       *  on its scrap under it (src/ink.ts), or null. */
      prompt: () => { if (!m) return null; const box = bindView(m); return box && { ...box, word: inkWord(m) }; },
      /** Sets the foe's health to `frac` of full in the current fight, to try a bind without fighting it down; `side` 0 wears yours. At 0 the fight itself calls the knockout on its next step: a sure way to lose a round. */
      wear: (frac: number, side: 0 | 1 = 1) => { if (m && !m.over) m.f[side].hp = m.f[side].b.hp * clamp(frac, 0, 1); },
      journal: (open: boolean) => openJournal(open, "journal", true), tab: (t: Tab) => { stopRiffle($("#journal"), LEAF[t]); tab = t; openFolio = null; drawJournal(); }, flip: (t: Tab) => flipTo(t),
      /** The bestiary's folio of a beast (`null` turns back), and a d-pad press while the book is open (`"up"`, `"ok"`, `"back"`, ...); `quill()` says where the quill rests. */
      folio: (id: string | null) => { showFolio(id); return openFolio; }, nav: (cmd: Dir | "ok" | "back" | "prev" | "next") => journalNav(cmd), quill: () => ({ cursor, folio: openFolio, tab }),
      /** Starts a fight in the region you stand in, as if you walked into it: `"wild"` (section k's first wild one), `"keeper"` (section k's),
       * `"mythic"` (the arena's) or `"deadly"` (a south wild one grown huge). Returns `trip()`, or null with no journey or no such section. */
      fight: (kind: Trip["kind"] = "wild", k = 0) => {
        if (!journey) return null;
        const g = REGIONS[world.state().region - 1] ?? REGIONS[0]!, s = sections(g)[k];
        if (kind === "mythic") meet.arena(g);
        else if (kind === "deadly") meet.wild(g);
        else if (!s) return null;
        else if (kind === "keeper") meet.keeper(g, k);
        else meet.wild(g, { id: s.wilds[0]!, level: s.level });
        return tripState();
      },
      /** Clears region n's sections up to k (for a harness to stand later on the trail). */
      clearTo: (n: number, k: number) => { if (!journey) return; for (let i = 0; i <= k; i++) clearSection(journey, n, i); saveJourney(); world.cleared(); },
      /** Jumps down the road (for a harness): every region before n won and its trail walked, n's trail walked up to section k,
       * and you standing just short of that section's stone. False with no journey, or when n has no trail. */
      goTo: (n: number, k = 0) => {
        const way = roadOrder(), at = way.indexOf(n), stone = world.trails().find((t) => t.n === n)?.stones[k];
        if (!journey || at < 0 || !stone) return false;
        for (const o of way.slice(0, at)) { for (let i = 0; i < SECTIONS; i++) clearSection(journey, o, i); world.beat(o, false); }
        for (let i = 0; i < k; i++) clearSection(journey, n, i);
        saveJourney(); world.cleared();
        const stood = world.teleport(stone.x + 12, stone.z - 12);
        if (stood) world.face(stone.x, stone.z);
        return stood;
      },
    },
    /** The Book's talks (src/book.ts): `state()` the open moment (its line, replies, the Book's answer once given) and how many wait,
     * `say(beat, ctx)` as if that beat happened, `turn()` the next lead-in page, `answer(id)` a reply (a guest's page gets the host's this way), `close()` reads past the answer,
     * `party({ host, hostName })` (or null) to hold a guest's buttons until the host answers (a real party, `?party=CODE`, sets it itself). */
    book: {
      state: () => ({ open: talking && { id: talking.m.talk.id, recall: talking.m.recall, lead: talking.m.lead, page: talking.page, ask: talking.m.ask, replies: talking.m.talk.replies.map((r) => ({ id: r.id, say: r.say })), said: talking.said, hold: talkHold() }, queued: talks.length, waiting: waiting?.talk.id ?? null, buzzing, told: [...(journey?.told ?? []), ...asides].map((t) => t.line), talk: journey?.talk ?? null }),
      say: (beat: Beat, ctx: Ctx = {}) => { say(beat, ctx); nextTalk(); if (journey && (talking || waiting)) openJournal(true); return talking?.m.talk.id ?? null; },
      /** `beat` as the walk meets it: the Book buzzes, or opens itself. */
      feel: (beat: Beat, ctx: Ctx = {}) => { const had = say(beat, ctx); nextTalk(); return had; },
      turn: () => { if (journey) turnStory(); else if (talking && talking.said === null && talking.page < talking.m.lead.length) { talking.page++; drawTalk(); } return talking?.page ?? 0; },
      answer: (id: string) => replyBook(id, !talkHold().canAnswer),
      close: () => { if (journey) { waiting = null; if (talking && journalOpen) openJournal(false, "journal", true); } talking = null; drawTalk(); nextTalk(); afterTalk(); },
      party: (p: { host: boolean; hostName: string } | null) => { talkParty = p; drawTalk(); },
    },
    /** The three factions behind you (src/factions/engine.ts): `state()` who you met and in what order, the steps done, the flags, each one's
     * reading (now, past, trend, the pressure that makes) and the steps waiting; `posts(n)` the posts manned in region n; `approach(f)` walks
     * up to faction f's waiting step (its hail, question and replies), `reply(id)` answers it (what they say, and their team if it starts the
     * fight), `fought(won)` ends that fight; `hail(postId)` walks up to a post and `postFought(postId, won)` ends its fight. */
    factions: {
      state: () => journey && {
        ...factionsOf(journey), record: questRecord(journey),
        waiting: waitingAll(journey, factionCtx()).map((w) => ({ faction: w.faction, stage: w.stage.id, title: w.stage.title, n: w.stage.n, k: w.stage.k, who: w.stage.who })),
        reading: Object.fromEntries(FACTIONS.map((f) => { const r = reading(journey!.factions?.by[f]); return [f, { ...r, band: bandOf(r.now), pastBand: bandOf(r.past), trendBand: trendOf(r.trend), pressure: pressure(r) }]; })),
      },
      posts: (n = world.pose().region) => (journey ? postsIn(journey, n, factionCtx()).map((p) => ({ id: p.id, faction: p.faction, k: p.post.k, rank: p.rank.title, resting: p.resting })) : []),
      sheet: () => sheet && { who: sheet.who, said: sheet.said, replies: sheet.replies, team: sheet.team },
      figures: () => figures.map((f) => ({ id: f.id, faction: f.faction, quest: !!f.quest, resting: !!f.resting, x: +f.x.toFixed(1), z: +f.z.toFixed(1) })),
      approach: (f: FactionId) => faceStage(f) && sheet,
      reply: (id: string) => answerSheet(id),
      fight: () => fightSheet(),
      close: () => { sheet = null; drawSheet(); },
      fought: (won: boolean) => { const said = journey && facing ? foughtFaction(journey, facing.faction, facing.stage.id, won, factionCtx()) : ""; saveJourney(); return said; },
      hail: (id: string) => { const p = postAt(id); return !!p && facePost(p) && sheet; },
      postFought: (id: string, won: boolean) => { const p = postAt(id); const said = journey && p ? postFought(journey, p, won, factionCtx()) : ""; saveJourney(); return said; },
    },
    /** Who you meet on the road (src/road.ts): `road.state()` what stands where in this region and what you kept, `road.crew(n)` and
     * `road.meet(id)` give one the floor where you are, `road.reply(id)` answers a meeting, `road.fought(n, won)` ends a show. */
    road: {
      state: () => journey && { here: onRoad.map((r) => ({ id: r.id, name: r.name, x: r.x, z: r.z })), crew: journey.road?.crew ?? {}, met: journey.road?.met ?? {}, sheet: sheet && { who: sheet.who, said: sheet.said, replies: sheet.replies, team: sheet.team } },
      crew: (n: number) => { const s = OPINION.shows.find((q) => q.n === n); return !!s && faceCrew(s); },
      meet: (id: string) => { const m = MEETINGS.find((q) => q.id === id); return !!m && faceMeeting(m, world.pose().region, 0); },
      reply: (id: string) => answerSheet(id),
      /** Stands every one of them (`"crew"`: the shows; `"props"`: the meetings) in rows of `wide` ahead of (x, z), for a look; null lets the road back. */
      parade: (what: "crew" | "props" | null, x = 0, z = 0, from = 0, count = 8, wide = 4) => {
        roadAt = what ? Infinity : -1e9;
        const all = what === "crew" ? OPINION.shows.map((s) => ({ id: `crew:${s.n}`, crew: s.vehicle, name: OPINION.name, sub: s.disguise })) : MEETINGS.map((m) => ({ id: m.id, prop: m.prop, name: m.who, sub: "" }));
        const gap = what === "crew" ? 8 : 4;
        onRoad = what ? all.slice(from, from + count).map((r, i) => ({ ...r, x: x + (i % wide - (wide - 1) / 2) * gap, z: z - Math.floor(i / wide) * gap, yaw: 0 })) : [];
        return onRoad.length;
      },
      fought: (n: number, won: boolean) => { const said = journey ? crewFought(journey, n, won) : ""; sheet = null; drawSheet(); saveJourney(); return said; },
    },
    /** The rival ladder (src/ladder.ts): `ladder.state()` who stands here and what is kept, `ladder.face(id)` gives one the floor, `ladder.reply("fight" | "tell")` answers, `ladder.fight()` takes it, `ladder.fought(id, won)` ends a duel. */
    ladder: {
      state: () => journey && { here: figures.filter((f) => f.leader).map((f) => ({ id: f.leader!.id, x: f.x, z: f.z })), kept: journey.ladder ?? {}, sheet: sheet && { who: sheet.who, said: sheet.said, replies: sheet.replies, team: sheet.team } },
      face: (id: string) => { const s = leaderOf(id); return !!s && faceLeader(s); },
      reply: (id: string) => answerSheet(id),
      fight: () => fightSheet(),
      fought: (id: string, won: boolean) => { const s = leaderOf(id), said = journey && s ? rivalSays({ leader: id, team: [], i: 0 }, won) : ""; sheet = null; drawSheet(); return said; },
    },
    /** The pens under the caves (src/under-roads.ts): `pens.state()` who stands in the cave you are down and what is kept, `pens.face(n)` gives its crew (or the Underkin) the floor, `pens.fight()` takes the fight, `pens.fought(n, won)` ends it. */
    pens: {
      state: () => journey && { here: world.cave() ? figures.map((f) => ({ id: f.id, name: f.name, x: f.x, y: f.y, z: f.z })) : [], kept: journey.pens ?? {}, sheet: sheet && { who: sheet.who, said: sheet.said, team: sheet.team } },
      face: (n: number) => { const c = crewOf(n); return !!c && facePen(c); },
      fight: () => fightSheet(),
      fought: (n: number, won: boolean) => { const said = rivalSays({ pen: n, team: [], i: 0 }, won); sheet = null; drawSheet(); return said; },
    },
    /** The evenings (src/evening-desk.ts): `state()` each story, its step and its open spots; `face("portage/two")` walks up to one, `reply(id)` answers, `where(id)` its ground. */
    evenings: { state: evenings.state, face: evenings.face, where: evenings.where, train: evenings.train, hurry: evenings.hurry, reply: (id: string) => answerSheet(id) },
    /** The believers (src/believers.ts): `state()` each group, its camp's fire id and what it last saw (sections cleared,
     * undefined before you meet them) and the visit open now; `sit(id)` sits you at group id's camp as if you walked up. */
    believers: {
      state: () => ({ groups: BELIEVERS.groups.map((g) => ({ id: g.id, n: g.n, name: g.name, camp: campOf(g.id) ?? null, seen: journey?.believers?.[g.id] ?? null })), letters: journey?.letters ?? 0, carrying: carrying(journey), hints: journey ? conventionHints(journey).map((h) => h.line) : [], open: camp }),
      sit: (id: string) => { const fire = campOf(id); return !!fire && sitAtCamp(fire) && camp; },
      close: () => { camp = null; drawCamp(); },
    },
    /** A new game before the pick (#4671): `state()` whether it is on, the open talk's reply held for begin() and the pick
     * page up; `spar()` the Book's five shadow-boxing on that page (#4670): each one's drill now (which stat), where it stands, its sim's tick. */
    opening: {
      state: () => ({ on: !!opening, talk: opening?.talk ?? null, picking: !$("#starters").hidden, chosen: [...chosen] }),
      spar: () => spar?.state() ?? null,
    },
    /** The stadium crowd (src/crowd.ts): `state()` (people, cast, draw calls, clips, what's playing), `show(clip)` the stands up close doing one take,
     * `play(clip | null)` every seat doing it (null: their own, on a cheer), `cheer(0..1)` as if a hit landed. */
    crowd: { state: () => crowdOf(arena)?.state() ?? null, show: (clip: string | null = null) => showCrowd(clip), play: (clip: string | null) => crowdOf(arena)?.play(clip) ?? false, cheer: (n = 1) => crowdOf(arena)?.cheer(n) },
    /** Page `n` (0-3) of the roster standing in a 4 x 4 grid, to judge the art as a set; `detail` 1 or 2 stands the lower-detail baked copies. */
    gallery: (n: number, detail: Detail = 0) => showGallery(n, detail),
    /** The titans' bench (?titan=<id>): `show(id)` opens it on megalodon, leviathan or blue-ox; `bench()` is what is open:
     * `show(id, phase)`, `look(view, near, round, lift)`, `bite(0..1 | null)`, `drive(speed, turn)`, `hold(on)` + `step(dt)`, `state()`. */
    titan: { show: (id: string) => showTitan(id), bench: () => titans },
    /** The open gallery page (its beasts, `focus(id, view)`, `silhouette(on)`), for a harness without WebMCP. */
    shelf: () => shelf,
    /** The bestiary of cards; `false` closes it. Each card's \`data-show\` says which picture is up. */
    cards: (open = true) => showDeck(open),
    roster: () => ROSTER.map((c) => ({ id: c.id, name: c.name, archetype: c.archetype, fields: c.fields, region: c.region })),
    /** What a creature knows now, what it was born knowing, and what it could be taught (move ids). */
    learnset: (id: string) => {
      const c = creature(id), { born, taught: t } = learnset(rosterCreature(id));
      return { knows: c.moves.map((mv) => ({ slot: mv.slot, id: mv.id, name: mv.name, field: mv.field })), born: born.map((mv) => mv.id), taught: t.map((mv) => mv.id) };
    },
    /** Put a creature in a state where it already knows `moveIds` (each in its own slot) for every fight after;
     * `null` forgets everything taught. Returns the move ids it couldn't learn. */
    teach: (id: string, moveIds: string[] | null) => {
      if (!moveIds) { taught.delete(id); return []; }
      let c = creature(id); const refused: string[] = [];
      for (const mv of moveIds) { const next = teach(c, mv); if (next) c = next; else refused.push(mv); }
      taught.set(id, c); drawPicker();
      return refused;
    },
    /** All 64 regions; a built one's id is also a skin for start(). */
    regions: () => REGIONS.map(({ skin, ...r }) => ({ ...r, built: !!skin })),
    /** Tape 1's set (src/saucer.ts): `at(t)` plays it held at second t; `state()` which set is drawn, where each thing stands on screen and what is in focus. */
    saucer: { at: (t: number) => playScene("abduction", 0, t), state: () => tape.state() },
    /** The mythics' films (src/films/): `ids`; `want(id)` builds one's set (true once it can play); `play(id, part, t?)` plays "entrance", "bind" or "loss" when it is up, held at second t; `state()` the set that is up and the shot on; `seen(id, part)`; `forget()` so each plays whole again. */
    films: { ids: STARS, want: (id: Star) => films.want(id), play: async (id: Star, part: Part = "entrance", t?: number, short = false) => await films.want(id) && playScene(`${id}-${part}${short ? "-short" : ""}`, 0, t ?? null), state: films.state, seen: filmsSeen.has, forget: () => localStorage.removeItem("mythic-masters.films") },
    /** The director's scene playing (src/director.ts): `state()` its id, seconds in and what's on screen; `skip()` cuts it short. */
    director: { state: () => ({ beat: director.beat, holding: director.holding, paused: director.paused, ...director.stage }), skip: () => { poke = true; }, cut: () => director.cut(),
      /** Plays a scene by name (SCENES in src/director.ts; none: their names) where you stand; `k` picks a variant. */
      scene: (name?: string, k = 0) => playScene(name, k),
      /** Jumps the scene playing to second t; `pause(true)` holds it there for a screenshot. */
      seek: (t: number) => director.seek(t), pause: (on = true) => { director.paused = on; return on; },
      /** Plays the current fight's foe's intro as if you knew it `known` well with `bound` creatures bound (src/casefile.ts). */
      intro: (known: "new" | "met" | "known" = "known", bound = 0, kind: "keeper" | "mythic" | "wild" = "keeper") => {
        const f = m?.f[1];
        if (!f) return false;
        const id = f.c.id.replace(/^wild-/, ""), g = REGIONS[creature(id).region - 1] ?? REGIONS[0]!;
        return director.play(intro(subject(id, g, { kind, known, bound, place: g.name, sub: `Keeper of ${g.name} · Lv 5` }), f.pos, f.b.height, 0, eyeOn(f)));
      },
      /** Plays the current fight's foe's way in (src/entrances.ts), whole or its short end; the answer is its seconds, or 0. `entrances()` lists who has one. */
      entrance: (short = false) => { director.cut(); const f = m?.f[foeOf(m, mine)]; return f && rollEntrance(short) ? entranceSeconds(f.c.id) : 0; }, entrances: () => Object.keys(ENTRANCES), /** Both fighters' models are on. */ dressed: () => puppets.every(Boolean),
      /** The scenes you've seen to their end, to watch again; `recall(id)` plays one (`t`: held at that second). */
      memories: () => memories.list(), recall: (id: string, t?: number) => recall(id, t ?? null),
      /** Plays the reveal of binding the foe as the `bound`-th creature (src/casefile.ts). */
      identified: (bound = 3) => { const f = m?.f[1]; return !!f && director.play(identified(f.c.id, f.c.name, bound, { ...f.pos }, f.b.height, false, eyeOn(f))); } },
  },
});

// The page's commands outside the gallery (which adds its own beast_ and gallery_ ones, gallery-agent.ts): WebMCP tools
// for an agent in the browser, window.__commands for a harness, the Cmd/Ctrl+K palette for a person. No corner button:
// the world map and the touch buttons hold the bottom-right.
const numArg = (a: unknown, k: string) => { const v = arg(a, k); return typeof v === "number" && Number.isFinite(v) ? v : undefined; };
const idArg = (a: unknown, k: string) => {
  const v = arg(a, k), c = ROSTER.find((r) => r.id === v);
  if (!c) throw new Error(`no creature "${String(v)}": mm_roster lists them`);
  return c.id;
};
addCommands([
  // The title page's words, the "?" key lines under the picker and on the world map, the touch buttons' labels and the coach card's steps.
  howToPlay("mm", () => ({
    goal: `${LANDING.title.subtitle}\n${LANDING.title.tagline}`,
    desktop: [wordsOf($("#fightKeys")), wordsOf($("#worldKeys"))].filter(Boolean).join("\n"),
    phone: `Drag on the left half to move. The buttons on the right: ${TOUCH_BUTTONS.map((b) => b.label).join(", ")}.`,
    first: `${LANDING.title.newJourney}. ${LANDING.starters.says} ${LANDING.starters.after}`,
    steps: coach.steps(),
  })),
  { name: "mm_state", title: "Look at the fight", group: "Fight", description: "The fight on screen: tick, over, winner, each fighter's hp, launch, stamina, energy, state and position; and the world trip it is, if any. { fight: null } when none is on.",
    annotations: { readOnlyHint: true }, execute: () => ({ fight: fightState(), trip: tripState() }) },
  { name: "mm_roster", title: "List the creatures", group: "Fight", palette: false, description: "Every creature: id, name, archetype, fields and home region.",
    annotations: { readOnlyHint: true }, execute: () => ROSTER.map((c) => ({ id: c.id, name: c.name, archetype: c.archetype, fields: c.fields, region: c.region })) },
  { name: "mm_regions", title: "List the regions", group: "World", palette: false, description: "All 64 regions; a built one's id is also an arena skin for mm_fight.",
    annotations: { readOnlyHint: true }, execute: () => REGIONS.map(({ skin, ...r }) => ({ ...r, built: !!skin })) },
  { name: "mm_fight", palette: false, title: "Start a versus fight", group: "Fight", description: "A one-off fight between creatures a (yours) and b (ids from mm_roster), in arena skin (default stadium); watch: true lets a bot play your side. Leaves any world trip.",
    inputSchema: { type: "object", properties: { a: { type: "string" }, b: { type: "string" }, skin: { type: "string" }, watch: { type: "boolean" } }, required: ["a", "b"] },
    execute: (x) => {
      const skin = arg(x, "skin") ?? "stadium";
      if (typeof skin !== "string" || !ALL_SKINS[skin]) throw new Error(`no arena skin "${String(skin)}": ${Object.keys(ALL_SKINS).slice(0, 8).join(", ")}, ...`);
      start(idArg(x, "a"), idArg(x, "b"), skin, arg(x, "watch") === true);
      return fightState();
    } },
  { name: "mm_hold", title: "Hold keys", group: "Fight", palette: false, description: "Hold these key codes or action ids (\"KeyW\", \"forward\", \"light\") in place of the keyboard until the next call; an empty list or null gives the keyboard back.",
    inputSchema: { type: "object", properties: { codes: { type: "array", items: { type: "string" } } } },
    execute: (x) => {
      const v = arg(x, "codes"), codes = Array.isArray(v) ? v.filter((c): c is string => typeof c === "string") : [];
      held = codes.length ? new Set(codes.map((c) => actionOf(c) || c)) : null;
      return { held: held ? [...held] : null };
    } },
  { name: "mm_camera", title: "Swap the fight camera", group: "Fight", description: "\"lock\" stands behind you, \"side\" side-on to both (to judge a move). Left out, it swaps.",
    inputSchema: { type: "object", properties: { mode: { type: "string", enum: ["lock", "side"] } } },
    execute: (x) => { const v = arg(x, "mode"); camMode = v === "lock" || v === "side" ? v : camMode === "lock" ? "side" : "lock"; return { camera: camMode }; } },
  { name: "mm_hud", title: "Fight HUD skins", group: "Fight", ask: "skin id or number", description: "Wear a fight HUD skin by id or index; with none, lists them and names the one showing.",
    inputSchema: { type: "object", properties: { id: { type: "string" } } },
    execute: (x) => { const v = arg(x, "id"); if ((typeof v === "string" && v) || typeof v === "number") { if (!useSkin(String(v))) throw new Error(`no HUD skin "${String(v)}"`); } return { now: skinNow().id, skins: HUD_SKINS.map((s) => ({ id: s.id, name: s.name })) }; } },
  { name: "mm_scene", title: "Play a scene", group: "World", ask: "scene name", description: `Play one of the director's scenes where you stand, to look at it: ${Object.keys(SCENES).join(", ")}. k picks a variant; at (seconds) jumps in and holds that frame. With no name, lists them.`,
    inputSchema: { type: "object", properties: { name: { type: "string", enum: Object.keys(SCENES) }, k: { type: "number" }, at: { type: "number" } } },
    execute: (x) => {
      const name = arg(x, "name"), at = numArg(x, "at");
      if (name === undefined) return { scenes: Object.keys(SCENES) };
      if (typeof name !== "string" || !playScene(name, numArg(x, "k") ?? 0, at ?? null)) throw new Error(`no scene "${String(name)}": ${Object.keys(SCENES).join(", ")}`);
      return { beat: director.beat, paused: director.paused };
    } },
  { name: "mm_skip", title: "Skip the scene", group: "Fight", keys: "any key", description: "Cut the director's scene playing (an intro, a tape) short.", execute: () => { poke = true; } },
  { name: "mm_bind", title: "Bind the foe", group: "Journey", description: "In a world fight, spend ink to try binding the foe; it takes once it is worn down. Answers with what happened.",
    execute: () => { if (!trip) throw new Error("only in a world fight"); tryBind(); return { note: m ? inkWord(m) : bindNote, over: !!m?.over, ink: trip?.ink ?? 0 }; } },
  { name: "mm_title", title: "Go to the title", group: "World", description: "The title screen: continue, a new journey, versus.", execute: () => showTitle() },
  { name: "mm_world", title: "Enter the world", group: "World", description: "Into the open world with your journey's line-up (the starters' pick when there is no journey yet).", execute: () => { enterWorld(); return journey ? world.state() : { choosing: true }; } },
  { name: "mm_where", title: "Where am I", group: "World", description: "In the world: your region, position, what is explored, beaten, open and rising, and the places round you.",
    annotations: { readOnlyHint: true }, execute: () => world.state() },
  { name: "mm_travel", title: "Travel to a region", group: "World", ask: "region number", description: "Travel to an open region n's arena (mm_where says what is open).",
    inputSchema: { type: "object", properties: { region: { type: "number" } }, required: ["region"] },
    execute: (x) => { const n = numArg(x, "region"); if (n === undefined) throw new Error("region: a number"); world.travel(n); return world.state(); } },
  { name: "mm_teleport", title: "Teleport", group: "World", palette: false, description: "Stand at world x, z if that ground is open; answers with whether it was.",
    inputSchema: { type: "object", properties: { x: { type: "number" }, z: { type: "number" } }, required: ["x", "z"] },
    execute: (x) => { const px = numArg(x, "x"), pz = numArg(x, "z"); if (px === undefined || pz === undefined) throw new Error("x and z: numbers"); return { moved: world.teleport(px, pz), at: world.state() }; } },
  { name: "mm_titan", title: "Summon a titan", group: "World", ask: "blue-ox, megalodon or leviathan", description: "Bring a titan up near you now: blue-ox anywhere on land, megalodon or leviathan with the sea within 900 m. Run, or it takes you and you wake at your last fire.",
    inputSchema: { type: "object", properties: { id: { type: "string", enum: TITANS.map((t) => t.id) } }, required: ["id"] },
    execute: (x) => { const id = String(arg(x, "id")); if (!TITANS.some((t) => t.id === id)) throw new Error(`no titan "${id}": ${TITANS.map((t) => t.id).join(", ")}`); if (!world.titans.summon(id)) throw new Error("it can't come here: go outside, and to the coast for one that swims"); return world.titans.state(); } },
  { name: "mm_world_reset", title: "Reset the world", group: "World", description: "Forget every region beaten, explored and visited, and go back to region 1.",
    annotations: { destructiveHint: true }, execute: () => { world.reset(); return world.state(); } },
  { name: "mm_journey", title: "Look at the journey", group: "Journey", description: "The line-up, journal, sections cleared and pages; null when there is no journey yet.",
    annotations: { readOnlyHint: true }, execute: () => journey },
  { name: "mm_journey_begin", palette: false, title: "Begin a new journey", group: "Journey", description: `Burn the journey there is and set out with ${PICKS} starters (the first leads): ${STARTERS.join(", ")}.`,
    annotations: { destructiveHint: true }, inputSchema: { type: "object", properties: { starters: { type: "array", items: { type: "string", enum: [...STARTERS] } } }, required: ["starters"] },
    execute: (x) => {
      const v = arg(x, "starters"), picks = Array.isArray(v) ? v.flatMap((p) => STARTERS.filter((s) => s === p)) : [];
      if (picks.length !== PICKS || new Set(picks).size !== PICKS) throw new Error(`starters: ${PICKS} different ones of ${STARTERS.join(", ")}`);
      if (!begin(picks)) throw new Error("couldn't start that journey");
      return journey;
    } },
  { name: "mm_journal", title: "Open or close the journal", group: "Journey", description: "Toggle the journal; open: true or false to set it.",
    inputSchema: { type: "object", properties: { open: { type: "boolean" } } },
    execute: (x) => { const v = arg(x, "open"); openJournal(typeof v === "boolean" ? v : undefined); } },
  { name: "mm_cards", title: "Open the bestiary cards", group: "Journey", description: "The bestiary of cards; open: false closes it.",
    inputSchema: { type: "object", properties: { open: { type: "boolean" } } }, execute: (x) => { showDeck(arg(x, "open") !== false); } },
  { ...creditsCommand("baked/credits.json", "mm"), group: "Journey" },
]);
mountPalette();
