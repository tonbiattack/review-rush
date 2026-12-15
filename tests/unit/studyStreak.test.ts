import { describe, expect, it } from 'vitest';
import { computeStudyStreak, streakFeedback, studyDateKey } from '../../src/domain/studyStreak';

function attempt(id: string, submittedAt: string) {
  return { id, submittedAt };
}

describe('studyDateKey', () => {
  it('タイムゾーンを指定して日付キーを返す', () => {
    // 2026-12-15T15:30:00Z は東京では 12/16 0:30、UTC では 12/15。
    expect(studyDateKey('2026-12-15T15:30:00.000Z', 'Asia/Tokyo')).toBe('2026-12-16');
    expect(studyDateKey('2026-12-15T15:30:00.000Z', 'UTC')).toBe('2026-12-15');
  });

  it('不正な日時は null', () => {
    expect(studyDateKey('not-a-date')).toBeNull();
  });
});

describe('computeStudyStreak', () => {
  const now = new Date('2026-12-15T03:00:00.000Z');

  it('履歴が空ならすべて 0', () => {
    expect(computeStudyStreak([], { now, timeZone: 'Asia/Tokyo' })).toEqual({
      studyDays: 0,
      currentStreak: 0,
      bestStreak: 0,
      studiedToday: false,
      lastStudyDate: null,
    });
  });

  it('同じ日に複数回提出しても 1 日として数える', () => {
    const streak = computeStudyStreak(
      [
        attempt('a', '2026-12-14T01:00:00.000Z'),
        attempt('b', '2026-12-14T02:00:00.000Z'),
        attempt('c', '2026-12-15T01:00:00.000Z'),
      ],
      { now, timeZone: 'Asia/Tokyo' },
    );
    expect(streak.studyDays).toBe(2);
    expect(streak.currentStreak).toBe(2);
    expect(streak.bestStreak).toBe(2);
    expect(streak.studiedToday).toBe(true);
    expect(streak.lastStudyDate).toBe('2026-12-15');
  });

  it('同じ答案 ID が重複していても 1 件として数える', () => {
    const streak = computeStudyStreak(
      [
        attempt('a', '2026-12-14T01:00:00.000Z'),
        attempt('a', '2026-12-15T01:00:00.000Z'),
      ],
      { now, timeZone: 'Asia/Tokyo' },
    );
    expect(streak.studyDays).toBe(1);
    expect(streak.lastStudyDate).toBe('2026-12-14');
  });

  it('日付境界は指定タイムゾーンで数える', () => {
    // 東京では 12/14 23:30 と 12/15 00:30 → 2 日連続。
    // UTC ではどちらも 12/14 → 1 日。
    const inputs = [
      attempt('a', '2026-12-14T14:30:00.000Z'),
      attempt('b', '2026-12-14T15:30:00.000Z'),
    ];
    expect(computeStudyStreak(inputs, { now, timeZone: 'Asia/Tokyo' })).toMatchObject({
      studyDays: 2,
      currentStreak: 2,
      studiedToday: true,
    });
    expect(computeStudyStreak(inputs, { now, timeZone: 'UTC' })).toMatchObject({
      studyDays: 1,
      currentStreak: 1,
      studiedToday: false,
    });
  });

  it('今日が未学習でも昨日まで続いていれば連続は維持し、明日になると切れる', () => {
    const inputs = [
      attempt('a', '2026-12-13T01:00:00.000Z'),
      attempt('b', '2026-12-14T01:00:00.000Z'),
    ];
    const today = computeStudyStreak(inputs, { now, timeZone: 'Asia/Tokyo' });
    expect(today.currentStreak).toBe(2);
    expect(today.studiedToday).toBe(false);
    expect(today.bestStreak).toBe(2);

    const nextDay = computeStudyStreak(inputs, {
      now: new Date('2026-12-16T03:00:00.000Z'),
      timeZone: 'Asia/Tokyo',
    });
    expect(nextDay.currentStreak).toBe(0);
    expect(nextDay.bestStreak).toBe(2);
    expect(nextDay.studiedToday).toBe(false);
    expect(nextDay.lastStudyDate).toBe('2026-12-14');
  });

  it('間が空いた記録は別の連続として数え、自己ベストは最大の連続', () => {
    const streak = computeStudyStreak(
      [
        attempt('a', '2026-12-01T01:00:00.000Z'),
        attempt('b', '2026-12-02T01:00:00.000Z'),
        attempt('c', '2026-12-03T01:00:00.000Z'),
        attempt('d', '2026-12-10T01:00:00.000Z'),
        attempt('e', '2026-12-14T01:00:00.000Z'),
        attempt('f', '2026-12-15T01:00:00.000Z'),
      ],
      { now, timeZone: 'Asia/Tokyo' },
    );
    expect(streak.studyDays).toBe(6);
    expect(streak.bestStreak).toBe(3);
    expect(streak.currentStreak).toBe(2);
  });

  it('時刻が壊れた答案や未来日付の答案は無視する', () => {
    const inputs = [
      attempt('bad', 'invalid'),
      attempt('future', '2026-12-20T01:00:00.000Z'),
      attempt('ok', '2026-12-15T01:00:00.000Z'),
    ];
    const streak = computeStudyStreak(inputs, { now, timeZone: 'Asia/Tokyo' });
    expect(streak.studyDays).toBe(1);
    expect(streak.currentStreak).toBe(1);
    expect(streak.lastStudyDate).toBe('2026-12-15');
  });
});

