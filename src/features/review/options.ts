import type { Question } from '../../domain/types';
import type { Lang } from '../../i18n/dictionary';

export interface LocalizedOption {
  id: string;
  text: string;
}

export type OptionKind = 'reason' | 'fix';
function optionsOf(question: Question, kind: OptionKind) {
  return kind === 'reason' ? domainReasonOptions(question) : domainFixOptions(question);
}

function domainReasonOptions(question: Question) {
  return question.findings.flatMap((finding) => finding.reasonOptions);
}

function domainFixOptions(question: Question) {
  return question.findings.flatMap((finding) => finding.fixOptions);
}

/**
 * 回答 UI で選べる選択肢。理由・修正案は正解ごとに定義されているが、
 * 回答者はどの正解に当たるかを知らないため、問題全体の和集合を提示する。
 * 並びは現在の言語の文言順（正解ごとのまとまりを見せない）。
 */
export function collectOptions(question: Question, kind: OptionKind, lang: Lang): LocalizedOption[] {
  const seen = new Map<string, LocalizedOption>();
  for (const option of optionsOf(question, kind)) {
    if (!seen.has(option.id)) seen.set(option.id, { id: option.id, text: option.text[lang] });
  }
  return [...seen.values()].sort((a, b) => a.text.localeCompare(b.text, lang));
}

export function optionText(question: Question, kind: OptionKind, id: string, lang: Lang): string | null {
  for (const option of optionsOf(question, kind)) {
    if (option.id === id) return option.text[lang];
  }
  return null;
}

/**
 * 根拠の選択肢が属する正解指摘。分類・重大度は根拠から決まるため、
 * 回答者の入力を減らす目的で参照する。選択肢 ID は問題内で一意。
 */
export function findingForReason(question: Question, reasonId: string) {
  return question.findings.find((finding) =>
    finding.reasonOptions.some((option) => option.id === reasonId),
  );
}
