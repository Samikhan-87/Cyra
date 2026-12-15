import { useEffect, useMemo, useRef, useState } from 'react';
import { instance } from '@viz-js/viz';
import {
  Download,
  GitBranch,
  Maximize2,
  Play,
  Table2,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import {
  CYRA_DFA_STATES,
  CYRA_DFA_TRANSITIONS,
  generateDFADot,
} from '../../compiler/lexer/DFA';
import type { LexerResult } from '../../compiler/lexer/Lexer';

interface DFAGraphPanelProps {
  lexer: LexerResult;
  highlightedState?: string | null;
}

export function DFAGraphPanel({ lexer, highlightedState }: DFAGraphPanelProps) {
  const [mode, setMode] = useState<'complete' | 'execution'>('execution');
  const [selectedState, setSelectedState] = useState<string | null>(highlightedState ?? null);
  const [svgOutput, setSvgOutput] = useState<string>('');
  const [renderError, setRenderError] = useState<string | null>(null);
  const [isRendering, setIsRendering] = useState(false);
  const [zoom, setZoom] = useState(1);
  const [pan, setPan] = useState({ x: 0, y: 0 });
  const [isDragging, setIsDragging] = useState(false);
  const [subDrawer, setSubDrawer] = useState<'trace' | 'table' | 'none'>('trace');
  const dragStart = useRef({ x: 0, y: 0 });

  useEffect(() => {
    if (highlightedState) {
      setSelectedState(highlightedState);
    }
  }, [highlightedState]);

  const dotSource = useMemo(() => {
    return generateDFADot({
      mode,
      traversedStates: lexer.traversedStates,
      traversedEdges: lexer.traversedEdges,
      errorStates: lexer.errorStates,
      selectedState,
    });
  }, [mode, lexer.traversedStates, lexer.traversedEdges, lexer.errorStates, selectedState]);

  useEffect(() => {
    let cancelled = false;
    setIsRendering(true);
    setRenderError(null);

    instance()
      .then((viz) => {
        if (cancelled) return;
        const svg = viz.renderString(dotSource, { format: 'svg' });
        setSvgOutput(svg);
        setIsRendering(false);
      })
      .catch((err) => {
        if (cancelled) return;
        setRenderError(err instanceof Error ? err.message : String(err));
        setIsRendering(false);
      });

    return () => {
      cancelled = true;
    };
  }, [dotSource]);

  const handleFit = () => {
    setZoom(1);
    setPan({ x: 0, y: 0 });
  };

  const handleExportSVG = () => {
    if (!svgOutput) return;
    const blob = new Blob([svgOutput], { type: 'image/svg+xml;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `cyra_dfa_${mode}.svg`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const selectedStateInfo = CYRA_DFA_STATES.find((s) => s.id === selectedState);

  return (
    <div className="flex flex-col h-full bg-[#0B1020]">
      {/* DFA Controls Bar */}
      <div className="flex flex-wrap items-center justify-between gap-2 px-3 py-2 bg-[#0E1525] border-b border-white/[0.08] shrink-0">
        <div className="flex items-center gap-1.5">
          <button
            onClick={() => setMode('execution')}
            className={`flex items-center gap-1.5 px-2.5 py-1 rounded text-xs font-medium transition-colors cursor-pointer ${
              mode === 'execution'
                ? 'bg-[#8B7CFF]/20 text-[#C4BBFF] border border-[#8B7CFF]/50'
                : 'ide-glass-btn text-slate-300'
            }`}
          >
            <Play className="w-3 h-3" />
            <span>Program Execution Path</span>
          </button>
          <button
            onClick={() => setMode('complete')}
            className={`flex items-center gap-1.5 px-2.5 py-1 rounded text-xs font-medium transition-colors cursor-pointer ${
              mode === 'complete'
                ? 'bg-[#38BDF8]/20 text-[#BAE6FD] border border-[#38BDF8]/50'
                : 'ide-glass-btn text-slate-300'
            }`}
          >
            <GitBranch className="w-3 h-3" />
            <span>Complete DFA ({CYRA_DFA_STATES.length} states)</span>
          </button>
        </div>

        <div className="flex items-center gap-1.5">
          <button
            onClick={() => setZoom((z) => Math.min(2.5, Number((z + 0.2).toFixed(2))))}
            title="Zoom In"
            className="ide-glass-btn p-1.5 rounded text-slate-300 cursor-pointer"
          >
            <ZoomIn className="w-3.5 h-3.5" />
          </button>
          <span className="text-[11px] font-mono text-slate-400 w-10 text-center">
            {Math.round(zoom * 100)}%
          </span>
          <button
            onClick={() => setZoom((z) => Math.max(0.4, Number((z - 0.2).toFixed(2))))}
            title="Zoom Out"
            className="ide-glass-btn p-1.5 rounded text-slate-300 cursor-pointer"
          >
            <ZoomOut className="w-3.5 h-3.5" />
          </button>
          <button
            onClick={handleFit}
            title="Fit to Screen"
            className="ide-glass-btn p-1.5 rounded text-slate-300 cursor-pointer"
          >
            <Maximize2 className="w-3.5 h-3.5" />
          </button>
          <button
            onClick={handleExportSVG}
            title="Export DFA as SVG"
            className="ide-glass-btn flex items-center gap-1 px-2 py-1 rounded text-xs text-slate-200 cursor-pointer"
          >
            <Download className="w-3.5 h-3.5 text-[#38BDF8]" />
            <span>SVG</span>
          </button>
        </div>
      </div>

      {/* State Quick Inspector Strip */}
      <div className="flex items-center justify-between gap-2 px-3 py-1.5 bg-[#111827]/70 border-b border-white/[0.06] text-[11px] shrink-0 overflow-x-auto">
        <div className="flex items-center gap-2 shrink-0">
          <span className="inline-flex items-center gap-1 text-slate-400">
            <span className="w-2 h-2 rounded-full bg-[#8B7CFF]" /> Start
          </span>
          <span className="inline-flex items-center gap-1 text-slate-400">
            <span className="w-2 h-2 rounded-full bg-[#22C55E]" /> Accepting
          </span>
          <span className="inline-flex items-center gap-1 text-slate-400">
            <span className="w-2 h-2 rounded-full bg-[#38BDF8]" /> Traversed
          </span>
          <span className="inline-flex items-center gap-1 text-slate-400">
            <span className="w-2 h-2 rounded-full bg-[#EF4444]" /> Error (qERR)
          </span>
        </div>

        <div className="flex items-center gap-1.5">
          <span className="text-slate-500">Inspect State:</span>
          <select
            value={selectedState ?? ''}
            onChange={(e) => setSelectedState(e.target.value || null)}
            className="bg-[#0B1020] border border-white/[0.08] rounded px-1.5 py-0.5 font-mono text-[11px] text-slate-200"
          >
            <option value="">None</option>
            {CYRA_DFA_STATES.map((s) => (
              <option key={s.id} value={s.id}>
                {s.id} {s.isAccepting ? '(Accepting)' : s.isError ? '(Error)' : ''}
              </option>
            ))}
          </select>
        </div>
      </div>

      {selectedStateInfo && (
        <div className="px-3 py-1.5 bg-[#8B7CFF]/10 border-b border-[#8B7CFF]/25 text-xs flex items-center justify-between shrink-0">
          <div>
            <span className="font-mono font-semibold text-[#C4BBFF] mr-2">
              {selectedStateInfo.id}
            </span>
            <span className="text-slate-300">{selectedStateInfo.description}</span>
          </div>
          <span className="font-mono text-[10px] px-1.5 py-0.5 rounded bg-black/30 text-slate-300">
            {selectedStateInfo.isAccepting
              ? 'ACCEPTING (Double Circle)'
              : selectedStateInfo.isError
                ? 'ERROR TRAP'
                : 'INTERMEDIATE'}
          </span>
        </div>
      )}

      {/* Graphviz SVG Canvas */}
      <div
        className="relative flex-1 min-h-0 overflow-hidden bg-[#0B1020] cursor-grab active:cursor-grabbing select-none"
        onMouseDown={(e) => {
          setIsDragging(true);
          dragStart.current = { x: e.clientX - pan.x, y: e.clientY - pan.y };
        }}
        onMouseMove={(e) => {
          if (!isDragging) return;
          setPan({ x: e.clientX - dragStart.current.x, y: e.clientY - dragStart.current.y });
        }}
        onMouseUp={() => setIsDragging(false)}
        onMouseLeave={() => setIsDragging(false)}
      >
        {isRendering && (
          <div className="absolute inset-0 flex items-center justify-center bg-[#0B1020]/70 z-10 text-xs font-mono text-[#38BDF8]">
            Rendering Graphviz DFA...
          </div>
        )}
        {renderError && (
          <div className="p-4 text-xs font-mono text-red-400">
            Graphviz Error: {renderError}
          </div>
        )}
        <div
          className="dfa-svg-host w-full h-full flex items-center justify-center p-4"
          style={{
            transform: `translate(${pan.x}px, ${pan.y}px) scale(${zoom})`,
            transformOrigin: 'center center',
            transition: isDragging ? 'none' : 'transform 120ms ease-out',
          }}
          dangerouslySetInnerHTML={{ __html: svgOutput }}
        />
      </div>

      {/* Bottom DFA Trace / Transition Table Drawer */}
      <div className="border-t border-white/[0.08] bg-[#0E1525] shrink-0">
        <div className="flex items-center justify-between px-3 py-1.5 border-b border-white/[0.06]">
          <div className="flex items-center gap-2">
            <button
              onClick={() => setSubDrawer(subDrawer === 'trace' ? 'none' : 'trace')}
              className={`px-2 py-0.5 rounded text-[11px] font-medium cursor-pointer ${
                subDrawer === 'trace'
                  ? 'bg-[#8B7CFF]/20 text-white'
                  : 'text-slate-400 hover:text-slate-200'
              }`}
            >
              Execution Trace ({lexer.dfaTrace.length})
            </button>
            <button
              onClick={() => setSubDrawer(subDrawer === 'table' ? 'none' : 'table')}
              className={`flex items-center gap-1 px-2 py-0.5 rounded text-[11px] font-medium cursor-pointer ${
                subDrawer === 'table'
                  ? 'bg-[#38BDF8]/20 text-white'
                  : 'text-slate-400 hover:text-slate-200'
              }`}
            >
              <Table2 className="w-3 h-3" />
              <span>Formal Transition Table ({CYRA_DFA_TRANSITIONS.length})</span>
            </button>
          </div>
          <span className="text-[11px] font-mono text-slate-500">
            Traversed: {lexer.traversedStates.size} states / {lexer.traversedEdges.size} edges
          </span>
        </div>

        {subDrawer === 'trace' && (
          <div className="max-h-40 overflow-auto">
            <table className="w-full text-left font-mono text-[11px] border-collapse">
              <thead className="sticky top-0 bg-[#111827] text-slate-400">
                <tr>
                  <th className="py-1 px-2.5">Step</th>
                  <th className="py-1 px-2.5">Transition</th>
                  <th className="py-1 px-2.5">Input</th>
                  <th className="py-1 px-2.5">Lexeme</th>
                  <th className="py-1 px-2.5">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-white/[0.04]">
                {lexer.dfaTrace.map((t) => (
                  <tr
                    key={t.step}
                    onClick={() => setSelectedState(t.toState)}
                    className={`cursor-pointer ${
                      t.isError ? 'bg-red-500/10 text-red-300' : 'hover:bg-white/[0.03] text-slate-300'
                    }`}
                  >
                    <td className="py-1 px-2.5 text-slate-500">{t.step}</td>
                    <td className="py-1 px-2.5 text-[#38BDF8]">
                      {t.fromState} → {t.toState}
                    </td>
                    <td className="py-1 px-2.5">{t.input}</td>
                    <td className="py-1 px-2.5 font-semibold">{t.lexeme}</td>
                    <td className="py-1 px-2.5 text-slate-400">{t.action}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}

        {subDrawer === 'table' && (
          <div className="max-h-40 overflow-auto">
            <table className="w-full text-left font-mono text-[11px] border-collapse">
              <thead className="sticky top-0 bg-[#111827] text-slate-400">
                <tr>
                  <th className="py-1 px-2.5">Current State</th>
                  <th className="py-1 px-2.5">Input</th>
                  <th className="py-1 px-2.5">Next State</th>
                  <th className="py-1 px-2.5">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-white/[0.04]">
                {CYRA_DFA_TRANSITIONS.map((rule) => {
                  const hit = lexer.traversedEdges.has(rule.id);
                  return (
                    <tr
                      key={rule.id}
                      className={hit ? 'bg-[#38BDF8]/10 text-slate-100' : 'text-slate-400'}
                    >
                      <td className="py-1 px-2.5">{rule.from}</td>
                      <td className="py-1 px-2.5 text-[#A79BFF]">{rule.label}</td>
                      <td className="py-1 px-2.5 text-[#38BDF8]">{rule.to}</td>
                      <td className="py-1 px-2.5">{rule.action}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}
