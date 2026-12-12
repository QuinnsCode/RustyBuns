// Makes public/music.mp3, the page's music: the trailer's score (trailer/score.ts), which fades in and out, so on a loop
// it breathes out and back in with no hard seam. The headphone button plays it.
//   bun apps/coffeelamp/music.ts
const dir = import.meta.dir;
await Bun.$`bun ${dir}/trailer/score.ts`;
await Bun.$`ffmpeg -loglevel error -y -i ${dir}/trailer/out/score.wav -c:a libmp3lame -b:a 128k -ar 44100 ${dir}/public/music.mp3`;
console.log(`${dir}/public/music.mp3`);
