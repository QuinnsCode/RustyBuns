// Q Ring, a diode-ring modulator: the guitar times a sine carrier. U1 buffers the
// guitar (S_P) and U2 turns it upside down (S_N). The carrier comes in on CAR from an
// oscillator off this board, the way Q Trem's LFO is: in the sim, Q1 is a JFET whose
// channel, swept by the rig's sine on its gate (control "carrier"), is the bottom of a
// divider across the rails, so CAR swings a near-sine of about ±2.5 V; U3 buffers it.
// R3/R5 and R4/R6 add the carrier to each side of the guitar (RA = carrier + guitar,
// RB = carrier - guitar), and the four diodes D1 to D4 make the ring between those two
// and RC, RD (R7 and R8 to ground: the two halves of the output transformer in the
// classic circuit). When the carrier is up, D1 and D3 conduct and RC - RD is the guitar;
// when it is down, D2 and D4 do and it is the guitar inverted; near zero, nothing. U4
// takes the difference, where the carrier cancels: what is left is the sum and
// difference tones, metallic and bell-like. RV2, the Mix pot, sets dry (S_P) to wet (WET).
// Read with `moved` (Q1 on control "carrier", 45k to 2.2k) and the rails as supplies.
const OPAMP = { pin1: "OUT", pin2: "VNEG", pin3: "INP", pin4: "INN", pin5: "VPOS" } as const;

export default () => (
  <board width="40mm" height="32mm">
    <capacitor name="C1" capacitance="1uF" footprint="0805" />
    <resistor name="R1" resistance="1M" footprint="0603" />
    <chip name="U1" footprint="sot23_5" pinLabels={OPAMP} />
    <chip name="U2" footprint="sot23_5" pinLabels={OPAMP} />
    <resistor name="R2" resistance="10k" footprint="0603" />
    <resistor name="R9" resistance="10k" footprint="0603" />
    <resistor name="R10" resistance="10k" footprint="0603" />
    <chip name="Q1" footprint="sot23" pinLabels={{ pin1: "DRAIN", pin2: "GATE", pin3: "SOURCE" }} />
    <chip name="U3" footprint="sot23_5" pinLabels={OPAMP} />
    <resistor name="R3" resistance="4.7k" footprint="0603" />
    <resistor name="R4" resistance="4.7k" footprint="0603" />
    <resistor name="R5" resistance="2.2k" footprint="0603" />
    <resistor name="R6" resistance="2.2k" footprint="0603" />
    <diode name="D1" footprint="sod123" />
    <diode name="D2" footprint="sod123" />
    <diode name="D3" footprint="sod123" />
    <diode name="D4" footprint="sod123" />
    <resistor name="R7" resistance="10k" footprint="0603" />
    <resistor name="R8" resistance="10k" footprint="0603" />
    <chip name="U4" footprint="sot23_5" pinLabels={OPAMP} />
    <resistor name="R11" resistance="47k" footprint="0603" />
    <resistor name="R12" resistance="100k" footprint="0603" />
    <resistor name="R13" resistance="47k" footprint="0603" />
    <resistor name="R14" resistance="100k" footprint="0603" />
    <potentiometer name="RV2" maxResistance="100k" pinVariant="three_pin" footprint="pinrow3" />

    {/* The guitar, buffered and inverted. */}
    <trace from=".C1 > .pin1" to="net.IN" />
    <trace from=".C1 > .pin2" to=".U1 > .INP" />
    <trace from=".R1 > .pin1" to=".U1 > .INP" />
    <trace from=".R1 > .pin2" to="net.GND" />
    <trace from=".U1 > .OUT" to="net.S_P" />
    <trace from=".U1 > .INN" to="net.S_P" />
    <trace from=".R2 > .pin1" to="net.S_P" />
    <trace from=".R2 > .pin2" to=".U2 > .INN" />
    <trace from=".R9 > .pin1" to=".U2 > .INN" />
    <trace from=".R9 > .pin2" to="net.S_N" />
    <trace from=".U2 > .OUT" to="net.S_N" />
    <trace from=".U2 > .INP" to="net.GND" />

    {/* The carrier: a divider across the rails, buffered. */}
    <trace from=".R10 > .pin1" to="net.V_POS" />
    <trace from=".R10 > .pin2" to="net.CAR" />
    <trace from=".Q1 > .DRAIN" to="net.CAR" />
    <trace from=".Q1 > .SOURCE" to="net.V_NEG" />
    <trace from=".Q1 > .GATE" to="net.CARRIER" />
    <trace from=".U3 > .INP" to="net.CAR" />
    <trace from=".U3 > .INN" to="net.CARB" />
    <trace from=".U3 > .OUT" to="net.CARB" />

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
    <trace from=".R7 > .pin2" to="net.GND" />
    <trace from=".R8 > .pin1" to="net.RD" />
    <trace from=".R8 > .pin2" to="net.GND" />

    {/* RC - RD, the carrier cancelled, times 2.1. */}
    <trace from=".R11 > .pin1" to="net.RD" />
    <trace from=".R11 > .pin2" to=".U4 > .INN" />
    <trace from=".R12 > .pin1" to=".U4 > .INN" />
    <trace from=".R12 > .pin2" to="net.WET" />
    <trace from=".R13 > .pin1" to="net.RC" />
    <trace from=".R13 > .pin2" to=".U4 > .INP" />
    <trace from=".R14 > .pin1" to=".U4 > .INP" />
    <trace from=".R14 > .pin2" to="net.GND" />
    <trace from=".U4 > .OUT" to="net.WET" />

    {/* Mix: dry at one end, wet at the other. */}
    <trace from=".RV2 > .pin1" to="net.S_P" />
    <trace from=".RV2 > .pin3" to="net.WET" />
    <trace from=".RV2 > .pin2" to="net.OUT" />
    <trace from=".U1 > .VPOS" to="net.V_POS" />
    <trace from=".U1 > .VNEG" to="net.V_NEG" />
    <trace from=".U2 > .VPOS" to="net.V_POS" />
    <trace from=".U2 > .VNEG" to="net.V_NEG" />
    <trace from=".U3 > .VPOS" to="net.V_POS" />
    <trace from=".U3 > .VNEG" to="net.V_NEG" />
    <trace from=".U4 > .VPOS" to="net.V_POS" />
    <trace from=".U4 > .VNEG" to="net.V_NEG" />
  </board>
);
