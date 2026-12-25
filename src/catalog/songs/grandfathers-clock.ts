import chordpro from './grandfathers-clock.cho?raw';
// C조 4/4, 여린내기 1마디 + 절 16마디 + 후렴 8마디
const A = 'C5:1 B4:0.5 C5:0.5 D5:1 C5:0.5 D5:0.5 | E5:1 F5:0.5 E5:0.5 A4:1 D5:0.5 D5:0.5 |';
const B = 'G5:1 E5:0.75 D5:0.25 C5:1 B4:0.5 C5:0.5 |';
const STOP = 'C5:0.5 r:1.5 D5:0.5 r:1.5 | E5:0.25 E5:0.25 E5:0.5 F5:0.75 E5:0.25 A4:1 D5:0.5 D5:0.5 | C5:2 B4:2 |';
const TICK = 'C5:1 G4:0.5 G4:0.5 A4:0.5 G4:0.5 G4:1 | E4:0.5 r:0.5 G4:0.5 r:0.5 E4:0.5 r:0.5 G4:0.5 G4:0.5 |';
export default {
  chordpro,
  melody: [
    'r:3 G4:1 |',
    A, 'C5:1 C5:0.5 C5:0.5 B4:1 A4:0.5 B4:0.5 | C5:2.5 r:0.5 G4:0.5 G4:0.5 |',
    A, 'C5:1 C5:0.5 C5:0.5 B4:0.5 A4:0.5 B4:1 | C5:2.5 r:0.5 C5:0.5 E5:0.5 |',
    B, 'D5:0.5 C5:0.5 B4:0.5 A4:0.5 G4:1 C5:0.5 E5:0.5 |', B, 'D5:3 G4:0.5 G4:0.5 |',
    STOP, 'C5:3 G4:0.5 G4:0.5 |', TICK, TICK, STOP, 'C5:4 |',
  ].join(' '),
};
