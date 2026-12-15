/**
 * 学習の継続（ストリーク）の集計。LocalStorage の答案履歴（Attempt）から
 * 提出日の集合だけを取り出し、学習日数・連続日数・自己ベストを求める。
 * 得点や模擬試験の結果とは独立に扱う。
 */

export interface StudyStreakInput {
  id: string;
  submittedAt: string;
}

export interface StudyStreakOptions {
  /** 基準日。省略時は現在時刻。 */
  now?: Date;
  /** IANA タイムゾーン。省略時は実行環境のローカルタイムゾーン。 */
  timeZone?: string;
}

export interface StudyStreak {
  /** 提出があった日の総数（同じ日の複数回は 1 日）。 */
  studyDays: number;
  /** 今日（今日の学習がなければ昨日）まで続く連続日数。 */
  currentStreak: number;
  /** これまでの最長連続日数。 */
  bestStreak: number;
  /** 今日すでに提出があるか。 */
  studiedToday: boolean;
  /** 最後に学習した日（YYYY-MM-DD）。履歴がなければ null。 */
  lastStudyDate: string | null;
}

export interface StreakFeedback {
  kind: 'new-best' | 'streak';
  days: number;
}

const MS_PER_DAY = 86_400_000;

function formatDayNumber(dayNumber: number): string {
  return new Date(dayNumber * MS_PER_DAY).toISOString().slice(0, 10);
}

function localParts(date: Date, timeZone?: string): { year: number; month: number; day: number } | null {
  if (Number.isNaN(date.getTime())) return null;
  if (!timeZone) {
    return { year: date.getFullYear(), month: date.getMonth() + 1, day: date.getDate() };
  }
  try {
    const formatter = new Intl.DateTimeFormat('en-US', {
      timeZone,
      year: 'numeric',
      month: 'numeric',
      day: 'numeric',
    });
    const parts = formatter.formatToParts(date);
    const pick = (type: 'year' | 'month' | 'day'): number =>
      Number(parts.find((part) => part.type === type)?.value);
    const year = pick('year');
    const month = pick('month');
    const day = pick('day');
    if (!Number.isFinite(year) || !Number.isFinite(month) || !Number.isFinite(day)) return null;
    return { year, month, day };
  } catch {
    // 不明なタイムゾーンはローカル扱いに落とす（表示を止めない）。
    return { year: date.getFullYear(), month: date.getMonth() + 1, day: date.getDate() };
  }
}

function dayNumberForDate(date: Date, timeZone?: string): number | null {
  const parts = localParts(date, timeZone);
  if (!parts) return null;
  return Date.UTC(parts.year, parts.month - 1, parts.day) / MS_PER_DAY;
}

/** Date を指定タイムゾーンの日付キー（YYYY-MM-DD）にする。 */
export function studyDayKeyForDate(date: Date, timeZone?: string): string | null {
  const dayNumber = dayNumberForDate(date, timeZone);
  return dayNumber === null ? null : formatDayNumber(dayNumber);
}

/** ISO 日時文字列を指定タイムゾーンの日付キー（YYYY-MM-DD）にする。 */
export function studyDateKey(iso: string, timeZone?: string): string | null {
  const date = new Date(iso);
  return studyDayKeyForDate(date, timeZone);
}

function collectStudyDays(inputs: readonly StudyStreakInput[], timeZone?: string): number[] {
  const seenIds = new Set<string>();
  const days = new Set<number>();
  for (const input of inputs) {
    if (!input || typeof input.id !== 'string' || typeof input.submittedAt !== 'string') continue;
    // 同じ答案 ID が重複していても 1 件として数える。日付も登録の重複を避ける。
    if (seenIds.has(input.id)) continue;
    seenIds.add(input.id);
    const day = dayNumberForDate(new Date(input.submittedAt), timeZone);
    if (day !== null) days.add(day);
  }
  return [...days].sort((a, b) => a - b);
}

export function computeStudyStreak(
  inputs: readonly StudyStreakInput[],
  options: StudyStreakOptions = {},
): StudyStreak {
  const now = options.now ?? new Date();
  const today = dayNumberForDate(now, options.timeZone);
  const allDays = collectStudyDays(inputs, options.timeZone);
  // 時計のずれで未来日になった答案は集計から外す。
  const days = today === null ? allDays : allDays.filter((day) => day <= today);
  const daySet = new Set(days);

  let best = 0;
  let run = 0;
  let previous: number | null = null;
  for (const day of days) {
    run = previous !== null && day === previous + 1 ? run + 1 : 1;
    if (run > best) best = run;
    previous = day;
  }

  let current = 0;
  if (today !== null) {
    let cursor: number | null = daySet.has(today) ? today : daySet.has(today - 1) ? today - 1 : null;
    while (cursor !== null && daySet.has(cursor)) {
      current += 1;
      cursor -= 1;
    }
  }

  return {
    studyDays: days.length,
    currentStreak: current,
    bestStreak: best,
    studiedToday: today !== null && daySet.has(today),
    lastStudyDate: days.length > 0 ? formatDayNumber(days[days.length - 1]) : null,
  };
}

/**
 * 提出直後の結果画面に出す短い達成メモ。
 * 今日の提出で連続が 2 日以上あり、自己ベストを更新したなら new-best、それ以外は今日の連続日数。
 * 過去の結果や、履歴に残っていない答案では何も出さない（連続が 1 日目でも出す）。
 */
export function streakFeedback(
  inputs: readonly StudyStreakInput[],
  attemptId: string,
  options: StudyStreakOptions = {},
): StreakFeedback | null {
  const attempt = inputs.find((input) => input.id === attemptId);
  if (!attempt) return null;

  const timeZone = options.timeZone;
  const now = options.now ?? new Date();
  const today = dayNumberForDate(now, timeZone);
  const attemptDay = dayNumberForDate(new Date(attempt.submittedAt), timeZone);
  if (today === null || attemptDay === null || attemptDay !== today) return null;

  const current = computeStudyStreak(inputs, options);
  if (current.currentStreak < 1) return null;

  const before = computeStudyStreak(
    inputs.filter((input) => input.id !== attemptId),
    options,
  );
  if (current.currentStreak >= 2 && current.bestStreak > before.bestStreak) {
    return { kind: 'new-best', days: current.bestStreak };
  }
  return { kind: 'streak', days: current.currentStreak };
}
