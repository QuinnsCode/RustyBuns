// A passive guitar pickup and the cable it drives, as Q Amp's board plan (board-plan.ts, the Tone limit) and Learn's
// inductors lesson (learn/figures/circuit-maths.ts) both take them. Nothing imported, so a Learn figure stays light.

/** The pickup's inductance, henries. */
export const PICKUP_HENRIES = 2.5;
/** Guitar cable's capacitance, farads a metre. */
export const CABLE_FARADS_PER_METRE = 100e-12;
/** The pickup's own winding and the jack, farads, on top of the cable. */
export const PICKUP_JACK_FARADS = 150e-12;

/** The capacitance the pickup sees through `metres` of cable, farads. */
export const cableFarads = (metres: number): number => PICKUP_JACK_FARADS + CABLE_FARADS_PER_METRE * metres;
/** Where the pickup and `metres` of cable peak and roll off, Hz: 1 / (2π√(LC)). */
export const pickupCorner = (metres: number): number => 1 / (2 * Math.PI * Math.sqrt(PICKUP_HENRIES * cableFarads(metres)));
