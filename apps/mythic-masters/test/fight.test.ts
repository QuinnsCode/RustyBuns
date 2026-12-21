import { describe, expect, test } from "bun:test";
import { play } from "../scripts/tune.ts";
import { creature, type Creature } from "../src/roster.ts";
import type { Field } from "../src/fields.ts";
import { BUFFER, CORNERED, COST, footprint, frames, HANG, IDLE, LUNGE, foeOf, newMatch, newTeamMatch, ORBIT, RED, step, swingOf, swingPhase, warning, type Area, type Fighter, type Input, type Match } from "../src/sim.ts";
import { bot } from "../src/bot.ts";
import { ledgeOff } from "../src/beasts.ts";
import { atLevel } from "../src/journey.ts";

// One of each archetype: a 6 kg hare, a winged devil, a spined tank and a branch-hurling bruiser.
const [skirmisher, flyer, tank, bruiser] = ["jackalope", "jersey-devil", "hodag", "agropelter"].map(creature) as [Creature, Creature, Creature, Creature];
const hold = (i: Partial<Input>): Input => ({ ...IDLE, ...i });
// Field kits (moves.ts KIT): the hare carries the gale kit (a narrow blade, a wall that fades), the squonk the tide one (Torrent, a charged column).
const hare = skirmisher, tide = creature("squonk");

describe("a match", () => {
  test("bot against bot plays out to a winner, and the same seed plays the same fight", () => {
    const a = play(skirmisher, tank, 3), b = play(skirmisher, tank, 3);
    expect(a.winner === 0 || a.winner === 1).toBe(true);
    expect(a.ko?.kind).toBe("ko");
    expect(b).toEqual(a);
  });
});

describe("two friends against a wild one (#3929)", () => {
  test("each bot fights the nearest foe, nobody's hits land on a teammate, and the fight runs till a whole team is out", () => {
    for (const seed of [1, 2, 3]) {
      const m = newTeamMatch([[hare, bruiser], [tank]]), bots = m.f.map((_, k) => bot(k, seed + k));
      const landed = [0, 0, 0], outs: number[] = [];
      while (!m.over) {
        step(m, bots.map((b) => b(m)));
        for (const e of m.events) {
          if (e.kind === "hit" && e.by !== e.on) { expect(m.f[e.by]!.team).not.toBe(m.f[e.on]!.team); landed[e.by]!++; }
          if (e.kind === "ko") outs.push(e.who);
        }
      }
      // Both friends got their hits in, and two on one, the friends win with someone still standing.
      expect([landed[0]! > 0, landed[1]! > 0, m.winner, m.f.some((f) => f.team === 0 && !f.down)]).toEqual([true, true, 0, true]);
    }
  });
  test("one friend knocked out leaves the fight, and the wild one turns on the other", () => {
    const m = newTeamMatch([[hare, bruiser], [tank]]), bots = m.f.map((_, k) => bot(k, 7 + k));
    m.f[0].hp = 0;
    step(m, bots.map((b) => b(m)));
    expect([m.over, m.events.find((e) => e.kind === "ko"), m.f[0].down, foeOf(m, 2)]).toEqual([false, { kind: "ko", who: 0, how: "hp" }, true, 1]);
    while (!m.over) step(m, bots.map((b) => b(m)));
    expect(m.f[0].hp).toBe(0); // out is out: nothing hit it again
  });
});

describe("the ledge", () => {
  /** The hare rising to the ring's lip from just below it, in `state`. */
  const rising = (state: "free" | "stun" = "free") => {
    const m = newMatch(skirmisher, tank), [me] = m.f;
    Object.assign(me, { pos: { x: -16.6, y: -0.6, z: 0 }, vel: { x: 0, y: 0.5, z: 0 }, onGround: false, state, stun: 30 });
    for (let t = 0; t < 10; t++) step(m, [IDLE, IDLE]);
    return { m, me };
  };

  test("a fighter that reaches the lip hangs on it facing the ring, safe at first, and climbs, rolls in or comes up swinging; one tumbling from a hit doesn't catch it", () => {
    expect(rising("stun").me.state).not.toBe("ledge");
    for (const [press, want, off] of [["up", "free", "climb"], ["dash", "free", "roll"], ["light", "attack", "swing"]] as const) {
      const { m, me } = rising();
      expect([me.state, me.invuln > 0, Math.abs(me.yaw) < 0.01]).toEqual(["ledge", true, true]);
      step(m, [hold({ [press]: true }), IDLE]);
      // the puppet tells the three ways off apart by what the sim left behind
      expect([me.state, me.onGround, Math.hypot(me.pos.x, me.pos.z) < 16, ledgeOff(me)]).toEqual([want, true, true, off]);
    }
    // The roll comes in further than the climb.
    const climb = rising(), roll = rising();
    step(climb.m, [hold({ up: true }), IDLE]); step(roll.m, [hold({ dash: true }), IDLE]);
    expect(Math.hypot(roll.me.pos.x, roll.me.pos.z)).toBeLessThan(Math.hypot(climb.me.pos.x, climb.me.pos.z) - 2);
  });

  test("hang too long and you drop; the second grab before you've stood again isn't safe", () => {
    const { m, me } = rising();
    for (let t = 0; t < HANG.max + 2; t++) step(m, [IDLE, IDLE]);
    expect(me.state).not.toBe("ledge");
    Object.assign(me, { pos: { x: -16.6, y: -0.6, z: 0 }, vel: { x: 0, y: 0.5, z: 0 }, drop: 0, invuln: 0 });
    for (let t = 0; t < 10; t++) step(m, [IDLE, IDLE]);
    expect([me.state, me.invuln]).toEqual(["ledge", 0]);
  });

  test("a heavy from the lip on someone hanging there spikes them down and off", () => {
    const { m, me } = rising(), them = m.f[1];
    for (let t = 0; t < HANG.safe + 2; t++) step(m, [IDLE, IDLE]); // the safe frames run out
    Object.assign(them, { pos: { x: -16 + them.b.radius + 0.4, y: 0, z: 0 }, yaw: Math.PI, spin: 0 });
    let spiked = false;
    step(m, [IDLE, hold({ heavy: true })]);
    for (let t = 0; t < 4 * 60 && !m.over; t++) { step(m, [IDLE, IDLE]); spiked ||= m.events.some((e) => e.kind === "hit" && e.spike); }
    expect(spiked).toBe(true);
    expect(m.winner).toBe(1);
    expect(me.pos.y).toBeLessThan(-5);
  });
});

