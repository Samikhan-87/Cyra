import { EPSILON, createGrammar, isEpsilonRhs } from './grammarModel';
import type { Grammar, GrammarTransformLog } from './types';

function freshNonTerminal(base: string, existing: Set<string>): string {
  let candidate = `${base}'`;
  while (existing.has(candidate)) {
    candidate += "'";
  }
  existing.add(candidate);
  return candidate;
}

export function eliminateImmediateLeftRecursion(grammar: Grammar): {
  grammar: Grammar;
  logs: GrammarTransformLog[];
} {
  const existingNTs = new Set(grammar.nonTerminals);
  const newProds: { lhs: string; rhs: string[] }[] = [];
  const logs: GrammarTransformLog[] = [];

  for (const nt of grammar.nonTerminals) {
    const prods = grammar.productions.filter((p) => p.lhs === nt);
    const recursive = prods.filter((p) => !isEpsilonRhs(p.rhs) && p.rhs[0] === nt);
    const nonRecursive = prods.filter((p) => isEpsilonRhs(p.rhs) || p.rhs[0] !== nt);

    if (recursive.length === 0 || nonRecursive.length === 0) {
      for (const p of prods) {
        newProds.push({ lhs: p.lhs, rhs: [...p.rhs] });
      }
      continue;
    }

    const prime = freshNonTerminal(nt, existingNTs);
    const before = prods.map((p) => `${p.lhs} -> ${p.rhs.join(' ')}`);
    const after: string[] = [];

    for (const beta of nonRecursive) {
      const rhs = isEpsilonRhs(beta.rhs) ? [prime] : [...beta.rhs, prime];
      newProds.push({ lhs: nt, rhs });
      after.push(`${nt} -> ${rhs.join(' ')}`);
    }

    for (const alphaProd of recursive) {
      const alpha = alphaProd.rhs.slice(1);
      const rhs = [...alpha, prime];
      newProds.push({ lhs: prime, rhs });
      after.push(`${prime} -> ${rhs.join(' ')}`);
    }

    newProds.push({ lhs: prime, rhs: [EPSILON] });
    after.push(`${prime} -> ${EPSILON}`);

    logs.push({
      kind: 'left-recursion-elimination',
      nonTerminal: nt,
      before,
      after,
      explanation: `Eliminated immediate left recursion on '${nt}' by introducing '${prime}' with right-recursive tail and ε-production.`,
    });
  }

  return {
    grammar: createGrammar(
      `${grammar.id}-nolr`,
      grammar.name,
      grammar.description,
      grammar.startSymbol,
      newProds
    ),
    logs,
  };
}

export function leftFactorGrammar(grammar: Grammar): {
  grammar: Grammar;
  logs: GrammarTransformLog[];
} {
  const existingNTs = new Set(grammar.nonTerminals);
  const newProds: { lhs: string; rhs: string[] }[] = [];
  const logs: GrammarTransformLog[] = [];

  for (const nt of grammar.nonTerminals) {
    const prods = grammar.productions.filter((p) => p.lhs === nt);
    const byFirst = new Map<string, string[][]>();

    for (const p of prods) {
      const key = p.rhs[0] ?? EPSILON;
      if (!byFirst.has(key)) byFirst.set(key, []);
      byFirst.get(key)!.push(p.rhs);
    }

    let factoredThisNt = false;
    const before = prods.map((p) => `${p.lhs} -> ${p.rhs.join(' ')}`);
    const after: string[] = [];

    for (const [prefixSym, group] of byFirst.entries()) {
      if (group.length < 2 || prefixSym === EPSILON) {
        for (const rhs of group) {
          newProds.push({ lhs: nt, rhs: [...rhs] });
          after.push(`${nt} -> ${rhs.join(' ')}`);
        }
        continue;
      }

      factoredThisNt = true;
      // Compute longest common prefix across group
      let prefixLen = 1;
      while (true) {
        const candidate = group[0][prefixLen];
        if (!candidate) break;
        if (group.every((g) => g[prefixLen] === candidate)) {
          prefixLen++;
        } else {
          break;
        }
      }

      const commonPrefix = group[0].slice(0, prefixLen);
      const prime = freshNonTerminal(nt, existingNTs);

      const mainRhs = [...commonPrefix, prime];
      newProds.push({ lhs: nt, rhs: mainRhs });
      after.push(`${nt} -> ${mainRhs.join(' ')}`);

      for (const alt of group) {
        const suffix = alt.slice(prefixLen);
        const tailRhs = suffix.length > 0 ? suffix : [EPSILON];
        newProds.push({ lhs: prime, rhs: tailRhs });
        after.push(`${prime} -> ${tailRhs.join(' ')}`);
      }
    }

    if (factoredThisNt) {
      logs.push({
        kind: 'left-factoring',
        nonTerminal: nt,
        before,
        after,
        explanation: `Factored shared prefix(es) in '${nt}' to make deterministic LL(1) selection possible.`,
      });
    }
  }

  return {
    grammar: createGrammar(
      `${grammar.id}-factored`,
      grammar.name,
      grammar.description,
      grammar.startSymbol,
      newProds
    ),
    logs,
  };
}
