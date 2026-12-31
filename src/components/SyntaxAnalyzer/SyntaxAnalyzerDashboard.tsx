import { useEffect, useMemo, useState } from 'react';
import Editor, { type OnMount } from '@monaco-editor/react';
import {
  AlertTriangle,
  BookMarked,
  BookOpen,
  CheckCircle2,
  GitBranch,
  Layers,
  ListTree,
  Play,
  Sliders,
  Table2,
  Terminal,
} from 'lucide-react';
import type { Token } from '../../compiler/lexer/Token';
import { GRAMMAR_PRESETS } from '../../compiler/syntax/grammarPresets';
import { runSyntaxAnalysis } from '../../compiler/syntax/syntaxEngine';
import {
  PARSER_DESCRIPTORS,
  type Grammar,
  type ParserExecutionResult,
  type ParserId,
} from '../../compiler/syntax/types';
import { registerCyraLanguage } from '../../language/cyra-language';
import { CYRA_SAMPLES, type SampleProgram } from '../../samples/samples';
import { ReservedWordsPanel } from '../ReservedWordsPanel';
import { SampleDropdown } from '../SampleDropdown';
import { GrammarEditorPanel } from './GrammarEditorPanel';
import {
  FirstFollowPanel,
  ParseTreePanel,
  ParserDiagramPanel,
  ParsingTablePanel,
  StackSimulationPanel,
  SyntaxErrorsPanel,
} from './ParserPanels';

type WorkspaceTab =
  | 'overview'
  | 'reserved'
  | 'grammar'
  | 'first-follow'
  | 'table'
  | 'diagram'
  | 'simulation'
  | 'tree'
  | 'errors';

interface SyntaxAnalyzerDashboardProps {
  sourceCode: string;
  selectedSampleId: string;
  tokens?: Token[];
  onChangeSourceCode: (code: string) => void;
  onSelectSample: (sample: SampleProgram) => void;
  onTabSwitch?: (label: string) => void;
  onSwitchToLexical?: () => void;
}

