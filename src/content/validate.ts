import Ajv2020, { type ErrorObject } from 'ajv/dist/2020.js';
import questionSchema from './schema/question.schema.json';
import { isAnchorValid } from '../domain/anchors';
import { scoreQuestion } from '../domain/scoring';
import {
  CATEGORIES,
  type Anchor,
  type Answer,
  type AnswerFinding,
  type Category,
  type Question,
} from '../domain/types';

export type IssueLevel = 'error' | 'warning';

export interface ValidationIssue {
  level: IssueLevel;
  code: string;
  questionId: string | null;
  message: string;
}

const ajv = new Ajv2020({ allErrors: true, strict: false });
const validateSchema = ajv.compile(questionSchema);

function issue(
  level: IssueLevel,
  code: string,
  questionId: string | null,
  message: string,
): ValidationIssue {
  return { level, code, questionId, message };
}

function formatAjvError(error: ErrorObject): string {
  const path = error.instancePath || '/';
  return `${path} ${error.message ?? 'invalid'}`;
}

/** 選択肢の文言から正解が判別できる表現（回答 UI の漏洩防止）。 */
const LEAKY_OPTION_TEXT =
  /正解|正しい答え|明確な答え|明らかに正しい|correct answer|the answer is|obviously correct|clearly correct/i;

/** タイトルだけで欠陥や正常例が判別できる表現（難易度・ヒントの漏洩防止）。 */
const LEAKY_TITLE =
  /正常例|clean example|正解|correct answer|バグ|脆弱|インジェクション|injection|xss|ssrf|N\+1|デッドロック|deadlock|panic|リーク|leak|漏れ|競合|レース|race|未確認|確認せず|できていない|されていない|していない|誤り|欠陥|問題がある|を使っている|で比較|比較している|の無い|のない|しない|し忘れ|無条件|握りつぶし|任意の|無制限|無検証|未検証|未使用|不要な|壊れ|落ちる|消える|増える|残る|固定 sleep|偽タイマー|\bbug\b|\bmissing\b|\bwithout\b|\bnever\b|\bunchecked\b|\bunsafe\b|\binsecure\b|\bslow\b|\bbroken\b|\bwrong\b|\bincorrect\b|\bunbounded\b|\bmutable\b|\bshared\b|\bmutable\b|\bswallow/i;

/** タグだけで欠陥や正常例が判別できる語（カテゴリ・難易度のヒントの漏洩防止）。 */
const LEAKY_TAG =
  /(^|[-_])(normal|clean|ok|valid|invalid|bug|buggy|correct|wrong|good|bad|safe|unsafe|secure|insecure|leak|leaks|race|deadlock|panic|injection|xss|ssrf|n\+1|mutable|unchecked|flaky|anti-pattern|thread-safety)([-_]|$)/i;

/** 選択肢 ID が正解・欠陥を示す語を含んでいないか。 */
const LEAKY_OPTION_ID =
  /(^|[-_])(correct|right|answer|wrong|best|good|valid|invalid|unsafe|insecure|bug|buggy|leak)([-_]|$)/i;

function checkAcceptedIds(
  issues: ValidationIssue[],
  id: string,
  findingId: string,
  label: 'acceptedReasonIds' | 'acceptedFixIds',
  accepted: string[] | undefined,
  optionIds: string[],
  correctId: string,
): void {
  if (!accepted) return;
  const prefix = label === 'acceptedReasonIds' ? 'accepted-reason' : 'accepted-fix';
  if (accepted.length === 0) {
    issues.push(issue('error', `${prefix}-empty`, id, `${findingId}: ${label} が空`));
    return;
  }
  if (!accepted.includes(correctId)) {
    issues.push(
      issue('error', `${prefix}-missing-correct`, id, `${findingId}: ${label} に正解 ${correctId} が含まれていない`),
    );
  }
  const seen = new Set<string>();
  for (const acceptedId of accepted) {
    if (seen.has(acceptedId)) {
      issues.push(issue('error', `${prefix}-duplicate`, id, `${findingId}: ${label} の ${acceptedId} が重複`));
    }
    seen.add(acceptedId);
    if (!optionIds.includes(acceptedId)) {
      issues.push(
        issue('error', `${prefix}-unknown`, id, `${findingId}: ${label} の ${acceptedId} が選択肢にない`),
      );
    }
  }
}

