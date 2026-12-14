import { expect, test } from '@playwright/test';
import { openGoQuestion, solveGoQuestion } from './helpers';

test.describe('共有と OGP', () => {
  test('問題ごとの共有ページは OGP を持ち、アプリの該当問題へ遷移する', async ({ page, request }) => {
    const html = await (await request.get('/q/go-001/')).text();
    expect(html).toContain('og:title');
    expect(html).toContain('og:image');
    expect(html).toContain('https://tonbiattack.github.io/review-rush/og/go-001.jpg');
    expect(html).toContain('https://tonbiattack.github.io/review-rush/q/go-001/');
    expect(html).toContain('summary_large_image');

    const image = await request.get('/og/go-001.jpg');
    expect(image.ok()).toBeTruthy();
    expect(image.headers()['content-type']).toContain('image/jpeg');
    const body = await image.body();
    expect(body[0]).toBe(0xff);
    expect(body[1]).toBe(0xd8);
    let width = 0;
    let height = 0;
    for (let i = 2; i < body.length - 9; ) {
      if (body[i] !== 0xff) {
        i += 1;
        continue;
      }
      const marker = body[i + 1];
      if (marker >= 0xc0 && marker <= 0xcf && ![0xc4, 0xc8, 0xcc].includes(marker)) {
        height = body.readUInt16BE(i + 5);
        width = body.readUInt16BE(i + 7);
        break;
      }
      i += 2 + body.readUInt16BE(i + 2);
    }
    expect(width).toBe(1200);
    expect(height).toBe(630);

    await page.goto('/q/go-001/');
    await expect(page).toHaveURL(/#\/q\/go-001$/);
    await expect(page.getByTestId('diff-row').first()).toBeVisible();
  });

  test('sitemap.xml に問題の共有 URL が含まれる', async ({ request }) => {
    const sitemap = await request.get('/sitemap.xml');
    expect(sitemap.ok()).toBeTruthy();
    const xml = await sitemap.text();
    expect(xml).toContain('https://tonbiattack.github.io/review-rush/');
    expect(xml).toContain('https://tonbiattack.github.io/review-rush/q/go-001/');
  });

  test('練習画面の共有ボックスは X 共有とコピーに対応する', async ({ page, context }) => {
    await context.grantPermissions(['clipboard-read', 'clipboard-write']);
    await openGoQuestion(page);

    const share = page.locator('.share-box');
    await expect(share).toBeVisible();
    await expect(share.getByRole('heading', { name: 'この問題を共有' })).toBeVisible();
    await expect(share.locator('.share-box__preview')).toContainText(
      'https://tonbiattack.github.io/review-rush/q/go-001/',
    );

    const link = share.getByRole('link', { name: 'X で共有' });
    const href = (await link.getAttribute('href')) ?? '';
    expect(href.startsWith('https://twitter.com/intent/tweet?text=')).toBe(true);
    const decoded = decodeURIComponent(href);
    expect(decoded).toContain('https://tonbiattack.github.io/review-rush/q/go-001/');
    expect(decoded).not.toContain('correctReasonId');

    await share.getByRole('button', { name: '共有文をコピー' }).click();
    await expect(share.getByRole('button', { name: 'コピーしました' })).toBeVisible();
    const clipboard = await page.evaluate(() => navigator.clipboard.readText());
    expect(clipboard).toContain('https://tonbiattack.github.io/review-rush/q/go-001/');
  });

  test('結果画面の共有ボックスはスコアと分野の要約を含む', async ({ page }) => {
    await solveGoQuestion(page);

    const share = page.locator('.share-box');
    await expect(share).toBeVisible();
    await expect(share.getByRole('heading', { name: '結果を共有' })).toBeVisible();
    const preview = share.locator('.share-box__preview');
    await expect(preview).toContainText('スコア:');
    await expect(preview).toContainText('得意:');
    await expect(preview).toContainText('苦手:');
    await expect(preview).toContainText('https://tonbiattack.github.io/review-rush/');

    const href = (await share.getByRole('link', { name: 'X で共有' }).getAttribute('href')) ?? '';
    expect(decodeURIComponent(href)).toContain('スコア:');
  });
});
