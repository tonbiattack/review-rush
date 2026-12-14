import { expect, test } from '@playwright/test';
import { addExamFinding, openExamFindingEditor } from './helpers';

async function startExam(page: import('@playwright/test').Page, count = 2) {
  await page.goto('/#/exam');
  await page.getByRole('checkbox', { name: 'Go' }).check();
  await page.getByRole('checkbox', { name: '初級' }).check();
  await page.getByRole('spinbutton').first().fill(String(count));
  await page.getByRole('button', { name: '試験を開始' }).click();
  await expect(page.getByRole('timer')).toBeVisible();
}

test.describe('模擬試験', () => {
  test('難易度で出題対象を絞り込める', async ({ page }) => {
    await page.goto('/#/exam');
    const group = page.getByRole('group', { name: '難易度' });
    await expect(group).toBeVisible();
    for (const name of ['初級', '中級', '上級']) {
      await expect(group.getByRole('checkbox', { name })).toBeChecked();
    }
    const available = page.locator('.exam-setup > p.muted.small').first();
    const before = await available.textContent();
    await group.getByRole('checkbox', { name: '上級' }).uncheck();
    await expect(available).not.toHaveText(before ?? '');
  });

  test('開始→回答→提出→結果の流れ', async ({ page }) => {
    await page.goto('/#/exam');
    await expect(page.getByRole('heading', { level: 1, name: '模擬試験' })).toBeVisible();

    await page.getByRole('checkbox', { name: 'Go' }).check();
    await page.getByRole('checkbox', { name: '初級' }).check();
    await page.getByRole('spinbutton').first().fill('2');
    await page.getByRole('button', { name: '試験を開始' }).click();
    await expect(page.getByText('1 / 2 問')).toBeVisible();
    await expect(page.getByRole('timer')).toBeVisible();

    // 1 問目: 決定論的に go-001 が来るよう Go・初級 2 問のうち先頭を指摘なしで承認
    await page.getByRole('button', { name: '指摘なしで承認' }).click();
    await page.getByRole('button', { name: '次の問題' }).click();
    await expect(page.getByText('2 / 2 問')).toBeVisible();

    await page.getByRole('button', { name: '答案を提出' }).click();
    const dialog = page.getByRole('dialog');
    await expect(dialog).toBeVisible();
    await dialog.getByRole('button', { name: '答案を提出' }).click();

    await expect(page.getByRole('heading', { level: 1, name: '採点結果' })).toBeVisible();
    await expect(page.locator('.score-hero__value')).toBeVisible();
    await expect(page.getByText('問題数: 2')).toBeVisible();
  });

  test('中断すると保存され、同じ試験を再開できる', async ({ page }) => {
    await startExam(page);

    await page.getByRole('button', { name: '試験を中断する' }).click();
    await page.getByRole('dialog').getByRole('button', { name: '確定' }).click();
    await expect(page).toHaveURL(/#\/$/);

    await page.goto('/#/exam');
    await expect(page.getByRole('timer')).toBeVisible();
    await expect(page.getByText('1 / 2 問')).toBeVisible();
  });

  test('再読み込みしても同じ試験と回答が残る', async ({ page }) => {
    await startExam(page);

    await page.getByRole('button', { name: '指摘なしで承認' }).click();
    await expect(page.locator('.navigator__item.is-answered')).toHaveCount(1);

    await page.reload();
    await expect(page.getByRole('timer')).toBeVisible();
    await expect(page.locator('.navigator__item.is-answered')).toHaveCount(1);
  });

  test('実務試験の指摘は分類・重大度・根拠・修正案を独立に選び、候補は絞られない', async ({ page }) => {
    // Go・初級は 12 問中 4 問が正常コード。5 問出題すれば必ず指摘候補のある問題が含まれる。
    await startExam(page, 5);
    const panel = await openExamFindingEditor(page);

    // 候補は全分類 9 種・全重大度 4 段階。修正案の「あとで選ぶ」は無い（必須）。
    await expect(panel.locator('[data-testid^="pick-category-"]')).toHaveCount(9);
    await expect(panel.locator('[data-testid^="pick-severity-"]')).toHaveCount(4);
    await expect(panel.getByTestId('pick-fix-none')).toHaveCount(0);

    const addButton = panel.getByRole('button', { name: '追加', exact: true });
    await panel.locator('[data-testid^="pick-category-"]').first().click();
    await panel.locator('[data-testid^="pick-severity-"]').first().click();
    await panel.locator('[data-testid^="pick-reason-"]').first().click();
    // 修正案を選ぶまで追加できない。
    await expect(addButton).toBeDisabled();
    await panel.locator('[data-testid^="pick-fix-"]').first().click();
    await expect(addButton).toBeEnabled();
    await addButton.click();
    await expect(panel).toBeHidden();
    await expect(page.locator('.finding')).toHaveCount(1);
  });

  test('実務試験は 4 項目がそろわない指摘があるまま提出できない', async ({ page }) => {
    await startExam(page, 5);
    await addExamFinding(page);

    // 旧形式（回答者選択の一部が空）の中断セッションを再現する。
    await page.evaluate(() => {
      const raw = localStorage.getItem('rr:exam:v1');
      if (!raw) return;
      const session = JSON.parse(raw);
      for (const answer of session.answers ?? []) {
        for (const finding of answer.findings ?? []) finding.fixId = '';
      }
      localStorage.setItem('rr:exam:v1', JSON.stringify(session));
    });
    await page.reload();
    await expect(page.getByRole('timer')).toBeVisible();

    await page.getByRole('button', { name: '答案を提出' }).click();
    await expect(
      page.getByText('未完成の指摘があります。分類・重大度・根拠・修正案をすべて選んでください。'),
    ).toBeVisible();
    await expect(page.getByRole('dialog')).toHaveCount(0);
  });

  test('実務試験の公式答案は schemaVersion 2 と exam の採点バージョンを保存する', async ({ page }) => {
    await startExam(page, 5);
    const picked = await addExamFinding(page);
    await page.getByRole('button', { name: '答案を提出' }).click();
    const dialog = page.getByRole('dialog');
    await expect(dialog).toBeVisible();
    await dialog.getByRole('button', { name: '答案を提出' }).click();
    await expect(page).toHaveURL(/#\/result\//);

    const attempt = await page.evaluate(() => {
      const raw = localStorage.getItem('rr:attempts:v1');
      const list = raw ? JSON.parse(raw) : [];
      return list[0];
    });
    expect(attempt.mode).toBe('exam');
    expect(attempt.schemaVersion).toBe(2);
    expect(attempt.scoringVersion).toBe('4.0.0-exam');
    const result = attempt.results.find(
      (r: { answer: { findings: unknown[] } }) => r.answer.findings.length > 0,
    );
    expect(result).toBeDefined();
    const finding = result.answer.findings[0];
    expect(finding.category).toBe(picked.category);
    expect(finding.severity).toBe(picked.severity);
    expect(finding.reasonId).toBe(picked.reason);
    expect(finding.fixId).toBe(picked.fix);
  });
});
