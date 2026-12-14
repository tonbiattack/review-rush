/**
 * 一対一の最大重みマッチング（Kuhn–Munkres / Hungarian）。
 * 行 = 回答の指摘、列 = 正解の指摘。重複得点を防ぐため 1 対 1 を強制する。
 * 重みは 10 倍した整数で渡し、同点は行→列の ID 順で決定的に解決する。
 */

/**
 * @param weights 行数 × 列数（0 以上）。行数 <= 列数を想定するが、逆でも動く。
 * @returns 各行に割り当てた列 index（-1 は未割当）。
 */
export function maxWeightMatching(weights: number[][]): number[] {
  const rows = weights.length;
  if (rows === 0) return [];
  const cols = weights[0].length;
  if (cols === 0) return new Array<number>(rows).fill(-1);

  // 行数が列数より多い場合は転置して解く（最大重みは同じ）。
  if (rows > cols) {
    const transposed: number[][] = [];
    for (let c = 0; c < cols; c++) {
      const row: number[] = [];
      for (let r = 0; r < rows; r++) row.push(weights[r][c]);
      transposed.push(row);
    }
    const assignmentOfCols = maxWeightMatching(transposed);
    const result = new Array<number>(rows).fill(-1);
    assignmentOfCols.forEach((r, c) => {
      if (r >= 0 && weights[r][c] > 0) result[r] = c;
    });
    return result;
  }

  let maxW = 0;
  for (const row of weights) for (const w of row) if (w > maxW) maxW = w;

  // 同点を ID 順（入力順）で解決するための微小なタイブレーク。
  const tie = rows * cols + 1;
  const cost = (i: number, j: number) => (maxW - weights[i][j]) * tie + i * cols + j;

  const n = rows;
  const m = cols;
  const INF = Number.MAX_SAFE_INTEGER;
  const u = new Array<number>(n + 1).fill(0);
  const v = new Array<number>(m + 1).fill(0);
  const p = new Array<number>(m + 1).fill(0);
  const way = new Array<number>(m + 1).fill(0);

  for (let i = 1; i <= n; i++) {
    p[0] = i;
    let j0 = 0;
    const minv = new Array<number>(m + 1).fill(INF);
    const used = new Array<boolean>(m + 1).fill(false);
    do {
      used[j0] = true;
      const i0 = p[j0];
      let delta = INF;
      let j1 = 0;
      for (let j = 1; j <= m; j++) {
        if (used[j]) continue;
        const cur = cost(i0 - 1, j - 1) - u[i0] - v[j];
        if (cur < minv[j]) {
          minv[j] = cur;
          way[j] = j0;
        }
        if (minv[j] < delta) {
          delta = minv[j];
          j1 = j;
        }
      }
      for (let j = 0; j <= m; j++) {
        if (used[j]) {
          u[p[j]] += delta;
          v[j] -= delta;
        } else {
          minv[j] -= delta;
        }
      }
      j0 = j1;
    } while (p[j0] !== 0);
    do {
      const j1 = way[j0];
      p[j0] = p[j1];
      j0 = j1;
    } while (j0 !== 0);
  }

  const result = new Array<number>(n).fill(-1);
  for (let j = 1; j <= m; j++) {
    if (p[j] !== 0) result[p[j] - 1] = j - 1;
  }
  // 重み 0 の割当（ダミー列）は未割当として扱う。
  for (let r = 0; r < n; r++) {
    const c = result[r];
    if (c >= 0 && !(weights[r][c] > 0)) result[r] = -1;
  }
  return result;
}
