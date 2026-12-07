// The physics lessons' figures print these numbers, and the lessons' worked steps print the same ones by hand: they
// must agree with each other and with the measured values a teacher would check them against.
import { expect, setDefaultTimeout, test } from "bun:test";
import { conductivity, intrinsic, ionised, kT, photonEv, sciText, SI_ATOMS, splitLevels, wavelengthNm } from "../src/learn/figures/physics-maths.ts";

setDefaultTimeout(5_000);

test("hydrogen's 3 → 2 drop is the red 656 nm line, and 2 → 1 is ultraviolet", () => {
  expect(photonEv(3, 2)).toBeCloseTo(1.889, 3);
  expect(wavelengthNm(photonEv(3, 2))).toBeCloseTo(656.4, 0);
  expect(wavelengthNm(photonEv(2, 1))).toBeLessThan(380);
});

test("silicon at 300 K: kT ≈ 25.9 meV, n_i = 10¹⁰ per cm³ next to 5 × 10²² atoms, and far more when warm", () => {
  expect(kT(300) * 1000).toBeCloseTo(25.9, 1);
  expect(intrinsic("si", 300)).toBeCloseTo(1e10, -6);
  expect(SI_ATOMS / 1e22).toBeCloseTo(4.99, 2);
  const warmer = intrinsic("si", 350) / intrinsic("si", 300);
  expect(warmer).toBeGreaterThan(25);
  expect(warmer).toBeLessThan(31);
  expect(intrinsic("ge", 300) / intrinsic("si", 300)).toBeCloseTo(2400, -1);
});

test("donors let go at room temperature and hold on when very cold", () => {
  expect(ionised("P", 1e16, 300)).toBeGreaterThan(0.99);
  expect(ionised("P", 1e16, 40)).toBeLessThan(0.05);
  expect(ionised("B", 1e16, 300)).toBeGreaterThan(0.97);
});

test("10¹⁶ donors give σ ≈ 2.16 S/cm, about 740 000 times pure silicon's", () => {
  const doped = conductivity(1e16, 1e4), pure = conductivity(1e10, 1e10);
  expect(doped).toBeCloseTo(2.163, 2);
  expect(doped / pure).toBeGreaterThan(7.3e5);
  expect(doped / pure).toBeLessThan(7.5e5);
});

test("two atoms split one level in two, E0 ± t; many fill a band almost 4t wide", () => {
  const two = splitLevels(-8, 0.5, 2);
  expect(two[0]).toBeCloseTo(-8.5, 6);
  expect(two[1]).toBeCloseTo(-7.5, 6);
  const many = splitLevels(-8, 0.5, 1000);
  expect(Math.max(...many) - Math.min(...many)).toBeCloseTo(2, 2);
});

test("numbers print as a teacher writes them", () => {
  expect(sciText(1e10)).toBe("1.0 × 10¹⁰");
  expect(sciText(3.9e-10)).toBe("3.9 × 10⁻¹⁰");
});
