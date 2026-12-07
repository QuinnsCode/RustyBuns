// The MIDI stop's numbers (#7412): a byte's ten bits on the wire, the time a message takes, the most messages a second,
// the current loop through Q Keys' opto input (R1 220 Ω, U2 an HCPL-0601, R2 1 kΩ in circuits/wall-keys.tsx), the
// clock's period, the song position's tick and the ATtiny1614's baud register (firmware/keys/main.c). Pure: the
// figure draws with these, and test/learn-midi-maths.test.ts checks the values the lesson prints.
import { MIDI_BYTE_US } from "./boards-b-maths.ts";

/** MIDI's bit rate, in bits a second. */
export const MIDI_BAUD = 31250;
/** One bit, in µs: 1 / 31 250 s = 32 µs. */
export const BIT_US = 1e6 / MIDI_BAUD;
/** Bits on the wire for each byte: a start bit, 8 data bits and a stop bit. */
export const FRAME_BITS = 10;

/** The time `bytes` bytes take on the wire, back to back, in µs (Boards B's byte time, 320 µs). */
export const wireUs = (bytes: number) => bytes * MIDI_BYTE_US;

/** The most whole messages of `bytes` bytes the wire can carry in one second, sent back to back. */
export const messagesPerSecond = (bytes: number) => Math.floor(MIDI_BAUD / (FRAME_BITS * bytes));

/** A byte as the wire sends it, in time order: the start bit (0), bit 0 (the least) up to bit 7 (the top), the stop
 *  bit (1). A 1 is the line at rest (no current in the loop); a 0 is current flowing. */
export function frameBits(byte: number): number[] {
  const bits = [0];
  for (let i = 0; i < 8; i++) bits.push((byte >> i) & 1);
  bits.push(1);
  return bits;
}

/** A status byte has its top bit set (0x80 to 0xFF); a data byte has it clear (0 to 127). */
export const isStatus = (byte: number) => (byte & 0x80) !== 0;
/** A channel message's channel as people count it, 1 to 16: the low four bits, plus one. */
export const channelOf = (status: number) => (status & 0x0f) + 1;

/** The ohms in the current loop: the sender's two 220 Ω (the usual MIDI out, an example: it is not our board) and Q
 *  Keys' own R1 220 Ω. */
export const LOOP_OHMS = [220, 220, 220] as const;
/** The opto's LED drop, typical, from the HCPL-0601's datasheet (1.5 V at 10 mA; a little less at 5 mA). */
export const OPTO_LED_V = 1.5;

/** The loop current in mA while a 0 bit is sent: the sender's `supply` less the LED's drop and the sender's low pin
 *  (`low` volts above 0; 0 is the simplification), across the loop's resistors. The cable's resistance is left out. */
export const loopMa = (supply = 5, ledV = OPTO_LED_V, low = 0, ohms: readonly number[] = LOOP_OHMS) =>
  ((supply - ledV - low) / ohms.reduce((a, b) => a + b, 0)) * 1000;

/** MIDI clock: 24 ticks a quarter note. */
export const PPQN = 24;
/** One clock tick at `bpm` quarter notes a minute, in ms. */
export const clockMs = (bpm: number) => 60000 / bpm / PPQN;

/** Q Keys' tick within the beat after a song position of `sixteenths` (keys.c: six ticks a sixteenth, mod 24). */
export const sppTick = (sixteenths: number) => (sixteenths % 4) * 6;
/** A song position's two data bytes, 7 bits each, the low part first. */
export const sppBytes = (sixteenths: number) => [sixteenths & 0x7f, (sixteenths >> 7) & 0x7f] as const;

/** The ATtiny1614's USART0.BAUD register in normal mode (main.c): 64 × f_cpu / (16 × baud) = 4 × f_cpu / baud. */
export const usartBaudReg = (fCpu: number, baud = MIDI_BAUD) => (4 * fCpu) / baud;
