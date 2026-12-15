import { useMemo, useState } from 'react';
import { routeHref } from '../../app/router';
import { CategoryBadge, DifficultyBadge, SeverityBadge } from '../../components/Badges';
import { CodeBlock } from '../../components/CodeBlock';
import { ShareBox } from '../../components/ShareBox';
import { getQuestion, questions } from '../../content';
import type {
  AnchorSide,
  Attempt,
  AttemptQuestionResult,
  CorrectFinding,
  FindingReference,
  Question,
} from '../../domain/types';
import { pickNextQuestionId } from '../../domain/nextQuestion';
import { streakFeedback } from '../../domain/studyStreak';
import { useI18n } from '../../i18n/I18nProvider';
import { formatAnchorLabel, formatDateTime, formatPercent, formatScore } from '../../lib/format';
import { attemptShareText } from '../../lib/share';
import { loadAttempts, loadSettings } from '../../lib/storage';
import { optionText } from '../review/options';

interface ResultsPageProps {
  attemptId: string;
}

function anchorText(
  question: Question | undefined,
  fileId: string,
  side: AnchorSide,
  start: number | undefined,
  end: number | undefined,
  wholeFileLabel: string,
  lang: 'ja' | 'en',
): string {
  const path = question?.files.find((file) => file.id === fileId)?.path ?? fileId;
  return formatAnchorLabel({ fileId, side, start, end }, path, wholeFileLabel, lang);
}

function References({ references }: { references: FindingReference[] }) {
  const { t, lang } = useI18n();
  if (references.length === 0) return null;
  return (
    <div className="references">
      <h5>{t('results.references')}</h5>
      <ul className="reference-list">
        {references.map((reference) => (
          <li key={reference.url}>
            <a href={reference.url} target="_blank" rel="noopener noreferrer">
              {reference.title[lang]}
              <span aria-hidden="true"> ↗</span>
            </a>
          </li>
        ))}
      </ul>
    </div>
  );
}

function Verdict({ ok, labelOk, labelBad }: { ok: boolean; labelOk: string; labelBad: string }) {
  return <span className={ok ? 'verdict is-ok' : 'verdict is-bad'}>{ok ? labelOk : labelBad}</span>;
}

type Rank = 'S' | 'A' | 'B' | 'C' | 'D';

/** 得点と見逃し・誤検知からゲーム風のランクを決める。 */
function rankOf(score: { score: number; fnCount: number; fpCount: number }): Rank {
  if (score.fnCount === 0 && score.fpCount === 0 && score.score >= 95) return 'S';
  if (score.score >= 80) return 'A';
  if (score.score >= 60) return 'B';
  if (score.score >= 30) return 'C';
  return 'D';
}

/**
 * 修正例が「どのファイルの何行目に入るのか」を示すパネル。
 * ファイル全体をハイライト付きで並べ、修正コードを真下に置く。
 */
function CorrectionPanel({ question, finding }: { question: Question; finding: CorrectFinding }) {
  const { t } = useI18n();
  const anchor = finding.anchors[0];
  if (!anchor || !finding.correctedCode) return null;

  const file = question.files.find((candidate) => candidate.id === anchor.file);
  const source = anchor.side === 'old' ? file?.before : file?.after;
  const lines = (source ?? '').split('\n');
  const start = anchor.side === 'file' || !anchor.start ? 1 : anchor.start;
  const end = anchor.side === 'file' ? lines.length : Math.max(start, anchor.end ?? start);
  const path = file?.path ?? anchor.file;
  const language = file?.language ?? 'go';

  const hint =
    anchor.side === 'file'
      ? t('results.placementHintFile', { path })
      : start === end
        ? t('results.placementHintLine', { path, line: start })
        : t('results.placementHintRange', { path, start, end });

  return (
    <figure className="placement">
      <figcaption className="placement__head">
        <span className="placement__label">{t('results.whereToApply')}</span>
        <code className="placement__target">{path}</code>
      </figcaption>
      <p className="placement__hint">{hint}</p>
      {source ? (
        <div className="placement__context" aria-label={t('results.contextLabel')}>
          <CodeBlock
            code={source}
            language={language}
            startLine={1}
            mark={anchor.side === 'file' ? undefined : { start, end }}
          />
        </div>
      ) : null}
      <div className="placement__arrow" aria-hidden="true">
        ↓
      </div>
      <div className="placement__after">
        <span className="placement__caption">{t('results.correctedCode')}</span>
        <CodeBlock code={finding.correctedCode} language={language} startLine={start} />
      </div>
      <p className="placement__note">{t('results.placementNote')}</p>
    </figure>
  );
}

