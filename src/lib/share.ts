import { computeDiagnostics } from '../domain/scoring';
import type { Attempt, Question } from '../domain/types';
import { type Lang, type TranslationKey, translate } from '../i18n/dictionary';

/** 公開サイトのルート URL（末尾スラッシュ付き）。 */
export const SITE_URL = 'https://tonbiattack.github.io/review-rush/';

const HASHTAG = '#ReviewRush';

/**
 * 問題共有用の URL。問題 ID だけを含み、正解や履歴は含めない。
 * ビルド時に同じパスの静的 HTML（OGP 付き）を生成しており、アプリ側へリダイレクトする。
 */
export function questionShareUrl(questionId: string): string {
  return `${SITE_URL}q/${encodeURIComponent(questionId)}/`;
}

type ShareQuestion = Pick<Question, 'id' | 'title'>;

/** 問題共有用の文言。回答内容は含めない。 */
export function questionShareText(question: ShareQuestion, lang: Lang): string {
  return [
    translate(lang, 'share.questionHeadline'),
    question.title[lang],
    questionShareUrl(question.id),
    HASHTAG,
  ].join('\n');
}

function categoryLabel(category: string, lang: Lang): string {
  return translate(lang, `category.${category}` as TranslationKey);
}

/**
 * 結果共有用の要約。スコア・モード・分野別診断だけを含み、回答内容や学習履歴は含めない。
 */
export function attemptShareText(attempt: Attempt, lang: Lang): string {
  const modeLabel = translate(lang, `review.${attempt.mode}` as TranslationKey);
  const lines = [
    translate(lang, 'share.resultHeadline'),
    translate(lang, 'share.resultScore', { score: attempt.score, mode: modeLabel }),
  ];

  const ranked = computeDiagnostics([attempt])
    .categories.filter((stat): stat is typeof stat & { rate: number } => stat.rate !== null)
    .sort((a, b) => b.rate - a.rate);

  if (ranked.length === 1) {
    lines.push(
      translate(lang, 'share.focus', {
        category: categoryLabel(ranked[0].category, lang),
        rate: Math.round(ranked[0].rate * 100),
      }),
    );
  } else if (ranked.length >= 2) {
    const best = ranked[0];
    const worst = ranked[ranked.length - 1];
    lines.push(
      translate(lang, 'share.best', {
        category: categoryLabel(best.category, lang),
        rate: Math.round(best.rate * 100),
      }),
      translate(lang, 'share.weak', {
        category: categoryLabel(worst.category, lang),
        rate: Math.round(worst.rate * 100),
      }),
    );
  }

  lines.push(SITE_URL, HASHTAG);
  return lines.join('\n');
}
