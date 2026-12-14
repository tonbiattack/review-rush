import { describe, expect, it } from 'vitest';
import { scoreQuestion } from '../../src/domain/scoring';
import {
  ATTEMPT_SCHEMA_VERSION,
  scoringVersionFor,
  type Attempt,
  type Question,
} from '../../src/domain/types';
import {
  SITE_URL,
  attemptShareText,
  questionShareText,
  questionShareUrl,
} from '../../src/lib/share';
import { makeAnswer, makeAnswerFinding, makeFinding, makeQuestion } from './fixtures';

const modules = import.meta.glob('../../src/content/questions/**/*.json', {
  eager: true,
  import: 'default',
}) as Record<string, Question>;
const questions = Object.values(modules);

function makeAttemptFor(question: Question, findings = question.findings): Attempt {
  const answer = makeAnswer(
    findings.map((finding, index) =>
      makeAnswerFinding({
        id: `a${index + 1}`,
        fileId: finding.anchors[0].file,
        side: finding.anchors[0].side === 'file' ? 'new' : finding.anchors[0].side,
        start: finding.anchors[0].start,
        end: finding.anchors[0].end,
        category: finding.category,
        severity: finding.severity,
        reasonId: finding.correctReasonId,
        fixId: finding.correctFixId,
      }),
    ),
    { questionId: question.id, questionVersion: question.version },
  );
  const score = scoreQuestion(question, answer, 'practice');
  return {
    id: 'attempt-share',
    schemaVersion: ATTEMPT_SCHEMA_VERSION,
    scoringVersion: scoringVersionFor('practice'),
    mode: 'practice',
    questions: [{ id: question.id, version: question.version }],
    results: [{ questionId: question.id, questionVersion: question.version, answer, score }],
    score: score.score,
    startedAt: '2026-12-14T00:00:00.000Z',
    submittedAt: '2026-12-14T00:10:00.000Z',
    timedOut: false,
  };
}

describe('共有 URL と共有文', () => {
  it('問題共有 URL は問題 ID だけを含み、正解や履歴を含まない', () => {
    expect(questionShareUrl('go-001')).toBe(
      'https://tonbiattack.github.io/review-rush/q/go-001/',
    );
    expect(questionShareUrl('a b')).toBe(
      'https://tonbiattack.github.io/review-rush/q/a%20b/',
    );
    expect(questionShareUrl('go-001')).not.toContain('correct');
    expect(questionShareUrl('go-001')).not.toContain('attempt');
  });

  it('問題共有文は日英で見出し・タイトル・URL・ハッシュタグを含む', () => {
    const question = makeQuestion({ id: 'go-001' });
    const ja = questionShareText(question, 'ja');
    const en = questionShareText(question, 'en');

    expect(ja).toContain('この差分、バグはどこ？');
    expect(ja).toContain(question.title.ja);
    expect(ja).toContain(questionShareUrl('go-001'));
    expect(ja).toContain('#ReviewRush');
    expect(en).toContain('Can you spot the bug');
    expect(en).toContain(question.title.en);
    expect(en).not.toBe(ja);
  });

  it('結果共有文はスコア・モード・分野別の要約・サイト URL を含み、回答内容を含まない', () => {
    const question = makeQuestion({
      findings: [
        makeFinding({
          id: 'f1',
          category: 'business-logic',
          anchors: [{ file: 'svc', side: 'new', start: 3, end: 4 }],
        }),
        makeFinding({
          id: 'f2',
          category: 'security',
          anchors: [{ file: 'svc', side: 'new', start: 10, end: 12 }],
        }),
      ],
    });
    // security 側は理由を間違えて一部だけ得点する（得意・苦手が分かれる状態）。
    const attempt = makeAttemptFor(question);
    const wrongSecurity = structuredClone(attempt);
    const securityAnswer = wrongSecurity.results[0].answer.findings.find(
      (finding) => finding.category === 'security',
    );
    if (securityAnswer) securityAnswer.reasonId = 'r2';
    wrongSecurity.results[0].score = scoreQuestion(
      question,
      wrongSecurity.results[0].answer,
      'practice',
    );
    wrongSecurity.score = wrongSecurity.results[0].score.score;

    const ja = attemptShareText(wrongSecurity, 'ja');
    expect(ja).toContain(`スコア: ${wrongSecurity.score}/100（練習）`);
    expect(ja).toContain('得意: 業務ロジック 100%');
    expect(ja).toMatch(/苦手: セキュリティ \d+%/);
    expect(ja).toContain(SITE_URL);
    expect(ja).toContain('#ReviewRush');
    expect(ja).not.toContain('svc');
    expect(ja).not.toContain('r2');

    const en = attemptShareText(wrongSecurity, 'en');
    expect(en).toContain(`Score: ${wrongSecurity.score}/100`);
    expect(en).toContain('Strong: Business logic 100%');
    expect(en).toContain('Weak: Security');
  });

  it('分野が 1 つだけの結果は「分野:」の 1 行になる', () => {
    const question = makeQuestion();
    const attempt = makeAttemptFor(question);
    const text = attemptShareText(attempt, 'ja');
    expect(text).toContain('分野: 業務ロジック 100%');
    expect(text).not.toContain('得意:');
    expect(text).not.toContain('苦手:');
  });
});

describe('OGP 画像', () => {
  it('全問題とトップページの JPEG が public/og にある', () => {
    const ogImages = import.meta.glob('../../public/og/*.jpg');
    const ids = Object.keys(ogImages).map((path) => path.replace(/^.*\//, '').replace(/\.jpg$/, ''));
    expect(ids).toContain('home');
    for (const question of questions) {
      expect(ids, `${question.id}.jpg が無い（npm run share:images を実行）`).toContain(question.id);
    }
  });
});
