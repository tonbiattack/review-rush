import { useEffect, useMemo, useRef, useState } from 'react';
import { computeDiff } from '../../domain/diff';
import type {
  AnchorSide,
  AnswerFinding,
  Category,
  ExamMode,
  Question,
  Severity,
} from '../../domain/types';
import { DifficultyBadge, LanguageBadge, SeverityBadge } from '../../components/Badges';
import { DiffViewer, type DiffView, type LineSelection } from '../../components/DiffViewer';
import { useI18n } from '../../i18n/I18nProvider';
import { formatAnchorLabel } from '../../lib/format';
import { FindingFields } from './FindingFields';
import { isComplete, type FindingValues } from './findingValues';
import { findingForReason } from './options';

export interface ReviewTarget {
  fileId: string;
  side: AnchorSide;
  start?: number;
  end?: number;
}

const EMPTY_VALUES: FindingValues = { category: '', severity: '', reasonId: '', fixId: '' };

function nextFindingId(findings: AnswerFinding[]): string {
  const max = findings.reduce((highest, finding) => {
    const match = /^a(\d+)$/.exec(finding.id);
    return match ? Math.max(highest, Number(match[1])) : highest;
  }, 0);
  return `a${max + 1}`;
}

interface ReviewWorkspaceProps {
  question: Question;
  findings: AnswerFinding[];
  onFindingsChange: (findings: AnswerFinding[]) => void;
  /** 練習（カジュアル）と模擬試験（実務試験）で回答方式を分ける。 */
  mode: ExamMode;
  /** 模擬試験の選択肢順を試験ごとに固定する seed。練習では使わない。 */
  optionSeed?: string;
}

/**
 * 問題文・差分・指摘一覧をまとめた作業領域。採点や提出は呼び出し側が持つ。
 * 選択・編集中の指摘はここで管理する。
 */
