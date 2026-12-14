import { expect, test } from '@playwright/test';

async function startExam(page: import('@playwright/test').Page) {
  await page.goto('/#/exam');
  await page.getByRole('checkbox', { name: 'Go' }).check();
  await page.getByRole('checkbox', { name: '初級' }).check();
  await page.getByRole('spinbutton').first().fill('2');
  await page.getByRole('button', { name: '試験を開始' }).click();
  await expect(page.getByRole('timer')).toBeVisible();
}

test.describe('模擬試験', () => {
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
});
