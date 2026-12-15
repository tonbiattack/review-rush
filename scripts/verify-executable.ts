import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

interface QuestionFile {
  path: string;
  before: string;
  after: string;
}

interface Question {
  id: string;
  language: string;
  difficulty: string;
  title: { ja: string; en: string };
  files: QuestionFile[];
  findings: unknown[];
}

interface Patch {
  file: string;
  find: string;
  replace: string;
}

interface VerificationCase {
  questionId: string;
  language: string;
  kind: 'defect' | 'normal';
  description: string;
  harnessDir: string;
  entry?: string;
  mainClass?: string;
  dialect?: string;
  patch?: Patch[];
  mutation?: Patch[];
}

interface Manifest {
  version: number;
  description: string;
  cases: VerificationCase[];
}

interface RunResult {
  ok: boolean;
  output: string;
}

function walkFiles(dir: string): string[] {
  const result: string[] = [];
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      result.push(...walkFiles(full));
    } else {
      result.push(full);
    }
  }
  return result;
}

function loadQuestions(): Map<string, Question> {
  const questions = new Map<string, Question>();
  const base = path.join(ROOT, 'src', 'content', 'questions');
  for (const file of walkFiles(base)) {
    if (!file.endsWith('.json')) continue;
    const question = JSON.parse(fs.readFileSync(file, 'utf8')) as Question;
    questions.set(question.id, question);
  }
  return questions;
}

function writeFileInside(dir: string, relativePath: string, content: string): void {
  const target = path.join(dir, relativePath);
  if (!target.startsWith(dir + path.sep)) {
    throw new Error(`Refusing to write outside the sandbox: ${relativePath}`);
  }
  fs.mkdirSync(path.dirname(target), { recursive: true });
  fs.writeFileSync(target, content);
}

function copyHarness(harnessDir: string, targetDir: string, javaCode?: string): void {
  const source = path.join(ROOT, harnessDir);
  for (const file of walkFiles(source)) {
    const relative = path.relative(source, file);
    let content = fs.readFileSync(file, 'utf8');
    // Windows のチェックアウトでは CRLF になるため、マニフェストの LF 前提のパッチと
    // 食い違わないようハーネスを LF に正規化する。
    content = content.replace(/\r\n/g, '\n');
    if (javaCode !== undefined && content.includes('{{CODE}}')) {
      content = content.replace('{{CODE}}', javaCode);
    }
    writeFileInside(targetDir, relative, content);
  }
}

function applyPatches(dir: string, patches: Patch[], label: string): void {
  for (const patch of patches) {
    const file = path.join(dir, patch.file);
    const content = fs.readFileSync(file, 'utf8');
    const occurrences = content.split(patch.find).length - 1;
    if (occurrences !== 1) {
      throw new Error(`${label}: expected exactly one match in ${patch.file}, found ${occurrences}`);
    }
    fs.writeFileSync(file, content.replace(patch.find, patch.replace));
  }
}

function spawn(command: string, args: string[], cwd: string, extraEnv: Record<string, string> = {}): RunResult {
  const result = spawnSync(command, args, {
    cwd,
    encoding: 'utf8',
    timeout: 120_000,
    maxBuffer: 10 * 1024 * 1024,
    env: { ...process.env, ...extraEnv },
  });
  const output = `${result.stdout ?? ''}${result.stderr ?? ''}`.trim();
  if (result.error) {
    return { ok: false, output: `${output}\n${result.error.message}`.trim() };
  }
  return { ok: result.status === 0, output };
}

function pythonCommand(): string {
  if (process.env.PYTHON) return process.env.PYTHON;
  return process.platform === 'win32' ? 'python' : 'python3';
}

