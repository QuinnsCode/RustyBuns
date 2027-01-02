// Qollab Studio's jam room (/jam.html): walk in as your avatar, sit at an instrument and play the sesh's FM DAW track
// for it with your computer keys or a MIDI keyboard, so everyone in the sesh hears it. Over the shoulder while you
// walk, first person when you sit, V either way. Your body, seat and notes go on the sesh's live line; the room
// (src/studio/rooms/) is data. ?room=<sesh> (or /jam.html opened from a sesh) is the sesh you jam in; ?studio=<id> is the
// room (?studio=yours is the one you built in /rooms.html).
// With no room it's the front door (door.ts): sign in with eqosys, your character, Make a room, your rooms. An invite link
// takes a friend through the same sign-in and back into the room, wearing the character kept on their eqosys account.
import "../brand.css";
import "./fonts.css";
import "../room/studio.css";
import "./door.css";
import * as THREE from "three";
import { DEFAULTS, loadPad, mountControls, type Settings } from "@rustybuns/game-controls";
import { clamp, lerp } from "@rustybuns/util";
import { defaultAvatar, drawAvatar, type Avatar } from "@rustybuns/util/avatar";
import { eqosys, hub, type HubView } from "@rustybuns/util/eqosys";
import { APP, EQOSYS, SIGN_IN_FROM, eqosysAvatar, eqosysKept, saveEqosysAvatar } from "../account.ts";
import { EMPTY, mountYou, type Section } from "../you-menu.ts";
import { joinOnce, pickedDone, pickedFor } from "../join-flow.ts";
import { loadYou, setYou, youOnAccount } from "../you-keep.ts";
import { homeFirst } from "../you.ts";
import { homeStar, homeStudio, withStar } from "../home-star.ts";
import { pokePower, powerNow, powerState, setText } from "../power-watch.ts";
import { characterDialog } from "./character.ts";
import { FOLLOW_MS, invitedWords, LiveParty, partyFollow, partyFrom } from "./party.ts";
import { getJson } from "@rustybuns/util/http";
import { invitedBy } from "@rustybuns/util/lobby";
import { FIRST_STUDIO } from "./door.ts";
import { endWait, keepDoor, NO_ROOMS, waiting } from "./door-wait.ts";
import type { Session } from "../tiers.ts";
import { doorWords, turnedAway, follow, friendOrder, fromLink, inviteLink, inviteNote, invitesIn, loadRecent, remember, roomId, saveRecent, studios } from "./door.ts";
import { sideways } from "./picker.ts";
import { mountSettings, row, studioLine } from "./settings.ts";
import type { BuildMode } from "./build-mode.ts";
import { cardTabs } from "./card-tabs.ts";
import { apply, loopBeats, roomGain, TOPS, type Live, type Op, type Project, type Tops } from "../project.ts";
import { newProject } from "../presets.ts";
import { guitarRig } from "../amp/stack-rig.ts";
import type { StackDevice } from "../stack.ts";
import { setupsNow, watchSetups } from "../ui/setups.ts";
import { pageAudio, pageRack } from "../ui/wam.ts";
import { pageStacks, type StackPump } from "../ui/stack-pump.ts";
import ampWorkletUrl from "../amp/worklet.ts?worker&url";
import { AudioOut, CALL_SENDS, START_DB, dbToGain } from "../ui/audio.ts";
import { startMidi } from "../ui/input.ts";
import { DeskFeed, loadMsg, type HeardPlayer } from "../ui/load.ts";
import { AUXES, callStrip, callStrips, playerId } from "../mixer.ts";
import { consoleDesk, type ConsoleFeed } from "./console-desk.ts";
import { controlRoom } from "./control-room.ts";
import { boothOf } from "./booth-ears.ts";
import { auxGear } from "../room/room.ts";
import { GearScene } from "../room/gear-scene.ts";
import { GearHands } from "./gear-hands.ts";
import { WallLine, moduleButtons } from "../room/wall-page.ts";
import { gearPlace } from "./gear-wall.ts";
import { Band } from "./band.ts";
import { LISTENS, type Listen } from "../clock.ts";
import { TakeShelf, clipsOf, encodeTake } from "../take.ts";
import { Recorder } from "./take-rec.ts";
import { NoteTape, dawHref, recordStart, takeOps } from "./jam-take.ts";
import { mountTakeBar } from "./jam-take-bar.ts";
import { mountStrip } from "./daw-strip.tsx";
import { b64url } from "@rustybuns/util/bytes";
import { OpusOut, webOpus, type MakeEncoder } from "./opus.ts";
import { FarSound } from "./plugin-line.ts";
import { brickWall, peerCeilingSetting } from "./limiter.ts";
import { openInput, type CardInput } from "../sound-card.ts";
import { connect, roomName, savedCode, saveCode, type Net, type NetStatus } from "../ui/net.ts";
import { localMe, myKey, saveLook, savedLook } from "../ui/me.ts";
import { type Answer, BODY_HZ, DRUM_KEYS, SIT_REACH, sitter, blendShot, body, cameraPose, orbitPose, SWEEP, type Sweep, sweepOf, sweepPose, gone, hear, hop, keyNote, nearSpot, newJam, sit, snapshot, spotOf, stand, step, toggleCam, trackFor, walkOthers, walkTo } from "./jam.ts";
import { trips } from "./marks.ts";
import { eventTools } from "./event-tools.ts";
import { figure, handsOn, type Figure } from "./figure.ts";
import type { Aim } from "./fingers.ts";
import { floorAt, keysReach, stagesOf, thingBox, wallPieces, type Spot, type StudioDef } from "./room.ts";
import { VenueSplat } from "./venue-splat.ts";
import { SYSTEMS, system } from "@rustybuns/gear";
import { ROOMS, LIVE_ROOM } from "./rooms/index.ts";
import { fromBuilt, yours, Studio } from "./builder.ts";
import { addCommands, buttonCommand } from "@rustybuns/util/commands";
import { lookBack, may, studioTools, syncRoom, type Player, type Rights } from "./agent.ts";
import { MADE_THING, madeSpot, place, roomWith } from "./instrument.ts";
import { ADDABLE_IDS, ADDABLES, SETUP_THING, addableNamed, firstForm, formsOf, FORMS, MAX_LIFT, tooMuch, type PlacedSetup, type Added, type AddableId, type Form, type ScreenVideo } from "./addables.ts";
import { VideoScreens, mountVideoPanel, sourceOf, toggled } from "./video-screen.ts";
import { addedThing, dropAdded, screenMiddle } from "./added-3d.ts";
import { mountAddCard, mountAddPanel } from "./add-panel.ts";
import { mountArrange, type Arrange } from "./arrange.ts";
import { copied, posed, poseOf, settle, stepsOf, undone, type Bounds, type Step } from "./arrange-plan.ts";
import { bassReach, bassSynth, keysKind, keysSynth, madeKind, seedOf } from "./gear-models.ts";
import { mountSeatBar, type SeatState } from "./seat-bar.ts";
import { designDesk } from "./design-desk.ts";
import { designList } from "./design-list.ts";
import { changeLayoutHref } from "./design-back.ts";
import { heardDesigns, type Design } from "./designs.ts";
import { myDesigns } from "./my-designs.ts";
import { seshBuiltKey } from "./setup.ts";
import { DESK_REACH, deskPlace } from "./design-place.ts";
import { BoardRig, newBoard } from "../amp/board-rig.ts";
import { baleSeat } from "./bales.ts";
import { KEYS_VOICES, voiceKind, withKeysVoice } from "./keys-voice.ts";
import { POLY_KINDS, type PolyKind } from "@rustybuns/models/polysynth";
import { monoSteal, withMonoBass } from "./mono-bass.ts";
import { Overlay, bendEvent, keyMap } from "./overlay.ts";
import { mountKeyMode } from "../key-mode.ts";
import { TouchControls, touchScreen } from "./touch.ts";
import { RUN_PAD, runHeld, stickRuns } from "./walk.ts";
import { facing, muteRoom, mutePeer, noMutes, sounds } from "./mute.ts";
import { heard as heardAt, loadLevels, peerLevel, saveLevels, setPeer } from "./levels.ts";
import { floorCans, isMuted, leaders, playTracks, type Can, type GrantServer } from "../grants.ts";
import { mayHere } from "../guest-list.ts";
import { HOUSE_LIGHTS, LEVEL_GAIN, type StageLights } from "./stage-lights.ts";
import { arr, bool, check, num, obj, oneOf, opt, str } from "@rustybuns/util/guard";
import { mayCue, runs as runsDecks, Spin, type SpinServer } from "../spin.ts";
import { spinCard } from "./spin-card.ts";
import { handsUp, marks, words, type Marks } from "./hands.ts";
import { permSvg, type PermIcon } from "../perms.ts";
import { badge, dropBadge } from "./badge.ts";
import { prop, chaseSteps, tickProps } from "./props.ts";
import { cotton, drape, tabletop, tapestry } from "./tapestry.ts";
import { doorways } from "./doors.ts";
import { dress, loadGraphics, loadQuality, metreUV, paintFor, runningLook, saveGraphics, surface, useKit, wallSurface, type Look, type Quality } from "./look.ts";
import { preset, PRESETS, stepWords, type Graphics } from "./graphics.ts";
import { graphicsCommands, renderGraphics, watchPicture } from "./graphics-panel.ts";
import { mountShell } from "../shell.ts";
import { clockShows, curateStudio } from "./curate.ts";
import { appLink } from "../menu-apps.ts";
import { mountPlugIn, type Plug } from "./plug-in.ts";
import { openSoundCard } from "../sound-card-panel.ts";
import { gearKit, gearKitLook } from "./gear-kit.ts";
import { Keys, Kit, lowC, partOf, type Part } from "./played.ts";
import { drumKit } from "@rustybuns/models/drums";
import { GuitarLine, askIce } from "./guitar-line.ts";
import { openRack } from "../rack/open.ts";
import { fadeSlice, mountTune, stageMix, stageSpl } from "./hear.ts";
import { mountChat } from "./chat-box.ts";
import { mountSocial } from "./social.ts";
import type { ToWorklet } from "../engine/messages.ts";
import { lostWords, PaLine } from "./pa-line.ts";
import { paBoxes, PaRoom, roomCrossover, paSpeakers, rigStacks, roomLevel, roomRig, stagePas, withRig } from "./pa-room.ts";
import { crossoverCommands, crossoverState, resetCrossover, setCrossover, type CrossoverDeps } from "./crossover-commands.ts";
import { crossoverPanel } from "@rustybuns/gear/crossover-panel";
import { CROSSOVER_STEPS } from "@rustybuns/gear/crossover-lesson";
import { playWalkSet } from "./walk-set.ts";
import { stageModel } from "./stage-model.ts";
import { placedModel } from "./model-files.ts";
import { NightAir } from "./night-air.ts";
import { turnWheels } from "@rustybuns/models/monosynth";
import { crowdFront, Dancers } from "./dancers.ts";
import { RoomTubes } from "../dj/room-tube.ts";
import { echoOf, inputAt, inputTrack, lagWords, type Input, type Lag, boardSettings } from "../guitar.ts";
import { mountLane } from "./lane.tsx";
import { mountHelp } from "./help.ts";
import { mountLearningMode } from "./learning-mode.ts";
import { mountLessonCard } from "./lesson-card.ts";
import { roomGuide } from "./lesson-guide.ts";
import { GuideCam } from "../room/guide-cam.ts";
import { type Mark, LESSON_GEAR, LESSONS, Lessons, bringsKit, markAt } from "./lessons.ts";
import { mountRoomStates, padCard } from "../room-states.ts";
import { classOf, lessonLine } from "./class.ts";
import { mountClassCard } from "./class-card.ts";
import { keysTable } from "./actions.ts";
import { TABS, type LaneModel, type Seat, type Tab } from "./lane-model.ts";
import { mountDesk } from "./desk-panel.ts";
import { mountSources, type Input as LiveInput } from "./source-apps.ts";
import { sourceModel } from "./source-models.ts";
import { sourceAt, sourceChannels, SOURCES, type SourceId } from "./sources.ts";
import { mountDecks, type DecksPanel, type Dj } from "../dj/panel.ts";
import { Booth, farView, waveFrom, type DeckView } from "../dj/booth.ts";
import type { Side } from "../dj/engine.ts";
import { BoothGear } from "./booth-3d.ts";
import { clubStack, openAir, paStack, subCones } from "./open-air.ts";
import { LanternsHere } from "./lanterns.ts";
import { Dust } from "./dust.ts";
import { gear as gearModel } from "@rustybuns/models/gear";
import { SKIN } from "../guest-list.ts";
import { mountShow } from "./show.ts";
import { scopeLine } from "../scope-line.ts";
import { icon } from "../amp/icons.ts";
import { fixtureOf } from "../control/fixtures.ts";
import { masterOp } from "../remote/remote.ts";
import { keepScheme } from "../scheme-client.ts";

const CONTROLS = "qollab-studio:controls";
const $ = (id: string) => { const e = document.getElementById(id); if (!e) throw new Error(`#${id} is missing`); return e; };

/** The room this page is in, from its link; null on the front door. */
const here = fromLink(location.search);
const pick = here?.studio ?? "";
// "yours" in a sesh is the room its leader built and sent with the move (kept here by sesh), else the one this browser built
function seshBuilt(): StudioDef | null {
  if (!here) return null;
  try { const s = localStorage.getItem(seshBuiltKey(here.room)); return s ? check(Studio, JSON.parse(s)) : null; } catch { return null; }
}
// a harness's builtLink (qrooms.enter()) brings its room along in the link, ahead of the sesh's and this browser's
const picked = (pick === "yours" ? fromBuilt(location.search) ?? seshBuilt() ?? yours() : ROOMS[pick]) ?? LIVE_ROOM;
// ?rig= tries another of the open-air rigs (@rustybuns/gear systems.ts) on the same sand: the boxes and their sound
const rigAsked = new URLSearchParams(location.search).get("rig");
// ?keys= tries another family at the keys seat (wood-poly, fm-slab, drawbar, tine-ep, combo, strings); the spot's id picks one otherwise
const keysAsked = POLY_KINDS.find((k) => k === new URLSearchParams(location.search).get("keys"));
// ?tops= stands the rig's tops on the subs, a pole or their own stands (the sesh's pick, the owner's Setup tab)
const topsAsked = TOPS.find((t) => t === new URLSearchParams(location.search).get("tops"));
const def: StudioDef = withRig(picked, rigAsked ? system(rigAsked).id : null, topsAsked);
const jam = newJam(def);
const eq = eqosys({ app: APP, url: EQOSYS, from: SIGN_IN_FROM, prefix: "qollab-studio", skin: SKIN });
// Back from eqosys? Read before anything else waits: in the small sign-in window this hands the code to the room that
// opened it and closes, before the room would start loading in there too. The door picks up the answer (below).
const signInBack = eq.finishSignIn();
// The kept sign-in comes back from IndexedDB (and renews) before the page reads who you are.
await eq.ready;
const signedIn = () => !!eq.login();
/** A fresh token for /ws, or null: a guest (signed out, or a page eqosys won't send anyone back to). */
const token = () => { const l = eq.login(); return l && eq.fresh(l, 5_000) ? l.token : null; };
// your colour scheme (src/scheme.ts): the lanes' track colours and the house tokens
keepScheme({ token });
// your own settings, on your account when signed in (../you-menu.ts): its chip sits top right
const you = mountYou({ token, ready: eq.ready, name: () => eq.login()?.name || localMe().name });
const name = eq.login()?.name || localMe().name || "Someone";
let look: Avatar = savedLook(name);
/** Where your look came from: your eqosys account once it answers, else this browser's. */
let lookFrom: "eqosys" | "local" = "local";
{
  const l = eq.login();
  if (l) void eqosysAvatar(eq.eqosysUrl(), l.token).then((a) => { if (!a) return; look = a; lookFrom = "eqosys"; wear(); door(); });
}
/** Your character, a dialog over the room (character.ts, #5819): the one kept on eqosys with your token, or a guest's in this browser. */
const character = characterDialog({
  load: async () => { const l = eq.login(); return l ? eqosysKept(eq.eqosysUrl(), l.token) : { avatar: look, saved: true }; },
  save: async (a) => {
    const l = eq.login();
    if (!l) { saveLook(a); return { avatar: a, saved: true }; }
    const r = await saveEqosysAvatar(eq.eqosysUrl(), l.token, a);
    if (r) lookFrom = "eqosys";
    return r;
  },
  wear: (a) => { look = a; wear(); door(); },
});
// the shared bar (shell.ts), see-through over the room, folded into its logo menu (#7512). Your own
// settings (the room mute in Sound, the key bindings in Controls) are in You, top right. Its search is the page's Cmd+K.
const qs = mountShell({ page: here ? "studio" : "lobby", see: true, slim: true, search: "Sit, stand, graphics…", menu: { plates: true, ...(here ? { room: here.name || def.name } : {}), keys: () => help.open() } });
qs.menu.onToggle((open) => { if (open) { releaseAll(); document.exitPointerLock?.(); } });
/** The studio screen, curated (curate.ts): made once the room's own buttons are, in a room (not the lobby). */
let curated: ReturnType<typeof curateStudio> | null = null;
// seated, whether the letters are the instrument's notes or the room's shortcuts (record, decks, hand up): key-mode.ts
const letters = mountKeyMode({ into: qs.slot("faces"), changed: () => releaseAll(), keys: () => overlay.toggle() });
letters.show(false);

let phase: "menu" | "play" = "menu";
/** The room card's Look around is on, and its path round this room (lookAround). */
let sweeping = false, sweepPath: Sweep | null = null;
let ctl: Settings = DEFAULTS;
let flash = { text: "", until: 0 };
let octave = 0;
let status: NetStatus = { state: "connecting", peers: 0 };
/** Online, the room's tier as the World last said it (src/tiers.ts): its seats and when it closes. */
let session: Session | null = null;
/** The room's line in a word, quiet: a drop isn't a stop, the music here plays on while the socket finds its way back. */
const netWords = (s: NetStatus) => s.state === "online" ? `${s.peers} in the sesh` : s.state === "offline" ? "Reconnecting, the music plays on" : s.state === "connecting" ? "Connecting" : "Not let in";
// the keys track sounds like the instrument at the keys seat (keys-voice.ts)
// (the seat that plays the keys track: a room's violins or brass seats play their own)
const keysSpot = def.spots.find((s) => s.kind === "keys" && !s.made && (s.id === "keys" || /keys/i.test(s.track ?? ""))) ?? def.spots.find((s) => s.kind === "keys" && !s.made);
let project: Project = withKeysVoice(withMonoBass(newProject(), def.bass), keysSpot ? keysKind(keysSpot, keysAsked, def.keys) : null);
const keys = new Set<string>();
const pad = loadPad(CONTROLS, [{ id: "sit", label: "Sit / stand up", button: 0 }, { id: "cam", label: "Camera", button: 3 }, { id: "show", label: "Show me: a lesson's next step", button: 2 }, { id: "rec", label: "Jam / Record", button: 9 }, ...RUN_PAD]);

// ---- the scene ----
const canvas = $("stage");
if (!(canvas instanceof HTMLCanvasElement)) throw new Error("#stage is not a canvas");
// no multisampling at low: in software GL (a weak laptop, CI) it is four times the pixels on every frame (#5922)
const renderer = new THREE.WebGLRenderer({ canvas, antialias: loadQuality() === "high" });
paintFor(renderer);
renderer.setPixelRatio(Math.min(2, devicePixelRatio));
const scene = new THREE.Scene();
// a lens about a phone's main camera: wide enough to see the room, not so wide its corners stretch (the light: look.ts)
// a big arena (the Stage Builder's, up to 200 by 150 m) sees across itself; open-air.ts sets its own
const camera = new THREE.PerspectiveCamera(56, 1, 0.05, Math.max(80, Math.hypot(def.size.w, def.size.d)));
camera.rotation.order = "YXZ";
const std = (c: string, o: Partial<THREE.MeshStandardMaterialParameters> = {}) => new THREE.MeshStandardMaterial({ color: c, roughness: 0.85, ...o });
function buildRoom() {
  boothGear.clear();
  const { w, d, h } = def.size;
  const made = def.materials ?? { floor: "floorboards", ceiling: "drywall", walls: { back: "drywall", right: "drywall", front: "drywall", left: "drywall" } };
  const floor = new THREE.Mesh(metreUV(new THREE.PlaneGeometry(w, d)), surface(made.floor, def.colors.floor));
  floor.rotation.x = -Math.PI / 2;
  const ceil = new THREE.Mesh(metreUV(new THREE.PlaneGeometry(w, d)), surface(made.ceiling, def.colors.ceiling));
  ceil.rotation.x = Math.PI / 2; ceil.position.y = h;
  // out under the sky (open-air.ts draws the ground to the horizon): no floor, ceiling or outside walls here
  // a captured venue (venue-splat.ts) is its own floor, ceiling and outside walls
  const shell = !def.outdoor && !def.venue;
  if (shell) scene.add(floor, ceil);
  // a room with decks but no PA of its own gets a stack either side of the DJ table (pa-room.ts); open air draws its own
  // indoors, the stacks the builder placed (the room's own pa) in its rig, else a club's sub-and-top either side of the
  // decks (out of doors the rig is open-air.ts's)
  if (!def.outdoor && def.pa?.stacks.length) for (const st of rigStacks(def)) scene.add(paStack(st, undefined, roomRig(def).stack));
  else if (!def.outdoor) for (const sp of paSpeakers(def)) scene.add(clubStack(sp.at, sp.yaw));
  const outside = [{ from: [-w / 2, -d / 2], to: [w / 2, -d / 2] }, { from: [w / 2, -d / 2], to: [w / 2, d / 2] }, { from: [w / 2, d / 2], to: [-w / 2, d / 2] }, { from: [-w / 2, d / 2], to: [-w / 2, -d / 2] }] as const;
  const glass = surface("glass", "#9fc6d8"), trim = surface("wood", def.colors.trim), sides = ["back", "right", "front", "left"] as const;
  for (const wall of [...(shell ? outside : []).map((x, i) => ({ from: [...x.from] as [number, number], to: [...x.to] as [number, number], material: made.walls[sides[i]] })), ...def.walls]) {
    const wallMat = surface(wallSurface(wall.material ?? "drywall"), wall.material ? undefined : def.colors.walls);
    for (const p of wallPieces(wall, 0.12)) {
      const isGlass = "glass" in wall && wall.glass;
      const m = new THREE.Mesh(metreUV(new THREE.BoxGeometry(p.hw * 2, isGlass ? h - 1.1 : h, p.hd * 2)), isGlass ? glass : wallMat);
      m.position.set(p.cx, isGlass ? 0.9 + (h - 1.1) / 2 : h / 2, p.cz);
      m.rotation.y = p.turn;
      scene.add(m);
      if (isGlass) {
        // a solid wall under the window, a trim along its sill
        const sill = new THREE.Mesh(metreUV(new THREE.BoxGeometry(p.hw * 2, 0.9, p.hd * 2 + 0.02)), wallMat);
        sill.position.set(p.cx, 0.45, p.cz); sill.rotation.y = p.turn;
        const t = new THREE.Mesh(metreUV(new THREE.BoxGeometry(p.hw * 2, 0.04, p.hd * 2 + 0.08)), trim);
        t.position.set(p.cx, 0.9, p.cz); t.rotation.y = p.turn;
        scene.add(sill, t);
      }
    }
  }
  // every doorway in a drawn wall: the wall over it, a casing, and a studio door standing open (doors.ts)
  scene.add(doorways(def, h, { wallOf: (wl) => surface(wallSurface(wl.material ?? "drywall"), wl.material ? undefined : def.colors.walls), casing: surface("wood", def.colors.trim), leaf: surface("wood", "#6e5034"), lever: surface("metal", "#b9bcc0"), glass }));
  // the Stage Builder's stages (#6053, #6622), as they were placed
  for (const st of stagesOf(def)) scene.add(stageModel(st));
  // models brought in from files (model-files.ts), where the Stage Builder set them
  for (const m of def.models ?? []) scene.add(placedModel(m));
  // a seat on a riser stands on its deck, and so does what's played there
  for (const s of def.spots) { const t = thing(s); t.position.y = floorAt(def, s.at[0], s.at[1]); scene.add(t); }
  // the control room behind the glass: soffits with the main monitors, dark wood, a cloud and bass traps (control-room.ts)
  const cr = shell ? controlRoom(def, controlBooth, surface) : null;
  if (cr) scene.add(cr);
  for (const p of def.props ?? []) { const o = prop(p, surface); scene.add(o); if (o.userData.tick) moving.push(o); }
  // the gear wall (gear-wall.ts): the sesh's rack, pedal wall and gear, in the gear room's frame where the studio stands it
  const g = gearPlace(def);
  gearScene.group.position.set(g.at[0], 0, g.at[1]);
  gearScene.group.rotation.y = g.yaw;
  scene.add(gearScene.group);
}
const gearScene = new GearScene();
/** The DJ table's decks as things you touch, and what's on them (src/studio/booth-3d.ts). */
const boothGear = new BoothGear();
/** The booth: the decks other DJs in the room have on (src/dj/booth.ts), heard before the decks panel is up too. */
const booth = new Booth();
/** Someone's YouTube deck, played in a hidden player here on the room's clock (src/dj/room-tube.ts): the PA can't carry it. */
const roomTubes = new RoomTubes();
/** Each stage's PA, the main one first (pa-room.ts stagePas): one in a room with one stage or none. The sesh's set
 *  plays on the main one; out on grounds with several, the walk-through plays each its own test set (#6622). */
