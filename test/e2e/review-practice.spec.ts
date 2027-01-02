// 12-28 독립 리뷰 수정: 저장 실패 안내와 다시 저장, 자동 멈춤 저장, 치지 않은 박 제외(가짜 마이크 연습 WAV)
import { type Page } from '@playwright/test';
import { test, expect } from './fixtures.ts';
import { deflateRawSync } from 'node:zlib';
import { skipOnboarding } from './onboarding-helpers.ts';
import { PRACTICE } from '../gen/eval-fixtures.ts';

const hashOf = (p: object) => '#import=' + deflateRawSync(Buffer.from(JSON.stringify(p), 'utf8')).toString('base64url');
interface Rec { events: { beat: number; timing: string }[]; completed?: boolean }
const sessions = (page: Page) => page.evaluate(() => new Promise<Rec[]>((res, rej) => {
  const r = indexedDB.open('uke');
  r.onerror = () => rej(r.error);
  r.onsuccess = () => { const g = r.result.transaction('sessions').objectStore('sessions').getAll(); g.onsuccess = () => { r.result.close(); res(g.result); }; };
}));

/** 16마디(64박) 곡: 연주 WAV는 앞 4마디만 있어 그 뒤는 무음 */
async function start(page: Page) {
  await page.addInitScript((b0) => { (window as unknown as { __ukeE2E: unknown }).__ukeE2E = { beat0FileSec: b0 }; }, PRACTICE.beat0);
  await skipOnboarding(page);
  await page.goto('about:blank');
  await page.goto('./' + hashOf({ v: 1, url: '', title: '긴 연습곡', text: PRACTICE.chordpro + '\n[C]가 [Am]나 [F]다 [G7]라'.repeat(3) }));
  await page.getByTestId('import-save').click();
  await page.getByTestId('practice-start').click();
  await page.getByTestId('skip-calib').click();
  await page.getByTestId('practice-output').getByRole('radio', { name: '이어폰' }).click();
  await page.getByTestId('tune-option').getByRole('radio', { name: '건너뛰기' }).click();
  await page.getByTestId('practice-go').click();
  await expect(page.getByTestId('practice-run')).toBeVisible({ timeout: 15_000 });
}

test('소리가 없어 자동으로 멈춘 연습도 친 데까지 저장', async ({ page }) => {
  await start(page);
  await expect(page.getByTestId('auto-paused')).toBeVisible({ timeout: 45_000 });
  await expect(page.getByTestId('res-saved')).toBeVisible();
  const [rec, ...rest] = await sessions(page);
  expect(rest).toHaveLength(0);
  expect(rec!.completed).toBeUndefined();
  // 친 4마디 언저리까지만. 남은 48박을 '놓침'으로 넣지 않는다
  expect(rec!.events.length).toBeGreaterThanOrEqual(12);
  expect(rec!.events.length).toBeLessThanOrEqual(20);
});

test('저장에 실패하면 실패라고 알리고, 다시 저장하면 기록이 남음', async ({ page }) => {
  await page.addInitScript(() => {
    const w = window as unknown as { __full: boolean };
    w.__full = true;
    const put = IDBObjectStore.prototype.put;
    IDBObjectStore.prototype.put = function (this: IDBObjectStore, ...a: Parameters<typeof put>) {
      if (w.__full && this.name === 'sessions') throw new DOMException('full', 'QuotaExceededError');
      return put.apply(this, a);
    };
  });
  await start(page);
  await expect(page.getByTestId('verdict-chord')).toBeVisible({ timeout: 15_000 });
  await page.getByTestId('practice-stop').click();
  await expect(page.getByTestId('res-save-fail')).toBeVisible();
  await expect(page.getByTestId('res-saved')).toHaveCount(0);
  expect(await sessions(page)).toHaveLength(0);
  await page.evaluate(() => { (window as unknown as { __full: boolean }).__full = false; });
  await page.getByTestId('res-save-retry').click();
  await expect(page.getByTestId('res-saved')).toBeVisible();
  await expect(page.getByTestId('res-save-fail')).toHaveCount(0);
  const [rec] = await sessions(page);
  expect(rec!.events.length).toBeLessThan(16);
});

test('처음부터 소리가 없으면 마이크 안내를 보이고 통과했다고 하지 않음(1. 2. 점검)', async ({ page }) => {
  await page.addInitScript(() => {
    if (navigator.mediaDevices) navigator.mediaDevices.getUserMedia = async () => new AudioContext().createMediaStreamDestination().stream;
  });
  await start(page);
  await expect(page.getByTestId('auto-paused')).toBeVisible({ timeout: 45_000 });
  const result = page.getByTestId('practice-result');
  await expect(result).toContainText('소리를 듣지 못했습니다.');
  await expect(result).toContainText('마이크 권한');
  await expect(page.getByTestId('res-more').locator('summary')).toContainText('판정한 마디 없음');
  await expect(result).not.toContainText('통과');
  expect(await sessions(page)).toHaveLength(0);
});

test('[그만]이 한꺼번에 두 번 눌려도 친 데까지 저장(1. 2. 점검)', async ({ page }) => {
  await start(page);
  await expect(page.getByTestId('verdict-chord')).toBeVisible({ timeout: 15_000 });
  await page.getByTestId('practice-stop').evaluate((b: HTMLElement) => { b.click(); b.click(); });
  await expect(page.getByTestId('res-saved')).toBeVisible();
  expect(await sessions(page)).toHaveLength(1);
});
