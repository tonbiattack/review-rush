/**
 * 行単位の unified diff。教材 JSON の before / after から差分を生成する。
 * 外部ライブラリには依存しない（差分は小さく、LCS で十分）。
 */

export type DiffRowType = 'context' | 'add' | 'del';

export interface DiffRow {
  type: DiffRowType;
  /** 1 始まり。その側に存在しない行は null。 */
  oldLine: number | null;
  newLine: number | null;
  text: string;
}

const MAX_CELLS = 4_000_000;

function splitLines(text: string): string[] {
  if (text === '') return [];
  return text.replace(/\r\n/g, '\n').replace(/\n$/, '').split('\n');
}

/** 編集距離に基づく行差分。 */
export function computeDiff(before: string, after: string): DiffRow[] {
  const a = splitLines(before);
  const b = splitLines(after);

  if (a.length * b.length > MAX_CELLS) {
    // 巨大ファイルは LCS を諦め、全削除 + 全追加として扱う（教材では通常起きない）。
    return [
      ...a.map((text, i) => ({ type: 'del' as const, oldLine: i + 1, newLine: null, text })),
      ...b.map((text, i) => ({ type: 'add' as const, oldLine: null, newLine: i + 1, text })),
    ];
  }

  // lcs[i][j] = a[i..] と b[j..] の LCS 長
  const lcs: number[][] = Array.from({ length: a.length + 1 }, () =>
    new Array<number>(b.length + 1).fill(0),
  );
  for (let i = a.length - 1; i >= 0; i--) {
    for (let j = b.length - 1; j >= 0; j--) {
      lcs[i][j] =
        a[i] === b[j] ? lcs[i + 1][j + 1] + 1 : Math.max(lcs[i + 1][j], lcs[i][j + 1]);
    }
  }

  const rows: DiffRow[] = [];
  let i = 0;
  let j = 0;
  while (i < a.length && j < b.length) {
    if (a[i] === b[j]) {
      rows.push({ type: 'context', oldLine: i + 1, newLine: j + 1, text: a[i] });
      i++;
      j++;
    } else if (lcs[i + 1][j] >= lcs[i][j + 1]) {
      rows.push({ type: 'del', oldLine: i + 1, newLine: null, text: a[i] });
      i++;
    } else {
      rows.push({ type: 'add', oldLine: null, newLine: j + 1, text: b[j] });
      j++;
    }
  }
  while (i < a.length) {
    rows.push({ type: 'del', oldLine: i + 1, newLine: null, text: a[i] });
    i++;
  }
  while (j < b.length) {
    rows.push({ type: 'add', oldLine: null, newLine: j + 1, text: b[j] });
    j++;
  }
  return rows;
}

export function changedLineCounts(rows: DiffRow[]): { added: number; removed: number } {
  let added = 0;
  let removed = 0;
  for (const row of rows) {
    if (row.type === 'add') added++;
    else if (row.type === 'del') removed++;
  }
  return { added, removed };
}

/** 差分のうち変更行の index 集合（前後 context 行を含む表示範囲の計算に使う）。 */
export function changedRowIndexes(rows: DiffRow[]): number[] {
  const indexes: number[] = [];
  rows.forEach((row, index) => {
    if (row.type !== 'context') indexes.push(index);
  });
  return indexes;
}