const stagesPa = stagePas(def);
const tubeSpeakers = paSpeakers(stagesPa[0]!);
const stageSpeakers = stagesPa.map(paSpeakers);
/** Tuned in to a stage (hear.ts): its set heard as from its floor's middle, wherever you stand, and the others silent. */
const tune = mountTune(stageSpeakers);
/** Out of tune on grounds with several stages, each stage's share of what you hear by its level where you stand (#7574). */
let mixAt = { x: Infinity, z: Infinity, shares: stagesPa.map(() => 1) };
/** Each stage's share at `me`: worked out again once you've moved half a metre, so standing still costs nothing. */
function stageShares(me: { x: number; z: number }): number[] {
  if (stagesPa.length < 2 || tune.on() !== null) return stagesPa.map(() => 1);
  if (Math.hypot(me.x - mixAt.x, me.z - mixAt.z) >= 0.5) mixAt = { x: me.x, z: me.z, shares: stageMix(stageSpeakers.map((sp) => stageSpl(sp, me))).map((g, i) => (stageSpeakers[i]!.length ? g : 1)) }; // a stage with no stacks plays everywhere, as it always has
  return mixAt.shares;
}
addEventListener("pointerdown", () => roomTubes.pressed(), true);
addEventListener("keydown", () => roomTubes.pressed(), true);
// a key brings a lesson guide's view straight home (guide-cam.ts)
addEventListener("keydown", () => guideCam.home(performance.now() / 1000), true);
/** Each instrument's keys or drums, by spot id, to show what's played on them. */
const played = new Map<string, { keys?: Keys; kit?: Kit }>();
/** Props that move on their own (a fire pit's flames), ticked each frame. */
const moving: THREE.Object3D[] = [];
/** Each desk's console (console-desk.ts), ticked each frame with the desk, the meters and the transport. */
const consoles: ReturnType<typeof consoleDesk>[] = [];
/** The control room: the floor behind the glass in front of the desk (booth-ears.ts), or null. */
const controlBooth = boothOf(def);
/** The audio thread's last tick: the master's peaks and, with the console's meters on, each track's. */
let meterTick: { peakL: number; peakR: number; tracks?: number[] } = { peakL: 0, peakR: 0 };
/** What a console shows (console-desk.ts ConsoleFeed): the desk, each channel's level, the master, QDAW's transport and lanes. */
function consoleFeed(): ConsoleFeed {
  const d = desk.desk(), peers = new Map(heardPlayers().map((h) => [playerId(h.who), h.peer]));
  return {
    desk: d,
    levels: (id) => {
      const ti = /^track-(\d+)$/.exec(id);
      if (ti) return meterTick.tracks?.[Number(ti[1]) - 1] ?? 0;
      const peer = peers.get(id), c = d.channels.find((x) => x.id === id);
      return peer === undefined || !c || !guitars ? 0 : guitars.loudness(peer === 0 ? "me" : peer) * callStrip(c).level;
    },
    master: () => [meterTick.peakL, meterTick.peakR],
    transport: () => ({ playing: transport.playing, beat: band.synced ? band.beat() : transport.abs, bpm: project.bpm, loopBeats: loopBeats(project) }),
    lanes: project.tracks.map((t) => ({ name: t.name, notes: t.notes, mute: t.mute })),
  };
}
/** Each keyboard's case by spot id: its pitch and mod wheels turn as the one sitting there moves theirs. */
const wheeled = new Map<string, THREE.Object3D>();
/** The keys seat's instruments built so far, by family: switching between piano and synth swaps them over. */
const keysStands = new Map<PolyKind, { in: THREE.Object3D; group: THREE.Object3D; keys: Keys }>();
/** The instrument standing there takes the sound the keys track has now. */
function dressKeys() {
  const kind = keysSpot && voiceKind(project.tracks[trackFor(keysSpot, project)]?.params), shown = [...keysStands.values()].find((k) => k.group.parent);
  if (!keysSpot || !kind || !shown || keysStands.get(kind) === shown) return;
  let next = keysStands.get(kind);
  if (!next) {
    const { synth, keys } = keysSynth(keysSpot, kind);
    synth.group.traverse((o) => { o.castShadow = true; o.receiveShadow = true; });
    keysStands.set(kind, next = { in: shown.in, group: synth.group, keys });
  }
  shown.in.remove(shown.group);
  next.in.add(next.group);
  played.set(keysSpot.id, { keys: next.keys });
  wheeled.set(keysSpot.id, next.group);
}
/** A spot's instrument or furniture, and its seat. */
function thing(s: Spot): THREE.Group {
  const g = new THREE.Group(), b = thingBox(s), t = s.thing, m = std(t.color);
  const at = (o: THREE.Object3D, x: number, y: number, z: number) => { o.position.set(x, y, z); g.add(o); return o; };
  const inFront = new THREE.Group();
  inFront.position.set(b.cx, 0, b.cz); inFront.rotation.y = b.turn;
  g.add(inFront);
  const put = <T extends THREE.Object3D>(o: T, x: number, y: number, z: number): T => { o.position.set(x, y, z); inFront.add(o); return o; };
  // what the gear is made of comes from the photo-texture kit through look.ts (tolex, grille cloth, painted steel,
  // brushed metal, textured plastic, rubber); boxes get UVs in metres so the grain comes out its real size
  const box = (w: number, h: number, d: number, mat: THREE.Material, x: number, y: number, z: number, to: THREE.Object3D = inFront) => {
    const o = new THREE.Mesh(metreUV(new THREE.BoxGeometry(w, h, d)), mat);
    o.position.set(x, y, z); to.add(o); return o;
  };
  // many of one small part (keys, knobs, faders) in one draw call
  const many = (geo: THREE.BufferGeometry, mat: THREE.Material, at: [number, number, number][], to: THREE.Object3D = inFront, colors?: string[]) => {
    const o = new THREE.InstancedMesh(geo, mat, at.length), p = new THREE.Matrix4();
    at.forEach(([x, y, z], i) => { o.setMatrixAt(i, p.makeTranslation(x, y, z)); if (colors) o.setColorAt(i, new THREE.Color(colors[i % colors.length])); });
    to.add(o); return o;
  };
  const tube = (r: number, a: THREE.Vector3, z: THREE.Vector3, mat: THREE.Material, to: THREE.Object3D = inFront) => {
    const o = new THREE.Mesh(new THREE.CylinderGeometry(r, r, a.distanceTo(z), 10), mat);
    o.position.copy(a).add(z).multiplyScalar(0.5);
    o.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), z.clone().sub(a).normalize());
    to.add(o); return o;
  };
  const v = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);
  const blackSteel = surface("steel", "#1b1c1f"), metal = surface("metal", "#b9bcc0");
  if (s.kind === "drums") {
    // the kit from @rustybuns/models/drums: lacquered maple shells, coated heads, chrome hardware, six cymbals of five
    // kinds turned and stamped like real bronze, the mics clipped on, and the gear a kit collects (drums.ts)
    const dk = drumKit({ shell: t.color, quality: loadQuality(), look: { steel: blackSteel, rubber: surface("rubber", "#0f1012"), vinyl: surface("tolex", "#141414"), fabric: surface("fabric", "#1e1f22") } });
    inFront.add(dk.group);
    const kit = new Kit();
    for (const p of dk.pieces) kit.add(p.part, p.obj, p.flash, p.cymbal);
    kit.swing("kick", dk.beater.obj, dk.beater.rest, dk.beater.hit);
    kit.pedals(dk.pedals);
    played.set(s.id, { kit });
    const throne = dk.throne;
    throne.rotation.y = b.turn;
    at(throne, s.at[0], 0, s.at[1]);
    // a worn rug under the kit with a darker border, so it doesn't creep on the boards
    box(2.5, 0.008, 2.1, surface("carpet", "#3a2420"), 0, 0.004, 0.2);
    box(2.2, 0.009, 1.8, surface("carpet", "#6a3a2c"), 0, 0.0045, 0.2);
    // two overheads on boom stands and every mic's cable down to the floor and across to a stage box at the glass
    const stagebox = box(0.34, 0.12, 0.16, surface("steel", "#26282c"), 0.95, 0.06, -0.9);
    const jack = (i: number): [number, number] => [-0.12 + (i % 4) * 0.08, i < 4 ? 0.03 : -0.02];
    many(new THREE.CylinderGeometry(0.011, 0.011, 0.012, 10).rotateX(Math.PI / 2), surface("metal", "#9a9da2"), [...Array(8).keys()].map((i) => [jack(i)[0], jack(i)[1], 0.083]), stagebox);
    const rubber = surface("rubber", "#0f1012");
    const cable = (pts: [number, number, number][]) => put(new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts.map(([x, y, z]) => v(x, y, z))), pts.length * 10, 0.0035, 5), rubber), 0, 0, 0);
    const plug = (i: number): [number, number, number][] => { const [x, y] = jack(i); return [[0.95 + x, 0.004, -0.78], [0.95 + x, 0.06 + y, -0.8], [0.95 + x, 0.06 + y, -0.82]]; };
    for (const [side, i] of [[-1, 6], [1, 7]] as const) {
      const foot = v(side * 1.15, 0, -0.55), top = v(foot.x, 1.5, foot.z), tip = v(side * 0.4, 1.85, -0.12), tail = top.clone().lerp(tip, -0.35);
      for (let k = 0; k < 3; k++) { const a = (k / 3) * Math.PI * 2 + 0.4; tube(0.009, v(foot.x, 0.32, foot.z), v(foot.x + Math.cos(a) * 0.3, 0.01, foot.z + Math.sin(a) * 0.3), blackSteel); }
      tube(0.011, v(foot.x, 0.02, foot.z), top, blackSteel);
      tube(0.008, tail, tip, blackSteel);
      put(new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.03, 0.06, 14), blackSteel), tail.x, tail.y, tail.z);
      put(new THREE.Mesh(new THREE.CylinderGeometry(0.011, 0.011, 0.13, 12), surface("metal", "#a9acb0")), tip.x, tip.y - 0.07, tip.z);
      cable([[tip.x, tip.y - 0.13, tip.z], [tip.x + side * 0.05, tip.y - 0.2, tip.z], [top.x - side * 0.03, top.y - 0.1, top.z], [foot.x - side * 0.02, 0.6, foot.z], [foot.x - side * 0.05, 0.004, foot.z + 0.06],
        [foot.x * 0.6, 0.004, -0.7 + side * 0.04], ...plug(i)]);
    }
    dk.mics.forEach((m, i) => {
      const a = m.at, drop = v(a.x * 0.9, 0.004, a.z - 0.06);
      cable([[a.x, a.y, a.z], [a.x, a.y - 0.08, a.z - 0.02], [drop.x, Math.max(0.05, a.y * 0.3), drop.z], [drop.x, 0.004, drop.z - 0.05], [(drop.x + 0.95) / 2, 0.004, -0.72 + i * 0.012], ...plug(i)]);
    });
  } else if (s.kind === "guitar" || s.kind === "aux" || s.kind === "rack") {
    inFront.add(sourceModel(s));
  } else if (s.kind === "keys" || s.kind === "piano") {
    // one of the classic families (@rustybuns/models/polysynth: an analog poly, an FM slab, a drawbar or combo organ, a
    // tine piano, a string machine), the room's or its section's (gear-models.ts keysKind), its keys where the palms go
    const { synth, keys } = keysSynth(s, s.kind === "piano" ? "tine-ep" : keysKind(s, keysAsked, def.keys));
    inFront.add(synth.group);
    played.set(s.id, { keys });
    wheeled.set(s.id, synth.group);
    if (s === keysSpot) keysStands.set(synth.kind, { in: inFront, group: synth.group, keys });
  } else if (s.kind === "booth") {
    tube(0.012, v(0, 0.03, 0), v(0, t.h, 0), blackSteel);
    put(new THREE.Mesh(new THREE.CylinderGeometry(0.13, 0.14, 0.03, 24), blackSteel), 0, 0.015, 0);
    put(new THREE.Mesh(new THREE.CapsuleGeometry(0.03, 0.09, 6, 16), surface("metal", "#8e9298")), 0, t.h + 0.07, 0);
    put(new THREE.Mesh(new THREE.TorusGeometry(0.045, 0.006, 6, 20), blackSteel), 0, t.h + 0.04, 0).rotation.x = Math.PI / 2;
    // the pop filter between the mic and the singer (+z): a hoop of black gauze on a gooseneck clamped to the stand
    const gauze = new THREE.MeshStandardMaterial({ color: "#0d0d0d", roughness: 1, transparent: true, opacity: 0.55, side: THREE.DoubleSide, depthWrite: false });
    put(new THREE.Mesh(new THREE.CircleGeometry(0.074, 28), gauze), 0, t.h + 0.08, 0.11);
    put(new THREE.Mesh(new THREE.TorusGeometry(0.075, 0.004, 6, 32), blackSteel), 0, t.h + 0.08, 0.11);
    put(new THREE.Mesh(new THREE.CylinderGeometry(0.011, 0.011, 0.03, 12), blackSteel), 0, t.h - 0.2, 0); // the clamp
    tube(0.004, v(0.01, t.h - 0.2, 0), v(0.07, t.h - 0.06, 0.06), blackSteel);
    tube(0.004, v(0.07, t.h - 0.06, 0.06), v(0.05, t.h + 0.02, 0.11), blackSteel);
  } else if (s.kind === "bass") {
    // an analog mono synth on an X stand, played like the keys (gear-models.ts)
    const { synth, keys } = bassSynth(s, def.bass);
    inFront.add(synth.group);
    played.set(s.id, { keys });
    wheeled.set(s.id, synth.group);
  } else if (s.kind === "dj") {
    // the decks (Sound Guy Simulator's, packages/models gear): a 95 cm table, a four-channel mixer in the middle
    // and a media deck either side, every front edge in one line toward the DJ (+z)
    const cloth = 0.004, top = t.h + (def.outdoor ? cloth : 0), look = gearKitLook(loadQuality());
    if (def.outdoor) {
      // out of doors (Desert Gathering) there's no booth: a board on three sawhorses, a sandbag on each one's shelf so
      // the wind and the bass don't walk it, and a tapestry over the board, hanging to the sand (the sawhorses are only seen by a clip through)
      const pine = surface("ply", "#b08a5a"), sack = surface("fabric", "#9a8a68"), board = t.h - 0.03, back = board - 0.045, shelf = 0.28;
      box(t.w, 0.03, t.d, surface("ply", "#8a6a44"), 0, t.h - 0.015, 0);
      const bag = new THREE.SphereGeometry(1, 14, 10);
      [-t.w * 0.38, 0, t.w * 0.38].forEach((x, i) => {
        box(0.09, 0.09, t.d - 0.04, pine, x, back, 0);
        // four legs splayed out sideways, a rail joining each pair low down and a plank across the rails
        const out = (y: number) => 0.03 + 0.23 * (1 - y / (back - 0.04));
        for (const z of [-1, 1]) for (const k of [-1, 1]) tube(0.024, v(x + k * out(back - 0.04), back - 0.04, z * (t.d / 2 - 0.1)), v(x + k * out(0), 0, z * (t.d / 2 - 0.05)), pine);
        for (const k of [-1, 1]) box(0.02, 0.07, t.d - 0.14, pine, x + k * out(shelf), shelf, 0);
        box(out(shelf) * 2 + 0.04, 0.02, 0.32, pine, x, shelf + 0.045, 0);
        const lie = (w: number, d: number, y: number, yaw: number) => { const b = put(new THREE.Mesh(bag, sack), x, y, 0); b.scale.set(w, 0.07, d); b.rotation.y = yaw; };
        lie(0.2, 0.15, shelf + 0.125, 0.1 * (i - 1));
        if (i === 1) lie(0.14, 0.19, shelf + 0.25, 0.3);
      });
      // three block-printed cloths over the board, down the front and both ends to pool on the sand, so the crowd sees
      // only cloth (the DJ's side is open); the folds are in the sheet, the weave in its normal map (tapestry.ts)
      const seed = def.outdoor.seed;
      boothGear.addRest(put(new THREE.Mesh(new THREE.BoxGeometry(t.w + 0.02, cloth, t.d + 0.02), cotton(tabletop(t.w, t.d, seed), seed, false)), 0, t.h + cloth / 2, 0));
      put(new THREE.Mesh(drape(t.w, t.d, t.h, seed), cotton(tapestry({ end: t.d, front: t.w }, t.h - 0.008, seed), seed, true, t.h - 0.008)), 0, 0, 0);
    } else {
      boothGear.addRest(box(t.w, 0.04, t.d, surface("ply", "#2a2420"), 0, top - 0.02, 0));
      box(t.w - 0.04, top - 0.04, 0.02, surface("fabric", "#0c0c0e"), 0, (top - 0.04) / 2, -t.d / 2 + 0.02); // the skirt the crowd sees
      for (const x of [-t.w / 2 + 0.05, t.w / 2 - 0.05]) for (const z of [-t.d / 2 + 0.05, t.d / 2 - 0.05]) tube(0.02, v(x, 0, z), v(x, top - 0.04, z), blackSteel);
    }
    const front = t.d / 2 - 0.08;
    const mixer = gearModel("mixer-club-4", { look });
    put(mixer, 0, top, front - 0.358 / 2);
    boothGear.addRest(mixer, true);
    for (const side of [-1, 1]) {
      const deck = gearModel("deck-cd", { look });
      put(deck, side * (0.32 / 2 + 0.03 + 0.32 / 2), top, front - 0.405 / 2);
      // deck A on the DJ's left: its screen, jog and keys are the booth's (booth-3d.ts)
      boothGear.add(deck, side < 0 ? 0 : 1);
    }
  } else if (s.kind === "desk") {
    // the console (console-desk.ts): the room's real mixer and QDAW, a lit strip per channel, ticked in frame()
    const c = consoleDesk(t.w, t.d, t.h, seedOf(s.id), surface);
    inFront.add(c.group);
    consoles.push(c);
  } else if (s.kind === "couch" && def.outdoor) {
    // out of doors the couch is straw bales: a row to sit on, a row laid flat behind, two high (bales.ts)
    inFront.add(baleSeat(t.w, t.d, seedOf(s.id)));
  } else {
    put(new THREE.Mesh(new THREE.BoxGeometry(t.w, t.h, t.d), m), 0, t.h / 2, 0);
    if (s.kind === "couch") put(new THREE.Mesh(new THREE.BoxGeometry(t.w, 0.5, 0.2), m), 0, t.h + 0.25, t.d / 2 - 0.1);
  }
  if (s.kind !== "couch" && s.kind !== "booth" && s.kind !== "drums" && s.kind !== "dj") {
    // the seat: a stool in black vinyl on a metal post, a foot ring and three feet
    at(new THREE.Mesh(new THREE.CylinderGeometry(0.17, 0.16, 0.07, 24), surface("tolex", "#141414")), s.at[0], 0.46, s.at[1]);
    at(new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.022, 0.43, 10), metal), s.at[0], 0.215, s.at[1]);
    at(new THREE.Mesh(new THREE.TorusGeometry(0.15, 0.009, 6, 24), metal), s.at[0], 0.22, s.at[1]).rotation.x = Math.PI / 2;
    for (let k = 0; k < 3; k++) {
      const a = (k / 3) * Math.PI * 2 + 0.3, foot = new THREE.Mesh(new THREE.BoxGeometry(0.03, 0.02, 0.24), blackSteel);
      foot.rotation.y = a;
      at(foot, s.at[0] + Math.sin(a) * 0.12, 0.012, s.at[1] + Math.cos(a) * 0.12);
    }
  }
  return g;
}
/** The front door draws no studio: walking into a room loads its link, so the door never needs one (#5905). */
function doorLook(quality: Quality): Look {
  renderer.setClearColor(0x0d0e10);
  renderer.clear();
  return {
    quality, render() {}, resize: (w, h) => { renderer.setSize(w, h, false); renderer.clear(); },
    state: () => ({ quality, lights: 0, shadows: 0, post: [], tone: "none", exposure: 1, drawCalls: 0, triangles: 0, fps: 0, ground: 0, env: "room" }),
  };
}
if (here) { useKit(gearKit(loadQuality())); buildRoom(); }
// a real venue round the room (#5933), fetched only when the room has one
const venue = new VenueSplat(scene, renderer);
if (here) void venue.show(def.venue);
const gfx = loadGraphics();
// battery (power.ts): idle or on battery the picture draws less; `busyNow` (set each frame) says something moves you would watch
let busyNow = false;
const picture = runningLook(!here ? doorLook(loadQuality()) : def.outdoor ? openAir(renderer, scene, camera, def, loadQuality(), gearKitLook(loadQuality())) : dress(renderer, scene, camera, def, gfx), renderer, gfx, () => powerNow(busyNow));
// music first (graphics.ts): the picture steps down while frames run slow or the audio clock falls behind, and back up
const watch = watchPicture(gfx, (r, level) => picture.run(r, level));
// the subs' cones pump on the beat while the band plays
const pumpSubs = subCones([scene]);
/** Keep the graphics for next time and load the room again with them: the lights, shadows and post are built once. */
function setGraphics(g: Graphics) { saveGraphics(g); const u = new URL(location.href); u.searchParams.delete("quality"); location.replace(u); }
/** Q, standing: the other of low and high. */
const setQuality = (q: Quality) => setGraphics(preset(q, gfx.priority));
const graphicsDeps = { now: () => gfx, set: setGraphics, running: () => picture.state().running ?? { scale: gfx.scale, freezeShadows: false, cap: gfx.cap, level: 0 } };

// ---- people: you, and everyone the live line says is here ----
interface Drawn { fig: Figure; key: string; avatar: Avatar; x: number; z: number; y: number; yaw: number; speed: number; heading: number }
const drawn = new Map<number | "me", Drawn>();
/** The look someone's figure in the room is wearing now, or null when they aren't drawn. */
const drawnLook = (id: number | "me") => drawn.get(id)?.avatar ?? null;
/** Whoever is playing, for everyone else to look at (null: nobody is). */
let watched: THREE.Vector3 | null = null;
// step dust off the floor: thick on an open-air room's sand, a faint scuff indoors
// a crowd on the dance floor facing the stacks, the stage or the PA, dancing to the groove (dancers.ts): out of doors, and indoors in a room with a stage or a PA
const dancers = here && crowdFront(def) ? new Dancers(def, gfx.crowd) : null; // fewer on a phone (the low preset)
if (dancers) scene.add(dancers.group);
const dust = new Dust(scene, def.outdoor ? 1.6 : 0.6, `#${new THREE.Color(def.colors.floor).lerp(new THREE.Color("#d8cbb4"), 0.6).getHexString()}`);
const palm = new THREE.Vector3();
/** Where someone's right palm is drawn now (a carried lantern hangs from it), or null when they aren't drawn. */
const palmOf = (by: number | "me") => drawn.get(by)?.fig.handAt(palm) ?? null;
/** `up`: how far off the floor a hop has them. */
function drawPerson(id: number | "me", a: Avatar, label: string | null, x: number, z: number, up: number, yaw: number, seat: Spot | null, playing: boolean, dt: number, t: number, snap: boolean) {
  const key = JSON.stringify([a, label]);
  let d = drawn.get(id);
  if (d && d.key !== key) { scene.remove(d.fig.group); d.fig.dispose(); d = undefined; }
  if (!d) { d = { fig: figure(a, label, id !== "me"), key, avatar: a, x, z, y: up, yaw, speed: 0, heading: 0 }; scene.add(d.fig.group); drawn.set(id, d); }
  // others glide to where their last body said, 10 a second; you are where you are
  const k = snap ? 1 : 1 - Math.exp(-dt * 12);
  const nx = lerp(d.x, x, k), nz = lerp(d.z, z, k);
  const moved = Math.hypot(nx - d.x, nz - d.z);
  d.speed = lerp(d.speed, dt > 0 ? moved / dt : 0, 0.3);
  // which way the feet go, from the way it faces (0 ahead, pi/2 its left): a sidestep steps sideways, backing up backs up
  if (moved > 1e-4) {
    const fx = -Math.sin(d.yaw), fz = -Math.cos(d.yaw), mx = (nx - d.x) / moved, mz = (nz - d.z) / moved;
    const want = Math.atan2(fz * mx - fx * mz, fx * mx + fz * mz);
    d.heading += Math.atan2(Math.sin(want - d.heading), Math.cos(want - d.heading)) * (1 - Math.exp(-dt * 10));
  }
  d.x = nx; d.z = nz;
  d.y = seat ? 0 : snap ? up : lerp(d.y, up, k);
  d.yaw += Math.atan2(Math.sin(yaw - d.yaw), Math.cos(yaw - d.yaw)) * k;
  const floor = floorAt(jam.def, d.x, d.z);
  d.fig.group.position.set(d.x, floor + d.y, d.z);
  if (!seat) dust.walker(id, d.x, floor, d.z, d.yaw, moved, d.speed, d.y);
  d.fig.group.rotation.y = d.yaw;
  const guitar = guitarLevel(id);
  d.fig.pose({ speed: d.y > 0.02 ? 0 : d.speed, heading: d.heading, crouch: 0, seated: !!seat, play: seat && played.get(seat.id)?.keys ? "keys" : handsOn(seat?.kind, playing, guitar !== null), note: playing, t, guitar, reach: seat ? keysReach(seat) ?? bassReach(seat, def.bass) : null, sticks: seat?.kind === "drums", aim: seat ? aimAt(seat) : null, look: watched && Math.hypot(watched.x - d.x, watched.z - d.z) > 0.4 ? watched : null });
}
/** How hard someone's guitar is played now (0 to 1), or null when they have none in (a mic in the booth isn't one). */
function guitarLevel(id: number | "me"): number | null {
  const has = id === "me" ? myGuitar !== null && myInput === "guitar" : plugged.has(id) && !mics.has(id);
  return has ? guitars?.loudness(id) ?? 0 : null;
}
function dropPerson(id: number | "me") {
  const d = drawn.get(id);
  if (d) { scene.remove(d.fig.group); d.fig.dispose(); drawn.delete(id); }
  dust.forget(id);
  const b = badges.get(id);
  if (b?.sprite) dropBadge(b.sprite);
  badges.delete(id);
}
/** Each person's grants over their head (hands.ts): leads, hand up, listen only, muted for everyone. */
const badges = new Map<number | "me", { key: string; sprite: THREE.Sprite | null }>();
function markPerson(id: number | "me", m: Marks) {
  const d = drawn.get(id);
  if (!d) return;
  const key = JSON.stringify(m);
  let b = badges.get(id);
  if (b && b.key !== key) { if (b.sprite) dropBadge(b.sprite); b = undefined; }
  if (!b) { b = { key, sprite: badge(m) }; badges.set(id, b); }
  // a figure made again (a new look) dropped its children: hang the badge over the new one, above its name tag
  if (b.sprite && b.sprite.parent !== d.fig.group) {
    b.sprite.position.y = new THREE.Box3().setFromObject(d.fig.group).max.y + 0.14;
    d.fig.group.add(b.sprite);
  }
}

// ---- sound: the FM DAW audio thread, mirroring the sesh's groove ----
let out: AudioOut | null = null;
/** The sound wall at the gear wall, on this machine from the sesh's patch (../room/wall-page.ts). */
let wallLine: WallLine | null = null;
/** The loudest anyone else may be for you (Esc menu, kept in this browser): every guitar, set and mic of theirs through its own limiter. */
const peerDb = peerCeilingSetting($("loudest"), (db) => { guitars?.ceiling(db); pa?.ceiling(db); out?.send({ t: "peerCeiling", db }); });
/** Music against the crowd, and each person (levels.ts): the two in front of the brick wall, each line at its person's. */
const levels = loadLevels();
let bus: { wall: AudioNode; music: GainNode; crowd: GainNode } | null = null;
/** The brick wall last, with the music bus and the crowd bus into it: the room's mix goes to music, as everything does unless it's crowd. */
function roomBuses(ctx: AudioContext): AudioNode {
  const wall = brickWall(ctx), music = new GainNode(ctx, { gain: levels.music }), crowd = new GainNode(ctx, { gain: levels.crowd });
  music.connect(wall); crowd.connect(wall);
  bus = { wall, music, crowd };
  return music;
}
/** Set MUSIC or CROWD (0..1), kept in this browser; 0 is silence. */
function setLevel(which: "music" | "crowd", v: number) {
  levels[which] = Math.min(1, Math.max(0, Number.isFinite(v) ? v : 1));
  saveLevels(levels);
  const g = bus?.[which].gain;
  if (g && out) g.setTargetAtTime(levels[which], out.ctx.currentTime, 0.02);
  const el = $(`level-${which}`);
  if (el instanceof HTMLInputElement && Number(el.value) !== levels[which]) el.value = String(levels[which]);
}
for (const which of ["music", "crowd"] as const) {
  const el = $(`level-${which}`);
  if (el instanceof HTMLInputElement) { el.value = String(levels[which]); el.addEventListener("input", () => setLevel(which, Number(el.value))); }
}
/** One person's level for you (0..1), as their slider on the people list sets it. */
function setPersonLevel(peer: number, v: number) {
  setPeer(levels, peer, v);
  const el = document.querySelector(`#people input[data-peer="${peer}"]`);
  if (el instanceof HTMLInputElement && Number(el.value) !== peerLevel(levels, peer)) el.value = String(peerLevel(levels, peer));
}
/** Muted for you, the whole room for you, or by the leader for everyone. */
const shut = (peer: number) => mutes.room || mutes.peers.has(peer) || leaderMuted(peer);
/** Someone's set on the PA: their level (the music bus does the rest). */
const paLevel = (peer: number) => (shut(peer) ? 0 : peerLevel(levels, peer));
/** Someone's guitar or mic on a call: straight to the wall, so at their level and its side's (a mic is crowd). */
const callLevel = (peer: number) => (band.listen !== "now" || shut(peer) ? 0 : heardAt(levels, peer, 1, mics.has(peer)));
/** Someone's YouTube deck, a player of its own off the page's audio: as loud as the PA where you stand, at their level and music's. */
const tubeLevel = (peer: number, at: number) => (shut(peer) ? 0 : heardAt(levels, peer, at));
async function startAudio() {
  if (out) return;
  try {
    out = await AudioOut.start((m) => {
      if (m.t === "tick") { transport = { abs: m.abs, synced: m.synced, late: m.late, playing: m.playing }; meterTick = m; return; }
      // a slice of your guitar, stamped with the beat you played it on, to everyone hearing a loop late or at the desk
      if (m.t !== "sound" || m.track !== undefined || myGuitar === null) return;
      const pcm = encodeTake(m.pcm, m.rate);
      if (recorder.wants(0, myGuitar)) recorder.add(0, myGuitar, m.beat, Float32Array.from(pcm, (v) => v / 32767));
      if (opusOut && !opusOut.broken) opusOut.slice(m.beat, pcm);
      else live(Band.slice(myGuitar, m.beat, pcm, b64url));
    }, roomBuses, gfx.priority === "picture" ? "playback" : "interactive"); // everything this room plays here goes through one brick wall last, always on (limiter.ts), music or crowd; picture first takes a bigger buffer
    // Opus over the World when this browser has WebCodecs (a quarter of PCM's bytes), else PCM
    const opus = await webOpus();
    opusEncoder = opus?.encoder ?? null;
    if (opus) far.decodeWith(opus.decoder);
    out.send(loadMsg(project));
    // everything after the front of each track's stack plays in the page, as in QDAW
    stacks = pageStacks(out, pageRack(() => pageAudio(out), "effect"), ampWorkletUrl, () => {});
    stacks.subscribe(sayPassedBy);
    stacks.sync(project);
    takes.forget(); syncTakes(project);
    deskFeed.reset(); deskSync();
    out.send(masterMsg(project));
    out.send({ t: "peerCeiling", db: peerDb() }); // slices heard a loop late or at the desk, on the audio thread
    guitars = new GuitarLine(out.ctx, (to, line, sig) => net?.rtc(to, line, sig), pageRack(() => pageAudio(out), "effect"), bus?.wall ?? out.speakers);
    guitars.ceiling(peerDb());
    // the control room's glass and main monitors (booth-ears.ts), and each track's meter on the console
    guitars.booth(controlBooth);
    if (consoles.length) out.send({ t: "meters", on: true });
    guitars.sendsTo(out.node, CALL_SENDS, AUXES);
    for (const peer of plugged.keys()) guitars.ask(peer);
    const { ctx, speakers } = out;
    paRoom = new PaRoom(ctx, stagesPa[0]!, speakers);
    farStages = stagesPa.slice(1).map((d) => new PaRoom(ctx, d, speakers));
    ampsOver();
    // out of doors, the night itself under the music: wind, crickets, the generator as you near it (night-air.ts)
    if (def.outdoor) nightAir = new NightAir(out.ctx, bus?.crowd ?? out.speakers, def.outdoor.generator?.at, def.outdoor.seed, def.outdoor.fire?.at, dancers?.count ?? 0);
    // the client walk-through (?walk=1, #6020): the planned PA plays a test set, here alone, to walk the site by
    if (walking && !walkSet) {
      const sets = [paRoom, ...farStages].map((r, i) => playWalkSet(ctx, r.input, i));
      walkSet = { stop: () => sets.forEach((x) => x.stop()) };
    }
    pa = new PaLine(out.ctx, paRoom.input, (to, line, sig) => net?.rtc(to, line, sig), () => askIce().then((r) => r.iceServers));
    pa.ceiling(peerDb());
    for (const [peer, n] of paOn) pa.heardSay(peer, true, n);
    wallLine = await WallLine.start(out.ctx, out.speakers);
  } catch (e) { flash = { text: `No sound: ${(e as Error).message}`, until: performance.now() + 4000 }; }
}
/** What plays the tracks' stacks after their fronts, once the sound is on. */
let stacks: StackPump | null = null;
const passedBy = new Set<string>();
/** A device this page can't play is passed by, and says so once. Whether a plugin's site may run code here is asked in QDAW. */
function sayPassedBy() {
  for (const [name, d] of stacks?.state ?? []) {
    if (!d.error || passedBy.has(name + d.error)) continue;
    passedBy.add(name + d.error);
    flash = { text: `Passed by in a track's stack: ${d.error}${d.site ? ". Open the track in QDAW to allow it" : ""}`, until: performance.now() + 6000 };
  }
}
/** Notes you hold now, by what holds them (a key, a MIDI note), so letting go turns off the right one. */
const holding = new Map<string, { track: number; midi: number }>();
/** Whether you may play this track: the whole seat, or a grant of just some (an event's VIP or guest channels). */
const mayTrack = (track: number) => may(player).play || !!(rights.grants && rights.me && playTracks(rights.grants, rights.me)?.includes(track));
function noteOn(by: string, n: { track: number; midi: number }, vel: number) {
  if (holding.has(by)) return;
  // the World passes on no note without a play grant, so a listen-only seat says so rather than going quiet
  if (!mayTrack(n.track)) return void say({ ok: false, why: rights.asked === "play" ? "Listen only: your hand is up, the leader answers Yes or No" : "Listen only: the leader hasn't let you play. H raises your hand" });
  // the bass synth is mono: a new note takes over from the one you hold
  if (spotOf(jam, jam.me.seat)?.kind === "bass") for (const b of monoSteal(holding, n.track)) noteOff(b);
  holding.set(by, n);
  out?.send({ t: "on", ...n, vel });
  tape.down(0, n.track, n.midi, vel, nowBeat());
  live({ t: "on", ...n, vel, ...band.stamp() });
}
function noteOff(by: string) {
  const n = holding.get(by);
  if (!n) return;
  holding.delete(by);
  out?.send({ t: "off", ...n });
  tape.up(0, n.track, n.midi, nowBeat());
  live({ t: "off", ...n, ...band.stamp() });
}
function releaseAll() { for (const by of [...holding.keys()]) noteOff(by); }

