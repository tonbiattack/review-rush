import { ATTEMPT_SCHEMA_VERSION, type Attempt, type ExamSession } from '../domain/types';

/**
 * LocalStorage の読み書き。キーはスキーマ版を含む。
 * 壊れたデータは消さずに退避キーへ移し、初期値で復旧する。
 * 保存領域が無い・書き込めない環境でもアプリは動く（メモリに退避）。
 */

export class StorageFullError extends Error {
  constructor() {
    super('storage full');
    this.name = 'StorageFullError';
  }
}

export class ImportError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'ImportError';
  }
}

export type ThemePreference = 'light' | 'dark' | 'system';

export interface Settings {
  theme: ThemePreference;
  /** 履歴に学習の継続（ストリーク）を表示するか。未設定の旧データは表示として読む。 */
  showStreak: boolean;
}

const KEYS = {
  attempts: 'rr:attempts:v1',
  settings: 'rr:settings:v1',
  exam: 'rr:exam:v1',
} as const;

const DEFAULT_SETTINGS: Settings = { theme: 'system', showStreak: true };

const memory = new Map<string, string>();
const notices: string[] = [];

function backing(): Pick<Storage, 'getItem' | 'setItem' | 'removeItem'> {
  try {
    const probe = '__rr_probe__';
    window.localStorage.setItem(probe, '1');
    window.localStorage.removeItem(probe);
    return window.localStorage;
  } catch {
    return {
      getItem: (key) => memory.get(key) ?? null,
      setItem: (key, value) => {
        memory.set(key, value);
      },
      removeItem: (key) => {
        memory.delete(key);
      },
    };
  }
}

function isQuotaError(error: unknown): boolean {
  return (
    error instanceof DOMException &&
    (error.name === 'QuotaExceededError' || error.name === 'NS_ERROR_DOM_QUOTA_REACHED')
  );
}

function write(key: string, value: string): void {
  try {
    backing().setItem(key, value);
  } catch (error) {
    if (isQuotaError(error)) throw new StorageFullError();
    // 書けない環境でも操作は継続する。
  }
}

function quarantine(key: string, raw: string): void {
  notices.push(key);
  try {
    backing().setItem(`${key}:corrupt:${Date.now()}`, raw);
  } catch {
    // 退避できなくても続行する。
  }
}

function readRaw(key: string): string | null {
  try {
    return backing().getItem(key);
  } catch {
    return null;
  }
}

function readJson<T>(key: string, fallback: T, isValid: (value: unknown) => value is T): T {
  const raw = readRaw(key);
  if (raw === null) return fallback;
  try {
    const parsed: unknown = JSON.parse(raw);
    if (!isValid(parsed)) {
      quarantine(key, raw);
      return fallback;
    }
    return parsed;
  } catch {
    quarantine(key, raw);
    return fallback;
  }
}

/** 起動時に一度だけ取り出す。壊れたキーの一覧（表示用）。 */
export function drainStorageNotices(): string[] {
  const copy = [...notices];
  notices.length = 0;
  return copy;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null;
}

function isAttempt(value: unknown): value is Attempt {
  if (!isRecord(value)) return false;
  return (
    typeof value.id === 'string' &&
    typeof value.score === 'number' &&
    typeof value.submittedAt === 'string' &&
    typeof value.mode === 'string' &&
    Array.isArray(value.questions) &&
    Array.isArray(value.results) &&
    value.results.every(
      (result) =>
        isRecord(result) &&
        typeof result.questionId === 'string' &&
        isRecord(result.answer) &&
        Array.isArray(result.answer.findings) &&
        isRecord(result.score),
    )
  );
}

function isAttemptList(value: unknown): value is Attempt[] {
  return Array.isArray(value) && value.every(isAttempt);
}

function sortNewestFirst(attempts: Attempt[]): Attempt[] {
  return [...attempts].sort((a, b) => b.submittedAt.localeCompare(a.submittedAt));
}

/** 旧履歴（schemaVersion 1）を書き換えずにそのまま読めるように、欠けた版だけ補う。 */
const LEGACY_SCHEMA_VERSION = 1;
const LEGACY_SCORING_VERSION = '1.0.0';

function normalizeAttempt(attempt: Attempt, fallbackSchemaVersion: number): Attempt {
  const raw = attempt as Attempt & { schemaVersion?: unknown; scoringVersion?: unknown };
  return {
    ...attempt,
    schemaVersion:
      typeof raw.schemaVersion === 'number' ? raw.schemaVersion : fallbackSchemaVersion,
    scoringVersion:
      typeof raw.scoringVersion === 'string' ? raw.scoringVersion : LEGACY_SCORING_VERSION,
  };
}

