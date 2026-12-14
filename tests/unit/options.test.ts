import { describe, expect, it } from 'vitest';
import {
  categoryChoices,
  collectOptions,
  findingForReason,
  optionText,
  severityChoices,
} from '../../src/features/review/options';
import { makeFinding, makeQuestion } from './fixtures';

const question = makeQuestion({
  findings: [
    makeFinding({
      id: 'f1',
      reasonOptions: [
        { id: 'r1', text: { ja: '理由B', en: 'Reason B' } },
        { id: 'r2', text: { ja: '理由A', en: 'Reason A' } },
      ],
      fixOptions: [
        { id: 'x1', text: { ja: '修正B', en: 'Fix B' } },
        { id: 'x2', text: { ja: '修正A', en: 'Fix A' } },
      ],
    }),
    makeFinding({
      id: 'f2',
      category: 'security',
      // 同じ選択肢 ID は重複させない（和集合）。
      reasonOptions: [
        { id: 'r2', text: { ja: '理由A', en: 'Reason A' } },
        { id: 'r3', text: { ja: '理由C', en: 'Reason C' } },
      ],
      fixOptions: [{ id: 'x3', text: { ja: '修正C', en: 'Fix C' } }],
    }),
  ],
});

describe('collectOptions', () => {
  it('正解ごとの選択肢を和集合にし、ID で重複を除く', () => {
    const options = collectOptions(question, 'reason', 'ja');
    expect(options.map((option) => option.id)).toEqual(['r2', 'r1', 'r3']);
    expect(options.map((option) => option.text)).toEqual(['理由A', '理由B', '理由C']);
  });

  it('言語に応じた文言を返す', () => {
    const options = collectOptions(question, 'reason', 'en');
    expect(options.map((option) => option.text)).toEqual(['Reason A', 'Reason B', 'Reason C']);
  });

  it('修正案も同様に集める', () => {
    const options = collectOptions(question, 'fix', 'ja');
    expect(options.map((option) => option.id)).toEqual(['x2', 'x1', 'x3']);
  });

  it('seed を渡すと試験ごとに並びを変えつつ、同じ seed では同じ並びになる', () => {
    const base = collectOptions(question, 'reason', 'ja');
    const first = collectOptions(question, 'reason', 'ja', 'exam-1');
    const firstAgain = collectOptions(question, 'reason', 'ja', 'exam-1');
    expect(first.map((option) => option.id)).toEqual(firstAgain.map((option) => option.id));
    expect(first.map((option) => option.id).sort()).toEqual(base.map((option) => option.id).sort());
    // seed が違えば並びが変わる可能性を、複数の seed で確認する（すべて一致する確率は無視できる）。
    const orders = new Set(
      ['exam-1', 'exam-2', 'exam-3', 'exam-4', 'exam-5', 'exam-6'].map((seed) =>
        collectOptions(question, 'reason', 'ja', seed)
          .map((option) => option.id)
          .join(','),
      ),
    );
    expect(orders.size).toBeGreaterThan(1);
  });
});

describe('模擬試験の分類・重大度の選択肢', () => {
  const labels: Record<string, string> = {
    security: 'セキュリティ',
    concurrency: '並行処理',
    database: 'データベース',
    'error-handling': 'エラー処理',
    performance: '性能',
    'business-logic': '業務ロジック',
    design: '設計',
    testing: 'テスト',
    'ai-generated-errors': 'AI 生成ミス',
    low: '低',
    medium: '中',
    high: '高',
    critical: '致命的',
  };

  it('分類は問題に含まれないものも含め、常に全 9 種類を文言順で出す', () => {
    // この問題は business-logic と security しか含まないが、正解の分類を絞り込みで漏らさない。
    const options = categoryChoices('ja', (category) => labels[category]);
    expect(options).toHaveLength(9);
    expect(options.map((option) => option.id).sort()).toEqual(
      [
        'ai-generated-errors',
        'business-logic',
        'concurrency',
        'database',
        'design',
        'error-handling',
        'performance',
        'security',
        'testing',
      ],
    );
    const texts = options.map((option) => option.text);
    expect(texts).toEqual([...texts].sort((a, b) => a.localeCompare(b, 'ja')));
  });

  it('重大度は常に全 4 段階を文言順で出す', () => {
    const options = severityChoices('ja', (severity) => labels[severity]);
    expect(options.map((option) => option.id).sort()).toEqual(['critical', 'high', 'low', 'medium']);
    const texts = options.map((option) => option.text);
    expect(texts).toEqual([...texts].sort((a, b) => a.localeCompare(b, 'ja')));
  });

  it('seed を渡すと文言順ではなく試験ごとの安定した順になる', () => {
    const first = categoryChoices('ja', (category) => labels[category], 'exam-1');
    const again = categoryChoices('ja', (category) => labels[category], 'exam-1');
    expect(first.map((option) => option.id)).toEqual(again.map((option) => option.id));
    expect(first.map((option) => option.id).sort()).toEqual(
      categoryChoices('ja', (category) => labels[category]).map((option) => option.id).sort(),
    );
    const severity = severityChoices('ja', (severity) => labels[severity], 'exam-1');
    expect(severity.map((option) => option.id).sort()).toEqual(['critical', 'high', 'low', 'medium']);
  });
});

describe('optionText', () => {
  it('ID から文言を引く', () => {
    expect(optionText(question, 'reason', 'r3', 'ja')).toBe('理由C');
    expect(optionText(question, 'fix', 'x3', 'en')).toBe('Fix C');
  });

  it('存在しない ID は null', () => {
    expect(optionText(question, 'reason', 'missing', 'ja')).toBeNull();
  });
});

describe('findingForReason — カジュアル練習の分類・重大度の導出', () => {
  it('根拠の選択肢が属する正解指摘を返す', () => {
    expect(findingForReason(question, 'r1')?.id).toBe('f1');
    expect(findingForReason(question, 'r3')?.id).toBe('f2');
    expect(findingForReason(question, 'missing')).toBeUndefined();
  });
});
