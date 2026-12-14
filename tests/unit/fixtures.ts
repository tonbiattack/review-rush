import type { Answer, AnswerFinding, CorrectFinding, Question } from '../../src/domain/types';

export function makeFinding(overrides: Partial<CorrectFinding> = {}): CorrectFinding {
  return {
    id: 'f1',
    category: 'business-logic',
    severity: 'high',
    anchors: [{ file: 'svc', side: 'new', start: 10, end: 12 }],
    reasonOptions: [
      { id: 'r1', text: { ja: '理由1', en: 'Reason 1' } },
      { id: 'r2', text: { ja: '理由2', en: 'Reason 2' } },
    ],
    correctReasonId: 'r1',
    fixOptions: [
      { id: 'x1', text: { ja: '修正1', en: 'Fix 1' } },
      { id: 'x2', text: { ja: '修正2', en: 'Fix 2' } },
    ],
    correctFixId: 'x1',
    explanation: { ja: '説明', en: 'Explanation' },
    references: [
      { title: { ja: '出典', en: 'Reference' }, url: 'https://example.com/reference' },
    ],
    correctedCode: 'fixed code',
    title: { ja: '見出し', en: 'Title' },
    ...overrides,
  };
}

export function makeQuestion(overrides: Partial<Question> = {}): Question {
  return {
    id: 'q1',
    version: 1,
    language: 'go',
    difficulty: 'beginner',
    tags: ['test'],
    title: { ja: '問題', en: 'Question' },
    context: { ja: '状況', en: 'Context' },
    requirements: { ja: '要件', en: 'Requirements' },
    files: [
      {
        id: 'svc',
        path: 'service.go',
        language: 'go',
        before: 'a\nb\n',
        after: Array.from({ length: 20 }, (_, i) => `line ${i + 1}`).join('\n') + '\n',
      },
    ],
    findings: [makeFinding()],
    source: { type: 'original' },
    reviewStatus: 'reviewed',
    ...overrides,
  };
}

export function makeAnswerFinding(overrides: Partial<AnswerFinding> = {}): AnswerFinding {
  return {
    id: 'a1',
    fileId: 'svc',
    side: 'new',
    start: 10,
    end: 12,
    category: 'business-logic',
    severity: 'high',
    reasonId: 'r1',
    fixId: 'x1',
    ...overrides,
  };
}

export function makeAnswer(findings: AnswerFinding[], overrides: Partial<Answer> = {}): Answer {
  return {
    questionId: 'q1',
    questionVersion: 1,
    findings,
    elapsedMs: 1000,
    aiAllowed: false,
    ...overrides,
  };
}
