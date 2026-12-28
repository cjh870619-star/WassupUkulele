/**
 * 새 버전 안내: 새 서비스 워커는 받아 두기만 하고, 사용자가 [지금 바꾸기]를 누르거나 앱을 완전히 닫았다 열 때 바뀐다.
 * 저절로 바꾸면 연습·가져오기 도중에 화면이 새로 열릴 수 있어, 안내는 탭 화면(App)에서만 보인다.
 */
import { useEffect, useState } from 'preact/hooks';

/** 앱을 켜 둔 채 돌아왔을 때 새 버전을 확인하는 최소 간격 */
export const UPDATE_CHECK_MS = 60 * 60_000;

let apply: (() => void) | null = null;
const subs = new Set<() => void>();

/** 새 버전을 받아 둠(main.tsx의 registerSW onNeedRefresh) */
export function announceUpdate(f: () => void): void { apply = f; for (const s of subs) s(); }

/** 앱으로 돌아올 때 새 버전 확인. 홈 화면 앱은 며칠씩 닫히지 않을 수 있다 */
export function watchForUpdate(reg: Pick<ServiceWorkerRegistration, 'update'> | undefined, doc: Document = document, now: () => number = Date.now): void {
  if (!reg) return;
  let last = now();
  doc.addEventListener('visibilitychange', () => {
    if (doc.visibilityState !== 'visible' || now() - last < UPDATE_CHECK_MS) return;
    last = now();
    void reg.update().catch(() => undefined);
  });
}

/** 받아 둔 새 버전으로 바꾸는 함수(없으면 null) */
export function useUpdate(): (() => void) | null {
  const [f, setF] = useState<(() => void) | null>(() => apply);
  useEffect(() => {
    const on = () => setF(() => apply);
    subs.add(on);
    on();
    return () => { subs.delete(on); };
  }, []);
  return f;
}
