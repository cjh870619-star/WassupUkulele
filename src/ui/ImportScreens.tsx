/** 가져오기 화면들(시안 4·5·13, 12-21 개선): 곡 가져오기(붙여넣기 한 화면), 미리보기, 실패(보내는 방법 그림), 단축어 안내 */
import { currentPlatform, sendSheetHowTo } from './device.ts';
import { useEffect, useMemo, useRef, useState } from 'preact/hooks';
import type { OcrProgress } from '../ocr/engine.ts';
import type { SheetFromPhoto } from '../ocr/layout.ts';
import type { ImportFailure, ImportPayload, ImportSuccess } from '../import/index.ts';
import type { Song } from '../store/types.ts';
import { Banner, Dialog } from './Common.tsx';
import type * as preact from 'preact';
import { Icon } from './Icons.tsx';
import { SheetLines } from './SheetLines.tsx';
import { buildSheet, displayChord } from './song-view.ts';
import { CHIP_MAX, previewSummary } from './preview-summary.ts';
import { failureView, previewSource, type ReceiveChannel } from './import-receive.ts';
import { currentAppUrl, shortcutCode } from './shortcut-code.ts';
import shortcutTemplate from '../../docs/shortcut.js?raw';
import personalShortcutTemplate from '../../docs/shortcut-personal.js?raw';

/**
 * 12-21 ① 곡 가져오기 한 화면: 방법 고르기 창 없이 바로 이 화면. 맨 위 [복사한 곡 붙여넣기] 한 번이면 클립보드를 읽어 확인 화면으로,
 * 칸을 길게 눌러 붙여 넣어도 된다. 아이폰은 아래에 단축어 안내(사파리 공유로 바로 보내기)를 작게 둔다.
 */
export type ReadPhoto = (file: Blob, onProgress: (p: OcrProgress) => void) => Promise<SheetFromPhoto>;
type PhotoState = { kind: 'idle' } | { kind: 'busy'; p: OcrProgress } | { kind: 'done'; chordLines: number } | { kind: 'error' };

const OCR_STAGE: Record<OcrProgress['stage'], string> = {
  prepare: '사진을 준비하는 중',
  download: '처음 한 번 읽기 자료를 받는 중(약 7.5MB)',
  read: '글자를 읽는 중',
  chords: '코드를 한 번 더 확인하는 중',
};

