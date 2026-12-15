import { describe, expect, it } from 'vitest';
import manifest from '../../verification/execution.json';

interface VerificationCase {
  questionId: string;
  language: string;
  kind: 'defect' | 'normal';
  harnessDir: string;
  patch?: unknown[];
  mutation?: unknown[];
}

interface Question {
  id: string;
  language: string;
  findings: unknown[];
}

const questionModules = import.meta.glob<Question>('../../src/content/questions/**/*.json', {
  eager: true,
  import: 'default',
});
const harnessFiles = Object.keys(
  import.meta.glob('../../verification/cases/**/*', { eager: true, query: '?raw', import: 'default' }),
);

const questions = new Map<string, Question>();
for (const question of Object.values(questionModules)) {
  questions.set(question.id, question);
}

describe('executable verification manifest', () => {
  it('references existing questions with matching language and kind', () => {
    const ids = new Set<string>();
    for (const item of manifest.cases as VerificationCase[]) {
      expect(ids.has(item.questionId), `duplicate case ${item.questionId}`).toBe(false);
      ids.add(item.questionId);
      const question = questions.get(item.questionId);
      expect(question, `missing question ${item.questionId}`).toBeDefined();
      expect(item.language).toBe(question?.language);
      const isNormal = (question?.findings.length ?? 0) === 0;
      expect(item.kind === 'normal').toBe(isNormal);
      if (item.kind === 'defect') {
        expect(item.patch?.length ?? 0).toBeGreaterThan(0);
      } else {
        expect(item.patch).toBeUndefined();
        expect(item.mutation).toBeUndefined();
      }
    }
  });

  it('has harness files for every case', () => {
    for (const item of manifest.cases as VerificationCase[]) {
      const prefix = item.harnessDir.slice(item.harnessDir.indexOf('verification/'));
      expect(
        harnessFiles.some((file) => file.includes(prefix + '/')),
        `${item.questionId}: ${item.harnessDir}`,
      ).toBe(true);
    }
  });

  it('covers representative questions for every supported language', () => {
    const languages = new Set((manifest.cases as VerificationCase[]).map((item) => item.language));
    expect([...languages].sort()).toEqual(['go', 'java', 'python', 'sql', 'typescript']);
  });
});
