// 자동 시험장 ① 박자 판정: 가상 연주자가 한 곡(32박)을 치고, 앱과 같은 실시간 세션이 낸 판정을 정답과 비교한다.
import { createPracticeSession, type Judgment, type SongEvent } from '../../src/dsp/eval/session.ts';
import { buildCalibration, measureNoiseFloor, measureStringPlucks, nominalOpenHz } from '../../src/dsp/eval/calibration.ts';
import { TIMING_TOL_MS } from '../../src/dsp/eval/timing.ts';
import type { EvalCalibration, TimingVerdict } from '../../src/dsp/eval/types.ts';
import { renderClick } from '../../src/accomp/synth.ts';
import { mulberry32, gaussian, reverb, micFilter, applyBiquad, biquad, type Rng } from '../gen/index.ts';
import { OPEN_MIDI, midiHz, uniform, pick, type Tuning } from '../gen/strum.ts';
import { shapeOf } from '../bench/eval-set.ts';
import { ToneBank, ambient, makeBody, type Ambient } from './instrument.ts';

/** 연주 상황. 판정 대상은 언제나 '박마다 다운 1회'이고, 상황마다 거기에 실제로 흔한 일이 하나씩 섞인다 */
export const TIMING_SCENES = {
  steady: '또박또박 치는 연주',
  sloppy: '박자가 많이 흔들리는 연주',
  drift: '점점 빨라지거나 느려지는 연주',
  accents: '첫 박만 세고 나머지는 약한 연주',
  soft: '아주 작게 치는 연주',
  roll: '엄지로 천천히 훑는 연주',
  rollearly: '천천히 훑으며 일찍 치는 연주',
  upstroke: '박 사이에 업 스트로크를 넣는 연주',
  swing: '업 스트로크를 뒤로 미는 셔플 연주',
  touch: '박 직전에 줄이나 몸통을 건드리는 연주',
  chuck: '짧게 끊어 치는 연주',
  speaker: '메트로놈 소리가 스피커로 섞이는 연주',
  speakerup: '스피커 소리와 업 스트로크가 함께 있는 연주',
  singing: '노래하면서 치는 연주',
  noisy: '사람 말소리나 선풍기가 있는 방',
} as const;
export type TimingScene = keyof typeof TIMING_SCENES;

/** 상황 이름 → 시드용 수(상황을 추가해도 다른 상황의 연주가 바뀌지 않게) */
const sceneNo = (s: string) => [...s].reduce((h, c) => (h * 31 + c.charCodeAt(0)) % 9973, 7);
const BEATS = 32;
/** 정답 경계(±80ms)에서 이만큼 안쪽·바깥쪽은 어느 판정이든 맞음으로 본다 */
const EDGE_MS = 12;
const PROGS = [['C', 'Am', 'F', 'G7'], ['G', 'Em', 'C', 'D7'], ['F', 'Dm', 'Bb', 'C7'], ['Am', 'F', 'C', 'G'], ['D', 'A', 'Bm', 'G']];

export interface TimingFail { beat: number; want: string; got: TimingVerdict; offMs: number | null; gotMs: number | null }
export interface TimingResult {
  scene: TimingScene; seed: number; bpm: number; beats: number; wrong: number;
  /** 친 박을 놓침 / 안 친 박을 쳤다고 함 / 정확한 박을 빠름·느림이라 함 / 틀린 박을 정확이라 함 / 빠름·느림을 뒤바꿈 */
  kinds: { lost: number; ghost: number; falseBad: number; falseOk: number; swapped: number };
  /** 놓치지 않은 박의 시각 오차(ms) */
  errs: number[];
  /** 판정이 화면에 나오기까지(ms, 온셋 뒤) */
  delays: number[];
  chord: { match: number; mismatch: number; uncertain: number };
  fails: TimingFail[];
  desc: string;
}

function calibrate(bank: ToneBank, tuning: Tuning, noise: Float32Array, room: (x: Float32Array) => Float32Array): EvalCalibration {
  const sr = bank.sr;
  const strings = nominalOpenHz(tuning).map((f0, s) => {
    const x = new Float32Array(Math.round(3.2 * sr));
    for (const k of [0, 1]) { const t = bank.get(f0, k); const at = Math.round((0.3 + 1.4 * k) * sr); for (let i = 0; i < t.length && i < 1.3 * sr; i++) x[at + i]! += 0.2 * t[i]!; }
    void s;
    return measureStringPlucks(room(x), sr, f0).string;
  });
  return buildCalibration({ sampleRate: sr, tuning, noise: measureNoiseFloor(noise, sr), strings, latency: { latencyMs: 0, method: 'loopback' } });
}

