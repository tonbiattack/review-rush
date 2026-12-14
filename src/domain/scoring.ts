import { anchorContains } from './anchors';
import { maxWeightMatching } from './matching';
import {
  SEVERITY_WEIGHT,
  scoringVersionFor,
  type AcceptedFinding,
  type AlternativeMatch,
  type Answer,
  type Attempt,
  type Category,
  type CategoryStat,
  type CorrectFinding,
  type Diagnostics,
  type ExamMode,
  type MatchDetail,
  type MissedFinding,
  type Question,
  type QuestionScore,
} from './types';

/**
 * 採点は純粋関数。入力（問題版・回答・採点版）が同じなら常に同じ結果を返す。
 * 重みは 10 倍した整数で計算し、浮動小数の丸め誤差を避ける。
 */

function earnedTenths(
  correctWeight: number,
  reasonCorrect: boolean,
  fixCorrect: boolean,
  severityCorrect: boolean,
): number {
  return correctWeight * (6 + (reasonCorrect ? 2 : 0) + (fixCorrect ? 1 : 0) + (severityCorrect ? 1 : 0));
}

export function emptyAnswer(question: Question, aiAllowed = false): Answer {
  return {
    questionId: question.id,
    questionVersion: question.version,
    findings: [],
    elapsedMs: 0,
    aiAllowed,
  };
}

interface Candidate {
  answerIndex: number;
  findingIndex: number;
  tenths: number;
  reasonCorrect: boolean;
  fixCorrect: boolean;
  severityCorrect: boolean;
}

function isCandidate(answer: Answer['findings'][number], finding: CorrectFinding): boolean {
  if (answer.category !== finding.category) return false;
  return finding.anchors.some(
    (outer) =>
      anchorContains(outer, {
        file: answer.fileId,
        side: answer.side,
        start: answer.start,
        end: answer.end,
      }),
  );
}

function buildCandidates(question: Question, answer: Answer): Candidate[] {
  const candidates: Candidate[] = [];
  const sortedFindings = [...question.findings].sort((a, b) => a.id.localeCompare(b.id));
  const sortedAnswers = [...answer.findings].sort((a, b) => a.id.localeCompare(b.id));

  sortedAnswers.forEach((ans, ai) => {
    sortedFindings.forEach((finding, fi) => {
      if (!isCandidate(ans, finding)) return;
      const reasonCorrect = (finding.acceptedReasonIds ?? [finding.correctReasonId]).includes(
        ans.reasonId,
      );
      const fixCorrect = (finding.acceptedFixIds ?? [finding.correctFixId]).includes(ans.fixId);
      const severityCorrect = (finding.acceptedSeverities ?? [finding.severity]).includes(ans.severity);
      candidates.push({
        answerIndex: ai,
        findingIndex: fi,
        tenths: earnedTenths(
          SEVERITY_WEIGHT[finding.severity],
          reasonCorrect,
          fixCorrect,
          severityCorrect,
        ),
        reasonCorrect,
        fixCorrect,
        severityCorrect,
      });
    });
  });
  return candidates;
}

function isAlternativeCandidate(
  answer: Answer['findings'][number],
  alternative: AcceptedFinding,
): boolean {
  if (!alternative.categories.includes(answer.category)) return false;
  return alternative.anchors.some(
    (outer) =>
      anchorContains(outer, {
        file: answer.fileId,
        side: answer.side,
        start: answer.start,
        end: answer.end,
      }),
  );
}

/**
 * 模範指摘に一致しなかった回答を別解（acceptedFindings）に 1 対 1 で照合する。
 * 一致した回答は誤指摘にせず、基準重大度の重み × weight の部分点を与える。
 */
