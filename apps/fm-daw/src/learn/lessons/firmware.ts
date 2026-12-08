// Firmware (#7360, Boards B): the program in flash, from source to binary to the chip, the main loop of a keyboard
// (scan, debounce, send), why a switch bounces, latency worked from the scan rate, and what Q Keys' own firmware does
// (firmware/keys/: keys.c's logic, main.c's loop, the Makefile's build and UPDI flash). The end of the boards line: a
// key press becomes a note. Numbers from figures/boards-b-maths.ts. One stop down: the microcontroller it runs on.
import type { ConceptLesson } from "../concept.ts";
import { frac, math, n, o, row, sub, u, up, v } from "../math.ts";

export const lesson: ConceptLesson = {
  id: "firmware",
  path: "boards",
  title: "Firmware: from a key press to a note",
  minutes: 30,
  wonder: { figure: "key-to-note", say: "One key press, in milliseconds. The switch closes and bounces, the scan sees it, the debounce waits, three MIDI bytes go down the wire, and Q Keys raises its gate and sets its pitch." },
  steps: [
    { say: "Firmware is the program that runs on a microcontroller. It lives in flash memory, which keeps it with the power off, so the chip starts the same program every time it is powered.",
      term: { word: "firmware", means: "the program stored in a device's own flash memory, that runs whenever it has power." } },
    { say: "It is written as source code, in C for Q Keys. A compiler turns the source into machine code for that one chip, and a second tool writes the result as a hex file: lines of text that say which bytes go at which address in flash. For Q Keys this is avr-gcc for the ATtiny1614, then avr-objcopy.",
      term: { word: "compiler", means: "a program that turns source code a person writes into the machine code a processor runs." } },
    { say: "Then the hex file goes into the chip's flash. Many boards have a bootloader: a small program kept in flash that can take a new program over USB or a serial port. Q Keys has none: it is written through UPDI, the chip's one-wire programming pin, on its 3-pin header, with a serial adapter. That is a job for real hands.",
      term: { word: "bootloader", means: "a small program kept in a chip's flash that loads a new program into the rest of flash, over USB or a serial link." } },
    { say: "Firmware is mostly one loop that never ends. A keyboard's loop is: scan the key matrix, debounce what it finds, and send a MIDI message for each key that changed. Then do it again, about a thousand times a second.", figure: "key-to-note" },
    { say: "A switch is two metal contacts. When they meet, they bounce apart and back a few times, for a millisecond or a few, before they stay closed. Read once per scan, that looks like several presses. So the firmware debounces: it believes a key is down only when every look for a set time (a few milliseconds) has found it down. A look that finds it up starts the wait again.",
      term: { word: "debounce", means: "ignoring a switch's quick bounces by waiting until it has read the same for a set time." } },
    { say: "A note-on message is three bytes: a status byte, the note number, and the velocity. Bytes are written in hexadecimal, base 16, marked by 0x: 0x90 is 9 × 16 + 0 = 144. The status 0x90 means note-on on channel 1 (0x91 is channel 2, and so on).",
      term: { word: "status byte", means: "a MIDI byte with its top bit set (0x80 to 0xFF), that says what kind of message the bytes after it are." } },
    { say: "MIDI's wire runs at 31 250 baud. Each byte is 10 bits on the wire (a start bit, 8 data bits, a stop bit), so one byte takes 320 µs and a note-on takes 0.96 ms.",
      term: { word: "baud", means: "the number of bits a second on a serial wire. At 31 250 baud one bit lasts 1 / 31 250 s = 32 µs." } },
    { say: "Latency is the time from the press to the sound. A keyboard's part is the wait for the next scan (0 to one scan period), the debounce time, and the message on the wire. Each is small, and they add up." ,
      term: { word: "latency", means: "the delay between an action and its result: here, from the key going down to the note starting." } },
    { say: "Q Keys' firmware is the other end of the wire. An interrupt puts each MIDI byte in a ring buffer. The main loop takes the bytes out and reads them as messages, on every channel.",
      term: { word: "ring buffer", means: "a row of memory used in a circle: new bytes go in at one end, the loop takes them out at the other, and both ends wrap round to the start." } },
    { say: "It keeps a list of up to 16 keys held: the last one held sets the pitch, and the gate is high while any key is held. A note-on with velocity 0 counts as a note-off. Each time something changes, it writes the pitch and the velocity to its DAC." },
    { say: "It also counts the MIDI clock, 24 ticks a beat, down to the Div knob's note for its clock out: a quarter, an eighth or a sixteenth, high for the first half of each." },
    { say: "Q Keys' logic is in one file with no hardware in it, so the same code builds for a computer too. A test plays the same notes through that build and through the sound wall's sim, and checks that they agree." },
  ],
  maths: [
    { say: "One byte on the MIDI wire, at 31 250 baud with 10 bits a byte:", formula: math(sub(v("t"), up("byte")), o("="), frac(n(10), n("31250")), o("="), n(320), u("µs")) },
    { say: "A keyboard's latency, scanning every T and debouncing for D (rounded up to whole scans: ⌈D / T⌉ × T), with b bytes on the wire. The first term is the wait for the next scan, from 0 at best to T at worst. A simplification: bounce is left out. A key that bounces open on a look starts the wait again, so a real press can take longer than this worst case (the figure shows it):", formula: math(sub(v("t"), up("latency")), o("="), row(n(0), o("…"), v("T")), o("+"), o("⌈"), frac(v("D"), v("T")), o("⌉"), v("T"), o("+"), v("b"), o("×"), sub(v("t"), up("byte"))) },
    { say: "Q Keys' pitch code for a MIDI note n, in the DAC's 1 mV steps (C2, note 36, at 0 V; halved for the jack's gain of 2):", formula: math(up("code"), o("="), frac(row(o("("), v("n"), o("−"), n(36), o(")"), o("×"), n(1000)), n(24))) },
  ],
  worked: {
    ask: "An example keyboard scans every 1 ms and debounces for 5 ms. You press middle C (note 60) at velocity 100. What is the shortest and longest time until the note-on has left it? And what does Q Keys put out?",
    steps: [
      { say: "The note-on on the wire:", formula: math(n(3), o("×"), n(320), u("µs"), o("="), n(960), u("µs"), o("="), n("0.96"), u("ms")) },
      { say: "At best the key goes down just as a scan looks, at worst just after one, so add 0 to 1 ms:", formula: math(row(n(0), o("+"), n(5), o("+"), n("0.96")), o("="), n("5.96"), u("ms"), o(","), row(n(1), o("+"), n(5), o("+"), n("0.96")), o("="), n("6.96"), u("ms")) },
      { say: "Q Keys' pitch code, and the voltage (1 mV a step, doubled at the jack):", formula: math(frac(row(o("("), n(60), o("−"), n(36), o(")"), o("×"), n(1000)), n(24)), o("="), n(1000), o("→"), n("1.000"), u("V"), o("×"), n(2), o("="), n("2.000"), u("V")) },
      { say: "Its velocity code, rounded down as the firmware does:", formula: math(frac(row(n(100), o("×"), n(4095), o("+"), n(63)), n(127)), o("="), frac(n("409563"), n(127)), o("="), n("3224.9"), o("→"), n(3224)) },
    ],
    answer: "From 5.96 ms to 6.96 ms, almost all of it the debounce, if the key does not bounce past a look (in the figure the contact first closes at 0.5 ms, the first look to find it down is at 1.3 ms, and the bounces after that fall between looks, so its gate goes up at 7.26 ms: 6.76 ms after the first close). Q Keys then raises its gate, sets V/Oct to 2.000 V (two octaves above C2) and Vel to 2 × 3.224 = 6.448 V. Writing its DAC takes two 16-bit words at 10 MHz: 3.2 µs, too short to matter.",
  },
  problems: [
    { ask: "After the first note-on, a keyboard can leave out the status byte while it stays the same (running status): two bytes a note. How long does that note-on take on the wire?", answer: "2 × 320 µs = 640 µs = 0.64 ms, 0.32 ms less than with three bytes." },
    { ask: "The keyboard scans every 2 ms and debounces for 5 ms. 5 ms is not a whole number of 2 ms scans: how long does it really wait, and what are the best and worst latencies?", answer: "The looks are 2 ms apart, so the first look 5 ms or more after the first one that found the key down is 6 ms after it (⌈5 / 2⌉ × 2 = 3 × 2 = 6 ms; four looks, at 0, 2, 4 and 6 ms). Best 0 + 6 + 0.96 = 6.96 ms; worst 2 + 6 + 0.96 = 8.96 ms, bounce left out." },
    { ask: "Write the bytes of a note-on on channel 1 for note 64 at velocity 90, in hexadecimal.", answer: "0x90, then 64 = 0x40, then 90 = 0x5A: 90 40 5A." },
    { ask: "On Q Keys you hold C3 (note 48), then also E3 (note 52), then let go of E3. What pitch code is out after each step?", answer: "C3: (48 − 36) × 1000 / 24 = 12 000 / 24 = 500 (1.000 V at the jack). E3, held last: 16 × 1000 / 24 = 666.7, kept as 667 by the firmware's rounding (16 012 / 24 = 667.2): 1.334 V at the jack. Let go of E3: back to C3's 500, because C3 is still held." },
    { ask: "A song runs at 120 beats a minute and Q Keys' Div is set to eighths (12 ticks). How long is one MIDI clock tick, and one cycle of Q Keys' clock out?", answer: "One beat is 60 / 120 = 0.5 s; a tick is 0.5 / 24 = 0.02083 s = 20.83 ms. 12 ticks: 12 × 20.83 = 250 ms (exactly 12 × 0.5 / 24 = 0.25 s), high for the first 6 (125 ms): an eighth note at 120 bpm." },
  ],
  check: { say: "In the gear room, patch Q Keys' V/Oct into Q Saw and its Gate into Q Swell, as the sound wall's notes say. Press Z, hold A, then hold K too, then let go of K: the pitch goes back to A's note, because A is still held. That is the firmware's list of held keys at work.", href: "/studio.html" },
  why: { say: "Why can one small chip do all of this a thousand times a second? Its clock runs 20 million steps a second, and its peripherals (the serial port, the ADC, SPI) do their work on their own.", lesson: "microcontroller" },
  gear: { say: "Q Keys, the sound wall's MIDI to CV: its firmware takes MIDI in, keeps the keys held, counts the clock and writes its DAC. It is built with avr-gcc and written to the chip over UPDI.", href: "/studio.html" },
  canNow: "follow a key press from the switch to the note, and work out its latency",
  readMore: [
    { name: "MIT OpenCourseWare 6.115: Microcomputer Project Laboratory", href: "https://ocw.mit.edu/courses/6-115-microcomputer-project-laboratory-spring-2008/" },
    { name: "MIDI Association: the MIDI 1.0 specification", href: "https://midi.org/specifications" },
    { name: "Wikipedia: Switch (contact bounce)", href: "https://en.wikipedia.org/wiki/Switch#Contact_bounce" },
    { name: "Wikipedia: Firmware", href: "https://en.wikipedia.org/wiki/Firmware" },
  ],
};