// ---- guitars: yours out to everyone, theirs in, each through its track's stack here (src/guitar.ts) ----
let guitars: GuitarLine | null = null;
/** The track your guitar is plugged into (-1: straight in), or null while it's out. */
let myGuitar: number | null = null;
/** Your guitar's Opus encoder while it's plugged in (src/studio/opus.ts); null with no WebCodecs. */
let opusEncoder: MakeEncoder | null = null, opusOut: OpusOut | null = null;
/** Whose guitar is in, by peer, and the track it's plugged into. */
const plugged = new Map<number, number>();
/** Whose of those is a voice from the booth's mic, not a guitar; and what yours is while it's in. */
const mics = new Set<number>();
let myInput: Input = "guitar";
// your board (amp/board-rig.ts), kept in this browser: it plays your guitar once you've plugged in by its symbol
const BOARD = "qollab-studio:board";
let myBoard: BoardRig = (() => {
  try { return check(BoardRig, JSON.parse(localStorage.getItem(BOARD) ?? "null")) ?? newBoard(); } catch { return newBoard(); }
})();
let onBoard = false;
/** The boards of the guitars coming in, by peer. */
const peerBoards = new Map<number, BoardRig>();
/** What your guitar's live line says: its track, whether it's a mic, and your board. */
const guitarLive = (): Live => ({ t: "guitar", track: myGuitar, mic: myInput === "mic" || undefined, rig: myInput === "guitar" && onBoard ? myBoard : undefined, setup: mySetup ?? undefined });
/** The saved setup in the room your guitar goes through (addables.ts, its key), from when you plugged in beside it until you pull it out. */
let mySetup: string | null = null;
/** The same for the guitars coming in, by peer. */
const peerSetups = new Map<number, string>();
/** How near a saved setup you stand to plug into it, metres. */
const SETUP_REACH = 2.4;
/** The saved setup you're standing at, or null. */
function setupHere(): Added | null {
  const far = (a: Added) => Math.hypot(a.at[0] - jam.me.x, a.at[1] - jam.me.z);
  return (project.added ?? []).filter((a) => a.setup && far(a) <= SETUP_REACH).sort((a, b) => far(a) - far(b))[0] ?? null;
}
/** A placed setup as a stack of its one device, kept by the setup: what plays it is asked every frame. */
const setupStacks = new WeakMap<PlacedSetup, StackDevice[]>();
/** What a guitar in the setup with this key plays through, and from where; null once it's out of the room. */
function setupRig(key: string | null | undefined): { stack: StackDevice[]; at: [number, number] } | null {
  const a = key ? project.added?.find((x) => x.key === key) : undefined;
  if (!a?.setup) return null;
  let stack = setupStacks.get(a.setup);
  if (!stack) setupStacks.set(a.setup, (stack = [{ ...a.setup.device, on: true }]));
  return { stack, at: [a.at[0], a.at[1]] };
}
/** Why the last try at an input didn't go, shown under the symbols until one does. */
let refused = "";
/** How far behind each guitar coming in is, ms (null: connecting, "failed": no way through), asked once a second. */
let lags = new Map<number, Lag>();
/**
 * I, or the room page's button: plug your guitar (the computer's audio input) in, or pull it out. With `want` (the
 * symbols, seat-bar.ts) that input goes in, in place of the other, or comes out if it's the one in.
 */
/** Your line is an aux input (a line, an interface, a tab): routed as a mic is, straight in, but it takes the play grant. */
let myAux = false;
/** Where that aux comes from: a device's id, "card" (the sound card's picked jack), "tab", or "" the default input. */
let auxFrom = "";
/** You hear your own input here (the sources' "Hear myself"). */
let monitor = true;
async function guitar(want?: Input, aux?: () => Promise<MediaStream>): Promise<void> {
  if (myGuitar !== null && want && (want !== myInput || myAux !== !!aux)) await guitar();
  if (myGuitar !== null) {
    onBoard = false; mySetup = null;
    guitars?.unplug(); myGuitar = null; live({ t: "guitar", track: null }); deskSync(); recorder.unplugged(0);
    out?.send({ t: "send", on: false, inLatency: 0 }); mySource?.disconnect(); mySource = null; myCard?.close(); myCard = null;
    opusOut?.close(); opusOut = null;
    return void say({ ok: false, why: `Your ${myInput} is out` });
  }
  // standing in the vocal booth it's the mic, anywhere else your guitar: the same line either way. Someone who may
  // speak but not play gets their mic wherever they stand
  const allow = may(player), seat = spotOf(jam, jam.me.seat), input = want ?? (allow.play ? inputAt(seat?.kind) : "mic");
  if (input === "mic" && !aux ? !allow.speak : !allow.play) return void say({ ok: false, why: allow.play ? "The leader hasn't let you speak to the room" : "Listen only: the leader hasn't let you play or speak. H raises your hand" });
  await startAudio();
  if (!guitars || !out) return;
  let stream: MediaStream;
  try {
    // the sound card's picked channel (sound-card.ts), not just the first one of a multi-input interface
    stream = aux ? await aux() : (myCard = await openInput(out.ctx, { echo: echoOf(input) })).stream();
  } catch (e) {
    refused = (e as Error).name === "NotAllowedError" ? `Your browser refused the ${input === "mic" && !aux ? "mic" : "audio input"}. Allow the microphone for this site (by the address bar), then press again` : `No ${aux ? "sound" : input}: ${(e as Error).message}`;
    return void say({ ok: false, why: refused });
  }
  refused = "";
  // stood at a saved setup, you plug into that; else the seat's guitar symbol is your own board
  const at = input === "guitar" && !seat ? setupHere() : null;
  mySetup = at?.key ?? null;
  onBoard = want === "guitar" && !at;
  const track = inputTrack(input, project, seat && seat.kind !== "drums" ? trackFor(seat, project) : -1);
  myInput = input;
  myAux = !!aux;
  await guitars.plugIn(stream);
  guitars.level("me", monitor ? 1 : 0);
  myGuitar = track;
  deskSync();
  if (opusEncoder) opusOut = new OpusOut(opusEncoder, live, () => project.bpm, () => myGuitar);
  // and into the audio thread, which cuts it into stamped slices for whoever hears the band a loop late or at the desk
  if (out) {
    mySource = myCard && !aux ? myCard.node : out.ctx.createMediaStreamSource(stream);
    mySource.connect(out.node);
    const got: MediaTrackSettings & { latency?: number } = (myCard && !aux ? myCard.track() : stream.getAudioTracks()[0])?.getSettings() ?? {};
    out.send({ t: "send", on: true, inLatency: (got.latency ?? 0) + out.ctx.baseLatency });
  }
  live(guitarLive());
  if (aux) return void say({ ok: false, why: "Your aux input is in, straight to everyone" });
  if (input === "mic") return void say({ ok: false, why: "Your mic is in, straight to everyone. Headphones keep the band out of it. I pulls it out" });
  if (at?.setup) return void say({ ok: false, why: `Your guitar is in, through ${at.setup.name}. I pulls it out` });
  say({ ok: false, why: track >= 0 ? `Your guitar is in, through ${project.tracks[track].name}'s amp. I pulls it out` : "Your guitar is in, straight (no track has an amp). I pulls it out" });
}
// ---- the PA (src/studio/pa-line.ts): a set played to the whole room, yours out (the DJ decks' master), theirs in
let pa: PaLine | null = null;
/** The room's speakers every set plays out of, heard from where you stand (src/studio/pa-room.ts). */
let paRoom: PaRoom | null = null;
/** The other stages' PAs, each its own set (#6622). */
let farStages: PaRoom[] = [];
let nightAir: NightAir | null = null;
/** A client walk-through (/jam.html?walk=1, from Stage Builder's Client walk-through): the site before the show. */
const walking = new URLSearchParams(location.search).get("walk") === "1";
let walkSet: { stop(): void } | null = null;
let shownStep: number | null = null;
const hasDrumMachine = (def.props ?? []).some((p) => p.kind === "drumMachine");
/** Music on the floor: the band's loop running, or someone's set on the PA. */
const musicOn = () => transport.playing || paOn.size > 0 || !!myPa || !!walkSet;
/** Who says they're playing a set to the room, and what's on, by peer: kept before the audio is up, asked for after. */
const paOn = new Map<number, string>();
/** What you're playing to the room, or null. */
let myPa: { stream: MediaStream; name: string } | null = null;
/** Play `stream` to everyone in the room (null stops): needs the play grant, as a guitar does. */
async function playToRoom(stream: MediaStream | null, name = ""): Promise<Answer> {
  if (!stream) { pa?.stop(); myPa = null; live({ t: "pa", on: false }); return { ok: true }; }
  if (!may(player).play) return say({ ok: false, why: "Listen only: the leader hasn't let you play. H raises your hand" });
  await startAudio();
  if (!pa) return say({ ok: false, why: "No sound here yet: M brings the speakers up" });
  pa.start(stream);
  myPa = { stream, name: name.slice(0, 120) };
  live({ t: "pa", on: true, name: myPa.name });
  return { ok: true };
}
let mySource: AudioNode | null = null;
/** Your guitar or mic off the sound card, open while it is in. */
let myCard: CardInput | null = null;
/** Each guitar through its track's whole stack, at your mutes, where its player stands; you, where you are. */
function hearGuitars() {
  // a set on the PA follows your mutes and the leader's, as a guitar does
  const shares = stageShares(jam.me);
  [paRoom, ...farStages].forEach((r, i) => {
    const ears = tune.ears(jam.me, i);
    // the grounds is one sound field (#7574): the louder stage where you stand wins, the others bleed under it
    r?.share(shares[i] ?? 1);
    r?.mute(!ears || shares[i] === 0);
    if (ears) r?.listen(ears.x, ears.z, ears.yaw);
  });
  nightAir?.listen(jam.me.x, jam.me.z, mutes.room, musicOn());
  if (pa) for (const peer of paOn.keys()) pa.level(peer, paLevel(peer));
  if (!guitars) return;
  guitars.listen(jam.me.x, jam.me.z, jam.me.yaw);
  // each guitar's chain at its channel on the sesh's desk: its level, and its sends into the audio thread's aux buses
  const calls = [...(myGuitar === null ? [] : [{ key: "me" as const, who: rights.me ?? undefined, track: myGuitar }]), ...[...plugged].map(([peer, track]) => ({ key: peer, who: peerIds[peer], track }))];
  callStrips(project, heardPlayers(), calls).forEach((strip, i) => guitars?.desk(calls[i].key, strip));
  // a guitar cabled through the gear wall to a cab plays through that chain, from the cab, for everyone in the sesh
  const rig = atWall.rig();
  const mine = setupRig(mySetup);
  if (mySetup && !mine) { mySetup = null; guitars.place("me", jam.me.x, jam.me.z); } // someone took it out: your track's stack again
  if (myGuitar !== null && mine) { guitars.set("me", guitarRig(mine.stack), mine.stack); guitars.place("me", ...mine.at); }
  else if (myGuitar !== null && onBoard && myInput === "guitar") { guitars.set("me", boardSettings(myBoard)); guitars.place("me", jam.me.x, jam.me.z); }
  else if (myGuitar !== null) { guitars.set("me", rig?.settings ?? guitarRig(project.tracks[myGuitar]?.stack), rig ? undefined : project.tracks[myGuitar]?.stack); if (rig) guitars.place("me", ...rig.at); }
  for (const [peer, track] of plugged) {
    const o = jam.others.get(peer), own = peerBoards.get(peer), theirs = setupRig(peerSetups.get(peer)), wall = own || theirs ? null : rig;
    if (theirs) guitars.set(peer, guitarRig(theirs.stack), theirs.stack);
    else guitars.set(peer, own ? boardSettings(own) : wall?.settings ?? guitarRig(project.tracks[track]?.stack), own || wall ? undefined : project.tracks[track]?.stack);
    // a loop late or at the desk their guitar comes in stamped slices (the audio thread plays it); the call is for "now"
    guitars.level(peer, callLevel(peer));
    if (theirs) guitars.place(peer, ...theirs.at); else if (wall) guitars.place(peer, ...wall.at); else if (o) guitars.place(peer, o.at[0], o.at[1]);
  }
}
/** The sound wall in the gear corner: the sesh's case and cables on this machine's own thread, heard from its Q Out. */
function hearWall() {
  if (!wallLine) return;
  const w = atWall.wall();
  wallLine.set(w.spec);
  if (w.at) wallLine.place(...w.at);
  // the sesh's tempo and the band's beat: Q Steps and Q Keys' clock count the same beats on every page
  wallLine.tempo(project.bpm, band.synced ? band.beat() : null);
}
setInterval(() => { if (guitars && plugged.size) void guitars.lags().then((l) => { lags = l; }); }, 1000);

// ---- the sesh ----
let net: Net | null = null;
const live = (e: Live) => net?.live(e);
function wear() { live({ t: "wear", avatar: look, name }); live(body(jam)); if (myGuitar !== null) live(guitarLive()); if (myLine.id || myLine.finished.length) live(myLine); if (myPa) live({ t: "pa", on: true, name: myPa.name }); }
function onLive(from: number, e: Live) {
  // the room's tape (jam-take.ts): their notes on the beat they played them, and their Record or a take they landed
  if (e.t === "on") tape.down(from, e.track, e.midi, e.vel, e.b ?? nowBeat());
  if (e.t === "off") tape.up(from, e.track, e.midi, e.b ?? nowBeat());
  if (e.t === "rec") {
    if (e.on) { recFrom = e.b; recBy = from; counted = -1; }
    else { recFrom = null; if (e.a !== undefined) { tape.land(e.a, e.b); taken = dawLink(); } }
    return;
  }
  // the booth: what's on someone's decks, or a press on yours
  if (e.t === "deck") { if (decks) decks.heard(from, e); else booth.heard(from, e, performance.now(), false); return; }
  // their mixer's faders and knobs: the 3D mixer's caps go there, and their hand to what moved
  if (e.t === "mix") return void boothGear.mixed(e, performance.now() / 1000);
  if (e.t === "press") {
    // whoever's at the table, their hand goes to it on every page
    if (e.press === "jog" ? e.touch : e.press !== "cueUp") boothGear.reached(e.side, e.press, performance.now() / 1000);
    // a press on one of my decks: it plays here, and their fingers leave prints in the dust on it. `to` names one of my
    // seats, but my phone's remote is me too (one id, random peer numbers), so the deck held on this page is what says
    // the press is mine, not which of my seats sorts first
    const held = decks?.view(e.side);
    if (peerIds[e.to] !== rights.me || !held?.name || held.who !== null) return;
    decks?.heard(from, e);
    if (e.press === "jog" ? e.touch : e.press !== "cueUp") boothGear.pressed(e.side, e.press);
    return;
  }
  hear(jam, from, e);
  if (e.t === "wear") people();
  if (e.t === "guitar") {
    far.heard(from, e); deskSync();
    if (e.setup) peerSetups.set(from, e.setup); else peerSetups.delete(from);
    if (e.track === null) { plugged.delete(from); mics.delete(from); lags.delete(from); guitars?.stopHearing(from); recorder.unplugged(from); }
    else {
      const had = plugged.has(from);
      plugged.set(from, e.track); if (e.mic) mics.add(from); else mics.delete(from);
      if (e.rig) peerBoards.set(from, e.rig); else peerBoards.delete(from);
      // a change to their board says it again: the call is already up
      if (had) hearGuitars(); else guitars?.ask(from);
    }
    return;
  }
  if (e.t === "pa") { if (e.on) paOn.set(from, e.name ?? ""); else paOn.delete(from); pa?.heardSay(from, e.on, e.name); return; }
  if (e.t === "play" || e.t === "stop") return void playGroove(e.t === "play", false);
  // a far plugin's track: kept quiet here, its sound in slices
  if (e.t === "plugin") { far.heard(from, e); deskSync(); return; }
  if (!sounds(mutes, from, e)) return;
  if (far.heard(from, e)) return;
  for (const m of band.heard(from, e)) out?.send(m);
}

// ---- the shared clock (src/clock.ts): the leader's time, the groove and click on it, and how you hear the others ----
const wall = () => performance.timeOrigin + performance.now();
const band = new Band(() => ({ bpm: project.bpm, loopBeats: loopBeats(project) }), wall);
/** Everyone else's guitars and plugin tracks, coming in as slices (src/studio/plugin-line.ts). */
const far = new FarSound(band, (m) => out?.send(nearby(m)));
/** Out on the grounds, someone's guitar or mic heard a loop late is as far off as they stand (hear.ts), as their call is. */
const nearby = (m: ToWorklet) => (def.outdoor && band.listen === "loop" && m.t === "sound" && !far.isPlugin(m.peer, m.track) ? fadeSlice(m, jam.others.get(m.peer)?.at, jam.me) : m);

// ---- Rec (src/studio/take-rec.ts): one loop of a player's input as a take on a track, heard here as on the sesh page ----
const takes = new TakeShelf();
const syncTakes = (p: Project) => { if (out) takes.sync(p, (m) => out?.send(m)); };
const recorder = new Recorder({
  project: () => project,
  beat: () => (band.synced ? band.beat() : null),
  land(track, take, chunks, pcm) {
    takes.keep(take.id, pcm);
    for (const c of chunks) net?.take(c);
    player.edit({ t: "take", track, take });
  },
  say: (why) => void say({ ok: false, why }),
});
far.tap = recorder;
setInterval(() => recorder.tick(), 500);
/**
 * R, or the harness: record `peer`'s input (0 you; left out: yours if it's in, else whoever's you look at, else the
 * first in), onto `pick` if you lead and name a track. R while recording lands what came in.
 */
function record(peer?: number, pick?: number) {
  if (recorder.rec) return recorder.land();
  if (!may(player).edit) return void say({ ok: false, why: "Rec puts a take in the sesh: the leader hasn't let you edit" });
  if (pick !== undefined && !iLead()) return void say({ ok: false, why: "The leader picks the track a take goes on" });
  const looked = facing(jam);
  const who = peer ?? (myGuitar !== null ? 0 : looked !== null && plugged.has(looked) ? looked : plugged.keys().next().value);
  const line = who === 0 ? myGuitar : who === undefined ? undefined : plugged.get(who);
  if (who === undefined || line === undefined || line === null) return void say({ ok: false, why: "Nobody's input is in to record: I plugs yours in" });
  const input = who === 0 ? myInput : mics.has(who) ? "mic" : "guitar";
  recorder.start(who, line, who === 0 ? `your ${input}` : `${jam.others.get(who)?.name || "Someone"}'s ${input}`, pick);
}
// ---- Jam | Record (jam-take.ts): one room, QDAW always behind it. Jam keeps a rolling tape of everyone's notes, so
// Keep that lands what was just played; Record counts in a bar and lands everything played until Jam again ----
const tape = new NoteTape();
/** The beat now on the shared clock, or this page's own before it's known (a room alone, offline). */
const nowBeat = () => (band.synced ? band.beat() : (performance.now() / 60_000) * project.bpm);
/** Record's first beat while the room records (yours or someone's), and whose (0 you); null in Jam. */
let recFrom: number | null = null, recBy = 0;
/** QDAW's page with the room's last take on it, once there is one. */
let taken: string | null = null;
/** QDAW for this sesh, with the way back to this room (and the seat you're at) for its Back to the room. */
function dawLink(): string {
  if (!here) return "/";
  const back = new URL(inviteLink(location.origin, here.room, here.studio, here.name));
  if (jam.me.seat) back.searchParams.set("sit", jam.me.seat);
  return dawHref(here.room, back.pathname + back.search, mySeat()?.track);
}
/** Lands what the tape holds from `from` to now in the sesh, and tells the room it's landed. */
function landTake(from: number): boolean {
  const to = nowBeat(), hits = tape.between(from, to), r = takeOps(project, hits, to);
  if (typeof r === "string") { say({ ok: false, why: r }); return false; }
  for (const op of r.ops) player.edit(op);
  const a = Math.max(0, Math.min(from, ...hits.map((h) => h.on)));
  tape.land(a, to);
  live({ t: "rec", on: false, a, b: to });
  taken = dawLink();
  const names = r.tracks.map((t) => project.tracks[t]?.name ?? "a track").join(", ");
  flash = { text: `Kept ${r.notes} note${r.notes === 1 ? "" : "s"} on ${names}${r.grew ? `, the loop now ${r.bars} bars` : ""}. Open in QDAW to see it`, until: performance.now() + 3500 };
  return true;
}
const mayTake = () => { if (may(player).edit) return true; say({ ok: false, why: "A take goes in the sesh: the leader hasn't let you edit" }); return false; };
/** Jam: from Record, Stop lands the take. */
function jamMode() {
  if (recFrom === null) return;
  const from = recFrom;
  recFrom = null;
  if (nowBeat() < from) { live({ t: "rec", on: false, b: from }); return void say({ ok: false, why: "Record stopped in the count-in: nothing taken" }); }
  if (!landTake(from)) live({ t: "rec", on: false, b: from });
}
/** Record: every seat's track, from the bar after a bar's count-in. */
function recordMode() {
  if (recFrom !== null || !mayTake()) return;
  recFrom = recordStart(nowBeat()); recBy = 0; counted = -1;
  live({ t: "rec", on: true, b: recFrom });
  void startAudio();
}
function keepThat() { if (recFrom === null && mayTake()) landTake(-Infinity); }
const toggleTake = () => (recFrom === null ? recordMode() : jamMode());
/** The count-in's clicks on this machine, a higher one on the bar. */
let counted = -1;
function countClick(left: number) {
  if (!out || left === counted) return;
  counted = left;
  const { ctx } = out, o = new OscillatorNode(ctx, { frequency: left === 4 ? 1760 : 1320 }), g = new GainNode(ctx, { gain: 0 });
  g.gain.setTargetAtTime(0.25, ctx.currentTime, 0.001); g.gain.setTargetAtTime(0, ctx.currentTime + 0.03, 0.02);
  o.connect(g).connect(bus?.music ?? out.speakers); o.start(); o.stop(ctx.currentTime + 0.2);
}
const takeBar = mountTakeBar($("hud"), { jam: jamMode, record: recordMode, keep: keepThat });
/** Where you sit, as QDAW sees it: the track the seat plays, or null on your feet. */
function mySeat(): Seat | null {
  const s = spotOf(jam, jam.me.seat);
  return s && phase === "play" ? { label: s.label, drums: s.kind === "drums", track: trackFor(s, project) } : null;
}
/** Someone else is at an instrument (the kit, or a seat that plays a track: not the couch or the desk), or has a mic or guitar in. */
const othersPlay = () => plugged.size > 0 || [...jam.others.values()].some((o) => { const s = spotOf(jam, o.seat); return !!s && (s.kind === "drums" || trackFor(s, project) >= 0); });
// sat down, QDAW's own Play, Rec, BPM and your track's M and S, in the dock (curate.ts)
const strip = mountStrip({
  project: () => project, seat: mySeat, may: () => may(player), edit: (op) => player.edit(op),
  playing: () => transport.playing, play: (on) => playGroove(on),
  rec: () => ({ on: recFrom !== null, left: recFrom === null ? 0 : Math.min(4, Math.max(0, Math.ceil(recFrom - nowBeat()))) }), record: toggleTake,
});
const takeNow = () => ({ mode: recFrom === null ? "jam" : "rec", open: taken });
addCommands([
  { group: "Studio", name: "studio_jam", title: "Jam", description: "Jam: play freely, nothing to set up. From Record it stops and leaves the take in QDAW (\\ or Start switches).", execute: () => { jamMode(); return takeNow(); } },
  { group: "Studio", name: "studio_record", title: "Record", description: "Record: every player's notes on the track of the instrument they sit at, from the bar after a bar's count-in, until Jam.", execute: () => { recordMode(); return takeNow(); } },
  { group: "Studio", name: "studio_keep", title: "Keep that", description: "In Jam, keep what everyone played in the last few minutes as a take in QDAW, though Record was off.", execute: () => { keepThat(); return takeNow(); } },
  { group: "Studio", name: "studio_open_daw", title: "Open in QDAW", description: "QDAW's page for this room's sesh, with the takes laid out; Back to the room comes back here.", agent: false, execute: () => location.assign(dawLink()) },
]);
setInterval(() => {
  const b = nowBeat(), left = recFrom === null ? 0 : Math.ceil(recFrom - b);
  tape.trim(b, project.bpm);
  if (recFrom !== null && left > 0 && left <= 4) countClick(left);
  takeBar.show(phase === "play");
  takeBar.paint({ rec: recFrom !== null, by: recFrom !== null && recBy ? jam.others.get(recBy)?.name || "Someone" : "", countIn: Math.max(0, left), seconds: recFrom === null || left > 0 ? 0 : ((b - recFrom) * 60) / project.bpm, open: mySeat() ? dawLink() : taken });
  if (phase === "play") strip.paint();
}, 100);
/**
 * The sesh's desk beyond the tracks, as FM DAW's Mixer tab sets it (src/mixer.ts): the sound that comes here in slices
 * plays on its player's channel, and the aux 2 return plays what the sesh's gear room has cabled into it.
 */
