// Q Echo as a real 9 V pedal board: the PT2399 echo (echo.tsx) inside the box every Q pedal
// shares (q-box.tsx), with three knobs: Time, Repeats and Level, and the Mix on a trimmer.
//
// Around the chip it is the datasheet's echo application circuit (PT2399 V1.6, page 2): its
// own 5 V from a 78L05 (U3) with 100 nF and 100 µF on pin 1, 47 µF on REF (pin 2), 100 nF on
// CC1 and CC0 (pins 7, 8), 82 nF across each converter op-amp (pins 9-10, and 11 through 10k
// into LPF2), LPF2 as the sheet draws it (10k, 10k, 15k, 3.3 nF, 560 pF), and LPF1 as a
// multiple-feedback low-pass on pins 15-16 (15k in, 3.9 nF, 10k, 10k and 560 pF). The echo
// leaves pin 14 through 5.6k and 10 nF and a 10 µF cap. Pin 6 to ground is R7 (1.5k) and RV1,
// a 50k Time pot as a rheostat: 37 ms to about 0.6 s.
//
// What the sim hears, by the same names: C1 and R1 into U1A (a TL072 half as the input
// buffer, biased at the box's 4.5 V), R2 (BUF's 10k into LPF1's input node, through C8, its
// DC kept off the chip's 2.5 V), R5 and RV2, the Repeats pot (the echo back into the same
// node, through C9), R7 and RV1 on pin 6, and U1B summing the dry (R4) and the echo (R3 and the
// Mix trimmer RT1, the sim's RV3) against R6 into the box's Level. The rest is the chip's own
// circuit, which the sim plays as gear's `Pt2399` block.
//
// Sockets: the op-amp U1 and the PT2399 (DIP-16).
import { AXIAL_SHORT, ELECTROLYTIC, FILM_SHORT, DUAL, amp, qBox } from "./q-box.tsx";

const BUFFER = amp("U1", "A"), MIXER = amp("U1", "B");
const PT2399 = {
  pin1: "VCC", pin2: "REF", pin3: "AGND", pin4: "DGND", pin5: "CLKO", pin6: "VCO", pin7: "CC1", pin8: "CC0",
  pin9: "OP1OUT", pin10: "OP1IN", pin11: "OP2IN", pin12: "OP2OUT", pin13: "LPF2IN", pin14: "LPF2OUT", pin15: "LPF1OUT", pin16: "LPF1IN",
} as const;
const R = (name: string, ohms: string) => <resistor name={name} resistance={ohms} footprint={AXIAL_SHORT} />;
const C = (name: string, farads: string) => <capacitor name={name} capacitance={farads} footprint={FILM_SHORT} />;
const E = (name: string, farads: string) => <capacitor name={name} capacitance={farads} polarized footprint={ELECTROLYTIC} />;
const pin = (label: string) => `.U2 > .${label}`;

