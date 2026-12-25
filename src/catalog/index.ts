/**
 * 무료판 D8: 곡 받기 목록(동호인용).
 * - 권리를 확인한 곡(저작권 만료곡)과 창작곡만 싣는다. 판정 근거·출처·확인일은 src/builtin/LICENSES.md 6~8장
 * - 곡 파일(./songs/<id>.ts + .cho)은 빌드 때 곡마다 따로 떨어진 정적 파일(같은 사이트)이 되고, '받기'를 누를 때 내려받는다.
 *   서버·계정 없음. 서비스 워커가 미리 받아 두므로 오프라인에서도 목록·받기가 된다.
 * - 받은 곡은 내 라이브러리(가져온 곡)에 저장한다. id = 'catalog-<id>'라 같은 곡을 두 번 받으면 기존 곡을 연다.
 *
 * 목록 정보(chords·timeSig·bpm)는 곡 파일과 같아야 한다 → test/unit/catalog.test.ts가 확인한다.
 */
import type { Song, TimeSig } from '../store/types.ts';
import { parseMelody } from '../builtin/melody.ts';
import { getMeta, parseChordPro } from '../music/index.ts';
import { resolveStrumId } from '../ui/builtin.ts';

/** 목록 분류(곡이 많아 골라 보기용) */
export type CatalogGroup = 'kids' | 'folk' | 'carol' | 'inst';
export const CATALOG_GROUPS: readonly CatalogGroup[] = ['kids', 'folk', 'carol', 'inst'];
export const CATALOG_GROUP_LABEL: Record<CatalogGroup, string> = { kids: '동요', folk: '민요·가곡', carol: '캐럴·찬송', inst: '연주곡' };

export interface CatalogEntry {
  id: string;
  /** 앱에 보일 제목(곡 파일 {title}과 같음) */
  title: string;
  /** 우리말로 널리 부르는 이름(검색·목록 보조) */
  koTitle?: string;
  artist: string;
  license: 'public-domain' | 'original';
  group: CatalogGroup;
  /** 곡 조(곡 파일 {key}와 같음) */
  key: string;
  timeSig: TimeSig;
  bpm: number;
  strumPatternId: string;
  /** 사용 코드(등장 순, 중복 없음) */
  chords: string[];
}

export interface CatalogBody {
  chordpro: string;
  /** src/builtin/melody.ts 표기 */
  melody?: string;
}

