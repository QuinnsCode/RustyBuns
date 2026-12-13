// Q Sustain as a real 9 V pedal board: the four-transistor sustainer (sustain.tsx)
// inside the box every Q pedal shares (q-box.tsx), with three knobs: Sustain, Tone and
// Volume. It runs on 9 V as the sim draws it, so every part goes where the sim puts it.
//
// What the sim hears: every part of the sim board, by the same names. RV1 is the Sustain
// pot, RV2 the Tone pot, and RV3, the sim's Volume, is the box's Level (100k audio, as
// the sim's): the box's 1 µF output cap sits between C12 and it, and R25 gives the node
// between the two caps a DC path so the footswitch doesn't pop. The sim's net TONE (the
// tone stack's input) is STACK here, because the box's TONE is where a pedal hands over.
//
// The transistors are 2N3904s, as the other kits use; a higher-gain 2N5088 drops in.
// Sockets: both clipper pairs (D1/D2, D3/D4). No op-amp, so the box powers none.
import { AXIAL_SHORT, FILM_SHORT, SOCKET, qBox } from "./q-box.tsx";

const NPN = (name: string) => <transistor name={name} type="npn" manufacturerPartNumber="2N3904" footprint="to92" />;

export default qBox({
  drive: { ohms: "100k", part: "Alpha 16mm 100k A" },
  mid: { ohms: "100k", part: "Alpha 16mm 100k B" },
  opamps: [],
  film: FILM_SHORT,
  gap: 0.3,
  parts: <>
    <capacitor name="C1" capacitance="100nF" footprint={FILM_SHORT} />
    {NPN("Q1")}
    <resistor name="R1" resistance="470k" footprint={AXIAL_SHORT} />
    <capacitor name="C2" capacitance="100pF" footprint={FILM_SHORT} />
    <resistor name="R2" resistance="15k" footprint={AXIAL_SHORT} />
    <resistor name="R3" resistance="390" footprint={AXIAL_SHORT} />
    <capacitor name="C3" capacitance="1uF" footprint={FILM_SHORT} />
    <resistor name="R4" resistance="10k" footprint={AXIAL_SHORT} />
    <capacitor name="C4" capacitance="1uF" footprint={FILM_SHORT} />

    {NPN("Q2")}
    <resistor name="R5" resistance="470k" footprint={AXIAL_SHORT} />
    <capacitor name="C5" capacitance="100pF" footprint={FILM_SHORT} />
    <diode name="D1" footprint={SOCKET} />
    <diode name="D2" footprint={SOCKET} />
    <resistor name="R6" resistance="12k" footprint={AXIAL_SHORT} />
    <resistor name="R7" resistance="100" footprint={AXIAL_SHORT} />
    <capacitor name="C6" capacitance="1uF" footprint={FILM_SHORT} />
    <resistor name="R8" resistance="10k" footprint={AXIAL_SHORT} />

    {NPN("Q3")}
    <resistor name="R9" resistance="470k" footprint={AXIAL_SHORT} />
    <capacitor name="C7" capacitance="100pF" footprint={FILM_SHORT} />
    <diode name="D3" footprint={SOCKET} />
    <diode name="D4" footprint={SOCKET} />
    <resistor name="R10" resistance="12k" footprint={AXIAL_SHORT} />
    <resistor name="R11" resistance="100" footprint={AXIAL_SHORT} />
    <capacitor name="C8" capacitance="1uF" footprint={FILM_SHORT} />

    <resistor name="R12" resistance="22k" footprint={AXIAL_SHORT} />
    <capacitor name="C9" capacitance="15nF" footprint={FILM_SHORT} />
    <capacitor name="C10" capacitance="3.3nF" footprint={FILM_SHORT} />
    <resistor name="R13" resistance="22k" footprint={AXIAL_SHORT} />
    <resistor name="R14" resistance="22k" footprint={AXIAL_SHORT} />
    <resistor name="R15" resistance="22k" footprint={AXIAL_SHORT} />
    <resistor name="R16" resistance="22k" footprint={AXIAL_SHORT} />
    <resistor name="R17" resistance="22k" footprint={AXIAL_SHORT} />
    <capacitor name="C11" capacitance="100nF" footprint={FILM_SHORT} />

    {NPN("Q4")}
    <resistor name="R18" resistance="470k" footprint={AXIAL_SHORT} />
    <resistor name="R19" resistance="15k" footprint={AXIAL_SHORT} />
    <resistor name="R20" resistance="390" footprint={AXIAL_SHORT} />
    <capacitor name="C12" capacitance="1uF" footprint={FILM_SHORT} />
    <resistor name="R21" resistance="100k" footprint={AXIAL_SHORT} />
    <resistor name="R22" resistance="100k" footprint={AXIAL_SHORT} />
    <resistor name="R23" resistance="100k" footprint={AXIAL_SHORT} />
    <resistor name="R24" resistance="100k" footprint={AXIAL_SHORT} />
    <capacitor name="C13" capacitance="1uF" footprint={FILM_SHORT} />
    <capacitor name="C14" capacitance="1uF" footprint={FILM_SHORT} />
    <resistor name="R25" resistance="1M" footprint={AXIAL_SHORT} />
  </>,
  traces: <>
    {/* Each base's 100k to ground, and the clipper pairs' DC blocks. */}
    <trace from=".R21 > .pin1" to="net.Q1B" />
    <trace from=".R21 > .pin2" to="net.GND" />
    <trace from=".R22 > .pin1" to="net.Q2B" />
    <trace from=".R22 > .pin2" to="net.GND" />
    <trace from=".R23 > .pin1" to="net.Q3B" />
    <trace from=".R23 > .pin2" to="net.GND" />
    <trace from=".R24 > .pin1" to="net.Q4B" />
    <trace from=".R24 > .pin2" to="net.GND" />
    <trace from=".C13 > .pin1" to="net.Q2C" />
    <trace from=".C13 > .pin2" to="net.CLIP2" />
    <trace from=".C14 > .pin1" to="net.Q3C" />
    <trace from=".C14 > .pin2" to="net.CLIP3" />

    {/* Q1, the input lift. */}
    <trace from=".C1 > .pin1" to="net.IN" />
    <trace from=".C1 > .pin2" to="net.Q1B" />
    <trace from=".Q1 > .base" to="net.Q1B" />
    <trace from=".Q1 > .collector" to="net.Q1C" />
    <trace from=".Q1 > .emitter" to=".R3 > .pin1" />
    <trace from=".R3 > .pin2" to="net.GND" />
    <trace from=".R1 > .pin1" to="net.Q1C" />
    <trace from=".R1 > .pin2" to="net.Q1B" />
    <trace from=".C2 > .pin1" to="net.Q1C" />
    <trace from=".C2 > .pin2" to="net.Q1B" />
    <trace from=".R2 > .pin1" to="net.V9" />
    <trace from=".R2 > .pin2" to="net.Q1C" />

    {/* Sustain: how much reaches the clippers. */}
    <trace from=".C3 > .pin1" to="net.Q1C" />
    <trace from=".C3 > .pin2" to="net.SUSTAIN" />
    <trace from=".RV1 > .pin1" to="net.SUSTAIN" />
    <trace from=".RV1 > .pin3" to="net.GND" />
    <trace from=".RV1 > .pin2" to=".R4 > .pin1" />
    <trace from=".R4 > .pin2" to=".C4 > .pin1" />
    <trace from=".C4 > .pin2" to="net.Q2B" />

    {/* Q2, the first clipper. */}
    <trace from=".Q2 > .base" to="net.Q2B" />
    <trace from=".Q2 > .collector" to="net.Q2C" />
    <trace from=".Q2 > .emitter" to=".R7 > .pin1" />
    <trace from=".R7 > .pin2" to="net.GND" />
    <trace from=".R5 > .pin1" to="net.Q2C" />
    <trace from=".R5 > .pin2" to="net.Q2B" />
    <trace from=".C5 > .pin1" to="net.Q2C" />
    <trace from=".C5 > .pin2" to="net.Q2B" />
    <trace from=".D1 > .anode" to="net.CLIP2" />
    <trace from=".D1 > .cathode" to="net.Q2B" />
    <trace from=".D2 > .anode" to="net.Q2B" />
    <trace from=".D2 > .cathode" to="net.CLIP2" />
    <trace from=".R6 > .pin1" to="net.V9" />
    <trace from=".R6 > .pin2" to="net.Q2C" />
    <trace from=".C6 > .pin1" to="net.Q2C" />
    <trace from=".C6 > .pin2" to=".R8 > .pin1" />
    <trace from=".R8 > .pin2" to="net.Q3B" />

    {/* Q3, the second clipper. */}
    <trace from=".Q3 > .base" to="net.Q3B" />
    <trace from=".Q3 > .collector" to="net.Q3C" />
    <trace from=".Q3 > .emitter" to=".R11 > .pin1" />
    <trace from=".R11 > .pin2" to="net.GND" />
    <trace from=".R9 > .pin1" to="net.Q3C" />
    <trace from=".R9 > .pin2" to="net.Q3B" />
    <trace from=".C7 > .pin1" to="net.Q3C" />
    <trace from=".C7 > .pin2" to="net.Q3B" />
    <trace from=".D3 > .anode" to="net.CLIP3" />
    <trace from=".D3 > .cathode" to="net.Q3B" />
    <trace from=".D4 > .anode" to="net.Q3B" />
    <trace from=".D4 > .cathode" to="net.CLIP3" />
    <trace from=".R10 > .pin1" to="net.V9" />
    <trace from=".R10 > .pin2" to="net.Q3C" />
    <trace from=".C8 > .pin1" to="net.Q3C" />
    <trace from=".C8 > .pin2" to="net.STACK" />

    {/* The tone: low-pass plus high-pass into SCOOP, the same halved into FLAT. */}
    <trace from=".R12 > .pin1" to="net.STACK" />
    <trace from=".R12 > .pin2" to="net.LO" />
    <trace from=".C9 > .pin1" to="net.LO" />
    <trace from=".C9 > .pin2" to="net.GND" />
    <trace from=".C10 > .pin1" to="net.STACK" />
    <trace from=".C10 > .pin2" to="net.HI" />
    <trace from=".R13 > .pin1" to="net.HI" />
    <trace from=".R13 > .pin2" to="net.GND" />
    <trace from=".R14 > .pin1" to="net.LO" />
    <trace from=".R14 > .pin2" to="net.SCOOP" />
    <trace from=".R15 > .pin1" to="net.HI" />
    <trace from=".R15 > .pin2" to="net.SCOOP" />
    <trace from=".R16 > .pin1" to="net.STACK" />
    <trace from=".R16 > .pin2" to="net.FLAT" />
    <trace from=".R17 > .pin1" to="net.FLAT" />
    <trace from=".R17 > .pin2" to="net.GND" />
    <trace from=".RV2 > .pin1" to="net.SCOOP" />
    <trace from=".RV2 > .pin3" to="net.FLAT" />
    <trace from=".RV2 > .pin2" to=".C11 > .pin1" />
    <trace from=".C11 > .pin2" to="net.Q4B" />

    {/* Q4, the recovery, handed to the box's Level (the Volume). */}
    <trace from=".Q4 > .base" to="net.Q4B" />
    <trace from=".Q4 > .collector" to="net.Q4C" />
    <trace from=".Q4 > .emitter" to=".R20 > .pin1" />
    <trace from=".R20 > .pin2" to="net.GND" />
    <trace from=".R18 > .pin1" to="net.Q4C" />
    <trace from=".R18 > .pin2" to="net.Q4B" />
    <trace from=".R19 > .pin1" to="net.V9" />
    <trace from=".R19 > .pin2" to="net.Q4C" />
    <trace from=".C12 > .pin1" to="net.Q4C" />
    <trace from=".C12 > .pin2" to="net.TONE" />
    <trace from=".R25 > .pin1" to="net.TONE" />
    <trace from=".R25 > .pin2" to="net.GND" />
  </>,
});
