import { createContext, useContext, useMemo, useState, type ReactNode } from 'react';
import { translate, type Lang, type TranslationKey } from './dictionary';

interface I18nValue {
  lang: Lang;
  setLang: (lang: Lang) => void;
  toggleLang: () => void;
  t: (key: TranslationKey, params?: Record<string, string | number>) => string;
}

const I18nContext = createContext<I18nValue | null>(null);

const STORAGE_KEY = 'rr:lang:v1';

function readInitialLang(): Lang {
  try {
    const stored = window.localStorage.getItem(STORAGE_KEY);
    if (stored === 'ja' || stored === 'en') return stored;
    return navigator.language.toLowerCase().startsWith('ja') ? 'ja' : 'en';
  } catch {
    return 'ja';
  }
}

export function I18nProvider({ children }: { children: ReactNode }) {
  const [lang, setLangState] = useState<Lang>(readInitialLang);

  const value = useMemo<I18nValue>(() => {
    const setLang = (next: Lang) => {
      setLangState(next);
      try {
        window.localStorage.setItem(STORAGE_KEY, next);
      } catch {
        // 保存できなくても表示言語は切り替える。
      }
      document.documentElement.lang = next;
    };
    return {
      lang,
      setLang,
      toggleLang: () => setLang(lang === 'ja' ? 'en' : 'ja'),
      t: (key, params) => translate(lang, key, params),
    };
  }, [lang]);

  return <I18nContext.Provider value={value}>{children}</I18nContext.Provider>;
}

export function useI18n(): I18nValue {
  const value = useContext(I18nContext);
  if (!value) throw new Error('I18nProvider の外で useI18n が呼ばれた');
  return value;
}
