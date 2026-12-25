import chordpro from './home-sweet-home.cho?raw';
// C조 4/4, 여린내기 1마디 + 절 16마디 + 후렴 8마디
const A = 'E4:1.5 F4:0.5 F4:1 G4:1 |';
const TURN = 'F4:1.5 E4:0.5 F4:1 D4:1 |';
const B = 'C5:1.5 B4:0.5 A4:1 G4:1 | G4:2 E4:1 G4:1 |';
export default {
  chordpro,
  melody: [
    'r:3 C4:0.5 D4:0.5 |',
    A, 'G4:1.5 E4:0.5 E4:1 G4:1 |', TURN, 'E4:2 r:1 C4:0.5 D4:0.5 |',
    A, 'G4:2 E4:1 G4:1 |', TURN, 'C4:2 r:1 G4:0.5 G4:0.5 |',
    B, TURN, 'E4:2 r:1 G4:0.5 G4:0.5 |',
    B, TURN, 'C4:4 |',
    'G4:4 | F4:2 D4:2 | C4:1 r:1 D4:1 r:1 | E4:2 r:1 G4:1 |',
    'C5:1.5 B4:0.5 A4:1.5 G4:0.5 | G4:2 E4:1 G4:1 |', TURN, 'C4:4 |',
  ].join(' '),
};
