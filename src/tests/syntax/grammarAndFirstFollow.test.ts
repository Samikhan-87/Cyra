import { describe, expect, it } from 'vitest';
import { computeFirstAndFollow } from '../../compiler/syntax/firstFollowCalculator';
import { parseGrammarText } from '../../compiler/syntax/grammarModel';
import { GRAMMAR_PRESETS } from '../../compiler/syntax/grammarPresets';
import {
  eliminateImmediateLeftRecursion,
  leftFactorGrammar,
} from '../../compiler/syntax/grammarTransformer';
import { validateGrammar } from '../../compiler/syntax/grammarValidator';

describe('Grammar Model, Validation, FIRST/FOLLOW & Transformations', () => {
  it('computes accurate nullable, FIRST, and FOLLOW sets on LL(1) expression grammar', () => {
    const exprGrammar = GRAMMAR_PRESETS.find((g) => g.id === 'cyra-expr-ll1')!;
    const ff = computeFirstAndFollow(exprGrammar);

    expect(ff.nullable["E'"]).toBe(true);
    expect(ff.nullable["T'"]).toBe(true);
    expect(ff.nullable['E']).toBe(false);
    expect(ff.first['E']).toEqual(expect.arrayContaining(['(', 'id', 'int']));
    expect(ff.follow['E']).toEqual(expect.arrayContaining(['$', ')']));
    expect(ff.follow['T']).toEqual(expect.arrayContaining(['boost', 'drain', '$', ')']));
  });

  it('detects and eliminates immediate left recursion and common prefixes', () => {
    const demo = GRAMMAR_PRESETS.find((g) => g.id === 'left-recursive-demo')!;
    const val = validateGrammar(demo);
    expect(val.hasLeftRecursion).toBe(true);
    expect(val.leftRecursiveNonTerminals).toContain('E');
    expect(val.hasCommonPrefix).toBe(true);
    expect(val.commonPrefixNonTerminals).toContain('T');

    const noLr = eliminateImmediateLeftRecursion(demo);
    expect(noLr.logs.length).toBeGreaterThan(0);
    expect(validateGrammar(noLr.grammar).hasLeftRecursion).toBe(false);

    const factored = leftFactorGrammar(noLr.grammar);
    expect(factored.logs.length).toBeGreaterThan(0);
    expect(validateGrammar(factored.grammar).hasCommonPrefix).toBe(false);
  });

  it('validates operator grammar constraints cleanly', () => {
    const opGrammar = GRAMMAR_PRESETS.find((g) => g.id === 'operator-expr')!;
    expect(validateGrammar(opGrammar).isOperatorGrammar).toBe(true);

    const ll1Grammar = GRAMMAR_PRESETS.find((g) => g.id === 'cyra-expr-ll1')!;
    expect(validateGrammar(ll1Grammar).isOperatorGrammar).toBe(false);

    const adjacentNt = parseGrammarText('S -> A B\nA -> a\nB -> b', 'S');
    expect(validateGrammar(adjacentNt).isOperatorGrammar).toBe(false);
  });
});
