import { describe, expect, it } from 'vitest';
import { generateLRAutomatonDot } from '../../compiler/syntax/bottomUp/lrAutomaton';
import { parseGrammarText } from '../../compiler/syntax/grammarModel';
import { GRAMMAR_PRESETS } from '../../compiler/syntax/grammarPresets';
import { runSyntaxAnalysis } from '../../compiler/syntax/syntaxEngine';
import type { ParserId } from '../../compiler/syntax/types';
import { CYRA_SAMPLES } from '../../samples/samples';

const cyraGrammar = GRAMMAR_PRESETS.find((g) => g.id === 'cyra-default')!;
const lr0Pure = GRAMMAR_PRESETS.find((g) => g.id === 'lr0-pure')!;
const clrVsLalr = GRAMMAR_PRESETS.find((g) => g.id === 'clr-vs-lalr')!;
const slrVsClr = GRAMMAR_PRESETS.find((g) => g.id === 'slr-conflict-clr-ok')!;
const opGrammar = GRAMMAR_PRESETS.find((g) => g.id === 'operator-expr')!;
const ambigGrammar = GRAMMAR_PRESETS.find((g) => g.id === 'ambiguous-expr')!;

const ALL_PARSERS: ParserId[] = [
  'recursive-descent',
  'predictive',
  'll1',
  'lr0',
  'slr1',
  'clr1',
  'lalr1',
  'operator-precedence',
];

