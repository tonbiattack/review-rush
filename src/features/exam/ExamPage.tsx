import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { navigate } from '../../app/router';
import { ConfirmDialog } from '../../components/ConfirmDialog';
import { questions, getQuestion } from '../../content';
import { scoreQuestions } from '../../domain/scoring';
import {
  ATTEMPT_SCHEMA_VERSION,
  DIFFICULTIES,
  LANGUAGES,
  scoringVersionFor,
  type Answer,
  type AnswerFinding,
  type Attempt,
  type Difficulty,
  type ExamSession,
  type Language,
  type Question,
} from '../../domain/types';
import { useI18n } from '../../i18n/I18nProvider';
import { formatDuration } from '../../lib/format';
import { makeId } from '../../lib/id';
import {
  addAttempt,
  clearExamSession,
  loadExamSession,
  saveExamSession,
  StorageFullError,
} from '../../lib/storage';
import { isComplete } from '../review/findingValues';
import { ReviewWorkspace } from '../review/ReviewWorkspace';

const MAX_QUESTIONS = 50;
const MAX_MINUTES = 120;

function clamp(value: number, min: number, max: number): number {
  if (!Number.isFinite(value)) return min;
  return Math.min(max, Math.max(min, Math.round(value)));
}

function shuffle<T>(items: T[]): T[] {
  const copy = [...items];
  for (let index = copy.length - 1; index > 0; index -= 1) {
    const swap = Math.floor(Math.random() * (index + 1));
    [copy[index], copy[swap]] = [copy[swap], copy[index]];
  }
  return copy;
}

