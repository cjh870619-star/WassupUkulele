/** 설정(시안 11): 튜닝, 기준 A4, 손잡이, 화면 스타일·밝기(7차), 기기 보정(자리만), 개인 가져오기(5차), 저장 위치, 저장 데이터 삭제 */
import { currentPlatform } from './device.ts';
import { useEffect, useRef, useState } from 'preact/hooks';
import type { AppSettings, Calibration, ThemeScheme, ThemeStyle } from '../store/types.ts';
import { calibState, fmtDateTime } from '../practice/calibration-pick.ts';
import { APP_VERSION } from './RecordScreen.tsx';
import { A4_MAX, A4_MIN } from '../store/settings.ts';
import type { PersistState } from '../store/index.ts';
import { Banner, Dialog, Seg, Stepper } from './Common.tsx';
import { Icon } from './Icons.tsx';
import { personalImportOn, schemeOf, sheetSizeOf, SHEET_SIZES, styleOf } from '../store/settings.ts';
import { StylePreview } from './StylePreview.tsx';
import './songbook.css';
import './onboarding/onboarding.css';
import { FEEDBACK_URL } from './onboarding/onboarding-state.ts';
import { CONTACT_EMAIL } from '../config/operator.ts';
import type { AnalyticsChoice } from '../analytics/track.ts';
import type { ComponentChildren } from 'preact';
import { AnalyticsRow } from './AnalyticsConsent.tsx';

/**
 * 화면 스타일 선택지(순서 = 화살표 키 순서). 12. 20. 대표 요청: 젊은 층용(지금 색) / 어르신용(무난·큰 글자) 두 가지로.
 * 예전 '공방 노래책'(B)을 골랐던 사람은 styleOf가 편안한 화면(A)으로 보여 준다.
 */
export const STYLE_OPTIONS: { id: ThemeStyle; name: string; desc: string }[] = [
  { id: 'C', name: '산뜻한 화면', desc: '남색과 분홍, 또렷한 색(기본)' },
  { id: 'A', name: '편안한 화면', desc: '더 큰 글자, 차분한 색' },
];
/** 12. 20. 대표 지적(설정이 너무 길다): 첫 화면은 목록, 항목마다 하위 화면 */
export type SetPage = 'display' | 'instrument' | 'mic' | 'import' | 'data' | 'help' | 'info';
export const SET_PAGES: { id: SetPage; title: string; icon: string }[] = [
  { id: 'display', title: '화면과 글자', icon: 'i-display' },
  { id: 'instrument', title: '내 악기', icon: 'i-uke' },
  { id: 'mic', title: '마이크 맞추기', icon: 'i-mic' },
  { id: 'import', title: '곡 가져오기', icon: 'i-import' },
  { id: 'data', title: '기록 옮기기와 지우기', icon: 'i-wait' },
  { id: 'help', title: '도움말과 의견', icon: 'i-help' },
  { id: 'info', title: '앱 정보와 이용 통계', icon: 'i-info' },
];
const SET_GROUPS: { title: string; pages: SetPage[] }[] = [
  { title: '쓰기', pages: ['display', 'instrument', 'mic', 'import'] },
  { title: '기록과 정보', pages: ['data', 'help', 'info'] },
];
const SCHEME_OPTIONS: { value: ThemeScheme; label: string }[] = [
  { value: 'system', label: '휴대폰 따라' }, { value: 'light', label: '밝게' }, { value: 'dark', label: '어둡게' },
];

/** 스타일 카드 화살표 키: 오른쪽·아래 = 다음, 왼쪽·위 = 이전(끝에서 돌아감). 화살표가 아니면 null */
export function styleKeyTarget(cur: ThemeStyle, key: string): ThemeStyle | null {
  const step = key === 'ArrowRight' || key === 'ArrowDown' ? 1 : key === 'ArrowLeft' || key === 'ArrowUp' ? -1 : 0;
  if (!step) return null;
  const i = STYLE_OPTIONS.findIndex((o) => o.id === cur);
  return STYLE_OPTIONS[(i + step + STYLE_OPTIONS.length) % STYLE_OPTIONS.length]!.id;
}