describe('Bottom-Up Parsers: LR(0), SLR(1), CLR(1), LALR(1), Operator Precedence', () => {
  it('accepts valid Cyber-CYRA samples in SLR(1), CLR(1), and LALR(1)', () => {
    const sample = CYRA_SAMPLES.find((s) => s.id === 'student-management')!;
    for (const pid of ['slr1', 'clr1', 'lalr1'] as const) {
      const res = runSyntaxAnalysis(sample.code, cyraGrammar, pid);
      expect(res.accepted, `${pid} should accept StudentManagement`).toBe(true);
      expect(res.errors).toHaveLength(0);
      expect(res.parseTree?.symbol).toBe('Program');
    }
  });

  it('parses LR(0)-compatible grammar cleanly without conflicts across all LR parsers', () => {
    const input = '( id , ( id , id ) )';
    for (const pid of ['lr0', 'slr1', 'clr1', 'lalr1'] as const) {
      const res = runSyntaxAnalysis(input, lr0Pure, pid);
      expect(res.compatible).toBe(true);
      expect(res.parsingTable.conflicts).toHaveLength(0);
      expect(res.accepted).toBe(true);
    }
  });

  it('demonstrates SLR(1) S/R conflict resolved by CLR(1) and LALR(1)', () => {
    const slr = runSyntaxAnalysis('ptr id = id', slrVsClr, 'slr1');
    expect(slr.parsingTable.conflicts.some((c) => c.type === 'SHIFT/REDUCE')).toBe(true);
    expect(slr.compatible).toBe(false);

    const clr = runSyntaxAnalysis('ptr id = id', slrVsClr, 'clr1');
    expect(clr.compatible).toBe(true);
    expect(clr.parsingTable.conflicts).toHaveLength(0);
    expect(clr.accepted).toBe(true);

    const lalr = runSyntaxAnalysis('ptr id = id', slrVsClr, 'lalr1');
    expect(lalr.compatible).toBe(true);
    expect(lalr.parsingTable.conflicts).toHaveLength(0);
    expect(lalr.accepted).toBe(true);
  });

  it('merges 10 CLR(1) states into 7 LALR(1) states on Dragon Book Example 4.54', () => {
    const clr = runSyntaxAnalysis('c d c d', clrVsLalr, 'clr1');
    const lalr = runSyntaxAnalysis('c d c d', clrVsLalr, 'lalr1');

    expect(clr.automaton.states).toHaveLength(10);
    expect(lalr.automaton.states).toHaveLength(7);
    expect(lalr.automaton.lalrMerges?.some((m) => m.clrStateIds.length > 1)).toBe(true);
    expect(lalr.accepted).toBe(true);
  });

  it('detects Shift/Reduce conflicts on ambiguous grammar and Reduce/Reduce conflicts', () => {
    const sr = runSyntaxAnalysis('a boost b amp c', ambigGrammar, 'slr1');
    expect(sr.parsingTable.conflicts.some((c) => c.type === 'SHIFT/REDUCE')).toBe(true);

    const rrGrammar = parseGrammarText('S -> A | B\nA -> id\nB -> id', 'S');
    const rr = runSyntaxAnalysis('x', rrGrammar, 'slr1');
    expect(rr.parsingTable.conflicts.some((c) => c.type === 'REDUCE/REDUCE')).toBe(true);
  });

  it('runs Operator Precedence Parser with FIRSTVT/LASTVT, ⋖/≐/⋗ relations, and handle reductions', () => {
    const valid = runSyntaxAnalysis('a boost b amp ( 10 drain c )', opGrammar, 'operator-precedence');
    expect(valid.compatible).toBe(true);
    expect(valid.operatorPrecedence?.isValidOperatorGrammar).toBe(true);
    expect(valid.accepted).toBe(true);
    expect(valid.parseTree).not.toBeNull();
    expect(valid.automaton.dot).toContain('PrecedenceRelationGraph');
    expect(valid.automaton.secondaryDot).toContain('OperatorPrecedenceStateMachine');

    const invalid = runSyntaxAnalysis('a boost amp b', opGrammar, 'operator-precedence');
    expect(invalid.accepted).toBe(false);
    expect(invalid.errors.length).toBeGreaterThan(0);

    // Rejects non-operator grammar (with epsilon)
    const nonOp = runSyntaxAnalysis('a boost b', cyraGrammar, 'operator-precedence');
    expect(nonOp.compatible).toBe(false);
    expect(nonOp.accepted).toBe(false);
  });

  it('tests hello_world.cyra and arithmetic.cyra across all 8 parsers and rejects syntax errors', () => {
    const hello = CYRA_SAMPLES.find((s) => s.id === 'hello-world')!;
    const arith = CYRA_SAMPLES.find((s) => s.id === 'arithmetic')!;
    const missingSemi = 'module Bad { define num x = 10 }';
    const badExpr = 'module Bad { define num x = 10 boost amp 5; }';

    for (const pid of ALL_PARSERS) {
      const helloRes = runSyntaxAnalysis(hello.code, cyraGrammar, pid);
      expect(helloRes.accepted, `${pid} should accept hello_world.cyra`).toBe(true);
      expect(helloRes.lexerTokens?.length ?? 0).toBeGreaterThan(0);
      expect(helloRes.automaton.dot).not.toContain('\\\\n');
      expect(helloRes.parseTreeDot).not.toContain('\\\\n');

      const arithRes = runSyntaxAnalysis(arith.code, cyraGrammar, pid);
      expect(arithRes.accepted, `${pid} should accept arithmetic.cyra`).toBe(true);
      expect(arithRes.lexerTokens?.length ?? 0).toBeGreaterThan(0);

      if (pid === 'lr0') {
        expect(arithRes.parsingTable.conflicts.length).toBeGreaterThan(0);
        expect(arithRes.conflictResolutionSummary).toBeDefined();
        expect(arithRes.conflictResolutionSummary).toContain('shift-over-reduce');
      }

      if (pid === 'operator-precedence') {
        expect(arithRes.compatible).toBe(false);
        expect(arithRes.expressionOnlyMode?.active).toBe(true);
        expect(arithRes.expressionOnlyMode?.extractedExpressions.length).toBeGreaterThan(0);
        expect(arithRes.expressionOnlyMode?.activeExpression).toBe('10 amp 2 boost 5');
      }

      const errSemiRes = runSyntaxAnalysis(missingSemi, cyraGrammar, pid);
      expect(errSemiRes.accepted, `${pid} should reject missing semicolon`).toBe(false);
      expect(errSemiRes.errors.length).toBeGreaterThan(0);

      const errExprRes = runSyntaxAnalysis(badExpr, cyraGrammar, pid);
      expect(errExprRes.accepted, `${pid} should reject invalid expression`).toBe(false);
      expect(errExprRes.errors.length).toBeGreaterThan(0);
    }
  });

  it('renders clean multiline focused neighbourhood DOT without double-escaped newlines', () => {
    const arith = CYRA_SAMPLES.find((s) => s.id === 'arithmetic')!;
    const slr = runSyntaxAnalysis(arith.code, cyraGrammar, 'slr1');
    const focus = slr.automaton.states[0].id;
    const expectedNeighbors = new Set<string>([focus]);
    for (const tr of slr.automaton.transitions) {
      if (tr.from === focus || tr.to === focus) {
        expectedNeighbors.add(tr.from);
        expectedNeighbors.add(tr.to);
      }
    }

    const focusedDot = generateLRAutomatonDot(
      slr.automaton.states,
      slr.automaton.transitions,
      false,
      focus,
      undefined,
      focus
    );
    expect(focusedDot).not.toContain('\\\\n');
    expect(focusedDot).toContain('fontname="Courier"');
    expect(focusedDot).toContain('\\l');

    for (const st of slr.automaton.states) {
      if (!expectedNeighbors.has(st.id)) {
        expect(focusedDot).not.toContain(`"${st.id}" [shape=box`);
      }
    }
  });
});
