import { useEffect, useState } from 'react';
import { navigate } from '../../app/router';
import { ConfirmDialog } from '../../components/ConfirmDialog';
import { ShareBox } from '../../components/ShareBox';
import { getQuestion } from '../../content';
import { scoreQuestion } from '../../domain/scoring';
import {
  ATTEMPT_SCHEMA_VERSION,
  scoringVersionFor,
  type Answer,
  type AnswerFinding,
  type Attempt,
} from '../../domain/types';
import { useI18n } from '../../i18n/I18nProvider';
import { makeId } from '../../lib/id';
import { formatDuration } from '../../lib/format';
import { questionShareText } from '../../lib/share';
import { addAttempt, StorageFullError } from '../../lib/storage';
import { isComplete } from '../review/findingValues';
import { ReviewWorkspace } from '../review/ReviewWorkspace';

interface PracticePageProps {
  questionId: string;
}

export function PracticePage({ questionId }: PracticePageProps) {
  const { t, lang } = useI18n();
  const question = getQuestion(questionId);
  const [findings, setFindings] = useState<AnswerFinding[]>([]);
  const [confirmEmpty, setConfirmEmpty] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [startedAt] = useState(() => Date.now());
  const [now, setNow] = useState(() => Date.now());

  useEffect(() => {
    const timer = window.setInterval(() => setNow(Date.now()), 1000);
    return () => window.clearInterval(timer);
  }, []);

  if (!question) {
    return (
      <section className="page">
        <h1>{t('common.notFound')}</h1>
        <p>
          <a href="#/">{t('common.backHome')}</a>
        </p>
      </section>
    );
  }

  const elapsed = now - startedAt;

  function submit() {
    if (!question || submitting) return;
    const incomplete = findings.some((finding) => !isComplete(finding, 'practice'));
    if (incomplete) {
      setNotice(t('review.submitIncomplete'));
      return;
    }
    setSubmitting(true);
    const now = Date.now();
    const answer: Answer = {
      questionId: question.id,
      questionVersion: question.version,
      findings,
      elapsedMs: now - startedAt,
      aiAllowed: false,
    };
    const questionScore = scoreQuestion(question, answer, 'practice');
    const attempt: Attempt = {
      id: makeId('attempt'),
      schemaVersion: ATTEMPT_SCHEMA_VERSION,
      scoringVersion: scoringVersionFor('practice'),
      mode: 'practice',
      questions: [{ id: question.id, version: question.version }],
      results: [
        {
          questionId: question.id,
          questionVersion: question.version,
          answer,
          score: questionScore,
        },
      ],
      score: questionScore.score,
      startedAt: new Date(startedAt).toISOString(),
      submittedAt: new Date(now).toISOString(),
      timedOut: false,
    };

    try {
      addAttempt(attempt);
    } catch (error) {
      setSubmitting(false);
      if (error instanceof StorageFullError) {
        setNotice(t('history.storageFull'));
        return;
      }
      throw error;
    }
    navigate({ name: 'result', attemptId: attempt.id });
  }

  function handleSubmitClick() {
    setNotice(null);
    if (findings.length === 0) {
      setConfirmEmpty(true);
      return;
    }
    submit();
  }

  return (
    <section className="page">
      <nav className="breadcrumb" aria-label={t('common.backHome')}>
        <a href="#/">{t('list.heading')}</a>
      </nav>

      <details className="practice-guide">
        <summary>{t('practice.guide.title')}</summary>
        <div className="practice-guide__body">
          <p className="hint">{t('practice.guide.lead')}</p>
          <h2>{t('practice.guide.steps')}</h2>
          <ol>
            {(
              [
                'practice.guide.step1',
                'practice.guide.step2',
                'practice.guide.step3',
                'practice.guide.step4',
                'practice.guide.step5',
              ] as const
            ).map((key) => (
              <li key={key}>{t(key)}</li>
            ))}
          </ol>
          <h2>{t('practice.guide.termsTitle')}</h2>
          <dl>
            {(
              [
                ['practice.guide.termDiff', 'practice.guide.termDiffDesc'],
                ['practice.guide.termFinding', 'practice.guide.termFindingDesc'],
                ['practice.guide.termReason', 'practice.guide.termReasonDesc'],
                ['practice.guide.termFix', 'practice.guide.termFixDesc'],
                ['practice.guide.termSeverity', 'practice.guide.termSeverityDesc'],
                ['practice.guide.termFalsePositive', 'practice.guide.termFalsePositiveDesc'],
              ] as const
            ).map(([term, desc]) => (
              <div key={term}>
                <dt>{t(term)}</dt>
                <dd>{t(desc)}</dd>
              </div>
            ))}
          </dl>
        </div>
      </details>

      <div className="hud" aria-hidden="true">
        <span className="hud__pill">{t('review.timeSpent', { time: formatDuration(elapsed) })}</span>
        <span className="hud__pill">{t('review.answerCount', { count: findings.length })}</span>
      </div>

      <ReviewWorkspace
        question={question}
        findings={findings}
        onFindingsChange={setFindings}
        mode="practice"
      />

      {notice ? (
        <p className="callout callout--warn" role="status">
          {notice}
        </p>
      ) : null}

      <div className="actions">
        <button type="button" className="button button--ghost" onClick={() => navigate({ name: 'list' })}>
          {t('common.cancel')}
        </button>
        <button
          type="button"
          className="button button--ghost"
          onClick={() => {
            setNotice(null);
            submit();
          }}
          disabled={submitting || findings.length > 0}
        >
          {t('review.approve')}
        </button>
        <button type="button" className="button button--primary" onClick={handleSubmitClick} disabled={submitting}>
          {t('review.submit')}
        </button>
      </div>

      <ShareBox
        title={t('share.questionTitle')}
        hint={t('share.questionHint')}
        text={questionShareText(question, lang)}
      />

      <ConfirmDialog
        open={confirmEmpty}
        title={t('review.submit')}
        message={t('review.confirmApprove')}
        confirmLabel={t('common.yes')}
        cancelLabel={t('common.cancel')}
        onCancel={() => setConfirmEmpty(false)}
        onConfirm={() => {
          setConfirmEmpty(false);
          submit();
        }}
      />
    </section>
  );
}


