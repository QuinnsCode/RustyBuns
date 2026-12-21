// A bot per archetype, plain enough to read: the tuner pits them against each other, and the page
// gives you one to fight. Each plays its body: the skirmisher hunts the blind spot behind a slow
// turner, the flyer keeps its distance in the air, saves for its beam and dives on what's below until its
// stamina says land (then it brawls on foot until its wings rest), the heavies walk in (the tank guards what it sees coming).
// sim-rs/src/bot.rs is this file in Rust, bit for bit: change both, keep every rnd() behind the same && and ||, and
// do the trig through src/dmath.ts.
import { mulberry32 } from "@rustybuns/util";
import { atan2, cos, hypot, sin } from "./dmath.ts";
import { typeMul } from "./fields.ts";
import { reachOf } from "./moves.ts";
import { arm, ARENA, COST, covers, DIVE, foeOf, frames, head, held, HZ, IDLE, ORBIT, PERFECT, poise, RISE, ROUND_TICKS, sweep, swingOf, swingPhase, TAKEOFF, through, under, warning, type Area, type Fighter, type Input, type Match } from "./sim.ts";

export type Bot = (m: Match) => Input;

/** The heavies' spacing (#3465): metres outside their reach they circle at, and how they commit. Each tick at the ring
 * a step-in starts with `chance`; it lasts up to `ticks` and ends in a swing, then `rest` to `2 * rest` ticks back out. */
export const RING = 0.8;
export const COMMIT = { chance: 0.12, ticks: 45, rest: 8 } as const;
/** A heavy swing locked on us (sim LUNGE.lock) and we're in its sweep: the chance each tick of dashing out sideways, by
 * archetype. Over a locked beat most read it in time (#3511 round 3); the tank mostly takes it on its guard. */
export const SIDESTEP = { skirmisher: 0.3, flyer: 0.25, bruiser: 0.2, tank: 0.05 } as const;
/** Ticks after that sidestep in which the swing it dodged is the bot's opening: once the whiff is recovering, it comes
 * straight back in (a dash if it's far) and hits before the swinger is up again. */
export const PUNISH = 60;
/** Reading the beat (#8229). The chance each tick, in the last frames of a wind-up, of dodging or guarding it right on time
 * (sim PERFECT), by archetype. The light ones trust their feet, the tank its guard. */
export const BEAT = { dodge: { skirmisher: 0.12, flyer: 0.1, bruiser: 0.08, tank: 0.03 }, guard: { skirmisher: 0.02, flyer: 0.02, bruiser: 0.05, tank: 0.16 } } as const;
/** Holding a strong swing: with the foe on its guard it is held to full to break it; planted (armour) with the foe close but
 * not swinging, up to `beat` frames, to bait the jab it walks through. */
export const HOLD = { beat: 14 } as const;
/** Both heavies stepping in on a commit cross the same distance on the same tick, so both swung at once and traded
 * (#3688 round 4: a third of the locked swings that landed caught a defender pressing on that tick). One that sees the
 * other closing in on it (`closing` m/s, facing it) holds its swing with `chance` and backs out past the other's heavy
 * sweep for `back` ticks: that swing locks on air, and its recovery is the opening (PUNISH). */
export const WAIT = { chance: 0.5, closing: 0.5, back: 20 } as const;
/** A ranged move painted on the ground under us (sim `warning`, or a lob still in the air): the chance each tick of
 * dashing out of it, by archetype; a tick it doesn't, it walks out (ATTACKS.md step 5). The light ones read it best. */
export const DODGE = { skirmisher: 0.25, flyer: 0.2, bruiser: 0.15, tank: 0.08 } as const;
/** Hit and run (#5226 round 9): a skirmisher that strikes from the front (not behind it, not on a stunned target) doesn't
 * stand there trading blows; for `ticks` free ticks it slips back out round the target, with a dash sideways first if it
 * has the stamina, and comes in again from the side. */
export const RUN = { ticks: 40 } as const;
/** Reel (#5239 combat line, round 11): a blow that stuns us for `stun` frames or more (a heavy, a launcher, an ultimate)
 * isn't answered the moment the stun wears off. For `ticks` free ticks we back out from the hitter and circle away,
 * then come in again. Before, the struck body was free about 10 frames before the hitter and walked straight back in
 * to swing: the two stood and traded. */
export const REEL = { stun: 24, ticks: 30 } as const;