function normalizeText(text: string): string {
  return text.trim().replace(/\s+/g, ' ').toLowerCase();
}

function normalizeCode(text: string): string {
  return text.replace(/\r\n/g, '\n').trim();
}

/** 1 問の意味的な検証（スキーマでは表せない条件）。 */
export function validateQuestionSemantics(question: Question): ValidationIssue[] {
  const issues: ValidationIssue[] = [];
  const id = question.id;

  // ファイル
  const fileIds = new Set<string>();
  const paths = new Set<string>();
  for (const file of question.files) {
    if (fileIds.has(file.id)) issues.push(issue('error', 'duplicate-file-id', id, `file id が重複: ${file.id}`));
    fileIds.add(file.id);
    if (paths.has(file.path)) issues.push(issue('error', 'duplicate-file-path', id, `path が重複: ${file.path}`));
    paths.add(file.path);
    if (file.before.trim() === '' && file.after.trim() === '') {
      issues.push(issue('error', 'empty-file', id, `ファイルが空: ${file.path}`));
    }
  }
  if (!question.files.some((f) => f.language === question.language)) {
    issues.push(
      issue('warning', 'language-mismatch', id, `問題言語 ${question.language} のファイルがない`),
    );
  }

  // タイトル・タグのヒント漏洩
  if (LEAKY_TITLE.test(question.title.ja) || LEAKY_TITLE.test(question.title.en)) {
    issues.push(
      issue('error', 'leaky-title', id, `タイトルが欠陥や正常例を示している: ${question.title.ja} / ${question.title.en}`),
    );
  }
  for (const tag of question.tags) {
    if (LEAKY_TAG.test(tag)) {
      issues.push(issue('error', 'leaky-tag', id, `タグが欠陥や正常例を示している: ${tag}`));
    }
  }

  // 指摘
  const findingIds = new Set<string>();
  const categories = new Set<Category>();
  const questionOptionOwners = new Map<string, string>();
  question.findings.forEach((finding) => {
    if (findingIds.has(finding.id)) {
      issues.push(issue('error', 'duplicate-finding-id', id, `finding id が重複: ${finding.id}`));
    }
    findingIds.add(finding.id);
    categories.add(finding.category);

    if (!finding.reasonOptions.some((o) => o.id === finding.correctReasonId)) {
      issues.push(
        issue('error', 'unknown-reason', id, `${finding.id}: correctReasonId ${finding.correctReasonId} が選択肢にない`),
      );
    }
    if (!finding.fixOptions.some((o) => o.id === finding.correctFixId)) {
      issues.push(
        issue('error', 'unknown-fix', id, `${finding.id}: correctFixId ${finding.correctFixId} が選択肢にない`),
      );
    }
    if (finding.acceptedSeverities) {
      if (!finding.acceptedSeverities.includes(finding.severity)) {
        issues.push(
          issue(
            'error',
            'accepted-severity-missing-correct',
            id,
            `${finding.id}: acceptedSeverities に重大度 ${finding.severity} が含まれていない`,
          ),
        );
      }
      const seenSeverities = new Set<string>();
      for (const severity of finding.acceptedSeverities) {
        if (seenSeverities.has(severity)) {
          issues.push(
            issue(
              'error',
              'accepted-severity-duplicate',
              id,
              `${finding.id}: acceptedSeverities の ${severity} が重複`,
            ),
          );
        }
        seenSeverities.add(severity);
      }
    }
    checkAcceptedIds(
      issues,
      id,
      finding.id,
      'acceptedReasonIds',
      finding.acceptedReasonIds,
      finding.reasonOptions.map((o) => o.id),
      finding.correctReasonId,
    );
    checkAcceptedIds(
      issues,
      id,
      finding.id,
      'acceptedFixIds',
      finding.acceptedFixIds,
      finding.fixOptions.map((o) => o.id),
      finding.correctFixId,
    );
    for (const [label, options] of [
      ['reasonOptions', finding.reasonOptions],
      ['fixOptions', finding.fixOptions],
    ] as const) {
      const seen = new Set<string>();
      const seenJa = new Map<string, string>();
      const seenEn = new Map<string, string>();
      for (const option of options) {
        if (seen.has(option.id)) {
          issues.push(
            issue('error', 'duplicate-option-id', id, `${finding.id}: ${label} の id が重複: ${option.id}`),
          );
        }
        seen.add(option.id);
        const ownerKey = `${label}:${option.id}`;
        const owner = questionOptionOwners.get(ownerKey);
        if (owner && owner !== finding.id) {
          issues.push(
            issue(
              'error',
              'duplicate-option-id-in-question',
              id,
              `${label} の id ${option.id} が ${owner} と重複（回答 UI の和集合で選択肢が潰れる）`,
            ),
          );
        } else if (!owner) {
          questionOptionOwners.set(ownerKey, finding.id);
        }
        if (LEAKY_OPTION_ID.test(option.id)) {
          issues.push(
            issue('error', 'leaky-option-id', id, `${finding.id}: ${label}.${option.id} が正解・欠陥を示す ID`),
          );
        }
        if (option.text.ja.trim() === '' || option.text.en.trim() === '') {
          issues.push(
            issue('error', 'empty-option-text', id, `${finding.id}: ${label}.${option.id} の文言が空`),
          );
        }
        const ja = normalizeText(option.text.ja);
        const en = normalizeText(option.text.en);
        if (seenJa.has(ja)) {
          issues.push(
            issue(
              'error',
              'duplicate-option-text',
              id,
              `${finding.id}: ${label}.${option.id} の ja が ${seenJa.get(ja)} と重複: "${option.text.ja}"`,
            ),
          );
        } else {
          seenJa.set(ja, option.id);
        }
        if (seenEn.has(en)) {
          issues.push(
            issue(
              'error',
              'duplicate-option-text',
              id,
              `${finding.id}: ${label}.${option.id} の en が ${seenEn.get(en)} と重複: "${option.text.en}"`,
            ),
          );
        } else {
          seenEn.set(en, option.id);
        }
        // 選択肢文言で正解を明示しない（「正解は〜」「correct answer」等）。
        if (LEAKY_OPTION_TEXT.test(option.text.ja) || LEAKY_OPTION_TEXT.test(option.text.en)) {
          issues.push(
            issue(
              'error',
              'leaky-option-text',
              id,
              `${finding.id}: ${label}.${option.id} が正解を明示している: "${option.text.ja}"`,
            ),
          );
        }
      }
    }

    for (const anchor of finding.anchors) {
      if (!isAnchorValid(anchor, question.files)) {
        issues.push(
          issue(
            'error',
            'invalid-anchor',
            id,
            `${finding.id}: アンカーが範囲外または不正 (${anchor.file}/${anchor.side}/${anchor.start ?? '-'}-${anchor.end ?? '-'})`,
          ),
        );
      }
    }

    if (finding.explanation.ja.trim() === '' || finding.explanation.en.trim() === '') {
      issues.push(issue('error', 'empty-explanation', id, `${finding.id}: explanation が空`));
    }

    if (!finding.references || finding.references.length === 0) {
      issues.push(
        issue('error', 'missing-references', id, `${finding.id}: references が 1 件もない（根拠に辿れない）`),
      );
    } else {
      const seenUrls = new Set<string>();
      for (const reference of finding.references) {
        if (!/^https:\/\//.test(reference.url)) {
          issues.push(
            issue('error', 'invalid-reference-url', id, `${finding.id}: 参照 URL が HTTPS でない: ${reference.url}`),
          );
        }
        if (reference.title.ja.trim() === '' || reference.title.en.trim() === '') {
          issues.push(
            issue('error', 'empty-reference-title', id, `${finding.id}: 参照のタイトルが空: ${reference.url}`),
          );
        }
        if (seenUrls.has(reference.url)) {
          issues.push(
            issue('error', 'duplicate-reference-url', id, `${finding.id}: 参照 URL が重複: ${reference.url}`),
          );
        }
        seenUrls.add(reference.url);
      }
    }
  });

  // 別解（誤指摘にしない許容指摘）
  if (question.acceptedFindings) {
    if (question.findings.length === 0) {
      issues.push(
        issue('error', 'accepted-finding-on-clean', id, '正常コードの問題に acceptedFindings は指定できない'),
      );
    }
    const acceptedIds = new Set<string>();
    for (const alternative of question.acceptedFindings) {
      if (acceptedIds.has(alternative.id)) {
        issues.push(
          issue('error', 'duplicate-accepted-finding-id', id, `acceptedFindings の id が重複: ${alternative.id}`),
        );
      }
      acceptedIds.add(alternative.id);
      if (alternative.categories.length === 0) {
        issues.push(
          issue('error', 'accepted-finding-empty-category', id, `${alternative.id}: categories が空`),
        );
      }
      if (!(alternative.weight > 0) || alternative.weight > 1) {
        issues.push(
          issue('error', 'accepted-finding-weight', id, `${alternative.id}: weight が (0, 1] の範囲外: ${alternative.weight}`),
        );
      }
      for (const anchor of alternative.anchors) {
        if (!isAnchorValid(anchor, question.files)) {
          issues.push(
            issue(
              'error',
              'invalid-anchor',
              id,
              `${alternative.id}: アンカーが範囲外または不正 (${anchor.file}/${anchor.side}/${anchor.start ?? '-'}-${anchor.end ?? '-'})`,
            ),
          );
        }
      }
      if (
        alternative.title.ja.trim() === '' ||
        alternative.title.en.trim() === '' ||
        alternative.note.ja.trim() === '' ||
        alternative.note.en.trim() === ''
      ) {
        issues.push(
          issue('error', 'empty-accepted-finding', id, `${alternative.id}: title/note に空がある`),
        );
      }
    }
  }

  // 正常コードの解説（指摘が無い理由）。正常問題でのみ許可する。
  if (question.cleanReview) {
    if (question.findings.length > 0) {
      issues.push(
        issue('error', 'clean-review-on-defect', id, '指摘がある問題に cleanReview は指定できない'),
      );
    }
    if (
      question.cleanReview.explanation.ja.trim() === '' ||
      question.cleanReview.explanation.en.trim() === ''
    ) {
      issues.push(issue('error', 'empty-clean-review', id, 'cleanReview.explanation が空'));
    }
    if (!question.cleanReview.references || question.cleanReview.references.length === 0) {
      issues.push(
        issue('error', 'missing-clean-references', id, 'cleanReview.references が 1 件もない（根拠に辿れない）'),
      );
    } else {
      const seenUrls = new Set<string>();
      for (const reference of question.cleanReview.references) {
        if (!/^https:\/\//.test(reference.url)) {
          issues.push(
            issue('error', 'invalid-clean-reference-url', id, `cleanReview の参照 URL が HTTPS でない: ${reference.url}`),
          );
        }
        if (reference.title.ja.trim() === '' || reference.title.en.trim() === '') {
          issues.push(
            issue('error', 'empty-clean-reference-title', id, `cleanReview の参照タイトルが空: ${reference.url}`),
          );
        }
        if (seenUrls.has(reference.url)) {
          issues.push(
            issue('error', 'duplicate-clean-reference-url', id, `cleanReview の参照 URL が重複: ${reference.url}`),
          );
        }
        seenUrls.add(reference.url);
      }
    }
  }

  // 出典（OSS・事故教材は出典とライセンスが必須）
  if (question.source.type !== 'original') {
    if (!question.source.url) {
      issues.push(issue('error', 'missing-source-url', id, 'original 以外は source.url が必須'));
    }
    if (!question.source.license) {
      issues.push(issue('error', 'missing-source-license', id, 'original 以外は source.license が必須'));
    }
    if (!question.source.attribution) {
      issues.push(issue('error', 'missing-attribution', id, 'original 以外は source.attribution が必須'));
    }
  }

  if (question.reviewStatus === 'draft') {
    issues.push(issue('error', 'draft-content', id, 'reviewStatus が draft の教材は公開できない'));
  }

  for (const text of [question.title, question.context, question.requirements]) {
    if (text.ja.trim() === '' || text.en.trim() === '') {
      issues.push(issue('error', 'empty-localized', id, 'title/context/requirements に空の言語がある'));
    }
  }

  // 翻訳の欠落検出（同一文言は翻訳漏れの疑い）
  for (const [label, text] of [
    ['title', question.title],
    ['context', question.context],
    ['requirements', question.requirements],
  ] as const) {
    const suspicious =
      text.ja === text.en && text.ja.length > 12 && /^[\x20-\x7E]+$/.test(text.ja);
    if (suspicious) {
      issues.push(issue('warning', `untranslated-${label}`, id, `${label} の en が ja と同一: ${text.ja}`));
    }
  }

  if (question.findings.length > 0 && categories.size === 0) {
    issues.push(issue('error', 'missing-category', id, '指摘に分類がない'));
  }

  return issues;
}

