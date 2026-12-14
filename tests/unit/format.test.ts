import { describe, expect, it } from 'vitest';
import { formatAnchorLabel, formatDateTime, formatDuration, formatPercent, formatScore } from '../../src/lib/format';

describe('formatDuration', () => {
  it('分:秒で 2 桁ゼロ埋め', () => {
    expect(formatDuration(0)).toBe('0:00');
    expect(formatDuration(1000)).toBe('0:01');
    expect(formatDuration(65_000)).toBe('1:05');
    expect(formatDuration(600_000)).toBe('10:00');
  });

  it('1 時間以上は h:mm:ss', () => {
    expect(formatDuration(3_600_000)).toBe('1:00:00');
    expect(formatDuration(3_723_000)).toBe('1:02:03');
  });

  it('負の値は 0 として扱う', () => {
    expect(formatDuration(-5000)).toBe('0:00');
  });
});

describe('formatDateTime', () => {
  it('言語ごとに整形し、不正値はそのまま返す', () => {
    const iso = '2026-12-14T09:30:00.000Z';
    expect(formatDateTime(iso, 'ja')).toMatch(/2026/);
    expect(formatDateTime(iso, 'en')).toMatch(/2026/);
    expect(formatDateTime('not-a-date', 'ja')).toBe('not-a-date');
  });
});

describe('formatPercent / formatScore', () => {
  it('割合は整数 %、null は null', () => {
    expect(formatPercent(0.756)).toBe('76%');
    expect(formatPercent(1)).toBe('100%');
    expect(formatPercent(null)).toBeNull();
  });

  it('得点は整数ならそのまま、小数は 1 桁', () => {
    expect(formatScore(100)).toBe('100');
    expect(formatScore(66.666)).toBe('66.7');
    expect(formatScore(0)).toBe('0');
  });
});

describe('formatAnchorLabel', () => {
  it('日本語のサイド表記', () => {
    expect(formatAnchorLabel({ fileId: 'svc', side: 'new', start: 10, end: 12 }, 'a.go', '全体', 'ja')).toBe(
      'a.go 新 10–12',
    );
    expect(formatAnchorLabel({ fileId: 'svc', side: 'old', start: 3, end: 3 }, 'a.go', '全体', 'ja')).toBe(
      'a.go 旧 3',
    );
  });

  it('英語のサイド表記', () => {
    expect(formatAnchorLabel({ fileId: 'svc', side: 'new', start: 1 }, 'a.go', 'whole', 'en')).toBe(
      'a.go new 1',
    );
  });

  it('ファイル全体はパスとラベルだけ', () => {
    expect(formatAnchorLabel({ fileId: 'svc', side: 'file' }, 'a.go', '全体', 'ja')).toBe('a.go · 全体');
  });

  it('start/end が無い行は 0 として扱う', () => {
    expect(formatAnchorLabel({ fileId: 'svc', side: 'new' }, 'a.go', '全体', 'ja')).toBe('a.go 新 0');
  });
});
