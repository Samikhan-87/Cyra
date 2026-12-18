import { describe, expect, it } from 'vitest';
import { Lexer } from '../../compiler/lexer/Lexer';
import { CyraCompiler } from '../../compiler/pipeline/Compiler';
import {
  buildProgramDFAViews,
  buildProgramTokenDFA,
  extractStateLexemes,
  generateDFADot,
  generateProgramDFADot,
  generateProgressiveDFADot,
} from '../../compiler/lexer/DFA';
import { GRAMMAR_PRESETS } from '../../compiler/syntax/grammarPresets';
import { runSyntaxAnalysis } from '../../compiler/syntax/syntaxEngine';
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

  it('builds genuinely distinct character-level prefix-tree DFAs per program with progressive step trace', () => {
    const progA = new Lexer('define num a = 20;').tokenize();
    const progB = new Lexer('define dec sami = 777 boost 98u;').tokenize();

    const dfaA = buildProgramTokenDFA(progA);
    const dfaB = buildProgramTokenDFA(progB);

    // Strictly distinct states & transitions between two programs (using dynamic S0..Sn states)
    expect(dfaA.states[0].id).toBe('S0');
    expect(dfaA.states.length).not.toBe(dfaB.states.length);
    const acceptedA = dfaA.chains.map((c) => c.lexeme);
    const acceptedB = dfaB.chains.map((c) => c.lexeme);
    expect(acceptedA).toContain('20');
    expect(acceptedA).not.toContain('sami');
    expect(acceptedB).toContain('sami');
    expect(acceptedB).toContain('777');
    expect(acceptedB).toContain('98u');

    // Shared prefix merging: 'define' and 'dec' share S0 -> d -> e
    const dTransitionsFromS0 = dfaB.transitions.filter((t) => t.from === 'S0' && t.label === 'd');
    expect(dTransitionsFromS0).toHaveLength(1);
    const eState = dTransitionsFromS0[0].to;
    const eTransitions = dfaB.transitions.filter((t) => t.from === eState && t.label === 'e');
    expect(eTransitions).toHaveLength(1);

    // Progressive step trace starts at Step 1 (S0 -> S1 only) and builds incrementally
    expect(dfaA.progressiveSteps.length).toBeGreaterThan(2);
    expect(dfaA.progressiveSteps[0].visibleStateIds).toEqual(['S0', 'S1']);
    expect(dfaA.progressiveSteps[1].visibleStateIds).toEqual(['S0', 'S1', 'S2']);

    const step1Dot = generateProgressiveDFADot(dfaA, 0);
    expect(step1Dot).toContain('digraph CYRA_PROGRESSIVE_DFA');
    expect(step1Dot).toContain('S0 -> S1');
    expect(step1Dot).not.toContain('S2');
    expect(step1Dot).toContain('dfa-node-active');
    expect(step1Dot).toContain('dfa-edge-active');

    const step2Dot = generateProgressiveDFADot(dfaA, 1);
    expect(step2Dot).toContain('S0 -> S1');
    expect(step2Dot).toContain('S1 -> S2');
    expect(step2Dot).not.toContain('S3');

    // Views list progressive Step 1..N and Full Input DFA View (no static 22-state 'complete' entry)
    const viewsB = buildProgramDFAViews(progB);
    expect(viewsB[0].id).toBe('step:0');
    expect(viewsB[0].label).toContain('Step 1: State S0');
    expect(viewsB.some((v) => v.id === 'complete')).toBe(false);
    expect(viewsB[viewsB.length - 1].id).toBe('execution');

    // Error halting in progressive DFA (98u is malformed number at source order end of progB)
    expect(dfaB.haltedErrorStepIndex).not.toBeNull();
    const haltDot = generateProgressiveDFADot(dfaB, dfaB.haltedErrorStepIndex!);
    expect(haltDot).toContain('ERROR');
    expect(haltDot).toContain('LEX004');
    expect(haltDot).toContain('dfa-node-error');
    expect(haltDot).toContain('dfa-edge-error');

    // Full Input DFA DOT rendering
    const fullProgDot = generateProgramDFADot(dfaB, 'execution');
    expect(fullProgDot).toContain('digraph CYRA_PROGRAM_DFA');
    expect(fullProgDot).toContain('sami');
    expect(fullProgDot).toContain('777');
    expect(fullProgDot).toContain('ERROR');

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

  it('enforces strict Phase 01 vs Phase 02 separation and halts progressive DFA at red error states', () => {
    // 1. Syntax-error program (missing semicolon): 0 lexical errors, all tokens produced cleanly, no halted error state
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
    expect(cleanDfa.haltedErrorStepIndex).toBeNull();

    // 2. Lexical-error program: Phase 01 routes to dynamic S<n> error states and Phase 02 keeps syntax errors[] empty
    const lexCode = 'module Bad { define num x = 10 + @; }';
    const lexErrRes = new Lexer(lexCode).tokenize();
    expect(lexErrRes.errors.length).toBeGreaterThanOrEqual(2);
    const errDfa = buildProgramTokenDFA(lexErrRes);
    const errStates = errDfa.states.filter((s) => s.isError);
    expect(errStates.length).toBeGreaterThanOrEqual(2);
    expect(errStates.every((s) => /^S\d+$/.test(s.id))).toBe(true);
    expect(errDfa.haltedErrorStepIndex).not.toBeNull();

    const haltedStep = errDfa.progressiveSteps[errDfa.haltedErrorStepIndex!];
    expect(haltedStep.isError).toBe(true);
    expect(haltedStep.lexeme).toBe('+');
    expect(haltedStep.errorCode).toBe('LEX001');

    const views = buildProgramDFAViews(lexErrRes);
    expect(views.some((v) => v.id === 'program-errors')).toBe(true);
    const errDot = generateProgramDFADot(errDfa, 'program-errors');
    expect(errDot).toContain('ERROR');
    expect(errDot).toContain('LEX001');
    expect(errDot).toContain('dfa-node-error');

    // Phase 02 runSyntaxAnalysis separates lexicalErrors[] from syntax errors[]
    const cyraGrammar = GRAMMAR_PRESETS[0];
    const syntaxCheck = runSyntaxAnalysis(lexCode, cyraGrammar, 'll1');
    expect(syntaxCheck.accepted).toBe(false);
    expect(syntaxCheck.lexicalErrors.length).toBeGreaterThanOrEqual(2);
    expect(syntaxCheck.errors).toHaveLength(0);
  });
});