export function PasteScreen({ onCancel, onNext, readClipboard, onClipboardText, onGuide, readPhoto, initialPhoto }: {
  onCancel: () => void; onNext: (text: string, title?: string, photo?: boolean) => void;
  /** 12-22: 사진에서 가져오기(기기 안 글자 인식). 없으면 단추를 숨김 */
  readPhoto?: ReadPhoto;
  /** 12-22: 갤럭시 공유 메뉴로 받은 사진(열자마자 읽기 시작) */
  initialPhoto?: Blob;
  /** 클립보드 읽기(지원하지 않으면 없음 → 단추를 숨김) */
  readClipboard?: () => Promise<string>;
  onClipboardText?: (text: string) => void;
  onGuide?: () => void;
}) {
  const [text, setText] = useState('');
  const [clipMsg, setClipMsg] = useState<'' | 'empty' | 'denied'>('');
  const [photo, setPhoto] = useState<PhotoState>({ kind: 'idle' });
  const [photoTitle, setPhotoTitle] = useState('');
  const fileRef = useRef<HTMLInputElement>(null);
  async function fromPhoto(file: Blob) {
    if (!readPhoto) return;
    setClipMsg('');
    setPhoto({ kind: 'busy', p: { stage: 'prepare', ratio: 0 } });
    try {
      const r = await readPhoto(file, (p) => setPhoto({ kind: 'busy', p }));
      setText(r.text);
      setPhotoTitle(r.title);
      setPhoto({ kind: 'done', chordLines: r.chordLines });
    } catch {
      setPhoto({ kind: 'error' });
    }
  }
  const started = useRef(false);
  useEffect(() => {
    if (initialPhoto && !started.current) { started.current = true; void fromPhoto(initialPhoto); }
  }, [initialPhoto]);
  const busy = photo.kind === 'busy';
  const platform = currentPlatform();
  const android = platform.os === 'android';
  async function pasteFromClipboard() {
    if (!readClipboard) return;
    let t: string;
    try { t = await readClipboard(); } catch { setClipMsg('denied'); return; }
    if (typeof t !== 'string' || !t.trim()) { setClipMsg('empty'); return; }
    setClipMsg('');
    if (onClipboardText) onClipboardText(t); else onNext(t);
  }
  return (
    <div class="screen paste-screen" data-testid="paste-screen">
      <header class="appbar">
        <button type="button" class="btn ghost" onClick={onCancel}>취소</button>
        <h1 class="small">곡 가져오기</h1>
        <span class="appbar-gap" />
      </header>
      <div class="body">
        <p class="paste-lead">곡 페이지에서 <b>코드와 가사를 함께 복사</b>한 뒤 아래 단추를 누르세요.</p>
        {readClipboard ? (
          <button type="button" class="btn primary l block" data-testid="paste-clipboard" onClick={() => void pasteFromClipboard()}>
            <Icon id="i-clip" />복사한 곡 붙여넣기
          </button>
        ) : null}
        {readPhoto ? (
          <>
            <button type="button" class="btn l block" data-testid="paste-photo" disabled={busy} onClick={() => fileRef.current?.click()}>
              <Icon id="i-photo" />악보 사진에서 가져오기
            </button>
            <input ref={fileRef} type="file" accept="image/*" hidden data-testid="paste-photo-input"
              onChange={(e) => { const el = e.target as HTMLInputElement; const f = el.files?.[0]; el.value = ''; if (f) void fromPhoto(f); }} />
          </>
        ) : null}
        {photo.kind === 'busy' ? (
          <div class="ocr-progress" role="status" aria-live="polite" data-testid="photo-busy">
            <span>{OCR_STAGE[photo.p.stage]}…</span>
            <div class="bar"><i style={{ width: `${Math.round(Math.min(1, Math.max(0, photo.p.ratio)) * 100)}%` }} /></div>
            <small>사진은 이 기기 안에서만 읽고 어디에도 보내지 않습니다.</small>
          </div>
        ) : null}
        {photo.kind === 'done' && photo.chordLines > 0 ? <Banner kind="ok" title="사진에서 악보를 읽었습니다" testid="photo-done">틀린 글자가 있으면 아래 칸에서 고친 뒤 [다음]을 누르세요. [C]처럼 대괄호 안이 코드입니다.</Banner> : null}
        {photo.kind === 'done' && photo.chordLines === 0 ? <Banner kind="unsure" title="사진에서 코드를 찾지 못했습니다" testid="photo-done">코드 이름이 또렷하게 보이도록 다시 캡처하거나, 아래 칸에서 [C]처럼 코드를 넣어 주세요.</Banner> : null}
        {photo.kind === 'error' ? <Banner kind="bad" title="사진을 읽지 못했습니다" testid="photo-error">인터넷이 연결된 곳에서 처음 한 번 읽기 자료를 받아야 합니다. 다른 사진으로 다시 해 보거나, 글을 복사해 붙여 넣어 주세요.</Banner> : null}
        {clipMsg === 'empty' ? <Banner kind="unsure" title="복사한 내용이 없습니다" testid="paste-clip-msg">곡 페이지에서 코드와 가사 부분을 길게 눌러 선택하고 '복사'를 누른 뒤 다시 오세요.</Banner> : null}
        {clipMsg === 'denied' ? <Banner kind="unsure" title="복사한 내용을 읽지 못했습니다" testid="paste-clip-msg">붙여넣기 허용을 물으면 허용을 눌러 주세요. 아래 칸을 길게 눌러 '붙여넣기'를 눌러도 됩니다.</Banner> : null}
        <div class="paste-or" aria-hidden={readClipboard ? undefined : 'true'}>{readClipboard ? '또는 아래 칸을 길게 눌러 붙여 넣기' : '아래 칸을 길게 눌러 붙여 넣기'}</div>
        <textarea class="paste" value={text} aria-label="악보 텍스트" data-testid="paste-input" maxLength={1_000_000}
          placeholder={'예)\nC         Am\n가사 첫 줄\n\n또는 [C]가사 [Am]가사'}
          onInput={(e) => setText((e.target as HTMLTextAreaElement).value)} />
        <p class="foot-note" data-testid="import-fastest">{android ? sendSheetHowTo(platform) : "사파리 공유 버튼에서 바로 보내려면 '우쿨렐레로 보내기' 단축어를 한 번 만들어 두세요."}</p>
        {/* 단축어는 아이폰 전용(갤럭시는 공유 메뉴로 바로 받음, D3) */}
        {!android && onGuide ? <button type="button" class="btn ghost block" onClick={onGuide} data-testid="opt-guide">단축어 설정 방법 보기</button> : null}
      </div>
      {text.trim() && !busy ? <div class="bottom-cta"><button type="button" class="btn primary l block" onClick={() => onNext(text, photoTitle || undefined, photo.kind === 'done')} data-testid="paste-next">다음</button></div> : null}
    </div>
  );
}

