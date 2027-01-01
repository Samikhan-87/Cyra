import { Lexer } from '../lexer/Lexer';
import type { Token } from '../lexer/Token';
import { runLRParser } from './bottomUp/lrTableAndRunner';
import { runOperatorPrecedenceParser } from './bottomUp/operatorPrecedenceParser';
import { computeFirstAndFollow } from './firstFollowCalculator';
import { mapTokensToInput } from './grammarModel';
import { GRAMMAR_PRESETS } from './grammarPresets';
import { validateGrammar } from './grammarValidator';
import { runLL1OrPredictiveParser } from './topDown/ll1Parser';
import { runPredictiveParser } from './topDown/predictiveParser';
import { runRecursiveDescentParser } from './topDown/recursiveDescentParser';
import {
  PARSER_DESCRIPTORS,
  type Grammar,
  type OperatorExpressionCheck,
  type ParserExecutionResult,
  type ParserId,
  type SyntaxErrorDetail,
} from './types';

interface ExtractedExprSlice {
  line: number;
  source: string;
  tokens: Token[];
}

function isFullCyraProgram(tokens: Token[]): boolean {
  const markers = new Set(['module', 'define', '{', '}', ';', 'guard', 'cycle', 'scan', 'emit', 'relay']);
  return tokens.some((t) => markers.has(t.lexeme));
}

/**
 * Extracts expression slices from a full CYRA program and checks basic block/semicolon boundaries
 * so Operator Precedence never silently passes broken statements like missing `;` or unclosed `{`.
 */