function StyleGroup({ settings, onSettings }: { settings: AppSettings; onSettings: (s: AppSettings) => void }) {
  const style = styleOf(settings);
  const cards = useRef<Record<string, HTMLButtonElement | null>>({});
  const onKey = (e: KeyboardEvent) => {
    const t = styleKeyTarget(style, e.key);
    if (!t) return;
    e.preventDefault();
    onSettings({ ...settings, style: t });
    cards.current[t]?.focus();
  };
  return (
    <section class="set-group" data-testid="style-group">
      <div class="set-row"><span class="lbl" id="style-label">화면 스타일<small>앱 전체의 색·글꼴·모양이 바뀝니다</small></span></div>
      <div class="set-pad">
        <div class="style-cards" role="radiogroup" aria-labelledby="style-label" data-testid="set-style">
          {STYLE_OPTIONS.map((o) => (
            <button type="button" key={o.id} class="style-card" role="radio" aria-checked={style === o.id} tabIndex={style === o.id ? 0 : -1}
              data-testid={`set-style-${o.id}`} ref={(el) => { cards.current[o.id] = el; }} onKeyDown={onKey}
              onClick={() => { if (style !== o.id) onSettings({ ...settings, style: o.id }); }}>
              <StylePreview id={o.id} />
              <span class="sc-text"><span class="sc-radio" aria-hidden="true" /><b>{o.name}</b></span>
              <small>{o.desc}</small>
            </button>
          ))}
        </div>
      </div>
      <div class="set-row"><span class="lbl">밝은 화면·어두운 화면</span></div>
      <div class="set-pad">
        <Seg label="밝은 화면·어두운 화면" value={schemeOf(settings)} testid="set-scheme" onChange={(v) => onSettings({ ...settings, scheme: v })} options={SCHEME_OPTIONS} />
      </div>
    </section>
  );
}

