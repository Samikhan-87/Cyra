import { describe, expect, it } from 'vitest';
import { Lexer } from '../../compiler/lexer/Lexer';
import { simulateMinDfa } from '../../compiler/lexer/regexToDfa';
import {
  buildCodeTokenDFAs,
  buildPerTokenDFAs,
  CYRA_TOKEN_DFA_SPECS,
  escapeRegexLiteral,
  getCompiledTokenDFA,
} from '../../compiler/lexer/tokenDfaSpecs';

/**
 * Helper: runs the actual CYRA Lexer on `input` and reports whether the lexer
 * emits a single token matching the spec's token category covering the whole input.
 */
function lexerMatchesToken(specId: string, input: string): {
  matched: boolean;
  actual: string;
} {
  if (input.length === 0) return { matched: false, actual: 'EMPTY' };

  const res = new Lexer(input).tokenize();

  if (specId === 'WHITESPACE') {
    const matched =
      res.errors.length === 0 &&
      res.tokens.length === 0 &&
      res.summary.commentsSkipped === 0;
    return { matched, actual: matched ? 'WHITESPACE' : 'NOT_WHITESPACE' };
  }

  if (specId === 'COMMENT') {
    const hasNewline = input.includes('\n');
    const matched =
      !hasNewline &&
      res.errors.length === 0 &&
      res.tokens.length === 0 &&
      res.summary.commentsSkipped === 1 &&
      res.dfaTrace.some((s) => s.toState === 'q9');
    return { matched, actual: matched ? 'LINE_COMMENT' : 'NOT_LINE_COMMENT' };
  }

  if (specId === 'BLOCK_COMMENT') {
    const matched =
      res.errors.length === 0 &&
      res.tokens.length === 0 &&
      res.summary.commentsSkipped === 1 &&
      res.dfaTrace.some((s) => s.toState === 'q12');
    return { matched, actual: matched ? 'BLOCK_COMMENT' : 'NOT_BLOCK_COMMENT' };
  }

  if (res.errors.length > 0 || res.tokens.length !== 1) {
    return {
      matched: false,
      actual:
        res.errors.length > 0
          ? `ERROR(${res.errors[0].code})`
          : `TOKENS(${res.tokens.map((t) => t.type).join(',')})`,
    };
  }

  const tok = res.tokens[0];
  const fullSpan = tok.startOffset === 0 && tok.endOffset === input.length;
  return {
    matched: fullSpan && tok.type === specId,
    actual: tok.type,
  };
}

