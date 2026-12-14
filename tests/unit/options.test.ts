import { describe, expect, it } from 'vitest';
import { collectOptions, optionText } from '../../src/features/review/options';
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
