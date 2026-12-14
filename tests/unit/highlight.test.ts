import { describe, expect, it } from 'vitest';
import { highlightLines, type CodeToken } from '../../src/lib/highlight';

function join(tokens: CodeToken[]): string {
  return tokens.map((token) => token.text).join('');
}

function kindOf(tokens: CodeToken[], text: string): string | undefined {
  return tokens.find((token) => token.text === text)?.kind;
}

describe('highlightLines', () => {
  it('Go のキーワード・関数・文字列・コメントを分類する', () => {
    const lines = highlightLines('func f() { // hi\n\treturn "x"\n}', 'go');
    expect(lines).toHaveLength(3);
    expect(join(lines[0])).toBe('func f() { // hi');
    expect(kindOf(lines[0], 'func')).toBe('keyword');
    expect(kindOf(lines[0], 'f')).toBe('function');
    expect(kindOf(lines[0], '// hi')).toBe('comment');
    expect(kindOf(lines[1], '"x"')).toBe('string');
    expect(kindOf(lines[1], 'return')).toBe('keyword');
  });

  it('改行を含む生文字列も行配列に分割する', () => {
    const lines = highlightLines('a := `x\ny`', 'go');
    expect(lines).toHaveLength(2);
    expect(kindOf(lines[0], '`x')).toBe('string');
    expect(kindOf(lines[1], 'y`')).toBe('string');
  });

  it('Python の # コメントとキーワードを分類する', () => {
    const [line] = highlightLines('def load(path):  # 読む', 'python');
    expect(kindOf(line, 'def')).toBe('keyword');
    expect(kindOf(line, 'load')).toBe('function');
    expect(kindOf(line, '# 読む')).toBe('comment');
  });

  it('SQL は大文字小文字を区別せずキーワードを分類する', () => {
    const [line] = highlightLines('SELECT count(*) FROM users WHERE id = 1', 'sql');
    expect(kindOf(line, 'SELECT')).toBe('keyword');
    expect(kindOf(line, 'FROM')).toBe('keyword');
    expect(kindOf(line, 'WHERE')).toBe('keyword');
    expect(kindOf(line, 'count')).toBe('builtin');
  });

  it('TypeScript のテンプレートリテラルとクラス名を分類する', () => {
    const lines = highlightLines('const user: User = { name: `a` };', 'typescript');
    expect(kindOf(lines[0], 'const')).toBe('keyword');
    expect(kindOf(lines[0], 'User')).toBe('type');
    expect(kindOf(lines[0], '`a`')).toBe('string');
  });
});
