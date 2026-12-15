import { AlertCircle, CheckCircle2, TableProperties } from 'lucide-react';
import type { SemanticResult } from '../../compiler/semantic/SemanticAnalyzer';

interface SymbolTablePanelProps {
  semantic: SemanticResult | null;
  blocked: boolean;
  onJumpToLine: (line: number, column: number) => void;
}

const KIND_BADGES: Record<string, string> = {
  module: 'bg-[#8B7CFF]/15 text-[#C4BBFF] border-[#8B7CFF]/30',
  variable: 'bg-[#38BDF8]/15 text-[#BAE6FD] border-[#38BDF8]/30',
  function: 'bg-emerald-500/15 text-emerald-300 border-emerald-500/30',
  parameter: 'bg-amber-500/15 text-amber-300 border-amber-500/30',
};

export function SymbolTablePanel({ semantic, blocked, onJumpToLine }: SymbolTablePanelProps) {
  if (blocked || !semantic) {
    return (
      <div className="flex flex-col items-center justify-center h-full text-slate-400 p-6 text-center">
        <AlertCircle className="w-8 h-8 text-amber-400 mb-2" />
        <p className="text-sm font-medium text-slate-200">Semantic & Symbol Table Blocked</p>
        <p className="text-xs text-slate-400 mt-1">
          Fix lexical or syntax errors to run semantic validation and generate the symbol table.
        </p>
      </div>
    );
  }

  return (
    <div className="flex flex-col h-full bg-[#0B1020]">
      <div className="flex items-center justify-between px-3 py-2 bg-[#0E1525] border-b border-white/[0.08] shrink-0">
        <div className="flex items-center gap-2 text-xs font-medium text-slate-200">
          <TableProperties className="w-4 h-4 text-[#8B7CFF]" />
          <span>Symbol Table & Semantic Validation</span>
          <span className="font-mono text-[11px] text-slate-400">
            ({semantic.symbolTable.length} symbols, {semantic.checksPerformed} checks)
          </span>
        </div>

        <div className="flex items-center gap-2 text-xs font-mono">
          {semantic.errors.length === 0 ? (
            <span className="flex items-center gap-1 text-emerald-400">
              <CheckCircle2 className="w-3.5 h-3.5" /> Type & Scope Valid
            </span>
          ) : (
            <span className="flex items-center gap-1 text-red-400">
              <AlertCircle className="w-3.5 h-3.5" /> {semantic.errors.length} Semantic Error(s)
            </span>
          )}
        </div>
      </div>

      <div className="flex-1 overflow-auto">
        <table className="w-full text-left border-collapse font-mono text-xs">
          <thead className="sticky top-0 bg-[#0E1525] border-b border-white/[0.08] text-slate-400 text-[11px] uppercase">
            <tr>
              <th className="py-2 px-3">Identifier</th>
              <th className="py-2 px-3">Kind</th>
              <th className="py-2 px-3">Data Type</th>
              <th className="py-2 px-3">Scope</th>
              <th className="py-2 px-3">Initial Value</th>
              <th className="py-2 px-3 w-16">Line</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-white/[0.04]">
            {semantic.symbolTable.map((sym) => (
              <tr
                key={sym.id}
                onClick={() => onJumpToLine(sym.line, sym.column)}
                className="hover:bg-white/[0.03] cursor-pointer text-slate-300"
              >
                <td className="py-1.5 px-3 font-semibold text-white">{sym.name}</td>
                <td className="py-1.5 px-3">
                  <span
                    className={`inline-block px-2 py-0.5 rounded border text-[10px] uppercase ${
                      KIND_BADGES[sym.kind] ?? 'bg-slate-800 text-slate-300 border-slate-700'
                    }`}
                  >
                    {sym.kind}
                  </span>
                </td>
                <td className="py-1.5 px-3 text-[#38BDF8]">{sym.dataType}</td>
                <td className="py-1.5 px-3 text-slate-400">{sym.scope}</td>
                <td className="py-1.5 px-3 text-amber-300/90 max-w-[180px] truncate">
                  {sym.initialValue}
                </td>
                <td className="py-1.5 px-3 text-slate-400">{sym.line}</td>
              </tr>
            ))}
            {semantic.symbolTable.length === 0 && (
              <tr>
                <td colSpan={6} className="py-8 text-center text-slate-500">
                  No user symbols declared.
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}
