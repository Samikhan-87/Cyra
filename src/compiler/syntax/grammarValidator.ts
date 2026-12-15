import { isEpsilonRhs } from './grammarModel';
import type { Grammar, GrammarValidationResult } from './types';

export function validateGrammar(grammar: Grammar): GrammarValidationResult {
  const errors: string[] = [];
  const warnings: string[] = [];

  if (!grammar.startSymbol) {
    errors.push('Start symbol is missing.');
  } else if (!grammar.nonTerminals.includes(grammar.startSymbol)) {
    errors.push(`Start symbol '${grammar.startSymbol}' has no productions.`);
  }

  if (grammar.productions.length === 0) {
    errors.push('Grammar has no productions.');
  }

  // Reachability from startSymbol
  const reachable = new Set<string>();
  const queue: string[] = grammar.startSymbol ? [grammar.startSymbol] : [];
  while (queue.length > 0) {
    const cur = queue.shift()!;
    if (reachable.has(cur)) continue;
    reachable.add(cur);
    for (const p of grammar.productions) {
      if (p.lhs === cur) {
        for (const sym of p.rhs) {
          if (grammar.nonTerminals.includes(sym) && !reachable.has(sym)) {
            queue.push(sym);
          }
        }
      }
    }
  }

  const unreachableNonTerminals = grammar.nonTerminals.filter((nt) => !reachable.has(nt));
  if (unreachableNonTerminals.length > 0) {
    warnings.push(`Unreachable non-terminal(s): ${unreachableNonTerminals.join(', ')}`);
  }

  // Immediate left recursion detection
  const leftRecursiveSet = new Set<string>();
  for (const p of grammar.productions) {
    if (!isEpsilonRhs(p.rhs) && p.rhs[0] === p.lhs) {
      leftRecursiveSet.add(p.lhs);
    }
  }
  const leftRecursiveNonTerminals = Array.from(leftRecursiveSet);
  const hasLeftRecursion = leftRecursiveNonTerminals.length > 0;

  // Common prefix detection
  const commonPrefixSet = new Set<string>();
  const grouped = new Map<string, string[][]>();
  for (const p of grammar.productions) {
    if (!grouped.has(p.lhs)) grouped.set(p.lhs, []);
    grouped.get(p.lhs)!.push(p.rhs);
  }
  for (const [lhs, alts] of grouped.entries()) {
    const firstSyms = new Set<string>();
    for (const rhs of alts) {
      const head = rhs[0] ?? 'ε';
      if (firstSyms.has(head)) {
        commonPrefixSet.add(lhs);
      }
      firstSyms.add(head);
    }
  }
  const commonPrefixNonTerminals = Array.from(commonPrefixSet);
  const hasCommonPrefix = commonPrefixNonTerminals.length > 0;

  const hasEpsilon = grammar.productions.some((p) => isEpsilonRhs(p.rhs));

  // Operator grammar validation: no epsilon productions and no two adjacent non-terminals
  const operatorGrammarIssues: string[] = [];
  const ntSet = new Set(grammar.nonTerminals);
  for (const p of grammar.productions) {
    if (isEpsilonRhs(p.rhs)) {
      operatorGrammarIssues.push(`Production ${p.lhs} -> ε is not allowed in an operator grammar.`);
    }
    for (let i = 0; i < p.rhs.length - 1; i++) {
      if (ntSet.has(p.rhs[i]) && ntSet.has(p.rhs[i + 1])) {
        operatorGrammarIssues.push(
          `Adjacent non-terminals '${p.rhs[i]} ${p.rhs[i + 1]}' in ${p.lhs} -> ${p.rhs.join(' ')}.`
        );
      }
    }
  }
  const isOperatorGrammar = operatorGrammarIssues.length === 0 && grammar.productions.length > 0;

  return {
    valid: errors.length === 0,
    errors,
    warnings,
    hasLeftRecursion,
    leftRecursiveNonTerminals,
    hasCommonPrefix,
    commonPrefixNonTerminals,
    hasEpsilon,
    unreachableNonTerminals,
    isOperatorGrammar,
    operatorGrammarIssues,
  };
}
