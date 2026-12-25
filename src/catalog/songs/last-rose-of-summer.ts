import chordpro from './last-rose-of-summer.cho?raw';
// C조 3/4, 여린내기 1마디 + 16마디(A A B A)
const A = 'E4:1 C5:0.5 B4:0.5 A4:0.75 G4:0.25 | G4:0.5 E4:1.5 C4:0.75 D4:0.25 | E4:0.5 G4:1 E4:0.5 D4:0.75 C4:0.25 |';
export default {
  chordpro,
  melody: [
    'r:2 C4:0.75 D4:0.25 |',
    A, 'C4:2 C4:0.75 D4:0.25 |',
    A, 'C4:2 G4:0.75 E4:0.25 |',
    'C5:1.5 B4:0.5 A4:0.75 G4:0.25 | G4:1 E4:1 G4:0.75 E4:0.25 | C5:1 C5:0.5 B4:0.5 A4:0.5 G#4:0.5 | A4:1 C5:1 C4:0.75 D4:0.25 |',
    A, 'C4:3 |',
  ].join(' '),
};