/** 全教材の集計条件。 */
export function validateCollection(
  questions: Question[],
  options: { minNormalRatio?: number } = {},
): ValidationIssue[] {
  const issues: ValidationIssue[] = [];
  const minNormalRatio = options.minNormalRatio ?? 0.2;

  const seen = new Map<string, number>();
  for (const question of questions) {
    const key = `${question.id}@${question.version}`;
    seen.set(key, (seen.get(key) ?? 0) + 1);
  }
  for (const [key, count] of seen) {
    if (count > 1) {
      issues.push(issue('error', 'duplicate-question', key, `問題が重複: ${key} x${count}`));
    }
  }
  const ids = new Set<string>();
  const titleJa = new Map<string, string>();
  const titleEn = new Map<string, string>();
  const contextJa = new Map<string, string>();
  const codeOwners = new Map<string, string>();
  for (const question of questions) {
    if (ids.has(question.id)) {
      issues.push(issue('error', 'duplicate-question-id', question.id, `id が複数バージョン存在: ${question.id}`));
    }
    ids.add(question.id);

    const ja = normalizeText(question.title.ja);
    if (titleJa.has(ja)) {
      issues.push(
        issue('error', 'duplicate-title', question.id, `title.ja が ${titleJa.get(ja)} と重複: ${question.title.ja}`),
      );
    } else {
      titleJa.set(ja, question.id);
    }
    const en = normalizeText(question.title.en);
    if (titleEn.has(en)) {
      issues.push(
        issue('error', 'duplicate-title', question.id, `title.en が ${titleEn.get(en)} と重複: ${question.title.en}`),
      );
    } else {
      titleEn.set(en, question.id);
    }

    const context = normalizeText(question.context.ja);
    if (contextJa.has(context)) {
      issues.push(
        issue(
          'warning',
          'duplicate-context',
          question.id,
          `context.ja が ${contextJa.get(context)} と重複: ${question.context.ja}`,
        ),
      );
    } else {
      contextJa.set(context, question.id);
    }

    const code = question.files.map((file) => normalizeCode(file.after || file.before)).join('\n---\n');
    if (codeOwners.has(code)) {
      issues.push(
        issue('warning', 'duplicate-code', question.id, `コードが ${codeOwners.get(code)} と完全に重複`),
      );
    } else {
      codeOwners.set(code, question.id);
    }
  }

  if (questions.length === 0) {
    issues.push(issue('error', 'no-questions', null, '教材が 1 問もない'));
    return issues;
  }

  const normal = questions.filter((q) => q.findings.length === 0).length;
  const ratio = normal / questions.length;
  if (ratio < minNormalRatio) {
    issues.push(
      issue(
        'error',
        'normal-ratio',
        null,
        `正常コード（欠陥 0）が ${normal}/${questions.length} (${Math.round(ratio * 100)}%) で下限 ${Math.round(minNormalRatio * 100)}% 未満`,
      ),
    );
  }

  const languageCounts = new Map<string, number>();
  const categoryCounts = new Map<string, number>();
  for (const question of questions) {
    languageCounts.set(question.language, (languageCounts.get(question.language) ?? 0) + 1);
    for (const finding of question.findings) {
      categoryCounts.set(finding.category, (categoryCounts.get(finding.category) ?? 0) + 1);
    }
  }
  for (const language of ['go', 'typescript', 'python', 'java', 'sql']) {
    if (!languageCounts.get(language)) {
      issues.push(issue('warning', 'missing-language', null, `言語 ${language} の教材がない`));
    }
  }

  // 言語別に正常コードが 0 件のときは警告する（全体比率だけで偏りを見逃さない）。
  for (const [language, total] of languageCounts) {
    const languageNormal = questions.filter(
      (q) => q.language === language && q.findings.length === 0,
    ).length;
    if (languageNormal === 0) {
      issues.push(
        issue('warning', 'normal-ratio-language', null, `言語 ${language} に正常コードが ${languageNormal}/${total} 問`),
      );
    }
  }
  for (const category of CATEGORIES) {
    if (languageCounts.size > 0 && !categoryCounts.get(category)) {
      issues.push(issue('warning', 'missing-category', null, `分類 ${category} の教材がない`));
    }
  }

  return issues;
}