export function ExamPage() {
  const { t } = useI18n();
  const [session, setSession] = useState<ExamSession | null>(() => {
    const stored = loadExamSession();
    return stored && !stored.submitted ? stored : null;
  });

  const [count, setCount] = useState(5);
  const [minutes, setMinutes] = useState(30);
  const [languages, setLanguages] = useState<Language[]>([...LANGUAGES]);
  const [difficulties, setDifficulties] = useState<Difficulty[]>([...DIFFICULTIES]);
  const [aiAllowed, setAiAllowed] = useState(false);
  const [setupError, setSetupError] = useState<string | null>(null);

  const [now, setNow] = useState(() => Date.now());
  const [notice, setNotice] = useState<string | null>(null);
  const [confirmSubmit, setConfirmSubmit] = useState(false);
  const [confirmExit, setConfirmExit] = useState(false);
  const [confirmDiscard, setConfirmDiscard] = useState(false);
  const submittedRef = useRef(false);

  useEffect(() => {
    const stored = loadExamSession();
    if (stored?.submitted) clearExamSession();
  }, []);

  const available = useMemo(
    () =>
      questions.filter(
        (question) => languages.includes(question.language) && difficulties.includes(question.difficulty),
      ),
    [languages, difficulties],
  );

  function resetSession(next: ExamSession | null) {
    submittedRef.current = false;
    setSession(next);
    setNotice(null);
  }

  function start() {
    setSetupError(null);
    if (available.length < count) {
      setSetupError(t('exam.notEnough', { available: available.length }));
      return;
    }
    const picked = shuffle(available).slice(0, count);
    const startedAt = Date.now();
    const created: ExamSession = {
      id: makeId('exam'),
      config: {
        questionCount: count,
        durationMinutes: minutes,
        languages,
        difficulties,
      },
      questions: picked.map((question) => ({ id: question.id, version: question.version })),
      answers: [],
      current: 0,
      startedAt: new Date(startedAt).toISOString(),
      expiresAt: new Date(startedAt + minutes * 60_000).toISOString(),
      aiAllowed,
      submitted: false,
    };
    saveExamSession(created);
    resetSession(created);
    setNow(Date.now());
  }

  function persist(next: ExamSession) {
    saveExamSession(next);
    setSession(next);
  }

  function updateFindings(findings: AnswerFinding[]) {
    if (!session) return;
    const entry = session.questions[session.current];
    if (!entry) return;
    const existing = session.answers.find((answer) => answer.questionId === entry.id);
    const answer: Answer = {
      questionId: entry.id,
      questionVersion: entry.version,
      findings,
      elapsedMs: existing?.elapsedMs ?? 0,
      aiAllowed: session.aiAllowed,
    };
    persist({
      ...session,
      answers: [...session.answers.filter((candidate) => candidate.questionId !== entry.id), answer],
    });
  }

  function goTo(index: number) {
    if (!session) return;
    persist({ ...session, current: index });
  }

  function toggleAiAllowed(checked: boolean) {
    if (!session) return;
    persist({ ...session, aiAllowed: checked });
  }

  function hasAnswer(questionId: string): boolean {
    return session?.answers.some((answer) => answer.questionId === questionId) ?? false;
  }

  const finish = useCallback(
    (timedOut: boolean) => {
      if (!session || submittedRef.current) return;
      const entries = session.questions.flatMap((entry) => {
        const question = getQuestion(entry.id);
        if (!question) return [];
        const answer = session.answers.find((candidate) => candidate.questionId === entry.id) ?? null;
        return [{ question, answer }];
      });
      if (entries.length === 0) {
        setNotice(t('common.notFound'));
        return;
      }
      submittedRef.current = true;
      const { results, score } = scoreQuestions(entries, 'exam');
      const attempt: Attempt = {
        id: makeId('attempt'),
        schemaVersion: ATTEMPT_SCHEMA_VERSION,
        scoringVersion: scoringVersionFor('exam'),
        mode: 'exam',
        questions: session.questions,
        results: results.map((result) => ({
          questionId: result.question.id,
          questionVersion: result.question.version,
          answer: result.answer,
          score: result.score,
        })),
        score,
        startedAt: session.startedAt,
        submittedAt: new Date().toISOString(),
        timedOut,
      };
      try {
        addAttempt(attempt);
      } catch (error) {
        submittedRef.current = false;
        if (error instanceof StorageFullError) {
          setNotice(t('history.storageFull'));
          return;
        }
        throw error;
      }
      clearExamSession();
      navigate({ name: 'result', attemptId: attempt.id });
    },
    [session, t],
  );

  const remaining = session ? Math.max(0, Date.parse(session.expiresAt) - now) : 0;

  useEffect(() => {
    if (!session) return undefined;
    const timer = window.setInterval(() => {
      const next = Date.now();
      setNow(next);
      if (Date.parse(session.expiresAt) - next <= 0) finish(true);
    }, 1000);
    return () => window.clearInterval(timer);
  }, [session, finish]);

  if (!session) {
    return (
      <section className="page">
        <div className="page-head">
          <div>
            <h1>{t('exam.heading')}</h1>
            <p className="lead">{t('exam.lead')}</p>
          </div>
        </div>

        <form
          className="exam-setup"
          onSubmit={(event) => {
            event.preventDefault();
            start();
          }}
        >
          <div className="form-row">
            <label className="field">
              <span>{t('exam.setup.count')}</span>
              <input
                type="number"
                min={1}
                max={MAX_QUESTIONS}
                value={count}
                onChange={(event) => setCount(clamp(Number(event.target.value), 1, MAX_QUESTIONS))}
              />
              <small className="muted">{t('exam.countHint', { max: MAX_QUESTIONS })}</small>
            </label>

            <label className="field">
              <span>{t('exam.setup.minutes')}</span>
              <input
                type="number"
                min={1}
                max={MAX_MINUTES}
                value={minutes}
                onChange={(event) => setMinutes(clamp(Number(event.target.value), 1, MAX_MINUTES))}
              />
              <small className="muted">{t('exam.minutesHint')}</small>
            </label>
          </div>

          <fieldset className="checkbox-group">
            <legend>{t('exam.setup.languages')}</legend>
            {LANGUAGES.map((language) => (
              <label className="check" key={language}>
                <input
                  type="checkbox"
                  checked={languages.includes(language)}
                  onChange={() =>
                    setLanguages((current) =>
                      current.includes(language) ? current.filter((value) => value !== language) : [...current, language],
                    )
                  }
                />
                {t(`language.${language}`)}
              </label>
            ))}
          </fieldset>

          <fieldset className="checkbox-group">
            <legend>{t('exam.setup.difficulties')}</legend>
            {DIFFICULTIES.map((difficulty) => (
              <label className="check" key={difficulty}>
                <input
                  type="checkbox"
                  checked={difficulties.includes(difficulty)}
                  onChange={() =>
                    setDifficulties((current) =>
                      current.includes(difficulty)
                        ? current.filter((value) => value !== difficulty)
                        : [...current, difficulty],
                    )
                  }
                />
                {t(`difficulty.${difficulty}`)}
              </label>
            ))}
          </fieldset>

          <p className="muted small">{t('list.count', { count: available.length })}</p>

          <label className="check">
            <input type="checkbox" checked={aiAllowed} onChange={(event) => setAiAllowed(event.target.checked)} />
            {t('exam.aiAllowed')}
          </label>
          <p className="muted small">{t('exam.shuffleHint')}</p>

          {setupError ? (
            <p className="callout callout--warn" role="status">
              {setupError}
            </p>
          ) : null}
          {!setupError && available.length === 0 ? (
            <p className="callout callout--warn">{t('exam.startEmpty')}</p>
          ) : null}

          <button
            type="submit"
            className="button button--primary"
            disabled={languages.length === 0 || difficulties.length === 0}
          >
            {t('exam.start')}
          </button>
        </form>
      </section>
    );
  }

  const entry = session.questions[session.current];
  const question: Question | undefined = entry ? getQuestion(entry.id) : undefined;
  const answer = session.answers.find((candidate) => candidate.questionId === entry?.id);
  const unanswered = session.questions.filter((item) => !hasAnswer(item.id)).length;

  function requestSubmit() {
    setNotice(null);
    const hasIncomplete =
      session?.answers.some((candidate) =>
        candidate.findings.some((finding) => !isComplete(finding, 'exam')),
      ) ?? false;
    if (hasIncomplete) {
      setNotice(t('exam.incompleteFindings'));
      return;
    }
    if (unanswered > 0) {
      setConfirmSubmit(true);
      return;
    }
    finish(false);
  }

  return (
    <section className="page exam">
      <header className="exam-bar">
        <div className="exam-bar__left">
          <span className="badge badge--warn">{t('review.exam')}</span>
          <span className={`exam-timer${remaining < 60_000 ? ' is-urgent' : ''}`} role="timer">
            {t('exam.remaining', { time: formatDuration(remaining) })}
          </span>
        </div>
        <div className="exam-bar__middle">
          {t('exam.progress', { current: session.current + 1, total: session.questions.length })}
        </div>
        <div className="actions-inline">
          <button type="button" className="button button--primary button--sm" onClick={requestSubmit}>
            {t('exam.submit')}
          </button>
          <button type="button" className="button button--ghost button--sm" onClick={() => setConfirmExit(true)}>
            {t('exam.exitExam')}
          </button>
        </div>
      </header>

      {notice ? (
        <p className="callout callout--warn" role="status">
          {notice}
        </p>
      ) : null}

      <div className="exam-layout">
        <div className="exam-main">
          <h2 className="exam-question-label">{t('exam.questionLabel', { n: session.current + 1 })}</h2>
          {question ? (
            <ReviewWorkspace
              key={question.id}
              question={question}
              findings={answer?.findings ?? []}
              onFindingsChange={updateFindings}
              mode="exam"
              optionSeed={session.id}
            />
          ) : (
            <p className="callout callout--warn">{t('common.notFound')}</p>
          )}

          <div className="actions">
            <button
              type="button"
              className="button button--ghost"
              onClick={() => goTo(session.current - 1)}
              disabled={session.current === 0}
            >
              {t('exam.prev')}
            </button>
            {!answer ? (
              <button type="button" className="button button--ghost" onClick={() => updateFindings([])}>
                {t('review.approve')}
              </button>
            ) : null}
            <button
              type="button"
              className="button button--primary"
              onClick={() => goTo(session.current + 1)}
              disabled={session.current >= session.questions.length - 1}
            >
              {t('exam.next')}
            </button>
          </div>
        </div>

        <aside className="exam-aside" aria-label={t('exam.navigator')}>
          <h2>{t('exam.navigator')}</h2>
          <ol className="navigator">
            {session.questions.map((item, index) => {
              const answered = hasAnswer(item.id);
              return (
                <li key={item.id}>
                  <button
                    type="button"
                    className={`navigator__item ${answered ? 'is-answered' : 'is-unanswered'}${
                      index === session.current ? ' is-current' : ''
                    }`}
                    aria-current={index === session.current ? 'step' : undefined}
                    aria-label={`${t('exam.questionLabel', { n: index + 1 })} ${answered ? t('exam.answered') : t('exam.unanswered')}`}
                    onClick={() => goTo(index)}
                  >
                    {index + 1}
                  </button>
                </li>
              );
            })}
          </ol>

          <label className="check">
            <input
              type="checkbox"
              checked={session.aiAllowed}
              onChange={(event) => toggleAiAllowed(event.target.checked)}
            />
            {t('exam.aiAllowed')}
          </label>

          <button type="button" className="button button--danger button--sm" onClick={() => setConfirmDiscard(true)}>
            {t('exam.discard')}
          </button>
        </aside>
      </div>

      <ConfirmDialog
        open={confirmSubmit}
        title={t('exam.submit')}
        message={t('exam.submitQuestion', { unanswered })}
        confirmLabel={t('exam.submit')}
        cancelLabel={t('common.cancel')}
        onCancel={() => setConfirmSubmit(false)}
        onConfirm={() => {
          setConfirmSubmit(false);
          finish(false);
        }}
      />

      <ConfirmDialog
        open={confirmExit}
        title={t('exam.exitExam')}
        message={t('exam.exitConfirm')}
        confirmLabel={t('common.confirm')}
        cancelLabel={t('common.cancel')}
        onCancel={() => setConfirmExit(false)}
        onConfirm={() => {
          setConfirmExit(false);
          navigate({ name: 'list' });
        }}
      />

      <ConfirmDialog
        open={confirmDiscard}
        title={t('exam.discard')}
        message={t('exam.discardConfirm')}
        confirmLabel={t('exam.discard')}
        cancelLabel={t('common.cancel')}
        danger
        onCancel={() => setConfirmDiscard(false)}
        onConfirm={() => {
          setConfirmDiscard(false);
          clearExamSession();
          resetSession(null);
        }}
      />
    </section>
  );
}
