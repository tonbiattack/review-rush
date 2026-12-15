import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const OUTPUT = path.join(ROOT, 'docs', 'EXECUTION-VERIFICATION.md');

interface Question {
  id: string;
  language: string;
  difficulty: string;
  files: unknown[];
  findings: unknown[];
}

interface VerificationCase {
  questionId: string;
  language: string;
  kind: 'defect' | 'normal';
  description: string;
  dialect?: string;
  mutation?: unknown[];
}

interface Manifest {
  version: number;
  cases: VerificationCase[];
  manualNote?: string;
  timing?: { localSeconds?: number };
}

function walkFiles(dir: string): string[] {
  const result: string[] = [];
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) result.push(...walkFiles(full));
    else result.push(full);
  }
  return result;
}

function languageLabel(language: string): string {
  const labels: Record<string, string> = {
    go: 'Go',
    typescript: 'TypeScript',
    python: 'Python',
    java: 'Java',
    sql: 'SQL',
  };
  return labels[language] ?? language;
}

function difficultyLabel(difficulty: string): string {
  const labels: Record<string, string> = {
    beginner: '初級',
    intermediate: '中級',
    advanced: '上級',
  };
  return labels[difficulty] ?? difficulty;
}

function escapeCell(value: string): string {
  return value.replace(/\|/g, '\\|').replace(/\n/g, ' ');
}

