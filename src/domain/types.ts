/**
 * Review Rush — ドメイン型定義。
 * 正本は docs/SPEC.md §5「データ契約」。JSON 教材はこの型に従う。
 */

export const LANGUAGES = ['go', 'typescript', 'python', 'java', 'sql'] as const;
export type Language = (typeof LANGUAGES)[number];

export const DIFFICULTIES = ['beginner', 'intermediate', 'advanced'] as const;
export type Difficulty = (typeof DIFFICULTIES)[number];

export const CATEGORIES = [
  'security',
  'concurrency',
  'database',
  'error-handling',
  'performance',
  'business-logic',
  'design',
  'testing',
  'ai-generated-errors',
] as const;
export type Category = (typeof CATEGORIES)[number];

export const SEVERITIES = ['critical', 'high', 'medium', 'low'] as const;
export type Severity = (typeof SEVERITIES)[number];

export const SEVERITY_WEIGHT: Record<Severity, number> = {
  critical: 4,
  high: 3,
  medium: 2,
  low: 1,
};

export interface LocalizedText {
  ja: string;
  en: string;
}

export interface FindingOption {
  id: string;
  text: LocalizedText;
}

/** 指摘の根拠（公式ドキュメント・仕様・事故事例など）への参照。URL は HTTPS。 */
export interface FindingReference {
  title: LocalizedText;
  url: string;
}

export type AnchorSide = 'old' | 'new' | 'file';

export interface Anchor {
  /** 対象ファイルの id。 */
  file: string;
  side: AnchorSide;
  /** 1 始まり。side が 'file' のときは省略。 */
  start?: number;
  /** 1 始まり・両端含む。 */
  end?: number;
}

export interface CorrectFinding {
  id: string;
  category: Category;
  severity: Severity;
  /** 採点上この重大度を受理する（重大度の幅）。省略時は severity のみ。 */
  acceptedSeverities?: Severity[];
  /** 受理するアンカー。いずれか 1 つに収まっていれば一致候補になる。 */
  anchors: Anchor[];
  reasonOptions: FindingOption[];
  correctReasonId: string;
  /** 正解と同等に受理する根拠の ID。省略時は correctReasonId のみ。 */
  acceptedReasonIds?: string[];
  fixOptions: FindingOption[];
  correctFixId: string;
  /** 正解と同等に受理する修正案の ID。省略時は correctFixId のみ。 */
  acceptedFixIds?: string[];
  explanation: LocalizedText;
  /** 修正後のコード例。修正案が「コード全体」の場合は空文字を許す。 */
  correctedCode: string;
  /** 結果画面で使う短い見出し。 */
  title: LocalizedText;
  /** 根拠に辿るための参照。1 件以上必須。 */
  references: FindingReference[];
}

/**
 * 模範指摘とは別に、回答として妥当とみなす別解。
 * 誤指摘にはせず、weight に応じた部分点を与える。
 */
export interface AcceptedFinding {
  id: string;
  title: LocalizedText;
  /** なぜ別解として妥当かの説明。 */
  note: LocalizedText;
  categories: Category[];
  severity: Severity;
  anchors: Anchor[];
  /** 部分点係数 (0.1〜1)。基準重大度の重み × 係数が加算される。 */
  weight: number;
}

export interface QuestionFile {
  id: string;
  path: string;
  language: Language;
  before: string;
  after: string;
}

/** 正常コード問題で、なぜ指摘が無いかを解説する。任意（正常問題のみ）。 */
export interface CleanReview {
  explanation: LocalizedText;
  references: FindingReference[];
}

export interface QuestionSource {
  type: 'original' | 'oss' | 'incident';
  url?: string;
  license?: string;
  attribution?: LocalizedText;
}

export type ReviewStatus = 'draft' | 'reviewed' | 'verified';

export interface Question {
  id: string;
  version: number;
  language: Language;
  difficulty: Difficulty;
  tags: string[];
  title: LocalizedText;
  context: LocalizedText;
  requirements: LocalizedText;
  /** 仕様・前提・実行環境。任意。 */
  environment?: LocalizedText;
  prerequisites?: LocalizedText;
  files: QuestionFile[];
  findings: CorrectFinding[];
  /** 誤指摘にしない妥当な別解。正常コードの問題では指定できない。 */
  acceptedFindings?: AcceptedFinding[];
  /** 正常コードの問題で、指摘が無い理由の解説と根拠。指摘あり問題では指定できない。 */
  cleanReview?: CleanReview;
  source: QuestionSource;
  reviewStatus: ReviewStatus;
}

export type AiPolicy = 'allowed' | 'prohibited' | 'unspecified';

