import { describe, expect, it } from 'vitest';
import { computeDiagnostics, scoreQuestion, scoreQuestions } from '../../src/domain/scoring';
import { ATTEMPT_SCHEMA_VERSION, scoringVersionFor, type Attempt } from '../../src/domain/types';
import { makeAnswer, makeAnswerFinding, makeFinding, makeQuestion } from './fixtures';

const question = makeQuestion();

describe('scoreQuestion — 通常問題', () => {
  it('完全一致は 100 点', () => {
    const score = scoreQuestion(question, makeAnswer([makeAnswerFinding()]));
    expect(score.score).toBe(100);
    expect(score.tpCount).toBe(1);
    expect(score.fnCount).toBe(0);
    expect(score.fpCount).toBe(0);
    expect(score.earnedTenths).toBe(30);
    expect(score.maxWeightTenths).toBe(30);
    expect(score.discoveryRate).toBe(1);
    expect(score.precision).toBe(1);
  });

  it('理由だけ合えば 80 点（修正案・重大度は部分点）', () => {
    const score = scoreQuestion(
      question,
      makeAnswer([makeAnswerFinding({ fixId: 'x2', severity: 'low' })]),
    );
    expect(score.score).toBe(80);
    expect(score.matches[0]).toMatchObject({ reasonCorrect: true, fixCorrect: false, severityCorrect: false });
  });

  it('アンカー内の部分範囲でも一致する', () => {
    const score = scoreQuestion(question, makeAnswer([makeAnswerFinding({ start: 11, end: 11 })]));
    expect(score.tpCount).toBe(1);
    expect(score.score).toBe(100);
  });

  it('アンカー外は未検出＋偽陽性', () => {
    const score = scoreQuestion(question, makeAnswer([makeAnswerFinding({ start: 1, end: 2 })]));
    expect(score.score).toBe(0);
    expect(score.tpCount).toBe(0);
    expect(score.fnCount).toBe(1);
    expect(score.fpCount).toBe(1);
    expect(score.majorMisses).toBe(1);
    expect(score.discoveryRate).toBe(0);
    expect(score.precision).toBe(0);
  });

  it('分類違いは一致しない', () => {
    const score = scoreQuestion(question, makeAnswer([makeAnswerFinding({ category: 'security' })]));
    expect(score.tpCount).toBe(0);
    expect(score.fpCount).toBe(1);
  });

  it('同じ正解への重複指摘は 1 件だけ一致し、残りは偽陽性', () => {
    const score = scoreQuestion(
      question,
      makeAnswer([makeAnswerFinding({ id: 'a1' }), makeAnswerFinding({ id: 'a2' })]),
    );
    expect(score.tpCount).toBe(1);
    expect(score.fpCount).toBe(1);
    // 30 - 10（偽陽性ペナルティ）= 20 / 30 → 67
    expect(score.score).toBe(67);
  });

  it('ファイル全体アンカーへの指摘も一致する', () => {
    const whole = makeQuestion({ findings: [makeFinding({ anchors: [{ file: 'svc', side: 'file' }] })] });
    const score = scoreQuestion(whole, makeAnswer([makeAnswerFinding({ start: 3, end: 3 })]));
    expect(score.tpCount).toBe(1);
  });

  it('指摘ゼロは 0 点（全件未検出）', () => {
    const score = scoreQuestion(question, makeAnswer([]));
    expect(score.score).toBe(0);
    expect(score.fnCount).toBe(1);
  });

  it('acceptedFixIds に含まれる別解でも満点になる', () => {
    const withAlternatives = makeQuestion({
      findings: [makeFinding({ acceptedFixIds: ['x1', 'x2'] })],
    });
    const accepted = scoreQuestion(withAlternatives, makeAnswer([makeAnswerFinding({ fixId: 'x2' })]));
    expect(accepted.score).toBe(100);
    expect(accepted.matches[0].fixCorrect).toBe(true);
  });

  it('acceptedReasonIds に含まれる別解の根拠でも満点になる', () => {
    const withAlternatives = makeQuestion({
      findings: [makeFinding({ acceptedReasonIds: ['r1', 'r2'] })],
    });
    const accepted = scoreQuestion(withAlternatives, makeAnswer([makeAnswerFinding({ reasonId: 'r2' })]));
    expect(accepted.score).toBe(100);
    expect(accepted.matches[0].reasonCorrect).toBe(true);
  });

  it('accepted に含まれない修正案は部分点に留まり、誤指摘は 0 点になる', () => {
    const withAlternatives = makeQuestion({
      findings: [
        makeFinding({
          fixOptions: [
            { id: 'x1', text: { ja: '修正1', en: 'Fix 1' } },
            { id: 'x2', text: { ja: '修正2', en: 'Fix 2' } },
            { id: 'x3', text: { ja: '修正3', en: 'Fix 3' } },
          ],
          acceptedFixIds: ['x1', 'x2'],
        }),
      ],
    });
    const partial = scoreQuestion(withAlternatives, makeAnswer([makeAnswerFinding({ fixId: 'x3' })]));
    expect(partial.score).toBe(90);
    expect(partial.matches[0].fixCorrect).toBe(false);

    const wrongLocation = scoreQuestion(withAlternatives, makeAnswer([makeAnswerFinding({ start: 1, end: 2 })]));
    expect(wrongLocation.score).toBe(0);
    expect(wrongLocation.fpCount).toBe(1);
    expect(wrongLocation.majorMisses).toBe(1);
  });

  it('acceptedSeverities に含まれる重大度は一致として扱う', () => {
    const withRange = makeQuestion({
      findings: [makeFinding({ acceptedSeverities: ['high', 'medium'] })],
    });
    const accepted = scoreQuestion(withRange, makeAnswer([makeAnswerFinding({ severity: 'medium' })]));
    expect(accepted.score).toBe(100);
    expect(accepted.matches[0].severityCorrect).toBe(true);

    const outside = scoreQuestion(withRange, makeAnswer([makeAnswerFinding({ severity: 'low' })]));
    expect(outside.score).toBe(90);
    expect(outside.matches[0].severityCorrect).toBe(false);
  });

  it('別解に一致した回答は誤指摘にならず、重み × weight の部分点を得る', () => {
    const withAlternative = makeQuestion({
      findings: [
        makeFinding({
          id: 'f1',
          category: 'security',
          severity: 'high',
          anchors: [{ file: 'svc', side: 'new', start: 1, end: 3 }],
        }),
      ],
      acceptedFindings: [
        {
          id: 'alt01',
          title: { ja: '別解', en: 'Alternative' },
          note: { ja: '別の表現', en: 'Another expression' },
          categories: ['business-logic'],
          severity: 'low',
          anchors: [{ file: 'svc', side: 'new', start: 10, end: 12 }],
          weight: 0.5,
        },
      ],
    });
    const score = scoreQuestion(
      withAlternative,
      makeAnswer([makeAnswerFinding({ category: 'business-logic', start: 10, end: 12 })]),
    );
    expect(score.tpCount).toBe(0);
    expect(score.fpCount).toBe(0);
    expect(score.alternativeMatches).toHaveLength(1);
    expect(score.alternativeMatches?.[0]).toMatchObject({
      acceptedId: 'alt01',
      category: 'business-logic',
      severity: 'low',
      earnedTenths: 5,
    });
    // 満点は security/high の 30、別解得点は low(1) × weight 0.5 = 5 → 17
    expect(score.score).toBe(17);
  });

  it('別解は 1 対 1 でしか照合されず、余った回答は誤指摘になる', () => {
    const withAlternative = makeQuestion({
      findings: [
        makeFinding({
          id: 'f1',
          category: 'security',
          anchors: [{ file: 'svc', side: 'new', start: 1, end: 3 }],
        }),
      ],
      acceptedFindings: [
        {
          id: 'alt01',
          title: { ja: '別解', en: 'Alternative' },
          note: { ja: '別の表現', en: 'Another expression' },
          categories: ['business-logic'],
          severity: 'low',
          anchors: [{ file: 'svc', side: 'new', start: 10, end: 12 }],
          weight: 0.5,
        },
      ],
    });
    const score = scoreQuestion(
      withAlternative,
      makeAnswer([
        makeAnswerFinding({ id: 'a1', category: 'business-logic', start: 10, end: 12 }),
        makeAnswerFinding({ id: 'a2', category: 'business-logic', start: 10, end: 12 }),
      ]),
    );
    expect(score.alternativeMatches).toHaveLength(1);
    expect(score.fpCount).toBe(1);
  });
});

