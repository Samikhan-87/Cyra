import { useMemo, useState } from 'react';
import {
  AlertCircle,
  AlertTriangle,
  CheckCircle2,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  ChevronsLeft,
  ChevronsRight,
  CircleDot,
  Gauge,
  Network,
  Pause,
  Play,
  RotateCcw,
} from 'lucide-react';
import { GlassDropdown, type GlassDropdownOption } from '../GlassDropdown';
import { buildCLR1Automaton, buildLALR1Automaton, buildLR0Automaton, generateLRAutomatonDot } from '../../compiler/syntax/bottomUp/lrAutomaton';
import { buildOperatorPrecedenceAutomata } from '../../compiler/syntax/bottomUp/operatorPrecedenceParser';
import { augmentGrammar, isEpsilonRhs } from '../../compiler/syntax/grammarModel';
import { countParseTreeNodes, generateParseTreeDot } from '../../compiler/syntax/parseTreeBuilder';
import { buildLL1Automaton } from '../../compiler/syntax/topDown/ll1Parser';
import { buildPredictiveAutomaton } from '../../compiler/syntax/topDown/predictiveParser';
import { buildRecursiveDescentAutomaton } from '../../compiler/syntax/topDown/recursiveDescentParser';
import type {
  Grammar,
  ParseStep,
  ParseTreeNode,
  ParserExecutionResult,
} from '../../compiler/syntax/types';
import { GraphvizViewport } from './GraphvizViewport';

