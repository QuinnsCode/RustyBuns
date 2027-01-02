// A muck to look at before any agent has put something in yours: one made-up team, four quests, three levels.
import { decision, type Happened, type Level } from "./muck.ts";

type Answer = [s: string, t: string, draw: string];
interface Ask { id: string; stuck: number; hours: number; short: string; q: string; why?: string; by: string; pick?: string; pickWhy?: string; after?: { id: string; in: string[] }; options?: Answer[] }

const SKY = "rect 0 0 160 100 tar", GROUND = "rect 0 78 160 22 vein";
const house = (x: number, tone: string) => `rect ${x} 46 30 34 ${tone}; line ${x - 3} 47 ${x + 15} 30 ${tone} 6; line ${x + 15} 30 ${x + 33} 47 ${tone} 6; rect ${x + 11} 62 9 18 tar`;
const phone = (x: number, more: string) => `rect ${x} 8 48 84 bone; rect ${x + 4} 15 40 68 tar; ${more}`;

const ASKS: Record<string, Partial<Record<Level, Ask[]>>> = {
  Game: {
    direction: [
      { id: "who-for", stuck: 9, hours: 52, by: "Moss", short: "Alone or together?", q: "Is this a game you play alone, or with friends?", why: "Nine pieces of work are written both ways. Every day we don't know, we build twice.", pick: "B", pickWhy: "The playtest lit up when two people shared a screen.", options: [
        ["Alone", "One player, a long story. Ships sooner.", `${SKY}; ${GROUND}; dot 80 48 12 bone; rect 70 60 20 24 blood`],
        ["Together", "Two to four players. Every level has to work for a group.", `${SKY}; ${GROUND}; dot 48 50 10 bone; rect 39 60 18 22 blood; dot 80 46 12 bone; rect 69 58 22 26 bile; dot 112 50 10 bone; rect 103 60 18 22 flesh`],
        ["Alone first, friends later", "We keep the door open, and pay a little for it all the way.", `${SKY}; ${GROUND}; dot 50 48 12 bone; rect 40 60 20 24 blood; line 84 30 84 84 flesh 3; dot 116 50 10 vein; rect 107 60 18 22 vein`]] },
      { id: "scary", stuck: 2, hours: 20, by: "Fern", short: "How scary is night?", q: "How scary should the first night be?", pick: "A", pickWhy: "New players quit when they die in the first five minutes.", options: [
        ["A chill", "Shapes at the edge of the light. Nothing touches you.", `${SKY}; dot 80 56 30 flesh; dot 80 56 18 bone; dot 18 30 3 bile; dot 27 30 3 bile`],
        ["Run", "Something hunts you from minute one.", `${SKY}; dot 120 60 12 bone; dot 46 44 32 blood; dot 36 38 5 bile; dot 58 38 5 bile; line 30 58 62 58 tar 5`]] },
    ],
    approach: [
      { id: "save", stuck: 5, hours: 30, by: "Moss", short: "Where do saves live?", q: "Where does a saved game live?", why: "Three agents are waiting to write to it.", pick: "B", pickWhy: "Nobody loses a game with a lost phone, and it costs about nothing.", options: [
        ["On the phone", "No account. Lose the phone, lose the game.", `${SKY}; ${phone(56, "dot 80 48 13 blood")}`],
        ["In the cloud", "Sign in once. It follows you.", `${SKY}; dot 62 42 18 bone; dot 86 34 22 bone; dot 108 44 16 bone; rect 56 42 58 18 bone; line 80 66 80 90 blood 5; line 80 90 70 80 blood 5; line 80 90 90 80 blood 5`]] },
      { id: "walk", stuck: 1, hours: 9, by: "Reed", short: "Tap or stick?", q: "How do you walk on a phone?", pick: "A", pickWhy: "One thumb is enough, so you can play standing on a bus.", options: [
        ["Tap where to go", "One thumb.", `${SKY}; ${phone(56, "dot 90 34 5 bile; dot 72 66 5 bone; line 74 62 88 38 flesh 2")}`],
        ["A stick", "Two thumbs, more control.", `${SKY}; ${phone(56, "dot 74 68 11 vein; dot 77 65 6 bone; dot 94 68 5 blood")}`]] },
      { id: "friends-join", stuck: 3, hours: 30, by: "Moss", short: "How friends join", q: "How does a friend get into your game?", after: { id: "who-for", in: ["B"] }, pick: "A", options: [["Send a link", "They tap it and they are in.", `${SKY}; rect 20 36 120 28 bone; text 32 55 14 tar play/k7m2`], ["Read out four letters", "Works across a room, with no phone number.", `${SKY}; text 24 64 38 bone K7M2`]] },
    ],
    detail: [
      { id: "jump-sound", stuck: 0, hours: 5, by: "Reed", short: "Jump sound", q: "Which jump sound?", pick: "A", options: [["A soft pop", "Hides under the music.", `${SKY}; line 10 50 60 50 flesh 4; line 60 50 70 30 flesh 4; line 70 30 82 66 flesh 4; line 82 66 92 50 flesh 4; line 92 50 150 50 flesh 4`], ["A bright ping", "You always hear it.", `${SKY}; line 10 50 40 50 bile 4; line 40 50 50 8 bile 4; line 50 8 64 92 bile 4; line 64 92 78 16 bile 4; line 78 16 92 80 bile 4; line 92 80 104 50 bile 4; line 104 50 150 50 bile 4`]] },
      { id: "coin", stuck: 0, hours: 3, by: "Fern", short: "Coin: gold or bone?", q: "What are coins made of?", pick: "B", options: [["Gold", "Everyone knows what it is.", `${SKY}; dot 80 50 32 bile; dot 80 50 22 tar; dot 80 50 17 bile`], ["Bone", "It belongs to this world.", `${SKY}; dot 80 50 32 bone; dot 80 50 22 tar; dot 80 50 17 bone`]] },
      { id: "fps", stuck: 0, hours: 2, by: "Reed", short: "Old phones drop frames", q: "On five-year-old phones the night runs at 40 frames a second. It is playable.", why: "Nothing to choose. You should know before the next playtest." },
    ],
  },
  Shop: {
    direction: [
      { id: "money", stuck: 6, hours: 70, by: "Clay", short: "How do we earn?", q: "How does the game earn money?", why: "The shop, the start screen and the trailer all change with this.", pick: "A", pickWhy: "It is the easiest to explain, and nobody feels tricked.", options: [
        ["Pay once", "One price. Everything is in it.", `${SKY}; rect 42 30 76 46 bone; text 58 62 28 tar $12`],
        ["Free, buy looks", "Free to play. Hats cost money.", `${SKY}; dot 80 66 20 bone; rect 62 26 36 24 blood; rect 50 46 60 8 blood`],
        ["Free first chapter", "Play an hour, then pay for the rest.", `${SKY}; rect 16 28 38 46 bile; rect 61 28 38 46 vein; rect 106 28 38 46 vein; text 24 58 18 tar 1`]] },
    ],
    approach: [
      { id: "refund", stuck: 2, hours: 26, by: "Clay", short: "Refunds: ask why?", q: "Someone wants their money back. Do we ask why?", pick: "A", pickWhy: "Asking costs more than the few we would save.", options: [["Just give it back", "One button. No questions.", `${SKY}; rect 30 34 100 32 bile; text 46 56 18 tar Refund`], ["Ask first", "One question, then the button.", `${SKY}; text 58 48 44 bone ?; rect 40 64 80 20 vein`]] },
      { id: "gift", stuck: 1, hours: 12, by: "Clay", short: "Can you gift it?", q: "Can you buy the game for a friend?", pick: "A", options: [["Yes, at launch", "A week of work.", `${SKY}; rect 44 40 72 46 blood; rect 74 40 12 46 bone; rect 40 32 80 14 bone`], ["Later", "Ask again when people do.", `${SKY}; dot 80 50 34 vein; line 80 50 80 26 bone 4; line 80 50 98 58 bone 4`]] },
    ],
    detail: [
      { id: "buy-word", stuck: 1, hours: 7, by: "Clay", short: "Buy, or Get it?", q: "What does the button say?", pick: "B", pickWhy: "People read it as less of a promise.", options: [["Buy", "Says exactly what happens.", `${SKY}; rect 30 32 100 36 blood; text 60 57 22 bone Buy`], ["Get it", "Softer.", `${SKY}; rect 30 32 100 36 blood; text 42 57 22 bone Get it`]] },
      { id: "tax", stuck: 0, hours: 14, by: "Clay", short: "Prices show tax", q: "Prices now show tax in every country that asks for it.", why: "Nothing to choose, but the number people see went up." },
    ],
  },
  Town: {
    direction: [
      { id: "town-size", stuck: 4, hours: 15, by: "Fern", short: "One town or many?", q: "One town you know by heart, or many you pass through?", pick: "A", pickWhy: "People remember a place they come back to.", options: [["One town", "It changes as you play.", `${SKY}; ${GROUND}; ${house(26, "blood")}; ${house(66, "bone")}; ${house(106, "flesh")}`], ["Many towns", "Something new past each hill.", `${SKY}; line 0 88 50 60 vein 6; line 50 60 100 84 vein 6; line 100 84 160 56 vein 6; rect 44 48 10 12 bone; rect 94 70 10 12 blood; rect 138 48 10 12 flesh`]] },
    ],
    approach: [
      { id: "talk", stuck: 3, hours: 40, by: "Wren", short: "Do people talk?", q: "Do townspeople speak, or only make noises?", pick: "B", pickWhy: "Noises need no translating into twelve languages.", options: [["Real words", "Every line is written, and translated.", `${SKY}; rect 24 20 112 44 bone; line 50 62 40 84 bone 8; text 36 48 16 tar Evening!`], ["Noises and faces", "You read how they feel.", `${SKY}; dot 80 50 34 flesh; dot 68 42 4 tar; dot 92 42 4 tar; dot 80 64 9 tar`]] },
      { id: "shops-open", stuck: 1, hours: 6, by: "Wren", short: "Do shops close?", q: "Do shops shut at night?", pick: "A", options: [["They shut", "The day matters.", `${SKY}; ${GROUND}; ${house(64, "vein")}; dot 130 22 10 bone`], ["Always open", "You never wait.", `${SKY}; ${GROUND}; ${house(64, "bile")}; dot 130 22 10 bone`]] },
    ],
    detail: [
      { id: "roof", stuck: 0, hours: 4, by: "Fern", short: "Roof colour", q: "What colour are the roofs?", pick: "A", options: [["Red", "Seen from any hill.", `${SKY}; ${GROUND}; rect 50 50 60 32 bone; line 46 50 80 24 blood 9; line 80 24 114 50 blood 9`], ["Moss", "Sinks into the trees.", `${SKY}; ${GROUND}; rect 50 50 60 32 bone; line 46 50 80 24 bile 9; line 80 24 114 50 bile 9`]] },
      { id: "cat", stuck: 0, hours: 1, by: "Wren", short: "Name the cat", q: "What is the cat called?", why: "It sits outside the bakery. Say it your way if neither is right.", options: [["Biscuit", "", `${SKY}; dot 80 58 24 flesh; line 62 42 60 26 flesh 8; line 98 42 100 26 flesh 8; dot 72 54 3 tar; dot 88 54 3 tar`], ["Mayor", "", `${SKY}; dot 80 62 24 bone; rect 64 14 32 24 blood; rect 54 36 52 6 blood; dot 72 58 3 tar; dot 88 58 3 tar`]] },
    ],
  },
  Launch: {
    direction: [
      { id: "when", stuck: 7, hours: 8, by: "Sage", short: "Spring or autumn?", q: "Do we launch in spring, or hold until autumn?", why: "The trailer, the shop page and the playtests are all booked around this.", pick: "B", pickWhy: "Spring means cutting the last chapter.", options: [["Spring", "Smaller and sooner.", `${SKY}; line 80 92 80 50 bile 5; dot 80 40 9 flesh; dot 68 48 9 flesh; dot 92 48 9 flesh; dot 80 48 7 bone`], ["Autumn", "All of it, five months later.", `${SKY}; line 80 94 80 50 flesh 7; dot 80 36 24 blood; dot 58 48 14 blood; dot 102 48 14 blood; dot 40 86 4 blood; dot 118 82 4 blood`]] },
    ],
    approach: [
      { id: "trailer", stuck: 3, hours: 18, by: "Sage", short: "Trailer: play or story?", q: "Does the trailer open on play, or on story?", pick: "A", pickWhy: "Most people leave after four seconds.", options: [["Play", "A jump, a fall, a laugh.", `${SKY}; line 10 80 60 80 bone 4; line 100 80 150 80 bone 4; dot 80 38 9 blood; line 48 72 72 44 flesh 2`], ["Story", "A light in a window, and a voice.", `${SKY}; rect 56 24 48 52 bile; line 80 24 80 76 tar 4; line 56 50 104 50 tar 4`]] },
      { id: "testers", stuck: 2, hours: 22, by: "Sage", short: "Who tests it first?", q: "Who plays it before everyone else?", pick: "A", options: [["Fifty friends", "Kind, quick, and quiet about it.", `${SKY}; dot 50 50 12 bone; dot 80 50 12 flesh; dot 110 50 12 blood`], ["Anyone who asks", "Honest, loud, and public.", `${SKY}; ${[20, 44, 68, 92, 116, 140].map((x, i) => `dot ${x} ${34 + (i % 2) * 10} 7 bone; dot ${x} ${62 + (i % 3) * 7} 7 blood`).join("; ")}`]] },
    ],
    detail: [
      { id: "icon", stuck: 1, hours: 10, by: "Sage", short: "App icon", q: "Which icon?", pick: "B", pickWhy: "It still reads when it is small.", options: [["The lantern", "", "rect 0 0 160 100 tar; rect 44 14 72 72 vein; dot 80 52 18 bile; rect 70 26 20 8 bone"], ["The eye", "", "rect 0 0 160 100 tar; rect 44 14 72 72 blood; dot 80 50 22 bone; dot 80 50 10 tar"]] },
      { id: "press", stuck: 0, hours: 11, by: "Sage", short: "A writer wants a look", q: "Someone who writes about small games asked for an early copy.", why: "We sent nothing. Steer it your way in the note if you want us to." },
    ],
  },
};

