import { expect, test } from '@playwright/test';

test.describe('SEO・共有メタデータ', () => {
  test('タイトル・説明・OGP・canonical が揃っている', async ({ page }) => {
    await page.goto('/');
    await expect(page).toHaveTitle(/Review Rush/);
    await expect(page.locator('meta[name="description"]')).toHaveAttribute('content', /.+/);
    await expect(page.locator('meta[property="og:title"]')).toHaveAttribute('content', /Review Rush/);
    await expect(page.locator('meta[property="og:url"]')).toHaveAttribute(
      'content',
      'https://tonbiattack.github.io/review-rush/',
    );
    await expect(page.locator('link[rel="canonical"]')).toHaveAttribute(
      'href',
      'https://tonbiattack.github.io/review-rush/',
    );
    await expect(page.locator('html')).toHaveAttribute('lang', 'ja');
  });

  test('robots.txt と sitemap.xml が配信される', async ({ request }) => {
    const robots = await request.get('/robots.txt');
    expect(robots.ok()).toBeTruthy();
    expect(await robots.text()).toContain('Sitemap:');

    const sitemap = await request.get('/sitemap.xml');
    expect(sitemap.ok()).toBeTruthy();
    expect(await sitemap.text()).toContain('<urlset');
  });
});
