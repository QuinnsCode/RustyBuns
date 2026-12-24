// QPedals: the pedalboard. Drag a pedal to move it, drag from jack to jack to run a cable, click a cable to pull it, step
// on a footswitch. The sound goes right to left, In to Out, as on a real board. src/amp/pedals.ts says what a board is.
import { useEffect, useRef, useState, type KeyboardEvent, type PointerEvent } from "react";
import { benchCircuit, readBench } from "../amp/bench-kept.ts";
import { addPedal, BOARD_W, boardH, BOX_IDS, BOXES, boxOf, IN, inside, OUT, OWN_COLOR, PEDAL_H, PEDAL_W, plugIn, route, shift, takePedal, type Board, type Pedal } from "../amp/pedals.ts";

interface Spot { x: number; y: number }
const newId = () => crypto.randomUUID().slice(0, 8);

/** Where a jack is: a pedal's input on its right edge, its output on its left; the board's In at the far right. */
function jackAt(b: Board, id: string, out: boolean): Spot {
  if (id === IN) return { x: 1130, y: 112 };
  if (id === OUT) return { x: 62, y: 112 };
  const p = b.pedals.find((q) => q.id === id);
  return p ? { x: p.x + (out ? 0 : PEDAL_W), y: p.y + 52 } : { x: 0, y: 0 };
}
/** A cable from an output (leaving to the left) to an input (arriving from the right), hanging a little. */
function hang(a: Spot, b: Spot): string {
  const far = Math.hypot(a.x - b.x, a.y - b.y), pull = Math.min(90, far * 0.4), sag = Math.min(16, far * 0.25);
  return `M${a.x} ${a.y}C${a.x - pull} ${a.y + sag} ${b.x + pull} ${b.y + sag} ${b.x} ${b.y}`;
}

/** A knob drawn at `v`, 0 to 10. */
export function Dial(props: { x: number; y: number; r: number; v: number }) {
  const { x, y, r, v } = props, a = ((v / 10) * 270 - 135) * (Math.PI / 180), s = Math.sin(a) * r, c = Math.cos(a) * r;
  return <><circle cx={x} cy={y} r={r} className="q-dial" /><path d={`M${x + s * 0.25} ${y - c * 0.25}L${x + s * 0.88} ${y - c * 0.88}`} className="q-dial-hand" /></>;
}

/** Dials drawn on a pedal; one of your own with more has them all as sliders. */
const MOST_DIALS = 3;

function PedalArt({ p, picked }: { p: Pedal; picked: boolean }) {
  const box = boxOf(p), dials = box.knobs.slice(0, MOST_DIALS), gap = PEDAL_W / dials.length, tight = dials.length > 2, name = box.name.length > 10 ? `${box.name.slice(0, 9)}…` : box.name;
  return (
    <>
      <rect x={3} y={7} width={PEDAL_W} height={PEDAL_H} rx={12} opacity={0.45} />
      <rect width={PEDAL_W} height={PEDAL_H} rx={12} fill={box.color} className={picked ? "q-box picked" : "q-box"} />
      <circle cx={PEDAL_W / 2} cy={14} r={5} className={p.on ? "q-led on" : "q-led"} />
      {dials.map((k, i) => (
        <g key={k.key}>
          <Dial x={gap * (i + 0.5)} y={46} r={tight ? 16 : 20} v={p.knobs[i] ?? k.dflt} />
          <text x={gap * (i + 0.5)} y={84} fontSize={tight ? 12 : 14}>{k.name.slice(0, tight ? 6 : 9)}</text>
        </g>
      ))}
      <text x={PEDAL_W / 2} y={111} fontSize={20}>{name}</text>
      <g data-foot="">
        <rect x={20} y={118} width={PEDAL_W - 40} height={54} fill="transparent" />
        <circle cx={PEDAL_W / 2} cy={145} r={21} className="q-foot-ring" />
        <circle cx={PEDAL_W / 2} cy={142} r={18} className={p.on ? "q-foot on" : "q-foot"} />
      </g>
    </>
  );
}

/** The board as drawn: small on a card in the stack, or whole in the window, where `picked` and the rest make it live. */
export function BoardArt(props: { board: Board; picked?: string | null; onPull?: (c: { from: string; to: string }) => void; onKey?: (e: KeyboardEvent, id: string) => void }) {
  const { board: b } = props, h = boardH(b), { ids } = route(b), live = new Set([IN, ...ids]);
  return (
    <>
      <rect x={24} y={14} width={BOARD_W - 48} height={h - 28} rx={20} className="q-board-rim" />
      <rect x={104} y={28} width={BOARD_W - 216} height={h - 56} rx={12} className="q-board-bed" />
      {b.cables.map((c) => {
        const d = hang(jackAt(b, c.from, true), jackAt(b, c.to, false));
        return (
          <g key={`${c.from}>${c.to}`} className={live.has(c.from) ? "q-wire live" : "q-wire"} data-from={c.from} data-to={c.to} onClick={props.onPull && (() => props.onPull?.(c))}>
            <path d={d} className="q-wire-grab" /><path d={d} className="q-wire-dark" /><path d={d} className="q-wire-line" />
          </g>
        );
      })}
      {b.pedals.map((p) => (
        <g key={p.id} className="q-ped" data-pedal={p.id} transform={`translate(${p.x} ${p.y})`}
          {...(props.onKey ? { tabIndex: 0, role: "button", "aria-label": `${boxOf(p).name}, ${p.on ? "on" : "off"}`, "aria-pressed": p.id === props.picked, onKeyDown: (e: KeyboardEvent) => props.onKey?.(e, p.id) } : {})}>
          <PedalArt p={p} picked={p.id === props.picked} />
        </g>
      ))}
    </>
  );
}

