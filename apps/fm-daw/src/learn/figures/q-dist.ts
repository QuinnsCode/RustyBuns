// Q Dist's board, read once for every board figure that draws it (board-data.ts does the reading): the files are the
// kit's own, bundled as text with the figure that asks, so the lesson shows the board you would order.
import svg from "../../../circuits/q-dist/pcb.svg?raw";
import edge from "../../../circuits/q-dist/gerbers/Edge_Cuts.gbr?raw";
import circuit from "../../../circuits/q-dist.circuit.json?raw";
import { netsOf, readBoardSvg, traceNets, type Board, type Net } from "./board-data.ts";

export interface QDist { board: Board; nets: Net[]; traceNet: number[] }
let made: QDist | null = null;
export function qDist(): QDist {
  if (made) return made;
  const board = readBoardSvg(svg, edge), nets = netsOf(JSON.parse(circuit));
  made = { board, nets, traceNet: traceNets(board, nets) };
  return made;
}
