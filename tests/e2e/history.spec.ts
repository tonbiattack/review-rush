import { expect, test } from '@playwright/test';
import { solveGoQuestion } from './helpers';

test.describe('履歴・診断', () => {
  test('答案が無いときは案内を出し、診断は空', async ({ page }) => {
    await page.goto('/#/history');
    await expect(page.getByRole('heading', { level: 1, name: '履歴・能力診断' })).toBeVisible();
    await expect(page.getByText('まだ提出した答案がありません。問題を解くとここに記録されます。')).toBeVisible();
  });

  test('提出した答案が履歴と診断に反映される', async ({ page }) => {
    await solveGoQuestion(page);
    await page.getByRole('link', { name: '履歴・診断' }).click();

    await expect(page.locator('.attempts-table tbody tr')).toHaveCount(1);
    await expect(page.locator('.category-table tbody tr').first()).toBeVisible();
    await expect(page.getByText('復習キュー')).toBeVisible();
  });

  test('履歴をエクスポートして同じ内容をインポートし直せる', async ({ page }) => {
    await solveGoQuestion(page);
    await page.goto('/#/history');

    const downloadPromise = page.waitForEvent('download');
    await page.getByRole('button', { name: '履歴をエクスポート' }).click();
    const download = await downloadPromise;
    const filePath = await download.path();
    expect(filePath).toBeTruthy();

    await page.getByRole('button', { name: '履歴をすべて削除' }).click();
    await page.getByRole('dialog').getByRole('button', { name: '履歴をすべて削除' }).click();
    await expect(page.getByText('まだ提出した答案がありません。問題を解くとここに記録されます。')).toBeVisible();

    await page.locator('input[type="file"]').setInputFiles(filePath!);
    await expect(page.getByText('1 件の答案を読み込みました。')).toBeVisible();
    await expect(page.locator('.attempts-table tbody tr')).toHaveCount(1);
  });

  test('1 件の答案を削除できる', async ({ page }) => {
    await solveGoQuestion(page);
    await page.goto('/#/history');

    await page.locator('.attempts-table').getByRole('button', { name: '削除' }).click();
    await expect(page.getByText('この答案を履歴から削除します。よろしいですか。')).toBeVisible();
    await page.getByRole('dialog').getByRole('button', { name: '削除', exact: true }).click();
    await expect(page.locator('.attempts-table')).toHaveCount(0);
  });

  test('結果ページは履歴から再表示できる', async ({ page }) => {
    await solveGoQuestion(page);
    const resultUrl = page.url();
    await page.goto('/#/history');
    await page.getByRole('link', { name: '結果を見る' }).click();
    await expect(page).toHaveURL(resultUrl);
    await expect(page.getByRole('heading', { level: 1, name: '採点結果' })).toBeVisible();
  });
});