type Drag = { pedal: string; foot: boolean; dx: number; dy: number; from: Spot; at: Spot | null } | { jack: string; out: boolean; at: Spot };

export function PedalsEditor(props: { board: Board; /** `group` joins one drag of a knob into one undo step. */ onBoard(b: Board, group?: string): void }) {
  const { board } = props, svg = useRef<SVGSVGElement>(null);
  const [picked, setPicked] = useState<string | null>(null), [drag, setDrag] = useState<Drag | null>(null), [say, setSay] = useState("");
  // the drag as the pointer last left it: a quick drag lets go before the page has drawn its last move
  const held = useRef<Drag | null>(null), hold = (d: Drag | null) => { held.current = d; setDrag(d); };
  const roll = useRef<HTMLDivElement>(null);
  useEffect(() => { const id = requestAnimationFrame(() => { const r = roll.current; if (r) r.scrollLeft = r.scrollWidth; }); return () => cancelAnimationFrame(id); }, []);   // a narrow screen starts at In, where the sound does
  const moving = drag && "pedal" in drag && drag.at ? drag : null;
  const shown: Board = moving?.at ? { ...board, pedals: board.pedals.map((p) => (p.id === moving.pedal ? { ...p, ...moving.at } : p)) } : board;
  // the drawing keeps its height while a pedal is dragged, so it doesn't slide from under the pointer
  const h = boardH(board), path = route(board), one = board.pedals.find((p) => p.id === picked);
  const put = (b: Board, group?: string) => { setSay(""); props.onBoard(b, group); };
  const change = (p: Pedal, group?: string) => put({ ...board, pedals: board.pedals.map((q) => (q.id === p.id ? p : q)) }, group);

  // what's on Q Amp's bench, read again when you come back from it in another tab
  const [own, setOwn] = useState(readBench);
  useEffect(() => { const look = () => setOwn(readBench()); addEventListener("focus", look); return () => removeEventListener("focus", look); }, []);
  const addOwn = () => {
    const made = own && benchCircuit(own);
    if (!made) return;
    if (typeof made === "string") return setSay(made);
    const id = newId();
    put(addPedal(board, id, { box: "own", circuit: made.circuit }, undefined, made.knobs)); setPicked(id);
  };

  const spot = (e: PointerEvent): Spot => {
    const m = svg.current?.getScreenCTM();
    if (!m) return { x: 0, y: 0 };
    const p = new DOMPoint(e.clientX, e.clientY).matrixTransform(m.inverse());
    return { x: p.x, y: p.y };
  };
  const down = (e: PointerEvent<SVGSVGElement>) => {
    if (!(e.target instanceof Element) || e.button) return;
    const q = spot(e), jack = e.target.closest<SVGElement>("[data-jack]"), ped = e.target.closest<SVGElement>("[data-pedal]");
    const p = board.pedals.find((x) => x.id === ped?.dataset.pedal);
    if (jack?.dataset.jack) hold({ jack: jack.dataset.jack, out: jack.dataset.out === "true", at: q });
    else if (p) hold({ pedal: p.id, foot: !!e.target.closest("[data-foot]"), dx: q.x - p.x, dy: q.y - p.y, from: q, at: null });
    else return;
    e.currentTarget.setPointerCapture(e.pointerId);
  };
  const move = (e: PointerEvent) => {
    const drag = held.current;
    if (!drag) return;
    const q = spot(e);
    if ("jack" in drag) hold({ ...drag, at: q });
    else if (drag.at || Math.hypot(q.x - drag.from.x, q.y - drag.from.y) > 6) hold({ ...drag, at: inside(q.x - drag.dx, q.y - drag.dy) });
  };
  const up = (e: PointerEvent) => {
    const drag = held.current;
    if (!drag) return;
    hold(null);
    if ("pedal" in drag) {
      const p = board.pedals.find((x) => x.id === drag.pedal);
      setPicked(drag.pedal);
      if (p && drag.at) change({ ...p, ...drag.at }); else if (p && drag.foot) change({ ...p, on: !p.on });
      return;
    }
    const q = spot(e), far = (id: string) => { const a = jackAt(board, id, !drag.out); return Math.hypot(a.x - q.x, a.y - q.y); };
    const end = [drag.out ? OUT : IN, ...board.pedals.map((p) => p.id)].filter((id) => far(id) < 44).sort((a, b) => far(a) - far(b))[0];
    if (end === undefined) return setSay(drag.out ? "Drop the cable on an input: the right side of a pedal, or Out." : "Drop the cable on an output: the left side of a pedal, or In.");
    const next = drag.out ? plugIn(board, drag.jack, end) : plugIn(board, end, drag.jack);
    if (typeof next === "string") setSay(next); else put(next);
  };
  const jack = (id: string, out: boolean) => {
    const a = jackAt(shown, id, out);
    return <g key={`${id}:${out}`} className="q-jack" data-jack={id} data-out={out}><circle cx={a.x} cy={a.y} r={24} fill="transparent" /><circle cx={a.x} cy={a.y} r={11} className="q-jack-ring" /></g>;
  };
  const loose = drag && "jack" in drag ? drag : null, end = loose && jackAt(shown, loose.jack, loose.out);
  return (
    <div className="q-pedals">
      <div className="q-scroll" ref={roll}>
        <svg ref={svg} className="q-board" viewBox={`0 0 ${BOARD_W} ${h}`} role="group" aria-label="Pedalboard" onPointerDown={down} onPointerMove={move} onPointerUp={up} onPointerCancel={() => hold(null)}>
          <BoardArt board={shown} picked={picked} onPull={(c) => { put({ ...board, cables: board.cables.filter((x) => x.from !== c.from || x.to !== c.to) }); setSay("Cable out."); }}
            onKey={(e, id) => { const p = board.pedals.find((x) => x.id === id); if (p && e.key === "Enter") { e.preventDefault(); setPicked(id); } }} />
          {jack(IN, true)}{jack(OUT, false)}
          <text x={1130} y={84} fontSize={18}>In</text><text x={62} y={84} fontSize={18}>Out</text>
          {shown.pedals.flatMap((p) => [jack(p.id, false), jack(p.id, true)])}
          {loose && end && <path d={loose.out ? hang(end, loose.at) : hang(loose.at, end)} className="q-wire-loose" />}
        </svg>
      </div>
      <p className={path.through || say ? "dim" : "note-bar"} role="status">{say || (path.through ? "Drag a pedal to move it. Drag from jack to jack to run a cable. Click a cable to pull it." : "No cables run from In to Out, so the sound passes this board by. Drag from jack to jack to join them.")}</p>
      <div className="q-under">
        <section>
          {one ? (
            <>
              <h3>{boxOf(one).name}</h3><p className="dim">{boxOf(one).is}</p>
              <div className="q-tools">
                <button className={one.on ? "ghost on" : "ghost"} aria-pressed={one.on} onClick={() => change({ ...one, on: !one.on })}>{one.on ? "On" : "Off"}</button>
                <button className="ghost" disabled={path.ids.indexOf(one.id) <= 0} onClick={() => put(shift(board, one.id, -1))}>Earlier</button>
                <button className="ghost" disabled={!path.ids.includes(one.id) || path.ids.at(-1) === one.id} onClick={() => put(shift(board, one.id, 1))}>Later</button>
                <button className="ghost" onClick={() => { const id = newId(); put(addPedal(board, id, one, one.id, one.knobs)); setPicked(id); }}>Copy</button>
                <button className="ghost" onClick={() => { put(takePedal(board, one.id)); setPicked(null); }}>Take off</button>
              </div>
              {boxOf(one).knobs.map((k, i) => {
                const v = one.knobs[i] ?? k.dflt;
                return (
                  <label key={k.key} className="fader"><span className="silk">{k.name}</span>
                    <input type="range" min={0} max={100} value={Math.round(v * 10)} aria-label={k.name}
                      onChange={(e) => { const at = Number(e.currentTarget.value) / 10; change({ ...one, knobs: boxOf(one).knobs.map((q, j) => (j === i ? at : one.knobs[j] ?? q.dflt)) }, `${one.id}:${k.key}`); }} />
                    <output>{v.toFixed(1)}</output></label>
                );
              })}
            </>
          ) : <><h3>Pedal settings</h3><p className="dim">Click a pedal to turn its knobs.</p></>}
        </section>
        <section>
          <h3>Add a pedal</h3>
          <div className="q-case">
            {BOX_IDS.map((box) => (
              <button key={box} className="ghost" data-box={box} title={BOXES[box].is} onClick={() => { const id = newId(); put(addPedal(board, id, { box })); setPicked(id); }}><i style={{ background: BOXES[box].color }} />{BOXES[box].name}</button>
            ))}
          </div>
          <h3>Your own circuit</h3>
          {own ? <div className="q-case"><button className="ghost" data-own="" title="The board on Q Amp's bench, with its knobs as you left them" onClick={addOwn}><i style={{ background: OWN_COLOR }} />{own.name}</button></div>
            : <p className="dim">Drop a tscircuit board on <a href="/amp.html" target="_blank" rel="noreferrer">Q Amp's bench</a>, and it can go on this board too.</p>}
        </section>
      </div>
    </div>
  );
}
