// 12. 20. 홈 화면에 앱 놓기: 안드로이드는 설치 창 단추, 아이폰 사파리는 그림 안내, 홈 화면 앱·컴퓨터는 없음
import { test, expect } from './fixtures.ts';
import { ready, skipOnboarding } from './onboarding-helpers.ts';

test.use({ viewport: { width: 390, height: 844 } });
const SHOTS = process.env.SHOTS_DIR;

test.describe('안드로이드 크롬', () => {
  test.use({ userAgent: 'Mozilla/5.0 (Linux; Android 14; SM-S921N) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Mobile Safari/537.36' });
  test('설치 창 이벤트가 오면 [홈 화면에 추가] → 창 → 수락하면 카드가 사라진다', async ({ page }) => {
    await skipOnboarding(page); await ready(page);
    await page.getByTestId('tab-library').click();
    // 창 이벤트 전: 메뉴 안내
    await expect(page.getByTestId('install-card')).toHaveAttribute('data-mode', 'manual');
    await page.evaluate(() => {
      const e = new Event('beforeinstallprompt', { cancelable: true }) as Event & { prompt: () => Promise<void>; userChoice: Promise<{ outcome: string }> };
      (window as unknown as { __prompted: number }).__prompted = 0;
      e.prompt = async () => { (window as unknown as { __prompted: number }).__prompted++; };
      e.userChoice = Promise.resolve({ outcome: 'accepted' });
      window.dispatchEvent(e);
    });
    await expect(page.getByTestId('install-card')).toHaveAttribute('data-mode', 'prompt');
    if (SHOTS) await page.screenshot({ path: `${SHOTS}/install-android.png` });
    await page.getByTestId('install-go').click();
    await expect(page.getByTestId('install-card')).toHaveCount(0);
    expect(await page.evaluate(() => (window as unknown as { __prompted: number }).__prompted)).toBe(1);
  });
});

test.describe('아이폰 사파리', () => {
  test.use({ userAgent: 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Mobile/15E148 Safari/604.1' });
  test('[방법 보기] → 공유·홈 화면에 추가 두 단계 그림, [닫기]하면 다시 안 보이고 설정 도움말에는 남음', async ({ page }) => {
    await skipOnboarding(page); await ready(page);
    await page.getByTestId('tab-library').click();
    const card = page.getByTestId('install-card');
    await expect(card).toHaveAttribute('data-mode', 'ios');
    await page.getByTestId('install-how').click();
    const g = page.getByTestId('install-ios-guide');
    await expect(g).toContainText('아래쪽 공유 단추');
    await expect(g).toContainText("'홈 화면에 추가'");
    await expect(g.locator('svg.install-fig')).toHaveCount(2);
    if (SHOTS) await page.screenshot({ path: `${SHOTS}/install-ios-guide.png` });
    await page.getByTestId('install-ios-done').click();
    await page.getByTestId('install-close').click();
    await expect(card).toHaveCount(0);
    await page.reload(); await ready(page);
    await page.getByTestId('tab-library').click();
    await expect(page.getByTestId('install-card')).toHaveCount(0);
    await page.getByTestId('tab-settings').click();
    await page.getByTestId('set-nav-help').click();
    await page.getByTestId('install-row').click();
    await expect(page.getByTestId('install-ios-guide')).toBeVisible();
  });
});

test('컴퓨터 브라우저에서는 카드가 없다', async ({ page }) => {
  await skipOnboarding(page); await ready(page);
  await page.getByTestId('tab-library').click();
  await expect(page.getByTestId('library-screen')).toBeVisible();
  await expect(page.getByTestId('install-card')).toHaveCount(0);
});