describe('RE -> NFA (Thompson) -> DFA (Subset) -> Minimized DFA', () => {
  it('compiles every CYRA token regex with q0 start state and valid minimization counts', () => {
    for (const spec of CYRA_TOKEN_DFA_SPECS) {
      const { dfa } = getCompiledTokenDFA(spec.id);
      expect(dfa.startState).toBe('q0');
      expect(dfa.states[0].id).toBe('q0');
      expect(dfa.states[0].isStart).toBe(true);
      expect(dfa.acceptStates.length).toBeGreaterThan(0);

      // Minimization never increases state count
      expect(dfa.pipeline.minDfaStates).toBeLessThanOrEqual(dfa.pipeline.rawDfaStates);
      expect(dfa.pipeline.nfaStates).toBeGreaterThan(0);
      expect(dfa.pipeline.rawDfaStates).toBeGreaterThan(0);
    }
  });

  it('produces classic minimal states for core patterns (including BLOCK_COMMENT two-way loop)', () => {
    const ident = getCompiledTokenDFA('IDENTIFIER').dfa;
    const intDfa = getCompiledTokenDFA('INTEGER').dfa;
    const decDfa = getCompiledTokenDFA('DECIMAL').dfa;
    const blkDfa = getCompiledTokenDFA('BLOCK_COMMENT').dfa;

    expect(ident.states.map((s) => s.id)).toEqual(['q0', 'q1']);
    expect(ident.acceptStates).toEqual(['q1']);

    expect(intDfa.states.map((s) => s.id)).toEqual(['q0', 'q1']);
    expect(intDfa.acceptStates).toEqual(['q1']);

    expect(decDfa.states.map((s) => s.id)).toEqual(['q0', 'q1', 'q2', 'q3']);
    expect(decDfa.acceptStates).toEqual(['q3']);

    // Classic 5-state minimized /* ... */ DFA with two-way transition between comment body & '*'
    expect(blkDfa.states.length).toBe(5);
    expect(blkDfa.acceptStates).toHaveLength(1);
    const hasTwoWay = blkDfa.transitions.some((a) =>
      blkDfa.transitions.some((b) => a.from === b.to && a.to === b.from && a.from !== a.to)
    );
    expect(hasTwoWay).toBe(true);
  });

  it('matches every valid and invalid sample against the actual CYRA Lexer', () => {
    const mismatches: string[] = [];

    for (const spec of CYRA_TOKEN_DFA_SPECS) {
      const { dfa } = getCompiledTokenDFA(spec.id);

      for (const sample of spec.validSamples) {
        const sim = simulateMinDfa(dfa, sample);
        const lex = lexerMatchesToken(spec.id, sample);
        expect(sim.accepted, `${spec.id} DFA should accept ${JSON.stringify(sample)}`).toBe(true);
        if (sim.accepted !== lex.matched) {
          mismatches.push(
            `[${spec.id}] valid ${JSON.stringify(sample)}: DFA=${sim.accepted} vs Lexer=${lex.actual}`
          );
        }
      }

      for (const sample of spec.invalidSamples) {
        const sim = simulateMinDfa(dfa, sample);
        const lex = lexerMatchesToken(spec.id, sample);
        expect(sim.accepted, `${spec.id} DFA should reject ${JSON.stringify(sample)}`).toBe(false);
        if (sim.accepted !== lex.matched) {
          mismatches.push(
            `[${spec.id}] invalid ${JSON.stringify(sample)}: DFA=${sim.accepted} vs Lexer=${lex.actual}`
          );
        }
      }
    }

    expect(mismatches).toEqual([]);
  });

  it('documents the expected lexer-priority mismatch when IDENTIFIER regex tests reserved words', () => {
    const ident = getCompiledTokenDFA('IDENTIFIER').dfa;
    const sim = simulateMinDfa(ident, 'module');
    const lex = lexerMatchesToken('IDENTIFIER', 'module');

    // Pure IDENTIFIER regex accepts 'module', while Lexer prioritizes KEYWORD
    expect(sim.accepted).toBe(true);
    expect(lex.matched).toBe(false);
    expect(lex.actual).toBe('KEYWORD');
  });

  it('produces exact character-by-character simulation steps for both accepted and rejected lexemes', () => {
    const dec = getCompiledTokenDFA('DECIMAL').dfa;

    const ok = simulateMinDfa(dec, '3.14');
    expect(ok.accepted).toBe(true);
    expect(ok.steps).toHaveLength(4);
    expect(ok.steps.map((s) => `${s.fromState}->${s.toState}`)).toEqual([
      'q0->q1',
      'q1->q2',
      'q2->q3',
      'q3->q3',
    ]);

    const bad = simulateMinDfa(dec, '3.x');
    expect(bad.accepted).toBe(false);
    expect(bad.steps).toHaveLength(3);
    expect(bad.steps[2].isError).toBe(true);
    expect(bad.steps[2].toState).toBeNull();
    expect(bad.rejectionReason).toContain('q2');
  });

  it('builds minimized DFAs strictly for the tokens generated by the current code', () => {
    const code = 'module Mini { define num age = 20; emit(age); }';
    const lexRes = new Lexer(code).tokenize();
    expect(lexRes.errors).toHaveLength(0);

    const codeDfas = buildCodeTokenDFAs(lexRes.tokens);
    const ids = codeDfas.map((d) => d.id);

    // Must include exact combined DFA and ONLY token types actually emitted
    expect(ids[0]).toBe('ALL_CODE_TOKENS');
    expect(ids).toContain('KEYWORD');
    expect(ids).toContain('DATA_TYPE');
    expect(ids).toContain('IDENTIFIER');
    expect(ids).toContain('INTEGER');
    expect(ids).toContain('OPERATOR');
    expect(ids).toContain('DELIMITER');

    // Must NOT include token types absent from the code
    expect(ids).not.toContain('DECIMAL');
    expect(ids).not.toContain('STRING');
    expect(ids).not.toContain('CHAR');
    expect(ids).not.toContain('BOOLEAN');
    expect(ids).not.toContain('BLOCK_COMMENT');
    expect(ids).not.toContain('COMMENT');

    // Combined DFA accepts every generated token and rejects unrelated tokens
    const allDfa = codeDfas[0].dfa;
    for (const tok of lexRes.tokens) {
      expect(simulateMinDfa(allDfa, tok.lexeme).accepted).toBe(true);
    }
    expect(simulateMinDfa(allDfa, 'fallback').accepted).toBe(false);
    expect(simulateMinDfa(allDfa, 'boost').accepted).toBe(false);
    expect(simulateMinDfa(allDfa, '999').accepted).toBe(false);

    // KEYWORD DFA only accepts keywords present in this code (module, define), not guard/scan
    const kwDfa = codeDfas.find((d) => d.id === 'KEYWORD')!.dfa;
    expect(simulateMinDfa(kwDfa, 'module').accepted).toBe(true);
    expect(simulateMinDfa(kwDfa, 'define').accepted).toBe(true);
    expect(simulateMinDfa(kwDfa, 'guard').accepted).toBe(false);
    expect(simulateMinDfa(kwDfa, 'scan').accepted).toBe(false);

    // Empty token stream yields no DFAs
    expect(buildCodeTokenDFAs([])).toEqual([]);

    // Special regex characters in string/delimiter tokens are escaped safely
    const specialCode = 'emit("a(b)+c[0]?.*");';
    const specialLex = new Lexer(specialCode).tokenize();
    expect(specialLex.errors).toHaveLength(0);
    const specialAll = buildCodeTokenDFAs(specialLex.tokens)[0].dfa;
    expect(simulateMinDfa(specialAll, '"a(b)+c[0]?.*"').accepted).toBe(true);
    expect(simulateMinDfa(specialAll, '(').accepted).toBe(true);
    expect(escapeRegexLiteral('(a+b)')).toBe('\\(a\\+b\\)');
  });

  it('builds one minimized DFA per unique generated token, error DFAs for lexical errors, and Full DFA at the end', () => {
    const code = 'module Mini { define num age = 20; emit(age); }';
    const lexRes = new Lexer(code).tokenize();
    const entries = buildPerTokenDFAs(lexRes.tokens, lexRes.errors);

    // Last entry is Full DFA
    expect(entries[entries.length - 1].kind).toBe('full');
    expect(entries[entries.length - 1].id).toBe('FULL_DFA');

    // 'module' entry exists and accepts ONLY 'module'
    const modEntry = entries.find((e) => e.kind === 'token' && e.lexeme === 'module');
    expect(modEntry).toBeDefined();
    expect(simulateMinDfa(modEntry!.dfa, 'module').accepted).toBe(true);
    expect(simulateMinDfa(modEntry!.dfa, 'define').accepted).toBe(false);

    // Repeated token 'age' is deduplicated with count === 2
    const ageEntries = entries.filter((e) => e.kind === 'token' && e.lexeme === 'age');
    expect(ageEntries).toHaveLength(1);
    expect(ageEntries[0].count).toBe(2);

    // Full DFA accepts every generated token and rejects unrelated words
    const fullDfa = entries[entries.length - 1].dfa;
    for (const tok of lexRes.tokens) {
      expect(simulateMinDfa(fullDfa, tok.lexeme).accepted).toBe(true);
    }
    expect(simulateMinDfa(fullDfa, 'guard').accepted).toBe(false);

    // Lexical errors produce real error entries that reject their offending lexemes
    const badCode = `define num x = 98u + 12.; define text s = "oops\ndefine num y = 1;`;
    const badLex = new Lexer(badCode).tokenize();
    expect(badLex.errors.length).toBeGreaterThanOrEqual(4);
    const badEntries = buildPerTokenDFAs(badLex.tokens, badLex.errors);
    const errEntries = badEntries.filter((e) => e.kind === 'error');
    expect(errEntries.length).toBe(badLex.errors.length);

    for (const errEntry of errEntries) {
      const sim = simulateMinDfa(errEntry.dfa, errEntry.lexeme);
      expect(sim.accepted, `Error ${errEntry.errorCode} "${errEntry.lexeme}" should be rejected`).toBe(false);
    }
  });
});
