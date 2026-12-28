// 12-28 독립 리뷰 수정: 모두 지우기 뒤 되살아나지 않음, 사진과 글이 함께 온 공유
import { test, expect } from './fixtures.ts';
import { readSetting, ready, skipOnboarding, writeSetting } from './onboarding-helpers.ts';

test('모두 지우기: 화면의 묶음·목표도 비고, 다음 저장 때 되살아나지 않음', async ({ page }) => {
  await skipOnboarding(page);
  await writeSetting(page, 'practiceGoal', { v: 1, minutes: 10 });
  await writeSetting(page, 'lessonSets', [{ id: 'Lold', title: '지울 묶음', songIds: ['builtin-arirang'], at: 1, mine: true }]);
  await page.reload();
  await ready(page);
  await page.getByTestId('tab-library').click();
  await page.getByTestId('open-lessons').click();
  await expect(page.getByTestId('lesson-row')).toHaveCount(1);
  await page.getByRole('button', { name: '라이브러리' }).click();
  await page.getByTestId('tab-settings').click();
  await page.getByTestId('set-nav-data').click();
  await page.getByTestId('clear-all').click();
  await page.getByTestId('confirm-clear').click();
  await expect(page.getByTestId('cleared')).toBeVisible();
  await page.getByTestId('tab-library').click();
  await expect(page.getByTestId('open-history')).toContainText('곡을 연습하면 여기에 쌓입니다');
  await page.getByTestId('open-lessons').click();
  await expect(page.getByTestId('lesson-row')).toHaveCount(0);
  await page.getByTestId('lesson-new').click();
  await page.getByTestId('lesson-name').fill('새 묶음');
  await page.getByTestId('lesson-pick').first().click();
  await page.getByTestId('lesson-save').click();
  await expect.poll(async () => ((await readSetting(page, 'lessonSets')) as { title: string }[] | undefined)?.map((l) => l.title)).toEqual(['새 묶음']);
});

test('사진과 설명 글을 함께 공유하면 사진 읽기로 가고, 임시 사진은 지워짐', async ({ page }) => {
  await skipOnboarding(page);
  await page.evaluate(async () => {
    const c = await caches.open('uke-share');
    await c.put(new URL('shared-image', document.baseURI).href, new Response(new Blob(['x'], { type: 'image/png' }), { headers: { 'Content-Type': 'image/png' } }));
  });
  await page.goto('./?share_text=' + encodeURIComponent('악보 사진이에요') + '&share_image=1');
  await expect(page.getByTestId('import-fail')).toHaveCount(0);
  await expect(page.getByTestId('paste-screen')).toBeVisible();
  expect(await page.evaluate(async () => (await (await caches.open('uke-share')).keys()).length)).toBe(0);
});
