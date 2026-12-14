import { useMemo } from 'react';
import { highlightLines, type CodeToken } from '../lib/highlight';

export function TokenSpans({ tokens }: { tokens: CodeToken[] }) {
  return (
    <>
      {tokens.map((token, index) =>
        token.kind === 'plain' ? (
          <span key={index}>{token.text}</span>
        ) : (
          <span key={index} className={`tok tok--${token.kind}`}>
            {token.text}
          </span>
        ),
      )}
    </>
  );
}

interface CodeBlockProps {
  code: string;
  language: string;
  /** 左端に表示する開始行番号。対象箇所の行番号と揃えるために使う。 */
  startLine?: number;
  /** 強調する行範囲（1 始まり・両端含む）。 */
  mark?: { start: number; end: number };
  className?: string;
}

/** 行番号付きのコードブロック。修正例の位置が分かるよう、強調行を指定できる。 */
export function CodeBlock({ code, language, startLine = 1, mark, className }: CodeBlockProps) {
  const lines = useMemo(() => highlightLines(code, language), [code, language]);
  return (
    <div className={className ? `code code--syntax ${className}` : 'code code--syntax'}>
      {lines.map((tokens, index) => {
        const lineNo = startLine + index;
        const marked = mark ? lineNo >= mark.start && lineNo <= mark.end : false;
        return (
          <div className={`code-line${marked ? ' is-marked' : ''}`} key={index}>
            <span className="code-line__no" aria-hidden="true">
              {lineNo}
            </span>
            <span className="code-line__text">
              {tokens.length > 0 ? <TokenSpans tokens={tokens} /> : '\u00A0'}
            </span>
          </div>
        );
      })}
    </div>
  );
}
