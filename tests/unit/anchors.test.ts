import { describe, expect, it } from 'vitest';
import { anchorContains, countLines, formatAnchor, isAnchorValid } from '../../src/domain/anchors';
import type { Anchor } from '../../src/domain/types';
import { makeQuestion } from './fixtures';

const question = makeQuestion();
const files = question.files;

describe('anchorContains', () => {
  const outer: Anchor = { file: 'svc', side: 'new', start: 10, end: 12 };

  it('同じ行範囲を受け入れる', () => {
    expect(anchorContains(outer, { file: 'svc', side: 'new', start: 10, end: 12 })).toBe(true);
  });

  it('内側の範囲を受け入れる', () => {
    expect(anchorContains(outer, { file: 'svc', side: 'new', start: 11, end: 11 })).toBe(true);
  });

  it('はみ出す範囲は受け入れない', () => {
    expect(anchorContains(outer, { file: 'svc', side: 'new', start: 12, end: 13 })).toBe(false);
    expect(anchorContains(outer, { file: 'svc', side: 'new', start: 9, end: 10 })).toBe(false);
  });

  it('別ファイル・別サイドは一致しない', () => {
    expect(anchorContains(outer, { file: 'other', side: 'new', start: 10, end: 12 })).toBe(false);
    expect(anchorContains(outer, { file: 'svc', side: 'old', start: 10, end: 12 })).toBe(false);
  });

  it('ファイル全体アンカーは任意の行範囲を受け入れる', () => {
    const whole: Anchor = { file: 'svc', side: 'file' };
    expect(anchorContains(whole, { file: 'svc', side: 'new', start: 3, end: 4 })).toBe(true);
    expect(anchorContains(whole, { file: 'svc', side: 'old', start: 3, end: 4 })).toBe(true);
    expect(anchorContains(whole, { file: 'svc', side: 'file' })).toBe(true);
    expect(anchorContains(whole, { file: 'other', side: 'new', start: 1, end: 1 })).toBe(false);
  });
});

describe('isAnchorValid', () => {
  it('行数内のアンカーは有効', () => {
    expect(isAnchorValid({ file: 'svc', side: 'new', start: 1, end: 20 }, files)).toBe(true);
  });

  it('行数を超える・逆順・非整数は無効', () => {
    expect(isAnchorValid({ file: 'svc', side: 'new', start: 1, end: 21 }, files)).toBe(false);
    expect(isAnchorValid({ file: 'svc', side: 'new', start: 5, end: 4 }, files)).toBe(false);
    expect(isAnchorValid({ file: 'svc', side: 'new', start: 1.5, end: 2 }, files)).toBe(false);
    expect(isAnchorValid({ file: 'svc', side: 'new' }, files)).toBe(false);
  });

  it('ファイル全体アンカーは行番号を持たない場合のみ有効', () => {
    expect(isAnchorValid({ file: 'svc', side: 'file' }, files)).toBe(true);
    expect(isAnchorValid({ file: 'svc', side: 'file', start: 1 }, files)).toBe(false);
  });

  it('存在しないファイルは無効', () => {
    expect(isAnchorValid({ file: 'nope', side: 'new', start: 1 }, files)).toBe(false);
  });

  it('空ファイルへの行アンカーは無効', () => {
    const empty = makeQuestion({
      files: [{ id: 'empty', path: 'empty.go', language: 'go', before: '', after: '' }],
    });
    expect(isAnchorValid({ file: 'empty', side: 'new', start: 1 }, empty.files)).toBe(false);
  });

  it('内側の行番号が無ければ一致しない', () => {
    expect(anchorContains({ file: 'svc', side: 'new', start: 10, end: 12 }, { file: 'svc', side: 'new' })).toBe(false);
  });
});

describe('countLines', () => {
  it('空文字は 0 行、末尾改行は数えない', () => {
    expect(countLines('')).toBe(0);
    expect(countLines('a')).toBe(1);
    expect(countLines('a\nb\n')).toBe(2);
  });
});

describe('formatAnchor', () => {
  it('日本語ラベルで表示する', () => {
    expect(formatAnchor({ file: 'svc', side: 'new', start: 3, end: 4 }, files)).toBe('service.go 新 3–4');
    expect(formatAnchor({ file: 'svc', side: 'old', start: 3, end: 3 }, files)).toBe('service.go 旧 3');
    expect(formatAnchor({ file: 'svc', side: 'file' }, files)).toBe('service.go 全体');
  });

  it('ラベルを差し替えられる', () => {
    expect(
      formatAnchor({ file: 'svc', side: 'file' }, files, { old: 'old', new: 'new', file: 'whole file' }),
    ).toBe('service.go whole file');
  });
});
