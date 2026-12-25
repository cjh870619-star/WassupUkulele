import chordpro from './deck-the-hall.cho?raw';
// F조 4/4, 16마디(A A B A')
const HEAD = 'C5:1.5 Bb4:0.5 A4:1 G4:1 | F4:1 G4:1 A4:1 F4:1 |';
const A = `${HEAD} G4:0.5 A4:0.5 Bb4:0.5 G4:0.5 A4:1.5 G4:0.5 | F4:1 E4:1 F4:2 |`;
export default {
  chordpro,
  melody: [
    A, A,
    'G4:1.5 A4:0.5 Bb4:1 G4:1 | A4:1.5 Bb4:0.5 C5:1 G4:1 | A4:0.5 B4:0.5 C5:1 D5:0.5 E5:0.5 F5:1 | E5:1 D5:1 C5:2 |',
    HEAD, 'D5:0.5 D5:0.5 D5:0.5 D5:0.5 C5:1.5 Bb4:0.5 | A4:1 G4:1 F4:2 |',
  ].join(' '),
};
