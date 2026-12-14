import { describe, expect, it } from 'vitest';
import { validateQuestions } from '../../src/content/validate';
import type { Question } from '../../src/domain/types';

const modules = import.meta.glob('../../src/content/questions/**/*.json', {
  eager: true,
  import: 'default',
}) as Record<string, Question>;
const questions = Object.values(modules);

/** スキーマを満たす実教材の複製。合成テストのベースに使う。 */
function makeBase(): Question {
  const source = questions.find((q) => q.findings.length > 0 && q.findings[0].reasonOptions.length >= 3);
  if (!source) throw new Error('base question not found');
  return structuredClone(source);
}

describe('教材データ', () => {
  it('全問題が検証をエラーなしで通過する', () => {
    const report = validateQuestions(questions);
    expect(report.issues.filter((issue) => issue.level === 'error')).toEqual([]);
    expect(report.errorCount).toBe(0);
  });

  it('105 問・108 指摘で、正常コードが 20% 以上ある', () => {
    const findings = questions.reduce((sum, q) => sum + q.findings.length, 0);
    const normal = questions.filter((q) => q.findings.length === 0).length;
    expect(questions.length).toBe(105);
    expect(findings).toBe(108);
    expect(normal / questions.length).toBeGreaterThanOrEqual(0.2);
  });

  it('問題タイトルがすべて一意である', () => {
    const ja = new Set(questions.map((q) => q.title.ja.trim().replace(/\s+/g, ' ').toLowerCase()));
    const en = new Set(questions.map((q) => q.title.en.trim().replace(/\s+/g, ' ').toLowerCase()));
    expect(ja.size).toBe(questions.length);
    expect(en.size).toBe(questions.length);
  });

  it('重複概念だった 4 問が別のテーマに置き換わっている', () => {
    const byId = new Map(questions.map((q) => [q.id, q]));
    expect(byId.get('sec-005')?.title.ja).toContain('CORS');
    expect(byId.get('test-005')?.title.ja).toContain('例外が投げられなくても通る');
    expect(byId.get('db-009')?.title.ja).toContain('rows.Err');
    expect(byId.get('perf-008')?.title.ja).toContain('Mutex');
  });
});

describe('validateQuestions の意味的チェック', () => {
  it('同一タイトルをエラーにする', () => {
    const a = makeBase();
    const b = makeBase();
    a.id = 'aa-001';
    b.id = 'bb-001';
    b.title = { ...a.title };
    const report = validateQuestions([a, b]);
    expect(report.issues.some((issue) => issue.code === 'duplicate-title' && issue.level === 'error')).toBe(true);
  });

  it('同じ指摘内の選択肢文言の重複をエラーにする', () => {
    const base = makeBase();
    const finding = base.findings[0];
    finding.reasonOptions[1].text = { ...finding.reasonOptions[0].text };
    const report = validateQuestions([base]);
    expect(report.issues.some((issue) => issue.code === 'duplicate-option-text')).toBe(true);
  });

  it('正解を明示する選択肢文言をエラーにする', () => {
    const base = makeBase();
    base.findings[0].reasonOptions[0].text.ja = 'これが正解です';
    const report = validateQuestions([base]);
    expect(report.issues.some((issue) => issue.code === 'leaky-option-text')).toBe(true);
  });

  it('日英が同一の未翻訳 context を警告する', () => {
    const base = makeBase();
    base.context = { ja: 'This context is not translated', en: 'This context is not translated' };
    const report = validateQuestions([base]);
    expect(report.issues.some((issue) => issue.code === 'untranslated-context' && issue.level === 'warning')).toBe(true);
  });

  it('同じコードの複数問題を警告する', () => {
    const a = makeBase();
    const b = makeBase();
    a.id = 'aa-001';
    b.id = 'bb-001';
    b.title = { ja: '別の問題', en: 'Another question' };
    const report = validateQuestions([a, b]);
    expect(report.issues.some((issue) => issue.code === 'duplicate-code' && issue.level === 'warning')).toBe(true);
  });
});
