import { describe, expect, it } from 'vitest';
import { maxWeightMatching } from '../../src/domain/matching';

describe('maxWeightMatching', () => {
  it('空行列は空配列', () => {
    expect(maxWeightMatching([])).toEqual([]);
  });

  it('1 対 1 で最大重みを選ぶ', () => {
    // 答え0→正解1(30)、答え1→正解0(20) が最適
    const assignment = maxWeightMatching([
      [10, 30],
      [20, 5],
    ]);
    expect(assignment).toEqual([1, 0]);
  });

  it('一致しない行は -1', () => {
    expect(maxWeightMatching([[0, 0], [0, 5]])).toEqual([-1, 1]);
  });

  it('行より列が多い場合も最大を選ぶ', () => {
    expect(maxWeightMatching([[1, 9, 3]])).toEqual([1]);
  });

  it('どの組み合わせでも正解数は行数を超えない', () => {
    const assignment = maxWeightMatching([
      [5, 5, 5],
      [5, 5, 5],
    ]);
    expect(assignment).toHaveLength(2);
    expect(new Set(assignment.filter((i) => i >= 0)).size).toBe(2);
  });
});
