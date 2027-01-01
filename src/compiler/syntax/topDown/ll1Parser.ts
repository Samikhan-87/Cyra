import { computeFirstAndFollow, computeFirstOfSequence } from '../firstFollowCalculator';
import { EOF_SYMBOL, EPSILON, formatProduction, isEpsilonRhs } from '../grammarModel';
import { validateGrammar } from '../grammarValidator';
import { cloneTree, generateParseTreeDot } from '../parseTreeBuilder';
import type {
  AutomatonData,
  AutomatonState,
  AutomatonTransition,
  FirstFollowResult,
  Grammar,
  GrammarConflict,
  MappedInputToken,
  ParseStep,
  ParseTreeNode,
  ParserExecutionResult,
  ParsingTableData,
  Production,
  SyntaxErrorDetail,
} from '../types';
import type { Diagnostic } from '../../diagnostics/Diagnostic';

export function buildLL1Table(
  grammar: Grammar,
  ff: FirstFollowResult
): {
  table: ParsingTableData;
  prodLookup: Record<string, Record<string, Production[]>>;
} {
  const ntSet = new Set(grammar.nonTerminals);
  const cols = [...grammar.terminals, EOF_SYMBOL];
  const cells: Record<string, Record<string, string[]>> = {};
  const prodLookup: Record<string, Record<string, Production[]>> = {};
  const conflicts: GrammarConflict[] = [];

  for (const nt of grammar.nonTerminals) {
    cells[nt] = {};
    prodLookup[nt] = {};
    for (const col of cols) {
      cells[nt][col] = [];
      prodLookup[nt][col] = [];
    }
  }

  for (const prod of grammar.productions) {
    const { firstSet, derivesEpsilon } = computeFirstOfSequence(
      prod.rhs,
      ff.first,
      ff.nullable,
      ntSet
    );

    for (const terminal of firstSet) {
      if (!cells[prod.lhs][terminal]) continue;
      const text = formatProduction(prod);
      if (!cells[prod.lhs][terminal].includes(text)) {
        cells[prod.lhs][terminal].push(text);
        prodLookup[prod.lhs][terminal].push(prod);
      }
    }

    if (derivesEpsilon) {
      for (const followSym of ff.follow[prod.lhs] ?? []) {
        if (!cells[prod.lhs][followSym]) continue;
        const text = formatProduction(prod);
        if (!cells[prod.lhs][followSym].includes(text)) {
          cells[prod.lhs][followSym].push(text);
          prodLookup[prod.lhs][followSym].push(prod);
        }
      }
    }
  }

  for (const nt of grammar.nonTerminals) {
    for (const col of cols) {
      const entries = cells[nt][col];
      if (entries.length > 1) {
        const hasEps = entries.some((e) => e.endsWith(`-> ${EPSILON}`));
        const type = hasEps ? 'FIRST/FOLLOW' : 'FIRST/FIRST';
        conflicts.push({
          type,
          row: nt,
          col,
          entries: [...entries],
          description: `${type} conflict in M[${nt}, ${col}]: ${entries.join(' vs ')}`,
        });
      }
    }
  }

  return {
    table: {
      kind: 'll1',
      rowHeaders: [...grammar.nonTerminals],
      actionCols: cols,
      gotoCols: [],
      cells,
      conflicts,
    },
    prodLookup,
  };
}

