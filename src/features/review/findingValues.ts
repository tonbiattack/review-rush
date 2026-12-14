/** 指摘フォームの値と完了判定。コンポーネントファイル外に置き、Fast Refresh を保つ。 */

export interface FindingValues {
  category: string;
  severity: string;
  reasonId: string;
  fixId: string;
}

export function isComplete(values: FindingValues): boolean {
  return Boolean(values.category && values.severity && values.reasonId && values.fixId);
}