function extractProgramExpressions(tokens: Token[]): {
  expressions: ExtractedExprSlice[];
  structuralError: SyntaxErrorDetail | null;
} {
  const expressions: ExtractedExprSlice[] = [];

  // 1. Check balanced braces and parentheses across the program
  const delimStack: { ch: string; line: number; col: number; pos: number }[] = [];
  const pairs: Record<string, string> = { '{': '}', '(': ')', '[': ']' };
  const closers = new Set(['}', ')', ']']);

  for (let i = 0; i < tokens.length; i++) {
    const t = tokens[i];
    if (pairs[t.lexeme]) {
      delimStack.push({ ch: t.lexeme, line: t.line, col: t.column, pos: i + 1 });
    } else if (closers.has(t.lexeme)) {
      const top = delimStack.pop();
      if (!top || pairs[top.ch] !== t.lexeme) {
        return {
          expressions,
          structuralError: {
            id: 'SYN-OP-DELIM',
            errorType: 'Unmatched Delimiter',
            line: t.line,
            column: t.column,
            tokenPosition: i + 1,
            unexpectedToken: t.lexeme,
            expectedTokens: top ? [pairs[top.ch]] : [],
            explanation: `Unmatched closing delimiter '${t.lexeme}' at line ${t.line}, col ${t.column}.`,
            suggestion: 'Check that all braces { }, parentheses ( ), and brackets [ ] are balanced.',
          },
        };
      }
    }
  }

  if (delimStack.length > 0) {
    const open = delimStack[delimStack.length - 1];
    return {
      expressions,
      structuralError: {
        id: 'SYN-OP-DELIM',
        errorType: 'Missing Closing Delimiter',
        line: open.line,
        column: open.col,
        tokenPosition: open.pos,
        unexpectedToken: '$',
        expectedTokens: [pairs[open.ch]],
        explanation: `Unclosed '${open.ch}' opened at line ${open.line}, col ${open.col}.`,
        suggestion: `Add matching '${pairs[open.ch]}' to close the block or expression.`,
      },
    };
  }

  // 2. Scan for assignment RHS expressions (`= ... ;` or inside `scan(...; ...; i = i boost 1)`)
  // and emit/relay call arguments. Function calls inside expressions are collapsed to an identifier
  // operand for arithmetic Operator Precedence parsing while their argument expressions are checked too.
  const normalizeExprSlice = (slice: Token[]): Token[] => {
    const out: Token[] = [];
    for (let k = 0; k < slice.length; k++) {
      const cur = slice[k];
      if (cur.type === 'IDENTIFIER' && slice[k + 1]?.lexeme === '(') {
        // Extract call arguments recursively if non-empty
        let depth = 1;
        let m = k + 2;
        let argBuf: Token[] = [];
        while (m < slice.length && depth > 0) {
          const ch = slice[m];
          if (ch.lexeme === '(') {
            depth++;
            argBuf.push(ch);
          } else if (ch.lexeme === ')') {
            depth--;
            if (depth === 0) break;
            argBuf.push(ch);
          } else if (ch.lexeme === ',' && depth === 1) {
            pushSlice(argBuf);
            argBuf = [];
          } else {
            argBuf.push(ch);
          }
          m++;
        }
        if (argBuf.length > 0) {
          pushSlice(argBuf);
        }
        // Represent the return value of foo(...) as a single operand identifier for operator-expr
        out.push(cur);
        k = m;
        continue;
      }
      out.push(cur);
    }
    return out;
  };

  const pushSlice = (slice: Token[]) => {
    if (slice.length === 0) return;
    const rawSource = slice.map((t) => t.lexeme).join(' ');
    const normalized = normalizeExprSlice(slice);
    expressions.push({
      line: slice[0].line,
      source: rawSource,
      tokens: normalized,
    });
  };

  // Track enclosing scan(...) header parenthesis range so `i = i boost 1)` stops at `)`
  let parenDepthGlobal = 0;
  const scanParenDepths = new Set<number>();

  for (let i = 0; i < tokens.length; i++) {
    const t = tokens[i];

    if (t.lexeme === 'scan' && tokens[i + 1]?.lexeme === '(') {
      scanParenDepths.add(parenDepthGlobal + 1);
    }

    // Assignment RHS: `= <expr> ;` (or `= <expr> )` inside a scan header)
    if (t.lexeme === '=') {
      const inScanHeader = scanParenDepths.has(parenDepthGlobal);
      let j = i + 1;
      let parenDepth = 0;
      const slice: Token[] = [];
      let endedCleanly = false;

      while (j < tokens.length) {
        const cur = tokens[j];
        if (cur.lexeme === '(') parenDepth++;
        else if (cur.lexeme === ')') {
          if (parenDepth === 0 && inScanHeader) {
            endedCleanly = true;
            parenDepthGlobal = Math.max(0, parenDepthGlobal - 1);
            scanParenDepths.delete(parenDepthGlobal + 1);
            break;
          }
          parenDepth--;
        }
        if (parenDepth === 0 && cur.lexeme === ';') {
          endedCleanly = true;
          break;
        }
        if (parenDepth === 0 && cur.lexeme === '}') {
          return {
            expressions,
            structuralError: {
              id: 'SYN-OP-SEMI',
              errorType: 'Missing Semicolon',
              line: cur.line,
              column: cur.column,
              tokenPosition: j + 1,
              unexpectedToken: '}',
              expectedTokens: [';'],
              explanation: `Expected ';' after expression '${slice.map((s) => s.lexeme).join(' ')}' before '}'.`,
              suggestion: `Add ';' at the end of line ${slice[slice.length - 1]?.line ?? cur.line}.`,
            },
          };
        }
        slice.push(cur);
        j++;
      }
      if (!endedCleanly || j >= tokens.length) {
        const last = slice[slice.length - 1] ?? t;
        return {
          expressions,
          structuralError: {
            id: 'SYN-OP-SEMI',
            errorType: 'Missing Semicolon',
            line: last.line,
            column: last.column,
            tokenPosition: j + 1,
            unexpectedToken: '$',
            expectedTokens: [';'],
            explanation: `Expected ';' after expression '${slice.map((s) => s.lexeme).join(' ')}'.`,
            suggestion: `Add ';' at the end of line ${last.line}.`,
          },
        };
      }
      pushSlice(slice);
      i = j;
      continue;
    }

    // Call statements: `emit(<expr>);` / `relay(<expr>);`
    if ((t.lexeme === 'emit' || t.lexeme === 'relay') && tokens[i + 1]?.lexeme === '(') {
      let j = i + 2;
      let depth = 1;
      const slice: Token[] = [];
      while (j < tokens.length && depth > 0) {
        const cur = tokens[j];
        if (cur.lexeme === '(') depth++;
        else if (cur.lexeme === ')') {
          depth--;
          if (depth === 0) break;
        }
        slice.push(cur);
        j++;
      }
      if (tokens[j + 1]?.lexeme !== ';') {
        const afterTok = tokens[j + 1];
        const refTok = tokens[j] ?? t;
        return {
          expressions,
          structuralError: {
            id: 'SYN-OP-SEMI',
            errorType: 'Missing Semicolon',
            line: afterTok?.line ?? refTok.line,
            column: afterTok?.column ?? refTok.column,
            tokenPosition: j + 2,
            unexpectedToken: afterTok?.lexeme ?? '$',
            expectedTokens: [';'],
            explanation: `Expected ';' after ${t.lexeme}(...) call at line ${refTok.line}.`,
            suggestion: `Add ';' after ')'.`,
          },
        };
      }
      pushSlice(slice);
      i = j + 1;
      continue;
    }

    if (t.lexeme === '(') {
      parenDepthGlobal++;
    } else if (t.lexeme === ')') {
      scanParenDepths.delete(parenDepthGlobal);
      parenDepthGlobal = Math.max(0, parenDepthGlobal - 1);
    }
  }

  return { expressions, structuralError: null };
}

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
        `Phase 01 Lexical Analyzer reported ${lexerResult.errors.length} lexical error(s). Phase 02 Syntax Analyzer only parses valid token streams — resolve lexical errors in Phase 01 first.`,
      ],
      inputTokens: mappedTokens,
      lexerTokens: lexerResult.tokens,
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
        dot: 'digraph Halted { bgcolor="transparent"; node [fontname="Courier", style=filled, fillcolor="#450A0A", color="#EF4444", fontcolor="#FCA5A5"]; halted [label="Phase 01 Lexical Errors Detected\\nResolve in Lexical Analyzer to parse"]; }',
      },
      steps: [],
      parseTree: null,
      parseTreeDot: '',
      // Strict phase separation: Phase 02 errors[] holds syntax/grammar errors only; upstream lexical errors stay in lexicalErrors[]
      errors: [],
      lexicalErrors: lexerResult.errors,
      durationMs: Number((performance.now() - startTime).toFixed(3)),
    };
  }

  let result: ParserExecutionResult;
  switch (parserId) {
    case 'recursive-descent':
      result = runRecursiveDescentParser(grammar, mappedTokens, lexerResult.errors);
      break;
    case 'predictive':
      result = runPredictiveParser(grammar, mappedTokens, lexerResult.errors);
      break;
    case 'll1':
      result = runLL1OrPredictiveParser(grammar, mappedTokens, 'll1', lexerResult.errors);
      break;
    case 'lr0':
    case 'slr1':
    case 'clr1':
    case 'lalr1':
      result = runLRParser(grammar, mappedTokens, parserId, lexerResult.errors);
      break;
    case 'operator-precedence': {
      const validation = validateGrammar(grammar);
      if (!validation.isOperatorGrammar && isFullCyraProgram(lexerResult.tokens)) {
        const opGrammar = GRAMMAR_PRESETS.find((g) => g.id === 'operator-expr')!;
        const { expressions, structuralError } = extractProgramExpressions(lexerResult.tokens);

        if (structuralError) {
          const fallbackRes = runOperatorPrecedenceParser(
            opGrammar,
            mapTokensToInput([], opGrammar),
            lexerResult.errors
          );
          result = {
            ...fallbackRes,
            accepted: false,
            compatible: false,
            errors: [structuralError],
            compatibilityNotes: [
              `Full grammar "${grammar.name}" is not an operator grammar (contains ε-productions / adjacent non-terminals). Expression-only mode ran structural checks and detected a syntax error.`,
              ...validation.operatorGrammarIssues.slice(0, 2),
            ],
            expressionOnlyMode: {
              active: true,
              reason: `Full grammar "${grammar.name}" is not an operator grammar. Expression-only mode checks statement delimiters and parses expressions using "${opGrammar.name}".`,
              grammarName: opGrammar.name,
              extractedExpressions: [],
            },
          };
          break;
        }

        const checks: OperatorExpressionCheck[] = [];
        let bestValidRes: ParserExecutionResult | null = null;
        let bestValidLen = -1;
        let bestValidSource = '';
        let firstFailRes: ParserExecutionResult | null = null;
        let firstFailSource = '';

        for (const expr of expressions) {
          const exprMapped = mapTokensToInput(expr.tokens, opGrammar);
          const exprRes = runOperatorPrecedenceParser(opGrammar, exprMapped, lexerResult.errors);
          checks.push({
            line: expr.line,
            source: expr.source,
            accepted: exprRes.accepted,
            error: exprRes.errors[0]?.explanation,
          });
          if (!exprRes.accepted && !firstFailRes) {
            firstFailRes = exprRes;
            firstFailSource = expr.source;
          } else if (exprRes.accepted && expr.tokens.length > bestValidLen) {
            bestValidRes = exprRes;
            bestValidLen = expr.tokens.length;
            bestValidSource = expr.source;
          }
        }

        const chosenRes =
          firstFailRes ??
          bestValidRes ??
          runOperatorPrecedenceParser(opGrammar, mapTokensToInput([], opGrammar), lexerResult.errors);
        const activeExpression = firstFailRes ? firstFailSource : bestValidSource;
        const allOk = !firstFailRes && checks.length > 0;

        result = {
          ...chosenRes,
          accepted: allOk,
          compatible: false,
          compatibilityNotes: [
            `Full grammar "${grammar.name}" is not an operator grammar (contains ε-productions or adjacent non-terminals). Operator Precedence ran ONLY on the ${checks.length} expression(s) extracted from your program using "${opGrammar.name}".`,
            ...(activeExpression ? [`Visualizing expression: ${activeExpression}`] : []),
          ],
          expressionOnlyMode: {
            active: true,
            reason: `Full grammar "${grammar.name}" is not an operator grammar (contains ε-productions or adjacent non-terminals), so Operator Precedence ran only on extracted CYRA expressions using "${opGrammar.name}".`,
            grammarName: opGrammar.name,
            extractedExpressions: checks,
            activeExpression,
          },
        };
      } else {
        result = runOperatorPrecedenceParser(grammar, mappedTokens, lexerResult.errors);
      }
      break;
    }
  }

  return {
    ...result,
    lexerTokens: lexerResult.tokens,
  };
}