/** Which way out of shape `a` for fighter `me`, as a unit [x, z]: sideways out of a column's or wall's lane or a cone's fan,
 * to the side it already stands on; straight out from a ring's middle. A way that runs off the ring turns: a lane's to its
 * other side, a ring's along its edge, toward the middle. */
export function wayOut(a: Area, me: Fighter): [number, number] {
  const h = hypot(a.dir.x, a.dir.z) || 1, ux = a.dir.x / h, uz = a.dir.z / h, ex = me.pos.x - a.at.x, ez = me.pos.z - a.at.z, e = hypot(ex, ez);
  const ring = a.d.shape === "blast" || a.d.shape === "nova", s = -ex * uz + ez * ux >= 0 ? 1 : -1;
  let [ox, oz] = ring && e > 0.3 ? [ex / e, ez / e] : [-uz * s, ux * s];
  if (hypot(me.pos.x + ox * 3, me.pos.z + oz * 3) > ARENA.radius - 1.5) {
    if (!ring) { ox = -ox; oz = -oz; }
    else { const tx = -oz, tz = ox, k = tx * -me.pos.x + tz * -me.pos.z >= 0 ? 1 : -1; ox = tx * k; oz = tz * k; }
  }
  return [ox, oz];
}
/** A flyer's stamina, as a share of full, where it lands and where it takes off again (#3518). The sim lets it take off
 * from TAKEOFF, but a short hop up costs a landing; staying up to the dregs and resting nearly full won the most pairings. */
export const WINGS = { land: 0.1, fly: Math.max(TAKEOFF, 0.9) } as const;

