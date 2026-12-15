import { describe, expect, it, vi } from 'vitest';
import {
  addAttempt,
  clearAttempts,
  clearExamSession,
  drainStorageNotices,
  ImportError,
  loadAttempts,
  loadExamSession,
  loadSettings,
  mergeAttempts,
  parseAttemptsFile,
  saveExamSession,
  saveSettings,
  serializeAttempts,
  StorageFullError,
} from '../../src/lib/storage';
import type { ExamSession } from '../../src/domain/types';
import { makeAttempt } from './attemptFixture';

describe('localStorage への保存', () => {
  it('追加した答案を新しい順で返す', () => {
    addAttempt(makeAttempt({ id: 'a', submittedAt: '2026-12-14T00:00:00.000Z' }));
    addAttempt(makeAttempt({ id: 'b', submittedAt: '2026-12-15T00:00:00.000Z' }));
    expect(loadAttempts().map((attempt) => attempt.id)).toEqual(['b', 'a']);
  });

  it('同じ ID は置き換える', () => {
    addAttempt(makeAttempt({ id: 'a', score: 50 }));
    addAttempt(makeAttempt({ id: 'a', score: 90 }));
    const attempts = loadAttempts();
    expect(attempts).toHaveLength(1);
    expect(attempts[0].score).toBe(90);
  });

  it('全消去できる', () => {
    addAttempt(makeAttempt({ id: 'a' }));
    clearAttempts();
    expect(loadAttempts()).toEqual([]);
  });

  it('壊れた JSON は退避して空配列に戻す', () => {
    localStorage.setItem('rr:attempts:v1', '{broken');
    expect(loadAttempts()).toEqual([]);
    expect(drainStorageNotices()).toContain('rr:attempts:v1');
  });

  it('形の違うデータは退避する', () => {
    localStorage.setItem('rr:attempts:v1', JSON.stringify([{ id: 1 }]));
    expect(loadAttempts()).toEqual([]);
    expect(drainStorageNotices()).toContain('rr:attempts:v1');
  });

  it('保存領域がいっぱいなら StorageFullError', () => {
    const original = Storage.prototype.setItem;
    const spy = vi.spyOn(Storage.prototype, 'setItem').mockImplementation(function (
      this: Storage,
      key: string,
      value: string,
    ) {
      if (key === '__rr_probe__') return original.call(this, key, value);
      throw new DOMException('quota', 'QuotaExceededError');
    });
    try {
      expect(() => addAttempt(makeAttempt({ id: 'full' }))).toThrow(StorageFullError);
    } finally {
      spy.mockRestore();
    }
  });

  it('書き込めない環境ではメモリに退避して操作を続ける', () => {
    const spy = vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
      throw new DOMException('denied', 'SecurityError');
    });
    try {
      addAttempt(makeAttempt({ id: 'mem' }));
      expect(loadAttempts().map((attempt) => attempt.id)).toEqual(['mem']);
      clearAttempts();
      expect(loadAttempts()).toEqual([]);
    } finally {
      spy.mockRestore();
    }
  });
});

describe('mergeAttempts', () => {
  it('取り込み側で同じ ID を上書きし、新しい順に並べる', () => {
    const existing = [
      makeAttempt({ id: 'a', submittedAt: '2026-12-14T00:00:00.000Z', score: 10 }),
      makeAttempt({ id: 'b', submittedAt: '2026-12-15T00:00:00.000Z', score: 20 }),
    ];
    const incoming = [
      makeAttempt({ id: 'a', submittedAt: '2026-12-14T00:00:00.000Z', score: 99 }),
      makeAttempt({ id: 'c', submittedAt: '2026-12-16T00:00:00.000Z', score: 30 }),
    ];
    const merged = mergeAttempts(existing, incoming);
    expect(merged.map((attempt) => attempt.id)).toEqual(['c', 'b', 'a']);
    expect(merged.find((attempt) => attempt.id === 'a')?.score).toBe(99);
  });
});

describe('設定', () => {
  it('保存がなければ既定は system / 連続記録は表示', () => {
    expect(loadSettings()).toEqual({ theme: 'system', showStreak: true });
  });

  it('テーマ設定を往復できる', () => {
    saveSettings({ theme: 'dark', showStreak: true });
    expect(loadSettings().theme).toBe('dark');
    saveSettings({ theme: 'light', showStreak: true });
    expect(loadSettings().theme).toBe('light');
  });

  it('旧設定（テーマだけ）は連続記録の既定値を補って読む', () => {
    localStorage.setItem('rr:settings:v1', JSON.stringify({ theme: 'dark' }));
    expect(loadSettings()).toEqual({ theme: 'dark', showStreak: true });
    // 読み込みで生データは書き換えない。
    expect(JSON.parse(localStorage.getItem('rr:settings:v1') ?? '{}').showStreak).toBeUndefined();
  });

  it('連続記録の表示設定を往復できる', () => {
    saveSettings({ theme: 'system', showStreak: false });
    expect(loadSettings().showStreak).toBe(false);
    saveSettings({ theme: 'dark', showStreak: true });
    expect(loadSettings()).toEqual({ theme: 'dark', showStreak: true });
  });

  it('不正な設定は既定値に戻し、退避する', () => {
    localStorage.setItem('rr:settings:v1', JSON.stringify({ theme: 'neon' }));
    expect(loadSettings()).toEqual({ theme: 'system', showStreak: true });
    expect(drainStorageNotices()).toContain('rr:settings:v1');
  });

  it('連続記録の設定が真偽値でなければ不正な設定として退避する', () => {
    localStorage.setItem('rr:settings:v1', JSON.stringify({ theme: 'dark', showStreak: 'yes' }));
    expect(loadSettings()).toEqual({ theme: 'system', showStreak: true });
    expect(drainStorageNotices()).toContain('rr:settings:v1');
  });
});

