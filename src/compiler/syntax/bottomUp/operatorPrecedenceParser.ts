import type { Diagnostic } from '../../diagnostics/Diagnostic';
import { computeFirstAndFollow } from '../firstFollowCalculator';
import { EOF_SYMBOL, formatProduction, isEpsilonRhs } from '../grammarModel';
import { validateGrammar } from '../grammarValidator';
import { cloneTree, generateParseTreeDot } from '../parseTreeBuilder';
import type {
  AutomatonData,
  AutomatonState,
  AutomatonTransition,
  Grammar,
  GrammarConflict,
  MappedInputToken,
  OperatorPrecedenceData,
  ParseStep,
  ParseTreeNode,
  ParserExecutionResult,
  ParsingTableData,
  Production,
  SyntaxErrorDetail,
} from '../types';

export function computeFirstVTAndLastVT(grammar: Grammar): {
  firstVT: Record<string, string[]>;
  lastVT: Record<string, string[]>;
} {
  const ntSet = new Set(grammar.nonTerminals);
  const fvt: Record<string, Set<string>> = {};
  const lvt: Record<string, Set<string>> = {};

  for (const nt of grammar.nonTerminals) {
    fvt[nt] = new Set();
    lvt[nt] = new Set();
  }

  let changed = true;
  while (changed) {
    changed = false;
    for (const p of grammar.productions) {
      if (isEpsilonRhs(p.rhs)) continue;
      // FIRSTVT: A -> a... or A -> B a...
      const firstSym = p.rhs[0];
      if (!ntSet.has(firstSym)) {
        if (!fvt[p.lhs].has(firstSym)) {
          fvt[p.lhs].add(firstSym);
          changed = true;
        }
      } else {
        for (const t of fvt[firstSym]) {
          if (!fvt[p.lhs].has(t)) {
            fvt[p.lhs].add(t);
            changed = true;
          }
        }
        if (p.rhs.length > 1 && !ntSet.has(p.rhs[1])) {
          if (!fvt[p.lhs].has(p.rhs[1])) {
            fvt[p.lhs].add(p.rhs[1]);
            changed = true;
          }
        }
      }

      // LASTVT: A -> ...a or A -> ...a B
      const lastIdx = p.rhs.length - 1;
      const lastSym = p.rhs[lastIdx];
      if (!ntSet.has(lastSym)) {
        if (!lvt[p.lhs].has(lastSym)) {
          lvt[p.lhs].add(lastSym);
          changed = true;
        }
      } else {
        for (const t of lvt[lastSym]) {
          if (!lvt[p.lhs].has(t)) {
            lvt[p.lhs].add(t);
            changed = true;
          }
        }
        if (lastIdx - 1 >= 0 && !ntSet.has(p.rhs[lastIdx - 1])) {
          if (!lvt[p.lhs].has(p.rhs[lastIdx - 1])) {
            lvt[p.lhs].add(p.rhs[lastIdx - 1]);
            changed = true;
          }
        }
      }
    }
  }

  const firstVT: Record<string, string[]> = {};
  const lastVT: Record<string, string[]> = {};
  for (const nt of grammar.nonTerminals) {
    firstVT[nt] = Array.from(fvt[nt]);
    lastVT[nt] = Array.from(lvt[nt]);
  }
  return { firstVT, lastVT };
}

