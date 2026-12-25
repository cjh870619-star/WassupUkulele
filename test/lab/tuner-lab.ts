// 자동 시험장 ② 튜너: 가상 연주자가 줄을 튕기거나 줄감개를 돌리고, 화면에 나왔을 값을 정답과 비교한다.
import { createTuner, type TunerResult } from '../../src/dsp/tuner.ts';
import { openStrings, stringHz, type Tuning } from '../../src/dsp/tuning.ts';
import { renderClick } from '../../src/accomp/synth.ts';
import { mulberry32, gaussian, reverb, micFilter, type Rng } from '../gen/index.ts';
import { uniform, pick } from '../gen/strum.ts';
import { ambient, glideAt, makeBody, pluckTone, type Ambient } from './instrument.ts';

export const TUNER_SCENES = {
  single: '한 줄을 한 번 튕김',
  repeat: '한 줄을 여러 번 다시 튕김',
  turning: '튕기고 줄감개를 돌림',
  detuned: '반음 넘게 풀리거나 감긴 줄',
  walk: '네 줄을 차례로 튕김',
  soft: '아주 작게 튕김',
  noisy: '말소리·선풍기·전기 잡음 속에서 튕김',
  locked: '줄을 고정하고 튕김',
  lockedloud: '줄을 고정했는데 다른 줄이 같이 울림',
  voiceonly: '튕기지 않고 말소리만 있음',
  clicks: '튕기지 않고 톡톡 치는 소리만 있음',
} as const;
export type TunerScene = keyof typeof TUNER_SCENES;

/** 화면 값이 정답에서 이만큼(센트) 벗어나면 틀린 값 */
export const CENTS_LIMIT = 5;
/** 「맞음」 표시가 나왔는데 실제로 이만큼(센트) 넘게 틀어져 있으면 거짓 맞음 */
export const GREEN_LIMIT = 6;

export interface TunerScore {
  scene: TunerScene; seed: number; desc: string;
  /** 채점한 튕김 수(소리만 있는 상황은 1) */
  plucks: number;
  /** 튕김마다 하나라도 있으면 1씩 */
  kinds: { wrongString: number; wrongValue: number; falseGreen: number; noReading: number; falseReading: number };
  wrong: number;
  errs: number[];
  /** 튕긴 뒤 맞는 값이 처음 나올 때까지(초) */
  resp: number[];
  fails: string[];
}

interface Pluck { t: number; string: number; f0: number; cents: number; turn?: (t: number) => number; g: number }

export interface TunerTake { x: Float32Array; sr: number; tuning: Tuning; a4: number; lock: number | null; floorDb?: number; plucks: Pluck[]; end: number; body: ReturnType<typeof makeBody>; desc: string }