describe("nothing hides in the air", () => {
  test("every flyer has to land, the heavy ones sooner, and can't take off again until its wings rest; the Mothman soars", () => {
    // Jump, take off, hold altitude: seconds aloft, and whether a take-off straight after landing gets airborne.
    const aloft = (id: string) => {
      const m = newMatch(creature(id), skirmisher), [me] = m.f;
      for (let t = 0; t < 20; t++) step(m, [hold({ up: t < 12 }), IDLE]); // jump, held for the full height
      step(m, [hold({ up: true }), IDLE]);         // take off
      expect(me.flying).toBe(true);
      let t = 0;
      for (; t < 60 * 20 && !me.onGround; t++) step(m, [hold({ up: t % 2 === 0 }), IDLE]);
      const again = () => { for (let k = 0; k < 20; k++) step(m, [hold({ up: k < 12 }), IDLE]); step(m, [hold({ up: true }), IDLE]); return me.flying; };
      return { seconds: t / 60, landed: me.onGround, refly: me.onGround && again() };
    };
    const light = aloft("wolpertinger"), heavy = aloft("roc"), moth = aloft("mothman");
    expect(light.landed && heavy.landed).toBe(true);
    expect(heavy.seconds).toBeLessThan(light.seconds * 0.6);
    expect(light.refly || heavy.refly).toBe(false);
    expect(moth.landed).toBe(false);
  });

  test("a grounded fighter's launcher reaches a flyer hovering overhead and knocks it out of the air", () => {
    const m = newMatch(skirmisher, flyer);
    const [me, it] = m.f;
    Object.assign(it, { flying: true, onGround: false, pos: { x: me.pos.x + 1.2, y: 2.3, z: 0 } });
    step(m, [hold({ up: true, heavy: true }), hold({ up: true })]);
    let hit = false;
    for (let t = 0; t < 40; t++) { step(m, [IDLE, IDLE]); hit ||= m.events.some((e) => e.kind === "hit" && e.by === 0); }
    expect(hit).toBe(true);
    expect(it.flying).toBe(false);
  });

  test("a flyer's dive lands on the fighter below and bounces back up; guarded, it does a fifth", () => {
    const dive = (guard: boolean) => {
      const m = newMatch(flyer, tank);
      const [me, it] = m.f;
      Object.assign(me, { flying: true, onGround: false, pos: { x: it.pos.x - 3, y: 4, z: 0 }, yaw: 0 });
      step(m, [hold({ heavy: true, down: true }), hold({ guard })]);
      let damage = 0;
      for (let t = 0; t < 40 && !damage; t++) { step(m, [IDLE, hold({ guard })]); for (const e of m.events) if (e.kind === "hit" && e.by === 0) damage = e.damage; }
      return { damage, rising: me.vel.y > 0 && !me.onGround };
    };
    const open = dive(false), guarded = dive(true);
    expect(open.damage).toBeGreaterThan(10);
    expect(open.rising).toBe(true);
    expect(guarded.damage).toBeCloseTo(open.damage * 0.2, 1);
  });

  test("a flyer's swing on the wing lands only once it is down at the target's chest, not from overhead", () => {
    const swing = (share: number) => {
      const m = newMatch(flyer, tank);
      const [me, it] = m.f;
      Object.assign(me, { flying: true, onGround: false, pos: { x: it.pos.x - it.b.radius - me.b.radius - 0.5, y: it.b.height * share, z: 0 }, yaw: 0 });
      step(m, [hold({ heavy: true }), IDLE]);
      let hit = false;
      for (let t = 0; t < 60 && !hit; t++) { step(m, [IDLE, IDLE]); hit = m.events.some((e) => e.kind === "hit" && e.by === 0); }
      return hit;
    };
    expect(swing(0.3)).toBe(true);
    expect(swing(1)).toBe(false);
  });
});

