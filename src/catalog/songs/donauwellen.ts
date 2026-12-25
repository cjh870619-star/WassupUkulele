import chordpro from './donauwellen.cho?raw';
// A단조 3/4, 첫째 주제 16마디 + 둘째 주제 16마디 + 첫째 주제 15마디. 붙임줄로 이어지는 긴 음은 쉼표로 적음
const FIRST =
  'E4:3 | E4:1 G#4:1 A4:1 | B4:3 | B4:1 G#4:1 E4:1 | C5:3 | C5:1 B4:1 A4:1 | E5:3 | r:3 | ' +
  'F5:3 | F5:1 E5:1 D5:1 | E5:3 | E5:1 D5:1 C5:1 | B4:3 | B4:1 C5:1 B4:1 | A4:3 | r:3 |';
const SECOND =
  'A5:1 A5:1.5 A5:0.5 | A5:1 A5:1.5 A5:0.5 | A5:1 G5:1.5 F#5:0.5 | G5:3 | ' +
  'F5:1 F5:1.5 F5:0.5 | F5:1 F5:1.5 F5:0.5 | F5:1 E5:1.5 D#5:0.5 | E5:3 | ' +
  'D5:1 D5:1.5 D5:0.5 | D5:1 D5:1.5 D5:0.5 | D5:1 C5:1.5 B4:0.5 | A4:2 A5:1 | ' +
  'F5:1 D5:1 B4:1 | C5:2 B4:1 | A4:3 | r:3 |';
export default { chordpro, melody: [FIRST, SECOND, FIRST.replace(/ r:3 \|$/, '')].join(' ') };
