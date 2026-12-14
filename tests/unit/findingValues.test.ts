import { describe, expect, it } from 'vitest';
import { isComplete, missingRequired } from '../../src/features/review/findingValues';

const base = { category: 'database', severity: 'high', reasonId: 'no-compensation', fixId: '' };

describe('findingValues', () => {
  it('分類・重大度・根拠がそろえば完了（修正案は任意）', () => {
    expect(isComplete(base)).toBe(true);
    expect(isComplete({ ...base, fixId: 'refund-on-failure' })).toBe(true);
  });

  it('必須項目が欠けると未完了', () => {
    expect(isComplete({ ...base, category: '' })).toBe(false);
    expect(isComplete({ ...base, severity: '' })).toBe(false);
    expect(isComplete({ ...base, reasonId: '' })).toBe(false);
  });

  it('未選択の必須項目を数える', () => {
    expect(missingRequired(base)).toBe(0);
    expect(missingRequired({ ...base, category: '', severity: '' })).toBe(2);
    expect(missingRequired({ ...base, category: '', severity: '', reasonId: '' })).toBe(3);
  });
});
