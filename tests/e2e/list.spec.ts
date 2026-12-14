import { expect, test } from '@playwright/test';

test.describe('問題一覧', () => {
  test.beforeEach(async ({ page }) => {
    await page.goto('/');
  });

  test('教材の問題を並べ、絞り込みと解除ができる', async ({ page }) => {
    await expect(page.getByRole('heading', { level: 1, name: '問題一覧' })).toBeVisible();
    const rows = page.locator('.question-row');
    const total = await rows.count();
    expect(total).toBeGreaterThan(1);

    const language = page.getByRole('combobox', { name: '言語' });
    await language.selectOption('typescript');
    const tsCount = await rows.count();
    expect(tsCount).toBeGreaterThan(0);
    expect(tsCount).toBeLessThan(total);
    await expect(rows.first()).toContainText('TypeScript');

    await language.selectOption('go');
    const goTotal = await rows.count();
    await page.getByLabel('キーワード', { exact: true }).fill('決済');
    const matched = await rows.count();
    expect(matched).toBeGreaterThan(0);
    expect(matched).toBeLessThan(goTotal);
    await expect(rows.first()).toContainText('決済');

    await page.getByRole('button', { name: '絞り込みを解除' }).click();
    await expect(rows).toHaveCount(total);
  });

  test('入口に対象読者と前提知識を表示し、難易度で絞り込める', async ({ page }) => {
    const audience = page.getByRole('region', { name: '対象読者' });
    await expect(audience).toBeVisible();
    await expect(audience).toContainText('前提知識');
    await expect(audience).toContainText('エンジニア');

    const difficulty = page.getByRole('combobox', { name: '難易度' });
    await difficulty.selectOption('beginner');
    const rows = page.locator('.question-row');
    expect(await rows.count()).toBeGreaterThan(0);
    for (const row of await rows.all()) {
      await expect(row).toContainText('初級');
    }
  });

  test('ランダム出題と URL 直リンク', async ({ page }) => {
    await page.getByRole('button', { name: 'ランダムに 1 問' }).click();
    await expect(page).toHaveURL(/#\/q\/.+/);
    await expect(page.getByTestId('diff-row').first()).toBeVisible();
  });

  test('存在しない問題は案内を出す', async ({ page }) => {
    await page.goto('/#/q/does-not-exist');
    await expect(page.getByText('ページが見つかりません。')).toBeVisible();
    await expect(page.getByRole('link', { name: '問題一覧へ戻る' })).toBeVisible();
  });

  test('配色を切り替えると保存される', async ({ page }) => {
    const html = page.locator('html');
    const initial = await html.getAttribute('data-theme');
    expect(initial === 'dark' || initial === 'light').toBe(true);

    const themeToggle = page.getByRole('button', { name: /配色を切り替える/ });
    await themeToggle.click();
    await themeToggle.click();
    const toggled = await html.getAttribute('data-theme');
    expect(toggled).not.toBe(initial);
    expect(toggled === 'dark' || toggled === 'light').toBe(true);

    await page.reload();
    await expect(html).toHaveAttribute('data-theme', toggled ?? '');
  });

  test('表示言語を切り替えられる', async ({ page }) => {
    await page.getByRole('button', { name: /表示言語を切り替える/ }).click();
    await expect(page.getByRole('heading', { level: 1, name: 'Questions' })).toBeVisible();
    await expect(page.getByRole('link', { name: 'Mock exam' })).toBeVisible();

    await page.getByRole('button', { name: /Switch display language/ }).click();
    await expect(page.getByRole('heading', { level: 1, name: '問題一覧' })).toBeVisible();
  });

  test('狭い画面でも横スクロールしない', async ({ page }) => {
    await page.setViewportSize({ width: 375, height: 740 });
    await page.reload();
    const overflow = await page.evaluate(
      () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
    );
    expect(overflow).toBeLessThanOrEqual(1);
  });
});
