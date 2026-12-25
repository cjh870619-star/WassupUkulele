import chordpro from './lightly-row.cho?raw';
// C조 4/4, 16마디
const HEAD = 'G4:1 E4:1 E4:2 | F4:1 D4:1 D4:2 |';
const END = 'C4:1 E4:1 G4:1 G4:1 | E4:4 |';
export default {
  chordpro,
  melody: [
    HEAD, 'C4:1 D4:1 E4:1 F4:1 | G4:1 G4:1 G4:2 |', HEAD, END,
    'D4:1 D4:1 D4:1 D4:1 | D4:1 E4:1 F4:2 | E4:1 E4:1 E4:1 E4:1 | E4:1 F4:1 G4:2 |', HEAD, END,
  ].join(' '),
};
