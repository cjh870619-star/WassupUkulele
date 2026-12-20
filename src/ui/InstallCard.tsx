/** 12. 20. 홈 화면에 앱 놓기 카드(라이브러리 위)와 설정 도움말의 한 줄. 판정은 install.ts */
import { useEffect, useState } from 'preact/hooks';
import { addToHomeText, currentPlatform } from './device.ts';
import { currentInstallMode, INSTALL_DISMISS_KEY, onInstallChange, promptInstall, type InstallMode } from './install.ts';
import { Dialog } from './Common.tsx';
import { Icon } from './Icons.tsx';
import { track } from '../analytics/index.ts';

function useInstallMode(): InstallMode {
  const [mode, setMode] = useState<InstallMode>(() => currentInstallMode());
  useEffect(() => onInstallChange(() => setMode(currentInstallMode())), []);
  return mode;
}

const readDismissed = () => { try { return localStorage.getItem(INSTALL_DISMISS_KEY) === '1'; } catch { return false; } };

/** 아이폰: 공유 → 홈 화면에 추가, 두 단계를 그림으로 */
export function IosInstallGuide({ onClose }: { onClose: () => void }) {
  return (
    <Dialog title="홈 화면에 추가하는 법" onClose={onClose} testid="install-ios-guide">
      <ol class="install-steps">
        <li>
          <svg class="install-fig" viewBox="0 0 240 72" role="img" aria-label="사파리 아래쪽 막대의 공유 단추">
            <rect x="4" y="8" width="232" height="56" rx="16" class="fig-bar" />
            <path d="M28 36h14M28 36l6-6M28 36l6 6" class="fig-line" />
            <rect x="62" y="24" width="96" height="24" rx="12" class="fig-field" />
            <circle cx="198" cy="36" r="19" class="fig-ring" />
            <g class="fig-line"><path d="M198 26v14M193 31l5-5 5 5" /><path d="M191 34h-2v10h18V34h-2" /></g>
          </svg>
          <span><b>1. 아래쪽 공유 단추</b>를 누릅니다. 안 보이면 오른쪽 아래 <b>⋯</b> 단추를 먼저 누르세요.</span>
        </li>
        <li>
          <svg class="install-fig" viewBox="0 0 240 72" role="img" aria-label="공유 목록의 홈 화면에 추가">
            <rect x="4" y="8" width="232" height="56" rx="14" class="fig-bar" />
            <rect x="12" y="16" width="216" height="40" rx="10" class="fig-hi" />
            <text x="24" y="42" class="fig-text">홈 화면에 추가</text>
            <rect x="196" y="25" width="22" height="22" rx="5" class="fig-line" />
            <path d="M207 30v12M201 36h12" class="fig-line" />
          </svg>
          <span>목록을 조금 내려 <b>2. '홈 화면에 추가'</b>를 누르고, 오른쪽 위 <b>추가</b>를 누릅니다.</span>
        </li>
      </ol>
      <p class="install-note">그다음부터는 홈 화면의 와썹 우쿨렐레 아이콘으로 여세요.</p>
      <button type="button" class="btn primary block" data-testid="install-ios-done" onClick={onClose}>알겠습니다</button>
    </Dialog>
  );
}

/** 라이브러리 위 카드. 닫으면 다시 안 보임(설정 > 도움말에는 남음) */
export function InstallCard() {
  const mode = useInstallMode();
  const [hidden, setHidden] = useState(readDismissed);
  const [guide, setGuide] = useState(false);
  if (mode === 'none' || hidden) return null;
  const close = () => { try { localStorage.setItem(INSTALL_DISMISS_KEY, '1'); } catch { /* 저장 못 해도 이번엔 숨김 */ } setHidden(true); };
  return (
    <section class="install-card" data-testid="install-card" data-mode={mode}>
      <span class="install-ico" aria-hidden="true"><img src="./icon-v3.svg" alt="" width="44" height="44" /></span>
      <div class="install-text">
        <b>홈 화면에 앱 놓기</b>
        <span>{mode === 'manual' ? addToHomeText(currentPlatform()) : mode === 'ios' ? "공유 → '홈 화면에 추가', 두 번이면 됩니다." : '한 번 누르면 휴대폰 앱처럼 바로 열립니다.'}</span>
        <div class="install-acts">
          {mode === 'prompt' ? <button type="button" class="btn primary" data-testid="install-go" onClick={async () => { track('install-open'); const r = await promptInstall(); if (r === 'accepted') track('install-ok'); }}>홈 화면에 추가</button> : null}
          {mode === 'ios' ? <button type="button" class="btn primary" data-testid="install-how" onClick={() => { track('install-open'); setGuide(true); }}>방법 보기</button> : null}
          <button type="button" class="btn ghost" data-testid="install-close" onClick={close}>닫기</button>
        </div>
      </div>
      {guide ? <IosInstallGuide onClose={() => setGuide(false)} /> : null}
    </section>
  );
}

/** 설정 > 도움말과 의견의 한 줄(닫았어도 보임, 홈 화면 앱이면 없음) */
export function InstallRow() {
  const mode = useInstallMode();
  const [guide, setGuide] = useState(false);
  if (mode === 'none') return null;
  return (
    <div class="set-row">
      {mode === 'manual'
        ? <span class="lbl">홈 화면에 추가<small>{addToHomeText(currentPlatform())}</small></span>
        : <button type="button" class="btn block" data-testid="install-row" onClick={async () => { track('install-open'); if (mode === 'ios') setGuide(true); else if ((await promptInstall()) === 'accepted') track('install-ok'); }}><Icon id="i-plus" />홈 화면에 추가</button>}
      {guide ? <IosInstallGuide onClose={() => setGuide(false)} /> : null}
    </div>
  );
}
