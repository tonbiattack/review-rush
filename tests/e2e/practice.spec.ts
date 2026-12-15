import { expect, test } from '@playwright/test';
import { addFinding, openGoQuestion, solveGoQuestion } from './helpers';

test.describe('練習（レビュー→採点）', () => {
  test('初めての方へ解き方と用語集を開ける', async ({ page }) => {
    await openGoQuestion(page);
    const guide = page.locator('details.practice-guide');
    await expect(guide).toBeVisible();
    await expect(guide.locator('summary')).toHaveText('解き方と用語集（初めての方へ）');
    await guide.locator('summary').click();
    await expect(guide).toHaveAttribute('open', '');
    await expect(guide).toContainText('解き方');
    await expect(guide).toContainText('誤指摘');
  });

  test('行を選んで指摘を 1 件登録し、提出すると採点結果へ進む', async ({ page }) => {
    await openGoQuestion(page);
    await addFinding(page, 29);

    const finding = page.locator('.finding').first();
    await expect(finding).toContainText('service.go');
    await expect(finding.locator('.badge--sev-high')).toBeVisible();

    await page.getByRole('button', { name: '提出して採点する' }).click();
    await expect(page).toHaveURL(/#\/result\//);
    await expect(page.getByRole('heading', { level: 1, name: '採点結果' })).toBeVisible();
    await expect(page.getByText('得点')).toBeVisible();
    await expect(page.getByText('一致した指摘')).toBeVisible();
  });

  test('指摘の根拠を変更・削除できる', async ({ page }) => {
    await openGoQuestion(page);
    await addFinding(page, 29);

    const finding = page.locator('.finding').first();
    await expect(finding.locator('.badge--sev-high')).toBeVisible();

    const otherReason = finding.getByTestId('pick-reason-r-f03-2');
    await otherReason.click();
    await expect(otherReason).toHaveClass(/is-active/);

    await finding.getByRole('button', { name: '削除' }).click();
    await expect(page.locator('.finding')).toHaveCount(0);
  });

  test('正常コードは指摘 0 件で承認すると 100 点', async ({ page }) => {
    await page.goto('/#/q/ts-001');
    await expect(page.getByTestId('diff-row').first()).toBeVisible();

    await page.getByRole('button', { name: '指摘なしで承認' }).click();
    await expect(page).toHaveURL(/#\/result\//);
    await expect(page.locator('.score-hero__value')).toHaveText('100');
    await expect(page.getByText('この問題は正常なコードです。指摘 0 件が正解です。')).toBeVisible();
  });

  test('SQL の正常コードは指摘が無い理由と根拠を表示する', async ({ page }) => {
    await page.goto('/#/q/sql-014');
    await expect(page.getByTestId('diff-row').first()).toBeVisible();

    await page.getByRole('button', { name: '指摘なしで承認' }).click();
    await expect(page).toHaveURL(/#\/result\//);
    await expect(page.locator('.score-hero__value')).toHaveText('100');
    const cleanReview = page.locator('.clean-review');
    await expect(cleanReview).toBeVisible();
    await expect(cleanReview.getByRole('heading', { level: 3, name: 'なぜ指摘が無いか' })).toBeVisible();
    await expect(cleanReview).toContainText('owner_id IS NOT');
    await expect(cleanReview.getByRole('link')).toHaveCount(2);
    await expect(cleanReview.getByRole('link').first()).toHaveAttribute('href', /^https:\/\//);
  });

  test('選択なしで提出しようとすると確認が出る', async ({ page }) => {
    await openGoQuestion(page);
    await page.getByRole('button', { name: '提出して採点する' }).click();
    const dialog = page.getByRole('dialog');
    await expect(dialog).toBeVisible();
    await expect(dialog.getByText('指摘 0 件で提出します。よろしいですか。')).toBeVisible();
    await dialog.getByRole('button', { name: 'キャンセル' }).click();
    await expect(dialog).toBeHidden();
    await expect(page).toHaveURL(/#\/q\/go-001/);
    await expect(page.getByTestId('diff-row').first()).toBeVisible();
  });

  test('結果から一覧へ戻ると回答済みになる', async ({ page }) => {
    await solveGoQuestion(page);
    await page.getByRole('link', { name: '問題一覧へ' }).first().click();
    await expect(page).toHaveURL(/#\/?$/);
    const row = page.locator('.question-row').filter({ hasText: '注文確定と決済の整合性' });
    await expect(row.getByText('回答済み')).toBeVisible();
  });
});
