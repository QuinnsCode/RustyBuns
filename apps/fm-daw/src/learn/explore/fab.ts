// Explore, Make a board, 4 (#7423): a fab makes a board from a few files: one picture per layer and a list of holes.
// The young twin of `fab-files`.
import type { ExploreLesson } from "../explore.ts";

export const lesson: ExploreLesson = {
  id: "explore-fab",
  level: "explore",
  path: "explore-boards",
  title: "Send it to the factory: fab files",
  minutes: 10,
  toy: { figure: "toy-films", say: "Pick a file and see the one picture it holds. Pick All and they stack back into Q Dist's board." },
  steps: [
    { say: "Nobody at a board factory redraws your design. They work from a short stack of files you send: a drawing of every layer, one file each, and a list saying where to drill.", figure: "toy-films", set: { file: "all" },
      term: { word: "fab", means: "short for fabrication: the factory that makes bare boards." } },
    { say: "Each layer's picture is its own file. It is text a machine reads like a list of pen moves: go here, draw a line to there, flash a round pad. This one holds only the top copper, with its pads and via rings.", figure: "toy-films", set: { file: "top" },
      term: { word: "Gerber file", means: "a text file holding one board layer's drawing, shape by shape." } },
    { say: "Here are Q Dist's real files being read. Pick a file and slide Read: each command in the text draws one more piece. The drill file's own format has a name too: Excellon.", figure: "gerber-draw" },
    { say: "A Gerber never draws the holes. Another file names each one: where it goes and how wide it is. Q Dist needs 85 holes in 6 sizes: one for each pin, and one for each via, a small hole that joins the copper on the two sides.", figure: "toy-films", set: { file: "holes" },
      term: { word: "drill file", means: "a list of a board's holes: where each goes and how wide it is." } },
    { say: "Before it makes anything, the fab checks the files against what its machines can do: no gap or trace too thin, no hole too small, no copper too close to the edge. Q Dist's outline is a plain 58 by 68 mm rectangle.", figure: "toy-films", set: { file: "outline" } },
  ],
  tryIt: { say: "In Circuit Lab, choose Q Dist, then press Kit. The zip it saves is what you would send a fab: inside, find one Gerber file for each layer, and the drill file.", href: "/builder.html" },
  real: { say: "Read Gerber commands line by line, and find which of Q Dist's holes a low-cost fab would turn down.", lesson: "fab-files" },
  canNow: "say what a fab needs, and what a Gerber file and a drill file hold",
};
