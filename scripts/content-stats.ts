import { readdirSync, readFileSync, existsSync } from 'node:fs';
import { join } from 'node:path';
import type { Question } from '../src/domain/types.ts';

const root = 'src/content/questions';

function collect(dir: string): string[] {
  if (!existsSync(dir)) return [];
  return readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    const full = join(dir, entry.name);
    if (entry.isDirectory()) return collect(full);
    return entry.name.endsWith('.json') ? [full] : [];
  });
}

const questions: Question[] = collect(root).map((file) =>
  JSON.parse(readFileSync(file, 'utf8')) as Question,
);

function countBy<T extends string>(values: T[]): Array<[T, number]> {
  const map = new Map<T, number>();
  for (const value of values) map.set(value, (map.get(value) ?? 0) + 1);
  return [...map.entries()].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]));
}

console.log(`問題数: ${questions.length}`);
console.log('\n言語:');
for (const [language, count] of countBy(questions.map((q) => q.language))) {
  const normalCount = questions.filter(
    (q) => q.language === language && q.findings.length === 0,
  ).length;
  const percent = Math.round((normalCount / count) * 100);
  console.log(
    `  ${language.padEnd(12)} ${String(count).padStart(3)} 問   正常例 ${String(normalCount).padStart(3)} (${String(percent).padStart(3)}%)`,
  );
}
console.log('\n難易度:');
for (const [difficulty, count] of countBy(questions.map((q) => q.difficulty))) {
  console.log(`  ${difficulty.padEnd(12)} ${count}`);
}
console.log('\n分類（指摘数）:');
for (const [category, count] of countBy(questions.flatMap((q) => q.findings.map((f) => f.category)))) {
  console.log(`  ${category.padEnd(20)} ${count}`);
}
console.log('\n重大度（指摘数）:');
for (const [severity, count] of countBy(questions.flatMap((q) => q.findings.map((f) => f.severity)))) {
  console.log(`  ${severity.padEnd(12)} ${count}`);
}
const clean = questions.filter((q) => q.findings.length === 0).length;
console.log(
  `\n正常コード: ${clean} / ${questions.length} (${questions.length ? Math.round((clean / questions.length) * 100) : 0}%)`,
);
