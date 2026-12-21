// QDAW's device panel, under the grid. Closed, it is one thin bar: the devices' names and how to show them. Open, it
// shows the device picked docked under the grid, every device left to right as a carousel, or the one picked in a
// window over the page. How it shows and whether it is open are the person's (src/profile.ts PanelLayout), so they
// follow them to every sesh. App says what each device is (`render`); this only lays them out.
import { useEffect, useRef, type ReactNode } from "react";
import { PANEL_SHOWS, type PanelLayout, type PanelShow } from "../profile.ts";

export const DEVICES = [
  { id: "perform", word: "Perform", tip: "Perform: a pad, four knobs and a stutter per track, arm the ones Rec keeps; bend and MIDI learn on the selected track" },
  { id: "groove", word: "Groove", tip: "Groove and kit: write a drum groove, swap the kit" },
  { id: "sound", word: "Sound", tip: "Sound: the selected track's instrument, its patch" },
  { id: "shape", word: "Shape", tip: "Shape: an EQ on the master or on any one track (cuts, shelves, bells, notch)" },
  { id: "amp", word: "Stack", tip: "Stack: amps and effects on this track, as many as you like in any order; your guitar plays through them live" },
  { id: "desk", word: "Mixer", tip: "Mixer: the sesh's desk, a strip per track (level, pan, Shape, Space send, mute, solo) and the Space return" },
  { id: "engines", word: "Engines", tip: "Engine race: the TypeScript and Rust engines side by side" },
] as const;
export type Device = (typeof DEVICES)[number]["id"];

/** Lucide-style icons (ISC): each a list of paths, plus circles as [cx, cy, r]. */
export type Glyphs = { d: string[]; circles?: [number, number, number][] };
export function Glyph({ d, circles = [] }: Glyphs) {
  return (
    <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      {d.map((p) => <path key={p} d={p} />)}
      {circles.map(([cx, cy, r]) => <circle key={`${cx},${cy}`} cx={cx} cy={cy} r={r} />)}
    </svg>
  );
}

const SHOWS: Record<PanelShow, { word: string; g: Glyphs }> = {
  dock: { word: "Docked under the grid", g: { d: ["M3 3h18v18H3z", "M3 14h18"] } },
  carousel: { word: "Carousel: every device, left to right", g: { d: ["M2 7h6v10H2z", "M10 7h6v10h-6z", "M18 7h4v10h-4"] } },
  modal: { word: "A window over the page", g: { d: ["M3 3h18v18H3z", "M7 7h10v10H7z"] } },
};
const UP: Glyphs = { d: ["m18 15-6-6-6 6"] };
const DOWN: Glyphs = { d: ["m6 9 6 6 6-6"] };

export function Panel(props: {
  layout: PanelLayout;
  onLayout(l: PanelLayout): void;
  dev: Device;
  onDev(d: Device): void;
  render(d: Device): ReactNode;
}) {
  const { layout, dev } = props;
  const open = layout.open;
  const pick = (d: Device) => {
    if (open && d === dev && layout.show !== "carousel") { props.onLayout({ ...layout, open: false }); return; }
    props.onDev(d);
    if (!open) props.onLayout({ ...layout, open: true });
  };
  // the carousel brings the device picked into view
  const rail = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!open || layout.show !== "carousel") return;
    rail.current?.querySelector(`[data-dev="${dev}"]`)?.scrollIntoView({ inline: "start", block: "nearest" });
  }, [open, layout.show, dev]);

  const word = DEVICES.find((d) => d.id === dev)?.word ?? "";
  const bar = (
    <div className="panel-bar">
      <div className="panel-devs" role="group" aria-label="Devices">
        {DEVICES.map((d) => (
          <button key={d.id} className={open && dev === d.id ? "on" : ""} aria-pressed={open && dev === d.id} title={d.tip} onClick={() => pick(d.id)}>{d.word}</button>
        ))}
      </div>
      <span className="spacer" />
      <span className="silk panel-as">Show as</span>
      <div className="seg mini" role="group" aria-label="Show the panel as">
        {PANEL_SHOWS.map((s) => (
          <button key={s} className={layout.show === s ? "on" : ""} aria-pressed={layout.show === s} aria-label={SHOWS[s].word} title={SHOWS[s].word}
            onClick={() => props.onLayout({ show: s, open: true })}><Glyph {...SHOWS[s].g} /></button>
        ))}
      </div>
      <button className="icon-btn panel-fold" aria-expanded={open} aria-label={open ? "Close the panel" : "Open the panel"} title={open ? "Close the panel" : "Open the panel"}
        onClick={() => props.onLayout({ ...layout, open: !open })}><Glyph {...(open ? DOWN : UP)} /></button>
    </div>
  );

  if (!open) return <section className="panel" aria-label="Devices">{bar}</section>;
  if (layout.show === "carousel") {
    return (
      <section className="panel open carousel" aria-label="Devices">
        {bar}
        <div className="panel-body" ref={rail}>
          {DEVICES.map((d) => (
            <section key={d.id} className={d.id === dev ? "dev-card on" : "dev-card"} data-dev={d.id} aria-label={d.word}>
              <h3 className="silk">{d.word}</h3>
              {props.render(d.id)}
            </section>
          ))}
        </div>
      </section>
    );
  }
  if (layout.show === "modal") {
    return (
      <section className="panel" aria-label="Devices">
        <div className="panel-modal" onPointerDown={(e) => { if (e.target === e.currentTarget) props.onLayout({ ...layout, open: false }); }}>
          <div className="panel-window" role="dialog" aria-modal="true" aria-label={word}>
            {bar}
            <div className="panel-body" data-dev={dev}>{props.render(dev)}</div>
          </div>
        </div>
      </section>
    );
  }
  return (
    <section className="panel open" aria-label="Devices">
      {bar}
      <div className="panel-body" data-dev={dev}>{props.render(dev)}</div>
    </section>
  );
}