const deskFeed = new DeskFeed((m) => out?.send(m));
const atWall = new GearHands(def, (op) => net?.studio(op));
/** The setup lessons at the gear wall (lessons.ts): started from the ? card, shown at the top left as you go. */
const lessons = new Lessons(atWall, {
  rig: () => (def.outdoor ? roomRig(def).id : null),
  // the lesson's crossover is yours alone to get wrong: it is set on this page, and the sesh's comes back after
  bands: () => xo.bands(), set: (bands) => paRoom?.setBands(bands) ?? false,
  subAheadM: () => xo.subAheadM(), setSubAhead: (m) => xo.setSubAhead(m),
  reset: () => { xo.setSubAhead(0); ampsOver(true); },
});
/** Start a setup lesson; the crossover's opens its plot to work at. */
function learn(id: string) {
  const a = lessons.start(id, jam);
  if (a.ok) show?.lessonStarted(id);
  if (a.ok && id === "crossover") xoPanel.toggle(true);
  return say(a);
}
// the guide (lesson-guide.ts): each new step flies the view to the gear on the wall and back; Show me or the pad's X again
const guideCam = new GuideCam();
let learning: ReturnType<typeof mountLearningMode> | null = null; // made with the room's own buttons, below
const lessonCard = mountLessonCard($("hud"), lessons, {
  learning: (s) => learning?.tab(s) ?? null,
  guide: roomGuide(guideCam, {
    target: () => { const m = lessons.state()?.mark, at = m && markAt(atWall.room, m); if (!at) return null; const v = gearScene.group.localToWorld(new THREE.Vector3(...at)); return [v.x, v.y, v.z]; },
    eye: () => cameraPose(jam),
    say: (text) => { flash = { text, until: performance.now() + 4000 }; },
    can: () => phase === "play" && !panelOpen(),
  }),
});
/** Start the lesson a link asked for (?lesson=), waiting up to ten seconds for the sesh's gear where the lesson brings a kit. */
function learnWhenReady(id: string, tries = 40) {
  if (bringsKit(id) && !atWall.joined && tries > 0) { setTimeout(() => learnWhenReady(id, tries - 1), 250); return; }
  learn(id); lessonCard.frame();
}
let lessonTick = 0, lessonMark: Mark | null = null;
/** Your lesson as the room last heard it (class.ts): said when it changes, and again when someone new comes in. */
let myLine = lessonLine(null, []), saidLine = JSON.stringify(myLine);
const classCard = mountClassCard($("hud"), () => classOf(jam, myLine));
/** How many finished lessons have put their gear on your list (LESSON_GEAR, #7531). */
let gearKept = 0;
function sayLesson() {
  if (lessons.finished.size > gearKept) {
    gearKept = lessons.finished.size;
    const add = [...lessons.finished].map((l) => LESSON_GEAR[l]);
    void youOnAccount(token, eq.ready).then((ok) => { const was = loadYou().gear, gear = [...new Set([...was, ...add])]; if (ok && gear.length > was.length) setYou({ gear }); });
  }
  myLine = lessonLine(lessons.state(), lessons.finished);
  const s = JSON.stringify(myLine);
  if (s !== saidLine) { saidLine = s; live(myLine); }
}
const lit = new LanternsHere(def, (m) => net?.lantern(m), scene);
/** The sesh's gear room as the World keeps it, kept in step by the wall's hands: what the desk reads (aux 2) and shows. */
const gearRoom = { get patch() { return atWall.room.studio.patch; } };
/**
 * Everyone with a channel on the desk here: whoever the live line plays sound for, and you while your guitar is in
 * (number 0: nothing of yours comes in, but a solo on your channel quiets the rest for you as for everyone).
 */
function heardPlayers(): HeardPlayer[] {
  const others = far.players().flatMap((peer) => { const who = peerIds[peer]; return who ? [{ peer, who, name: "" }] : []; });
  return myGuitar !== null && rights.me ? [...others, { peer: 0, who: rights.me, name: "" }] : others;
}
function deskSync() {
  deskFeed.sync(project, heardPlayers(), auxGear(gearRoom.patch).settings);
}
/** What the audio thread last said: the beat it is on, whether it follows the clock, sound that came too late, the groove. */
let transport = { abs: 0, synced: false, late: 0, playing: false };
/** P, or anyone's Play on the live line: the groove and its click, on the shared beat, for everyone. */
function playGroove(on: boolean, tell = true) {
  if (on && !transport.playing) { out?.send({ t: "metro", on: true }); out?.send({ t: "play", countIn: 0 }); }
  else if (!on) out?.send({ t: "stop" });
  transport.playing = on;
  if (tell) live({ t: on ? "play" : "stop" });
}
/** C: hear the others a loop late, as it comes, or (the leader) at the desk. */
function setListen(l?: Listen) {
  const ok = LISTENS.filter((x) => x !== "desk" || iLead());
  band.listen = l && ok.includes(l) ? l : ok[(ok.indexOf(band.listen) + 1) % ok.length];
  hearGuitars();
  flash = { text: band.listen === "loop" ? "Hearing the band a loop late, in time" : band.listen === "desk" ? "At the desk: the whole band 150 ms late, lined up" : "Hearing everyone as it comes", until: performance.now() + 1800 };
  return band.listen;
}
function pingLeader() {
  band.leading(!!status.floor?.host);
  const m = status.state === "online" ? band.ping() : null;
  if (m) net?.clock(m);
  setTimeout(pingLeader, band.clock.every);
}
setTimeout(pingLeader, 200);
// the audio thread's grid, from what the speakers play right now, and the slices of sound coming due
setInterval(() => {
  band.step(transport.playing);
  if (!out) return;
  const ts = out.ctx.getOutputTimestamp();
  if (ts.contextTime !== undefined && ts.performanceTime !== undefined) out.send(band.grid(ts.contextTime, performance.timeOrigin + ts.performanceTime));
  for (const m of band.due().map(nearby)) out.send(m, m.t === "sound" ? [m.pcm.buffer] : []);
}, 50);
// ---- mutes: yours (the room, or one person) and the leader's for everyone ----
const mutes = noMutes();
/** Which person each peer on the live line is, from the World's grants. */
let peerIds: Record<string, string> = {};
/** The World's last grants message: the grants, the raised hands, who's in. */
let lastGrants: GrantServer | null = null;
const marksOf = (who: string | undefined) => marks(lastGrants, status.floor?.state, who, rights.guests);
/** A grant taken back stops what it let out: your mic or guitar comes out, your set comes off the PA. */
function enforce() {
  const allow = may(player);
  if (myGuitar !== null && !(myInput === "mic" && !myAux ? allow.speak : allow.play)) void guitar();
  if (myPa && !allow.play) void playToRoom(null);
  showDrawn();
}
/** The room's lamps and the truss as the light desk has them (stage-lights.ts). */
const lampBase = new WeakMap<THREE.Light, number>();
let lit0: number | null = null, lightsWere = "";
/** The show desk's lamps as the room has them, handed to the desk once it's up (show.ts follow). */
let showLamps: (data: readonly number[] | undefined) => void = () => {};
/** The show desk drawn again, once it's up: the room's lights or your grants changed. */
let showDrawn: () => void = () => {};
function lightRoom() {
  const l = project.lights ?? HOUSE_LIGHTS, { lamps, ...room } = l, key = JSON.stringify(room);
  showLamps(lamps);
  // a room nobody has touched the desk of is left as it was built
  if (key === lightsWere || (!lightsWere && !project.lights)) return showDrawn();
  lightsWere = key;
  const gain = LEVEL_GAIN[l.level];
  scene.traverse((o) => {
    if (!(o instanceof THREE.Light)) return;
    // a fixture follows the room only while the show desk leaves it alone
    const f = fixtureOf(o);
    if (f) return f.dim(gain);
    const base = lampBase.get(o) ?? o.intensity;
    lampBase.set(o, base);
    o.intensity = base * gain;
  });
  lit0 ??= scene.environmentIntensity;
  scene.environmentIntensity = lit0 * gain;
  picture.stage?.(l);
  showDrawn();
}
function setLights(change: Partial<StageLights>) {
  if (!may(player).lights) return say({ ok: false, why: "The lights aren't yours to run: the leader grants Lights" });
  player.edit({ t: "lights", lights: { ...(project.lights ?? HOUSE_LIGHTS), ...change } });
  return { ok: true as const };
}
function toggle(name: string, on: boolean, act: () => void) {
  const b = document.createElement("button");
  b.type = "button"; b.className = "ghost"; b.textContent = name; b.setAttribute("aria-pressed", String(on));
  b.addEventListener("click", act);
  return b;
}
/** The leader's switches for each person: what they may do, a symbol each, none of them on being listen only. */
const SWITCHES: [Can, string][] = [["play", "Instruments"], ["edit", "Groove"], ["mix", "Console"], ["lights", "Lights"], ["speak", "Speak"]];
/** A button that is a grant's symbol, its word for a screen reader and a hover. */
function symbol(icon: PermIcon, word: string, act: () => void, on?: boolean) {
  const b = toggle("", !!on, act);
  b.innerHTML = permSvg(icon); b.title = word; b.setAttribute("aria-label", word);
  if (on === undefined) b.removeAttribute("aria-pressed");
  return b;
}
/** A raised hand as the leader answers it: what they ask for, then Yes and No. */
function answers(who: string, hand: Can, name: string) {
  const row = document.createElement("div"), asks = document.createElement("span");
  row.className = "answer";
  asks.innerHTML = permSvg("hand") + permSvg(hand); asks.title = `${name} asks ${hand === "lights" ? "for the lights" : `to ${hand}`}`;
  asks.setAttribute("role", "img"); asks.setAttribute("aria-label", asks.title);
  row.append(asks, ...[true, false].map((yes) => symbol(yes ? "yes" : "no", yes ? `Yes, ${name}` : `No, ${name}`, () => net?.grant({ t: "answer", who, yes }))));
  return row;
}
function switches(who: string, name: string) {
  const has = (c: Can) => mayHere(rights.guests, rights.grants!, status.floor?.state ?? "free", who, false, c);
  const row = document.createElement("div");
  row.className = "cans"; row.setAttribute("role", "group"); row.setAttribute("aria-label", `What ${name} may do`);
  // someone on the guest list has their role's grants: the list changes them, not these switches
  if (rights.guests?.guests[who]) {
    row.textContent = `On the guest list: ${SWITCHES.flatMap(([c, w]) => (has(c) ? [w] : [])).join(", ") || "Listen only"}`;
    return row;
  }
  const now = () => SWITCHES.flatMap(([c]) => (has(c) ? [c] : []));
  for (const [c, word] of SWITCHES) row.append(symbol(c, word, () => net?.grant({ t: "grant", who, can: has(c) ? now().filter((x) => x !== c) : [...now(), c] }), has(c)));
  row.append(symbol("listen", "Listen only", () => net?.grant({ t: "grant", who, can: [] }), !now().length));
  return row;
}
/** H, or the button on the room's page: raise your hand to play. */
function raise() {
  if (may(player).play) return void say({ ok: false, why: "You may play already" });
  if (rights.asked !== "play") { net?.grant({ t: "ask", can: "play" }); rights.asked = "play"; }
  say({ ok: false, why: "Your hand is up: the leader answers Yes or No" });
  people();
}
const iLead = () => !!rights.grants && !!rights.me && leaders(rights.grants).includes(rights.me);
const leaderMuted = (peer: number) => !!rights.grants && isMuted(rights.grants, peerIds[peer]);
const letGo = (notes: { track: number; midi: number }[]) => { for (const n of notes) out?.send({ t: "off", ...n }); };
function mutePerson(peer: number, on?: boolean) { letGo(mutePeer(mutes, jam, peer, on)); people(); }
function muteAll(on?: boolean) { letGo(muteRoom(mutes, jam, on)); people(); }
/** The leader mutes this person for everyone (the World checks it's the leader). */
function muteForAll(peer: number, on: boolean) { const who = peerIds[peer]; if (who) net?.grant({ t: "mute", who, on }); }
/** Everyone else in the room for the social panel: their grants as words, and for the leader a raised hand to answer,
 *  the switches and the mute for everyone, under the line that says they are the event's. */
function roster() {
  const lead = iLead();
  const rows = [...jam.others].map(([peer, o]) => {
    const who = peerIds[peer], m = marksOf(who), name = o.name || "Someone";
    const li = document.createElement("li"), n = document.createElement("span");
    n.textContent = [name, ...words(m)].join(", ");
    li.append(n);
    if (lead && who && m.hand) li.append(answers(who, m.hand, name));
    if (lead && who && !leaders(rights.grants!).includes(who)) li.append(switches(who, name));
    if (lead) {
      const was = leaderMuted(peer), label = was ? `Unmute ${name} for everyone` : `Mute ${name} for everyone`;
      const all = toggle("", was, () => muteForAll(peer, !was));
      all.append(icon(was ? "volume-x" : "volume-2", 20)); all.title = label; all.setAttribute("aria-label", label);
      li.append(all);
    }
    return li;
  });
  if (lead && rows.length) { const top = document.createElement("li"); top.append(scopeLine("event", "What each person may do, for the whole room.")); rows.unshift(top); }
  return rows;
}
/** The people list in You > Sound: each one with your mute and your level for them. What the leader does to them is the roster's. */
function people() {
  const list = $("people");
  $("mute-room").textContent = mutes.room ? "Unmute for me" : "Mute for me";
  list.replaceChildren();
  for (const [peer, o] of jam.others) {
    const li = document.createElement("li"), n = document.createElement("span");
    const who = peerIds[peer], m = marksOf(who);
    n.textContent = [o.name || "Someone", ...words(m)].join(", ");
    const b = document.createElement("button");
    b.type = "button"; b.className = "ghost"; b.textContent = mutes.peers.has(peer) ? "Unmute" : "Mute";
    b.addEventListener("click", () => mutePerson(peer));
    // their level for you, beside the mute
    const vol = document.createElement("input");
    vol.type = "range"; vol.min = "0"; vol.max = "1"; vol.step = "0.01"; vol.className = "person-level"; vol.dataset.peer = String(peer);
    vol.value = String(peerLevel(levels, peer)); vol.title = `${o.name || "Someone"}'s volume, for you`; vol.setAttribute("aria-label", vol.title);
    vol.addEventListener("input", () => setPersonLevel(peer, Number(vol.value)));
    li.append(n, vol, b);
    list.append(li);
  }
  $("people-none").hidden = jam.others.size > 0;
  social?.redraw();
  chatBox?.redraw();
  curated?.faces([...jam.others.values()].map((o) => o.name || "Someone"));
  hereLine();
  const me = marksOf(rights.me ?? undefined);
  $("me-may").textContent = !lastGrants ? "" : me.lead ? "You lead" : me.listen ? (me.hand === "play" ? "Hand up" : me.as) : "You play";
  $("raise").hidden = !lastGrants || !me.listen || me.hand === "play";
}
$("mute-room").addEventListener("click", () => muteAll());
$("raise").addEventListener("click", () => raise());
function onGone(from: number) {
  mutes.peers.delete(from); levels.peers.delete(from);
  plugged.delete(from); mics.delete(from); lags.delete(from); peerSetups.delete(from); guitars?.gone(from); recorder.unplugged(from);
  paOn.delete(from); pa?.gone(from); booth.gone(from);
  far.gone(from); deskSync();
  // what they held lets go now, and again when it would have, for a listener a loop behind
  for (const k of jam.others.get(from)?.held ?? []) { const [track, midi] = k.split(":").map(Number); out?.send({ t: "off", track, midi }); for (const m of band.heard(from, { t: "off", track, midi, b: band.beat() })) out?.send(m); }
  gone(jam, from);
  dropPerson(from);
  people();
}
// ---- made instruments: a seat at its track, and a synth grown from its seed (src/studio/instrument.ts) ----
const madeGroup = new THREE.Group();
scene.add(madeGroup);
let madeKey = "";
function drawMade() {
  syncRoom(player);
  const key = JSON.stringify(project.instruments ?? []);
  if (key === madeKey) return;
  madeKey = key;
  for (const c of [...madeGroup.children]) {
    madeGroup.remove(c);
    c.traverse((o) => { if (o instanceof THREE.Mesh) { o.geometry.dispose(); for (const mt of [o.material].flat()) mt.dispose(); } });
  }
  for (const m of project.instruments ?? []) {
    // one of the classic families, picked by its voice and seed (gear-models.ts madeKind), its keys toward the seat:
    // the model's front is +z, the seat looks down -z at yaw 0
    const s = madeSpot(m), b = thingBox(s), model = new THREE.Group();
    model.add(keysSynth(s, madeKind(m.voice, m.seed)).synth.group);
    model.position.set(b.cx, 0, b.cz); model.rotation.y = s.yaw;
    const seat = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.16, 0.06, 16), std("#2e3439"));
    const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.03, 0.45, 8), std("#8a8f94", { metalness: 0.6 }));
    seat.position.set(s.at[0], 0.45, s.at[1]); leg.position.set(s.at[0], 0.225, s.at[1]);
    madeGroup.add(model, seat, leg);
  }
}
// ---- what the room has added to it (addables.ts, #7529): 3D gear and app screens, the sesh's, for everyone in it ----
const addedGroup = new THREE.Group();
scene.add(addedGroup);
// the room's own things (the live room's Eurorack wall, eurorack-wall.ts), drawn once: no one takes them away
const roomOwn = new THREE.Group();
for (const a of def.added ?? []) roomOwn.add(addedThing(a));
scene.add(roomOwn);
/** Everything added that a click can land on: the room's own, then the sesh's. */
const allAdded = (): readonly Added[] => [...(def.added ?? []), ...(project.added ?? [])];
/** The video screens' players (video-screen.ts, #7569): YouTube laid over its screen, a file on it, at the room's second. */
const videos = here ? new VideoScreens(canvas, scene) : null;
let addedKey = "";
let addPanel: ReturnType<typeof mountAddPanel> | null = null;
/** Moving, turning, lifting and copying what's added (arrange.ts), and the bare floor the next thing goes on. */
let arrange: Arrange | null = null, addSpot: [number, number] | null = null;
/** What each model was drawn from but for where it stands: one that only moved is moved, not built again. */
const drawnAs = new Map<string, string>();
const builtFrom = (a: Added) => `${a.id} ${a.form} ${a.video?.src ?? ""}${a.setup ? JSON.stringify(a.setup) : ""}`;
/** Plug in (plug-in.ts): the bar's button and its panel, in a room. */
let plugIn: ReturnType<typeof mountPlugIn> | null = null;
function drawAdded() {
  const key = JSON.stringify(project.added ?? []);
  if (key === addedKey) return;
  addedKey = key;
  const list = project.added ?? [];
  for (const c of [...addedGroup.children]) {
    const k = String(c.userData.added), a = list.find((x) => x.key === k);
    if (a && drawnAs.get(k) === builtFrom(a)) { c.position.set(a.at[0], a.y ?? 0, a.at[1]); c.rotation.y = a.yaw; continue; }
    drawnAs.delete(k);
    addedGroup.remove(c);
    dropAdded(c);
  }
  for (const a of list) if (!drawnAs.has(a.key)) { drawnAs.set(a.key, builtFrom(a)); addedGroup.add(addedThing(a)); }
  videos?.sync(list, addedGroup);
  addPanel?.refresh();
  videoPanel?.refresh();
}
/** Put a thing in the room in front of you, as this form (`setup`: the saved pedalboard or amp it is): clear of the walls, the seats and what's added already. */
function addThing(id: AddableId, want?: Form, setup?: PlacedSetup): { ok: true; added: Added } | { ok: false; why: string } {
  if (!here) return { ok: false, why: "Not in a room" };
  if (!may(player).play) return { ok: false, why: "Listen only: the leader hasn't let you play" };
  const a = ADDABLES[id], form = firstForm(a, want);
  const fx = -Math.sin(jam.me.yaw), fz = -Math.cos(jam.me.yaw), ahead: [number, number] = addSpot ?? [jam.me.x + fx * 1.8, jam.me.z + fz * 1.8];
  const now = project.added ?? [];
  // what's added already stands as a seat to keep clear of
  const room = roomWith(def, project), kept = { ...room, spots: [...room.spots, ...now.map((x): Spot => ({ id: x.key, kind: "keys", label: "", at: [x.at[0], x.at[1]], yaw: x.yaw, thing: MADE_THING }))] };
  const at = place(kept, ahead)?.at ?? ahead;
  const yaw = Math.round(Math.atan2(jam.me.x - at[0], jam.me.z - at[1]) * 1000) / 1000;
  const added: Added = { key: `${id.slice(0, 20)}-${Date.now().toString(36)}`, id, form, at: [at[0], at[1]], yaw, ...(setup && { setup }) };
  const full = tooMuch([...now, added]);
  if (full) return { ok: false, why: full };
  editAdded([...now, added]);
  addSpot = null;
  flash = { text: touch ? "Hold a finger on it to move it" : "Right-click it to move it", until: performance.now() + 4000 };
  return { ok: true, added };
}
/** Your edits to what's added, oldest first, for undo. This page's own: it takes back nobody else's. */
const addedSteps: Step[][] = [];
/** Everything you do to what's added goes through here: the room is told, and undo can take it back. */
function editAdded(added: Added[]) {
  const steps = stepsOf(project.added ?? [], added);
  if (!steps.length) return;
  addedSteps.push(steps);
  if (addedSteps.length > 100) addedSteps.shift();
  player.edit({ t: "added", added });
}
/** Take back the last thing you did to what's added that still stands. Why not, or null. */
function undoAdded(): string | null {
  if (!may(player).play) return "Listen only: the leader hasn't let you play";
  for (let steps = addedSteps.pop(); steps; steps = addedSteps.pop()) {
    const list = undone(project.added ?? [], steps);
    if (!list) continue;
    const full = tooMuch(list);
    if (full) { addedSteps.push(steps); return full; }
    player.edit({ t: "added", added: list });
    return null;
  }
  return "Nothing to undo in this room";
}
/** The room what's added stays inside. */
const addBounds = (): Bounds => ({ w: def.size.w, d: def.size.d, up: def.outdoor ? MAX_LIFT : clamp(def.size.h - 0.5, 0, MAX_LIFT) });
/** Stand an added thing somewhere else, or a copy of it: an agent's way to what arrange.ts does by hand. */
function arrangeThing(g: { key: string; at?: number[]; turn?: number; up?: number; copy?: boolean }): { ok: true; added: Added } | { ok: false; why: string } {
  if (!may(player).play) return { ok: false, why: "Listen only: the leader hasn't let you play" };
  let list = [...(project.added ?? [])], key = g.key;
  if (g.copy) {
    const a = list.find((x) => x.key === key), r = copied(list, key, `${(a?.id ?? "").slice(0, 20)}-${Date.now().toString(36)}`, addBounds());
    if ("why" in r) return { ok: false, why: r.why };
    list = r.list; key = r.copy.key;
  }
  const a = list.find((x) => x.key === key);
  if (!a) return { ok: false, why: "That isn't in the room" };
  const was = poseOf(a);
  list = posed(list, key, settle({ at: [g.at?.[0] ?? was.at[0], g.at?.[1] ?? was.at[1]], yaw: g.turn === undefined ? was.yaw : (g.turn * Math.PI) / 180, y: g.up ?? was.y }, addBounds()));
  editAdded(list);
  return { ok: true, added: list.find((x) => x.key === key) ?? a };
}
/** The added thing nearest you, or null. */
const nearestAdded = () => [...(project.added ?? [])].sort((a, b) => Math.hypot(a.at[0] - jam.me.x, a.at[1] - jam.me.z) - Math.hypot(b.at[0] - jam.me.x, b.at[1] - jam.me.z))[0] ?? null;
function removeThing(key: string): string | null {
  if (!may(player).play) return "Listen only: the leader hasn't let you play";
  const now = project.added ?? [];
  if (!now.some((x) => x.key === key)) return "That isn't in the room";
  editAdded(now.filter((x) => x.key !== key));
  return null;
}
/** Change a video screen's video for everyone in the room: `change` gives the new one, or why not. */
function editVideo(key: string, change: (v: ScreenVideo | undefined) => ScreenVideo | string): string | null {
  if (!may(player).play) return "Listen only: the leader hasn't let you play";
  const now = project.added ?? [], a = now.find((x) => x.key === key);
  if (!a || !ADDABLES[a.id].video) return "That isn't a video screen in this room";
  const v = change(a.video);
  if (typeof v === "string") return v;
  editAdded(now.map((x) => (x.key === key ? { ...x, video: v } : x)));
  return null;
}
/** Put a pasted YouTube link (or id) or a video file's address on a screen, playing from its start. */
const setVideo = (key: string, text: string) => editVideo(key, () => {
  const src = sourceOf(text);
  return src ? { src: src.kind === "tube" ? src.id : src.url, from: Math.round(roomNow()) } : "Paste a YouTube link, or a video file's address (.mp4 or .webm)";
});
const playPauseVideo = (key: string) => editVideo(key, (v) => (v ? toggled(v, roomNow()) : "Pick a video for it first"));
/** The video screen nearest you, or null. */
function nearestVideo(): Added | null {
  const all = (project.added ?? []).filter((a) => ADDABLES[a.id].video);
  return all.sort((a, b) => Math.hypot(a.at[0] - jam.me.x, a.at[1] - jam.me.z) - Math.hypot(b.at[0] - jam.me.x, b.at[1] - jam.me.z))[0] ?? null;
}
/** A screen's middle on the page, px, or null when it's behind you, off the page or more than 12 m off. */
function addedOnScreen(key: string): [number, number] | null {
  const a = allAdded().find((x) => x.key === key);
  if (!a || Math.hypot(a.at[0] - jam.me.x, a.at[1] - jam.me.z) > 12) return null;
  const v = screenMiddle(a).project(camera);
  if (v.z > 1 || Math.abs(v.x) > 1 || Math.abs(v.y) > 1) return null;
  return [Math.round((v.x + 1) / 2 * innerWidth), Math.round((1 - v.y) / 2 * innerHeight)];
}
/** The app or video screen a tap or click at (x, y) lands on (within its panel's size on the page), or null. */
function screenAt(x: number, y: number): Added | null {
  let best: Added | null = null, bestD = Infinity;
  for (const a of allAdded()) {
    if (a.form !== "app" && !ADDABLES[a.id].video && !ADDABLES[a.id].opens) continue;
    const p = addedOnScreen(a.key);
    if (!p) continue;
    const far = Math.max(1, Math.hypot(a.at[0] - jam.me.x, a.at[1] - jam.me.z)), reach = Math.max(40, 0.6 * innerHeight / far);
    const d = Math.hypot(p[0] - x, p[1] - y);
    if (d < reach && d < bestD) { best = a; bestD = d; }
  }
  return best;
}
/** Open the app a screen shows, its full page (carrying the room along where the app does). */
function openScreen(a: Added) {
  if (ADDABLES[a.id].video) { document.exitPointerLock?.(); return videoPanel?.open(a.key); }
  const app = ADDABLES[a.id].app;
  if (!app) return;
  document.exitPointerLock?.();
  location.href = app.path ? appLink(app.path, app.href) : app.href;
}
const formWord = (f: Form) => (f === "3d" ? "in 3D" : "as a screen");
// Cmd+K: "Add <thing>" (and, for one with both, "in 3D" and "as a screen"); an agent's studio_add and studio_remove
addCommands([
  ...ADDABLE_IDS.flatMap((id) => {
    const a = ADDABLES[id], forms = formsOf(a);
    return forms.map((f) => ({
      group: "Add", name: `studio_add_${id.replace(/-/g, "_")}${forms.length > 1 ? `_${f}` : ""}`, agent: false, icon: a.icon,
      title: forms.length > 1 ? `Add ${a.name} ${formWord(f)}` : `Add ${a.name}`,
      description: `Put ${a.name} in the room in front of you ${formWord(f)}, for everyone in it.`,
      execute: () => { const r = addThing(id, f); say(r.ok ? { ok: true } : r); return r; },
    }));
  }),
  { group: "Add", name: "studio_add", palette: false, title: "Add to the room",
    description: `Put a thing in the room in front of you, for everyone in it (needs play). thing: a catalog id (${ADDABLE_IDS.join(", ")}) or its name; form: "3d" (a model) or "app" (a screen that opens the app's page), left out its first. Answers with what went in, its key and where it stands.`,
    inputSchema: { type: "object", properties: { thing: { type: "string" }, form: { type: "string", enum: [...FORMS] } }, required: ["thing"] },
    execute: (args) => {
      const g = check(obj({ thing: str(60), form: opt(oneOf(FORMS)) }), args);
      const a = g && addableNamed(g.thing);
      return a ? addThing(a.id, g.form) : { ok: false, why: `No such thing to add: try one of ${ADDABLE_IDS.join(", ")}` };
    } },
  { group: "Add", name: "studio_add_setup", icon: "guitar", title: "Add your saved setup", ask: "its name (nothing: pick from the shelf)",
    description: "Put a pedalboard or amp you saved in QDAW in the room in front of you, for everyone in it (needs play). A guitar plugged in beside it plays through it. name: the setup's; answers with the names there are when none has it.",
    inputSchema: { type: "object", properties: { name: { type: "string" } }, required: ["name"] },
    execute: (args) => {
      const g = check(obj({ name: str(40, { min: 0 }) }), args), all = setupsNow(), want = g?.name.trim().toLowerCase();
      if (!want) { addPanel?.shelf(all.length ? "setups" : "all"); return { ok: all.length > 0, names: all.map((x) => x.name) }; }
      const s = all.find((x) => x.name.toLowerCase() === want) ?? all.find((x) => x.name.toLowerCase().includes(want));
      const r = s ? addThing(SETUP_THING, "3d", { name: s.name, device: s.device }) : { ok: false as const, why: all.length ? `No saved setup by that name. Yours: ${all.map((x) => x.name).join(", ")}` : "Nothing saved yet: open QPedals or QAmps on a track in QDAW and press Save" };
      say(r.ok ? { ok: true } : r);
      return r;
    } },
  { group: "Add", name: "studio_added", palette: false, annotations: { readOnlyHint: true }, title: "What's added to the room",
    description: "What the room has added to it now: each thing's key, id, form (3d or app) and where it stands.", execute: () => project.added ?? [] },
  { group: "Add", name: "studio_video", palette: false, title: "Play a video on a video screen",
    description: "Put a YouTube link (or id) or a video file's address (.mp4, .webm) on a video screen, and play or pause it, for everyone in the room (needs play). key: the screen's (studio_added lists them), left out the nearest; link: what to play; playing: true or false to play or pause.",
    inputSchema: { type: "object", properties: { key: { type: "string" }, link: { type: "string" }, playing: { type: "boolean" } } },
    execute: (args) => {
      const g = check(obj({ key: opt(str(32)), link: opt(str(400)), playing: opt(bool()) }), args);
      if (!g) return { ok: false, why: "key, link: strings; playing: true or false" };
      const key = g.key ?? nearestVideo()?.key;
      if (!key) return { ok: false, why: "No video screen in the room: add one first (studio_add video-screen)" };
      const why = (g.link !== undefined ? setVideo(key, g.link) : null)
        ?? (g.playing !== undefined && g.playing !== ((project.added ?? []).find((x) => x.key === key)?.video?.paused === undefined) ? playPauseVideo(key) : null);
      return why ? { ok: false, why } : { ok: true, key };
    } },
  { group: "Add", name: "studio_arrange_near", agent: false, icon: "move", title: "Move the nearest thing", description: "Pick the added thing nearest you, to move, turn, lift, copy or remove it.",
    execute: () => { const a = nearestAdded(); if (a) arrange?.pick(a.key); else say({ ok: false, why: "Nothing's been added here yet" }); } },
  { group: "Add", name: "studio_arrange", palette: false, title: "Move, turn, lift or copy an added thing",
    description: "Stand an added thing somewhere else, for everyone in the room (needs play). key: the thing's (studio_added lists them); at: [x, z] in metres; turn: the way it faces, degrees; up: metres off the floor; copy: true makes a copy beside it and stands that instead. Leave out what stays. Answers with the thing as it stands.",
    inputSchema: { type: "object", properties: { key: { type: "string" }, at: { type: "array", items: { type: "number" }, minItems: 2, maxItems: 2 }, turn: { type: "number" }, up: { type: "number" }, copy: { type: "boolean" } }, required: ["key"] },
    execute: (args) => {
      const g = check(obj({ key: str(32), at: opt(arr(num(-1000, 1000), 2, { min: 2 })), turn: opt(num(-3600, 3600)), up: opt(num(0, 100)), copy: opt(bool()) }), args);
      return g ? arrangeThing(g) : { ok: false, why: "key: a string; at: [x, z]; turn, up: numbers; copy: true or false" };
    } },
  { group: "Add", name: "studio_undo_added", icon: "undo-2", title: "Undo in this room", description: "Take back the last thing you added, moved, turned, lifted or took out in this room, for everyone in it (needs play). Again takes back the one before. Nobody else's changes are touched.",
    execute: () => { const why = undoAdded(), r = why ? { ok: false as const, why } : { ok: true as const }; say(r); return r; } },
  { group: "Add", name: "studio_remove", palette: false, title: "Take a thing out of the room",
    description: "Take an added thing away by its key (studio_added lists them), for everyone in the room (needs play).",
    inputSchema: { type: "object", properties: { key: { type: "string" } }, required: ["key"] },
    execute: (args) => { const g = check(obj({ key: str(32) }), args); const why = g ? removeThing(g.key) : "key: a string"; return why ? { ok: false, why } : { ok: true }; } },
]);
let lane: LaneModel | null = null;
/** What you hear: the room's level (the remote's master fader, src/remote/) on the jam room's own. */
const masterMsg = (p: Project) => ({ t: "master" as const, gain: dbToGain(START_DB) * roomGain(p) });
function groove(p: Project) { const was = project.master; project = p; out?.send(loadMsg(p)); stacks?.sync(p); syncTakes(p); deskSync(); if (p.master !== was) out?.send(masterMsg(p)); drawMade(); drawAdded(); dressKeys(); lane?.refresh(); keepBuilt(p); walkOver(p); rigOver(p); ampsOver(); lightRoom(); }
/** The room Build's quick start (../build-start.ts) set up for this sesh, until the sesh has it: its maker's first walk in (?in=1). */
let settingUp = here && pick === "yours" && !partyFrom(location.search) && new URLSearchParams(location.search).get("in") === "1" ? seshBuilt() : null;
/** Hands it to the sesh, so whoever joins by the link stands in the same room. */
function setUp() {
  if (!settingUp || !iLead()) return;
  const built = settingUp;
  settingUp = null;
  if (!project.studio) player.edit({ t: "studio", id: "yours", built });
}
/** The sesh's built room: kept for this sesh, and walked into again when it isn't the one standing here. */
function keepBuilt(p: Project) {
  if (!here) return;
  const key = seshBuiltKey(here.room);
  if (settingUp && !p.studio) return; // set up a moment ago, and the sesh hasn't heard of it yet
  // the sesh has no build of its own now: forget the old one, so "yours" is this browser's room again
  if (partyOwner || p.studio !== "yours" || !p.built) { try { localStorage.removeItem(key); } catch { /* no storage */ } return; }
  const json = JSON.stringify(p.built);
  try { if (localStorage.getItem(key) !== json) localStorage.setItem(key, json); } catch { /* still walk into it */ }
  // already in "yours" but a different build: reload into the sesh's (walkOver handles coming from another studio)
  // against the room as built, before any ?rig= the sesh's rig cards put on it, or a rig pick would reload for ever
  if (pick === "yours" && JSON.stringify(picked) !== json && !movingTo) { movingTo = location.href; setTimeout(() => location.reload(), 300); }
}
/** The sesh's studio isn't this page's: walk into the one the leader picked (a beat later, so the leader's move goes out first). */
let movingTo: string | null = null;
function walkOver(p: Project) {
  // a party's room follows its owner's stage (followParty), not a leader's move
  const to = here && !partyOwner && follow(location.origin, here, p.studio);
  if (!to || movingTo) return;
  movingTo = to;
  flash = { text: `Moving to ${studios().find((x) => x.id === p.studio)?.name ?? "another studio"}`, until: performance.now() + 2000 };
  setTimeout(() => location.replace((p.studio === "yours" ? p.built : ROOMS[p.studio ?? ""])?.outdoor ? withSpeakers(to) : to), 300);
}
/** This link with the sesh's speakers on it, read as the page leaves: build mode sends the studio, the rig and the tops
 *  one behind the other, and one load brings them all. */