function matchAlternatives(
  question: Question,
  sortedAnswers: Answer['findings'],
  matchedAnswerIds: Set<string>,
): AlternativeMatch[] {
  const alternatives = [...(question.acceptedFindings ?? [])].sort((a, b) =>
    a.id.localeCompare(b.id),
  );
  if (alternatives.length === 0) return [];
  const used = new Set<string>();
  const matches: AlternativeMatch[] = [];

  for (const ans of sortedAnswers) {
    if (matchedAnswerIds.has(ans.id)) continue;
    let chosen: AcceptedFinding | undefined;
    for (const alternative of alternatives) {
      if (used.has(alternative.id)) continue;
      if (!isAlternativeCandidate(ans, alternative)) continue;
      if (!chosen || alternative.weight > chosen.weight) chosen = alternative;
    }
    if (!chosen) continue;
    used.add(chosen.id);
    matches.push({
      acceptedId: chosen.id,
      answerId: ans.id,
      title: chosen.title,
      note: chosen.note,
      category: ans.category,
      severity: chosen.severity,
      weight: chosen.weight,
      earnedTenths: Math.round(SEVERITY_WEIGHT[chosen.severity] * 10 * chosen.weight),
    });
  }
  return matches;
}

export function scoreQuestion(
  question: Question,
  answer: Answer,
  mode: ExamMode = 'practice',
): QuestionScore {
  const clean = question.findings.length === 0;
  const base = {
    questionId: question.id,
    questionVersion: question.version,
    scoringVersion: scoringVersionFor(mode),
    clean,
  };

  if (clean) {
    const fp = answer.findings.length;
    return {
      ...base,
      score: fp === 0 ? 100 : 0,
      maxWeightTenths: 0,
      earnedTenths: 0,
      fpCount: fp,
      tpCount: 0,
      fnCount: 0,
      matches: [],
      missed: [],
      falsePositives: answer.findings.map((a) => ({
        answerId: a.id,
        category: a.category,
        severity: a.severity,
        fileId: a.fileId,
        side: a.side,
        start: a.start,
        end: a.end,
      })),
      alternativeMatches: [],
      discoveryRate: null,
      precision: fp === 0 ? null : 0,
      majorMisses: 0,
    };
  }

  const sortedFindings = [...question.findings].sort((a, b) => a.id.localeCompare(b.id));
  const sortedAnswers = [...answer.findings].sort((a, b) => a.id.localeCompare(b.id));
  const candidates = buildCandidates(question, answer);

  // 全ペアの重み行列（非候補は 0）。ハンガリアン法で 1 対 1 最大重みを求める。
  const weights: number[][] = sortedAnswers.map(() => sortedFindings.map(() => 0));
  for (const c of candidates) {
    weights[c.answerIndex][c.findingIndex] = c.tenths;
  }
  const assignment = maxWeightMatching(weights);

  const usedFindings = new Set<number>();
  const matches: MatchDetail[] = [];
  let earned = 0;

  assignment.forEach((findingIndex, answerIndex) => {
    if (findingIndex < 0) return;
    const candidate = candidates.find(
      (c) => c.answerIndex === answerIndex && c.findingIndex === findingIndex,
    );
    if (!candidate || candidate.tenths <= 0) return;
    const finding = sortedFindings[findingIndex];
    const ans = sortedAnswers[answerIndex];
    usedFindings.add(findingIndex);
    earned += candidate.tenths;
    matches.push({
      findingId: finding.id,
      answerId: ans.id,
      correctWeight: SEVERITY_WEIGHT[finding.severity],
      earnedTenths: candidate.tenths,
      reasonCorrect: candidate.reasonCorrect,
      fixCorrect: candidate.fixCorrect,
      severityCorrect: candidate.severityCorrect,
      category: finding.category,
    });
  });

  const matchedAnswers = new Set(matches.map((m) => m.answerId));
  const alternativeMatches = matchAlternatives(question, sortedAnswers, matchedAnswers);
  for (const alt of alternativeMatches) {
    matchedAnswers.add(alt.answerId);
    earned += alt.earnedTenths;
  }
  const falsePositives = sortedAnswers
    .filter((a) => !matchedAnswers.has(a.id))
    .map((a) => ({
      answerId: a.id,
      category: a.category,
      severity: a.severity,
      fileId: a.fileId,
      side: a.side,
      start: a.start,
      end: a.end,
    }));

  const missed: MissedFinding[] = sortedFindings
    .filter((_, index) => !usedFindings.has(index))
    .map((f) => ({
      findingId: f.id,
      title: f.title,
      category: f.category,
      severity: f.severity,
    }));

  const maxWeightTenths = sortedFindings.reduce(
    (sum, f) => sum + SEVERITY_WEIGHT[f.severity] * 10,
    0,
  );
  const fpCount = falsePositives.length;
  const numerator = earned - fpCount * 10;
  const ratio = maxWeightTenths === 0 ? 0 : numerator / maxWeightTenths;
  const score = Math.round(100 * Math.min(1, Math.max(0, ratio)));
  const tp = matches.length;
  const fn = missed.length;

  return {
    ...base,
    score,
    maxWeightTenths,
    earnedTenths: earned,
    fpCount,
    tpCount: tp,
    fnCount: fn,
    matches,
    missed,
    falsePositives,
    alternativeMatches,
    discoveryRate: tp + fn === 0 ? null : tp / (tp + fn),
    precision: tp + fpCount === 0 ? null : tp / (tp + fpCount),
    majorMisses: missed.filter((m) => m.severity === 'critical' || m.severity === 'high').length,
  };
}