export const CATALOG: readonly CatalogEntry[] = [
  { id: 'an-die-freude', title: 'An die Freude (Ode to Joy)', koTitle: '환희의 송가', artist: 'Schiller / Beethoven', license: 'public-domain', group: 'folk', key: 'C', timeSig: '4/4', bpm: 100, strumPatternId: 'basic44', chords: ['C', 'G7'] },
  { id: 'wiegenlied', title: "Guten Abend, gut' Nacht (Wiegenlied)", koTitle: '브람스의 자장가', artist: 'Brahms', license: 'public-domain', group: 'folk', key: 'C', timeSig: '3/4', bpm: 84, strumPatternId: 'waltz34', chords: ['C', 'G7', 'F'] },
  { id: 'joy-to-the-world', title: 'Joy to the World', koTitle: '기쁘다 구주 오셨네', artist: 'Isaac Watts / Lowell Mason', license: 'public-domain', group: 'carol', key: 'C', timeSig: '4/4', bpm: 88, strumPatternId: 'basic44', chords: ['C', 'G7', 'F'] },
  { id: 'die-lore-ley', title: 'Die Lore-Ley', koTitle: '로렐라이', artist: 'Heine / Silcher', license: 'public-domain', group: 'folk', key: 'C', timeSig: '6/8', bpm: 138, strumPatternId: 'six8', chords: ['C', 'G7', 'F'] },
  { id: 'aura-lea', title: 'Aura Lea', koTitle: '아우라 리', artist: 'W. W. Fosdick / George R. Poulton', license: 'public-domain', group: 'folk', key: 'C', timeSig: '4/4', bpm: 80, strumPatternId: 'basic44', chords: ['C', 'G7', 'F', 'E7', 'Am', 'C7'] },
  { id: 'santa-lucia', title: 'Santa Lucia', koTitle: '산타 루치아', artist: 'Teodoro Cottrau / 나폴리 전래', license: 'public-domain', group: 'folk', key: 'C', timeSig: '3/4', bpm: 100, strumPatternId: 'waltz34', chords: ['C', 'G7', 'F', 'Am', 'Dm'] },
  { id: 'maggie', title: 'When You and I Were Young, Maggie', koTitle: '매기의 추억', artist: 'George W. Johnson / J. A. Butterfield', license: 'public-domain', group: 'folk', key: 'C', timeSig: '4/4', bpm: 84, strumPatternId: 'basic44', chords: ['C', 'C7', 'F', 'Am', 'Dm', 'G7', 'G'] },
  // 12-25 추가 10곡(판정·출처: LICENSES.md 7장)
  { id: 'happy-birthday', title: 'Happy Birthday to You', koTitle: '생일 축하 노래', artist: 'Patty S. Hill / Mildred J. Hill', license: 'public-domain', group: 'kids', key: 'C', timeSig: '3/4', bpm: 100, strumPatternId: 'waltz34', chords: ['C', 'G7', 'F'] },
  { id: 'home-sweet-home', title: 'Home, Sweet Home', koTitle: '즐거운 나의 집', artist: 'John Howard Payne / Henry Bishop', license: 'public-domain', group: 'folk', key: 'C', timeSig: '4/4', bpm: 80, strumPatternId: 'basic44', chords: ['C', 'F', 'G7'] },
  { id: 'grandfathers-clock', title: "My Grandfather's Clock", koTitle: '할아버지의 시계', artist: 'Henry Clay Work', license: 'public-domain', group: 'folk', key: 'C', timeSig: '4/4', bpm: 104, strumPatternId: 'basic44', chords: ['C', 'G7', 'F', 'Am'] },
  { id: 'annie-laurie', title: 'Annie Laurie', koTitle: '애니 로리', artist: 'William Douglas / Lady John Scott', license: 'public-domain', group: 'folk', key: 'C', timeSig: '4/4', bpm: 76, strumPatternId: 'basic44', chords: ['C', 'F', 'G7', 'G', 'E7', 'Am'] },
  { id: 'last-rose-of-summer', title: 'The Last Rose of Summer', koTitle: '한 떨기 장미꽃', artist: 'Thomas Moore / 아일랜드 전래', license: 'public-domain', group: 'folk', key: 'C', timeSig: '3/4', bpm: 72, strumPatternId: 'waltz34', chords: ['C', 'F', 'G7', 'Am', 'E7'] },
  { id: 'my-bonnie', title: 'My Bonnie Lies over the Ocean', koTitle: '마이 보니', artist: '전래 / Charles E. Pratt 출판', license: 'public-domain', group: 'folk', key: 'C', timeSig: '3/4', bpm: 120, strumPatternId: 'waltz34', chords: ['C', 'F', 'G7', 'Dm', 'C7'] },
  { id: 'long-long-ago', title: 'Long, Long Ago', koTitle: '롱 롱 어고', artist: 'Thomas Haynes Bayly', license: 'public-domain', group: 'folk', key: 'A', timeSig: '4/4', bpm: 96, strumPatternId: 'basic44', chords: ['A', 'E7'] },
  { id: 'lightly-row', title: 'Lightly Row', koTitle: '나비야', artist: '독일 전래(Hänschen klein)', license: 'public-domain', group: 'kids', key: 'C', timeSig: '4/4', bpm: 100, strumPatternId: 'basic44', chords: ['C', 'G7'] },
  { id: 'donauwellen', title: 'Donauwellen', koTitle: '도나우강의 잔물결', artist: 'Ion Ivanovici', license: 'public-domain', group: 'inst', key: 'Am', timeSig: '3/4', bpm: 132, strumPatternId: 'waltz34', chords: ['E7', 'Am', 'A7', 'Dm', 'F', 'C'] },
  { id: 'deck-the-hall', title: 'Deck the Hall', koTitle: '홀을 장식하세', artist: 'Thomas Oliphant / 웨일스 전래', license: 'public-domain', group: 'carol', key: 'F', timeSig: '4/4', bpm: 120, strumPatternId: 'basic44', chords: ['F', 'C7', 'Dm', 'C', 'G7'] },
  // 12-25 추가 90곡(판정·출처: LICENSES.md 8장)
  { id: 'yankee-doodle', title: 'Yankee Doodle', koTitle: '양키 두들', artist: '영미 전래', license: 'public-domain', group: 'kids', key: 'C', timeSig: '4/4', bpm: 132, strumPatternId: 'basic44', chords: ['C', 'G7', 'Am', 'F'] },
  { id: 'rock-a-bye-baby', title: 'Rock-a-bye, Baby', koTitle: '자장자장 우리 아기(미국 자장가)', artist: '영미 전래', license: 'public-domain', group: 'kids', key: 'C', timeSig: '6/8', bpm: 126, strumPatternId: 'six8', chords: ['C', 'G7'] },
  { id: 'did-you-ever-see-a-lassie', title: 'Did You Ever See a Lassie?', koTitle: '라시를 본 적 있니', artist: '미국 전래', license: 'public-domain', group: 'kids', key: 'C', timeSig: '3/4', bpm: 132, strumPatternId: 'waltz34', chords: ['C', 'G7'] },
  { id: 'london-bridge', title: 'London Bridge Is Falling Down', koTitle: '런던 다리', artist: '영국 전래', license: 'public-domain', group: 'kids', key: 'C', timeSig: '4/4', bpm: 120, strumPatternId: 'basic44', chords: ['C', 'G7'] },
  { id: 'hickory-dickory-dock', title: 'Hickory, Dickory, Dock', koTitle: '똑딱똑딱 시계와 생쥐', artist: '영국 전래', license: 'public-domain', group: 'kids', key: 'C', timeSig: '6/8', bpm: 150, strumPatternId: 'six8', chords: ['C', 'G7', 'F'] },
  { id: 'mulberry-bush', title: 'Here We Go Round the Mulberry Bush', koTitle: '뽕나무 주위를 돌자', artist: '영국 전래', license: 'public-domain', group: 'kids', key: 'C', timeSig: '6/8', bpm: 160, strumPatternId: 'six8', chords: ['C', 'G7'] },
  { id: 'three-blind-mice', title: 'Three Blind Mice', koTitle: '생쥐 세 마리', artist: '영국 전래', license: 'public-domain', group: 'kids', key: 'C', timeSig: '6/8', bpm: 168, strumPatternId: 'six8', chords: ['C', 'G7', 'F'] },
  { id: 'lavenders-blue', title: "Lavender's Blue", koTitle: '라벤더는 파랗고', artist: '영국 전래', license: 'public-domain', group: 'kids', key: 'F', timeSig: '6/8', bpm: 144, strumPatternId: 'six8', chords: ['F', 'C7', 'Dm'] },
  { id: 'oh-how-lovely-is-the-evening', title: 'Oh, How Lovely Is the Evening', koTitle: '아름다운 저녁 종', artist: '독일 전래', license: 'public-domain', group: 'kids', key: 'C', timeSig: '3/4', bpm: 112, strumPatternId: 'waltz34', chords: ['C', 'F'] },
  { id: 'pussy-cat-pussy-cat', title: 'Pussy Cat, Pussy Cat', koTitle: '야옹아 어디 갔었니', artist: '영국 전래', license: 'public-domain', group: 'kids', key: 'C', timeSig: '6/8', bpm: 150, strumPatternId: 'six8', chords: ['C', 'G7', 'F'] },
  { id: 'alle-meine-entchen', title: 'Alle meine Entchen', koTitle: '내 작은 오리들', artist: '독일 전래', license: 'public-domain', group: 'kids', key: 'C', timeSig: '4/4', bpm: 116, strumPatternId: 'basic44', chords: ['C', 'F', 'G7'] },
  { id: 'fuchs-du-hast-die-gans-gestohlen', title: 'Fuchs, du hast die Gans gestohlen', koTitle: '여우야 여우야(독일 동요)', artist: 'Ernst Anschütz / 독일 전래', license: 'public-domain', group: 'kids', key: 'F', timeSig: '4/4', bpm: 126, strumPatternId: 'basic44', chords: ['F', 'Dm', 'C7'] },
  { id: 'kuckuck-kuckuck', title: "Kuckuck, Kuckuck, ruft's aus dem Wald", koTitle: '뻐꾸기', artist: 'Hoffmann von Fallersleben / 오스트리아 전래', license: 'public-domain', group: 'kids', key: 'C', timeSig: '3/4', bpm: 120, strumPatternId: 'waltz34', chords: ['C', 'G7'] },
  { id: 'winter-ade', title: 'Winter, ade!', koTitle: '겨울아 안녕', artist: 'Hoffmann von Fallersleben / 독일 전래', license: 'public-domain', group: 'kids', key: 'C', timeSig: '3/4', bpm: 116, strumPatternId: 'waltz34', chords: ['C', 'G7'] },
  { id: 'komm-lieber-mai', title: 'Komm, lieber Mai, und mache', koTitle: '봄을 기다리며', artist: 'C. A. Overbeck / Mozart', license: 'public-domain', group: 'kids', key: 'C', timeSig: '6/8', bpm: 138, strumPatternId: 'six8', chords: ['C', 'F', 'G7'] },
  { id: 'der-kuckuck-und-der-esel', title: 'Der Kuckuck und der Esel', koTitle: '뻐꾸기와 당나귀', artist: 'Hoffmann von Fallersleben / C. F. Zelter', license: 'public-domain', group: 'kids', key: 'C', timeSig: '4/4', bpm: 104, strumPatternId: 'basic44', chords: ['C', 'F', 'G7'] },
  { id: 'hopp-hopp-hopp', title: 'Hopp, hopp, hopp!', koTitle: '말아 달려라', artist: 'Karl Hahn / C. G. Hering', license: 'public-domain', group: 'kids', key: 'C', timeSig: '4/4', bpm: 132, strumPatternId: 'basic44', chords: ['C', 'G7'] },
  { id: 'schlaf-kindlein-schlaf', title: 'Schlaf, Kindlein, schlaf', koTitle: '잘 자라 아가야(독일 자장가)', artist: '독일 전래', license: 'public-domain', group: 'kids', key: 'C', timeSig: '4/4', bpm: 92, strumPatternId: 'basic44', chords: ['C', 'G7', 'F'] },
  { id: 'kommt-ein-vogel-geflogen', title: 'Kommt ein Vogel geflogen', koTitle: '새 한 마리 날아와', artist: '오스트리아 전래', license: 'public-domain', group: 'kids', key: 'C', timeSig: '3/4', bpm: 112, strumPatternId: 'waltz34', chords: ['C', 'G7'] },
  { id: 'die-bluemelein-sie-schlafen', title: 'Die Blümelein, sie schlafen', koTitle: '꽃들도 잠들고(잠의 요정)', artist: 'Zuccalmaglio', license: 'public-domain', group: 'kids', key: 'C', timeSig: '4/4', bpm: 84, strumPatternId: 'basic44', chords: ['C', 'G7', 'Am', 'Dm', 'F'] },
  { id: 'a-a-a-der-winter-der-ist-da', title: 'A, a, a, der Winter, der ist da', koTitle: '아 아 아 겨울이 왔네', artist: '독일 전래', license: 'public-domain', group: 'kids', key: 'C', timeSig: '4/4', bpm: 120, strumPatternId: 'basic44', chords: ['C', 'G7', 'F'] },
  { id: 'when-johnny-comes-marching-home', title: 'When Johnny Comes Marching Home', koTitle: '조니가 행진해 돌아올 때', artist: 'Patrick S. Gilmore', license: 'public-domain', group: 'folk', key: 'Am', timeSig: '6/8', bpm: 186, strumPatternId: 'six8', chords: ['Am', 'C', 'G7', 'E7', 'Dm'] },
  { id: 'oh-dear-what-can-the-matter-be', title: 'Oh Dear! What Can the Matter Be?', koTitle: '조니는 왜 이리 늦을까', artist: '영국 전래', license: 'public-domain', group: 'folk', key: 'F', timeSig: '6/8', bpm: 168, strumPatternId: 'six8', chords: ['F', 'C7', 'Dm'] },
  { id: 'all-through-the-night', title: 'All Through the Night', koTitle: '온 밤 내내(웨일스 자장가)', artist: 'Harold Boulton / 웨일스 전래', license: 'public-domain', group: 'folk', key: 'C', timeSig: '4/4', bpm: 84, strumPatternId: 'basic44', chords: ['C', 'G7', 'Am', 'F'] },
  { id: 'america-the-beautiful', title: 'America the Beautiful', koTitle: '아름다운 아메리카', artist: 'Katharine Lee Bates / Samuel A. Ward', license: 'public-domain', group: 'folk', key: 'C', timeSig: '4/4', bpm: 92, strumPatternId: 'basic44', chords: ['C', 'G7', 'Am', 'F'] },
  { id: 'the-ash-grove', title: 'The Ash Grove', koTitle: '물푸레나무 숲', artist: 'John Oxenford / 웨일스 전래', license: 'public-domain', group: 'folk', key: 'C', timeSig: '3/4', bpm: 112, strumPatternId: 'waltz34', chords: ['C', 'G7', 'F'] },
  { id: 'blue-bells-of-scotland', title: 'The Blue Bells of Scotland', koTitle: '스코틀랜드의 푸른 종', artist: 'Dorothea Jordan / 스코틀랜드 전래', license: 'public-domain', group: 'folk', key: 'C', timeSig: '4/4', bpm: 96, strumPatternId: 'basic44', chords: ['C', 'G7', 'F', 'Am'] },
  { id: 'golden-slumbers', title: 'Golden Slumbers', koTitle: '황금빛 단잠(영국 자장가)', artist: 'Thomas Dekker / 영국 전래', license: 'public-domain', group: 'folk', key: 'C', timeSig: '3/4', bpm: 92, strumPatternId: 'waltz34', chords: ['C', 'G7', 'Am', 'Dm'] },
  { id: 'the-minstrel-boy', title: 'The Minstrel Boy', koTitle: '음유시인 소년', artist: 'Thomas Moore / 아일랜드 전래', license: 'public-domain', group: 'folk', key: 'F', timeSig: '4/4', bpm: 92, strumPatternId: 'basic44', chords: ['F', 'Dm', 'C7', 'A7'] },
  { id: 'good-night-ladies', title: 'Good Night, Ladies', koTitle: '굿나잇 레이디스', artist: 'E. P. Christy / 미국 전래', license: 'public-domain', group: 'folk', key: 'C', timeSig: '4/4', bpm: 116, strumPatternId: 'basic44', chords: ['C', 'G7', 'F'] },
  { id: 'battle-hymn', title: 'Battle Hymn of the Republic', koTitle: '글로리 글로리 할렐루야(리퍼블릭 찬가)', artist: 'Julia Ward Howe / 미국 전래', license: 'public-domain', group: 'folk', key: 'C', timeSig: '4/4', bpm: 104, strumPatternId: 'basic44', chords: ['C', 'F', 'G7'] },
  { id: 'the-harp-that-once', title: "The Harp That Once Through Tara's Halls", koTitle: '타라의 하프', artist: 'Thomas Moore / 아일랜드 전래', license: 'public-domain', group: 'folk', key: 'C', timeSig: '4/4', bpm: 84, strumPatternId: 'basic44', chords: ['C', 'F', 'G7'] },
  { id: 'vesper-hymn', title: 'Vesper Hymn', koTitle: '저녁 기도', artist: 'Thomas Moore / 러시아 선율', license: 'public-domain', group: 'folk', key: 'F', timeSig: '4/4', bpm: 100, strumPatternId: 'basic44', chords: ['F', 'C7'] },
  { id: 'the-miller-of-dee', title: 'The Miller of Dee', koTitle: '디강의 물방앗간 주인', artist: '영국 전래', license: 'public-domain', group: 'folk', key: 'Am', timeSig: '6/8', bpm: 156, strumPatternId: 'six8', chords: ['Am', 'E7', 'G7', 'Dm'] },
  { id: 'red-river-valley', title: 'Red River Valley', koTitle: '홍하의 골짜기', artist: '북미 전래', license: 'public-domain', group: 'folk', key: 'C', timeSig: '4/4', bpm: 132, strumPatternId: 'basic44', chords: ['C', 'G7', 'F', 'Am'] },
  { id: 'camptown-races', title: 'Camptown Races', koTitle: '시골 경마', artist: 'Stephen Foster', license: 'public-domain', group: 'folk', key: 'C', timeSig: '4/4', bpm: 144, strumPatternId: 'basic44', chords: ['C', 'G7', 'F'] },
  { id: 'buffalo-gals', title: 'Buffalo Gals', koTitle: '버펄로 아가씨', artist: '미국 전래', license: 'public-domain', group: 'folk', key: 'C', timeSig: '4/4', bpm: 126, strumPatternId: 'basic44', chords: ['C', 'F', 'G7'] },
  { id: 'jeanie-with-the-light-brown-hair', title: 'Jeanie with the Light Brown Hair', koTitle: '금발의 제니', artist: 'Stephen Foster', license: 'public-domain', group: 'folk', key: 'F', timeSig: '4/4', bpm: 84, strumPatternId: 'basic44', chords: ['F', 'Dm', 'C7', 'G7', 'C'] },
  { id: 'loch-lomond', title: "The Bonnie Banks o' Loch Lomond", koTitle: '로몬드 호수', artist: '스코틀랜드 전래', license: 'public-domain', group: 'folk', key: 'F', timeSig: '4/4', bpm: 92, strumPatternId: 'basic44', chords: ['F', 'C', 'Dm', 'C7'] },
  { id: 'skye-boat-song', title: 'The Skye Boat Song', koTitle: '스카이 보트 송', artist: 'Harold Boulton / 스코틀랜드 전래', license: 'public-domain', group: 'folk', key: 'C', timeSig: '3/4', bpm: 108, strumPatternId: 'waltz34', chords: ['C', 'G7', 'F', 'Dm', 'Am'] },
  { id: 'muss-i-denn', title: 'Muss i denn', koTitle: '노래는 즐겁다(무시 덴)', artist: '슈바벤 전래', license: 'public-domain', group: 'folk', key: 'C', timeSig: '4/4', bpm: 108, strumPatternId: 'basic44', chords: ['C', 'F', 'G7'] },
  { id: 'die-gedanken-sind-frei', title: 'Die Gedanken sind frei', koTitle: '생각은 자유', artist: '독일 전래', license: 'public-domain', group: 'folk', key: 'C', timeSig: '3/4', bpm: 116, strumPatternId: 'waltz34', chords: ['C', 'G7', 'F'] },
  { id: 'der-mond-ist-aufgegangen', title: 'Der Mond ist aufgegangen', koTitle: '달이 떠올랐네', artist: 'Matthias Claudius / J. A. P. Schulz', license: 'public-domain', group: 'folk', key: 'C', timeSig: '4/4', bpm: 84, strumPatternId: 'basic44', chords: ['C', 'G7', 'F'] },
  { id: 'du-du-liegst-mir-im-herzen', title: 'Du, du liegst mir im Herzen', koTitle: '당신은 내 마음속에', artist: '독일 전래', license: 'public-domain', group: 'folk', key: 'F', timeSig: '3/4', bpm: 126, strumPatternId: 'waltz34', chords: ['F', 'C7', 'Dm'] },
  { id: 'aennchen-von-tharau', title: 'Ännchen von Tharau', koTitle: '타라우의 엔헨', artist: 'Herder / Silcher', license: 'public-domain', group: 'folk', key: 'C', timeSig: '3/4', bpm: 108, strumPatternId: 'waltz34', chords: ['C', 'G7', 'Am', 'Dm'] },
  { id: 'das-wandern', title: 'Das Wandern ist des Müllers Lust', koTitle: '물방앗간의 즐거움은 방랑', artist: 'Wilhelm Müller / C. F. Zöllner', license: 'public-domain', group: 'folk', key: 'C', timeSig: '4/4', bpm: 116, strumPatternId: 'basic44', chords: ['C', 'G7', 'F'] },
  { id: 'guter-mond', title: 'Guter Mond, du gehst so stille', koTitle: '고요히 가는 달', artist: '독일 전래', license: 'public-domain', group: 'folk', key: 'C', timeSig: '4/4', bpm: 84, strumPatternId: 'basic44', chords: ['C', 'G7', 'F'] },
  { id: 'kein-schoener-land', title: 'Kein schöner Land', koTitle: '이보다 아름다운 땅은', artist: 'Zuccalmaglio', license: 'public-domain', group: 'folk', key: 'C', timeSig: '3/4', bpm: 96, strumPatternId: 'waltz34', chords: ['C', 'G7'] },
  { id: 'wenn-ich-ein-voeglein-waer', title: "Wenn ich ein Vöglein wär'", koTitle: '내가 작은 새라면', artist: '독일 전래', license: 'public-domain', group: 'folk', key: 'C', timeSig: '3/4', bpm: 100, strumPatternId: 'waltz34', chords: ['C', 'G7'] },
  { id: 'heidenroeslein', title: 'Heidenröslein', koTitle: '들장미', artist: 'Goethe / Heinrich Werner', license: 'public-domain', group: 'folk', key: 'C', timeSig: '6/8', bpm: 132, strumPatternId: 'six8', chords: ['C', 'G7', 'F'] },
  { id: 'freut-euch-des-lebens', title: 'Freut euch des Lebens', koTitle: '인생을 즐겨라', artist: 'J. M. Usteri / Hans Georg Nägeli', license: 'public-domain', group: 'folk', key: 'C', timeSig: '6/8', bpm: 150, strumPatternId: 'six8', chords: ['C', 'G7', 'F'] },
  { id: 'gaudeamus-igitur', title: 'Gaudeamus igitur', koTitle: '가우데아무스(대학 축전 서곡의 노래)', artist: 'C. W. Kindleben / 독일 전래', license: 'public-domain', group: 'folk', key: 'C', timeSig: '3/4', bpm: 112, strumPatternId: 'waltz34', chords: ['C', 'F', 'G7'] },
  { id: 'der-mai-ist-gekommen', title: 'Der Mai ist gekommen', koTitle: '오월이 왔네', artist: 'Emanuel Geibel / J. W. Lyra', license: 'public-domain', group: 'folk', key: 'C', timeSig: '3/4', bpm: 112, strumPatternId: 'waltz34', chords: ['C', 'Am', 'G7'] },
  { id: 'horch-was-kommt-von-draussen-rein', title: 'Horch, was kommt von draußen rein', koTitle: '밖에서 누가 오나', artist: '독일 전래', license: 'public-domain', group: 'folk', key: 'C', timeSig: '4/4', bpm: 132, strumPatternId: 'basic44', chords: ['C', 'G7', 'F'] },
  { id: 'nun-ade-du-mein-lieb-heimatland', title: 'Nun ade, du mein lieb Heimatland', koTitle: '잘 있거라 내 고향', artist: 'August Disselhoff / 독일 전래', license: 'public-domain', group: 'folk', key: 'C', timeSig: '4/4', bpm: 108, strumPatternId: 'basic44', chords: ['C', 'G7', 'Am'] },
  { id: 'in-einem-kuehlen-grunde', title: 'In einem kühlen Grunde', koTitle: '서늘한 골짜기에', artist: 'Eichendorff / Friedrich Glück', license: 'public-domain', group: 'folk', key: 'F', timeSig: '6/8', bpm: 120, strumPatternId: 'six8', chords: ['F', 'C7', 'Dm'] },
  { id: 'an-der-saale-hellem-strande', title: 'An der Saale hellem Strande', koTitle: '맑은 잘레 강가에서', artist: 'Franz Kugler / F. E. Fesca', license: 'public-domain', group: 'folk', key: 'C', timeSig: '3/4', bpm: 104, strumPatternId: 'waltz34', chords: ['C', 'G7', 'F', 'Am'] },
  { id: 'bunt-sind-schon-die-waelder', title: 'Bunt sind schon die Wälder', koTitle: '숲은 벌써 물들고', artist: 'Salis-Seewis / J. F. Reichardt', license: 'public-domain', group: 'folk', key: 'C', timeSig: '6/8', bpm: 132, strumPatternId: 'six8', chords: ['C', 'G7', 'F', 'Am'] },
  { id: 'drunten-im-unterland', title: 'Drunten im Unterland', koTitle: '저 아래 운터란트에', artist: '슈바벤 전래', license: 'public-domain', group: 'folk', key: 'C', timeSig: '3/4', bpm: 112, strumPatternId: 'waltz34', chords: ['C', 'F', 'G7', 'Dm'] },
  { id: 'jolly-old-st-nicholas', title: 'Jolly Old Saint Nicholas', koTitle: '산타 할아버지께', artist: 'Emily Huntington Miller / James R. Murray', license: 'public-domain', group: 'carol', key: 'C', timeSig: '4/4', bpm: 120, strumPatternId: 'basic44', chords: ['C', 'G7', 'F'] },
  { id: 'good-king-wenceslas', title: 'Good King Wenceslas', koTitle: '착한 왕 웬체슬라스', artist: 'John Mason Neale / 13세기 라틴 봄노래', license: 'public-domain', group: 'carol', key: 'C', timeSig: '4/4', bpm: 116, strumPatternId: 'basic44', chords: ['C', 'F', 'G7'] },
  { id: 'we-three-kings', title: 'We Three Kings of Orient Are', koTitle: '동방 박사 세 사람', artist: 'John Henry Hopkins Jr.', license: 'public-domain', group: 'carol', key: 'C', timeSig: '3/4', bpm: 144, strumPatternId: 'waltz34', chords: ['Am', 'E7', 'C', 'G7', 'Dm', 'F'] },
  { id: 'god-rest-you-merry', title: 'God Rest You Merry, Gentlemen', koTitle: '만백성 기뻐하여라', artist: '영국 전래', license: 'public-domain', group: 'carol', key: 'Am', timeSig: '4/4', bpm: 120, strumPatternId: 'basic44', chords: ['Am', 'E7', 'Dm', 'C'] },
  { id: 'hark-the-herald-angels-sing', title: 'Hark! The Herald Angels Sing', koTitle: '천사 찬송하기를', artist: 'Charles Wesley / Mendelssohn', license: 'public-domain', group: 'carol', key: 'C', timeSig: '4/4', bpm: 112, strumPatternId: 'basic44', chords: ['C', 'G7', 'F'] },
  { id: 'it-came-upon-the-midnight-clear', title: 'It Came Upon the Midnight Clear', koTitle: '그 맑고 환한 밤중에', artist: 'Edmund Sears / Richard Storrs Willis', license: 'public-domain', group: 'carol', key: 'C', timeSig: '6/8', bpm: 132, strumPatternId: 'six8', chords: ['C', 'G7', 'F', 'Am'] },
  { id: 'savior-like-a-shepherd', title: 'Savior, Like a Shepherd Lead Us', koTitle: '선한 목자 되신 우리 주', artist: 'Dorothy Ann Thrupp / William B. Bradbury', license: 'public-domain', group: 'carol', key: 'C', timeSig: '4/4', bpm: 96, strumPatternId: 'basic44', chords: ['C', 'G7', 'F', 'Dm'] },
  { id: 'come-thou-almighty-king', title: 'Come, Thou Almighty King', koTitle: '전능왕 오셔서', artist: '작자 미상 / Felice Giardini', license: 'public-domain', group: 'carol', key: 'C', timeSig: '3/4', bpm: 104, strumPatternId: 'waltz34', chords: ['C', 'G7'] },
  { id: 'abide-with-me', title: 'Abide with Me', koTitle: '때 저물어서 날이 어두니', artist: 'Henry Francis Lyte / William Henry Monk', license: 'public-domain', group: 'carol', key: 'C', timeSig: '4/4', bpm: 84, strumPatternId: 'basic44', chords: ['C', 'F', 'G7', 'Am'] },
  { id: 'angels-we-have-heard', title: 'Angels We Have Heard on High', koTitle: '천사들의 노래가', artist: 'James Chadwick / 프랑스 전래', license: 'public-domain', group: 'carol', key: 'C', timeSig: '4/4', bpm: 126, strumPatternId: 'basic44', chords: ['C', 'F', 'G7'] },
  { id: 'away-in-a-manger', title: 'Away in a Manger', koTitle: '그 어린 주 예수', artist: '작자 미상 / James R. Murray', license: 'public-domain', group: 'carol', key: 'C', timeSig: '3/4', bpm: 96, strumPatternId: 'waltz34', chords: ['C', 'F', 'G7', 'Am'] },
  { id: 'come-thou-fount', title: 'Come, Thou Fount of Every Blessing', koTitle: '복의 근원 강림하사', artist: 'Robert Robinson / 미국 전래', license: 'public-domain', group: 'carol', key: 'C', timeSig: '3/4', bpm: 96, strumPatternId: 'waltz34', chords: ['C', 'G7', 'Am'] },
  { id: 'fairest-lord-jesus', title: 'Fairest Lord Jesus', koTitle: '만유의 주재', artist: '독일 전래', license: 'public-domain', group: 'carol', key: 'F', timeSig: '4/4', bpm: 100, strumPatternId: 'basic44', chords: ['F', 'C7', 'Dm'] },
  { id: 'be-thou-my-vision', title: 'Be Thou My Vision', koTitle: '내 맘의 주여 소망 되소서', artist: 'Eleanor Hull / 아일랜드 전래', license: 'public-domain', group: 'carol', key: 'F', timeSig: '3/4', bpm: 96, strumPatternId: 'waltz34', chords: ['F', 'Dm', 'C', 'C7'] },
  { id: 'old-hundredth', title: 'Praise God, from Whom All Blessings Flow (Old Hundredth)', koTitle: '만복의 근원 하나님', artist: 'Thomas Ken / Loys Bourgeois', license: 'public-domain', group: 'carol', key: 'C', timeSig: '4/4', bpm: 84, strumPatternId: 'basic44', chords: ['C', 'F', 'G7', 'Am'] },
  { id: 'for-the-beauty-of-the-earth', title: 'For the Beauty of the Earth', koTitle: '아름다운 하늘과 묘한 세계', artist: 'F. S. Pierpoint / Conrad Kocher', license: 'public-domain', group: 'carol', key: 'C', timeSig: '4/4', bpm: 100, strumPatternId: 'basic44', chords: ['C', 'F'] },
  { id: 'blest-be-the-tie', title: 'Blest Be the Tie That Binds', koTitle: '주 믿는 형제들', artist: 'John Fawcett / Hans Georg Nägeli', license: 'public-domain', group: 'carol', key: 'C', timeSig: '3/4', bpm: 100, strumPatternId: 'waltz34', chords: ['C', 'G7', 'F'] },
  { id: 'holy-holy-holy', title: 'Holy, Holy, Holy', koTitle: '거룩 거룩 거룩 전능하신 주님', artist: 'Reginald Heber / John Bacchus Dykes', license: 'public-domain', group: 'carol', key: 'C', timeSig: '4/4', bpm: 100, strumPatternId: 'basic44', chords: ['C', 'F', 'G7', 'Am'] },
  { id: 'nearer-my-god-to-thee', title: 'Nearer, My God, to Thee', koTitle: '내 주를 가까이 하게 함은', artist: 'Sarah Flower Adams / Lowell Mason', license: 'public-domain', group: 'carol', key: 'C', timeSig: '6/8', bpm: 132, strumPatternId: 'six8', chords: ['C', 'G7', 'F', 'Dm'] },
  { id: 'the-first-noel', title: 'The First Noel', koTitle: '저 들 밖에 한밤중에', artist: '영국 전래', license: 'public-domain', group: 'carol', key: 'C', timeSig: '3/4', bpm: 104, strumPatternId: 'waltz34', chords: ['C', 'G7', 'Am', 'F'] },
  { id: 'o-little-town-of-bethlehem', title: 'O Little Town of Bethlehem', koTitle: '오 베들레헴 작은 골', artist: 'Phillips Brooks / Lewis Redner', license: 'public-domain', group: 'carol', key: 'C', timeSig: '4/4', bpm: 92, strumPatternId: 'basic44', chords: ['C', 'G7', 'Am', 'F'] },
  { id: 'he-leadeth-me', title: 'He Leadeth Me', koTitle: '주가 나를 이끄시네', artist: 'Joseph H. Gilmore / William B. Bradbury', license: 'public-domain', group: 'carol', key: 'C', timeSig: '4/4', bpm: 92, strumPatternId: 'basic44', chords: ['C', 'F', 'G7'] },
  { id: 'o-tannenbaum', title: 'O Tannenbaum', koTitle: '소나무야', artist: 'Ernst Anschütz / 독일 전래', license: 'public-domain', group: 'carol', key: 'C', timeSig: '3/4', bpm: 104, strumPatternId: 'waltz34', chords: ['C', 'G7'] },
  { id: 'tochter-zion', title: 'Tochter Zion, freue dich', koTitle: '시온의 딸아 기뻐하라', artist: 'F. H. Ranke / Händel', license: 'public-domain', group: 'carol', key: 'F', timeSig: '4/4', bpm: 116, strumPatternId: 'basic44', chords: ['F', 'C7', 'G7', 'C', 'Dm'] },
  { id: 'the-happy-farmer', title: 'The Happy Farmer', koTitle: '즐거운 농부', artist: 'Schumann', license: 'public-domain', group: 'inst', key: 'F', timeSig: '4/4', bpm: 104, strumPatternId: 'basic44', chords: ['F', 'Dm', 'C7'] },
  { id: 'old-folks-at-home', title: 'Old Folks at Home', koTitle: '스와니강', artist: 'Stephen Foster', license: 'public-domain', group: 'inst', key: 'C', timeSig: '4/4', bpm: 84, strumPatternId: 'basic44', chords: ['C', 'F', 'G7'] },
  { id: 'my-old-kentucky-home', title: 'My Old Kentucky Home', koTitle: '켄터키 옛집', artist: 'Stephen Foster', license: 'public-domain', group: 'inst', key: 'F', timeSig: '4/4', bpm: 84, strumPatternId: 'basic44', chords: ['F', 'C7', 'Dm'] },
  { id: 'funiculi-funicula', title: 'Funiculì, Funiculà', koTitle: '푸니쿨리 푸니쿨라', artist: 'Luigi Denza', license: 'public-domain', group: 'inst', key: 'F', timeSig: '6/8', bpm: 240, strumPatternId: 'six8', chords: ['F', 'C7', 'Dm', 'G7', 'Am', 'C'] },
  { id: 'merry-widow-waltz', title: 'Merry Widow Waltz', koTitle: '즐거운 과부 왈츠', artist: 'Lehár', license: 'public-domain', group: 'inst', key: 'F', timeSig: '3/4', bpm: 144, strumPatternId: 'waltz34', chords: ['F', 'C7', 'Dm'] },
  { id: 'pop-goes-the-weasel', title: 'Pop! Goes the Weasel', koTitle: '족제비가 퐁', artist: '영국 전래', license: 'public-domain', group: 'inst', key: 'C', timeSig: '6/8', bpm: 180, strumPatternId: 'six8', chords: ['C', 'G7', 'F'] },
  { id: 'the-girl-i-left-behind-me', title: 'The Girl I Left Behind Me', koTitle: '두고 온 아가씨', artist: '영국·아일랜드 전래', license: 'public-domain', group: 'inst', key: 'F', timeSig: '4/4', bpm: 144, strumPatternId: 'basic44', chords: ['F', 'G7', 'Dm', 'C7', 'C'] },
];