export function makeTunerTake(scene: TunerScene, seed: number): TunerTake {
  const r: Rng = mulberry32(seed * 1664525 + Object.keys(TUNER_SCENES).indexOf(scene) * 104729 + 11);
  const sr = pick(r, [44100, 48000]);
  const tuning: Tuning = r() < 0.25 ? 'lowG' : 'standard';
  const a4 = r() < 0.7 ? 440 : Math.round(uniform(r, 432, 445));
  const body = makeBody(seed % 200);
  const strings = openStrings(tuning);
  const S = () => pick(r, strings).number;
  const hz = (num: number) => stringHz(strings.find((q) => q.number === num)!, a4);
  const plucks: Pluck[] = [];
  const add = (t: number, num: number, cents: number, db = 0, turn?: (t: number) => number) =>
    plucks.push({ t, string: num, cents, f0: hz(num) * Math.pow(2, cents / 1200), g: 0.3 * Math.pow(10, db / 20), ...(turn ? { turn } : {}) });
  const lead = uniform(r, 0.3, 0.8);
  let end = lead + 2;
  let lock: number | null = null;
  const base = scene === 'soft' ? uniform(r, -40, -26) : uniform(r, -14, 0);
  if (scene === 'single' || scene === 'soft' || scene === 'noisy') add(lead, S(), uniform(r, -45, 45), base);
  else if (scene === 'repeat') {
    const s = S(), c = uniform(r, -45, 45); let t = lead;
    for (let k = 0; k < 5; k++) { add(t, s, c, base + uniform(r, -6, 6)); t += uniform(r, 0.35, 1.2); }
    end = t + 0.8;
  } else if (scene === 'turning') {
    const s = S(), c = uniform(r, -45, 45), rate = uniform(r, 10, 40) * -Math.sign(c || 1);
    const target = uniform(r, -2, 2);
    // 0.4초 뒤부터 목표 근처까지 돌리고 멈춘다
    add(lead, s, c, base, (t) => { const m = rate * Math.max(0, t - 0.4); return Math.abs(m) > Math.abs(target - c) ? target - c : m; });
    end = lead + 3;
  } else if (scene === 'detuned') {
    // 표준 튜닝의 1번 줄(A)과 4번 줄(G)은 200센트 차이라, 100센트를 넘으면 소리만으로 어느 줄인지 가릴 수 없다
    const s = S(), dir = r() < 0.5 ? -1 : 1;
    const near = tuning === 'standard' && ((s === 1 && dir < 0) || (s === 4 && dir > 0));
    add(lead, s, dir * uniform(r, 60, near ? 90 : 140), base);
  }
  else if (scene === 'walk') {
    let t = lead;
    for (const num of [4, 3, 2, 1]) { add(t, num, uniform(r, -35, 35), base + uniform(r, -4, 4)); t += uniform(r, 0.6, 1.6); }
    end = t + 0.5;
  } else if (scene === 'locked' || scene === 'lockedloud') {
    lock = S();
    const wide = scene === 'locked';
    if (!wide) { let o = S(); while (o === lock) o = S(); add(lead - 0.25, o, uniform(r, -30, 30), base + uniform(r, -3, 3)); }
    add(lead, lock, wide ? uniform(r, -200, 200) : uniform(r, -45, 45), base);
  } else end = 6;

  const n = Math.round(end * sr);
  let x = new Float32Array(n);
  plucks.forEach((p, i) => {
    const next = plucks.find((q, j) => j > i && q.string === p.string);
    const tone = pluckTone(body, p.f0, sr, Math.min(end - p.t, 4), seed * 31 + i, p.turn);
    const at = Math.round(p.t * sr), stop = next ? Math.round((next.t - p.t) * sr) : Infinity, fade = 0.004 * sr;
    for (let j = 0; j < tone.length && at + j < n; j++) {
      const e = j < stop ? 1 : 1 - (j - stop) / fade;
      if (e <= 0) break;
      x[at + j]! += p.g * e * tone[j]!;
    }
  });
  if (r() < 0.5) x = reverb(x, { sampleRate: sr, rt60: uniform(r, 0.2, 0.5), wet: 0.2 }) as Float32Array<ArrayBuffer>;
  if (r() < 0.6) x = micFilter(x, sr) as Float32Array<ArrayBuffer>;
  let sig = 0.02;
  if (plucks.length) {
    let q = 0, c = 0; const a = Math.round(plucks[0]!.t * sr);
    for (let i = a; i < Math.min(n, a + sr); i++) { q += x[i]! * x[i]!; c++; }
    sig = Math.sqrt(q / c);
  }
  // 바닥 잡음: 휴대폰 마이크의 조용한 방 수준. 작게 튕겨도 방 잡음은 줄지 않는다
  const floorRms = Math.pow(10, uniform(r, -78, -66) / 20);
  const bg = ambient('fan', n, sr, seed + 1);
  for (let i = 0; i < n; i++) x[i]! += floorRms * bg[i]!;
  let amb: Ambient = 'quiet', lev = 0;
  if (scene === 'noisy') { amb = pick(r, ['fan', 'hum', 'babble'] as const); lev = sig * Math.pow(10, -uniform(r, 8, 22) / 20); }
  if (scene === 'voiceonly') { amb = pick(r, ['babble', 'singing'] as const); lev = Math.pow(10, uniform(r, -45, -20) / 20); }
  if (amb !== 'quiet') { const a = ambient(amb as 'fan', n, sr, seed + 3); for (let i = 0; i < n; i++) x[i]! += lev * a[i]!; }
  if (scene === 'clicks') {
    for (let t = 0.4; t < end; t += uniform(r, 0.3, 0.9)) {
      const g = Math.pow(10, uniform(r, -30, -6) / 20), at = Math.round(t * sr), f = uniform(r, 90, 700), m = r() < 0.4;
      const w = m ? renderClick(sr, r() < 0.3) : null;
      for (let j = 0; j < 0.06 * sr && at + j < n; j++) x[at + j]! += g * (w ? w[j] ?? 0 : Math.exp(-j / (0.01 * sr)) * (0.7 * Math.sin((2 * Math.PI * f * j) / sr) + 0.3 * gaussian(r)));
    }
  }
  return {
    x, sr, tuning, a4, lock, plucks, end, body,
    ...(r() < 0.5 ? { floorDb: 20 * Math.log10(Math.hypot(floorRms, amb === 'fan' || amb === 'hum' ? lev : 0)) } : {}),
    desc: `${sr}Hz ${tuning} A4=${a4} ${plucks.map((p) => `${p.string}번줄${p.cents >= 0 ? '+' : ''}${p.cents.toFixed(0)}@${p.t.toFixed(2)}`).join(' ')} 세기${base.toFixed(0)}dB${amb !== 'quiet' ? ` ${amb}` : ''}${lock ? ` 고정${lock}` : ''}`,
  };
}

/** 화면에 값이 나오는 결과인가(12월 화면 기준: unsure·none은 값 없음) */
const shows = (q: TunerResult) => q.string !== null && q.cents !== null && q.status !== 'none' && q.status !== 'unsure';

