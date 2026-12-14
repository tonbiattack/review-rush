import { describe, expect, it } from 'vitest';
import { isComplete, missingRequired } from '../../src/features/review/findingValues';

const base = { category: 'database', severity: 'high', reasonId: 'no-compensation', fixId: '' };

describe('findingValues', () => {
  it('根拠が選べれば完了（分類・重大度は自動、修正案は任意）', () => {
    expect(isComplete(base)).toBe(true);
    expect(isComplete({ ...base, fixId: 'refund-on-failure' })).toBe(true);
    expect(isComplete({ ...base, category: '', severity: '' })).toBe(true);
  });

  it('根拠が欠けると未完了', () => {
    expect(isComplete({ ...base, reasonId: '' })).toBe(false);
  });

  it('未選択の必須項目を数える', () => {
    expect(missingRequired(base)).toBe(0);
    expect(missingRequired({ ...base, reasonId: '' })).toBe(1);
  });
});
