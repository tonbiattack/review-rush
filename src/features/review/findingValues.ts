/** 指摘フォームの値と完了判定。コンポーネントファイル外に置き、Fast Refresh を保つ。 */

export interface FindingValues {
  category: string;
  severity: string;
  reasonId: string;
  /** 修正案は任意。空文字は「あとで選ぶ」。 */
  fixId: string;
}

/** 分類・重大度・根拠がそろっていれば追加できる。修正案は任意。 */
export function isComplete(values: FindingValues): boolean {
  return Boolean(values.category && values.severity && values.reasonId);
}

/** 未選択の必須項目の数（0〜3）。進捗表示に使う。 */
export function missingRequired(values: FindingValues): number {
  return [values.category, values.severity, values.reasonId].filter((entry) => !entry).length;
}