/** 回答者が登録した 1 件の指摘。 */
export interface AnswerFinding {
  /** 回答内の一意 ID（UI 用）。 */
  id: string;
  fileId: string;
  side: AnchorSide;
  start?: number;
  end?: number;
  category: Category;
  severity: Severity;
  reasonId: string;
  fixId: string;
}

export interface Answer {
  questionId: string;
  questionVersion: number;
  findings: AnswerFinding[];
  elapsedMs: number;
  aiAllowed: boolean;
}

export type ExamMode = 'practice' | 'exam';

/**
 * 履歴レコードのスキーマ版。2 で回答方式（練習=根拠+任意修正案、試験=分類・重大度・根拠・修正案を独立回答）
 * とモード別採点版を区別する。1 の旧履歴は読み込み・表示を維持し、書き換えない。
 */
export const ATTEMPT_SCHEMA_VERSION = 2;

/** 採点アルゴリズムの現行メジャー版。モード別の実際の値は scoringVersionFor を使う。 */
export const SCORING_VERSION = '4.0.0';

/**
 * 採点仕様の版。回答方式がモードで異なり、将来片方だけ式を変えても履歴を混同しないよう
 * モードごとに別の値を持つ。4 で別解受理（acceptedFindings）と重大度の幅を追加。
 */
export const SCORING_VERSIONS: Record<ExamMode, string> = {
  practice: '4.0.0-practice',
  exam: '4.0.0-exam',
};

export function scoringVersionFor(mode: ExamMode): string {
  return SCORING_VERSIONS[mode];
}

export interface QuestionScore {
  questionId: string;
  questionVersion: number;
  scoringVersion: string;
  score: number;
  /** 正解の重み合計（10 倍の整数で保持し、丸め誤差を避ける）。 */
  maxWeightTenths: number;
  earnedTenths: number;
  fpCount: number;
  tpCount: number;
  fnCount: number;
  matches: MatchDetail[];
  missed: MissedFinding[];
  falsePositives: FalsePositive[];
  /**
   * 誤指摘にせず部分点を認めた別解の一致。旧履歴（採点版 3 以前）には存在しないため任意。
   */
  alternativeMatches?: AlternativeMatch[];
  /** 分母 0 は null（該当なし表示）。 */
  discoveryRate: number | null;
  precision: number | null;
  majorMisses: number;
  clean: boolean;
}

export interface MatchDetail {
  findingId: string;
  answerId: string;
  correctWeight: number;
  earnedTenths: number;
  reasonCorrect: boolean;
  fixCorrect: boolean;
  severityCorrect: boolean;
  category: Category;
}

export interface AlternativeMatch {
  acceptedId: string;
  answerId: string;
  title: LocalizedText;
  note: LocalizedText;
  /** 別解定義の分類・重大度。 */
  category: Category;
  severity: Severity;
  weight: number;
  earnedTenths: number;
}

export interface MissedFinding {
  findingId: string;
  title: LocalizedText;
  category: Category;
  severity: Severity;
}

export interface FalsePositive {
  answerId: string;
  category: Category;
  severity: Severity;
  fileId: string;
  side: AnchorSide;
  start?: number;
  end?: number;
}

export interface AttemptQuestionResult {
  questionId: string;
  questionVersion: number;
  answer: Answer;
  score: QuestionScore;
}

export interface Attempt {
  id: string;
  schemaVersion: number;
  scoringVersion: string;
  mode: ExamMode;
  /** 出題順（問題版も保持）。 */
  questions: Array<{ id: string; version: number }>;
  results: AttemptQuestionResult[];
  score: number;
  startedAt: string;
  submittedAt: string;
  /** 時間切れ自動提出かどうか。 */
  timedOut: boolean;
}

export interface ExamConfig {
  questionCount: number;
  durationMinutes: number;
  languages: Language[];
  difficulties: Difficulty[];
}

export interface ExamSession {
  id: string;
  config: ExamConfig;
  questions: Array<{ id: string; version: number }>;
  answers: Answer[];
  /** 現在の問題 index。 */
  current: number;
  startedAt: string;
  /** 期限（ISO）。再読み込みしても保持する。 */
  expiresAt: string;
  aiAllowed: boolean;
  submitted: boolean;
}

export interface CategoryStat {
  category: Category;
  correctWeightTenths: number;
  earnedTenths: number;
  fpCount: number;
  missed: number;
  /** 0..1、分母 0 は null。 */
  rate: number | null;
}

export interface Diagnostics {
  attempts: number;
  questionsAnswered: number;
  averageScore: number | null;
  discoveryRate: number | null;
  precision: number | null;
  majorMisses: number;
  categories: CategoryStat[];
}
