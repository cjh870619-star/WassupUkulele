/**
 * 범용 파서: 사이트를 모르거나 사이트 파서가 구조를 못 찾았을 때.
 * 판별 순서
 *  1) 코드툴식 `[C][4]`가 있으면 → chordtool-inline
 *  2) ChordPro 지시어 `{...}` 또는 인라인 코드 `[C]`가 있으면 → chordpro
 *  3) 코드만 있는 줄이 있으면 → chords-over-words(가사 위 코드 줄)
 *  4) 아니면 실패(no-chords)
 * HTML이면 코드가 들어 있는 <pre>를 우선 쓰고, 없으면 본문 전체 텍스트를 쓴다.
 * 모든 단계는 입력 길이에 선형(보안 검토 중1): 되돌아가기 정규식 대신 isDirectiveLine·trimEnd, 한 줄 2,000자 상한.
 */
import { parseChordPro, serializeChordPro, getMeta, setDirective } from '../music/chordpro';
import { findAll, htmlToTree, treeLines, type HtmlTree } from './html';
import {
  capLines,
  chordLineInfo,
  chordLineTokens,
  chordRatio,
  countBeatPairs,
  countUnescapedOpen,
  countBracketChords,
  directiveValue,
  guardInlineLine,
  isDirectiveLine,
  mergeChordsIntoLyric,
  mixedInlineLine,
  sectionLabel,
  isBracketSection,
} from './text';
import { fail, LIMITS, type ImportFailure, type ImportPayload, type SiteParseResult } from './types';

export interface GenericOptions {
  /** 한글 등 넓은 글자의 칸 수(가사 위 코드 줄 정렬용). 기본 2 */
  wideCharWidth?: number;
}

/** HTML 나무에서 악보 후보 텍스트 줄 */
export function treeToSheetLines(tree: HtmlTree): string[] {
  let best: string[] | null = null;
  let bestScore = 0;
  for (const pre of findAll(tree.root, 'PRE')) {
    const lines = capLines(treeLines(pre).map((l) => l.text));
    let score = countBracketChords(lines.join("\n"), LIMITS.maxChords + 1);
    for (const l of lines) if (chordLineTokens(l) !== null) score++;
    if (score > bestScore) {
      best = lines;
      bestScore = score;
    }
  }
  if (best) return best;
  return treeLines(tree.root).map((l) => l.text);
}

/** (메인 스레드 전용) HTML 문자열에서 악보 후보 줄 */
export function htmlToSheetLines(html: string): string[] | ImportFailure {
  const tree = htmlToTree(html);
  return 'ok' in tree ? tree : treeToSheetLines(tree);
}

function header(title: string): string[] {
  const t = directiveValue(title);
  return t ? [`{title: ${t}}`, ''] : [];
}

/** 코드툴식 줄 목록 → ChordPro 본문 줄(구간 이름은 {comment}) */
export function inlineLinesToChordPro(lines: string[]): string[] {
  return lines.map((l) => {
    if (l.trim() === '') return '';
    if (countBracketChords(l) === 0 && countBeatPairs(l) === 0) {
      const label = sectionLabel(l);
      if (label) return `{comment: ${directiveValue(label)}}`;
    }
    return guardInlineLine(l);
  });
}

/** ChordPro 줄 앞의 대괄호 구간 이름([Verse 1], [후렴])을 {comment}로 떼어 낸다. 그대로 두면 코드로 읽혀 한 마디를 차지한다 */
export function splitSectionLine(line: string): string[] {
  const m = /^\s*\[([^\[\]]{1,40})\]\s*(.*)$/.exec(line);
  if (!m || !isBracketSection(m[1]!, m[2] !== '')) return [line];
  const comment = `{comment: ${directiveValue(m[1]!.trim())}}`;
  return m[2] ? [comment, m[2]] : [comment];
}

