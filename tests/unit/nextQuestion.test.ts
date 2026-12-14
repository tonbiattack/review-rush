import { describe, expect, it } from 'vitest';
import { pickNextQuestionId } from '../../src/domain/nextQuestion';

const questions = [{ id: 'a' }, { id: 'b' }, { id: 'c' }, { id: 'd' }];

describe('pickNextQuestionId', () => {
  it('未回答の問題を優先して選ぶ', () => {
    const attempts = [{ results: [{ questionId: 'a' }, { questionId: 'c' }] }];
    expect(pickNextQuestionId('a', questions, attempts, () => 0)).toBe('b');
    expect(pickNextQuestionId('a', questions, attempts, () => 0.99)).toBe('d');
  });

  it('現在の問題は未回答でも候補から除く', () => {
    expect(pickNextQuestionId('b', questions, [], () => 0)).toBe('a');
  });

  it('すべて回答済みなら現在以外から選ぶ', () => {
    const attempts = [{ results: questions.map((question) => ({ questionId: question.id })) }];
    expect(pickNextQuestionId('c', questions, attempts, () => 0)).toBe('a');
    expect(pickNextQuestionId('c', questions, attempts, () => 0.99)).toBe('d');
  });

  it('候補が 1 問だけならそれを返す', () => {
    expect(pickNextQuestionId('a', [{ id: 'a' }, { id: 'b' }], [], () => 0)).toBe('b');
  });

  it('候補が無ければ null を返す', () => {
    expect(pickNextQuestionId('a', [{ id: 'a' }], [])).toBeNull();
  });

  it('乱数が範囲外でも候補内に収める', () => {
    expect(pickNextQuestionId('a', questions, [], () => 1)).toBe('d');
    expect(pickNextQuestionId('a', questions, [], () => -1)).toBe('b');
  });
});