function answerFromAnchors(question: Question): AnswerFinding[] {
  return question.findings.map((finding, i) => {
    const anchor: Anchor = finding.anchors[0];
    return {
      id: `a${String(i + 1).padStart(2, '0')}`,
      fileId: anchor.file,
      side: anchor.side,
      start: anchor.start,
      end: anchor.end,
      category: finding.category,
      severity: finding.severity,
      reasonId: finding.correctReasonId,
      fixId: finding.correctFixId,
    };
  });
}

function makeAnswer(question: Question, findings: AnswerFinding[]): Answer {
  return {
    questionId: question.id,
    questionVersion: question.version,
    findings,
    elapsedMs: 1000,
    aiAllowed: false,
  };
}

/**
 * データが採点エンジンに対して期待どおりに振る舞うかを自己検証する。
 * 「正解をすべて選ぶと 100 点」「何も選ばなければ 0 点」「重複しても 100 点を超えない」など。
 */
export function checkScoringFixtures(question: Question): ValidationIssue[] {
  const issues: ValidationIssue[] = [];
  const id = question.id;
  const perfectFindings = answerFromAnchors(question);
  const perfect = scoreQuestion(question, makeAnswer(question, perfectFindings));

  if (question.findings.length === 0) {
    if (perfect.score !== 100) {
      issues.push(issue('error', 'fixture-clean', id, `正常問題で指摘なしの得点が ${perfect.score} (期待 100)`));
    }
    const withFinding = scoreQuestion(
      question,
      makeAnswer(question, [
        {
          id: 'a01',
          fileId: question.files[0].id,
          side: 'new',
          start: 1,
          end: 1,
          category: 'design',
          severity: 'low',
          reasonId: 'x',
          fixId: 'y',
        },
      ]),
    );
    if (withFinding.score !== 0) {
      issues.push(issue('error', 'fixture-clean-fp', id, `正常問題に誤指摘した得点が ${withFinding.score} (期待 0)`));
    }
    return issues;
  }

  if (perfect.score !== 100) {
    issues.push(
      issue('error', 'fixture-perfect', id, `全正解の得点が ${perfect.score} (期待 100)。重みかアンカーを確認`),
    );
  }
  if (perfect.tpCount !== question.findings.length || perfect.fpCount !== 0) {
    issues.push(
      issue('error', 'fixture-perfect-match', id, `全正解の TP=${perfect.tpCount} FP=${perfect.fpCount} (期待 TP=${question.findings.length} FP=0)`),
    );
  }

  const empty = scoreQuestion(question, makeAnswer(question, []));
  if (empty.score !== 0) {
    issues.push(issue('error', 'fixture-empty', id, `無回答の得点が ${empty.score} (期待 0)`));
  }
  if (empty.missed.length !== question.findings.length) {
    issues.push(issue('error', 'fixture-empty-fn', id, `無回答の FN が ${empty.missed.length} (期待 ${question.findings.length})`));
  }

  question.findings.forEach((finding, index) => {
    const single = scoreQuestion(question, makeAnswer(question, [perfectFindings[index]]));
    if (single.score <= 0) {
      issues.push(issue('error', 'fixture-single', id, `${finding.id} だけを正しく指摘しても 0 点`));
    }
    if (single.tpCount !== 1) {
      issues.push(issue('error', 'fixture-single-match', id, `${finding.id} 単独の TP が ${single.tpCount} (期待 1)`));
    }

    // 重大度の幅（acceptedSeverities）：受理した重大度でも満点になること。
    for (const severity of finding.acceptedSeverities ?? []) {
      if (severity === finding.severity) continue;
      const findings = perfectFindings.map((f, i) => (i === index ? { ...f, severity } : f));
      const severityScore = scoreQuestion(question, makeAnswer(question, findings));
      if (severityScore.score !== 100) {
        issues.push(
          issue(
            'error',
            'fixture-accepted-severity',
            id,
            `${finding.id}: acceptedSeverities の ${severity} で得点 ${severityScore.score} (期待 100)`,
          ),
        );
      }
    }

    // 別解として受理した選択肢でも満点になること。
    for (const [label, alternatives, field] of [
      ['acceptedReasonIds', finding.acceptedReasonIds, 'reasonId'],
      ['acceptedFixIds', finding.acceptedFixIds, 'fixId'],
    ] as const) {
      if (!alternatives) continue;
      for (const alternative of alternatives) {
        const findings = perfectFindings.map((f, i) =>
          i === index ? { ...f, [field]: alternative } : f,
        );
        const altScore = scoreQuestion(question, makeAnswer(question, findings));
        if (altScore.score !== 100) {
          issues.push(
            issue(
              'error',
              'fixture-accepted-alternative',
              id,
              `${finding.id}: ${label} の ${alternative} で得点 ${altScore.score} (期待 100)`,
            ),
          );
        }
      }
    }
  });

  // 許容した別解（acceptedFindings）：誤指摘にならず部分点が付くこと。
  for (const alternative of question.acceptedFindings ?? []) {
    const anchor = alternative.anchors[0];
    const category = alternative.categories[0];
    const alternativeScore = scoreQuestion(
      question,
      makeAnswer(question, [
        {
          id: 'altfixture',
          fileId: anchor.file,
          side: anchor.side,
          start: anchor.start,
          end: anchor.end,
          category,
          severity: alternative.severity,
          reasonId: 'x',
          fixId: 'y',
        },
      ]),
    );
    // 模範指摘にも一致する配置なら、別解経路を単独で検証できないためスキップする。
    if (alternativeScore.tpCount > 0) continue;
    if (alternativeScore.fpCount !== 0) {
      issues.push(
        issue('error', 'fixture-accepted-finding-fp', id, `${alternative.id}: 妥当な別解が誤指摘 (FP=${alternativeScore.fpCount})`),
      );
    }
    if ((alternativeScore.alternativeMatches?.length ?? 0) !== 1) {
      issues.push(
        issue('error', 'fixture-accepted-finding-missing', id, `${alternative.id}: 別解として受理されない`),
      );
    }
    if (alternativeScore.score <= 0) {
      issues.push(
        issue('error', 'fixture-accepted-finding-score', id, `${alternative.id}: 別解得点が 0`),
      );
    }
  }

  const duplicate = [...perfectFindings, { ...perfectFindings[0], id: 'dup' }];
  const dupScore = scoreQuestion(question, makeAnswer(question, duplicate));
  if (dupScore.score >= 100 || dupScore.fpCount < 1) {
    issues.push(
      issue('error', 'fixture-duplicate', id, `正解の重複提出で得点 ${dupScore.score} / FP ${dupScore.fpCount} (重複得点を防げていない)`),
    );
  }

  const firstFinding = question.findings[0];
  const acceptedReasons = firstFinding.acceptedReasonIds ?? [firstFinding.correctReasonId];
  const wrongReasonOption = firstFinding.reasonOptions.find((o) => !acceptedReasons.includes(o.id));
  if (wrongReasonOption) {
    const wrongReason = scoreQuestion(
      question,
      makeAnswer(question, [{ ...perfectFindings[0], reasonId: wrongReasonOption.id }]),
    );
    if (wrongReason.score <= 0 || wrongReason.score >= 100) {
      issues.push(
        issue('error', 'fixture-partial', id, `根拠だけ誤った場合の得点が ${wrongReason.score} (部分点になっていない)`),
      );
    }
  }

  return issues;
}

export interface ValidationReport {
  issues: ValidationIssue[];
  questionCount: number;
  errorCount: number;
  warningCount: number;
}

export function validateQuestions(
  rawQuestions: unknown[],
  options: { minNormalRatio?: number } = {},
): ValidationReport {
  const issues: ValidationIssue[] = [];
  const questions: Question[] = [];

  rawQuestions.forEach((raw, index) => {
    if (!validateSchema(raw)) {
      const errors = (validateSchema.errors ?? []).map(formatAjvError);
      const id =
        typeof raw === 'object' && raw !== null && 'id' in raw ? String((raw as { id: unknown }).id) : null;
      issues.push(
        issue('error', 'schema', id ?? `#${index}`, `スキーマ違反: ${errors.slice(0, 4).join('; ')}`),
      );
      return;
    }
    const question = raw as unknown as Question;
    questions.push(question);
    issues.push(...validateQuestionSemantics(question));
    issues.push(...checkScoringFixtures(question));
  });

  issues.push(...validateCollection(questions, options));

  const errorCount = issues.filter((i) => i.level === 'error').length;
  const warningCount = issues.filter((i) => i.level === 'warning').length;
  return { issues, questionCount: questions.length, errorCount, warningCount };
}
