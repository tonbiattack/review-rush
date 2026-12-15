import AxeBuilder from '@axe-core/playwright';
import { expect, test } from '@playwright/test';
import { solveGoQuestion } from './helpers';

async function expectNoCriticalViolations(page: import('@playwright/test').Page) {
  const results = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa']).analyze();
  const critical = results.violations.filter(
    (violation) => violation.impact === 'critical' || violation.impact === 'serious',
  );
  expect(
    critical.map((violation) => `${violation.id}: ${violation.nodes.map((node) => node.target.join(' ')).join(', ')}`),
  ).toEqual([]);
}

test.describe('アクセシビリティ（axe）', () => {
  test('問題一覧', async ({ page }) => {
    await page.goto('/');
    await expect(page.getByRole('heading', { level: 1, name: '問題一覧' })).toBeVisible();
    await expectNoCriticalViolations(page);
  });

  test('練習ページ', async ({ page }) => {
    await page.goto('/#/q/go-001');
    await expect(page.getByTestId('diff-row').first()).toBeVisible();
    await expectNoCriticalViolations(page);
  });

  test('採点結果', async ({ page }) => {
    await solveGoQuestion(page);
    await expectNoCriticalViolations(page);
  });

  test('模擬試験の開始画面', async ({ page }) => {
    await page.goto('/#/exam');
    await expect(page.getByRole('heading', { level: 1, name: '模擬試験' })).toBeVisible();
    await expectNoCriticalViolations(page);
  });

  test('履歴・診断（空）', async ({ page }) => {
    await page.goto('/#/history');
    await expect(page.getByRole('heading', { level: 1, name: '履歴・能力診断' })).toBeVisible();
    await expectNoCriticalViolations(page);
  });

  test('履歴・診断（学習の継続を表示）', async ({ page }) => {
    await solveGoQuestion(page);
    await page.goto('/#/history');
    await expect(page.locator('.streak')).toBeVisible();
    await expectNoCriticalViolations(page);
  });
});
