import chordpro from './long-long-ago.cho?raw';
// A조 4/4, 16마디(A A' B A')
const HEAD = 'A4:1 A4:0.5 B4:0.5 C#5:1 C#5:0.5 D5:0.5 | E5:1 F#5:0.5 E5:0.5 C#5:2 |';
const END = 'E5:1 D5:0.5 C#5:0.5 B4:1 C#5:0.5 B4:0.5 | A4:4 |';
const MID = 'E5:1 D5:0.5 C#5:0.5 B4:1 E4:0.5 E4:0.5 | D5:1 C#5:0.5 B4:0.5 A4:2 |';
export default {
  chordpro,
  melody: [HEAD, 'E5:1 D5:0.5 C#5:0.5 B4:2 | D5:1 C#5:0.5 B4:0.5 A4:2 |', HEAD, END, MID, MID, HEAD, END].join(' '),
};
