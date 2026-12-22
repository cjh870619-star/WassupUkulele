// 12-22 사진에서 곡 가져오기: 실제 브라우저에서 기기 안 글자 인식(tesseract.js, dist/ocr/)으로 악보 사진을 읽는다.
// 시험 그림은 가짜 창작 가사·코드(test/fixtures/photo/make-sheet.py). 외부 요청이 없어야 한다.
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { test, expect } from './fixtures.ts';

const IMG = fileURLToPath(new URL('../fixtures/photo/sheet-lowres.jpg', import.meta.url));

test('악보 사진 고르기 → 기기 안에서 읽어 칸을 채움 → 다음 → 확인 화면(코드 7종)', async ({ page }) => {
  test.setTimeout(120_000);
  const ext: string[] = [];
  page.on('request', (r) => { if (!r.url().startsWith('http://127.0.0.1:4173/')) ext.push(r.url()); });
  await page.goto('./');
  await page.getByTestId('tab-library').click();
  await page.getByTestId('open-import').click();
  await page.getByTestId('paste-photo-input').setInputFiles(IMG);
  await expect(page.getByTestId('photo-done')).toContainText('사진에서 악보를 읽었습니다', { timeout: 90_000 });
  const text = await page.getByTestId('paste-input').inputValue();
  // 가사는 몇 글자 틀릴 수 있다(사용자가 칸에서 고침). 코드와 줄 구성은 맞아야 한다
  expect(text.split('\n')).toHaveLength(4);
  expect(text).toMatch(/^\[C\].*밖으로/);
  expect(text).toContain('[F]오늘 하루');
  expect(text).toContain('[Dm7]우리 동네');
  await page.getByTestId('paste-next').click();
  await expect(page.getByTestId('import-preview')).toBeVisible();
  await expect(page.getByTestId('import-host')).toContainText('사진에서 읽음');
  await expect(page.getByTestId('edit-title')).toHaveValue(/퇴근길 버스/);
  await expect(page.getByTestId('edit-title')).not.toHaveValue(/Key/i);
  await expect(page.getByTestId('chips').locator('li')).toHaveText(['C', 'Am', 'F', 'G7', 'E7', 'Dm7', 'G']);
  expect(ext).toEqual([]);
});

test('갤럭시 공유 메뉴로 사진 받기: 서비스 워커가 POST를 받아 사진을 잠시 두고 → 앱이 꺼내 읽음(꺼낸 뒤 지움)', async ({ page }) => {
  test.setTimeout(120_000);
  await page.goto('./');
  await page.evaluate(async () => { await navigator.serviceWorker.ready; });
  // 처음 열 때는 아직 서비스 워커가 화면을 맡지 않음 → 다시 열기
  await page.reload();
  await page.waitForFunction(() => !!navigator.serviceWorker.controller);
  const bytes = [...readFileSync(IMG)];
  const redirected = await page.evaluate(async (b) => {
    const fd = new FormData();
    fd.append('share_title', '');
    fd.append('share_image', new File([new Uint8Array(b)], 'sheet.jpg', { type: 'image/jpeg' }));
    const r = await fetch('./share-target', { method: 'POST', body: fd });
    return r.url;
  }, bytes);
  expect(new URL(redirected).searchParams.get('share_image')).toBe('1');
  await page.goto(redirected);
  await expect(page.getByTestId('paste-screen')).toBeVisible();
  expect(new URL(page.url()).search).toBe('');
  await expect(page.getByTestId('photo-done')).toContainText('사진에서 악보를 읽었습니다', { timeout: 90_000 });
  expect(await page.getByTestId('paste-input').inputValue()).toContain('[Am]');
  // 꺼낸 사진은 캐시에서 지워짐
  expect(await page.evaluate(async () => (await (await caches.open('uke-share')).keys()).length)).toBe(0);
});
