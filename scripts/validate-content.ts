import { readdirSync, readFileSync, existsSync } from 'node:fs';
import { join, relative } from 'node:path';
import {
  type ValidationIssue,
  validateQuestions,
} from '../src/content/validate.ts';
import type { Question } from '../src/domain/types.ts';

const root = 'src/content/questions';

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

function loadQuestions(): { questions: unknown[]; parseErrors: ValidationIssue[] } {
  const parseErrors: ValidationIssue[] = [];
  const questions: unknown[] = [];
  for (const file of collectJsonFiles(root)) {
    const text = readFileSync(file, 'utf8');
    try {
      questions.push(JSON.parse(text));
    } catch (error) {
      parseErrors.push({
        level: 'error',
        code: 'json-parse',
        questionId: relative(root, file),
        message: `JSON を解析できない: ${(error as Error).message}`,
      });
    }
  }
  return { questions, parseErrors };
}

const minNormalArg = process.argv.find((arg) => arg.startsWith('--min-normal='));
const minNormalRatio = minNormalArg ? Number(minNormalArg.split('=')[1]) : 0.2;

const { questions: raw, parseErrors } = loadQuestions();
const report = validateQuestions(raw, { minNormalRatio });
const all = [...report.issues, ...parseErrors];
const errors = all.filter((i) => i.level === 'error');
const warnings = all.filter((i) => i.level === 'warning');

const questions = raw as Question[];
console.log(`Review Rush 教材検証: ${report.questionCount} 問 / ${relative(process.cwd(), root)}`);
console.log(
  `  指摘 ${questions.reduce((n, q) => n + q.findings.length, 0)} 件、正常コード ${
    questions.filter((q) => q.findings.length === 0).length
  } 問`,
);

if (warnings.length > 0) {
  console.log(`\n警告 ${warnings.length} 件:`);
  for (const warning of warnings) {
    console.log(`  [warn] ${warning.questionId ?? '-'} ${warning.code}: ${warning.message}`);
  }
}

if (errors.length > 0) {
  console.log(`\nエラー ${errors.length} 件:`);
  for (const error of errors) {
    console.log(`  [error] ${error.questionId ?? '-'} ${error.code}: ${error.message}`);
  }
  console.log('\n教材検証に失敗しました。');
  process.exit(1);
}

console.log('\n教材検証に成功しました。');
