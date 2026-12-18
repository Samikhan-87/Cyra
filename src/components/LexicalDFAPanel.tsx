import { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  ChevronLeft,
  ChevronRight,
  CircleDot,
  Download,
  GitBranch,
  Maximize2,
  Minus,
  Network,
  Pause,
  Play,
  Plus,
  SkipBack,
} from 'lucide-react';
import {
  generateProgramDFADot,
  type LexicalDFAViewId,
  type ProgramTokenDFA,
} from '../compiler/lexer/DFA';
import type { LexerResult } from '../compiler/lexer/Lexer';
import { getVizInstance } from '../utils/vizInstance';
import { GlassDropdown, type GlassDropdownOption } from './GlassDropdown';

interface LexicalDFAPanelProps {
  lexer: LexerResult | null;
  programDFA: ProgramTokenDFA;
}

type DFAViewMode = 'progressive' | 'full' | 'errors';

export function LexicalDFAPanel({ lexer, programDFA }: LexicalDFAPanelProps) {
  const [viewMode, setViewMode] = useState<DFAViewMode>('progressive');
  const [stepIndex, setStepIndex] = useState<number>(0);
  const [isPlaying, setIsPlaying] = useState<boolean>(false);
  const [dfaSvg, setDfaSvg] = useState<string>('');
  const [dfaZoom, setDfaZoom] = useState<number>(1);
  const [dfaPan, setDfaPan] = useState<{ x: number; y: number }>({ x: 0, y: 0 });
  const [isPanning, setIsPanning] = useState<boolean>(false);
  const panStartRef = useRef<{ x: number; y: number }>({ x: 0, y: 0 });
  const containerRef = useRef<HTMLDivElement | null>(null);

  const steps = programDFA.progressiveSteps;
  const totalSteps = steps.length;
  const lexicalErrors = lexer?.errors ?? [];
  const hasLexicalErrors = lexicalErrors.length > 0;
  const haltedIdx = programDFA.haltedErrorStepIndex;

  // Reset stepper cleanly when source code / programDFA changes:
  // If lexical error exists, jump directly to the red error halt state so it's immediately visible;
  // otherwise start at Step 1 (S0 -> S1) for progressive node-by-node building.
  useEffect(() => {
    setIsPlaying(false);
    setDfaZoom(1);
    setDfaPan({ x: 0, y: 0 });
    if (haltedIdx !== null && haltedIdx >= 0) {
      setViewMode('progressive');
      setStepIndex(haltedIdx);
    } else {
      setStepIndex(0);
      if (viewMode === 'errors') {
        setViewMode('progressive');
      }
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [programDFA]);

  // Reset zoom/pan only when switching viewMode, NOT on individual step advances
  useEffect(() => {
    setDfaZoom(1);
    setDfaPan({ x: 0, y: 0 });
  }, [viewMode]);

  const safeStepIndex =
    totalSteps === 0 ? 0 : Math.max(0, Math.min(stepIndex, totalSteps - 1));
  const currentStep = totalSteps > 0 ? steps[safeStepIndex] : null;

  // Auto-play interval in Progressive Trace View
  useEffect(() => {
    if (!isPlaying || viewMode !== 'progressive' || totalSteps === 0) return;
    if (safeStepIndex >= totalSteps - 1) {
      setIsPlaying(false);
      return;
    }
    const timer = setTimeout(() => {
      setStepIndex((prev) => Math.min(totalSteps - 1, prev + 1));
    }, 550);
    return () => clearTimeout(timer);
  }, [isPlaying, viewMode, safeStepIndex, totalSteps]);

  const activeDfaMode = useMemo<LexicalDFAViewId>(() => {
    if (viewMode === 'full') return 'execution';
    if (viewMode === 'errors') return 'program-errors';
    return `step:${safeStepIndex}` as LexicalDFAViewId;
  }, [viewMode, safeStepIndex]);

  const dotSource = useMemo(() => {
    if (!lexer) return '';
    return generateProgramDFADot(programDFA, activeDfaMode);
  }, [lexer, programDFA, activeDfaMode]);

  useEffect(() => {
    if (!dotSource) {
      setDfaSvg('');
      return;
    }
    let cancelled = false;
    getVizInstance()
      .then((viz) => {
        if (cancelled) return;
        setDfaSvg(viz.renderString(dotSource, { format: 'svg' }));
      })
      .catch(() => {
        if (!cancelled) setDfaSvg('');
      });
    return () => {
      cancelled = true;
    };
  }, [dotSource]);

  useEffect(() => {
    const el = containerRef.current;
    if (!el || !dfaSvg) return;
    const onWheel = (e: WheelEvent) => {
      e.preventDefault();
      const delta = e.deltaY < 0 ? 0.12 : -0.12;
      setDfaZoom((z) => Math.min(3, Math.max(0.35, Number((z + delta).toFixed(2)))));
    };
    el.addEventListener('wheel', onWheel, { passive: false });
    return () => el.removeEventListener('wheel', onWheel);
  }, [dfaSvg]);

  const dropdownOptions: GlassDropdownOption<LexicalDFAViewId>[] = useMemo(() => {
    const opts: GlassDropdownOption<LexicalDFAViewId>[] = steps.map((s, idx) => ({
      value: `step:${idx}`,
      label: `Step ${s.step}: State ${s.from} → ${s.to}${s.isError ? ' (ERROR)' : ''}`,
      subtitle: s.isError
        ? `Input '${s.inputLabel}' · ${s.errorCode}: ${s.errorReason}`
        : `Input '${s.inputLabel}' · ${
            s.isAcceptStep ? `Accept ${s.tokenType} "${s.lexeme}"` : `Scan "${s.lexeme}"`
          }`,
      badge: s.isError ? 'ERROR' : s.isAcceptStep ? s.tokenType : 'STEP',
      accent: s.isError ? 'red' : s.isAcceptStep ? 'emerald' : 'default',
      icon: s.isError ? (
        <AlertTriangle className="w-4 h-4 text-red-400" />
      ) : s.isAcceptStep ? (
        <CircleDot className="w-4 h-4 text-emerald-300" />
      ) : (
        <GitBranch className="w-4 h-4 text-sky-300" />
      ),
    }));

    if (hasLexicalErrors) {
      opts.push({
        value: 'program-errors',
        label: `Error Path Only (${lexicalErrors.length} Error${lexicalErrors.length > 1 ? 's' : ''})`,
        subtitle: 'Isolate failing lexical transitions and red error states',
        badge: 'ERRORS',
        accent: 'red',
        icon: <AlertTriangle className="w-4 h-4 text-red-400" />,
      });
    }

    opts.push({
      value: 'execution',
      label: `Full Input DFA View (${programDFA.states.length} Dynamic States)`,
      subtitle: `${programDFA.chains.length} token(s) · ${programDFA.transitions.length} transitions (code-specific)`,
      badge: 'FULL DFA',
      accent: 'purple',
      icon: <Network className="w-4 h-4 text-[#C4BBFF]" />,
    });

    return opts;
  }, [steps, hasLexicalErrors, lexicalErrors.length, programDFA.states.length, programDFA.chains.length, programDFA.transitions.length]);

  const handleDropdownSelect = (val: LexicalDFAViewId) => {
    setIsPlaying(false);
    if (val === 'execution') {
      setViewMode('full');
    } else if (val === 'program-errors') {
      setViewMode('errors');
    } else if (val.startsWith('step:')) {
      const idx = Number(val.slice('step:'.length));
      setViewMode('progressive');
      setStepIndex(Number.isFinite(idx) ? idx : 0);
    }
  };

  const handleZoomIn = () => setDfaZoom((z) => Math.min(3, Number((z + 0.2).toFixed(2))));
  const handleZoomOut = () => setDfaZoom((z) => Math.max(0.35, Number((z - 0.2).toFixed(2))));
  const handleResetZoom = () => {
    setDfaZoom(1);
    setDfaPan({ x: 0, y: 0 });
  };

  const handleExportSVG = () => {
    if (!dfaSvg) return;
    const blob = new Blob([dfaSvg], { type: 'image/svg+xml;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `cyra_dfa_${viewMode === 'progressive' ? `step_${safeStepIndex + 1}` : viewMode}.svg`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const visibleTransitions = useMemo(() => {
    if (viewMode === 'progressive' && currentStep) {
      const visibleEdgeSet = new Set(currentStep.visibleEdgeIds);
      return programDFA.transitions.filter((t) => visibleEdgeSet.has(t.id));
    }
    if (viewMode === 'errors') {
      return programDFA.transitions.filter((t) => t.isError);
    }
    return programDFA.transitions;
  }, [viewMode, currentStep, programDFA.transitions]);

  const haltedErrorState =
    haltedIdx !== null ? programDFA.progressiveSteps[haltedIdx]?.to : null;

  return (
    <>
      {/* DFA State Transition Diagram Card */}
      <section className="glass-card rounded-2xl p-5 space-y-3.5">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <h3 className="text-base font-semibold text-white">
              Dynamic Code-Specific DFA Visualizer
            </h3>
            <p className="text-[13px] text-[#8E90A2]">
              Constructed dynamically from your current CYRA code using @viz-js/viz (Graphviz WASM)
            </p>
          </div>
          <span
            className={`px-3 py-1 rounded-full text-xs border ${
              hasLexicalErrors
                ? 'bg-red-500/10 border-red-500/30 text-red-300 font-medium'
                : 'glass-btn-dark text-zinc-300'
            }`}
          >
            {hasLexicalErrors
              ? `Halted at ${haltedErrorState ?? 'Error State'} · ${lexicalErrors.length} Lexical Error(s)`
              : lexer
                ? `${programDFA.states.length} Dynamic States · ${programDFA.transitions.length} Edges`
                : 'Waiting for input'}
          </span>
        </div>

        {/* Mode Toggle + Dropdown Controller */}
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => {
                setIsPlaying(false);
                setViewMode('progressive');
              }}
              className={`px-3.5 py-2 rounded-xl text-[13px] font-medium cursor-pointer transition-all ${
                viewMode === 'progressive'
                  ? 'glass-btn-purple text-white'
                  : 'glass-btn-dark text-zinc-300'
              }`}
            >
              Progressive Trace View
            </button>
            <button
              type="button"
              onClick={() => {
                setIsPlaying(false);
                setViewMode('full');
              }}
              className={`px-3.5 py-2 rounded-xl text-[13px] font-medium cursor-pointer transition-all ${
                viewMode === 'full'
                  ? 'glass-btn-purple text-white'
                  : 'glass-btn-dark text-zinc-300'
              }`}
            >
              Full Input DFA View ({programDFA.states.length} States)
            </button>
            {hasLexicalErrors && (
              <button
                type="button"
                onClick={() => {
                  setIsPlaying(false);
                  if (haltedIdx !== null) {
                    setViewMode('progressive');
                    setStepIndex(haltedIdx);
                  } else {
                    setViewMode('errors');
                  }
                }}
                className="px-3.5 py-2 rounded-xl text-[13px] font-medium cursor-pointer border bg-red-500/15 border-red-500/35 text-red-200 hover:bg-red-500/25 transition-colors"
              >
                Jump to Error ({haltedErrorState ?? 'Error'})
              </button>
            )}
          </div>

          <GlassDropdown
            ariaLabel="Jump to DFA Step or Full View"
            options={dropdownOptions}
            value={activeDfaMode}
            onChange={handleDropdownSelect}
            menuWidthClass="w-80 sm:w-96"
          />
        </div>

        {/* Progressive Stepper Bar (shown when in Progressive Trace View and steps exist) */}
        {viewMode === 'progressive' && totalSteps > 0 && (
          <div className="flex flex-wrap items-center justify-between gap-3 px-3.5 py-2.5 rounded-xl bg-[#0A0B10]/90 border border-white/[0.07]">
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                title="Reset to Step 1"
                onClick={() => {
                  setIsPlaying(false);
                  setStepIndex(0);
                }}
                disabled={safeStepIndex === 0}
                className="glass-btn-dark p-2 rounded-lg text-zinc-200 cursor-pointer disabled:opacity-35"
              >
                <SkipBack className="w-3.5 h-3.5" />
              </button>
              <button
                type="button"
                title="Previous Step"
                onClick={() => {
                  setIsPlaying(false);
                  setStepIndex((i) => Math.max(0, i - 1));
                }}
                disabled={safeStepIndex === 0}
                className="glass-btn-dark p-2 rounded-lg text-zinc-200 cursor-pointer disabled:opacity-35"
              >
                <ChevronLeft className="w-4 h-4" />
              </button>
              <button
                type="button"
                title={isPlaying ? 'Pause Auto-Step' : 'Play Step-by-Step'}
                onClick={() => {
                  if (!isPlaying && safeStepIndex >= totalSteps - 1) {
                    setStepIndex(0);
                  }
                  setIsPlaying((p) => !p);
                }}
                className="glass-btn-purple px-3 py-1.5 rounded-lg text-xs font-medium text-white flex items-center gap-1.5 cursor-pointer"
              >
                {isPlaying ? (
                  <>
                    <Pause className="w-3.5 h-3.5" />
                    <span>Pause</span>
                  </>
                ) : (
                  <>
                    <Play className="w-3.5 h-3.5 fill-current" />
                    <span>Play</span>
                  </>
                )}
              </button>
              <button
                type="button"
                title="Next Step"
                onClick={() => {
                  setIsPlaying(false);
                  setStepIndex((i) => Math.min(totalSteps - 1, i + 1));
                }}
                disabled={safeStepIndex >= totalSteps - 1}
                className="glass-btn-dark p-2 rounded-lg text-zinc-200 cursor-pointer disabled:opacity-35"
              >
                <ChevronRight className="w-4 h-4" />
              </button>
            </div>

            <div className="flex flex-wrap items-center gap-2.5 text-xs">
              <span
                className={`px-2.5 py-1 rounded-full font-mono border ${
                  currentStep?.isError
                    ? 'bg-red-500/15 border-red-500/35 text-red-200'
                    : 'bg-cyan-500/10 border-cyan-400/30 text-cyan-200'
                }`}
              >
                {currentStep?.isError
                  ? `HALTED at Step ${safeStepIndex + 1} / ${totalSteps}`
                  : `Step ${safeStepIndex + 1} / ${totalSteps}`}
              </span>
              {currentStep && (
                <span className="font-mono text-zinc-300">
                  {currentStep.from} —[<span className="text-cyan-300">{currentStep.inputLabel}</span>]→{' '}
                  <span className={currentStep.isError ? 'text-red-300 font-semibold' : 'text-emerald-300 font-semibold'}>
                    {currentStep.to}
                  </span>
                </span>
              )}
            </div>
          </div>
        )}

        {/* Legend */}
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-4 text-[13px] text-[#8E90A2]">
            <span className="inline-flex items-center gap-1.5">
              <span className="w-2.5 h-2.5 rounded-full bg-[#A79BFF]" /> Start (S0)
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="w-2.5 h-2.5 rounded-full bg-[#22D3EE] shadow-[0_0_8px_rgba(34,211,238,0.8)]" /> Active State / Edge
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="w-2.5 h-2.5 rounded-full bg-[#34D399]" /> Accepting (◎)
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="w-2.5 h-2.5 rounded-full bg-[#EF4444]" /> Error Halt State
            </span>
          </div>

          {dfaSvg && (
            <button
              type="button"
              onClick={handleExportSVG}
              className="glass-btn-dark flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs text-zinc-200 cursor-pointer"
            >
              <Download className="w-3.5 h-3.5 text-[#A79BFF]" />
              <span>Export SVG</span>
            </button>
          )}
        </div>

        {/* Graphviz Canvas */}
        <div
          ref={containerRef}
          onMouseDown={(e) => {
            if (!dfaSvg) return;
            setIsPanning(true);
            panStartRef.current = { x: e.clientX - dfaPan.x, y: e.clientY - dfaPan.y };
          }}
          onMouseMove={(e) => {
            if (!isPanning) return;
            setDfaPan({
              x: e.clientX - panStartRef.current.x,
              y: e.clientY - panStartRef.current.y,
            });
          }}
          onMouseUp={() => setIsPanning(false)}
          onMouseLeave={() => setIsPanning(false)}
          className={`relative rounded-xl dfa-canvas-grid border border-white/[0.08] h-[460px] flex items-center justify-center overflow-hidden select-none ${
            dfaSvg ? 'cursor-grab active:cursor-grabbing' : ''
          }`}
        >
          {dfaSvg && (
            <div
              onMouseDown={(e) => e.stopPropagation()}
              className="absolute top-3 right-3 z-10 flex items-center gap-1 p-1 rounded-xl bg-[#111118]/85 border border-white/10 backdrop-blur-md shadow-lg"
            >
              <button
                type="button"
                onClick={handleZoomOut}
                title="Zoom Out (-)"
                className="p-1.5 rounded-lg hover:bg-white/[0.08] text-zinc-300 hover:text-white transition-colors cursor-pointer"
              >
                <Minus className="w-3.5 h-3.5" />
              </button>
              <span className="px-2 text-xs font-mono text-zinc-300 min-w-[46px] text-center">
                {Math.round(dfaZoom * 100)}%
              </span>
              <button
                type="button"
                onClick={handleZoomIn}
                title="Zoom In (+)"
                className="p-1.5 rounded-lg hover:bg-white/[0.08] text-zinc-300 hover:text-white transition-colors cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" />
              </button>
              <button
                type="button"
                onClick={handleResetZoom}
                title="Reset Zoom & Center"
                className="p-1.5 rounded-lg hover:bg-white/[0.08] text-zinc-300 hover:text-white transition-colors cursor-pointer"
              >
                <Maximize2 className="w-3.5 h-3.5" />
              </button>
            </div>
          )}

          {dfaSvg && (
            <div className="absolute bottom-3 left-3 z-10 text-[11px] font-mono text-[#7D7F94] bg-[#0A0B10]/85 px-2.5 py-1 rounded-lg border border-white/[0.06] pointer-events-none">
              Scroll to zoom · Drag to pan
            </div>
          )}

          {!lexer ? (
            <p className="text-[13px] text-[#7D7F94]">
              Write CYRA code and click Tokenize &amp; Generate DFA to construct its dynamic automaton.
            </p>
          ) : dfaSvg ? (
            <div
              className="dfa-svg-host w-full p-4"
              style={{
                transform: `translate(${dfaPan.x}px, ${dfaPan.y}px) scale(${dfaZoom})`,
                transformOrigin: 'center center',
                transition: isPanning ? 'none' : 'transform 120ms ease-out',
              }}
              dangerouslySetInnerHTML={{ __html: dfaSvg }}
            />
          ) : (
            <p className="text-[13px] text-[#7D7F94]">Rendering Graphviz DFA...</p>
          )}
        </div>

        {/* Active Step / Red Error Failure Reason Callout */}
        {currentStep && viewMode === 'progressive' && (
          currentStep.isError ? (
            <div className="p-3.5 rounded-xl bg-red-500/10 border border-red-500/30 flex flex-wrap items-start gap-2.5 text-xs text-red-200">
              <AlertTriangle className="w-4 h-4 text-red-400 shrink-0 mt-0.5" />
              <div className="space-y-1">
                <div>
                  <strong className="text-red-300">
                    Halted at State {currentStep.to} ({currentStep.errorCode}):
                  </strong>{' '}
                  {currentStep.errorMessage ?? currentStep.errorReason}{' '}
                  <span className="font-mono text-red-300/90">
                    (Line {currentStep.line}, Col {currentStep.column})
                  </span>
                </div>
                {currentStep.errorSuggestion && (
                  <div className="text-zinc-300">{currentStep.errorSuggestion}</div>
                )}
              </div>
            </div>
          ) : (
            <div className="px-3.5 py-2.5 rounded-xl bg-[#0A0B10]/85 border border-white/[0.07] text-[13px] text-zinc-300 flex flex-wrap items-center justify-between gap-2">
              <span>
                <span className="text-cyan-300 font-semibold">
                  Step {currentStep.step}:
                </span>{' '}
                {currentStep.action}
              </span>
              <span className="font-mono text-xs text-[#8E90A2]">
                Visible graph: {currentStep.visibleStateIds.length} / {programDFA.states.length} states
              </span>
            </div>
          )
        )}
      </section>

      {/* Dynamic Transition Table Card */}
      <section className="glass-card rounded-2xl p-5">
        <div className="flex items-center justify-between mb-3">
          <h3 className="text-base font-semibold text-white">
            {viewMode === 'progressive'
              ? 'Progressive DFA Transition Log'
              : 'Full Input DFA Transition Table'}
          </h3>
          <span className="px-2.5 py-0.5 rounded-full bg-white/[0.04] border border-white/[0.08] text-xs font-mono text-zinc-400">
            {visibleTransitions.length} transition(s)
          </span>
        </div>
        <div className="overflow-x-auto max-h-[340px] overflow-y-auto">
          <table className="w-full text-left border-collapse text-[13px]">
            <thead className="sticky top-0 bg-[#101119] border-b border-white/[0.08] text-[#8E90A2]">
              <tr>
                <th className="py-2.5 px-3 font-medium">Current State</th>
                <th className="py-2.5 px-3 font-medium">Input</th>
                <th className="py-2.5 px-3 font-medium">Next State</th>
                <th className="py-2.5 px-3 font-medium">Meaning</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-white/[0.06] font-mono">
              {visibleTransitions.length === 0 ? (
                <tr>
                  <td colSpan={4} className="py-4 px-3 text-zinc-500 font-sans">
                    Tokenize CYRA code to generate dynamic transition rows.
                  </td>
                </tr>
              ) : (
                visibleTransitions.map((rule) => {
                  const isActiveEdge =
                    viewMode === 'progressive' && currentStep?.edgeId === rule.id;
                  return (
                    <tr
                      key={rule.id}
                      className={
                        rule.isError
                          ? 'bg-red-500/15 text-red-200'
                          : isActiveEdge
                            ? 'bg-cyan-500/15 text-cyan-100'
                            : 'text-zinc-300'
                      }
                    >
                      <td className="py-2.5 px-3">{rule.from}</td>
                      <td className={`py-2.5 px-3 ${rule.isError ? 'text-red-300' : 'text-sky-300'}`}>
                        {rule.label}
                      </td>
                      <td className="py-2.5 px-3">{rule.to}</td>
                      <td className="py-2.5 px-3 font-sans">{rule.action}</td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </section>
    </>
  );
}
