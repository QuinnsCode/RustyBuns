// What every Q pedal board has around its circuit (ANALOG.md section 8): the
// 9 V supply with its reverse-polarity diode, the 4.5 V bias, the input
// pull-down, the output cap and Level pot, the LED, and wire pads for the jacks,
// the DC jack and the 3PDT true-bypass footswitch. A pedal file (q-drive.tsx,
// q-fuzz.tsx, q-dist.tsx) brings its signal parts and traces, from the net IN to
// the net TONE, and its Drive pot RV1's value; this wraps them in a board.
//
// The box's parts take the first free numbers after the pedal's own, so the
// pedal keeps the names the app's sockets use (D1, C4, ...). The order the
// parts and traces go in is the order tscircuit packs and routes them.
import { Children, Fragment, isValidElement, type ReactElement, type ReactNode } from "react";

/** Lead pitch for resistors, film caps and diodes (0.4 in), and the hole for a socket pin. */
export const AXIAL = "axial_p10.16mm";
/** A resistor standing up, legs 0.1 in apart, for the boards with the most parts (Q Phase, Q Vibe). */
export const AXIAL_SHORT = "axial_p2.54mm";
/** A film cap at 5 mm with a slim outline instead of a 10 mm circle, for the same two boards. */
export const FILM_SHORT = "axial_p5mm";
export const SOCKET = "axial_p10.16mm_id1.1mm_od2mm";
export const FILM = "radial_p5mm";
/** A film cap in socket holes, for a swappable tone cap. */
export const FILM_SOCKET = "radial_p5mm_id1.1mm_od2mm";
export const ELECTROLYTIC = "electrolytic_p2.5mm";
/** A 16 mm board-mount pot: three legs in a row, 5 mm apart. */
const POT = "pinrow3_p5mm_id1.3mm_od2.3mm";

/** A TL071: one op-amp in a DIP-8. */
export const SINGLE = { pin1: "NULL1", pin2: "INN", pin3: "INP", pin4: "VNEG", pin5: "NULL2", pin6: "OUT", pin7: "VPOS", pin8: "NC" } as const;
/** A TL072: two op-amps, A and B, in a DIP-8. */
export const DUAL = { pin1: "OUTA", pin2: "INNA", pin3: "INPA", pin4: "VNEG", pin5: "INPB", pin6: "INNB", pin7: "OUTB", pin8: "VPOS" } as const;
/** A TL074: four op-amps, A to D, in a DIP-14. */
export const QUAD = {
  pin1: "OUTA", pin2: "INNA", pin3: "INPA", pin4: "VPOS", pin5: "INPB", pin6: "INNB", pin7: "OUTB",
  pin8: "OUTC", pin9: "INNC", pin10: "INPC", pin11: "VNEG", pin12: "INPD", pin13: "INND", pin14: "OUTD",
} as const;
/** One op-amp on a chip, its pins as trace ends: `amp("U1", "B").INN` is `.U1 > .INNB`. */
export const amp = (chip: string, unit = "") => ({ INN: `.${chip} > .INN${unit}`, INP: `.${chip} > .INP${unit}`, OUT: `.${chip} > .OUT${unit}` });

export interface Pedal {
  /** The signal parts, as one fragment. */
  parts: ReactElement<{ children?: ReactNode }>;
  /** The signal traces, IN to TONE, as one fragment. RV1 is the Drive pot. */
  traces: ReactElement;
  /** The Drive pot: its full value and the part to order. */
  drive: { ohms: string; part: string };
  /** The Level pot (default 100k, audio taper). Bigger loads a high-impedance tone node less. */
  level?: { ohms: string; part: string };
  /**
   * A third knob, RV2, for a pedal with two of its own (Q Boost's Tilt, Q Ring's Mix, Q Sustain's Tone): the three
   * pots go in a row along the top edge, 19 mm apart, RV2 in the middle, the LED and DC-jack pads just below the gaps (a pot keeps 3 mm clear round its legs).
   * The Level pot then takes RV3. The pedal's traces wire RV2's pins.
   */
  mid?: { ohms: string; part: string };
  /** Board size in mm (default 58 × 68, inside a 125B box). */
  size?: [number, number];
  /** Space the packer leaves between parts, mm (default 1.5). */
  gap?: number;
  /** The footprint of the box's own film caps (default FILM). */
  film?: string;
  /** The op-amp chips the box powers, VPOS from 9 V and VNEG to ground, each with its own 100 nF beside VPOS (default U1; none on a board without one). */
  opamps?: string[];
}

