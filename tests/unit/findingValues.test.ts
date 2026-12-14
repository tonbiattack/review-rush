import { describe, expect, it } from 'vitest';
import { isComplete, missingRequired, type FindingValues } from '../../src/features/review/findingValues';

const practice: FindingValues = { category: '', severity: '', reasonId: 'no-compensation', fixId: '' };
const exam: FindingValues = {
  category: 'database',
  severity: 'high',
  reasonId: 'no-compensation',
  fixId: 'refund-on-failure',
};

function examWithout(key: keyof FindingValues): FindingValues {
  return { ...exam, [key]: '' };
}

describe('findingValues — 練習（カジュアル）', () => {
  it('根拠が選べれば完了（分類・重大度は自動、修正案は任意）', () => {
    expect(isComplete(practice)).toBe(true);
    expect(isComplete({ ...practice, fixId: 'refund-on-failure' })).toBe(true);
    expect(isComplete({ ...practice, category: '', severity: '' })).toBe(true);
  });

  it('根拠が欠けると未完了', () => {
    expect(isComplete({ ...practice, reasonId: '' })).toBe(false);
  });

  it('未選択の必須項目を数える（根拠の 1 項目だけ）', () => {
    expect(missingRequired(practice)).toBe(0);
    expect(missingRequired({ ...practice, reasonId: '' })).toBe(1);
  });
});

describe('findingValues — 模擬試験（実務試験）', () => {
  it('分類・重大度・根拠・修正案の 4 項目がそろって完了', () => {
    expect(isComplete(exam, 'exam')).toBe(true);
    for (const key of ['category', 'severity', 'reasonId', 'fixId'] as const) {
      expect(isComplete(examWithout(key), 'exam')).toBe(false);
      expect(missingRequired(examWithout(key), 'exam')).toBe(1);
    }
  });

  it('未選択の必須項目の数を数える', () => {
    expect(missingRequired({ ...exam, category: '', severity: '' }, 'exam')).toBe(2);
    expect(missingRequired({ ...exam, category: '', severity: '', reasonId: '', fixId: '' }, 'exam')).toBe(4);
  });
});
