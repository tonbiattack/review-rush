import type { Category, Difficulty, Language, Severity } from '../domain/types';
import { useI18n } from '../i18n/I18nProvider';
import type { TranslationKey } from '../i18n/dictionary';

function severityKey(severity: Severity): TranslationKey {
  return `severity.${severity}` as TranslationKey;
}

function categoryKey(category: Category): TranslationKey {
  return `category.${category}` as TranslationKey;
}

function difficultyKey(difficulty: Difficulty): TranslationKey {
  return `difficulty.${difficulty}` as TranslationKey;
}

function languageKey(language: Language): TranslationKey {
  return `language.${language}` as TranslationKey;
}

export function SeverityBadge({ severity }: { severity: Severity }) {
  const { t } = useI18n();
  return (
    <span className={`badge badge--sev-${severity}`}>
      <span className="badge__dot" aria-hidden="true" />
      {t(severityKey(severity))}
    </span>
  );
}

export function CategoryBadge({ category }: { category: Category }) {
  const { t } = useI18n();
  return <span className="badge">{t(categoryKey(category))}</span>;
}

export function DifficultyBadge({ difficulty }: { difficulty: Difficulty }) {
  const { t } = useI18n();
  return <span className="badge badge--muted">{t(difficultyKey(difficulty))}</span>;
}

export function LanguageBadge({ language }: { language: Language }) {
  const { t } = useI18n();
  return <span className="badge badge--muted">{t(languageKey(language))}</span>;
}

export function MetaList({ items }: { items: TranslationKey[] }) {
  const { t } = useI18n();
  return (
    <ul className="meta-list">
      {items.map((key) => (
        <li key={key}>{t(key)}</li>
      ))}
    </ul>
  );
}