/** 줄 앞 번호(1. 2) 3 …)가 대부분의 줄에 붙어 있으면 같은 칸 수의 공백으로 바꾼다(코드 위치 유지) */
export function stripLineNumbers(lines: string[]): string[] {
  const re = /^(\s*)(\d{1,3})([.):]?)(?=\s|$)/;
  const filled = lines.filter((l) => l.trim() !== '');
  if (filled.length < 4) return lines;
  const nums: number[] = [];
  for (const l of filled) {
    const m = re.exec(l);
    if (m) nums.push(Number(m[2]));
  }
  if (nums.length < filled.length * 0.6) return lines;
  let up = 0;
  for (let k = 1; k < nums.length; k++) if (nums[k]! >= nums[k - 1]!) up++;
  if (up < (nums.length - 1) * 0.8) return lines;
  return lines.map((l) => {
    const m = re.exec(l);
    if (!m) return l;
    const rest = l.slice(m[0].length);
    return rest.trim() === '' ? '' : ' '.repeat(m[0].length) + rest;
  });
}

/** 한 줄 건너 빈 줄(블로그·카페 복사에 흔함)이면 빈 줄 하나는 지우고, 두 줄 이상 빈 곳은 빈 줄 하나로 */
export function collapseDoubleSpacing(lines: string[]): string[] {
  const filled = lines.filter((l) => l.trim() !== '').length;
  if (filled < 4) return lines;
  let gaps = 0;
  for (let k = 0; k + 2 < lines.length; k++) {
    if (lines[k]!.trim() !== '' && lines[k + 1]!.trim() === '' && lines[k + 2]!.trim() !== '') gaps++;
  }
  if (gaps < (filled - 1) * 0.6) return lines;
  const out: string[] = [];
  let blank = 0;
  for (const l of lines) {
    if (l.trim() === '') { blank++; continue; }
    if (blank >= 2 && out.length) out.push('');
    blank = 0;
    out.push(l);
  }
  return out;
}

export function cowLinesToChordPro(lines: string[], wide: number): string[] {
  const out: string[] = [];
  // 한 줄 판별을 한 번만(다음 줄 검사 때 다시 계산하지 않음)
  const info = lines.map((l) => chordLineInfo(l, wide));
  const lab = lines.map((l) => sectionLabel(l));
  const mix = lines.map((l, k) => (info[k] || lab[k] ? null : mixedInlineLine(l)));
  for (let i = 0; i < lines.length; i++) {
    const line = lines[i]!;
    if (line.trim() === '') {
      out.push('');
      continue;
    }
    const label = lab[i];
    if (label) {
      out.push(`{comment: ${directiveValue(label)}}`);
      continue;
    }
    const inf = info[i];
    if (!inf) {
      out.push(mix[i] ?? mergeChordsIntoLyric([], line.trim(), wide));
      continue;
    }
    const tokens = inf.tokens;
    const note = [inf.label, inf.repeat].filter(Boolean).join(' ');
    if (note) out.push(`{comment: ${directiveValue(note)}}`);
    const next = lines[i + 1];
    if (next !== undefined && next.trim() !== '' && !info[i + 1] && !lab[i + 1] && !mix[i + 1]) {
      // 코드 줄과 가사 줄의 공통 들여쓰기를 함께 지운다
      const indent = Math.min(line.search(/\S/), next.search(/\S/));
      const shifted = tokens.map((t) => ({ ...t, col: t.col - indent }));
      out.push(mergeChordsIntoLyric(shifted, next.slice(indent).trimEnd(), wide));
      i++;
    } else {
      out.push(tokens.map((t) => `[${t.name}]`).join(' '));
    }
  }
  return out;
}

/** 실패 안내용: 코드가 섞여 코드 줄처럼 보였지만 읽지 못한 줄(앞 3개) */
export function suspectLines(lines: string[]): { no: number; text: string }[] {
  const out: { no: number; text: string }[] = [];
  for (let k = 0; k < lines.length && out.length < 3; k++) {
    const { chords, words } = chordRatio(lines[k]!);
    if (chords >= 1 && words <= 12 && chords * 3 >= words) out.push({ no: k + 1, text: Array.from(lines[k]!.trim()).slice(0, 60).join('') });
  }
  return out;
}

