/**
 * 12-22 사진에서 곡 가져오기 — 기기 안 글자 인식(tesseract.js, Apache-2.0). 서버·외부 API로 사진을 보내지 않는다.
 * 엔진·인식 자료(약 7.5MB)는 앱 주소의 ocr/ 폴더에서 처음 쓸 때만 받는다(vite.config.ts의 ocrAssets가 빌드에 넣음,
 * 서비스 워커가 CacheFirst로 보관). 엔진 코드는 이 파일을 부를 때만 따로 내려받는다(동적 import).
 *  1) 사진을 흑백으로 바꾸고 글자가 작으면 키운다(휴대폰 캡처는 글자가 작고 흐림)
 *  2) 한국어+영어로 전체를 읽는다
 *  3) 코드 줄 후보만 영어·코드 글자로 한 번 더 읽는다(시험에서 코드 4/12 → 12/12)
 *  4) ./layout.ts가 코드 위치를 가사 글자에 맞춰 인라인 악보 글로 만든다
 */
import { buildSheet, isChordCandidate, type OcrLine, type SheetFromPhoto } from './layout';

export type OcrStage = 'prepare' | 'download' | 'read' | 'chords';
export interface OcrProgress { stage: OcrStage; ratio: number }

/** 앱 주소 기준 ocr/ 폴더 */
function ocrBase(): string {
  return new URL('ocr/', document.baseURI).href;
}

/** 사진 → 흑백·크기 맞춘 캔버스. 어두운 바탕(다크 모드 캡처)이면 뒤집는다 */
export async function prepareImage(file: Blob): Promise<HTMLCanvasElement> {
  const bmp = await createImageBitmap(file);
  const w0 = bmp.width, h0 = bmp.height;
  // 폭 1,800px 안팎이 되게(작은 캡처는 최대 3배 키우고, 큰 사진은 줄임). 한 변 4,000px 넘지 않게
  let s = 1800 / w0;
  s = Math.min(3, Math.max(0.4, s));
  if (Math.max(w0, h0) * s > 4000) s = 4000 / Math.max(w0, h0);
  const w = Math.max(1, Math.round(w0 * s)), h = Math.max(1, Math.round(h0 * s));
  const c = document.createElement('canvas');
  c.width = w; c.height = h;
  const g = c.getContext('2d', { willReadFrequently: true })!;
  g.imageSmoothingQuality = 'high';
  g.drawImage(bmp, 0, 0, w, h);
  bmp.close?.();
  const img = g.getImageData(0, 0, w, h);
  const d = img.data;
  let sum = 0;
  for (let i = 0; i < d.length; i += 4) {
    const y = 0.299 * d[i]! + 0.587 * d[i + 1]! + 0.114 * d[i + 2]!;
    d[i] = y; sum += y;
  }
  const dark = sum / (d.length / 4) < 110;
  for (let i = 0; i < d.length; i += 4) {
    let y = d[i]!;
    if (dark) y = 255 - y;
    // 분홍·파랑 코드 글자도 검게, 옅은 워터마크·바탕 무늬는 희게
    const v = y < 200 ? 0 : 255;
    d[i] = d[i + 1] = d[i + 2] = v; d[i + 3] = 255;
  }
  g.putImageData(img, 0, 0);
  return c;
}

type Tess = typeof import('tesseract.js');

function linesOf(data: { blocks?: { paragraphs: { lines: OcrLine[] }[] }[] | null }): OcrLine[] {
  const out: OcrLine[] = [];
  for (const b of data.blocks ?? []) for (const p of b.paragraphs) for (const l of p.lines) out.push(l);
  return out;
}

/** 악보 사진 한 장 → 인라인 악보 글. 예외는 그대로 던진다(화면이 안내로 바꿈) */
export async function readSheetPhoto(file: Blob, onProgress: (p: OcrProgress) => void = () => {}): Promise<SheetFromPhoto> {
  onProgress({ stage: 'prepare', ratio: 0 });
  const canvas = await prepareImage(file);
  const T: Tess = await import('tesseract.js');
  const base = ocrBase();
  const opts = {
    workerPath: base + 'worker.min.js',
    corePath: base,
    langPath: base,
    workerBlobURL: false,
    gzip: true,
    logger: (m: { status: string; progress: number }) => {
      if (/loading|initializ/i.test(m.status)) onProgress({ stage: 'download', ratio: m.progress });
      else if (/recogniz/i.test(m.status)) onProgress({ stage: 'read', ratio: m.progress });
    },
  };
  const kor = await T.createWorker(['kor', 'eng'], T.OEM.LSTM_ONLY, opts);
  let lines: OcrLine[];
  try {
    await kor.setParameters({ preserve_interword_spaces: '1' });
    const { data } = await kor.recognize(canvas, {}, { blocks: true });
    lines = linesOf(data as never);
  } finally {
    await kor.terminate();
  }
  const cand = lines.map((l, i) => ({ l, i })).filter(({ l }) => isChordCandidate(l));
  const reread = new Map<number, OcrLine>();
  if (cand.length) {
    onProgress({ stage: 'chords', ratio: 0 });
    const eng = await T.createWorker('eng', T.OEM.LSTM_ONLY, { ...opts, logger: () => {} });
    try {
      await eng.setParameters({ tessedit_char_whitelist: 'ABCDEFGabdgijmsu#0123456789/()+-', tessedit_pageseg_mode: T.PSM.SINGLE_LINE });
      let n = 0;
      for (const { l, i } of cand) {
        const pad = 6;
        const rectangle = { left: Math.max(0, l.bbox.x0 - pad), top: Math.max(0, l.bbox.y0 - pad), width: l.bbox.x1 - l.bbox.x0 + 2 * pad, height: l.bbox.y1 - l.bbox.y0 + 2 * pad };
        const { data } = await eng.recognize(canvas, { rectangle }, { blocks: true });
        const ls = linesOf(data as never);
        if (ls.length) reread.set(i, { ...ls[0]!, words: ls.flatMap((x) => x.words) });
        onProgress({ stage: 'chords', ratio: ++n / cand.length });
      }
    } finally {
      await eng.terminate();
    }
  }
  return buildSheet(lines, reread);
}
