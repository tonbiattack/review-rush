import { expect, type Page } from '@playwright/test';

/**
 * 差分の指定行（新サイド）を選び、根拠（と任意の修正案）を選んで指摘を 1 件追加する。
 * 分類・重大度は根拠から自動で決まる。修正案を渡さない場合は「あとで選ぶ」のまま追加する。
 */
export async function addFinding(
  page: Page,
  line: number,
  values: { reason?: string; fix?: string } = {},
) {
  // 複数ファイルの問題では同じ行番号がファイルごとに現れるため、最初の該当行を使う。
  const row = page.locator(`[data-testid="diff-row"][data-new="${line}"]`).first();
  await expect(row).toBeVisible();
  await row.click();
  await page.getByRole('button', { name: 'この範囲に指摘を追加' }).click();

  const panel = page.locator('.editor-panel');
  await expect(panel).toBeVisible();
  // go-001 の 29 行目（f03）に対する正しい根拠の ID。選択肢 ID は教材の版で変わるため、ここで明示する。
  await panel.getByTestId(`pick-reason-${values.reason ?? 'r-f03-1'}`).click();
  if (values.fix) {
    await panel.getByTestId(`pick-fix-${values.fix}`).click();
  }
  await panel.getByRole('button', { name: '追加', exact: true }).click();
  await expect(panel).toBeHidden();
}

/** 差分の指定行（新サイド）を選んで指摘エディタを開く。 */
export async function openFindingEditor(page: Page, line: number) {
  const row = page.locator(`[data-testid="diff-row"][data-new="${line}"]`).first();
  await expect(row).toBeVisible();
  await row.click();
  await page.getByRole('button', { name: 'この範囲に指摘を追加' }).click();
  const panel = page.locator('.editor-panel');
  await expect(panel).toBeVisible();
  return panel;
}

/** 表示中の最初の追加行（新サイド）の行番号を返す。出題は毎回同じとは限らないため。 */
export async function firstNewLine(page: Page): Promise<number> {
  const row = page.locator('[data-testid="diff-row"][data-new]:not([data-new=""])').first();
  await expect(row).toBeVisible();
  return Number(await row.getAttribute('data-new'));
}

/**
 * 実務試験（模擬試験）で指摘候補のある問題まで進み、指摘エディタを開く。
 * 正常コード問題は根拠候補が無いため、その場合はキャンセルして次の問題へ移る。
 */
export async function openExamFindingEditor(page: Page, attempts = 5) {
  for (let i = 0; i < attempts; i++) {
    const panel = await openFindingEditor(page, await firstNewLine(page));
    if ((await panel.locator('[data-testid^="pick-reason-"]').count()) > 0) return panel;
    await panel.getByRole('button', { name: 'キャンセル' }).click();
    await expect(panel).toBeHidden();
    await page.getByRole('button', { name: '次の問題' }).click();
  }
  throw new Error('指摘候補のある問題が見つかりませんでした');
}

/**
 * 実務試験（模擬試験）で 1 件の指摘を登録する。
 * 分類・重大度・根拠・修正案をすべて独立に選び、選んだ ID を返す（候補は絞られない）。
 */
export async function addExamFinding(page: Page) {
  const panel = await openExamFindingEditor(page);
  const pick = async (prefix: string) => {
    const option = panel.locator(`[data-testid^="${prefix}"]`).first();
    const testId = (await option.getAttribute('data-testid')) ?? '';
    await option.click();
    return testId.slice(prefix.length);
  };
  const category = await pick('pick-category-');
  const severity = await pick('pick-severity-');
  const reason = await pick('pick-reason-');
  const fix = await pick('pick-fix-');
  await panel.getByRole('button', { name: '追加', exact: true }).click();
  await expect(panel).toBeHidden();
  return { category, severity, reason, fix };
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
