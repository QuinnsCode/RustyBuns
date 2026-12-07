// The MIDI stop (#7412) prints these numbers: each value here is one its maths, worked example or problems state.
import { expect, test } from "bun:test";
import { BIT_US, channelOf, clockMs, frameBits, isStatus, loopMa, messagesPerSecond, sppBytes, sppTick, usartBaudReg, wireUs } from "../src/learn/figures/midi-maths.ts";

test("MIDI on the wire: bit and byte times, the busiest the wire can be, a byte's bits in the order they go", () => {
  expect(BIT_US).toBe(32);
  expect(wireUs(1)).toBe(320);
  expect(wireUs(3)).toBe(960);
  expect(wireUs(2)).toBe(640);
  expect(wireUs(12) - wireUs(9)).toBe(960); // a four-note chord, with and without running status
  expect(messagesPerSecond(3)).toBe(1041);
  expect(messagesPerSecond(2)).toBe(1562);
  // start, bit 0 first, stop: the line idles at 1, so a byte always begins with a 0
  expect(frameBits(0x90)).toEqual([0, 0, 0, 0, 0, 1, 0, 0, 1, 1]);
  expect(frameBits(0x8f)).toEqual([0, 1, 1, 1, 1, 0, 0, 0, 1, 1]);
  expect([isStatus(0x90), isStatus(0x7f), channelOf(0x9f), channelOf(0x99)]).toEqual([true, false, 16, 10]);
});

test("Q Keys' loop current, clock, song position and baud register", () => {
  expect(loopMa()).toBeCloseTo(5.30, 2);
  expect(loopMa(3.3, 1.5, 0, [33, 10, 220])).toBeCloseTo(6.84, 2);
  expect(clockMs(120)).toBeCloseTo(20.833, 3);
  expect(clockMs(90) * 6).toBeCloseTo(166.67, 2);
  expect(sppBytes(200)).toEqual([0x48, 1]);
  expect([sppTick(37), sppTick(200)]).toEqual([6, 0]);
  expect(usartBaudReg(20e6)).toBe(2560);
});
