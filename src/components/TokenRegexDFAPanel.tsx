import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Download,
  Maximize2,
  Minus,
  Pause,
  Play,
  Plus,
  RotateCcw,
  XCircle,
} from 'lucide-react';
import {
  ACCEPT_INNER_RADIUS,
  computeAutomatonLayout,
} from '../compiler/lexer/automatonLayout';
import type { LexerResult } from '../compiler/lexer/Lexer';
import {
  formatCodePoint,
  simulateMinDfa,
  type MinimizedDFA,
} from '../compiler/lexer/regexToDfa';
import {
  buildPerTokenDFAs,
  type DynamicTokenDFAEntry,
} from '../compiler/lexer/tokenDfaSpecs';
import { GlassDropdown, type GlassDropdownOption } from './GlassDropdown';

type InspectorTab = 'table' | 'pipeline';

function unescapeInput(raw: string): string {
  let out = '';
  for (let i = 0; i < raw.length; i++) {
    if (raw[i] === '\\' && i + 1 < raw.length) {
      const n = raw[i + 1];
      if (n === 'n') {
        out += '\n';
        i++;
        continue;
      }
      if (n === 't') {
        out += '\t';
        i++;
        continue;
      }
      if (n === 'r') {
        out += '\r';
        i++;
        continue;
      }
    }
    out += raw[i];
  }
  return out;
}

function escapeForDisplay(val: string): string {
  return val
    .replace(/\n/g, '\\n')
    .replace(/\r/g, '\\r')
    .replace(/\t/g, '\\t');
}

export interface DFASelectionRequest {
  kind: 'token' | 'error';
  lexeme: string;
  tokenType?: string;
  errorId?: string;
  nonce: number;
}

