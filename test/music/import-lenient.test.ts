// 12-21 ② 너그러운 읽기: 실제 사람들이 복사하는 글 모양(가사는 모두 가짜 문구)
import { describe, expect, it } from 'vitest';
import { importPayload, parseClipboardText, isUrlOnlyText } from '../../src/import';
import { chordLineInfo, mixedInlineLine } from '../../src/import/text';
import { collapseDoubleSpacing, stripLineNumbers } from '../../src/import/generic';
import { receiveFromPaste } from '../../src/ui/import-receive';

const run = (text: string) => importPayload({ v: 1, url: '', title: '', text });
const cp = (text: string) => {
  const r = run(text);
  if (!r.ok) throw new Error(`실패: ${r.code}`);
  return r;
};

describe('코드 줄 판별: 구간 이름·반복 표시·괄호 박 수·쉼표', () => {
  it('전주: C G Am F → 구간 이름과 코드', () => {
    expect(chordLineInfo('전주: C  G  Am  F')).toMatchObject({ label: '전주', tokens: [{ name: 'C' }, { name: 'G' }, { name: 'Am' }, { name: 'F' }] });
    expect(chordLineInfo('[간주] Am F')).toMatchObject({ label: '간주' });
    expect(chordLineInfo('Intro C G')).toMatchObject({ label: 'Intro' });
  });
  it('반복 표시 ×2·x2·(2번)·반복', () => {
    for (const r of ['×2', 'x2', '(x2)', '2번', '(2회)', '반복']) expect(chordLineInfo(`C  G  ${r}`)?.repeat).toBe(r.replace(/^\((.*)\)$/, '$1'));
  });
  it('C(2)·G7(4)·Am(2박)·쉼표·화살표', () => {
    expect(chordLineInfo('C(2) G7(4) Am(2박)')!.tokens.map((t) => t.name)).toEqual(['C', 'G7', 'Am']);
    expect(chordLineInfo('C, G, Am → F')!.tokens.map((t) => t.name)).toEqual(['C', 'G', 'Am', 'F']);
  });
  it('가사 단어가 섞이면 코드 줄이 아님, 구간 이름은 코드 앞에만', () => {
    expect(chordLineInfo('C 가나다')).toBeNull();
    expect(chordLineInfo('C G 간주')).toBeNull();
  });
});

describe('한 줄에 섞인 코드', () => {
  it('C 가나다 G 라마 → 인라인', () => {
    expect(mixedInlineLine('C 가나다라 Am 마바사')).toBe('[C]가나다라 [Am]마바사');
    expect(mixedInlineLine('C G 가나다 F')).toBe('[C][G]가나다 [F]');
  });
  it('영어 가사 오판 방지: 코드 2개 이하 + 한글 없음, 첫 낱말이 코드가 아님', () => {
    expect(mixedInlineLine('Am I the one')).toBeNull();
    expect(mixedInlineLine('I am A boy')).toBeNull();
    expect(mixedInlineLine('가나다 C 라마 G')).toBeNull();
  });
  it('전체 글이 섞인 줄뿐이어도 가져온다', () => {
    const r = cp('C 가나다라 Am 마바사\nF 아자차카 G7 타파하');
    expect(r.format).toBe('chords-over-words');
    expect(r.chordpro).toContain('[C]가나다라 [Am]마바사');
  });
});

describe('줄 번호·빈 줄·특수 공백', () => {
  it('줄 번호를 같은 칸 공백으로 바꿔 코드 위치 유지', () => {
    const lines = ['1  C        Am', '2  가나다라 마바사', '3  F', '4  아자차'];
    expect(stripLineNumbers(lines)[0]).toBe('   C        Am');
    const r = cp(lines.join('\n'));
    expect(r.chordpro).toContain('[C]가나다라 [Am]마바사');
  });
  it('번호가 일부에만 있으면 그대로', () => {
    const lines = ['1  C   G', '가나다', '라마바', '사아자'];
    expect(stripLineNumbers(lines)).toEqual(lines);
  });
  it('한 줄 건너 빈 줄: 코드 줄과 가사 줄을 다시 붙인다(두 줄 이상 빈 곳은 구간 나눔)', () => {
    const t = 'C        Am\n\n가나다라 마바사\n\nF        G7\n\n아자차카 타파하\n\n\n\nC\n\n가나다';
    expect(collapseDoubleSpacing(t.split('\n'))).toEqual(['C        Am', '가나다라 마바사', 'F        G7', '아자차카 타파하', '', 'C', '가나다']);
    const r = cp(t);
    expect(r.chordpro).toContain('[C]가나다라 [Am]마바사');
    expect(r.chordpro).toContain('[F]아자차카 [G7]타파하');
  });
  it('&nbsp;·전각 공백·보이지 않는 글자', () => {
    const r = cp('C\u00a0\u00a0\u00a0\u00a0\u00a0\u00a0\u00a0\u00a0Am\u200b\n가나다라\u00a0마바사');
    expect(r.chordpro).toContain('[C]가나다라 [Am]마바사');
  });
  it('구간 이름·반복 표시는 메모로 남김', () => {
    const r = cp('전주: C  G  Am  F\n\nC        Am  ×2\n가나다라 마바사');
    expect(r.chordpro).toContain('{comment: 전주}');
    expect(r.chordpro).toContain('{comment: ×2}');
  });
});

describe('그래도 못 읽으면 어느 줄이 문제인지', () => {
  it('코드 줄처럼 보이는 줄을 번호와 함께 돌려준다', () => {
    const r = run('가나다 라마\nH7   Cmaj7#x   G\n아자차');
    expect(r).toMatchObject({ ok: false, code: 'no-chords', lines: [{ no: 2, text: 'H7   Cmaj7#x   G' }] });
  });
  it('코드가 하나도 없으면 줄 목록 없음', () => {
    const r = run('그냥 가사\n또 가사');
    expect(r.ok).toBe(false);
    expect((r as { lines?: unknown }).lines).toBeUndefined();
  });
});

describe('주소만 받음(url-only, 12-21 ③)', () => {
  it('주소 하나뿐인 글', () => {
    expect(isUrlOnlyText('  https://chords.example.invalid/s/1  ')).toBe(true);
    expect(isUrlOnlyText('"https://a.example.invalid/x"')).toBe(true);
    expect(isUrlOnlyText('C G\nhttps://a.example.invalid')).toBe(false);
  });
  it('클립보드·붙여넣기 모두 url-only', async () => {
    expect(parseClipboardText('https://chords.example.invalid/s/1')).toMatchObject({ ok: false, code: 'url-only' });
    expect(await receiveFromPaste('https://chords.example.invalid/s/1', { createWorker: () => null })).toMatchObject({ ok: false, code: 'url-only' });
  });
});
