import { expect, test } from '@playwright/test';
import { addFinding, openGoQuestion } from './helpers';

test.describe('採点ルールと根拠（Issue #32）', () => {
  test('採点ルールページで重み・内訳・別解・根拠の扱いを説明している', async ({ page }) => {
    await page.goto('/#/scoring');
    await expect(page.getByRole('heading', { level: 1, name: '採点ルール' })).toBeVisible();
    await expect(page.getByText('重大度による重み')).toBeVisible();
    await expect(page.getByText('1 つの指摘の内訳')).toBeVisible();
    await expect(page.getByText('別解の扱い')).toBeVisible();
    await expect(page.getByText('根拠の確認')).toBeVisible();
    await expect(page.getByText('採点バージョン: 4.0.0')).toBeVisible();
  });

  test('結果画面に根拠リンクと採点ルールへの導線が表示される', async ({ page }) => {
    await openGoQuestion(page);
    await addFinding(page, 29);
    await page.getByRole('button', { name: '提出して採点する' }).click();
    await expect(page).toHaveURL(/#\/result\//);

    const references = page.locator('.references').first();
    await expect(references).toBeVisible();
    const link = references.locator('a').first();
    await expect(link).toHaveAttribute('href', /^https:\/\//);
    await expect(link).toHaveAttribute('target', '_blank');

    await page.getByRole('link', { name: '採点ルール' }).first().click();
    await expect(page).toHaveURL(/#\/scoring/);
    await expect(page.getByRole('heading', { level: 1, name: '採点ルール' })).toBeVisible();
  });
});
