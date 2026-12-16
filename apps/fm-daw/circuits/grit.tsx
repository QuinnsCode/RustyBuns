// Q Grit, a small power-amp chip as an overdrive: an LM386 on 9 V (V9), driven straight from
// the guitar. Its gain is 20 with pins 1 and 8 open and 200 with a cap across them: here C2
// in series with RV1, the Gain pot (a 10k rheostat), so the knob runs from about x23 (all of
// RV1 in) to x200 (none of it). The chip's output stage clips softly about a volt short of
// each rail, the rounded, raspy clip a little practice amp has. C3 takes its 4.5 V off, R3
// loads it, then a tone: R4/C4 a low-pass at about 720 Hz, and RV2, the Tone pot, from the
// low-passed side (0, dark) to the open one (10, bright). RO1/RO2 bring it down to about a
// volt, a hot pickup's level, so it goes in front of an amp. C5 is the BYPASS pin's cap.
export default () => (
  <board width="36mm" height="26mm">
    <capacitor name="C1" capacitance="100nF" footprint="0603" />
    <resistor name="R1" resistance="1M" footprint="0603" />
    <chip
      name="U1"
      manufacturerPartNumber="LM386N-1"
      footprint="soic8"
      pinLabels={{ pin1: "GAIN1", pin2: "IN-", pin3: "IN+", pin4: "GND", pin5: "OUT", pin6: "VS", pin7: "BYPASS", pin8: "GAIN8" }}
    />
    <potentiometer name="RV1" maxResistance="10k" pinVariant="three_pin" footprint="pinrow3" />
    <capacitor name="C2" capacitance="10uF" footprint="0805" />
    <capacitor name="C5" capacitance="10uF" footprint="0805" />
    <capacitor name="C3" capacitance="10uF" footprint="0805" />
    <resistor name="R3" resistance="10k" footprint="0603" />
    <resistor name="R4" resistance="10k" footprint="0603" />
    <capacitor name="C4" capacitance="22nF" footprint="0603" />
    <potentiometer name="RV2" maxResistance="100k" pinVariant="three_pin" footprint="pinrow3" />
    <resistor name="RO1" resistance="22k" footprint="0603" />
    <resistor name="RO2" resistance="10k" footprint="0603" />

    <trace from=".C1 > .pin1" to="net.IN" />
    <trace from=".C1 > .pin2" to=".U1 > .pin3" />
    <trace from=".R1 > .pin1" to=".U1 > .pin3" />
    <trace from=".R1 > .pin2" to="net.GND" />
    <trace from=".U1 > .pin2" to="net.GND" />
    <trace from=".U1 > .pin4" to="net.GND" />
    <trace from=".U1 > .pin6" to="net.V9" />
    <trace from=".C5 > .pin1" to=".U1 > .pin7" />
    <trace from=".C5 > .pin2" to="net.GND" />
    {/* Gain: RV1's far leg and wiper (less of it as the knob goes up) and C2 across pins 1 and 8. */}
    <trace from=".U1 > .pin1" to=".RV1 > .pin3" />
    <trace from=".RV1 > .pin2" to=".C2 > .pin1" />
    <trace from=".C2 > .pin2" to=".U1 > .pin8" />
    <trace from=".U1 > .pin5" to=".C3 > .pin1" />
    <trace from=".C3 > .pin2" to="net.GRIT" />
    <trace from=".R3 > .pin1" to="net.GRIT" />
    <trace from=".R3 > .pin2" to="net.GND" />
    {/* Tone: dark side on pin 1, open side on pin 3. */}
    <trace from=".R4 > .pin1" to="net.GRIT" />
    <trace from=".R4 > .pin2" to="net.DARK" />
    <trace from=".C4 > .pin1" to="net.DARK" />
    <trace from=".C4 > .pin2" to="net.GND" />
    <trace from=".RV2 > .pin1" to="net.DARK" />
    <trace from=".RV2 > .pin3" to="net.GRIT" />
    <trace from=".RV2 > .pin2" to=".RO1 > .pin1" />
    <trace from=".RO1 > .pin2" to="net.OUT" />
    <trace from=".RO2 > .pin1" to="net.OUT" />
    <trace from=".RO2 > .pin2" to="net.GND" />
  </board>
);