describe('scoreQuestion — 正常コード（指摘なし）', () => {
  const clean = makeQuestion({ findings: [] });

  it('指摘ゼロは 100 点', () => {
    const score = scoreQuestion(clean, makeAnswer([]));
    expect(score.score).toBe(100);
    expect(score.clean).toBe(true);
    expect(score.discoveryRate).toBeNull();
    expect(score.precision).toBeNull();
  });

  it('指摘があれば 0 点（すべて偽陽性）', () => {
    const score = scoreQuestion(clean, makeAnswer([makeAnswerFinding()]));
    expect(score.score).toBe(0);
    expect(score.fpCount).toBe(1);
    expect(score.precision).toBe(0);
  });
});

describe('scoreQuestions — 模擬試験', () => {
  it('未回答は 0 点として平均する', () => {
    const { score, results } = scoreQuestions([
      { question, answer: makeAnswer([makeAnswerFinding()]) },
      { question: makeQuestion({ id: 'q2' }), answer: null },
    ]);
    expect(results[0].score.score).toBe(100);
    expect(results[1].score.score).toBe(0);
    expect(results[1].answer.findings).toEqual([]);
    expect(score).toBe(50);
  });

  it('問題が無ければ 0 点', () => {
    expect(scoreQuestions([]).score).toBe(0);
  });

  it('採点バージョンは回答方式ごとに分かれる', () => {
    expect(scoringVersionFor('practice')).not.toBe(scoringVersionFor('exam'));
    // 練習は既定のまま、模擬試験は exam の採点バージョンになる。
    expect(scoreQuestion(question, makeAnswer([makeAnswerFinding()])).scoringVersion).toBe(
      scoringVersionFor('practice'),
    );
    expect(scoreQuestion(question, makeAnswer([makeAnswerFinding()]), 'exam').scoringVersion).toBe(
      scoringVersionFor('exam'),
    );
    const { results } = scoreQuestions([{ question, answer: makeAnswer([makeAnswerFinding()]) }], 'exam');
    expect(results[0].score.scoringVersion).toBe(scoringVersionFor('exam'));
  });

  it('模擬試験（実務試験）でも分類・重大度・根拠・修正案を個別に採点する', () => {
    const score = scoreQuestion(
      question,
      makeAnswer([makeAnswerFinding({ severity: 'low', fixId: 'x2' })]),
      'exam',
    );
    expect(score.tpCount).toBe(1);
    expect(score.score).toBe(80);
    expect(score.matches[0]).toMatchObject({
      reasonCorrect: true,
      fixCorrect: false,
      severityCorrect: false,
    });
    // 分類が正解と違うと一致しない。
    const wrongCategory = scoreQuestion(
      question,
      makeAnswer([makeAnswerFinding({ category: 'database' })]),
      'exam',
    );
    expect(wrongCategory.tpCount).toBe(0);
    expect(wrongCategory.fpCount).toBe(1);
  });
});