export function ReviewWorkspace({
  question,
  findings,
  onFindingsChange,
  mode,
  optionSeed,
}: ReviewWorkspaceProps) {
  const { t, lang } = useI18n();
  const [target, setTarget] = useState<ReviewTarget | null>(null);
  const [editorTarget, setEditorTarget] = useState<ReviewTarget | null>(null);
  const [draft, setDraft] = useState<FindingValues>(EMPTY_VALUES);
  const [view, setView] = useState<DiffView>('changes');
  const [justAddedId, setJustAddedId] = useState<string | null>(null);
  const [toast, setToast] = useState<string | null>(null);
  const timersRef = useRef<number[]>([]);

  useEffect(
    () => () => {
      for (const timer of timersRef.current) window.clearTimeout(timer);
    },
    [],
  );

  function schedule(callback: () => void, delay: number) {
    timersRef.current.push(window.setTimeout(callback, delay));
  }

  const diffs = useMemo(
    () => question.files.map((file) => ({ file, rows: computeDiff(file.before, file.after) })),
    [question],
  );

  const wholeFileLabel = t('review.anchorFile');

  function pathOf(fileId: string): string {
    return question.files.find((file) => file.id === fileId)?.path ?? fileId;
  }

  function labelFor(value: ReviewTarget): string {
    return formatAnchorLabel(
      { fileId: value.fileId, side: value.side, start: value.start, end: value.end },
      pathOf(value.fileId),
      wholeFileLabel,
      lang,
    );
  }

  function openEditor(next: ReviewTarget) {
    setEditorTarget(next);
    setDraft(EMPTY_VALUES);
  }

  function handleSelectionChange(selection: LineSelection | null) {
    setTarget(selection);
    if (!selection) setEditorTarget(null);
  }

  function handleRequestAdd(selection: LineSelection) {
    openEditor(selection);
  }

  function addFinding() {
    if (!editorTarget || !isComplete(draft, mode)) return;
    // 練習（カジュアル）だけが根拠から分類・重大度を導出する。
    // 模擬試験（実務試験）では回答者が選んだ値をそのまま保存し、正解からの補完をしない。
    let category: Category;
    let severity: Severity;
    if (mode === 'exam') {
      category = draft.category as Category;
      severity = draft.severity as Severity;
    } else {
      const meta = findingForReason(question, draft.reasonId);
      if (!meta) return;
      category = meta.category;
      severity = meta.severity;
    }
    const finding: AnswerFinding = {
      id: nextFindingId(findings),
      fileId: editorTarget.fileId,
      side: editorTarget.side,
      start: editorTarget.start,
      end: editorTarget.end,
      category,
      severity,
      reasonId: draft.reasonId,
      fixId: draft.fixId,
    };
    onFindingsChange([...findings, finding]);
    setJustAddedId(finding.id);
    setToast(t('review.addedToast', { count: findings.length + 1 }));
    schedule(() => setJustAddedId(null), 700);
    schedule(() => setToast(null), 2400);
    setEditorTarget(null);
    setTarget(null);
  }

  function updateFinding(id: string, patch: Partial<FindingValues>) {
    onFindingsChange(
      findings.map((finding) => {
        if (finding.id !== id) return finding;
        if (mode === 'exam') {
          // 実務試験では各項目は独立。根拠を変えても分類・重大度は書き換えない。
          return { ...finding, ...patch } as AnswerFinding;
        }
        const meta = findingForReason(question, patch.reasonId ?? finding.reasonId);
        return {
          ...finding,
          ...patch,
          ...(meta ? { category: meta.category, severity: meta.severity } : {}),
        } as AnswerFinding;
      }),
    );
  }

  function removeFinding(id: string) {
    onFindingsChange(findings.filter((finding) => finding.id !== id));
  }

  const diffSelection: LineSelection | null =
    target && target.side !== 'file' && target.start !== undefined && target.end !== undefined
      ? { fileId: target.fileId, side: target.side, start: target.start, end: target.end }
      : null;

  const draftComplete = isComplete(draft, mode);

  return (
    <article className="review" aria-labelledby="question-title">
      <header className="review__head">
        <div className="meta-row">
          <LanguageBadge language={question.language} />
          <DifficultyBadge difficulty={question.difficulty} />
          <span className="meta-tags">{question.tags.join(' · ')}</span>
        </div>
        <h1 id="question-title">{question.title[lang]}</h1>
      </header>

      <dl className="context-grid">
        <div className="context-grid__item">
          <dt>{t('review.context')}</dt>
          <dd>{question.context[lang]}</dd>
        </div>
        <div className="context-grid__item">
          <dt>{t('review.requirements')}</dt>
          <dd>{question.requirements[lang]}</dd>
        </div>
        {question.environment ? (
          <div className="context-grid__item">
            <dt>{t('review.environment')}</dt>
            <dd>{question.environment[lang]}</dd>
          </div>
        ) : null}
        {question.prerequisites ? (
          <div className="context-grid__item">
            <dt>{t('review.prerequisites')}</dt>
            <dd>{question.prerequisites[lang]}</dd>
          </div>
        ) : null}
      </dl>

      <section className="diff-section" aria-label={t('review.diff')}>
        <h2>{t('review.diff')}</h2>
        <p className="hint">{t('review.diffHint')}</p>
        {diffs.map(({ file, rows }) => (
          <DiffViewer
            key={file.id}
            fileId={file.id}
            path={file.path}
            language={file.language}
            oldCode={file.before}
            newCode={file.after}
            rows={rows}
            view={view}
            onViewChange={setView}
            selection={diffSelection}
            onSelectionChange={handleSelectionChange}
            onRequestAdd={handleRequestAdd}
          />
        ))}
      </section>

      <div className="selection-bar">
        <div className="selection-bar__info">
          <span className="selection-bar__label">{t('review.selection')}</span>
          <span className="selection-bar__value">{target ? labelFor(target) : t('review.noSelection')}</span>
        </div>
        <div className="selection-bar__actions">
          <button
            type="button"
            className="button button--ghost button--sm"
            onClick={() => {
              const first = question.files[0];
              if (!first) return;
              const wholeFile: ReviewTarget = { fileId: first.id, side: 'file' };
              setTarget(wholeFile);
              openEditor(wholeFile);
            }}
          >
            {t('review.wholeFile')}
          </button>
          <button
            type="button"
            className="button button--primary button--sm"
            disabled={!target}
            onClick={() => {
              if (target) openEditor(target);
            }}
          >
            {t('review.addFinding')}
          </button>
        </div>
      </div>

      {editorTarget ? (
        <section className="editor-panel" aria-labelledby="editor-title">
          <div className="editor-panel__head">
            <h2 id="editor-title">{t('review.addPanel')}</h2>
            <span className="finding__anchor">{labelFor(editorTarget)}</span>
          </div>
          <p className="hint">{t(mode === 'exam' ? 'review.addPanelHintExam' : 'review.addPanelHint')}</p>
          <FindingFields
            question={question}
            value={draft}
            onChange={(patch) => setDraft((current) => ({ ...current, ...patch }))}
            idPrefix="draft"
            mode={mode}
            optionSeed={optionSeed}
          />
          <div className="editor-panel__actions">
            <button type="button" className="button" onClick={() => setEditorTarget(null)}>
              {t('common.cancel')}
            </button>
            <button
              type="button"
              className="button button--primary"
              disabled={!draftComplete}
              onClick={addFinding}
            >
              {t('common.add')}
            </button>
          </div>
        </section>
      ) : null}

      <section className="findings" aria-labelledby="findings-heading">
        <div className="findings__head">
          <h2 id="findings-heading">
            {t('review.findings')} <span className="count">{findings.length}</span>
          </h2>
          <p className="hint">{t('review.normalCodeNote')}</p>
        </div>

        {findings.length === 0 ? (
          <p className="empty-inline">{t('review.findingsEmpty')}</p>
        ) : (
          <ul className="finding-list">
            {findings.map((finding, index) => (
              <li className={justAddedId === finding.id ? 'finding finding--pop' : 'finding'} key={finding.id}>
                <div className="finding__head">
                  <div>
                    <h3>{t('review.findingIndex', { index: index + 1 })}</h3>
                    <span className="finding__anchor">{labelFor(finding)}</span>
                  </div>
                  <div className="finding__head-actions">
                    <SeverityBadge severity={finding.severity} />
                    <button
                      type="button"
                      className="button button--ghost button--sm"
                      onClick={() => removeFinding(finding.id)}
                    >
                      {t('review.remove')}
                    </button>
                  </div>
                </div>
                <FindingFields
                  question={question}
                  value={finding}
                  onChange={(patch) => updateFinding(finding.id, patch)}
                  idPrefix={`finding-${finding.id}`}
                  mode={mode}
                  optionSeed={optionSeed}
                />
              </li>
            ))}
          </ul>
        )}
        <p className="sr-only" role="status">
          {t('review.addedCount', { count: findings.length })}
        </p>
      </section>

      {toast ? (
        <div className="toast" role="status">
          {toast}
        </div>
      ) : null}
    </article>
  );
}