function runCase(verificationCase: VerificationCase, question: Question): RunResult {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), `review-rush-${verificationCase.questionId}-`));
  try {
    if (verificationCase.language === 'java') {
      if (question.files.length !== 1) {
        throw new Error(`${verificationCase.questionId}: Java cases expect exactly one source file`);
      }
      copyHarness(verificationCase.harnessDir, dir, question.files[0].after);
    } else {
      for (const file of question.files) {
        writeFileInside(dir, file.path, file.after);
      }
      copyHarness(verificationCase.harnessDir, dir);
    }

    if (verificationCase.patch) {
      applyPatches(dir, verificationCase.patch, `${verificationCase.questionId} fixed`);
    }
    if (verificationCase.mutation) {
      applyPatches(dir, verificationCase.mutation, `${verificationCase.questionId} mutation`);
    }

    switch (verificationCase.language) {
      case 'go': {
        writeFileInside(dir, 'go.mod', 'module execverify\n\ngo 1.22\n');
        return spawn('go', ['test', './...'], dir, {
          GOPROXY: 'off',
          GOSUMDB: 'off',
          GOTOOLCHAIN: 'local',
          CGO_ENABLED: '0',
          GOFLAGS: '-mod=mod',
        });
      }
      case 'typescript': {
        const tsxCli = path.join(ROOT, 'node_modules', 'tsx', 'dist', 'cli.mjs');
        if (!verificationCase.entry) throw new Error(`${verificationCase.questionId}: entry is required`);
        return spawn(process.execPath, [tsxCli, verificationCase.entry], dir);
      }
      case 'python':
      case 'sql': {
        if (!verificationCase.entry) throw new Error(`${verificationCase.questionId}: entry is required`);
        return spawn(pythonCommand(), ['-B', verificationCase.entry], dir, { PYTHONDONTWRITEBYTECODE: '1' });
      }
      case 'java': {
        if (!verificationCase.mainClass) throw new Error(`${verificationCase.questionId}: mainClass is required`);
        const sources = walkFiles(dir).filter((file) => file.endsWith('.java'));
        const compile = spawn('javac', ['-encoding', 'UTF-8', '-d', 'out', ...sources], dir);
        if (!compile.ok) return compile;
        return spawn('java', ['-cp', 'out', verificationCase.mainClass], dir);
      }
      default:
        throw new Error(`${verificationCase.questionId}: unsupported language ${verificationCase.language}`);
    }
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
}

function main(): void {
  const manifestPath = path.join(ROOT, 'verification', 'execution.json');
  const manifest = JSON.parse(fs.readFileSync(manifestPath, 'utf8')) as Manifest;
  const questions = loadQuestions();
  const args = process.argv.slice(2);
  const caseFilterIndex = args.indexOf('--case');
  const caseFilter = caseFilterIndex >= 0 ? args[caseFilterIndex + 1] : undefined;

  let failures = 0;
  let executedVariants = 0;
  for (const verificationCase of manifest.cases) {
    if (caseFilter && verificationCase.questionId !== caseFilter) continue;
    const question = questions.get(verificationCase.questionId);
    if (!question) {
      console.error(`✗ ${verificationCase.questionId}: question not found`);
      failures += 1;
      continue;
    }
    if (question.language !== verificationCase.language) {
      console.error(
        `✗ ${verificationCase.questionId}: manifest language ${verificationCase.language} != question language ${question.language}`,
      );
      failures += 1;
      continue;
    }
    const isNormal = question.findings.length === 0;
    if (isNormal !== (verificationCase.kind === 'normal')) {
      console.error(`✗ ${verificationCase.questionId}: manifest kind does not match the question's findings`);
      failures += 1;
      continue;
    }

    const variants: Array<{ label: string; expectPass: boolean }> =
      verificationCase.kind === 'normal'
        ? [{ label: 'after', expectPass: true }]
        : verificationCase.mutation
          ? [
              { label: 'after', expectPass: false },
              { label: 'fixed', expectPass: true },
              { label: 'mutation', expectPass: false },
            ]
          : [
              { label: 'after', expectPass: false },
              { label: 'fixed', expectPass: true },
            ];

    for (const variant of variants) {
      executedVariants += 1;
      let result: RunResult;
      try {
        result = runCase(
          {
            ...verificationCase,
            patch: variant.label === 'after' ? undefined : verificationCase.patch,
            mutation: variant.label === 'mutation' ? verificationCase.mutation : undefined,
          },
          question,
        );
      } catch (error) {
        console.error(`✗ ${verificationCase.questionId} ${variant.label}: ${(error as Error).message}`);
        failures += 1;
        continue;
      }

      const matched = result.ok === variant.expectPass;
      const expectation = variant.expectPass ? 'pass' : 'fail';
      if (matched) {
        console.log(`✓ ${verificationCase.questionId} ${variant.label} (${variant.expectPass ? 'passed' : 'failed'} as expected)`);
      } else {
        console.log(`✗ ${verificationCase.questionId} ${variant.label}: expected ${expectation}`);
        console.log(result.output.split('\n').slice(-30).join('\n'));
        failures += 1;
      }
    }
  }

  console.log(`\nExecuted ${executedVariants} variant(s) across ${manifest.cases.length} case(s); failures: ${failures}`);
  if (failures > 0) process.exit(1);
}

main();
