import type { Question } from '../domain/types';

/**
 * 教材の読み込み。Vite の import.meta.glob で JSON を静的に取り込む。
 * 追加した JSON はビルド時に自動で含まれる（手動登録は不要）。
 */
const modules = import.meta.glob<{ default: Question }>('./questions/**/*.json', {
  eager: true,
});

export const questions: Question[] = Object.values(modules)
  .map((mod) => mod.default)
  .sort((a, b) => a.id.localeCompare(b.id));

const byId = new Map(questions.map((q) => [q.id, q]));

export function getQuestion(id: string): Question | undefined {
  return byId.get(id);
}

export const categoryCounts: Record<string, number> = questions.reduce<Record<string, number>>(
  (acc, question) => {
    for (const finding of question.findings) {
      acc[finding.category] = (acc[finding.category] ?? 0) + 1;
    }
    return acc;
  },
  {},
);