describe("fields leave marks", () => {
  // A hit of the given field, landed on a standing target right in front.
  const struck = (field: Field) => {
    const m = newMatch(skirmisher, tank), [me, it] = m.f;
    me.moves.light = { ...me.moves.light, field };
    Object.assign(it, { pos: { x: me.pos.x + 1.2, y: 0, z: 0 }, yaw: Math.PI });
    step(m, [hold({ light: true }), IDLE]);
    for (let t = 0; t < 12 && !m.events.some((e) => e.kind === "hit"); t++) step(m, [IDLE, IDLE]);
    return it;
  };
  test.each([
    ["ember burns", "ember" as Field, (it: Fighter) => it.marks.dot > 0 && it.marks.dotField === "ember"],
    ["venom poisons", "venom" as Field, (it: Fighter) => it.marks.dot > 0 && it.marks.dotField === "venom"],
    ["frost chills", "frost" as Field, (it: Fighter) => it.marks.chill > 0],
    ["grove roots", "grove" as Field, (it: Fighter) => it.marks.root > 0],
  ])("%s", (_name, field, check) => expect(check(struck(field))).toBe(true));

  test("a rooted fighter can't jump, and a burn keeps hurting after the hit", () => {
    const m = newMatch(tank, skirmisher), [rooted, burning] = m.f;
    rooted.marks.root = 30;
    burning.marks = { dot: 60, dotPer: 0.2, dotField: "ember", chill: 0, root: 0 };
    step(m, [hold({ up: true }), IDLE]);
    for (let t = 0; t < 59; t++) step(m, [IDLE, IDLE]);
    expect(rooted.pos.y).toBe(0);
    expect(burning.hp).toBeCloseTo(burning.b.hp - 12, 5);
  });
});

describe("weighty attacks", () => {
  test("a heavy swing spends stamina, can't be cancelled by another button, and leaves you in recovery", () => {
    const m = newMatch(tank, bruiser);
    m.f[1].pos.x = 14; // out of reach, so nothing lands
    const before = m.f[0].stamina;
    step(m, [hold({ heavy: true }), IDLE]);
    expect(m.f[0].state).toBe("attack");
    expect(m.f[0].stamina).toBeLessThan(before);
    const total = swingOf(m.f[0]);
    expect(total.startup).toBeGreaterThan(frames(m.f[0].moves.light).startup * 2);
    // Mashing light, dash and guard mid-swing changes nothing.
    for (let t = 1; t < total.startup + total.active + total.recovery - 1; t++) {
      step(m, [hold({ light: t % 2 === 0, dash: t % 3 === 0, guard: true }), IDLE]);
      expect(m.f[0].state).toBe("attack");
      expect(m.f[0].act?.move.slot).toBe("heavy");
    }
    step(m, [IDLE, IDLE]);
    expect(m.f[0].state).toBe("free");
  });

  test("swinging dry still swings, but recovers 50% slower", () => {
    const m = newMatch(tank, bruiser);
    m.f[0].stamina = 0.01;
    step(m, [hold({ heavy: true }), IDLE]);
    expect(m.f[0].state).toBe("attack");
    expect(m.f[0].exhausted).toBe(true);
    expect(m.f[0].act?.tired).toBe(true);
    expect(frames(m.f[0].moves.heavy, true).recovery).toBeGreaterThan(frames(m.f[0].moves.heavy).recovery * 1.4);
  });

  test("a heavy blow on a worn body drives it back along the ground, a short hop and a skid, not a floating arc", () => {
    const m = newMatch(bruiser, tank), [me, it] = m.f;
    Object.assign(me, { pos: { x: 0, y: 0, z: 0 }, yaw: 0 });
    Object.assign(it, { pos: { x: 2.6, y: 0, z: 0 }, yaw: Math.PI, launch: 60 }); // a few hits in, so the blow carries
    let peak = 0, air = 0, from = 0;
    for (let t = 0; t < 120 && !(from && it.state !== "stun"); t++) {
      step(m, [hold({ heavy: t < 2 }), IDLE]);
      if (!from && it.state === "stun") from = it.pos.x;
      if (from) { peak = Math.max(peak, it.pos.y); air += it.onGround ? 0 : 1; }
    }
    expect(from).toBeGreaterThan(0);
    expect(peak).toBeLessThan(0.2); // was 0.4 m, 0.37 s in the air
    expect(air).toBeLessThan(0.25 * 60);
    expect(it.pos.x - from).toBeGreaterThan(1.2);
  });

  test("a light jab on a fresh body skids it back most of a body length, so the two part instead of standing head to head", () => {
    const m = newMatch(skirmisher, bruiser), [me, it] = m.f;
    Object.assign(me, { pos: { x: 0, y: 0, z: 0 }, yaw: 0 });
    Object.assign(it, { pos: { x: me.b.radius + it.b.radius + 0.1, y: 0, z: 0 }, yaw: Math.PI });
    let from = 0, at = -1;
    for (let t = 0; t < 60 && (at < 0 || t - at < 15); t++) {
      step(m, [hold({ light: t < 2 }), IDLE]);
      if (at < 0 && it.state === "stun") { at = t; from = it.pos.x; }
    }
    expect(at).toBeGreaterThan(0);
    expect(it.pos.x - from).toBeGreaterThan(0.8 * 2 * it.b.radius); // was 0.57 m of a 1.52 m body
  });

  // The target slips 70 degrees round the swinger at tick `at` (a sidestep, without the walk): early in the wind-up the
  // swing turns to follow and lands, past its lock it goes where it was pointed and whiffs.
  test.each([["early, the swing follows", 2, true], ["past the lock, it whiffs", 20, false]] as const)("a sidestep %s", (_name, at, lands) => {
    const m = newMatch(bruiser, tank), [me, it] = m.f, gap = 2.6;
    Object.assign(me, { pos: { x: 0, y: 0, z: 0 }, yaw: 0 });
    Object.assign(it, { pos: { x: gap, y: 0, z: 0 }, yaw: Math.PI });
    let hit = false;
    for (let t = 0; t < 70; t++) {
      if (t === at) it.pos = { x: gap * Math.cos(1.2), y: 0, z: gap * Math.sin(1.2) };
      step(m, [hold({ heavy: t < 2 }), IDLE]);
      hit ||= m.events.some((e) => e.kind === "hit" && e.on === 1);
    }
    expect(at < Math.round(frames(me.moves.heavy).startup * LUNGE.lock)).toBe(lands);
    expect(hit).toBe(lands);
  });
});

