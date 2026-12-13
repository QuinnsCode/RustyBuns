// Q Boost as a real 9 V pedal board: the clean op-amp boost and its tilt (boost.tsx)
// inside the box every Q pedal shares (q-box.tsx), with three knobs: Gain, Tilt and Level.
//
// What the sim hears: C1, R1, U1, RV1 (the sim board's Gain resistor, 10k to 190k), C3,
// R2, C2, R3, C4, C5, R4, R5, R6 and the Tilt pot RV2. Here the Gain resistor is R7
// (10k) plus a 250k audio-taper pot as a rheostat, so the board goes from x2 to about x27
// where the sim stops at x20: the top of the knob is a little hotter. On 9 V the op-amp's
// input sits at the 4.5 V bias (R1 to VREF), and the tilt's high-pass R4 goes to the
// bias too, so both ends of the Tilt pot sit at the same DC and it turns without a
// crackle; to the signal VREF and ground are the same node. The 500k Level loads the
// tilt's 22k legs less than a 100k would.
//
// Sockets: the op-amp U1.
import { AXIAL, ELECTROLYTIC, FILM, SINGLE, amp, qBox } from "./q-box.tsx";

const U1 = amp("U1");

export default qBox({
  drive: { ohms: "250k", part: "Alpha 16mm 250k A" },
  mid: { ohms: "100k", part: "Alpha 16mm 100k B" },
  gap: 1,
  level: { ohms: "500k", part: "Alpha 16mm 500k A" },
  parts: <>
    <capacitor name="C1" capacitance="100nF" footprint={FILM} />
    <resistor name="R1" resistance="1M" footprint={AXIAL} />
    <chip name="U1" manufacturerPartNumber="TL071" footprint="dip8" pinLabels={SINGLE} />
    <resistor name="R7" resistance="10k" footprint={AXIAL} />
    <capacitor name="C3" capacitance="47pF" footprint={FILM} />
    <resistor name="R2" resistance="10k" footprint={AXIAL} />
    <capacitor name="C2" capacitance="10uF" polarized footprint={ELECTROLYTIC} />
    <resistor name="R3" resistance="10k" footprint={AXIAL} />
    <capacitor name="C4" capacitance="22nF" footprint={FILM} />
    <capacitor name="C5" capacitance="22nF" footprint={FILM} />
    <resistor name="R4" resistance="10k" footprint={AXIAL} />
    <resistor name="R5" resistance="22k" footprint={AXIAL} />
    <resistor name="R6" resistance="22k" footprint={AXIAL} />
  </>,
  traces: <>
    <trace from=".C1 > .pin1" to="net.IN" />
    <trace from=".C1 > .pin2" to={U1.INP} />
    <trace from=".R1 > .pin1" to={U1.INP} />
    <trace from=".R1 > .pin2" to="net.VREF" />
    <trace from={U1.OUT} to="net.BOOST" />
    {/* Gain: R7 and the pot (a rheostat, wiper tied to pin 3) from the output to INN. */}
    <trace from=".R7 > .pin1" to="net.BOOST" />
    <trace from=".R7 > .pin2" to=".RV1 > .pin1" />
    <trace from=".RV1 > .pin2" to={U1.INN} />
    <trace from=".RV1 > .pin3" to={U1.INN} />
    <trace from=".C3 > .pin1" to="net.BOOST" />
    <trace from=".C3 > .pin2" to={U1.INN} />
    <trace from=".R2 > .pin1" to={U1.INN} />
    <trace from=".R2 > .pin2" to=".C2 > .pin1" />
    <trace from=".C2 > .pin2" to="net.GND" />

    {/* Tilt: a low-pass and a high-pass, the pot between them. */}
    <trace from=".R3 > .pin1" to="net.BOOST" />
    <trace from=".R3 > .pin2" to="net.LO" />
    <trace from=".C4 > .pin1" to="net.LO" />
    <trace from=".C4 > .pin2" to="net.GND" />
    <trace from=".C5 > .pin1" to="net.BOOST" />
    <trace from=".C5 > .pin2" to="net.HI" />
    <trace from=".R4 > .pin1" to="net.HI" />
    <trace from=".R4 > .pin2" to="net.VREF" />
    <trace from=".R5 > .pin1" to="net.LO" />
    <trace from=".R5 > .pin2" to=".RV2 > .pin1" />
    <trace from=".R6 > .pin1" to="net.HI" />
    <trace from=".R6 > .pin2" to=".RV2 > .pin3" />
    <trace from=".RV2 > .pin2" to="net.TONE" />
  </>,
});