export function loadAttempts(): Attempt[] {
  const stored = readJson<Attempt[]>(KEYS.attempts, [], isAttemptList);
  return sortNewestFirst(stored.map((attempt) => normalizeAttempt(attempt, LEGACY_SCHEMA_VERSION)));
}

export function storeAttempts(attempts: Attempt[]): void {
  write(KEYS.attempts, JSON.stringify(sortNewestFirst(attempts)));
}

export function addAttempt(attempt: Attempt): Attempt[] {
  const attempts = loadAttempts().filter((existing) => existing.id !== attempt.id);
  attempts.push(attempt);
  const sorted = sortNewestFirst(attempts);
  storeAttempts(sorted);
  return sorted;
}

export function deleteAttempt(id: string): Attempt[] {
  const attempts = loadAttempts().filter((attempt) => attempt.id !== id);
  storeAttempts(attempts);
  return attempts;
}

export function clearAttempts(): void {
  write(KEYS.attempts, JSON.stringify([]));
}

/** 取り込んだ答案を既存の履歴へマージする。同じ ID は取り込み側で置き換える。 */
export function mergeAttempts(existing: Attempt[], incoming: Attempt[]): Attempt[] {
  const byId = new Map(existing.map((attempt) => [attempt.id, attempt]));
  for (const attempt of incoming) byId.set(attempt.id, attempt);
  return sortNewestFirst([...byId.values()]);
}

function isExamSession(value: unknown): value is ExamSession {
  if (!isRecord(value)) return false;
  return (
    typeof value.id === 'string' &&
    typeof value.startedAt === 'string' &&
    typeof value.expiresAt === 'string' &&
    typeof value.current === 'number' &&
    typeof value.submitted === 'boolean' &&
    isRecord(value.config) &&
    Array.isArray(value.questions) &&
    Array.isArray(value.answers)
  );
}

export function loadExamSession(): ExamSession | null {
  return readJson<ExamSession | null>(KEYS.exam, null, (value): value is ExamSession => isExamSession(value));
}

export function saveExamSession(session: ExamSession): void {
  write(KEYS.exam, JSON.stringify(session));
}

export function clearExamSession(): void {
  write(KEYS.exam, JSON.stringify(null));
}

function isSettings(value: unknown): value is Settings {
  if (!isRecord(value)) return false;
  if (value.theme !== 'light' && value.theme !== 'dark' && value.theme !== 'system') return false;
  return value.showStreak === undefined || typeof value.showStreak === 'boolean';
}

export function loadSettings(): Settings {
  const stored = readJson<Settings>(KEYS.settings, DEFAULT_SETTINGS, isSettings);
  // 旧設定（テーマだけ）はこちらの既定値を補って返す。生データは書き換えない。
  return { theme: stored.theme, showStreak: stored.showStreak ?? true };
}

export function saveSettings(settings: Settings): void {
  write(KEYS.settings, JSON.stringify(settings));
}

export interface AttemptExport {
  format: 'review-rush-history';
  schemaVersion: number;
  exportedAt: string;
  attempts: Attempt[];
}

export function serializeAttempts(attempts: Attempt[]): string {
  const payload: AttemptExport = {
    format: 'review-rush-history',
    schemaVersion: ATTEMPT_SCHEMA_VERSION,
    exportedAt: new Date().toISOString(),
    attempts,
  };
  return JSON.stringify(payload, null, 2);
}

/** インポートした JSON から答案を取り出す。形式が違えば ImportError。 */
export function parseAttemptsFile(text: string): Attempt[] {
  let parsed: unknown;
  try {
    parsed = JSON.parse(text);
  } catch {
    throw new ImportError('invalid json');
  }
  const candidates: unknown = Array.isArray(parsed)
    ? parsed
    : isRecord(parsed) && Array.isArray(parsed.attempts)
      ? parsed.attempts
      : null;
  if (candidates === null || !isAttemptList(candidates)) {
    throw new ImportError('invalid attempts');
  }
  const payloadSchemaVersion =
    isRecord(parsed) && typeof parsed.schemaVersion === 'number' ? parsed.schemaVersion : LEGACY_SCHEMA_VERSION;
  // 取り込んだ答案の schemaVersion / scoringVersion は保存時の値を保持する（旧履歴も同じ形で表示できる）。
  return candidates.map((attempt) => normalizeAttempt(attempt, payloadSchemaVersion));
}
