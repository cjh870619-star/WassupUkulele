import chordpro from './my-bonnie.cho?raw';
// C조 3/4, 여린내기 1마디 + 절 16마디 + 후렴 15마디. 붙임줄로 이어지는 긴 음은 쉼표로 적음
const HEAD = 'E5:1 D5:1 C5:1 | D5:1 C5:1 A4:1 | G4:1 E4:2 | r:2 G4:1 |';
const BRING = 'G4:3 | C5:3 | A4:3 | D5:2 C5:1 | B4:1 B4:1 B4:1 | B4:1 A4:1 B4:1 |';
export default {
  chordpro,
  melody: [
    'r:2 G4:1 |',
    HEAD, 'E5:1 D5:1 C5:1 | C5:1 B4:1 C5:1 | D5:3 | r:2 G4:1 |',
    HEAD, 'A4:1 D5:1 C5:1 | B4:1 A4:1 B4:1 | C5:3 | r:3 |',
    BRING, 'C5:2 D5:1 | E5:3 |', BRING, 'C5:3 |',
  ].join(' '),
};
