/**
 * 軽量な構文ハイライト。外部ライブラリを持ち込まず、差分ビューと結果画面の
 * コードに色を付けるための最小限のトークナイザ。完全なパーサではなく、
 * コメント・文字列・数値・識別子（キーワード / 組込型 / 型 / 関数）を
 * 見分ける程度に留める。行単位の配列で返すので、行番号付き表示と
 * 差分の行とそのまま対応できる。
 */

export type TokenKind =
  | 'plain'
  | 'keyword'
  | 'builtin'
  | 'type'
  | 'function'
  | 'string'
  | 'comment'
  | 'number'
  | 'operator'
  | 'punct';

export interface CodeToken {
  text: string;
  kind: TokenKind;
}

interface LanguageSpec {
  lineComment?: string;
  blockComment?: boolean;
  tripleQuotes?: boolean;
  keywords: Set<string>;
  builtins: Set<string>;
  types?: Set<string>;
}

const set = (words: string): Set<string> => new Set(words.split(/\s+/).filter(Boolean));

const GO_KEYWORDS = set(
  'break case chan const continue default defer else fallthrough for func go goto if import interface map package range return select struct switch type var',
);
const GO_BUILTINS = set(
  'append cap close complex copy delete imag len make new panic print println real recover bool byte error float32 float64 int int8 int16 int32 int64 rune string uint uint8 uint16 uint32 uint64 uintptr nil true false iota',
);

const TS_KEYWORDS = set(
  'abstract as async await break case catch class const continue debugger declare default delete do else enum export extends false finally for from function get if implements import in instanceof interface is keyof let new null of readonly return satisfies set static super switch this throw true try type typeof undefined var void while with yield',
);
const TS_BUILTINS = set(
  'Array Boolean Date Error JSON Map Math Number Object Promise RegExp Set String Symbol console document fetch globalThis module process require setTimeout setInterval clearTimeout clearInterval window',
);
const TS_TYPES = set(
  'any bigint boolean never number object string symbol unknown void Record Partial Pick Omit Readonly Exclude Extract NonNullable ReturnType Awaited',
);

const PY_KEYWORDS = set(
  'and as assert async await break class continue def del elif else except False finally for from global if import in is lambda None nonlocal not or pass raise return True try while with yield match case self',
);
const PY_BUILTINS = set(
  'abs bool bytes dict enumerate filter float format frozenset int isinstance iter len list map max min object open print range repr reversed round set sorted str sum super tuple type zip Exception ValueError TypeError KeyError RuntimeError IndexError AttributeError NotImplementedError',
);

const JAVA_KEYWORDS = set(
  'abstract assert break case catch class const continue default do else enum extends final finally for goto if implements import instanceof interface native new package private protected public return static strictfp super switch synchronized this throw throws transient try volatile while var record sealed permits yield true false null',
);
const JAVA_BUILTINS = set(
  'System String Integer Long Double Float Boolean Character Byte Short Object Math Thread Runnable Exception RuntimeException IllegalArgumentException IllegalStateException NullPointerException IOException List Map Set Optional Stream Collectors Objects Collections ArrayList HashMap HashSet LocalDate LocalDateTime Instant Duration ChronoUnit',
);

const SQL_KEYWORDS = set(
  'select from where and or not insert into values update set delete create table alter drop join left right inner outer full cross on group by order having limit offset as distinct union all case when then else end is null like in exists between primary key foreign references default returning with asc desc',
);
const SQL_BUILTINS = set(
  'count sum avg min max coalesce nullif lower upper now current_date current_timestamp cast round length substring trim',
);

const SPECS: Record<string, LanguageSpec> = {
  go: {
    lineComment: '//',
    blockComment: true,
    keywords: GO_KEYWORDS,
    builtins: GO_BUILTINS,
  },
  typescript: {
    lineComment: '//',
    blockComment: true,
    keywords: TS_KEYWORDS,
    builtins: TS_BUILTINS,
    types: TS_TYPES,
  },
  python: {
    lineComment: '#',
    tripleQuotes: true,
    keywords: PY_KEYWORDS,
    builtins: PY_BUILTINS,
  },
  java: {
    lineComment: '//',
    blockComment: true,
    tripleQuotes: true,
    keywords: JAVA_KEYWORDS,
    builtins: JAVA_BUILTINS,
  },
  sql: {
    lineComment: '--',
    blockComment: true,
    keywords: SQL_KEYWORDS,
    builtins: SQL_BUILTINS,
  },
};

const PLAIN_SPEC: LanguageSpec = { keywords: new Set(), builtins: new Set() };

