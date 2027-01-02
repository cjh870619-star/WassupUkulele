// 1. 2. 전반 점검에서 고친 것: 곡 받기 우리말 제목, 좁은 화면(확대), 가로 화면, 공연 10건
import { test, expect } from './fixtures.ts';
import { ready, skipOnboarding, writeSetting } from './onboarding-helpers.ts';

test('곡 받기: 우리말 제목이 크게, 원제는 아래. 받은 곡은 라이브러리에서 우리말로 찾음', async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 740 });
  await skipOnboarding(page);
  await page.getByTestId('tab-library').click();
  await page.getByTestId('open-catalog').click();
  const row = page.locator('[data-testid="catalog-row"][data-id="an-die-freude"]');
  await expect(row.locator('.t')).toHaveText('환희의 송가');
  await expect(row.locator('.cat-by')).toContainText('An die Freude');
  // 박자까지 잘리지 않음
  expect(await page.locator('.cat-meta .sb-chords').evaluateAll((els) => els.filter((e) => e.scrollWidth > e.clientWidth + 1).length)).toBe(0);
  await row.getByTestId('catalog-get').click();
  await expect(row.getByTestId('catalog-open')).toBeVisible();
  await page.getByTestId('back').click();
  await page.getByTestId('search').fill('환희');
  await expect(page.getByTestId('list-imported').getByTestId('song-row')).toContainText('환희의 송가');
});

for (const width of [277, 300]) {
  test(`화면 확대(폭 ${width}px): 단추가 화면 밖으로 나가지 않음`, async ({ page }) => {
    await page.setViewportSize({ width, height: 600 });
    await skipOnboarding(page);
    const inside = async (sel: string) => {
      for (const b of await page.locator(sel).all()) { const r = (await b.boundingBox())!; expect(r.x + r.width, sel).toBeLessThanOrEqual(width); }
    };
    await expect(page.getByTestId('first-run-notice')).toBeVisible();
    await inside('[data-testid="first-run-notice"] button');
    await page.getByTestId('tab-library').click();
    await inside('[data-testid="open-import"]');
    await page.getByTestId('tab-chords').click();
    await page.getByTestId('drill-card').click();
    await inside('.drill-pair');
  });
}

test('가로로 눕힌 곡 화면: 반주 막대와 [연습 시작]이 한 줄, 악보 자리가 남음', async ({ page }) => {
  await page.setViewportSize({ width: 740, height: 360 });
  await skipOnboarding(page);
  await page.getByTestId('tab-library').click();
  await page.getByTestId('song-row').first().click();
  const bar = (await page.getByTestId('accomp-slot').boundingBox())!;
  const go = (await page.getByTestId('practice-start').boundingBox())!;
  const head = (await page.getByTestId('song-screen').locator('.appbar').boundingBox())!;
  expect(bar.x + bar.width).toBeLessThanOrEqual(go.x + 1);
  expect(Math.abs(bar.y + bar.height / 2 - (go.y + go.height / 2))).toBeLessThan(12);
  expect(Math.min(bar.y, go.y) - (head.y + head.height)).toBeGreaterThan(210);
});

test('남은 공연이 10건이면 새 일정 단추를 막고 까닭을 알림', async ({ page }) => {
  await skipOnboarding(page);
  const y = new Date().getFullYear() + 1;
  await writeSetting(page, 'stageEvents', Array.from({ length: 10 }, (_, i) => ({ id: `S${i}`, title: `공연${i}`, date: `${y}-03-${10 + i}`, songIds: [], at: 1 })));
  await page.reload();
  await ready(page);
  await page.getByTestId('tab-library').click();
  await page.getByTestId('open-stages').click();
  await expect(page.getByTestId('stage-item')).toHaveCount(10);
  await expect(page.getByTestId('stage-new')).toBeDisabled();
  await expect(page.getByTestId('stage-full')).toBeVisible();
});