describe("squaring up", () => {
  /** Holds sideways round the other fighter for `ticks`; how far round it went (radians). */
  function circle(me: Creature, them: Creature, ticks: number) {
    const m = newMatch(me, them), [f, o] = m.f;
    f.pos.x = o.pos.x - (f.b.radius + o.b.radius + 2); // at arm's length, where circling is the dance it's meant to stop
    for (let t = 0; t < 30; t++) step(m, [IDLE, IDLE]);
    const bearing = () => Math.atan2(f.pos.z - o.pos.z, f.pos.x - o.pos.x), b0 = bearing();
    let went = 0, prev = b0;
    for (let t = 0; t < ticks; t++) {
      const a = Math.atan2(o.pos.z - f.pos.z, o.pos.x - f.pos.x) + Math.PI / 2;
      step(m, [hold({ mx: Math.cos(a), mz: Math.sin(a) }), IDLE]);
      went += Math.atan2(Math.sin(bearing() - prev), Math.cos(bearing() - prev)); prev = bearing();
    }
    return { m, f, went: Math.abs(went) };
  }

  test("a small quick body circles far faster than a big slow one, and both are slower sideways than straight", () => {
    const quick = circle(skirmisher, tank, 120), slow = circle(tank, skirmisher, 120);
    expect(quick.went).toBeGreaterThan(slow.went * 2.5);
    expect(quick.f.b.lateral).toBeLessThan(1);
    expect(slow.f.b.lateral).toBeLessThan(0.5);
  });

  test("keep circling and it costs pace and stamina; stand and square up and the cost goes away", () => {
    const { m, f } = circle(skirmisher, tank, 5 * 60);
    expect(Math.abs(f.orbit)).toBeGreaterThan(ORBIT.free);
    expect(f.stamina).toBeLessThan(f.b.stamina * 0.8);
    for (let t = 0; t < 8 * 60; t++) step(m, [IDLE, IDLE]);
    expect(Math.abs(f.orbit)).toBe(0);
    expect(f.stamina).toBe(f.b.stamina);
  });

  test("turning has momentum: a big body takes longer to face back round than a quick one", () => {
    const flipTime = (me: Creature) => {
      const m = newMatch(me, tank), f = m.f[0];
      f.yaw = Math.PI; // back to them
      let t = 0;
      for (; t < 240 && Math.abs(Math.atan2(Math.sin(f.yaw), Math.cos(f.yaw))) > 0.2; t++) step(m, [IDLE, IDLE]);
      return t;
    };
    expect(flipTime(tank)).toBeGreaterThan(flipTime(skirmisher) * 2);
  });
});

