/**
 * 12. 20. 대표 요청("홈 화면 추가가 번거롭다"): 한 번에 홈 화면에 놓기.
 * - 안드로이드 크롬·삼성 인터넷: beforeinstallprompt를 앱 시작 때 잡아 두었다가, '홈 화면에 추가' 단추를 누르면 설치 창을 띄운다.
 * - 아이폰 사파리: 자동 설치가 없으므로 공유 → '홈 화면에 추가' 두 단계를 그림으로 안내한다.
 * - 이미 홈 화면 앱으로 열렸으면(standalone) 아무것도 보이지 않는다.
 * 이벤트는 첫 그리기보다 먼저 올 수 있어 모듈을 읽는 즉시 듣는다(main에서 import).
 */
import { detectPlatform, inAppBrowser } from './device.ts';
import { isStandalone } from './import-receive.ts';

interface PromptEvent extends Event { prompt(): Promise<void>; userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }> }

export const INSTALL_DISMISS_KEY = 'uke.install.v1';

let deferred: PromptEvent | null = null;
let installed = false;
const subs = new Set<() => void>();
const emit = () => { for (const f of subs) f(); };

export function listenInstall(w: Window | undefined = globalThis.window): void {
  if (!w?.addEventListener) return;
  w.addEventListener('beforeinstallprompt', (e) => { e.preventDefault(); deferred = e as PromptEvent; emit(); });
  w.addEventListener('appinstalled', () => { installed = true; deferred = null; emit(); });
}
listenInstall();

export function onInstallChange(f: () => void): () => void { subs.add(f); return () => subs.delete(f); }
export const canPrompt = (): boolean => !!deferred;

/** 설치 창 띄우기. 결과: accepted / dismissed / unavailable */
export async function promptInstall(): Promise<'accepted' | 'dismissed' | 'unavailable'> {
  const e = deferred;
  if (!e) return 'unavailable';
  deferred = null; // 한 번만 쓸 수 있음
  try {
    await e.prompt();
    const c = await e.userChoice;
    if (c.outcome === 'accepted') installed = true;
    emit();
    return c.outcome;
  } catch { emit(); return 'unavailable'; }
}

export type InstallMode = 'prompt' | 'ios' | 'manual' | 'none';

/**
 * 어떤 안내를 보일까(순수 판정). 홈 화면 앱이거나 방금 설치했으면 none,
 * 카카오톡 등 앱 안 브라우저는 그쪽 안내(InAppNotice)가 먼저라 none, 아이폰 사파리는 ios,
 * 설치 창을 쓸 수 있으면 prompt, 안드로이드인데 창이 없으면 메뉴 안내(manual), 컴퓨터는 none.
 */
export function installMode(o: { ua: string; touch: number; standalone: boolean; installed: boolean; canPrompt: boolean }): InstallMode {
  if (o.standalone || o.installed) return 'none';
  if (inAppBrowser(o.ua)) return 'none';
  const p = detectPlatform(o.ua, o.touch);
  if (p.os === 'ios') return p.browser === 'safari' ? 'ios' : 'none';
  if (o.canPrompt) return 'prompt';
  if (p.os === 'android') return 'manual';
  return 'none';
}

export function currentInstallMode(): InstallMode {
  const nav = globalThis.navigator;
  return installMode({ ua: nav?.userAgent ?? '', touch: nav?.maxTouchPoints ?? 0, standalone: isStandalone(), installed, canPrompt: !!deferred });
}
