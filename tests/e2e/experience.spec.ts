import { expect, test } from '@playwright/test';
import { openGoQuestion, solveGoQuestion } from './helpers';

test.describe('ゲーム体験の導線（Issue #31）', () => {
  test('採点結果の上部から 1 クリックで次の問題へ進める', async ({ page }) => {
    await solveGoQuestion(page);
    const topBar = page.getByRole('group', { name: '採点結果の操作' }).first();
    const next = topBar.getByRole('link', { name: '次の問題へ' });
    await expect(next).toBeVisible();
    await expect(next).toBeInViewport();

    await next.click();
    await expect(page).toHaveURL(/#\/q\/(?!go-001)/);
    await expect(page.getByTestId('diff-row').first()).toBeVisible();
  });

  test('キーボードだけで行を選び、根拠を付けて提出できる', async ({ page }) => {
    await openGoQuestion(page);
    const grid = page.getByRole('grid').first();
    await grid.focus();
    await page.keyboard.press('ArrowDown');
    await page.keyboard.press('Enter');

    const panel = page.locator('.editor-panel');
    await expect(panel).toBeVisible();
    await panel.getByTestId('pick-reason-r-f03-1').focus();
    await page.keyboard.press('Enter');
    await panel.getByRole('button', { name: '追加', exact: true }).focus();
    await page.keyboard.press('Enter');
    await expect(panel).toBeHidden();
    await expect(page.locator('.finding')).toHaveCount(1);

    const submit = page.getByRole('button', { name: '提出して採点する' });
    await submit.focus();
    await page.keyboard.press('Enter');
    await expect(page).toHaveURL(/#\/result\//);
  });

  test('モバイル幅でも結果上部の導線が見え、横に溢れない', async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await solveGoQuestion(page);
    const topBar = page.getByRole('group', { name: '採点結果の操作' }).first();
    await expect(topBar.getByRole('link', { name: '次の問題へ' })).toBeVisible();
    const overflow = await page.evaluate(
      () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
    );
    expect(overflow).toBeLessThanOrEqual(1);
  });

  test('視差効果を減らす設定では演出を止める', async ({ page }) => {
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await solveGoQuestion(page);
    const medal = page.locator('.rank-medal').first();
    await expect(medal).toBeVisible();
    const animationName = await medal.evaluate((element) => getComputedStyle(element).animationName);
    expect(animationName).toBe('none');
    await expect(
      page.getByRole('group', { name: '採点結果の操作' }).first().getByRole('link', { name: '次の問題へ' }),
    ).toBeVisible();
  });

  test('英語表示でも結果から次の問題へ進める', async ({ page }) => {
    await solveGoQuestion(page);
    await page.getByRole('button', { name: /表示言語を切り替える/ }).click();
    const topBar = page.getByRole('group', { name: 'Result actions' }).first();
    await expect(topBar.getByRole('link', { name: 'Next question' })).toBeVisible();
    await topBar.getByRole('link', { name: 'Next question' }).click();
    await expect(page).toHaveURL(/#\/q\//);
    await expect(page.locator('.app-nav').getByRole('link', { name: 'Questions' })).toBeVisible();
  });
});