/** 12-21 ③: 곡 페이지에서 글을 골라 보내는 방법 그림 3칸(갤럭시는 공유, 아이폰은 복사 → 붙여넣기) */
export function SendSteps({ android }: { android: boolean }) {
  const phone = (overlay: preact.JSX.Element) => (
    <svg viewBox="0 0 72 112" width="72" height="112" aria-hidden="true">
      <rect x="2" y="2" width="68" height="108" rx="10" class="ss-phone" />
      <rect x="10" y="16" width="40" height="5" rx="2" class="ss-line strong" />
      <rect x="10" y="30" width="14" height="4" rx="2" class="ss-chord" /><rect x="34" y="30" width="12" height="4" rx="2" class="ss-chord" />
      <rect x="10" y="38" width="50" height="5" rx="2" class="ss-line" />
      <rect x="10" y="52" width="12" height="4" rx="2" class="ss-chord" /><rect x="38" y="52" width="14" height="4" rx="2" class="ss-chord" />
      <rect x="10" y="60" width="46" height="5" rx="2" class="ss-line" />
      <rect x="10" y="74" width="14" height="4" rx="2" class="ss-chord" />
      <rect x="10" y="82" width="38" height="5" rx="2" class="ss-line" />
      {overlay}
    </svg>
  );
  const bubble = (y: number, label: string) => (
    <g><rect x="8" y={y} width="56" height="16" rx="5" class="ss-bubble" /><text x="36" y={y + 11.5} text-anchor="middle" class="ss-bubble-t">{label}</text></g>
  );
  const sel = <rect x="7" y="26" width="58" height="64" rx="3" class="ss-sel" />;
  const steps: { pic: preact.JSX.Element; text: string }[] = [
    { pic: phone(<><rect x="7" y="36" width="56" height="9" rx="3" class="ss-sel" /><circle cx="40" cy="41" r="9" class="ss-finger" /></>), text: '가사 길게 누르기' },
    { pic: phone(<>{sel}{bubble(4, '전체 선택')}</>), text: "'전체 선택' 누르기" },
    android
      ? { pic: phone(<>{sel}{bubble(94, '공유')}</>), text: "'공유' → '와썹 우쿨렐레'" }
      : { pic: phone(<>{sel}{bubble(94, '복사')}</>), text: "'복사' 누르기" },
  ];
  return (
    <ol class="send-steps" data-testid="send-steps">
      {steps.map((st, k) => <li key={k}>{st.pic}<span><b>{k + 1}</b>{st.text}</span></li>)}
    </ol>
  );
}

const FORMAT_LABEL: Record<string, string> = {
  'chordtool-inline': '코드툴 형식', chordpro: 'ChordPro 형식', 'chords-over-words': '가사 위 코드 형식',
};

