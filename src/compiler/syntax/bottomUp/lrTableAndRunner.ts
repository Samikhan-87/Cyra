import type { Diagnostic } from '../../diagnostics/Diagnostic';
import { computeFirstAndFollow } from '../firstFollowCalculator';
import { EOF_SYMBOL, EPSILON, augmentGrammar, formatProduction, isEpsilonRhs } from '../grammarModel';
import { validateGrammar } from '../grammarValidator';
import { cloneTree, generateParseTreeDot } from '../parseTreeBuilder';
import type {
  AutomatonData,
  ConflictResolutionEvent,
  FirstFollowResult,
  Grammar,
  GrammarConflict,
  MappedInputToken,
  ParseStep,
  ParseTreeNode,
  ParserExecutionResult,
  ParsingTableData,
  SyntaxErrorDetail,
} from '../types';
import {
  buildCLR1Automaton,
  buildLALR1Automaton,
  buildLR0Automaton,
  generateLRAutomatonDot,
} from './lrAutomaton';

export type LRParserVariant = 'lr0' | 'slr1' | 'clr1' | 'lalr1';

interface CachedLRArtifacts {
  augGrammar: Grammar;
  ff: FirstFollowResult;
  automaton: AutomatonData;
  table: ParsingTableData;
}

const lrArtifactCache = new Map<string, CachedLRArtifacts>();
const MAX_LR_CACHE = 16;

function getGrammarCacheKey(grammar: Grammar, variant: LRParserVariant): string {
  const prodsSig = grammar.productions.map((p) => `${p.lhs}->${p.rhs.join(' ')}`).join(';');
  return `${variant}::${grammar.startSymbol}::${prodsSig}`;
}

export function buildLRParsingTable(
  augGrammar: Grammar,
  automaton: AutomatonData,
  variant: LRParserVariant,
  ff: FirstFollowResult
): ParsingTableData {
  const actionCols = [...augGrammar.terminals, EOF_SYMBOL];
  const gotoCols = augGrammar.nonTerminals.filter((nt) => nt !== augGrammar.startSymbol);
  const allCols = [...actionCols, ...gotoCols];
  const rowHeaders = automaton.states.map((s) => s.id);

  const cells: Record<string, Record<string, string[]>> = {};
  for (const row of rowHeaders) {
    cells[row] = {};
    for (const col of allCols) {
      cells[row][col] = [];
    }
  }

  const pushCell = (row: string, col: string, val: string) => {
    if (!cells[row]?.[col]) return;
    if (!cells[row][col].includes(val)) {
      cells[row][col].push(val);
    }
  };

  // Shift and GOTO entries from transitions
  for (const tr of automaton.transitions) {
    if (tr.kind === 'shift') {
      pushCell(tr.from, tr.symbol, `s${tr.to}`);
    } else if (tr.kind === 'goto') {
      pushCell(tr.from, tr.symbol, tr.to);
    }
  }

  // Reduce and Accept entries from completed items
  for (const st of automaton.states) {
    for (const item of st.items) {
      const effLen = isEpsilonRhs(item.rhs) ? 0 : item.rhs.length;
      if (item.dot < effLen) continue;

      if (item.prodId === 0) {
        pushCell(st.id, EOF_SYMBOL, 'acc');
        continue;
      }

      const reduceStr = `r${item.prodId}`;
      if (variant === 'lr0') {
        for (const col of actionCols) {
          pushCell(st.id, col, reduceStr);
        }
      } else if (variant === 'slr1') {
        for (const f of ff.follow[item.lhs] ?? []) {
          pushCell(st.id, f, reduceStr);
        }
      } else {
        // clr1 or lalr1
        for (const la of item.lookaheads ?? []) {
          pushCell(st.id, la, reduceStr);
        }
      }
    }
  }

  // Conflict detection
  const conflicts: GrammarConflict[] = [];
  for (const row of rowHeaders) {
    for (const col of actionCols) {
      const entries = cells[row][col];
      if (entries.length > 1) {
        const hasShift = entries.some((e) => e.startsWith('s'));
        const reduceCount = entries.filter((e) => e.startsWith('r')).length;
        const type = hasShift && reduceCount >= 1 ? 'SHIFT/REDUCE' : 'REDUCE/REDUCE';
        conflicts.push({
          type,
          row,
          col,
          entries: [...entries],
          description: `${type} conflict in state ${row} on lookahead '${col}': ${entries.join(' vs ')}`,
        });
      }
    }
  }

  return {
    kind: 'lr',
    rowHeaders,
    actionCols,
    gotoCols,
    cells,
    conflicts,
  };
}

