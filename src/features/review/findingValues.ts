/** 指摘フォームの値と完了判定。コンポーネントファイル外に置き、Fast Refresh を保つ。 */

export interface FindingValues {
  /** 根拠から自動で決まるため、画面では選ばせない（保存形式の互換のため保持）。 */
  category: string;
  /** 根拠から自動で決まるため、画面では選ばせない（保存形式の互換のため保持）。 */
  severity: string;
  reasonId: string;
  /** 修正案は任意。空文字は「あとで選ぶ」。 */
  fixId: string;
}

/** 根拠だけで追加できる。分類・重大度は根拠から決まり、修正案は任意。 */
export function isComplete(values: FindingValues): boolean {
  return Boolean(values.reasonId);
}

/** 未選択の必須項目の数（0〜1）。進捗表示に使う。 */
export function missingRequired(values: FindingValues): number {
  return isComplete(values) ? 0 : 1;
}
