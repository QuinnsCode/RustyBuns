// QDAW's own transport buttons and a track's mute and solo, one set for the desk (App.tsx) and for the dock you get when
// you sit at an instrument in a studio (../studio/daw-strip.tsx): the same track in the same sesh, so the same controls.
// app.css styles them in both.
export function PlayButton({ on, press, disabled, tip = "Play / stop (Space)" }: { on: boolean; press: () => void; disabled?: boolean; tip?: string }) {
  return <button type="button" className={on ? "play on" : "play"} onClick={press} disabled={disabled} title={tip}>{on ? "■ Stop" : "▶ Play"}</button>;
}

/** `left`: beats of count-in still to go (0 or null: none). */
export function RecButton({ on, left, press, disabled, tip = "Record (R)" }: { on: boolean; left: number | null; press: () => void; disabled?: boolean; tip?: string }) {
  return <button type="button" className={on ? "rec on" : "rec"} onClick={press} disabled={disabled} title={tip} aria-pressed={on}>● {left ? left : "Rec"}</button>;
}

export function Bpm({ bpm, onBpm, disabled }: { bpm: number; onBpm: (bpm: number) => void; disabled?: boolean }) {
  return (
    <label className="field inline"><span className="silk">BPM</span>
      <input type="number" min={40} max={240} value={bpm} disabled={disabled} aria-label="BPM"
        onChange={(e) => { const v = Number(e.currentTarget.value); if (v >= 40 && v <= 240) onBpm(v); }} />
    </label>
  );
}

export function MuteSolo({ mute, solo, onChange, disabled }: { mute: boolean; solo: boolean; onChange: (to: { mute: boolean } | { solo: boolean }) => void; disabled?: boolean }) {
  return (
    <>
      <button type="button" className={mute ? "ms on" : "ms"} aria-pressed={mute} disabled={disabled} onClick={() => onChange({ mute: !mute })} title="Mute">M</button>
      <button type="button" className={solo ? "ms solo on" : "ms solo"} aria-pressed={solo} disabled={disabled} onClick={() => onChange({ solo: !solo })} title="Solo">S</button>
    </>
  );
}
