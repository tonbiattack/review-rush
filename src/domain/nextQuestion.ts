export interface NextQuestionQuestionLike {
  id: string;
}

export interface NextQuestionAttemptLike {
  results: readonly { questionId: string }[];
}

/**
 * 練習で「次の問題へ」を押したときに出す問題を選ぶ。
 * まだ回答していない問題を優先し、すべて回答済みなら現在以外からランダムに選ぶ。
 */
export function pickNextQuestionId(
  currentId: string,
  questions: readonly NextQuestionQuestionLike[],
  attempts: readonly NextQuestionAttemptLike[],
  random: () => number = Math.random,
): string | null {
  const answered = new Set<string>();
  for (const attempt of attempts) {
    for (const result of attempt.results) {
      answered.add(result.questionId);
    }
  }

  const others = questions.filter((question) => question.id !== currentId);
  const unanswered = others.filter((question) => !answered.has(question.id));
  const pool = unanswered.length > 0 ? unanswered : others;
  if (pool.length === 0) return null;

  const raw = Math.floor(random() * pool.length);
  const index = Math.min(pool.length - 1, Math.max(0, raw));
  return pool[index].id;
}
