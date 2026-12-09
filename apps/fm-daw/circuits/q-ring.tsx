// Q Ring as a real 9 V pedal board: the diode-ring modulator (ring.tsx) inside the box
// every Q pedal shares (q-box.tsx), with three knobs: Rate, Mix and Level, and the
// carrier oscillator the sim plays off the board on it.
//
// What the sim hears: C1, R1, R2, R9 and R3 to R14, the ring diodes D1 to D4 and the Mix
// pot RV2, by the same names. The sim's four single op-amps are the four of one TL074
// here: U1 A is its U1 (the guitar, buffered, S_P), B its U2 (turned over, S_N), C its U3
// (the carrier, CARB) and D its U4 (the difference, WET). On 9 V everything the sim ties
// to ground (R1, R7, R8, R14, U2's + input) goes to the 4.5 V bias (VREF) instead; to the
// signal the two are the same node.
//
// What the sim moves by hand (its JFET Q1 swept by a sine on control "carrier", 40 Hz to
// about 1.3 kHz on the Rate knob) is on this board instead: U5 is a triangle oscillator
// (q-box.tsx's `lfo`, RV1 the Rate pot, about 46 Hz to 1.3 kHz with C2 at 15 nF), R10 (the
// sim's 10k, kept as the carrier's feed) and the diode pair D5/D6 to the bias round the
// triangle's peaks off into a near-sine of about half a volt, and U1 C lifts it x4.3
// (R19 over R18) to the sim's carrier of about 2.4 V a side.
//
// Sockets: the ring diodes D1 to D4 and both op-amps.
import { AXIAL_SHORT, DUAL, FILM_SHORT, QUAD, SOCKET, amp, lfo, qBox } from "./q-box.tsx";

const BUF = amp("U1", "A"), INV = amp("U1", "B"), CAR = amp("U1", "C"), DIFF = amp("U1", "D");
const LFO = lfo({
  int: amp("U5", "A"), cmp: amp("U5", "B"),
  cap: ["C2", "15nF"], stop: ["R15", "18k"], ra: ["R16", "33k"], rb: ["R17", "47k"], resistor: AXIAL_SHORT, film: FILM_SHORT,
});