function AnswerReview({ questionId, result }: { questionId: string; result: AttemptQuestionResult }) {
  const { t, lang } = useI18n();
  const question = getQuestion(questionId);
  const answerFindings = new Map(result.answer.findings.map((finding) => [finding.id, finding]));
  const correctFindings = new Map((question?.findings ?? []).map((finding) => [finding.id, finding]));
  const score = result.score;
  const rank = rankOf(score);
  const alternativeMatches = score.alternativeMatches ?? [];

  const related = question
    ? questions
        .filter((candidate) => candidate.id !== question.id)
        .filter((candidate) =>
          candidate.findings.some((finding) =>
            question.findings.some((mine) => mine.category === finding.category),
          ),
        )
        .slice(0, 4)
    : [];

  function correctOf(findingId: string): CorrectFinding | undefined {
    return correctFindings.get(findingId);
  }

  return (
    <article className="result-card" id={`result-${questionId}`} aria-labelledby={`result-title-${questionId}`}>
      <header className="result-card__head">
        <div>
          <h2 id={`result-title-${questionId}`}>{question?.title[lang] ?? questionId}</h2>
          <p className="muted small">
            <span className="badge badge--muted">{t('results.scorePerQuestion')}</span>
          </p>
        </div>
        <div className="result-card__score">
          <span
            className={`rank-medal rank-medal--${rank.toLowerCase()}`}
            aria-label={`${t('results.rank')}: ${rank}`}
          >
            {rank}
          </span>
          <div className="score-pill" aria-label={t('results.scorePerQuestion')}>
            {formatScore(score.score)}
            <span>/100</span>
          </div>
        </div>
      </header>

      {score.fnCount === 0 || score.fpCount === 0 ? (
        <div className="medal-row">
          {score.fnCount === 0 ? <span className="medal">{t('results.noMissed')}</span> : null}
          {score.fpCount === 0 ? <span className="medal">{t('results.noFalsePositive')}</span> : null}
        </div>
      ) : null}

      <dl className="metric-row">
        <div>
          <dt>{t('results.discovery')}</dt>
          <dd>{formatPercent(score.discoveryRate) ?? t('results.notApplicable')}</dd>
        </div>
        <div>
          <dt>{t('results.precision')}</dt>
          <dd>{formatPercent(score.precision) ?? t('results.notApplicable')}</dd>
        </div>
        <div>
          <dt>{t('results.majorMisses')}</dt>
          <dd>{score.majorMisses}</dd>
        </div>
      </dl>

      {!question ? (
        <p className="callout callout--warn">{t('common.notFound')}</p>
      ) : null}

      {question && score.clean ? <p className="callout callout--ok">{t('results.cleanQuestion')}</p> : null}

      {question && score.clean && question.cleanReview ? (
        <section className="result-section clean-review">
          <h3>{t('results.cleanReviewHeading')}</h3>
          <p>{question.cleanReview.explanation[lang]}</p>
          <References references={question.cleanReview.references} />
        </section>
      ) : null}

      {score.matches.length > 0 ? (
        <section className="result-section">
          <h3>{t('results.matched')}</h3>
          <ul className="match-list">
            {score.matches.map((match) => {
              const correct = correctOf(match.findingId);
              const answerFinding = answerFindings.get(match.answerId);
              return (
                <li className="match-item" key={match.findingId}>
                  <div className="match-item__head">
                    <h4>{correct?.title[lang] ?? match.findingId}</h4>
                    <span className="score-delta">+{formatScore(match.earnedTenths / 10)}</span>
                  </div>
                  <div className="badges">
                    {correct ? <CategoryBadge category={correct.category} /> : null}
                    {correct ? <SeverityBadge severity={correct.severity} /> : null}
                  </div>

                  {answerFinding && question ? (
                    <div className="compare">
                      <div className="compare__col">
                        <h5>{t('results.yourAnswer')}</h5>
                        <p className="anchor">
                          {anchorText(question, answerFinding.fileId, answerFinding.side, answerFinding.start, answerFinding.end, t('review.anchorFile'), lang)}
                        </p>
                        <p>{optionText(question, 'reason', answerFinding.reasonId, lang) ?? '—'}</p>
                        <p>{optionText(question, 'fix', answerFinding.fixId, lang) ?? '—'}</p>
                        <p className="muted small">{t(`severity.${answerFinding.severity}`)}</p>
                      </div>
                      <div className="compare__verdicts">
                        <Verdict ok={match.reasonCorrect} labelOk={t('results.reasonCorrect')} labelBad={t('results.reasonWrong')} />
                        <Verdict ok={match.fixCorrect} labelOk={t('results.fixCorrect')} labelBad={t('results.fixWrong')} />
                        <Verdict
                          ok={match.severityCorrect}
                          labelOk={t('results.severityCorrect')}
                          labelBad={t('results.severityWrong')}
                        />
                        {question ? (
                          <p className="hint">
                            {t('results.correctReason')}: {optionText(question, 'reason', correct?.correctReasonId ?? '', lang) ?? '—'}
                          </p>
                        ) : null}
                        {question ? (
                          <p className="hint">
                            {t('results.correctFix')}: {optionText(question, 'fix', correct?.correctFixId ?? '', lang) ?? '—'}
                          </p>
                        ) : null}
                        {!match.severityCorrect && correct ? (
                          <p className="hint">{t('results.severityWas', { severity: t(`severity.${correct.severity}`) })}</p>
                        ) : null}
                      </div>
                    </div>
                  ) : null}

                  {correct ? (
                    <div className="explanation">
                      <h5>{t('results.explanation')}</h5>
                      <p>{correct.explanation[lang]}</p>
                      <References references={correct.references} />
                    </div>
                  ) : null}
                  {question && correct ? <CorrectionPanel question={question} finding={correct} /> : null}
                </li>
              );
            })}
          </ul>
        </section>
      ) : null}

      {alternativeMatches.length > 0 ? (
        <section className="result-section">
          <h3>{t('results.alternativeMatches')}</h3>
          <ul className="match-list">
            {alternativeMatches.map((alternative) => {
              const answerFinding = answerFindings.get(alternative.answerId);
              return (
                <li className="match-item match-item--alternative" key={alternative.acceptedId}>
                  <div className="match-item__head">
                    <h4>{alternative.title[lang]}</h4>
                    <span className="score-delta">+{formatScore(alternative.earnedTenths / 10)}</span>
                  </div>
                  <div className="badges">
                    <CategoryBadge category={alternative.category} />
                    <SeverityBadge severity={alternative.severity} />
                  </div>
                  <p>{alternative.note[lang]}</p>
                  {question && answerFinding ? (
                    <p className="anchor">
                      {anchorText(
                        question,
                        answerFinding.fileId,
                        answerFinding.side,
                        answerFinding.start,
                        answerFinding.end,
                        t('review.anchorFile'),
                        lang,
                      )}
                    </p>
                  ) : null}
                </li>
              );
            })}
          </ul>
        </section>
      ) : null}

      {score.missed.length > 0 ? (
        <section className="result-section">
          <h3>{t('results.missed')}</h3>
          <ul className="match-list">
            {score.missed.map((missed) => {
              const correct = correctOf(missed.findingId);
              return (
                <li className="match-item match-item--missed" key={missed.findingId}>
                  <div className="match-item__head">
                    <h4>{missed.title[lang]}</h4>
                    <span className="badge badge--warn">{t('results.missed')}</span>
                  </div>
                  <div className="badges">
                    <CategoryBadge category={missed.category} />
                    <SeverityBadge severity={missed.severity} />
                  </div>
                  {question && correct?.anchors[0] ? (
                    <p className="anchor">
                      {anchorText(
                        question,
                        correct.anchors[0].file,
                        correct.anchors[0].side,
                        correct.anchors[0].start,
                        correct.anchors[0].end,
                        t('review.anchorFile'),
                        lang,
                      )}
                    </p>
                  ) : null}
                  {correct ? (
                    <>
                      <p>{correct.explanation[lang]}</p>
                      <References references={correct.references} />
                    </>
                  ) : null}
                  {question && correct ? <CorrectionPanel question={question} finding={correct} /> : null}
                </li>
              );
            })}
          </ul>
        </section>
      ) : null}

      {score.falsePositives.length > 0 ? (
        <section className="result-section">
          <h3>{t('results.falsePositive')}</h3>
          <ul className="match-list">
            {score.falsePositives.map((falsePositive) => {
              const answerFinding = answerFindings.get(falsePositive.answerId);
              return (
                <li className="match-item match-item--fp" key={falsePositive.answerId}>
                  <div className="badges">
                    <CategoryBadge category={falsePositive.category} />
                    <SeverityBadge severity={falsePositive.severity} />
                  </div>
                  {question ? (
                    <p className="anchor">
                      {anchorText(question, falsePositive.fileId, falsePositive.side, falsePositive.start, falsePositive.end, t('review.anchorFile'), lang)}
                    </p>
                  ) : null}
                  {answerFinding && question ? (
                    <p>{optionText(question, 'reason', answerFinding.reasonId, lang) ?? '—'}</p>
                  ) : null}
                  <p className="hint">{t('results.unmatchedNote')}</p>
                </li>
              );
            })}
          </ul>
        </section>
      ) : null}

      {related.length > 0 ? (
        <section className="related">
          <h3>{t('results.related')}</h3>
          <ul>
            {related.map((candidate) => (
              <li key={candidate.id}>
                <a href={routeHref({ name: 'practice', questionId: candidate.id })}>{candidate.title[lang]}</a>{' '}
                <DifficultyBadge difficulty={candidate.difficulty} />
              </li>
            ))}
          </ul>
        </section>
      ) : null}
    </article>
  );
}

