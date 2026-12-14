import type { Anchor, QuestionFile } from './types';

/** アンカーがそのファイルの実在行に収まっているか。 */
export function isAnchorValid(anchor: Anchor, files: QuestionFile[]): boolean {
  const file = files.find((f) => f.id === anchor.file);
  if (!file) return false;

  if (anchor.side === 'file') {
    return anchor.start === undefined && anchor.end === undefined;
  }

  const text = anchor.side === 'old' ? file.before : file.after;
  const lineCount = countLines(text);
  if (lineCount === 0) return false;

  const { start, end } = anchor;
  if (start === undefined || end === undefined) return false;
  if (!Number.isInteger(start) || !Number.isInteger(end)) return false;
  if (start < 1 || end < start || end > lineCount) return false;
  return true;
}

export function countLines(text: string): number {
  if (text === '') return 0;
  return text.replace(/\n$/, '').split('\n').length;
}

/**
 * outer が inner を包含するか（採点の一致条件）。
 * outer がファイル全体アンカーのときは、同じファイルの任意の行範囲を受け入れる。
 */
export function anchorContains(outer: Anchor, inner: Anchor): boolean {
  if (outer.file !== inner.file) return false;

  if (outer.side === 'file') {
    // ファイル全体への指摘は、同じファイル内の任意の行範囲・全体指定を受け入れる。
    return true;
  }

  if (inner.side !== outer.side) return false;
  if (inner.start === undefined || inner.end === undefined) return false;
  if (outer.start === undefined || outer.end === undefined) return false;
  return outer.start <= inner.start && inner.end <= outer.end;
}

/** 表示用ラベル。例: `api/handler.go 新 12–14`。 */
export function formatAnchor(
  anchor: Anchor,
  files: QuestionFile[],
  sideLabels: Record<'old' | 'new' | 'file', string> = {
    old: '旧',
    new: '新',
    file: '全体',
  },
): string {
  const file = files.find((f) => f.id === anchor.file);
  const path = file ? file.path : anchor.file;
  if (anchor.side === 'file') {
    return `${path} ${sideLabels.file}`;
  }
  const range =
    anchor.start === anchor.end || anchor.end === undefined
      ? `${anchor.start}`
      : `${anchor.start}${'\u2013'}${anchor.end}`;
  return `${path} ${sideLabels[anchor.side]} ${range}`;
}
