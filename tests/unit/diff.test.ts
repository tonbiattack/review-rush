import { describe, expect, it } from 'vitest';
import { changedLineCounts, changedRowIndexes, computeDiff } from '../../src/domain/diff';

describe('computeDiff', () => {
  it('変更が無ければすべて context', () => {
    const rows = computeDiff('a\nb\nc\n', 'a\nb\nc\n');
    expect(rows.every((row) => row.type === 'context')).toBe(true);
    expect(rows).toHaveLength(3);
    expect(rows.map((row) => row.oldLine)).toEqual([1, 2, 3]);
    expect(rows.map((row) => row.newLine)).toEqual([1, 2, 3]);
  });

  it('置換は del + add になる', () => {
    const rows = computeDiff('a\nb\nc\n', 'a\nB\nc\n');
    expect(rows.map((row) => row.type)).toEqual(['context', 'del', 'add', 'context']);
    expect(rows[1].text).toBe('b');
    expect(rows[2].text).toBe('B');
  });

  it('追加だけの差分', () => {
    const rows = computeDiff('a\nb\n', 'a\nb\nc\n');
    expect(rows.map((row) => row.type)).toEqual(['context', 'context', 'add']);
    expect(rows[2]).toMatchObject({ text: 'c', oldLine: null, newLine: 3 });
  });

  it('削除だけの差分', () => {
    const rows = computeDiff('a\nb\nc\n', 'a\nc\n');
    expect(rows.map((row) => row.type)).toEqual(['context', 'del', 'context']);
    expect(rows[1]).toMatchObject({ text: 'b', oldLine: 2, newLine: null });
  });

  it('末尾改行の有無は行として数えない', () => {
    expect(computeDiff('a\n', 'a')).toHaveLength(1);
  });

  it('CRLF も改行として扱う', () => {
    const rows = computeDiff('a\r\nb\r\n', 'a\nb\n');
    expect(rows.map((row) => row.type)).toEqual(['context', 'context']);
  });

  it('空文字は 0 行', () => {
    expect(computeDiff('', '')).toEqual([]);
    expect(computeDiff('', 'a\n')).toEqual([{ type: 'add', oldLine: null, newLine: 1, text: 'a' }]);
  });

  it('行番号は 1 始まりで、削除行と追加行をそれぞれ保持する', () => {
    const rows = computeDiff('a\nb\n', 'a\nx\ny\n');
    const del = rows.find((row) => row.type === 'del');
    const adds = rows.filter((row) => row.type === 'add');
    expect(del?.oldLine).toBe(2);
    expect(del?.newLine).toBeNull();
    expect(adds.map((row) => row.newLine)).toEqual([2, 3]);
    expect(adds.every((row) => row.oldLine === null)).toBe(true);
  });

  it('巨大ファイルは LCS を諦めて全削除＋全追加で返す', () => {
    const big = Array.from({ length: 2001 }, (_, i) => `line ${i}`).join('\n');
    const rows = computeDiff(big, big);
    expect(rows).toHaveLength(4002);
    expect(rows.slice(0, 2001).every((row) => row.type === 'del')).toBe(true);
    expect(rows.slice(2001).every((row) => row.type === 'add')).toBe(true);
  });
});

describe('changedLineCounts', () => {
  it('追加・削除の行数を数える', () => {
    const rows = computeDiff('a\nb\nc\nd\n', 'a\nx\nc\ny\nz\n');
    expect(changedLineCounts(rows)).toEqual({ added: 3, removed: 2 });
  });

  it('変更が無ければ 0', () => {
    expect(changedLineCounts(computeDiff('a\n', 'a\n'))).toEqual({ added: 0, removed: 0 });
  });
});

describe('changedRowIndexes', () => {
  it('変更行の index だけを返す', () => {
    const rows = computeDiff('a\nb\nc\n', 'a\nB\nc\n');
    expect(changedRowIndexes(rows)).toEqual([1, 2]);
  });

  it('変更が無ければ空', () => {
    expect(changedRowIndexes(computeDiff('a\n', 'a\n'))).toEqual([]);
  });
});
