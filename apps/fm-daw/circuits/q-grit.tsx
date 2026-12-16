// Q Grit as a real 9 V pedal board: the LM386 overdrive (grit.tsx) inside the box every Q
// pedal shares (q-box.tsx), with three knobs: Gain, Tone and Level.
//
// What the sim hears: C1, R1, the LM386 U1, RV1, C2, C5, C3, R3, R4, C4 and the Tone pot RV2,
// by the same names. RV1 is a 10k reverse-audio pot as a rheostat in series with C2 across
// the chip's gain pins (1 and 8), so the knob runs from about x23 to x200 with the steps of
// gain even, as the sim's taper does. The sim's RO1/RO2 (its output brought down to about a
// volt) is the box's Level, RV3, here. The chip sits in a socket and runs straight off the
// 9 V rail (pin 6), with its own 100 nF and 100 µF beside it (C6, C7): an LM386 at x200 rings
// without them. Its inputs ride at ground, as on the datasheet, so it needs no bias.
//
// No op-amp, so the box powers none.
import { AXIAL, ELECTROLYTIC, FILM, qBox } from "./q-box.tsx";

const LM386 = { pin1: "GAIN1", pin2: "INN", pin3: "INP", pin4: "GND", pin5: "OUT", pin6: "VS", pin7: "BYPASS", pin8: "GAIN8" } as const;

export default qBox({
  drive: { ohms: "10k", part: "Alpha 16mm 10k C" },
  mid: { ohms: "100k", part: "Alpha 16mm 100k B" },
  opamps: [],
  parts: <>
    <capacitor name="C1" capacitance="100nF" footprint={FILM} />
    <resistor name="R1" resistance="1M" footprint={AXIAL} />
    <chip name="U1" manufacturerPartNumber="LM386N-1" footprint="dip8" pinLabels={LM386} />
    <capacitor name="C2" capacitance="10uF" polarized footprint={ELECTROLYTIC} />
    <capacitor name="C5" capacitance="10uF" polarized footprint={ELECTROLYTIC} />
    <capacitor name="C3" capacitance="10uF" polarized footprint={ELECTROLYTIC} />
    <resistor name="R3" resistance="10k" footprint={AXIAL} />
    <resistor name="R4" resistance="10k" footprint={AXIAL} />
    <capacitor name="C4" capacitance="22nF" footprint={FILM} />
    <capacitor name="C6" capacitance="100nF" footprint={FILM} />
    <capacitor name="C7" capacitance="100uF" polarized footprint={ELECTROLYTIC} />
  </>,
  traces: <>
    <trace from=".C1 > .pin1" to="net.IN" />
    <trace from=".C1 > .pin2" to=".U1 > .INP" />
    <trace from=".R1 > .pin1" to=".U1 > .INP" />
    <trace from=".R1 > .pin2" to="net.GND" />
    <trace from=".U1 > .INN" to="net.GND" />
    <trace from=".U1 > .GND" to="net.GND" />
    <trace from=".U1 > .VS" to="net.V9" />
    <trace from=".C6 > .pin1" to="net.V9" />
    <trace from=".C6 > .pin2" to="net.GND" />
    <trace from=".C7 > .pin1" to="net.V9" />
    <trace from=".C7 > .pin2" to="net.GND" />
    <trace from=".C5 > .pin1" to=".U1 > .BYPASS" />
    <trace from=".C5 > .pin2" to="net.GND" />
    {/* Gain: RV1 (a rheostat, less of it as the knob goes up) and C2 across pins 1 and 8. */}
    <trace from=".U1 > .GAIN1" to=".RV1 > .pin3" />
    <trace from=".RV1 > .pin2" to=".C2 > .pin1" />
    <trace from=".C2 > .pin2" to=".U1 > .GAIN8" />
    <trace from=".U1 > .OUT" to=".C3 > .pin1" />
    <trace from=".C3 > .pin2" to="net.GRIT" />
    <trace from=".R3 > .pin1" to="net.GRIT" />
    <trace from=".R3 > .pin2" to="net.GND" />
    {/* Tone: the dark side on RV2's pin 1, the open side on pin 3, the wiper to the box's Level. */}
    <trace from=".R4 > .pin1" to="net.GRIT" />
    <trace from=".R4 > .pin2" to="net.DARK" />
    <trace from=".C4 > .pin1" to="net.DARK" />
    <trace from=".C4 > .pin2" to="net.GND" />
    <trace from=".RV2 > .pin1" to="net.DARK" />
    <trace from=".RV2 > .pin3" to="net.GRIT" />
    <trace from=".RV2 > .pin2" to="net.TONE" />
  </>,
});