export const catalogSongId = (id: string) => `catalog-${id}`;

type Loader = () => Promise<{ default: CatalogBody }>;
const LOADERS = import.meta.glob<{ default: CatalogBody }>('./songs/*.ts');

/** 곡 파일 내려받기(동적 import = 같은 사이트의 정적 파일). 없는 id면 throw */
export async function loadCatalogBody(id: string, loaders: Record<string, Loader> = LOADERS): Promise<CatalogBody> {
  const load = loaders[`./songs/${id}.ts`];
  if (!load) throw new Error(`곡 받기 목록에 없는 곡: ${id}`);
  return (await load()).default;
}

const TIMES: TimeSig[] = ['4/4', '3/4', '6/8'];

/** 받은 곡 → 내 라이브러리 곡(가져온 곡, site 'catalog'). 권리 확인곡이라 링크 보내기 가능 */
export function catalogToSong(e: CatalogEntry, body: CatalogBody, now: number): Song {
  const m = getMeta(parseChordPro(body.chordpro).doc);
  const timeSig: TimeSig = TIMES.includes(m.time as TimeSig) ? (m.time as TimeSig) : e.timeSig;
  const bpm = Number(m.tempo) || e.bpm;
  const s: Song = {
    id: catalogSongId(e.id),
    title: e.title,
    artist: e.artist,
    origin: { kind: 'import', site: 'catalog', importedAt: now, license: e.license },
    chordpro: body.chordpro,
    meta: { timeSig, bpm, strumPatternId: resolveStrumId(e.strumPatternId, timeSig) },
    view: { transpose: 0, easy: false },
    updatedAt: now,
  };
  if (m.key) s.meta.key = m.key;
  if (body.melody) s.melody = parseMelody(body.melody);
  return s;
}

