import { scoreQuestion } from '../../src/domain/scoring';
import { ATTEMPT_SCHEMA_VERSION, scoringVersionFor, type Attempt } from '../../src/domain/types';
import { makeAnswer, makeAnswerFinding, makeQuestion } from './fixtures';

/** storage テスト用の答案。score は採点結果から作る（形だけの値にしない）。 */
export function makeAttempt(overrides: Partial<Attempt> = {}): Attempt {
  const question = makeQuestion();
  const answer = makeAnswer([makeAnswerFinding()]);
  const score = scoreQuestion(question, answer, 'practice');
  return {
    id: 'attempt-1',
    schemaVersion: ATTEMPT_SCHEMA_VERSION,
    scoringVersion: scoringVersionFor('practice'),
    mode: 'practice',
    questions: [{ id: question.id, version: question.version }],
    results: [{ questionId: question.id, questionVersion: question.version, answer, score }],
    score: score.score,
    startedAt: '2026-12-14T00:00:00.000Z',
    submittedAt: '2026-12-14T00:10:00.000Z',
    timedOut: false,
    ...overrides,
  };
}
