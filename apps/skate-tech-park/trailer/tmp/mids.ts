import { TAKES } from "../stage.ts";
console.log(TAKES.map((t) => (t.start + t.seconds / 2).toFixed(2)).join(","));
console.error(TAKES.map((t, i) => `${i} ${t.name} ${t.from} @${t.start.toFixed(1)}`).join("\n")); process.exit(0);
