// Everything a place people live in needs (#8640): by room, by what people do there, and where a person stands, sits or
// puts their hands. `bun packages/models/scripts/home-list.ts` prints it with the counts. It is plain data, no three.js. A thing home.ts builds counts
// as made by itself, so the number missing goes down with each batch and nobody keeps it by hand.
import { HOME_IDS } from "./home-ids.ts";

export const ROOMS = {
  living: "Living room", kitchen: "Kitchen", dining: "Dining corner", bedroom: "Bedroom", bathroom: "Bathroom", laundry: "Laundry",
  study: "Study", hall: "Hall", music: "Music room", stage: "Stage", bar: "Bar and party", garden: "Garden", garage: "Drive and garage",
} as const;
export type Room = keyof typeof ROOMS;
export const DOES = ["sit", "sleep", "cook", "eat", "wash", "work", "read", "play", "rehearse", "perform", "watch", "party", "garden", "park", "keep", "light", "dress up"] as const;
export type Does = (typeof DOES)[number];
/** `made`: good enough to stand beside the rest. `weak`: there is one, and it needs making again. `missing`: there is none. */
export type State = "made" | "weak" | "missing";

export interface Wanted {
  id: string;
  name: string;
  room: Room;
  does: Does;
  /** Its usual size in metres: across, deep, tall. */
  size: readonly [w: number, d: number, h: number];
  /** 1: a place feels empty without it. 2: most places have one. 3: it makes the place somebody's. */
  need: 1 | 2 | 3;
  /** Where a person stands, sits or puts their hands. */
  use: string;
  state: State;
  /** Where the one we have is, and what is wrong with a weak one. */
  from?: string;
}

type Row = readonly [id: string, name: string, does: Does, w: number, d: number, h: number, need: 1 | 2 | 3, use: string, have?: readonly ["made" | "weak", string]];
const gear = (what: string) => ["made", `gear.ts ${what}`] as const;
const weak = (why: string) => ["weak", why] as const;

