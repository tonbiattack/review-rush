import { useEffect, useRef, useState } from 'react';
import { useI18n } from '../i18n/I18nProvider';

interface ShareBoxProps {
  /** 見出し（例: この問題を共有）。 */
  title: string;
  /** 補足（回答内容は含まれない旨など）。 */
  hint: string;
  /** 共有文。改行を含む。 */
  text: string;
}

async function copyToClipboard(text: string): Promise<boolean> {
  try {
    if (navigator.clipboard?.writeText) {
      await navigator.clipboard.writeText(text);
      return true;
    }
  } catch {
    // 権限がない環境では下のフォールバックへ
  }
  try {
    const area = document.createElement('textarea');
    area.value = text;
    area.setAttribute('readonly', '');
    area.style.position = 'fixed';
    area.style.top = '0';
    area.style.opacity = '0';
    document.body.appendChild(area);
    area.select();
    const ok = document.execCommand('copy');
    document.body.removeChild(area);
    return ok;
  } catch {
    return false;
  }
}

/** 問題・結果を X で共有するための小さなパネル。 */
export function ShareBox({ title, hint, text }: ShareBoxProps) {
  const { t } = useI18n();
  const [copied, setCopied] = useState(false);
  const timer = useRef<number | null>(null);

  useEffect(
    () => () => {
      if (timer.current !== null) window.clearTimeout(timer.current);
    },
    [],
  );

  const xHref = `https://twitter.com/intent/tweet?text=${encodeURIComponent(text)}`;

  async function handleCopy() {
    const ok = await copyToClipboard(text);
    if (!ok) return;
    setCopied(true);
    if (timer.current !== null) window.clearTimeout(timer.current);
    timer.current = window.setTimeout(() => setCopied(false), 2000);
  }

  return (
    <section className="share-box" aria-label={title}>
      <h2 className="share-box__title">{title}</h2>
      <p className="share-box__hint muted small">{hint}</p>
      <p className="share-box__preview">{text}</p>
      <div className="share-box__actions">
        <a
          className="button button--primary button--sm"
          href={xHref}
          target="_blank"
          rel="noreferrer noopener"
        >
          {t('share.x')}
        </a>
        <button type="button" className="button button--sm" onClick={() => void handleCopy()}>
          {copied ? t('share.copied') : t('share.copy')}
        </button>
      </div>
      <span className="sr-only" role="status">
        {copied ? t('share.copied') : ''}
      </span>
    </section>
  );
}
