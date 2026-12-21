// Sat at an instrument you are on a QDAW track, so the dock (curate.ts) has QDAW's own controls for it: Play, Rec and
// BPM as on the desk's bar, and the track's name in its colour with M and S as in the desk's track list
// (../ui/Transport.tsx is both). What the room adds is Stand up, in the dock beside this.
import { createRoot } from "react-dom/client";
import type { Can } from "../grants.ts";
import type { Op, Project } from "../project.ts";
import { trackColor } from "../ui/colors.ts";
import { Bpm, MuteSolo, PlayButton, RecButton } from "../ui/Transport.tsx";
import { dawRoot } from "./daw-root.ts";
import type { Seat } from "./lane-model.ts";

export interface StripHost {
  project(): Project;
  seat(): Seat | null;
  may(): Record<Can, boolean>;
  edit(op: Op): void;
  /** The groove, for everyone in the room. */
  playing(): boolean;
  play(on: boolean): void;
  /** The room's Record: on, and the beats of count-in left. */
  rec(): { on: boolean; left: number };
  record(): void;
}

/** The tracks a seat plays: its own, or at the kit every drum. */
function seatTracks(p: Project, seat: Seat | null): number[] {
  if (!seat) return [];
  if (seat.drums) return p.tracks.flatMap((t, i) => (t.kind === "drum" ? [i] : []));
  return p.tracks[seat.track] ? [seat.track] : [];
}
/** What the strip says of them: at the kit, muted (or soloed) means every drum is. */
function stripTrack(p: Project, seat: Seat | null) {
  const on = seatTracks(p, seat), first = on[0];
  if (!seat || first === undefined) return null;
  return { name: seat.drums ? "Drums" : p.tracks[first]!.name, first, mute: on.every((i) => p.tracks[i]!.mute), solo: on.every((i) => p.tracks[i]!.solo) };
}

const CSS = `
:host { all: initial; display: block; max-width: 100%; }
.ds { display: flex; flex-wrap: wrap; align-items: center; justify-content: center; gap: 8px; color: var(--ink); font: 14px/1.45 var(--body); }
.ds :is(.play, .rec) { min-width: 0; height: 46px; padding: 0 14px; }
.ds .field input[type="number"] { width: 62px; height: 46px; border-radius: 12px; }
.ds-track { --track: var(--ink); display: flex; align-items: center; gap: 6px; height: 46px; box-sizing: border-box; padding: 0 8px 0 10px; border: 1px solid var(--edge); border-radius: 12px; background: color-mix(in srgb, var(--track) 22%, var(--raised)); font-weight: 600; }
.ds-track i { width: 10px; height: 10px; border-radius: 50%; background: var(--track); }
.ds-track span { max-width: 110px; margin-right: 4px; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.ds-track .ms { width: 32px; height: 32px; border-radius: 8px; }
@media (max-width: 640px) {
  .ds { gap: 6px; } .ds .silk { display: none; } .ds :is(.play, .rec) { padding: 0 9px; }
  .ds .field input[type="number"] { width: 54px; } .ds-track { padding: 0 5px 0 8px; } .ds-track span { max-width: 62px; }
}
`;

/** What the strip shows, read once: React draws a moment later, when you may already have stood up or sat down again. */
const look = (host: StripHost) => {
  const p = host.project(), seat = host.seat(), t = stripTrack(p, seat), can = host.may();
  return { bpm: p.bpm, t, tracks: seatTracks(p, seat), color: t && trackColor(t.first), edit: can.edit, mix: can.mix, rec: host.rec(), on: host.playing() };
};

function Strip({ host, now: { bpm, t, tracks, color, edit, mix, rec, on } }: { host: StripHost; now: ReturnType<typeof look> }) {
  return (
    <div className="ds" role="group" aria-label="QDAW: this sesh's transport and your track">
      <PlayButton on={on} press={() => host.play(!on)} tip="Play / stop the groove (P)" />
      <RecButton on={rec.on} left={rec.left} press={() => host.record()} disabled={!edit} tip={"Record everyone's notes, each on their own track (\\)"} />
      <Bpm bpm={bpm} disabled={!edit} onBpm={(bpm) => host.edit({ t: "global", bpm })} />
      {t && (
        <div className="ds-track" style={{ "--track": color } as React.CSSProperties} title={`You're on QDAW's ${t.name} track`}>
          <i aria-hidden="true" /><span>{t.name}</span>
          <MuteSolo mute={t.mute} solo={t.solo} disabled={!mix}
            onChange={(to) => { for (const track of tracks) host.edit({ t: "track", track, ...to }); }} />
        </div>
      )}
    </div>
  );
}

/** The strip's element for the dock, and its paint: called a few times a second, it draws only what changed. */
export function mountStrip(host: StripHost): { el: HTMLElement; paint(): void } {
  const { host: el, mount } = dawRoot("daw-strip", CSS);
  // the room reads its keys off the page: a tempo typed here walks nobody, and a pressed button gives Space back
  for (const kind of ["keydown", "keyup"] as const) el.addEventListener(kind, (e) => { if (e.composedPath()[0] instanceof HTMLInputElement) e.stopPropagation(); });
  el.addEventListener("click", (e) => { const b = e.composedPath()[0]; if (b instanceof HTMLButtonElement) b.blur(); });
  const root = createRoot(mount);
  let was = "";
  return {
    el,
    paint() {
      const now = look(host), key = JSON.stringify(now);
      if (key === was) return;
      was = key;
      root.render(<Strip host={host} now={now} />);
    },
  };
}