// Quest, level, how much waits on it, hours old, who asks, the question, two answers, the lean.
const MORE = `
Game|direction|3|44|Moss|Does the story end, or does the world just go on?|It ends|It goes on|A
Game|approach|2|28|Reed|Can you save anywhere, or only by a fire?|Anywhere|By a fire|B
Game|approach|2|22|Fern|When a friend drops out, does the game wait for them?|It waits|It goes on|B
Game|approach|1|18|Moss|Do enemies get harder when more people play?|Harder|More of them|B
Game|approach|1|16|Reed|Can you turn off the shaking camera?|Yes, in settings|Take it out|B
Game|approach|4|33|Moss|Do we rebuild the cave levels for two players?|Rebuild all four|Cut two of them|B
Game|detail|0|11|Fern|How long is a night, in real minutes?|Six|Ten|A
Game|detail|0|10|Reed|Does the lantern run out of oil?|It runs out|Never|A
Game|detail|0|8|Moss|Can you pet the dog while you carry something?|Yes|No|A
Game|detail|0|7|Reed|Is the pause screen dark or blurred?|Dark|Blurred|A
Game|detail|1|6|Fern|What happens when you fall in the river?|You wash ashore|You start again|A
Shop|direction|3|48|Clay|Do we sell the soundtrack on its own?|On its own|Only with the game|B
Shop|approach|2|31|Clay|Which countries get their own price?|The ten biggest|All of them|A
Shop|approach|1|25|Sage|Do we take part in the spring sale?|Yes, 20% off|Not in year one|B
Shop|approach|1|19|Clay|Can a family share one copy?|Up to five people|One copy each|A
Shop|detail|0|13|Clay|Does the receipt come from us or from the store?|From us|From the store|B
Shop|detail|0|9|Sage|Which picture is first on the store page?|Two at a fire|The big wolf|A
Shop|detail|0|4|Clay|Do we show the price before or after the trailer?|Before|After|B
Town|direction|3|37|Wren|Can the town be lost for good?|It can burn down|It always stands|B
Town|approach|2|29|Wren|Do people remember what you did yesterday?|They remember|Each day is new|A
Town|approach|2|21|Fern|Can you build your own house, or only find one?|Build|Find|B
Town|approach|1|17|Wren|Do children live in the town?|Yes|Only grown-ups|A
Town|detail|0|15|Fern|How many people live there on day one?|Nine|Twenty|A
Town|detail|0|12|Wren|Is the market on one day, or every day?|One day a week|Every day|A
Town|detail|0|9|Fern|What does the church bell mean?|Night is coming|It tells the time|A
Town|detail|0|5|Wren|Does the baker sell bread, or only give it away?|Sells it|Gives it away|B
Launch|direction|3|41|Sage|Do we launch everywhere at once, or in one country first?|One country first|Everywhere|A
Launch|approach|2|34|Sage|Do we let people stream it before launch day?|Yes|Not until launch|A
Launch|approach|2|27|Clay|Who answers players in the first week?|All of us in turn|Sage alone|A
Launch|approach|1|20|Sage|Do we open a chat room for players?|Open one|Wait for 500 players|B
Launch|approach|1|14|Sage|Is there a demo?|The first night|No demo|A
Launch|detail|0|10|Clay|What time of day do we press the button?|Ten in the morning|Midnight|A
Launch|detail|0|8|Sage|Do we write to the people who left an email in 2024?|Write to them|Leave them be|A
Launch|detail|0|6|Sage|How long is the launch post?|One paragraph|A full page|A
${[
  "Game|approach|2|26|Fern|Do you choose a character, or are you always the same one?|Choose|Always the same|A",
  "Game|approach|1|24|Moss|Can you lose things you carry?|Only at night|Never|A",
  "Game|approach|1|23|Reed|Does the map draw itself as you walk?|As you walk|All there at once|A",
  "Game|approach|0|21|Fern|Is there a way to play it without fighting?|Yes, always|Not in chapter one|A",
  "Game|detail|0|19|Moss|What colour is fog?|Green|Grey|B",
  "Game|detail|0|17|Reed|Do footsteps sound different on snow?|Yes|Later|A",
  "Game|detail|0|14|Fern|How many things fit in the bag?|Eight|Twelve|A",
  "Game|detail|0|13|Reed|Should the phone buzz when you get hit?|A short buzz|No buzz|A",
  "Game|detail|0|12|Moss|Does the dog have a name, or do you name it?|You name it|It is Biscuit|B",
  "Game|detail|0|4|Fern|Do leaves fall in every season?|Only in autumn|Always|A",
  "Shop|approach|2|32|Sage|Do we print a boxed copy?|After launch|Never|A",
  "Shop|approach|1|28|Clay|Do testers get the finished game free?|Free|Half price|A",
  "Shop|approach|1|23|Clay|Do we sell it on our own site as well?|Yes|Only in the stores|B",
  "Shop|approach|0|20|Sage|Do students pay less?|Half price|Same price|B",
  "Shop|detail|0|18|Clay|How many pictures go on the store page?|Five|Ten|A",
  "Shop|detail|0|16|Sage|Which quote goes at the top of the page?|The funny one|The kind one|A",
  "Shop|detail|0|12|Clay|Is the price $12 or $11.99?|$12|$11.99|A",
  "Shop|detail|0|10|Clay|Do we list the soundtrack as a feature?|List it|Leave it out|B",
  "Shop|detail|0|6|Sage|Do we say how long the game is?|About nine hours|Say nothing|A",
  "Shop|detail|0|3|Clay|Does the wishlist button come before Buy?|Before|After|A",
  "Town|approach|2|26|Wren|Do people move away if you never talk to them?|They move|They stay|B",
  "Town|approach|1|25|Fern|Is there a wall around the town?|A low one|No wall|A",
  "Town|approach|1|22|Wren|Can you be thrown out of the inn?|Yes|No|A",
  "Town|approach|0|19|Fern|Do animals walk through the streets?|Yes|Only the dog|A",
  "Town|detail|0|16|Wren|What is the town called?|Low Lantern|Ember|A",
  "Town|detail|0|14|Fern|What grows in the gardens?|Cabbages|Flowers|A",
  "Town|detail|0|11|Wren|Does the clock in the square work?|It is stuck|It works|A",
  "Town|detail|0|10|Fern|How many dogs are there?|One|One at each house|A",
  "Town|detail|0|7|Wren|Do windows light up one by one?|One by one|All at once|A",
  "Town|detail|0|4|Fern|Is the well deep enough to fall into?|Yes|It has a lid|B",
  "Launch|approach|2|30|Sage|Do we tell people the date now, or wait until we are sure?|Now|Wait|B",
  "Launch|approach|1|26|Clay|Do we fix small bugs in the first week, or the first day?|First day|First week|A",
  "Launch|approach|1|23|Sage|Do we pay for adverts?|None|A small test|B",
  "Launch|approach|0|18|Sage|Do we show the game at the winter fair?|Go|Skip it|A",
  "Launch|detail|0|16|Clay|Who presses the button?|Moss|All of us|B",
  "Launch|detail|0|13|Sage|Does the trailer have words in it?|Three words|None|A",
  "Launch|detail|0|12|Sage|Is the first post a picture or a clip?|A clip|A picture|A",
  "Launch|detail|0|9|Clay|Do we thank testers by name?|By name|All together|A",
  "Launch|detail|0|7|Sage|Do we turn on comments?|On|Off|A",
  "Launch|detail|0|3|Clay|Is there cake?|Cake|Two cakes|B",
].join("\n")}`.trim().split("\n").map((l) => l.split("|"));

export const sample = (now: number): Happened[] => [...MORE.flatMap(([area, level, stuck, hours, by, q = "", a, b, pick], i): Happened[] => [{ do: "add", at: now - Number(hours) * 3_600_000, d: decision({ id: `more-${i}`, area, level, stuck: Number(stuck), by, short: q.length > 31 ? `${q.slice(0, 30)}…` : q, q, pick, options: [{ k: "A", s: a }, { k: "B", s: b }] }) }]), ...Object.entries(ASKS).flatMap(([area, levels]) => Object.entries(levels).flatMap(([level, asks]) => asks.map((a): Happened => ({
  do: "add", at: now - a.hours * 3_600_000,
  d: decision({ ...a, area, level, options: (a.options ?? []).map(([s, t, draw], i) => ({ k: "ABCD"[i], s, ...(t ? { t } : {}), draw })) }),
}))))];