describe("the fencing step", () => {
  type Dash = "side" | "back";
  /** `them` walks straight at the hare (or stands: `act`), which starts 2 m clear and dashes square across the line between
   * them, left and right in turn (or straight back), once every 15 ticks; how far each dash carried it. */
  function steps(them: Creature, dirs: Dash[], act: (m: Match) => Input = chase) {
    const m = newMatch(hare, them), [f, o] = m.f;
    f.pos.x = o.pos.x - (f.b.radius + o.b.radius + 2);
    const out: number[] = [];
    let s = 1;
    for (const d of dirs) {
      const at = { x: f.pos.x, z: f.pos.z }, a = Math.atan2(o.pos.z - f.pos.z, o.pos.x - f.pos.x);
      if (d === "side") s = -s;
      step(m, [hold(d === "side" ? { mx: -Math.sin(a) * s, mz: Math.cos(a) * s, dash: true } : { mx: -Math.cos(a), mz: -Math.sin(a), dash: true }), act(m)]);
      for (let k = 0; k < 14; k++) step(m, [IDLE, act(m)]);
      out.push(Math.hypot(f.pos.x - at.x, f.pos.z - at.z));
    }
    return { m, f, o, out };
  }
  function chase(m: Match): Input {
    const [f, o] = m.f, a = Math.atan2(f.pos.z - o.pos.z, f.pos.x - o.pos.x);
    return hold({ mx: Math.cos(a), mz: Math.sin(a) });
  }

  test("each sidestep chained onto the last carries less; rested, it carries whole again; a dash straight back never fades", () => {
    const { m, f, o, out } = steps(tank, ["side", "side", "side"]);
    expect(out[1]!).toBeLessThan(out[0]! * 0.8);
    expect(out[2]!).toBeLessThan(out[1]! * 0.85);
    for (let k = 0; k < 4 * 60; k++) step(m, [IDLE, IDLE]);
    const at = { ...f.pos }, a = Math.atan2(o.pos.z - f.pos.z, o.pos.x - f.pos.x);
    step(m, [hold({ mx: Math.sin(a), mz: -Math.cos(a), dash: true }), IDLE]);
    for (let k = 0; k < 14; k++) step(m, [IDLE, IDLE]);
    expect(Math.hypot(f.pos.x - at.x, f.pos.z - at.z)).toBeCloseTo(out[0]!, 1);
    expect(steps(tank, ["side", "side", "back"]).out[2]).toBeCloseTo(out[0]!, 1);
  });

  test("the pursuer walking straight in gains on a foe who keeps sidestepping, and a heavy at it keeps turning to follow", () => {
    // The tank walks in while the hare steps aside or backs off: it is quicker on the stepping one.
    const pace = (dirs: Dash[]) => { const { o } = steps(tank, dirs); return Math.hypot(o.vel.x, o.vel.z); };
    expect(pace(["side", "side", "side"])).toBeGreaterThan(pace(["back", "back", "back"]) * 1.1);
    // The bruiser winds up a heavy right after the hare's steps: against a hare that kept stepping it tracks longer.
    const tracking = (dirs: Dash[]) => {
      const { m, f, o } = steps(bruiser, dirs);
      let n = 0;
      step(m, [IDLE, hold({ heavy: true })]);
      for (let k = 0; k < frames(o.moves.heavy).startup; k++) { if (swingPhase(o, f) === "tracking") n++; step(m, [IDLE, IDLE]); }
      return n;
    };
    expect(tracking(["side", "side", "side"])).toBeGreaterThan(tracking(["back", "back", "back"]) + 4);
  });
});

describe("red health", () => {
  /** The tank lands a light on the hare standing in front of it. */
  function jab(m: ReturnType<typeof newMatch>) {
    m.f[1].pos = { x: m.f[0].pos.x + m.f[0].b.radius + m.f[1].b.radius + 0.3, y: 0, z: 0 }; m.f[1].vel = { x: 0, y: 0, z: 0 }; m.f[0].yaw = 0; m.f[0].spin = 0;
    const before = m.f[1].hp;
    step(m, [hold({ light: true }), IDLE]);
    for (let t = 0; t < 40 && m.f[1].hp === before; t++) step(m, [IDLE, IDLE]);
    for (let t = 0; t < 40 && m.f[0].state !== "free"; t++) step(m, [IDLE, IDLE]);
  }
  const close = () => newMatch(tank, skirmisher);

  test("part of a hit comes back if you get clear, and a second hit soon after makes it real", () => {
    const m = close(), f = m.f[1];
    jab(m);
    const lost = f.b.hp - f.hp;
    expect(f.red).toBeCloseTo(lost * RED.share, 5);
    for (let t = 0; t < RED.wait + 5 * 60; t++) step(m, [IDLE, IDLE]);
    expect(f.hp).toBeCloseTo(f.b.hp - lost * (1 - RED.share), 5);

    const n = close(), g = n.f[1];
    jab(n);
    const first = g.b.hp - g.hp;
    jab(n);
    const after = g.b.hp - g.hp;
    expect(after).toBeGreaterThan(first * 1.5);
    for (let t = 0; t < RED.wait + 10 * 60; t++) step(n, [IDLE, IDLE]);
    // Only the second hit's red came back; the first one's turned real.
    expect(g.b.hp - g.hp).toBeGreaterThan(after * (1 - RED.share) + 0.5);
  });
});

