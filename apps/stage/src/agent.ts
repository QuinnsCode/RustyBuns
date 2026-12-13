// The cinema for agents: the eight scene tools, each a command (WebMCP when the browser has it, `window.__commands`,
// and the Cmd+K palette). An agent lists the open game's scenes, plays one and holds a second, and reads back what
// the camera frames in words and numbers instead of taking a screenshot. It can write a shot list, check it against
// the game's anchors and play the draft: real camera work, answered as text.
//
// From Druids' Curse (src/app/game/director/agent.ts), with its zone anchors swapped for the open game's.
import type { Command } from "@rustybuns/util/commands";
import { num, obj, opt, raw, str } from "@rustybuns/util/guard";
import { problems, shotListSchema } from "@rustybuns/util/lab/shotlist";
import type { Cinema } from "./cinema.ts";
import type { Game } from "./games.ts";

/** What the page gives the tools. */
export interface StudioHost {
  cinema: Cinema;
  game(): Game | null;
  /** The open game's scenes, in story order. */
  scenes(): { id: string; about: string; seconds: number; broken?: string }[];
  /** Opens scene `id` of the open game (holding second t). An error in words, or null. */
  open(id: string, t: number | null): Promise<string | null>;
  /** Plays a shot list nobody has saved, in the open game. Its problems, or []. */
  draft(json: unknown, t: number | null): string[];
}

const NONE = { type: "object", properties: {}, additionalProperties: false };
const second = { type: "number", minimum: 0, description: "Hold this second (paused) instead of playing it through." };
const draft = { type: "object", description: "A shot list (see stage_scene_schema): id, seconds, cast, takes, events, look." };
const Play = obj({ name: str(64), t: opt(num(0, 600)) });
const Draft = obj({ list: raw, t: opt(num(0, 600)) });
const need = (h: StudioHost) => { const g = h.game(); if (!g) throw new Error("no game open: open a scene first (stage_open)"); return g; };

export function cinemaTools(h: StudioHost): Command[] {
  const c = h.cinema, group = "Scenes";
  return [
    {
      name: "stage_scenes_list", title: "List the scenes", group, annotations: { readOnlyHint: true },
      description: "Every scene of the open game in story order: its name, seconds and what it is; a broken file says what is wrong.",
      inputSchema: NONE, execute: () => h.scenes(),
    },
    {
      name: "stage_scene_play", title: "Play a scene", group, ask: "Scene name",
      description: "Opens a scene of the open game by name and plays it. With t, jumps to that second and holds it, so stage_scene_state describes one frame.",
      inputSchema: { type: "object", properties: { name: { type: "string" }, t: second }, required: ["name"], additionalProperties: false },
      execute: async (a) => { const { name, t } = Play(a); return (await h.open(name, t ?? null)) ?? c.state(); },
    },
    {
      name: "stage_scene_state", title: "What the camera sees", group, annotations: { readOnlyHint: true },
      description: "What's on screen now: the scene and second, the take in words (\"dollying from [..] to [..], on mouth (hangar.mouth)\"), the camera (from, at, lens in degrees), the line being said, cards, cues fired, lights and unsaved edits.",
      inputSchema: NONE, execute: () => c.state(),
    },
    {
      name: "stage_scene_anchors", title: "Anchors in this game", group, annotations: { readOnlyHint: true },
      description: "The anchor names a shot list's cast may use in the open game.",
      inputSchema: NONE, execute: () => need(h).anchors,
    },
    {
      name: "stage_scene_schema", title: "The shot list format", group, annotations: { readOnlyHint: true },
      description: "The JSON Schema of a shot list: takes (truck, orbit, crane, dollyZoom, still, dolly, overShoulder, push, track) whose seconds add up to the scene's, events (line, card, photo, look, cue) and the look block (sky, fog, sun, ambient, exposure, lights).",
      inputSchema: NONE, execute: () => shotListSchema,
    },
    {
      name: "stage_scene_check", title: "Check a shot list", group, annotations: { readOnlyHint: true }, palette: false,
      description: "What's wrong with a draft shot list in the open game, one line each with its path; an empty list means it plays.",
      inputSchema: { type: "object", properties: { list: draft }, required: ["list"], additionalProperties: false },
      execute: (a) => problems(Draft(a).list, need(h).story),
    },
    {
      name: "stage_scene_try", title: "Play a draft shot list", group, palette: false,
      description: "Checks a draft shot list in the open game and plays it (holding second t if given). Answers its problems, or what the camera sees. Nothing is saved.",
      inputSchema: { type: "object", properties: { list: draft, t: second }, required: ["list"], additionalProperties: false },
      execute: (a) => { const { list, t } = Draft(a); const bad = h.draft(list, t ?? null); return bad.length ? { problems: bad } : c.state(); },
    },
    {
      name: "stage_scene_cut", title: "Stop the scene", group,
      description: "Stops the scene playing; the studio holds its first frame.",
      inputSchema: NONE, execute: () => { c.director.paused = true; c.hold(0); return c.state(); },
    },
  ];
}
