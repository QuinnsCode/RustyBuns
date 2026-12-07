// The microcontroller (#7360, Boards B): a processor, memory and peripherals on one chip; its clock; a pin as two FETs,
// input and output, pull-ups; an LED's resistor worked out; scanning a key matrix and why diodes stop ghost keys;
// timers and interrupts. Our chip is Q Keys' ATtiny1614 (circuits/wall-keys.tsx, firmware/keys/main.c). One stop down:
// the FET, which every pin is made of.
import type { ConceptLesson } from "../concept.ts";
import { frac, math, n, o, row, sub, sup, u, up, v } from "../math.ts";

export const lesson: ConceptLesson = {
  id: "microcontroller",
  path: "boards",
  title: "A microcontroller: a computer on one chip",
  minutes: 30,
  wonder: { figure: "mcu-inside", say: "Inside the chip, slowed down by millions. The clock ticks, the processor takes the next step of its program, a pin's two transistors switch it high or low, and a key matrix is read one row at a time." },
  steps: [
    { say: "A microcontroller is a small computer on one chip: a processor, memory, and peripherals, which are circuits for the outside world (serial ports, timers, converters). Q Keys uses an ATtiny1614: 16 KB of flash memory for its program, 2 KB of RAM, and 14 pins.",
      term: { word: "peripheral", means: "a circuit on the chip, next to the processor, that does one job with the outside world: a serial port, a timer, an analog-to-digital converter." } },
    { say: "Everything in the chip moves in step with a clock: a square wave. On each tick the processor does one small step of work, such as adding two numbers or reading a pin. Most of this chip's instructions take one or two ticks. Q Keys runs its clock at 20 MHz: 20 million ticks a second.",
      term: { word: "clock", means: "a steady square wave that sets the pace of a digital circuit. Each rising edge moves the circuit on by one step." } },
    { say: "The program is a list of instructions in flash memory. The processor fetches the next one, decodes it, does it, and moves on. A jump sends it back to an earlier place, so the program can run in a loop for ever. RAM holds the values the program changes as it runs.", figure: "mcu-inside" },
    { say: "Each pin, set as an output, is two FETs in a stack: a P-type FET from the supply to the pin, and an N-type FET from the pin to ground. The program turns on one of them at a time. The top one on: the pin is high (5 V on Q Keys). The bottom one on: the pin is low (0 V). This is push-pull: it can push current out or pull it in.",
      term: { word: "push-pull", means: "an output made of two switches, one to the supply and one to ground, turned on one at a time." } },
    { say: "Set as an input, both FETs are off and the pin only listens. An input that nothing drives floats: it can read 0 or 1 at random. A pull-up resistor to the supply holds it high until something pulls it low. Q Keys' MIDI input does this: R2 (1 kΩ) to 5 V holds the line high.",
      term: { word: "pull-up resistor", means: "a resistor from an input to the supply, so the input reads high when nothing pulls it low." } },
    { say: "Something has to pull it low for each 0 bit. On Q Keys that is an opto-isolator: the MIDI current lights an LED inside it, and the light turns on a transistor that pulls the line to ground. The two sides share no wire, so a fault or a hum loop on the MIDI cable cannot reach the chip.",
      term: { word: "opto-isolator", means: "a chip with an LED and a light-sensitive transistor facing each other inside: it passes a signal as light, with no wire between the two sides." } },
    { say: "A pin can drive an LED through a resistor. The resistor sets the current: the pin's voltage, less the LED's drop, across the resistor (Ohm's law). Each pin can give only a limited current: the data sheet gives the most, and a few milliamps is plenty for an indicator LED." },
    { say: "A keyboard with 64 keys does not use 64 pins. It wires the keys in a matrix: 8 rows and 8 columns, each key joining one row to one column. The program drives one row low at a time and reads the columns, which have pull-ups: a column that reads low has a key down on that row. 16 pins read 64 keys.",
      term: { word: "key matrix", means: "keys wired at the crossings of rows and columns, read by driving one row at a time and reading every column." } },
    { say: "Without diodes, three keys held in an L make a fourth key look pressed. Say row 2 is driven low and keys are held at row 0, column 0; row 0, column 2; and row 2, column 0. Column 2's pull-up pushes a current down through key (0, 2) into row 0, back up through key (0, 0) into column 0, and through key (2, 0) into the driven row 2. Column 2 reads low, so key (2, 2) looks held: a ghost key.",
      term: { word: "ghost key", means: "a key that a matrix scan reads as down when it is not, made by a path through other keys that are down." } },
    { say: "On that path the current goes through key (0, 0) the wrong way: from its row to its column. A diode in series with each key lets current go only from column to row, so the ghost path is blocked and only real keys read low. The matrix here is the general case: Q Keys itself has no matrix, the keyboard that sends it MIDI has one." },
    { say: "A timer is a counter that counts clock ticks by itself, with no work from the processor. It can measure a time or make a regular beat: for example, start a matrix scan every millisecond, or make a square wave on a pin. Q Keys does not use one: its clock out follows the MIDI clock it is sent.",
      term: { word: "timer", means: "a counter on the chip that counts clock ticks on its own, to measure time or start something at a steady rate." } },
    { say: "An interrupt stops the main program when something happens, runs a short piece of code (an interrupt service routine), and goes back to where it was. Q Keys uses one for each MIDI byte that arrives: the routine puts the byte in a 64-byte ring buffer at once (a row of memory used in a circle: new bytes go in at one end, the loop takes them out at the other), so no byte is lost while the main loop writes to the DAC.",
      term: { word: "interrupt", means: "a signal that makes the processor stop what it is doing, run a short routine for an event, then carry on." } },
  ],
  maths: [
    { say: "One clock period, from the clock frequency f:", formula: math(v("T"), o("="), frac(n(1), v("f"))) },
    { say: "The resistor for an LED with drop V_F at a current I, from a pin at V_pin:", formula: math(v("R"), o("="), frac(row(sub(v("V"), up("pin")), o("−"), sub(v("V"), up("F"))), v("I"))) },
    { say: "A matrix of r rows and c columns reads r × c keys with r + c pins:", formula: math(up("keys"), o("="), v("r"), o("×"), v("c"), o(","), up("pins"), o("="), v("r"), o("+"), v("c")) },
  ],
  worked: {
    ask: "A pin at 3.3 V drives a red LED at 5 mA. Take its drop as 2.0 V, a typical data-sheet figure (often given at 20 mA): an example. What resistor does it need? Then Q Keys' own sums: how long is one tick of its 20 MHz clock, and how many ticks pass while one MIDI byte (320 µs) comes in?",
    steps: [
      { say: "The resistor:", formula: math(v("R"), o("="), frac(row(n("3.3"), o("−"), n("2.0")), n("0.005")), o("="), frac(n("1.3"), n("0.005")), o("="), n(260), u("Ω")) },
      { say: "260 Ω is not a stock value. Resistors come in standard series: E12 has 12 values in each factor of ten (1.0, 1.2, 1.5, 1.8, 2.2, 2.7, 3.3, 3.9, 4.7, 5.6, 6.8, 8.2). The next one up from 260 Ω is 270 Ω, which gives a little less current:", formula: math(v("I"), o("="), frac(n("1.3"), n(270)), o("="), n("4.81"), u("mA")) },
      { say: "One tick at 20 MHz:", formula: math(v("T"), o("="), frac(n(1), row(n(20), o("×"), sup(n(10), n(6)))), o("="), n(50), u("ns")) },
      { say: "Ticks in one MIDI byte:", formula: math(frac(row(n(320), u("µs")), row(n(50), u("ns"))), o("="), frac(row(n(320), o("×"), n("1000")), n(50)), o("="), n("6400"), u("ticks")) },
    ],
    answer: "270 Ω (4.81 mA). A red LED drops a little less at 5 mA than at 20 mA: the app's own LED model gives 1.87 V at 5 mA (and 1.81 V at Q Dist's 1.5 mA), so with 270 Ω the current is really (3.3 − 1.87) / 270 = 5.30 mA, still fine for an indicator. One tick is 50 ns, and 6400 ticks pass while one MIDI byte comes in: so the chip has thousands of steps of time for each byte, and the interrupt takes only a few dozen of them.",
  },
  problems: [
    { ask: "Q Keys' pins run at 5 V. What resistor would a red LED (2.0 V, an example) need for 5 mA, and what does the next E12 value up give?", answer: "(5 − 2.0) / 0.005 = 3 / 0.005 = 600 Ω. The next E12 value up is 680 Ω: 3 / 680 = 4.41 mA." },
    { ask: "Q Keys' serial port sets its rate with BAUD = 4 × F_CPU / baud. What number goes in for 20 MHz and MIDI's 31 250 baud?", answer: "4 × 20 000 000 / 31 250 = 80 000 000 / 31 250 = 2560." },
    { ask: "How many pins does a 61-key keyboard need as a matrix of 8 rows and 8 columns? How many keys could that matrix hold?", answer: "8 + 8 = 16 pins, for 8 × 8 = 64 keys: room for 61, with 3 spare crossings." },
    { ask: "When Q Keys' opto-isolator pulls the MIDI line low, how much current flows through R2 (1 kΩ from 5 V)? Take the opto's output as 0 V.", answer: "5 V / 1000 Ω = 5 mA. (The opto's output is a little above 0 V in practice, so a little less.)" },
    { ask: "Q Keys' ring buffer holds 64 bytes, and one MIDI byte takes 320 µs. How long can the main loop be busy before a steady stream of bytes overflows it?", answer: "64 × 320 µs = 20 480 µs ≈ 20.5 ms. (Its ring keeps one slot empty to tell full from empty, so really 63 bytes: 20.2 ms.) Writing the DAC takes microseconds, so it never comes close." },
  ],
  check: { say: "Open the gear room and find Q Keys on the sound wall, and cable its Gate into Q Swell's Gate. Press Z, hold A, then hold K too, then let go of A. The note keeps sounding: the firmware keeps the gate pin high while any key is held, and drops it only when the last one goes.", href: "/studio.html" },
  why: { say: "Why can a pin switch so fast, and why does an input draw almost no current? Each pin is made of FETs: a voltage on a gate opens or closes a channel, with no current into the gate.", lesson: "fet" },
  gear: { say: "Q Keys, the sound wall's MIDI to CV module: an ATtiny1614 at 20 MHz takes MIDI in on its serial port, and drives an MCP4822 DAC over SPI, a gate pin and a clock pin.", href: "/studio.html" },
  canNow: "say what is inside a microcontroller, size an LED's resistor, and explain a key matrix and its diodes",
  readMore: [
    { name: "MIT OpenCourseWare 6.004: Computation Structures", href: "https://ocw.mit.edu/courses/6-004-computation-structures-spring-2017/" },
    { name: "MIT OpenCourseWare 6.115: Microcomputer Project Laboratory", href: "https://ocw.mit.edu/courses/6-115-microcomputer-project-laboratory-spring-2008/" },
    { name: "Microchip: ATtiny1614 product page and data sheet", href: "https://www.microchip.com/en-us/product/ATtiny1614" },
    { name: "Wikipedia: Keyboard matrix circuit", href: "https://en.wikipedia.org/wiki/Keyboard_matrix_circuit" },
  ],
};
