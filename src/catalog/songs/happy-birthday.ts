import chordpro from './happy-birthday.cho?raw';
// C조 3/4, 여린내기 1마디 + 8마디 × 2
const BODY = 'A4:1 G4:1 C5:1 | B4:2 G4:0.5 G4:0.5 | A4:1 G4:1 D5:1 | C5:2 G4:0.5 G4:0.5 | G5:1 E5:1 C5:1 | B4:1 A4:1 F5:0.5 F5:0.5 | E5:1 C5:1 D5:1 |';
export default { chordpro, melody: ['r:2 G4:0.5 G4:0.5 |', BODY, 'C5:2 G4:0.5 G4:0.5 |', BODY, 'C5:3 |'].join(' ') };
