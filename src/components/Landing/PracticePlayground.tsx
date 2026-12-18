import { useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  ArrowUpRight,
  CheckCircle2,
  Play,
  RotateCcw,
  Terminal,
} from 'lucide-react';
import {
  CYRA_OPERATOR_SPECS,
  CYRA_RESERVED_WORD_SPECS,
} from '../../compiler/lexer/TokenTypes';
import { CyraCompiler, type CompilationResult } from '../../compiler/pipeline/Compiler';
import { highlightCyraCode } from '../../utils/highlightCyra';

interface PracticePreset {
  id: string;
  label: string;
  code: string;
}

const PRACTICE_PRESETS: PracticePreset[] = [
  {
    id: 'hello',
    label: 'Hello World',
    code: `module Hello {
    define text msg = "Welcome to CYRA";
    emit(msg);
}`,
  },
  {
    id: 'arithmetic',
    label: 'Arithmetic',
    code: `module Calc {
    define num a = 12;
    define num b = 4;
    emit(a boost b amp 2);
}`,
  },
  {
    id: 'guard',
    label: 'Guard / Fallback',
    code: `module Access {
    define num score = 82;
    guard (score atleast 50) {
        emit("Granted");
    }
    fallback {
        emit("Denied");
    }
}`,
  },
  {
    id: 'cycle',
    label: 'Cycle Loop',
    code: `module Counter {
    define num i = 1;
    cycle (i atmost 4) {
        emit(i);
        i = i boost 1;
    }
}`,
  },
  {
    id: 'lex-error',
    label: 'Lexical Error',
    code: `module Bad {
    define num x = 10 + 5;
    emit(x);
}`,
  },
];

type PlaygroundTab = 'output' | 'tokens' | 'used' | 'errors';

interface PracticePlaygroundProps {
  onOpenInStudio: (code: string, targetPhase?: 'lexical' | 'syntax') => void;
}