export function qBox(p: Pedal) {
  const used = new Set<string>(p.mid ? ["RV1", "RV2"] : ["RV1"]);
  // Names inside nested fragments count too (a pedal's `lfo()` parts).
  const scan = (nodes: ReactNode): void => {
    for (const c of Children.toArray(nodes)) {
      if (!isValidElement<{ name?: unknown; children?: ReactNode }>(c)) continue;
      if (typeof c.props.name === "string") used.add(c.props.name);
      scan(c.props.children);
    }
  };
  scan(p.parts.props.children);
  const next = (prefix: string) => {
    for (let n = 1; ; n++) if (!used.has(prefix + n)) { used.add(prefix + n); return prefix + n; }
  };
  const OUT_CAP = next("C"), BULK = next("C"), BIAS_CAP = next("C"), DECOUPLE = next("C");
  const BIAS_HI = next("R"), BIAS_LO = next("R"), PULLDOWN = next("R"), LED_R = next("R");
  const LEVEL = next("RV"), SUPPLY = next("D");
  // Each powered chip's own 100 nF: the first keeps the box's old name, more chips take the next free numbers.
  const chips = p.opamps ?? ["U1"];
  const decouple = new Map(chips.map((u, i) => [u, i === 0 ? DECOUPLE : next("C")]));
  const level = p.level ?? { ohms: "100k", part: "Alpha 16mm 100k A" };
  const [w, h] = p.size ?? [58, 68], film = p.film ?? FILM;
  const pin = (name: string, label: string) => `.${name} > .${label}`;
  // Two knobs sit either side of the LED; three go in a row, the LED below the gap left of the middle one, the
  // DC-jack pads below the gap right of it, clear of the pots' 16 x 6 mm courtyards.
  const knobX = p.mid ? 19 : 12, led: [number, number] = p.mid ? [-9.5, 23] : [0, 29], dc: [number, number] = p.mid ? [9.5, 23] : [-24, 29];
  return (
    <board width={`${w}mm`} height={`${h}mm`} pcbPack pcbPackGap={`${p.gap ?? 1.5}mm`} preflightRoutingCheckPolicy="none" minViaHoleDiameter="0.3mm" minViaPadDiameter="0.6mm">
      {p.parts}
      <capacitor name={OUT_CAP} capacitance="1uF" footprint={film} />

      {/* Knobs on the top edge: their legs place the holes in the drill template. */}
      <potentiometer name="RV1" maxResistance={p.drive.ohms} pinVariant="three_pin" manufacturerPartNumber={p.drive.part} footprint={POT} pcbX={-knobX} pcbY={29} />
      {p.mid ? <potentiometer name="RV2" maxResistance={p.mid.ohms} pinVariant="three_pin" manufacturerPartNumber={p.mid.part} footprint={POT} pcbX={0} pcbY={29} /> : null}
      <potentiometer name={LEVEL} maxResistance={level.ohms} pinVariant="three_pin" manufacturerPartNumber={level.part} footprint={POT} pcbX={knobX} pcbY={29} />

      {/* Power: 9 V centre-negative, a series diode so a wrong adapter does nothing. */}
      <diode name={SUPPLY} manufacturerPartNumber="1N5817" footprint={AXIAL} />
      <capacitor name={BULK} capacitance="100uF" polarized footprint={ELECTROLYTIC} />
      {chips.length ? beside(p.parts, decouple) : <capacitor name={DECOUPLE} capacitance="100nF" footprint={film} />}
      <resistor name={BIAS_HI} resistance="10k" footprint={AXIAL} />
      <resistor name={BIAS_LO} resistance="10k" footprint={AXIAL} />
      <capacitor name={BIAS_CAP} capacitance="22uF" polarized footprint={ELECTROLYTIC} />
      <resistor name={PULLDOWN} resistance="1M" footprint={AXIAL} />
      <resistor name={LED_R} resistance="4.7k" footprint={AXIAL} />
      <chip name="LED1" manufacturerPartNumber="5mm red LED" footprint="pinrow2" pcbX={led[0]} pcbY={led[1]}
        pinLabels={{ pin1: "A", pin2: "K" }} />

      {/* Wire pads: input and output jacks, DC jack, footswitch. */}
      <chip name="J1" footprint="pinrow2" pcbX={26} pcbY={10} pcbRotation={90} pinLabels={{ pin1: "TIP", pin2: "SLEEVE" }} />
      <chip name="J2" footprint="pinrow2" pcbX={-26} pcbY={10} pcbRotation={90} pinLabels={{ pin1: "TIP", pin2: "SLEEVE" }} />
      <chip name="J3" footprint="pinrow2" pcbX={dc[0]} pcbY={dc[1]} pinLabels={{ pin1: "POS", pin2: "NEG" }} />
      <chip name="J4" footprint="pinrow9" pcbX={0} pcbY={-(h / 2 - 3)} manufacturerPartNumber="3PDT footswitch"
        pinLabels={{ pin1: "A1", pin2: "A2", pin3: "A3", pin4: "B1", pin5: "B2", pin6: "B3", pin7: "C1", pin8: "C2", pin9: "C3" }} />

      {p.traces}
      <trace from={pin(OUT_CAP, "pin1")} to="net.TONE" />
      <trace from={pin(OUT_CAP, "pin2")} to={pin(LEVEL, "pin3")} />
      <trace from={pin(LEVEL, "pin2")} to="net.OUT" />
      <trace from={pin(LEVEL, "pin1")} to="net.GND" />

      <trace from=".J3 > .POS" to={pin(SUPPLY, "anode")} />
      <trace from={pin(SUPPLY, "cathode")} to="net.V9" />
      <trace from=".J3 > .NEG" to="net.GND" />
      <trace from={pin(BULK, "pin1")} to="net.V9" />
      <trace from={pin(BULK, "pin2")} to="net.GND" />
      {chips.length ? null : <><trace from={pin(DECOUPLE, "pin1")} to="net.V9" /><trace from={pin(DECOUPLE, "pin2")} to="net.GND" /></>}
      <trace from={pin(BIAS_HI, "pin1")} to="net.V9" />
      <trace from={pin(BIAS_HI, "pin2")} to="net.VREF" />
      <trace from={pin(BIAS_LO, "pin1")} to="net.VREF" />
      <trace from={pin(BIAS_LO, "pin2")} to="net.GND" />
      <trace from={pin(BIAS_CAP, "pin1")} to="net.VREF" />
      <trace from={pin(BIAS_CAP, "pin2")} to="net.GND" />
      {(p.opamps ?? ["U1"]).map((u) => (
        <Fragment key={u}>
          <trace from={`.${u} > .VPOS`} to="net.V9" />
          <trace from={`.${u} > .VNEG`} to="net.GND" />
          <trace from={pin(decouple.get(u) ?? DECOUPLE, "pin1")} to="net.V9" />
          <trace from={pin(decouple.get(u) ?? DECOUPLE, "pin2")} to="net.GND" />
        </Fragment>
      ))}
      <trace from={pin(PULLDOWN, "pin1")} to="net.IN" />
      <trace from={pin(PULLDOWN, "pin2")} to="net.GND" />
      <trace from={pin(LED_R, "pin1")} to="net.V9" />
      <trace from={pin(LED_R, "pin2")} to=".LED1 > .A" />

      {/* True bypass: A switches the input, B the output, C grounds the LED when on. */}
      <trace from=".J1 > .TIP" to=".J4 > .A2" />
      <trace from=".J4 > .A3" to="net.IN" />
      <trace from=".J4 > .A1" to=".J4 > .B1" />
      <trace from=".J2 > .TIP" to=".J4 > .B2" />
      <trace from=".J4 > .B3" to="net.OUT" />
      <trace from=".J4 > .C2" to=".LED1 > .K" />
      <trace from=".J4 > .C3" to="net.GND" />
      <trace from=".J1 > .SLEEVE" to="net.GND" />
      <trace from=".J2 > .SLEEVE" to="net.GND" />
    </board>
  );
}

