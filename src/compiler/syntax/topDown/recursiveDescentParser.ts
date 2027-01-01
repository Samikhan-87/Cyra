import type { Diagnostic } from '../../diagnostics/Diagnostic';
import { computeFirstAndFollow } from '../firstFollowCalculator';
import { EOF_SYMBOL, EPSILON, formatProduction, isEpsilonRhs } from '../grammarModel';
import { validateGrammar } from '../grammarValidator';
import { cloneTree, generateParseTreeDot } from '../parseTreeBuilder';
import type {
  AutomatonData,
  AutomatonState,
  AutomatonTransition,
  Grammar,
  MappedInputToken,
  ParseStep,
  ParseTreeNode,
  ParserExecutionResult,
  Production,
  SyntaxErrorDetail,
} from '../types';
import { buildLL1Table } from './ll1Parser';

function escapeDot(s: string): string {
  return s.replace(/\\/g, '\\\\').replace(/"/g, '\\"');
}

export function buildRecursiveDescentAutomaton(
  grammar: Grammar,
  activeStateId?: string,
  activeEdgeId?: string
): AutomatonData {
  const states: AutomatonState[] = [
    { id: 'ENTRY', index: 0, label: `main()\ncall parse_${grammar.startSymbol}()`, items: [], isStart: true },
    { id: 'ACCEPT', index: 1, label: 'RETURN OK\nACCEPT', items: [], isAccept: true },
    { id: 'ERROR', index: 2, label: 'SYNTAX ERROR\nUnexpected Token', items: [] },
  ];

  const transitions: AutomatonTransition[] = [];
  const ntList = grammar.nonTerminals.slice(0, 14);
  const ntSet = new Set(ntList);

  ntList.forEach((nt, idx) => {
    const fnId = `FN_${nt.replace(/[^A-Za-z0-9_]/g, '_')}`;
    const prods = grammar.productions.filter((p) => p.lhs === nt);
    const bodyPreview = prods
      .slice(0, 3)
      .map((p) => p.rhs.join(' '))
      .join(' | ');

    states.push({
      id: fnId,
      index: 3 + idx,
      label: `parse_${nt}()\n→ ${bodyPreview}${prods.length > 3 ? ' | …' : ''}`,
      items: [],
    });

    if (nt === grammar.startSymbol) {
      transitions.push({
        id: `ENTRY->${fnId}`,
        from: 'ENTRY',
        to: fnId,
        symbol: 'invoke',
        kind: 'control',
      });
      transitions.push({
        id: `${fnId}->ACCEPT`,
        from: fnId,
        to: 'ACCEPT',
        symbol: 'EOF $',
        kind: 'control',
      });
    }

    // Add edges to called non-terminal functions
    const callees = new Set<string>();
    for (const p of prods) {
      for (const sym of p.rhs) {
        if (ntSet.has(sym)) callees.add(sym);
      }
    }
    for (const callee of callees) {
      const calleeId = `FN_${callee.replace(/[^A-Za-z0-9_]/g, '_')}`;
      transitions.push({
        id: `${fnId}->${calleeId}`,
        from: fnId,
        to: calleeId,
        symbol: `call ${callee}()`,
        kind: 'control',
      });
    }
  });

  const startFnId = `FN_${grammar.startSymbol.replace(/[^A-Za-z0-9_]/g, '_')}`;
  if (ntSet.has(grammar.startSymbol)) {
    transitions.push({
      id: `${startFnId}->ERROR`,
      from: startFnId,
      to: 'ERROR',
      symbol: 'mismatch',
      kind: 'control',
    });
  }

  const lines: string[] = [
    'digraph RecursiveDescentFlow {',
    '  rankdir=TB;',
    '  bgcolor="transparent";',
    '  pad="0.3";',
    '  nodesep="0.35";',
    '  ranksep="0.5";',
    '  node [fontname="JetBrains Mono, Consolas, monospace", fontsize=9.5, style="filled,rounded", penwidth=1.4];',
    '  edge [fontname="JetBrains Mono, Consolas, monospace", fontsize=8.5, arrowsize=0.7];',
  ];

  for (const st of states) {
    const active = st.id === activeStateId;
    let shape = 'box';
    let fillcolor = '#141524';
    let color = '#8B7CFF';
    let fontcolor = '#E2E8F0';
    if (st.isStart) {
      fillcolor = '#1E1B4B';
      color = '#38BDF8';
    } else if (st.isAccept) {
      shape = 'doublecircle';
      fillcolor = '#052E16';
      color = '#22C55E';
      fontcolor = '#DCFCE7';
    } else if (st.id === 'ERROR') {
      fillcolor = '#450A0A';
      color = '#EF4444';
      fontcolor = '#FCA5A5';
    }
    if (active) {
      fillcolor = '#2E1065';
      color = '#F59E0B';
      fontcolor = '#FEF3C7';
    }
    lines.push(
      `  "${escapeDot(st.id)}" [shape=${shape}, label="${escapeDot(st.label)}", fillcolor="${fillcolor}", color="${color}", fontcolor="${fontcolor}", penwidth=${active ? 2.4 : 1.4}];`
    );
  }

  for (const tr of transitions) {
    const active = tr.id === activeEdgeId;
    const color = active ? '#F59E0B' : tr.to === 'ERROR' ? '#7F1D1D' : '#475569';
    const fontcolor = active ? '#FDE68A' : '#94A3B8';
    lines.push(
      `  "${escapeDot(tr.from)}" -> "${escapeDot(tr.to)}" [label=" ${escapeDot(tr.symbol)} ", color="${color}", fontcolor="${fontcolor}", penwidth=${active ? 2.3 : 1.1}];`
    );
  }

  lines.push('}');
  return { states, transitions, dot: lines.join('\n') };
}

export function runRecursiveDescentParser(
  grammar: Grammar,
  inputTokens: MappedInputToken[],
  lexicalErrors: Diagnostic[] = []
): ParserExecutionResult {
  const startTime = performance.now();
  const validation = validateGrammar(grammar);
  const ff = computeFirstAndFollow(grammar);
  const { table, prodLookup } = buildLL1Table(grammar, ff);

  const compatibilityNotes: string[] = [];
  if (validation.hasLeftRecursion) {
    compatibilityNotes.push(
      `Left recursion in ${validation.leftRecursiveNonTerminals.join(', ')} causes infinite recursion in naive Recursive Descent.`
    );
  }
  if (table.conflicts.length > 0) {
    compatibilityNotes.push(
      `${table.conflicts.length} predictive decision conflict(s) found; Recursive Descent uses first matching alternative.`
    );
  }

  const ntSet = new Set(grammar.nonTerminals);
  const steps: ParseStep[] = [];
  const errors: SyntaxErrorDetail[] = [];
  const callStack: string[] = [];

  let cursor = 0;
  let stepNum = 0;
  let nodeSeq = 1;
  const maxSteps = 12_000;
  const maxCallDepth = 500;
  let hitLimit = false;
  const newNodeId = () => `rd${nodeSeq++}`;

  const rootNode: ParseTreeNode = {
    id: newNodeId(),
    symbol: grammar.startSymbol,
    kind: 'non-terminal',
    children: [],
  };
  const tree: ParseTreeNode = rootNode;
  const nodeById = new Map<string, ParseTreeNode>([[rootNode.id, rootNode]]);
  const captureSnapshots = inputTokens.length <= 35;

  const peekTok = (): MappedInputToken =>
    inputTokens[cursor] ?? {
      index: cursor + 1,
      terminal: EOF_SYMBOL,
      lexeme: EOF_SYMBOL,
      tokenType: 'EOF',
      line: 1,
      column: 1,
    };

  const remaining = () => inputTokens.slice(cursor).map((t) => t.terminal);

  const fnId = (nt: string) => `FN_${nt.replace(/[^A-Za-z0-9_]/g, '_')}`;

  // Build dedicated recursive parsing function map per non-terminal
  const parsers: Record<string, (nodeId: string) => void> = {};

  const matchTerminal = (expected: string, nodeId: string, currentNt: string) => {
    const tok = peekTok();
    if (tok.terminal === expected) {
      const targetNode = nodeById.get(nodeId);
      if (targetNode) {
        targetNode.lexeme = tok.lexeme;
        targetNode.line = tok.line;
        targetNode.column = tok.column;
      }
      cursor++;
      steps.push({
        step: stepNum++,
        stack: [...callStack],
        callStack: [...callStack],
        remainingInput: remaining(),
        currentFunction: `parse_${currentNt}()`,
        currentToken: tok.lexeme,
        action: `match('${expected}')`,
        activeStateId: fnId(currentNt),
        activeTreeNodeId: nodeId,
        parseTreeSnapshot: captureSnapshots ? cloneTree(tree) : undefined,
        explanation: `Inside parse_${currentNt}(): matched terminal '${expected}' (lexeme '${tok.lexeme}').`,
      });
    } else {
      const detail: SyntaxErrorDetail = {
        id: `SYN-${errors.length + 1}`,
        errorType: expected === ';' ? 'Missing Semicolon' : 'Missing / Unexpected Terminal',
        line: tok.line,
        column: tok.column,
        tokenPosition: cursor + 1,
        unexpectedToken: tok.lexeme,
        expectedTokens: [expected],
        explanation: `parse_${currentNt}() expected '${expected}', found '${tok.lexeme}'.`,
        suggestion: `Insert '${expected}' before '${tok.lexeme}' at line ${tok.line}, col ${tok.column}.`,
        recovered: true,
      };
      errors.push(detail);
      steps.push({
        step: stepNum++,
        stack: [...callStack],
        callStack: [...callStack],
        remainingInput: remaining(),
        currentFunction: `parse_${currentNt}()`,
        currentToken: tok.lexeme,
        action: `Error: expected '${expected}', got '${tok.lexeme}'`,
        activeStateId: 'ERROR',
        activeEdgeId: `${fnId(currentNt)}->ERROR`,
        parseTreeSnapshot: captureSnapshots ? cloneTree(tree) : undefined,
        explanation: detail.explanation,
        isError: true,
      });
    }
  };

  for (const nt of grammar.nonTerminals) {
    parsers[nt] = (nodeId: string) => {
      if (stepNum >= maxSteps || callStack.length > maxCallDepth) {
        if (!hitLimit) {
          hitLimit = true;
          const tok = peekTok();
          errors.push({
            id: `SYN-${errors.length + 1}`,
            errorType: 'Parser Limit Exceeded',
            line: tok.line,
            column: tok.column,
            tokenPosition: cursor + 1,
            unexpectedToken: tok.lexeme,
            expectedTokens: [],
            explanation:
              callStack.length > maxCallDepth
                ? `Recursive Descent exceeded max recursion depth (${maxCallDepth}) while parsing '${nt}'.`
                : `Recursive Descent exceeded max parsing steps (${maxSteps.toLocaleString()}).`,
            suggestion: 'Simplify deeply nested expressions or try an LR parser (SLR(1)/LALR(1)).',
          });
        }
        return;
      }

      const parentFn = callStack[callStack.length - 1]?.replace(/^parse_|\(\)$/g, '');
      callStack.push(`parse_${nt}()`);
      const tok = peekTok();
      const lookahead = tok.terminal;

      const prods: Production[] = prodLookup[nt]?.[lookahead] ?? [];
      if (prods.length === 0) {
        const expected = Object.entries(prodLookup[nt] ?? {})
          .filter(([, arr]) => arr.length > 0)
          .map(([c]) => c);

        const detail: SyntaxErrorDetail = {
          id: `SYN-${errors.length + 1}`,
          errorType: lookahead === EOF_SYMBOL ? 'Unexpected End of Input' : 'Unexpected Token',
          line: tok.line,
          column: tok.column,
          tokenPosition: cursor + 1,
          unexpectedToken: tok.lexeme,
          expectedTokens: expected,
          explanation: `parse_${nt}() cannot select a production for lookahead '${lookahead}' ('${tok.lexeme}').`,
          suggestion:
            expected.length > 0
              ? `Expected one of: ${expected.slice(0, 5).join(', ')}.`
              : `Check syntax at line ${tok.line}.`,
          recovered: true,
        };
        errors.push(detail);
        steps.push({
          step: stepNum++,
          stack: [...callStack],
          callStack: [...callStack],
          remainingInput: remaining(),
          currentFunction: `parse_${nt}()`,
          currentToken: tok.lexeme,
          action: `Error in parse_${nt}(): unexpected '${tok.lexeme}'`,
          activeStateId: 'ERROR',
          activeTableCell: { row: nt, col: lookahead },
          parseTreeSnapshot: captureSnapshots ? cloneTree(tree) : undefined,
          explanation: detail.explanation,
          isError: true,
        });

        const followNt = new Set(ff.follow[nt] ?? []);
        if (!followNt.has(lookahead) && lookahead !== EOF_SYMBOL && cursor < inputTokens.length - 1) {
          cursor++;
        }
        callStack.pop();
        return;
      }

      const chosen = prods[0];
      const prodText = formatProduction(chosen);
      const childNodes: ParseTreeNode[] = isEpsilonRhs(chosen.rhs)
        ? [{ id: newNodeId(), symbol: EPSILON, kind: 'epsilon', children: [] }]
        : chosen.rhs.map((sym) => ({
            id: newNodeId(),
            symbol: sym,
            kind: ntSet.has(sym) ? 'non-terminal' : 'terminal',
            children: [],
          }));

      const parentNode = nodeById.get(nodeId);
      if (parentNode) {
        parentNode.productionId = chosen.id;
        parentNode.children = childNodes;
      }
      for (const ch of childNodes) {
        nodeById.set(ch.id, ch);
      }

      steps.push({
        step: stepNum++,
        stack: [...callStack],
        callStack: [...callStack],
        remainingInput: remaining(),
        currentFunction: `parse_${nt}()`,
        currentToken: tok.lexeme,
        production: prodText,
        action: `Call parse_${nt}() → ${prodText}`,
        activeStateId: fnId(nt),
        activeEdgeId: parentFn ? `${fnId(parentFn)}->${fnId(nt)}` : `ENTRY->${fnId(nt)}`,
        activeTableCell: { row: nt, col: lookahead },
        activeTreeNodeId: nodeId,
        parseTreeSnapshot: captureSnapshots ? cloneTree(tree) : undefined,
        explanation: `Entered parse_${nt}() on lookahead '${lookahead}'; selected ${prodText}.`,
      });

      if (!isEpsilonRhs(chosen.rhs)) {
        for (const child of childNodes) {
          if (stepNum >= maxSteps) break;
          if (child.kind === 'non-terminal') {
            parsers[child.symbol]?.(child.id);
          } else if (child.kind === 'terminal') {
            matchTerminal(child.symbol, child.id, nt);
          }
        }
      }

      callStack.pop();
    };
  }

  let accepted = false;
  if (validation.hasLeftRecursion) {
    errors.push({
      id: 'SYN-LR',
      errorType: 'Left-Recursive Grammar',
      line: 1,
      column: 1,
      tokenPosition: 0,
      unexpectedToken: peekTok().lexeme,
      expectedTokens: [],
      explanation: `Recursive Descent cannot terminate on left-recursive non-terminals (${validation.leftRecursiveNonTerminals.join(', ')}).`,
      suggestion: 'Eliminate left recursion in the Grammar tab first.',
    });
    steps.push({
      step: stepNum++,
      stack: [],
      callStack: [],
      remainingInput: remaining(),
      currentFunction: `parse_${grammar.startSymbol}()`,
      action: 'Aborted: Left recursion detected',
      activeStateId: 'ERROR',
      parseTreeSnapshot: cloneTree(tree),
      explanation: errors[0].explanation,
      isError: true,
    });
  } else {
    parsers[grammar.startSymbol]?.(rootNode.id);

    const endTok = peekTok();
    if (endTok.terminal !== EOF_SYMBOL) {
      const detail: SyntaxErrorDetail = {
        id: `SYN-${errors.length + 1}`,
        errorType: 'Trailing Unparsed Input',
        line: endTok.line,
        column: endTok.column,
        tokenPosition: cursor + 1,
        unexpectedToken: endTok.lexeme,
        expectedTokens: [EOF_SYMBOL],
        explanation: `Parsing returned from parse_${grammar.startSymbol}() before reaching end of input; found '${endTok.lexeme}'.`,
        suggestion: `Remove unexpected trailing token '${endTok.lexeme}'.`,
      };
      errors.push(detail);
    }

    accepted = errors.length === 0 && endTok.terminal === EOF_SYMBOL;
    steps.push({
      step: stepNum++,
      stack: [],
      callStack: [],
      remainingInput: remaining(),
      currentFunction: 'main()',
      currentToken: endTok.lexeme,
      action: accepted ? 'ACCEPT (all recursive calls returned)' : 'REJECT',
      activeStateId: accepted ? 'ACCEPT' : 'ERROR',
      activeEdgeId: accepted
        ? `${fnId(grammar.startSymbol)}->ACCEPT`
        : `${fnId(grammar.startSymbol)}->ERROR`,
      parseTreeSnapshot: cloneTree(tree),
      explanation: accepted
        ? `parse_${grammar.startSymbol}() consumed all input up to $ and returned cleanly.`
        : `Parsing completed with ${errors.length} syntax error(s).`,
      isAccept: accepted,
      isError: !accepted,
    });
  }

  const last = steps[steps.length - 1];
  return {
    parserId: 'recursive-descent',
    parserName: 'Recursive Descent Parser',
    category: 'top-down',
    accepted,
    compatible: validation.valid && !validation.hasLeftRecursion,
    compatibilityNotes,
    inputTokens,
    validation,
    firstFollow: ff,
    parsingTable: table,
    automaton: buildRecursiveDescentAutomaton(grammar, last?.activeStateId, last?.activeEdgeId),
    steps,
    parseTree: tree,
    parseTreeDot: generateParseTreeDot(tree),
    errors,
    lexicalErrors,
    durationMs: Number((performance.now() - startTime).toFixed(3)),
  };
}