export function ResultsPage({ attemptId }: ResultsPageProps) {
  const { t, lang } = useI18n();
  const [showStreak] = useState(() => loadSettings().showStreak);
  const attempts = useMemo(() => loadAttempts(), []);
  const attempt: Attempt | null = attempts.find((candidate) => candidate.id === attemptId) ?? null;
  const feedback = useMemo(
    () => (showStreak ? streakFeedback(attempts, attemptId) : null),
    [attempts, attemptId, showStreak],
  );

  if (!attempt) {
    return (
      <section className="page">
        <h1>{t('common.notFound')}</h1>
        <p>
          <a href="#/">{t('common.backHome')}</a>
        </p>
      </section>
    );
  }

  const totals = attempt.results.reduce(
    (accumulator, result) => ({
      tp: accumulator.tp + result.score.tpCount,
      fn: accumulator.fn + result.score.fnCount,
      fp: accumulator.fp + result.score.fpCount,
      major: accumulator.major + result.score.majorMisses,
    }),
    { tp: 0, fn: 0, fp: 0, major: 0 },
  );
  const discovery = totals.tp + totals.fn === 0 ? null : totals.tp / (totals.tp + totals.fn);
  const precision = totals.tp + totals.fp === 0 ? null : totals.tp / (totals.tp + totals.fp);
  const singleQuestionId = attempt.results.length === 1 ? attempt.results[0].questionId : null;
  const nextQuestionId = singleQuestionId
    ? pickNextQuestionId(singleQuestionId, questions, attempts)
    : null;

  function scrollTo(questionId: string) {
    const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    document.getElementById(`result-${questionId}`)?.scrollIntoView({
      behavior: reducedMotion ? 'auto' : 'smooth',
      block: 'start',
    });
  }

  function renderActions(className: string) {
    const nextIsPrimary = Boolean(singleQuestionId && nextQuestionId);
    return (
      <div className={className} role="group" aria-label={t('results.resultActions')}>
        {singleQuestionId && nextQuestionId ? (
          <a className="button button--primary" href={routeHref({ name: 'practice', questionId: nextQuestionId })}>
            {t('results.next')}
          </a>
        ) : null}
        {singleQuestionId ? (
          <a className="button" href={routeHref({ name: 'practice', questionId: singleQuestionId })}>
            {t('results.retry')}
          </a>
        ) : null}
        <a
          className={nextIsPrimary ? 'button' : 'button button--primary'}
          href="#/"
        >
          {t('results.backToList')}
        </a>
      </div>
    );
  }

  return (
    <section className="page">
      <nav className="breadcrumb" aria-label={t('list.heading')}>
        <a href="#/">{t('list.heading')}</a>
      </nav>

      <header className="results-head">
        <div>
          <h1>{t('results.heading')}</h1>
          <p className="muted small">{formatDateTime(attempt.submittedAt, lang)}</p>
          <p className="muted small">
            <span className={`badge ${attempt.mode === 'exam' ? 'badge--warn' : 'badge--muted'}`}>
              {t(`review.${attempt.mode}`)}
            </span>{' '}
            {t('exam.setup.count')}: {attempt.results.length}
          </p>
        </div>
        <div className="score-hero">
          <span className="score-hero__value">{formatScore(attempt.score)}</span>
          <span className="score-hero__unit">/ 100</span>
        </div>
      </header>

      {attempt.timedOut ? (
        <p className="callout callout--warn" role="status">
          {t('results.timedOut')}
        </p>
      ) : null}

      <dl className="metric-grid">
        <div className="metric">
          <dt>{t('results.discovery')}</dt>
          <dd>{formatPercent(discovery) ?? t('results.notApplicable')}</dd>
        </div>
        <div className="metric">
          <dt>{t('results.precision')}</dt>
          <dd>{formatPercent(precision) ?? t('results.notApplicable')}</dd>
        </div>
        <div className="metric">
          <dt>{t('results.majorMisses')}</dt>
          <dd>{totals.major}</dd>
        </div>
        <div className="metric">
          <dt>{t('exam.setup.count')}</dt>
          <dd>{attempt.results.length}</dd>
        </div>
      </dl>

      {renderActions('actions actions--top')}

      {feedback ? (
        <p className="streak-note" role="status">
          {feedback.kind === 'new-best'
            ? t('history.streakNewBest', { days: feedback.days })
            : t('history.streakResultNote', { days: feedback.days })}
        </p>
      ) : null}

      <p className="muted small">
        <a href={routeHref({ name: 'scoring' })}>{t('results.scoringLink')}</a>
      </p>

      <ShareBox
        title={t('share.resultTitle')}
        hint={t('share.resultHint')}
        text={attemptShareText(attempt, lang)}
      />

      {attempt.results.length > 1 ? (
        <nav className="result-nav" aria-label={t('results.heading')}>
          {attempt.results.map((result, index) => {
            const question = getQuestion(result.questionId);
            return (
              <button key={result.questionId} type="button" className="button button--ghost button--sm" onClick={() => scrollTo(result.questionId)}>
                {index + 1}. {question?.title[lang] ?? result.questionId} — {formatScore(result.score.score)}
              </button>
            );
          })}
        </nav>
      ) : null}

      <div className="result-cards">
        {attempt.results.map((result) => (
          <AnswerReview key={result.questionId} questionId={result.questionId} result={result} />
        ))}
      </div>

      {renderActions('actions')}
    </section>
  );
}