export function ImportPreview({ result, payload, duplicate, onCancel, onSave, saving, error, channel = 'link' }: {
  result: ImportSuccess; payload: ImportPayload; channel?: ReceiveChannel;
  duplicate: Song | null;
  onCancel: () => void;
  onSave: (edits: { title: string; artist: string; key: string }, mode: 'check' | 'overwrite' | 'new') => void;
  saving: boolean;
  error?: { title: string; body: string } | null;
}) {
  const [title, setTitle] = useState(result.meta.title || payload.title || '');
  const [artist, setArtist] = useState(result.meta.artist || '');
  const [key, setKey] = useState(result.meta.key || '');
  // 보안 r2 N3: 전체를 화면용으로 풀지 않음 — 요약은 한 번 훑기, 처음 8줄은 워커가 만든 preview만 렌더
  const info = useMemo(() => {
    const sum = previewSummary(result.chordpro);
    const sheet = buildSheet(result.preview.slice(0, 8).join('\n'), { transpose: 0, easy: false });
    return { ...sum, sheet };
  }, [result.chordpro, result.preview]);
  const unknownShown = result.unknownChords.slice(0, CHIP_MAX);
  // B 2차: unknownChords는 앞 50개만, 전체 수는 unknownTotal
  const unknownTotal = result.unknownTotal;
  // 출처는 url을 해석한 호스트만(페이로드의 제목·site 값은 믿지 않음), 링크면 주의 문구(보안 검토 하6, B previewSource)
  const src = previewSource(payload, channel);
  const host = src.host;
  const generic = result.site === 'generic';
  const edits = { title, artist, key };

  return (
    <div class="screen" data-testid="import-preview">
      <header class="appbar">
        <button type="button" class="btn ghost" onClick={onCancel} data-testid="import-cancel">취소</button>
        <h1 class="small">가져오기 확인</h1>
        <span class="appbar-gap" />
      </header>
      <div class="body">
        <div class="src">
          <Icon id="i-ok" />
          <div><b data-testid="import-format">{FORMAT_LABEL[result.format] ?? result.format}으로 읽었습니다</b>
            <span class="muted" data-testid="import-host">{[src.label, `가사 ${info.lyricLines}줄`, `코드 ${info.totalChords}종`].join(', ')}</span></div>
        </div>
        {src.caution ? <Banner kind="unsure" title="보낸 사람을 확인하세요" testid="import-source">{src.caution}</Banner>
          : channel === 'clipboard' ? <p class="foot-note" data-testid="import-source">클립보드에서 읽은 내용입니다.</p> : null}
        {generic && host ? (
          <Banner kind="unsure" title="아직 지원하지 않는 사이트입니다" testid="unsupported-site">일반 형식으로 읽었습니다. 코드 위치가 맞는지 미리보기에서 확인하세요.</Banner>
        ) : null}
        <div class="form">
          <label class="fr2"><span>제목</span><input value={title} maxLength={300} data-testid="edit-title" onInput={(e) => setTitle((e.target as HTMLInputElement).value)} /></label>
          <label class="fr2"><span>가수</span><input value={artist} maxLength={300} data-testid="edit-artist" onInput={(e) => setArtist((e.target as HTMLInputElement).value)} /></label>
          <label class="fr2"><span>키</span><input value={key} maxLength={8} data-testid="edit-key" onInput={(e) => setKey((e.target as HTMLInputElement).value)} /></label>
        </div>
        <ul class="chords-found" aria-label="인식한 코드" data-testid="chips">
          {info.chords.map((c) => <li key={c} class={info.noShape.includes(c) ? 'x' : undefined}>{displayChord(c)}</li>)}
          {info.totalChords > info.chords.length ? <li class="more-chips" data-testid="chips-more">외 {info.totalChords - info.chords.length}개</li> : null}
        </ul>
        {unknownTotal ? (
          <Banner kind="unsure" title={`인식하지 못한 코드 ${unknownTotal}개`} testid="unknown-chords">
            {unknownShown.join(', ')}{unknownTotal > unknownShown.length ? ` 외 ${unknownTotal - unknownShown.length}개` : ''} — 이름만 보이고 운지 그림과 연습 평가에서 빠집니다.
          </Banner>
        ) : info.noShape.length ? (
          <Banner kind="unsure" title={`운지가 없는 코드 ${info.noShape.length}개`} testid="no-shape">
            {info.noShape.map(displayChord).join(', ')}은(는) 악보에 이름만 보이고 연습 평가에서 빠집니다.
          </Banner>
        ) : null}
        <div class="preview" data-testid="preview-lines">
          <div class="sec">처음 8줄</div>
          <SheetLines lines={info.sheet.lines.filter((l) => l.kind === 'lyrics')} max={8} />
          {info.lyricLines > 8 ? <div class="more">나머지 {info.lyricLines - 8}줄은 저장 후 악보에서 봅니다</div> : null}
        </div>
        {error ? <Banner kind="bad" title={error.title} testid="save-error">{error.body}</Banner> : null}
      </div>
      <div class="bottom-cta">
        <button type="button" class="btn primary l block" disabled={saving} data-testid="import-save" onClick={() => onSave(edits, 'check')}>저장하고 악보 열기</button>
      </div>
      {duplicate ? (
        <Dialog title="이미 있는 곡입니다" onClose={onCancel} testid="dup-dialog">
          <p class="muted">'{duplicate.title}'를 같은 주소에서 {fmtDate(duplicate.origin.importedAt ?? duplicate.updatedAt)}에 가져왔습니다.</p>
          <div class="btns2">
            <button type="button" class="btn primary" data-testid="dup-overwrite" onClick={() => onSave(edits, 'overwrite')}>덮어쓰기</button>
            <button type="button" class="btn" data-testid="dup-new" onClick={() => onSave(edits, 'new')}>새 곡으로 저장</button>
          </div>
        </Dialog>
      ) : null}
    </div>
  );
}