export function PracticePlayground({ onOpenInStudio }: PracticePlaygroundProps) {
  const [selectedPresetId, setSelectedPresetId] = useState<string>(PRACTICE_PRESETS[2].id);
  const [code, setCode] = useState<string>(PRACTICE_PRESETS[2].code);
  const [result, setResult] = useState<CompilationResult | null>(null);
  const [activeTab, setActiveTab] = useState<PlaygroundTab>('output');
  const gutterRef = useRef<HTMLDivElement | null>(null);
  const highlightRef = useRef<HTMLPreElement | null>(null);
  const textareaRef = useRef<HTMLTextAreaElement | null>(null);

  const highlightedCode = useMemo(
    () => highlightCyraCode(code, { forEditor: true }),
    [code]
  );

  const lineNumbers = useMemo(() => {
    const count = Math.max(1, code.split('\n').length);
    return Array.from({ length: count }, (_, i) => i + 1);
  }, [code]);

  const handleCompile = (nextCode = code) => {
    if (!nextCode.trim()) {
      setResult(null);
      return;
    }
    const res = CyraCompiler.compile(nextCode, true);
    setResult(res);
    if (res.diagnostics.length > 0 && activeTab === 'output') {
      setActiveTab('errors');
    } else if (res.diagnostics.length === 0 && activeTab === 'errors') {
      setActiveTab('output');
    }
  };

  const handleSelectPreset = (preset: PracticePreset) => {
    setSelectedPresetId(preset.id);
    setCode(preset.code);
    setResult(null);
    setActiveTab('output');
  };

  const handleReset = () => {
    const found =
      PRACTICE_PRESETS.find((p) => p.id === selectedPresetId) ?? PRACTICE_PRESETS[0];
    setCode(found.code);
    setResult(null);
    setActiveTab('output');
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === 'Tab') {
      e.preventDefault();
      const target = e.currentTarget;
      const start = target.selectionStart;
      const end = target.selectionEnd;
      const updated = `${code.slice(0, start)}    ${code.slice(end)}`;
      setCode(updated);
      requestAnimationFrame(() => {
        if (textareaRef.current) {
          textareaRef.current.selectionStart = start + 4;
          textareaRef.current.selectionEnd = start + 4;
        }
      });
    }
  };

  const usedItems = useMemo(() => {
    const tokens = result?.lexer.tokens ?? [];
    const lineMap = new Map<string, Set<number>>();
    for (const tok of tokens) {
      let set = lineMap.get(tok.lexeme);
      if (!set) {
        set = new Set<number>();
        lineMap.set(tok.lexeme, set);
      }
      set.add(tok.line);
    }

    const reserved = CYRA_RESERVED_WORD_SPECS.filter((r) => lineMap.has(r.word)).map((r) => ({
      lexeme: r.word,
      kind: r.tokenType,
      cpp: r.cppEquivalent,
      lines: Array.from(lineMap.get(r.word)!),
    }));

    const operators = CYRA_OPERATOR_SPECS.filter((o) => lineMap.has(o.operator)).map((o) => ({
      lexeme: o.operator,
      kind: o.category,
      cpp: o.cppSymbol,
      lines: Array.from(lineMap.get(o.operator)!),
    }));

    return { reserved, operators };
  }, [result]);

  const lexErrCount = result?.lexer.errors.length ?? 0;
  const totalErrCount = result?.diagnostics.length ?? 0;

  return (
    <div className="glass-card rounded-2xl overflow-hidden">
      {/* Top Preset & Workspace Status Bar */}
      <div className="px-5 py-3.5 border-b border-white/[0.07] bg-white/[0.025] flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-1.5">
          {PRACTICE_PRESETS.map((preset) => {
            const active = preset.id === selectedPresetId && code === preset.code;
            return (
              <button
                key={preset.id}
                type="button"
                onClick={() => handleSelectPreset(preset)}
                className={`px-3 py-1.5 rounded-sm text-xs font-medium transition-colors cursor-pointer ${
                  active
                    ? 'bg-white text-[#08080C]'
                    : 'bg-white/[0.03] border border-white/[0.08] text-zinc-400 hover:text-white hover:bg-white/[0.06]'
                }`}
              >
                {preset.label}
              </button>
            );
          })}
        </div>

        <div className="flex items-center gap-2">
          <span className="hidden sm:inline-flex px-3 py-1 rounded-sm bg-white/[0.03] border border-white/[0.08] text-xs font-medium text-zinc-300">
            Compiler Workspace
          </span>
          <span
            className={`px-3 py-1 rounded-sm text-xs font-medium border ${
              !result
                ? 'bg-white/[0.04] border-white/[0.12] text-zinc-300'
                : lexErrCount > 0 || totalErrCount > 0
                  ? 'bg-red-500/10 border-red-500/30 text-red-300'
                  : 'bg-white/[0.04] border-white/[0.12] text-zinc-200'
            }`}
          >
            {!result
              ? 'Ready · Click Compile & Run'
              : lexErrCount > 0
                ? `${lexErrCount} Lexical Error(s)`
                : totalErrCount > 0
                  ? `Lexical Passed · ${totalErrCount} Syntax Error`
                  : `Lexical Passed · ${result.lexer.tokens.length} Tokens`}
          </span>
        </div>
      </div>

      {/* Main Split Editor + Output */}
      <div className="grid grid-cols-1 lg:grid-cols-12 divide-y lg:divide-y-0 lg:divide-x divide-white/[0.07]">
        {/* Left: Lightweight Code Editor */}
        <div className="lg:col-span-6 flex flex-col bg-[#08090D]">
          <div className="px-4 py-2.5 border-b border-white/[0.06] flex items-center justify-between text-xs font-medium text-zinc-400">
            <span>practice.cyra · Pure Cyber-CYRA</span>
            <span>{lineNumbers.length} lines</span>
          </div>

          <div className="relative flex h-[280px] font-mono text-[13px] leading-[22px]">
            <div
              ref={gutterRef}
              aria-hidden="true"
              className="w-11 py-3 pr-2.5 text-right text-zinc-600 select-none overflow-hidden border-r border-white/[0.05] bg-[#0A0B0F]"
            >
              {lineNumbers.map((n) => (
                <div key={n}>{n}</div>
              ))}
            </div>
            <div className="relative flex-1 h-full overflow-hidden">
              <pre
                ref={highlightRef}
                aria-hidden="true"
                style={{ fontVariantLigatures: 'none', tabSize: 4 }}
                className="absolute inset-0 m-0 h-full w-full overflow-hidden pointer-events-none whitespace-pre font-mono text-[13px] leading-[22px] pt-3 pl-3.5 pr-7 pb-7"
              >
                {highlightedCode}
                {code.endsWith('\n') ? ' ' : ''}
              </pre>
              <textarea
                ref={textareaRef}
                value={code}
                onChange={(e) => {
                  setCode(e.target.value);
                  setResult(null);
                }}
                onKeyDown={handleKeyDown}
                onScroll={(e) => {
                  if (gutterRef.current) {
                    gutterRef.current.scrollTop = e.currentTarget.scrollTop;
                  }
                  if (highlightRef.current) {
                    highlightRef.current.scrollTop = e.currentTarget.scrollTop;
                    highlightRef.current.scrollLeft = e.currentTarget.scrollLeft;
                  }
                }}
                style={{ fontVariantLigatures: 'none', tabSize: 4 }}
                spellCheck={false}
                autoCapitalize="off"
                autoCorrect="off"
                wrap="off"
                aria-label="CYRA Practice Code Editor"
                className="absolute inset-0 h-full w-full resize-none bg-transparent pt-3 pl-3.5 pr-7 pb-7 font-mono text-[13px] leading-[22px] whitespace-pre text-transparent caret-[#A79BFF] selection:bg-[#8B7CFF]/35 focus:outline-none overflow-auto"
              />
            </div>
          </div>

          {/* Action Controls */}
          <div className="px-4 py-3 border-t border-white/[0.06] bg-[#0B0C10] flex flex-wrap items-center justify-between gap-2.5">
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => handleCompile(code)}
                className="px-4 py-2 rounded-sm bg-white text-[#08080C] hover:bg-zinc-200 text-xs font-semibold flex items-center gap-1.5 transition-colors cursor-pointer"
              >
                <Play className="w-3.5 h-3.5 fill-current" />
                <span>Compile &amp; Run</span>
              </button>
              <button
                type="button"
                onClick={handleReset}
                className="px-3 py-2 rounded-sm border border-white/[0.1] bg-white/[0.03] hover:bg-white/[0.07] text-xs text-zinc-300 flex items-center gap-1.5 transition-colors cursor-pointer"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                <span>Reset</span>
              </button>
            </div>

            <button
              type="button"
              onClick={() => onOpenInStudio(code, 'lexical')}
              className="px-3 py-2 rounded-sm border border-white/[0.14] bg-white/[0.05] hover:bg-white/[0.1] text-xs font-medium text-white flex items-center gap-1.5 transition-colors cursor-pointer"
            >
              <span>Open in Full Studio</span>
              <ArrowUpRight className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>

        {/* Right: Results Tabs */}
        <div className="lg:col-span-6 flex flex-col bg-[#0B0C10]">
          <div className="px-4 py-2 border-b border-white/[0.06] flex items-center justify-between gap-2 overflow-x-auto">
            <div className="flex items-center gap-1">
              {(
                [
                  { id: 'output', label: 'Output' },
                  { id: 'tokens', label: `Tokens (${result?.lexer.tokens.length ?? 0})` },
                  {
                    id: 'used',
                    label: `Used Words (${usedItems.reserved.length + usedItems.operators.length})`,
                  },
                  { id: 'errors', label: `Errors (${totalErrCount})` },
                ] as { id: PlaygroundTab; label: string }[]
              ).map((tab) => {
                const active = activeTab === tab.id;
                return (
                  <button
                    key={tab.id}
                    type="button"
                    onClick={() => setActiveTab(tab.id)}
                    className={`px-3 py-1.5 rounded-sm text-xs font-medium whitespace-nowrap transition-colors cursor-pointer ${
                      active
                        ? 'bg-white text-[#08080C]'
                        : 'text-zinc-400 hover:text-white hover:bg-white/[0.04]'
                    }`}
                  >
                    {tab.label}
                  </button>
                );
              })}
            </div>

            <span className="text-xs font-medium text-zinc-400 shrink-0">
              {result ? `${result.totalDurationMs} ms` : '—'}
            </span>
          </div>

          <div className="h-[330px] overflow-y-auto p-4 text-[13px]">
            {!result ? (
              <div className="h-full flex flex-col items-center justify-center text-center px-4 space-y-3">
                <p className="text-xs text-zinc-400 max-w-sm leading-relaxed">
                  Click <span className="font-semibold text-white">Compile &amp; Run</span> to tokenize, parse, and execute this CYRA program.
                </p>
                <button
                  type="button"
                  onClick={() => handleCompile(code)}
                  className="px-4 py-2 rounded-sm bg-white text-[#08080C] hover:bg-zinc-200 text-xs font-semibold inline-flex items-center gap-1.5 transition-colors cursor-pointer"
                >
                  <Play className="w-3.5 h-3.5 fill-current" />
                  <span>Compile &amp; Run</span>
                </button>
              </div>
            ) : (
              <>
                {activeTab === 'output' && (
                  <div className="space-y-3">
                    <div className="flex items-center gap-2 text-xs font-medium text-zinc-300">
                      <Terminal className="w-3.5 h-3.5 text-zinc-300" />
                      <span>CYRA Runtime Output (emit)</span>
                    </div>

                    {result.diagnostics.length > 0 ? (
                      <div className="p-3.5 rounded-lg bg-red-500/10 border border-red-500/25 text-xs text-red-200 space-y-1">
                        <div className="font-semibold text-red-300">
                          Compilation halted with {result.diagnostics.length} error(s)
                        </div>
                        <div className="text-zinc-300">
                          Switch to the Errors tab to inspect line, column, and Cyber-CYRA fix suggestions.
                        </div>
                      </div>
                    ) : result.execution && result.execution.output.length > 0 ? (
                      <div className="rounded-lg bg-[#07080B] border border-white/[0.07] p-3.5 font-mono text-xs space-y-1.5">
                        {result.execution.output.map((line, i) => (
                          <div key={i} className="flex items-start gap-2.5">
                            <span className="text-zinc-500 select-none">&gt;</span>
                            <span className="text-white">{line}</span>
                          </div>
                        ))}
                      </div>
                    ) : (
                      <div className="rounded-lg bg-[#07080B] border border-white/[0.07] p-3.5 text-xs text-zinc-400">
                        Compiled successfully. Use <span className="font-semibold text-zinc-200">emit(...)</span> to print values to output.
                      </div>
                    )}

                    {/* Pipeline Mini-Status */}
                    <div className="grid grid-cols-3 gap-2 pt-2">
                      <MiniMetric
                        label="Tokens"
                        value={String(result.lexer.tokens.length)}
                        accent="text-white"
                      />
                      <MiniMetric
                        label="Symbols"
                        value={String(result.semantic?.symbolTable.length ?? 0)}
                        accent="text-zinc-200"
                      />
                      <MiniMetric
                        label="TAC Ops"
                        value={String(result.ir?.instructions.length ?? 0)}
                        accent="text-zinc-200"
                      />
                    </div>
                  </div>
                )}

                {activeTab === 'tokens' && (
                  <div className="overflow-x-auto">
                    <table className="w-full text-left border-collapse text-xs">
                      <thead className="border-b border-white/[0.08] text-zinc-400">
                        <tr>
                          <th className="py-2 px-2 font-medium">#</th>
                          <th className="py-2 px-2 font-medium">Lexeme</th>
                          <th className="py-2 px-2 font-medium">Type</th>
                          <th className="py-2 px-2 font-medium">Line</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-white/[0.05]">
                        {result.lexer.tokens.map((tok) => (
                          <tr key={tok.index}>
                            <td className="py-1.5 px-2 text-zinc-500">{tok.index}</td>
                            <td className="py-1.5 px-2 text-white font-semibold">{tok.lexeme}</td>
                            <td className="py-1.5 px-2 text-zinc-400">{tok.type}</td>
                            <td className="py-1.5 px-2 text-zinc-400">{tok.line}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}

                {activeTab === 'used' && (
                  <div className="space-y-4">
                    <div>
                      <div className="text-xs font-semibold uppercase tracking-wider text-zinc-400 mb-2">
                        Reserved Words Used ({usedItems.reserved.length})
                      </div>
                      {usedItems.reserved.length === 0 ? (
                        <p className="text-xs text-zinc-500">No reserved words matched.</p>
                      ) : (
                        <div className="flex flex-wrap gap-2">
                          {usedItems.reserved.map((item) => (
                            <div
                              key={item.lexeme}
                              className="px-3 py-1.5 rounded-sm bg-white/[0.03] border border-white/[0.08] text-xs flex items-center gap-2"
                            >
                              <span className="font-semibold text-white">{item.lexeme}</span>
                              <span className="text-[11px] text-zinc-400">{item.kind}</span>
                              <span className="text-[11px] text-zinc-500">
                                L{item.lines.join(', L')}
                              </span>
                            </div>
                          ))}
                        </div>
                      )}
                    </div>

                    <div>
                      <div className="text-xs font-semibold uppercase tracking-wider text-zinc-400 mb-2">
                        Cyber Operators Used ({usedItems.operators.length})
                      </div>
                      {usedItems.operators.length === 0 ? (
                        <p className="text-xs text-zinc-500">No operators matched.</p>
                      ) : (
                        <div className="flex flex-wrap gap-2">
                          {usedItems.operators.map((item) => (
                            <div
                              key={item.lexeme}
                              className="px-3 py-1.5 rounded-sm bg-white/[0.03] border border-white/[0.08] text-xs flex items-center gap-2"
                            >
                              <span className="font-semibold text-white">
                                {item.lexeme}
                              </span>
                              <span className="text-[11px] text-zinc-400">({item.cpp})</span>
                              <span className="text-[11px] text-zinc-500">
                                L{item.lines.join(', L')}
                              </span>
                            </div>
                          ))}
                        </div>
                      )}
                    </div>
                  </div>
                )}

                {activeTab === 'errors' && (
                  <div className="space-y-2">
                    {result.diagnostics.length === 0 ? (
                      <div className="flex items-center gap-2 text-xs text-zinc-300">
                        <CheckCircle2 className="w-4 h-4 text-white" />
                        <span>Zero errors detected across all active compiler phases.</span>
                      </div>
                    ) : (
                      result.diagnostics.map((err) => (
                        <div
                          key={err.id}
                          className="p-3 rounded-xl bg-red-500/10 border border-red-500/25 text-xs space-y-1"
                        >
                          <div className="flex items-center gap-2 font-medium text-red-200">
                            <AlertTriangle className="w-3.5 h-3.5 text-red-400 shrink-0" />
                            <span className="uppercase px-1.5 py-0.5 rounded bg-red-500/20 text-[10px]">
                              {err.phase}
                            </span>
                            <span>
                              [{err.code}] Line {err.line}, Col {err.column}: {err.message}
                            </span>
                          </div>
                          {err.suggestion && (
                            <div className="text-zinc-300 pl-5">{err.suggestion}</div>
                          )}
                        </div>
                      ))
                    )}
                  </div>
                )}
              </>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}

function MiniMetric({
  label,
  value,
  accent,
}: {
  label: string;
  value: string;
  accent: string;
}) {
  return (
    <div className="rounded-xl bg-[#07080C] border border-white/[0.06] px-3 py-2">
      <div className="text-[11px] font-semibold uppercase tracking-wider text-zinc-400">{label}</div>
      <div className={`text-lg font-bold ${accent}`}>{value}</div>
    </div>
  );
}