/** 받은 곡인지(라이브러리 곡 id 목록 기준) */
export function receivedIds(songs: readonly Pick<Song, 'id'>[]): Set<string> {
  const ids = new Set(songs.map((s) => s.id));
  return new Set(CATALOG.filter((e) => ids.has(catalogSongId(e.id))).map((e) => e.id));
}

/** 목록 검색: 제목·우리말 이름·지은이 */
export function filterCatalog(list: readonly CatalogEntry[], q: string): CatalogEntry[] {
  const n = q.trim().toLowerCase();
  if (!n) return [...list];
  return list.filter((e) => [e.title, e.koTitle ?? '', e.artist].some((t) => t.toLowerCase().includes(n)));
}

/**
 * 받기: 곡 파일을 내려받아 저장소에 넣는다. 이미 받은 곡이면 덮어쓰지 않는다(조옮김 등 내 보기 설정 유지).
 * 곡 파일 실패는 그대로 throw, 저장 실패는 onStoreError가 바꾼 오류를 throw.
 */
export async function receiveCatalogSong(
  store: { getSong(id: string): Promise<Song | undefined>; putSong(s: Song): Promise<void> },
  e: CatalogEntry,
  now: number,
  load: (id: string) => Promise<CatalogBody> = loadCatalogBody,
  onStoreError: (err: unknown) => Error = (err) => (err instanceof Error ? err : new Error(String(err))),
): Promise<'saved' | 'kept'> {
  const body = await load(e.id);
  try {
    if (await store.getSong(catalogSongId(e.id))) return 'kept';
    await store.putSong(catalogToSong(e, body, now));
    return 'saved';
  } catch (err) {
    throw onStoreError(err);
  }
}