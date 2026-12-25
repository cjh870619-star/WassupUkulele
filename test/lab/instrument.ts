// 자동 시험장(test/lab) 가상 우쿨렐레.
// 기존 시험의 Karplus-Strong 합성음(test/gen)과 다른 방식(배음 하나하나를 더하는 모달 합성)으로 만든다.
// 엔진 임계값이 Karplus-Strong 소리에 맞춰 정해졌기 때문에, 같은 소리로만 시험하면 그 소리에 맞춘 오류를 못 찾는다.
import { mulberry32, gaussian, type Rng } from '../gen/index.ts';
import { uniform } from '../gen/strum.ts';

/** 악기 하나의 성질(악기마다 다름). 같은 seed면 같은 악기 */
export interface Body {
  /** 몸통 공명: 주파수(Hz), 폭(Hz), 이득(dB) */
  modes: { f: number; bw: number; db: number }[];
  /** 기본음이 60dB 줄어드는 시간(초). 나일론 줄은 짧다 */
  t60: number;
  /** 높은 배음이 더 빨리 죽는 정도 */
  damp: number;
  /** 배음이 정수배에서 벌어지는 정도 */
  B: number;
  /** 튕긴 순간 음이 살짝 높았다가 내려오는 폭(센트) */
  glide: number;
  /** 튕기는 위치(줄 길이 비율) */
  pick: number;
  /** 손톱·살이 줄에 닿는 소리 크기(음 대비 dB) */
  noiseDb: number;
}

export function makeBody(seed: number): Body {
  const r = mulberry32(seed * 6151 + 17);
  return {
    modes: [
      { f: uniform(r, 220, 300), bw: 40, db: uniform(r, 3, 9) },
      { f: uniform(r, 380, 520), bw: 60, db: uniform(r, 2, 8) },
      { f: uniform(r, 700, 1100), bw: 150, db: uniform(r, 0, 6) },
    ],
    t60: uniform(r, 1.2, 4),
    damp: uniform(r, 0.15, 0.5),
    B: uniform(r, 0, 4e-5),
    glide: uniform(r, 0, 8),
    pick: uniform(r, 0.12, 0.35),
    noiseDb: uniform(r, -30, -14),
  };
}

const GLIDE_TAU = 0.08;
/** t초 뒤 실제 기본음이 목표보다 얼마나 높은지(센트) */
export const glideAt = (b: Body, t: number) => b.glide * Math.exp(-Math.max(0, t) / GLIDE_TAU);

/** 음 하나. 최대 진폭 1. cents: 시각별 음높이 변화(줄감개를 돌리는 중) */
export function pluckTone(b: Body, f0: number, sr: number, dur: number, seed: number, cents?: (t: number) => number): Float32Array {
  const r = mulberry32(seed);
  const n = Math.round(dur * sr);
  const y = new Float64Array(n);
  const pick = Math.min(0.45, Math.max(0.08, b.pick + uniform(r, -0.05, 0.05)));
  const limit = Math.min(6000, sr * 0.45);
  const STEP = 32;
  for (let h = 1; h <= 24; h++) {
    const fh = f0 * h * Math.sqrt(1 + b.B * h * h);
    if (fh > limit) break;
    let db = 20 * Math.log10(Math.abs(Math.sin(Math.PI * h * pick)) / Math.pow(h, 1.4) + 1e-4);
    for (const m of b.modes) db += m.db / (1 + ((fh - m.f) / m.bw) ** 2);
    const t60 = b.t60 / (1 + b.damp * (h - 1));
    // 줄은 위아래·좌우 두 방향으로 떨리며 음높이와 감쇠가 조금 다르다(맥놀이)
    for (const [share, det, tk] of [[0.75, 0, 1], [0.25, uniform(r, -0.8, 0.8), 1.6]] as const) {
      const amp = Math.pow(10, db / 20) * share;
      let ph = 2 * Math.PI * r();
      const k = Math.pow(10, -3 / (t60 * tk * sr));
      let env = amp;
      for (let i = 0; i < n; i += STEP) {
        const t = i / sr;
        const c = det + glideAt(b, t) + (cents ? cents(t) : 0);
        const w = (2 * Math.PI * fh * Math.pow(2, c / 1200)) / sr;
        const cw = Math.cos(w), sw = Math.sin(w);
        let s = Math.sin(ph), co = Math.cos(ph);
        const e = Math.min(n, i + STEP);
        for (let j = i; j < e; j++) {
          y[j]! += env * s;
          const s2 = s * cw + co * sw;
          co = co * cw - s * sw; s = s2;
          env *= k;
        }
        ph += w * (e - i);
      }
    }
  }
  // 튕김 시작 1ms 상승(뚝 끊긴 시작으로 생기는 가짜 잡음 방지) + 손가락 소리
  const att = Math.round(0.001 * sr);
  for (let i = 0; i < Math.min(att, n); i++) y[i]! *= i / att;
  let pk = 1e-9;
  for (let i = 0; i < n; i++) pk = Math.max(pk, Math.abs(y[i]!));
  const g = Math.pow(10, b.noiseDb / 20) * pk;
  let lp = 0;
  for (let i = 0; i < Math.min(n, Math.round(0.02 * sr)); i++) { lp += 0.35 * (gaussian(r) - lp); y[i]! += g * lp * Math.exp(-i / (0.004 * sr)); }
  const out = new Float32Array(n);
  for (let i = 0; i < n; i++) out[i] = y[i]! / pk;
  return out;
}

