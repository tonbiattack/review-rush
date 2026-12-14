import { useEffect, useRef, useState } from 'react';
import { navigate } from '../../app/router';
import { ConfirmDialog } from '../../components/ConfirmDialog';
import { getQuestion } from '../../content';
import { scoreQuestion } from '../../domain/scoring';
import {
  ATTEMPT_SCHEMA_VERSION,
  SCORING_VERSION,
  type Answer,
  type AnswerFinding,
  type Attempt,
} from '../../domain/types';
import { useI18n } from '../../i18n/I18nProvider';
import { makeId } from '../../lib/id';
import { addAttempt, StorageFullError } from '../../lib/storage';
import { isComplete } from '../review/findingValues';
import { ReviewWorkspace } from '../review/ReviewWorkspace';

interface PracticePageProps {
  questionId: string;
}

export function PracticePage({ questionId }: PracticePageProps) {
  const { t } = useI18n();
  const question = getQuestion(questionId);
  const [findings, setFindings] = useState<AnswerFinding[]>([]);
  const [confirmEmpty, setConfirmEmpty] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const startedAtRef = useRef(0);

  useEffect(() => {
    startedAtRef.current = Date.now();
  }, [question?.id]);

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

  function submit() {
    if (!question || submitting) return;
    const incomplete = findings.some((finding) => !isComplete(finding));
    if (incomplete) {
      setNotice(t('review.submitIncomplete'));
      return;
    }
    setSubmitting(true);
    const now = Date.now();
    const startedAt = startedAtRef.current || now;
    const answer: Answer = {
      questionId: question.id,
      questionVersion: question.version,
      findings,
      elapsedMs: now - startedAt,
      aiAllowed: false,
    };
    const questionScore = scoreQuestion(question, answer);
    const attempt: Attempt = {
      id: makeId('attempt'),
      schemaVersion: ATTEMPT_SCHEMA_VERSION,
      scoringVersion: SCORING_VERSION,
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

      <ReviewWorkspace question={question} findings={findings} onFindingsChange={setFindings} />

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
