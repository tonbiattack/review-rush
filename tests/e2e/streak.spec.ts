import { expect, test } from '@playwright/test';
import { solveGoQuestion } from './helpers';

test.describe('学習の継続（ストリーク）', () => {
  test('提出後の結果と履歴に学習日数・連続日数が表示される', async ({ page }) => {
    await solveGoQuestion(page);
    await expect(page.locator('.streak-note')).toHaveText('連続学習 1 日目');

    await page.goto('/#/history');
    const streak = page.locator('.streak');
    await expect(streak.getByRole('heading', { level: 2, name: '学習の継続' })).toBeVisible();
    await expect(streak.locator('.metric').nth(0)).toContainText('学習日数');
    await expect(streak.locator('.metric').nth(0)).toContainText('1');
    await expect(streak.locator('.metric').nth(1)).toContainText('連続学習日数');
    await expect(streak.locator('.metric').nth(2)).toContainText('自己ベスト');
    await expect(streak.locator('.metric').nth(3)).toContainText('記録済み');
  });

  test('連続記録は任意で非表示にでき、再読込後も設定が保たれる', async ({ page }) => {
    await solveGoQuestion(page);
    await page.goto('/#/history');
    await page.getByRole('button', { name: '連続記録を隠す' }).click();
    await expect(page.locator('.streak')).toHaveCount(0);

    await page.reload();
    await expect(page.locator('.streak')).toHaveCount(0);
    await expect(page.getByRole('button', { name: '連続記録を表示' })).toBeVisible();

    // 結果画面の短いフィードバックも表示設定に従う。
    await page.goto('/#/history');
    await page.locator('.attempts-table').getByRole('link', { name: '結果を見る' }).first().click();
    await expect(page.getByRole('heading', { level: 1, name: '採点結果' })).toBeVisible();
    await expect(page.locator('.streak-note')).toHaveCount(0);

    await page.goto('/#/history');
    await page.getByRole('button', { name: '連続記録を表示' }).click();
    await expect(page.locator('.streak')).toBeVisible();
  });

  test('履歴をすべて削除すると連続記録も消せる', async ({ page }) => {
    await solveGoQuestion(page);
    await page.goto('/#/history');
    await page.getByRole('button', { name: '履歴をすべて削除' }).click();
    await page.getByRole('dialog').getByRole('button', { name: '履歴をすべて削除' }).click();
    await expect(page.getByText('まだ提出した答案がありません。問題を解くとここに記録されます。')).toBeVisible();
    await expect(page.locator('.streak')).toHaveCount(0);
  });

  test('モバイル幅と英語表示で崩れない', async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await solveGoQuestion(page);
    await page.goto('/#/history');
    await page.getByRole('button', { name: /表示言語を切り替える/ }).click();
    await expect(page.getByRole('heading', { level: 2, name: 'Study streak' })).toBeVisible();
    await expect(page.getByText('Current streak')).toBeVisible();
    const overflow = await page.evaluate(
      () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
    );
    expect(overflow).toBeLessThanOrEqual(1);
  });
});
