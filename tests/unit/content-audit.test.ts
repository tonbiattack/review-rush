import { describe, expect, it } from 'vitest';
import record from '../../docs/content-audit-47.json';
import record48 from '../../docs/content-audit-48.json';
import record49 from '../../docs/content-audit-49.json';
import { scoreQuestion } from '../../src/domain/scoring';
import type { Answer, AnswerFinding, Question, Severity } from '../../src/domain/types';

const modules = import.meta.glob('../../src/content/questions/**/*.json', {
  eager: true,
  import: 'default',
}) as Record<string, Question>;
const questions = Object.values(modules);
const byId = new Map(questions.map((q) => [q.id, q]));
const auditEntries = [...record.questions, ...record48.questions, ...record49.questions];

function answer(question: Question, findings: AnswerFinding[]): Answer {
  return {
    questionId: question.id,
    questionVersion: question.version,
    findings,
    elapsedMs: 1000,
    aiAllowed: false,
  };
}

function answerFinding(question: Question, index: number, overrides: Partial<AnswerFinding> = {}): AnswerFinding {
  const finding = question.findings[index];
  const anchor = finding.anchors[0];
  return {
    id: `a${String(index + 1).padStart(2, '0')}`,
    fileId: anchor.file,
    side: anchor.side,
    start: anchor.start ?? 1,
    end: anchor.end ?? 1,
    category: finding.category,
    severity: finding.severity,
    reasonId: finding.correctReasonId,
    fixId: finding.correctFixId,
    ...overrides,
  };
}

function perfectAnswer(question: Question, overrides: { index: number; answer: Partial<AnswerFinding> }[] = []): Answer {
  const findings = question.findings.map((_, index) => {
    const override = overrides.find((item) => item.index === index);
    return answerFinding(question, index, override?.answer ?? {});
  });
  return answer(question, findings);
}

describe('教材監査', () => {
  it('監査記録が対象 109 問を漏れなく、現在の版で覆っている', () => {
    const scope = new Set(['go', 'typescript', 'python', 'sql']);
    const target = questions.filter((q) => scope.has(q.language));
    expect(target.length).toBe(109);
    const recorded = new Map(auditEntries.map((entry) => [`${entry.language}/${entry.id}`, entry]));
    const covered = target.filter((q) => recorded.has(`${q.language}/${q.id}`));
    expect(covered.length).toBe(109);
    for (const question of target) {
      const entry = recorded.get(`${question.language}/${question.id}`);
      expect(entry, `${question.language}/${question.id} の監査記録が無い`).toBeDefined();
      expect(entry?.version, `${question.id} の監査時の版が現在と異なる`).toBe(question.version);
      expect(['ok', 'updated']).toContain(entry?.result);
    }
  });

  it('Issue #48 の追加 12 問が監査記録に含まれる', () => {
    expect(record48.questions.length).toBe(12);
    for (const entry of record48.questions) {
      const question = byId.get(entry.id);
      expect(question, `${entry.id} が存在しない`).toBeDefined();
      expect(entry.version, `${entry.id} の監査時の版が現在と異なる`).toBe(question?.version);
      expect(['ok', 'updated']).toContain(entry.result);
    }
  });

  it('Issue #49 の SQL 正常例 3 問が監査記録に含まれ、根拠と解説を持つ', () => {
    expect(record49.questions.map((entry) => entry.id)).toEqual(['sql-014', 'sql-015', 'sql-016']);
    for (const entry of record49.questions) {
      const question = byId.get(entry.id);
      expect(question, `${entry.id} が存在しない`).toBeDefined();
      expect(entry.version, `${entry.id} の監査時の版が現在と異なる`).toBe(question?.version);
      expect(question?.findings).toEqual([]);
      expect(question?.cleanReview?.explanation.ja.trim()).not.toBe('');
      expect(question?.cleanReview?.explanation.en.trim()).not.toBe('');
      expect(question?.cleanReview?.references.length).toBeGreaterThanOrEqual(1);
    }
  });

  it('許容別解の根拠・修正案・重大度はすべて満点になる', () => {
    for (const entry of auditEntries) {
      const question = byId.get(entry.id);
      if (!question) throw new Error(`missing question: ${entry.id}`);
      question.findings.forEach((finding, index) => {
        for (const reasonId of new Set([finding.correctReasonId, ...(finding.acceptedReasonIds ?? [])])) {
          const result = scoreQuestion(question, perfectAnswer(question, [{ index, answer: { reasonId } }]));
          expect(result.score, `${question.id}/${finding.id} reason ${reasonId}`).toBe(100);
        }
        for (const fixId of new Set([finding.correctFixId, ...(finding.acceptedFixIds ?? [])])) {
          const result = scoreQuestion(question, perfectAnswer(question, [{ index, answer: { fixId } }]));
          expect(result.score, `${question.id}/${finding.id} fix ${fixId}`).toBe(100);
        }
        const severities = new Set<Severity>([finding.severity, ...(finding.acceptedSeverities ?? [])]);
        for (const severity of severities) {
          const result = scoreQuestion(question, perfectAnswer(question, [{ index, answer: { severity } }]));
          expect(result.score, `${question.id}/${finding.id} severity ${severity}`).toBe(100);
        }
      });
    }
  });

  it('妥当な別指摘（acceptedFindings）は誤指摘にならず部分点を得る', () => {
    for (const entry of auditEntries) {
      const question = byId.get(entry.id);
      if (!question) throw new Error(`missing question: ${entry.id}`);
      for (const alternative of question.acceptedFindings ?? []) {
        const anchor = alternative.anchors[0];
        const result = scoreQuestion(
          question,
          answer(question, [
            {
              id: 'a01',
              fileId: anchor.file,
              side: anchor.side,
              start: anchor.start ?? 1,
              end: anchor.end ?? 1,
              category: alternative.categories[0],
              severity: alternative.severity,
              reasonId: 'any',
              fixId: 'any',
            },
          ]),
        );
        // 模範指摘にも一致する配置なら、別解経路を単独で検証できないためスキップする。
        if (result.tpCount > 0) continue;
        expect(result.fpCount, `${question.id}/${alternative.id} が誤指摘になっている`).toBe(0);
        expect(result.alternativeMatches?.length ?? 0, `${question.id}/${alternative.id} が別解一致しない`).toBe(1);
        expect(result.score, `${question.id}/${alternative.id}`).toBeGreaterThan(0);
      }
    }
  });
});