function makeAttempt(overrides: Partial<Attempt> = {}): Attempt {
  const answer = makeAnswer([makeAnswerFinding()]);
  const result = {
    questionId: question.id,
    questionVersion: question.version,
    answer,
    score: scoreQuestion(question, answer, 'practice'),
  };
  return {
    id: 'attempt-1',
    schemaVersion: ATTEMPT_SCHEMA_VERSION,
    scoringVersion: scoringVersionFor('practice'),
    mode: 'practice',
    questions: [{ id: question.id, version: question.version }],
    results: [result],
    score: result.score.score,
    startedAt: '2026-12-14T00:00:00.000Z',
    submittedAt: '2026-12-14T00:10:00.000Z',
    timedOut: false,
    ...overrides,
  };
}

describe('computeDiagnostics', () => {
  it('履歴ゼロは平均なし', () => {
    const diagnostics = computeDiagnostics([]);
    expect(diagnostics.attempts).toBe(0);
    expect(diagnostics.averageScore).toBeNull();
    expect(diagnostics.discoveryRate).toBeNull();
    expect(diagnostics.categories).toHaveLength(9);
    expect(diagnostics.categories.every((stat) => stat.rate === null)).toBe(true);
  });

  it('正答率を分類ごとに集計する', () => {
    const diagnostics = computeDiagnostics([makeAttempt()]);
    expect(diagnostics.attempts).toBe(1);
    expect(diagnostics.averageScore).toBe(100);
    expect(diagnostics.discoveryRate).toBe(1);
    expect(diagnostics.precision).toBe(1);
    const business = diagnostics.categories.find((stat) => stat.category === 'business-logic');
    expect(business?.correctWeightTenths).toBe(30);
    expect(business?.earnedTenths).toBe(30);
    expect(business?.rate).toBe(1);
    const security = diagnostics.categories.find((stat) => stat.category === 'security');
    expect(security?.rate).toBeNull();
  });

  it('未検出と偽陽性は分類別の分母に反映される', () => {
    const attempt = makeAttempt();
    const answer = makeAnswer([makeAnswerFinding({ start: 1, end: 2 })]);
    attempt.results = [
      {
        questionId: question.id,
        questionVersion: question.version,
        answer,
        score: scoreQuestion(question, answer, 'practice'),
      },
    ];
    const diagnostics = computeDiagnostics([attempt]);
    const business = diagnostics.categories.find((stat) => stat.category === 'business-logic');
    expect(business?.correctWeightTenths).toBe(30);
    expect(business?.earnedTenths).toBe(0);
    expect(business?.missed).toBe(1);
    expect(business?.fpCount).toBe(1);
    expect(business?.rate).toBe(0);
    expect(diagnostics.majorMisses).toBe(1);
  });
});
