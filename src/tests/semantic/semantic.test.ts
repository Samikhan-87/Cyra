import { describe, expect, it } from 'vitest';
import { Lexer } from '../../compiler/lexer/Lexer';
import { Parser } from '../../compiler/parser/Parser';
import { SemanticAnalyzer } from '../../compiler/semantic/SemanticAnalyzer';

function analyzeSource(src: string) {
  const lex = new Lexer(src).tokenize();
  const parse = new Parser(lex.tokens).parse();
  return new SemanticAnalyzer().analyze(parse.ast!);
}

describe('CYRA Semantic Analyzer (Pure Cyber-CYRA)', () => {
  it('builds symbol table and validates valid declarations, relay(), and scopes', () => {
    const src = `
      module Valid {
        define num a = 10;
        define dec b = a;
        define num inc(num n) {
          relay(n boost 1);
        }
        define num res = inc(a);
        emit(res);
      }
    `;
    const res = analyzeSource(src);
    expect(res.errors).toHaveLength(0);
    expect(res.symbolTable.some((s) => s.name === 'a' && s.dataType === 'num')).toBe(true);
    expect(res.symbolTable.some((s) => s.name === 'inc' && s.kind === 'function')).toBe(true);
  });

  it('detects type mismatch, duplicate declarations, and undeclared identifiers', () => {
    const src = `
      module Errors {
        define num age = "twenty";
        define num x = 10;
        define num x = 20;
        emit(unknownVar);
      }
    `;
    const res = analyzeSource(src);
    expect(res.errors.length).toBeGreaterThanOrEqual(3);
    expect(res.errors.some((e) => e.message.includes('Type mismatch'))).toBe(true);
    expect(res.errors.some((e) => e.message.includes('Duplicate declaration'))).toBe(true);
    expect(res.errors.some((e) => e.message.includes('Undeclared identifier'))).toBe(true);
  });
});