function withSpeakers(href: string): string {
  const to = new URL(href);
  if (project.rig) to.searchParams.set("rig", project.rig);
  if (project.tops) to.searchParams.set("tops", project.tops);
  return to.toString();
}
/** The leader moves the whole sesh to this studio; anyone else is told no (the World refuses it too). */
function moveStudio(id: string): Answer {
  if (!here) return { ok: false, why: "Not in a room" };
  if (!owner()) return { ok: false, why: "Only the owner moves the room" };
  if (!studios().some((x) => x.id === id)) return { ok: false, why: `No studio ${id}` };
  // your built room goes with the move, so everyone walks into it, not their own
  const built = id === "yours" ? yours() : null;
  player.edit(built ? { t: "studio", id, built } : { t: "studio", id });
  return { ok: true };
}
/**
 * The gathering is the owner's to set (the leader, in the World's grants), and only in Settings. Alone in a room with no
 * live line yet (offline, or still connecting), it's yours: nobody else is there to ask, and the World turns away an
 * edit of it from anyone it doesn't grant Lead.
 */
const owner = () => iLead() || (!rights.grants && status.state !== "online");
/** The room card's Setup tab (settings.ts), once it's mounted below; the sesh changing redraws it. */
let settings: ReturnType<typeof mountSettings> | null = null;
function roomStudios() { settings?.render(); }
/** The sesh's rig isn't the one standing here, or its tops sit elsewhere: reload onto it, as a studio move does (the
 *  stacks and the PA are built once). */
function rigOver(p: Project) {
  if (!def.outdoor || !here || movingTo) return;
  const rig = p.rig && p.rig !== roomRig(def).id ? p.rig : null, tops = p.tops && p.tops !== (def.outdoor.tops ?? "subs") ? p.tops : null;
  if (!rig && !tops) return;
  movingTo = withSpeakers(location.href);
  flash = { text: rig ? `Bringing out the ${SYSTEMS[rig].name.toLowerCase()}` : TOPS_MOVE[tops ?? "subs"], until: performance.now() + 2000 };
  setTimeout(() => location.replace(withSpeakers(location.href)), 300);
}
/** What the crew is doing while the tops move. */
const TOPS_MOVE: Record<Tops, string> = { subs: "Stacking the tops on the subs", pole: "Putting the tops up on poles", stands: "Setting the tops on their stands" };

// ---- the symbols where you sit or stand (seat-bar.ts), and the Design desk (design-desk.ts) ----
const deskAt = deskPlace(def);
scene.add(designDesk(deskAt));
const atDesign = () => !jam.me.seat && Math.hypot(jam.me.x - deskAt.x, jam.me.z - deskAt.z) <= DESK_REACH;
/** The keys seat's sound between the piano and the synth, for the whole sesh. */
function switchKeys() {
  if (!keysSpot) return;
  if (!may(player).play) return void say({ ok: false, why: "Listen only: the leader hasn't let you play. H raises your hand" });
  const track = trackFor(keysSpot, project), now = voiceKind(project.tracks[track]?.params);
  if (track < 0) return;
  player.edit({ t: "voice", track, params: KEYS_VOICES[now === "tine-ep" ? "wood-poly" : "tine-ep"].slice() });
}
function setBoard(b: BoardRig) {
  myBoard = b;
  try { localStorage.setItem(BOARD, JSON.stringify(b)); } catch { /* no storage: the board lasts this visit */ }
  if (myGuitar === null || myInput !== "guitar") return;
  onBoard = true;
  live(guitarLive());
  hearGuitars();
}
function seatState(): SeatState {
  const sat = !!keysSpot && jam.me.seat === keysSpot.id, kind = sat ? voiceKind(project.tracks[trackFor(keysSpot, project)]?.params) : null;
  return { keys: sat ? (kind === "tine-ep" || kind === "fm-slab" ? "piano" : "synth") : null, input: myGuitar === null ? null : myInput, refused, board: myBoard, design: atDesign() };
}
/** The pedal rack over the room. It plays through its own amp, so your guitar's chain here goes quiet for you until it closes. */
let shutRack: (() => void) | null = null;
function pedalRack() {
  releaseAll();
  document.exitPointerLock?.();
  guitars?.level("me", 0);
  shutRack = openRack({ source: myGuitar !== null && myInput === "guitar" ? "guitar" : undefined, onClose: () => { shutRack = null; guitars?.level("me", 1); } });
}
let studioDesigns: Design[] = [];
const shelves = designList({
  studio: () => (here ? studioDesigns : null),
  send: (m) => net?.design(m),
  may: () => may(player).play,
  planner: (id) => { const r = roomName(); return r ? changeLayoutHref(r, id) : null; },
  mine: myDesigns(location.origin, token, localStorage),
});
const seatBar = mountSeatBar(document.body, seatState, { keys: switchKeys, plug: (input) => void guitar(input), board: setBoard, rack: pedalRack, designs: shelves });
/** `: let go of the mouse for the symbols, and back again. */
function freeMouse() {
  if (viewHeld) return lock();
  viewHeld = true;
  document.exitPointerLock?.();
}
addCommands([
  { group: "Studio", name: "studio_pedal_rack", title: "Pedal rack", description: "Open the pedal rack over the room: Q Amp's board as flat pedals with presets; the rack_* commands are in its window", execute: () => { pedalRack(); return "The pedal rack is open"; } },
  { group: "Studio", name: "studio_design_desk", title: "Design desk", description: "Open the Design desk's choice (event space, sound design, speaker stack); walks you up to it", execute: () => { freeMouse(); releaseAll(); stand(jam); jam.me.x = deskAt.x; jam.me.z = deskAt.z; seatBar.sync(true); seatBar.design(); return "The Design desk is open"; } },
]);

// ---- an agent in the browser plays here too: WebMCP tools (and the Cmd/Ctrl+K palette) named studio_* ----
const rights: Rights = { floor: null, grants: null, me: null, asked: null, guests: null };
const back = lookBack((ago) => net?.rewind(ago));
// event_travel's trips (marks.ts), walked a frame at a time in frame(): the sesh hears a go and a body, not ten bodies a second
const walker = trips(jam, (e) => live(e));
const player: Player = {
  jam, base: def, name,
  project: () => project,
  rights: () => ({ ...rights, floor: status.floor ?? null }),
  live: (e) => live(e),
  edit: (raw: Op) => { const stamped = net?.stamp(raw) ?? raw; net?.send(stamped); groove(apply(project, stamped)); },
  ask: (can) => net?.grant({ t: "ask", can }),
  rewind: back.rewind,
  wait: (ms) => new Promise((r) => setTimeout(r, ms)),
  clock: () => ({ ...band.clock.state(), behindMs: band.behind() }),
  beat: () => (band.synced ? band.beat() : null),
  trips: walker,
};
const studioCmds = studioTools(player).map((t) => ({ group: "Studio", ...t }));
addCommands([...studioCmds, ...eventTools(player, studioCmds)]);
addCommands(graphicsCommands(graphicsDeps));
// the PA's crossover, as its amps' DSP has it (#6473): heard through the room's PA once the speakers are up. A move is
// the sesh's (whoever has the desk makes it, everyone hears it), except in the lesson, which stays on this page.
/** Which boxes' amp channels the sesh's setting is for: another PA keeps its preset. */
const ampsKey = () => roomCrossover(def).map((b) => b.box).join("+");
/** The sesh's crossover onto this page's PA, where it differs (`left`: the lesson is being left). */
function ampsOver(left = false) {
  const now = paRoom?.bands();
  if (!now || (!left && lessons.on === "crossover")) return;
  const saved = project.crossover, preset = roomCrossover(def).map((b) => b.dsp);
  const want = saved?.rig === ampsKey() && saved.bands.length === preset.length ? saved.bands : preset;
  if (JSON.stringify(want) !== JSON.stringify(now)) paRoom!.setBands(want);
}
/** A slider makes many moves a second: the sesh gets the latest, ten times a second at most. */
let ampsSending: ReturnType<typeof setTimeout> | null = null;
function shareAmps() {
  ampsSending ??= setTimeout(() => {
    ampsSending = null;
    const bands = paRoom?.bands();
    if (bands && lessons.on !== "crossover") player.edit({ t: "crossover", amps: { rig: ampsKey(), bands: [...bands] } });
  }, 100);
}
const xo: CrossoverDeps = {
  preset: () => roomCrossover(def),
  bands: () => paRoom?.bands() ?? null,
  set: (bands) => {
    if (lessons.on === "crossover") return paRoom?.setBands(bands) ?? false;
    if (!may(player).mix || !paRoom?.setBands(bands)) return false;
    shareAmps();
    return true;
  },
  subAheadM: () => paRoom?.subAheadM() ?? 0,
  setSubAhead: (m) => paRoom?.setSubAhead(m),
  panel: (open) => xoPanel.toggle(open),
};
const xoPanel = crossoverPanel(document.body, {
  preset: () => xo.preset(), bands: () => xo.bands(), set: (bands) => void xo.set(bands),
  subAheadM: () => xo.subAheadM(), reset: () => void resetCrossover(xo),
}, {
  // a narrow screen has no room for the panel beside the lesson card: the steps go in the panel
  steps: () => (innerWidth < 840 && lessons.on === "crossover" ? CROSSOVER_STEPS : null),
  onToggle: (open) => { if (open) document.exitPointerLock?.(); else if (phase === "play") lock(); },
});
addCommands(crossoverCommands(xo));
// the show desk (#6474): the room's lights as DMX fixtures, driven by its faders, Cmd+K, WebMCP, MIDI, OSC, and OBS
const streamView = new URLSearchParams(location.search).get("view") === "stream";
const show = here ? mountShow({
  scene, stream: streamView,
  master: { value: () => project.master ?? 0, set: (db) => { if (!may(player).mix) return "The console isn't yours: the leader grants it"; player.edit(masterOp(db)); return null; } },
  lesson: (id) => { if (id === null) { lessons.leave(); return null; } const a = say(lessons.start(id, jam)); return a.ok ? null : a.why; },
  lights: {
    now: () => project.lights ?? HOUSE_LIGHTS,
    set: (change) => { const a = setLights(change); return a.ok ? null : a.why; },
    truss: !!def.outdoor?.truss,
  },
  may: (can) => may(player)[can],
  say: (text) => { flash = { text, until: performance.now() + 2500 }; },
  onToggle: (open) => { if (open) { document.exitPointerLock?.(); arrange?.close(false); } else if (phase === "play") lock(); },
}) : null;
if (show) { addCommands(show.commands); $("show-open").addEventListener("click", () => show.open()); showLamps = show.follow; showDrawn = () => show.paint(); show.follow(project.lights?.lamps); }
// Tab, seated: the track's lane over the room (lane.tsx), its edits over the sesh as the player's
/** A source's lane opened without sitting at it (the source list, sources.ts). */
let sourceSeat: Seat | null = null;
lane = mountLane({
  project: () => project, edit: player.edit, may: () => may(player),
  seat: () => (sourceSeat ? (phase === "play" ? sourceSeat : null) : mySeat()),
  audition: (track) => { const midi = project.tracks[track]?.root ?? 60; noteOn("lane", { track, midi }, 0.8); setTimeout(() => noteOff("lane"), 220); },
  onToggle: (open) => { document.documentElement.classList.toggle("qs-laned", open); if (open) document.exitPointerLock?.(); else { sourceSeat = null; if (phase === "play") lock(); } },
});
// the full desk over the room (desk-panel.ts): the button, Tab standing, or sitting at the control room's desk
const desk = mountDesk({
  project: () => project, edit: player.edit, may: () => may(player), ready: () => phase === "play" && !!here,
  // your own channel is there before you plug in: the vocal, guitar and aux sources are all it
  players: () => [...heardPlayers().filter((h) => h.peer !== 0).map((h) => ({ who: h.who, name: jam.others.get(h.peer)?.name || "Player" })), ...(rights.me ? [{ who: rights.me, name: "You: mic, guitar, aux" }] : [])],
  tags: () => {
    const out: Record<string, string> = {};
    for (const s of sources.state().list) for (const c of s.id === "console" ? [] : sourceChannelIds(s.id)) out[c] = out[c] ? `${out[c]}, ${s.name}` : s.name;
    return out;
  },
  atDesk: () => phase === "play" && spotOf(jam, jam.me.seat)?.kind === "desk",
  cabled: (aux) => (aux === 2 ? auxGear(gearRoom.patch).label : ""),
  onToggle: (open) => { if (open) { lane?.close(); document.exitPointerLock?.(); } else if (phase === "play") lock(); },
});
// every sound source and its 2D app (sources.ts): the list, the button by the thing, Cmd+K and WebMCP
const sourceChannelIds = (id: SourceId) => sourceChannels(id, project, jam.def.spots, rights.me);
/** Your live input, as the sources' panels and Plug in both work it. */
const liveInput: LiveInput = {
  on: () => (myGuitar === null ? null : myAux ? "aux" : myInput === "mic" ? "vocal" : "guitar"),
  plug: (id, from) => {
    if (id !== "aux") return guitar(id === "vocal" ? "mic" : "guitar");
    if (myGuitar === null) auxFrom = from ?? "";
    return guitar("mic", async () => {
      // the jack picked in the sound card picker, as the mic and the guitar have it
      if (from === "card" && out) return (myCard = await openInput(out.ctx)).stream();
      const raw = { echoCancellation: false, noiseSuppression: false, autoGainControl: false };
      if (from !== "tab") return navigator.mediaDevices.getUserMedia({ audio: from ? { ...raw, deviceId: { exact: from } } : raw });
      // a tab's sound only comes with its picture: the picture is dropped at once
      const shared = await navigator.mediaDevices.getDisplayMedia({ video: true, audio: raw }).catch((e: unknown) => {
        throw e instanceof DOMException && e.name === "NotAllowedError" ? new Error("no tab was shared") : e;
      });
      for (const t of shared.getVideoTracks()) t.stop();
      if (!shared.getAudioTracks().length) throw new Error("that tab shared no sound (tick Share tab audio)");
      // the browser's own Stop sharing pulls it out here too (unplugging it here stops the track, which says nothing)
      shared.getAudioTracks()[0]?.addEventListener("ended", () => { if (myGuitar !== null && myAux && auxFrom === "tab") void guitar(); });
      return new MediaStream(shared.getAudioTracks());
    });
  },
  level: () => guitarLevel("me") ?? 0,
  monitor: (on) => { if (on !== undefined) { monitor = on; guitars?.level("me", on ? 1 : 0); } return monitor; },
};
const sources = mountSources({
  project: () => project, spots: () => jam.def.spots, me: () => rights.me, ready: () => phase === "play" && !!here, desk,
  here: () => ({ seat: jam.me.seat, near: jam.me.seat ? null : nearSpot(jam)?.id ?? null }),
  openLane: (seat) => { sourceSeat = seat; lane?.refresh(); const open = !!lane?.open(); if (!open) sourceSeat = null; return open; },
  closeLane: () => lane?.close(),
  rack: { open: pedalRack, close: () => shutRack?.(), isOpen: () => !!shutRack },
  laneSource: () => (lane?.isOpen() ? SOURCES.find((x) => x.name === sourceSeat?.label)?.id ?? sourceAt(spotOf(jam, jam.me.seat)?.kind)?.id ?? null : null),
  busy: () => !!lane?.isOpen() || desk.isOpen() || !!decks?.isOpen() || help.isOpen() || seatBar.isOpen(),
  input: liveInput,
  voicing: (track) => far.voicing(track).map((v) => jam.others.get(v.peer)?.name || "someone"),
  daw: dawLink,
  onToggle: (open) => { if (open) { releaseAll(); document.exitPointerLock?.(); } else if (phase === "play") lock(); },
});
addCommands(sources.commands);
// the DJ decks (src/dj/): two decks and a mixer for music you load yourself, over the room. Its button, or J standing;
// made the first time, on the room's own audio, so what you play comes out with everything else here
let decks: DecksPanel | null = null;
const decksBtn = document.createElement("button");
decksBtn.id = "decks-open"; decksBtn.type = "button"; decksBtn.title = "The DJ decks: play your own music (J)"; decksBtn.setAttribute("aria-label", "Open the DJ decks");
// lucide's disc-3 (ISC)
decksBtn.innerHTML = '<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><circle cx="12" cy="12" r="10"/><path d="M6 12c0-1.7.7-3.2 1.8-4.2"/><circle cx="12" cy="12" r="2"/><path d="M18 12c0 1.7-.7 3.2-1.8 4.2"/></svg><span>Decks</span>';
document.body.append(decksBtn);
/** The decks, made the first time they're wanted: in the room's booth, playing to its PA. */
async function deckPanel(): Promise<DecksPanel> {
  if (decks) return decks;
  // the room's sound, when it comes up; if it doesn't (no audio thread here, a browser that refuses it), the decks
  // still play, on an audio context of their own
  await Promise.race([startAudio(), new Promise((r) => setTimeout(r, 1500))]);
  decks ??= mountDecks({
    ctx: out?.ctx ?? new AudioContext({ latencyHint: "interactive" }),
    account: { token, ready: eq.ready },
    onToggle: (open) => { if (open) { lane?.close(); desk.close(); releaseAll(); document.exitPointerLock?.(); } else if (phase === "play") lock(); },
    room: here ? {
      booth, now: roomNow,
      // your mixer moves the table's too, here as on everyone else's page
      send: (e) => { if (e.t === "mix") boothGear.mixed(e, performance.now() / 1000); live(e); },
      may: mayDecks,
      nameOf: (p) => jam.others.get(p)?.name || "Someone",
      toPa: (stream, name) => void playToRoom(stream, name),
      djs: () => ({ lead: iLead(), people: djList() }),
      setDj, ask: raise,
      card: card.root, runs: iRun,
      refuse: (who, on) => net?.spin({ o: "refuse", who, on }),
      setMod: (who, on) => net?.spin({ o: "mod", who, on }),
    } : undefined,
  });
  return decks;
}
async function openDecks() { (await deckPanel()).open(); }
/** Who may spin (src/spin.ts), as the World last said. */
let spin: Spin | null = null;
/** You run the decks: you lead, or the host named you a moderator. */
const iRun = () => !!spin && runsDecks(spin, rights.me ?? undefined, iLead());
const card = spinCard({
  spin: () => spin, now: () => roomNow(), me: () => rights.me ?? undefined, runs: iRun, mayPlay: () => may(player).play,
  people: () => djList().map((d) => ({ id: d.id, name: d.name })),
  nameOf: (id) => (id === rights.me ? name || "You" : [...jam.others].find(([p]) => peerIds[p] === id)?.[1].name || "Someone"),
  send: (m) => net?.spin(m),
});
/** Whether you may start a track on the decks: the play grant, then the spin rules (a lineup slot is its own leave). */
function mayDecks(): { ok: true } | { ok: false; why: string } {
  const play = may(player).play;
  if (!spin) return play ? { ok: true } : { ok: false, why: "Listen only: the leader hasn't let you on the decks. DJs, then Ask to play" };
  const r = mayCue(spin, rights.me ?? undefined, { lead: iLead(), play, now: roomNow() });
  return r.ok || spin.mode === "lineup" || play ? r : { ok: false, why: "Listen only: the leader hasn't let you on the decks. DJs, then Ask to play" };
}
/** The World's spin rules came: show them; taken off the decks, yours stop playing. */
function onSpin(m: SpinServer) {
  spin = m.spin;
  if (m.off && m.off === rights.me && decks) for (const d of decks.decks.decks) d.pause();
  card.draw();
}
/** The room's shared clock now, ms: where a deck is, everywhere, is worked out on it (src/clock.ts). */
const roomNow = () => band.clock.leaderTime(wall());
const mayPlayDecks = (who: string | undefined) => !!who && !!rights.grants && mayHere(rights.guests, rights.grants, status.floor?.state ?? "free", who, false, "play");
/** Everyone in the room for the DJ list: you first, then each person, and whether they may play the decks. */
function djList(): Dj[] {
  const list: Dj[] = rights.me ? [{ id: rights.me, name: name || "You", on: may(player).play, you: true }] : [];
  for (const [peer, o] of jam.others) { const who = peerIds[peer]; if (who && who !== rights.me && !list.some((d) => d.id === who)) list.push({ id: who, name: o.name || "Someone", on: mayPlayDecks(who), you: false, refused: !!spin?.refused.includes(who), mod: !!spin?.mods.includes(who) }); }
  return list;
}
/** The leader lets someone play the decks (the play grant), or takes them off; the rest of their grant stays. */
function setDj(who: string, on: boolean) {
  const own = rights.grants?.who[who] ?? floorCans(status.floor?.state ?? "free");
  net?.grant({ t: "grant", who, can: on ? [...new Set([...own, "play" as const])] : own.filter((c) => c !== "play") });
}
/** A deck as its screen shows it: from the decks when they're up, else from what the booth heard. */
function deckView(side: Side): DeckView | null {
  if (decks) return decks.view(side);
  const t = booth.sides[side];
  return t ? farView(t, roomNow(), jam.others.get(t.owner)?.name || "Someone", waveFrom(t.say.wave)) : null;
}
/** A click or tap on the DJ table: a deck's key presses it (cue held while the button is), and anywhere on it opens the whole setup, both decks and the mixer. */
let heldCue: { side: Side; down: boolean; up: boolean } | null = null;
/** Let go of a cue held on the table: at once, or as its press lands when the decks are still coming up. */
function letGoCue() {
  const c = heldCue;
  heldCue = null;
  if (!c) return;
  c.up = true;
  if (c.down) decks?.press(c.side, "cueUp");
}
/** `lifted`: a tap, its finger already up, so a cue it presses is let go at once. */
function touchDecks(e: { clientX: number; clientY: number }, lifted = false): boolean {
  const seat = spotOf(jam, jam.me.seat);
  if (seat?.kind !== "dj" && !boothGear.count) return false;
  const ndc = locked() ? new THREE.Vector2(0, 0) : new THREE.Vector2((e.clientX / innerWidth) * 2 - 1, -(e.clientY / innerHeight) * 2 + 1);
  const hit = boothGear.touch(ndc, camera);
  if (!hit) return false;
  const key = hit.key;
  boothGear.reached(hit.side, key, performance.now() / 1000);
  const cue = key === "cueDown" ? { side: hit.side, down: false, up: lifted } : null;
  if (cue && !lifted) heldCue = cue;
  void deckPanel().then((d) => {
    d.open();
    if (key === "screen" || key === "jog" || key === "open" || (!d.decks.decks[hit.side].track && !booth.sides[hit.side])) return;
    d.press(hit.side, key);
    if (cue) { cue.down = true; if (cue.up) d.press(hit.side, "cueUp"); }
  });
  return true;
}
decksBtn.addEventListener("click", () => void openDecks());
// ? or the menu: what you can do here (help.ts, from actions.ts), and the key strip by the hint
const help = mountHelp({
  parent: document.body, hint: $("hint"), seat: () => spotOf(jam, jam.me.seat)?.kind ?? null,
  onToggle: (open) => { if (open) document.exitPointerLock?.(); else if (phase === "play") { lock(); addCardOnce(); } },
  learn: (id) => void learn(id),
  add: () => addPanel?.toggle(true),
});
/** Build the room (build-mode.ts), from the Setup tab: its model and steps load the first time it opens. */
let building: BuildMode | null = null;
async function openBuild() {
  if (!owner()) return;
  const { mountBuild } = await import("./build-mode.ts");
  building ??= mountBuild({
    studios,
    now: () => ({ studio: here?.studio ?? pick, rig: def.outdoor ? roomRig(def).id : project.rig ?? null, tops: project.tops ?? def.outdoor?.tops ?? "subs" }),
    // the studio first, so the one load that follows brings the speakers with it (walkOver)
    build: (plan) => {
      if (!owner()) return { ok: false, why: "Only the owner changes the room" };
      if (plan.studio !== (here?.studio ?? pick)) { const r = moveStudio(plan.studio); if (!r.ok) return r; }
      if (studios().find((s) => s.id === plan.studio)?.def.outdoor) {
        if (plan.rig && plan.rig !== project.rig) player.edit({ t: "rig", id: plan.rig });
        if (plan.tops !== project.tops) player.edit({ t: "setup", tops: plan.tops });
      }
      return { ok: true };
    },
  });
  building.open();
}
settings = mountSettings({
  owner,
  setup: () => ({ studio: here?.studio ?? pick, rig: def.outdoor ? roomRig(def).id : null, tops: project.tops ?? def.outdoor?.tops ?? "subs", locked: !!status.locked }),
  studios,
  build: () => void openBuild(),
  // the World takes it from the room's maker only, and tells everyone in the new one so their reconnects still work
  setPassword: (code) => { if (owner()) net?.lock(code); },
});
/** The room card's tabs: Room, People, and the owner's Setup. */
const tabs = cardTabs($("entry-tabs"), $("entry-track"), () => settings?.render());
// ---- the You menu (../you-menu.ts, #7385): your own settings, this room's part of each section ----
$("settings").firstElementChild?.prepend(scopeLine("admin"));
// the lobby has no one to hear and nothing playing: You > Sound says there that these are set inside a room (#8175)
you.add("sound", here ? $("set-sound") : Object.assign(document.createElement("p"), { className: "note", textContent: EMPTY.sound }));
you.add("controls", { name: "Keys, mouse, gamepad", line: () => "What you can do here, and the keys for it", run: () => { you.close(); help.open(); } },
  { name: "Change the controls", line: () => "Your own keys, mouse and gamepad buttons", run: () => { you.close(); bindings.open(); } });