export default qBox({
  drive: { ohms: "500k", part: "Alpha 16mm 500k C" },
  mid: { ohms: "100k", part: "Alpha 16mm 100k B" },
  level: { ohms: "500k", part: "Alpha 16mm 500k A" },
  opamps: ["U1", "U5"],
  film: FILM_SHORT,
  gap: 1.2,
  parts: <>
    <capacitor name="C1" capacitance="1uF" footprint={FILM_SHORT} />
    <resistor name="R1" resistance="1M" footprint={AXIAL_SHORT} />
    <chip name="U1" manufacturerPartNumber="TL074" footprint="dip14" pinLabels={QUAD} />
    <resistor name="R2" resistance="10k" footprint={AXIAL_SHORT} />
    <resistor name="R9" resistance="10k" footprint={AXIAL_SHORT} />

    <chip name="U5" manufacturerPartNumber="TL072" footprint="dip8" pinLabels={DUAL} />
    {LFO.parts}
    <resistor name="R10" resistance="10k" footprint={AXIAL_SHORT} />
    <diode name="D5" manufacturerPartNumber="1N4148" footprint={AXIAL_SHORT} />
    <diode name="D6" manufacturerPartNumber="1N4148" footprint={AXIAL_SHORT} />
    <resistor name="R18" resistance="10k" footprint={AXIAL_SHORT} />
    <resistor name="R19" resistance="33k" footprint={AXIAL_SHORT} />

    <resistor name="R3" resistance="4.7k" footprint={AXIAL_SHORT} />
    <resistor name="R4" resistance="4.7k" footprint={AXIAL_SHORT} />
    <resistor name="R5" resistance="2.2k" footprint={AXIAL_SHORT} />
    <resistor name="R6" resistance="2.2k" footprint={AXIAL_SHORT} />
    <diode name="D1" footprint={SOCKET} />
    <diode name="D2" footprint={SOCKET} />
    <diode name="D3" footprint={SOCKET} />
    <diode name="D4" footprint={SOCKET} />
    <resistor name="R7" resistance="10k" footprint={AXIAL_SHORT} />
    <resistor name="R8" resistance="10k" footprint={AXIAL_SHORT} />
    <resistor name="R11" resistance="47k" footprint={AXIAL_SHORT} />
    <resistor name="R12" resistance="100k" footprint={AXIAL_SHORT} />
    <resistor name="R13" resistance="47k" footprint={AXIAL_SHORT} />
    <resistor name="R14" resistance="100k" footprint={AXIAL_SHORT} />
  </>,
  traces: <>
    {/* The guitar, buffered and inverted. */}
    <trace from=".C1 > .pin1" to="net.IN" />
    <trace from=".C1 > .pin2" to={BUF.INP} />
    <trace from=".R1 > .pin1" to={BUF.INP} />
    <trace from=".R1 > .pin2" to="net.VREF" />
    <trace from={BUF.OUT} to="net.S_P" />
    <trace from={BUF.INN} to="net.S_P" />
    <trace from=".R2 > .pin1" to="net.S_P" />
    <trace from=".R2 > .pin2" to={INV.INN} />
    <trace from=".R9 > .pin1" to={INV.INN} />
    <trace from=".R9 > .pin2" to="net.S_N" />
    <trace from={INV.OUT} to="net.S_N" />
    <trace from={INV.INP} to="net.VREF" />

    {/* The carrier: the triangle on LFO, its peaks rounded by D5/D6, lifted by U1 C. */}
    {LFO.traces}
    <trace from=".R10 > .pin1" to="net.LFO" />
    <trace from=".R10 > .pin2" to="net.CAR" />
    <trace from=".D5 > .anode" to="net.CAR" />
    <trace from=".D5 > .cathode" to="net.VREF" />
    <trace from=".D6 > .anode" to="net.VREF" />
    <trace from=".D6 > .cathode" to="net.CAR" />
    <trace from={CAR.INP} to="net.CAR" />
    <trace from=".R18 > .pin1" to={CAR.INN} />
    <trace from=".R18 > .pin2" to="net.VREF" />
    <trace from=".R19 > .pin1" to={CAR.INN} />
    <trace from=".R19 > .pin2" to="net.CARB" />
    <trace from={CAR.OUT} to="net.CARB" />

    {/* The carrier added to each side of the guitar, into the ring. */}
    <trace from=".R3 > .pin1" to="net.S_P" />
    <trace from=".R3 > .pin2" to="net.RA" />
    <trace from=".R5 > .pin1" to="net.CARB" />
    <trace from=".R5 > .pin2" to="net.RA" />
    <trace from=".R4 > .pin1" to="net.S_N" />
    <trace from=".R4 > .pin2" to="net.RB" />
    <trace from=".R6 > .pin1" to="net.CARB" />
    <trace from=".R6 > .pin2" to="net.RB" />
    <trace from=".D1 > .anode" to="net.RA" />
    <trace from=".D1 > .cathode" to="net.RC" />
    <trace from=".D2 > .anode" to="net.RC" />
    <trace from=".D2 > .cathode" to="net.RB" />
    <trace from=".D3 > .anode" to="net.RB" />
    <trace from=".D3 > .cathode" to="net.RD" />
    <trace from=".D4 > .anode" to="net.RD" />
    <trace from=".D4 > .cathode" to="net.RA" />
    <trace from=".R7 > .pin1" to="net.RC" />
    <trace from=".R7 > .pin2" to="net.VREF" />
    <trace from=".R8 > .pin1" to="net.RD" />
    <trace from=".R8 > .pin2" to="net.VREF" />

    {/* RC - RD, the carrier cancelled, times 2.1. */}
    <trace from=".R11 > .pin1" to="net.RD" />
    <trace from=".R11 > .pin2" to={DIFF.INN} />
    <trace from=".R12 > .pin1" to={DIFF.INN} />
    <trace from=".R12 > .pin2" to="net.WET" />
    <trace from=".R13 > .pin1" to="net.RC" />
    <trace from=".R13 > .pin2" to={DIFF.INP} />
    <trace from=".R14 > .pin1" to={DIFF.INP} />
    <trace from=".R14 > .pin2" to="net.VREF" />
    <trace from={DIFF.OUT} to="net.WET" />

    {/* Mix: dry at one end, wet at the other. */}
    <trace from=".RV2 > .pin1" to="net.S_P" />
    <trace from=".RV2 > .pin3" to="net.WET" />
    <trace from=".RV2 > .pin2" to="net.TONE" />
  </>,
});
