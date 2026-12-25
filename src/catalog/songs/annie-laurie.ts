import chordpro from './annie-laurie.cho?raw';
// C조 4/4, 여린내기 1마디 + 16마디
const HEAD = 'C4:1.5 C4:0.5 C5:1.5 B4:0.5 | B4:1 A4:2 A4:1 |';
const RISE = 'C5:1.5 C5:0.5 D5:1.5 D5:0.5 |';
export default {
  chordpro,
  melody: [
    'r:3 E4:0.75 D4:0.25 |',
    HEAD, 'G4:1.5 E4:0.5 E4:1 D4:0.5 C4:0.5 | D4:3 E4:0.75 D4:0.25 |',
    HEAD, 'G4:1.5 E4:0.5 D4:1.5 C4:0.5 | C4:2 r:1 G4:1 |',
    RISE, 'E5:3 G4:1 |', RISE, 'E5:3 E5:0.75 D5:0.25 |',
    'C5:1.5 B4:0.5 A4:1 C5:0.5 A4:0.5 | G4:1 E4:2 E4:0.75 D4:0.25 | C4:0.5 C5:1 E4:0.5 D4:1.5 C4:0.5 | C4:4 |',
  ].join(' '),
};
