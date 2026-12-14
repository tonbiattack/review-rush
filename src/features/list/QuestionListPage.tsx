import { useMemo, useState } from 'react';
import { navigate, routeHref } from '../../app/router';
import { CategoryBadge, DifficultyBadge, LanguageBadge } from '../../components/Badges';
import { questions } from '../../content';
import {
  CATEGORIES,
  DIFFICULTIES,
  LANGUAGES,
  type Category,
  type Difficulty,
  type Language,
} from '../../domain/types';
import { useI18n } from '../../i18n/I18nProvider';
import { formatScore } from '../../lib/format';
import { loadAttempts } from '../../lib/storage';

type StatusFilter = 'all' | 'unanswered' | 'answered';

interface AnsweredStat {
  attempts: number;
  best: number;
}

export function QuestionListPage() {
  const { t, lang } = useI18n();
  const [language, setLanguage] = useState<'all' | Language>('all');
  const [difficulty, setDifficulty] = useState<'all' | Difficulty>('all');
  const [category, setCategory] = useState<'all' | Category>('all');
  const [status, setStatus] = useState<StatusFilter>('all');
  const [query, setQuery] = useState('');
  const [randomError, setRandomError] = useState<string | null>(null);

  const stats = useMemo(() => {
    const map = new Map<string, AnsweredStat>();
    for (const attempt of loadAttempts()) {
      for (const result of attempt.results) {
        const entry = map.get(result.questionId) ?? { attempts: 0, best: 0 };
        entry.attempts += 1;
        entry.best = Math.max(entry.best, result.score.score);
        map.set(result.questionId, entry);
      }
    }
    return map;
  }, []);

  const filtered = useMemo(() => {
    const needle = query.trim().toLowerCase();
    return questions.filter((question) => {
      if (language !== 'all' && question.language !== language) return false;
      if (difficulty !== 'all' && question.difficulty !== difficulty) return false;
      if (category !== 'all' && !question.findings.some((finding) => finding.category === category)) return false;
      const answered = (stats.get(question.id)?.attempts ?? 0) > 0;
      if (status === 'answered' && !answered) return false;
      if (status === 'unanswered' && answered) return false;
      if (needle !== '') {
        const haystack = `${question.title.ja} ${question.title.en} ${question.tags.join(' ')}`.toLowerCase();
        if (!haystack.includes(needle)) return false;
      }
      return true;
    });
  }, [language, difficulty, category, status, query, stats]);

  const hasFilters =
    language !== 'all' || difficulty !== 'all' || category !== 'all' || status !== 'all' || query !== '';

  function clearFilters() {
    setLanguage('all');
    setDifficulty('all');
    setCategory('all');
    setStatus('all');
    setQuery('');
    setRandomError(null);
  }

  function pickRandom() {
    if (filtered.length === 0) {
      setRandomError(t('list.randomEmpty'));
      return;
    }
    const pick = filtered[Math.floor(Math.random() * filtered.length)];
    navigate({ name: 'practice', questionId: pick.id });
  }

  return (
    <section className="page">
      <div className="page-head">
        <div>
          <h1>{t('list.heading')}</h1>
          <p className="lead">{t('list.lead')}</p>
        </div>
        <button type="button" className="button" onClick={pickRandom}>
          {t('list.random')}
        </button>
      </div>

      <section className="audience" aria-labelledby="audience-title">
        <p className="eyebrow" id="audience-title">
          {t('list.audience.title')}
        </p>
        <p className="audience__body">{t('list.audience.body')}</p>
        <p className="audience__prereq">
          <strong>{t('list.audience.prereqLabel')}:</strong> {t('list.audience.prereq')}
        </p>
        <p className="audience__hint">{t('list.audience.hint')}</p>
      </section>

      <form
        className="filters"
        aria-label={t('list.heading')}
        onSubmit={(event) => {
          event.preventDefault();
          pickRandom();
        }}
      >
        <label className="field">
          <span>{t('list.filter.language')}</span>
          <select
            aria-label={t('list.filter.language')}
            value={language}
            onChange={(event) => setLanguage(event.target.value as 'all' | Language)}
          >
            <option value="all">{t('list.filter.all')}</option>
            {LANGUAGES.map((value) => (
              <option key={value} value={value}>
                {t(`language.${value}`)}
              </option>
            ))}
          </select>
        </label>

        <label className="field">
          <span>{t('list.filter.difficulty')}</span>
          <select
            aria-label={t('list.filter.difficulty')}
            value={difficulty}
            onChange={(event) => setDifficulty(event.target.value as 'all' | Difficulty)}
          >
            <option value="all">{t('list.filter.all')}</option>
            {DIFFICULTIES.map((value) => (
              <option key={value} value={value}>
                {t(`difficulty.${value}`)}
              </option>
            ))}
          </select>
        </label>

        <label className="field">
          <span>{t('list.filter.category')}</span>
          <select
            aria-label={t('list.filter.category')}
            value={category}
            onChange={(event) => setCategory(event.target.value as 'all' | Category)}
          >
            <option value="all">{t('list.filter.all')}</option>
            {CATEGORIES.map((value) => (
              <option key={value} value={value}>
                {t(`category.${value}`)}
              </option>
            ))}
          </select>
        </label>

        <label className="field">
          <span>{t('list.filter.status')}</span>
          <select
            aria-label={t('list.filter.status')}
            value={status}
            onChange={(event) => setStatus(event.target.value as StatusFilter)}
          >
            <option value="all">{t('list.status.any')}</option>
            <option value="unanswered">{t('list.status.unanswered')}</option>
            <option value="answered">{t('list.status.answered')}</option>
          </select>
        </label>

        <label className="field field--search">
          <span>{t('list.filter.search')}</span>
          <input
            type="search"
            value={query}
            placeholder={t('list.filter.searchPlaceholder')}
            onChange={(event) => setQuery(event.target.value)}
          />
        </label>

        {hasFilters ? (
          <button type="button" className="button button--ghost button--sm filters__clear" onClick={clearFilters}>
            {t('list.cleared')}
          </button>
        ) : null}
      </form>

      <p className="result-count" role="status">
        {t('list.count', { count: filtered.length })}
      </p>
      {randomError ? (
        <p className="callout callout--warn" role="status">
          {randomError}
        </p>
      ) : null}

      {filtered.length === 0 ? (
        <div className="empty-state">
          <p>{t('list.empty')}</p>
          <button type="button" className="button button--sm" onClick={clearFilters}>
            {t('list.cleared')}
          </button>
        </div>
      ) : (
        <ul className="question-list">
          {filtered.map((question) => {
            const stat = stats.get(question.id);
            return (
              <li className="question-row" key={question.id}>
                <a className="question-row__main" href={routeHref({ name: 'practice', questionId: question.id })}>
                  <span className="question-row__title">{question.title[lang]}</span>
                  <span className="question-row__meta">
                    <LanguageBadge language={question.language} />
                    <DifficultyBadge difficulty={question.difficulty} />
                    {question.findings.slice(0, 2).map((finding) => (
                      <CategoryBadge key={finding.id} category={finding.category} />
                    ))}
                  </span>
                  <span className="question-row__tags">{question.tags.join(' · ')}</span>
                </a>
                <div className="question-row__aside">
                  {stat && stat.attempts > 0 ? (
                    <>
                      <span className="badge badge--ok">{t('list.answered')}</span>
                      <span className="muted small">{t('list.bestScore', { score: formatScore(stat.best) })}</span>
                    </>
                  ) : null}
                </div>
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}
