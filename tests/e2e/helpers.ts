import { expect, type Page } from '@playwright/test';

/**
 * 差分の指定行（新サイド）を選び、分類・重大度・根拠（と任意の修正案）を選んで指摘を 1 件追加する。
 * 修正案を渡さない場合は「あとで選ぶ」のまま追加する。
 */
export async function addFinding(
  page: Page,
  line: number,
  values: { category?: string; severity?: string; reason?: string; fix?: string } = {},
) {
  const row = page.locator(`[data-testid="diff-row"][data-new="${line}"]`);
  await expect(row).toBeVisible();
  await row.click();
  await page.getByRole('button', { name: 'この範囲に指摘を追加' }).click();

  const panel = page.locator('.editor-panel');
  await expect(panel).toBeVisible();
  await panel.getByTestId(`pick-category-${values.category ?? 'database'}`).click();
  await panel.getByTestId(`pick-severity-${values.severity ?? 'high'}`).click();
  await panel.getByTestId(`pick-reason-${values.reason ?? 'no-compensation'}`).click();
  if (values.fix) {
    await panel.getByTestId(`pick-fix-${values.fix}`).click();
  }
  await panel.getByRole('button', { name: '追加', exact: true }).click();
  await expect(panel).toBeHidden();
}

/** 確認ダイアログの確定ボタンを押す。 */
export async function confirm(page: Page) {
  const dialog = page.getByRole('dialog');
  await expect(dialog).toBeVisible();
  await dialog.getByRole('button', { name: 'はい' }).click();
  await expect(dialog).toBeHidden();
}

export async function openGoQuestion(page: Page) {
  await page.goto('/#/q/go-001');
  await expect(page.getByTestId('diff-row').first()).toBeVisible();
}

/** go-001 の 29 行目（課金がトランザクション外）に正しい指摘を 1 件入れ、提出して結果ページへ遷移する。 */
export async function solveGoQuestion(page: Page) {
  await openGoQuestion(page);
  await addFinding(page, 29);
  await expect(page.locator('.finding')).toHaveCount(1);
  await page.getByRole('button', { name: '提出して採点する' }).click();
  await expect(page).toHaveURL(/#\/result\//);
  await expect(page.getByRole('heading', { level: 1, name: '採点結果' })).toBeVisible();
}
