import { useMemo } from 'react';
import type { ExamMode, Question } from '../../domain/types';
import { useI18n } from '../../i18n/I18nProvider';
import { categoryChoices, collectOptions, severityChoices, type LocalizedOption } from './options';
import { missingRequired, type FindingValues } from './findingValues';

interface FindingFieldsProps {
  question: Question;
  value: FindingValues;
  onChange: (patch: Partial<FindingValues>) => void;
  idPrefix: string;
  /** 練習（カジュアル）は根拠+任意修正案、模擬試験（実務試験）は 4 項目を独立回答。 */
  mode: ExamMode;
  /** 模擬試験の選択肢順を試験ごとに固定するための seed（試験セッション ID）。 */
  optionSeed?: string;
}

interface ChoiceStepProps {
  idPrefix: string;
  step: number;
  label: string;
  hint: string;
  options: LocalizedOption[];
  activeId: string;
  testPrefix: string;
  onPick: (id: string) => void;
  skip?: { active: boolean; label: string; testId: string; onPick: () => void };
}

function ChoiceStep({
  idPrefix,
  step,
  label,
  hint,
  options,
  activeId,
  testPrefix,
  onPick,
  skip,
}: ChoiceStepProps) {
  return (
    <section className="composer__step" aria-labelledby={`${idPrefix}-${testPrefix}-label`}>
      <div className="composer__head">
        <span className="composer__step-no" aria-hidden="true">
          {step}
        </span>
        <span className="composer__label" id={`${idPrefix}-${testPrefix}-label`}>
          {label}
        </span>
      </div>
      <p className="hint">{hint}</p>
      <div className="choice-list" role="radiogroup" aria-labelledby={`${idPrefix}-${testPrefix}-label`}>
        {skip ? (
          <button
            type="button"
            role="radio"
            aria-checked={skip.active}
            className={skip.active ? 'choice choice--skip is-active' : 'choice choice--skip'}
            data-testid={skip.testId}
            onClick={skip.onPick}
          >
            <span className="choice__dot" aria-hidden="true" />
            <span className="choice__text">{skip.label}</span>
          </button>
        ) : null}
        {options.map((option) => {
          const active = activeId === option.id;
          return (
            <button
              key={option.id}
              type="button"
              role="radio"
              aria-checked={active}
              className={active ? 'choice is-active' : 'choice'}
              data-testid={`${testPrefix}-${option.id}`}
              onClick={() => onPick(option.id)}
            >
              <span className="choice__dot" aria-hidden="true" />
              <span className="choice__text">{option.text}</span>
            </button>
          );
        })}
      </div>
    </section>
  );
}

/**
 * 指摘 1 件分の入力。
 * - カジュアル練習: 根拠（と任意の修正案）だけを選ぶ。分類・重大度は根拠から自動で決まる。
 * - 模擬試験（実務試験）: 分類・重大度・根拠・修正案をそれぞれ独立に選ぶ。
 *   正解からの自動補完や、正解の分類だけに絞った候補表示はしない。候補は常に全件を文言順で出す。
 */
export function FindingFields({
  question,
  value,
  onChange,
  idPrefix,
  mode,
  optionSeed,
}: FindingFieldsProps) {
  const { t, lang } = useI18n();
  const seed = mode === 'exam' ? optionSeed : undefined;
  const reasons = useMemo(() => collectOptions(question, 'reason', lang, seed), [question, lang, seed]);
  const fixes = useMemo(() => collectOptions(question, 'fix', lang, seed), [question, lang, seed]);
  const categories = useMemo(
    () => categoryChoices(lang, (category) => t(`category.${category}`), seed),
    [lang, t, seed],
  );
  const severities = useMemo(
    () => severityChoices(lang, (severity) => t(`severity.${severity}`), seed),
    [lang, t, seed],
  );

  const exam = mode === 'exam';
  const missing = missingRequired(value, mode);

  if (exam) {
    return (
      <div className="composer">
        <ChoiceStep
          idPrefix={idPrefix}
          step={1}
          label={t('review.category')}
          hint={t('review.categoryExamHint')}
          options={categories}
          activeId={value.category}
          testPrefix="pick-category"
          onPick={(id) => onChange({ category: id as FindingValues['category'] })}
        />
        <ChoiceStep
          idPrefix={idPrefix}
          step={2}
          label={t('review.severity')}
          hint={t('review.severityExamHint')}
          options={severities}
          activeId={value.severity}
          testPrefix="pick-severity"
          onPick={(id) => onChange({ severity: id as FindingValues['severity'] })}
        />
        <ChoiceStep
          idPrefix={idPrefix}
          step={3}
          label={t('review.reason')}
          hint={t('review.examReasonHint')}
          options={reasons}
          activeId={value.reasonId}
          testPrefix="pick-reason"
          onPick={(id) => onChange({ reasonId: id })}
        />
        <ChoiceStep
          idPrefix={idPrefix}
          step={4}
          label={t('review.fix')}
          hint={t('review.examFixHint')}
          options={fixes}
          activeId={value.fixId}
          testPrefix="pick-fix"
          onPick={(id) => onChange({ fixId: id })}
        />
        <p className="composer__progress" role="status">
          {missing > 0 ? t('review.leftToPick', { count: missing }) : t('review.readyToAdd')}
        </p>
      </div>
    );
  }

  const parentFinding = question.findings.find((finding) =>
    finding.reasonOptions.some((option) => option.id === value.reasonId),
  );
  const visibleFixes = parentFinding
    ? fixes.filter((option) => parentFinding.fixOptions.some((candidate) => candidate.id === option.id))
    : fixes;

  return (
    <div className="composer">
      <ChoiceStep
        idPrefix={idPrefix}
        step={1}
        label={t('review.reason')}
        hint={t('review.reasonAutoHint')}
        options={reasons}
        activeId={value.reasonId}
        testPrefix="pick-reason"
        onPick={(id) => onChange({ reasonId: id, fixId: '' })}
      />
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