/** 模擬試験の得点。未回答は 0 点として平均する。 */
export function scoreQuestions(
  entries: Array<{ question: Question; answer: Answer | null }>,
  mode: ExamMode = 'exam',
): { results: Array<{ question: Question; answer: Answer; score: QuestionScore }>; score: number } {
  const results = entries.map(({ question, answer }) => {
    const a = answer ?? emptyAnswer(question);
    return { question, answer: a, score: scoreQuestion(question, a, mode) };
  });
  const score =
    results.length === 0
      ? 0
      : results.reduce((sum, r) => sum + r.score.score, 0) / results.length;
  return { results, score: Math.round(score * 10) / 10 };
}

const ALL_CATEGORIES: Category[] = [
  'security',
  'concurrency',
  'database',
  'error-handling',
  'performance',
  'business-logic',
  'design',
  'testing',
  'ai-generated-errors',
];

export function computeDiagnostics(attempts: Attempt[]): Diagnostics {
  let tp = 0;
  let fp = 0;
  let fn = 0;
  let majorMisses = 0;
  let questionCount = 0;
  let scoreSum = 0;

  const categories = new Map<Category, CategoryStat>(
    ALL_CATEGORIES.map((category) => [
      category,
      { category, correctWeightTenths: 0, earnedTenths: 0, fpCount: 0, missed: 0, rate: null },
    ]),
  );

  for (const attempt of attempts) {
    scoreSum += attempt.score;
    for (const result of attempt.results) {
      const score = result.score;
      questionCount += 1;
      tp += score.tpCount;
      fp += score.fpCount;
      fn += score.fnCount;
      majorMisses += score.majorMisses;

      for (const match of score.matches) {
        const stat = categories.get(match.category);
        if (!stat) continue;
        stat.correctWeightTenths += match.correctWeight * 10;
        stat.earnedTenths += match.earnedTenths;
      }
      for (const missed of score.missed) {
        const stat = categories.get(missed.category);
        if (!stat) continue;
        stat.correctWeightTenths += SEVERITY_WEIGHT[missed.severity] * 10;
        stat.missed += 1;
      }
      for (const f of score.falsePositives) {
        const stat = categories.get(f.category);
        if (!stat) continue;
        stat.fpCount += 1;
      }
    }
  }

  const stats = [...categories.values()].map((stat) => ({
    ...stat,
    rate: stat.correctWeightTenths === 0 ? null : stat.earnedTenths / stat.correctWeightTenths,
  }));

  return {
    attempts: attempts.length,
    questionsAnswered: questionCount,
    averageScore: attempts.length === 0 ? null : Math.round((scoreSum / attempts.length) * 10) / 10,
    discoveryRate: tp + fn === 0 ? null : tp / (tp + fn),
    precision: tp + fp === 0 ? null : tp / (tp + fp),
    majorMisses,
    categories: stats,
  };
}