export function SyntaxAnalyzerDashboard({
  sourceCode,
  selectedSampleId,
  tokens,
  onChangeSourceCode,
  onSelectSample,
  onTabSwitch,
  onSwitchToLexical,
}: SyntaxAnalyzerDashboardProps) {
  const [parserId, setParserId] = useState<ParserId>('ll1');
  const [grammar, setGrammar] = useState<Grammar>(() => GRAMMAR_PRESETS[0]);
  const [activeTab, setActiveTab] = useState<WorkspaceTab>('overview');
  const [result, setResult] = useState<ParserExecutionResult | null>(null);
  const [stepIndex, setStepIndex] = useState(0);
  const [isPlaying, setIsPlaying] = useState(false);
  const [speedMs, setSpeedMs] = useState(650);

  const handleMount: OnMount = (_editor, monaco) => {
    registerCyraLanguage(monaco);
    monaco.editor.setTheme('cyra-dark');
    if (document.fonts) {
      document.fonts.ready.then(() => monaco.editor.remeasureFonts());
    }
  };

  const executeAnalyze = (
    nextCode = sourceCode,
    nextGrammar = grammar,
    nextParser = parserId
  ) => {
    setIsPlaying(false);
    if (!nextCode.trim()) {
      setResult(null);
      setStepIndex(0);
      return;
    }
    const res = runSyntaxAnalysis(nextCode, nextGrammar, nextParser);
    setResult(res);
    setStepIndex(Math.max(0, res.steps.length - 1));
  };

  // Auto-play timer for step-by-step simulation
  useEffect(() => {
    if (!isPlaying || !result) return;
    if (stepIndex >= result.steps.length - 1) {
      setIsPlaying(false);
      return;
    }
    const timer = setTimeout(() => {
      setStepIndex((i) => Math.min(result.steps.length - 1, i + 1));
    }, speedMs);
    return () => clearTimeout(timer);
  }, [isPlaying, stepIndex, speedMs, result]);

  const handleSelectParser = (nextId: ParserId) => {
    setParserId(nextId);
    if (
      (nextId === 'recursive-descent' || nextId === 'predictive' || nextId === 'll1') &&
      activeTab === 'diagram'
    ) {
      setActiveTab('overview');
    }
    setIsPlaying(false);
    setResult(null);
    setStepIndex(0);
  };

  const handleGrammarChange = (nextGrammar: Grammar) => {
    setGrammar(nextGrammar);
    setIsPlaying(false);
    setResult(null);
    setStepIndex(0);
  };

  const topDownParsers = useMemo(
    () => PARSER_DESCRIPTORS.filter((p) => p.category === 'top-down'),
    []
  );
  const bottomUpParsers = useMemo(
    () => PARSER_DESCRIPTORS.filter((p) => p.category === 'bottom-up'),
    []
  );

  const activeDesc = PARSER_DESCRIPTORS.find((p) => p.id === parserId)!;
  const activeStep = result?.steps[stepIndex];

  const resolvedTokens = useMemo(() => {
    if (!result) return [];
    if (result.lexerTokens && result.lexerTokens.length > 0) return result.lexerTokens;
    return tokens && tokens.length > 0 ? tokens : [];
  }, [result, tokens]);

  const hasTableConflicts = (result?.parsingTable.conflicts.length ?? 0) > 0;
  const acceptedWithConflicts = Boolean(result?.accepted && hasTableConflicts);
  const showStateDiagram =
    parserId !== 'recursive-descent' && parserId !== 'predictive' && parserId !== 'll1';

  const tabs: { id: WorkspaceTab; label: string; icon: React.ReactNode; badge?: number }[] = [
    { id: 'overview', label: 'Overview', icon: <Sliders className="w-3.5 h-3.5" /> },
    { id: 'reserved', label: 'Reserved Words', icon: <BookMarked className="w-3.5 h-3.5" /> },
    { id: 'grammar', label: 'Grammar', icon: <BookOpen className="w-3.5 h-3.5" /> },
    { id: 'first-follow', label: 'FIRST / FOLLOW', icon: <Layers className="w-3.5 h-3.5" /> },
    {
      id: 'table',
      label: 'Parsing Table',
      icon: <Table2 className="w-3.5 h-3.5" />,
      badge: result?.parsingTable.conflicts.length || undefined,
    },
    ...(showStateDiagram
      ? [{ id: 'diagram' as WorkspaceTab, label: 'State Diagram', icon: <GitBranch className="w-3.5 h-3.5" /> }]
      : []),
    { id: 'simulation', label: 'Stack Simulation', icon: <Terminal className="w-3.5 h-3.5" /> },
    { id: 'tree', label: 'Parse Tree', icon: <ListTree className="w-3.5 h-3.5" /> },
    {
      id: 'errors',
      label: 'Errors',
      icon: <AlertTriangle className="w-3.5 h-3.5" />,
      badge: result?.errors.length || undefined,
    },
  ];

  return (
    <div className="space-y-5">
      {/* Parser Selection Panel: Top-Down vs Bottom-Up */}
      <section className="glass-card rounded-2xl p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h3 className="text-base font-semibold text-white">Parser Architecture Selection</h3>
            <p className="text-[13px] text-[#8E90A2]">
              Select any Top-Down or Bottom-Up parser. Tokens flow directly from the CYRA Lexical Analyzer.
            </p>
          </div>
          {result && (
            <span
              className={`px-2.5 py-1 rounded-md text-xs font-medium border shrink-0 ${
                acceptedWithConflicts
                  ? 'bg-amber-500/15 border-amber-400/35 text-amber-200'
                  : result.accepted
                    ? 'bg-emerald-500/10 border-emerald-500/30 text-emerald-300'
                    : 'bg-red-500/10 border-red-500/30 text-red-300'
              }`}
            >
              {acceptedWithConflicts
                ? `ACCEPTED · CONFLICT-RESOLVED · ${result.durationMs} ms`
                : `${result.accepted ? 'ACCEPTED' : 'REJECTED'} · ${result.durationMs} ms`}
            </span>
          )}
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          {/* A. TOP-DOWN PARSING */}
          <div className="p-3.5 rounded-xl bg-[#0A0B10]/85 border border-white/[0.07] space-y-2.5">
            <div className="text-[11px] font-semibold uppercase tracking-wider text-sky-300">
              A. Top-Down Parsing (3)
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
              {topDownParsers.map((p) => {
                const active = p.id === parserId;
                return (
                  <button
                    key={p.id}
                    type="button"
                    onClick={() => handleSelectParser(p.id)}
                    className={`px-3 py-2.5 rounded-xl text-left text-xs transition-all cursor-pointer ${
                      active ? 'glass-btn-purple text-white font-semibold' : 'glass-btn-dark text-zinc-300'
                    }`}
                  >
                    <div className="truncate">{p.shortName}</div>
                    <div className="text-[10px] text-zinc-400 mt-0.5 truncate">Top-Down</div>
                  </button>
                );
              })}
            </div>
          </div>

          {/* B. BOTTOM-UP PARSING */}
          <div className="p-3.5 rounded-xl bg-[#0A0B10]/85 border border-white/[0.07] space-y-2.5">
            <div className="text-[11px] font-semibold uppercase tracking-wider text-[#C4BBFF]">
              B. Bottom-Up Parsing (5)
            </div>
            <div className="grid grid-cols-2 sm:grid-cols-5 gap-2">
              {bottomUpParsers.map((p) => {
                const active = p.id === parserId;
                return (
                  <button
                    key={p.id}
                    type="button"
                    onClick={() => handleSelectParser(p.id)}
                    className={`px-2.5 py-2.5 rounded-xl text-left text-xs transition-all cursor-pointer ${
                      active ? 'glass-btn-purple text-white font-semibold' : 'glass-btn-dark text-zinc-300'
                    }`}
                  >
                    <div className="truncate">{p.shortName}</div>
                    <div className="text-[10px] text-zinc-400 mt-0.5 truncate">Bottom-Up</div>
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      </section>

      {/* Source Code + Active Grammar Bar */}
      <section className="glass-card rounded-2xl p-5 space-y-3.5 relative z-20 overflow-visible">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h3 className="text-base font-semibold text-white">
              Source Input → {activeDesc.name}
            </h3>
            <p className="text-xs text-[#8E90A2]">
              Active Grammar: <span className="text-[#D8D2FF] font-mono">{grammar.name}</span>
            </p>
          </div>

          <SampleDropdown
            samples={CYRA_SAMPLES}
            selectedId={selectedSampleId}
            onSelect={(s) => {
              onSelectSample(s);
              setIsPlaying(false);
              setResult(null);
              setStepIndex(0);
            }}
          />
        </div>

        <div className="rounded-xl overflow-hidden border border-white/[0.08] bg-[#0A0B10]">
          <Editor
            height="170px"
            language="cyra"
            theme="cyra-dark"
            value={sourceCode}
            onChange={(val) => {
              onChangeSourceCode(val ?? '');
              setIsPlaying(false);
              setResult(null);
              setStepIndex(0);
            }}
            onMount={handleMount}
            options={{
              fontFamily: "'JetBrains Mono', 'Fira Code', Consolas, monospace",
              fontSize: 13.5,
              lineHeight: 21,
              fontLigatures: false,
              minimap: { enabled: false },
              scrollBeyondLastLine: false,
              automaticLayout: true,
              tabSize: 4,
              padding: { top: 8, bottom: 8 },
            }}
          />
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <button
              type="button"
              onClick={() => executeAnalyze(sourceCode, grammar, parserId)}
              className="glass-btn-purple flex items-center gap-2 px-4 py-2 rounded-xl text-white text-[13.5px] font-medium cursor-pointer"
            >
              <Play className="w-3.5 h-3.5 fill-current" />
              <span>Analyze Syntax</span>
            </button>
            <button
              type="button"
              onClick={() => {
                setActiveTab('simulation');
                setStepIndex(0);
                setIsPlaying(true);
              }}
              disabled={!result || result.steps.length === 0}
              className="glass-btn-dark px-3.5 py-2 rounded-xl text-xs text-zinc-200 cursor-pointer disabled:opacity-40"
            >
              Animate Parse Steps
            </button>
          </div>

          <div className="text-xs font-mono text-[#8E90A2]">
            {result
              ? `${result.inputTokens.length - 1} lexical token(s) → ${result.steps.length} parser step(s)`
              : 'Click Analyze Syntax to parse'}
          </div>
        </div>
      </section>

      {/* Compatibility / Lexical Gate Banner */}
      {result && result.compatibilityNotes.length > 0 && (
        <div className="glass-card rounded-2xl p-4 border-amber-500/30 bg-amber-500/5 space-y-1 text-xs text-amber-200">
          {result.compatibilityNotes.map((note, idx) => (
            <div key={idx} className="flex items-center gap-2">
              <AlertTriangle className="w-4 h-4 text-amber-400 shrink-0" />
              <span>{note}</span>
            </div>
          ))}
        </div>
      )}

      {/* Workspace Tabs */}
      <div className="flex items-center gap-1.5 overflow-x-auto pb-1">
        {tabs.map((t) => {
          const active = activeTab === t.id;
          return (
            <button
              key={t.id}
              type="button"
              onClick={() => {
                if (t.id !== activeTab) {
                  setActiveTab(t.id);
                  onTabSwitch?.(`SYNTAX · ${t.label.toUpperCase()}`);
                }
              }}
              className={`flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-medium shrink-0 transition-all cursor-pointer ${
                active ? 'glass-btn-purple text-white' : 'glass-btn-dark text-zinc-300'
              }`}
            >
              {t.icon}
              <span>{t.label}</span>
              {t.badge !== undefined && (
                <span className="px-1.5 py-0.2 rounded-full bg-red-500/25 text-red-200 text-[10px] font-mono">
                  {t.badge}
                </span>
              )}
            </button>
          );
        })}
      </div>

      {/* Tab Body */}
      {!result && activeTab !== 'grammar' && (
        <div className="glass-card rounded-2xl p-8 text-center space-y-1.5">
          <h4 className="text-sm font-semibold text-white">{activeDesc.name}</h4>
          <p className="text-[13px] text-[#8E90A2] max-w-lg mx-auto">
            Select a sample or edit CYRA code above, then click{' '}
            <span className="text-white font-medium">Analyze Syntax</span> to run parsing and inspect results.
          </p>
        </div>
      )}

      {result && activeTab === 'overview' && (
        <div className="space-y-4">
          <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
            <StatCard
              label="Parse Result"
              value={
                acceptedWithConflicts
                  ? 'CONFLICT-RESOLVED'
                  : result.accepted
                    ? 'ACCEPTED'
                    : 'REJECTED'
              }
              accent={
                acceptedWithConflicts
                  ? 'text-amber-300'
                  : result.accepted
                    ? 'text-emerald-400'
                    : 'text-red-400'
              }
            />
            <StatCard
              label="Parser Category"
              value={result.category === 'top-down' ? 'TOP-DOWN' : 'BOTTOM-UP'}
              accent="text-sky-300"
            />
            <StatCard
              label="Automaton States"
              value={String(result.automaton.states.length)}
              accent="text-[#C4BBFF]"
            />
            <StatCard
              label="Table Conflicts"
              value={String(result.parsingTable.conflicts.length)}
              accent={
                result.parsingTable.conflicts.length > 0 ? 'text-amber-300' : 'text-emerald-300'
              }
            />
          </div>

          <div className="glass-card rounded-2xl p-5 space-y-2.5">
            <div className="flex items-center justify-between">
              <h4 className="text-sm font-semibold text-white">{activeDesc.name}</h4>
              <span className="text-xs font-mono text-[#A79BFF]">{activeDesc.diagramType}</span>
            </div>
            <p className="text-[13px] text-[#8E90A2]">{activeDesc.description}</p>
            <div className="pt-2 flex flex-wrap items-center justify-between gap-2 text-xs">
              {result.lexicalErrors.length > 0 ? (
                <>
                  <span className="inline-flex items-center gap-1.5 text-amber-300">
                    <AlertTriangle className="w-4 h-4 shrink-0" />
                    Syntax parsing paused: Phase 01 detected {result.lexicalErrors.length} lexical error(s). Resolve lexical errors in Phase 01 first.
                  </span>
                  {onSwitchToLexical && (
                    <button
                      type="button"
                      onClick={onSwitchToLexical}
                      className="px-3 py-1 rounded-xl bg-amber-500/20 border border-amber-400/40 text-amber-100 font-medium hover:bg-amber-500/30 transition-colors cursor-pointer"
                    >
                      Go to Lexical Analyzer
                    </button>
                  )}
                </>
              ) : acceptedWithConflicts ? (
                <span className="inline-flex items-center gap-1.5 text-amber-300">
                  <AlertTriangle className="w-4 h-4 shrink-0" />{' '}
                  {result.conflictResolutionSummary ??
                    `Accepted with ${result.parsingTable.conflicts.length} table conflict(s).`}
                </span>
              ) : result.accepted ? (
                <span className="inline-flex items-center gap-1.5 text-emerald-400">
                  <CheckCircle2 className="w-4 h-4" /> Token stream accepted in {result.steps.length} steps ({result.durationMs} ms).
                </span>
              ) : (
                <span className="inline-flex items-center gap-1.5 text-red-400">
                  <AlertTriangle className="w-4 h-4" /> {result.errors.length} syntax error(s) detected. Inspect Errors or Stack Simulation tabs.
                </span>
              )}
            </div>

            {result.conflictResolutions && result.conflictResolutions.length > 0 && (
              <div className="mt-2 p-3 rounded-xl bg-amber-500/8 border border-amber-500/25 space-y-1.5 text-xs">
                <div className="font-semibold text-amber-200">
                  Runtime Conflict Resolutions ({result.conflictResolutions.length})
                </div>
                <div className="space-y-1 font-mono text-[11px] text-amber-100/90 max-h-32 overflow-y-auto">
                  {result.conflictResolutions.slice(0, 8).map((ev, i) => (
                    <div key={i}>
                      Step {ev.step}: [{ev.conflictType}] ACTION[{ev.stateId}, {ev.lookahead}] = {'{'}
                      {ev.candidates.join(', ')}{'}'} → chose <span className="text-white font-semibold">{ev.chosen}</span> ({ev.rule})
                    </div>
                  ))}
                  {result.conflictResolutions.length > 8 && (
                    <div className="text-amber-300/80">
                      ... +{result.conflictResolutions.length - 8} more resolved runtime conflict(s) (see Stack Simulation tab).
                    </div>
                  )}
                </div>
              </div>
            )}

            {result.expressionOnlyMode?.active && (
              <div className="mt-2 p-3.5 rounded-xl bg-sky-500/10 border border-sky-400/25 space-y-2 text-xs">
                <div className="font-semibold text-sky-200">
                  Expression-Only Mode Active ({result.expressionOnlyMode.grammarName})
                </div>
                <p className="text-zinc-300">{result.expressionOnlyMode.reason}</p>
                {result.expressionOnlyMode.extractedExpressions.length > 0 && (
                  <div className="space-y-1 font-mono text-[11px] max-h-36 overflow-y-auto">
                    {result.expressionOnlyMode.extractedExpressions.map((ex, i) => (
                      <div
                        key={i}
                        className={`flex items-center justify-between gap-2 px-2.5 py-1 rounded-lg border ${
                          ex.accepted
                            ? 'bg-emerald-500/10 border-emerald-500/25 text-emerald-200'
                            : 'bg-red-500/10 border-red-500/25 text-red-200'
                        }`}
                      >
                        <span className="truncate">
                          L{ex.line}: {ex.source}
                          {result.expressionOnlyMode?.activeExpression === ex.source
                            ? '  ← visualized'
                            : ''}
                        </span>
                        <span className="shrink-0 font-semibold">
                          {ex.accepted ? 'PASS' : 'FAIL'}
                        </span>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            )}
          </div>

          {/* Quick Preview: State Diagram (LR / Operator Precedence) + Parse Tree */}
          {showStateDiagram && (
            <ParserDiagramPanel result={result} grammar={grammar} activeStep={activeStep} />
          )}
          <ParseTreePanel result={result} activeStep={activeStep} />

          {/* Reserved Words & Operators Used in Current Program */}
          <ReservedWordsPanel tokens={resolvedTokens} compactTitle usedOnly />
        </div>
      )}

      {result && activeTab === 'reserved' && <ReservedWordsPanel tokens={resolvedTokens} usedOnly />}

      {activeTab === 'grammar' && (
        <GrammarEditorPanel grammar={grammar} onChangeGrammar={handleGrammarChange} />
      )}

      {result && activeTab === 'first-follow' && <FirstFollowPanel result={result} />}

      {result && activeTab === 'table' && (
        <ParsingTablePanel result={result} grammar={grammar} activeStep={activeStep} />
      )}

      {result && showStateDiagram && activeTab === 'diagram' && (
        <ParserDiagramPanel result={result} grammar={grammar} activeStep={activeStep} />
      )}

      {result && activeTab === 'simulation' && (
        <StackSimulationPanel
          result={result}
          stepIndex={stepIndex}
          onStepChange={(idx) => {
            setIsPlaying(false);
            setStepIndex(idx);
          }}
          isPlaying={isPlaying}
          onTogglePlay={() => {
            if (!isPlaying && stepIndex >= result.steps.length - 1) {
              setStepIndex(0);
            }
            setIsPlaying((p) => !p);
          }}
          speedMs={speedMs}
          onSpeedChange={setSpeedMs}
        />
      )}

      {result && activeTab === 'tree' && <ParseTreePanel result={result} activeStep={activeStep} />}

      {result && activeTab === 'errors' && (
        <SyntaxErrorsPanel result={result} onSwitchToLexical={onSwitchToLexical} />
      )}
    </div>
  );
}

function StatCard({ label, value, accent }: { label: string; value: string; accent: string }) {
  return (
    <div className="glass-card rounded-2xl p-4">
      <div className="text-xs text-[#8E90A2] mb-1">{label}</div>
      <div className={`text-lg font-semibold font-mono ${accent}`}>{value}</div>
    </div>
  );
}
