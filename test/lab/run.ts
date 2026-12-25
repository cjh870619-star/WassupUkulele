// 자동 시험장: 가상 연주 수천 개로 튜너와 박자 판정을 채점한다. 사용법은 test/lab/README.md
//   npm run lab                      평가용 시드, 박자 15상황 × 150곡 + 튜너 11상황 × 200번 → reports/lab.json
//   npm run lab -- --dev             조정용 시드(엔진을 고칠 때는 이것만 본다)
//   npm run lab -- --n 20            상황마다 20개만(빠른 확인)
//   npm run lab -- --only swing      한 상황만
//   npm run lab -- --replay swing:12 실패 하나를 다시 돌려 박마다 보여 주고 소리를 test/lab/out/에 저장
import { fork } from 'node:child_process';
import { availableParallelism } from 'node:os';
import { mkdirSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { TIMING_SCENES, makeTake, judge, score, runTiming, type TimingResult, type TimingScene } from './timing-lab.ts';
import { TUNER_SCENES, makeTunerTake, runTuner, type TunerScene, type TunerScore } from './tuner-lab.ts';
import { writeWav16 } from '../gen/wav.ts';

const arg = (k: string) => { const i = process.argv.indexOf(`--${k}`); return i < 0 ? undefined : process.argv[i + 1]; };
const dev = process.argv.includes('--dev');
/** 조정용 0~, 평가용 10000~. 엔진 값은 조정용 결과만 보고 정한다 */
const BASE = dev ? 0 : 10000;
const nTiming = Number(arg('n') ?? 150), nTuner = Number(arg('n') ?? 200);
const only = arg('only');

type Job = { kind: 'timing'; scene: TimingScene; seed: number } | { kind: 'tuner'; scene: TunerScene; seed: number };
type Done = { kind: 'timing'; r: TimingResult } | { kind: 'tuner'; r: TunerScore };

/**
 * 합격선: 틀린 비율(%). 앱이 나빠졌는지 잡아내는 선이지 목표가 아니다.
 * 1~3%보다 느슨한 상황은 지금 앱의 알려진 한계다(README '알려진 한계').
 */
const LIMITS: Record<`timing:${TimingScene}` | `tuner:${TunerScene}`, number> = {
  'timing:steady': 1, 'timing:sloppy': 1, 'timing:drift': 1, 'timing:accents': 2, 'timing:soft': 1, 'timing:roll': 2, 'timing:rollearly': 5,
  'timing:upstroke': 2, 'timing:swing': 2, 'timing:touch': 5, 'timing:chuck': 1, 'timing:speaker': 1, 'timing:speakerup': 2,
  'timing:singing': 4, 'timing:noisy': 5,
  'tuner:single': 1, 'tuner:repeat': 1, 'tuner:turning': 1, 'tuner:detuned': 2, 'tuner:walk': 1, 'tuner:soft': 4,
  'tuner:noisy': 12, 'tuner:locked': 6, 'tuner:lockedloud': 7, 'tuner:voiceonly': 3, 'tuner:clicks': 1,
};
const limitOf = (kind: Job['kind'], s: string) => LIMITS[`${kind}:${s}` as keyof typeof LIMITS];

const q = (a: number[], p: number) => { if (!a.length) return null; const s = [...a].sort((x, y) => x - y); return Math.round(s[Math.min(s.length - 1, Math.floor(p * s.length))]! * 100) / 100; };
const sumKinds = (rs: { kinds: Record<string, number> }[]) => { const o: Record<string, number> = {}; for (const r of rs) for (const k in r.kinds) o[k] = (o[k] ?? 0) + r.kinds[k]!; return o; };

if (process.env.LAB_WORKER) {
  process.on('message', (j: Job | 'end') => {
    if (j === 'end') process.exit(0);
    const d: Done = j.kind === 'timing' ? { kind: 'timing', r: runTiming(j.scene, j.seed) } : { kind: 'tuner', r: runTuner(j.scene, j.seed) };
    process.send!(d);
  });
} else if (arg('replay')) {
  const [scene, sd] = arg('replay')!.split(':') as [string, string];
  const seed = Number(sd), dir = fileURLToPath(new URL('./out/', import.meta.url));
  mkdirSync(dir, { recursive: true });
  const isTuner = scene in TUNER_SCENES && (process.argv.includes('--tuner') || !(scene in TIMING_SCENES));
  if (isTuner) {
    const t = makeTunerTake(scene as TunerScene, seed), r = runTuner(scene as TunerScene, seed);
    writeWav16(`${dir}tuner-${scene}-${seed}.wav`, t.x, t.sr);
    console.log(r.desc); console.log(r.fails.join('\n') || '틀린 곳 없음');
  } else {
    const t = makeTake(scene as TimingScene, seed), js = judge(t), r = score(scene as TimingScene, seed, t, js);
    writeWav16(`${dir}${scene}-${seed}.wav`, t.x, t.sr);
    console.log(r.desc);
    for (const j of [...js].sort((a, b) => a.index - b.index)) {
      const f = r.fails.find((v) => v.beat === j.index), tr = t.truth[j.index];
      console.log(`${String(j.index + 1).padStart(2)}박 실제 ${tr ? `${tr.off.toFixed(0)}ms` : '안 침'} → ${j.timing} ${j.onsetOffsetMs?.toFixed(0) ?? ''}${f ? '   ← 틀림' : ''}`);
    }
  }
  console.log(`소리: ${dir}`);
} else {
  const jobs: Job[] = [];
  for (const scene of Object.keys(TIMING_SCENES) as TimingScene[]) if (!only || only === scene) for (let i = 0; i < nTiming; i++) jobs.push({ kind: 'timing', scene, seed: BASE + i });
  for (const scene of Object.keys(TUNER_SCENES) as TunerScene[]) if (!only || only === scene) for (let i = 0; i < nTuner; i++) jobs.push({ kind: 'tuner', scene, seed: BASE + i });
  const t0 = Date.now();
  const done: Done[] = [];
  let next = 0;
  await Promise.all(Array.from({ length: Math.min(jobs.length, availableParallelism()) }, () => new Promise<void>((ok, bad) => {
    const w = fork(fileURLToPath(import.meta.url), [], { env: { ...process.env, LAB_WORKER: '1' } });
    const feed = () => { if (next < jobs.length) w.send(jobs[next++]!); else w.send('end'); };
    w.on('message', (d: Done) => { done.push(d); if (done.length % 500 === 0) console.error(`${done.length}/${jobs.length} (${Math.round((Date.now() - t0) / 1000)}초)`); feed(); });
    w.on('exit', (c) => (c === 0 ? ok() : bad(new Error(`시험 작업이 멈춤(코드 ${c})`))));
    feed();
  })));

  const table: Record<string, unknown>[] = [];
  const report: Record<string, unknown> = {};
  let pass = true;
  const row = (kind: Job['kind'], scene: string, label: string, total: number, wrong: number, extra: Record<string, unknown>, worst: unknown) => {
    const rate = Math.round((1000 * wrong) / total) / 10, limit = limitOf(kind, scene);
    const ok = rate <= limit; if (!ok) pass = false;
    report[`${kind}:${scene}`] = { label, total, wrong, wrongPct: rate, limitPct: limit, pass: ok, ...extra, worst };
    table.push({ 상황: `${kind === 'timing' ? '박자' : '튜너'} ${scene}`, 전체: total, 틀림: wrong, '%': rate, 합격선: limit, 결과: ok ? '합격' : '미달' });
  };
  for (const [scene, label] of Object.entries(TIMING_SCENES)) {
    const rs = done.filter((d) => d.kind === 'timing' && d.r.scene === scene).map((d) => d.r as TimingResult).sort((a, b) => a.seed - b.seed);
    if (!rs.length) continue;
    const errs = rs.flatMap((r) => r.errs), dl = rs.flatMap((r) => r.delays);
    const chord = { match: 0, mismatch: 0, uncertain: 0 };
    for (const r of rs) for (const k of ['match', 'mismatch', 'uncertain'] as const) chord[k] += r.chord[k];
    row('timing', scene, label, rs.reduce((s, r) => s + r.beats, 0), rs.reduce((s, r) => s + r.wrong, 0),
      { performances: rs.length, kinds: sumKinds(rs), errP95Ms: q(errs, 0.95), delayP50Ms: q(dl, 0.5), delayP95Ms: q(dl, 0.95), chord },
      [...rs].sort((a, b) => b.wrong - a.wrong).slice(0, 5).filter((r) => r.wrong).map((r) => ({ seed: r.seed, wrong: r.wrong, desc: r.desc, first: r.fails.slice(0, 3) })));
  }
  for (const [scene, label] of Object.entries(TUNER_SCENES)) {
    const rs = done.filter((d) => d.kind === 'tuner' && d.r.scene === scene).map((d) => d.r as TunerScore).sort((a, b) => a.seed - b.seed);
    if (!rs.length) continue;
    row('tuner', scene, label, rs.reduce((s, r) => s + r.plucks, 0), rs.reduce((s, r) => s + r.wrong, 0),
      { performances: rs.length, kinds: sumKinds(rs), errP95Cents: q(rs.flatMap((r) => r.errs), 0.95), respP95Sec: q(rs.flatMap((r) => r.resp), 0.95) },
      rs.filter((r) => r.wrong).slice(0, 8).map((r) => ({ seed: r.seed, desc: r.desc, fails: r.fails })));
  }
  console.table(table);
  const sec = Math.round((Date.now() - t0) / 1000);
  console.log(`가상 연주 ${done.length}개, ${sec}초, ${pass ? '모두 합격' : '미달 있음'}`);
  const file = arg('out') ?? (dev || only || arg('n') ? null : fileURLToPath(new URL('../../reports/lab.json', import.meta.url)));
  if (file) writeFileSync(file, JSON.stringify({ seeds: `${BASE}~`, performances: done.length, pass, elapsedSec: sec, scenes: report }, null, 1) + '\n');
  process.exitCode = pass ? 0 : 1;
}
