// Q Boost, a clean op-amp boost: a non-inverting stage (U1) whose gain is 1 + RV1/R2,
// RV1 the Gain resistor (10k to 190k: x2 to x20), C2 keeping its DC gain at one and C3
// taming the fizz above the guitar. Then a tilt: R3/C4 a low-pass and C5/R4 a high-pass,
// both turning over near 720 Hz, and the Tilt pot RV2 between them (through R5 and R6,
// which keep a little of the other side at each end). Centred, the two halves add back
// to the flat signal at half its level, so the boost reads 0 to +20 dB; turned to LO the
// lows come up and the highs go down, to HI the other way.
export default () => (
  <board width="30mm" height="24mm">
    <capacitor name="C1" capacitance="100nF" footprint="0603" />
    <resistor name="R1" resistance="1M" footprint="0603" />
    <chip name="U1" footprint="sot23_5" pinLabels={{ pin1: "OUT", pin2: "VNEG", pin3: "INP", pin4: "INN", pin5: "VPOS" }} />
    <resistor name="RV1" resistance="190k" footprint="0603" />
    <capacitor name="C3" capacitance="47pF" footprint="0603" />
    <resistor name="R2" resistance="10k" footprint="0603" />
    <capacitor name="C2" capacitance="10uF" footprint="0805" />
    <resistor name="R3" resistance="10k" footprint="0603" />
    <capacitor name="C4" capacitance="22nF" footprint="0603" />
    <capacitor name="C5" capacitance="22nF" footprint="0603" />
    <resistor name="R4" resistance="10k" footprint="0603" />
    <resistor name="R5" resistance="22k" footprint="0603" />
    <resistor name="R6" resistance="22k" footprint="0603" />
    <potentiometer name="RV2" maxResistance="100k" pinVariant="three_pin" footprint="pinrow3" />

    <trace from=".C1 > .pin1" to="net.IN" />
    <trace from=".C1 > .pin2" to=".U1 > .INP" />
    <trace from=".R1 > .pin1" to=".U1 > .INP" />
    <trace from=".R1 > .pin2" to="net.GND" />
    <trace from=".RV1 > .pin1" to="net.BOOST" />
    <trace from=".RV1 > .pin2" to=".U1 > .INN" />
    <trace from=".C3 > .pin1" to="net.BOOST" />
    <trace from=".C3 > .pin2" to=".U1 > .INN" />
    <trace from=".R2 > .pin1" to=".U1 > .INN" />
    <trace from=".R2 > .pin2" to=".C2 > .pin1" />
    <trace from=".C2 > .pin2" to="net.GND" />
    <trace from=".U1 > .OUT" to="net.BOOST" />
    <trace from=".R3 > .pin1" to="net.BOOST" />
    <trace from=".R3 > .pin2" to="net.LO" />
    <trace from=".C4 > .pin1" to="net.LO" />
    <trace from=".C4 > .pin2" to="net.GND" />
    <trace from=".C5 > .pin1" to="net.BOOST" />
    <trace from=".C5 > .pin2" to="net.HI" />
    <trace from=".R4 > .pin1" to="net.HI" />
    <trace from=".R4 > .pin2" to="net.GND" />
    <trace from=".R5 > .pin1" to="net.LO" />
    <trace from=".R5 > .pin2" to=".RV2 > .pin1" />
    <trace from=".R6 > .pin1" to="net.HI" />
    <trace from=".R6 > .pin2" to=".RV2 > .pin3" />
    <trace from=".RV2 > .pin2" to="net.OUT" />
    <trace from=".U1 > .VPOS" to="net.V_POS" />
    <trace from=".U1 > .VNEG" to="net.V_NEG" />
  </board>
);
