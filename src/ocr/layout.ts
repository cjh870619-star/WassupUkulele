/**
 * 12-22 사진에서 곡 가져오기: 글자 인식 결과(줄·낱말·글자 위치) → 앱이 읽는 인라인 악보 글([C]가사).
 * 화면·인식 엔진과 떨어진 순수 함수(단위 시험 대상). 엔진은 ./engine.ts.
 *  - 코드 줄: 한글이 거의 없고 코드처럼 생긴 낱말이 있는 줄. 엔진이 이 줄만 영어·코드 글자로 한 번 더 읽어 words를 바꿔 준다.
 *  - 가사 줄: 바로 위 코드 줄의 코드를 가로 위치가 같은 글자 앞에 [C]로 넣는다.
 *  - 첫 코드 줄 위의 첫 줄은 제목으로 쓰고, 그 밖의 머리 줄(작사·작곡 등)은 버린다. 운지 그림 같은 잡음 줄은 버린다.
 */
import { isChordToken } from '../music/chordname';

export interface OcrBox { x0: number; y0: number; x1: number; y1: number }
export interface OcrSymbol { text: string; bbox: OcrBox }
export interface OcrWord { text: string; bbox: OcrBox; symbols?: OcrSymbol[] }
export interface OcrLine { text: string; bbox: OcrBox; words: OcrWord[] }

const HANGUL = /[\uac00-\ud7a3]/g;

export function hangulCount(s: string): number {
  return (s.match(HANGUL) ?? []).length;
}

/** 글자 인식이 자주 틀리는 코드 모양 바로잡기: Cc→C, c→C, am→Am, G7.→G7, 괄호·쉼표 떼기 */
export function cleanChord(raw: string): string | null {
  let t = raw.trim().replace(/^[(\[|]+|[)\]|,.;:]+$/g, '');
  if (!t) return null;
  t = t.replace(/♯/g, '#').replace(/♭/g, 'b');
  if (/^[a-g]/.test(t)) t = t[0]!.toUpperCase() + t.slice(1);
  if (isChordToken(t)) return t;
  // Cc, Gg: 같은 글자가 대소문자로 겹쳐 읽힘
  const dup = /^([A-G])\1/i.exec(t);
  if (dup) {
    const u = t[0]!.toUpperCase() + t.slice(2);
    if (isChordToken(u)) return u;
  }
  return null;
}

/**
 * 영어 가사 줄(예: 'Do a deer, a female deer'): 코드로 읽히는 것이 a·am·do·go처럼 흔한 낱말뿐이고, 네 글자 이상 영어 낱말이 그만큼 또는 더 많을 때.
 * 'Intro A Am'처럼 구간 이름이 붙은 코드 줄은 가사가 아니다.
 * 이런 줄을 코드 줄로 보면 가사가 사라지고 [Do]·[A] 같은 코드가 생긴다.
 */
