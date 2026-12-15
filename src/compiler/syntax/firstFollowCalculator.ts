import { EOF_SYMBOL, EPSILON, isEpsilonRhs } from './grammarModel';
import type { FirstFollowResult, Grammar } from './types';

export function computeFirstOfSequence(
  seq: string[],
  first: Record<string, string[]>,
  nullable: Record<string, boolean>,
  nonTerminals: Set<string>
): { firstSet: Set<string>; derivesEpsilon: boolean } {
  const result = new Set<string>();
  if (isEpsilonRhs(seq)) {
    return { firstSet: result, derivesEpsilon: true };
  }

  let allNullable = true;
  for (const sym of seq) {
    if (sym === EPSILON) continue;
    if (!nonTerminals.has(sym)) {
      result.add(sym);
      allNullable = false;
      break;
    }
    for (const f of first[sym] ?? []) {
      if (f !== EPSILON) result.add(f);
    }
    if (!nullable[sym]) {
      allNullable = false;
      break;
    }
  }

  return { firstSet: result, derivesEpsilon: allNullable };
}

export function computeFirstAndFollow(grammar: Grammar): FirstFollowResult {
  const ntSet = new Set(grammar.nonTerminals);
  const nullable: Record<string, boolean> = {};
  const firstSets: Record<string, Set<string>> = {};
  const followSets: Record<string, Set<string>> = {};

  for (const nt of grammar.nonTerminals) {
    nullable[nt] = false;
    firstSets[nt] = new Set<string>();
    followSets[nt] = new Set<string>();
  }

  // 1. Nullable fixed point
  let changed = true;
  while (changed) {
    changed = false;
    for (const prod of grammar.productions) {
      if (nullable[prod.lhs]) continue;
      if (isEpsilonRhs(prod.rhs)) {
        nullable[prod.lhs] = true;
        changed = true;
      } else if (prod.rhs.every((sym) => ntSet.has(sym) && nullable[sym])) {
        nullable[prod.lhs] = true;
        changed = true;
      }
    }
  }

  // 2. FIRST sets fixed point
  changed = true;
  while (changed) {
    changed = false;
    for (const prod of grammar.productions) {
      const target = firstSets[prod.lhs];
      if (!target) continue;

      if (isEpsilonRhs(prod.rhs)) {
        if (!target.has(EPSILON)) {
          target.add(EPSILON);
          changed = true;
        }
        continue;
      }

      let allNullable = true;
      for (const sym of prod.rhs) {
        if (sym === EPSILON) continue;
        if (!ntSet.has(sym)) {
          if (!target.has(sym)) {
            target.add(sym);
            changed = true;
          }
          allNullable = false;
          break;
        }
        for (const f of firstSets[sym]) {
          if (f !== EPSILON && !target.has(f)) {
            target.add(f);
            changed = true;
          }
        }
        if (!nullable[sym]) {
          allNullable = false;
          break;
        }
      }

      if (allNullable && !target.has(EPSILON)) {
        target.add(EPSILON);
        changed = true;
      }
    }
  }

  // 3. FOLLOW sets fixed point
  if (grammar.startSymbol && followSets[grammar.startSymbol]) {
    followSets[grammar.startSymbol].add(EOF_SYMBOL);
  }

  changed = true;
  while (changed) {
    changed = false;
    for (const prod of grammar.productions) {
      if (isEpsilonRhs(prod.rhs)) continue;
      for (let i = 0; i < prod.rhs.length; i++) {
        const B = prod.rhs[i];
        if (!ntSet.has(B)) continue;
        const followB = followSets[B];
        const beta = prod.rhs.slice(i + 1);

        let betaDerivesEps = true;
        for (const sym of beta) {
          if (sym === EPSILON) continue;
          if (!ntSet.has(sym)) {
            if (!followB.has(sym)) {
              followB.add(sym);
              changed = true;
            }
            betaDerivesEps = false;
            break;
          }
          for (const f of firstSets[sym]) {
            if (f !== EPSILON && !followB.has(f)) {
              followB.add(f);
              changed = true;
            }
          }
          if (!nullable[sym]) {
            betaDerivesEps = false;
            break;
          }
        }

        if (beta.length === 0 || betaDerivesEps) {
          for (const f of followSets[prod.lhs] ?? []) {
            if (!followB.has(f)) {
              followB.add(f);
              changed = true;
            }
          }
        }
      }
    }
  }

  const first: Record<string, string[]> = {};
  const follow: Record<string, string[]> = {};
  for (const nt of grammar.nonTerminals) {
    first[nt] = Array.from(firstSets[nt]);
    follow[nt] = Array.from(followSets[nt]);
  }

  return { nullable, first, follow };
}
