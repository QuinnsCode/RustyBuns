// Q Sustain, a four-transistor sustainer fuzz on 9 V (V9). Every stage is a common-emitter
// NPN biased by a 470k from its collector to its base and a 100k from its base to ground
// (R21 to R24), which sit its collector near half the supply; the 470k also sets its gain.
// Q1 lifts the guitar; RV1, the Sustain pot, sets how much of it reaches the two clipping
// stages, Q2 and Q3, each with a pair of diodes from collector to base (D1/D2, D3/D4, two
// clipper sockets, through C13 and C14 so the bias doesn't light them) that round off what
// the transistor would square, and a small cap (C5, C7) that rolls off the fizz. Then a
// passive tone: R12/C9 a low-pass, C10/R13 a
// high-pass, summed through R14/R15 into SCOOP, where the mids drop out between the two;
// R16/R17 halve the same signal flat into FLAT. RV2, the Tone pot, goes from SCOOP to
// FLAT. Q4 wins back what the tone took, and RV3 is the Volume.
export default () => (
  <board width="44mm" height="32mm">
    <capacitor name="C1" capacitance="100nF" footprint="0603" />
    <transistor name="Q1" type="npn" footprint="sot23" />
    <resistor name="R1" resistance="470k" footprint="0603" />
    <capacitor name="C2" capacitance="100pF" footprint="0603" />
    <resistor name="R2" resistance="15k" footprint="0603" />
    <resistor name="R3" resistance="390" footprint="0603" />
    <capacitor name="C3" capacitance="1uF" footprint="0805" />
    <potentiometer name="RV1" maxResistance="100k" pinVariant="three_pin" footprint="pinrow3" />
    <resistor name="R4" resistance="10k" footprint="0603" />
    <capacitor name="C4" capacitance="1uF" footprint="0805" />

    <transistor name="Q2" type="npn" footprint="sot23" />
    <resistor name="R5" resistance="470k" footprint="0603" />
    <capacitor name="C5" capacitance="100pF" footprint="0603" />
    <diode name="D1" footprint="sod123" />
    <diode name="D2" footprint="sod123" />
    <resistor name="R6" resistance="12k" footprint="0603" />
    <resistor name="R7" resistance="100" footprint="0603" />
    <capacitor name="C6" capacitance="1uF" footprint="0805" />
    <resistor name="R8" resistance="10k" footprint="0603" />

    <transistor name="Q3" type="npn" footprint="sot23" />
    <resistor name="R9" resistance="470k" footprint="0603" />
    <capacitor name="C7" capacitance="100pF" footprint="0603" />
    <diode name="D3" footprint="sod123" />
    <diode name="D4" footprint="sod123" />
    <resistor name="R10" resistance="12k" footprint="0603" />
    <resistor name="R11" resistance="100" footprint="0603" />
    <capacitor name="C8" capacitance="1uF" footprint="0805" />

    <resistor name="R12" resistance="22k" footprint="0603" />
    <capacitor name="C9" capacitance="15nF" footprint="0603" />
    <capacitor name="C10" capacitance="3.3nF" footprint="0603" />
    <resistor name="R13" resistance="22k" footprint="0603" />
    <resistor name="R14" resistance="22k" footprint="0603" />
    <resistor name="R15" resistance="22k" footprint="0603" />
    <resistor name="R16" resistance="22k" footprint="0603" />
    <resistor name="R17" resistance="22k" footprint="0603" />
    <potentiometer name="RV2" maxResistance="100k" pinVariant="three_pin" footprint="pinrow3" />
    <capacitor name="C11" capacitance="100nF" footprint="0603" />

    <transistor name="Q4" type="npn" footprint="sot23" />
    <resistor name="R18" resistance="470k" footprint="0603" />
    <resistor name="R19" resistance="15k" footprint="0603" />
    <resistor name="R20" resistance="390" footprint="0603" />
    <capacitor name="C12" capacitance="1uF" footprint="0805" />
    <potentiometer name="RV3" maxResistance="100k" pinVariant="three_pin" footprint="pinrow3" />
    <resistor name="R21" resistance="100k" footprint="0603" />
    <resistor name="R22" resistance="100k" footprint="0603" />
    <resistor name="R23" resistance="100k" footprint="0603" />
    <resistor name="R24" resistance="100k" footprint="0603" />
    <capacitor name="C13" capacitance="1uF" footprint="0805" />
    <capacitor name="C14" capacitance="1uF" footprint="0805" />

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
    <trace from=".C8 > .pin2" to="net.TONE" />

    {/* The tone: low-pass plus high-pass into SCOOP, the same halved into FLAT. */}
    <trace from=".R12 > .pin1" to="net.TONE" />
    <trace from=".R12 > .pin2" to="net.LO" />
    <trace from=".C9 > .pin1" to="net.LO" />
    <trace from=".C9 > .pin2" to="net.GND" />
    <trace from=".C10 > .pin1" to="net.TONE" />
    <trace from=".C10 > .pin2" to="net.HI" />
    <trace from=".R13 > .pin1" to="net.HI" />
    <trace from=".R13 > .pin2" to="net.GND" />
    <trace from=".R14 > .pin1" to="net.LO" />
    <trace from=".R14 > .pin2" to="net.SCOOP" />
    <trace from=".R15 > .pin1" to="net.HI" />
    <trace from=".R15 > .pin2" to="net.SCOOP" />
    <trace from=".R16 > .pin1" to="net.TONE" />
    <trace from=".R16 > .pin2" to="net.FLAT" />
    <trace from=".R17 > .pin1" to="net.FLAT" />
    <trace from=".R17 > .pin2" to="net.GND" />
    <trace from=".RV2 > .pin1" to="net.SCOOP" />
    <trace from=".RV2 > .pin3" to="net.FLAT" />
    <trace from=".RV2 > .pin2" to=".C11 > .pin1" />
    <trace from=".C11 > .pin2" to="net.Q4B" />

    {/* Q4, the recovery, and the Volume. */}
    <trace from=".Q4 > .base" to="net.Q4B" />
    <trace from=".Q4 > .collector" to="net.Q4C" />
    <trace from=".Q4 > .emitter" to=".R20 > .pin1" />
    <trace from=".R20 > .pin2" to="net.GND" />
    <trace from=".R18 > .pin1" to="net.Q4C" />
    <trace from=".R18 > .pin2" to="net.Q4B" />
    <trace from=".R19 > .pin1" to="net.V9" />
    <trace from=".R19 > .pin2" to="net.Q4C" />
    <trace from=".C12 > .pin1" to="net.Q4C" />
    <trace from=".C12 > .pin2" to="net.VOLUME" />
    <trace from=".RV3 > .pin1" to="net.VOLUME" />
    <trace from=".RV3 > .pin3" to="net.GND" />
    <trace from=".RV3 > .pin2" to="net.OUT" />
  </board>
);
