"use client";

// One line's timeline: the take's waveform, then its pause as a block, widths in proportion to their seconds. A playhead
// runs through both while it plays; the played part turns coral. Click the waveform to play from that spot.
import { useSyncExternalStore } from "react";
import { player } from "./player.ts";

export interface StripTake { id: number; peaks: number[]; dur: number }

interface Props {
  seg: number;
  take: StripTake | undefined;
  pause: number;
  busy: boolean;
  onSeek(frac: number): void;
  onPause(seconds: number): void;
}

const Bars = ({ peaks }: { peaks: number[] }) => (
  <svg viewBox={`0 0 ${peaks.length} 100`} preserveAspectRatio="none" aria-hidden="true">
    {peaks.map((p, k) => { const h = Math.max(2, p * 92); return <rect key={k} x={k + 0.15} y={50 - h / 2} width={0.7} height={h} rx={0.3} />; })}
  </svg>
);

export function Strip({ seg, take, pause, busy, onSeek, onPause }: Props) {
  const pos = useSyncExternalStore(player.sub, player.get, () => null);
  const mine = pos && pos.seg === seg && (pos.phase === "pause" || pos.take === take?.id) ? pos : null;
  const audioFrac = mine ? (mine.phase === "audio" ? mine.frac : 1) : 0;
  const pauseFrac = mine?.phase === "pause" ? mine.frac : 0;
  const dur = take?.dur ?? 0;

  return (
    <div className={`strip${busy ? " busy" : ""}`}>
      <div className="wave" style={{ flexGrow: Math.max(dur, 1.5) }}
        data-tip={take ? `${dur.toFixed(1)} s. Click to play from there.` : "Not rendered yet"}
        onClick={(ev) => { if (!take) return; const r = ev.currentTarget.getBoundingClientRect(); onSeek((ev.clientX - r.left) / r.width); }}>
        {take?.peaks.length ? (
          <>
            <div className="layer"><Bars peaks={take.peaks} /></div>
            <div className="layer played" style={{ clipPath: `inset(0 ${100 - audioFrac * 100}% 0 0)` }}><Bars peaks={take.peaks} /></div>
            {mine?.phase === "audio" ? <div className="head" style={{ left: `${audioFrac * 100}%` }} /> : null}
          </>
        ) : <div className="flat" />}
      </div>
      <label className="gap" style={{ flexGrow: Math.max(pause, 0.5) }} data-tip="Pause after this line, in seconds">
        <div className="fill" style={{ width: `${pauseFrac * 100}%` }} />
        <input type="number" min={0} max={600} step={0.5} value={pause} aria-label="Pause after, seconds"
          onChange={(ev) => onPause(Math.max(0, Math.min(600, Number(ev.target.value) || 0)))} />
        <span>s</span>
      </label>
    </div>
  );
}
