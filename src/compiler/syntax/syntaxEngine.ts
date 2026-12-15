import { Lexer } from '../lexer/Lexer';
import { runLRParser } from './bottomUp/lrTableAndRunner';
import { runOperatorPrecedenceParser } from './bottomUp/operatorPrecedenceParser';
import { computeFirstAndFollow } from './firstFollowCalculator';
import { mapTokensToInput } from './grammarModel';
import { validateGrammar } from './grammarValidator';
import { runLL1OrPredictiveParser } from './topDown/ll1Parser';
import { runPredictiveParser } from './topDown/predictiveParser';
import { runRecursiveDescentParser } from './topDown/recursiveDescentParser';
import {
  PARSER_DESCRIPTORS,
  type Grammar,
  type ParserExecutionResult,
  type ParserId,
} from './types';

export function runSyntaxAnalysis(
  sourceCode: string,
  grammar: Grammar,
  parserId: ParserId
): ParserExecutionResult {
  const startTime = performance.now();
  const lexerResult = new Lexer(sourceCode).tokenize();
  const mappedTokens = mapTokensToInput(lexerResult.tokens, grammar);

  if (lexerResult.errors.length > 0) {
    const desc = PARSER_DESCRIPTORS.find((p) => p.id === parserId)!;
    const validation = validateGrammar(grammar);
    const ff = computeFirstAndFollow(grammar);
    return {
      parserId,
      parserName: desc.name,
      category: desc.category,
      accepted: false,
      compatible: false,
      compatibilityNotes: [
        `Lexical analysis found ${lexerResult.errors.length} error(s). Syntax parsing was halted before passing invalid tokens.`,
      ],
      inputTokens: mappedTokens,
      validation,
      firstFollow: ff,
      parsingTable: {
        kind: parserId === 'operator-precedence' ? 'operator-precedence' : desc.category === 'top-down' ? 'll1' : 'lr',
        rowHeaders: [],
        actionCols: [],
        gotoCols: [],
        cells: {},
        conflicts: [],
      },
      automaton: {
        states: [],
        transitions: [],
        dot: 'digraph Halted { bgcolor="transparent"; node [fontname="JetBrains Mono", style=filled, fillcolor="#450A0A", color="#EF4444", fontcolor="#FCA5A5"]; halted [label="Lexical Errors Detected\\nFix lexical errors to parse"]; }',
      },
      steps: [],
      parseTree: null,
      parseTreeDot: '',
      errors: lexerResult.errors.map((le, idx) => ({
        id: `LEX-GATE-${idx + 1}`,
        errorType: 'Lexical Error',
        line: le.line,
        column: le.column,
        tokenPosition: 0,
        unexpectedToken: le.lexeme ?? '',
        expectedTokens: [],
        explanation: le.message,
        suggestion: le.suggestion ?? 'Fix invalid lexical token before syntax parsing.',
      })),
      lexicalErrors: lexerResult.errors,
      durationMs: Number((performance.now() - startTime).toFixed(3)),
    };
  }

  switch (parserId) {
    case 'recursive-descent':
      return runRecursiveDescentParser(grammar, mappedTokens, lexerResult.errors);
    case 'predictive':
      return runPredictiveParser(grammar, mappedTokens, lexerResult.errors);
    case 'll1':
      return runLL1OrPredictiveParser(grammar, mappedTokens, 'll1', lexerResult.errors);
    case 'lr0':
    case 'slr1':
    case 'clr1':
    case 'lalr1':
      return runLRParser(grammar, mappedTokens, parserId, lexerResult.errors);
    case 'operator-precedence':
      return runOperatorPrecedenceParser(grammar, mappedTokens, lexerResult.errors);
  }
}
