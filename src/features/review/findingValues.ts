/** 指摘フォームの値と完了判定。コンポーネントファイル外に置き、Fast Refresh を保つ。 */

import type { Category, ExamMode, Severity } from '../../domain/types';

export interface FindingValues {
  /**
   * 練習（カジュアル）では根拠から自動で決まり、画面では選ばせない（保存形式の互換のため保持）。
   * 模擬試験（実務試験）では回答者が独立して選ぶ。
   */
  category: Category | '';
  /** 練習では根拠から自動で決まる。模擬試験では回答者が独立して選ぶ。 */
  severity: Severity | '';
  reasonId: string;
  /** 練習では任意（空文字は「あとで選ぶ」）。模擬試験では必須。 */
  fixId: string;
}

/**
 * 練習（カジュアル）は根拠だけで追加できる。分類・重大度は根拠から決まり、修正案は任意。
 * 模擬試験（実務試験）は分類・重大度・根拠・修正案の 4 項目をすべて独立に選ぶ必要がある。
 */
export function isComplete(values: FindingValues, mode: ExamMode = 'practice'): boolean {
  if (mode === 'exam') {
    return Boolean(values.category && values.severity && values.reasonId && values.fixId);
  }
  return Boolean(values.reasonId);
}

/** 未選択の必須項目の数（練習: 0〜1、模擬試験: 0〜4）。進捗表示に使う。 */
export function missingRequired(values: FindingValues, mode: ExamMode = 'practice'): number {
  if (mode === 'exam') {
    return [values.category, values.severity, values.reasonId, values.fixId].filter((value) => !value).length;
  }
  return isComplete(values, mode) ? 0 : 1;
}
