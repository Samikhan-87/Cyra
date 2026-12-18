import { describe, expect, it } from 'vitest';
import { GRAMMAR_PRESETS } from '../../compiler/syntax/grammarPresets';
import { parseGrammarText } from '../../compiler/syntax/grammarModel';
import { runSyntaxAnalysis } from '../../compiler/syntax/syntaxEngine';
import {
  compactParseTree,
  countParseTreeNodes,
  generateParseTreeDot,
} from '../../compiler/syntax/parseTreeBuilder';
import { CYRA_SAMPLES } from '../../samples/samples';

const cyraGrammar = GRAMMAR_PRESETS.find((g) => g.id === 'cyra-default')!;
const exprGrammar = GRAMMAR_PRESETS.find((g) => g.id === 'cyra-expr-ll1')!;

describe('Top-Down Parsers: Recursive Descent, Non-Recursive Predictive, LL(1)', () => {
  it('accepts valid Cyber-CYRA samples across all 3 top-down parsers', () => {
    const validIds = [
      'arithmetic',
      'hello-world',
      'variables',
      'conditionals',
      'while-loop',
      'for-loop',
      'functions',
      'strings',
      'booleans',
      'student-management',
    ];

    for (const sampleId of validIds) {
      const sample = CYRA_SAMPLES.find((s) => s.id === sampleId)!;
      for (const parserId of ['recursive-descent', 'predictive', 'll1'] as const) {
        const res = runSyntaxAnalysis(sample.code, cyraGrammar, parserId);
        expect(res.accepted, `${parserId} should accept ${sample.title}`).toBe(true);
        expect(res.errors).toHaveLength(0);
        expect(res.parseTree).not.toBeNull();
        expect(res.automaton.dot).toContain('digraph');
      }
    }
  });

  it('rejects missing semicolon, missing brace, invalid expressions, and lexical errors', () => {
    const missingSemi = `module Bad { define num x = 10 }`;
    const missingBrace = `module Bad { define num x = 10;`;
    const badExpr = `a boost amp b`;
    const lexErr = `module Bad { define num x = 10$; }`;

    for (const parserId of ['recursive-descent', 'predictive', 'll1'] as const) {
      const r1 = runSyntaxAnalysis(missingSemi, cyraGrammar, parserId);
      expect(r1.accepted).toBe(false);
      expect(r1.errors.length).toBeGreaterThan(0);

      const r2 = runSyntaxAnalysis(missingBrace, cyraGrammar, parserId);
      expect(r2.accepted).toBe(false);

      const r3 = runSyntaxAnalysis(badExpr, exprGrammar, parserId);
      expect(r3.accepted).toBe(false);

      const r4 = runSyntaxAnalysis(lexErr, cyraGrammar, parserId);
      expect(r4.accepted).toBe(false);
      expect(r4.lexicalErrors.length).toBeGreaterThan(0);
    }
  });

  it('detects LL(1) FIRST/FIRST & FIRST/FOLLOW conflicts and rejects left-recursive grammar', () => {
    const ambig = GRAMMAR_PRESETS.find((g) => g.id === 'ambiguous-expr')!;
    const lrRes = runSyntaxAnalysis('a boost b', ambig, 'll1');
    expect(lrRes.compatible).toBe(false);
    expect(lrRes.parsingTable.conflicts.length).toBeGreaterThan(0);
    expect(lrRes.accepted).toBe(false);

    const ffConflict = parseGrammarText("S -> i E t S S' | a\nS' -> e S | ε\nE -> b", 'S');
    const danglingElse = runSyntaxAnalysis('i b t a e a', ffConflict, 'll1');
    expect(danglingElse.parsingTable.conflicts.some((c) => c.type === 'FIRST/FOLLOW')).toBe(true);
  });

  it('compacts large parse trees and caps Graphviz DOT output safely', () => {
    const arith = CYRA_SAMPLES.find((s) => s.id === 'arithmetic')!;
    const res = runSyntaxAnalysis(arith.code, cyraGrammar, 'll1');
    expect(res.accepted).toBe(true);
    const fullCount = countParseTreeNodes(res.parseTree);
    const compacted = compactParseTree(res.parseTree);
    const compactCount = countParseTreeNodes(compacted);
    expect(compactCount).toBeLessThan(fullCount / 2);

    const boundedDot = generateParseTreeDot(res.parseTree, undefined, {
      compact: true,
      maxNodes: 160,
    });
    expect(boundedDot).toContain('digraph ParseTree');
    expect(boundedDot.length).toBeLessThan(28_000);
  });
});
