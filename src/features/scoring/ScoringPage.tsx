import { routeHref } from '../../app/router';
import { SeverityBadge } from '../../components/Badges';
import { SEVERITY_WEIGHT, SCORING_VERSION, type Severity } from '../../domain/types';
import type { TranslationKey } from '../../i18n/dictionary';
import { useI18n } from '../../i18n/I18nProvider';

const WEIGHT_KEYS: Record<Severity, TranslationKey> = {
  critical: 'scoring.weightCritical',
  high: 'scoring.weightHigh',
  medium: 'scoring.weightMedium',
  low: 'scoring.weightLow',
};

const SEVERITIES: Severity[] = ['critical', 'high', 'medium', 'low'];

export function ScoringPage() {
  const { t } = useI18n();

  return (
    <section className="page scoring-page">
      <header>
        <h1>{t('scoring.heading')}</h1>
        <p className="muted small">{t('scoring.version', { version: SCORING_VERSION })}</p>
      </header>
      <p className="lead">{t('scoring.lead')}</p>

      <section className="scoring-section">
        <h2>{t('scoring.weightHeading')}</h2>
        <p>{t('scoring.weightLead')}</p>
        <ul className="scoring-list">
          {SEVERITIES.map((severity) => (
            <li key={severity}>
              <SeverityBadge severity={severity} /> {t(WEIGHT_KEYS[severity])}
              <span className="muted small"> ({SEVERITY_WEIGHT[severity]})</span>
            </li>
          ))}
        </ul>
      </section>

      <section className="scoring-section">
        <h2>{t('scoring.componentsHeading')}</h2>
        <ul className="scoring-list">
          <li>{t('scoring.componentMatch')}</li>
          <li>{t('scoring.componentReason')}</li>
          <li>{t('scoring.componentFix')}</li>
          <li>{t('scoring.componentSeverity')}</li>
        </ul>
      </section>

      <section className="scoring-section">
        <h2>{t('scoring.normalHeading')}</h2>
        <p className="callout">{t('scoring.normalFormula')}</p>
        <p>{t('scoring.normalNote')}</p>
      </section>

      <section className="scoring-section">
        <h2>{t('scoring.cleanHeading')}</h2>
        <p>{t('scoring.cleanNote')}</p>
      </section>

      <section className="scoring-section">
        <h2>{t('scoring.metricsHeading')}</h2>
        <ul className="scoring-list">
          <li>{t('scoring.discoveryNote')}</li>
          <li>{t('scoring.precisionNote')}</li>
          <li>{t('scoring.majorMissNote')}</li>
        </ul>
      </section>

      <section className="scoring-section">
        <h2>{t('scoring.alternativeHeading')}</h2>
        <p>{t('scoring.alternativeNote')}</p>
      </section>

      <section className="scoring-section">
        <h2>{t('scoring.referenceHeading')}</h2>
        <p>{t('scoring.referenceNote')}</p>
      </section>

      <p>
        <a className="button" href={routeHref({ name: 'list' })}>
          {t('scoring.back')}
        </a>
      </p>
    </section>
  );
}