export default qBox({
  drive: { ohms: "50k", part: "Alpha 16mm 50k B" },
  mid: { ohms: "50k", part: "Alpha 16mm 50k B" },
  film: FILM_SHORT,
  gap: 0.3,
  parts: <>
    {C("C1", "100nF")}
    {R("R1", "1M")}
    <chip name="U1" manufacturerPartNumber="TL072" footprint="dip8" pcbX={15} pcbY={2} pinLabels={DUAL} />
    <chip name="U2" manufacturerPartNumber="PT2399" footprint="dip16" pcbX={-4} pcbY={2} pinLabels={PT2399} />
    <chip name="U3" manufacturerPartNumber="LM78L05" footprint="to92" pcbX={-20} pcbY={14} pinLabels={{ pin1: "OUT", pin2: "GND", pin3: "IN" }} />
    {R("R2", "10k")}
    {R("R5", "15k")}
    {R("R7", "1.5k")}
    {R("R4", "10k")}
    {R("R3", "4.7k")}
    <potentiometer name="RT1" maxResistance="50k" pinVariant="three_pin" manufacturerPartNumber="3362P 50k trimmer" footprint="pinrow3_p2.54mm" />
    {R("R6", "10k")}
    {E("C8", "4.7uF")}
    {E("C9", "4.7uF")}
    {/* The chip's own circuit, from the datasheet. */}
    {C("C10", "100nF")}
    {E("C11", "100uF")}
    {E("C12", "47uF")}
    {C("C13", "100nF")}
    {C("C14", "100nF")}
    {C("C15", "82nF")}
    {C("C16", "82nF")}
    {R("R8", "10k")}
    {R("R9", "10k")}
    {R("R10", "15k")}
    {C("C17", "3.3nF")}
    {C("C18", "560pF")}
    {R("R11", "15k")}
    {C("C19", "3.9nF")}
    {R("R12", "10k")}
    {C("C20", "560pF")}
    {R("R13", "5.6k")}
    {C("C21", "10nF")}
    {E("C22", "10uF")}
    {C("C23", "100nF")}
  </>,
  traces: <>
    {/* The input buffer, at the box's 4.5 V. */}
    <trace from=".C1 > .pin1" to="net.IN" />
    <trace from=".C1 > .pin2" to={BUFFER.INP} />
    <trace from=".R1 > .pin1" to={BUFFER.INP} />
    <trace from=".R1 > .pin2" to="net.VREF" />
    <trace from={BUFFER.INN} to="net.BUF" />
    <trace from={BUFFER.OUT} to="net.BUF" />

    {/* The chip's 5 V and its supply pins. */}
    <trace from=".U3 > .IN" to="net.V9" />
    <trace from=".U3 > .GND" to="net.GND" />
    <trace from=".U3 > .OUT" to="net.V5" />
    <trace from=".C23 > .pin1" to="net.V9" />
    <trace from=".C23 > .pin2" to="net.GND" />
    <trace from={pin("VCC")} to="net.V5" />
    <trace from=".C10 > .pin1" to="net.V5" />
    <trace from=".C10 > .pin2" to="net.GND" />
    <trace from=".C11 > .pin1" to="net.V5" />
    <trace from=".C11 > .pin2" to="net.GND" />
    <trace from={pin("REF")} to="net.REF" />
    <trace from=".C12 > .pin1" to="net.REF" />
    <trace from=".C12 > .pin2" to="net.GND" />
    <trace from={pin("AGND")} to="net.GND" />
    <trace from={pin("DGND")} to="net.GND" />
    <trace from={pin("CC1")} to=".C13 > .pin1" />
    <trace from=".C13 > .pin2" to="net.GND" />
    <trace from={pin("CC0")} to=".C14 > .pin1" />
    <trace from=".C14 > .pin2" to="net.GND" />
    {/* The delay: R7 and the Time pot (a rheostat) from VCO to ground. */}
    <trace from={pin("VCO")} to=".R7 > .pin1" />
    <trace from=".R7 > .pin2" to=".RV1 > .pin1" />
    <trace from=".RV1 > .pin2" to="net.GND" />
    <trace from=".RV1 > .pin3" to="net.GND" />

    {/* In: the dry and the repeats into LPF1's input node, a multiple-feedback low-pass on pins 15 and 16. */}
    <trace from=".R2 > .pin1" to="net.BUF" />
    <trace from=".R2 > .pin2" to=".C8 > .pin1" />
    <trace from=".C8 > .pin2" to="net.SUM" />
    <trace from=".R11 > .pin1" to="net.SUM" />
    <trace from=".R11 > .pin2" to="net.LPF1X" />
    <trace from=".C19 > .pin1" to="net.LPF1X" />
    <trace from=".C19 > .pin2" to="net.GND" />
    <trace from=".R12 > .pin1" to="net.LPF1X" />
    <trace from=".R12 > .pin2" to={pin("LPF1IN")} />
    <trace from=".C20 > .pin1" to={pin("LPF1IN")} />
    <trace from=".C20 > .pin2" to={pin("LPF1OUT")} />
    <trace from=".R9 > .pin1" to={pin("LPF1OUT")} />
    <trace from=".R9 > .pin2" to="net.LPF1X" />
    {/* The converter's two integrators, and LPF2. */}
    <trace from=".C15 > .pin1" to={pin("OP1IN")} />
    <trace from=".C15 > .pin2" to={pin("OP1OUT")} />
    <trace from=".C16 > .pin1" to={pin("OP2IN")} />
    <trace from=".C16 > .pin2" to=".R8 > .pin1" />
    <trace from=".R8 > .pin2" to="net.LPF2X" />
    <trace from={pin("OP2OUT")} to=".R10 > .pin1" />
    <trace from=".R10 > .pin2" to="net.LPF2X" />
    <trace from=".C17 > .pin1" to="net.LPF2X" />
    <trace from=".C17 > .pin2" to="net.GND" />
    <trace from={pin("LPF2IN")} to="net.LPF2X" />
    <trace from=".C18 > .pin1" to={pin("LPF2IN")} />
    <trace from=".C18 > .pin2" to="net.GND" />
    {/* Out: pin 14 through 5.6k and 10 nF, then 10 µF onto the echo net, at the box's 4.5 V through the mixer. */}
    <trace from={pin("LPF2OUT")} to=".R13 > .pin1" />
    <trace from=".R13 > .pin2" to=".C21 > .pin1" />
    <trace from=".C21 > .pin2" to="net.GND" />
    <trace from=".R13 > .pin2" to=".C22 > .pin1" />
    <trace from=".C22 > .pin2" to="net.ECHO" />
    {/* Repeats: the echo, through RV2 (to the 4.5 V at its far end) and R5, back into the input node. */}
    <trace from=".RV2 > .pin1" to="net.ECHO" />
    <trace from=".RV2 > .pin3" to="net.VREF" />
    <trace from=".RV2 > .pin2" to=".R5 > .pin1" />
    <trace from=".R5 > .pin2" to=".C9 > .pin1" />
    <trace from=".C9 > .pin2" to="net.SUM" />

    {/* The mixer: the dry and the echo into U1B, inverting round the 4.5 V. */}
    <trace from=".R4 > .pin1" to="net.BUF" />
    <trace from=".R4 > .pin2" to={MIXER.INN} />
    <trace from=".RT1 > .pin1" to="net.ECHO" />
    <trace from=".RT1 > .pin2" to=".R3 > .pin1" />
    <trace from=".RT1 > .pin3" to=".R3 > .pin1" />
    <trace from=".R3 > .pin2" to={MIXER.INN} />
    <trace from=".R6 > .pin1" to={MIXER.INN} />
    <trace from=".R6 > .pin2" to="net.TONE" />
    <trace from={MIXER.OUT} to="net.TONE" />
    <trace from={MIXER.INP} to="net.VREF" />
  </>,
});
