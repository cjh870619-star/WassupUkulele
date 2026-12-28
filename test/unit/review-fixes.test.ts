// 12-28 독립 리뷰에서 찾은 문제가 다시 생기지 않는지
import { readFileSync } from 'node:fs';
import { describe, expect, it, vi } from 'vitest';
import { importPayload, type ImportSuccess } from '../../src/import/index.ts';
import { buildPracticeEvents } from '../../src/practice/model.ts';
import { coversAllBeats } from '../../src/practice/range.ts';
import { songFromImport } from '../../src/ui/import-receive.ts';
import { strumPattern } from '../../src/ui/strum.ts';
import { parseBackup, restoreCatalogEdit } from '../../src/store/backup.ts';
import { createMemoryStore } from '../../src/store/index.ts';
import { CATALOG, catalogSongId, catalogToSong } from '../../src/catalog/index.ts';
import { UPDATE_CHECK_MS, watchForUpdate } from '../../src/ui/sw-update.ts';

const payload = (text: string) => ({ v: 1 as const, url: '', title: '시험', text });
const read = (text: string) => { const r = importPayload(payload(text)); expect(r.ok).toBe(true); return r as ImportSuccess; };
const bars = (text: string) => buildPracticeEvents(read(text).chordpro, '4/4').barCount;

describe('ChordPro 구간 이름', () => {
  it('구간 이름은 마디를 차지하지 않고 모르는 코드로 세지 않는다', () => {
    const r = read('[Verse 1]\n[C]Hello [G7]world\n[Chorus]\n[F]Again [C]sing');
    expect(r.unknownChords).toEqual([]);
    expect(r.chordpro).toContain('{comment: Verse 1}');
    expect(buildPracticeEvents(r.chordpro, '4/4').barCount).toBe(4);
    for (const name of ['후렴', '1절', 'Coda', 'Break', 'Chorus x2', '간주 4마디']) expect(bars(`[${name}]\n[C]가 [G7]나`), name).toBe(2);
  });
  it('같은 줄에 코드가 이어져도 이름만 뗀다', () => {
    expect(bars('[Intro] [C] [G7]\n[F]가 [C]나')).toBe(4);
  });
  it('앱이 모르는 코드와 쉼 표시, 코드가 붙은 가사는 그대로 둔다', () => {
    const r = read('[Cmaj9]\n[G13]\n[N.C.]\n[C]가 [G7]나');
    expect(r.chordpro).not.toContain('{comment');
    expect(r.unknownChords).toEqual(expect.arrayContaining(['Cmaj9', 'G13']));
  });
});

describe('연습 박', () => {
  it('박 수가 정수가 아닌 곡도 박마다 이벤트 하나', () => {
    const p = buildPracticeEvents('{time: 4/4}\n[C:1.5]a[G7:2.5]b [F:0.5]c[C:0.5]d[Am:3]e', '4/4');
    expect(p.events.map((e) => e.beat)).toEqual([0, 1, 2, 3, 4, 5, 6, 7]);
    expect(p.events.map((e) => e.chord)).toEqual(['C', 'C', 'G7', 'G7', 'F', 'Am', 'Am', 'Am']);
  });
  it('앞 마디를 건너뛰면 끝까지 친 것이 아니다', () => {
    const ev = [0, 1, 2, 3].map((beat) => ({ beat }));
    expect(coversAllBeats(ev, ev)).toBe(true);
    expect(coversAllBeats([{ beat: 0 }, { beat: 3 }], ev)).toBe(false);
    expect(coversAllBeats([], [])).toBe(false);
  });
});

it('6/8 스트로크는 6박으로 표시', () => {
  const s = strumPattern('six8', '6/8');
  expect(s.name).toBe('6/8 (6박)');
  expect(s.cells.map((c) => c.label)).toEqual(['1', '2', '3', '4', '5', '6']);
  expect(strumPattern('basic44', '4/4').name).toBe('기본 4/4 (4박)');
  expect(strumPattern('waltz34', '3/4').cells.map((c) => c.label)).toEqual(['1', '&', '2', '&', '3', '&']);
});

it('링크로 받은 빠른 6/8 곡은 빠르기와 스트로크를 유지한다', () => {
  const text = readFileSync(new URL('../../src/catalog/songs/funiculi-funicula.cho', import.meta.url), 'utf8');
  expect(songFromImport(read(text), payload(text), { title: '', artist: '', key: '' }).meta).toMatchObject({ timeSig: '6/8', bpm: 240, strumPatternId: 'six8' });
});

it('기록 파일: 곡 받기 곡의 제목과 보기 설정만 되살리고 악보는 앱 것을 쓴다', async () => {
  const e = CATALOG[0]!;
  const id = catalogSongId(e.id);
  const mine = catalogToSong(e, { chordpro: '[C]앱 악보' }, 1);
  const file = { ...mine, title: '내 제목', chordpro: '[G]고친 악보', view: { transpose: 2, easy: true } };
  const p = parseBackup(JSON.stringify({ format: 'wassup-ukulele-backup', v: 1, songs: [file], sessions: [], settings: {} }), { builtinIds: new Set(), catalogIds: new Set([id]) });
  if (!p.ok) throw new Error('parse');
  const store = createMemoryStore();
  await store.putSong(mine);
  await restoreCatalogEdit(store, id, p.backup.catalogEdits?.[id]);
  expect(await store.getSong(id)).toMatchObject({ title: '내 제목', chordpro: '[C]앱 악보', view: { transpose: 2, easy: true }, origin: mine.origin });
});

it('앱으로 돌아올 때 한 시간에 한 번만 새 버전을 확인한다', () => {
  const doc = Object.assign(new EventTarget(), { visibilityState: 'visible' }) as unknown as Document;
  const update = vi.fn(async () => undefined);
  let now = 0;
  watchForUpdate({ update } as never, doc, () => now);
  const back = () => doc.dispatchEvent(new Event('visibilitychange'));
  back(); expect(update).toHaveBeenCalledTimes(0);
  now = UPDATE_CHECK_MS; back(); back();
  expect(update).toHaveBeenCalledTimes(1);
});
