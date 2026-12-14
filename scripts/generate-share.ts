import { existsSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import type { Question } from '../src/domain/types.ts';

const SITE_URL = 'https://tonbiattack.github.io/review-rush/';
const QUESTION_ROOT = 'src/content/questions';
const DIST = 'dist';
const OG_DIR = join('public', 'og');

const LANGUAGE_LABEL: Record<Question['language'], string> = {
  go: 'Go',
  typescript: 'TypeScript',
  python: 'Python',
  java: 'Java',
  sql: 'SQL',
};

const DIFFICULTY_LABEL: Record<Question['difficulty'], string> = {
  beginner: '初級',
  intermediate: '中級',
  advanced: '上級',
};

function collectJsonFiles(dir: string): string[] {
  if (!existsSync(dir)) return [];
  const entries = readdirSync(dir, { withFileTypes: true });
  const files: string[] = [];
  for (const entry of entries) {
    const full = join(dir, entry.name);
    if (entry.isDirectory()) files.push(...collectJsonFiles(full));
    else if (entry.name.endsWith('.json')) files.push(full);
  }
  return files.sort();
}

function escapeHtml(value: string): string {
  return value
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#39;');
}

function shareUrl(questionId: string): string {
  return `${SITE_URL}q/${encodeURIComponent(questionId)}/`;
}

function sharePage(question: Question): string {
  const title = `${question.title.ja} — Review Rush`;
  const description = `コードレビュー練習問題「${question.title.ja}」（${LANGUAGE_LABEL[question.language]}・${DIFFICULTY_LABEL[question.difficulty]}）。差分を読んで欠陥やリスクを指摘してみよう。`;
  const url = shareUrl(question.id);
  const image = `${SITE_URL}og/${encodeURIComponent(question.id)}.jpg`;
  const target = `../../#/q/${encodeURIComponent(question.id)}`;
  return `<!doctype html>
<html lang="ja">
  <head>
    <meta charset="UTF-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1.0" />
    <title>${escapeHtml(title)}</title>
    <meta name="description" content="${escapeHtml(description)}" />
    <link rel="canonical" href="${escapeHtml(url)}" />
    <meta property="og:type" content="article" />
    <meta property="og:site_name" content="Review Rush" />
    <meta property="og:title" content="${escapeHtml(title)}" />
    <meta property="og:description" content="${escapeHtml(description)}" />
    <meta property="og:url" content="${escapeHtml(url)}" />
    <meta property="og:image" content="${escapeHtml(image)}" />
    <meta property="og:image:width" content="1200" />
    <meta property="og:image:height" content="630" />
    <meta property="og:locale" content="ja_JP" />
    <meta property="og:locale:alternate" content="en_US" />
    <meta name="twitter:card" content="summary_large_image" />
    <meta name="twitter:title" content="${escapeHtml(title)}" />
    <meta name="twitter:description" content="${escapeHtml(description)}" />
    <meta name="twitter:image" content="${escapeHtml(image)}" />
    <meta http-equiv="refresh" content="0; url=${escapeHtml(target)}" />
    <link rel="icon" type="image/svg+xml" href="../../icon.svg" />
    <script>location.replace(${JSON.stringify(target)});</script>
  </head>
  <body>
    <p><a href="${escapeHtml(target)}">問題ページへ移動する</a></p>
  </body>
</html>
`;
}

function sitemap(questions: Question[]): string {
  const urls = [
    `  <url>\n    <loc>${SITE_URL}</loc>\n    <changefreq>weekly</changefreq>\n    <priority>1.0</priority>\n  </url>`,
    ...questions.map(
      (question) =>
        `  <url>\n    <loc>${escapeHtml(shareUrl(question.id))}</loc>\n    <changefreq>monthly</changefreq>\n    <priority>0.6</priority>\n  </url>`,
    ),
  ];
  return `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${urls.join('\n')}\n</urlset>\n`;
}

function main() {
  if (!existsSync(join(DIST, 'index.html'))) {
    console.error('dist/index.html がありません。先に vite build を実行してください。');
    process.exit(1);
  }

  const questions: Question[] = [];
  for (const file of collectJsonFiles(QUESTION_ROOT)) {
    const parsed = JSON.parse(readFileSync(file, 'utf8')) as Question;
    if (!/^[a-z0-9-]+$/i.test(parsed.id)) {
      console.error(`問題 ID が URL に使えない形式です: ${parsed.id}`);
      process.exit(1);
    }
    questions.push(parsed);
  }
  questions.sort((a, b) => a.id.localeCompare(b.id));

  const missingImages = questions.filter(
    (question) => !existsSync(join(OG_DIR, `${question.id}.jpg`)),
  );
  if (missingImages.length > 0 || !existsSync(join(OG_DIR, 'home.jpg'))) {
    console.error(
      `OGP 画像が見つかりません（${missingImages.length} 件）。先に npm run share:images を実行してください。`,
    );
    process.exit(1);
  }

  for (const question of questions) {
    const dir = join(DIST, 'q', question.id);
    mkdirSync(dir, { recursive: true });
    writeFileSync(join(dir, 'index.html'), sharePage(question), 'utf8');
  }
  writeFileSync(join(DIST, 'sitemap.xml'), sitemap(questions), 'utf8');

  console.log(`共有ページ ${questions.length} 件と sitemap.xml を dist に生成しました。`);
}

main();
