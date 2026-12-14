import { chromium } from '@playwright/test';
import { existsSync, mkdirSync, readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

const QUESTION_ROOT = 'src/content/questions';
const OUT_DIR = join('public', 'og');
const SITE_URL = 'https://tonbiattack.github.io/review-rush/';

const LANGUAGE_LABEL = {
  go: 'Go',
  typescript: 'TypeScript',
  python: 'Python',
  java: 'Java',
  sql: 'SQL',
};

const DIFFICULTY_LABEL = {
  beginner: '初級',
  intermediate: '中級',
  advanced: '上級',
};

function collectJsonFiles(dir) {
  if (!existsSync(dir)) return [];
  const entries = readdirSync(dir, { withFileTypes: true });
  const files = [];
  for (const entry of entries) {
    const full = join(dir, entry.name);
    if (entry.isDirectory()) files.push(...collectJsonFiles(full));
    else if (entry.name.endsWith('.json')) files.push(full);
  }
  return files.sort();
}

function escapeHtml(value) {
  return String(value)
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#39;');
}

const BASE_CSS = `
  * { box-sizing: border-box; }
  body {
    margin: 0;
    background: #0f1115;
    color: #e8ecf3;
    font-family: 'Yu Gothic UI', 'Yu Gothic', 'Meiryo', 'Noto Sans JP', 'Segoe UI', sans-serif;
  }
  .frame {
    width: 1200px;
    height: 630px;
    padding: 60px 72px;
    display: flex;
    flex-direction: column;
    background:
      radial-gradient(circle at 86% 12%, rgba(90, 169, 247, 0.24), transparent 46%),
      linear-gradient(135deg, #0f1115 0%, #151c28 55%, #0f1115 100%);
  }
  .brand {
    display: flex;
    align-items: center;
    gap: 14px;
    font-size: 28px;
    font-weight: 800;
    letter-spacing: 0.02em;
  }
  .brand-mark {
    width: 46px;
    height: 46px;
    border-radius: 12px;
    background: #5aa9f7;
    color: #08111d;
    display: flex;
    align-items: center;
    justify-content: center;
    font-family: ui-monospace, Consolas, monospace;
    font-size: 21px;
    font-weight: 800;
  }
  .eyebrow {
    margin-top: 50px;
    color: #8ec8ff;
    font-size: 30px;
    font-weight: 700;
  }
  .title {
    margin: 18px 0 0;
    font-size: 54px;
    line-height: 1.28;
    font-weight: 800;
    letter-spacing: 0.01em;
    max-height: 214px;
    overflow: hidden;
    display: -webkit-box;
    -webkit-line-clamp: 3;
    -webkit-box-orient: vertical;
  }
  .spacer { flex: 1; }
  .footer {
    display: flex;
    align-items: flex-end;
    justify-content: space-between;
    gap: 24px;
  }
  .chips { display: flex; gap: 12px; }
  .chip {
    padding: 10px 20px;
    border-radius: 999px;
    border: 1px solid rgba(255, 255, 255, 0.18);
    background: rgba(255, 255, 255, 0.06);
    font-size: 24px;
    font-weight: 600;
  }
  .chip--lang {
    background: #1d3550;
    border-color: #2f5580;
    color: #bfe0ff;
  }
  .url {
    font-family: ui-monospace, Consolas, monospace;
    font-size: 21px;
    color: #98a3b4;
    white-space: nowrap;
  }
`;

function questionHtml(question) {
  const lang = LANGUAGE_LABEL[question.language] ?? question.language;
  const difficulty = DIFFICULTY_LABEL[question.difficulty] ?? question.difficulty;
  return `<!doctype html>
<html lang="ja">
  <head>
    <meta charset="UTF-8" />
    <style>${BASE_CSS}</style>
  </head>
  <body>
    <div class="frame">
      <div class="brand"><span class="brand-mark">RR</span>Review Rush</div>
      <div class="eyebrow">この差分、バグはどこ？</div>
      <h1 class="title">${escapeHtml(question.title.ja)}</h1>
      <div class="spacer"></div>
      <div class="footer">
        <div class="chips">
          <span class="chip chip--lang">${escapeHtml(lang)}</span>
          <span class="chip">${escapeHtml(difficulty)}</span>
          <span class="chip">コードレビュー問題</span>
        </div>
        <div class="url">tonbiattack.github.io/review-rush</div>
      </div>
    </div>
  </body>
</html>`;
}

const HOME_HTML = `<!doctype html>
<html lang="ja">
  <head>
    <meta charset="UTF-8" />
    <style>${BASE_CSS}
      .home-title { margin-top: 44px; font-size: 68px; font-weight: 800; line-height: 1.25; }
      .home-sub { margin-top: 22px; font-size: 28px; color: #b9c6d8; line-height: 1.5; }
      .home-accent { color: #8ec8ff; }
    </style>
  </head>
  <body>
    <div class="frame">
      <div class="brand"><span class="brand-mark">RR</span>Review Rush</div>
      <div class="home-title">コードレビュー能力を<span class="home-accent">鍛える</span></div>
      <div class="home-sub">差分を読み、欠陥・リスク・改善点を指摘して採点される<br />無料の学習・模擬試験サイト</div>
      <div class="spacer"></div>
      <div class="footer">
        <div class="chips">
          <span class="chip chip--lang">練習</span>
          <span class="chip">模擬試験</span>
          <span class="chip">能力診断</span>
        </div>
        <div class="url">tonbiattack.github.io/review-rush</div>
      </div>
    </div>
  </body>
</html>`;

async function main() {
  const questions = collectJsonFiles(QUESTION_ROOT).map((file) =>
    JSON.parse(readFileSync(file, 'utf8')),
  );
  questions.sort((a, b) => a.id.localeCompare(b.id));

  mkdirSync(OUT_DIR, { recursive: true });
  const browser = await chromium.launch();
  try {
    const page = await browser.newPage({
      viewport: { width: 1200, height: 630 },
      deviceScaleFactor: 1,
    });
    for (const question of questions) {
      await page.setContent(questionHtml(question), { waitUntil: 'load' });
      await page.screenshot({
        path: join(OUT_DIR, `${question.id}.jpg`),
        type: 'jpeg',
        quality: 82,
      });
    }
    await page.setContent(HOME_HTML, { waitUntil: 'load' });
    await page.screenshot({ path: join(OUT_DIR, 'home.jpg'), type: 'jpeg', quality: 82 });
  } finally {
    await browser.close();
  }
  console.log(`OGP 画像 ${questions.length + 1} 件を ${OUT_DIR} に生成しました。`);
}

await main();