export function runTuner(scene: TunerScene, seed: number): TunerScore {
  const t = makeTunerTake(scene, seed);
  const tuner = createTuner({ sampleRate: t.sr, tuning: t.tuning, a4: t.a4, lockedString: t.lock, ...(t.floorDb !== undefined ? { noiseFloorDb: t.floorDb } : {}) });
  const rs: TunerResult[] = [];
  for (let i = 0; i < t.x.length; i += 128) { const q = tuner.push(t.x.subarray(i, Math.min(t.x.length, i + 128))); if (q) rs.push(q); }
  const out: TunerScore = { scene, seed, desc: t.desc, plucks: 0, kinds: { wrongString: 0, wrongValue: 0, falseGreen: 0, noReading: 0, falseReading: 0 }, wrong: 0, errs: [], resp: [], fails: [] };
  const flag = (kind: keyof TunerScore['kinds'], msg: string) => { out.kinds[kind]++; out.fails.push(`${kind}: ${msg}`); };
  if (!t.plucks.length) {
    out.plucks = 1;
    // 말소리는 음이 있으니 값이 잠깐 나올 수 있다. 오류로 보는 것: 소리만 있는데 '맞음', 또는 톡톡 소리에 값
    const green = rs.filter((q) => q.inTune), any = rs.filter(shows);
    if (green.length) flag('falseGreen', `${green[0]!.time.toFixed(2)}초 ${green[0]!.string!.label}`);
    else if (scene === 'clicks' && any.length > 2) flag('falseReading', `${any[0]!.time.toFixed(2)}초 ${any[0]!.string!.label}${any[0]!.cents!.toFixed(0)} ×${any.length}`);
    out.wrong = out.fails.length ? 1 : 0;
    return out;
  }
  const targets = scene === 'lockedloud' ? t.plucks.slice(1) : t.plucks;
  targets.forEach((p) => {
    out.plucks++;
    const nextT = Math.min(t.end, ...t.plucks.filter((q) => q.t > p.t).map((q) => q.t));
    const truth = (tm: number) => p.cents + glideAt(t.body, tm - p.t) + (p.turn ? p.turn(tm - p.t) : 0);
    const before = out.fails.length;
    // 새로 튕긴 뒤 0.35초는 앞 값이 남아 있어도 봐준다. 4096표본 창(약 0.09초)의 가운데를 정답 시각으로
    const win = rs.filter((q) => q.time >= p.t + 0.35 && q.time < nextT);
    const wrongS = win.filter((q) => shows(q) && q.string!.number !== p.string);
    if (wrongS.length > 2) flag('wrongString', `${p.string}번 줄을 ${wrongS[0]!.string!.number}번 줄 ${wrongS[0]!.cents!.toFixed(0)}센트로(${wrongS.length}번)`);
    const lag = 0.09;
    const right = win.filter((q) => shows(q) && q.string!.number === p.string && !q.held);
    const es = right.map((q) => {
      // 줄감개를 돌리는 동안은 화면이 최근 5번의 가운데 값이라 조금 늦다: 그 사이 정답 범위와 비교
      const a = truth(q.time - lag / 2), b = truth(q.time - lag - 0.09);
      const lo = Math.min(a, b), hi = Math.max(a, b);
      return q.cents! < lo ? lo - q.cents! : q.cents! > hi ? q.cents! - hi : 0;
    });
    out.errs.push(...es);
    const bad = es.filter((e) => e > CENTS_LIMIT).length;
    if (bad > 2) flag('wrongValue', `${p.string}번 줄 최대 ${Math.max(...es).toFixed(1)}센트 틀림(${bad}번)`);
    const green = win.filter((q) => q.inTune && !q.held && (q.string!.number !== p.string || Math.abs(truth(q.time - lag)) > GREEN_LIMIT));
    if (green.length) flag('falseGreen', `실제 ${truth(green[0]!.time - lag).toFixed(1)}센트인데 맞음`);
    const firstOk = rs.find((q) => q.time >= p.t + 0.02 && q.time < nextT && shows(q) && !q.held && q.string!.number === p.string && Math.abs(q.cents! - truth(q.time - lag)) <= CENTS_LIMIT + 3);
    if (firstOk) out.resp.push(firstOk.time - p.t);
    // 0.9초 안에 맞는 값이 한 번도 안 나오면 '못 읽음'. 다음 튕김이 그보다 빠르면 그때까지
    const limit = Math.min(p.t + (scene === 'detuned' ? 1.2 : 0.9), nextT);
    if ((!firstOk || firstOk.time > limit) && nextT - p.t >= 0.5) flag('noReading', `${p.string}번 줄 ${firstOk ? `${(firstOk.time - p.t).toFixed(2)}초 뒤에야` : '값 없음'}`);
    if (out.fails.length > before) out.wrong++;
  });
  return out;
}
