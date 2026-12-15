import { useState } from 'react';
import {
  AlertCircle,
  AlertTriangle,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Terminal,
  Activity,
  Tag,
} from 'lucide-react';
import type { Token } from '../../compiler/lexer/Token';
import type { CompilationResult } from '../../compiler/pipeline/Compiler';

export type BottomTabId = 'output' | 'errors' | 'warnings' | 'token' | 'trace';

interface BottomPanelProps {
  compilation: CompilationResult;
  selectedToken: Token | null;
  activeTab: BottomTabId;
  onTabChange: (tab: BottomTabId) => void;
  onJumpToLine: (line: number, column: number) => void;
}

export function BottomPanel({
  compilation,
  selectedToken,
  activeTab,
  onTabChange,
  onJumpToLine,
}: BottomPanelProps) {
  const [collapsed, setCollapsed] = useState(false);

  const errorCount = compilation.diagnostics.length;
  const warningCount = compilation.warnings.length;

  const tabs: { id: BottomTabId; label: string; badge?: number; icon: React.ReactNode }[] = [
    { id: 'output', label: 'Output', icon: <Terminal className="w-3.5 h-3.5" /> },
    {
      id: 'errors',
      label: 'Compiler Errors',
      badge: errorCount,
      icon: <AlertCircle className={`w-3.5 h-3.5 ${errorCount > 0 ? 'text-red-400' : ''}`} />,
    },
    {
      id: 'warnings',
      label: 'Warnings',
      badge: warningCount,
      icon: <AlertTriangle className={`w-3.5 h-3.5 ${warningCount > 0 ? 'text-amber-400' : ''}`} />,
    },
    { id: 'token', label: 'Token Details', icon: <Tag className="w-3.5 h-3.5" /> },
    { id: 'trace', label: 'Execution Trace', icon: <Activity className="w-3.5 h-3.5" /> },
  ];

  return (
    <div
      className={`flex flex-col bg-[#0E1525] border-t border-white/[0.08] shrink-0 transition-all duration-150 ${
        collapsed ? 'h-9' : 'h-48'
      }`}
    >
      {/* Tab Header */}
      <div className="flex items-center justify-between px-2 h-9 border-b border-white/[0.06] shrink-0">
        <div className="flex items-center gap-1 overflow-x-auto">
          {tabs.map((t) => {
            const active = activeTab === t.id && !collapsed;
            return (
              <button
                key={t.id}
                onClick={() => {
                  onTabChange(t.id);
                  if (collapsed) setCollapsed(false);
                }}
                className={`flex items-center gap-1.5 px-2.5 py-1 rounded text-xs font-medium transition-colors cursor-pointer shrink-0 ${
                  active
                    ? 'bg-white/[0.08] text-white'
                    : 'text-slate-400 hover:text-slate-200 hover:bg-white/[0.03]'
                }`}
              >
                {t.icon}
                <span>{t.label}</span>
                {t.badge !== undefined && t.badge > 0 && (
                  <span
                    className={`px-1.5 py-0.2 rounded-full text-[10px] font-mono ${
                      t.id === 'errors'
                        ? 'bg-red-500/20 text-red-300'
                        : 'bg-amber-500/20 text-amber-300'
                    }`}
                  >
                    {t.badge}
                  </span>
                )}
              </button>
            );
          })}
        </div>

        <button
          onClick={() => setCollapsed(!collapsed)}
          title={collapsed ? 'Expand Panel' : 'Collapse Panel'}
          className="p-1 text-slate-400 hover:text-white cursor-pointer"
        >
          {collapsed ? <ChevronUp className="w-4 h-4" /> : <ChevronDown className="w-4 h-4" />}
        </button>
      </div>

      {/* Tab Body */}
      {!collapsed && (
        <div className="flex-1 overflow-auto p-2.5 font-mono text-xs">
          {activeTab === 'output' && (
            <div className="space-y-1">
              {compilation.success ? (
                <>
                  <div className="text-emerald-400 flex items-center gap-1.5 mb-2">
                    <CheckCircle2 className="w-3.5 h-3.5" />
                    <span>
                      Build succeeded in {compilation.totalDurationMs} ms
                      {compilation.execution
                        ? ` • Executed ${compilation.execution.stepsExecuted} steps`
                        : ''}
                    </span>
                  </div>
                  {compilation.execution?.runtimeError && (
                    <div className="text-red-400">
                      Runtime Error: {compilation.execution.runtimeError}
                    </div>
                  )}
                  {compilation.execution && compilation.execution.output.length > 0 ? (
                    compilation.execution.output.map((line, i) => (
                      <div key={i} className="text-slate-100 pl-2 border-l-2 border-[#38BDF8]/50">
                        {line}
                      </div>
                    ))
                  ) : (
                    <div className="text-slate-500">Program completed with no emit() output.</div>
                  )}
                </>
              ) : (
                <div className="text-red-400">
                  Compilation halted with {compilation.diagnostics.length} error(s). Inspect the
                  Compiler Errors tab for details.
                </div>
              )}
            </div>
          )}

          {activeTab === 'errors' && (
            <div className="space-y-1.5">
              {compilation.diagnostics.length === 0 ? (
                <div className="text-emerald-400 flex items-center gap-1.5">
                  <CheckCircle2 className="w-3.5 h-3.5" />
                  <span>0 errors detected across all completed compiler phases.</span>
                </div>
              ) : (
                compilation.diagnostics.map((d) => (
                  <div
                    key={d.id}
                    onClick={() => onJumpToLine(d.line, d.column)}
                    className="flex items-start justify-between gap-3 p-2 rounded bg-red-500/10 border border-red-500/20 hover:bg-red-500/15 cursor-pointer"
                  >
                    <div>
                      <div className="flex items-center gap-2">
                        <span className="text-red-400 font-semibold">[{d.code}]</span>
                        <span className="uppercase text-[10px] px-1.5 py-0.5 rounded bg-red-500/20 text-red-300">
                          {d.phase}
                        </span>
                        <span className="text-slate-100">{d.message}</span>
                      </div>
                      {d.suggestion && (
                        <div className="text-[11px] font-sans text-slate-400 mt-1">
                          Suggestion: {d.suggestion}
                        </div>
                      )}
                    </div>
                    <span className="text-slate-400 shrink-0">
                      Ln {d.line}, Col {d.column}
                    </span>
                  </div>
                ))
              )}
            </div>
          )}

          {activeTab === 'warnings' && (
            <div className="space-y-1.5">
              {compilation.warnings.length === 0 ? (
                <div className="text-slate-400">No compiler warnings.</div>
              ) : (
                compilation.warnings.map((w) => (
                  <div
                    key={w.id}
                    onClick={() => onJumpToLine(w.line, w.column)}
                    className="flex items-center justify-between p-2 rounded bg-amber-500/10 border border-amber-500/20 cursor-pointer"
                  >
                    <div>
                      <span className="text-amber-400 font-semibold mr-2">[{w.code}]</span>
                      <span className="text-slate-200">{w.message}</span>
                    </div>
                    <span className="text-slate-400">
                      Ln {w.line}, Col {w.column}
                    </span>
                  </div>
                ))
              )}
            </div>
          )}

          {activeTab === 'token' && (
            <div>
              {selectedToken ? (
                <div className="grid grid-cols-2 md:grid-cols-6 gap-2">
                  <InfoCell label="Token #" value={String(selectedToken.index)} />
                  <InfoCell label="Lexeme" value={selectedToken.lexeme} />
                  <InfoCell label="Type" value={selectedToken.type} />
                  <InfoCell
                    label="Position"
                    value={`Ln ${selectedToken.line}, Col ${selectedToken.column}`}
                  />
                  <InfoCell
                    label="Offsets"
                    value={`${selectedToken.startOffset}..${selectedToken.endOffset}`}
                  />
                  <InfoCell label="DFA State" value={selectedToken.dfaState ?? '-'} />
                </div>
              ) : (
                <div className="text-slate-500">
                  Click any row in the Token Table to inspect its metadata and DFA state.
                </div>
              )}
            </div>
          )}

          {activeTab === 'trace' && (
            <table className="w-full text-left border-collapse">
              <thead className="text-slate-400 border-b border-white/[0.06]">
                <tr>
                  <th className="py-1 px-2">Phase</th>
                  <th className="py-1 px-2">Status</th>
                  <th className="py-1 px-2">Duration</th>
                  <th className="py-1 px-2">Errors</th>
                  <th className="py-1 px-2">Records Generated</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-white/[0.04]">
                {compilation.phaseTrace.map((pt) => (
                  <tr key={pt.phase}>
                    <td className="py-1 px-2 text-slate-200">{pt.label}</td>
                    <td className="py-1 px-2">
                      <span
                        className={
                          pt.status === 'success'
                            ? 'text-emerald-400'
                            : pt.status === 'error'
                              ? 'text-red-400'
                              : 'text-amber-400'
                        }
                      >
                        {pt.status.toUpperCase()}
                      </span>
                    </td>
                    <td className="py-1 px-2 text-slate-300">{pt.durationMs} ms</td>
                    <td className="py-1 px-2 text-slate-300">{pt.errorCount}</td>
                    <td className="py-1 px-2 text-[#38BDF8]">{pt.recordsGenerated}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>
      )}
    </div>
  );
}

function InfoCell({ label, value }: { label: string; value: string }) {
  return (
    <div className="p-2 rounded bg-[#111827] border border-white/[0.06]">
      <div className="text-[10px] uppercase text-slate-500">{label}</div>
      <div className="text-slate-100 font-semibold mt-0.5 truncate">{value}</div>
    </div>
  );
}
