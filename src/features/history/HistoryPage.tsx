import { useMemo, useRef, useState, type ChangeEvent } from 'react';
import { routeHref } from '../../app/router';
import { ConfirmDialog } from '../../components/ConfirmDialog';
import { getQuestion } from '../../content';
import { computeDiagnostics } from '../../domain/scoring';
import { computeStudyStreak } from '../../domain/studyStreak';
import type { Attempt, AttemptQuestionResult } from '../../domain/types';
import { useI18n } from '../../i18n/I18nProvider';
import { formatDateTime, formatPercent, formatScore } from '../../lib/format';
import {
  clearAttempts,
  deleteAttempt,
  drainStorageNotices,
  ImportError,
  loadAttempts,
  loadSettings,
  mergeAttempts,
  parseAttemptsFile,
  saveSettings,
  serializeAttempts,
  StorageFullError,
  storeAttempts,
} from '../../lib/storage';

function rateBarWidth(rate: number | null): string {
  if (rate === null) return '0%';
  return `${Math.round(Math.max(0, Math.min(1, rate)) * 100)}%`;
}

interface ReviewItem {
  questionId: string;
  missed: number;
  falsePositives: number;
}

export function HistoryPage() {
  const { t, lang } = useI18n();
  const [attempts, setAttempts] = useState<Attempt[]>(() => loadAttempts());
  const [notice, setNotice] = useState<string | null>(() => {
    const kinds = drainStorageNotices();
    if (kinds.length === 0) return null;
    return t('history.storageCorrupt');
  });
  const [pendingDelete, setPendingDelete] = useState<string | null>(null);
  const [confirmClear, setConfirmClear] = useState(false);
  const [showStreak, setShowStreak] = useState<boolean>(() => loadSettings().showStreak);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const diagnostics = useMemo(() => computeDiagnostics(attempts), [attempts]);
  const streak = useMemo(() => computeStudyStreak(attempts), [attempts]);

  function toggleStreak() {
    const next = !showStreak;
    setShowStreak(next);
    // テーマなど他の設定を保ったまま、表示だけ切り替える。
    saveSettings({ ...loadSettings(), showStreak: next });
  }

  const reviewQueue = useMemo<ReviewItem[]>(() => {
    const latest = new Map<string, AttemptQuestionResult>();
    for (const attempt of attempts) {
      for (const result of attempt.results) {
        const previous = latest.get(result.questionId);
        if (!previous || result.score.score < previous.score.score) {
          latest.set(result.questionId, result);
        }
      }
    }
    return [...latest.values()]
      .map((result) => ({
        questionId: result.questionId,
        missed: result.score.fnCount,
        falsePositives: result.score.fpCount,
      }))
      .filter((item) => item.missed + item.falsePositives > 0)
      .sort((a, b) => b.missed + b.falsePositives - (a.missed + a.falsePositives))
      .slice(0, 5);
  }, [attempts]);

  function handleExport() {
    const text = serializeAttempts(attempts);
    const blob = new Blob([text], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const anchor = document.createElement('a');
    anchor.href = url;
    anchor.download = `review-rush-history-${new Date().toISOString().slice(0, 10)}.json`;
    document.body.appendChild(anchor);
    anchor.click();
    anchor.remove();
    URL.revokeObjectURL(url);
    setNotice(t('history.exported'));
  }

  async function handleImport(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file) return;
    try {
      const text = await file.text();
      const incoming = parseAttemptsFile(text);
      const merged = mergeAttempts(loadAttempts(), incoming);
      storeAttempts(merged);
      setAttempts(loadAttempts());
      setNotice(t('history.imported', { count: incoming.length }));
    } catch (error) {
      if (error instanceof StorageFullError) {
        setNotice(t('history.storageFull'));
      } else if (error instanceof ImportError) {
        setNotice(t('history.importFailed'));
      } else {
        setNotice(t('history.importFailed'));
      }
    }
  }

  function handleDelete(id: string) {
    setPendingDelete(null);
    try {
      setAttempts(deleteAttempt(id));
    } catch (error) {
      if (error instanceof StorageFullError) {
        setNotice(t('history.storageFull'));
        return;
      }
      throw error;
    }
  }

  function handleClearAll() {
    setConfirmClear(false);
    try {
      clearAttempts();
      setAttempts([]);
    } catch (error) {
      if (error instanceof StorageFullError) {
        setNotice(t('history.storageFull'));
        return;
      }
      throw error;
    }
  }

  return (
    <section className="page">
      <div className="page-head">
        <div>
          <h1>{t('history.heading')}</h1>
          <p className="lead">{t('history.discussion')}</p>
        </div>
        <div className="actions-inline">
          <button type="button" className="button button--ghost button--sm" onClick={toggleStreak}>
            {showStreak ? t('history.streakHide') : t('history.streakShow')}
          </button>
          <button type="button" className="button button--ghost" onClick={handleExport} disabled={attempts.length === 0}>
            {t('history.export')}
          </button>
          <button type="button" className="button button--ghost" onClick={() => fileInputRef.current?.click()}>
            {t('history.import')}
          </button>
          <input
            ref={fileInputRef}
            className="sr-only"
            type="file"
            accept="application/json,.json"
            aria-label={t('history.import')}
            onChange={handleImport}
          />
        </div>
      </div>

      {notice ? (
        <p className="callout" role="status">
          {notice}
        </p>
      ) : null}

      {attempts.length === 0 ? (
        <div className="empty-state">
          <p>{t('history.empty')}</p>
          <a className="button button--sm" href="#/">
            {t('common.backHome')}
          </a>
        </div>
      ) : (
        <>
          <section className="diagnostics" aria-labelledby="diagnostics-heading">
            <h2 id="diagnostics-heading">{t('history.diagnostics')}</h2>
            <dl className="metric-grid">
              <div className="metric">
                <dt>{t('history.attemptsCount')}</dt>
                <dd>{diagnostics.attempts}</dd>
              </div>
              <div className="metric">
                <dt>{t('history.questionsCount')}</dt>
                <dd>{diagnostics.questionsAnswered}</dd>
              </div>
              <div className="metric">
                <dt>{t('history.avgScore')}</dt>
                <dd>{diagnostics.averageScore === null ? '—' : formatScore(diagnostics.averageScore)}</dd>
              </div>
              <div className="metric">
                <dt>{t('results.discovery')}</dt>
                <dd>{formatPercent(diagnostics.discoveryRate) ?? t('results.notApplicable')}</dd>
              </div>
              <div className="metric">
                <dt>{t('results.precision')}</dt>
                <dd>{formatPercent(diagnostics.precision) ?? t('results.notApplicable')}</dd>
              </div>
              <div className="metric">
                <dt>{t('results.majorMisses')}</dt>
                <dd>{diagnostics.majorMisses}</dd>
              </div>
            </dl>

            <div className="table-scroll">
              <table className="category-table">
                <caption className="sr-only">{t('history.categories')}</caption>
                <thead>
                  <tr>
                    <th scope="col">{t('history.categories')}</th>
                    <th scope="col">{t('history.categoryRate')}</th>
                    <th scope="col">{t('history.categoryFp')}</th>
                    <th scope="col">{t('history.categoryMissed')}</th>
                  </tr>
                </thead>
                <tbody>
                  {diagnostics.categories.map((stat) => (
                    <tr key={stat.category}>
                      <th scope="row">{t(`category.${stat.category}`)}</th>
                      <td>
                        <span className="rate">
                          <span className="rate__bar" aria-hidden="true">
                            <span className="rate__fill" style={{ width: rateBarWidth(stat.rate) }} />
                          </span>
                          <span className="rate__value">{formatPercent(stat.rate) ?? t('results.notApplicable')}</span>
                        </span>
                      </td>
                      <td>{stat.fpCount}</td>
                      <td>{stat.missed}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>

          {showStreak ? (
            <section className="streak" aria-labelledby="streak-heading">
              <h2 id="streak-heading">{t('history.streak')}</h2>
              <p className="muted small">{t('history.streakDescription')}</p>
              <dl className="metric-grid">
                <div className="metric">
                  <dt>{t('history.streakDays')}</dt>
                  <dd>{streak.studyDays}</dd>
                </div>
                <div className="metric">
                  <dt>{t('history.streakCurrent')}</dt>
                  <dd>{streak.currentStreak}</dd>
                </div>
                <div className="metric">
                  <dt>{t('history.streakBest')}</dt>
                  <dd>{streak.bestStreak}</dd>
                </div>
                <div className="metric">
                  <dt>{t('history.streakToday')}</dt>
                  <dd className="metric__text">
                    {streak.studiedToday ? t('history.streakTodayDone') : t('history.streakTodayNotYet')}
                  </dd>
                </div>
              </dl>
            </section>
          ) : null}

          <section className="review-queue" aria-labelledby="review-queue-heading">
            <h2 id="review-queue-heading">{t('history.reviewQueue')}</h2>
            {reviewQueue.length === 0 ? (
              <p className="muted">{t('history.reviewQueueEmpty')}</p>
            ) : (
              <ul>
                {reviewQueue.map((item) => {
                  const question = getQuestion(item.questionId);
                  return (
                    <li key={item.questionId}>
                      <div>
                        <strong>{question?.title[lang] ?? item.questionId}</strong>
                        <p className="muted small">
                          {t('history.reviewItem', { missed: item.missed, fp: item.falsePositives })}
                        </p>
                      </div>
                      <a
                        className="button button--ghost button--sm"
                        href={routeHref({ name: 'practice', questionId: item.questionId })}
                      >
                        {t('history.reviewOpen')}
                      </a>
                    </li>
                  );
                })}
              </ul>
            )}
          </section>

          <section className="attempts" aria-labelledby="attempts-heading">
            <h2 id="attempts-heading">{t('history.attempts')}</h2>
            <div className="table-scroll">
              <table className="attempts-table">
              <thead>
                <tr>
                  <th scope="col">{t('history.date')}</th>
                  <th scope="col">{t('history.mode')}</th>
                  <th scope="col">{t('exam.setup.count')}</th>
                  <th scope="col">{t('history.score')}</th>
                  <th scope="col">
                    <span className="sr-only">{t('history.open')}</span>
                  </th>
                </tr>
              </thead>
              <tbody>
                {attempts.map((attempt) => (
                  <tr key={attempt.id}>
                    <td>{formatDateTime(attempt.submittedAt, lang)}</td>
                    <td>
                      <span className={`badge ${attempt.mode === 'exam' ? 'badge--warn' : 'badge--muted'}`}>
                        {t(`review.${attempt.mode}`)}
                      </span>
                    </td>
                    <td>{attempt.results.length}</td>
                    <td>{formatScore(attempt.score)}</td>
                    <td className="attempts-table__actions">
                      <a className="button button--ghost button--sm" href={`#/result/${encodeURIComponent(attempt.id)}`}>
                        {t('history.open')}
                      </a>
                      <button
                        type="button"
                        className="button button--danger button--sm"
                        onClick={() => setPendingDelete(attempt.id)}
                      >
                        {t('history.delete')}
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
              </table>
            </div>
            <button type="button" className="button button--danger" onClick={() => setConfirmClear(true)}>
              {t('history.clear')}
            </button>
          </section>
        </>
      )}

      <ConfirmDialog
        open={pendingDelete !== null}
        title={t('history.delete')}
        message={t('history.deleteConfirm')}
        confirmLabel={t('history.delete')}
        cancelLabel={t('common.cancel')}
        danger
        onCancel={() => setPendingDelete(null)}
        onConfirm={() => {
          if (pendingDelete) handleDelete(pendingDelete);
        }}
      />

      <ConfirmDialog
        open={confirmClear}
        title={t('history.clear')}
        message={t('history.clearConfirm')}
        confirmLabel={t('history.clear')}
        cancelLabel={t('common.cancel')}
        danger
        onCancel={() => setConfirmClear(false)}
        onConfirm={handleClearAll}
      />
    </section>
  );
}
