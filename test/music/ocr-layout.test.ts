// 12-22 사진에서 곡 가져오기: 글자 인식 결과 → 인라인 악보 글(src/ocr/layout.ts)
// 픽스처는 가짜 창작 악보 그림(test/fixtures/photo/make-sheet.py)을 tesseract.js로 읽은 실제 결과(줄·낱말·글자 위치만)
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { buildSheet, chordsOfLine, cleanChord, isChordCandidate, looksLyric, mergeAt, type OcrLine } from '../../src/ocr/layout';
import { importPayload } from '../../src/import';

const fx = JSON.parse(readFileSync(join(__dirname, 'fixtures/ocr/lowres-screenshot.json'), 'utf8')) as { lines: OcrLine[]; reread: Record<string, OcrLine> };
const reread = new Map(Object.entries(fx.reread).map(([k, v]) => [Number(k), v]));

const box = (x0: number, y0: number, x1: number, y1: number) => ({ x0, y0, x1, y1 });
const word = (text: string, x0: number, y = 100, cw = 20) => ({ text, bbox: box(x0, y, x0 + cw * Array.from(text).length, y + 24) });
const line = (words: ReturnType<typeof word>[]): OcrLine => ({ text: words.map((w) => w.text).join(' '), bbox: box(words[0]!.bbox.x0, words[0]!.bbox.y0, words[words.length - 1]!.bbox.x1, words[0]!.bbox.y1), words });

describe('코드 바로잡기', () => {
  it('Cc→C, c→C, am→Am, 괄호·쉼표', () => {
    expect(cleanChord('Cc')).toBe('C');
    expect(cleanChord('c')).toBe('C');
    expect(cleanChord('am')).toBe('Am');
    expect(cleanChord('(G7)')).toBe('G7');
    expect(cleanChord('F,')).toBe('F');
    expect(cleanChord('C♯m')).toBe('C#m');
    expect(cleanChord('007')).toBeNull();
    expect(cleanChord('가나')).toBeNull();
  });
  it('코드 줄 판별: 못 읽은 낱말이 코드보다 많으면 코드 줄 아님, 마디줄·반복 표시는 무시', () => {
    expect(chordsOfLine(line([word('C', 10), word('|', 60), word('Am', 100), word('x2', 200)]))!.map((c) => c.name)).toEqual(['C', 'Am']);
    expect(chordsOfLine(line([word('C', 10), word('oo', 60), word('zz', 100)]))).toBeNull();
    expect(chordsOfLine(line([word('가나다라', 10)]))).toBeNull();
    expect(isChordCandidate(line([word('C', 10), word('Am', 100)]))).toBe(true);
    expect(isChordCandidate(line([word('가나다', 10)]))).toBe(false);
  });
});

describe('코드를 가사 글자 위치에 넣기', () => {
  it('가로 위치가 같은 글자 앞에, 가사 끝을 넘으면 줄 끝에', () => {
    const lyric = line([word('가나다라', 10, 140), word('마바사', 110, 140)]);
    expect(mergeAt([{ name: 'C', x: 10 }, { name: 'G', x: 110 }, { name: 'F', x: 400 }], lyric)).toBe('[C]가나다라 [G]마바사 [F]');
    expect(mergeAt([{ name: 'Am', x: 50 }], lyric)).toBe('가나[Am]다라 마바사');
  });
});

describe('실제 인식 결과(저화질 캡처 흉내)', () => {
  it('두 번 읽기: 제목, 코드 4줄, 코드가 가사 위치에', () => {
    const r = buildSheet(fx.lines, reread);
    expect(r.title).toBe('퇴근길 버스 - 가짜가수');
    expect(r.chordLines).toBe(4);
    const ls = r.text.split('\n');
    expect(ls).toHaveLength(4);
    expect(ls[0]).toMatch(/^\[C\]창 밖으로/);
    expect(ls[1]).toBe('[F]오늘 하루 수고한 [G7]나를 토닥여');
    expect(ls[3]).toMatch(/^\[Dm7\]우리 동네 .*\[G\].*\[C\]$/);
  });
  it('한 번만 읽으면 코드를 놓침(두 번 읽기가 필요한 이유)', () => {
    const r = buildSheet(fx.lines);
    const n = (r.text.match(/\[[^\]]+\]/g) ?? []).length;
    expect(n).toBeLessThan(12);
  });
  it('만든 글을 앱 가져오기가 그대로 읽는다', () => {
    const r = buildSheet(fx.lines, reread);
    const res = importPayload({ v: 1, url: '', title: r.title, text: r.text });
    expect(res.ok && res.format).toBe('chordpro');
  });
});

describe('영어 가사 줄을 코드 줄로 보지 않음(1. 2. 점검)', () => {
  const words = (t: string, y = 100) => { let x = 10; return line(t.split(' ').map((w) => { const r = word(w, x, y); x = r.bbox.x1 + 20; return r; })); };
  it('흔한 낱말만 코드로 읽히는 줄은 가사', () => {
    for (const t of ['Do a deer a female deer', 'Go tell a friend', 'I Am a happy man']) expect(looksLyric(words(t)), t).toBe(true);
    for (const t of ['C G7', 'Am Dm G7 C', 'A A7 intro', 'Am', 'A D', 'Intro A Am', 'Verse Am', 'Am Coda', 'Am Cnaj A']) expect(looksLyric(words(t)), t).toBe(false);
  });
  it('가사가 남고 위 코드 줄과 합쳐짐', () => {
    const r = buildSheet([words('C G7', 100), words('Go tell a friend', 130)]);
    expect(r.chordLines).toBe(1);
    expect(r.text.replace(/\[[^\]]*\]/g, '')).toBe('Go tell a friend');
    expect(r.text).not.toContain('[Go]');
  });
});