export function TokenRegexDFAPanel({
  lexer,
  selectionRequest,
}: {
  lexer: LexerResult | null;
  selectionRequest?: DFASelectionRequest | null;
}) {
  const entries: DynamicTokenDFAEntry[] = useMemo(
    () => (lexer ? buildPerTokenDFAs(lexer.tokens, lexer.errors) : []),
    [lexer]
  );

  const [selectedId, setSelectedId] = useState<string>('');
  const [rawInput, setRawInput] = useState<string>('');
  const [interpretEscapes, setInterpretEscapes] = useState<boolean>(false);
  /**
   * stepCursor:
   *  -1 = ready at start state q0
   *   0..steps.length-1 = currently showing transition `steps[stepCursor]`
   *   steps.length = finished (shows final ACCEPTED or REJECTED verdict)
   */
  const [stepCursor, setStepCursor] = useState<number>(-1);
  const [isPlaying, setIsPlaying] = useState<boolean>(false);
  const [speedMs, setSpeedMs] = useState<number>(480);
  const [inspectorTab, setInspectorTab] = useState<InspectorTab>('table');

  // Full DFA sequential multi-token playback state
  const [sequenceMode, setSequenceMode] = useState<boolean>(false);
  const [sequenceIndex, setSequenceIndex] = useState<number>(0);

  // Guard to avoid wiping out auto-play / jump-to-error triggered by selection changes
  const pendingActionRef = useRef<'none' | 'autoplay' | 'jump-end' | 'sequence'>('none');

  // Pan & zoom state
  const [zoom, setZoom] = useState<number>(1);
  const [pan, setPan] = useState<{ x: number; y: number }>({ x: 0, y: 0 });
  const [isPanning, setIsPanning] = useState<boolean>(false);
  const panStartRef = useRef<{ x: number; y: number }>({ x: 0, y: 0 });
  const viewportRef = useRef<HTMLDivElement | null>(null);
  const svgRef = useRef<SVGSVGElement | null>(null);

  const applySampleInput = useCallback((sample: string) => {
    const hasControl = /[\n\r\t]/.test(sample);
    if (hasControl) {
      setInterpretEscapes(true);
      setRawInput(escapeForDisplay(sample));
    } else {
      setInterpretEscapes(false);
      setRawInput(sample);
    }
  }, []);

  // When code is tokenized:
  //  - If lexical errors exist -> select first error & show red rejected state
  //  - Otherwise -> default to Full DFA (ready; clicking Full DFA plays every token sequentially)
  useEffect(() => {
    setSequenceMode(false);
    setSequenceIndex(0);

    if (entries.length === 0) {
      setIsPlaying(false);
      setStepCursor(-1);
      setSelectedId('');
      setRawInput('');
      return;
    }

    const firstError = entries.find((e) => e.kind === 'error');
    const fullEntry = entries.find((e) => e.kind === 'full');
    const target = firstError ?? fullEntry ?? entries[0];

    pendingActionRef.current = firstError ? 'jump-end' : 'none';
    setSelectedId(target.id);
    applySampleInput(target.lexeme);
  }, [entries, applySampleInput]);

  // Direct clicks from Token Table or Lexical Error Handler
  useEffect(() => {
    if (!selectionRequest || entries.length === 0) return;

    let target: DynamicTokenDFAEntry | undefined;
    if (selectionRequest.kind === 'error' && selectionRequest.errorId) {
      target = entries.find((e) => e.id === `err:${selectionRequest.errorId}`);
    } else if (selectionRequest.kind === 'token') {
      target = entries.find(
        (e) =>
          e.kind === 'token' &&
          e.lexeme === selectionRequest.lexeme &&
          (!selectionRequest.tokenType || e.tokenType === selectionRequest.tokenType)
      );
    }
    if (!target) return;

    setSequenceMode(false);
    pendingActionRef.current =
      target.kind === 'error' ? 'jump-end' : 'autoplay';
    setSelectedId(target.id);
    applySampleInput(target.lexeme);
  }, [selectionRequest, entries, applySampleInput]);

  const activeEntry = useMemo(
    () => entries.find((e) => e.id === selectedId) ?? entries[0] ?? null,
    [entries, selectedId]
  );

  const dfa = activeEntry?.dfa ?? null;
  const layout = useMemo(() => (dfa ? computeAutomatonLayout(dfa) : null), [dfa]);

  const effectiveInput = useMemo(
    () => (interpretEscapes ? unescapeInput(rawInput) : rawInput),
    [rawInput, interpretEscapes]
  );

  const simulation = useMemo(
    () => (dfa ? simulateMinDfa(dfa, effectiveInput) : null),
    [dfa, effectiveInput]
  );

  const totalSteps = simulation?.steps.length ?? 0;
  const maxCursor = totalSteps;

  // Apply pending action on selection/input update
  useEffect(() => {
    if (!simulation) return;
    const action = pendingActionRef.current;
    pendingActionRef.current = 'none';

    if (action === 'jump-end') {
      setIsPlaying(false);
      setStepCursor(simulation.steps.length);
    } else if (action === 'autoplay') {
      setStepCursor(0);
      setIsPlaying(simulation.steps.length > 0);
    } else if (action === 'sequence') {
      setStepCursor(0);
      setIsPlaying(true);
    } else {
      setIsPlaying(false);
      setStepCursor(-1);
    }
  }, [selectedId, effectiveInput, simulation]);

  const isLargeGraph = (layout?.nodes.length ?? 0) > 10;

  const fitToScreen = useCallback(() => {
    const vp = viewportRef.current;
    if (!vp || !layout) {
      setZoom(1);
      setPan({ x: 0, y: 0 });
      return;
    }
    const vw = vp.clientWidth - 48;
    const vh = vp.clientHeight - 48;
    if (vw <= 0 || vh <= 0) return;
    const scaleX = vw / layout.width;
    const scaleY = vh / layout.height;
    const nextZoom = Math.min(1.22, Math.max(0.32, Math.min(scaleX, scaleY)));
    setZoom(Number(nextZoom.toFixed(2)));
    setPan({ x: 0, y: 0 });
  }, [layout]);

  useEffect(() => {
    fitToScreen();
  }, [fitToScreen]);

  // Helper to jump into the next token in Full DFA sequential playback
  const advanceSequenceToken = useCallback(() => {
    if (!activeEntry || activeEntry.kind !== 'full') return false;
    const list = activeEntry.lexemes;
    const nextIdx = sequenceIndex + 1;
    if (nextIdx >= list.length) {
      setIsPlaying(false);
      setSequenceMode(false);
      return false;
    }
    const nextLex = list[nextIdx];
    setSequenceIndex(nextIdx);
    pendingActionRef.current = 'sequence';
    if (nextLex === effectiveInput) {
      pendingActionRef.current = 'none';
      setStepCursor(0);
      setIsPlaying(true);
    } else {
      applySampleInput(nextLex);
    }
    return true;
  }, [activeEntry, sequenceIndex, effectiveInput, applySampleInput]);

  // Auto-play timer (handles both single-token and Full-DFA multi-token sequence!)
  useEffect(() => {
    if (!isPlaying || !simulation) return;

    if (stepCursor >= maxCursor) {
      if (sequenceMode && activeEntry?.kind === 'full') {
        const hasMore = sequenceIndex + 1 < activeEntry.lexemes.length;
        if (hasMore) {
          // Pause briefly on the green ACCEPTED state so user sees each token complete
          const pauseTimer = setTimeout(() => {
            advanceSequenceToken();
          }, Math.max(380, speedMs));
          return () => clearTimeout(pauseTimer);
        }
        setSequenceMode(false);
      }
      setIsPlaying(false);
      return;
    }

    const timer = setTimeout(() => {
      setStepCursor((prev) => Math.min(maxCursor, prev + 1));
    }, speedMs);
    return () => clearTimeout(timer);
  }, [
    isPlaying,
    simulation,
    stepCursor,
    maxCursor,
    speedMs,
    sequenceMode,
    sequenceIndex,
    activeEntry,
    advanceSequenceToken,
  ]);

  // Mouse-wheel zoom
  useEffect(() => {
    const el = viewportRef.current;
    if (!el || !layout) return;
    const onWheel = (e: WheelEvent) => {
      e.preventDefault();
      const delta = e.deltaY < 0 ? 0.12 : -0.12;
      setZoom((z) => Math.min(3, Math.max(0.28, Number((z + delta).toFixed(2)))));
    };
    el.addEventListener('wheel', onWheel, { passive: false });
    return () => el.removeEventListener('wheel', onWheel);
  }, [layout]);

  const firstErrorEntry = useMemo(
    () => entries.find((e) => e.kind === 'error') ?? null,
    [entries]
  );
  const fullDfaEntry = useMemo(
    () => entries.find((e) => e.kind === 'full') ?? null,
    [entries]
  );
  const tokenEntryCount = useMemo(
    () => entries.filter((e) => e.kind === 'token').length,
    [entries]
  );
  const errorEntryCount = useMemo(
    () => entries.filter((e) => e.kind === 'error').length,
    [entries]
  );

  const dropdownOptions: GlassDropdownOption<string>[] = useMemo(
    () =>
      entries.map((entry) => ({
        value: entry.id,
        label: entry.label,
        subtitle: entry.kind === 'full' ? undefined : entry.subtitle,
        badge:
          entry.kind === 'error'
            ? 'ERROR'
            : entry.kind === 'full'
              ? 'FULL DFA'
              : `${entry.dfa.pipeline.minDfaStates} st`,
        accent:
          entry.kind === 'error'
            ? 'red'
            : entry.kind === 'full'
              ? 'purple'
              : 'emerald',
        icon:
          entry.kind === 'error' ? (
            <AlertTriangle className="w-4 h-4 text-red-400" />
          ) : undefined,
      })),
    [entries]
  );

  const startFullDfaSequence = useCallback(
    (entry: DynamicTokenDFAEntry) => {
      if (entry.lexemes.length === 0) return;
      const firstLex = entry.lexemes[0];
      setSequenceMode(true);
      setSequenceIndex(0);
      if (entry.id === selectedId && firstLex === effectiveInput) {
        pendingActionRef.current = 'none';
        setStepCursor(0);
        setIsPlaying(true);
      } else {
        pendingActionRef.current = 'sequence';
        setSelectedId(entry.id);
        applySampleInput(firstLex);
      }
    },
    [selectedId, effectiveInput, applySampleInput]
  );

  const handleSelectEntry = (nextId: string) => {
    const entry = entries.find((e) => e.id === nextId);
    if (!entry) return;

    if (entry.kind === 'full') {
      // Clicking Full DFA (button or dropdown) automates EVERY token in sequence!
      startFullDfaSequence(entry);
      return;
    }

    setSequenceMode(false);
    pendingActionRef.current = entry.kind === 'token' ? 'autoplay' : 'jump-end';

    if (entry.id === selectedId) {
      pendingActionRef.current = 'none';
      if (entry.kind === 'token') {
        setStepCursor(0);
        setIsPlaying(totalSteps > 0);
      } else {
        setIsPlaying(false);
        setStepCursor(maxCursor);
      }
      return;
    }
    setSelectedId(entry.id);
    applySampleInput(entry.lexeme);
  };

  if (!lexer) {
    return (
      <section className="glass-card rounded-2xl p-6 space-y-4">
        <div>
          <h3 className="text-base font-semibold text-white">DFA Visualizer</h3>
          <p className="text-[13px] text-[#8E90A2] mt-0.5">
            RE → NFA (Thompson) → DFA (subset construction) → Minimized DFA for every token in your code
          </p>
        </div>
        <div className="rounded-xl dfa-canvas-grid border border-white/[0.08] py-16 px-6 text-center space-y-2">
          <p className="text-sm font-medium text-zinc-200">
            No token DFAs generated yet
          </p>
          <p className="text-[13px] text-[#7D7F94] max-w-md mx-auto">
            Write CYRA code above and click{' '}
            <span className="text-[#C4BBFF] font-medium">Tokenize</span> to build a minimized DFA for every generated token, error state, and the Full DFA.
          </p>
        </div>
      </section>
    );
  }

  if (entries.length === 0 || !activeEntry || !dfa || !layout || !simulation) {
    return (
      <section className="glass-card rounded-2xl p-6 space-y-3">
        <h3 className="text-base font-semibold text-white">DFA Visualizer</h3>
        <div className="rounded-xl dfa-canvas-grid border border-white/[0.08] py-14 px-6 text-center">
          <p className="text-sm text-zinc-300">
            No tokens or lexical errors found — the input contains only whitespace or comments.
          </p>
        </div>
      </section>
    );
  }

  const isFinished = stepCursor >= maxCursor;
  const activeStep =
    stepCursor >= 0 && stepCursor < totalSteps
      ? simulation.steps[stepCursor]
      : null;

  const activeStateId =
    stepCursor < 0
      ? dfa.startState
      : activeStep
        ? activeStep.isError
          ? activeStep.fromState
          : activeStep.toState ?? activeStep.fromState
        : simulation.finalState;

  const activeEdgeId =
    activeStep && !activeStep.isError && activeStep.toState
      ? `${activeStep.fromState}->${activeStep.toState}`
      : null;

  const visitedStateIds = new Set<string>([dfa.startState]);
  const visitedEdgeIds = new Set<string>();
  const visitLimit = Math.min(stepCursor + 1, totalSteps);
  for (let i = 0; i < visitLimit; i++) {
    const s = simulation.steps[i];
    visitedStateIds.add(s.fromState);
    if (s.toState) {
      visitedStateIds.add(s.toState);
      if (!s.isError) {
        visitedEdgeIds.add(`${s.fromState}->${s.toState}`);
      }
    }
  }

  const isErrorHighlighted = Boolean(
    (activeStep && activeStep.isError) || (isFinished && !simulation.accepted)
  );
  const isAcceptHighlighted = isFinished && simulation.accepted;
  const isAnimating = stepCursor >= 0;

  const handlePlayPause = () => {
    if (isPlaying) {
      setIsPlaying(false);
      return;
    }
    if (activeEntry.kind === 'full') {
      // Pressing Play on Full DFA runs through ALL tokens starting from current or beginning
      if (sequenceMode && stepCursor < maxCursor) {
        setIsPlaying(true);
        return;
      }
      if (sequenceMode && sequenceIndex + 1 < activeEntry.lexemes.length) {
        advanceSequenceToken();
        return;
      }
      startFullDfaSequence(activeEntry);
      return;
    }
    if (stepCursor >= maxCursor) {
      setStepCursor(0);
    } else if (stepCursor < 0) {
      setStepCursor(totalSteps > 0 ? 0 : maxCursor);
    }
    setIsPlaying(true);
  };

  const handleStep = () => {
    setIsPlaying(false);
    if (stepCursor >= maxCursor && activeEntry.kind === 'full' && sequenceMode) {
      const nextIdx = sequenceIndex + 1;
      if (nextIdx < activeEntry.lexemes.length) {
        setSequenceIndex(nextIdx);
        pendingActionRef.current = 'none';
        applySampleInput(activeEntry.lexemes[nextIdx]);
        setStepCursor(0);
        return;
      }
    }
    setStepCursor((prev) => Math.min(maxCursor, prev + 1));
  };

  const handleStepBack = () => {
    setIsPlaying(false);
    setStepCursor((prev) => Math.max(-1, prev - 1));
  };

  const handleReset = () => {
    setIsPlaying(false);
    setStepCursor(-1);
    if (activeEntry.kind === 'full') {
      setSequenceMode(false);
      setSequenceIndex(0);
      applySampleInput(activeEntry.lexemes[0]);
    }
  };

  const handleExportSVG = () => {
    const el = svgRef.current;
    if (!el) return;
    const serialized = new XMLSerializer().serializeToString(el);
    const blob = new Blob([serialized], { type: 'image/svg+xml;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `cyra_${activeEntry.kind}_${activeEntry.id.replace(/[^a-z0-9_-]/gi, '_')}.svg`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const inputChars = Array.from(effectiveInput);

  return (
    <section className="glass-card rounded-2xl p-6 space-y-5">
      {/* Header */}
      <div className="space-y-1">
        <h3 className="text-lg font-semibold text-white tracking-tight">
          DFA Visualizer
        </h3>
        <p className="text-[13px] text-[#8E90A2]">
          RE → NFA (Thompson) → DFA (subset) → Minimized DFA for every generated token ({tokenEntryCount} unique
          {errorEntryCount > 0 ? `, ${errorEntryCount} error${errorEntryCount > 1 ? 's' : ''}` : ''})
        </p>
      </div>

      {/* Dynamic Token Dropdown + Quick Action Row */}
      <div className="flex flex-wrap items-center gap-3">
        <GlassDropdown
          ariaLabel="Select Generated Token or Full DFA"
          options={dropdownOptions}
          value={activeEntry.id}
          onChange={handleSelectEntry}
          menuWidthClass="w-80 sm:w-96"
        />

        {fullDfaEntry && (
          <button
            type="button"
            onClick={() => startFullDfaSequence(fullDfaEntry)}
            className={`px-4 py-2.5 rounded-xl text-[13px] font-medium cursor-pointer transition-all inline-flex items-center gap-1.5 ${
              activeEntry.id === 'FULL_DFA'
                ? 'glass-btn-purple text-white'
                : 'glass-btn-dark text-zinc-300'
            }`}
          >
            <Play className="w-3.5 h-3.5 fill-current" />
            <span>Play Full DFA</span>
          </button>
        )}

        {firstErrorEntry && (
          <button
            type="button"
            onClick={() => handleSelectEntry(firstErrorEntry.id)}
            className="px-4 py-2.5 rounded-xl text-[13px] font-medium cursor-pointer border bg-red-500/15 border-red-500/35 text-red-200 hover:bg-red-500/25 transition-colors inline-flex items-center gap-1.5"
          >
            <AlertTriangle className="w-3.5 h-3.5 text-red-400" />
            <span>
              Error{errorEntryCount > 1 ? ` (${errorEntryCount})` : ''}
            </span>
          </button>
        )}
      </div>

      {/* Regex Display on its own breathable row */}
      <div
        title={`/${activeEntry.regex}/`}
        className="px-4 py-2.5 rounded-xl bg-[#0A0B10]/90 border border-white/[0.08] font-mono text-[13px] text-[#D8D2FF] overflow-x-auto whitespace-nowrap"
      >
        <span className="text-[#7D7F94] mr-2.5 select-none">RE:</span>/{activeEntry.regex}/
      </div>

      {/* Explicit Lexical Error Banner */}
      {activeEntry.kind === 'error' && (
        <div className="p-4 rounded-xl bg-red-500/10 border border-red-500/30 flex items-start gap-3 text-[13px] text-red-200">
          <AlertTriangle className="w-4 h-4 text-red-400 shrink-0 mt-0.5" />
          <div className="space-y-1">
            <div>
              <strong className="text-red-300">
                {activeEntry.errorCode} · Lexical Error at Line {activeEntry.line}, Col {activeEntry.column}:
              </strong>{' '}
              {activeEntry.errorMessage}
            </div>
            {activeEntry.errorSuggestion && (
              <div className="text-zinc-300">{activeEntry.errorSuggestion}</div>
            )}
          </div>
        </div>
      )}

      {/* Lexeme Input + Playback Controls Card */}
      <div className="rounded-xl bg-[#0A0B10]/90 border border-white/[0.08] p-4 space-y-4">
        <div className="flex flex-wrap items-center gap-3">
          <div className="flex-1 min-w-[220px] flex items-center gap-2.5 px-3.5 py-2.5 rounded-xl bg-[#11121A] border border-white/[0.1] focus-within:border-[#8B7CFF]/60 transition-colors">
            <span className="text-xs font-mono text-[#7D7F94] shrink-0 select-none">
              lexeme:
            </span>
            <input
              type="text"
              value={rawInput}
              onChange={(e) => {
                setSequenceMode(false);
                setRawInput(e.target.value);
              }}
              placeholder="Enter lexeme to test..."
              aria-label="Lexeme input to animate"
              className="w-full bg-transparent outline-none font-mono text-[13.5px] text-white placeholder:text-zinc-600"
            />
          </div>

          <label className="inline-flex items-center gap-2 text-xs text-[#9A9BB0] cursor-pointer select-none px-1.5 py-1">
            <input
              type="checkbox"
              checked={interpretEscapes}
              onChange={(e) => setInterpretEscapes(e.target.checked)}
              className="accent-[#8B7CFF] cursor-pointer"
            />
            <span>Interpret \n \t</span>
          </label>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={handleReset}
              title="Reset to q0"
              disabled={stepCursor < 0 && !isPlaying && !sequenceMode}
              className="glass-btn-dark p-2.5 rounded-lg text-zinc-200 cursor-pointer disabled:opacity-35"
            >
              <RotateCcw className="w-3.5 h-3.5" />
            </button>
            <button
              type="button"
              onClick={handleStepBack}
              title="Previous character"
              disabled={stepCursor < 0}
              className="glass-btn-dark p-2.5 rounded-lg text-zinc-200 cursor-pointer disabled:opacity-35"
            >
              <ChevronLeft className="w-4 h-4" />
            </button>
            <button
              type="button"
              onClick={handlePlayPause}
              className="glass-btn-purple px-4 py-2.5 rounded-lg text-xs font-medium text-white flex items-center gap-1.5 cursor-pointer"
            >
              {isPlaying ? (
                <>
                  <Pause className="w-3.5 h-3.5" />
                  <span>Pause</span>
                </>
              ) : (
                <>
                  <Play className="w-3.5 h-3.5 fill-current" />
                  <span>{activeEntry.kind === 'full' ? 'Play All' : 'Play'}</span>
                </>
              )}
            </button>
            <button
              type="button"
              onClick={handleStep}
              title="Step one character"
              disabled={
                stepCursor >= maxCursor &&
                !(activeEntry.kind === 'full' && sequenceMode && sequenceIndex + 1 < activeEntry.lexemes.length)
              }
              className="glass-btn-dark px-3.5 py-2.5 rounded-lg text-xs font-medium text-zinc-200 flex items-center gap-1 cursor-pointer disabled:opacity-35"
            >
              <span>Step</span>
              <ChevronRight className="w-3.5 h-3.5" />
            </button>
            <button
              type="button"
              onClick={() =>
                setSpeedMs((s) => (s === 480 ? 240 : s === 240 ? 850 : 480))
              }
              title="Toggle animation speed"
              className="glass-btn-dark px-3 py-2.5 rounded-lg text-[11px] font-mono text-[#C4BBFF] cursor-pointer"
            >
              {speedMs === 240 ? '2×' : speedMs === 850 ? '0.5×' : '1×'}
            </button>
          </div>
        </div>

        {/* Character Tape + Sequence Progress + Verdict */}
        <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
          <div className="flex flex-wrap items-center gap-2">
            {activeEntry.kind === 'full' && (sequenceMode || isPlaying) && (
              <span className="px-2.5 py-1 rounded-md bg-[#8B7CFF]/15 border border-[#A79BFF]/35 font-mono text-xs text-[#D8D2FF] mr-1">
                Token {sequenceIndex + 1}/{activeEntry.lexemes.length}
              </span>
            )}
            {inputChars.length === 0 ? (
              <span className="text-xs font-mono text-[#7D7F94] px-2.5 py-1 rounded-md border border-dashed border-white/[0.12]">
                ε (empty input)
              </span>
            ) : (
              inputChars.map((ch, idx) => {
                const display = formatCodePoint(ch.codePointAt(0) ?? ch.charCodeAt(0));
                const step = simulation.steps[idx];
                const isCurrent = stepCursor === idx;
                const isPast = idx < stepCursor && step && !step.isError;
                const isRejectedHere =
                  step?.isError && (stepCursor === idx || isFinished);
                return (
                  <button
                    key={`${idx}-${display}`}
                    type="button"
                    onClick={() => {
                      if (idx < totalSteps) {
                        setIsPlaying(false);
                        setStepCursor(idx);
                      }
                    }}
                    className={`min-w-[30px] h-8 px-2 rounded-lg font-mono text-xs border transition-all cursor-pointer ${
                      isRejectedHere
                        ? 'bg-red-500/20 border-red-400 text-red-200 shadow-[0_0_12px_rgba(239,68,68,0.4)]'
                        : isCurrent
                          ? 'bg-[#8B7CFF]/30 border-[#C4B5FD] text-white shadow-[0_0_12px_rgba(139,124,255,0.45)]'
                          : isPast
                            ? 'bg-[#8B7CFF]/12 border-[#8B7CFF]/35 text-[#D8D2FF]'
                            : 'bg-white/[0.03] border-white/[0.08] text-[#8E90A2]'
                    }`}
                  >
                    {display}
                  </button>
                );
              })
            )}
          </div>

          <div className="flex items-center gap-2 text-xs font-mono">
            {isAcceptHighlighted ? (
              <span className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-emerald-500/15 border border-emerald-400/35 text-emerald-300 font-medium">
                <CheckCircle2 className="w-3.5 h-3.5" />
                ACCEPTED at {simulation.finalState}
              </span>
            ) : isErrorHighlighted ? (
              <span className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-red-500/15 border border-red-400/35 text-red-300 font-medium">
                <XCircle className="w-3.5 h-3.5" />
                REJECTED at {activeStateId}
              </span>
            ) : activeStep ? (
              <span className="px-3 py-1.5 rounded-full bg-[#8B7CFF]/15 border border-[#A79BFF]/35 text-[#D8D2FF]">
                Step {stepCursor + 1}/{totalSteps}: {activeStep.reason}
              </span>
            ) : (
              <span className="px-3 py-1.5 rounded-full bg-white/[0.04] border border-white/[0.08] text-[#8E90A2]">
                Ready at {dfa.startState}
              </span>
            )}
          </div>
        </div>

        {isErrorHighlighted && simulation.rejectionReason && (
          <div className="text-xs text-red-300/90 font-mono">
            Reason: {simulation.rejectionReason}
          </div>
        )}

        {/* Clickable Token Chips inside Full DFA */}
        {activeEntry.kind === 'full' && (
          <div className="flex flex-wrap items-center gap-2 pt-3 border-t border-white/[0.06] text-xs">
            <span className="text-[#7D7F94] mr-1">Tokens ({activeEntry.lexemes.length}):</span>
            {activeEntry.lexemes.map((lex, idx) => {
              const isCurrentSeq = sequenceMode && sequenceIndex === idx;
              return (
                <button
                  key={`lex-${idx}-${lex}`}
                  type="button"
                  onClick={() => {
                    setSequenceMode(true);
                    setSequenceIndex(idx);
                    if (lex === effectiveInput) {
                      pendingActionRef.current = 'none';
                      setStepCursor(0);
                      setIsPlaying(Array.from(lex).length > 0);
                    } else {
                      pendingActionRef.current = 'sequence';
                      applySampleInput(lex);
                    }
                  }}
                  className={`font-mono px-2.5 py-1 rounded-lg border cursor-pointer transition-all ${
                    isCurrentSeq
                      ? 'bg-cyan-500/20 border-cyan-400/50 text-cyan-200 font-medium'
                      : 'bg-[#8B7CFF]/[0.08] border-[#A79BFF]/20 text-[#D8D2FF] hover:bg-[#8B7CFF]/20'
                  }`}
                >
                  {escapeForDisplay(lex)}
                </button>
              );
            })}
          </div>
        )}
      </div>

      {/* Legend + Export */}
      <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
        <div className="flex flex-wrap items-center gap-5 text-[12.5px] text-[#8E90A2]">
          <span className="inline-flex items-center gap-2">
            <span className="w-2.5 h-2.5 rounded-full bg-[#A79BFF]" /> Start (q0)
          </span>
          <span className="inline-flex items-center gap-2">
            <span className="w-3 h-3 rounded-full border-2 border-[#A79BFF] ring-1 ring-[#A79BFF]/50 ring-offset-1 ring-offset-[#0A0B10]" />{' '}
            Accepting (◎)
          </span>
          <span className="inline-flex items-center gap-2">
            <span className="w-2.5 h-2.5 rounded-full bg-[#22D3EE]" /> Active Trace
          </span>
          <span className="inline-flex items-center gap-2">
            <span className="w-2.5 h-2.5 rounded-full bg-[#34D399]" /> Accepted
          </span>
          <span className="inline-flex items-center gap-2">
            <span className="w-2.5 h-2.5 rounded-full bg-[#EF4444]" /> Rejected
          </span>
        </div>

        <button
          type="button"
          onClick={handleExportSVG}
          className="glass-btn-dark flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs text-zinc-200 cursor-pointer"
        >
          <Download className="w-3.5 h-3.5 text-[#A79BFF]" />
          <span>Export SVG</span>
        </button>
      </div>

      {/* Spacious Textbook Circle Automaton SVG Viewport */}
      <div
        ref={viewportRef}
        onMouseDown={(e) => {
          setIsPanning(true);
          panStartRef.current = { x: e.clientX - pan.x, y: e.clientY - pan.y };
        }}
        onMouseMove={(e) => {
          if (!isPanning) return;
          setPan({
            x: e.clientX - panStartRef.current.x,
            y: e.clientY - panStartRef.current.y,
          });
        }}
        onMouseUp={() => setIsPanning(false)}
        onMouseLeave={() => setIsPanning(false)}
        className={`relative rounded-xl dfa-canvas-grid border border-white/[0.08] flex items-center justify-center overflow-hidden select-none cursor-grab active:cursor-grabbing ${
          isLargeGraph ? 'h-[560px]' : 'h-[450px]'
        }`}
      >
        <div
          onMouseDown={(e) => e.stopPropagation()}
          className="absolute top-4 right-4 z-10 flex items-center gap-1 p-1 rounded-xl bg-[#111118]/85 border border-white/10 backdrop-blur-md shadow-lg"
        >
          <button
            type="button"
            onClick={() => setZoom((z) => Math.max(0.28, Number((z - 0.16).toFixed(2))))}
            title="Zoom Out"
            className="p-1.5 rounded-lg hover:bg-white/[0.08] text-zinc-300 hover:text-white transition-colors cursor-pointer"
          >
            <Minus className="w-3.5 h-3.5" />
          </button>
          <span className="px-2 text-xs font-mono text-zinc-300 min-w-[46px] text-center">
            {Math.round(zoom * 100)}%
          </span>
          <button
            type="button"
            onClick={() => setZoom((z) => Math.min(3, Number((z + 0.16).toFixed(2))))}
            title="Zoom In"
            className="p-1.5 rounded-lg hover:bg-white/[0.08] text-zinc-300 hover:text-white transition-colors cursor-pointer"
          >
            <Plus className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            onClick={fitToScreen}
            title="Fit to Screen"
            className="p-1.5 rounded-lg hover:bg-white/[0.08] text-zinc-300 hover:text-white transition-colors cursor-pointer"
          >
            <Maximize2 className="w-3.5 h-3.5" />
          </button>
        </div>

        <div className="absolute bottom-4 left-4 z-10 text-[11px] font-mono text-[#7D7F94] bg-[#0A0B10]/85 px-3 py-1.5 rounded-lg border border-white/[0.06] pointer-events-none">
          Scroll to zoom · Drag to pan
        </div>

        <div
          style={{
            transform: `translate(${pan.x}px, ${pan.y}px) scale(${zoom})`,
            transformOrigin: 'center center',
            transition: isPanning ? 'none' : 'transform 140ms ease-out',
          }}
        >
          <svg
            ref={svgRef}
            width={layout.width}
            height={layout.height}
            viewBox={layout.viewBox}
            xmlns="http://www.w3.org/2000/svg"
            style={{
              fontFamily: "'JetBrains Mono', Consolas, monospace",
              overflow: 'visible',
            }}
          >
            <defs>
              <marker id="cyra-arrow-base" viewBox="0 0 10 10" refX="8.5" refY="5" markerWidth="7" markerHeight="7" orient="auto">
                <path d="M 0 1 L 9 5 L 0 9 z" fill="#7D7A9E" />
              </marker>
              <marker id="cyra-arrow-start" viewBox="0 0 10 10" refX="8.5" refY="5" markerWidth="7.5" markerHeight="7.5" orient="auto">
                <path d="M 0 1 L 9 5 L 0 9 z" fill="#A79BFF" />
              </marker>
              <marker id="cyra-arrow-visited" viewBox="0 0 10 10" refX="8.5" refY="5" markerWidth="7" markerHeight="7" orient="auto">
                <path d="M 0 1 L 9 5 L 0 9 z" fill="#A78BFA" />
              </marker>
              <marker id="cyra-arrow-active" viewBox="0 0 10 10" refX="8.5" refY="5" markerWidth="7.5" markerHeight="7.5" orient="auto">
                <path d="M 0 1 L 9 5 L 0 9 z" fill="#22D3EE" />
              </marker>
              <marker id="cyra-arrow-accept" viewBox="0 0 10 10" refX="8.5" refY="5" markerWidth="7" markerHeight="7" orient="auto">
                <path d="M 0 1 L 9 5 L 0 9 z" fill="#34D399" />
              </marker>
              <filter id="cyra-glow-cyan" x="-45%" y="-45%" width="190%" height="190%">
                <feGaussianBlur stdDeviation="4" result="blur" />
                <feMerge>
                  <feMergeNode in="blur" />
                  <feMergeNode in="SourceGraphic" />
                </feMerge>
              </filter>
              <filter id="cyra-glow-emerald" x="-45%" y="-45%" width="190%" height="190%">
                <feGaussianBlur stdDeviation="4.5" result="blur" />
                <feMerge>
                  <feMergeNode in="blur" />
                  <feMergeNode in="SourceGraphic" />
                </feMerge>
              </filter>
              <filter id="cyra-glow-red" x="-45%" y="-45%" width="190%" height="190%">
                <feGaussianBlur stdDeviation="4.5" result="blur" />
                <feMerge>
                  <feMergeNode in="blur" />
                  <feMergeNode in="SourceGraphic" />
                </feMerge>
              </filter>
            </defs>

            {/* Start arrow entering q0 */}
            <g>
              <line
                x1={layout.startArrow.x1}
                y1={layout.startArrow.y1}
                x2={layout.startArrow.x2}
                y2={layout.startArrow.y2}
                stroke="#A79BFF"
                strokeWidth={2.5}
                markerEnd="url(#cyra-arrow-start)"
              />
              <text
                x={layout.startArrow.x1 - 2}
                y={layout.startArrow.y1 - 9}
                textAnchor="start"
                fontSize={12}
                fill="#A79BFF"
                fontWeight={600}
              >
                start
              </text>
            </g>

            {/* Layer 1: Inactive / background edges (drawn underneath active edges) */}
            {layout.edges
              .filter((e) => e.id !== activeEdgeId && !visitedEdgeIds.has(e.id))
              .map((edge) => {
                const dim = isLargeGraph && isAnimating;
                const labelText = edge.transition.label;
                const pillW = Math.max(24, labelText.length * 7.6 + 14);
                const pillH = 20;
                return (
                  <g
                    key={edge.id}
                    opacity={dim ? 0.24 : 1}
                    style={{ transition: 'opacity 220ms ease' }}
                  >
                    <path
                      d={edge.d}
                      fill="none"
                      stroke="#6E6B8F"
                      strokeWidth={1.85}
                      markerEnd="url(#cyra-arrow-base)"
                    />
                    <rect
                      x={edge.labelX - pillW / 2}
                      y={edge.labelY - pillH / 2}
                      width={pillW}
                      height={pillH}
                      rx={6}
                      fill="#0D0E16"
                      stroke="rgba(139, 124, 255, 0.22)"
                      strokeWidth={1}
                    />
                    <text
                      x={edge.labelX}
                      y={edge.labelY + 4}
                      textAnchor="middle"
                      fontSize={11.5}
                      fontWeight={500}
                      fill="#D2CFE6"
                    >
                      {labelText}
                    </text>
                  </g>
                );
              })}

            {/* Layer 2: Visited & Active edges drawn crisply ON TOP */}
            {layout.edges
              .filter((e) => e.id === activeEdgeId || visitedEdgeIds.has(e.id))
              .map((edge) => {
                const isActive = edge.id === activeEdgeId;
                let stroke = '#A78BFA';
                let strokeWidth = 2.6;
                let markerEnd = 'url(#cyra-arrow-visited)';
                let labelColor = '#EDE9FE';
                let pillBorder = 'rgba(167, 139, 250, 0.55)';
                let pillBg = '#141226';
                let filterAttr: string | undefined;

                if (isActive) {
                  stroke = '#22D3EE';
                  strokeWidth = 3.4;
                  markerEnd = 'url(#cyra-arrow-active)';
                  labelColor = '#CFFAFE';
                  pillBorder = '#22D3EE';
                  pillBg = '#082F49';
                  filterAttr = 'url(#cyra-glow-cyan)';
                } else if (isAcceptHighlighted) {
                  stroke = '#34D399';
                  strokeWidth = 2.8;
                  markerEnd = 'url(#cyra-arrow-accept)';
                  labelColor = '#D1FAE5';
                  pillBorder = 'rgba(52, 211, 153, 0.55)';
                  pillBg = '#052E16';
                }

                const labelText = edge.transition.label;
                const pillW = Math.max(24, labelText.length * 7.8 + 15);
                const pillH = 21;

                return (
                  <g key={edge.id}>
                    <path
                      d={edge.d}
                      fill="none"
                      stroke={stroke}
                      strokeWidth={strokeWidth}
                      markerEnd={markerEnd}
                      filter={filterAttr}
                      style={{ transition: 'stroke 200ms ease, stroke-width 200ms ease' }}
                    />
                    <rect
                      x={edge.labelX - pillW / 2}
                      y={edge.labelY - pillH / 2}
                      width={pillW}
                      height={pillH}
                      rx={6}
                      fill={pillBg}
                      stroke={pillBorder}
                      strokeWidth={1.3}
                    />
                    <text
                      x={edge.labelX}
                      y={edge.labelY + 4}
                      textAnchor="middle"
                      fontSize={12}
                      fontWeight={600}
                      fill={labelColor}
                    >
                      {labelText}
                    </text>
                  </g>
                );
              })}

            {/* States */}
            {layout.nodes.map((node) => {
              const id = node.state.id;
              const isCurrent = id === activeStateId;
              const isVisited = visitedStateIds.has(id);
              const isAccept = node.state.isAccepting;
              const dim = isLargeGraph && isAnimating && !isCurrent && !isVisited;

              let fill = '#161527';
              let stroke = isAccept ? '#A79BFF' : '#6F6A9A';
              let strokeWidth = isAccept ? 2.2 : 1.9;
              let textColor = '#E8E6F7';
              let filterAttr: string | undefined;

              if (isCurrent && isErrorHighlighted) {
                fill = '#450A0A';
                stroke = '#EF4444';
                strokeWidth = 3;
                textColor = '#FEE2E2';
                filterAttr = 'url(#cyra-glow-red)';
              } else if (isCurrent && isAcceptHighlighted) {
                fill = '#064E3B';
                stroke = '#34D399';
                strokeWidth = 3;
                textColor = '#ECFDF5';
                filterAttr = 'url(#cyra-glow-emerald)';
              } else if (isCurrent && isAnimating) {
                fill = '#15304A';
                stroke = '#22D3EE';
                strokeWidth = 3;
                textColor = '#ECFEFF';
                filterAttr = 'url(#cyra-glow-cyan)';
              } else if (isVisited && isAnimating) {
                fill = isAccept && isAcceptHighlighted ? '#064E3B' : '#26214D';
                stroke = isAccept && isAcceptHighlighted ? '#34D399' : '#A78BFA';
                strokeWidth = 2.4;
                textColor = '#F5F3FF';
              } else if (node.state.isStart) {
                fill = '#211D42';
                stroke = '#A79BFF';
                strokeWidth = 2.3;
              }

              return (
                <g
                  key={id}
                  opacity={dim ? 0.3 : 1}
                  style={{ transition: 'opacity 220ms ease' }}
                >
                  {isCurrent && isAnimating && (
                    <circle
                      cx={node.x}
                      cy={node.y}
                      r={node.r + 7}
                      fill="none"
                      stroke={
                        isErrorHighlighted
                          ? '#EF4444'
                          : isAcceptHighlighted
                            ? '#34D399'
                            : '#22D3EE'
                      }
                      strokeOpacity={0.42}
                      strokeWidth={2.2}
                      strokeDasharray="4 4"
                    />
                  )}
                  <circle
                    cx={node.x}
                    cy={node.y}
                    r={node.r}
                    fill={fill}
                    stroke={stroke}
                    strokeWidth={strokeWidth}
                    filter={filterAttr}
                  />
                  {isAccept && (
                    <circle
                      cx={node.x}
                      cy={node.y}
                      r={ACCEPT_INNER_RADIUS}
                      fill="none"
                      stroke={stroke}
                      strokeWidth={1.7}
                    />
                  )}
                  <text
                    x={node.x}
                    y={node.y + 4.5}
                    textAnchor="middle"
                    fontSize={13}
                    fontWeight={600}
                    fill={textColor}
                  >
                    {id}
                  </text>
                </g>
              );
            })}
          </svg>
        </div>
      </div>

      {/* Transition Table / Pipeline Breakdown Tabs */}
      <div className="space-y-3 pt-1">
        <div className="flex items-center gap-2 border-b border-white/[0.07] pb-2.5">
          <button
            type="button"
            onClick={() => setInspectorTab('table')}
            className={`px-3.5 py-1.5 rounded-lg text-xs font-medium cursor-pointer transition-colors ${
              inspectorTab === 'table'
                ? 'bg-[#8B7CFF]/20 text-white border border-[#A79BFF]/35'
                : 'text-[#8E90A2] hover:text-white'
            }`}
          >
            Transition Table δ(q, a)
          </button>
          <button
            type="button"
            onClick={() => setInspectorTab('pipeline')}
            className={`px-3.5 py-1.5 rounded-lg text-xs font-medium cursor-pointer transition-colors ${
              inspectorTab === 'pipeline'
                ? 'bg-[#8B7CFF]/20 text-white border border-[#A79BFF]/35'
                : 'text-[#8E90A2] hover:text-white'
            }`}
          >
            Pipeline Breakdown (RE → NFA → DFA → Min)
          </button>
        </div>

        {inspectorTab === 'table' ? (
          <TransitionTable
            dfa={dfa}
            activeFrom={activeStep?.fromState ?? null}
            activeSymId={activeStep?.symbolId ?? null}
          />
        ) : (
          <PipelineBreakdown dfa={dfa} />
        )}
      </div>
    </section>
  );
}

function TransitionTable({
  dfa,
  activeFrom,
  activeSymId,
}: {
  dfa: MinimizedDFA;
  activeFrom: string | null;
  activeSymId: number | null;
}) {
  return (
    <div className="overflow-x-auto max-h-[320px] overflow-y-auto">
      <table className="w-full text-left border-collapse text-[12.5px] font-mono">
        <thead className="sticky top-0 bg-[#101119] border-b border-white/[0.08] text-[#8E90A2]">
          <tr>
            <th className="py-2.5 px-3 font-medium">State</th>
            {dfa.alphabet.map((sym) => (
              <th key={sym.id} className="py-2.5 px-3 font-medium whitespace-nowrap">
                {sym.label}
              </th>
            ))}
          </tr>
        </thead>
        <tbody className="divide-y divide-white/[0.06]">
          {dfa.states.map((s) => (
            <tr key={s.id} className="hover:bg-white/[0.02]">
              <td className="py-2 px-3 text-white font-semibold whitespace-nowrap">
                {s.isStart ? '→ ' : ''}
                {s.id}
                {s.isAccepting ? ' ◎' : ''}
              </td>
              {dfa.alphabet.map((sym) => {
                const target = dfa.delta[s.id]?.[sym.id];
                const isCellActive =
                  activeFrom === s.id && activeSymId === sym.id;
                return (
                  <td
                    key={sym.id}
                    className={`py-2 px-3 whitespace-nowrap ${
                      isCellActive
                        ? 'bg-cyan-500/20 text-cyan-200 font-semibold'
                        : target
                          ? 'text-[#C4BBFF]'
                          : 'text-zinc-600'
                    }`}
                  >
                    {target ?? '—'}
                  </td>
                );
              })}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

function PipelineBreakdown({ dfa }: { dfa: MinimizedDFA }) {
  const { pipeline } = dfa;
  return (
    <div className="space-y-4">
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
        <div className="rounded-xl bg-[#0A0B10]/85 border border-white/[0.07] p-3.5">
          <div className="text-[#8E90A2] font-medium mb-1">1. Thompson NFA</div>
          <div className="text-lg font-semibold text-white tabular-nums">
            {pipeline.nfaStates} states
          </div>
          <div className="font-mono text-[#7D7F94] mt-0.5">
            {pipeline.nfaTransitions} transitions (incl. ε)
          </div>
        </div>
        <div className="rounded-xl bg-[#0A0B10]/85 border border-white/[0.07] p-3.5">
          <div className="text-[#8E90A2] font-medium mb-1">2. Subset DFA</div>
          <div className="text-lg font-semibold text-white tabular-nums">
            {pipeline.rawDfaStates} states
          </div>
          <div className="font-mono text-[#7D7F94] mt-0.5">
            {pipeline.rawDfaTransitions} transitions (deterministic)
          </div>
        </div>
        <div className="rounded-xl bg-[#0A0B10]/85 border border-[#8B7CFF]/35 p-3.5">
          <div className="text-[#C4BBFF] font-medium mb-1">3. Minimized DFA</div>
          <div className="text-lg font-semibold text-white tabular-nums">
            {pipeline.minDfaStates} states
          </div>
          <div className="font-mono text-[#A79BFF] mt-0.5">
            {pipeline.minDfaTransitions} transitions (minimal)
          </div>
        </div>
      </div>

      <div className="overflow-x-auto max-h-[260px] overflow-y-auto">
        <table className="w-full text-left border-collapse text-[12px] font-mono">
          <thead className="sticky top-0 bg-[#101119] border-b border-white/[0.08] text-[#8E90A2]">
            <tr>
              <th className="py-2 px-3 font-medium">Min State</th>
              <th className="py-2 px-3 font-medium">Role</th>
              <th className="py-2 px-3 font-medium">Merged Raw DFA States</th>
              <th className="py-2 px-3 font-medium">Underlying NFA Subset</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-white/[0.06] text-zinc-300">
            {dfa.states.map((s) => (
              <tr key={s.id}>
                <td className="py-2 px-3 text-white font-semibold">{s.id}</td>
                <td className="py-2 px-3 text-[#C4BBFF]">
                  {s.isStart && s.isAccepting
                    ? 'Start / Accept'
                    : s.isStart
                      ? 'Start'
                      : s.isAccepting
                        ? 'Accept'
                        : 'Normal'}
                </td>
                <td className="py-2 px-3">
                  {'{'}
                  {s.mergedFrom.map((id) => `D${id}`).join(', ')}
                  {'}'}
                </td>
                <td className="py-2 px-3 text-[#8E90A2]">
                  {'{'}
                  {s.nfaStates.slice(0, 12).join(', ')}
                  {s.nfaStates.length > 12 ? `, +${s.nfaStates.length - 12}` : ''}
                  {'}'}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