export function SettingsScreen({ settings, onSettings, storeKind, persist, calibration, calibrationCount, onClearAll, onCalibrate, onClearCalibrations, onRecordMode, onLicenses, focusPersonal, onRetryImport, onReplayGuide, onPrivacy, onAbout, analytics, onAnalytics, extra, page, onPage, installRow }: {
  settings: AppSettings; onSettings: (s: AppSettings) => void;
  storeKind: 'indexeddb' | 'memory'; persist: PersistState | null;
  /** 지금 튜닝의 최근 보정 */
  calibration: Calibration | undefined; calibrationCount: number;
  onClearAll: () => Promise<void>; onCalibrate: () => void; onClearCalibrations: () => Promise<void>; onRecordMode: () => void; onLicenses: () => void;
  /** 5차: 가져오기 안내의 [설정 열기]로 왔으면 개인 가져오기 토글로 스크롤·포커스 */
  focusPersonal?: boolean;
  /** 5차: 개인 가져오기가 꺼져 막혔던 내용이 있으면(켠 뒤) [다시 가져오기] */
  onRetryImport?: () => void;
  /** 6차: 도움말 > 처음 안내 다시 보기 */
  onReplayGuide?: () => void;
  /** D11: 개인정보·이용 안내 */
  onPrivacy?: () => void;
  onAbout?: () => void;
  /** D9: 이용 통계 지금 상태와 바꾸기 */
  analytics?: AnalyticsChoice; onAnalytics?: (c: 'on' | 'off') => void;
  /** 추천안 1차: 연습 기록 옮기기 묶음 */
  extra?: ComponentChildren;
  /** 12. 20.: 하위 화면(없으면 첫 목록) */
  page?: SetPage | null; onPage?: (p: SetPage | null) => void;
  /** 12. 20. 도움말에 '홈 화면에 추가' */
  installRow?: ComponentChildren;
}) {
  const personalRef = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    if (!focusPersonal) return;
    const el = personalRef.current;
    el?.scrollIntoView?.({ block: 'center' });
    el?.focus({ preventScroll: true });
  }, [focusPersonal]);
  const personal = personalImportOn(settings);
  const [confirm, setConfirm] = useState(false);
  const [confirmCal, setConfirmCal] = useState(false);
  const taps = useRef<number[]>([]);
  const cs = calibState(calibration);
  const [cleared, setCleared] = useState(false);
  const title = page ? SET_PAGES.find((x) => x.id === page)!.title : '설정';
  const sheetLabel = SHEET_SIZES.find((x) => x.value === sheetSizeOf(settings))?.label ?? '보통';
  const summary: Record<SetPage, string> = {
    display: `${STYLE_OPTIONS.find((o) => o.id === styleOf(settings))?.name ?? ''} · 악보 글자 ${sheetLabel}`,
    instrument: `${settings.tuning === 'lowG' ? '로우 G' : '표준(높은 G)'} · ${settings.hand === 'left' ? '왼손' : '오른손'}`,
    mic: cs === 'ok' ? '맞춤' : cs === 'stale' ? '다시 맞추기 권장' : '맞추기 전',
    import: personal ? '코드 사이트 악보 읽기 켜짐' : '코드 사이트 악보 읽기 꺼짐',
    data: '기록 파일 저장·불러오기, 지우기',
    help: '처음 안내, 홈 화면에 추가, 의견 보내기',
    info: `이용 통계 ${analytics === 'on' ? '보내는 중' : '보내지 않음'} · 버전 ${APP_VERSION}`,
  };
  return (
    <div class="screen" data-testid="settings-screen" data-page={page ?? 'main'}>
      {page ? (
        <header class="appbar">
          <button type="button" class="btn ghost" data-testid="back" onClick={() => onPage?.(null)}><Icon id="i-back" />설정</button>
          <h1 class="small">{title}</h1>
          <span class="appbar-gap" />
        </header>
      ) : <header class="appbar"><h1>설정</h1></header>}
      <div class="body">
        {!page ? SET_GROUPS.map((g) => (
          <section class="set-group set-menu" key={g.title} aria-label={g.title}>
            {g.pages.map((id) => {
              const pg = SET_PAGES.find((x) => x.id === id)!;
              return (
                <button type="button" class="set-nav" key={id} data-testid={`set-nav-${id}`} onClick={() => onPage?.(id)}>
                  <span class="set-nav-ico" aria-hidden="true"><Icon id={pg.icon} /></span>
                  <span class="set-nav-text"><span class="set-nav-t">{pg.title}</span><small>{summary[id]}</small></span>
                  <Icon id="i-chev" class="chev" />
                </button>
              );
            })}
          </section>
        )) : null}
        {page === 'display' ? (
          <>
            <StyleGroup settings={settings} onSettings={onSettings} />
        {/* 무료판 D5: 악보 글자 크기(시니어용). 링크·공유로 받은 곡을 포함해 모든 곡 화면에 적용 */}
        <section class="set-group" data-testid="sheet-size-group">
          <div class="set-row"><span class="lbl">악보 글자 크기<small>곡 화면의 가사와 코드 글자를 키웁니다</small></span></div>
          <div class="set-pad">
            <Seg label="악보 글자 크기" value={sheetSizeOf(settings)} testid="set-sheet-size" onChange={(v) => onSettings({ ...settings, sheetSize: v })} options={SHEET_SIZES} />
          </div>
        </section>

          </>
        ) : null}
        {page === 'instrument' ? (
          <>
        <section class="set-group">
          <div class="set-row"><span class="lbl">튜닝</span></div>
          <div class="set-pad">
            <Seg label="튜닝" value={settings.tuning} testid="set-tuning" onChange={(v) => onSettings({ ...settings, tuning: v })}
              options={[{ value: 'standard', label: '표준 (높은 G)' }, { value: 'lowG', label: '로우 G' }]} />
          </div>
          <div class="set-row"><span class="lbl">기준음 A4</span>
            <Stepper testid="set-a4" value={settings.a4} unit="Hz" min={A4_MIN} max={A4_MAX} downLabel="기준음 내리기" upLabel="기준음 올리기"
              onChange={(a4) => onSettings({ ...settings, a4 })} />
          </div>
          <div class="set-row"><span class="lbl">손잡이<small>왼손이면 운지 그림을 좌우로 뒤집습니다</small></span></div>
          <div class="set-pad">
            <Seg label="손잡이" value={settings.hand} testid="set-hand" onChange={(v) => onSettings({ ...settings, hand: v })}
              options={[{ value: 'right', label: '오른손' }, { value: 'left', label: '왼손' }]} />
          </div>
        </section>

            <p class="set-foot">튜닝은 튜너 화면 위쪽 단추로도 바꿀 수 있습니다.</p>
          </>
        ) : null}
        {page === 'mic' ? (
        <section class="set-group" data-testid="calib-group" data-state={cs}>
          <div class="set-row"><span class="lbl">마이크 맞추기<small class="num">{calibration ? `${fmtDateTime(calibration.createdAt)}, 소리 지연 ${Math.round(calibration.latencyMs)}ms` : calibrationCount ? '이 튜닝의 보정 기록이 없습니다' : '아직 맞추지 않았습니다'}</small></span>
            {cs === 'ok' ? <span class="jd ok"><Icon id="i-ok" />맞춤</span> : cs === 'stale' ? <span class="jd unsure"><Icon id="i-unsure" />다시 맞추기 권장</span> : <span class="jd na"><Icon id="i-na" />맞추기 전</span>}</div>
          <div class="set-pad set-explain">
            <p class="set-help-note" data-testid="calib-explain">'연습' 화면은 마이크로 내 연주를 듣고 맞았는지 알려 줍니다. 휴대폰마다 마이크와 스피커가 달라서, 한 번 맞춰 두면 판정이 더 정확해집니다. 안 해도 연습은 할 수 있습니다.</p>
          </div>
          <div class="set-row"><button type="button" class="btn block" data-testid="calib-open" onClick={onCalibrate}>{calibration ? '다시 맞추기' : '마이크 맞추기(약 30초)'}</button></div>
          {calibrationCount ? <div class="set-row"><button type="button" class="btn danger block" data-testid="calib-clear" onClick={() => setConfirmCal(true)}>맞춘 기록 지우기</button></div> : null}
        </section>

        ) : null}
        {page === 'import' ? (
        <section class="set-group sb-personal" data-testid="personal-group">
          <div class="set-row">
            <button type="button" class="toggle-row" role="switch" aria-checked={personal} data-testid="set-personal-import" ref={personalRef}
              aria-describedby="personal-import-note"
              onClick={() => { const { personalImport: _p, ...rest } = settings; onSettings(personal ? rest : { ...rest, personalImport: true }); }}>
              <span>개인 가져오기(코드 사이트 악보 읽기)<small>{personal ? (currentPlatform().os === 'android' ? '켜짐 — 공유 메뉴로 보낸 코드 사이트 악보를 가져옵니다' : '켜짐 — 공유 버튼의 단축어로 코드 사이트 악보를 가져옵니다') : '꺼짐 — 직접 붙여 넣은 글·선택한 글만 가져옵니다'}</small></span>
              <span class={`switch${personal ? ' on' : ''}`} aria-hidden="true" />
            </button>
          </div>
          <div class="set-pad">
            <p class="sb-note" id="personal-import-note" data-testid="personal-import-note">개인 연습용입니다. 가져온 악보는 이 기기 안에만 저장되며, 다른 사람과 공유하지 마세요.</p>
            {personal && onRetryImport ? (
              <Banner kind="info" title="방금 받은 악보를 가져올 수 있습니다" testid="retry-banner">
                <button type="button" class="btn primary block" data-testid="retry-import" onClick={onRetryImport}>다시 가져오기</button>
              </Banner>
            ) : null}
          </div>
        </section>

        ) : null}
        {page === 'data' ? (
          <>
            {extra}
        <section class="set-group">
          <div class="set-row"><span class="lbl">저장 위치<small data-testid="storage-note">
            {storeKind === 'memory'
              ? '이 브라우저에서는 저장되지 않습니다. 앱을 닫으면 가져온 곡이 사라집니다.'
              : persist === 'denied'
                ? `곡과 연습 기록은 이 기기에만 저장됩니다. ${currentPlatform().os === 'ios' ? '아이폰' : '휴대폰'} 공간이 부족하면 지울 수 있습니다.`
                : '곡과 연습 기록은 이 기기에만 저장됩니다.'}
          </small></span></div>
          <div class="set-row"><button type="button" class="btn danger block" data-testid="clear-all" onClick={() => setConfirm(true)}>저장 데이터 모두 지우기</button></div>
          {cleared ? <div class="set-pad"><Banner kind="ok" title="모두 지웠습니다" testid="cleared">가져온 곡, 연습 기록, 보정, 설정을 지웠습니다.</Banner></div> : null}
        </section>
          </>
        ) : null}
        {page === 'help' ? (
        <section class="set-group" data-testid="help-group">
          <div class="set-row"><span class="lbl">도움말</span></div>
          {onReplayGuide ? <div class="set-row"><button type="button" class="btn block" data-testid="ob-replay" onClick={onReplayGuide}>처음 안내 다시 보기</button></div> : null}
          {installRow}
          <div class="set-row">
            <a class="btn block" href={FEEDBACK_URL} data-testid="feedback-link" aria-describedby="feedback-note">의견 보내기</a>
          </div>
          <div class="set-pad">
            <p class="set-help-note" id="feedback-note">누르면 메일 앱이 열립니다. 이름·연락처는 적지 않아도 됩니다.</p>
            <p class="set-help-note">메일 주소: <span class="num" data-testid="feedback-mail">{CONTACT_EMAIL}</span></p>
          </div>
        </section>

        ) : null}
        {page === 'info' ? (
          <>
            <section class="set-group">
          {onAbout ? <div class="set-row"><button type="button" class="btn block" data-testid="open-about" onClick={onAbout}>이 앱에 대해</button></div> : null}
          {onPrivacy ? <div class="set-row"><button type="button" class="btn block" data-testid="open-privacy" onClick={onPrivacy}>개인정보·이용 안내</button></div> : null}
          <div class="set-row"><button type="button" class="btn block" data-testid="open-licenses" onClick={onLicenses}>오픈소스 라이선스</button></div>
          <div class="set-row"><button type="button" class="btn ghost block num" data-testid="version" aria-label={`버전 ${APP_VERSION}`}
            onClick={() => { const now = Date.now(); taps.current = [...taps.current.filter((t) => now - t < 3000), now]; if (taps.current.length >= 7) { taps.current = []; onRecordMode(); } }}>버전 {APP_VERSION}</button></div>
            </section>
            {analytics && onAnalytics ? <AnalyticsRow choice={analytics} onChoose={onAnalytics} onMore={() => onPrivacy?.()} /> : null}
          </>
        ) : null}
      </div>
      {confirmCal ? (
        <Dialog title="보정 기록 지우기" onClose={() => setConfirmCal(false)} testid="calib-clear-dialog">
          <Banner kind="unsure" title="보정 기록을 모두 지울까요?">연습 평가 전에 다시 보정해야 합니다.</Banner>
          <div class="btns2">
            <button type="button" class="btn danger" data-testid="confirm-calib-clear" onClick={async () => { await onClearCalibrations(); setConfirmCal(false); }}>지우기</button>
            <button type="button" class="btn" onClick={() => setConfirmCal(false)}>취소</button>
          </div>
        </Dialog>
      ) : null}
      {confirm ? (
        <Dialog title="저장 데이터 지우기" onClose={() => setConfirm(false)} testid="clear-dialog">
          <Banner kind="unsure" title="가져온 곡과 연습 기록, 보정, 설정을 모두 지울까요?">되돌릴 수 없습니다. 기본곡은 남습니다.</Banner>
          <div class="btns2">
            <button type="button" class="btn danger" data-testid="confirm-clear" onClick={async () => { await onClearAll(); setConfirm(false); setCleared(true); }}>모두 지우기</button>
            <button type="button" class="btn" onClick={() => setConfirm(false)}>취소</button>
          </div>
        </Dialog>
      ) : null}
    </div>
  );
}