export interface TimingTake {
  x: Float32Array; sr: number; tuning: Tuning; bpm: number; startTime: number; lat: number; cal: EvalCalibration;
  clickTimes: number[] | null; events: SongEvent[]; truth: ({ off: number; span: number } | null)[]; desc: string;
}

/** 가상 연주 하나를 만든다(정답 포함) */
export function makeTake(scene: TimingScene, seed: number): TimingTake {
  const r: Rng = mulberry32(seed * 2654435 + sceneNo(scene) * 7919 + 3);
  const bodySeed = seed % 12;
  const sr = bodySeed % 2 ? 44100 : 48000;
  const tuning: Tuning = r() < 0.2 ? 'lowG' : 'standard';
  const bpm = Math.round(scene === 'upstroke' || scene === 'swing' || scene === 'speakerup' ? uniform(r, 50, 120) : uniform(r, 45, 170));
  const beat = 60 / bpm;
  const lat = uniform(r, 0.02, 0.25);
  const startTime = 0.8 + 4 * beat;
  const total = startTime + (BEATS + 1) * beat + lat + 0.3;
  const n = Math.round(total * sr);
  const bank = bankFor(bodySeed, sr);
  const x = new Float32Array(n);
  const sd = scene === 'sloppy' ? uniform(r, 40, 70) : scene === 'steady' ? uniform(r, 5, 15) : uniform(r, 10, 28);
  const bias = uniform(r, -15, 15);
  const maxOff = Math.min(170, 0.36 * beat * 1000);
  const driftTo = (r() < 0.5 ? -1 : 1) * uniform(r, 60, 140);
  const missP = scene === 'steady' ? 0.03 : 0.06;
  const baseDb = scene === 'soft' ? uniform(r, -36, -24) : uniform(r, -12, 0);
  const prog = pick(r, PROGS);
  const clickOn = scene === 'speaker' || scene === 'speakerup';
  const clickTimes = Array.from({ length: BEATS + 5 }, (_, i) => startTime + (i - 4) * beat);

  interface Note { s: number; f0: number; t: number; g: number; damp: number }
  const notes: Note[] = [];
  const thumps: { t: number; g: number; f: number }[] = [];
  let variant = 0;
  const strum = (chord: string, t: number, db: number, gapMs: number, up: boolean, damp: number) => {
    const fr = shapeOf(chord);
    const order = up ? [3, 2, 1, 0] : [0, 1, 2, 3];
    // 업 스트로크는 흔히 위쪽 2~4줄만 닿는다
    const upto = up ? 2 + Math.floor(r() * 3) : 4;
    order.slice(0, upto).forEach((s, k) => {
      if (fr[s]! < 0) return;
      notes.push({ s, f0: midiHz(OPEN_MIDI[tuning][s]! + fr[s]!), t: t + (k * gapMs) / 1000, g: 0.16 * Math.pow(10, (db + uniform(r, -3, 3)) / 20), damp });
    });
  };
  const events: SongEvent[] = [];
  const truth: TimingTake['truth'] = [];
  const withUp = scene === 'upstroke' || scene === 'swing' || scene === 'speakerup';
  for (let b = 0; b < BEATS; b++) {
    const chord = prog[Math.floor(b / 4) % 4]!;
    events.push({ beat: b, chord: bpm > 120 ? null : chord, frets: shapeOf(chord), bar: Math.floor(b / 4) });
    const at = startTime + b * beat + lat;
    let off = bias + sd * gaussian(r) + (scene === 'drift' ? (driftTo * b) / BEATS : 0);
    if (scene === 'rollearly' && r() < 0.6) off = -uniform(r, 95, 140);
    else if (scene !== 'steady' && r() < 0.08) off += (r() < 0.5 ? -1 : 1) * uniform(r, 100, 150);
    off = Math.max(-maxOff, Math.min(maxOff, off));
    const gap = scene === 'roll' || scene === 'rollearly' ? uniform(r, 25, 50) : uniform(r, 4, 14);
    const missed = r() < missP;
    const db = baseDb + uniform(r, -3, 3) + (scene === 'accents' && b % 4 ? -uniform(r, 8, 16) : 0);
    if (missed) truth.push(null);
    else {
      strum(chord, at + off / 1000, db, gap, false, scene === 'chuck' ? uniform(r, 0.05, 0.15) : 0);
      // 'rollearly'는 첫 줄만 정답으로 본다(뒷줄 시각으로 '정확'이 되면 틀림)
      truth.push({ off, span: scene === 'rollearly' ? 0 : 3 * gap });
    }
    if (withUp && r() < 0.8) {
      // 업 스트로크: 반 박(셔플은 2/3박) 뒤, 다운보다 약하게
      const place = scene === 'swing' ? uniform(r, 0.6, 0.68) : 0.5;
      strum(chord, at + place * beat + (sd * gaussian(r)) / 1000, db - uniform(r, 0, 8), uniform(r, 4, 12), true, 0);
    }
    if (scene === 'touch' && !missed && r() < 0.5) thumps.push({ t: at + off / 1000 - uniform(r, 0.09, 0.2), g: 0.16 * Math.pow(10, (db - uniform(r, 6, 18)) / 20), f: uniform(r, 120, 900) });
  }

  // 같은 줄을 다시 치면 앞 소리는 끊긴다
  for (let s = 0; s < 4; s++) {
    const list = notes.filter((q) => q.s === s).sort((a, b) => a.t - b.t);
    list.forEach((q, i) => {
      const tone = bank.get(q.f0, variant++);
      const at = Math.round(q.t * sr);
      const end = i + 1 < list.length ? Math.round((list[i + 1]!.t - q.t) * sr) : tone.length;
      const fade = Math.round(0.004 * sr);
      const dk = q.damp ? Math.exp(-1 / (0.03 * sr)) : 1;
      const dAt = Math.round(q.damp * sr);
      let w = 1;
      for (let j = 0; j < tone.length && j < end + fade && at + j < n; j++) {
        if (q.damp && j > dAt) w *= dk;
        const e = j < end ? 1 : 1 - (j - end) / fade;
        x[at + j]! += q.g * w * e * tone[j]!;
      }
    });
  }
  for (const p of thumps) {
    const at = Math.round(p.t * sr);
    for (let j = 0; j < 0.05 * sr && at + j < n; j++) x[at + j]! += p.g * Math.exp(-j / (0.008 * sr)) * (0.7 * Math.sin((2 * Math.PI * p.f * j) / sr) + 0.3 * gaussian(r));
  }

  const rt = r() < 0.5 ? null : uniform(r, 0.2, 0.5);
  const mic = r() < 0.6;
  const room = (y: Float32Array) => { let z = y; if (rt) z = reverb(z, { sampleRate: sr, rt60: rt, wet: 0.2 }); return mic ? micFilter(z, sr) : z; };
  // 연주 구간의 신호 세기(가장 조용한 연주자도 자기 소리 기준)
  let q = 0, c = 0;
  for (let i = Math.round(startTime * sr); i < n; i++) { q += x[i]! * x[i]!; c++; }
  const sig = Math.sqrt(q / c + 1e-20);

  let clickDb = 0;
  if (clickOn) {
    clickDb = uniform(r, -18, 0);
    const spk = [false, true].map((a) => applyBiquad(renderClick(sr, a), biquad('highpass', 500, Math.SQRT1_2, sr)));
    clickTimes.forEach((t, i) => {
      const w = spk[i % 4 === 0 ? 1 : 0]!;
      const at = Math.round((t + lat) * sr);
      const g = 0.6 * Math.pow(10, (baseDb + clickDb) / 20);
      for (let j = 0; j < w.length && at + j < n; j++) x[at + j]! += g * w[j]!;
    });
  }
  let y = room(x);
  if (y === x) y = x.slice();

  // 바닥 잡음(모든 방) + 상황별 주변 소리
  const floor = Math.max(3e-5, sig * Math.pow(10, -uniform(r, 32, 45) / 20));
  const bg = ambient('fan', n, sr, seed + 1);
  const quiet = ambient('fan', 2 * sr, sr, seed + 2).map((v) => v * floor);
  for (let i = 0; i < n; i++) y[i]! += floor * bg[i]!;
  let amb: Ambient = 'quiet', snr = 0;
  let calNoise: Float32Array = quiet;
  if (scene === 'singing' || scene === 'noisy') {
    amb = scene === 'singing' ? 'singing' : pick(r, ['fan', 'babble', 'hum'] as const);
    snr = scene === 'singing' ? uniform(r, 3, 15) : uniform(r, 10, 22);
    const g = sig * Math.pow(10, -snr / 20);
    const a = ambient(amb as 'fan', n, sr, seed + 3);
    for (let i = 0; i < n; i++) y[i]! += g * a[i]!;
    // 선풍기·전기 잡음은 보정할 때도 나고 있었고, 말소리·노래는 보정 뒤에 생겼다고 본다
    if (amb === 'fan' || amb === 'hum') calNoise = ambient(amb, 2 * sr, sr, seed + 4).map((v, i) => v * g + quiet[i]!);
  }

  const cal: EvalCalibration = { ...calibrate(bank, tuning, calNoise, room), latencyMs: lat * 1000 };
  return {
    x: y, sr, tuning, bpm, startTime, lat, cal, clickTimes: clickOn ? clickTimes : null, events, truth,
    desc: `${bpm}BPM ${sr}Hz ${tuning} 세기${baseDb.toFixed(0)}dB${clickOn ? ` 클릭${clickDb.toFixed(0)}dB` : ''}${amb !== 'quiet' ? ` ${amb} SNR${snr.toFixed(0)}` : ''}${rt ? ' 울림' : ''}`,
  };
}

