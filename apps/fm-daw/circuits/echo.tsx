// Q Echo, a one-chip digital echo: a PT2399 between two halves of a TL072. U1A buffers the
// guitar. Through R2 it goes into the PT2399's first low-pass (LPF1-IN, pin 16), with what
// comes back out of the chip's second one (LPF2-OUT, pin 14) fed in again through R5 and RV2,
// the Repeats pot. The chip's delay is set by the resistance from its VCO pin (6) to ground:
// R7 and RV1, the Time pot, 1.5k to 51.5k, about 40 ms to 0.6 s on the datasheet's curve,
// and the longer it is the slower the chip's converter runs, so the long echoes come back
// grittier. U1B sums the dry signal (R4) and the echo (R3 and RV3, the Mix pot) against R6.
//
// What the simulator hears: U1A and U1B and the resistors as a circuit, the dry path; the
// PT2399 is gear's `Pt2399` block (packages/gear machines.ts) run on that circuit's swing, its
// delay from R7 + RV1 (`echoOhms`), Repeats and Mix from their knobs (circuits.ts `echoChip`).
export default () => (
  <board width="40mm" height="28mm">
    <capacitor name="C1" capacitance="100nF" footprint="0603" />
    <resistor name="R1" resistance="1M" footprint="0603" />
    <chip
      name="U1"
      footprint="soic8"
      pinLabels={{ pin1: "OUTA", pin2: "INNA", pin3: "INPA", pin4: "VNEG", pin5: "INPB", pin6: "INNB", pin7: "OUTB", pin8: "VPOS" }}
    />
    <chip
      name="U2"
      manufacturerPartNumber="PT2399"
      footprint="soic16"
      pinLabels={{
        pin1: "VCC", pin2: "VREF", pin3: "AGND", pin4: "DGND", pin5: "CLKO", pin6: "VCO", pin7: "CC1", pin8: "CC0",
        pin9: "OP1OUT", pin10: "OP1IN", pin11: "OP2IN", pin12: "OP2OUT", pin13: "LPF2IN", pin14: "LPF2OUT", pin15: "LPF1OUT", pin16: "LPF1IN",
      }}
    />
    <resistor name="R2" resistance="10k" footprint="0603" />
    <resistor name="R5" resistance="15k" footprint="0603" />
    <potentiometer name="RV2" maxResistance="50k" pinVariant="three_pin" footprint="pinrow3" />
    <resistor name="R7" resistance="1.5k" footprint="0603" />
    <potentiometer name="RV1" maxResistance="50k" pinVariant="three_pin" footprint="pinrow3" />
    <resistor name="R4" resistance="10k" footprint="0603" />
    <resistor name="R3" resistance="4.7k" footprint="0603" />
    <potentiometer name="RV3" maxResistance="50k" pinVariant="three_pin" footprint="pinrow3" />
    <resistor name="R6" resistance="10k" footprint="0603" />

    <trace from=".C1 > .pin1" to="net.IN" />
    <trace from=".C1 > .pin2" to=".U1 > .INPA" />
    <trace from=".R1 > .pin1" to=".U1 > .INPA" />
    <trace from=".R1 > .pin2" to="net.GND" />
    <trace from=".U1 > .INNA" to="net.BUF" />
    <trace from=".U1 > .OUTA" to="net.BUF" />

    {/* Into the chip, and its repeats back in. */}
    <trace from=".R2 > .pin1" to="net.BUF" />
    <trace from=".R2 > .pin2" to=".U2 > .LPF1IN" />
    <trace from=".U2 > .LPF2OUT" to="net.ECHO" />
    <trace from=".RV2 > .pin1" to="net.ECHO" />
    <trace from=".RV2 > .pin2" to=".R5 > .pin1" />
    <trace from=".R5 > .pin2" to=".U2 > .LPF1IN" />
    {/* The delay: R7 and the Time pot (a rheostat) from VCO to ground. */}
    <trace from=".U2 > .VCO" to=".R7 > .pin1" />
    <trace from=".R7 > .pin2" to=".RV1 > .pin1" />
    <trace from=".RV1 > .pin2" to="net.GND" />

    {/* The mixer: dry and echo into U1B. */}
    <trace from=".R4 > .pin1" to="net.BUF" />
    <trace from=".R4 > .pin2" to=".U1 > .INNB" />
    <trace from=".RV3 > .pin1" to="net.ECHO" />
    <trace from=".RV3 > .pin2" to=".R3 > .pin1" />
    <trace from=".R3 > .pin2" to=".U1 > .INNB" />
    <trace from=".R6 > .pin1" to=".U1 > .INNB" />
    <trace from=".R6 > .pin2" to="net.OUT" />
    <trace from=".U1 > .OUTB" to="net.OUT" />
    <trace from=".U1 > .INPB" to="net.GND" />
    <trace from=".U1 > .VPOS" to="net.V_POS" />
    <trace from=".U1 > .VNEG" to="net.V_NEG" />
  </board>
);