function main(): void {
  const manifest = JSON.parse(
    fs.readFileSync(path.join(ROOT, 'verification', 'execution.json'), 'utf8'),
  ) as Manifest;
  const questions: Question[] = [];
  for (const file of walkFiles(path.join(ROOT, 'src', 'content', 'questions'))) {
    if (file.endsWith('.json')) questions.push(JSON.parse(fs.readFileSync(file, 'utf8')) as Question);
  }
  questions.sort((a, b) => a.id.localeCompare(b.id));

  const casesById = new Map(manifest.cases.map((item) => [item.questionId, item]));
  const timingLine = manifest.timing?.localSeconds
    ? `ローカル（Windows, Go 1.27 / Python 3.13 / JDK 21 / Node 26）での計測は約 ${manifest.timing.localSeconds} 秒。`
    : '実行時間はまだ計測していない。';

  const lines: string[] = [];
  lines.push('# 実行検証（Executable Verification）');
  lines.push('');
  lines.push(
    '> この文書は `npm run content:exec:report` で `verification/execution.json` と教材データから生成される。手で編集せず、manifest またはハーネスを更新して再生成すること。',
  );
  lines.push('');
  lines.push('## 目的');
  lines.push('');
  lines.push(
    'Review Rush の教材はコードレビュー問題であり、指摘の妥当性は文章だけでは検証できない。実行検証は、各言語の代表的な欠陥例・正常例について、教材の `after` コードを最小限のハーネスと一緒に隔離された一時ディレクトリでコンパイル・実行し、次を機械的に確認する。',
  );
  lines.push('');
  lines.push('- 欠陥例: 教材の `after` コードは失敗し、`patch` で組み立てた修正版は成功する。');
  lines.push('- 欠陥例: `mutation` で意図的に壊した修正版は失敗する（テストが空回りしていないことの確認）。');
  lines.push('- 正常例: 教材の `after` コードはそのまま成功する。');
  lines.push('');
  lines.push('## 実行方法');
  lines.push('');
  lines.push('必要なツール: Node.js 22 以上、Go 1.22 以上、Python 3.12 以上、JDK 21 以上（`sealed` / `record` / switch パターンを使うため）。SQL は Python 標準の `sqlite3` の `:memory:` データベースで実行し、方言は **SQLite** とする。');
  lines.push('');
  lines.push('```powershell');
  lines.push('$env:TEMP=(Join-Path $PWD ".tmpbuild"); $env:TMP=$env.TEMP');
  lines.push('npm run content:exec');
  lines.push('npm run content:exec:check');
  lines.push('```');
  lines.push('');
  lines.push(
    '各ケースは OS の一時ディレクトリに教材の `after` と `verification/cases/` の最小ハーネスをコピーして実行し、終了時に削除する。Go は `GOPROXY=off`・`GOSUMDB=off`・`GOTOOLCHAIN=local`・`CGO_ENABLED=0`、Python は `-B`（`__pycache__` を作らない）で動かす。外部ネットワーク・実サービス・DB サーバーへの依存はない。1 コマンドのタイムアウトは 120 秒で、失敗時は出力の末尾 30 行を表示する。',
  );
  lines.push('');
  lines.push('## 実行対象（代表例）');
  lines.push('');
  lines.push('| 問題ID | 言語 | 種別 | 検証内容 | after | 修正版 | 変異版 |');
  lines.push('| --- | --- | --- | --- | --- | --- | --- |');
  for (const item of manifest.cases) {
    const after = item.kind === 'defect' ? '失敗' : '成功';
    const fixed = item.kind === 'defect' ? '成功' : '—';
    const mutation = item.kind === 'defect' ? (item.mutation ? '失敗' : '未設定') : '—';
    lines.push(
      `| ${item.questionId} | ${languageLabel(item.language)} | ${item.kind === 'defect' ? '欠陥' : '正常'} | ${escapeCell(item.description)} | ${after} | ${fixed} | ${mutation} |`,
    );
  }
  lines.push('');
  lines.push('## 全教材カバレッジ');
  lines.push('');
  const languages = Array.from(new Set(questions.map((question) => question.language))).sort();
  lines.push('| 言語 | 実行検証あり | 手動確認のみ | 合計 | 実行率 |');
  lines.push('| --- | --- | --- | --- | --- |');
  for (const language of languages) {
    const list = questions.filter((question) => question.language === language);
    const executed = list.filter((question) => casesById.has(question.id)).length;
    const manual = list.length - executed;
    const rate = list.length === 0 ? 0 : Math.round((executed / list.length) * 100);
    lines.push(
      `| ${languageLabel(language)} | ${executed} | ${manual} | ${list.length} | ${rate}% |`,
    );
  }
  lines.push('');
  lines.push('| 問題ID | 言語 | 難易度 | 種別 | 指摘数 | 検証方式 | 備考 |');
  lines.push('| --- | --- | --- | --- | --- | --- | --- |');
  for (const question of questions) {
    const item = casesById.get(question.id);
    const isNormal = question.findings.length === 0;
    const type = isNormal ? '正常' : '欠陥';
    if (item) {
      lines.push(
        `| ${question.id} | ${languageLabel(question.language)} | ${difficultyLabel(question.difficulty)} | ${type} | ${question.findings.length} | 実行検証（CI） | ${escapeCell(item.description)} |`,
      );
    } else {
      lines.push(
        `| ${question.id} | ${languageLabel(question.language)} | ${difficultyLabel(question.difficulty)} | ${type} | ${question.findings.length} | 手動確認のみ | ${escapeCell(manifest.manualNote ?? '実行ハーネス未整備（#46 で代表例から段階導入）')} |`,
      );
    }
  }
  lines.push('');
  lines.push('## 未検証の理由と限界');
  lines.push('');
  lines.push(
    '- #46 は段階導入であり、実行ハーネスを持つ代表例だけが CI の実行検証を通る。それ以外の教材は「手動確認のみ」であり、この一覧で「検証済み」と誤読されないよう区別している。',
  );
  lines.push(
    '- SQL の正常例（sql-014〜sql-016）も CI で実行検証する。SQLite の標準ライブラリだけで動くようハーネスを書いており、PostgreSQL / MySQL の方言固有の挙動はスキーマ・前提で明示した教材側の情報に依る。',
  );
  lines.push(
    '- 実行検証は教材の `after`（レビュー対象コード）と修正例のテスト可能性を確認するもので、解説文・重大度・根拠 URL の妥当性は確認しない。それらは #47 の監査で扱う。',
  );
  lines.push('');
  lines.push('## CI での実行');
  lines.push('');
  lines.push(
    '- `.github/workflows/ci.yml` の `verify` ジョブで Go・Python・Java をセットアップし、`npm run content:exec` と `npm run content:exec:report -- --check` を実行する。意図的に壊した修正例が通ってしまえば `content:exec` が失敗し、一覧が教材や manifest とずれていれば `--check` が失敗する。',
  );
  lines.push(`- ${timingLine}`);
  lines.push('');
  lines.push('## 安全性・再現性');
  lines.push('');
  lines.push(
    '- 実行コードはリポジトリ内の教材と、レビュー済みの最小ハーネスに限る。一時ディレクトリは OS の一時領域に作り、終了時に削除する。',
  );
  lines.push(
    '- 依存は各言語の標準ライブラリのみ。バージョンは CI で Node 22・Go 1.22・Python 3.12・Temurin JDK 21 に固定し、ローカルの検証も同じ系統で行う。SQLite は Python 標準のものを使用する。',
  );
  lines.push(
    '- ハーネスや manifest の変更は通常のコードレビュー対象であり、テスト期待値の変更（`find` の一致数が 1 でない等）は実行エラーになる。',
  );
  lines.push('');

  const content = lines.join('\n');
  const args = process.argv.slice(2);
  if (args.includes('--check')) {
    if (!fs.existsSync(OUTPUT) || fs.readFileSync(OUTPUT, 'utf8') !== content) {
      console.error('docs/EXECUTION-VERIFICATION.md is out of date. Run: npm run content:exec:report');
      process.exit(1);
    }
    console.log('docs/EXECUTION-VERIFICATION.md is up to date.');
  } else {
    fs.mkdirSync(path.dirname(OUTPUT), { recursive: true });
    fs.writeFileSync(OUTPUT, content);
    console.log(`Wrote ${path.relative(ROOT, OUTPUT)}`);
  }
}

main();