describe('streakFeedback', () => {
  const now = new Date('2026-12-15T03:00:00.000Z');
  const options = { now, timeZone: 'Asia/Tokyo' };

  it('今日の提出で連続が伸びたときだけ返す', () => {
    const inputs = [
      attempt('old1', '2026-12-01T01:00:00.000Z'),
      attempt('old2', '2026-12-02T01:00:00.000Z'),
      attempt('old3', '2026-12-03T01:00:00.000Z'),
      attempt('a', '2026-12-14T01:00:00.000Z'),
      attempt('b', '2026-12-15T01:00:00.000Z'),
    ];
    // 過去に 3 日連続があるので、自己ベスト更新ではなく通常の連続。
    expect(streakFeedback(inputs, 'b', options)).toEqual({ kind: 'streak', days: 2 });
    // 過去の答案を結果画面で開いたときは出さない。
    expect(streakFeedback(inputs, 'a', options)).toBeNull();
  });

  it('自己ベストを更新したら new-best', () => {
    const inputs = [
      attempt('a', '2026-12-12T01:00:00.000Z'),
      attempt('b', '2026-12-13T01:00:00.000Z'),
      attempt('c', '2026-12-14T01:00:00.000Z'),
      attempt('d', '2026-12-15T01:00:00.000Z'),
    ];
    expect(streakFeedback(inputs, 'd', options)).toEqual({ kind: 'new-best', days: 4 });
  });

  it('1 日目は連続 1 日として返し、履歴なし・存在しない ID では返さない', () => {
    expect(streakFeedback([attempt('a', '2026-12-15T01:00:00.000Z')], 'a', options)).toEqual({
      kind: 'streak',
      days: 1,
    });
    expect(streakFeedback([], 'a', options)).toBeNull();
    expect(streakFeedback([attempt('a', '2026-12-15T01:00:00.000Z')], 'missing', options)).toBeNull();
  });

  it('連続が切れた後に今日学習しても自己ベスト未満なら通常の連続として返す', () => {
    const inputs = [
      attempt('old1', '2026-12-01T01:00:00.000Z'),
      attempt('old2', '2026-12-02T01:00:00.000Z'),
      attempt('old3', '2026-12-03T01:00:00.000Z'),
      attempt('today', '2026-12-15T01:00:00.000Z'),
    ];
    expect(streakFeedback(inputs, 'today', options)).toEqual({ kind: 'streak', days: 1 });
  });
});
