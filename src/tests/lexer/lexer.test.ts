import { describe, expect, it } from 'vitest';
import { Lexer } from '../../compiler/lexer/Lexer';
import { generateDFADot } from '../../compiler/lexer/DFA';

describe('CYRA Lexer (Pure Cyber-CYRA)', () => {
  it('recognizes all 10 reserved words accurately', () => {
    const src = 'module define num dec text bool guard fallback cycle scan';
    const res = new Lexer(src).tokenize();
    expect(res.errors).toHaveLength(0);
    expect(res.tokens).toHaveLength(10);
    expect(res.summary.reservedWords).toBe(10);
    expect(res.tokens.filter((t) => t.type === 'KEYWORD').map((t) => t.lexeme)).toEqual([
      'module',
      'define',
      'guard',
      'fallback',
      'cycle',
      'scan',
    ]);
    expect(res.tokens.filter((t) => t.type === 'DATA_TYPE').map((t) => t.lexeme)).toEqual([
      'num',
      'dec',
      'text',
      'bool',
    ]);
  });

  it('recognizes identifiers, literals, and allow/deny booleans', () => {
    const src = `define num count_1 = 42; define dec pi = 3.14; define text s = "hi\\n"; define char c = 'a'; define bool ok = allow and deny;`;
    const res = new Lexer(src).tokenize();
    expect(res.errors).toHaveLength(0);
    expect(res.summary.integerLiterals).toBe(1);
    expect(res.summary.decimalLiterals).toBe(1);
    expect(res.summary.stringLiterals).toBe(1);
    expect(res.summary.charLiterals).toBe(1);
    expect(res.summary.booleanLiterals).toBe(2);
  });

  it('recognizes all Cyber word operators and assignment =', () => {
    const src =
      'x = a boost b drain c amp d split e rem 2 match 1 mismatch 2 over 3 under 4 atleast 5 atmost 6 and allow or invert deny bump drop';
    const res = new Lexer(src).tokenize();
    expect(res.errors).toHaveLength(0);
    const ops = res.tokens.filter((t) => t.type === 'OPERATOR').map((t) => t.lexeme);
    expect(ops).toEqual([
      '=',
      'boost',
      'drain',
      'amp',
      'split',
      'rem',
      'match',
      'mismatch',
      'over',
      'under',
      'atleast',
      'atmost',
      'and',
      'or',
      'invert',
      'bump',
      'drop',
    ]);
  });

  it('rejects legacy C++ symbol operators in Pure Cyber-CYRA mode', () => {
    const src = 'define num x = 10 + 20; guard (x >= 5 && x != 0) { x++; }';
    const res = new Lexer(src).tokenize();
    expect(res.errors.length).toBeGreaterThanOrEqual(4);
    expect(res.errors[0].suggestion).toContain('boost');
    expect(res.errorStates.has('qERR')).toBe(true);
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
    const res = new Lexer('define num x = 10 boost 2;').tokenize();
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
    expect(execDot).toContain('q1 -> q6');
  });
});
