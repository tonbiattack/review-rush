import { describe, expect, it } from 'vitest';
import { makeId } from '../../src/lib/id';

describe('makeId', () => {
  it('プレフィックス付きの一意な ID を返す', () => {
    const ids = new Set(Array.from({ length: 200 }, () => makeId('attempt')));
    expect(ids.size).toBe(200);
    for (const id of ids) expect(id.startsWith('attempt-')).toBe(true);
  });

  it('ID は 1 文字以上', () => {
    expect(makeId().length).toBeGreaterThan(0);
  });
});