function displayName(variant: LRParserVariant): string {
  switch (variant) {
    case 'lr0':
      return 'LR(0) Parser';
    case 'slr1':
      return 'SLR(1) Parser';
    case 'clr1':
      return 'CLR(1) / Canonical LR(1) Parser';
    case 'lalr1':
      return 'LALR(1) Parser';
  }
}

export function runLRParser(
  grammar: Grammar,
  inputTokens: MappedInputToken[],
  variant: LRParserVariant,
  lexicalErrors: Diagnostic[] = []
): ParserExecutionResult {
  const startTime = performance.now();
  const validation = validateGrammar(grammar);
  const cacheKey = getGrammarCacheKey(grammar, variant);
  let cached = lrArtifactCache.get(cacheKey);
  if (!cached) {
    const augGrammar = augmentGrammar(grammar);
    const ff = computeFirstAndFollow(augGrammar);
    const automaton =
      variant === 'lr0'
        ? buildLR0Automaton(augGrammar)
        : variant === 'slr1'
          ? buildLR0Automaton(augGrammar)
          : variant === 'clr1'
            ? buildCLR1Automaton(augGrammar, ff)
            : buildLALR1Automaton(augGrammar, ff);
    const table = buildLRParsingTable(augGrammar, automaton, variant, ff);
    cached = { augGrammar, ff, automaton, table };
    if (lrArtifactCache.size >= MAX_LR_CACHE) {
      const oldestKey = lrArtifactCache.keys().next().value;
      if (oldestKey !== undefined) lrArtifactCache.delete(oldestKey);
    }
    lrArtifactCache.set(cacheKey, cached);
  }

  const { augGrammar, ff, table } = cached;
  const automaton: AutomatonData = { ...cached.automaton };

  const compatibilityNotes: string[] = [];
  if (automaton.truncated) {
    compatibilityNotes.push(
      'Automaton reached state limit (2500 states) for this grammar; consider a smaller subset or LALR(1).'
    );
  }
  if (table.conflicts.length > 0) {
    compatibilityNotes.push(
      `${table.conflicts.length} conflict(s) detected in ${displayName(variant)} table. Grammar is not strictly ${variant.toUpperCase()}.`
    );
  }

  const compatible = validation.valid && !automaton.truncated && table.conflicts.length === 0;

  interface LRStackFrame {
    stateId: string;
    symbol?: string;
    treeNode?: ParseTreeNode;
  }

  const initialState = automaton.states[0]?.id ?? 'I0';
  const stack: LRStackFrame[] = [{ stateId: initialState }];
  const steps: ParseStep[] = [];
  const errors: SyntaxErrorDetail[] = [];
  const conflictResolutions: ConflictResolutionEvent[] = [];

  let cursor = 0;
  let stepNum = 0;
  let nodeSeq = 1;
  const maxSteps = 12_000;
  let accepted = false;
  let finalTree: ParseTreeNode | null = null;

  const newNodeId = () => `lr${nodeSeq++}`;
  const captureSnapshots = inputTokens.length <= 35;
  const formatStack = () =>
    stack.map((f) => (f.symbol ? `${f.symbol} ${f.stateId}` : f.stateId));
  const remaining = () => inputTokens.slice(cursor).map((t) => t.terminal);

  const snapshotCurrentForest = (deepClone = true): ParseTreeNode | null => {
    const nodes = stack.map((f) => f.treeNode).filter(Boolean) as ParseTreeNode[];
    if (nodes.length === 0) return null;
    if (nodes.length === 1) return deepClone ? cloneTree(nodes[0]) : nodes[0];
    return {
      id: 'partial-root',
      symbol: `${grammar.startSymbol} (partial)`,
      kind: 'non-terminal',
      children: deepClone ? nodes.map((n) => cloneTree(n)!) : nodes,
    };
  };

  steps.push({
    step: stepNum++,
    stack: formatStack(),
    remainingInput: remaining(),
    action: `Initialize stack with [${initialState}]`,
    activeStateId: initialState,
    parseTreeSnapshot: null,
    explanation: `Started ${displayName(variant)} in initial state ${initialState}.`,
  });

  while (stepNum < maxSteps) {
    const topState = stack[stack.length - 1].stateId;
    const tok = inputTokens[cursor] ?? {
      index: cursor + 1,
      terminal: EOF_SYMBOL,
      lexeme: EOF_SYMBOL,
      tokenType: 'EOF' as const,
      line: 1,
      column: 1,
    };
    const lookahead = tok.terminal;
    const entries = table.cells[topState]?.[lookahead] ?? [];

    if (entries.length === 0) {
      const expected = table.actionCols.filter(
        (c) => (table.cells[topState]?.[c]?.length ?? 0) > 0
      );
      const detail: SyntaxErrorDetail = {
        id: `SYN-${errors.length + 1}`,
        errorType: lookahead === EOF_SYMBOL ? 'Unexpected End of Input' : 'Unexpected Token',
        line: tok.line,
        column: tok.column,
        tokenPosition: cursor + 1,
        unexpectedToken: tok.lexeme,
        expectedTokens: expected,
        explanation: `No ACTION entry in state ${topState} for lookahead '${lookahead}' ('${tok.lexeme}'). Expected: ${expected.join(', ') || 'none'}.`,
        suggestion:
          expected.length > 0
            ? `Expected one of: ${expected.slice(0, 6).join(', ')} at line ${tok.line}, col ${tok.column}.`
            : `Review syntax near '${tok.lexeme}' on line ${tok.line}.`,
      };
      errors.push(detail);
      finalTree = snapshotCurrentForest(captureSnapshots);
      steps.push({
        step: stepNum++,
        stack: formatStack(),
        remainingInput: remaining(),
        action: `ERROR in ACTION[${topState}, ${lookahead}]`,
        currentToken: tok.lexeme,
        activeStateId: topState,
        activeTableCell: { row: topState, col: lookahead },
        parseTreeSnapshot: captureSnapshots ? cloneTree(finalTree) : finalTree,
        explanation: detail.explanation,
        isError: true,
      });
      break;
    }

    // Conflict resolution: prefer shift over reduce (S/R); otherwise pick first production (R/R)
    const shiftCandidate = entries.find((e) => e.startsWith('s'));
    const chosenAction = shiftCandidate ?? entries[0];
    let conflictNote = '';
    if (entries.length > 1) {
      const hasShift = Boolean(shiftCandidate);
      const conflictType: 'SHIFT/REDUCE' | 'REDUCE/REDUCE' = hasShift ? 'SHIFT/REDUCE' : 'REDUCE/REDUCE';
      const rule: 'shift-over-reduce' | 'first-production' = hasShift
        ? 'shift-over-reduce'
        : 'first-production';
      conflictResolutions.push({
        step: stepNum,
        stateId: topState,
        lookahead,
        conflictType,
        candidates: [...entries],
        chosen: chosenAction,
        rule,
      });
      conflictNote = ` [Resolved ${conflictType} conflict via ${rule}: chose ${chosenAction} from {${entries.join(', ')}}]`;
    }

    if (chosenAction === 'acc') {
      accepted = true;
      finalTree = stack[stack.length - 1]?.treeNode ?? snapshotCurrentForest(false);
      steps.push({
        step: stepNum++,
        stack: formatStack(),
        remainingInput: remaining(),
        action: 'ACCEPT',
        currentToken: tok.lexeme,
        activeStateId: topState,
        activeTableCell: { row: topState, col: lookahead },
        activeTreeNodeId: finalTree?.id,
        parseTreeSnapshot: captureSnapshots ? cloneTree(finalTree) : finalTree,
        explanation: `ACTION[${topState}, $] = ACCEPT. Input parsed completely.${conflictNote}`,
        isAccept: true,
      });
      break;
    }

    if (chosenAction.startsWith('s')) {
      const nextState = chosenAction.slice(1);
      const leaf: ParseTreeNode = {
        id: newNodeId(),
        symbol: lookahead,
        kind: 'terminal',
        lexeme: tok.lexeme,
        line: tok.line,
        column: tok.column,
        children: [],
      };
      stack.push({ stateId: nextState, symbol: lookahead, treeNode: leaf });
      cursor++;
      if (captureSnapshots) {
        finalTree = snapshotCurrentForest(true);
      }

      steps.push({
        step: stepNum++,
        stack: formatStack(),
        remainingInput: remaining(),
        action: `Shift ${nextState} ('${tok.lexeme}')${conflictNote ? ' *' : ''}`,
        currentToken: tok.lexeme,
        activeStateId: nextState,
        activeEdgeId: `${topState}->${nextState}:${lookahead}`,
        activeTableCell: { row: topState, col: lookahead },
        activeTreeNodeId: leaf.id,
        parseTreeSnapshot: captureSnapshots ? cloneTree(finalTree) : undefined,
        explanation: `Shifted token '${tok.lexeme}' (${lookahead}) and transitioned ${topState} → ${nextState}.${conflictNote}`,
      });
      continue;
    }

    if (chosenAction.startsWith('r')) {
      const prodId = parseInt(chosenAction.slice(1), 10);
      const prod = augGrammar.productions[prodId];
      if (!prod) break;

      const popCount = isEpsilonRhs(prod.rhs) ? 0 : prod.rhs.length;
      const poppedChildren: ParseTreeNode[] = [];
      for (let i = 0; i < popCount; i++) {
        const frame = stack.pop();
        if (frame?.treeNode) {
          poppedChildren.unshift(frame.treeNode);
        }
      }

      if (isEpsilonRhs(prod.rhs)) {
        poppedChildren.push({
          id: newNodeId(),
          symbol: EPSILON,
          kind: 'epsilon',
          children: [],
        });
      }

      const parentNode: ParseTreeNode = {
        id: newNodeId(),
        symbol: prod.lhs,
        kind: 'non-terminal',
        productionId: prod.id,
        children: poppedChildren,
      };

      const exposedState = stack[stack.length - 1]?.stateId ?? initialState;
      const gotoEntry = table.cells[exposedState]?.[prod.lhs]?.[0];

      if (!gotoEntry) {
        const detail: SyntaxErrorDetail = {
          id: `SYN-${errors.length + 1}`,
          errorType: 'Missing GOTO Transition',
          line: tok.line,
          column: tok.column,
          tokenPosition: cursor + 1,
          unexpectedToken: tok.lexeme,
          expectedTokens: [],
          production: formatProduction(prod),
          explanation: `No GOTO[${exposedState}, ${prod.lhs}] after reducing ${formatProduction(prod)}.`,
          suggestion: 'Check grammar completeness.',
        };
        errors.push(detail);
        break;
      }

      stack.push({ stateId: gotoEntry, symbol: prod.lhs, treeNode: parentNode });
      if (captureSnapshots) {
        finalTree = snapshotCurrentForest(true);
      }
      const prodText = formatProduction(prod);

      steps.push({
        step: stepNum++,
        stack: formatStack(),
        remainingInput: remaining(),
        action: `Reduce (${prod.id}) ${prodText}${conflictNote ? ' *' : ''}`,
        production: prodText,
        gotoState: gotoEntry,
        currentToken: tok.lexeme,
        activeStateId: gotoEntry,
        activeEdgeId: `${exposedState}->${gotoEntry}:${prod.lhs}`,
        activeTableCell: { row: topState, col: lookahead },
        activeTreeNodeId: parentNode.id,
        parseTreeSnapshot: captureSnapshots ? cloneTree(finalTree) : undefined,
        explanation: `Reduced ${prodText} (popped ${popCount}), then GOTO[${exposedState}, ${prod.lhs}] = ${gotoEntry}.${conflictNote}`,
      });
    }
  }

  if (!accepted && errors.length === 0 && stepNum >= maxSteps) {
    const tok = inputTokens[cursor] ?? { line: 1, column: 1, lexeme: EOF_SYMBOL };
    const topState = stack[stack.length - 1]?.stateId ?? initialState;
    const detail: SyntaxErrorDetail = {
      id: `SYN-${errors.length + 1}`,
      errorType: 'Parser Step Limit Exceeded',
      line: tok.line,
      column: tok.column,
      tokenPosition: cursor + 1,
      unexpectedToken: tok.lexeme,
      expectedTokens: [],
      explanation: `${displayName(variant)} reached the safety limit of ${maxSteps.toLocaleString()} steps before finishing.`,
      suggestion: 'Check for an ambiguous grammar cycle or reduce input size.',
    };
    errors.push(detail);
    steps.push({
      step: stepNum++,
      stack: formatStack(),
      remainingInput: remaining(),
      action: `Stopped: step limit (${maxSteps.toLocaleString()}) reached`,
      currentToken: tok.lexeme,
      activeStateId: topState,
      parseTreeSnapshot: captureSnapshots ? cloneTree(finalTree) : undefined,
      explanation: detail.explanation,
      isError: true,
    });
  }

  if (!finalTree) {
    finalTree = snapshotCurrentForest(false);
  }

  const last = steps[steps.length - 1];
  const includeLA = variant === 'clr1' || variant === 'lalr1';
  const defaultFocus = automaton.states.length > 45 ? (last?.activeStateId ?? automaton.states[0]?.id) : undefined;
  automaton.dot = generateLRAutomatonDot(
    automaton.states,
    automaton.transitions,
    includeLA,
    last?.activeStateId,
    last?.activeEdgeId,
    defaultFocus
  );

  let conflictResolutionSummary: string | undefined;
  if (table.conflicts.length > 0) {
    const srCount = conflictResolutions.filter((c) => c.rule === 'shift-over-reduce').length;
    const fpCount = conflictResolutions.filter((c) => c.rule === 'first-production').length;
    const rulesUsed: string[] = [];
    if (srCount > 0) rulesUsed.push(`shift-over-reduce (${srCount}x)`);
    if (fpCount > 0) rulesUsed.push(`first-production reduce (${fpCount}x)`);

    if (accepted) {
      if (conflictResolutions.length > 0) {
        conflictResolutionSummary = `Accepted using ${rulesUsed.join(' & ')} conflict resolution (${table.conflicts.length} total conflict(s) in ${variant.toUpperCase()} table).`;
      } else {
        conflictResolutionSummary = `Accepted with ${table.conflicts.length} conflict(s) in the ${variant.toUpperCase()} table (none traversed on this input; configured disambiguation: shift-over-reduce, then first-production reduce).`;
      }
    } else if (conflictResolutions.length > 0) {
      conflictResolutionSummary = `Rejected after resolving ${conflictResolutions.length} runtime conflict(s) via ${rulesUsed.join(' & ')} (${table.conflicts.length} total table conflict(s)).`;
    } else {
      conflictResolutionSummary = `Rejected (${table.conflicts.length} conflict(s) present in ${variant.toUpperCase()} table).`;
    }
  }

  return {
    parserId: variant,
    parserName: displayName(variant),
    category: 'bottom-up',
    accepted,
    compatible,
    compatibilityNotes,
    inputTokens,
    validation,
    firstFollow: ff,
    parsingTable: table,
    automaton,
    steps,
    parseTree: finalTree,
    parseTreeDot: generateParseTreeDot(finalTree),
    errors,
    lexicalErrors,
    conflictResolutions,
    conflictResolutionSummary,
    durationMs: Number((performance.now() - startTime).toFixed(3)),
  };
}
