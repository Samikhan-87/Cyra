import { describe, expect, it } from 'vitest';
import { Lexer } from '../../compiler/lexer/Lexer';
import { Parser } from '../../compiler/parser/Parser';

function parseSource(src: string) {
  const lex = new Lexer(src).tokenize();
  return new Parser(lex.tokens).parse();
}

describe('CYRA Parser (Pure Cyber-CYRA)', () => {
  it('parses module, variable declarations, conditionals, cycle/scan loops, and relay functions', () => {
    const src = `
      module App {
        define num add(num a, num b) {
          relay(a boost b);
        }
        define num x = add(2, 3 amp 4);
        guard (x over 10) {
          emit(x);
        } fallback {
          emit(0);
        }
        cycle (x over 0) {
          x = x drain 1;
        }
        scan (define num i = 0; i under 3; i bump) {
          emit(i);
        }
      }
    `;
    const res = parseSource(src);
    expect(res.errors).toHaveLength(0);
    expect(res.ast?.modules).toHaveLength(1);
    expect(res.ast?.modules[0].name).toBe('App');
    expect(res.ast?.modules[0].body).toHaveLength(5);
  });

  it('respects operator precedence (amp before boost)', () => {
    const src = `module Prec { define num r = 1 boost 2 amp 3; }`;
    const res = parseSource(src);
    expect(res.errors).toHaveLength(0);
    const decl = res.ast!.modules[0].body[0];
    expect(decl.kind).toBe('VariableDeclaration');
    if (decl.kind === 'VariableDeclaration' && decl.initializer?.kind === 'BinaryExpression') {
      expect(decl.initializer.operator).toBe('boost');
      expect(decl.initializer.right.kind).toBe('BinaryExpression');
    }
  });

  it('reports syntax errors for missing semicolons and braces', () => {
    const src = `
      module Bad {
        define num x = 10
        guard (x over 5) {
          emit(x);
      }
    `;
    const res = parseSource(src);
    expect(res.errors.length).toBeGreaterThanOrEqual(2);
  });
});