export function fmtDate(t: number): string {
  const d = new Date(t);
  return `${d.getFullYear()}. ${d.getMonth() + 1}. ${d.getDate()}.`;
}

export function ImportFailScreen({ failure, onClose, onEnablePersonal, onPaste, installRow }: {
  failure: ImportFailure; onClose: () => void;
  /** 12-21 ⑤: 개인 가져오기 꺼짐(personal-off)이면 그 자리에서 켜고 받은 내용을 바로 다시 가져온다 */
  onEnablePersonal?: () => void;
  /** 붙여넣기 화면으로(주소만 받음·코드를 못 찾음 등) */
  onPaste?: () => void;
  /** 갤럭시: 공유 목록에 앱이 안 보일 때 홈 화면 추가 */
  installRow?: preact.JSX.Element;
}) {
  const v = failureView(failure);
  const personal = failure.code === 'personal-off' && onEnablePersonal;
  const urlOnly = failure.code === 'url-only';
  const android = currentPlatform().os === 'android';
  const pasteAgain = onPaste && (urlOnly || failure.code === 'no-chords' || failure.code === 'no-sheet' || failure.code === 'empty');
  return (
    <div class="screen" data-testid="import-fail">
      <header class="appbar">
        <button type="button" class="btn ghost" onClick={onClose}>닫기</button>
        <h1 class="small">곡 가져오기</h1>
        <span class="appbar-gap" />
      </header>
      <div class="body">
        <Banner kind={personal || urlOnly ? 'info' : 'bad'} title={v.title} testid="fail-banner">{v.body}<small class="detail" data-testid="fail-code" data-code={failure.code} hidden={personal || urlOnly ? true : undefined}>{v.detail}</small></Banner>
        {failure.code === 'no-chords' && failure.lines?.length ? (
          <div class="fail-lines" data-testid="fail-lines">
            <p class="foot-note">코드 줄처럼 보이지만 읽지 못한 줄입니다. 코드 이름이 바르게 적혔는지 확인해 주세요.</p>
            <ul>{failure.lines.map((l) => <li key={l.no}><span class="no">{l.no}번째 줄</span><code>{l.text}</code></li>)}</ul>
          </div>
        ) : null}
        {urlOnly ? <SendSteps android={android} /> : null}
        {personal ? (
          <>
            <p class="foot-note" data-testid="personal-enable-note">개인 연습용입니다. 가져온 악보는 이 기기 안에만 저장되며, 다른 사람과 공유하지 마세요. 설정 → 곡 가져오기에서 언제든 끌 수 있습니다.</p>
            <button type="button" class="btn primary l block" data-testid="fail-enable-personal" onClick={onEnablePersonal}>개인 연습용으로 켜고 가져오기</button>
            <button type="button" class="btn l block" onClick={onClose}>닫기</button>
          </>
        ) : pasteAgain ? (
          <>
            <button type="button" class="btn primary l block" data-testid="fail-paste" onClick={onPaste}><Icon id="i-clip" />복사해서 붙여넣기로 가져오기</button>
            {urlOnly && android && installRow ? <div class="fail-install" data-testid="fail-install"><p class="foot-note">공유 목록에 '와썹 우쿨렐레'가 안 보이면 앱을 홈 화면에 추가해 주세요.</p>{installRow}</div> : null}
            <button type="button" class="btn l block" onClick={onClose}>닫기</button>
          </>
        ) : <button type="button" class="btn primary l block" onClick={onClose}>닫기</button>}
      </div>
    </div>
  );
}