describe("the bruiser bot", () => {
  test("swings at a target caught in its recovery, and otherwise keeps moving around it", () => {
    const m = newMatch(bruiser, tank), me = bot(0, 1);
    const reach = m.f[0].b.radius + m.f[1].b.radius + 1;
    m.f[0].pos = { x: 0, y: 0, z: 0 }; m.f[1].pos = { x: reach, y: 0, z: 0 }; m.f[0].yaw = 0;
    m.f[1].state = "attack"; m.f[1].act = { move: m.f[1].moves.heavy, hit: false, dive: false };
    m.f[1].t = 999; // well into its recovery
    let swung = false;
    for (let k = 0; k < 6; k++) { const i = me(m); swung ||= i.heavy || i.light; }
    expect(swung).toBe(true);

    const free = newMatch(bruiser, tank), b = bot(0, 2), bearing = () => Math.atan2(free.f[0].pos.z - free.f[1].pos.z, free.f[0].pos.x - free.f[1].pos.x);
    free.f[0].pos = { x: -8, y: 0, z: 0 }; free.f[1].pos = { x: 0, y: 0, z: 0 };
    for (let k = 0; k < 60 && free.f[0].state !== "attack"; k++) step(free, [b(free), IDLE]);
    expect(Math.abs(bearing() - Math.PI)).toBeGreaterThan(0.01);
  });

  test("follows through: a heavy that lands keeps it walking through the recovery, a whiff plants it", () => {
    // How far it moves over its heavy's recovery, the target standing in reach or well out of it.
    const walked = (gap: number) => {
      const m = newMatch(bruiser, tank), me = bot(0, 1), f = m.f[0], fr = frames(f.moves.heavy);
      f.pos = { x: 0, y: 0, z: 0 }; f.yaw = 0; m.f[1].pos = { x: f.b.radius + m.f[1].b.radius + gap, y: 0, z: 0 };
      step(m, [hold({ heavy: true }), IDLE]);
      while (f.state === "attack" && f.t < fr.startup + fr.active) step(m, [IDLE, IDLE]);
      const from = { ...f.pos }, landed = !!f.act?.hit;
      let rest = 0;
      while (f.state === "attack") { step(m, [me(m), IDLE]); rest++; }
      return { landed, rest, pace: Math.hypot(f.pos.x - from.x, f.pos.z - from.z) / rest };
    };
    const hit = walked(0.5), whiff = walked(8);
    expect(hit.landed).toBe(true);
    expect(whiff.landed).toBe(false);
    expect(hit.pace).toBeGreaterThan(whiff.pace * 3);
    expect(hit.rest).toBeLessThan(whiff.rest / 2); // and it is up again well before a whiff would be
  });

  test("reels: struck by a heavy, it backs out once the stun wears off instead of walking straight back in to swing", () => {
    // The bruiser stands still until the tank's heavy lands (its bot sees every tick but isn't played), then its bot
    // plays the stun and its first 0.4 s free; the hitter stands where its heavy left it.
    const m = newMatch(bruiser, tank), me = bot(0, 1), [f, o] = m.f;
    f.pos = { x: 0, y: 0, z: 0 }; f.yaw = 0; o.pos = { x: f.b.radius + o.b.radius + 0.5, y: 0, z: 0 }; o.yaw = Math.PI;
    step(m, [IDLE, hold({ heavy: true })]);
    while (f.state !== "stun" && m.tick < 120) { me(m); step(m, [IDLE, IDLE]); }
    expect(f.state).toBe("stun");
    while (f.state === "stun") step(m, [me(m), IDLE]);
    const gap = () => Math.hypot(f.pos.x - o.pos.x, f.pos.z - o.pos.z), from = gap();
    let swung = false;
    for (let t = 0; t < 24; t++) { step(m, [me(m), IDLE]); swung ||= f.state === "attack"; }
    expect(gap()).toBeGreaterThan(from + 0.5);
    expect(swung).toBe(false);
  });
});

describe("the skirmisher bot", () => {
  test("hits and runs: two skirmishers don't plant and trade lights at contact (#5226 round 9)", () => {
    // Before: lights traded on one spot in runs of 8 and more, and at contact both stood still nearly half the time.
    const [a, b] = ["wampus-cat", "black-shuck"].map(creature) as [Creature, Creature];
    let longest = 0, near = 0, still = 0;
    for (let s = 1; s <= 6; s++) {
      const m = newMatch(a, b), bots = [bot(0, s), bot(1, s * 7 + 1)];
      const run = [0, 0], from = [{ x: 0, z: 0 }, { x: 0, z: 0 }], was = ["", ""];
      while (!m.over) {
        step(m, [bots[0]!(m), bots[1]!(m)]);
        const [p, q] = m.f;
        if (Math.hypot(p.pos.x - q.pos.x, p.pos.z - q.pos.z) < 3.2) {
          near++;
          if (m.f.every((f) => Math.hypot(f.vel.x, f.vel.z) < 0.4)) still++;
        }
        m.f.forEach((f, k) => {
          const now = f.state === "attack" ? f.act?.move.slot ?? "" : f.state;
          if (now === "light" && was[k] !== "light") {
            run[k] = Math.hypot(f.pos.x - from[k]!.x, f.pos.z - from[k]!.z) < 0.8 ? run[k]! + 1 : 1;
            from[k] = { x: f.pos.x, z: f.pos.z };
            longest = Math.max(longest, run[k]!);
          }
          was[k] = now;
        });
      }
    }
    expect(longest).toBeLessThan(7);
    expect(still / near).toBeLessThan(0.2);
  });
});

describe("tight like a platform fighter", () => {
  test("a press made in a heavy's recovery goes off on the first free frame", () => {
    const m = newMatch(tank, bruiser), [me] = m.f;
    m.f[1].pos.x = 14;
    step(m, [hold({ heavy: true }), IDLE]);
    const fr = frames(me.moves.heavy), end = fr.startup + fr.active + fr.recovery;
    for (let t = 1; t < end - 3; t++) step(m, [IDLE, IDLE]);
    step(m, [hold({ light: true }), IDLE]); // a few frames early: kept, not lost
    let swung = -1;
    for (let t = 0; t < BUFFER && swung < 0; t++) { step(m, [IDLE, IDLE]); if (me.act?.move.slot === "light") swung = t; }
    expect(swung).toBeGreaterThanOrEqual(0);
  });

  test("a tapped jump is a short hop, a held one goes higher, and guard in the air brings you down sooner", () => {
    const flight = (input: (t: number) => Partial<Input>) => {
      const m = newMatch(bruiser, tank), [me] = m.f;
      let peak = 0, t = 0;
      do { step(m, [hold(input(t)), IDLE]); peak = Math.max(peak, me.pos.y); t++; } while (!me.onGround && t < 200);
      return { peak, frames: t };
    };
    const tap = flight((t) => ({ up: t === 0 })), full = flight(() => ({ up: true })), drop = flight((t) => ({ up: t < 40, guard: t >= 20 }));
    expect(full.peak).toBeGreaterThan(tap.peak * 1.5);
    expect(drop.frames).toBeLessThan(full.frames);
  });

  test("a light that lands can be pressed again before its recovery ends: a jab string", () => {
    const m = newMatch(skirmisher, tank), [me, it] = m.f;
    Object.assign(it, { pos: { x: me.pos.x + 1.2, y: 0, z: 0 }, yaw: Math.PI });
    step(m, [hold({ light: true }), IDLE]);
    const fr = frames(me.moves.light);
    for (let t = 1; t < fr.startup + fr.active; t++) step(m, [IDLE, IDLE]);
    expect(me.act?.hit).toBe(true);
    step(m, [hold({ light: true }), IDLE]);
    expect(me.t).toBeLessThan(fr.startup); // a fresh swing, not the old one's recovery
  });
});

