import { useMemo, useRef, useState } from 'react';
import {
  ArrowUpRight,
  Play,
  RotateCcw,
  Terminal,
  Trash2,
} from 'lucide-react';
import { CyraCompiler, type CompilationResult } from '../../compiler/pipeline/Compiler';
import { highlightCyraCode } from '../../utils/highlightCyra';

interface PracticePreset {
  id: string;
  label: string;
  fileName: string;
  code: string;
}

const PRACTICE_PRESETS: PracticePreset[] = [
  {
    id: 'hello',
    label: 'Hello World',
    fileName: 'hello.cyra',
    code: `module Hello {
    define text msg = "Welcome to CYRA Compiler!";
    emit(msg);
}`,
  },
  {
    id: 'arithmetic',
    label: 'Arithmetic',
    fileName: 'arithmetic.cyra',
    code: `module Calc {
    define num a = 12;
    define num b = 4;
    emit("Sum: " boost encode(a boost b));
    emit("Diff: " boost encode(a drain b));
    emit("Prod: " boost encode(a amp b));
    emit("Quot: " boost encode(a split b));
}`,
  },
  {
    id: 'guard',
    label: 'Guard / Fallback',
    fileName: 'access.cyra',
    code: `module Access {
    define num score = 82;
    guard (score atleast 50) {
        emit("Access Granted");
    }
    fallback {
        emit("Access Denied");
    }
}`,
  },
  {
    id: 'cycle',
    label: 'Cycle Loop',
    fileName: 'counter.cyra',
    code: `module Counter {
    define num i = 1;
    cycle (i atmost 4) {
        emit(i);
        i = i boost 1;
    }
}`,
  },
  {
    id: 'scan',
    label: 'Scan Loop',
    fileName: 'scan.cyra',
    code: `module Scanner {
    scan (define num i = 1; i atmost 3; i bump) {
        emit("Packet #" boost encode(i));
    }
}`,
  },
  {
    id: 'functions',
    label: 'Functions',
    fileName: 'functions.cyra',
    code: `module Math {
    define num add(num a, num b) {
        relay(a boost b);
    }

    define num total = add(15, 25);
    emit("Total: " boost encode(total));
}`,
  },
  {
    id: 'error-demo',
    label: 'Error Demo',
    fileName: 'error_demo.cyra',
    code: `module Bad {
    define num x = 10 + 5;
    emit(x);
}`,
  },
];

interface PracticePlaygroundProps {
  onOpenInStudio: (code: string, targetPhase?: 'lexical' | 'syntax') => void;
}

