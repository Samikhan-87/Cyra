import type { Token } from '../lexer/Token';
import type { Grammar, MappedInputToken, Production } from './types';

export const EPSILON = 'ε';
export const EOF_SYMBOL = '$';

export function isEpsilonRhs(rhs: string[]): boolean {
  return rhs.length === 0 || (rhs.length === 1 && (rhs[0] === EPSILON || rhs[0] === 'epsilon'));
}

export function normalizeRhs(rhs: string[]): string[] {
  const cleaned = rhs.filter((s) => s.trim().length > 0);
  if (cleaned.length === 0 || (cleaned.length === 1 && (cleaned[0] === EPSILON || cleaned[0] === 'epsilon'))) {
    return [EPSILON];
  }
  return cleaned;
}

export function formatProduction(prod: Production): string {
  return `${prod.lhs} -> ${prod.rhs.join(' ')}`;
}

export function createGrammar(
  id: string,
  name: string,
  description: string,
  startSymbol: string,
  rawProductions: { lhs: string; rhs: string[] }[]
): Grammar {
  const nonTerminalSet = new Set<string>();
  if (startSymbol) nonTerminalSet.add(startSymbol);
  for (const p of rawProductions) {
    if (p.lhs) nonTerminalSet.add(p.lhs);
  }

  const productions: Production[] = rawProductions.map((p, idx) => ({
    id: idx,
    lhs: p.lhs,
    rhs: normalizeRhs(p.rhs),
  }));

  const terminalSet = new Set<string>();
  for (const p of productions) {
    for (const sym of p.rhs) {
      if (sym !== EPSILON && !nonTerminalSet.has(sym)) {
        terminalSet.add(sym);
      }
    }
  }

  return {
    id,
    name,
    description,
    startSymbol,
    nonTerminals: Array.from(nonTerminalSet),
    terminals: Array.from(terminalSet),
    productions,
  };
}

export function parseGrammarText(
  text: string,
  startSymbol?: string,
  id = 'custom',
  name = 'Custom Grammar',
  description = 'User-edited CFG grammar'
): Grammar {
  const lines = text
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter((l) => l.length > 0 && !l.startsWith('//') && !l.startsWith('#'));

  const raw: { lhs: string; rhs: string[] }[] = [];
  let inferredStart = startSymbol?.trim() || '';

  for (const line of lines) {
    const arrowMatch = line.match(/^([A-Za-z_][A-Za-z0-9_']*)\s*(?:->|→|::=)\s*(.+)$/);
    if (!arrowMatch) continue;
    const lhs = arrowMatch[1].trim();
    if (!inferredStart) inferredStart = lhs;

    const rhsPart = arrowMatch[2].trim();
    const alternatives = rhsPart.split(/(?<!\|)\|(?!\|)/);
    for (const alt of alternatives) {
      const symbols = alt.trim().split(/\s+/).filter(Boolean);
      raw.push({ lhs, rhs: normalizeRhs(symbols) });
    }
  }

  return createGrammar(id, name, description, inferredStart || 'Program', raw);
}

export function formatGrammarText(grammar: Grammar): string {
  const grouped = new Map<string, string[][]>();
  for (const nt of grammar.nonTerminals) {
    grouped.set(nt, []);
  }
  for (const prod of grammar.productions) {
    if (!grouped.has(prod.lhs)) grouped.set(prod.lhs, []);
    grouped.get(prod.lhs)!.push(prod.rhs);
  }

  const lines: string[] = [];
  for (const [nt, alts] of grouped.entries()) {
    if (alts.length === 0) continue;
    lines.push(`${nt} -> ${alts.map((r) => r.join(' ')).join(' | ')}`);
  }
  return lines.join('\n');
}

export function augmentGrammar(grammar: Grammar): Grammar {
  let augStart = `${grammar.startSymbol}'`;
  while (grammar.nonTerminals.includes(augStart)) {
    augStart += "'";
  }
  const raw = [
    { lhs: augStart, rhs: [grammar.startSymbol] },
    ...grammar.productions.map((p) => ({ lhs: p.lhs, rhs: [...p.rhs] })),
  ];
  return createGrammar(
    `${grammar.id}-aug`,
    `${grammar.name} (Augmented)`,
    grammar.description,
    augStart,
    raw
  );
}

/**
 * Maps Lexer tokens from CYRA source code into terminals recognized by the active grammar.
 * Preserves full source line/column/lexeme metadata for error reporting & parse tree leaves.
 */
export function mapTokensToInput(tokens: Token[], grammar: Grammar): MappedInputToken[] {
  const terminalSet = new Set(grammar.terminals);
  const mapped: MappedInputToken[] = [];

  for (const tok of tokens) {
    let terminal = tok.lexeme;

    if (terminalSet.has(tok.lexeme)) {
      terminal = tok.lexeme;
    } else if (tok.type === 'IDENTIFIER') {
      if (terminalSet.has('id')) terminal = 'id';
      else if (terminalSet.has('IDENTIFIER')) terminal = 'IDENTIFIER';
      else terminal = 'id';
    } else if (tok.type === 'INTEGER') {
      if (terminalSet.has('int')) terminal = 'int';
      else if (terminalSet.has('INTEGER')) terminal = 'INTEGER';
      else if (terminalSet.has('num_lit')) terminal = 'num_lit';
      else if (terminalSet.has('id')) terminal = 'id';
      else terminal = 'int';
    } else if (tok.type === 'DECIMAL') {
      if (terminalSet.has('dec_lit')) terminal = 'dec_lit';
      else if (terminalSet.has('DECIMAL')) terminal = 'DECIMAL';
      else if (terminalSet.has('int')) terminal = 'int';
      else if (terminalSet.has('id')) terminal = 'id';
      else terminal = 'dec_lit';
    } else if (tok.type === 'STRING') {
      if (terminalSet.has('str')) terminal = 'str';
      else if (terminalSet.has('STRING')) terminal = 'STRING';
      else if (terminalSet.has('id')) terminal = 'id';
      else terminal = 'str';
    } else if (tok.type === 'CHAR') {
      if (terminalSet.has('char_lit')) terminal = 'char_lit';
      else if (terminalSet.has('str')) terminal = 'str';
      else if (terminalSet.has('id')) terminal = 'id';
      else terminal = 'char_lit';
    } else if (tok.type === 'BOOLEAN') {
      if (terminalSet.has(tok.lexeme)) terminal = tok.lexeme;
      else if (terminalSet.has('bool_lit')) terminal = 'bool_lit';
      else if (terminalSet.has('id')) terminal = 'id';
      else terminal = 'bool_lit';
    }

    mapped.push({
      index: tok.index,
      terminal,
      lexeme: tok.lexeme,
      tokenType: tok.type,
      line: tok.line,
      column: tok.column,
    });
  }

  const last = tokens[tokens.length - 1];
  mapped.push({
    index: tokens.length + 1,
    terminal: EOF_SYMBOL,
    lexeme: EOF_SYMBOL,
    tokenType: 'EOF',
    line: last ? last.line : 1,
    column: last ? last.column + last.lexeme.length : 1,
  });

  return mapped;
}
