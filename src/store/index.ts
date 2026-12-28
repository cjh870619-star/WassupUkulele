/** 저장소 열기: IndexedDB → 실패하면 메모리(경고 표시용 kind='memory'). 첫 실행 때 영구 저장 요청 */
import { openIdbStore } from './idb-store.ts';
import { createMemoryStore } from './memory-store.ts';
import { migrateLegacySettings } from './settings.ts';
import type { Store } from './types.ts';

export * from './types.ts';
export * from './settings.ts';
export { createMemoryStore } from './memory-store.ts';
export { openIdbStore } from './idb-store.ts';

export async function openStore(): Promise<Store> {
  let store: Store;
  try {
    store = await openIdbStore();
  } catch {
    store = createMemoryStore();
  }
  try {
    await migrateLegacySettings(store, globalThis.localStorage);
  } catch { /* 설정 옮기기 실패는 기본값으로 진행 */ }
  return store;
}

export type PersistState = 'granted' | 'denied' | 'unsupported';

const DAY_MS = 86_400_000;
/** 거절된 뒤 다시 요청할 때까지. 크롬은 묻지 않고 이용 정도·설치 여부로 정하므로 홈 화면 앱이면 더 일찍 다시 해 본다 */
export const PERSIST_RETRY_MS = { browser: 7 * DAY_MS, standalone: DAY_MS } as const;

/** navigator.storage.persist() 요청(화면 표시 없음). 거절되면 PERSIST_RETRY_MS 뒤 다시. 결과는 settings 'persist'·'persistAskedAt'에 기록 */
export async function requestPersist(
  store: Store, nav: Navigator | undefined = globalThis.navigator, o: { now?: number; standalone?: boolean } = {},
): Promise<PersistState> {
  const now = o.now ?? Date.now();
  const sm = nav?.storage;
  if (!sm || typeof sm.persist !== 'function') return 'unsupported';
  try {
    if (typeof sm.persisted === 'function' && (await sm.persisted())) {
      await store.setSetting('persist', 'granted');
      return 'granted';
    }
    const asked = await store.getSetting<PersistState>('persist');
    const at = await store.getSetting<number>('persistAskedAt');
    const wait = o.standalone ? PERSIST_RETRY_MS.standalone : PERSIST_RETRY_MS.browser;
    // 요청 시각이 없는 예전 기록과 기기 시계가 뒤로 간 경우는 다시 요청
    if (asked === 'denied' && typeof at === 'number' && now >= at && now - at < wait) return 'denied';
    const ok = await sm.persist();
    const st: PersistState = ok ? 'granted' : 'denied';
    await store.setSetting('persist', st);
    await store.setSetting('persistAskedAt', now);
    return st;
  } catch {
    return 'unsupported';
  }
}
