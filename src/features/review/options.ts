import {
  CATEGORIES,
  SEVERITIES,
  type Category,
  type Question,
  type Severity,
} from '../../domain/types';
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

function byText(lang: Lang) {
  return (a: LocalizedOption, b: LocalizedOption) => a.text.localeCompare(b.text, lang);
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
  return [...seen.values()].sort(byText(lang));
}

export function optionText(question: Question, kind: OptionKind, id: string, lang: Lang): string | null {
  for (const option of optionsOf(question, kind)) {
    if (option.id === id) return option.text[lang];
  }
  return null;
}

/**
 * 根拠の選択肢が属する正解指摘。カジュアル練習で分類・重大度を根拠から
 * 導出する目的で参照する。模擬試験では正解の自動補完に使わない。
 */
export function findingForReason(question: Question, reasonId: string) {
  return question.findings.find((finding) =>
    finding.reasonOptions.some((option) => option.id === reasonId),
  );
}

/**
 * 模擬試験の分類選択肢。問題に含まれる分類だけに絞らず、常に全分類を見せる
 * （正解の分類が候補の絞り込みで漏れないようにする）。並びは文言順。
 */
export function categoryChoices(lang: Lang, label: (category: Category) => string): LocalizedOption[] {
  return CATEGORIES.map((category) => ({ id: category, text: label(category) })).sort(byText(lang));
}

/** 模擬試験の重大度選択肢。常に全重大度を見せ、並びは文言順。 */
export function severityChoices(lang: Lang, label: (severity: Severity) => string): LocalizedOption[] {
  return SEVERITIES.map((severity) => ({ id: severity, text: label(severity) })).sort(byText(lang));
}