type ChipProps = { name?: unknown; footprint?: unknown; pinLabels?: Record<string, string>; pcbX?: unknown; pcbY?: unknown; children?: ReactNode };

/**
 * Each chip in `caps` gets its 100 nF beside its VPOS pin, held there by two pcb constraints so the packer moves the
 * pair as one (a chip the pedal places itself, with pcbX and pcbY, gets its cap placed beside it too): the cap's pin 1
 * (V9) level with VPOS and 2.8 mm out, its pin 2 (ground) towards the chip's middle. A low-cost fab's rule is under 5 mm,
 * and scripts/pcb.ts checks it on every pedal (#7394).
 * A DIP's pins run down the left (1 to n/2) and back up the right, 2.54 mm apart, the rows 7.62 mm apart.
 */
function beside(parts: ReactElement<{ children?: ReactNode }>, caps: Map<string, string>): ReactNode[] {
  const out: ReactNode[] = [];
  const walk = (nodes: ReactNode): void => {
    for (const c of Children.toArray(nodes)) {
      if (!isValidElement<ChipProps>(c)) continue;
      const chip = typeof c.props.name === "string" ? c.props.name : "", cap = caps.get(chip);
      if (!cap) { walk(c.props.children); continue; }
      const pins = Number(/^dip(\d+)$/.exec(String(c.props.footprint))?.[1]);
      const vpos = Number(Object.entries(c.props.pinLabels ?? {}).find(([, label]) => label === "VPOS")?.[0].slice(3));
      if (!pins || !vpos) throw new Error(`${chip}: a powered chip needs a dipN footprint and a VPOS pin`);
      const half = pins / 2, top = (half - 1) * 1.27, left = vpos <= half;
      const x = left ? -3.81 - 2.8 : 3.81 + 2.8, y = left ? top - (vpos - 1) * 2.54 : -top + (vpos - half - 1) * 2.54;
      // The slim 5 mm film outline (a radial one is a 10 mm circle that would sit on the chip). Its pin 1 is at -2.5
      // on x: turned 270 it is on top, turned 90 below.
      const up = y >= 0, cy = up ? y - 2.5 : y + 2.5;
      const turn = up ? 270 : 90, { pcbX, pcbY } = c.props;
      if (typeof pcbX === "number" && typeof pcbY === "number") {
        out.push(<capacitor key={cap} name={cap} capacitance="100nF" footprint={FILM_SHORT} pcbRotation={turn} pcbX={pcbX + x} pcbY={pcbY + cy} />);
        continue;
      }
      out.push(
        <capacitor key={cap} name={cap} capacitance="100nF" footprint={FILM_SHORT} pcbRotation={turn} />,
        <constraint key={`${cap}x`} pcb xDist={Math.abs(x)} left={`.${left ? cap : chip}`} right={`.${left ? chip : cap}`} />,
        <constraint key={`${cap}y`} pcb yDist={Math.abs(cy)} top={`.${cy >= 0 ? cap : chip}`} bottom={`.${cy >= 0 ? chip : cap}`} />,
      );
    }
  };
  walk(parts.props.children);
  return out;
}

