import { describe, expect, it } from 'vitest';
import { Lexer } from '../../compiler/lexer/Lexer';
import { generateDFADot } from '../../compiler/lexer/DFA';

describe('CYRA Lexer', () => {
  it('recognizes all 10 reserved words accurately', () => {
    const src = 'module define num dec text bool guard fallback while for';
    const res = new Lexer(src).tokenize();
    expect(res.errors).toHaveLength(0);
    expect(res.tokens).toHaveLength(10);
    expect(res.summary.reservedWords).toBe(10);
    expect(res.tokens.filter((t) => t.type === 'KEYWORD').map((t) => t.lexeme)).toEqual([
      'module',
      'define',
      'guard',
      'fallback',
      'while',
      'for',
    ]);
    expect(res.tokens.filter((t) => t.type === 'DATA_TYPE').map((t) => t.lexeme)).toEqual([
      'num',
      'dec',
      'text',
      'bool',
    ]);
  });

  it('recognizes identifiers, literals, and booleans', () => {
    const src = `define num count_1 = 42; define dec pi = 3.14; define text s = "hi\\n"; define char c = 'a'; define bool ok = true && false;`;
    const res = new Lexer(src).tokenize();
    expect(res.errors).toHaveLength(0);
    expect(res.summary.integerLiterals).toBe(1);
    expect(res.summary.decimalLiterals).toBe(1);
    expect(res.summary.stringLiterals).toBe(1);
    expect(res.summary.charLiterals).toBe(1);
    expect(res.summary.booleanLiterals).toBe(2);
  });

  it('applies longest-match rule for multi-character operators', () => {
    const src = 'a >= b <= c == d != e += 1 -= 1 *= 2 /= 2 ++ -- && || !';
    const res = new Lexer(src).tokenize();
    expect(res.errors).toHaveLength(0);
    const ops = res.tokens.filter((t) => t.type === 'OPERATOR').map((t) => t.lexeme);
    expect(ops).toEqual(['>=', '<=', '==', '!=', '+=', '-=', '*=', '/=', '++', '--', '&&', '||', '!']);
  });

  it('recognizes all delimiters and skips comments', () => {
    const src = `
      // single line comment
      /* multi
         line comment */
      ( ) { } [ ] ; , .
    `;
    const res = new Lexer(src).tokenize();
    expect(res.errors).toHaveLength(0);
    expect(res.summary.commentsSkipped).toBe(2);
    expect(res.summary.delimiters).toBe(9);
  });

  it('reports lexical errors for invalid characters, unterminated strings, and malformed decimals', () => {
    const src = `
      define num x = 10$;
      define text s = "unterminated
      define dec d = 12.;
    `;
    const res = new Lexer(src).tokenize();
    expect(res.errors.length).toBeGreaterThanOrEqual(3);
    expect(res.errorStates.has('qERR')).toBe(true);
  });

  it('reports lexical errors for digit-prefixed identifiers and numbers with letters', () => {
    const res = new Lexer('define num x = 9832u4983; define dec y = 12.5abc;').tokenize();
    expect(res.errors).toHaveLength(2);
    expect(res.errors[0].code).toBe('LEX004');
    expect(res.errors[1].code).toBe('LEX004');
    expect(res.errorStates.has('qERR')).toBe(true);
  });

  it('generates valid Graphviz DOT for both complete and execution modes', () => {
    const res = new Lexer('define num x = 10;').tokenize();
    const completeDot = generateDFADot({
      mode: 'complete',
      traversedStates: res.traversedStates,
      traversedEdges: res.traversedEdges,
      errorStates: res.errorStates,
    });
    const execDot = generateDFADot({
      mode: 'execution',
      traversedStates: res.traversedStates,
      traversedEdges: res.traversedEdges,
      errorStates: res.errorStates,
    });
    expect(completeDot).toContain('digraph CYRA_LEXICAL_DFA');
    expect(completeDot).toContain('qERR');
    expect(execDot).toContain('q0 -> q1');
  });
});