describe("ranged moves are shapes on the ground", () => {
  // The caster fires from the left at a target on its right; `dodge` is what the target holds from the press on.
  // Returns who took a hit from the move.
  const fire = (caster: Creature, slot: "special" | "big" | "ultimate", gap: number, dodge: Partial<Input>) => {
    const m = newMatch(caster, skirmisher), [me, it] = m.f;
    Object.assign(me, { pos: { x: -gap / 2, y: 0, z: 0 }, yaw: 0, energy: 100 });
    Object.assign(it, { pos: { x: gap / 2, y: 0, z: 0 }, yaw: Math.PI });
    const struck = new Set<number>();
    step(m, [hold({ [slot]: true }), hold(dodge)]);
    for (let t = 0; t < 150; t++) { step(m, [IDLE, hold(dodge)]); for (const e of m.events) if (e.kind === "hit") struck.add(e.on); }
    return [...struck].sort();
  };
  test.each([
    // A narrow column (the field special) goes where they stood at the press: standing still is hit, a sidestep isn't.
    ["a column hits a target that stands", hare, "special", 8, {}, [1]],
    ["a sidestep dodges a narrow column", hare, "special", 8, { mz: 1 }, []],
    // The gale kit: its special is a narrow blade, its big a wide wall that travels out, so the same sidestep is caught.
    ["a gale wall catches the sidestep its blade misses", hare, "big", 6, { mz: 1 }, [1]],
    // A lobbed blast lands on the spot they stood when it left: stepping back out of the ring leaves it.
    ["a blast lands on a target that stands", bruiser, "ultimate", 8, {}, [1]],
    ["a step back leaves a blast", bruiser, "ultimate", 8, { mx: 1 }, []],
    // Your own blast catches you too when you stand where it lands.
    ["a blast lobbed at close range catches its caster too", bruiser, "ultimate", 2, {}, [0, 1]],
  ] as const)("%s", (_name, caster, slot, gap, dodge, hurt) => expect(fire(caster, slot, gap, dodge)).toEqual([...hurt]));

  // The page paints the warning on the ground (fx.ts warn): it has to be the shape that goes off, where it goes off.
  const inside = (pts: [number, number][], x: number, z: number) => {
    let n = false;
    for (let i = 0, j = pts.length - 1; i < pts.length; j = i++) {
      const [xi, zi] = pts[i]!, [xj, zj] = pts[j]!;
      if (zi > z !== zj > z && x < ((xj - xi) * (z - zi)) / (zj - zi) + xi) n = !n;
    }
    return n;
  };
  test.each([
    ["a column", hare, "special"],
    ["a lobbed blast", bruiser, "ultimate"],
  ] as const)("through its wind-up %s paints where it will land, and goes off just there", (_name, caster, slot) => {
    const m = newMatch(caster, skirmisher), [me, it] = m.f;
    Object.assign(me, { pos: { x: -4, y: 0, z: 0 }, yaw: 0, energy: 100 });
    Object.assign(it, { pos: { x: 4, y: 0, z: 0 }, yaw: Math.PI });
    step(m, [hold({ [slot]: true }), IDLE]);
    let warned: Area | null = null;
    for (let t = 0; t < 150 && !m.areas.length; t++) { warned = warning(m, 0) ?? warned; step(m, [IDLE, IDLE]); }
    expect(warned).not.toBeNull();
    expect(warning(m, 1)).toBeNull(); // the one standing still warns of nothing
    const fired = m.areas[0]!;
    expect(fired.d).toEqual(warned!.d);
    expect(Math.hypot(fired.at.x - warned!.at.x, fired.at.z - warned!.at.z)).toBeLessThan(0.05);
    expect(inside(footprint(warned!), it.pos.x, it.pos.z)).toBe(true);
    expect(inside(footprint(warned!), it.pos.x, it.pos.z + 6)).toBe(false); // a long step to the side is out of it
  });

  // ATTACKS.md step 5: the bot reads that warning and steps out of it, sideways from a lane, outward from a ring.
  test.each([
    ["a column", hare, "special", skirmisher, 6], // quick and narrow: a light one sidesteps it, a slow tank is often still in it
    ["a stream's cone", creature("chupacabra"), "big", skirmisher, 3], // venom's Miasma Stream, held
    ["a lobbed blast", bruiser, "ultimate", tank, 6],
  ] as const)("a bot steps out of %s it sees painted under it, where one standing still is hit", (_name, caster, slot, target, gap) => {
    const struck = (seed: number | null) => {
      const m = newMatch(caster, target), [me, it] = m.f, b = seed === null ? () => IDLE : bot(1, seed);
      Object.assign(me, { pos: { x: -gap / 2, y: 0, z: 0 }, yaw: 0, energy: 100 });
      Object.assign(it, { pos: { x: gap / 2, y: 0, z: 0 }, yaw: Math.PI });
      for (let t = 0; t < 150; t++) { step(m, [hold({ [slot]: t < 90 }), b(m)]); if (m.events.some((e) => e.kind === "hit" && e.on === 1)) return true; }
      return false;
    };
    expect(struck(null)).toBe(true);
    expect([1, 2, 3, 4, 5].filter(struck).length).toBeLessThanOrEqual(1);
  });
});