/** 같은 음을 여러 번 만들지 않게 두는 음 창고(음마다 변형 3개) */
export class ToneBank {
  private map = new Map<string, Float32Array>();
  constructor(readonly body: Body, readonly sr: number, readonly seed: number, readonly dur = 2.5) {}
  get(f0: number, variant: number): Float32Array {
    const v = variant % 3;
    const key = `${f0.toFixed(3)}|${v}`;
    let t = this.map.get(key);
    if (!t) { t = pluckTone(this.body, f0, this.sr, this.dur, this.seed * 97 + v * 13 + Math.round(f0 * 10)); this.map.set(key, t); }
    return t;
  }
}

// ---------- 주변 소리 ----------
export type Ambient = 'quiet' | 'fan' | 'babble' | 'hum' | 'singing';

/** 주변 소리 n샘플, RMS 1로 맞춤 */
export function ambient(kind: Exclude<Ambient, 'quiet'>, n: number, sr: number, seed: number): Float32Array {
  const r: Rng = mulberry32(seed * 911 + 5);
  const y = new Float32Array(n);
  if (kind === 'fan') {
    let lp = 0;
    for (let i = 0; i < n; i++) { const w = gaussian(r); lp += 0.05 * (w - lp); y[i] = lp + 0.03 * w; }
  } else if (kind === 'hum') {
    // 60Hz 전기 잡음과 배음
    for (let h = 1; h <= 9; h++) { const a = 1 / h, p = 6.28 * r(); for (let i = 0; i < n; i++) y[i]! += a * Math.sin((2 * Math.PI * 60 * h * i) / sr + p); }
    for (let i = 0; i < n; i++) y[i]! += 0.05 * gaussian(r);
  } else {
    // 사람 목소리: 성대 배음 × 모음 울림. babble = 여러 사람이 말함, singing = 한 사람이 노래
    const voices = kind === 'babble' ? 4 : 1;
    const vowels = [[730, 1090], [270, 2290], [300, 870], [530, 1840], [570, 840]];
    for (let v = 0; v < voices; v++) {
      const base = kind === 'babble' ? uniform(r, 95, 230) : uniform(r, 140, 260);
      let i = 0;
      while (i < n) {
        const len = Math.round((kind === 'babble' ? uniform(r, 0.09, 0.28) : uniform(r, 0.25, 0.9)) * sr);
        const f = kind === 'babble' ? base * uniform(r, 0.85, 1.2) : base * Math.pow(2, Math.round(uniform(r, 0, 12)) / 12);
        const vw = vowels[Math.floor(r() * vowels.length)]!;
        const lev = r() < 0.2 ? 0 : uniform(r, 0.4, 1);
        const H = Math.floor(3800 / f);
        const amps = Array.from({ length: H }, (_, h) => { const x = f * (h + 1); return (1 / (h + 1)) * (0.05 + vw.reduce((s, c) => s + 1 / (1 + ((x - c) / 110) ** 2), 0)); });
        let ph = 0;
        const edge = 0.03 * sr;
        for (let j = 0; j < len && i + j < n; j++) {
          ph += (2 * Math.PI * f * (1 + 0.012 * Math.sin((2 * Math.PI * 5.5 * (i + j)) / sr))) / sr;
          const e = lev * Math.min(1, j / edge, (len - j) / edge);
          if (e <= 0) continue;
          let s = 0;
          for (let h = 0; h < H; h++) s += amps[h]! * Math.sin(ph * (h + 1));
          y[i + j]! += e * s;
        }
        i += len;
      }
    }
  }
  let q = 0;
  for (let i = 0; i < n; i++) q += y[i]! * y[i]!;
  const g = 1 / Math.sqrt(q / n + 1e-20);
  for (let i = 0; i < n; i++) y[i]! *= g;
  return y;
}
