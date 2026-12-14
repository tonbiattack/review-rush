import { expect, test } from '@playwright/test';

test.describe('ポータルへの導線', () => {
  test('フッターに「他のアプリを見る」リンクがある', async ({ page }) => {
    await page.goto('/');
    const link = page.getByRole('link', { name: '他のアプリを見る（新しいタブで開きます）' });
    await expect(link).toBeVisible();
    await expect(link).toHaveAttribute('href', 'https://tonbiattack.github.io/');
    await expect(link).toHaveAttribute('target', '_blank');
    await expect(link).toHaveAttribute('rel', /noopener/);
    await expect(link).toHaveAttribute('rel', /noreferrer/);
  });

  test('モバイル幅でも横スクロールしない', async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 800 });
    await page.goto('/');
    await expect(page.getByRole('link', { name: '他のアプリを見る（新しいタブで開きます）' })).toBeVisible();
    const overflow = await page.evaluate(
      () => document.documentElement.scrollWidth > window.innerWidth + 1,
    );
    expect(overflow).toBe(false);
  });
});
