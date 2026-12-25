// 자동 시험장(test/lab)이 찾아낸 오류가 다시 생기지 않는지 짧게 확인한다. 전체 채점은 npm run lab
import { describe, it, expect } from 'vitest';
import { createPracticeSession, type Judgment } from '../../src/dsp/eval/session.ts';
import { defaultCalibration } from '../../src/dsp/eval/calibration.ts';
import { mulberry32, gaussian } from '../gen/index.ts';
import { strumNotes, renderNotes } from '../gen/strum.ts';
import { runTiming, type TimingScene } from '../lab/timing-lab.ts';
import { runTuner } from '../lab/tuner-lab.ts';

const SR = 48000, LAT = 0.1, START = 2.5, BPM = 90, BEAT = 60 / BPM, N = 8;
const C = [0, 0, 0, 3];
type Hit = { at: number; db: number; up?: boolean; gap?: number };
/** 박마다 친 소리 목록(at = 박 기준 초) → 판정 */
function play(beats: Hit[][]): Judgment[] {
  const notes = beats.flatMap((hs, i) => hs.flatMap((h, k) => strumNotes({ frets: C, tuning: 'standard', direction: h.up ? 'up' : 'down', gapMs: h.gap ?? 8, velocityDb: h.db }, START + i * BEAT + LAT + h.at, i * 10 + k + 1)));
  const x = renderNotes(notes, SR, START + (N + 1) * BEAT, 3);
  // 조용한 방의 마이크 잡음(약 −66dBFS). 완전한 무음은 실제로는 없다
  const rng = mulberry32(9);
  for (let i = 0; i < x.length; i++) x[i]! += 5e-4 * gaussian(rng);
  const cal = { ...defaultCalibration(SR, 'standard'), latencyMs: LAT * 1000 };
  const s = createPracticeSession({ sampleRate: SR, calibration: cal, tuning: 'standard', bpm: BPM, startTime: START, events: Array.from({ length: N }, (_, i) => ({ beat: i, chord: null })) });
  const out: Judgment[] = [];
  for (let i = 0; i < x.length; i += 1024) out.push(...s.push(x.subarray(i, Math.min(x.length, i + 1024)), i / SR));
  out.push(...s.finish());
  return out.sort((a, b) => a.index - b.index);
}
const all = (h: Hit[]) => Array.from({ length: N }, () => h);

describe('박에 가장 가까운 소리로 판정', () => {
  it('다운 사이에 셔플 업 스트로크를 넣어도 다운이 정확', () => {
    const js = play(all([{ at: 0, db: 0 }, { at: 0.62 * BEAT, db: -4, up: true }]));
    expect(js.map((j) => j.timing)).toEqual(Array(N).fill('ok'));
  });
  it('박 0.18초 전에 줄을 살짝 건드려도 다운이 정확', () => {
    const js = play(all([{ at: -0.18, db: -10 }, { at: 0, db: 0 }]));
    // 곡의 맨 첫 소리는 조용한 데서 갑자기 나 세기가 크게 재지므로, 첫 박은 건드린 소리로 잡힐 수 있다(알려진 한계)
    expect(js.slice(1).map((j) => j.timing)).toEqual(Array(N - 1).fill('ok'));
  });
  it('천천히 훑으며 일찍 친 박은 빠름(뒷줄을 새 연주로 보지 않음)', () => {
    const js = play(all([{ at: -0.12, db: 0, gap: 35 }]));
    expect(js.filter((j) => j.timing !== 'early').length).toBeLessThanOrEqual(1);
  });
  it('정말 일찍 친 박은 그대로 빠름, 판정은 박 뒤 0.4초 안에 나옴', () => {
    const js = play(all([{ at: -0.15, db: 0 }]));
    expect(js.map((j) => j.timing)).toEqual(Array(N).fill('early'));
    for (const j of js) expect(j.emittedAt - (j.expectedTime + LAT)).toBeLessThan(0.4);
  });
});

describe('시험장 표본', () => {
  it.each([['steady', 2], ['upstroke', 2], ['swing', 3], ['accents', 3], ['speaker', 2]] as [TimingScene, number][])('%s: 연주 4개(128박)에서 틀림 %i개 이하', (scene, max) => {
    const wrong = [0, 1, 2, 3].reduce((n, seed) => n + runTiming(scene, seed).wrong, 0);
    expect(wrong).toBeLessThanOrEqual(max);
  });
  it('튜너: 한 줄 튕김 5번 모두 맞음', () => {
    for (let seed = 0; seed < 5; seed++) expect(runTuner('single', seed).fails).toEqual([]);
  });
  it('같은 시드는 항상 같은 결과', () => {
    expect(runTiming('singing', 7)).toEqual(runTiming('singing', 7));
  });
});
