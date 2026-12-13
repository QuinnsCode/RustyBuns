# Game feel and trust: what to check before you call a game good

Read this when you build, judge or climb a game. It has two parts. **Trust** says how to stop a bug or slop pattern for good. **Words** is a shared list of terms for game feel, so a judge, a brief and a fix all use the same names.

These ideas come from Lauren Tan's talks on working with coding agents, and from a list of game-design terms. We keep the core ideas and drop the swarm. "Spawn 5 versions and keep one" and "10,000 bots" cost far more than they find. Here the same idea is a few seeded runs on one machine.

## Trust before swarm

1. **Fix a mistake at the strongest layer you can.** Strongest first: make it impossible in types, data or API. Next a lint or CI check. Then a test. Only then a line of prose (AGENTS.md, a README, a skill). Prose is followed most of the time, not all of the time. If a review comment comes up twice, the fix belongs one layer up.
2. **Agents copy what they find.** A workaround left in the code is a template for the next agent. Delete the debt in the same PR, or the next worker copies it. Keep one paved road per pattern, so nobody has to guess.
3. **Know the problem before you say "it works".** Boot the game (`bun run probe <app>`), drive it, and look. Put proof in the PR: a frame, a number, a trace. A green unit test is not that proof. Spend tokens on checking, not on making more versions.
4. **Write the invariants down.** For any loop that holds value (loot, extraction, inventory, score, saves), name the rules that must always hold, such as: no dupes, no softlock, nothing out of bounds, the total is conserved. Check each one with a small seeded property or sim test. If one fails, the failing seed is the counterexample: put it in the PR or the issue. Don't claim a proof you didn't run.
5. **A fixed game bug becomes a seeded test that stays.** Keep the replay seed or input trace that broke it, so the next change can't bring the bug back. A test should fail on the old code (`bun scripts/test-bites.ts`).
6. **Small, seeded bots, not a swarm.** A headless sim that plays 20 to 50 seeded rounds, looking for the dominant strategy or a stuck state, is cheap and repeatable. Run it locally or on the builder, not as a cloud fan-out. Patch the boring dominant strategy. Leave a strong one alone if it is fun to play.
7. **Measure frame time; don't guess it.** At 60 fps a frame has 16 ms, and at 120 fps 8 ms. Profile under a stress scene (many bodies, many effects), fix the hottest thing, measure again. Keep a change only if the number moved. The deletes that come after must keep the same frame number and the same tests.
8. **Fix the inner loop first.** Automating a loop that turns out slop only turns out more slop. Run more agents only after one agent's work can be trusted without watching.
9. **Test locally; a project with no users costs $0.** Run sims, bots, profiling and multiplayer tests on this Mac or the builder: local dev servers, the local Workers runtime, in-memory fakes for paid APIs. Never use a live deploy, cloud runners, paid model calls or hosted load tests just to check something. Use the cloud only when the thing can't run locally. Then pick the smallest resource, say the monthly cost first, and tear it down after.

## Words for game feel

Use these names in briefs, judge rubrics and PR text. Each line says what to check.

### Aim and hits
- **Favor the shooter**: on a networked hit, trust the shooter's view within a lag window. Check: a hit that looks clean on the shooter's screen counts.
- **Bullet magnetism / aim assist**: shots bend slightly toward a target near the crosshair. Check: there is help, but the player can feel the target they meant.
- **Hit confirmation**: every hit gives sound, a flash or marker, and a reaction from the target, within a frame or two. Check: you can tell a hit with your eyes closed.
- **Oneshot protection**: from full health, nothing kills in one hit, except a clearly signalled big attack.

### Movement
- **Coyote time**: a jump still works a few frames after leaving a ledge.
- **Input buffering**: a press shortly before an action becomes possible is kept and used when it does.
- **Air strafing**: the player can steer in the air.
- **Momentum preservation**: speed carries through jumps, slides and landings, without a sudden stop.
- **Weight transfer**: bodies and vehicles lean, squat and pitch with acceleration.
- **Drift forgiveness**: a slide gives way gently and is easy to recover from.
- **Active ragdolls**: bodies driven by physics that still try to stand, so they react instead of going limp.

### Seeing and hearing
- **Silhouette readability**: a player, an enemy or a pickup can be told apart from its outline alone, at a distance.
- **Sightlines**: lines of sight in a level are deliberate. They show the goal and control where fights happen.
- **Visual weenies**: a tall landmark that pulls the player toward it.
- **Diegetic UI**: information shown inside the world (a gauge on the gun, a light on the suit), not over it.
- **Sound occlusion**: walls muffle sound, so audio tells you where something is.
- **Audio prioritization**: when many sounds play at once, the important ones (danger, your hits) win the voice budget.
- **Audio ducking**: music and ambience drop under dialogue and key cues.

### Pacing and world
- **The 40 second rule**: in an open world, something worth doing is no more than about 40 seconds away.
- **Invisible tutorial**: a level teaches the mechanic by its layout, with no text box.
- **Systemic interactions**: systems act on each other by rule (fire spreads to grass, water puts it out), not as scripted one-offs.
- **AI director**: pacing that watches tension and adds or removes pressure to match it.
- **Rubber banding**: help for whoever is behind. Keep it subtle, and make sure a leader still feels the lead.

### Rewards and economy
- **Loot gradient**: a reward's quality rises steadily with risk and time spent, with no cliffs.
- **Variable ratio rewards**: rewards drop on an unpredictable schedule. Use them with care.
- **Pity timer**: a guaranteed good drop after N misses, so bad luck has a ceiling.
- **Economy sink**: something that drains currency or items, so totals don't inflate forever.
- **Encumbrance**: carry limits that make what you keep a choice.

## How to use this

- **Briefs and hires**: name the terms that matter for the task, such as "coyote time + input buffering on the jump; prove both with a seeded input test."
- **Judges and climbs** (`bun run climbs`): score against the terms the game claims, with a frame or number for each.
- **Fixes**: a feel bug names its term and keeps its seed (point 5).