const IDENT_START = /[A-Za-z_$]/;
const IDENT_PART = /[\w$]/;
const OPERATORS = new Set('+-*/%=<>!&|^~?:@'.split(''));
const PUNCT = new Set('(){}[],.;'.split(''));

/** 文字列やコメントに含まれる改行も行配列へ分割しながらトークン化する。 */
export function highlightLines(code: string, language: string): CodeToken[][] {
  const spec = SPECS[language] ?? PLAIN_SPEC;
  const lines: CodeToken[][] = [[]];
  let line = lines[0];
  let buffer = '';
  let kind: TokenKind = 'plain';

  function flush(): void {
    if (buffer) line.push({ text: buffer, kind });
    buffer = '';
  }

  function newline(): void {
    flush();
    line = [];
    lines.push(line);
    kind = 'plain';
  }

  function add(text: string, nextKind: TokenKind): void {
    const parts = text.split('\n');
    parts.forEach((part, index) => {
      if (index > 0) newline();
      if (!part) return;
      if (nextKind !== kind) {
        flush();
        kind = nextKind;
      }
      buffer += part;
    });
  }

  const length = code.length;
  let i = 0;

  while (i < length) {
    const ch = code[i];

    if (ch === '\n') {
      newline();
      i += 1;
      continue;
    }

    if (ch === ' ' || ch === '\t' || ch === '\r') {
      add(ch, 'plain');
      i += 1;
      continue;
    }

    if (spec.blockComment && ch === '/' && code[i + 1] === '*') {
      const close = code.indexOf('*/', i + 2);
      const stop = close === -1 ? length : close + 2;
      add(code.slice(i, stop), 'comment');
      i = stop;
      continue;
    }

    if (spec.lineComment && code.startsWith(spec.lineComment, i)) {
      const close = code.indexOf('\n', i);
      const stop = close === -1 ? length : close;
      add(code.slice(i, stop), 'comment');
      i = stop;
      continue;
    }

    if (spec.tripleQuotes && (code.startsWith("'''", i) || code.startsWith('"""', i))) {
      const quote = code.slice(i, i + 3);
      let j = i + 3;
      while (j < length) {
        if (code[j] === '\\') {
          j += 2;
          continue;
        }
        if (code.startsWith(quote, j)) {
          j += 3;
          break;
        }
        j += 1;
      }
      add(code.slice(i, j), 'string');
      i = j;
      continue;
    }

    if (ch === '"' || ch === "'" || ch === '`') {
      const allowNewline = ch === '`';
      let j = i + 1;
      while (j < length) {
        if (code[j] === '\\' && ch !== '`') {
          j += 2;
          continue;
        }
        if (code[j] === ch) {
          j += 1;
          break;
        }
        if (code[j] === '\n' && !allowNewline) {
          break;
        }
        j += 1;
      }
      add(code.slice(i, j), 'string');
      i = j;
      continue;
    }

    if (/[0-9]/.test(ch)) {
      const previous = i > 0 ? code[i - 1] : '';
      if (!previous || !IDENT_PART.test(previous)) {
        let j = i + 1;
        while (j < length && /[\w.]/.test(code[j])) j += 1;
        add(code.slice(i, j), 'number');
        i = j;
        continue;
      }
    }

    if (IDENT_START.test(ch)) {
      let j = i + 1;
      while (j < length && IDENT_PART.test(code[j])) j += 1;
      const word = code.slice(i, j);
      let k = j;
      while (k < length && (code[k] === ' ' || code[k] === '\t')) k += 1;
      const next = code[k] ?? '';
      add(word, classify(word, next, spec, language));
      i = j;
      continue;
    }

    if (OPERATORS.has(ch)) {
      let j = i + 1;
      while (j < length && OPERATORS.has(code[j])) j += 1;
      add(code.slice(i, j), 'operator');
      i = j;
      continue;
    }

    if (PUNCT.has(ch)) {
      add(ch, 'punct');
      i += 1;
      continue;
    }

    add(ch, 'plain');
    i += 1;
  }

  flush();
  return lines;
}

function classify(word: string, next: string, spec: LanguageSpec, language: string): TokenKind {
  const lookup = language === 'sql' ? word.toLowerCase() : word;
  if (spec.keywords.has(lookup)) return 'keyword';
  if (spec.builtins.has(lookup)) return 'builtin';
  if (spec.types?.has(lookup)) return 'type';
  // Go の識別子は大文字始まりでも関数や変数が多く、型と断定できない。
  if (language === 'go') return next === '(' ? 'function' : 'plain';
  if (/^[A-Z]/.test(word)) return next === '(' ? 'function' : 'type';
  return next === '(' ? 'function' : 'plain';
}
