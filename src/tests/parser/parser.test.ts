import { describe, expect, it } from 'vitest';
import { Lexer } from '../../compiler/lexer/Lexer';
import { Parser } from '../../compiler/parser/Parser';

function parseSource(src: string) {
  const lex = new Lexer(src).tokenize();
  return new Parser(lex.tokens).parse();
}

describe('CYRA Parser', () => {
  it('parses module, variable declarations, conditionals, loops, and functions', () => {
    const src = `
      module App {
        define num add(num a, num b) {
          give(a + b);
        }
        define num x = add(2, 3 * 4);
        guard (x > 10) {
          emit(x);
        } fallback {
          emit(0);
        }
        while (x > 0) {
          x = x - 1;
        }
        for (define num i = 0; i < 3; i++) {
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

  it('respects operator precedence (* before +)', () => {
    const src = `module Prec { define num r = 1 + 2 * 3; }`;
    const res = parseSource(src);
    expect(res.errors).toHaveLength(0);
    const decl = res.ast!.modules[0].body[0];
    expect(decl.kind).toBe('VariableDeclaration');
    if (decl.kind === 'VariableDeclaration' && decl.initializer?.kind === 'BinaryExpression') {
      expect(decl.initializer.operator).toBe('+');
      expect(decl.initializer.right.kind).toBe('BinaryExpression');
    }
  });

  it('reports syntax errors for missing semicolons and braces', () => {
    const src = `
      module Bad {
        define num x = 10
        guard (x > 5) {
          emit(x);
      }
    `;
    const res = parseSource(src);
    expect(res.errors.length).toBeGreaterThanOrEqual(2);
  });
});