export function buildOperatorPrecedenceTable(grammar: Grammar): {
  opData: OperatorPrecedenceData;
  table: ParsingTableData;
} {
  const validation = validateGrammar(grammar);
  const { firstVT, lastVT } = computeFirstVTAndLastVT(grammar);
  const ntSet = new Set(grammar.nonTerminals);
  const cols = [...grammar.terminals, EOF_SYMBOL];

  const cells: Record<string, Record<string, string[]>> = {};
  for (const r of cols) {
    cells[r] = {};
    for (const c of cols) {
      cells[r][c] = [];
    }
  }

  const addRel = (a: string, b: string, rel: string) => {
    if (!cells[a]?.[b]) return;
    if (!cells[a][b].includes(rel)) {
      cells[a][b].push(rel);
    }
  };

  for (const p of grammar.productions) {
    if (isEpsilonRhs(p.rhs)) continue;
    for (let i = 0; i < p.rhs.length - 1; i++) {
      const s1 = p.rhs[i];
      const s2 = p.rhs[i + 1];

      // a b -> a ≐ b
      if (!ntSet.has(s1) && !ntSet.has(s2)) {
        addRel(s1, s2, '≐');
      }
      // a B c -> a ≐ c
      if (i + 2 < p.rhs.length && !ntSet.has(s1) && ntSet.has(s2) && !ntSet.has(p.rhs[i + 2])) {
        addRel(s1, p.rhs[i + 2], '≐');
      }
      // a B -> a ⋖ FIRSTVT(B)
      if (!ntSet.has(s1) && ntSet.has(s2)) {
        for (const t of firstVT[s2] ?? []) {
          addRel(s1, t, '⋖');
        }
      }
      // B a -> LASTVT(B) ⋗ a
      if (ntSet.has(s1) && !ntSet.has(s2)) {
        for (const t of lastVT[s1] ?? []) {
          addRel(t, s2, '⋗');
        }
      }
    }
  }

  // $ relations with start symbol
  for (const t of firstVT[grammar.startSymbol] ?? []) {
    addRel(EOF_SYMBOL, t, '⋖');
  }
  for (const t of lastVT[grammar.startSymbol] ?? []) {
    addRel(t, EOF_SYMBOL, '⋗');
  }

  const conflicts: GrammarConflict[] = [];
  for (const r of cols) {
    for (const c of cols) {
      const entries = cells[r][c];
      if (entries.length > 1) {
        conflicts.push({
          type: 'PRECEDENCE',
          row: r,
          col: c,
          entries: [...entries],
          description: `Precedence conflict for (${r}, ${c}): ${entries.join(' vs ')}`,
        });
      }
    }
  }

  return {
    opData: {
      firstVT,
      lastVT,
      relations: cells,
      isValidOperatorGrammar: validation.isOperatorGrammar,
      issues: validation.operatorGrammarIssues,
    },
    table: {
      kind: 'operator-precedence',
      rowHeaders: cols,
      actionCols: cols,
      gotoCols: [],
      cells,
      conflicts,
    },
  };
}

