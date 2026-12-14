import { useMemo } from 'react';
import type { Question } from '../../domain/types';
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
 * 指摘 1 件分の入力。選ぶのは根拠（と任意の修正案）だけ。
 * 分類・重大度は選んだ根拠から自動で決まる（呼び出し側が導出して保存する）。
 * 修正案は根拠の親の指摘が持つものだけを見せ、正解の総当たりを避ける。
 */
export function FindingFields({ question, value, onChange, idPrefix }: FindingFieldsProps) {
  const { t, lang } = useI18n();
  const reasons = useMemo(() => collectOptions(question, 'reason', lang), [question, lang]);
  const fixes = useMemo(() => collectOptions(question, 'fix', lang), [question, lang]);

  const parentFinding = question.findings.find((finding) =>
    finding.reasonOptions.some((option) => option.id === value.reasonId),
  );
  const visibleFixes = parentFinding
    ? fixes.filter((option) => parentFinding.fixOptions.some((candidate) => candidate.id === option.id))
    : fixes;

  const missing = missingRequired(value);

  return (
    <div className="composer">
      <section className="composer__step" aria-labelledby={`${idPrefix}-reason-label`}>
        <div className="composer__head">
          <span className="composer__step-no" aria-hidden="true">
            1
          </span>
          <span className="composer__label" id={`${idPrefix}-reason-label`}>
            {t('review.reason')}
          </span>
        </div>
        <p className="hint">{t('review.reasonAutoHint')}</p>
        <div className="choice-list" role="radiogroup" aria-labelledby={`${idPrefix}-reason-label`}>
          {reasons.map((option) => {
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
      </section>

      <section className="composer__step" aria-labelledby={`${idPrefix}-fix-label`}>
        <div className="composer__head">
          <span className="composer__step-no" aria-hidden="true">
            2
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
