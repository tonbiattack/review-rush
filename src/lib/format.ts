import type { Lang } from '../i18n/dictionary';

/** ミリ秒を mm:ss（1 時間以上は h:mm:ss）へ。 */
export function formatDuration(ms: number): string {
  const totalSeconds = Math.max(0, Math.floor(ms / 1000));
  const hours = Math.floor(totalSeconds / 3600);
  const minutes = Math.floor((totalSeconds % 3600) / 60);
  const seconds = totalSeconds % 60;
  const pad = (value: number) => String(value).padStart(2, '0');
  return hours > 0 ? `${hours}:${pad(minutes)}:${pad(seconds)}` : `${minutes}:${pad(seconds)}`;
}

export function formatDateTime(iso: string, lang: Lang): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return iso;
  return new Intl.DateTimeFormat(lang === 'ja' ? 'ja-JP' : 'en-US', {
    dateStyle: 'medium',
    timeStyle: 'short',
  }).format(date);
}

export function formatPercent(rate: number | null): string | null {
  if (rate === null) return null;
  return `${Math.round(rate * 100)}%`;
}

export function formatScore(score: number): string {
  return Number.isInteger(score) ? String(score) : score.toFixed(1);
}

export function formatAnchorLabel(
  anchor: { fileId: string; side: 'old' | 'new' | 'file'; start?: number; end?: number },
  filePath: string,
  wholeFileLabel: string,
  lang: Lang = 'ja',
): string {
  if (anchor.side === 'file') return `${filePath} · ${wholeFileLabel}`;
  const sideLabel = anchor.side === 'old' ? (lang === 'ja' ? '旧' : 'old') : lang === 'ja' ? '新' : 'new';
  const start = anchor.start ?? 0;
  const end = anchor.end ?? start;
  const range = start === end ? `${start}` : `${start}–${end}`;
  return `${filePath} ${sideLabel} ${range}`;
}