function escapeDot(s: string): string {
  return s.replace(/\\/g, '\\\\').replace(/"/g, '\\"');
}

export function buildOperatorPrecedenceAutomata(
  table: ParsingTableData,
  activeStateId?: string,
  activeEdgeId?: string
): AutomatonData {
  // 1. Shift/Reduce Parsing State Machine (primary interactive execution state graph)
  const states: AutomatonState[] = [
    { id: 'START', index: 0, label: 'Init Stack [$]\nRead Lookahead b', items: [], isStart: true },
    { id: 'COMPARE', index: 1, label: 'Compare Top Terminal a\nvs Lookahead b', items: [] },
    { id: 'SHIFT', index: 2, label: 'a ⋖ b or a ≐ b\nSHIFT b onto Stack', items: [] },
    { id: 'REDUCE', index: 3, label: 'a ⋗ b\nFind Handle & REDUCE', items: [] },
    { id: 'ACCEPT', index: 4, label: 'a == $ && b == $\nACCEPT', items: [], isAccept: true },
    { id: 'ERROR', index: 5, label: 'Undefined Relation\nSYNTAX ERROR', items: [] },
  ];

  const transitions: AutomatonTransition[] = [
    { id: 'START->COMPARE', from: 'START', to: 'COMPARE', symbol: 'begin', kind: 'control' },
    { id: 'COMPARE->SHIFT', from: 'COMPARE', to: 'SHIFT', symbol: '⋖ or ≐', kind: 'control' },
    { id: 'SHIFT->COMPARE', from: 'SHIFT', to: 'COMPARE', symbol: 'advance input', kind: 'control' },
    { id: 'COMPARE->REDUCE', from: 'COMPARE', to: 'REDUCE', symbol: '⋗', kind: 'control' },
    { id: 'REDUCE->COMPARE', from: 'REDUCE', to: 'COMPARE', symbol: 'handle reduced', kind: 'control' },
    { id: 'COMPARE->ACCEPT', from: 'COMPARE', to: 'ACCEPT', symbol: '$, $', kind: 'control' },
    { id: 'COMPARE->ERROR', from: 'COMPARE', to: 'ERROR', symbol: 'empty / invalid handle', kind: 'control' },
  ];

  const srLines: string[] = [
    'digraph OperatorPrecedenceStateMachine {',
    '  rankdir=LR;',
    '  bgcolor="transparent";',
    '  pad="0.3";',
    '  nodesep="0.45";',
    '  ranksep="0.6";',
    '  node [fontname="JetBrains Mono, Consolas, monospace", fontsize=9.5, style="filled,rounded", penwidth=1.4];',
    '  edge [fontname="JetBrains Mono, Consolas, monospace", fontsize=8.5, arrowsize=0.7];',
  ];

  for (const st of states) {
    const active = st.id === activeStateId;
    let shape = 'box';
    let fillcolor = '#141524';
    let color = '#38BDF8';
    let fontcolor = '#E2E8F0';
    if (st.isStart) {
      fillcolor = '#1E1B4B';
      color = '#8B7CFF';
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
    srLines.push(
      `  "${st.id}" [shape=${shape}, label="${escapeDot(st.label)}", fillcolor="${fillcolor}", color="${color}", fontcolor="${fontcolor}", penwidth=${active ? 2.4 : 1.4}];`
    );
  }

  for (const tr of transitions) {
    const active = tr.id === activeEdgeId;
    const color = active ? '#F59E0B' : tr.to === 'ERROR' ? '#7F1D1D' : '#475569';
    const fontcolor = active ? '#FDE68A' : '#94A3B8';
    srLines.push(
      `  "${tr.from}" -> "${tr.to}" [label=" ${escapeDot(tr.symbol)} ", color="${color}", fontcolor="${fontcolor}", penwidth=${active ? 2.3 : 1.1}];`
    );
  }
  srLines.push('}');

  // 2. Directed Precedence Relation Graph derived directly from table relations
  const relLines: string[] = [
    'digraph PrecedenceRelationGraph {',
    '  rankdir=LR;',
    '  bgcolor="transparent";',
    '  pad="0.3";',
    '  nodesep="0.4";',
    '  ranksep="0.65";',
    '  node [fontname="JetBrains Mono, Consolas, monospace", fontsize=10, shape=circle, style=filled, fillcolor="#141524", color="#8B7CFF", fontcolor="#E2E8F0", penwidth=1.4];',
    '  edge [fontname="JetBrains Mono, Consolas, monospace", fontsize=9, arrowsize=0.7];',
  ];

  const terms = table.rowHeaders.slice(0, 12);
  for (const r of terms) {
    relLines.push(`  "${escapeDot(r)}";`);
  }
  for (const r of terms) {
    for (const c of terms) {
      const rels = table.cells[r]?.[c] ?? [];
      if (rels.length === 0) continue;
      const relLabel = rels.join('/');
      const color = rels.includes('⋖') ? '#38BDF8' : rels.includes('⋗') ? '#A78BFA' : '#22C55E';
      relLines.push(
        `  "${escapeDot(r)}" -> "${escapeDot(c)}" [label=" ${escapeDot(relLabel)} ", color="${color}", fontcolor="${color}"];`
      );
    }
  }
  relLines.push('}');

  return {
    states,
    transitions,
    dot: relLines.join('\n'),
    secondaryDot: srLines.join('\n'),
    secondaryLabel: 'Shift/Reduce State Machine',
  };
}

export function runOperatorPrecedenceParser(
  grammar: Grammar,
  inputTokens: MappedInputToken[],
  lexicalErrors: Diagnostic[] = []
): ParserExecutionResult {
  const startTime = performance.now();
  const validation = validateGrammar(grammar);
  const ff = computeFirstAndFollow(grammar);
  const { opData, table } = buildOperatorPrecedenceTable(grammar);

  const compatibilityNotes: string[] = [];
  if (!opData.isValidOperatorGrammar) {
    compatibilityNotes.push(...opData.issues);
  }
  if (table.conflicts.length > 0) {
    compatibilityNotes.push(
      `${table.conflicts.length} precedence conflict(s) detected in relation table.`
    );
  }

  const compatible = validation.valid && opData.isValidOperatorGrammar && table.conflicts.length === 0;
  const ntSet = new Set(grammar.nonTerminals);
  const steps: ParseStep[] = [];
  const errors: SyntaxErrorDetail[] = [];

  interface OPStackItem {
    symbol: string;
    isTerminal: boolean;
    treeNode?: ParseTreeNode;
  }

  const stack: OPStackItem[] = [{ symbol: EOF_SYMBOL, isTerminal: true }];
  let cursor = 0;
  let stepNum = 0;
  let nodeSeq = 1;
  const maxSteps = 6000;
  let accepted = false;
  let finalTree: ParseTreeNode | null = null;
  const newNodeId = () => `op${nodeSeq++}`;

  const topTerminalIndex = (): number => {
    for (let i = stack.length - 1; i >= 0; i--) {
      if (stack[i].isTerminal) return i;
    }
    return 0;
  };

  const formatStack = () => stack.map((s) => s.symbol);
  const remaining = () => inputTokens.slice(cursor).map((t) => t.terminal);

  const snapshotForest = (): ParseTreeNode | null => {
    const nodes = stack.map((s) => s.treeNode).filter(Boolean) as ParseTreeNode[];
    if (nodes.length === 0) return null;
    if (nodes.length === 1) return cloneTree(nodes[0]);
    return {
      id: 'op-partial',
      symbol: `${grammar.startSymbol} (partial)`,
      kind: 'non-terminal',
      children: nodes.map((n) => cloneTree(n)!),
    };
  };

  // Helper to match a handle pattern against grammar productions (treating non-terminals modulo skeletal match)
  const findMatchingProduction = (handleSyms: string[]): Production | null => {
    for (const p of grammar.productions) {
      if (p.rhs.length !== handleSyms.length) continue;
      let ok = true;
      for (let i = 0; i < p.rhs.length; i++) {
        const expectedIsNt = ntSet.has(p.rhs[i]);
        const actualIsNt = ntSet.has(handleSyms[i]);
        if (expectedIsNt !== actualIsNt) {
          ok = false;
          break;
        }
        if (!expectedIsNt && p.rhs[i] !== handleSyms[i]) {
          ok = false;
          break;
        }
      }
      if (ok) return p;
    }
    return null;
  };

  steps.push({
    step: stepNum++,
    stack: formatStack(),
    remainingInput: remaining(),
    action: 'Initialize stack [$]',
    activeStateId: 'START',
    activeEdgeId: 'START->COMPARE',
    parseTreeSnapshot: null,
    explanation: 'Initialized Operator Precedence stack with $.',
  });

  if (!opData.isValidOperatorGrammar) {
    errors.push({
      id: 'SYN-OP',
      errorType: 'Invalid Operator Grammar',
      line: 1,
      column: 1,
      tokenPosition: 0,
      unexpectedToken: inputTokens[0]?.lexeme ?? '$',
      expectedTokens: [],
      explanation: `Operator Precedence Parsing requires an operator grammar (no ε-productions and no adjacent non-terminals). ${opData.issues[0] ?? ''}`,
      suggestion: 'Switch to the "Operator Precedence Expressions" preset or remove ε / adjacent non-terminals.',
    });
    steps.push({
      step: stepNum++,
      stack: formatStack(),
      remainingInput: remaining(),
      action: 'Error: Grammar is not an Operator Grammar',
      activeStateId: 'ERROR',
      activeEdgeId: 'COMPARE->ERROR',
      parseTreeSnapshot: null,
      explanation: errors[0].explanation,
      isError: true,
    });
  } else {
    while (stepNum < maxSteps) {
      const tIdx = topTerminalIndex();
      const a = stack[tIdx].symbol;
      const tok = inputTokens[cursor] ?? {
        index: cursor + 1,
        terminal: EOF_SYMBOL,
        lexeme: EOF_SYMBOL,
        tokenType: 'EOF' as const,
        line: 1,
        column: 1,
      };
      const b = tok.terminal;

      if (a === EOF_SYMBOL && b === EOF_SYMBOL) {
        // In Operator Precedence parsing, single-symbol non-terminal chains (e.g. F -> T -> E)
        // have no terminal between them to trigger ⋗; complete any valid unit-production chain to startSymbol.
        if (stack.length === 2 && !stack[1].isTerminal && stack[1].symbol !== grammar.startSymbol) {
          const findUnitChain = (from: string, target: string): Production[] | null => {
            const queue: { sym: string; path: Production[] }[] = [{ sym: from, path: [] }];
            const seen = new Set<string>([from]);
            while (queue.length > 0) {
              const cur = queue.shift()!;
              for (const p of grammar.productions) {
                if (p.rhs.length === 1 && p.rhs[0] === cur.sym) {
                  const nextPath = [...cur.path, p];
                  if (p.lhs === target) return nextPath;
                  if (!seen.has(p.lhs)) {
                    seen.add(p.lhs);
                    queue.push({ sym: p.lhs, path: nextPath });
                  }
                }
              }
            }
            return null;
          };

          const unitChain = findUnitChain(stack[1].symbol, grammar.startSymbol);
          if (unitChain) {
            for (const prod of unitChain) {
              const childItem = stack.pop()!;
              const parentNode: ParseTreeNode = {
                id: newNodeId(),
                symbol: prod.lhs,
                kind: 'non-terminal',
                productionId: prod.id,
                children: childItem.treeNode ? [childItem.treeNode] : [],
              };
              stack.push({ symbol: prod.lhs, isTerminal: false, treeNode: parentNode });
              finalTree = snapshotForest();
              const prodText = formatProduction(prod);
              steps.push({
                step: stepNum++,
                stack: formatStack(),
                remainingInput: remaining(),
                relation: '⋗',
                action: `Reduce ${prodText} (unit)`,
                production: prodText,
                activeStateId: 'REDUCE',
                activeEdgeId: 'COMPARE->REDUCE',
                activeTreeNodeId: parentNode.id,
                parseTreeSnapshot: cloneTree(finalTree),
                explanation: `Completed unit-production chain using ${prodText} to reach start symbol '${grammar.startSymbol}'.`,
              });
            }
          }
        }

        accepted = stack.length === 2 && stack[1].symbol === grammar.startSymbol;
        finalTree = stack[1]?.treeNode ?? snapshotForest();
        if (!accepted && errors.length === 0) {
          errors.push({
            id: `SYN-${errors.length + 1}`,
            errorType: 'Incomplete Reduction',
            line: tok.line,
            column: tok.column,
            tokenPosition: cursor + 1,
            unexpectedToken: tok.lexeme,
            expectedTokens: [],
            explanation: `Reached end of input, but stack did not reduce to start symbol '${grammar.startSymbol}'.`,
            suggestion: 'Check missing operands or unmatched delimiters.',
          });
        }
        steps.push({
          step: stepNum++,
          stack: formatStack(),
          remainingInput: remaining(),
          relation: '≐',
          action: accepted ? 'ACCEPT' : 'REJECT',
          activeStateId: accepted ? 'ACCEPT' : 'ERROR',
          activeEdgeId: accepted ? 'COMPARE->ACCEPT' : 'COMPARE->ERROR',
          activeTreeNodeId: finalTree?.id,
          parseTreeSnapshot: cloneTree(finalTree),
          explanation: accepted
            ? `Stack reduced to [$, ${grammar.startSymbol}] at $. Input accepted.`
            : 'Failed to reduce stack to start symbol.',
          isAccept: accepted,
          isError: !accepted,
        });
        break;
      }

      const rels = table.cells[a]?.[b] ?? [];
      if (rels.length === 0) {
        const expected = table.actionCols.filter(
          (col) => (table.cells[a]?.[col]?.length ?? 0) > 0
        );
        const detail: SyntaxErrorDetail = {
          id: `SYN-${errors.length + 1}`,
          errorType: 'Undefined Precedence Relation',
          line: tok.line,
          column: tok.column,
          tokenPosition: cursor + 1,
          unexpectedToken: tok.lexeme,
          expectedTokens: expected,
          explanation: `No precedence relation defined between stack terminal '${a}' and input '${b}' ('${tok.lexeme}').`,
          suggestion:
            expected.length > 0
              ? `Expected one of: ${expected.slice(0, 5).join(', ')} at line ${tok.line}, col ${tok.column}.`
              : `Check operator/operand placement near '${tok.lexeme}'.`,
        };
        errors.push(detail);
        finalTree = snapshotForest();
        steps.push({
          step: stepNum++,
          stack: formatStack(),
          remainingInput: remaining(),
          relation: '∅',
          action: `ERROR: no relation (${a}, ${b})`,
          currentToken: tok.lexeme,
          activeStateId: 'ERROR',
          activeEdgeId: 'COMPARE->ERROR',
          activeTableCell: { row: a, col: b },
          parseTreeSnapshot: cloneTree(finalTree),
          explanation: detail.explanation,
          isError: true,
        });
        break;
      }

      const rel = rels[0];
      if (rel === '⋖' || rel === '≐') {
        const leaf: ParseTreeNode = {
          id: newNodeId(),
          symbol: b,
          kind: 'terminal',
          lexeme: tok.lexeme,
          line: tok.line,
          column: tok.column,
          children: [],
        };
        stack.push({ symbol: b, isTerminal: true, treeNode: leaf });
        cursor++;
        finalTree = snapshotForest();
        steps.push({
          step: stepNum++,
          stack: formatStack(),
          remainingInput: remaining(),
          relation: rel,
          action: `Shift '${tok.lexeme}' (${a} ${rel} ${b})`,
          currentToken: tok.lexeme,
          activeStateId: 'SHIFT',
          activeEdgeId: 'COMPARE->SHIFT',
          activeTableCell: { row: a, col: b },
          activeTreeNodeId: leaf.id,
          parseTreeSnapshot: cloneTree(finalTree),
          explanation: `Since ${a} ${rel} ${b}, shifted '${tok.lexeme}' onto the stack.`,
        });
      } else {
        // rel === '⋗': find left end of handle by scanning backwards between terminals
        let lastTermIdx = tIdx;
        let handleStart = lastTermIdx;
        while (handleStart > 0) {
          let prevTermIdx = handleStart - 1;
          while (prevTermIdx > 0 && !stack[prevTermIdx].isTerminal) {
            prevTermIdx--;
          }
          const prevTerm = stack[prevTermIdx].symbol;
          const curTerm = stack[lastTermIdx].symbol;
          const prevRel = table.cells[prevTerm]?.[curTerm]?.[0];
          if (prevRel === '⋖') {
            handleStart = prevTermIdx + 1;
            break;
          }
          lastTermIdx = prevTermIdx;
          handleStart = prevTermIdx;
        }

        const handleItems = stack.splice(handleStart);
        const handleSyms = handleItems.map((h) => h.symbol);
        const prod = findMatchingProduction(handleSyms);

        if (!prod) {
          const detail: SyntaxErrorDetail = {
            id: `SYN-${errors.length + 1}`,
            errorType: 'Invalid Handle Reduction',
            line: tok.line,
            column: tok.column,
            tokenPosition: cursor + 1,
            unexpectedToken: tok.lexeme,
            expectedTokens: [],
            explanation: `Handle [${handleSyms.join(' ')}] does not match any grammar production.`,
            suggestion: 'Check missing operands or malformed expression.',
          };
          errors.push(detail);
          finalTree = snapshotForest();
          steps.push({
            step: stepNum++,
            stack: formatStack(),
            remainingInput: remaining(),
            relation: '⋗',
            action: `ERROR: invalid handle '${handleSyms.join(' ')}'`,
            activeStateId: 'ERROR',
            activeEdgeId: 'COMPARE->ERROR',
            activeTableCell: { row: a, col: b },
            parseTreeSnapshot: cloneTree(finalTree),
            explanation: detail.explanation,
            isError: true,
          });
          break;
        }

        const parentNode: ParseTreeNode = {
          id: newNodeId(),
          symbol: prod.lhs,
          kind: 'non-terminal',
          productionId: prod.id,
          children: handleItems.map((h) => h.treeNode!).filter(Boolean),
        };
        stack.push({ symbol: prod.lhs, isTerminal: false, treeNode: parentNode });
        finalTree = snapshotForest();
        const prodText = formatProduction(prod);

        steps.push({
          step: stepNum++,
          stack: formatStack(),
          remainingInput: remaining(),
          relation: '⋗',
          action: `Reduce ${prodText}`,
          production: prodText,
          currentToken: tok.lexeme,
          activeStateId: 'REDUCE',
          activeEdgeId: 'COMPARE->REDUCE',
          activeTableCell: { row: a, col: b },
          activeTreeNodeId: parentNode.id,
          parseTreeSnapshot: cloneTree(finalTree),
          explanation: `Since ${a} ⋗ ${b}, reduced handle [${handleSyms.join(' ')}] using ${prodText}.`,
        });
      }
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
        explanation: `Operator Precedence parser reached the safety limit of ${maxSteps.toLocaleString()} steps before finishing.`,
        suggestion: 'Simplify the expression or inspect for ambiguous precedence relations.',
      };
      errors.push(detail);
      steps.push({
        step: stepNum++,
        stack: formatStack(),
        remainingInput: remaining(),
        action: `Stopped: step limit (${maxSteps.toLocaleString()}) reached`,
        currentToken: tok.lexeme,
        activeStateId: 'ERROR',
        activeEdgeId: 'COMPARE->ERROR',
        parseTreeSnapshot: cloneTree(finalTree),
        explanation: detail.explanation,
        isError: true,
      });
    }
  }

  const last = steps[steps.length - 1];
  const automaton = buildOperatorPrecedenceAutomata(table, last?.activeStateId, last?.activeEdgeId);

  return {
    parserId: 'operator-precedence',
    parserName: 'Operator Precedence Parser',
    category: 'bottom-up',
    accepted,
    compatible,
    compatibilityNotes,
    inputTokens,
    validation,
    firstFollow: ff,
    operatorPrecedence: opData,
    parsingTable: table,
    automaton,
    steps,
    parseTree: finalTree,
    parseTreeDot: generateParseTreeDot(finalTree),
    errors,
    lexicalErrors,
    durationMs: Number((performance.now() - startTime).toFixed(3)),
  };
}
