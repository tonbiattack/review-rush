import { useMemo } from 'react';
import { CATEGORIES, SEVERITIES, type Question } from '../../domain/types';
import { useI18n } from '../../i18n/I18nProvider';
import { collectOptions } from './options';
import { missingRequired, type FindingValues } from './findingValues';

interface FindingFieldsProps {
  question: Question;
  value: FindingValues;
  onChange: (patch: Partial<FindingValues>) => void;
  idPrefix: string;
}

/**
 * 指摘 1 件分の入力。セレクトボックスをやめ、1 タップのチップとカードで選ぶ。
 * 分類はこの問題に出てくるものだけ、根拠は分類で、修正案は根拠で絞り込む（診断の絞り込み）。
 * 必須は分類・重大度・根拠の 3 つ。修正案は任意（選ぶと採点でボーナス）。
 */
export function FindingFields({ question, value, onChange, idPrefix }: FindingFieldsProps) {
  const { t, lang } = useI18n();
  const categories = useMemo(
    () => CATEGORIES.filter((category) => question.findings.some((finding) => finding.category === category)),
    [question],
  );
  const reasons = useMemo(() => collectOptions(question, 'reason', lang), [question, lang]);
  const fixes = useMemo(() => collectOptions(question, 'fix', lang), [question, lang]);

  const categoryFindings = useMemo(
    () => question.findings.filter((finding) => !value.category || finding.category === value.category),
    [question, value.category],
  );
  const reasonIds = useMemo(
    () => new Set(categoryFindings.flatMap((finding) => finding.reasonOptions.map((option) => option.id))),
    [categoryFindings],
  );
  const parentFinding = question.findings.find((finding) =>
    finding.reasonOptions.some((option) => option.id === value.reasonId),
  );
  const visibleReasons = value.category ? reasons.filter((option) => reasonIds.has(option.id)) : reasons;
  const visibleFixes = parentFinding
    ? fixes.filter((option) => parentFinding.fixOptions.some((candidate) => candidate.id === option.id))
    : fixes;

  const missing = missingRequired(value);

  return (
    <div className="composer">
      <section className="composer__step" aria-labelledby={`${idPrefix}-category-label`}>
        <div className="composer__head">
          <span className="composer__step-no" aria-hidden="true">
            1
          </span>
          <span className="composer__label" id={`${idPrefix}-category-label`}>
            {t('review.category')}
          </span>
        </div>
        <p className="hint">{t('review.categoryHint')}</p>
        <div className="chip-grid" role="radiogroup" aria-labelledby={`${idPrefix}-category-label`}>
          {categories.map((category) => {
            const active = value.category === category;
            return (
              <button
                key={category}
                type="button"
                role="radio"
                aria-checked={active}
                className={active ? 'chip is-active' : 'chip'}
                data-testid={`pick-category-${category}`}
                onClick={() => onChange({ category, reasonId: '', fixId: '' })}
              >
                {t(`category.${category}`)}
              </button>
            );
          })}
        </div>
      </section>

      <section className="composer__step" aria-labelledby={`${idPrefix}-severity-label`}>
        <div className="composer__head">
          <span className="composer__step-no" aria-hidden="true">
            2
          </span>
          <span className="composer__label" id={`${idPrefix}-severity-label`}>
            {t('review.severity')}
          </span>
        </div>
        <div className="chip-grid chip-grid--severity" role="radiogroup" aria-labelledby={`${idPrefix}-severity-label`}>
          {SEVERITIES.map((severity) => {
            const active = value.severity === severity;
            return (
              <button
                key={severity}
                type="button"
                role="radio"
                aria-checked={active}
                className={`chip chip--sev-${severity}${active ? ' is-active' : ''}`}
                data-testid={`pick-severity-${severity}`}
                onClick={() => onChange({ severity })}
              >
                {t(`severity.${severity}`)}
              </button>
            );
          })}
        </div>
      </section>

      <section className="composer__step" aria-labelledby={`${idPrefix}-reason-label`}>
        <div className="composer__head">
          <span className="composer__step-no" aria-hidden="true">
            3
          </span>
          <span className="composer__label" id={`${idPrefix}-reason-label`}>
            {t('review.reason')}
          </span>
        </div>
        {!value.category ? (
          <p className="hint">{t('review.selectCategoryFirst')}</p>
        ) : visibleReasons.length === 0 ? (
          <p className="hint">{t('review.noReasonOptions')}</p>
        ) : (
          <div className="choice-list" role="radiogroup" aria-labelledby={`${idPrefix}-reason-label`}>
            {visibleReasons.map((option) => {
              const active = value.reasonId === option.id;
              return (
                <button
                  key={option.id}
                  type="button"
                  role="radio"
                  aria-checked={active}
                  className={active ? 'choice is-active' : 'choice'}
                  data-testid={`pick-reason-${option.id}`}
                  onClick={() => onChange({ reasonId: option.id, fixId: '' })}
                >
                  <span className="choice__dot" aria-hidden="true" />
                  <span className="choice__text">{option.text}</span>
                </button>
              );
            })}
          </div>
        )}
      </section>

      <section className="composer__step" aria-labelledby={`${idPrefix}-fix-label`}>
        <div className="composer__head">
          <span className="composer__step-no" aria-hidden="true">
            4
          </span>
          <span className="composer__label" id={`${idPrefix}-fix-label`}>
            {t('review.fix')}
          </span>
          <span className="composer__optional">{t('review.optional')}</span>
        </div>
        <p className="hint">{t('review.fixHint')}</p>
        {!value.reasonId ? (
          <p className="hint">{t('review.selectReasonFirst')}</p>
        ) : (
        <div className="choice-list" role="radiogroup" aria-labelledby={`${idPrefix}-fix-label`}>
          <button
            type="button"
            role="radio"
            aria-checked={value.fixId === ''}
            className={value.fixId === '' ? 'choice choice--skip is-active' : 'choice choice--skip'}
            data-testid="pick-fix-none"
            onClick={() => onChange({ fixId: '' })}
          >
            <span className="choice__dot" aria-hidden="true" />
            <span className="choice__text">{t('review.fixLater')}</span>
          </button>
          {visibleFixes.map((option) => {
            const active = value.fixId === option.id;
            return (
              <button
                key={option.id}
                type="button"
                role="radio"
                aria-checked={active}
                className={active ? 'choice is-active' : 'choice'}
                data-testid={`pick-fix-${option.id}`}
                onClick={() => onChange({ fixId: option.id })}
              >
                <span className="choice__dot" aria-hidden="true" />
                <span className="choice__text">{option.text}</span>
              </button>
            );
          })}
        </div>
        )}
      </section>

      <p className="composer__progress" role="status">
        {missing > 0 ? t('review.leftToPick', { count: missing }) : t('review.readyToAdd')}
      </p>
    </div>
  );
}