describe("tempo: charges, streams and fades", () => {
  // The caster stands on the left facing a target `gap` m away that stands still; `press(t)` is what the caster holds
  // on tick t. Returns the hits the target took and the caster.
  const play = (caster: Creature, gap: number, press: (t: number) => Partial<Input>, ticks = 240) => {
    const m = newMatch(caster, tank), [me, it] = m.f;
    Object.assign(me, { pos: { x: -gap / 2, y: 0, z: 0 }, yaw: 0, energy: 100 });
    Object.assign(it, { pos: { x: gap / 2, y: 0, z: 0 }, yaw: Math.PI });
    const hits: number[] = [];
    for (let t = 0; t < ticks; t++) { step(m, [hold(press(t)), IDLE]); for (const e of m.events) if (e.kind === "hit" && e.on === 1) hits.push(e.damage); }
    return { hits, me };
  };

  test("a held strong waits at the end of its wind-up and lands harder than a tap", () => {
    const tap = play(bruiser, 2.6, (t) => ({ heavy: t < 2 })), full = play(bruiser, 2.6, (t) => ({ heavy: t < 90 }));
    expect(tap.hits).toHaveLength(1);
    expect(full.hits).toHaveLength(1);
    expect(full.hits[0]!).toBeGreaterThan(tap.hits[0]! * 1.3);
  });

  test("the Big button fires the beam slot; a full charge reaches a target a tap falls short of, and pays on release", () => {
    const tap = play(tide, 17, (t) => ({ big: t < 2 })), full = play(tide, 17, (t) => ({ big: t < 120 }));
    expect(tap.hits).toEqual([]);
    expect(full.hits).toHaveLength(1);
    expect(play(tide, 17, () => ({ big: true }), 60).me.energy).toBe(100); // still charging: nothing paid yet
    // Special no longer turns into the beam when you move at them.
    const special = play(bruiser, 6, (t) => ({ special: t < 2, mx: 1 }), 60);
    expect(special.me.energy).toBeGreaterThan(100 - COST.beam); // paid the special's 15, not the beam's 35
  });

  test("a breath held keeps pouring and hitting, roaring up and draining energy; let go and it stops", () => {
    const short = play(tank, 5, (t) => ({ big: t < 2 })), long = play(tank, 5, (t) => ({ big: t < 200 }));
    expect(long.hits.length).toBeGreaterThan(short.hits.length + 4);
    expect(long.hits.at(-1)!).toBeGreaterThan(long.hits[0]!); // it roars up
    expect(long.me.energy).toBeLessThan(short.me.energy);
  });

  test("a fade (the wild Roar) lands its big hit first, then weaker ones until it sputters out", () => {
    const { hits } = play(bruiser, 4, (t) => ({ big: t < 2 }));
    expect(hits.length).toBeGreaterThan(2);
    expect(Math.max(...hits.slice(1))).toBeLessThan(hits[0]! * 0.6);
  });

  test("cornered: the same swing from a fighter behind on health hits harder, up to a cap; not from one ahead, or one levels down (#3501)", () => {
    const swing = (mine: number, theirs: number, me0 = bruiser) => {
      const m = newMatch(me0, tank), [me, it] = m.f;
      Object.assign(me, { pos: { x: -1.3, y: 0, z: 0 }, yaw: 0, hp: me.b.hp * mine });
      Object.assign(it, { pos: { x: 1.3, y: 0, z: 0 }, yaw: Math.PI, hp: it.b.hp * theirs });
      for (let t = 0; t < 90; t++) { step(m, [hold({ heavy: t < 2 }), IDLE]); for (const e of m.events) if (e.kind === "hit" && e.on === 1) return e.damage; }
      return 0;
    };
    const even = swing(1, 1);
    expect(even).toBeGreaterThan(0);
    expect(swing(0.95, 1)).toBeCloseTo(even * (1 + CORNERED.per * 0.05), 1);
    expect(swing(0.4, 1)).toBeCloseTo(even * (1 + CORNERED.cap), 1); // the cap
    expect(swing(1, 0.6)).toBeCloseTo(even, 1);
    const low = atLevel(bruiser, 5);
    expect(swing(0.6, 1, low)).toBeCloseTo(swing(1, 1, low), 1);
  });

  test("where the target stands decides the damage: a column hits harder close than at its tip", () => {
    const near = play(hare, 3, (t) => ({ special: t < 2 }), 90), far = play(hare, 10, (t) => ({ special: t < 2 }), 90);
    expect(near.hits[0]!).toBeGreaterThan(far.hits[0]! * 1.15);
  });
});