function makeSession(overrides: Partial<ExamSession> = {}): ExamSession {
  return {
    id: 'exam-1',
    config: { questionCount: 2, durationMinutes: 30, languages: [], difficulties: [] },
    questions: [{ id: 'q1', version: 1 }],
    answers: [],
    current: 0,
    startedAt: '2026-12-14T00:00:00.000Z',
    expiresAt: '2026-12-14T00:30:00.000Z',
    aiAllowed: false,
    submitted: false,
    ...overrides,
  };
}

describe('模擬試験セッション', () => {
  it('保存・復元・削除できる', () => {
    expect(loadExamSession()).toBeNull();
    saveExamSession(makeSession());
    expect(loadExamSession()?.id).toBe('exam-1');
    clearExamSession();
    expect(loadExamSession()).toBeNull();
  });

  it('形の違うセッションは捨てる', () => {
    localStorage.setItem('rr:exam:v1', JSON.stringify({ id: 1 }));
    expect(loadExamSession()).toBeNull();
  });
});

describe('エクスポート / インポート', () => {
  it('往復で同じ答案になる', () => {
    const attempts = [makeAttempt({ id: 'a' }), makeAttempt({ id: 'b' })];
    const parsed = parseAttemptsFile(serializeAttempts(attempts));
    expect(parsed.map((attempt) => attempt.id)).toEqual(['a', 'b']);
    expect(parsed[0].schemaVersion).toBe(attempts[0].schemaVersion);
  });

  it('配列だけの JSON も受け付ける', () => {
    const parsed = parseAttemptsFile(JSON.stringify([makeAttempt({ id: 'a' })]));
    expect(parsed).toHaveLength(1);
  });

  it('JSON として壊れていれば ImportError', () => {
    expect(() => parseAttemptsFile('{oops')).toThrow(ImportError);
  });

  it('答案以外のオブジェクトは拒否する', () => {
    expect(() => parseAttemptsFile('{"hello":"world"}')).toThrow(ImportError);
    expect(() => parseAttemptsFile('{"attempts":[{"id":"a"}]}')).toThrow(ImportError);
  });

  it('取り込み時は答案に保存された schemaVersion と scoringVersion を保持する', () => {
    const parsed = parseAttemptsFile(
      JSON.stringify({
        format: 'review-rush-history',
        schemaVersion: 0,
        attempts: [makeAttempt({ schemaVersion: 0, scoringVersion: '1.0.0' })],
      }),
    );
    expect(parsed[0].schemaVersion).toBe(0);
    expect(parsed[0].scoringVersion).toBe('1.0.0');
  });

  it('版がない旧答案は旧版として補完し、そのまま読める', () => {
    const legacy = makeAttempt({ id: 'legacy' }) as unknown as Record<string, unknown>;
    delete legacy.schemaVersion;
    delete legacy.scoringVersion;
    const parsed = parseAttemptsFile(
      JSON.stringify({ format: 'review-rush-history', attempts: [legacy] }),
    );
    expect(parsed[0].schemaVersion).toBe(1);
    expect(parsed[0].scoringVersion).toBe('1.0.0');
  });

  it('保存済みの旧履歴は書き換えずに版だけ補って読み込む', () => {
    const legacy = makeAttempt({ id: 'old' }) as unknown as Record<string, unknown>;
    delete legacy.schemaVersion;
    delete legacy.scoringVersion;
    localStorage.setItem('rr:attempts:v1', JSON.stringify([legacy]));
    const loaded = loadAttempts();
    expect(loaded[0].id).toBe('old');
    expect(loaded[0].schemaVersion).toBe(1);
    expect(loaded[0].scoringVersion).toBe('1.0.0');
    // 読み込みで localStorage の生データは書き換えない。
    expect(JSON.parse(localStorage.getItem('rr:attempts:v1') ?? '[]')[0].schemaVersion).toBeUndefined();
  });

  it('エクスポートの骨組み', () => {
    const payload = JSON.parse(serializeAttempts([makeAttempt({ id: 'a' })])) as Record<string, unknown>;
    expect(payload.format).toBe('review-rush-history');
    expect(typeof payload.exportedAt).toBe('string');
    expect(Array.isArray(payload.attempts)).toBe(true);
  });
});
