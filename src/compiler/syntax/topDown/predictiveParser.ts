import type { Diagnostic } from '../../diagnostics/Diagnostic';
import type {
  AutomatonData,
  AutomatonState,
  AutomatonTransition,
  Grammar,
  MappedInputToken,
  ParserExecutionResult,
} from '../types';
import { runLL1OrPredictiveParser } from './ll1Parser';

function escapeDot(s: string): string {
  return s.replace(/\\/g, '\\\\').replace(/"/g, '\\"');
}

export function buildPredictiveAutomaton(
  grammar: Grammar,
  activeStateId?: string,
  activeEdgeId?: string
): AutomatonData {
  const states: AutomatonState[] = [
    { id: 'INIT', index: 0, label: `Init Explicit Stack\n[$, ${grammar.startSymbol}]`, items: [], isStart: true },
    { id: 'POP_DISPATCH', index: 1, label: 'Inspect Stack Top X\n& Lookahead a', items: [] },
    { id: 'TERM_MATCH', index: 2, label: 'X == a\nPop X, Advance a', items: [] },
    { id: 'NT_EXPAND', index: 3, label: 'Lookup M[X, a]\nPop X, Push RHS⁻¹', items: [] },
    { id: 'ACCEPT', index: 4, label: 'X == $ && a == $\nACCEPT', items: [], isAccept: true },
    { id: 'ERROR', index: 5, label: 'Mismatch / Empty Cell\nSYNTAX ERROR', items: [] },
  ];

  const transitions: AutomatonTransition[] = [
    { id: 'INIT->POP_DISPATCH', from: 'INIT', to: 'POP_DISPATCH', symbol: 'start', kind: 'control' },
    { id: 'POP_DISPATCH->TERM_MATCH', from: 'POP_DISPATCH', to: 'TERM_MATCH', symbol: 'X ∈ T, X == a', kind: 'control' },
    { id: 'TERM_MATCH->POP_DISPATCH', from: 'TERM_MATCH', to: 'POP_DISPATCH', symbol: 'loop', kind: 'control' },
    { id: 'POP_DISPATCH->NT_EXPAND', from: 'POP_DISPATCH', to: 'NT_EXPAND', symbol: 'X ∈ N, M[X,a] ≠ ∅', kind: 'control' },
    { id: 'NT_EXPAND->POP_DISPATCH', from: 'NT_EXPAND', to: 'POP_DISPATCH', symbol: 'loop', kind: 'control' },
    { id: 'POP_DISPATCH->ACCEPT', from: 'POP_DISPATCH', to: 'ACCEPT', symbol: 'X = $, a = $', kind: 'control' },
    { id: 'POP_DISPATCH->ERROR', from: 'POP_DISPATCH', to: 'ERROR', symbol: 'X ≠ a or empty M[X,a]', kind: 'control' },
  ];

  const lines: string[] = [
    'digraph PredictiveStackMachine {',
    '  rankdir=LR;',
    '  bgcolor="transparent";',
    '  pad="0.35";',
    '  nodesep="0.45";',
    '  ranksep="0.65";',
    '  node [fontname="JetBrains Mono, Consolas, monospace", fontsize=9.5, style="filled,rounded", penwidth=1.4];',
    '  edge [fontname="JetBrains Mono, Consolas, monospace", fontsize=8.5, arrowsize=0.75];',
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
    lines.push(
      `  "${st.id}" [shape=${shape}, label="${escapeDot(st.label)}", fillcolor="${fillcolor}", color="${color}", fontcolor="${fontcolor}", penwidth=${active ? 2.4 : 1.4}];`
    );
  }

  for (const tr of transitions) {
    const active = tr.id === activeEdgeId;
    const color = active ? '#F59E0B' : tr.to === 'ERROR' ? '#7F1D1D' : '#475569';
    const fontcolor = active ? '#FDE68A' : '#94A3B8';
    lines.push(
      `  "${tr.from}" -> "${tr.to}" [label=" ${escapeDot(tr.symbol)} ", color="${color}", fontcolor="${fontcolor}", penwidth=${active ? 2.3 : 1.1}];`
    );
  }
  lines.push('}');

  return { states, transitions, dot: lines.join('\n') };
}

export function runPredictiveParser(
  grammar: Grammar,
  inputTokens: MappedInputToken[],
  lexicalErrors: Diagnostic[] = []
): ParserExecutionResult {
  const res = runLL1OrPredictiveParser(grammar, inputTokens, 'predictive', lexicalErrors);

  // Map LL(1) step states onto Predictive Stack Machine states
  res.steps = res.steps.map((s) => {
    let activeStateId = 'POP_DISPATCH';
    let activeEdgeId = 'INIT->POP_DISPATCH';
    if (s.step === 0) {
      activeStateId = 'INIT';
      activeEdgeId = 'INIT->POP_DISPATCH';
    } else if (s.isAccept) {
      activeStateId = 'ACCEPT';
      activeEdgeId = 'POP_DISPATCH->ACCEPT';
    } else if (s.isError) {
      activeStateId = 'ERROR';
      activeEdgeId = 'POP_DISPATCH->ERROR';
    } else if (s.action.startsWith('Match')) {
      activeStateId = 'TERM_MATCH';
      activeEdgeId = 'POP_DISPATCH->TERM_MATCH';
    } else if (s.action.startsWith('Expand')) {
      activeStateId = 'NT_EXPAND';
      activeEdgeId = 'POP_DISPATCH->NT_EXPAND';
    }
    return { ...s, activeStateId, activeEdgeId };
  });

  const last = res.steps[res.steps.length - 1];
  res.automaton = buildPredictiveAutomaton(grammar, last?.activeStateId, last?.activeEdgeId);
  return res;
}