/** A bot for fighter `side`: it fights the nearest foe still in (`foeOf`), so it plays a team fight as it plays one on one. */
export function bot(side: number, seed: number): Bot {
  const rnd = mulberry32(seed);
  let hold: Partial<Input> = {}, holdFor = 0, flip = false, turn = 120, rest = 0, commit = 0, punish = 0, back = 0, away = 0, reel = 0, leave = false, dir = rnd() < 0.5 ? 1 : -1;
  const orbit = rnd() < 0.5 ? 1 : -1;
  // A bot's jumps are full jumps: it keeps jump held while it rises (a tap would be a short hop).
  return (m) => { const i = think(m), me = m.f[side]; return me.hop && me.prev.up ? { ...i, up: true } : i; };
  function think(m: Match): Input {
    const me = m.f[side]!, o = m.f[foeOf(m, side)]!;
    // The first tick we see a big blow that landed on us (REEL; the sim has already counted the hit's own tick, so `hurt`
    // is 1): the reel starts once its stun is over, and a punish we were owed is gone.
    if (me.state === "stun" && me.hurt === 1 && me.stun >= REEL.stun) { reel = REEL.ticks; punish = 0; }
    // Buttons are edges: let go every other tick so the sim sees a press.
    flip = !flip;
    if (holdFor > 0) { holdFor--; return { ...IDLE, ...hold, ...(flip ? {} : { light: false, heavy: false, special: false, ultimate: false, dash: false, up: false }) }; }
    // A stream stays on while it lands (and its first half second); a big charge grows while they are far and not swinging.
    if (me.state === "attack" && me.act?.key && (me.act.area || me.act.key === "big")) {
      const a = me.act, h = a.hold ?? 0, key = me.act.key;
      const keep = a.area ? covers(a.area, o) || h < 30 + a.area.land : hypot(o.pos.x - me.pos.x, o.pos.z - me.pos.z) > 8 && o.state !== "attack" && h < 50;
      return keep ? { ...IDLE, [key]: true } : IDLE;
    }
    // A strong swing: held to break a guard, or a beat to bait a jab into the armour; let go the moment they come open.
    if (me.state === "attack" && me.act?.key === "heavy" && swingPhase(me, o) !== null) {
      const h = me.act.hold ?? 0, gap = hypot(o.pos.x - me.pos.x, o.pos.z - me.pos.z), near = gap < sweep(me, o, "heavy").reach;
      const keep = near && o.open === 0 && (o.state === "guard" || (o.state === "free" && me.b.armour > 0.45 && h < HOLD.beat));
      return keep ? { ...IDLE, heavy: true } : IDLE;
    }
    // Follow-through (sim FOLLOW): our blow landed, so its recovery isn't spent standing square. Walk on round the target,
    // closing in if the blow sent it away and easing out if we're chest to chest; back the other way at the edge. No rnd().
    // Not the skirmisher: it has its own way out (RUN), and walking on round put it back behind the target, jabbing from one spot.
    if (through(me) && me.c.archetype !== "skirmisher") {
      const dx = o.pos.x - me.pos.x, dz = o.pos.z - me.pos.z, d = hypot(dx, dz) || 1;
      const rad = d > me.b.radius + o.b.radius + 1 + RING ? 0.7 : -0.4;
      let s = dir;
      if (hypot(me.pos.x - (dz / d) * s * 3, me.pos.z + (dx / d) * s * 3) > ARENA.radius - 1.5) s = -s;
      const vx = (-dz / d) * s + (dx / d) * rad, vz = (dx / d) * s + (dz / d) * rad, n = hypot(vx, vz);
      return { ...IDLE, mx: vx / n, mz: vz / n };
    }
    if (me.state === "attack" || me.state === "stun") return IDLE;
    const i: Input = { ...IDLE };
    const dx = o.pos.x - me.pos.x, dz = o.pos.z - me.pos.z, d = hypot(dx, dz) || 1;
    const above = o.pos.y - me.pos.y;
    const reach = arm(me, o, "light") + 0.3;
    const facing = (dx * cos(me.yaw) + dz * sin(me.yaw)) / d > 0.6;
    // A ranged move is fired only at someone its shape can reach (body widths included).
    const inReach = (slot: "special" | "beam") => reachOf(me.moves[slot].delivery) + me.b.radius + o.b.radius;
    const goTo = (gx: number, gz: number) => {
      // Never chase past the edge.
      const gr = hypot(gx, gz), cap = ARENA.radius - 2, x = gr > cap ? (gx / gr) * cap : gx, z = gr > cap ? (gz / gr) * cap : gz;
      // Stay off the edge: pull toward the middle when near it.
      const r = hypot(me.pos.x, me.pos.z), edge = Math.max(0, r - (ARENA.radius - 3)) / 3;
      let vx = x - me.pos.x - (me.pos.x / (r || 1)) * edge * 6, vz = z - me.pos.z - (me.pos.z / (r || 1)) * edge * 6;
      const n = hypot(vx, vz);
      if (n > 0.3) { vx /= n; vz /= n; i.mx = vx; i.mz = vz; }
    };
    const press = (k: keyof Input, frames = 2) => {
      // A dash that would end past the edge isn't worth it.
      if (k === "dash" && hypot(me.pos.x + i.mx * 5, me.pos.z + i.mz * 5) > ARENA.radius - 1) return;
      hold = { ...i, [k]: true }; holdFor = frames; Object.assign(i, { [k]: !me.prev[k] });
    };
    // Hanging on the ledge: hold a beat (never the same one), then climb, roll in, or come up swinging. Rolling
    // under someone waiting right at the lip is the safe one.
    if (me.state === "ledge") {
      if (me.t < 6 || rnd() > 0.035) return i;
      const waiting = hypot(o.pos.x - me.pos.x, o.pos.z - me.pos.z) < me.b.radius + o.b.radius + 1.5, r = rnd();
      press(waiting ? (r < 0.6 ? "dash" : r < 0.85 ? "light" : "up") : r < 0.5 ? "up" : r < 0.75 ? "dash" : "light");
      return i;
    }
    const threat = m.areas.some((a) => a.owner !== side && (covers(a, me) || hypot(head(a).x - me.pos.x, head(a).z - me.pos.z) < 4));
    const off = me.pos.y < -0.5 || hypot(me.pos.x, me.pos.z) > ARENA.radius;

    // Off the ring: get back, nothing else matters.
    if (off) {
      goTo(0, 0);
      // A light body dashes in the air too, and a hit sends it far: dash back while that still lands on the ring.
      if (me.b.mass < 30 && me.pos.y > 0 && !me.exhausted && me.stamina >= me.b.dashCost) { press("dash"); if (i.dash) return i; }
      // A flyer only flies back with its wings whole and stamina left; otherwise it climbs like anyone else.
      const canFly = me.b.air === "flight" && me.clipped === 0 && !me.exhausted;
      if (me.flying) i.up = true;
      else if (me.vel.y < 1) { if (me.airJumps > 0 || canFly) press("up"); else if (me.rise) { i.up = true; press("heavy"); } }
      return i;
    }

    // A dive is telegraphed: meet it with the launcher if that comes out in time, else guard it.
    if (o.act?.dive && me.state === "guard") { i.guard = true; return i; }
    if (o.act?.dive && me.onGround && d < reach + 4 && rnd() < 0.5) {
      if (frames(me.moves.launcher, false, me.b.pace).startup <= DIVE.tuck + 6 || me.exhausted) { i.up = true; press("heavy"); return i; }
      i.guard = true; return i;
    }

    // Anyone can swat a flyer that hovers low overhead.
    if (above > 1.2 && above < me.b.height + RISE - 0.2 && d < reach + 1 && rnd() < 0.5) { i.up = true; press("heavy"); return i; }

    // On the beat: a swing about to land on us is dodged in its last frames, or met with a guard raised just in time.
    const fo = o.state === "attack" && o.act && !o.act.dive && !o.act.move.ranged ? swingOf(o) : null, left = fo ? fo.startup - o.t : 0;
    if (fo && left > 0 && left < me.b.dodge && me.onGround && !me.exhausted && held(o) === 0) {
      const s = sweep(o, me, o.act!.move.slot), due = d < s.reach + 0.2 && (-dx * cos(o.yaw) - dz * sin(o.yaw)) / d > s.ahead;
      if (due && me.state === "guard") { i.guard = true; return i; }
      if (due && left < PERFECT.guard && facing && rnd() < BEAT.guard[me.c.archetype]) { i.guard = true; hold = { guard: true }; holdFor = left + 2; return i; }
      if (due && me.stamina >= me.b.dashCost && rnd() < BEAT.dodge[me.c.archetype]) {
        const k = (-dx * -sin(o.yaw) + -dz * cos(o.yaw)) >= 0 ? 1 : -1;
        i.mx = -sin(o.yaw) * k; i.mz = cos(o.yaw) * k; press("dash"); if (i.dash) { punish = PUNISH; return i; }
      }
    }

    // A heavy swing that has stopped turning to follow: step out of its sweep, to the side we're already on, and its
    // whiff leaves it open (its recovery is the punish).
    if (swingPhase(o, me) === "locked" && o.act && o.t < swingOf(o).startup && me.onGround && !me.exhausted && me.stamina >= me.b.dashCost) {
      const { reach, ahead } = sweep(o, me, o.act.move.slot), kx = cos(o.yaw), kz = sin(o.yaw);
      const inSweep = d < reach + 0.4 && (-dx * kx - dz * kz) / d > ahead - 0.15;
      if (inSweep && rnd() < SIDESTEP[me.c.archetype]) {
        const s = -dx * -kz + -dz * kx >= 0 ? 1 : -1;
        i.mx = -kz * s; i.mz = kx * s; press("dash"); if (i.dash) { punish = PUNISH; return i; }
      }
    }

    // The swing we stepped out of whiffed: its recovery is ours. Straight back in, and whichever swing comes out before
    // it's up again. No rnd() here: the read already happened.
    if (punish > 0) {
      punish--;
      const fr = o.act ? swingOf(o) : null;
      const left = Math.max(o.open, o.state === "attack" && fr && o.t >= fr.startup + fr.active ? fr.startup + fr.active + fr.recovery - o.t : 0);
      if (left > 0 && me.onGround) {
        i.mx = dx / d; i.mz = dz / d;
        if (d < reach + 0.3) { i.mx = 0; i.mz = 0; punish = 0; press(frames(me.moves.heavy, false, me.b.pace).startup < left ? "heavy" : "light"); return i; }
        if (d > reach + 1.5 && !me.exhausted && me.stamina >= me.b.dashCost) { press("dash"); if (i.dash) return i; }
        return i;
      }
    }

    // Thrown wide open by our guard: the same opening.
    if (o.open > 6 && punish === 0 && d < reach + 4) punish = o.open;
    // The circle: a strong swing held out of our reach is planted against jabs, not against anything thrown.
    if (o.act?.key === "heavy" && held(o) > 4 && d > reach + 0.5 && d < inReach("special") && facing && me.onGround && me.energy >= COST.special && rnd() < 0.2) { press("special"); return i; }

    // A ranged move winding up at us paints where it will land (and a lob keeps its ring while it flies): get out of it.
    const w = m.f.flatMap((f, k) => (f.team !== me.team && !f.down ? [warning(m, k)] : [])).find(Boolean) ?? m.areas.find((a) => m.f[a.owner]!.team !== me.team && a.d.shape === "blast" && a.t < a.land);
    if (w && me.onGround && under(w, me)) {
      [i.mx, i.mz] = wayOut(w, me);
      if (!me.exhausted && me.stamina >= me.b.dashCost && rnd() < DODGE[me.c.archetype]) press("dash");
      return i;
    }

    // Reeling from a big blow: back out from the hitter while it is close, then circle away round it. No rnd().
    if (reel > 0) {
      reel--;
      if (me.onGround) {
        const rad = d < reach + RING + 1.5 ? -0.8 : 0;
        let s = dir;
        if (hypot(me.pos.x - (dz / d) * s * 3 - (dx / d) * 2, me.pos.z + (dx / d) * s * 3 - (dz / d) * 2) > ARENA.radius - 1.5) s = -s;
        const vx = (-dz / d) * s + (dx / d) * rad, vz = (dx / d) * s + (dz / d) * rad, n = hypot(vx, vz);
        i.mx = vx / n; i.mz = vz / n;
        return i;
      }
    }

    if (threat && !me.exhausted && rnd() < (me.b.mass < 30 ? 0.08 : 0.03)) {
      const k = side ? -1 : 1; i.mx = -dz / d * k; i.mz = dx / d * k; press("dash"); return i;
    }

    // Edge-guard: the target is off the ring or hanging on it. Walk to the lip above it and stomp it off once its
    // grab stops being safe (a heavy from above spikes, sim SPIKE). Flyers have the dive for this.
    const oOff = o.state === "ledge" || (!o.onGround && hypot(o.pos.x, o.pos.z) > ARENA.radius);
    if (oOff && me.onGround && me.c.archetype !== "flyer" && !me.exhausted) {
      const or = hypot(o.pos.x, o.pos.z) || 1, lip = ARENA.radius - me.b.radius - 0.4;
      const tx = (o.pos.x / or) * lip - me.pos.x, tz = (o.pos.z / or) * lip - me.pos.z, tn = hypot(tx, tz);
      if (tn > 0.3) { i.mx = tx / tn; i.mz = tz / tn; }
      const open = o.state === "ledge" ? o.invuln === 0 : o.state !== "stun" && o.pos.y <= me.pos.y + 0.3 && o.pos.y > -1.5;
      if (open && d < reach + 0.4 && facing && rnd() < 0.5) { i.mx = 0; i.mz = 0; press("heavy"); }
      return i;
    }
    // A flyer down on the ground resting its wings fights like a bruiser until they're back (#3518).
    const resting = me.c.archetype === "flyer" && me.onGround && me.stamina < me.b.stamina * WINGS.fly;
    switch (resting ? "bruiser" : me.c.archetype) {
      case "skirmisher": {
        // The blind spot: beside or behind the target, where its slow turn can't follow. Hit when it's open
        // (level with it or behind, winding down, stunned), get out when it isn't.
        const back = { x: o.pos.x - cos(o.yaw) * (o.b.radius + 1.3), z: o.pos.z - sin(o.yaw) * (o.b.radius + 1.3) };
        const behind = (dx * cos(o.yaw) + dz * sin(o.yaw)) / d > 0;
        const open = behind || o.state === "stun" || held(o) > 0 || (o.state === "attack" && !!o.act && (poise(o) === "open" || o.t > swingOf(o).startup + 2));
        if (!behind && d < reach + 3 && me.stamina > me.b.dashCost * 3 && rnd() < 0.05) {
          i.mx = (-dz / d) * orbit + (dx / d) * 0.4; i.mz = (dx / d) * orbit + (dz / d) * 0.4; press("dash"); return i;
        }
        // Circle at arm's length, outside its swing, until its back is turned, or until circling wears it out
        // (sim ORBIT): then it goes straight in and works the front.
        const gap = d - (reach + 1.5), dizzy = Math.abs(me.orbit) > ORBIT.free;
        if (away > 0) away--;
        if (leave && d < reach + 1 && me.stamina > me.b.dashCost * 2) {
          leave = false; i.mx = (-dz / d) * orbit - (dx / d) * 0.5; i.mz = (dx / d) * orbit - (dz / d) * 0.5; press("dash"); if (i.dash) return i;
        }
        leave = false;
        if (dizzy && away === 0) goTo(o.pos.x - (dx / d) * (reach - 0.4), o.pos.z - (dz / d) * (reach - 0.4));
        else if (away > 0 || (!behind && d < reach + 3)) goTo(me.pos.x - (dz / d) * orbit * 3 + (dx / d) * gap, me.pos.z + (dx / d) * orbit * 3 + (dz / d) * gap);
        else goTo(back.x, back.z);
        // It turns fast enough that the swing itself aims; no need to face first.
        const free = behind || o.state === "stun";
        if (d < reach && Math.abs(above) < 2 && (free || away === 0) && (open || (dizzy && rnd() < 0.25))) {
          press(o.state === "stun" && rnd() < 0.3 ? "heavy" : "light");
          if (!free && o.state === "attack") { away = RUN.ticks; leave = true; }
          return i;
        }
        if (d < reach + 0.5 && !open && o.state === "attack" && me.stamina > me.b.dashCost * 2 && rnd() < 0.4) {
          i.mx = (-dz / d) * orbit; i.mz = (dx / d) * orbit; press("dash"); return i;
        }
        if (me.energy >= 100 && d < 8) { press("ultimate"); return i; }
        if (above > 1.5 && d > 3 && me.energy >= COST.special && rnd() < 0.12) { i.mx = 0; i.mz = 0; press("special"); return i; }
        const caster = me.c.stats.focus > me.c.stats.might; // it hurts more from range than up close, so it throws more
        if (d > (caster ? 4.5 : 7) && d < inReach("special") && me.energy >= COST.special && rnd() < (caster ? 0.12 : 0.04)) { i.mx = 0; i.mz = 0; press("special"); return i; }
        if (d > 6 && rnd() < 0.08 && me.stamina > me.b.dashCost * 3) { i.mx = dx / d; i.mz = dz / d; press("dash"); }
        return i;
      }
      case "flyer": {
        const low = me.stamina < me.b.stamina * WINGS.land;
        // Keep its distance on the far side from the edge: hover between the target and the middle. Behind
        // on the clock late in the round, that loses on time: close in.
        const late = m.tick > ROUND_TICKS - 40 * HZ && me.hp / me.b.hp < o.hp / o.b.hp;
        const want = late ? 2 : 8, r = hypot(o.pos.x, o.pos.z) || 1, mid = Math.min(1, r / 6);
        const ax = -dx / d * (1 - mid) - (o.pos.x / r) * mid, az = -dz / d * (1 - mid) - (o.pos.z / r) * mid, an = hypot(ax, az) || 1;
        goTo(o.pos.x + (ax / an) * want, o.pos.z + (az / an) * want);
        // Up until its wings say land; on the ground it fights as a bruiser until they're rested (WINGS).
        const wings = me.flying ? !low : me.stamina >= me.b.stamina * WINGS.fly;
        if (wings && me.clipped === 0 && !me.exhausted) {
          if (!me.flying) press("up");
          else if (me.pos.y < 4) i.up = true;
        } else if (me.flying) i.down = true;
        // Heavy with up held is the launcher: let go of up before any swing.
        const swing = (k: keyof Input) => { i.up = false; press(k); return i; };
        const busy = o.state === "attack" && !!o.act && o.t < swingOf(o).startup;
        // The dive: from above, onto a target that isn't already swinging.
        if (me.flying && -above > 2 && d > 1.5 && d < 3 + -above && !busy && rnd() < 0.2) { i.mx = dx / d; i.mz = dz / d; i.down = true; return swing("heavy"); }
        // Close in on the wing, it comes down to the target's chest before it swings (sim DIVE.reach): no blows from overhead.
        const level = -above < o.b.height * DIVE.reach * 0.8 && above < 1.5;
        if (me.flying && d < reach + 1.5 && !level && -above > 0) { i.up = false; i.down = true; }
        if (d < reach && facing && level) { i.down = false; return swing(rnd() < 0.6 ? "heavy" : "light"); }
        const melee = !me.moves.ultimate.ranged;
        if (me.energy >= 100 && (!melee || d < reach + 0.5)) return swing("ultimate");
        // Bank energy for the beam: a bolt only when there is a beam's worth left over.
        if (facing && d > 3 && d < Math.min(11, inReach("beam")) && me.energy >= COST.beam && rnd() < 0.12) return swing("big");
        if (facing && me.energy >= COST.beam + COST.special && rnd() < 0.04) { i.mx = 0; i.mz = 0; return swing("special"); }
        return i;
      }
      default: {
        // Circle, never charge: a point on a ring around the target, a little ahead of where we stand on it.
        const fr = o.act ? swingOf(o) : null;
        const wind = o.state === "attack" && !!o.act && !!fr && o.t < fr.startup;
        const recovering = o.state === "attack" && !!o.act && !!fr && o.t >= fr.startup + fr.active;
        // A wind-up a jab stops is an opening; a planted one is not (sim `poise`).
        const jab = wind && poise(o) === "open" && fr!.startup - o.t > 9;
        const open = recovering || o.state === "stun" || jab;
        const winding = wind && o.act!.move.power >= 60 && !o.act!.move.ranged && o.b.air !== "flight";
        // The tank reads a big swing's wind-up from the ground and takes it on the guard (a flyer's comes from anywhere).
        if (me.c.archetype === "tank" && winding && d < reach + 1.5 && facing && !me.exhausted) { i.guard = true; return i; }
        const low = me.exhausted || me.stamina < me.b.stamina * 0.3;
        if (--turn <= 0) { dir = -dir; turn = 90 + Math.floor(rnd() * 180); }
        if (rest > 0) rest--;
        // Spacing (#3465): hold a ring just outside its swing and walk round it, never stand in reach and trade. It
        // steps in only to commit to a swing (or to punish an opening), then backs out to the ring while it rests.
        if (commit > 0) commit--;
        else if (rest === 0 && !low && !wind && d < reach + RING + 0.6 && rnd() < COMMIT.chance) commit = COMMIT.ticks;
        const inside = open || commit > 0;
        if (back > 0) back--;
        const range = back > 0 ? sweep(o, me, "heavy").reach + 0.4 : inside ? reach - 0.4 : low ? reach + 3.5 : reach + RING;
        const theta = atan2(-dz, -dx), lead = inside || d > reach + RING + 1.5 ? 0 : 0.3;
        goTo(o.pos.x + cos(theta + dir * lead) * range, o.pos.z + sin(theta + dir * lead) * range);
        // Winded or facing a big wind-up in reach: guard it or back off, don't trade.
        if (low && d < reach + 2 && (wind || o.state === "attack")) { if (!me.exhausted) i.guard = true; i.mx = 0; i.mz = 0; return i; }
        // Commit to a swing only when it's open, or free and we've rested; then circle again.
        if (d < reach + 0.3 && facing && (open || (commit > 0 && !wind && !low))) {
          const closing = o.state === "free" && -(o.vel.x * dx + o.vel.z * dz) / d > WAIT.closing && -(dx * cos(o.yaw) + dz * sin(o.yaw)) / d > 0.6;
          if (!open && closing && rnd() < WAIT.chance) { commit = 0; rest = COMMIT.rest * 2; back = WAIT.back; punish = PUNISH; i.mx = -dx / d; i.mz = -dz / d; return i; }
          // Play the type chart: when the target shrugs off its heavy, the launcher may not be.
          if (typeMul(me.moves.launcher.field, o.c.fields) > typeMul(me.moves.heavy.field, o.c.fields) && rnd() < 0.3) i.up = true;
          rest = COMMIT.rest + Math.floor(rnd() * COMMIT.rest); commit = 0;
          if (jab) i.up = false;
          press(!jab && (i.up || open || rnd() < 0.5) ? "heavy" : "light"); return i;
        }
        // Bait: a swing that falls short, to draw its answer and punish the recovery.
        if (!open && !low && !wind && rest === 0 && d > reach + 0.4 && d < reach + 1.4 && facing && rnd() < 0.006) { rest = 40; press("light"); return i; }
        if (me.energy >= 100) { press("ultimate"); return i; }
        if (d > Math.min(6, inReach("beam") - 2) && d < inReach("beam") && facing && me.energy >= COST.beam && rnd() < 0.03) { press("big"); return i; }
        if (threat && d > 4 && rnd() < 0.5) { i.mx = 0; i.mz = 0; i.guard = true; }
        return i;
      }
    }
  }
}

/** Is `f` in the air because it chose to be? For the HUD and tests. */
export const airborne = (f: Fighter) => f.flying || !f.onGround;