export function ShortcutGuide({ onClose, personalImport = false }: { onClose: () => void; /** 5차: 설정의 개인 가져오기 */ personalImport?: boolean }) {
  // 공개용(선택한 글·<pre>만)이 기본. 개인용(사이트 전용 읽기 포함)은 설정에서 개인 가져오기를 켠 사람에게만
  const code = shortcutCode(personalImport ? personalShortcutTemplate : shortcutTemplate, currentAppUrl());
  const [copied, setCopied] = useState<'' | 'ok' | 'fail'>('');
  return (
    <div class="screen" data-testid="shortcut-guide">
      <header class="appbar">
        <button type="button" class="btn ghost" onClick={onClose}><Icon id="i-back" />돌아가기</button>
        <h1 class="small">단축어 만들기</h1>
        <span class="appbar-gap" />
      </header>
      <div class="body guide-body">
        <ol class="steps-list">
          <li>설정 앱 → 앱 → 단축어 → 고급(iOS 17 이하: 설정 → 단축어 → 고급)에서 <b>스크립트 실행 허용</b>을 켭니다.</li>
          <li>단축어 앱에서 + 를 눌러 새 단축어를 만들고 이름을 <b>우쿨렐레로 보내기</b>로 합니다.</li>
          <li>단축어 정보(ⓘ)에서 <b>공유 시트에 보기</b>를 켜고, 받는 입력을 <b>Safari 웹 페이지</b>만 남깁니다.</li>
          <li>동작 <b>웹 페이지에서 JavaScript 실행</b>을 넣고, 안의 코드를 지운 뒤 아래 코드를 붙여 넣습니다.</li>
          <li>사파리에서 이 앱을 쓰면 다음 동작으로 <b>URL 열기</b>(입력: JavaScript 결과)를 넣습니다. 홈 화면 앱을 쓰면 <b>클립보드에 복사</b>를 넣고, 보낸 뒤 앱을 열어 '곡 가져오기' → '복사한 곡 붙여넣기'를 누릅니다.</li>
        </ol>
        <div class="code-box">
          <button type="button" class="btn primary block" data-testid="copy-code" onClick={async () => {
            try { await navigator.clipboard.writeText(code); setCopied('ok'); } catch { setCopied('fail'); }
          }}>코드 복사</button>
          {copied === 'ok' ? <p class="muted" role="status">복사했습니다. 단축어의 JavaScript 칸에 붙여 넣으세요.</p> : null}
          {copied === 'fail' ? <p class="muted" role="status">복사하지 못했습니다. 아래 코드를 길게 눌러 전체 선택 후 복사하세요.</p> : null}
          <pre class="code" data-testid="shortcut-code">{code}</pre>
        </div>
        <p class="muted" data-testid="shortcut-privacy">이 코드는 페이지에서 선택한 글이나 보이는 &lt;pre&gt; 블록 같은 악보 부분만 골라(숨은 내용·주석·주소의 ?… 부분은 빼고) 앱 주소에 붙여 넘깁니다. 찾지 못하면 아무것도 보내지 않습니다. 서버나 다른 곳으로 보내지 않고, 가져온 곡은 이 기기에만 저장됩니다. 넘긴 내용의 사본은 사파리 방문 기록이나 클립보드에 남을 수 있으니 필요하면 지우세요(방문 기록: 설정 → 앱 → Safari → 방문 기록 및 웹 사이트 데이터 지우기).</p>
        {personalImport ? (
          <p class="muted" data-testid="shortcut-personal">개인 가져오기를 켠 경우: 위 코드는 개인용 단축어입니다. 코드툴 곡 페이지에서는 페이지 안의 악보 원본(또는 화면 악보의 코드·박 수·가사)과 제목·가수·원키를 읽어 개인 연습용으로 가져옵니다. 가져온 곡은 이 기기에만 저장되니 다른 사람과 공유하지 마세요.</p>
        ) : (
          <p class="muted" data-testid="shortcut-personal-off">코드 사이트 전용 악보 읽기는 설정 → 개인 가져오기를 켠 경우에만 받아들입니다.</p>
        )}
      </div>
    </div>
  );
}
