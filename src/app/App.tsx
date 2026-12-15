import { useEffect, useState } from 'react';
import { ExamPage } from '../features/exam/ExamPage';
import { HistoryPage } from '../features/history/HistoryPage';
import { QuestionListPage } from '../features/list/QuestionListPage';
import { PracticePage } from '../features/practice/PracticePage';
import { ResultsPage } from '../features/results/ResultsPage';
import { ScoringPage } from '../features/scoring/ScoringPage';
import { useI18n } from '../i18n/I18nProvider';
import { loadSettings, saveSettings, type ThemePreference } from '../lib/storage';
import { navigate, routeHref, useRoute, type Route } from './router';
import { applyTheme, watchSystemTheme } from './theme';

const THEME_CYCLE: ThemePreference[] = ['system', 'light', 'dark'];

const REPOSITORY_URL = 'https://github.com/tonbiattack/review-rush';
const PORTFOLIO_URL = 'https://tonbiattack.github.io/';

function renderRoute(route: Route) {
  switch (route.name) {
    case 'list':
      return <QuestionListPage />;
    case 'practice':
      return <PracticePage questionId={route.questionId} />;
    case 'result':
      return <ResultsPage attemptId={route.attemptId} />;
    case 'exam':
      return <ExamPage />;
    case 'history':
      return <HistoryPage />;
    case 'scoring':
      return <ScoringPage />;
    case 'notFound':
      return <NotFoundPage />;
  }
}

function NotFoundPage() {
  const { t } = useI18n();
  return (
    <div className="page">
      <h1>{t('common.notFound')}</h1>
      <p className="lead">{t('common.notFoundLead')}</p>
      <a className="button button--primary" href={routeHref({ name: 'list' })}>
        {t('common.backHome')}
      </a>
    </div>
  );
}

function themeIcon(theme: ThemePreference): string {
  if (theme === 'light') return '☀';
  if (theme === 'dark') return '☾';
  return '◐';
}

export function App() {
  const route = useRoute();
  const { t, toggleLang } = useI18n();
  const [theme, setTheme] = useState<ThemePreference>(() => loadSettings().theme);

  useEffect(() => {
    applyTheme(theme);
    return watchSystemTheme(theme, () => applyTheme(theme));
  }, [theme]);

  useEffect(() => {
    window.scrollTo(0, 0);
  }, [route]);

  function cycleTheme() {
    const next = THEME_CYCLE[(THEME_CYCLE.indexOf(theme) + 1) % THEME_CYCLE.length];
    setTheme(next);
    // 履歴側で切り替えた表示設定を上書きしないよう、最新の設定を読んでテーマだけ変える。
    saveSettings({ ...loadSettings(), theme: next });
  }

  const navItems = [
    { name: 'list' as const, label: t('nav.list'), href: routeHref({ name: 'list' }) },
    { name: 'exam' as const, label: t('nav.exam'), href: routeHref({ name: 'exam' }) },
    { name: 'history' as const, label: t('nav.history'), href: routeHref({ name: 'history' }) },
    { name: 'scoring' as const, label: t('nav.scoring'), href: routeHref({ name: 'scoring' }) },
  ];

  return (
    <div className="app-shell">
      <a className="skip-link" href="#main">
        {t('nav.skip')}
      </a>
      <header className="app-header">
        <a className="brand" href={routeHref({ name: 'list' })}>
          <img
            className="brand__mark"
            src={`${import.meta.env.BASE_URL}icon.svg`}
            alt=""
            width={35}
            height={35}
          />
          <span className="brand__text">
            <strong>{t('app.title')}</strong>
            <small>{t('app.tagline')}</small>
          </span>
        </a>
        <nav className="app-nav" aria-label={t('nav.list')}>
          {navItems.map((item) => (
            <a
              key={item.name}
              href={item.href}
              aria-current={route.name === item.name ? 'page' : undefined}
            >
              {item.label}
            </a>
          ))}
        </nav>
        <div className="app-header__actions">
          <button
            type="button"
            className="icon-button"
            onClick={toggleLang}
            aria-label={`${t('lang.switchLabel')} ${t('lang.switch')}`}
            title={t('lang.switchLabel')}
          >
            {t('lang.switch')}
          </button>
          <button
            type="button"
            className="icon-button icon-button--theme"
            onClick={cycleTheme}
            aria-label={`${t('theme.toggle')}: ${t(`theme.${theme}`)}`}
            title={t('theme.toggle')}
          >
            <span aria-hidden="true">{themeIcon(theme)}</span>
            <span className="sr-only">{t(`theme.${theme}`)}</span>
          </button>
        </div>
      </header>
      <main id="main" className="app-main">
        {renderRoute(route)}
      </main>
      <footer className="app-footer">
        <p>{t('app.footerNote')}</p>
        <div className="app-footer__meta">
          <a
            href={PORTFOLIO_URL}
            target="_blank"
            rel="noopener noreferrer"
            aria-label={t('app.portfolioLinkLabel')}
          >
            {t('app.portfolioLink')}
            <span aria-hidden="true"> ↗</span>
          </a>
          <a href={REPOSITORY_URL} target="_blank" rel="noreferrer">
            GitHub
          </a>
          <span>{t('app.version')} 0.1.0</span>
          <button type="button" className="button button--sm button--ghost" onClick={() => navigate({ name: 'list' })}>
            {t('nav.list')}
          </button>
        </div>
      </footer>
    </div>
  );
}