export function FirstFollowPanel({ result }: { result: ParserExecutionResult }) {
  const { firstFollow, operatorPrecedence } = result;
  const nts = Object.keys(firstFollow.first);

  return (
    <div className="space-y-4">
      <div className="glass-card rounded-2xl p-5">
        <h3 className="text-base font-semibold text-white mb-3">
          Nullable, FIRST &amp; FOLLOW Sets
        </h3>
        <div className="overflow-x-auto max-h-[420px] overflow-y-auto">
          <table className="w-full text-left border-collapse text-[13px]">
            <thead className="sticky top-0 bg-[#101119] border-b border-white/[0.08] text-[#8E90A2]">
              <tr>
                <th className="py-2.5 px-3 font-medium">Non-Terminal</th>
                <th className="py-2.5 px-3 font-medium w-24">Nullable</th>
                <th className="py-2.5 px-3 font-medium">FIRST</th>
                <th className="py-2.5 px-3 font-medium">FOLLOW</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-white/[0.06] font-mono">
              {nts.map((nt) => (
                <tr key={nt} className="hover:bg-white/[0.025]">
                  <td className="py-2.5 px-3 text-[#C4BBFF] font-semibold">{nt}</td>
                  <td className="py-2.5 px-3">
                    <span
                      className={`px-2 py-0.5 rounded-full text-[11px] ${
                        firstFollow.nullable[nt]
                          ? 'bg-amber-500/15 text-amber-300 border border-amber-500/30'
                          : 'bg-white/[0.04] text-zinc-400'
                      }`}
                    >
                      {firstFollow.nullable[nt] ? 'true' : 'false'}
                    </span>
                  </td>
                  <td className="py-2.5 px-3 text-sky-300">
                    {'{ '}
                    {(firstFollow.first[nt] ?? []).join(', ')}
                    {' }'}
                  </td>
                  <td className="py-2.5 px-3 text-emerald-300">
                    {'{ '}
                    {(firstFollow.follow[nt] ?? []).join(', ')}
                    {' }'}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {operatorPrecedence && (
        <div className="glass-card rounded-2xl p-5">
          <h3 className="text-base font-semibold text-white mb-3">
            Operator Precedence: FIRSTVT &amp; LASTVT Sets
          </h3>
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-[13px]">
              <thead className="border-b border-white/[0.08] text-[#8E90A2]">
                <tr>
                  <th className="py-2.5 px-3 font-medium">Non-Terminal</th>
                  <th className="py-2.5 px-3 font-medium">FIRSTVT</th>
                  <th className="py-2.5 px-3 font-medium">LASTVT</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-white/[0.06] font-mono">
                {Object.keys(operatorPrecedence.firstVT).map((nt) => (
                  <tr key={nt}>
                    <td className="py-2.5 px-3 text-[#C4BBFF] font-semibold">{nt}</td>
                    <td className="py-2.5 px-3 text-sky-300">
                      {'{ '}
                      {(operatorPrecedence.firstVT[nt] ?? []).join(', ')}
                      {' }'}
                    </td>
                    <td className="py-2.5 px-3 text-[#D8D2FF]">
                      {'{ '}
                      {(operatorPrecedence.lastVT[nt] ?? []).join(', ')}
                      {' }'}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
}

export function ParsingTablePanel({
  result,
  grammar,
  activeStep,
}: {
  result: ParserExecutionResult;
  grammar: Grammar;
  activeStep?: ParseStep;
}) {
  const { parsingTable } = result;
  const allCols = [...parsingTable.actionCols, ...parsingTable.gotoCols];
  const augProds =
    parsingTable.kind === 'lr' ? augmentGrammar(grammar).productions : grammar.productions;

  const ROWS_PER_PAGE = 40;
  const totalRows = parsingTable.rowHeaders.length;
  const totalPages = Math.max(1, Math.ceil(totalRows / ROWS_PER_PAGE));
  const tableKey = `${result.parserId}:${totalRows}`;
  const [pageState, setPageState] = useState<{ key: string; page: number }>({
    key: tableKey,
    page: 0,
  });
  const currentPage =
    pageState.key === tableKey ? Math.min(pageState.page, totalPages - 1) : 0;
  const pagedRowHeaders =
    totalRows > ROWS_PER_PAGE
      ? parsingTable.rowHeaders.slice(
          currentPage * ROWS_PER_PAGE,
          (currentPage + 1) * ROWS_PER_PAGE
        )
      : parsingTable.rowHeaders;

  return (
    <div className="space-y-4">
      {parsingTable.conflicts.length > 0 && (
        <div className="glass-card rounded-2xl p-5 border-red-500/30 space-y-2.5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2 text-sm font-semibold text-red-300">
              <AlertCircle className="w-4 h-4" />
              <span>{parsingTable.conflicts.length} Parsing Table Conflict(s) Detected</span>
            </div>
            {result.conflictResolutions && result.conflictResolutions.length > 0 && (
              <span className="px-2.5 py-0.5 rounded-full bg-amber-500/15 border border-amber-400/30 text-[11px] font-mono text-amber-200">
                {result.conflictResolutions.length} resolved at runtime
              </span>
            )}
          </div>
          {result.conflictResolutionSummary && (
            <div className="p-2.5 rounded-xl bg-amber-500/10 border border-amber-500/25 text-xs text-amber-200">
              {result.conflictResolutionSummary}
            </div>
          )}
          <div className="space-y-1.5 font-mono text-xs text-red-200 max-h-60 overflow-y-auto">
            {parsingTable.conflicts.map((c, idx) => (
              <div key={idx} className="p-2.5 rounded-xl bg-red-500/10 border border-red-500/20">
                <span className="font-semibold text-red-300">[{c.type}] </span>
                {c.description}
              </div>
            ))}
          </div>
        </div>
      )}

      <div className="glass-card rounded-2xl p-5 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h3 className="text-base font-semibold text-white">
            {parsingTable.kind === 'll1'
              ? 'LL(1) Predictive Parsing Table'
              : parsingTable.kind === 'operator-precedence'
                ? 'Operator Precedence Relation Table (⋖, ≐, ⋗)'
                : `${result.parserName} ACTION / GOTO Table`}
          </h3>
          <div className="flex items-center gap-2">
            {totalRows > ROWS_PER_PAGE && (
              <div className="flex items-center gap-1.5 text-xs font-mono">
                <button
                  type="button"
                  disabled={currentPage === 0}
                  onClick={() => setPageState({ key: tableKey, page: Math.max(0, currentPage - 1) })}
                  className="glass-btn-dark px-2 py-1 rounded-lg text-zinc-200 disabled:opacity-40 cursor-pointer"
                >
                  Prev
                </button>
                <span className="text-[#9A9BB0] px-1">
                  Page {currentPage + 1}/{totalPages}
                </span>
                <button
                  type="button"
                  disabled={currentPage >= totalPages - 1}
                  onClick={() =>
                    setPageState({ key: tableKey, page: Math.min(totalPages - 1, currentPage + 1) })
                  }
                  className="glass-btn-dark px-2 py-1 rounded-lg text-zinc-200 disabled:opacity-40 cursor-pointer"
                >
                  Next
                </button>
              </div>
            )}
            <span className="text-xs font-mono text-[#8E90A2]">
              {totalRows} rows × {allCols.length} cols
            </span>
          </div>
        </div>

        <div className="overflow-x-auto max-h-[460px] overflow-y-auto border border-white/[0.07] rounded-xl">
          <table className="w-full text-left border-collapse text-xs font-mono">
            <thead className="sticky top-0 bg-[#101119] z-10 border-b border-white/[0.1] text-[#8E90A2]">
              {parsingTable.kind === 'lr' && (
                <tr className="border-b border-white/[0.06] text-[10px] uppercase tracking-wider">
                  <th className="py-1.5 px-3 sticky left-0 bg-[#101119]">State</th>
                  <th
                    colSpan={parsingTable.actionCols.length}
                    className="py-1.5 px-3 text-center text-sky-300 border-l border-white/[0.08]"
                  >
                    ACTION (Terminals)
                  </th>
                  {parsingTable.gotoCols.length > 0 && (
                    <th
                      colSpan={parsingTable.gotoCols.length}
                      className="py-1.5 px-3 text-center text-[#C4BBFF] border-l border-white/[0.08]"
                    >
                      GOTO (Non-Terminals)
                    </th>
                  )}
                </tr>
              )}
              <tr>
                <th className="py-2 px-3 sticky left-0 bg-[#101119] border-r border-white/[0.08]">
                  {parsingTable.kind === 'lr' ? 'State' : parsingTable.kind === 'll1' ? 'NT' : 'Stack \\ Input'}
                </th>
                {allCols.map((col, idx) => (
                  <th
                    key={col}
                    className={`py-2 px-2.5 text-center whitespace-nowrap ${
                      idx === parsingTable.actionCols.length ? 'border-l border-white/[0.08]' : ''
                    }`}
                  >
                    {col}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-white/[0.05]">
              {pagedRowHeaders.map((row) => (
                <tr key={row} className="hover:bg-white/[0.02]">
                  <td className="py-2 px-3 sticky left-0 bg-[#0D0E16] border-r border-white/[0.08] font-semibold text-white whitespace-nowrap">
                    {row}
                  </td>
                  {allCols.map((col, idx) => {
                    const entries = parsingTable.cells[row]?.[col] ?? [];
                    const isConflict = entries.length > 1;
                    const isActive =
                      activeStep?.activeTableCell?.row === row &&
                      activeStep?.activeTableCell?.col === col;
                    const val = entries.join(' / ');
                    const isAcc = val === 'acc';
                    const isShift = val.startsWith('s');
                    const isReduce = val.startsWith('r');

                    return (
                      <td
                        key={col}
                        title={
                          entries.length > 0
                            ? `${row}, ${col} -> ${val}`
                            : `Empty cell (${row}, ${col})`
                        }
                        className={`py-2 px-2.5 text-center whitespace-nowrap ${
                          idx === parsingTable.actionCols.length ? 'border-l border-white/[0.08]' : ''
                        } ${
                          isActive
                            ? 'bg-amber-500/25 text-amber-200 ring-1 ring-inset ring-amber-400'
                            : isConflict
                              ? 'bg-red-500/20 text-red-200 font-semibold'
                              : isAcc
                                ? 'text-emerald-300 font-semibold'
                                : isShift
                                  ? 'text-sky-300'
                                  : isReduce
                                    ? 'text-[#C4BBFF]'
                                    : 'text-zinc-600'
                        }`}
                      >
                        {val || '·'}
                      </td>
                    );
                  })}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {/* Production Numbers Legend */}
      <div className="glass-card rounded-2xl p-5">
        <h4 className="text-sm font-semibold text-white mb-2.5">Production Number Reference</h4>
        <div className="grid grid-cols-1 md:grid-cols-2 gap-1.5 font-mono text-xs max-h-56 overflow-y-auto">
          {augProds.map((p) => (
            <div key={p.id} className="px-2.5 py-1.5 rounded-lg bg-[#0A0B10] border border-white/[0.06]">
              <span className="text-[#A79BFF] mr-2">({p.id})</span>
              <span className="text-zinc-200">
                {p.lhs} → {p.rhs.join(' ')}
              </span>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}

export function ParserDiagramPanel({
  result,
  grammar,
  activeStep,
}: {
  result: ParserExecutionResult;
  grammar: Grammar;
  activeStep?: ParseStep;
}) {
  const [opGraphMode, setOpGraphMode] = useState<'relations' | 'state-machine'>('state-machine');

  const isLR =
    result.parserId === 'lr0' ||
    result.parserId === 'slr1' ||
    result.parserId === 'clr1' ||
    result.parserId === 'lalr1';

  const lrStates = result.automaton.states;
  const selectionKey = `${result.parserId}:${lrStates.length}`;

  // 'sync' = follow activeStep.activeStateId (Current State + Neighbours)
  // 'ALL'  = optional Full DFA view
  // stateId = manually pinned state (Current State + Neighbours)
  const [viewChoice, setViewChoice] = useState<{ key: string; mode: 'sync' | 'ALL' | string }>({
    key: selectionKey,
    mode: 'sync',
  });
  const [selectedStateBox, setSelectedStateBox] = useState<{ key: string; id: string | null }>({
    key: selectionKey,
    id: null,
  });

  const currentMode = viewChoice.key === selectionKey ? viewChoice.mode : 'sync';
  const syncedStateId = activeStep?.activeStateId ?? lrStates[0]?.id ?? 'I0';
  const focusState =
    currentMode === 'ALL' ? 'ALL' : currentMode === 'sync' ? syncedStateId : currentMode;
  const isPinned = currentMode !== 'sync' && currentMode !== 'ALL';

  const selectedStateId =
    selectedStateBox.key === selectionKey ? selectedStateBox.id : null;

  const setFocusMode = (next: 'sync' | 'ALL' | string) =>
    setViewChoice({ key: selectionKey, mode: next });
  const setSelectedStateId = (id: string | null) =>
    setSelectedStateBox({ key: selectionKey, id });

  const activeDot = useMemo(() => {
    const activeState = activeStep?.activeStateId;
    const activeEdge = activeStep?.activeEdgeId;

    if (result.parserId === 'll1') {
      return buildLL1Automaton(grammar, result.firstFollow, result.parsingTable, activeState, activeEdge).dot;
    }
    if (result.parserId === 'predictive') {
      return buildPredictiveAutomaton(grammar, activeState, activeEdge).dot;
    }
    if (result.parserId === 'recursive-descent') {
      return buildRecursiveDescentAutomaton(grammar, activeState, activeEdge).dot;
    }
    if (result.parserId === 'operator-precedence') {
      const opAuto = buildOperatorPrecedenceAutomata(result.parsingTable, activeState, activeEdge);
      return opGraphMode === 'relations' ? opAuto.dot : opAuto.secondaryDot ?? opAuto.dot;
    }

    // LR(0), SLR(1), CLR(1), LALR(1)
    if (result.automaton.states.length > 0) {
      const includeLA = result.parserId === 'clr1' || result.parserId === 'lalr1';
      return generateLRAutomatonDot(
        result.automaton.states,
        result.automaton.transitions,
        includeLA,
        activeState,
        activeEdge,
        focusState
      );
    }

    const aug = augmentGrammar(grammar);
    if (result.parserId === 'lr0' || result.parserId === 'slr1') {
      return buildLR0Automaton(aug, activeState, activeEdge).dot;
    }
    if (result.parserId === 'clr1') {
      return buildCLR1Automaton(aug, result.firstFollow, activeState, activeEdge).dot;
    }
    return buildLALR1Automaton(aug, result.firstFollow, activeState, activeEdge).dot;
  }, [result, grammar, activeStep, opGraphMode, focusState]);

  const inspectedState =
    result.automaton.states.find(
      (s) => s.id === (selectedStateId ?? (focusState !== 'ALL' ? focusState : activeStep?.activeStateId))
    ) ?? null;

  return (
    <div className="space-y-4">
      <div className="glass-card rounded-2xl p-5 space-y-3">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <h3 className="text-base font-semibold text-white">
              {result.parserName} —{' '}
              {result.parserId === 'operator-precedence'
                ? opGraphMode === 'relations'
                  ? 'Precedence Relation Graph'
                  : 'Shift/Reduce Parsing State Machine'
                : result.parserId === 'recursive-descent'
                  ? 'Recursive Control-Flow Diagram'
                  : result.parserId === 'predictive'
                    ? 'Predictive Stack-Machine Control-Flow'
                    : result.parserId === 'll1'
                      ? 'LL(1) Predictive Decision Graph'
                      : 'Canonical Item-Set DFA'}
            </h3>
            <p className="text-[13px] text-[#8E90A2]">
              {result.parserId === 'slr1'
                ? 'SLR(1) uses LR(0) item-set states and FOLLOW sets to decide reduce actions.'
                : result.parserId === 'lalr1'
                  ? 'LALR(1) merges CLR(1) states that share identical LR(0) cores and combines their lookahead sets.'
                  : result.parserId === 'operator-precedence'
                    ? 'Distinct from LR DFAs: shows operator precedence relations (⋖, ≐, ⋗) and shift/reduce handle decisions.'
                    : 'Automatically derived from the active grammar and synchronized with simulation steps.'}
            </p>
          </div>

          {isLR && lrStates.length > 0 && (
            <div className="flex flex-wrap items-center gap-2">
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => {
                    setFocusMode('sync');
                    setSelectedStateId(null);
                  }}
                  className={`px-3 py-1.5 rounded-xl text-xs font-medium cursor-pointer transition-all ${
                    focusState !== 'ALL'
                      ? 'glass-btn-purple text-white'
                      : 'glass-btn-dark text-zinc-300'
                  }`}
                >
                  {isPinned ? `Focused · ${focusState}` : `Current State (${focusState})`}
                </button>
                {isPinned && (
                  <button
                    type="button"
                    onClick={() => {
                      setFocusMode('sync');
                      setSelectedStateId(null);
                    }}
                    className="px-2.5 py-1.5 rounded-xl text-xs font-medium bg-amber-500/15 border border-amber-400/35 text-amber-200 hover:bg-amber-500/25 cursor-pointer"
                  >
                    Sync to Step
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => {
                    setFocusMode('ALL');
                    setSelectedStateId(null);
                  }}
                  className={`px-3 py-1.5 rounded-xl text-xs font-medium cursor-pointer transition-all ${
                    focusState === 'ALL'
                      ? 'glass-btn-purple text-white'
                      : 'glass-btn-dark text-zinc-300'
                  }`}
                >
                  Full DFA ({lrStates.length})
                </button>
              </div>

              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  title="Previous State"
                  onClick={() => {
                    const opts = [...lrStates.map((s) => s.id), 'ALL'];
                    const idx = opts.indexOf(focusState);
                    const prev = opts[(idx - 1 + opts.length) % opts.length];
                    setFocusMode(prev);
                    setSelectedStateId(prev === 'ALL' ? null : prev);
                  }}
                  className="glass-btn-dark p-2 rounded-full text-zinc-200 cursor-pointer"
                >
                  <ChevronLeft className="w-4 h-4" />
                </button>

                <GlassDropdown
                  ariaLabel="Inspect Automaton State"
                  menuWidthClass="w-80 sm:w-96"
                  options={[
                    ...lrStates.map(
                      (st, idx): GlassDropdownOption => ({
                        value: st.id,
                        label: `State ${idx + 1} · ${st.id}`,
                        subtitle: `${st.items.length} LR item(s)${st.mergedFrom && st.mergedFrom.length > 1 ? ` · merged: ${st.mergedFrom.join(', ')}` : ''}`,
                        badge: st.isStart
                          ? 'Start'
                          : st.isAccept
                            ? 'Accept'
                            : st.mergedFrom && st.mergedFrom.length > 1
                              ? 'Merged'
                              : `${st.items.length} items`,
                        accent: st.isStart
                          ? 'purple'
                          : st.isAccept
                            ? 'emerald'
                            : st.mergedFrom && st.mergedFrom.length > 1
                              ? 'amber'
                              : 'default',
                        icon: <CircleDot className="w-4 h-4 text-sky-300" />,
                      })
                    ),
                    {
                      value: 'ALL',
                      label: `Full DFA View (All ${lrStates.length} States)`,
                      subtitle: `${result.automaton.transitions.length} transitions · fit-to-screen`,
                      badge: 'Full DFA',
                      accent: 'purple',
                      icon: <Network className="w-4 h-4 text-[#C4BBFF]" />,
                    },
                  ]}
                  value={focusState}
                  onChange={(val) => {
                    setFocusMode(val);
                    setSelectedStateId(val === 'ALL' ? null : val);
                  }}
                />

                <button
                  type="button"
                  title="Next State"
                  onClick={() => {
                    const opts = [...lrStates.map((s) => s.id), 'ALL'];
                    const idx = opts.indexOf(focusState);
                    const next = opts[(idx + 1) % opts.length];
                    setFocusMode(next);
                    setSelectedStateId(next === 'ALL' ? null : next);
                  }}
                  className="glass-btn-dark p-2 rounded-full text-zinc-200 cursor-pointer"
                >
                  <ChevronRight className="w-4 h-4" />
                </button>
              </div>
            </div>
          )}

          {result.parserId === 'operator-precedence' && (
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => setOpGraphMode('state-machine')}
                className={`px-3 py-1.5 rounded-xl text-xs font-medium cursor-pointer ${
                  opGraphMode === 'state-machine' ? 'glass-btn-purple text-white' : 'glass-btn-dark text-zinc-300'
                }`}
              >
                Shift/Reduce State Machine
              </button>
              <button
                type="button"
                onClick={() => setOpGraphMode('relations')}
                className={`px-3 py-1.5 rounded-xl text-xs font-medium cursor-pointer ${
                  opGraphMode === 'relations' ? 'glass-btn-purple text-white' : 'glass-btn-dark text-zinc-300'
                }`}
              >
                Precedence Relation Graph
              </button>
            </div>
          )}
        </div>

        <GraphvizViewport
          dot={activeDot}
          fileNamePrefix={`cyra_${result.parserId}_diagram`}
          heightClass="h-[460px]"
          onSelectNodeId={(id) => {
            setSelectedStateId(id);
            if (isLR && lrStates.some((s) => s.id === id)) {
              setFocusMode(id);
            }
          }}
        />
      </div>

      {/* State Item-Set Inspector (for LR parsers or clicked state) */}
      {inspectedState && (
        <div className="glass-card rounded-2xl p-5 space-y-2.5">
          <div className="flex items-center justify-between">
            <h4 className="text-sm font-semibold text-white">
              State Inspector: <span className="text-[#C4BBFF] font-mono">{inspectedState.label}</span>
            </h4>
            {inspectedState.mergedFrom && inspectedState.mergedFrom.length > 1 && (
              <span className="px-2.5 py-0.5 rounded-full bg-[#8B7CFF]/20 border border-[#A79BFF]/35 text-[11px] font-mono text-[#D8D2FF]">
                Merged from CLR(1): {inspectedState.mergedFrom.join(', ')}
              </span>
            )}
          </div>
          {inspectedState.items.length > 0 ? (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-1.5 font-mono text-xs">
              {inspectedState.items.map((it, idx) => {
                const eff = isEpsilonRhs(it.rhs) ? [] : [...it.rhs];
                eff.splice(it.dot, 0, '•');
                return (
                  <div
                    key={idx}
                    className="px-3 py-2 rounded-xl bg-[#0A0B10] border border-white/[0.06] flex items-center justify-between gap-2"
                  >
                    <span className="text-zinc-200">
                      {it.lhs} → {eff.join(' ')}
                      {it.lookaheads && it.lookaheads.length > 0 && (
                        <span className="text-sky-300"> , {it.lookaheads.join('/')}</span>
                      )}
                    </span>
                    <span className="text-[10px] text-zinc-500">
                      {it.isKernel ? 'KERNEL' : 'CLOSURE'}
                    </span>
                  </div>
                );
              })}
            </div>
          ) : (
            <p className="text-xs font-mono text-zinc-300 whitespace-pre-line">
              {inspectedState.label}
            </p>
          )}
        </div>
      )}

      {/* CLR(1) vs LALR(1) State Merge Comparison */}
      {result.parserId === 'lalr1' && result.automaton.lalrMerges && (
        <div className="glass-card rounded-2xl p-5 space-y-3">
          <div className="flex items-center justify-between">
            <h4 className="text-sm font-semibold text-white">
              CLR(1) States vs Merged LALR(1) States
            </h4>
            <span className="text-xs font-mono text-[#C4BBFF]">
              {result.automaton.lalrMerges.reduce((acc, m) => acc + m.clrStateIds.length, 0)} CLR(1)
              states → {result.automaton.lalrMerges.length} LALR(1) states
            </span>
          </div>
          <div className="overflow-x-auto max-h-64 overflow-y-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead className="sticky top-0 bg-[#101119] border-b border-white/[0.08] text-[#8E90A2]">
                <tr>
                  <th className="py-2 px-3">LALR State</th>
                  <th className="py-2 px-3">Merged CLR(1) States</th>
                  <th className="py-2 px-3">Combined Lookaheads</th>
                  <th className="py-2 px-3">Reason</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-white/[0.05] font-mono">
                {result.automaton.lalrMerges.map((m) => (
                  <tr key={m.lalrStateId} className={m.clrStateIds.length > 1 ? 'bg-[#8B7CFF]/10' : ''}>
                    <td className="py-2 px-3 text-white font-semibold">{m.lalrStateId}</td>
                    <td className="py-2 px-3 text-[#C4BBFF]">{m.clrStateIds.join(', ')}</td>
                    <td className="py-2 px-3 text-sky-300">{m.combinedLookaheads.join(', ')}</td>
                    <td className="py-2 px-3 font-sans text-zinc-400">{m.reason}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
}

export function StackSimulationPanel({
  result,
  stepIndex,
  onStepChange,
  isPlaying,
  onTogglePlay,
  speedMs,
  onSpeedChange,
}: {
  result: ParserExecutionResult;
  stepIndex: number;
  onStepChange: (idx: number) => void;
  isPlaying: boolean;
  onTogglePlay: () => void;
  speedMs: number;
  onSpeedChange: (ms: number) => void;
}) {
  const steps = result.steps;
  const activeStep = steps[stepIndex];
  const isRD = result.parserId === 'recursive-descent';
  const isOP = result.parserId === 'operator-precedence';
  const isLR = result.category === 'bottom-up' && !isOP;

  return (
    <div className="space-y-4">
      {/* Playback Controls */}
      <div className="glass-card rounded-2xl p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h3 className="text-base font-semibold text-white">Step-by-Step Parser Simulation</h3>
            <p className="text-[13px] text-[#8E90A2]">
              Step {steps.length > 0 ? stepIndex + 1 : 0} of {steps.length}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => onStepChange(0)}
              disabled={steps.length === 0}
              title="Start (Step 1)"
              className="glass-btn-dark p-2 rounded-xl text-zinc-200 cursor-pointer disabled:opacity-40"
            >
              <ChevronsLeft className="w-4 h-4" />
            </button>
            <button
              type="button"
              onClick={() => onStepChange(Math.max(0, stepIndex - 1))}
              disabled={stepIndex <= 0}
              title="Previous Step"
              className="glass-btn-dark p-2 rounded-xl text-zinc-200 cursor-pointer disabled:opacity-40"
            >
              <ChevronLeft className="w-4 h-4" />
            </button>
            <button
              type="button"
              onClick={onTogglePlay}
              disabled={steps.length === 0}
              className="glass-btn-purple flex items-center gap-1.5 px-4 py-2 rounded-xl text-xs font-medium text-white cursor-pointer disabled:opacity-40"
            >
              {isPlaying ? <Pause className="w-3.5 h-3.5" /> : <Play className="w-3.5 h-3.5 fill-current" />}
              <span>{isPlaying ? 'Pause' : 'Auto Play'}</span>
            </button>
            <button
              type="button"
              onClick={() => onStepChange(Math.min(steps.length - 1, stepIndex + 1))}
              disabled={stepIndex >= steps.length - 1}
              title="Next Step"
              className="glass-btn-dark p-2 rounded-xl text-zinc-200 cursor-pointer disabled:opacity-40"
            >
              <ChevronRight className="w-4 h-4" />
            </button>
            <button
              type="button"
              onClick={() => onStepChange(Math.max(0, steps.length - 1))}
              disabled={steps.length === 0}
              title="Jump to Final Step"
              className="glass-btn-dark p-2 rounded-xl text-zinc-200 cursor-pointer disabled:opacity-40"
            >
              <ChevronsRight className="w-4 h-4" />
            </button>
            <button
              type="button"
              onClick={() => onStepChange(0)}
              title="Reset"
              className="glass-btn-dark p-2 rounded-xl text-zinc-200 cursor-pointer"
            >
              <RotateCcw className="w-4 h-4" />
            </button>

            <GlassDropdown
              ariaLabel="Playback Speed"
              compact
              menuWidthClass="w-48"
              icon={<Gauge className="w-3.5 h-3.5 text-[#C4BBFF]" />}
              options={[
                { value: '1100', label: '0.5x', badge: 'Slow' },
                { value: '650', label: '1.0x', badge: 'Normal', accent: 'purple' },
                { value: '300', label: '2.0x', badge: 'Fast' },
              ]}
              value={String(speedMs)}
              onChange={(val) => onSpeedChange(Number(val))}
            />
          </div>
        </div>

        {/* Active Stack + Input Tape + Explanation */}
        {activeStep && (
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-3">
            <div className="p-3.5 rounded-xl bg-[#0A0B10] border border-white/[0.07]">
              <div className="text-[11px] uppercase tracking-wider text-[#8E90A2] mb-2">
                {isRD ? 'Active Recursive Call Stack' : 'Parser Stack'}
              </div>
              <div className="flex flex-wrap gap-1.5 font-mono text-xs">
                {activeStep.stack.length === 0 ? (
                  <span className="text-zinc-500">empty</span>
                ) : (
                  activeStep.stack.map((item, i) => (
                    <span
                      key={i}
                      className={`px-2 py-1 rounded-lg border ${
                        i === activeStep.stack.length - 1
                          ? 'bg-[#8B7CFF]/20 border-[#A79BFF]/45 text-white font-semibold'
                          : 'bg-white/[0.04] border-white/[0.08] text-zinc-300'
                      }`}
                    >
                      {item}
                    </span>
                  ))
                )}
              </div>
            </div>

            <div className="p-3.5 rounded-xl bg-[#0A0B10] border border-white/[0.07]">
              <div className="text-[11px] uppercase tracking-wider text-[#8E90A2] mb-2">
                Remaining Input Buffer
              </div>
              <div className="flex flex-wrap gap-1.5 font-mono text-xs">
                {activeStep.remainingInput.slice(0, 18).map((tok, i) => (
                  <span
                    key={i}
                    className={`px-2 py-1 rounded-lg border ${
                      i === 0
                        ? 'bg-sky-500/20 border-sky-400/50 text-sky-200 font-semibold'
                        : 'bg-white/[0.04] border-white/[0.08] text-zinc-400'
                    }`}
                  >
                    {tok}
                  </span>
                ))}
                {activeStep.remainingInput.length > 18 && (
                  <span className="text-zinc-500 self-center">
                    +{activeStep.remainingInput.length - 18} more
                  </span>
                )}
              </div>
            </div>
          </div>
        )}

        {activeStep && (
          <div
            className={`p-3 rounded-xl border text-xs flex items-center justify-between gap-3 ${
              activeStep.isError
                ? 'bg-red-500/10 border-red-500/30 text-red-200'
                : activeStep.isAccept
                  ? 'bg-emerald-500/10 border-emerald-500/30 text-emerald-200'
                  : 'bg-[#8B7CFF]/10 border-[#A79BFF]/25 text-zinc-200'
            }`}
          >
            <div>
              <span className="font-mono font-semibold mr-2">{activeStep.action}</span>
              <span className="text-zinc-300">— {activeStep.explanation}</span>
            </div>
          </div>
        )}
      </div>

      {/* Step History Table */}
      <div className="glass-card rounded-2xl p-5">
        <h4 className="text-sm font-semibold text-white mb-3">Complete Execution Trace</h4>
        <div className="overflow-x-auto max-h-[380px] overflow-y-auto">
          <table className="w-full text-left border-collapse text-xs font-mono">
            <thead className="sticky top-0 bg-[#101119] border-b border-white/[0.08] text-[#8E90A2]">
              <tr>
                <th className="py-2 px-3 w-14">Step</th>
                <th className="py-2 px-3">{isRD ? 'Function / Stack' : 'Stack'}</th>
                <th className="py-2 px-3">{isRD ? 'Current Token' : 'Remaining Input'}</th>
                {isOP && <th className="py-2 px-3">Relation</th>}
                <th className="py-2 px-3">Action</th>
                {isLR && <th className="py-2 px-3">GOTO</th>}
              </tr>
            </thead>
            <tbody className="divide-y divide-white/[0.05]">
              {steps.map((s, idx) => (
                <tr
                  key={s.step}
                  onClick={() => onStepChange(idx)}
                  className={`cursor-pointer ${
                    idx === stepIndex
                      ? 'bg-[#8B7CFF]/20 text-white'
                      : s.isError
                        ? 'bg-red-500/5 text-red-300 hover:bg-red-500/10'
                        : 'hover:bg-white/[0.03] text-zinc-300'
                  }`}
                >
                  <td className="py-2 px-3 text-zinc-500">{s.step}</td>
                  <td className="py-2 px-3 max-w-[260px] truncate">
                    {isRD ? s.currentFunction ?? s.stack.join(' → ') : s.stack.join(' ')}
                  </td>
                  <td className="py-2 px-3 max-w-[240px] truncate">
                    {isRD ? s.currentToken ?? s.remainingInput[0] : s.remainingInput.join(' ')}
                  </td>
                  {isOP && <td className="py-2 px-3 text-sky-300">{s.relation ?? '-'}</td>}
                  <td className="py-2 px-3 text-[#D8D2FF]">{s.action}</td>
                  {isLR && <td className="py-2 px-3 text-emerald-300">{s.gotoState ?? '-'}</td>}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}

function TreeOutlineNode({ node, depth = 0 }: { node: ParseTreeNode; depth?: number }) {
  const [open, setOpen] = useState(depth < 3);
  const hasChildren = node.children.length > 0;
  return (
    <div className="font-mono text-xs">
      <div
        onClick={() => hasChildren && setOpen(!open)}
        style={{ paddingLeft: `${depth * 14 + 6}px` }}
        className="flex items-center gap-1.5 py-1 pr-2 hover:bg-white/[0.03] rounded cursor-pointer"
      >
        {hasChildren ? (
          open ? (
            <ChevronDown className="w-3.5 h-3.5 text-zinc-500 shrink-0" />
          ) : (
            <ChevronRight className="w-3.5 h-3.5 text-zinc-500 shrink-0" />
          )
        ) : (
          <span className="w-3.5 shrink-0" />
        )}
        <span
          className={
            node.kind === 'terminal'
              ? 'text-sky-300'
              : node.kind === 'epsilon'
                ? 'text-zinc-500'
                : 'text-[#C4BBFF] font-semibold'
          }
        >
          {node.symbol}
        </span>
        {node.lexeme && node.lexeme !== node.symbol && (
          <span className="text-amber-300">"{node.lexeme}"</span>
        )}
        {node.productionId !== undefined && (
          <span className="text-[10px] text-zinc-500 ml-auto">prod #{node.productionId}</span>
        )}
      </div>
      {hasChildren && open && (
        <div className="border-l border-white/[0.06] ml-3.5">
          {node.children.map((c) => (
            <TreeOutlineNode key={c.id} node={c} depth={depth + 1} />
          ))}
        </div>
      )}
    </div>
  );
}

export function ParseTreePanel({
  result,
  activeStep,
}: {
  result: ParserExecutionResult;
  activeStep?: ParseStep;
}) {
  const tree = activeStep?.parseTreeSnapshot ?? result.parseTree;
  const totalNodes = useMemo(() => countParseTreeNodes(tree), [tree]);
  const [treeModeOverride, setTreeModeOverride] = useState<'auto' | 'compact' | 'full'>('auto');

  const effectiveCompact =
    treeModeOverride === 'auto' ? totalNodes > 90 : treeModeOverride === 'compact';

  const dot = useMemo(
    () =>
      generateParseTreeDot(tree, activeStep?.activeTreeNodeId, {
        compact: effectiveCompact,
        maxNodes: 160,
      }),
    [tree, activeStep?.activeTreeNodeId, effectiveCompact]
  );

  return (
    <div className="space-y-4">
      <div className="glass-card rounded-2xl p-5 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h3 className="text-base font-semibold text-white">
              Dynamic Parse Tree ({result.category === 'top-down' ? 'Top-Down Expansion' : 'Bottom-Up Shift/Reduce'})
            </h3>
            <p className="text-[13px] text-[#8E90A2]">
              Updates dynamically with simulation steps. Terminals are blue ellipses; non-terminals are purple boxes.
            </p>
          </div>

          <div className="flex items-center gap-2">
            {totalNodes > 0 && (
              <span className="px-2.5 py-1 rounded-full bg-white/[0.04] border border-white/[0.08] text-xs font-mono text-zinc-400">
                {totalNodes} nodes · {effectiveCompact ? 'Compact' : 'Full'}
              </span>
            )}
            <button
              type="button"
              onClick={() => setTreeModeOverride(effectiveCompact ? 'full' : 'compact')}
              className="glass-btn-dark px-3 py-1.5 rounded-xl text-xs text-zinc-200 cursor-pointer"
            >
              {effectiveCompact ? 'Show Full Tree' : 'Show Compact Tree'}
            </button>
          </div>
        </div>

        <GraphvizViewport
          dot={dot}
          fileNamePrefix={`cyra_${result.parserId}_parsetree`}
          heightClass="h-[460px]"
          emptyMessage="Run syntax analysis to construct the parse tree."
        />
      </div>

      {tree && (
        <div className="glass-card rounded-2xl p-5">
          <h4 className="text-sm font-semibold text-white mb-2.5">Interactive Tree Outline</h4>
          <div className="bg-[#0A0B10] border border-white/[0.07] rounded-xl p-3 max-h-72 overflow-auto">
            <TreeOutlineNode node={tree} />
          </div>
        </div>
      )}
    </div>
  );
}

export function SyntaxErrorsPanel({
  result,
  onSwitchToLexical,
}: {
  result: ParserExecutionResult;
  onSwitchToLexical?: () => void;
}) {
  return (
    <div className="glass-card rounded-2xl p-5 space-y-3">
      <div className="flex items-center justify-between">
        <h3 className="text-base font-semibold text-white">Syntax Error Handler (Phase 02)</h3>
        <span className="text-xs font-mono text-[#8E90A2]">
          {result.errors.length} syntax error(s)
        </span>
      </div>

      {result.lexicalErrors.length > 0 ? (
        <div className="p-4 rounded-xl bg-amber-500/10 border border-amber-500/25 flex flex-wrap items-center justify-between gap-3 text-xs text-amber-200">
          <div className="flex items-center gap-2">
            <AlertTriangle className="w-4 h-4 text-amber-400 shrink-0" />
            <span>
              <strong>Upstream Lexical Error (Phase 01):</strong> Phase 01 detected{' '}
              {result.lexicalErrors.length} lexical error(s). Phase 02 only analyzes valid token streams — resolve lexical errors in Phase 01 first.
            </span>
          </div>
          {onSwitchToLexical && (
            <button
              type="button"
              onClick={onSwitchToLexical}
              className="px-3 py-1.5 rounded-xl bg-amber-500/20 border border-amber-400/40 text-amber-100 font-medium hover:bg-amber-500/30 transition-colors cursor-pointer shrink-0"
            >
              Go to Lexical Analyzer
            </button>
          )}
        </div>
      ) : result.errors.length === 0 ? (
        <div className="flex items-center gap-2 text-sm text-emerald-400">
          <CheckCircle2 className="w-4 h-4" />
          <span>No syntax errors detected. Input conforms to the grammar.</span>
        </div>
      ) : (
        <div className="space-y-3">
          {result.errors.map((err) => (
            <div
              key={err.id}
              className="p-4 rounded-xl bg-red-500/10 border border-red-500/25 space-y-1.5 text-xs"
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="font-semibold text-red-300">{err.errorType}</span>
                <span className="font-mono text-zinc-400">
                  Line {err.line}, Col {err.column} · Token #{err.tokenPosition}
                </span>
              </div>
              <div className="font-mono text-red-200">
                Unexpected: <span className="text-white">{err.unexpectedToken}</span>
                {err.expectedTokens.length > 0 && (
                  <>
                    {' '}
                    · Expected:{' '}
                    <span className="text-amber-300">{err.expectedTokens.join(', ')}</span>
                  </>
                )}
              </div>
              <p className="text-zinc-200">{err.explanation}</p>
              <p className="text-zinc-400">Suggestion: {err.suggestion}</p>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