const banks = new Map<string, ToneBank>();
function bankFor(bodySeed: number, sr: number): ToneBank {
  const k = `${bodySeed}|${sr}`;
  let b = banks.get(k);
  if (!b) { b = new ToneBank(makeBody(bodySeed), sr, bodySeed + 1); banks.set(k, b); }
  return b;
}

export function judge(t: TimingTake): Judgment[] {
  const s = createPracticeSession({
    sampleRate: t.sr, calibration: t.cal, tuning: t.tuning, events: t.events, bpm: t.bpm, startTime: t.startTime,
    ...(t.clickTimes ? { clickTimes: t.clickTimes, maskClicks: true } : {}),
  });
  const out: Judgment[] = [];
  // 앱의 마이크 묶음 크기(1024)와 같게
  for (let i = 0; i < t.x.length; i += 1024) out.push(...s.push(t.x.subarray(i, Math.min(t.x.length, i + 1024)), i / t.sr));
  out.push(...s.finish());
  return out;
}

export function score(scene: TimingScene, seed: number, t: TimingTake, js: Judgment[]): TimingResult {
  const res: TimingResult = { scene, seed, bpm: t.bpm, beats: BEATS, wrong: 0, kinds: { lost: 0, ghost: 0, falseBad: 0, falseOk: 0, swapped: 0 }, errs: [], delays: [], chord: { match: 0, mismatch: 0, uncertain: 0 }, fails: [], desc: t.desc };
  const byIdx = new Map(js.map((j) => [j.index, j]));
  if (js.length !== BEATS || byIdx.size !== BEATS) throw new Error(`판정 수가 박 수와 다름: ${js.length}`);
  const hasUp = scene === 'upstroke' || scene === 'swing' || scene === 'speakerup';
  for (let b = 0; b < BEATS; b++) {
    const j = byIdx.get(b)!;
    const tr = t.truth[b]!;
    if (j.latencyMs !== null) res.delays.push(j.latencyMs);
    let kind: keyof TimingResult['kinds'] | null = null;
    let want: string;
    if (!tr) {
      want = 'missed';
      // 다운을 빼고 업만 친 박: '정확'만 아니면 된다
      if (hasUp ? j.timing === 'ok' : j.timing !== 'missed') kind = 'ghost';
    } else {
      // 천천히 훑으면 첫 줄과 끝 줄 사이 어디를 박으로 봐도 맞음
      const lo = tr.off - EDGE_MS, hi = tr.off + tr.span + EDGE_MS;
      const okSet = new Set<TimingVerdict>();
      if (lo < -TIMING_TOL_MS) okSet.add('early');
      if (hi > TIMING_TOL_MS) okSet.add('late');
      if (hi >= -TIMING_TOL_MS && lo <= TIMING_TOL_MS) okSet.add('ok');
      want = [...okSet].join('/');
      if (j.onsetOffsetMs !== null) {
        const g = j.onsetOffsetMs;
        res.errs.push(g < tr.off ? tr.off - g : g > tr.off + tr.span ? g - tr.off - tr.span : 0);
      }
      if (!okSet.has(j.timing)) kind = j.timing === 'missed' ? 'lost' : j.timing === 'ok' ? 'falseOk' : okSet.has('ok') ? 'falseBad' : 'swapped';
      if (j.chord) res.chord[j.chord]++;
    }
    if (kind) {
      res.kinds[kind]++; res.wrong++;
      res.fails.push({ beat: b, want, got: j.timing, offMs: tr ? Math.round(tr.off) : null, gotMs: j.onsetOffsetMs === null ? null : Math.round(j.onsetOffsetMs) });
    }
  }
  return res;
}

export function runTiming(scene: TimingScene, seed: number): TimingResult {
  const t = makeTake(scene, seed);
  return score(scene, seed, t, judge(t));
}
