import type { ThemePreference } from '../lib/storage';

const QUERY = '(prefers-color-scheme: dark)';

export function resolveTheme(preference: ThemePreference): 'light' | 'dark' {
  if (preference !== 'system') return preference;
  try {
    return window.matchMedia(QUERY).matches ? 'dark' : 'light';
  } catch {
    return 'light';
  }
}

export function applyTheme(preference: ThemePreference): void {
  document.documentElement.dataset.theme = resolveTheme(preference);
}

/** system 選択中だけ OS の変更へ追従する。戻り値は解除関数。 */
export function watchSystemTheme(preference: ThemePreference, onChange: () => void): () => void {
  if (preference !== 'system') return () => {};
  let media: MediaQueryList;
  try {
    media = window.matchMedia(QUERY);
  } catch {
    return () => {};
  }
  media.addEventListener('change', onChange);
  return () => media.removeEventListener('change', onChange);
}
