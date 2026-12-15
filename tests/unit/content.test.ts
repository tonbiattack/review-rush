import { describe, expect, it } from 'vitest';
import { validateQuestionSemantics, validateQuestions } from '../../src/content/validate';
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

  it('123 問・139 指摘で、正常コードが 20% 以上ある', () => {
    const findings = questions.reduce((sum, q) => sum + q.findings.length, 0);
    const normal = questions.filter((q) => q.findings.length === 0).length;
    expect(questions.length).toBe(123);
    expect(findings).toBe(139);
    expect(normal / questions.length).toBeGreaterThanOrEqual(0.2);
  });

  it('言語別の正常コード比率を集計でき、SQL にも正常例がある', () => {
    const languages = [...new Set(questions.map((q) => q.language))].sort();
    const stats = languages.map((language) => {
      const total = questions.filter((q) => q.language === language).length;
      const normal = questions.filter(
        (q) => q.language === language && q.findings.length === 0,
      ).length;
      return { language, total, normal, ratio: normal / total };
    });
    for (const item of stats) {
      expect(item.ratio, `${item.language} に正常例がない`).toBeGreaterThan(0);
    }
    const sql = stats.find((item) => item.language === 'sql');
    expect(sql?.normal).toBeGreaterThanOrEqual(6);
  });

  it('SQL の正常例 3 問が日英の解説と根拠を持つ', () => {
    for (const id of ['sql-014', 'sql-015', 'sql-016']) {
      const question = questions.find((q) => q.id === id);
      expect(question, `${id} が存在しない`).toBeDefined();
      expect(question?.findings).toEqual([]);
      expect(question?.cleanReview?.explanation.ja.trim()).not.toBe('');
      expect(question?.cleanReview?.explanation.en.trim()).not.toBe('');
      expect(question?.cleanReview?.references.length).toBeGreaterThanOrEqual(1);
      for (const reference of question?.cleanReview?.references ?? []) {
        expect(reference.url).toMatch(/^https:\/\//);
        expect(reference.title.ja.trim()).not.toBe('');
        expect(reference.title.en.trim()).not.toBe('');
      }
    }
  });

  it('問題タイトルがすべて一意である', () => {
    const ja = new Set(questions.map((q) => q.title.ja.trim().replace(/\s+/g, ' ').toLowerCase()));
    const en = new Set(questions.map((q) => q.title.en.trim().replace(/\s+/g, ' ').toLowerCase()));
    expect(ja.size).toBe(questions.length);
    expect(en.size).toBe(questions.length);
  });

  it('重複概念だった 4 問が別のテーマに置き換わっている', () => {
    const byId = new Map(questions.map((q) => [q.id, q]));
    expect(byId.get('sec-005')?.findings[0]?.title.ja).toContain('Origin');
    expect(byId.get('test-005')?.findings[0]?.title.ja).toContain('catch');
    expect(byId.get('db-009')?.findings[0]?.title.ja).toContain('rows.Err');
    expect(byId.get('perf-008')?.findings[0]?.title.ja).toContain('Mutex');
  });

  it('複数ファイル・複数正解・正常な差分を含む問題がある', () => {
    const multiFile = questions.filter((q) => q.files.length > 1);
    expect(multiFile.length).toBeGreaterThanOrEqual(3);
    expect(multiFile.some((q) => q.files.some((file) => !q.findings.some((f) => f.anchors.some((a) => a.file === file.id))))).toBe(
      true,
    );
    const multipleFixes = questions.filter((q) =>
      q.findings.some((f) => (f.acceptedFixIds?.length ?? 0) > 1),
    );
    expect(multipleFixes.length).toBeGreaterThanOrEqual(3);
  });

  it('正解の選択肢位置が先頭に固定されていない', () => {
    let total = 0;
    let first = 0;
    for (const q of questions) {
      for (const f of q.findings) {
        total += 1;
        if (f.reasonOptions[0]?.id === f.correctReasonId) first += 1;
        if (f.fixOptions[0]?.id === f.correctFixId) first += 1;
      }
    }
    expect(first).toBeLessThan(total * 2 * 0.6);
  });

  it('初心者・中級者・上級者の代表問題がそれぞれ存在する', () => {
    for (const level of ['beginner', 'intermediate', 'advanced'] as const) {
      const count = questions.filter((q) => q.difficulty === level).length;
      expect(count).toBeGreaterThan(0);
    }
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

  it('正解や欠陥を示すタイトル・タグ・選択肢 ID をエラーにする', () => {
    const base = makeBase();
    const finding = base.findings[0];
    const withLeakyTitle = structuredClone(base);
    withLeakyTitle.title = { ja: '正解のないコード', en: 'Code without a correct answer' };
    expect(validateQuestions([withLeakyTitle]).issues.some((i) => i.code === 'leaky-title')).toBe(true);

    const withLeakyTag = structuredClone(base);
    withLeakyTag.tags = ['normal'];
    expect(validateQuestions([withLeakyTag]).issues.some((i) => i.code === 'leaky-tag')).toBe(true);

    const withLeakyId = structuredClone(base);
    const leakyFinding = withLeakyId.findings[0];
    leakyFinding.reasonOptions[0].id = 'r-correct';
    if (leakyFinding.correctReasonId === finding.reasonOptions[0].id) leakyFinding.correctReasonId = 'r-correct';
    expect(validateQuestions([withLeakyId]).issues.some((i) => i.code === 'leaky-option-id')).toBe(true);
  });

  it('問題をまたいで同じ選択肢 ID を使う finding をエラーにする', () => {
    const base = makeBase();
    if (base.findings.length < 2) {
      base.findings.push(structuredClone(base.findings[0]));
      base.findings[1].id = 'f02';
      base.findings[1].anchors = [{ file: base.files[0].id, side: 'file' }];
    }
    const duplicate = structuredClone(base.findings[0].reasonOptions[0]);
    const second = base.findings[1];
    second.reasonOptions[0] = duplicate;
    second.correctReasonId = duplicate.id;
    const report = validateQuestions([base]);
    expect(report.issues.some((i) => i.code === 'duplicate-option-id-in-question')).toBe(true);
  });

  it('acceptedReasonIds / acceptedFixIds の不正（空・正解欠落・重複・存在しない ID）をエラーにする', () => {
    const base = makeBase();
    const finding = base.findings[0];
    finding.acceptedFixIds = [];
    expect(validateQuestions([base]).issues.some((i) => i.code === 'accepted-fix-empty')).toBe(true);

    const missing = structuredClone(base);
    const other = missing.findings[0].fixOptions.find((o) => o.id !== missing.findings[0].correctFixId);
    if (other) {
      missing.findings[0].acceptedFixIds = [other.id];
      expect(validateQuestions([missing]).issues.some((i) => i.code === 'accepted-fix-missing-correct')).toBe(true);
    }

    const unknown = structuredClone(base);
    unknown.findings[0].acceptedFixIds = [unknown.findings[0].correctFixId, 'missing-fix'];
    expect(validateQuestions([unknown]).issues.some((i) => i.code === 'accepted-fix-unknown')).toBe(true);

    const dup = structuredClone(base);
    dup.findings[0].acceptedFixIds = [dup.findings[0].correctFixId, dup.findings[0].correctFixId];
    expect(validateQuestions([dup]).issues.some((i) => i.code === 'accepted-fix-duplicate')).toBe(true);

    const reason = structuredClone(base);
    reason.findings[0].acceptedReasonIds = [reason.findings[0].correctReasonId, 'missing-reason'];
    expect(validateQuestions([reason]).issues.some((i) => i.code === 'accepted-reason-unknown')).toBe(true);
  });

  it('references の欠落・非 HTTPS・URL 重複をエラーにする', () => {
    const missing = makeBase();
    missing.findings[0].references = [];
    expect(validateQuestions([missing]).issues.some((i) => i.code === 'schema')).toBe(true);
    expect(validateQuestionSemantics(missing).some((i) => i.code === 'missing-references')).toBe(true);

    const insecure = makeBase();
    insecure.findings[0].references[0].url = 'http://example.com/reference';
    expect(
      validateQuestionSemantics(insecure).some((i) => i.code === 'invalid-reference-url'),
    ).toBe(true);

    const duplicate = makeBase();
    duplicate.findings[0].references = [
      duplicate.findings[0].references[0],
      { ...duplicate.findings[0].references[0] },
    ];
    expect(
      validateQuestionSemantics(duplicate).some((i) => i.code === 'duplicate-reference-url'),
    ).toBe(true);
  });

  it('acceptedSeverities の不正をエラーにする', () => {
    const missing = makeBase();
    const finding = missing.findings[0];
    const otherSeverity = finding.severity === 'low' ? 'critical' : 'low';
    finding.acceptedSeverities = [otherSeverity as typeof finding.severity];
    expect(
      validateQuestions([missing]).issues.some((i) => i.code === 'accepted-severity-missing-correct'),
    ).toBe(true);

    const duplicate = makeBase();
    duplicate.findings[0].acceptedSeverities = [
      duplicate.findings[0].severity,
      duplicate.findings[0].severity,
    ];
    expect(
      validateQuestions([duplicate]).issues.some((i) => i.code === 'schema' && i.level === 'error'),
    ).toBe(true);
    expect(
      validateQuestionSemantics(duplicate).some((i) => i.code === 'accepted-severity-duplicate'),
    ).toBe(true);
  });

  it('acceptedFindings の不正をエラーにする', () => {    const clean = questions.find((q) => q.findings.length === 0);
    if (!clean) throw new Error('clean question not found');
    const cleanWithAlt = structuredClone(clean);
    cleanWithAlt.acceptedFindings = [
      {
        id: 'alt01',
        title: { ja: '別解', en: 'Alternative' },
        note: { ja: '説明', en: 'Note' },
        categories: ['business-logic'],
        severity: 'medium',
        anchors: [{ file: clean.files[0].id, side: 'file' }],
        weight: 0.5,
      },
    ];
    expect(validateQuestions([cleanWithAlt]).issues.some((i) => i.code === 'accepted-finding-on-clean')).toBe(
      true,
    );

    const base = makeBase();
    const alt = {
      title: { ja: '別解', en: 'Alternative' },
      note: { ja: '説明', en: 'Note' },
      categories: ['business-logic' as const],
      severity: 'medium' as const,
      anchors: [{ file: base.files[0].id, side: 'new' as const, start: 10, end: 12 }],
      weight: 0.5,
    };
    const duplicateIds = makeBase();
    duplicateIds.acceptedFindings = [
      { ...alt, id: 'alt01' },
      { ...alt, id: 'alt01' },
    ];
    expect(
      validateQuestions([duplicateIds]).issues.some((i) => i.code === 'duplicate-accepted-finding-id'),
    ).toBe(true);

    const badWeight = makeBase();
    badWeight.acceptedFindings = [{ ...alt, id: 'alt01', weight: 0 }];
    expect(
      validateQuestionSemantics(badWeight).some((i) => i.code === 'accepted-finding-weight'),
    ).toBe(true);

    const emptyCategory = makeBase();
    emptyCategory.acceptedFindings = [{ ...alt, id: 'alt01', categories: [] }];
    expect(
      validateQuestionSemantics(emptyCategory).some((i) => i.code === 'accepted-finding-empty-category'),
    ).toBe(true);

    const emptyText = makeBase();
    emptyText.acceptedFindings = [{ ...alt, id: 'alt01', title: { ja: '', en: 'Alternative' } }];
    expect(
      validateQuestionSemantics(emptyText).some((i) => i.code === 'empty-accepted-finding'),
    ).toBe(true);
  });

  it('cleanReview を指摘のある問題に付けるとエラー、空や非 HTTPS の根拠も検出する', () => {
    const defect = makeBase();
    defect.cleanReview = {
      explanation: { ja: '説明', en: 'Explanation' },
      references: [{ title: { ja: '参考', en: 'Reference' }, url: 'https://example.com/doc' }],
    };
    expect(
      validateQuestionSemantics(defect).some((i) => i.code === 'clean-review-on-defect'),
    ).toBe(true);

    const clean = questions.find((q) => q.findings.length === 0);
    if (!clean) throw new Error('clean question not found');
    const emptyExplanation = structuredClone(clean);
    emptyExplanation.cleanReview = {
      explanation: { ja: '', en: 'Explanation' },
      references: [{ title: { ja: '参考', en: 'Reference' }, url: 'https://example.com/doc' }],
    };
    expect(
      validateQuestionSemantics(emptyExplanation).some((i) => i.code === 'empty-clean-review'),
    ).toBe(true);

    const insecure = structuredClone(clean);
    insecure.cleanReview = {
      explanation: { ja: '説明', en: 'Explanation' },
      references: [{ title: { ja: '参考', en: 'Reference' }, url: 'http://example.com/doc' }],
    };
    expect(
      validateQuestionSemantics(insecure).some((i) => i.code === 'invalid-clean-reference-url'),
    ).toBe(true);
  });
});