type Amp = ReturnType<typeof amp>;

/**
 * A triangle LFO on two op-amps, for the pedals whose sim moves a part off the board (Q Trem's LED, Q Phase's gates,
 * Q Vibe's lamp). `int` integrates `cmp`'s square wave through `stop` and the Rate pot RV1 (a rheostat, 0 Ω full up) into `cap`;
 * `cmp` flips each time the triangle crosses its hysteresis, set by `ra` from the triangle and `rb` from the square.
 * Both swing round the 4.5 V bias, the triangle on net.LFO, at f = (rb / ra) / (4 · (stop + RV1) · cap).
 */
export function lfo(o: { int: Amp; cmp: Amp; cap: [string, string]; stop: [string, string]; ra: [string, string]; rb: [string, string]; resistor?: string; film?: string }) {
  const res = o.resistor ?? AXIAL;
  const [cap, farads] = o.cap, [stop, stopOhms] = o.stop, [ra, raOhms] = o.ra, [rb, rbOhms] = o.rb;
  return {
    parts: <>
      <resistor name={stop} resistance={stopOhms} footprint={res} />
      <capacitor name={cap} capacitance={farads} footprint={o.film ?? FILM} />
      <resistor name={ra} resistance={raOhms} footprint={res} />
      <resistor name={rb} resistance={rbOhms} footprint={res} />
    </>,
    traces: <>
      <trace from={o.cmp.OUT} to="net.SQUARE" />
      <trace from=".RV1 > .pin3" to="net.SQUARE" />
      <trace from=".RV1 > .pin2" to={`.${stop} > .pin1`} />
      <trace from=".RV1 > .pin1" to={`.${stop} > .pin1`} />
      <trace from={`.${stop} > .pin2`} to={o.int.INN} />
      <trace from={`.${cap} > .pin1`} to={o.int.INN} />
      <trace from={`.${cap} > .pin2`} to="net.LFO" />
      <trace from={o.int.OUT} to="net.LFO" />
      <trace from={o.int.INP} to="net.VREF" />
      <trace from={`.${ra} > .pin1`} to="net.LFO" />
      <trace from={`.${ra} > .pin2`} to={o.cmp.INP} />
      <trace from={`.${rb} > .pin1`} to="net.SQUARE" />
      <trace from={`.${rb} > .pin2`} to={o.cmp.INP} />
      <trace from={o.cmp.INN} to="net.VREF" />
    </>,
  };
}
