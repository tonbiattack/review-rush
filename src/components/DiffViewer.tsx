import { useMemo, useRef, useState, type KeyboardEvent } from 'react';
import { changedLineCounts, type DiffRow } from '../domain/diff';
import { useI18n } from '../i18n/I18nProvider';
import { highlightLines, type CodeToken } from '../lib/highlight';
import { TokenSpans } from './CodeBlock';

export interface LineSelection {
  fileId: string;
  side: 'old' | 'new';
  /** 1 始まり・両端含む。 */
  start: number;
  end: number;
}

export type DiffView = 'changes' | 'full';

interface RowItem {
  kind: 'row';
  row: DiffRow;
  index: number;
}

interface GapItem {
  kind: 'gap';
  count: number;
}

type Item = RowItem | GapItem;

const CONTEXT_LINES = 3;

function lineAt(row: DiffRow, side: 'old' | 'new'): number | null {
  return side === 'new' ? row.newLine : row.oldLine;
}

function defaultSide(row: DiffRow): 'old' | 'new' {
  return row.newLine !== null ? 'new' : 'old';
}

/** 変更行の前後だけを表示し、間は「省略」行にまとめる。 */
function buildItems(rows: DiffRow[], view: DiffView): Item[] {
  if (view === 'full') {
    return rows.map((row, index) => ({ kind: 'row', row, index }));
  }

  const keep = new Set<number>();
  rows.forEach((row, index) => {
    if (row.type === 'context') return;
    for (let i = Math.max(0, index - CONTEXT_LINES); i <= Math.min(rows.length - 1, index + CONTEXT_LINES); i++) {
      keep.add(i);
    }
  });
  if (keep.size === 0) {
    return rows.map((row, index) => ({ kind: 'row', row, index }));
  }

  const items: Item[] = [];
  let last = -1;
  for (const index of [...keep].sort((a, b) => a - b)) {
    if (index > last + 1) items.push({ kind: 'gap', count: index - last - 1 });
    items.push({ kind: 'row', row: rows[index], index });
    last = index;
  }
  if (last < rows.length - 1) items.push({ kind: 'gap', count: rows.length - 1 - last });
  return items;
}

interface DiffViewerProps {
  fileId: string;
  path: string;
  language: string;
  rows: DiffRow[];
  oldCode: string;
  newCode: string;
  view: DiffView;
  onViewChange: (view: DiffView) => void;
  selection: LineSelection | null;
  onSelectionChange: (selection: LineSelection | null) => void;
  onRequestAdd?: (selection: LineSelection) => void;
}

/**
 * GitHub 風の行単位差分。行クリックとキーボード（↑↓ / Shift+↑↓ / Enter / Esc）で
 * 行範囲を選ぶ。選択はアンカー（side + 行番号）として親が保持する。
 */
