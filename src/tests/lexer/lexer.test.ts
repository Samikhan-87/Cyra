import { describe, expect, it } from 'vitest';
import { Lexer } from '../../compiler/lexer/Lexer';
import { CyraCompiler } from '../../compiler/pipeline/Compiler';
import {
  buildProgramDFAViews,
  buildProgramTokenDFA,
  extractStateLexemes,
  generateDFADot,
  generateProgramDFADot,
} from '../../compiler/lexer/DFA';
import {
  CYRA_OPERATOR_SPECS,
  CYRA_RESERVED_WORD_SPECS,
} from '../../compiler/lexer/TokenTypes';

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

  it('builds genuinely distinct character-level prefix-tree DFAs per program', () => {
    const progA = new Lexer('define num a = 20;').tokenize();
    const progB = new Lexer('define dec sami = 777 boost 98u;').tokenize();

    const dfaA = buildProgramTokenDFA(progA);
    const dfaB = buildProgramTokenDFA(progB);

    // Strictly distinct states & transitions between two programs
    expect(dfaA.states.length).not.toBe(dfaB.states.length);
    const acceptedA = dfaA.chains.map((c) => c.lexeme);
    const acceptedB = dfaB.chains.map((c) => c.lexeme);
    expect(acceptedA).toContain('20');
    expect(acceptedA).not.toContain('sami');
    expect(acceptedB).toContain('sami');
    expect(acceptedB).toContain('777');
    expect(acceptedB).toContain('98u');

    // Shared prefix merging: 'define' and 'dec' share q0 -> d -> e
    const dTransitionsFromQ0 = dfaB.transitions.filter((t) => t.from === 'q0' && t.label === 'd');
    expect(dTransitionsFromQ0).toHaveLength(1);
    const eState = dTransitionsFromQ0[0].to;
    const eTransitions = dfaB.transitions.filter((t) => t.from === eState && t.label === 'e');
    expect(eTransitions).toHaveLength(1);

    // Views list State 1, State 2, ..., execution (Program DFA), and lastly complete (Master Language DFA)
    const viewsB = buildProgramDFAViews(progB);
    expect(viewsB[0].id).toBe('token:0');
    expect(viewsB[0].label).toContain('State 1');
    expect(viewsB[1].id).toBe('token:1');
    expect(viewsB[1].label).toContain('State 2');
    expect(viewsB[viewsB.length - 2].id).toBe('execution');
    expect(viewsB[viewsB.length - 1].id).toBe('complete');

    // DOT rendering for single token chain & full merged program DFA
    const token0Dot = generateProgramDFADot(dfaB, 'token:0');
    const fullProgDot = generateProgramDFADot(dfaB, 'execution');
    expect(token0Dot).toContain('digraph CYRA_PROGRAM_DFA');
    expect(token0Dot).toContain('define');
    expect(fullProgDot).toContain('sami');
    expect(fullProgDot).toContain('777');
    expect(fullProgDot).toContain('LEXICAL ERROR');
    expect(fullProgDot).toContain('qERR');

    // Legacy category-level state focus helper remains functional
    const lexemes = extractStateLexemes(progB);
    const q2Dot = generateDFADot({
      mode: 'state:q2',
      traversedStates: progB.traversedStates,
      traversedEdges: progB.traversedEdges,
      errorStates: progB.errorStates,
      stateLexemes: lexemes,
    });
    expect(q2Dot).toContain('777');
  });

  it('exposes complete CYRA reserved word and operator specifications', () => {
    expect(CYRA_RESERVED_WORD_SPECS).toHaveLength(10);
    expect(CYRA_OPERATOR_SPECS).toHaveLength(17);
    expect(CYRA_RESERVED_WORD_SPECS.map((r) => r.word)).toEqual([
      'module',
      'define',
      'num',
      'dec',
      'text',
      'bool',
      'guard',
      'fallback',
      'cycle',
      'scan',
    ]);
  });

  it('generates all tokens cleanly on syntax errors and routes lexical errors to qERR in DFA', () => {
    // 1. Syntax-error program (missing semicolon): 0 lexical errors, all tokens produced, no DFA errors
    const syntaxErrComp = CyraCompiler.compile('module Bad { define num x = 10 }', false);
    expect(syntaxErrComp.lexer.errors).toHaveLength(0);
    expect(syntaxErrComp.lexer.tokens.map((t) => t.lexeme)).toEqual([
      'module',
      'Bad',
      '{',
      'define',
      'num',
      'x',
      '=',
      '10',
      '}',
    ]);
    expect(syntaxErrComp.parser?.errors.length ?? 0).toBeGreaterThan(0);
    const cleanDfa = buildProgramTokenDFA(syntaxErrComp.lexer);
    expect(cleanDfa.states.some((s) => s.isError)).toBe(false);

    // 2. Lexical-error program: explicit qERR states + 'program-errors' view + DOT error transitions
    const lexErrRes = new Lexer('module Bad { define num x = 10 + @; }').tokenize();
    expect(lexErrRes.errors.length).toBeGreaterThanOrEqual(2);
    const errDfa = buildProgramTokenDFA(lexErrRes);
    const errStateIds = errDfa.states.filter((s) => s.isError).map((s) => s.id);
    expect(errStateIds).toContain('qERR1');
    expect(errStateIds).toContain('qERR2');

    const views = buildProgramDFAViews(lexErrRes);
    expect(views.some((v) => v.id === 'program-errors')).toBe(true);
    const errDot = generateProgramDFADot(errDfa, 'program-errors');
    expect(errDot).toContain('qERR1');
    expect(errDot).toContain('qERR2');
    expect(errDot).toContain('LEXICAL ERROR');
  });
});