you.add("look", $("you-gfx"));
you.add("character", { name: "How you look", line: () => "Your character", run: () => { you.close(); void character.open(); } });
you.onToggle((open) => {
  // the graphics as they stand now (a pick keeps them and loads the room again)
  if (open) { renderGraphics($("set-gfx-presets"), $("set-gfx-knobs"), graphicsDeps, row); document.exitPointerLock?.(); }
  else if (phase === "play") lock();
});

// ---- what shows over the room once you are in: paused, away, the line lost (../room-states.ts); the entry panel is the
// arrival card alone, and Room and invites brings it back ----
const states = mountRoomStates({
  parent: document.body,
  items: () => [
    lessons.state()
      ? { id: "lesson", label: "Leave the lesson", icon: "graduation-cap", run: () => { lessons.leave(); lessonCard.frame(); play(); } }
      : { id: "lesson", label: "Lessons", icon: "graduation-cap", run: () => help.open("gear") },
    // your own settings, one door: sound, controls, look, character
    { id: "you", label: "You", icon: "user-round", run: () => you.open() },
    // the event's lights and sound, for whoever runs either
    ...(show && (may(player).lights || may(player).mix) ? [{ id: "show-desk", label: "Show desk", icon: "sliders-horizontal", run: () => show.open() }] : []),
    // the room's setup is the owner's alone
    ...(owner() ? [{ id: "room-setup", label: "Room setup", icon: "settings", run: () => { states.pause(false); menu(); tabs.go("tab-setup"); } }] : []),
    { id: "room", label: "Room and invites", icon: "users", run: () => { states.pause(false); menu(); tabs.go("tab-people"); } },
    { id: "leave", label: "Leave room", icon: "log-out", run: () => { location.href = "/jam.html"; } },
  ],
  resume: () => play(),
  back: () => { states.away(false); lock(); },
  retry: () => net?.retry(),
  // song edits go through the socket's queue (net.ts send); gear wall moves are dropped offline and the World sends its own back
  safe: "The music here plays on. Song edits wait on this page and go to the room when it is back; gear wall moves made now are not kept.",
  coveredBy: () => help.isOpen() || character.isOpen() || you.isOpen() || !!show?.isOpen(),
  canIdle: () => phase === "play" && !panelOpen(),
  onIdle: () => document.exitPointerLock?.(),
});
/** Esc in the room (or a pad's Start, or the pause button): the pause menu, over the room that carries on behind it. */
function pauseRoom() { phase = "menu"; releaseAll(); document.exitPointerLock?.(); states.pause(true); menu(); }

if (here) net = connect({
  onGuests(list) { rights.guests = list; enforce(); people(); },
  onGrants(m) { lastGrants = m; rights.grants = m.grants; peerIds = m.peers; setUp(); deskSync(); rights.asked = (rights.me && m.asks[rights.me]) || null; enforce(); people(); roomStudios(); card.draw(); },
  onSpin,
  onRewound: back.answer,
  onStudio(m) {
    // the sesh's gear, at this studio's gear wall: a bench board read here, so aux 2 plays its circuit when it is cabled in
    atWall.onStudio(m);
    deskSync();
  },
  onLanterns: (m) => lit.heard(m),
  onDesign(m) { studioDesigns = heardDesigns(studioDesigns, m); shelves.draw(); },
  onRtc: (m) => void (m.line === "pa-out" || m.line === "pa-in" ? pa?.signal(m) : guitars?.signal(m)),
  onClock(m) { const r = band.onClock(m); if (r) net?.clock(r); },
  onSnapshot(p) {
    // the room's maker seeds the sesh, in the studio its link names
    if (!p) { net?.init({ ...project, ...(here ? { studio: here.studio } : {}) }); return; }
    groove(p);
  },
  onOp(op) { groove(apply(project, op)); },
  onLive,
  onGone,
  onStatus(s) {
    states.line(s);
    // a new socket: the studio's designs come again if it has any
    if (s.state === "connecting" && studioDesigns.length) { studioDesigns = []; shelves.draw(); }
    // someone new came in: say who you are again, so they see you before you next move
    if (s.state === "online" && s.peers > status.peers) wear();
    // online again: ask for the sesh's gear, and which hand at the wall is yours
    if (s.state === "online" && status.state !== "online") net?.studio({ t: "drop" });
    const gateWas = gated();
    status = s;
    enforce();
    addPicked();
    // turned away from an event's room or by the room's tier (its seats, a guest's rooms), or sent out when its time is up: the entry panel says why
    const away = s.state === "full" && !!turnedAway(s.full, signedIn(), s.fullN);
    if (s.state === "full") session = null;
    if (away) states.pause(false);
    if (away && phase === "play") { phase = "menu"; releaseAll(); document.exitPointerLock?.(); menu(); }
    if (away || gated() !== gateWas) door();
    settings?.render();
  },
  onChat(m) { if (m.t === "chat") rights.me = m.you; chatBox?.heard(m); },
  onSession(s) { session = s; tierChip(); },
  onTakeBytes(m) { if (takes.add(m)) syncTakes(project); },
  hello: () => ({ key: myKey(), name }),
  token,
  now: () => band.time(),
});

// ---- input ----
const locked = () => document.pointerLockElement === canvas;
/** Taking the mouse back to look about lets go of a held view (Q at the keys). */
const lock = () => { viewHeld = false; void Promise.resolve(canvas.requestPointerLock?.()).catch(() => {}); };
/** Q at the keys or the bass: the view holds still and the mouse is free, to drag the pitch and mod wheels. */
let viewHeld = false;
function holdView(on = !viewHeld) {
  const k = spotOf(jam, jam.me.seat)?.kind;
  if (!on || (k !== "keys" && k !== "bass" && k !== "piano")) return lock();
  viewHeld = true;
  document.exitPointerLock?.();
  flash = { text: "View held: drag the wheels with the mouse. Q or a click on the room looks about again", until: performance.now() + 2600 };
}
const say = (a: Answer) => { if (!a.ok) flash = { text: a.why, until: performance.now() + 1800 }; return a; };
function sitOrStand() {
  if (jam.me.seat) { releaseAll(); stand(jam); live(body(jam)); if (viewHeld) lock(); return; }
  const s = nearSpot(jam);
  if (!s) return void say({ ok: false, why: "Walk up to an instrument or a seat" });
  if (say(sit(jam, s.id)).ok) live(body(jam));
}
// ---- touch (touch.ts, #6425): the stick walks, a drag looks, a tap on an instrument walks you up to it and sits you ----
/** Where a spot's instrument shows on the screen now, px, or null when it's behind you or off the screen. */
function spotOnScreen(id: string): [number, number] | null {
  const s = spotOf(jam, id);
  if (!s) return null;
  const v = new THREE.Vector3(s.at[0], 0.8, s.at[1]).project(camera);
  if (v.z > 1 || Math.abs(v.x) > 1 || Math.abs(v.y) > 1) return null;
  return [Math.round((v.x + 1) / 2 * innerWidth), Math.round((1 - v.y) / 2 * innerHeight)];
}
/** The free instrument or seat a tap at (x, y) lands on: the nearest drawn within a thumb's width, up to 12 m off. */
function spotAt(x: number, y: number): string | null {
  let best: string | null = null, bestD = 64;
  for (const s of jam.def.spots) {
    if (sitter(jam, s.id) !== null || Math.hypot(s.at[0] - jam.me.x, s.at[1] - jam.me.z) > 12) continue;
    const p = spotOnScreen(s.id), d = p ? Math.hypot(p[0] - x, p[1] - y) : Infinity;
    if (d < bestD) { best = s.id; bestD = d; }
  }
  return best;
}
/** The spot a tap sent you walking to, sat at once you're in reach; how far off it was last frame, and how long the
 *  walk has been held up (something in the way: you try the seat from there). */
let tapGoal: string | null = null, goalWas = Infinity, goalStuck = 0;
function tapRoom(x: number, y: number) {
  if (phase !== "play") return;
  if (arrange?.on()) return arrange.close(false);
  if (lane?.isOpen()) return lane.close();
  if (desk.isOpen()) return desk.close();
  if (sources.isOpen()) return sources.close();
  if (touchDecks({ clientX: x, clientY: y }, true)) return;
  if (jam.me.seat) return; // seated, Stand gets you up
  if (atWall.wants(jam)) return void say(atWall.click(jam));
  if (lit.wants(jam)) return void say(lit.use(jam));
  const scr = screenAt(x, y);
  if (scr) return openScreen(scr);
  tapGoal = spotAt(x, y); goalWas = Infinity; goalStuck = 0;
}
/** One frame of walking to the tapped spot: the walk it takes (relative to where you look), or null when there's none. */
function towardGoal(dt: number): { forward: number; right: number } | null {
  const s = spotOf(jam, tapGoal);
  if (!s || jam.me.seat) return (tapGoal = null);
  const dx = s.at[0] - jam.me.x, dz = s.at[1] - jam.me.z, d = Math.hypot(dx, dz);
  goalStuck = d > goalWas - 0.001 ? goalStuck + dt : 0;
  goalWas = d;
  if (d <= SIT_REACH * 0.9 || goalStuck > 0.4) {
    tapGoal = null;
    if (say(sit(jam, s.id)).ok) live(body(jam));
    return null;
  }
  // turn toward it as you go, and walk straight at it
  const want = Math.atan2(-dx, -dz);
  jam.me.yaw += Math.atan2(Math.sin(want - jam.me.yaw), Math.cos(want - jam.me.yaw)) * Math.min(1, 5 * dt);
  const fx = -Math.sin(jam.me.yaw), fz = -Math.cos(jam.me.yaw), ux = dx / d, uz = dz / d;
  return { forward: ux * fx + uz * fz, right: -ux * fz + uz * fx };
}
const touch = touchScreen() ? new TouchControls(canvas, {
  tap: tapRoom,
  hold: (x, y, pointer) => phase === "play" && !panelOpen() && !!arrange?.hold(x, y, pointer),
  unhold: () => arrange?.close(false),
  note(code, down) {
    if (!down) return noteOff(`touch:${code}`);
    const n = jam.me.seat && phase === "play" ? keyNote(jam, project, code, octave) : null;
    if (n) noteOn(`touch:${code}`, n, 0.75);
  },
  octave: (dir) => { releaseAll(); octave = clamp(octave + dir, -3, 3); },
}) : null;
canvas.addEventListener("mousedown", (e) => {
  if (phase !== "play") return;
  if (lane?.isOpen()) return lane.close();
  if (desk.isOpen()) return desk.close();
  // right-click, or a Mac's Ctrl-click: what's under it to arrange, but at the gear wall it lets go of a cable (below)
  if ((e.button === 2 || (e.button === 0 && e.ctrlKey)) && arrange && !atWall.wants(jam)) return void (locked() ? arrange.open(innerWidth / 2, innerHeight / 2) : arrange.open(e.clientX, e.clientY));
  if (arrange?.on()) return; // the pointer is arrange.ts's
  if (!locked()) { if (e.button === 0 && touchDecks(e)) return; const scr = e.button === 0 ? screenAt(e.clientX, e.clientY) : null; if (scr) return openScreen(scr); return lock(); }
  if (e.button === 0 && touchDecks(e)) return;
  // at the gear wall a click is the gear's: right-click lets go of a cable
  if (e.button === 2 && !jam.me.seat) return void say(atWall.letGo());
  if (atWall.wants(jam)) return void say(atWall.click(jam));
  if (lit.wants(jam)) return void say(lit.use(jam));
  const ahead = e.button === 0 ? screenAt(innerWidth / 2, innerHeight / 2) : null;
  if (ahead) return openScreen(ahead);
  sitOrStand();
});
canvas.addEventListener("contextmenu", (e) => e.preventDefault());
addEventListener("mouseup", () => { atWall.turning = null; letGoCue(); });
document.addEventListener("mousemove", (e) => {
  if (!locked()) return;
  guideCam.home(performance.now() / 1000);
  if (atWall.turning) return atWall.drag(e.movementY);
  const s = 0.0022;
  jam.me.yaw -= e.movementX * s * ctl.lookX;
  jam.me.pitch = clamp(jam.me.pitch - e.movementY * s * ctl.lookY * (ctl.invertY ? -1 : 1), -1.2, 1.1);
});
function keyDown(code: string, shift = false) {
  if (code === "KeyM") return void startAudio();
  if (code === "Slash" && shift) return help.toggle();
  if (phase !== "play") return;
  // Jam | Record (jam-take.ts): \ switches, seated or not
  if (code === "Backslash") return toggleTake();
  // at an instrument the whole note row is notes (A to ', the kit's home row), ahead of the keys that do other things
  // standing: P is a note there, and so is H once you may play (before that, H still raises your hand)
  const note = jam.me.seat && letters.mode() === "notes" ? keyNote(jam, project, code, octave) : null;
  if (note && (code !== "KeyH" || may(player).play)) return noteOn(`kb:${code}`, note, shift ? 1 : 0.75);
  if (code === "KeyV") return toggleCam(jam);
  if (code === "KeyN") return muteAll();
  if (code === "Escape" && !$("modules").hidden) return openModules(false);
  if (code === "KeyK" && !jam.me.seat) return openModules(!!$("modules").hidden);
  if (code === "KeyL" && !jam.me.seat) return classCard.toggle();
  if (code === "KeyB") { const p = facing(jam); if (p === null) return void say({ ok: false, why: "Look at someone to mute them" }); mutePerson(p); flash = { text: `${jam.others.get(p)?.name || "Someone"} ${mutes.peers.has(p) ? "muted, for you" : "unmuted"}`, until: performance.now() + 1800 }; return; }
  if (code === "KeyO" && !jam.me.seat) return void say(sources.openNear());
  if (code === "Tab") {
    if (sources.isOpen()) return sources.close();
    if (desk.isOpen()) return desk.close();
    if (lane?.isOpen()) return lane.close();
    const at = sourceAt(spotOf(jam, jam.me.seat)?.kind);
    if (at) return void say(sources.open(at.id, jam.me.seat));
    if (jam.me.seat && lane?.open()) return;
    return desk.open();
  }
  // Space hops (seated, it stands you up); E sits you at the spot in front of you
  if (code === "Space") return void (jam.me.seat ? sitOrStand() : hop(jam));
  if (code === "KeyH") return raise();
  if (code === "KeyJ" && !jam.me.seat) return void openDecks();
  if (code === "KeyI") return void guitar();
  if (code === "Backquote") return freeMouse();
  if (code === "KeyE" && atDesign() && !nearSpot(jam)) { freeMouse(); return seatBar.design(); }
  if (code === "KeyR") return record();
  if (code === "KeyP") return playGroove(!transport.playing);
  if (code === "KeyC") return void setListen();
  if (code === "KeyF" && !atWall.wants(jam) && lit.wants(jam)) return void say(lit.use(jam));
  if (!jam.me.seat && code === "KeyF") return void say(atWall.click(jam));
  if (!jam.me.seat && code === "KeyG") return void say(atWall.letGo());
  if (!jam.me.seat && (code === "KeyQ" || code === "KeyE") && atWall.turn(code === "KeyQ" ? -1 : 1)) return;
  if (code === "KeyE" && !jam.me.seat) return sitOrStand();
  if (code === "KeyQ" && !jam.me.seat) return setQuality(picture.quality === "high" ? "low" : "high");
  if (jam.me.seat) {
    if (code === "KeyQ") return holdView();
    if (code === "KeyZ") { releaseAll(); octave = Math.max(-3, octave - 1); return; }
    if (code === "KeyX") { releaseAll(); octave = Math.min(3, octave + 1); return; }
    // the see-through keys and the wheels (overlay.ts)
    if (code === "Slash") { if (letters.mode() === "notes") overlay.toggle(); else letters.put("notes"); return; }
    if (code === "ArrowUp" || code === "ArrowDown") return overlay.wheels.push(code === "ArrowUp" ? 1 : -1);
    if (code === "BracketLeft" || code === "BracketRight") return overlay.wheels.modPush(code === "BracketRight" ? 1 : -1);
  }
}
document.addEventListener("keydown", (e) => {
  if (decks?.isOpen()) return; // the decks have the keys (src/dj/panel.ts)
  if (you.isOpen()) return; // so does the You menu (a show name typed there walks nobody)
  if (plugIn?.isOpen()) return; // and Plug in, whose Esc is below
  // a source's panel or the list has the keys too: Tab closes it, and the rest are its own (a slider, a select)
  if (sources.isOpen() && e.code !== "Tab") return;
  if (e.code === "Space" || e.code === "Tab") e.preventDefault();
  keys.add(e.code);
  if (!e.repeat) keyDown(e.code, e.shiftKey);
});
document.addEventListener("keyup", (e) => {
  keys.delete(e.code); noteOff(`kb:${e.code}`);
  if (e.code === "ArrowUp" || e.code === "ArrowDown") overlay.wheels.push(0);
  if (e.code === "BracketLeft" || e.code === "BracketRight") overlay.wheels.modPush(0);
});
addEventListener("blur", () => { keys.clear(); releaseAll(); });
/** K: the sound wall's modules, each a button that brings one to your hands at the gear wall. */
function openModules(open: boolean) {
  $("modules").hidden = !open;
  if (!open) return lock();
  document.exitPointerLock?.();
  moduleButtons($("modules-list"), (kind) => { openModules(false); say(atWall.bring(jam, kind)); });
}
$("modules-close").addEventListener("click", () => openModules(false));
/** Something over the room has the mouse: a panel, the decks, the help card, the module list. */
const panelOpen = () => viewHeld || !!building?.isOpen() || you.isOpen() || character.isOpen() || !$("modules").hidden || !!lane?.isOpen() || help.isOpen() || desk.isOpen() || !!decks?.isOpen() || !!social?.isOpen() || !!chatBox?.busy() || !!show?.isOpen() || sources.isOpen() || !!plugIn?.isOpen() || !!addPanel?.isOpen() || !!videoPanel?.isOpen();
/** Esc in the menu takes you back into the room; out of it, Esc steps back out of whatever is over the room, one at a time. */
document.addEventListener("keydown", (e) => {
  if (e.code !== "Escape" || e.repeat) return;
  // the decks and the help card close themselves on Esc
  if (decks?.isOpen() || help.isOpen()) return;
  // the character dialog and build mode close themselves on Esc, back to wherever you were
  if (character.isOpen() || building?.isOpen()) return;
  if (show?.isOpen()) return show.close();
  // the sound card picker, open over Plug in, closes alone
  if (plugIn?.isOpen()) return e.target instanceof Element && e.target.closest(".qs-card") ? undefined : plugIn.toggle(false);
  if (phase === "menu" && here && !$("door-room").hidden && !waiting()) return play();
  if (phase !== "play") return;
  if (arrange?.on()) return arrange.close(true);
  if (social?.isOpen()) return void social.open(false);
  if (chatBox?.isOpen()) return void chatBox.open(false);
  if (sources.isOpen()) return sources.close();
  if (lane?.isOpen()) return lane.close();
  if (desk.isOpen()) return desk.close();
  if (seatBar.isOpen()) return seatBar.close();
  // the mouse was let go some other way (tabbing away): Esc now is the menu
  if (!locked() && $("modules").hidden) pauseRoom();
}, true);
// Esc while the mouse is held lets it go: the menu, over the room that carries on behind it. Tabbing away or to another
// window lets go of it too, but that isn't leaving: you stay in the room, the sound plays on, and a click takes the
// mouse back. Which it was shows a moment later: Esc leaves the page focused and in view.
document.addEventListener("pointerlockchange", () => {
  if (locked()) return states.away(false);
  if (phase !== "play" || panelOpen() || arrange?.on() || states.isAway) return;
  releaseAll();
  setTimeout(() => {
    if (locked() || phase !== "play" || panelOpen() || arrange?.on() || states.isAway) return;
    // another window or tab took the mouse: away, not a pause
    if (document.visibilityState !== "visible" || !document.hasFocus()) { if (matchMedia("(pointer: fine)").matches) states.away(true); return; }
    pauseRoom();
  }, 150);
});
/** In the room without the mouse (back from another tab): a quiet word, not the menu. */
const away = () => phase === "play" && !locked() && !panelOpen() && !arrange?.on() && matchMedia("(pointer: fine)").matches;
// a MIDI keyboard plays wherever you sit, note for note (the kit takes its notes as the home row's drums, in order)
let midiNames: string[] | null = null, midiHeardAt = 0, midiStop: (() => void) | null = null;
/** Listen to every MIDI input there is, now and as they come; again when Plug in asks (the browser said no the first time). */
async function hookMidi() {
  midiStop?.();
  midiStop = await startMidi({
    on(note, vel) {
      midiHeardAt = performance.now();
      const s = spotOf(jam, jam.me.seat);
      if (!s || phase !== "play") return;
      const n = keyNote(jam, project, s.kind === "drums" ? DRUM_KEYS[note % DRUM_KEYS.length] : "KeyA", 0);
      if (n) noteOn(`midi:${note}`, s.kind === "drums" ? n : { track: n.track, midi: note }, vel);
    },
    off(note) { noteOff(`midi:${note}`); },
    panic: releaseAll, bend(x) { overlay.wheels.midi(x); }, cc(n, v) { midiHeardAt = performance.now(); if (n === 1) overlay.wheels.mod = v; }, devices(names) { midiNames = names; },
  });
  if (!midiStop) midiNames = null;
}
void hookMidi();

// ---- a party's join link (#5963): the owner's live party, asked every few seconds; a scene switch walks everyone over ----
const partyOwner = here ? partyFrom(location.search) : null;
let partyLive: LiveParty | null = null;
async function followParty() {
  if (!partyOwner || movingTo) return;
  // nothing live (404) or offline: stay in the room you're in
  const live = await getJson(`${location.origin}/party/${partyOwner}`, LiveParty).catch(() => null);
  if (!live) return;
  const was = partyLive?.performer;
  partyLive = live;
  if (was !== live.performer) door();
  const to = partyFollow(location.href, live, picked);
  if (!to || movingTo) return;
  movingTo = to;
  flash = { text: `${live.performer} is up: moving to their setup`, until: performance.now() + 2000 };
  setTimeout(() => location.replace(to), 300);
}
if (partyOwner) { void followParty(); setInterval(() => { if (document.visibilityState === "visible") void followParty(); }, FOLLOW_MS); }