const LIST: Record<Room, readonly Row[]> = {
  living: [
    ["sofa", "Sofa", "sit", 2.1, 0.92, 0.92, 1, "Sit on any cushion, facing out; an arm along the armrest", weak("the studio's couch spot is a plain box")],
    ["armchair", "Armchair", "sit", 0.74, 0.8, 0.92, 1, "Sit, a hand on each wooden arm"],
    ["coffee-table", "Coffee table", "keep", 1.1, 0.6, 0.4, 1, "Reach down to it from the sofa"],
    ["tv", "Television", "watch", 1.25, 0.06, 0.72, 1, "Watch from the sofa, 2 to 3 m off", weak("added-3d.ts video-screen is a stage screen on a truss stand")],
    ["tv-bench", "TV bench", "keep", 1.6, 0.4, 0.45, 1, "Crouch to its front, a hand on a sliding panel"],
    ["bookcase", "Bookcase", "read", 0.9, 0.3, 2, 1, "Stand in front, a hand at a book's back", ["made", "props.ts shelf"]],
    ["floor-lamp", "Floor lamp", "light", 0.42, 0.42, 1.55, 1, "Stand beside it, a hand at the switch under the shade", ["made", "props.ts lamp"]],
    ["rug", "Rug", "dress up", 2.4, 1.7, 0.01, 1, "Walk or sit on it", ["made", "props.ts rug"]],
    ["curtains", "Curtains", "dress up", 1.8, 0.12, 2.3, 1, "Stand at one side, a hand on the edge to draw it", weak("look.ts hangs a flat sheet over a whole wall, none fits a window")],
    ["side-table", "Side table", "keep", 0.45, 0.45, 0.55, 2, "Reach to it from the armchair"],
    ["footstool", "Footstool", "sit", 0.6, 0.45, 0.4, 2, "Feet up on it from the armchair, or sit"],
    ["fireplace", "Fireplace", "sit", 1.4, 0.45, 1.15, 2, "Stand at the mantel, hands out to the fire", weak("fire.ts has flames, none set in a hearth")],
    ["house-plant", "Tall plant", "dress up", 0.6, 0.6, 1.5, 1, "Stand beside it with a watering can", weak("props.ts plant is a pot of bare spikes at this height")],
    ["wall-shelf", "Wall shelf", "keep", 0.9, 0.22, 0.05, 2, "Reach up to it"],
    ["pictures", "Pictures", "dress up", 1.2, 0.03, 0.8, 1, "Stand back and look", ["made", "props.ts frames"]],
    ["beanbag", "Beanbag", "sit", 0.9, 0.9, 0.75, 3, "Sit low, leaning back, knees up"],
    ["cushions", "Loose cushions and a throw", "dress up", 0.5, 0.5, 0.2, 2, "Lean on them; hands on the edge of the throw"],
    ["games-table", "Board game on a table", "play", 0.8, 0.8, 0.45, 2, "Four sit round it, a hand over the board"],
    ["console-pad", "Games console and two pads", "play", 0.3, 0.25, 0.08, 2, "Sit on the sofa, a pad in both hands"],
    ["wall-clock", "Wall clock", "dress up", 0.32, 0.05, 0.32, 3, "Look up at it"],
  ],
  kitchen: [
    ["fridge", "Fridge", "keep", 0.6, 0.72, 1.8, 1, "Stand in front, one hand on the tall handle"],
    ["cooker", "Cooker", "cook", 0.6, 0.62, 0.92, 1, "Stand in front, one hand on a pan, one on a knob"],
    ["sink-unit", "Kitchen sink", "wash", 1.2, 0.62, 1.22, 1, "Stand in front, both hands in the bowl, or one on the tap"],
    ["counter", "Counter", "cook", 0.8, 0.62, 0.92, 1, "Stand in front, both hands on the top, chopping"],
    ["wall-cupboard", "Wall cupboard", "keep", 0.8, 0.33, 0.7, 1, "Stand under it, a hand up to the handle"],
    ["cooker-hood", "Cooker hood", "cook", 0.6, 0.45, 0.8, 2, "Reach up to its front edge"],
    ["kitchen-island", "Kitchen island", "cook", 1.6, 0.8, 0.92, 2, "Stand on the far side to cook, sit on a stool on the near side"],
    ["bar-stool", "Kitchen stool", "sit", 0.4, 0.4, 0.66, 1, "Sit, heels on the foot rail"],
    ["pans", "Pans", "cook", 0.56, 0.42, 0.15, 1, "One hand on the handle, over a burner"],
    ["kettle", "Kettle", "cook", 0.24, 0.17, 0.25, 1, "One hand on the handle, pouring"],
    ["toaster", "Toaster", "cook", 0.3, 0.18, 0.2, 2, "A finger on the lever"],
    ["coffee-maker", "Coffee maker", "cook", 0.26, 0.34, 0.36, 2, "One hand on the jug, one on the switch"],
    ["microwave", "Microwave", "cook", 0.48, 0.36, 0.28, 2, "Stand in front, a hand on the front's edge"],
    ["knife-block", "Knife block and board", "cook", 0.4, 0.3, 0.24, 2, "One hand on the knife, one on the board"],
    ["bin", "Kitchen bin", "keep", 0.3, 0.3, 0.62, 2, "Stand in front, a foot on the pedal"],
    ["fruit-bowl", "Fruit bowl", "eat", 0.32, 0.32, 0.18, 2, "Reach in for a piece"],
    ["dishwasher", "Dishwasher", "wash", 0.6, 0.6, 0.85, 3, "Bend to it, a hand on the top edge"],
  ],
  dining: [
    ["dining-table", "Dining table", "eat", 1.6, 0.85, 0.74, 1, "Sit at its long sides, forearms on the edge", weak("props.ts table is a slab on four posts")],
    ["dining-chair", "Dining chair", "sit", 0.45, 0.52, 0.82, 1, "Sit upright; from behind, both hands on the back rail to move it"],
    ["place-setting", "Plate, glass and cutlery", "eat", 0.42, 0.3, 0.14, 1, "Fork in one hand, glass in the other"],
    ["hanging-lamp", "Hanging lamp", "light", 0.45, 0.45, 0.35, 1, "Nobody touches it: hangs 0.75 m over the table"],
    ["sideboard", "Sideboard", "keep", 1.5, 0.45, 0.8, 2, "Stand in front, a hand on a drawer"],
    ["bench", "Dining bench", "sit", 1.4, 0.35, 0.46, 2, "Three sit side by side", weak("places.ts tableAndBench is a rough lodge pair, one piece")],
    ["serving-dishes", "Serving dishes", "eat", 0.8, 0.35, 0.16, 2, "One hand on the spoon"],
    ["high-chair", "High chair", "eat", 0.5, 0.55, 0.95, 3, "Stand beside it, a hand on the tray"],
  ],
  bedroom: [
    ["bed", "Bed", "sleep", 1.6, 2.15, 1.05, 1, "Lie on either side, head on a pillow; sit on either edge"],
    ["bedside-table", "Bedside table", "keep", 0.45, 0.4, 0.52, 1, "Reach from the bed to its top or drawer"],
    ["wardrobe", "Wardrobe", "keep", 1.2, 0.6, 2.1, 1, "Stand in front, a hand on each handle"],
    ["chest-of-drawers", "Chest of drawers", "keep", 0.9, 0.45, 0.85, 1, "Stand in front, both hands on a drawer"],
    ["table-lamp", "Table lamp", "light", 0.28, 0.28, 0.45, 1, "A hand at the switch", ["made", "props.ts lamp, at desk height"]],
    ["dressing-table", "Dressing table and mirror", "work", 1, 0.45, 1.35, 2, "Sit facing the mirror, hands on the top"],
    ["long-mirror", "Long mirror", "dress up", 0.5, 0.35, 1.65, 2, "Stand 1 m off, facing it"],
    ["blanket-box", "Blanket box", "keep", 1.1, 0.42, 0.45, 3, "Sit on it, or both hands on the lid"],
    ["bunk-bed", "Bunk bed", "sleep", 1, 2.05, 1.7, 3, "Lie on either level; hands on the ladder"],
    ["cot", "Cot", "sleep", 0.7, 1.3, 0.9, 3, "Stand at its side, both hands on the rail"],
    ["clothes-rail", "Clothes rail", "keep", 1, 0.45, 1.6, 2, "Stand in front, a hand sliding a hanger"],
  ],
  bathroom: [
    ["toilet", "Toilet", "wash", 0.38, 0.68, 0.84, 1, "Sit, facing out; a hand back to the flush"],
    ["basin", "Basin", "wash", 0.55, 0.45, 0.86, 1, "Stand in front, both hands under the tap"],
    ["bath", "Bath", "wash", 1.7, 0.75, 0.88, 1, "Lie back in it, arms on the rims; sit on the edge"],
    ["shower", "Shower", "wash", 0.9, 0.9, 2.05, 1, "Stand inside, face up; a hand on the lever"],
    ["bathroom-mirror", "Mirror cupboard", "wash", 0.6, 0.14, 0.7, 1, "Stand at the basin and look; a hand on its edge"],
    ["towel-rail", "Towel rail and towels", "wash", 0.6, 0.1, 0.8, 1, "Both hands on a towel"],
    ["bath-mat", "Bath mat", "wash", 0.75, 0.5, 0.02, 2, "Stand on it"],
    ["loo-roll", "Toilet roll holder", "wash", 0.16, 0.12, 0.12, 2, "One hand, from the toilet"],
    ["bathroom-shelf", "Bottles on a shelf", "wash", 0.5, 0.14, 0.24, 2, "Reach to one bottle"],
  ],
  laundry: [
    ["washing-machine", "Washing machine", "wash", 0.6, 0.6, 0.85, 1, "Crouch in front, both hands at the round window"],
    ["laundry-basket", "Laundry basket", "keep", 0.5, 0.38, 0.35, 2, "Carry it with both hands, on a hip"],
    ["clothes-horse", "Clothes horse", "wash", 1.1, 0.55, 1.05, 2, "Stand in front, both hands pegging"],
    ["ironing-board", "Ironing board", "work", 1.3, 0.38, 0.9, 3, "Stand behind it, one hand on the iron"],
  ],
  study: [
    ["desk", "Desk", "work", 1.3, 0.65, 0.74, 1, "Sit in front, both hands on the top", weak("props.ts officeDesk comes with its screen and papers stuck to it")],
    ["desk-chair", "Desk chair", "sit", 0.62, 0.62, 0.95, 1, "Sit, rolling; a hand on the lever under the seat"],
    ["computer", "Computer", "work", 0.62, 0.2, 0.46, 1, "Sit, both hands on the keyboard, or one on the mouse"],
    ["laptop", "Laptop", "work", 0.33, 0.24, 0.23, 1, "Both hands on the keys, at a desk or on a lap"],
    ["desk-lamp", "Desk lamp", "light", 0.2, 0.45, 0.5, 2, "One hand on the head, tilting it"],
    ["reading-chair", "Reading chair", "read", 0.8, 0.9, 1.05, 2, "Sit deep, a book in both hands"],
    ["book-open", "Open book", "read", 0.3, 0.22, 0.03, 2, "Held in both hands"],
    ["filing-cabinet", "Filing cabinet", "keep", 0.46, 0.6, 1.02, 3, "Stand in front, a hand on a drawer", ["made", "set-dressing.ts cabinet"]],
    ["books-stack", "Stack of books", "read", 0.4, 0.3, 0.32, 3, "Bend and lift the top one", ["made", "set-dressing.ts books"]],
    ["easel", "Easel and canvas", "play", 0.6, 0.7, 1.7, 3, "Stand in front, a brush in one hand"],
  ],
  hall: [
    ["coat-hooks", "Coats on hooks", "keep", 0.9, 0.25, 0.9, 1, "Stand in front, a hand up to a hook"],
    ["shoe-rack", "Shoe rack", "keep", 0.8, 0.3, 0.5, 2, "Bend to it with a shoe in each hand"],
    ["doormat", "Doormat", "keep", 0.75, 0.45, 0.02, 2, "Stand on it and wipe your feet"],
    ["hall-table", "Hall table", "keep", 0.9, 0.3, 0.8, 2, "Drop keys in its bowl"],
    ["umbrella-stand", "Umbrella stand", "keep", 0.25, 0.25, 0.6, 3, "One hand on an umbrella"],
    ["stairs", "Stairs", "keep", 0.9, 2.8, 2.6, 2, "Walk up, a hand on the rail; sit on a step", ["made", "props.ts stairs"]],
  ],
  music: [
    ["drum-kit", "Drum kit", "rehearse", 1.9, 1.6, 1.25, 1, "Sit on the throne, sticks over the snare", ["made", "drums.ts"]],
    ["keys", "Stage keys", "rehearse", 1.3, 0.35, 0.9, 1, "Stand or sit, both hands on the keys", ["made", "polysynth.ts"]],
    ["grand-piano", "Grand piano", "play", 1.5, 2, 1.02, 2, "Sit on its stool, both hands on the keys", weak("props.ts piano: the lid is a flat sheet, there are no strings, and the legs are square posts")],
    ["upright-piano", "Upright piano", "play", 1.5, 0.62, 1.25, 1, "Sit on its stool, both hands on the keys"],
    ["piano-stool", "Piano stool", "sit", 0.6, 0.35, 0.5, 1, "Sit, facing the keys"],
    ["guitar", "Electric guitar", "play", 0.35, 0.05, 1, 1, "On a strap or a lap: one hand on the neck, one at the strings", gear("guitar")],
    ["acoustic-guitar", "Acoustic guitar", "play", 0.4, 0.12, 1.02, 1, "On a lap: one hand on the neck, one at the sound hole"],
    ["guitar-stand", "Guitar stand", "keep", 0.35, 0.35, 0.7, 2, "Lift the guitar by the neck"],
    ["guitar-amp", "Guitar amp", "rehearse", 0.6, 0.27, 0.5, 1, "Stand in front, a hand on its knobs", weak("gear.ts guitar-combo: a flat black front with no grille cloth or speaker, so it reads as a case")],
    ["small-rack", "Small rack", "rehearse", 0.6, 0.4, 0.65, 3, "Bend in front, a hand on its knobs", weak("gear.ts amp-rack-4u: a flat bright screen and no separate units, so its use is not clear")],
    ["bass-amp", "Bass amp", "rehearse", 0.6, 0.45, 0.7, 1, "Stand in front, a hand on its knobs", gear("bass-amp")],
    ["mic-and-stand", "Mic on a stand", "perform", 0.6, 0.6, 1.6, 1, "Stand with your mouth at the mic, one hand on the stand", gear("mic-stand")],
    ["decks", "Decks and mixer", "perform", 1.3, 0.45, 0.12, 1, "Stand behind, a hand on a platter, a hand on the mixer", gear("deck-media, mixer-dj")],
    ["turntable", "Turntable", "play", 0.45, 0.35, 0.16, 1, "Stand in front, one hand on the arm", gear("turntable")],
    ["record-crate", "Crate of records", "play", 0.36, 0.35, 0.33, 2, "Kneel or bend, fingers flicking through"],
    ["studio-monitors", "Studio monitors", "rehearse", 0.25, 0.3, 0.4, 1, "Sit at the point of a triangle with the pair", ["made", "added-3d.ts monitors"]],
    ["mixing-desk", "Mixing desk", "work", 1.9, 0.9, 1, 2, "Sit or stand behind, fingers on the faders", ["made", "console-desk.ts"]],
    ["music-stand", "Music stand", "rehearse", 0.5, 0.4, 1.2, 2, "Stand facing it, a hand turning the page"],
    ["hand-drum", "Hand drum", "play", 0.36, 0.36, 0.62, 2, "Sit with it between your knees, both palms on the skin"],
    ["shaker-box", "Shakers and tambourine", "play", 0.35, 0.25, 0.2, 3, "One in each hand"],
    ["violin", "Violin and bow", "perform", 0.21, 0.1, 0.6, 3, "Under the chin, one hand on the neck, one on the bow"],
    ["headphones", "Headphones on a hook", "rehearse", 0.18, 0.09, 0.2, 2, "Both hands, onto your head"],
    ["acoustic-panel", "Sound panel", "rehearse", 0.6, 0.06, 1.2, 2, "Nobody touches it", ["made", "props.ts panel"]],
  ],
  stage: [
    ["stage-riser", "Stage riser", "perform", 2.4, 1.2, 0.3, 1, "Stand on it; step up at the front", ["made", "set-dressing.ts riser"]],
    ["pa-top", "PA speaker on a stand", "perform", 0.36, 0.36, 1.9, 1, "Both hands on its sides to lift it on", gear("top-12-powered, stand-tripod")],
    ["sub", "Sub", "perform", 0.6, 0.7, 0.6, 1, "Both hands on its side handles", gear("sub-18")],
    ["floor-wedge", "Floor wedge", "perform", 0.6, 0.45, 0.35, 1, "Stand 1 m behind it, one foot up on it", gear("wedge-12")],
    ["stage-light", "Stage light", "perform", 0.3, 0.3, 0.4, 1, "Reach up to its yoke", weak("set-dressing.ts grid hangs plain cylinders")],
    ["light-stand", "Lights on a stand", "perform", 1.2, 0.9, 2.6, 2, "One hand on the winch"],
    ["backdrop", "Backdrop", "perform", 4, 0.1, 2.6, 2, "Perform in front of it", ["made", "tapestry.ts"]],
    ["road-case", "Road case", "keep", 0.8, 0.6, 0.7, 2, "Push it, both hands on the top edge; sit on it", gear("road-case-m")],
    ["cable-run", "Cables", "rehearse", 2, 0.4, 0.01, 2, "Step over them", ["made", "set-dressing.ts cables"]],
    ["folding-chair", "Folding chair", "watch", 0.45, 0.48, 0.8, 1, "Sit in rows; one hand on the back to fold it"],
    ["crowd-barrier", "Crowd rail", "watch", 2, 0.5, 1.1, 2, "Lean on it, both forearms on the top"],
    ["merch-table", "Merch table", "party", 1.8, 0.75, 1.6, 3, "The seller stands behind, a buyer in front"],
  ],
  bar: [
    ["home-bar", "Bar", "party", 1.8, 0.6, 1.08, 1, "Pour from behind; lean on the front, one foot on the rail"],
    ["tall-stool", "Tall stool", "sit", 0.38, 0.38, 0.76, 1, "Sit, heels on the ring"],
    ["back-bar", "Shelf of bottles", "party", 1.6, 0.3, 1.9, 2, "Stand in front, a hand on a bottle"],
    ["cooler", "Cooler", "party", 0.65, 0.4, 0.42, 2, "Bend and lift the lid with one hand"],
    ["drinks-fridge", "Drinks fridge", "party", 0.9, 0.6, 0.9, 2, "Stand in front, a hand on its handle", weak("gear.ts bar-cooler: flat mint panels that read as neither glass nor paint")],
    ["drinks", "Glasses and cans", "party", 0.3, 0.2, 0.16, 1, "One in a hand"],
    ["party-lights", "String of lights", "party", 4, 0.1, 0.5, 1, "Nobody touches it: hangs overhead", ["made", "open-air.ts festoons"]],
    ["mirror-ball", "Mirror ball", "party", 0.4, 0.4, 0.6, 2, "Dance under it"],
    ["pool-table", "Pool table", "play", 2.2, 1.25, 0.82, 2, "Bend over an edge, both hands on the cue"],
    ["table-football", "Table football", "play", 1.4, 0.76, 0.9, 2, "Two a side, a hand on each rod"],
    ["arcade-cabinet", "Arcade cabinet", "play", 0.66, 0.8, 1.75, 2, "Stand in front, a hand on the stick, a hand on the buttons"],
    ["dartboard", "Dartboard", "play", 0.6, 0.12, 0.6, 3, "Stand 2.4 m off, one hand up with a dart"],
    ["dance-floor", "Lit dance floor", "party", 3, 3, 0.08, 2, "Dance on it"],
    ["snack-table", "Table of food", "party", 1.4, 0.7, 1, 2, "Stand at any side, a plate in one hand"],
  ],
  garden: [
    ["garden-table", "Garden table", "eat", 1.2, 0.8, 0.72, 1, "Sit round it"],
    ["garden-chair", "Garden chair", "sit", 0.58, 0.6, 0.85, 1, "Sit, an arm on each side"],
    ["deck-chair", "Deck chair", "sit", 0.6, 1.1, 0.95, 2, "Lie back, hands behind your head"],
    ["barbecue", "Barbecue", "cook", 0.65, 0.6, 1.05, 1, "Stand in front, tongs in one hand, the lid in the other"],
    ["fire-pit", "Fire pit", "sit", 1.2, 1.2, 0.4, 2, "Sit round it, hands out", ["made", "fire.ts"]],
    ["planter", "Planter", "garden", 1.2, 0.45, 0.75, 1, "Kneel in front, both hands in the soil"],
    ["vegetable-bed", "Vegetable bed", "garden", 1.8, 0.9, 0.7, 2, "Kneel at its side, one hand on the trowel"],
    ["watering-can", "Watering can", "garden", 0.5, 0.2, 0.36, 1, "One hand on the top, one at the back, tipping"],
    ["garden-tools", "Spade, fork and rake", "garden", 0.6, 0.3, 1.2, 2, "Both hands on a handle, a foot on the blade"],
    ["shrub", "Shrub", "garden", 1.2, 1.2, 1, 1, "Stand beside it with shears", ["made", "flora.ts shrub"]],
    ["garden-tree", "Small tree", "garden", 3, 3, 4, 1, "Sit against the trunk", ["made", "flora.ts oak"]],
    ["fence", "Fence", "garden", 1.8, 0.1, 1.2, 1, "Lean on it, both forearms on the top"],
    ["parasol", "Parasol", "sit", 2.4, 2.4, 2.4, 2, "One hand on the crank"],
    ["hammock", "Hammock", "sleep", 2.8, 1.1, 1.3, 2, "Lie along it, one foot out"],
    ["swing-seat", "Swing seat", "sit", 1.7, 1.1, 1.9, 3, "Two sit side by side"],
    ["hot-tub", "Hot tub", "party", 2, 2, 0.9, 3, "Four sit in it, arms on the rim"],
    ["washing-line", "Washing line", "wash", 3, 0.8, 1.8, 3, "Stand under it, both hands up pegging"],
    ["shed", "Shed", "keep", 2, 1.6, 2.3, 3, "Stand in front, a hand on the latch"],
  ],
  garage: [
    ["family-car", "Car", "park", 1.8, 4.2, 1.5, 1, "Sit in it, hands on the wheel; stand at a side, a hand on the handle"],
    ["camper-van", "Camper van", "park", 1.9, 4.6, 2.1, 2, "Stand at the side opening", ["made", "van.ts"]],
    ["sports-car", "Open sports car", "park", 1.8, 4.3, 1.1, 3, "Sit in it, hands on the wheel", ["made", "roadster.ts"]],
    ["bicycle", "Bicycle", "park", 0.6, 1.75, 1.05, 1, "Ride it, or stand beside it, both hands on the bars"],
    ["skateboard", "Skateboard", "play", 0.2, 0.8, 0.13, 3, "Stand on it, or carry it under an arm"],
    ["workbench", "Workbench", "work", 1.5, 0.6, 1.6, 2, "Stand in front, both hands on the top, tools on the wall behind"],
    ["toolbox", "Toolbox", "work", 0.45, 0.22, 0.25, 3, "One hand on the handle"],
    ["shelving", "Storage shelving", "keep", 1.2, 0.45, 1.8, 2, "Stand in front, both hands on a box"],
    ["charger", "Car charger", "park", 0.25, 0.14, 0.4, 3, "One hand on the plug"],
    ["wheelie-bin", "Wheelie bin", "keep", 0.58, 0.73, 1.07, 2, "Stand behind, both hands on the bar"],
    ["basketball-hoop", "Basketball hoop", "play", 1.1, 1.1, 3.05, 3, "Stand in front, both hands up with the ball"],
    ["mailbox", "Mailbox", "keep", 0.2, 0.5, 1.2, 3, "One hand on its flap"],
  ],
};

const made: ReadonlySet<string> = new Set(HOME_IDS);
/** Every thing on the list, in the order of the rooms. */
export const HOME_LIST: readonly Wanted[] = (Object.keys(LIST) as Room[]).flatMap((room) => LIST[room].map(([id, name, does, w, d, h, need, use, have]): Wanted => {
  const base = { id, name, room, does, size: [w, d, h] as const, need, use };
  return made.has(id) ? { ...base, state: "made", from: "home.ts" } : have ? { ...base, state: have[0], from: have[1] } : { ...base, state: "missing" };
}));
/** How many are in each state: the number the batches bring down. */
export const homeCount = (list: readonly Wanted[] = HOME_LIST): Record<State, number> => {
  const n = { made: 0, weak: 0, missing: 0 };
  for (const x of list) n[x.state]++;
  return n;
};