/**
 * @param tree payload.html을 메인 스레드에서 미리 나무로 바꾼 것(워커 경로). 없으면 html을 직접 해석(메인 스레드 전용)
 */
export function parseGeneric(payload: ImportPayload, opts: GenericOptions = {}, tree?: HtmlTree): SiteParseResult {
  const wide = opts.wideCharWidth ?? 2;
  const warnings: string[] = [];
  let lines: string[];
  if (payload.text !== undefined) {
    lines = payload.text.replace(/\r\n?/g, '\n').split('\n');
  } else if (tree) {
    lines = treeToSheetLines(tree);
  } else if (payload.html !== undefined) {
    const l = htmlToSheetLines(payload.html);
    if (!Array.isArray(l)) return l;
    lines = l;
  } else return fail('empty');
  if (lines.length > LIMITS.maxLines * 4) return fail('too-large', `${LIMITS.maxLines}줄 초과`);
  // 코드 표기 총수 상한(인식·미인식 합계, 2차 보안 검토 N3)을 줄 단위 처리 전에 싸게 확인
  {
    let open = 0;
    for (const l of lines) {
      open += countUnescapedOpen(l, LIMITS.maxChords * 2 + 1);
      if (open > LIMITS.maxChords * 2) return fail('too-large', `코드 ${LIMITS.maxChords}개 초과`);
    }
  }
  lines = capLines(
    // 12-21 ②: 줄바꿈 없는 공백(&nbsp;)·전각 공백·보이지 않는 글자 정리
    lines.map((l) => l.replace(/\t/g, '    ').replace(/\u00a0/g, ' ').replace(/\u3000/g, '  ').replace(/[\u200b-\u200d\ufeff]/g, '').trimEnd()),
    (m) => warnings.push(m),
  );
  if (lines.length > LIMITS.maxLines) return fail('too-large', `${LIMITS.maxLines}줄 초과`);
  while (lines.length && lines[lines.length - 1] === '') lines.pop();
  const all = lines.join('\n');
  const tooMany = () => fail('too-large', `코드 ${LIMITS.maxChords}개 초과`);
  if (countBracketChords(all, LIMITS.maxChords + 1) > LIMITS.maxChords) return tooMany();

  if (countBeatPairs(all, 1) > 0) {
    return { ok: true, format: 'chordtool-inline', warnings, chordpro: [...header(payload.title), ...inlineLinesToChordPro(lines)].join('\n') + '\n' };
  }
  if (countBracketChords(all, 1) > 0 || lines.some(isDirectiveLine)) {
    const { doc } = parseChordPro(lines.flatMap(splitSectionLine).join('\n') + '\n');
    if (!getMeta(doc).title && payload.title) setDirective(doc, 'title', directiveValue(payload.title));
    return { ok: true, format: 'chordpro', warnings, chordpro: serializeChordPro(doc) };
  }
  // 12-21 ② 너그러운 읽기: 줄 번호, 한 줄 건너 빈 줄 정리 뒤 가사 위 코드 줄·한 줄에 섞인 코드를 찾는다
  const cow = collapseDoubleSpacing(stripLineNumbers(lines));
  let cowChords = 0;
  for (const l of cow) {
    cowChords += chordLineTokens(l, wide)?.length ?? (mixedInlineLine(l) ? 1 : 0);
    if (cowChords > LIMITS.maxChords) return tooMany();
  }
  if (cowChords > 0) {
    return { ok: true, format: 'chords-over-words', warnings, chordpro: [...header(payload.title), ...cowLinesToChordPro(cow, wide)].join('\n') + '\n' };
  }
  const f = fail('no-chords');
  const sus = suspectLines(lines);
  return sus.length ? { ...f, lines: sus } : f;
}