// ---- the front door ----
/** The entry panel's line under the name: whose gathering it is and how many are here, with a face for each of the first few. */
function hereLine() {
  const ids = rights.grants ? leaders(rights.grants) : [];
  const ownerName = owner() ? name : [...jam.others].find(([p]) => ids.includes(peerIds[p] ?? ""))?.[1].name;
  const count = jam.others.size + 1;
  const line = `${ownerName ? `${ownerName}'s gathering · ` : ""}${count} here`;
  $("here-line").textContent = line;
  $("here-studio").textContent = `${def.name}: ${studioLine(def)}`;
  // the room's setup is the owner's: a guest's own settings are the You menu's
  $("tab-setup").hidden = !owner();
  tabs.sync();
  const faces = [name, ...[...jam.others.values()].map((o) => o.name || "Someone")].slice(0, 4).map((n, i) => {
    const s = document.createElement("span");
    s.textContent = n.trim().charAt(0).toUpperCase() || "?";
    s.dataset.i = String(i);
    return s;
  });
  $("here-faces").replaceChildren(...faces);
  $("here-names").replaceChildren(...[`${name} (you)`, ...[...jam.others.values()].map((o) => o.name || "Someone")].map((n) => { const li = document.createElement("li"); li.textContent = n; return li; }));
}
/** This room's link to hand a friend, signed with your name when you're signed in ("Ada invited you" on their door). */
const shareLink = () => here ? roomLink(signedIn() ? name : "") : location.href;
/** This room's link for someone else. A party's names whose it is, so they stand in its gear too. */
function roomLink(from = ""): string {
  if (!here) return location.href;
  const u = new URL(inviteLink(location.origin, here.room, here.studio, here.name, from));
  if (partyOwner) u.searchParams.set("party", partyOwner);
  return u.href;
}
/** The room's tier on the door and in the room (src/tiers.ts): its seats, and a clock counting down to when it closes. */
function tierChip() {
  const left = session ? Math.max(0, session.until - Date.now()) : 0, s = Math.ceil(left / 1000);
  const clock = session ? `${s >= 3600 ? `${Math.floor(s / 3600)}:` : ""}${String(Math.floor(s / 60) % 60).padStart(s >= 3600 ? 2 : 1, "0")}:${String(s % 60).padStart(2, "0")}` : "";
  const more = !signedIn() && eq.canSignIn();
  $("door-tier").hidden = !here || (!session && !more);
  $("tier-facts").hidden = !session;
  $("tier-people").textContent = session ? String(session.people) : "";
  $("tier-time").textContent = clock;
  $("sign-in-room").hidden = !more;
  // hidden until the room's last 15 minutes (curate.ts)
  $("room-clock").hidden = !clockShows(phase === "play", session ? left : null);
  $("room-clock-time").textContent = clock;
  $("room-clock").classList.toggle("soon", !!session && left < 5 * 60_000);
}
setInterval(tierChip, 1000);
function door() {
  // signed out, a room's link walks you in as a guest (a practice room, src/tiers.ts); the sign-in door is for making one from the lobby
  const out = !signedIn() && eq.canSignIn() && !here;
  tierChip();
  endWait(); // the coming panel held the card, inert, while we found out (door-wait.ts)
  $("door-out").hidden = !out;
  $("door-lobby").hidden = out || !!here;
  $("door-room").hidden = out || !here;
  const words = doorWords(here, invitedBy(location.search));
  const invited = $("invited");
  invited.hidden = !here;
  invited.textContent = here && partyLive ? invitedWords(partyLive, Date.now()) : words.invited;
  $("door-lead").textContent = words.lead;
  $("sign-in").textContent = words.button;
  if (here) $("room-title").textContent = here.name || here.room;
  hereLine();
  // a password field only when the room has one and hasn't let this page in yet
  const gate = gated();
  $("code-gate").hidden = !gate;
  if (gate && here) $("code-why").textContent = status.full === "tries" ? "Too many wrong passwords from here. Wait a minute, then try again."
    : savedCode(here.room) ? "That isn't the password. Ask whoever made the room." : "This room has a password.";
  // an event's room that turned this page away (#6428): the plain reason, and Enter doesn't walk in alone
  const away = here && status.state === "full" ? turnedAway(status.full, signedIn(), status.fullN) : null;
  $("door-why").hidden = !away;
  $("door-why").textContent = away ?? "";
  $("play").toggleAttribute("disabled", !!away);
  roomStudios();
  $("me-name").textContent = name;
  $("me-from").textContent = signedIn() ? (lookFrom === "eqosys" ? "Signed in with eqosys, wearing your eqosys character" : "Signed in with eqosys") : "A guest in this browser";
  $("sign-out").hidden = !signedIn();
  const c = $("me-look");
  const g = c instanceof HTMLCanvasElement ? c.getContext("2d") : null;
  if (g) { g.clearRect(0, 0, 96, 132); drawAvatar(g, look, 48, 124, 112); }
  const list = $("rooms");
  list.replaceChildren();
  // your home studio's rooms first (#8094), each with the star on its studio
  const rooms = homeFirst(loadRecent(), homeStudio(), (r) => r.studio);
  if (!rooms.length) { const li = document.createElement("li"); li.className = "none"; li.textContent = NO_ROOMS; list.append(li); }
  for (const r of rooms) {
    const li = document.createElement("li"), a = document.createElement("a"), t = document.createElement("span"), m = document.createElement("small");
    a.href = inviteLink(location.origin, r.room, r.studio, r.name);
    t.textContent = r.name || r.room;
    m.textContent = r.mine ? "Yours" : "Joined";
    a.append(t, m); li.append(withStar(a, homeStar(r.studio, studios().find((x) => x.id === r.studio)?.name ?? r.studio, door), true)); list.append(li);
  }
  if (!here) keepDoor(out ? "out" : signedIn() ? "lobby" : "guest", rooms.length);
}
// a room made here, with no event behind it, opens in the desert gathering: nobody is asked at the door. An event's room
// comes with the setup its Stage Builder build has (page.ts eventLink), and the owner edits either one in Settings.
const doorStudio = FIRST_STUDIO;
$("make").addEventListener("submit", (e) => {
  e.preventDefault();
  const input = $("room-name"), label = input instanceof HTMLInputElement ? input.value.trim().slice(0, 40) : "";
  const studio = doorStudio;
  const room = roomId(label);
  saveRecent(remember(loadRecent(), { room, name: label, studio, mine: true, at: Date.now() }));
  // the first in with a key is the sesh's maker (its leader), and that's you: you walk in before anyone has the link
  location.assign(inviteLink(location.origin, room, studio, label));
});
// the front door's "Walk in and play" (paths.ts STUDIO_START, ?start=keys): no form. A room of your own in the live room,
// where the keys, the drums, the bass, the booth and the desk all stand in view, and Enter sits you at what `start`
// names. Signed out, it is a practice room: the guest tier's seats and hour (src/tiers.ts), no sign-in first (#6624).
const startAsked = new URLSearchParams(location.search).get("start");
// a lesson's link from the door's Learn card (paths.ts LESSON_GROUPS, ?lesson=guitar) makes the same room and starts that lesson on Enter
let lessonAsked = new URLSearchParams(location.search).get("lesson");
// a new account at the bare door (no room, nothing asked) is asked what it's into first, and picks a room (../join-flow.ts)
if (!here && !startAsked && !lessonAsked) void joinOnce({ token, ready: eq.ready });
if (!here && (startAsked || lessonAsked)) {
  const room = roomId("My studio");
  // &studio=yours practices in the venue you built, or the desert gathering before you have (../room/spots.ts PRACTICE)
  const studio = new URLSearchParams(location.search).get("studio") === "yours" ? (yours() ? "yours" : FIRST_STUDIO) : LIVE_ROOM.id;
  saveRecent(remember(loadRecent(), { room, name: "My studio", studio, mine: true, at: Date.now() }));
  location.replace(`${inviteLink(location.origin, room, studio, "My studio")}${startAsked ? `&sit=${encodeURIComponent(startAsked)}` : ""}${lessonAsked ? `&lesson=${encodeURIComponent(lessonAsked)}` : ""}${new URLSearchParams(location.search).get("rec") === "1" ? "&rec=1" : ""}`);
}
/** The door's "walk in recording" (?rec=1): Enter starts Record, once. */
let recAsked = new URLSearchParams(location.search).get("rec") === "1";
/** The spot a link asks Enter to sit you at (?sit=keys), once. */
let sitAsked = new URLSearchParams(location.search).get("sit");
// eqosys opens in a small window beside the room (sign in, or make an account there), and the page stays on this
// invite. The login back, the same address opens fresh, so the room's socket carries the token. A blocked window
// makes the whole-page trip instead, which comes back to this address too (`finishSignIn` below).
$("sign-in-room").addEventListener("click", () => $("sign-in").click());
$("sign-in").addEventListener("click", () => {
  $("door-error").hidden = true;
  void eq.signInHere(location.search).then((r) => {
    if (r.login) { location.reload(); return; }
    if (r.error) { const e = $("door-error"); e.hidden = false; e.textContent = r.error; }
  });
});
$("sign-out").addEventListener("click", () => { eq.signOut(); location.reload(); });
$("invite").addEventListener("click", () => {
  if (!here) return;
  const b = $("invite").querySelector(".lbl");
  void navigator.clipboard?.writeText(shareLink()).then(
    () => { if (b) { b.textContent = "Copied"; setTimeout(() => { b.textContent = "Copy link"; }, 1600); } },
    () => { flash = { text: "Copy didn't work: the link is in the address bar", until: performance.now() + 2500 }; });
});
if (here) saveRecent(remember(loadRecent(), { room: here.room, name: here.name, studio: here.studio, mine: false, at: Date.now() }));
// the room you're in goes on your account for the Green Room's "Back to" card (../green-room.ts, #7532); only once the
// account has answered, so a fresh browser's blank settings never win over the ones kept there
if (here) { const last = { room: here.room, studio: here.studio, name: here.name, at: Date.now() }; void youOnAccount(token, eq.ready).then((ok) => { if (ok) setYou({ last }); }); }
// back from eqosys: the invite's room came along as `then`, so open it signed in (a fresh page, so the socket carries the token)
void signInBack.then((back) => {
  if (back?.login) { if (back.then.startsWith("?")) location.replace(`${location.pathname}${back.then}`); else location.reload(); return; }
  if (back?.error) { const e = $("door-error"); e.hidden = false; e.textContent = back.error; }
});

// ---- inviting: your eqosys friends (the hub), each an Invite that lands in their eqosys notes, and the invites in yours
const friendHub = hub({ url: () => eq.eqosysUrl(), token, app: APP });
let hubView: HubView | null = null, hubAt = 0;
/** Per friend id: "sending", "sent", or why it didn't go. Kept for this page, so a friend isn't asked twice by accident. */
const asked = new Map<string, string>();
async function refreshHub(force = false) {
  if (!signedIn() || (!force && performance.now() - hubAt < 30_000 && hubAt)) return;
  hubAt = performance.now();
  hubView = await friendHub.state();
  invites();
}
$("friends-sign-in").addEventListener("click", () => $("sign-in").click());
function invites() {
  const box = $("friends-box"), list = $("friends");
  box.hidden = !here || !signedIn() || !hubView;
  $("friends-sign-in").hidden = signedIn() || !eq.canSignIn();
  const shareable = typeof navigator.share === "function";
  $("share").hidden = !here || !shareable;
  const add = $("friends-add");
  if (add instanceof HTMLAnchorElement) add.href = friendHub.friendsPage();
  list.replaceChildren();
  const friends = friendOrder(hubView?.friends ?? [], APP);
  $("friends-none").hidden = friends.length > 0;
  for (const f of friends) {
    const li = document.createElement("li"), who = document.createElement("span"), b = document.createElement("button");
    who.textContent = f.name || "A friend";
    if (f.here) { const m = document.createElement("small"); m.textContent = "In Qollab Studio"; who.append(" ", m); }
    const st = asked.get(f.id);
    b.type = "button"; b.className = "ghost";
    b.textContent = st === "sent" ? "Sent" : st === "sending" ? "Sending" : st ? "Try again" : "Invite";
    b.disabled = st === "sent" || st === "sending";
    if (st && st !== "sent" && st !== "sending") b.title = st;
    b.addEventListener("click", () => void inviteFriend(f.id));
    li.append(who, b); list.append(li);
  }
  // the lobby: rooms friends asked you into
  const mine = invitesIn(hubView?.notes ?? [], APP, location.origin);
  $("invites-box").hidden = !!here || !mine.length;
  const inv = $("invites");
  inv.replaceChildren();
  for (const i of mine.slice(0, 6)) {
    const li = document.createElement("li"), a = document.createElement("a"), t = document.createElement("span"), m = document.createElement("small");
    a.href = i.link; t.textContent = i.name || i.room; m.textContent = `From ${i.from}`;
    a.append(t, m); li.append(a); inv.append(li);
  }
}
async function inviteFriend(id: string) {
  if (!here) return;
  asked.set(id, "sending"); invites();
  const why = await friendHub.notify(id, inviteNote(here.name, def.name), roomLink());
  asked.set(id, why ?? "sent"); invites();
  if (why) flash = { text: why, until: performance.now() + 3000 };
}
$("share").addEventListener("click", () => {
  if (!here) return;
  void navigator.share?.({ title: here.name || "Qollab Studio", text: inviteNote(here.name, def.name), url: shareLink() }).catch(() => {});
});

// the people panel (social.ts) and the room's chat (chat-box.ts), one open at a time, and their buttons and the stage's in the palette
const social = here ? mountSocial({
  app: APP, hub: friendHub, view: () => hubView, refresh: () => refreshHub(true), link: shareLink, signedIn, canSignIn: () => eq.canSignIn(),
  signIn: () => $("sign-in").click(), invite: inviteFriend, asked, roster, hands: () => (iLead() ? handsUp(lastGrants).length : 0),
  opened: () => { chatBox?.open(false); releaseAll(); keys.clear(); document.exitPointerLock?.(); },
}) : null;
const chatBox = here ? mountChat({
  send: (text) => net?.chat({ t: "say", text }), unsay: (id) => net?.chat({ t: "unsay", id }), online: () => status.state === "online", maySpeak: () => may(player).speak,
  opened: () => { social?.open(false); releaseAll(); keys.clear(); document.exitPointerLock?.(); },
}) : null;
addCommands([
  buttonCommand("#social-open", { group: "Studio", name: "studio_people", title: "People: invite, friends", description: "Open or close the people panel." }),
  buttonCommand("#chat-open", { group: "Studio", name: "studio_chat", title: "Chat with the room", description: "Open or close the room's chat." }),
  buttonCommand("#tune-in", { group: "Studio", name: "studio_tune", title: "Tune in to the stage", description: "Hear the stage's set at full level wherever you stand, or from where you stand again." }),
]);
// the logo menu holds Sources, the mixer and the decks; sat down, the dock holds the seat's buttons and the instrument's own
const peopleBtn = document.getElementById("social-open");
if (here) addPanel = mountAddPanel({
  added: () => project.added ?? [],
  add: (id, form, setup) => { const r = addThing(id, form, setup); return r.ok ? null : r.why; },
  setups: setupsNow,
  mine: () => loadYou().gear,
  remove: removeThing,
  onToggle: (open) => { if (open) { releaseAll(); keys.clear(); document.exitPointerLock?.(); arrange?.close(false); } else addSpot = null; },
});
if (here) watchSetups(() => addPanel?.refresh());
if (here) arrange = mountArrange({
  canvas, camera, scene, group: addedGroup, bounds: addBounds,
  added: () => project.added ?? [],
  barred: () => (may(player).play ? null : "Listen only: the leader hasn't let you play"),
  change: editAdded, undo: undoAdded, undoable: () => addedSteps.length > 0,
  addAt: (at) => { addPanel?.toggle(true); addSpot = at; },
  rebuild: () => (owner() ? () => void openBuild() : null),
  look: (dx, dy) => { jam.me.yaw -= dx * 0.004 * ctl.lookX; jam.me.pitch = clamp(jam.me.pitch - dy * 0.004 * ctl.lookY * (ctl.invertY ? -1 : 1), -1.2, 1.1); },
  say: (text) => { flash = { text, until: performance.now() + 2600 }; },
  onToggle: (on, back) => { if (on) document.exitPointerLock?.(); else if (back && !touch && phase === "play") lock(); },
});
const addCard = here ? mountAddCard({ open: () => addPanel?.toggle(true) }) : null;
const videoPanel = here ? mountVideoPanel({
  video: (key) => (project.added ?? []).find((x) => x.key === key)?.video,
  set: setVideo,
  toggle: playPauseVideo,
  onToggle: (open) => { if (open) { releaseAll(); keys.clear(); document.exitPointerLock?.(); } },
}) : null;
if (here) {
  const source = (what: Plug) => (what === "mic" ? "vocal" : what === "guitar" ? "guitar" : "aux");
  const now = (): Plug | null => (myGuitar === null ? null : myAux ? (auxFrom === "tab" ? "tab" : "line") : myInput);
  plugIn = mountPlugIn({
    now,
    async plug(what) {
      flash = { text: "", until: 0 };
      await liveInput.plug(source(what), what === "tab" ? "tab" : what === "line" ? "card" : undefined);
      return now() === what ? null : flash.text || "That didn't go in";
    },
    unplug: () => (myGuitar === null ? Promise.resolve() : guitar()),
    level: liveInput.level, monitor: liveInput.monitor,
    tune: (what) => say(sources.open(source(what))),
    card: openSoundCard,
    midi: () => ({ names: midiNames, heardAt: midiHeardAt, plays: spotOf(jam, jam.me.seat)?.label ?? null }),
    findMidi: hookMidi,
    onToggle: (open) => { if (open) { releaseAll(); keys.clear(); document.exitPointerLock?.(); arrange?.close(false); } else if (phase === "play") lock(); },
  });
  qs.slot("faces").prepend(plugIn.button);
  addCommands([buttonCommand("#plug-open", { group: "Studio", name: "studio_plug_in", title: "Plug in: a mic, a guitar, a tab's sound, MIDI", description: "Open or close Plug in: add an audio source, tap into another tab's sound, or hook up MIDI gear." })]);
  setInterval(() => plugIn?.draw(), 500); // I and the seat's own buttons plug in too: the button in the bar follows
}
/** The join's checklist (../join-flow.ts, #7531): what it ticked for this room goes in through the Add path, once you're in and the room is live. */
function addPicked() {
  if (!here || phase !== "play" || status.state !== "online") return;
  const items = pickedFor(here.room);
  if (!items.length) return;
  pickedDone();
  for (const x of items) addThing(x.id, x.form);
}
/** The first time in a room after joining: "Add anything, any time", once ever (your You record keeps that it showed). */
let addCardAsked = false;
function addCardOnce() {
  if (!addCard || addCardAsked || help.isOpen()) return;
  addCardAsked = true;
  // once the account has had its say (signed out, this browser's record): a fresh browser's blank record never joined
  void youOnAccount(token, eq.ready).then(() => {
    const y = loadYou();
    if (!y.joined || y.addSeen) return;
    setYou({ addSeen: Date.now() });
    addCard.show();
  });
}
if (here && peopleBtn) curated = curateStudio({ shell: qs, add: () => addPanel?.toggle(true), room: [$("sources-open"), states.button], desks: [decksBtn, $("desk-open")],
  invite: () => { if (phase === "play") social?.open(true); else tabs.go("tab-people"); },
  setup: { yours: owner, open: () => { phase = "menu"; releaseAll(); document.exitPointerLock?.(); states.pause(false); menu(); tabs.go("tab-setup"); } }, take: takeBar.el, strip: strip.el, stand: () => { if (jam.me.seat) sitOrStand(); }, seat: $("seat"), main: $("source-near"), people: peopleBtn, heard: $("heard") });

if (chatBox) qs.slot("faces").append(chatBox.button);
// Live or Learning mode (learning-mode.ts), in a room: a lesson picked starts as a link's does (`play`). The build sheet's is the gear room's alone
if (here) {
  learning = mountLearningMode({ into: qs.slot("faces"), here: LESSONS.map((l) => l.id).filter((id) => id !== "sheet"), start: (id) => { lessonAsked = id; play(); }, changed: () => lessonCard.frame() });
  lessonCard.frame();
}
function menu() { if (phase !== "play") seatBar.sync(false); states.button.hidden = phase !== "play" || !here; social?.show(phase === "play"); chatBox?.show(phase === "play"); if (plugIn) { plugIn.button.hidden = phase !== "play"; if (phase !== "play") plugIn.toggle(false); } tune.show(!!here && phase === "play"); decksBtn.hidden = phase !== "play"; $("menu").hidden = phase === "play" || sweeping || states.paused; door(); people(); invites(); if (phase === "menu") void refreshHub(); }
/** The room has a password and turned this page away for it (world.ts locked): the entry panel asks for it. */
function gated() { return !!here && status.state === "full" && (status.full === "code" || status.full === "tries"); }
/** Enter with the password typed: kept in this browser for this room (net.ts saveCode), and the page knocks again with it. */
function tryCode(): boolean {
  const input = $("room-code"), v = input instanceof HTMLInputElement ? input.value.trim() : "";
  if (!here || v.length < 4) { tabs.go("tab-room"); input.focus(); return false; }
  saveCode(here.room, v);
  location.reload();
  return true;
}
$("code-gate").addEventListener("submit", (e) => { e.preventDefault(); tryCode(); });
function play(walkedIn = false) {
  if (!here) return; if (gated()) { tryCode(); return; } sweepOver(); states.pause(false); states.away(false); phase = "play"; menu();
  // walked up to it first: sit() only takes a spot within reach
  const spot = sitAsked ? spotOf(jam, sitAsked) : null;
  sitAsked = null;
  if (spot && !jam.me.seat) { jam.me.x = spot.at[0]; jam.me.z = spot.at[1]; sit(jam, spot.id); live(body(jam)); }
  // walked in from the front door and sat down: the keys under your hands, not the card of every key (? brings it)
  const lesson = lessonAsked; lessonAsked = null;
  if (help.firstTime() && !spot && !lesson && !walkedIn) help.open(); else lock();
  if (lesson) learnWhenReady(lesson);
  addPicked(); addCardOnce();
  void startAudio();
  if (recAsked) { recAsked = false; recordMode(); const u = new URL(location.href); u.searchParams.delete("rec"); history.replaceState(null, "", u); }
}
$("play").addEventListener("click", () => play());
// ---- Look around, on the room card: the card steps aside and the camera goes once round the room (jam.ts sweepPose).
// Any key, a press anywhere, a pad's button or the end of the lap brings the card back.
function lookAround() {
  sweeping = true; sweepPath = sweepOf(jam.def);
  menu();
  $("sweep-back").hidden = false;
  addEventListener("keydown", sweepKey, true);
  addEventListener("pointerdown", sweepOver, true);
}
function sweepKey(e: KeyboardEvent) { e.preventDefault(); e.stopPropagation(); sweepOver(); }
function sweepOver() {
  if (!sweeping) return;
  sweeping = false;
  $("sweep-back").hidden = true;
  removeEventListener("keydown", sweepKey, true);
  removeEventListener("pointerdown", sweepOver, true);
  menu();
  $("sweep").focus({ preventScroll: true });
}
$("sweep").addEventListener("click", lookAround);
$("sweep-back").addEventListener("click", sweepOver);
$("look").addEventListener("click", () => void character.open());
const bindings = mountControls({
  key: CONTROLS, pad, parent: $("controls-host"), title: "Controls", skin: "house",
  keys: keysTable(),
  onChange: (s) => { ctl = s; },
  onToggle: (open) => { if (open) document.exitPointerLock?.(); },
});

function resize() {
  const w = innerWidth, h = innerHeight;
  picture.resize(w, h);
  camera.aspect = w / h;
  camera.updateProjectionMatrix();
  videos?.resize(w, h);
}
addEventListener("resize", resize);
resize();

function hint(): string {
  const s = spotOf(jam, jam.me.seat);
  if (s) {
    const n = keyNote(jam, project, "KeyA", octave);
    if (!may(player).play && !(n && mayTrack(n.track))) return `At ${s.label}, listen only: ${rights.asked === "play" ? "your hand is up" : "H raises your hand to play"}. Space stands up`;
    if (s.kind === "drums") return `At ${s.label}: A S D F G H J K L are the drums. Tab opens the instrument's panel. Space stands up`;
    if (n) return `At ${s.label}, playing ${project.tracks[n.track].name}: A to ' are notes, Z / X octave (${octave >= 0 ? "+" : ""}${octave}), arrows bend, Q holds the view for the wheels, / the keys. Tab opens the instrument's panel. Space stands up`;
    return `At ${s.label}. Space stands up, V camera, P the groove`;
  }
  const near = nearSpot(jam), gear = atWall.hint(jam);
  return gear || lit.hint(jam) || (near ? `${matchMedia("(pointer: coarse)").matches ? "Tap it to" : "E or click:"} sit at ${near.label}` : atDesign() ? "E: the Design desk" : setupHint());
}

/** Stood at a saved setup with nothing plugged in: how to play through it. */
function setupHint(): string {
  const a = myGuitar === null ? setupHere() : null;
  return a?.setup ? `${touch ? "Plug in" : "I"}: your guitar through ${a.setup.name}` : "";
}

/** The notes sounding at a spot, as `track:midi`: whoever sits there holds them. */
function soundingAt(id: string): string[] {
  if (jam.me.seat === id) return [...holding.values()].map((n) => `${n.track}:${n.midi}`);
  for (const o of jam.others.values()) if (o.seat === id) return [...o.held];
  return [];
}
/** The notes sounding at a spot as [track, midi], and its keys' own track's notes on its keyboard from `low`. */
function notesAt(s: Spot) {
  const notes = soundingAt(s.id).map((k) => k.split(":").map(Number)).filter(([tr]) => project.tracks[tr]), tr = trackFor(s, project);
  return { notes, keyed: notes.filter(([n]) => n === tr).map(([, m]) => m), low: lowC(project.tracks[tr]?.root ?? 60) };
}
/** What a seated player's fingers and sticks land on (fingers.ts): the spot's keys and the notes on them, or its kit. */
function aimAt(s: Spot): Aim | null {
  if (s.kind === "dj") { const touch = boothGear.hands(performance.now() / 1000); return touch ? { notes: [], low: 0, touch } : null; }
  const p = played.get(s.id);
  if (!p) return null;
  const n = notesAt(s);
  return { keys: p.keys, kit: p.kit, notes: n.keyed, low: n.low };
}
/** The keys that sound go down, the drums that are hit flash. */
function showPlayed(dt: number, t: number) {
  for (const s of def.spots) {
    const p = played.get(s.id);
    if (!p) continue;
    const { notes, keyed, low } = notesAt(s);
    if (p.keys) p.keys.press(keyed, low);
    if (p.kit) {
      p.kit.hear(new Map(notes.filter(([tr]) => project.tracks[tr].kind === "drum").map(([tr, m]): [string, Part] => [`${tr}:${m}`, partOf(project.tracks[tr].name)])));
      p.kit.tick(dt, t);
    }
  }
}

// ---- the see-through keys and the pitch and mod wheels: a bend goes to your sound and the room's ----
const overlay = new Overlay((track, semis) => {
  if (semis !== 0 && !may(player).play) return;
  out?.send({ t: "bend", track, semis });
  live(bendEvent(track, semis, band.stamp()));
});