export function looksLyric(line: OcrLine): boolean {
  let words = 0, common = 0;
  for (const w of line.words) {
    const t = w.text.trim().replace(/^[^A-Za-z]+|[^A-Za-z0-9#♯♭]+$/g, '');
    if (!t) continue;
    if (/^(intro|verse|chorus|bridge|outro|coda|capo|fine|solo|refrain|interlude|ending|repeat|tempo|slow|fast)\d*$/i.test(t)) continue;
    if (/^(a|am|do|go)$/i.test(t)) { common++; continue; }
    if (cleanChord(t)) return false;
    if (/^[A-Za-z]?[a-z]{3,}$/.test(t)) words++;
  }
  return words > 0 && words >= common;
}

/** 1차 인식 결과로 본 '코드 줄 후보'(다시 읽을 줄). 한글 2자 이하, 낱말 12개 이하, 알파벳이나 숫자가 있음 */
export function isChordCandidate(line: OcrLine): boolean {
  const t = line.text.trim();
  if (!t || hangulCount(t) > 2 || looksLyric(line)) return false;
  if (line.words.length > 12) return false;
  return /[A-Ga-g0-9#]/.test(t);
}

export interface ChordAt { name: string; x: number }

/** 코드 줄로 볼 수 있으면 코드와 가로 위치, 아니면 null(코드가 하나 이상이고 못 읽은 낱말이 코드보다 많지 않을 때) */
export function chordsOfLine(line: OcrLine): ChordAt[] | null {
  if (hangulCount(line.text) > 2) return null;
  const out: ChordAt[] = [];
  let bad = 0;
  for (const w of line.words) {
    const t = w.text.trim();
    if (!t || /^[|/\-–—>→x×*0-9().:]+$/i.test(t)) continue; // 마디줄·반복 표시·박 수
    const c = cleanChord(t);
    if (c) out.push({ name: c, x: w.bbox.x0 });
    else bad++;
  }
  return out.length && bad <= out.length ? out : null;
}

interface Glyph { ch: string; x0: number; x1: number }

/** 가사 줄 → 글자 목록(낱말 사이에는 공백 글자) */
function glyphs(line: OcrLine): Glyph[] {
  const out: Glyph[] = [];
  // 한글은 글자 사이가 넓으면 낱말이 잘게 나뉘어 읽힌다 → 낱말 사이가 글자 폭의 35%보다 좁으면 띄어 쓰지 않음
  const widths: number[] = [];
  for (const w of line.words) {
    const n = Array.from(w.text).length;
    if (n) widths.push((w.bbox.x1 - w.bbox.x0) / n);
  }
  widths.sort((a, b) => a - b);
  const cw = widths[Math.floor(widths.length / 2)] ?? 10;
  line.words.forEach((w, k) => {
    const prev = line.words[k - 1];
    if (prev && w.bbox.x0 - prev.bbox.x1 > cw * 0.35) out.push({ ch: ' ', x0: w.bbox.x0, x1: w.bbox.x0 });
    const syms = w.symbols?.length ? w.symbols : null;
    if (syms) for (const s of syms) out.push({ ch: s.text, x0: s.bbox.x0, x1: s.bbox.x1 });
    else {
      // 글자 위치가 없으면 낱말 폭을 글자 수로 나눔
      const chars = Array.from(w.text);
      const step = (w.bbox.x1 - w.bbox.x0) / Math.max(1, chars.length);
      chars.forEach((ch, i) => out.push({ ch, x0: w.bbox.x0 + i * step, x1: w.bbox.x0 + (i + 1) * step }));
    }
  });
  return out;
}

const safe = (s: string) => s.replace(/\[/g, '(').replace(/\]/g, ')');

/** 가사 줄 글(낱말 사이 띄어쓰기를 위치로 다시 정함) */
export function lineText(line: OcrLine): string {
  return line.words.length ? safe(glyphs(line).map((g) => g.ch).join('').trim()) : safe(line.text.trim());
}

/** 코드(가로 위치)를 가사 줄의 같은 위치 글자 앞에 넣는다. 가사 끝을 넘는 코드는 줄 끝에 붙인다 */
export function mergeAt(chords: ChordAt[], lyric: OcrLine): string {
  const gs = glyphs(lyric);
  const at = new Map<number, string[]>();
  const tail: string[] = [];
  const sorted = [...chords].sort((a, b) => a.x - b.x);
  for (const c of sorted) {
    // 코드 왼쪽 끝이 글자 가운데보다 왼쪽인 첫 글자(공백이면 다음 글자)
    let k = gs.findIndex((g) => g.ch !== ' ' && (g.x0 + g.x1) / 2 >= c.x);
    if (k < 0) { tail.push(c.name); continue; }
    at.set(k, [...(at.get(k) ?? []), c.name]);
  }
  let out = '';
  gs.forEach((g, k) => {
    for (const n of at.get(k) ?? []) out += `[${n}]`;
    out += safe(g.ch);
  });
  if (tail.length) out += ' ' + tail.map((n) => `[${n}]`).join(' ');
  return out.trim();
}

export interface SheetFromPhoto {
  title: string;
  /** 앱 붙여넣기 칸에 넣을 인라인 악보 글 */
  text: string;
  /** 찾은 코드 줄 수(0이면 코드를 못 찾음) */
  chordLines: number;
}

/**
 * @param lines 1차 인식 줄(위에서 아래 순서로 정렬해 쓴다)
 * @param reread 코드 줄 후보를 영어·코드 글자로 다시 읽은 결과(줄 번호 → 줄). 없으면 1차 결과로 판단
 */
export function buildSheet(lines: OcrLine[], reread: Map<number, OcrLine> = new Map()): SheetFromPhoto {
  const order = lines.map((l, i) => ({ l, i })).sort((a, b) => a.l.bbox.y0 - b.l.bbox.y0);
  type Row = { kind: 'chord'; chords: ChordAt[]; line: OcrLine } | { kind: 'text'; line: OcrLine };
  const rows: Row[] = [];
  for (const { l, i } of order) {
    const r = reread.get(i);
    const chords = looksLyric(l) ? null : r ? chordsOfLine(r) ?? chordsOfLine(l) : isChordCandidate(l) ? chordsOfLine(l) : null;
    if (chords) { rows.push({ kind: 'chord', chords, line: l }); continue; }
    // 한글도 없고 코드도 아닌 줄 = 운지 그림·기호 잡음
    if (hangulCount(l.text) === 0 && !/[a-z]{3,}/i.test(l.text)) continue;
    if (!l.text.trim()) continue;
    rows.push({ kind: 'text', line: l });
  }
  const firstChord = rows.findIndex((r) => r.kind === 'chord');
  if (firstChord < 0) return { title: '', text: rows.map((r) => r.line.text.trim()).join('\n'), chordLines: 0 };
  const head = rows.slice(0, firstChord);
  // 제목 줄의 '(Key: C)' 같은 키 표시는 뺀다(확인 화면의 키 칸에서 따로 넣음)
  const title = head.length ? head[0]!.line.text.trim().replace(/\s+/g, ' ').replace(/[([]?\s*key\s*[:=]?\s*[^\s)\]]{0,4}\s*[)\]]?/i, '').trim() : '';
  const body = rows.slice(firstChord);
  // 줄 간격(중앙값)의 1.8배보다 크게 벌어지면 빈 줄(구간 나눔)
  const heights = body.map((r) => r.line.bbox.y1 - r.line.bbox.y0).sort((a, b) => a - b);
  const h = heights[Math.floor(heights.length / 2)] ?? 20;
  const out: string[] = [];
  let lastBottom: number | null = null;
  let chordLines = 0;
  for (let k = 0; k < body.length; k++) {
    const r = body[k]!;
    if (lastBottom !== null && r.line.bbox.y0 - lastBottom > h * 1.8) out.push('');
    if (r.kind === 'chord') {
      chordLines++;
      const next = body[k + 1];
      if (next && next.kind === 'text' && next.line.bbox.y0 - r.line.bbox.y1 < h * 1.5) {
        out.push(mergeAt(r.chords, next.line));
        lastBottom = next.line.bbox.y1;
        k++;
        continue;
      }
      out.push(r.chords.map((c) => `[${c.name}]`).join(' '));
    } else {
      out.push(lineText(r.line));
    }
    lastBottom = r.line.bbox.y1;
  }
  return { title, text: out.join('\n'), chordLines };
}
