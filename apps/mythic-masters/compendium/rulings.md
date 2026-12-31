# What the owner has decided

Each with its date. A later one beats an earlier one.

## Folklore only, and nothing sacred to fight
`ruling` · also: creature rules, off limits, public domain · see: src/regions.ts#sacredIds, src/lore.ts · ruled: 2026-10-29

Creatures come from old folklore, never from anyone's modern version. A being that living people hold sacred is setting and story, never a fighter and never bound.

## How attacks work
`ruling` · also: aim, damage roll, dice, friendly fire · see: docs/ATTACKS.md · ruled: 2026-11-02

Facing stays locked on the opponent, and the stick only nudges the aim of a held move. Damage depends on where the target stands in the shape: no dice. Energy comes from touching and being touched. Your own blast hits you too if you stand in it; your columns, walls and cones never do.

## No wizard
`ruling` · also: who speaks, Book's voice · see: docs/MARGIN-NOTES.md · ruled: 2026-11-04

The game has no wizard. The Book itself speaks and demands, like a mob boss keeping accounts. The greys fled the forces around it, not the Book.

## Faces come first
`ruling` · also: cute, scary, creature look, expression · see: docs/ART-STYLE.md · ruled: 2026-11-15

Work on creature models goes to the faces first, aimed at the middle between cute and horrifying: it could be frightening, but it is actually nice.

## Rebuild from references, one at a time
`ruling` · also: beast models, redo, redoing, remake, agropelter, looks before movement · see: docs/ART-STYLE.md · ruled: 2026-12-05

The worst models are rebuilt in code from reference pictures, one creature at a time (#7198). Looks first; movement is redone on the new model after. The plan to rebuild the whole roster on one kit was closed the next day.

## How creatures move
`ruling` · also: movement, gait, walk, animation, real animals · see: src/beasts.ts · ruled: 2026-12-05

Each creature needs a gait of its own, not one shared walk. Take the nearest real animal and match poses and timing frame by frame against real footage. The agropelter starts from an ape, and its two long arms are meant to be rubbery (#7198).

## New movement needs a yes first
`ruling` · also: animation approval, motion studio, attacks by skeleton · see: src/beasts.ts · ruled: 2026-12-22

One creature at a time, with the hodag as the reference. Each new move is shown as a proposed clip in the animation studio and built only after the owner says yes. Attacks are designed for the skeleton: how that kind of animal winds up, then punches or lunges. A cartoon look is fine, and so is a small flaw in the model. A fix to one walking move carries to all of them.

## How far eyes turn
`ruling` · also: gaze, bug-eyed, eye size · see: docs/ART-STYLE.md, src/eyes.ts · ruled: 2026-12-06

Eyes look mostly forward, about 15 degrees out, and each is 0.24 to 0.30 of the head's width. Bigger, or turned out further, reads as bug-eyed and looking away.

## The fight stays; the world grows
`ruling` · also: combat changes, puzzles, items, scope · see: src/world/locks.ts, content/evenings.json · ruled: 2026-12-07

Don't change the combat: it is a 3D arcade creature fight. The open world is what grows, with quests, items and working puzzles at real places in each region.

## Real skins, storybook colours
`ruling` · also: hide, colour, texture, starters · see: docs/ART-STYLE.md, src/hide.ts, src/eyes.ts · ruled: 2026-12-24

Creatures get a real animal's skin in bright storybook colours, not true-to-nature ones. The head and the eyes are what sells a creature.

## How the story talks
`ruling` · also: writing style, tone, humour, dialogue, words · see: docs/MARGIN-NOTES.md · ruled: 2026-12-24

Words simple enough for a child, sassy all the way through, with dry, dark British humour underneath for the grown-ups. Not cryptic. Go slowly: the Book asks for one creature first.

## Films need a storyboard yes
`ruling` · also: cutscene, trailer, render · see: src/films/script.ts · ruled: 2026-12-27

A film's storyboard needs the owner's yes before any long render (#8482).

## No Blender on the office Mac
`ruling` · also: 3D modelling program, build a model, office computer · see: docs/BLENDER-TOOLS.md · ruled: 2026-11-23

Nothing starts Blender on the office Mac, not even one small render. Model builds go in the queue: `bun run blender add`.