// ---- every frame ----
let last = performance.now(), sentAt = 0, sentBody = "";
// paused, the camera circles you (orbitPose); it flies between that and your own view over FLY seconds
const FLY = 0.9;
let mode: "own" | "orbit" | "sweep" = "own", turnFrom = 0, turnAt = 0, flyFrom: ReturnType<typeof cameraPose> | null = null, flyAt = 0, shot: ReturnType<typeof cameraPose> | null = null;
function view(t: number) {
  const own = cameraPose(jam), next = phase !== "menu" ? "own" : sweeping ? "sweep" : "orbit";
  if (next !== mode) { mode = next; flyFrom = shot; flyAt = turnAt = t; turnFrom = shot?.yaw ?? jam.me.yaw; }
  const goal = mode === "orbit" ? orbitPose(jam, turnFrom, t - turnAt) : mode === "sweep" && sweepPath ? sweepPose(sweepPath, turnFrom, t - turnAt) : own, k = (t - flyAt) / FLY;
  shot = flyFrom && k < 1 ? blendShot(flyFrom, goal, k) : goal;
  if (mode === "sweep" && t - turnAt > SWEEP.lap) sweepOver();
  return { c: shot, settled: mode === "own" && (!flyFrom || k >= 1) };
}
/** The last frame the camera moved in, for the harness: what's on the page holds still once it has. */
let cameraMoved = 0;
function frame(now: number) {
  const dt = Math.min(0.05, (now - last) / 1000), t = now / 1000;
  last = now;
  const gp = pad.poll();
  if (gp.raw.length) { states.poke(); pokePower(); }
  if (states.isAway) { if (gp.raw.length) { states.away(false); lock(); } }
  else if (states.paused) { const card = states.active; if (card && padCard(gp, card, card.querySelector(".rs-resume")) === "start") play(); }
  else if (phase === "play" && here && gp.raw.includes(9) && !panelOpen()) pauseRoom();
  else if (sweeping) { if (gp.raw.length) sweepOver(); }
  else if (building?.isOpen()) {
    // build mode: the bumpers turn its cards, Start locks the step in
    if (gp.raw.includes(4)) building.turn(-1);
    if (gp.raw.includes(5)) building.turn(1);
    if (padCard(gp, building.dialog, null) === "start") building.lockIn();
  }
  else if (phase === "menu" && here && !waiting() && !panelOpen()) {
    // the room card: the bumpers turn its tabs, the d-pad or stick walks it, A presses, Start walks in
    $("menu").classList.toggle("has-pad", gp.connected);
    if (gp.raw.includes(4)) tabs.step(-1);
    if (gp.raw.includes(5)) tabs.step(1);
    if (padCard(gp, $("menu"), $("play")) === "start") play();
  }
  if (phase === "play") {
    const k = 2.4 * dt;
    jam.me.pitch = clamp(jam.me.pitch - gp.right.y * k * ctl.lookY * (ctl.invertY ? -1 : 1), -1.2, 1.1);
    if (gp.pressed.has("sit")) sitOrStand();
    if (gp.pressed.has("cam")) toggleCam(jam);
    if (gp.pressed.has("rec")) toggleTake();
    if (gp.pressed.has("show")) lessonCard.show();
    else if (guideCam.on && Math.hypot(gp.left.x, gp.left.y, gp.right.x, gp.right.y) > 0.3) guideCam.home(t);
    const on = (c: string) => (keys.has(c) && !jam.me.seat ? 1 : 0);
    // touch: the stick walks (and lets go of a tapped spot), a drag on the room looks, except at the keys or the bass,
    // where the view holds still for the touch keyboard and the wheels
    const thumb = touch?.stick ?? { x: 0, y: 0 }, drag = touch?.takeLook() ?? { x: 0, y: 0 };
    if (thumb.x || thumb.y) tapGoal = null;
    const playing = touch && jam.me.seat && keyMap(jam, project, octave);
    if (touch && !playing) {
      const s = 0.005 * ctl.touch;
      jam.me.yaw -= drag.x * s * ctl.lookX;
      jam.me.pitch = clamp(jam.me.pitch - drag.y * s * ctl.lookY * (ctl.invertY ? -1 : 1), -1.2, 1.1);
    }
    // your own hands (or a tapped spot) take over from an agent's trip
    if (tapGoal || on("KeyW") || on("KeyS") || on("KeyA") || on("KeyD") || gp.left.x || gp.left.y || thumb.x || thumb.y) walker.stop("you took over");
    const trip = tapGoal ? null : walker.input(dt), goal = tapGoal ? towardGoal(dt) : trip;
    step(jam, dt, { forward: on("KeyW") - on("KeyS") || -gp.left.y || -thumb.y || (goal?.forward ?? 0), right: on("KeyD") - on("KeyA") || gp.left.x || thumb.x || (goal?.right ?? 0), turn: -gp.right.x * k * ctl.lookX, run: runHeld(keys, gp.held) || stickRuns(thumb) || !!trip?.run });
  }
  const beat = musicOn() && band.synced ? band.beat() : null;
  dancers?.tick(t, beat);
  walkOthers(jam, dt);
  pumpSubs(beat);
  if (moving.length) tickProps(moving, t);
  // a drum machine on a table runs its chase in sixteenths while the band plays
  const running = transport.playing && band.synced ? Math.floor(band.beat() * 4) % 16 : null;
  if (running !== shownStep && hasDrumMachine) { shownStep = running; chaseSteps(scene, running); }
  // your body, about 10 a second while it changes, and once a second regardless so a late arrival sees you
  const b = body(jam), bs = JSON.stringify(b);
  if (now - sentAt > 1000 / (walker.now() ? 1 : BODY_HZ) && (bs !== sentBody || now - sentAt > 1000)) { live(b); sentAt = now; sentBody = bs; }
  // you: seen over your shoulder with no tag of your own, and not at all once a wall behind pulls the camera into your
  // head; in first person, your body and hands below you with no head, so you see where you'd press or strike
  // paused or flying back in, your figure stays drawn until the camera reaches first person
  const { c, settled } = view(t), first = jam.me.cam === "first" && settled;
  const player = holding.size > 0 ? [jam.me.x, jam.me.z] : [...jam.others.values()].find((o) => o.held.size > 0)?.at;
  watched = player ? new THREE.Vector3(player[0], 1, player[1]) : null;
  busyNow = musicOn() || !!player || !settled || guideCam.on || !!arrange?.on();
  if (c.boom > 0.7 || first) {
    drawPerson("me", look, null, jam.me.x, jam.me.z, jam.me.y, jam.me.yaw, spotOf(jam, jam.me.seat), holding.size > 0, dt, t, true);
    drawn.get("me")?.fig.fade(first ? 0 : c.head);
    // your own badge would hang just over the camera in first person
    if (!first) markPerson("me", marksOf(rights.me ?? undefined));
    else if (badges.has("me")) { const b = badges.get("me"); if (b?.sprite) dropBadge(b.sprite); badges.delete("me"); }
  }
  else dropPerson("me");
  for (const [peer, o] of jam.others) {
    if (!o.avatar && !o.name) continue;
    const seat = spotOf(jam, o.seat);
    drawPerson(peer, o.avatar ?? defaultAvatar(o.name), o.name, o.at[0], o.at[1], o.hop, seat ? seat.yaw : o.yaw, seat, o.held.size > 0, dt, t, false);
    markPerson(peer, marksOf(peerIds[peer]));
  }
  showPlayed(dt, t);
  for (const c of consoles) c.tick(now, dt, consoleFeed);
  // your hand on the wheels: the keyboard you sit at turns its pitch and mod wheels with the overlay's
  const atKeys = jam.me.seat ? wheeled.get(jam.me.seat) : undefined;
  if (atKeys) turnWheels(atKeys, overlay.wheels.pitch, overlay.wheels.mod);
  boothGear.frame(deckView, t);
  lit.frame(jam, camera.position, t, palmOf);
  dust.frame(dt);
  gearScene.sync(atWall.reach(jam), atWall.aim(jam));
  const atMap = phase === "play" && jam.me.seat ? keyMap(jam, project, octave) : null;
  letters.show(!!jam.me.seat); // standing, the letters always walk
  overlay.frame(letters.mode() === "notes" ? atMap : null, holding.keys(), dt, t);
  touch?.frame({ play: phase === "play" && !panelOpen(), seated: !!jam.me.seat, caps: atMap?.caps ?? null, held: holding.keys() });
  hearGuitars();
  hearWall();
  // a YouTube deck as loud as the PA is where you stand, at your mutes and the leader's
  const tubeEars = tune.ears(jam.me), tubeAt = tubeEars ? roomLevel(tubeSpeakers, tubeEars) : 0;
  roomTubes.follow(booth.sides, roomNow(), (peer) => tubeLevel(peer, tubeAt));
  const shown = guideCam.pose(c, t) ?? c;
  if (Math.hypot(camera.position.x - shown.at[0], camera.position.y - shown.at[1], camera.position.z - shown.at[2]) > 0.001 || Math.abs(camera.rotation.y - shown.yaw) + Math.abs(camera.rotation.x - shown.pitch) > 0.001) cameraMoved = now;
  camera.position.set(...shown.at);
  camera.rotation.set(shown.pitch, shown.yaw, 0);
  if (phase !== "play" && arrange?.on()) arrange.close(false);
  camera.updateMatrixWorld();
  arrange?.frame();
  $("cross").hidden = !!arrange?.on() || jam.me.cam !== "first" && !atWall.wants(jam);
  setText($("set-lost"), lostWords((pa?.lost() ?? []).map((p) => jam.others.get(p)?.name || "Someone")));
  setText($("hint"), now < flash.until ? flash.text : away() ? "Click to look around. Esc: pause" : roomTubes.note() ?? videos?.note() ?? hint());
  help.frame(phase === "play");
  seatBar.sync(phase === "play" && !desk.isOpen() && !decks?.isOpen() && !lane?.isOpen() && !help.isOpen());
  curated?.frame({ playing: phase === "play", seat: jam.me.seat ? spotOf(jam, jam.me.seat)?.label ?? null : null, busy: myGuitar !== null || seatBar.isOpen(), jam: othersPlay() }, now);
  if (++lessonTick % 6 === 0) { lessonCard.frame(); xoPanel.frame(); lessonMark = lessons.state()?.mark ?? null; sayLesson(); classCard.frame(); }   // a few times a second: the steps read the whole patch
  gearScene.mark(lessonMark && markAt(atWall.room, lessonMark), t, lessonMark?.from ? markAt(atWall.room, lessonMark.from) : null);   // every frame: it follows a box in your hands
  watch.frame();
  const stepped = stepWords(watch.state().level);
  const hands = handsUp(lastGrants);
  const playing: string[] = [];
  for (const o of jam.others.values()) if (o.seat) playing.push(`${o.name || "Someone"} at ${spotOf(jam, o.seat)?.label ?? o.seat}`);
  setText($("heard"), `${netWords(status)}${playing.length ? `. ${playing.join(", ")}` : ""}${out ? "" : ". M brings the speakers up"}${walkSet ? ". Walk-through: the planned PA plays a test set, walk the site to hear it" : ""}${mutes.room ? ". The room is muted (N)" : ""}${rights.grants && isMuted(rights.grants, rights.me ?? undefined) ? ". The leader muted you: nobody hears your notes" : ""}${hands.length && iLead() ? `. ${hands.length} hand${hands.length > 1 ? "s" : ""} up: Esc to answer` : ""}${[...plugged.keys()].map((p) => `. ${lagWords(jam.others.get(p)?.name || "Someone", lags.get(p) ?? null, mics.has(p) ? "mic" : "guitar", band.listen === "now")}`).join("")}${myGuitar !== null ? `. Your ${myInput} is in (I)` : ""}${stepped ? `. ${stepped}` : ""}`);
  videos?.frame(roomNow(), camera);
  if (!building?.isOpen()) picture.render(camera); // build mode covers the room and draws its own
  videos?.render(camera);
  requestAnimationFrame(frame);
}
if (here) requestAnimationFrame(frame); // the front door has no room to draw or walk in
// the menu's lists are sideways rows of cards, like the studios: a wheel or a drag scrolls them, touch swipes
for (const id of ["rooms", "invites"]) { $(id).classList.add("cards"); sideways($(id)); }
menu();
// ?view=stream, an OBS browser source: the room alone, no menu and no mouse (show.css hides the page's own parts)
if (here && streamView) { phase = "play"; if (jam.me.cam !== "first") toggleCam(jam); menu(); void startAudio(); }

// ---- the harness (scripts/probe.ts HANDLES): the jam as data, and a player's moves without pointer lock ----
declare global { interface Window { qjam?: typeof harness } }
const harness = {
  /** The show desk (show.ts): drive and learn controls, feed it a controller's bytes, connect the bridge or OBS. */
  show: () => show,
  state: () => ({ studio: { here: pick, sesh: project.studio ?? null }, door: { signedIn: signedIn(), name, room: here?.room ?? null, tier: session, look: lookFrom, rooms: loadRecent() }, me: { avatar: look, wearing: drawnLook("me") }, character: character.isOpen() ? character.picker()?.state() ?? "loading" : null, phase, net: status.state, peers: status.peers, octave, viewHeld, audio: !!out, picture: picture.state(), holding: [...holding.values()], clock: player.clock?.() ?? null, dust: boothGear.dust(), ...snapshot(jam, project),
    muted: { room: mutes.room, peers: [...mutes.peers], forEveryone: [...jam.others.keys()].filter(leaderMuted), you: !!rights.grants && isMuted(rights.grants, rights.me ?? undefined), lead: iLead() },
    grants: { me: marksOf(rights.me ?? undefined), may: may(player), asked: rights.asked, others: Object.fromEntries([...jam.others.keys()].map((p) => [p, marksOf(peerIds[p])])), hands: handsUp(lastGrants), badges: [...badges].flatMap(([id, b]) => (b.sprite ? [id] : [])) },
    lights: project.lights ?? HOUSE_LIGHTS,
    gear: atWall.state(jam), lanterns: lit.state(jam), venue: venue.state, levels: harness.levels(),
    /** The PA as planned (the same boxes as the builder's qrooms.pa().sources), the walk-through, and each stack as heard here. */
    pa: { stacks: rigStacks(def), sources: paBoxes(def), walk: walking, testSet: !!walkSet, heard: paRoom?.state() ?? null,
      /** Each stage's PA, the main one first (#6622): whether it's silent now (tuned in to another), its share of the
       *  grounds here in dB (0 for the one you're tuned in to or alone; #7574) and its stacks as heard here. */
      stages: [paRoom, ...farStages].map((r) => ({ muted: r?.muted() ?? false, mix: r ? +(20 * Math.log10(Math.max(r.shared(), 1e-6))).toFixed(1) : 0, heard: r?.state() ?? null })), tuned: tune.on() } }),
  /** What you hear (levels.ts): MUSIC and CROWD as set and as their buses play, each person's level, and each of their lines as heard now. */
  levels: () => {
    const ears = tune.ears(jam.me), at = ears ? roomLevel(tubeSpeakers, ears) : 0, peers = [...jam.others.keys()];
    const each = (f: (p: number) => number) => Object.fromEntries(peers.map((p) => [p, Math.round(f(p) * 1000) / 1000]));
    return {
      music: levels.music, crowd: levels.crowd, buses: bus ? { music: bus.music.gain.value, crowd: bus.crowd.gain.value } : null,
      people: each((p) => peerLevel(levels, p)), pa: each(paLevel), calls: each(callLevel), tubes: each((p) => tubeLevel(p, at)),
    };
  },
  /** Set MUSIC or CROWD (0..1), or one person's level by peer number. */
  level: (which: "music" | "crowd" | number, v: number) => { if (typeof which === "number") setPersonLevel(which, v); else setLevel(which, v); return harness.levels(); },
  /** F or a click on the lanterns: take the nearest (or lantern `i`) within reach, or set yours down in front of you. */
  lantern: (i?: number) => lit.use(jam, i),
  /** A lanterns message as the World sends it ({ t: "lanterns", lanterns: { room, moved }, you }), to see one carried with no World. */
  lanternsSay: (m: unknown) => lit.say(m),
  /** At the gear wall: look straight at a box, or one of its jacks or knobs by name (from where you stand). */
  gearLook: (id: string, part?: string) => atWall.lookAt(jam, id, part),
  /** A click (F) at the gear wall: set down, plug, unplug, take a cable, pick up. */
  gearClick: () => atWall.click(jam),
  /** Let go of the cable in your hand (G). */
  gearDrop: () => atWall.letGo(),
  /** A new sound wall module in your hands (K's list), by kind: seq, vco, vcf, vca, env, lfo, mix, out, noise, keys, bbd, ladder. */
  gearBring: (kind: string) => atWall.bring(jam, kind),
  /** The sound wall at the gear wall: what the sesh's patch makes of it and, with the speakers up, what each module is doing. */
  wall: async () => { const { spec, ...heard } = atWall.wall(), s = await wallLine?.state() ?? null; return { heard: { ...heard, modules: spec.modules.map((m) => m.id), cables: spec.cables }, modules: s?.modules ?? null, load: s?.load ?? null }; },
  /** A box on the wall's floor in studio metres (x, z), to walk up to. */
  gearAt: (id: string) => atWall.at(id),
  /** Learning mode, after switching it when `on` is given: whether it is on, the lessons it lists and the ones finished (null in the lobby). */
  learning: (on?: boolean) => { if (on !== undefined) learning?.turn(on); return learning?.state() ?? null; },
  /** A setup lesson (lessons.ts): start one (guitar, voice, pa; the PA one brings its kit), null leaves it; then the lesson as it stands and the ones finished. */
  lesson: (id?: string | null) => { const a = id === null ? (lessons.leave(), { ok: true }) : id ? learn(id) : { ok: true }; lessonCard.frame(); const lesson = lessons.state(); lessonMark = lesson?.mark ?? null; return { ...a, lesson, finished: [...lessons.finished], marker: lessonMark && markAt(atWall.room, lessonMark) }; },
  /** The class card (L, class.ts): open or close it (left out: as it is); then whether it's open and the class as this page heard it. */
  class: (open?: boolean) => { if (open !== undefined) classCard.toggle(open); sayLesson(); classCard.frame(); return { open: classCard.open, class: classOf(jam, myLine) }; },
  start: () => { if (!here) return harness.state(); phase = "play"; menu(); void startAudio(); return harness.state(); },
  /** What shows over the room: paused, away or the line lost (../room-states.ts). */
  states: () => ({ phase, ...states.state() }),
  /** Esc in the room: the pause menu. */
  pause: () => { if (phase === "play") pauseRoom(); return { phase, ...states.state() }; },
  /** Idle ran out: the away line. */
  away: () => { states.away(true); return { phase, ...states.state() }; },
  /** The light desk, as the Lights buttons work it (stage-lights.ts); needs the lights grant. */
  lights: (change: Partial<StageLights>) => setLights(change),
  walkTo: (x: number, z: number) => { const s = walkTo(jam, x, z); live(body(jam)); return s; },
  look: (yaw: number, pitch = 0) => { jam.me.yaw = yaw; jam.me.pitch = pitch; },
  sit: (id?: string) => { const a = id ? sit(jam, id) : (sitOrStand(), { ok: !!jam.me.seat }); live(body(jam)); return a; },
  stand: () => { releaseAll(); stand(jam); live(body(jam)); },
  /** Where your hands are, in metres from where you sit or stand: ahead, up off the floor, and to your right. */
  hands: () => {
    const g = drawn.get("me")?.fig.group, out: [number, number, number][] = [];
    g?.updateMatrixWorld(true);
    g?.traverse((o) => { if (o.name === "hand") { const p = g.worldToLocal(o.getWorldPosition(new THREE.Vector3())); out.push([-p.z, p.y, p.x].map((v) => Math.round(v * 100) / 100) as [number, number, number]); } });
    return out;
  },
  cam: () => { toggleCam(jam); return jam.me.cam; },
  /** Q at the keys or the bass: hold the view still, the mouse free for the wheels (left out: the other way round); then whether it is held. */
  hold: (on?: boolean) => { holdView(on); return viewHeld; },
  /** The touch controls on a touch screen (null on one with a mouse): what shows, the stick, the keyboard's keys, and the spot a tap is walking you to. */
  touch: () => (touch ? { ...touch.state(), goal: tapGoal } : null),
  /** Where a spot's instrument shows on the screen now (px), or null when it doesn't: where to tap it. */
  onScreen: (id: string) => spotOnScreen(id),
  /** The "What you can do here" card (?): open or closed (left out: as it is); then whether it's open, the key strip and the card's groups. */
  help: (open?: boolean) => { if (open !== undefined) (open ? help.open() : help.close()); return help.state(); },
  /** The lane (Tab, seated): open or closed (left out: as it is), on a tab; then its state. */
  lane: (open?: boolean, tab?: Tab) => { if (tab && TABS.includes(tab)) lane?.setTab(tab); if (open !== undefined) (open ? lane?.open() : lane?.close()); return lane?.state() ?? null; },
  /** Every sound source (sources.ts): with an id, open its app; `close` shuts what is up. Then the list (id, name, app, inRoom, channels, mute, solo), whether it's up and the open one. */
  sources: (id?: SourceId | "close") => { const a = id === "close" ? (sources.close(), lane?.close(), desk.close(), { ok: true }) : id ? sources.open(id) : { ok: true }; return { ...a, ...sources.state() }; },
  /** The mixer (Tab standing, its button, or sitting at the desk): open or closed (left out: as it is), then its state (open, readOnly, refused, desk: channels and returns). */
  desk: (open?: boolean) => { if (open !== undefined) (open ? desk.open() : desk.close()); return desk.state(); },
  /** The control room's console as drawn (console-desk.ts): its strips, the lit ones' faders and meters, the screen; and the booth. */
  console: () => ({ ...(consoles[0]?.state() ?? null), booth: controlBooth }),
  /** A mixer channel's controls, an aux send (0 to 1), or a return's fader; then whether the sesh took it. */
  channel: (id: string, ch: Parameters<typeof desk.channel>[1]) => desk.channel(id, ch),
  send: (id: string, aux: number, v: number) => desk.send(id, aux, v),
  /** What shows played: each instrument's keys down (white and black indices) and how hard each drum rings, 0 to 1. */
  played: () => Object.fromEntries([...played].map(([id, p]) => [id, p.keys ? p.keys.down : p.kit?.rings()])),
  /** Play a note at your seat, as a key would (A, S, ... ; the kit's home row), for `ms` milliseconds. */
  play: (code: string, ms = 150) => { const n = keyNote(jam, project, code, octave); if (!n) return null; noteOn(`probe:${code}`, n, 0.8); setTimeout(() => noteOff(`probe:${code}`), ms); return n; },
  /** Battery (power.ts): your pick, what the browser says, and the cap the picture draws under now. */
  power: () => powerState(busyNow),
  /** A graphics preset (low, medium, high, ultra), kept for next time: the page loads again with it. */
  quality: (q: string) => { const p = PRESETS.find((x) => x === q); if (p) setGraphics(preset(p, gfx.priority)); },
  /** The look as it runs: its lights, shadows and post, the graphics settings, and how far music first stepped it down. */
  graphics: () => ({ ...picture.state(), governor: watch.state() }),
  /** Press (down true) or let go of a key: KeyA plays the seat's lowest note; held, W walks and Shift runs. */
  key: (code: string, down = true) => { if (down) { keys.add(code); keyDown(code); } else { keys.delete(code); noteOff(`kb:${code}`); } },
  /** Mute a peer for you (on left out: the other way round), the whole room, or (the leader) a peer for everyone. */
  mute: (peer: number, on?: boolean) => { mutePerson(peer, on); return harness.state().muted; },
  muteRoom: (on?: boolean) => { muteAll(on); return harness.state().muted; },
  /** The people panel (social.ts): open or close it (left out: as it is), and whether it is. */
  social: (open?: boolean) => (open === undefined ? social?.isOpen() : social?.open(open)) ?? null,
  /** The chat (chat-box.ts): open or close it (left out: as it is), then the chat as this page has it. */
  chat: (open?: boolean) => { if (open !== undefined) chatBox?.open(open); return chatBox?.state() ?? null; },
  /** Tune in to a stage by number from 0 (true: the main one), or back out (false; left out: as it is); then the stage tuned in to, or null. */
  tune: (on?: boolean | number) => { if (on !== undefined) tune.set(on); return tune.on(); },
  muteForAll: (peer: number, on = true) => muteForAll(peer, on),
  /** Raise your hand to play (H). */
  raise: () => { raise(); return harness.state().grants; },
  /** The leader answers this peer's raised hand. */
  answer: (peer: number, yes: boolean) => { const who = peerIds[peer]; if (who) net?.grant({ t: "answer", who, yes }); },
  /** The leader sets what this peer may do (null: back to the floor's), and the floor itself. */
  grant: (peer: number, can: GrantServer["grants"]["who"][string] | null) => { const who = peerIds[peer]; if (who) net?.grant({ t: "grant", who, can }); },
  floor: (state: "free" | "held") => net?.floor(state),
  /** Plug your guitar in (the audio input) or pull it out, as I does; then where every guitar stands. */
  guitar: async () => { await guitar(); return harness.guitars(); },
  /** Your guitar's track (null: out), whose guitars are in and on which track, each call's state and each one's lag. */
  /**
   * Who may spin (src/spin.ts): the card by the decks as it reads (mode, who's on, next, the clock) and the rules.
   * `show`: draw the card from these rules, as if the World sent them (the page's view only: the World still decides).
   */
  spin: (show?: unknown) => {
    const s = show === undefined ? null : check(Spin, show);
    if (s) onSpin({ t: "spin", spin: s });
    return { card: card.state(), spin };
  },
  /**
   * The DJ booth (src/dj/booth.ts): each deck as its screen shows it (name, who plays it, bpm, key, pos, len, playing,
   * cue), whose it is (null: yours or free), and the 3D decks on the table. `press`: a key on deck 0 or 1 ("play",
   * "cueDown", "cueUp", "sync", "hot1".."hot4", "back", "fwd"), here or sent to its player. `demos`: the two demo tracks on.
   * `tap`: a click at [x, y] on the window, as a mouse or a finger does it; `tapped` says what it touched.
   */
  booth: async (o?: { press?: { side: Side; key: "play" | "cueDown" | "cueUp" | "sync" | "hot1" | "hot2" | "hot3" | "hot4" | "back" | "fwd" }; demos?: boolean; tap?: [number, number] }) => {
    const tapped = o?.tap ? boothGear.hit(new THREE.Vector2((o.tap[0] / innerWidth) * 2 - 1, -(o.tap[1] / innerHeight) * 2 + 1), camera) : undefined;
    if (o?.tap) { touchDecks(new MouseEvent("mousedown", { clientX: o.tap[0], clientY: o.tap[1] })); await new Promise((r) => setTimeout(r, 50)); letGoCue(); }
    if (o?.demos) (await deckPanel()).demos();
    if (o?.press) (await deckPanel()).press(o.press.side, o.press.key);
    return { ...(o?.tap ? { tapped } : {}), decks: ([0, 1] as const).map((side) => { const v = deckView(side); return { owner: booth.owner(side), ...(v ? { ...v, wave: v.wave.length } : {}) }; }), onTable: boothGear.count, pa: !!myPa };
  },
  /** Someone's YouTube deck as this page plays it (src/dj/room-tube.ts): each deck's video, whether it's moving, where, and why it can't play. */
  tubes: () => ({ decks: roomTubes.state(), note: roomTubes.note() }),
  /** The open-air rig's crossover (#6473): each band, the sum's deepest hole and the drivers' warnings; with an argument
   *  (band, and any of hp, lp, gainDb, delayMs, polarity), move one band first. Null before the speakers are up (M). */
  crossover: (set?: unknown) => (set === undefined ? crossoverState(xo) : setCrossover(xo, set)),
  /** The PA: on, a test tone (a 220 Hz hum) played to the whole room, as a DJ's set goes; off, stopped. With no argument, its state. */
  pa: async (on?: boolean) => {
    if (on === true && !myPa) {
      await startAudio();
      if (out) { const o = out.ctx.createOscillator(), d = out.ctx.createMediaStreamDestination(); o.frequency.value = 220; o.connect(d); o.start(); await playToRoom(d.stream, "Test tone"); }
    } else if (on === false && myPa) await playToRoom(null);
    return { mine: myPa?.name ?? null, on: Object.fromEntries(paOn), ...(pa?.state() ?? { playing: false, live: [], calls: [] }), speakers: paRoom?.state() ?? [] };
  },
  /** The studio's own designs as this page has them (the Design desk's This studio shelf). */
  designs: () => studioDesigns,
  /** The symbols' state, and where the Design desk stands. */
  seat: () => ({ ...seatState(), onBoard, desk: deskAt, boards: Object.fromEntries(peerBoards), voice: keysSpot ? voiceKind(project.tracks[trackFor(keysSpot, project)]?.params) : null }),
  guitars: () => ({ mine: myGuitar, input: myGuitar === null ? null : myInput, in: Object.fromEntries(plugged), mics: [...mics], setup: mySetup, setups: Object.fromEntries(peerSetups), calls: guitars?.state() ?? [], lags: Object.fromEntries(lags) }),
  /** What plays after the front of each track's stack and of your guitar's, by device id in order, and how loud the band is now (rms, before the room). `ops`: edits first, as yours. */
  stacks: (...ops: Op[]) => {
    for (const op of ops) { const stamped = net?.stamp(op) ?? op; net?.send(stamped); groove(apply(project, stamped)); }
    const pcm = new Float32Array(out?.analyser.fftSize ?? 0);
    out?.analyser.getFloatTimeDomainData(pcm);
    return { tracks: project.tracks.map((_, t) => stacks?.joined(t) ?? []), guitar: guitars?.joined("me") ?? [], guitars: Object.fromEntries([...plugged.keys()].map((p) => [p, guitars?.joined(p) ?? []])), level: Math.sqrt(pcm.reduce((e, v) => e + v * v, 0) / Math.max(1, pcm.length)) };
  },
  /** Rec (R): record a player's input (0 you) as a take, onto `pick` if you lead; again lands it. Then what Rec is doing. */
  rec: (peer?: number, pick?: number) => { record(peer, pick); return harness.recording(); },
  /** Jam | Record (jam-take.ts): the mode, Record's first beat, the tape, and QDAW's link to the last take. */
  take: () => ({ mode: recFrom === null ? "jam" : "rec", from: recFrom, by: recBy, beat: nowBeat(), tape: tape.hits.length, kept: tape.hits.filter((h) => h.kept).length, open: taken }),
  /** Jam (from Record: Stop, landing the take), Record, or Keep that; then the take's state. */
  jam: () => { jamMode(); return harness.take(); },
  record: () => { recordMode(); return harness.take(); },
  keep: () => { keepThat(); return harness.take(); },
  /** The curated screen (curate.ts, #7512): the logo menu open, the dock up, the apps in the menu, the dock's label, faces, the status line faded. */
  screen: () => curated?.state() ?? null,
  /** What the room has added to it (addables.ts, #7529), and the Add panel open or not, and the join's one-time "add anything" card up or not (#7531). */
  added: () => ({ added: project.added ?? [], drawn: addedGroup.children.length, panel: addPanel?.isOpen() ?? false, card: addCard?.isOpen() ?? false }),
  /** An added screen's middle on the page (px), to tap or click it; null when it's off the page. */
  addedOnScreen: (key: string) => addedOnScreen(key),
  /** The camera has come to rest (it swings round behind you after a look, a walk or a stand): a place on the page is good to press. */
  cameraStill: () => last - cameraMoved > 200,
  /** What's being arranged (arrange.ts), and where an added thing's middle is on the page (px), to press it. */
  arranging: () => arrange?.state() ?? null,
  addedOnPage: (key: string) => arrange?.onPage(key) ?? null,
  /** The video screens' players (video-screen.ts, #7569): each one's video, the room's second for it and the player's; and its panel open or not. */
  videos: () => ({ screens: videos?.state(roomNow()) ?? [], panel: videoPanel?.isOpen() ?? false }),
  /** What Rec records now (null: nothing), and each track's take. */
  recording: () => ({ rec: recorder.state(), takes: project.tracks.map((t) => clipsOf(t)[0] ?? null) }),
  /** The shared clock: whose it is, your offset to it and round trip (ms), how you hear the band, and the beat here. */
  clock: () => ({ ...band.clock.state(), beat: Math.round(band.beat() * 1000) / 1000, behindMs: band.behind(), waiting: band.waiting, transport }),
  /** How you hear the others: "loop" (a loop late), "now", or (the leader) "desk"; then the clock. */
  listen: (l: Listen) => { setListen(l); return harness.clock(); },
  /** The studio: this page's and the sesh's, and every one the picker shows; with an id, the leader moves the sesh there. */
  /** The room card's Setup tab (settings.ts, the owner's): "open" it, or with nothing just read it: owner, the gathering's setup. */
  settings: (to?: "open") => { if (to) tabs.go("tab-setup"); return settings?.state() ?? null; },
  /** Build the room (build-mode.ts): "open" it, or with nothing read it: the step it's on, the plan as picked, what's locked in. */
  build: async (to?: "open") => { if (to) await openBuild(); return building?.state() ?? null; },
  /** Plug in (plug-in.ts): what's in, what it says and the MIDI gear it lists; with an argument, "open" or "close" it first. */
  plugIn: (to?: "open" | "close") => { if (to) plugIn?.toggle(to === "open"); return plugIn?.state() ?? null; },
  /** The You menu (../you-menu.ts): open it on a section, close it, or with nothing just read it. */
  you: (to?: Section | "close") => { if (to === "close") you.close(); else if (to) you.open(to); return you.state(); },
  studio: (id?: string) => ({ ...(id ? moveStudio(id) : {}), here: pick, sesh: project.studio ?? null, lead: iLead(), owner: owner(), studios: studios().map((x) => x.id), moving: movingTo }),
  /** The groove and its click on the shared beat, for everyone (P); `click` false: without the click here, to measure the band alone. */
  groove: (on: boolean, click = true) => { playGroove(on); if (!click) out?.send({ t: "metro", on: false }); return harness.clock(); },
  /** A live event as the sesh brings it from `peer` ({ t: 'wear', avatar, name }, { t: 'body', at: [x, 0, z], yaw, seat? }, note on/off): someone else in the room without a server. */
  live: (peer: number, e: Live) => { onLive(peer, e); return harness.state().others; },
};
window.qjam = harness;
// walked in from Build's quick start (../build-start.ts, ?in=1): Go was the Enter, so stand in the room. A browser that
// holds sound back until this page is touched starts it at the first press. Only this once: a reload asks at the card.
if (here && new URLSearchParams(location.search).get("in") === "1") {
  const u = new URL(location.href);
  u.searchParams.delete("in"); history.replaceState(null, "", u);
  play(true);
  const wake = () => { if (out?.ctx.state === "suspended") void out.ctx.resume(); };
  addEventListener("pointerdown", wake, { once: true }); addEventListener("keydown", wake, { once: true });
}
