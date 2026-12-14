import { useMemo } from 'react';
import { CATEGORIES, SEVERITIES, type Question } from '../../domain/types';
import { useI18n } from '../../i18n/I18nProvider';
import { collectOptions } from './options';
import type { FindingValues } from './findingValues';


interface FindingFieldsProps {
  question: Question;
  value: FindingValues;
  onChange: (patch: Partial<FindingValues>) => void;
  idPrefix: string;
}

/** 指摘 1 件分の 4 項目（分類・重大度・根拠・修正案）。 */
export function FindingFields({ question, value, onChange, idPrefix }: FindingFieldsProps) {
  const { t, lang } = useI18n();
  const reasons = useMemo(() => collectOptions(question, 'reason', lang), [question, lang]);
  const fixes = useMemo(() => collectOptions(question, 'fix', lang), [question, lang]);

  return (
    <div className="finding__fields">
      <label className="field" htmlFor={`${idPrefix}-category`}>
        <span>{t('review.category')}</span>
        <select
          id={`${idPrefix}-category`}
          value={value.category}
          onChange={(event) => onChange({ category: event.target.value })}
        >
          <option value="">{t('review.selectPlaceholder')}</option>
          {CATEGORIES.map((category) => (
            <option key={category} value={category}>
              {t(`category.${category}`)}
            </option>
          ))}
        </select>
      </label>

      <label className="field" htmlFor={`${idPrefix}-severity`}>
        <span>{t('review.severity')}</span>
        <select
          id={`${idPrefix}-severity`}
          value={value.severity}
          onChange={(event) => onChange({ severity: event.target.value })}
        >
          <option value="">{t('review.selectPlaceholder')}</option>
          {SEVERITIES.map((severity) => (
            <option key={severity} value={severity}>
              {t(`severity.${severity}`)}
            </option>
          ))}
        </select>
      </label>

      <label className="field field--wide" htmlFor={`${idPrefix}-reason`}>
        <span>{t('review.reason')}</span>
        <select
          id={`${idPrefix}-reason`}
          value={value.reasonId}
          onChange={(event) => onChange({ reasonId: event.target.value })}
        >
          <option value="">{t('review.selectPlaceholder')}</option>
          {reasons.map((option) => (
            <option key={option.id} value={option.id}>
              {option.text}
            </option>
          ))}
        </select>
      </label>

      <label className="field field--wide" htmlFor={`${idPrefix}-fix`}>
        <span>{t('review.fix')}</span>
        <select
          id={`${idPrefix}-fix`}
          value={value.fixId}
          onChange={(event) => onChange({ fixId: event.target.value })}
        >
          <option value="">{t('review.selectPlaceholder')}</option>
          {fixes.map((option) => (
            <option key={option.id} value={option.id}>
              {option.text}
            </option>
          ))}
        </select>
      </label>
    </div>
  );
}