function escapeDot(s: string): string {
  return s.replace(/\\/g, '\\\\').replace(/"/g, '\\"');
}

export function buildLL1Automaton(
  grammar: Grammar,
  ff: FirstFollowResult,
  table: ParsingTableData,
  activeStateId?: string,
  activeEdgeId?: string
): AutomatonData {
  const states: AutomatonState[] = [
    { id: 'START', index: 0, label: 'Start\nInit Stack', items: [], isStart: true },
    { id: 'DISPATCH', index: 1, label: 'Check Top\nStack & Lookahead', items: [] },
    { id: 'MATCH', index: 2, label: 'Match Terminal\nAdvance Input', items: [] },
    { id: 'EOF_CHECK', index: 3, label: 'End Marker $\nCheck', items: [] },
    { id: 'ACCEPT', index: 4, label: 'ACCEPT', items: [], isAccept: true },
    { id: 'ERROR', index: 5, label: 'SYNTAX\nERROR', items: [] },
  ];

  // Add non-terminal decision nodes derived from the actual LL(1) table
  const ntNodeIds = new Map<string, string>();
  grammar.nonTerminals.slice(0, 12).forEach((nt, idx) => {
    const id = `NT_${nt.replace(/[^A-Za-z0-9_]/g, '_')}`;
    ntNodeIds.set(nt, id);
    const firstStr = (ff.first[nt] ?? []).slice(0, 4).join(', ');
    const followStr = (ff.follow[nt] ?? []).slice(0, 4).join(', ');
    states.push({
      id,
      index: 6 + idx,
      label: `${nt}\nFIRST:{${firstStr}}\nFOLLOW:{${followStr}}`,
      items: [],
    });
  });

  const transitions: AutomatonTransition[] = [
    { id: 'START->DISPATCH', from: 'START', to: 'DISPATCH', symbol: `push $, ${grammar.startSymbol}`, kind: 'control' },
    { id: 'DISPATCH->MATCH', from: 'DISPATCH', to: 'MATCH', symbol: 'top == lookahead', kind: 'control' },
    { id: 'MATCH->DISPATCH', from: 'MATCH', to: 'DISPATCH', symbol: 'next token', kind: 'control' },
    { id: 'DISPATCH->EOF_CHECK', from: 'DISPATCH', to: 'EOF_CHECK', symbol: 'top == $', kind: 'control' },
    { id: 'EOF_CHECK->ACCEPT', from: 'EOF_CHECK', to: 'ACCEPT', symbol: 'input == $', kind: 'control' },
    { id: 'DISPATCH->ERROR', from: 'DISPATCH', to: 'ERROR', symbol: 'empty M[X,a]', kind: 'control' },
  ];

  for (const nt of grammar.nonTerminals.slice(0, 12)) {
    const ntId = ntNodeIds.get(nt)!;
    const cols = table.actionCols.filter((c) => (table.cells[nt]?.[c]?.length ?? 0) > 0);
    const label = cols.slice(0, 4).join(', ') + (cols.length > 4 ? ', …' : '');
    transitions.push({
      id: `DISPATCH->${ntId}`,
      from: 'DISPATCH',
      to: ntId,
      symbol: label || 'no entry',
      kind: 'control',
    });
    transitions.push({
      id: `${ntId}->DISPATCH`,
      from: ntId,
      to: 'DISPATCH',
      symbol: 'push RHS',
      kind: 'control',
    });
  }

  const lines: string[] = [
    'digraph LL1_ControlFlow {',
    '  rankdir=LR;',
    '  bgcolor="transparent";',
    '  pad="0.3";',
    '  nodesep="0.35";',
    '  ranksep="0.55";',
    '  node [fontname="JetBrains Mono, Consolas, monospace", fontsize=9.5, style="filled,rounded", penwidth=1.4];',
    '  edge [fontname="JetBrains Mono, Consolas, monospace", fontsize=8.5, arrowsize=0.7];',
  ];

  for (const st of states) {
    const active = st.id === activeStateId;
    let shape = 'box';
    let fillcolor = '#141524';
    let color = '#475569';
    let fontcolor = '#CBD5E1';

    if (st.isStart) {
      fillcolor = '#1E1B4B';
      color = '#8B7CFF';
      fontcolor = '#E2E8F0';
    } else if (st.isAccept) {
      shape = 'doublecircle';
      fillcolor = '#052E16';
      color = '#22C55E';
      fontcolor = '#DCFCE7';
    } else if (st.id === 'ERROR') {
      fillcolor = '#450A0A';
      color = '#EF4444';
      fontcolor = '#FCA5A5';
    } else if (st.id.startsWith('NT_')) {
      fillcolor = '#121829';
      color = '#38BDF8';
      fontcolor = '#E0F2FE';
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

export function runLL1OrPredictiveParser(
  grammar: Grammar,
  inputTokens: MappedInputToken[],
  parserId: 'll1' | 'predictive',
  lexicalErrors: Diagnostic[] = []
): ParserExecutionResult {
  const startTime = performance.now();
  const validation = validateGrammar(grammar);
  const ff = computeFirstAndFollow(grammar);
  const { table, prodLookup } = buildLL1Table(grammar, ff);

  const compatibilityNotes: string[] = [];
  if (validation.hasLeftRecursion) {
    compatibilityNotes.push(
      `Left recursion detected in ${validation.leftRecursiveNonTerminals.join(', ')}. Use Grammar Transformer to eliminate left recursion.`
    );
  }
  if (validation.hasCommonPrefix) {
    compatibilityNotes.push(
      `Common prefix detected in ${validation.commonPrefixNonTerminals.join(', ')}. Consider Left Factoring.`
    );
  }
  if (table.conflicts.length > 0) {
    compatibilityNotes.push(
      `${table.conflicts.length} LL(1) table conflict(s) detected. Grammar is not strictly LL(1); first entry will be attempted.`
    );
  }

  const compatible =
    validation.valid && !validation.hasLeftRecursion && table.conflicts.length === 0;

  let nodeSeq = 1;
  const newNodeId = () => `n${nodeSeq++}`;

  const rootNode: ParseTreeNode = {
    id: newNodeId(),
    symbol: grammar.startSymbol,
    kind: 'non-terminal',
    children: [],
  };
  const tree: ParseTreeNode = rootNode;
  const nodeById = new Map<string, ParseTreeNode>([[rootNode.id, rootNode]]);
  const captureSnapshots = inputTokens.length <= 35;

  interface StackItem {
    symbol: string;
    treeNodeId?: string;
  }

  const stack: StackItem[] = [{ symbol: EOF_SYMBOL }, { symbol: grammar.startSymbol, treeNodeId: rootNode.id }];
  const ntSet = new Set(grammar.nonTerminals);
  const steps: ParseStep[] = [];
  const errors: SyntaxErrorDetail[] = [];

  let cursor = 0;
  let stepNum = 0;
  const maxSteps = 12_000;
  let accepted = false;

  const snapshotStack = () => stack.map((s) => s.symbol);
  const snapshotInput = () => inputTokens.slice(cursor).map((t) => t.terminal);

  steps.push({
    step: stepNum++,
    stack: snapshotStack(),
    remainingInput: snapshotInput(),
    action: `Initialize stack with [$, ${grammar.startSymbol}]`,
    activeStateId: 'START',
    activeEdgeId: 'START->DISPATCH',
    parseTreeSnapshot: captureSnapshots ? cloneTree(tree) : undefined,
    explanation: `Initialized predictive stack with end-marker '$' and start symbol '${grammar.startSymbol}'.`,
  });

  if (validation.hasLeftRecursion) {
    const err: SyntaxErrorDetail = {
      id: 'SYN-LR',
      errorType: 'Unsupported Left-Recursive Grammar',
      line: inputTokens[0]?.line ?? 1,
      column: inputTokens[0]?.column ?? 1,
      tokenPosition: 0,
      unexpectedToken: inputTokens[0]?.lexeme ?? '$',
      expectedTokens: [],
      explanation: `Top-down predictive parsing cannot run safely on left-recursive non-terminals (${validation.leftRecursiveNonTerminals.join(', ')}).`,
      suggestion: 'Open the Grammar tab and click "Eliminate Left Recursion" to transform the grammar.',
    };
    errors.push(err);
    steps.push({
      step: stepNum++,
      stack: snapshotStack(),
      remainingInput: snapshotInput(),
      action: 'Error: Left recursion prevents top-down parsing',
      activeStateId: 'ERROR',
      activeEdgeId: 'DISPATCH->ERROR',
      parseTreeSnapshot: cloneTree(tree),
      explanation: err.explanation,
      isError: true,
    });
  } else {
    while (stack.length > 0 && stepNum < maxSteps) {
      const top = stack[stack.length - 1];
      const curTok = inputTokens[cursor] ?? {
        index: cursor + 1,
        terminal: EOF_SYMBOL,
        lexeme: EOF_SYMBOL,
        tokenType: 'EOF' as const,
        line: 1,
        column: 1,
      };
      const lookahead = curTok.terminal;

      if (top.symbol === EOF_SYMBOL && lookahead === EOF_SYMBOL) {
        accepted = errors.length === 0;
        steps.push({
          step: stepNum++,
          stack: snapshotStack(),
          remainingInput: snapshotInput(),
          action: accepted ? 'ACCEPT' : 'REJECT (Recovered Errors)',
          activeStateId: 'ACCEPT',
          activeEdgeId: 'EOF_CHECK->ACCEPT',
          parseTreeSnapshot: cloneTree(tree),
          explanation: accepted
            ? 'Stack end-marker $ matched input $. Input string accepted.'
            : 'Reached end of input after panic-mode recovery.',
          isAccept: accepted,
          isError: !accepted,
        });
        break;
      }

      if (!ntSet.has(top.symbol)) {
        // Terminal or $
        if (top.symbol === lookahead) {
          stack.pop();
          if (top.treeNodeId) {
            const targetNode = nodeById.get(top.treeNodeId);
            if (targetNode) {
              targetNode.lexeme = curTok.lexeme;
              targetNode.line = curTok.line;
              targetNode.column = curTok.column;
            }
          }
          cursor++;
          steps.push({
            step: stepNum++,
            stack: snapshotStack(),
            remainingInput: snapshotInput(),
            action: `Match '${top.symbol}'`,
            currentToken: curTok.lexeme,
            activeStateId: 'MATCH',
            activeEdgeId: 'MATCH->DISPATCH',
            activeTreeNodeId: top.treeNodeId,
            parseTreeSnapshot: captureSnapshots ? cloneTree(tree) : undefined,
            explanation: `Matched terminal '${top.symbol}' (lexeme '${curTok.lexeme}') and advanced input.`,
          });
        } else {
          // Terminal mismatch -> panic recovery: pop missing terminal
          const errId = `SYN-${errors.length + 1}`;
          const detail: SyntaxErrorDetail = {
            id: errId,
            errorType: top.symbol === ';' ? 'Missing Semicolon' : 'Unexpected Token',
            line: curTok.line,
            column: curTok.column,
            tokenPosition: cursor + 1,
            unexpectedToken: curTok.lexeme,
            expectedTokens: [top.symbol],
            explanation: `Expected '${top.symbol}', but encountered '${curTok.lexeme}'.`,
            suggestion: `Insert '${top.symbol}' before '${curTok.lexeme}' at line ${curTok.line}, col ${curTok.column}.`,
            recovered: true,
          };
          errors.push(detail);
          stack.pop();
          steps.push({
            step: stepNum++,
            stack: snapshotStack(),
            remainingInput: snapshotInput(),
            action: `Error: Expected '${top.symbol}', found '${curTok.lexeme}' (popped '${top.symbol}')`,
            currentToken: curTok.lexeme,
            activeStateId: 'ERROR',
            activeEdgeId: 'DISPATCH->ERROR',
            parseTreeSnapshot: captureSnapshots ? cloneTree(tree) : undefined,
            explanation: detail.explanation,
            isError: true,
          });
        }
        continue;
      }

      // Non-terminal expansion via LL(1) table
      const prods = prodLookup[top.symbol]?.[lookahead] ?? [];
      if (prods.length === 0) {
        const expected = Object.entries(prodLookup[top.symbol] ?? {})
          .filter(([, arr]) => arr.length > 0)
          .map(([col]) => col);

        const detail: SyntaxErrorDetail = {
          id: `SYN-${errors.length + 1}`,
          errorType: lookahead === EOF_SYMBOL ? 'Unexpected End of Input' : 'No Table Entry',
          line: curTok.line,
          column: curTok.column,
          tokenPosition: cursor + 1,
          unexpectedToken: curTok.lexeme,
          expectedTokens: expected,
          explanation: `Empty cell M[${top.symbol}, ${lookahead}]. Expected one of: ${expected.join(', ') || 'none'}.`,
          suggestion:
            expected.length > 0
              ? `Replace or fix '${curTok.lexeme}' with one of: ${expected.slice(0, 5).join(', ')}.`
              : `Check syntax around line ${curTok.line}.`,
          recovered: true,
        };
        errors.push(detail);

        // Panic-mode recovery: if lookahead in FOLLOW(top) or EOF, pop non-terminal; else skip token
        const followTop = new Set(ff.follow[top.symbol] ?? []);
        if (followTop.has(lookahead) || lookahead === EOF_SYMBOL) {
          stack.pop();
        } else {
          cursor++;
        }

        steps.push({
          step: stepNum++,
          stack: snapshotStack(),
          remainingInput: snapshotInput(),
          action: `Error in M[${top.symbol}, ${lookahead}] (panic recovery)`,
          currentToken: curTok.lexeme,
          activeStateId: 'ERROR',
          activeEdgeId: 'DISPATCH->ERROR',
          activeTableCell: { row: top.symbol, col: lookahead },
          parseTreeSnapshot: captureSnapshots ? cloneTree(tree) : undefined,
          explanation: detail.explanation,
          isError: true,
        });
        continue;
      }

      const chosen = prods[0];
      const prodText = formatProduction(chosen);
      stack.pop();

      const childNodes: ParseTreeNode[] = [];
      if (isEpsilonRhs(chosen.rhs)) {
        childNodes.push({
          id: newNodeId(),
          symbol: EPSILON,
          kind: 'epsilon',
          children: [],
        });
      } else {
        for (const sym of chosen.rhs) {
          childNodes.push({
            id: newNodeId(),
            symbol: sym,
            kind: ntSet.has(sym) ? 'non-terminal' : 'terminal',
            children: [],
          });
        }
        // Push RHS in reverse order onto stack
        for (let i = childNodes.length - 1; i >= 0; i--) {
          stack.push({ symbol: childNodes[i].symbol, treeNodeId: childNodes[i].id });
        }
      }

      if (top.treeNodeId) {
        const parentNode = nodeById.get(top.treeNodeId);
        if (parentNode) {
          parentNode.productionId = chosen.id;
          parentNode.children = childNodes;
        }
      }
      for (const ch of childNodes) {
        nodeById.set(ch.id, ch);
      }

      const ntNodeId = `NT_${chosen.lhs.replace(/[^A-Za-z0-9_]/g, '_')}`;
      steps.push({
        step: stepNum++,
        stack: snapshotStack(),
        remainingInput: snapshotInput(),
        action: `Expand ${prodText}`,
        production: prodText,
        currentToken: curTok.lexeme,
        activeStateId: ntNodeId,
        activeEdgeId: `DISPATCH->${ntNodeId}`,
        activeTableCell: { row: top.symbol, col: lookahead },
        activeTreeNodeId: top.treeNodeId,
        parseTreeSnapshot: captureSnapshots ? cloneTree(tree) : undefined,
        explanation: `Table M[${top.symbol}, ${lookahead}] selected production (${chosen.id}) ${prodText}.`,
      });
    }

    if (!accepted && errors.length === 0 && stepNum >= maxSteps) {
      const tok = inputTokens[cursor] ?? { line: 1, column: 1, lexeme: EOF_SYMBOL };
      const detail: SyntaxErrorDetail = {
        id: `SYN-${errors.length + 1}`,
        errorType: 'Parser Step Limit Exceeded',
        line: tok.line,
        column: tok.column,
        tokenPosition: cursor + 1,
        unexpectedToken: tok.lexeme,
        expectedTokens: [],
        explanation: `Predictive parser reached the safety limit of ${maxSteps.toLocaleString()} steps before finishing.`,
        suggestion: 'Try splitting this module into smaller functions or use an LR parser.',
      };
      errors.push(detail);
      steps.push({
        step: stepNum++,
        stack: snapshotStack(),
        remainingInput: snapshotInput(),
        action: `Stopped: step limit (${maxSteps.toLocaleString()}) reached`,
        currentToken: tok.lexeme,
        activeStateId: 'ERROR',
        activeEdgeId: 'DISPATCH->ERROR',
        parseTreeSnapshot: cloneTree(tree),
        explanation: detail.explanation,
        isError: true,
      });
    }
  }

  const lastStep = steps[steps.length - 1];
  const automaton = buildLL1Automaton(
    grammar,
    ff,
    table,
    lastStep?.activeStateId,
    lastStep?.activeEdgeId
  );

  return {
    parserId,
    parserName:
      parserId === 'll1' ? 'LL(1) Parser' : 'Non-Recursive Predictive Parser',
    category: 'top-down',
    accepted,
    compatible,
    compatibilityNotes,
    inputTokens,
    validation,
    firstFollow: ff,
    parsingTable: table,
    automaton,
    steps,
    parseTree: tree,
    parseTreeDot: generateParseTreeDot(tree),
    errors,
    lexicalErrors,
    durationMs: Number((performance.now() - startTime).toFixed(3)),
  };
}