export function DiffViewer({
  fileId,
  path,
  language,
  rows,
  oldCode,
  newCode,
  view,
  onViewChange,
  selection,
  onSelectionChange,
  onRequestAdd,
}: DiffViewerProps) {
  const { t } = useI18n();
  const [cursor, setCursor] = useState<{ rowIndex: number; side: 'old' | 'new' } | null>(null);
  const anchorRef = useRef<number | null>(null);
  const gridRef = useRef<HTMLDivElement>(null);

  const items = useMemo(() => buildItems(rows, view), [rows, view]);
  const navRows = useMemo(
    () => items.filter((item): item is RowItem => item.kind === 'row'),
    [items],
  );
  const counts = useMemo(() => changedLineCounts(rows), [rows]);
  const oldLines = useMemo(() => highlightLines(oldCode, language), [oldCode, language]);
  const newLines = useMemo(() => highlightLines(newCode, language), [newCode, language]);

  function tokensOf(row: DiffRow): CodeToken[] {
    const side = row.type === 'del' ? 'old' : 'new';
    const lineNo = side === 'old' ? row.oldLine : row.newLine;
    if (lineNo === null) return [];
    return (side === 'old' ? oldLines : newLines)[lineNo - 1] ?? [];
  }

  const gridId = `diff-${fileId}`;

  function selectAt(row: DiffRow, side: 'old' | 'new', extend: boolean, rowIndex: number) {
    const line = lineAt(row, side);
    if (line === null) return;
    const anchor = anchorRef.current;
    if (extend && selection && selection.side === side && anchor !== null) {
      onSelectionChange({
        fileId,
        side,
        start: Math.min(anchor, line),
        end: Math.max(anchor, line),
      });
    } else {
      anchorRef.current = line;
      onSelectionChange({ fileId, side, start: line, end: line });
    }
    setCursor({ rowIndex, side });
  }

  function moveCursor(delta: number, extend: boolean) {
    if (navRows.length === 0) return;
    const currentPos = cursor ? navRows.findIndex((item) => item.index === cursor.rowIndex) : -1;
    const base = currentPos < 0 ? (delta > 0 ? -1 : navRows.length) : currentPos;
    const nextPos = Math.min(navRows.length - 1, Math.max(0, base + delta));
    const target = navRows[nextPos];
    const preferred = cursor?.side ?? 'new';
    const side: 'old' | 'new' =
      lineAt(target.row, preferred) !== null ? preferred : lineAt(target.row, 'new') !== null ? 'new' : 'old';
    selectAt(target.row, side, extend, target.index);
  }

  function onKeyDown(event: KeyboardEvent<HTMLDivElement>) {
    switch (event.key) {
      case 'ArrowDown':
        event.preventDefault();
        moveCursor(1, event.shiftKey);
        break;
      case 'ArrowUp':
        event.preventDefault();
        moveCursor(-1, event.shiftKey);
        break;
      case 'Home': {
        event.preventDefault();
        if (navRows.length === 0) return;
        const first = navRows[0];
        const preferred = cursor?.side ?? defaultSide(first.row);
        const side = lineAt(first.row, preferred) !== null ? preferred : defaultSide(first.row);
        selectAt(first.row, side, event.shiftKey, first.index);
        break;
      }
      case 'End': {
        event.preventDefault();
        if (navRows.length === 0) return;
        const last = navRows[navRows.length - 1];
        const preferred = cursor?.side ?? defaultSide(last.row);
        const side = lineAt(last.row, preferred) !== null ? preferred : defaultSide(last.row);
        selectAt(last.row, side, event.shiftKey, last.index);
        break;
      }
      case 'Enter':
        if (selection && onRequestAdd) {
          event.preventDefault();
          onRequestAdd(selection);
        }
        break;
      case 'Escape':
        event.preventDefault();
        anchorRef.current = null;
        onSelectionChange(null);
        break;
      default:
        break;
    }
  }

  const activeId =
    cursor === null ? undefined : `${gridId}-row-${cursor.rowIndex}`;

  return (
    <section className="file-diff" aria-label={t('diff.fileLabel', { path })}>
      <div className="diff__toolbar">
        <code className="diff__path">{path}</code>
        <span className="diff__counts" aria-label={`+${counts.added} −${counts.removed}`}>
          <span className="is-add">+{counts.added}</span> <span className="is-del">−{counts.removed}</span>
        </span>
        <div className="diff__view" role="group" aria-label={t('review.viewMode')}>
          <button
            type="button"
            className="button button--ghost button--sm"
            aria-pressed={view === 'changes'}
            onClick={() => onViewChange('changes')}
          >
            {t('review.showChanges')}
          </button>
          <button
            type="button"
            className="button button--ghost button--sm"
            aria-pressed={view === 'full'}
            onClick={() => onViewChange('full')}
          >
            {t('review.showAll')}
          </button>
        </div>
      </div>

      <div
        className="diff__scroll"
        ref={gridRef}
        id={gridId}
        role="grid"
        aria-label={t('diff.fileLabel', { path })}
        aria-activedescendant={activeId}
        tabIndex={0}
        onKeyDown={onKeyDown}
        onClick={() => gridRef.current?.focus({ preventScroll: true })}
      >
        {items.map((item, itemIndex) => {
          if (item.kind === 'gap') {
            return (
              <div className="diff-gap" key={`gap-${itemIndex}`}>
                {t('diff.hiddenLines', { count: item.count })}
              </div>
            );
          }
          const { row, index } = item;
          const preferred = defaultSide(row);
          const oldSelected = selection?.side === 'old' && row.oldLine !== null && selection.start <= row.oldLine && row.oldLine <= selection.end;
          const newSelected = selection?.side === 'new' && row.newLine !== null && selection.start <= row.newLine && row.newLine <= selection.end;
          return (
            <div
              key={`${row.oldLine ?? 'x'}-${row.newLine ?? 'x'}-${index}`}
              id={`${gridId}-row-${index}`}
              role="row"
              aria-selected={oldSelected || newSelected}
              className={`diff-row diff-row--${row.type}${oldSelected || newSelected ? ' is-selected' : ''}${
                cursor?.rowIndex === index ? ' is-cursor' : ''
              }`}
              data-testid="diff-row"
              data-old={row.oldLine ?? ''}
              data-new={row.newLine ?? ''}
              onClick={(event) => selectAt(row, preferred, event.shiftKey, index)}
            >
              <span
                role="gridcell"
                className={`diff-line diff-line--old${oldSelected ? ' is-selected' : ''}`}
                onClick={(event) => {
                  event.stopPropagation();
                  selectAt(row, 'old', event.shiftKey, index);
                }}
              >
                {row.oldLine ?? ''}
              </span>
              <span
                role="gridcell"
                className={`diff-line diff-line--new${newSelected ? ' is-selected' : ''}`}
                onClick={(event) => {
                  event.stopPropagation();
                  selectAt(row, 'new', event.shiftKey, index);
                }}
              >
                {row.newLine ?? ''}
              </span>
              <span role="gridcell" className="diff-marker" aria-hidden="true">
                {row.type === 'add' ? '+' : row.type === 'del' ? '−' : ' '}
              </span>
              <span role="gridcell" className="diff-code">
                {row.text === '' ? '\u00A0' : <TokenSpans tokens={tokensOf(row)} />}
              </span>
            </div>
          );
        })}
      </div>
    </section>
  );
}