export function PracticePlayground({ onOpenInStudio }: PracticePlaygroundProps) {
  const [selectedPresetId, setSelectedPresetId] = useState<string>(PRACTICE_PRESETS[2].id);
  const [code, setCode] = useState<string>(PRACTICE_PRESETS[2].code);
  const [result, setResult] = useState<CompilationResult | null>(null);
  const gutterRef = useRef<HTMLDivElement | null>(null);
  const highlightRef = useRef<HTMLPreElement | null>(null);
  const textareaRef = useRef<HTMLTextAreaElement | null>(null);

  const activePreset =
    PRACTICE_PRESETS.find((p) => p.id === selectedPresetId) ?? PRACTICE_PRESETS[0];
  const activeFileName = activePreset.fileName;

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
  };

  const handleSelectPreset = (preset: PracticePreset) => {
    setSelectedPresetId(preset.id);
    setCode(preset.code);
    setResult(null);
  };

  const handleReset = () => {
    setCode(activePreset.code);
    setResult(null);
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
    if ((e.ctrlKey || e.metaKey) && e.key === 'Enter') {
      e.preventDefault();
      handleCompile(code);
      return;
    }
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

  const hasCompileErrors = Boolean(result && result.diagnostics.length > 0);
  const runtimeError = result?.execution?.runtimeError ?? null;
  const hasAnyError = hasCompileErrors || Boolean(runtimeError);

  return (
    <div className="glass-card rounded-2xl overflow-hidden">
      {/* Top Template Bar & Minimal Process Status */}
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

        <span
          className={`px-3 py-1 rounded-sm text-xs font-medium border shrink-0 ${
            !result
              ? 'bg-white/[0.04] border-white/[0.12] text-zinc-300'
              : hasAnyError
                ? 'bg-red-500/10 border-red-500/30 text-red-300'
                : 'bg-emerald-500/10 border-emerald-500/30 text-emerald-300'
          }`}
        >
          {!result ? 'Ready' : hasAnyError ? 'Exit 1' : 'Exit 0'}
        </span>
      </div>

      {/* Main Split Editor + Real Compiler Console */}
      <div className="grid grid-cols-1 lg:grid-cols-12 divide-y lg:divide-y-0 lg:divide-x divide-white/[0.07]">
        {/* Left: Lightweight Syntax-Highlighted Code Editor */}
        <div className="lg:col-span-6 flex flex-col bg-[#08090D]">
          <div className="px-4 py-2.5 border-b border-white/[0.06] flex items-center justify-between text-xs font-medium text-zinc-400">
            <span>{activeFileName} · CYRA</span>
            <span>{lineNumbers.length} lines</span>
          </div>

          <div className="relative flex h-[300px] font-mono text-[13px] leading-[22px]">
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
                aria-label="CYRA Compiler Code Editor"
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
                <span>Run Code</span>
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

        {/* Right: Real Compiler Terminal Console Only */}
        <div className="lg:col-span-6 flex flex-col bg-[#06070A]">
          <div className="px-4 py-2.5 border-b border-white/[0.06] bg-[#0B0C10] flex items-center justify-between gap-2">
            <div className="flex items-center gap-2 text-xs font-medium text-zinc-300">
              <Terminal className="w-3.5 h-3.5 text-zinc-400" />
              <span>Console Output</span>
            </div>

            <div className="flex items-center gap-3">
              {result && (
                <span className="text-xs font-medium text-zinc-400">
                  {result.totalDurationMs} ms
                </span>
              )}
              {result && (
                <button
                  type="button"
                  onClick={() => setResult(null)}
                  className="inline-flex items-center gap-1 text-xs font-medium text-zinc-400 hover:text-white transition-colors cursor-pointer"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                  <span>Clear</span>
                </button>
              )}
            </div>
          </div>

          <div className="h-[354px] overflow-y-auto p-4 font-mono text-[13px] leading-relaxed">
            {!result ? (
              <div className="h-full flex flex-col justify-between">
                <div className="space-y-2">
                  <div className="text-zinc-500">
                    <span className="text-emerald-400">$</span> cyra run {activeFileName}
                  </div>
                  <div className="text-zinc-400 text-xs font-sans">
                    Click <span className="font-semibold text-white">Run Code</span> (or press{' '}
                    <span className="font-semibold text-zinc-200">Ctrl+Enter</span>) to compile and execute.
                  </div>
                </div>
                <div className="pt-4">
                  <button
                    type="button"
                    onClick={() => handleCompile(code)}
                    className="px-4 py-2 rounded-sm bg-white text-[#08080C] hover:bg-zinc-200 text-xs font-sans font-semibold inline-flex items-center gap-1.5 transition-colors cursor-pointer"
                  >
                    <Play className="w-3.5 h-3.5 fill-current" />
                    <span>Run Code</span>
                  </button>
                </div>
              </div>
            ) : (
              <div className="space-y-3">
                <div className="text-zinc-500">
                  <span className="text-emerald-400">$</span> cyra run {activeFileName}
                </div>

                {/* Compile-Time Errors */}
                {hasCompileErrors && (
                  <div className="space-y-2.5">
                    {result.diagnostics.map((err) => (
                      <div key={err.id} className="space-y-0.5">
                        <div className="text-red-400 break-words">
                          <span className="text-zinc-300">
                            {activeFileName}:{err.line}:{err.column}:
                          </span>{' '}
                          <span className="font-semibold">error [{err.code}]:</span>{' '}
                          {err.message}
                        </div>
                        {err.suggestion && (
                          <div className="pl-4 text-zinc-400 text-xs break-words">
                            hint: {err.suggestion}
                          </div>
                        )}
                      </div>
                    ))}
                    <div className="pt-3 border-t border-white/[0.06] text-xs text-red-400">
                      Compilation failed with {result.diagnostics.length} error(s) · exited with code 1
                    </div>
                  </div>
                )}

                {/* Successful or Partial Runtime Output */}
                {!hasCompileErrors && (
                  <div className="space-y-3">
                    {result.execution && result.execution.output.length > 0 ? (
                      <div className="space-y-1 text-white">
                        {result.execution.output.map((line, i) => (
                          <div key={i} className="whitespace-pre-wrap break-words">
                            {line}
                          </div>
                        ))}
                      </div>
                    ) : (
                      !runtimeError && (
                        <div className="text-zinc-500 text-xs">
                          (program finished with no output)
                        </div>
                      )
                    )}

                    {runtimeError ? (
                      <div className="space-y-2 pt-2">
                        <div className="text-red-400 break-words">
                          <span className="font-semibold">runtime error:</span> {runtimeError}
                        </div>
                        <div className="pt-2 border-t border-white/[0.06] text-xs text-red-400">
                          Process exited with code 1
                        </div>
                      </div>
                    ) : (
                      <div className="pt-3 border-t border-white/[0.06] text-xs text-emerald-400">
                        Process exited with code 0 ({result.totalDurationMs} ms)
                      </div>
                    )}
                  </div>
                )}
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
