import { useMemo, useState } from 'react';
import { Download, Filter, Search } from 'lucide-react';
import type { LexerResult } from '../../compiler/lexer/Lexer';
import type { Token } from '../../compiler/lexer/Token';

interface TokenTablePanelProps {
  lexer: LexerResult;
  selectedToken: Token | null;
  onSelectToken: (token: Token) => void;
}

const TOKEN_BADGE_COLORS: Record<string, string> = {
  KEYWORD: 'bg-[#8B7CFF]/15 text-[#A79BFF] border-[#8B7CFF]/30',
  DATA_TYPE: 'bg-[#38BDF8]/15 text-[#38BDF8] border-[#38BDF8]/30',
  IDENTIFIER: 'bg-slate-700/40 text-slate-200 border-slate-600/50',
  INTEGER: 'bg-emerald-500/15 text-emerald-300 border-emerald-500/30',
  DECIMAL: 'bg-teal-500/15 text-teal-300 border-teal-500/30',
  STRING: 'bg-amber-500/15 text-amber-300 border-amber-500/30',
  CHAR: 'bg-orange-500/15 text-orange-300 border-orange-500/30',
  BOOLEAN: 'bg-purple-500/15 text-purple-300 border-purple-500/30',
  OPERATOR: 'bg-sky-500/15 text-sky-300 border-sky-500/30',
  DELIMITER: 'bg-zinc-700/40 text-zinc-300 border-zinc-600/40',
};

export function TokenTablePanel({ lexer, selectedToken, onSelectToken }: TokenTablePanelProps) {
  const [search, setSearch] = useState('');
  const [typeFilter, setTypeFilter] = useState<string>('ALL');

  const filteredTokens = useMemo(() => {
    return lexer.tokens.filter((t) => {
      if (typeFilter !== 'ALL' && t.type !== typeFilter) return false;
      if (search && !t.lexeme.toLowerCase().includes(search.toLowerCase())) return false;
      return true;
    });
  }, [lexer.tokens, search, typeFilter]);

  const exportTokensCSV = () => {
    const header = 'Token No.,Lexeme,Token Type,Line,Column,DFA State\n';
    const rows = lexer.tokens
      .map(
        (t) =>
          `${t.index},"${t.lexeme.replace(/"/g, '""')}",${t.type},${t.line},${t.column},${t.dfaState ?? ''}`
      )
      .join('\n');
    const blob = new Blob([header + rows], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'cyra_tokens.csv';
    a.click();
    URL.revokeObjectURL(url);
  };

  const s = lexer.summary;
  const stats = [
    { label: 'Total Tokens', value: s.totalTokens, color: 'text-white' },
    { label: 'Reserved Words', value: s.reservedWords, color: 'text-[#A79BFF]' },
    { label: 'Data Types', value: s.dataTypes, color: 'text-[#38BDF8]' },
    { label: 'Identifiers', value: s.identifiers, color: 'text-slate-200' },
    { label: 'Operators', value: s.operators, color: 'text-sky-300' },
    { label: 'Delimiters', value: s.delimiters, color: 'text-zinc-300' },
    { label: 'Constants', value: s.integerLiterals + s.decimalLiterals + s.stringLiterals + s.charLiterals + s.booleanLiterals, color: 'text-emerald-300' },
    { label: 'Lexical Errors', value: s.lexicalErrors, color: s.lexicalErrors > 0 ? 'text-red-400' : 'text-emerald-400' },
  ];

  return (
    <div className="flex flex-col h-full">
      {/* Summary Metrics Strip */}
      <div className="grid grid-cols-4 lg:grid-cols-8 gap-1.5 p-2.5 bg-[#0E1525] border-b border-white/[0.08] shrink-0">
        {stats.map((st) => (
          <div
            key={st.label}
            className="px-2.5 py-1.5 rounded bg-[#111827] border border-white/[0.06] flex flex-col"
          >
            <span className="text-[10px] uppercase tracking-wider text-slate-400 truncate">{st.label}</span>
            <span className={`text-sm font-mono font-semibold ${st.color}`}>{st.value}</span>
          </div>
        ))}
      </div>

      {/* Filter & Export Bar */}
      <div className="flex items-center justify-between gap-2 px-3 py-2 bg-[#111827]/60 border-b border-white/[0.08] shrink-0">
        <div className="flex items-center gap-2 flex-1">
          <div className="relative flex-1 max-w-[220px]">
            <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Filter lexeme..."
              className="w-full pl-8 pr-2.5 py-1 bg-[#0B1020] border border-white/[0.08] rounded text-xs font-mono text-slate-200 focus:outline-none focus:border-[#8B7CFF]"
            />
          </div>
          <div className="flex items-center gap-1.5">
            <Filter className="w-3.5 h-3.5 text-slate-400" />
            <select
              value={typeFilter}
              onChange={(e) => setTypeFilter(e.target.value)}
              className="bg-[#0B1020] border border-white/[0.08] rounded px-2 py-1 text-xs text-slate-300 focus:outline-none focus:border-[#8B7CFF]"
            >
              <option value="ALL">All Types ({lexer.tokens.length})</option>
              <option value="KEYWORD">KEYWORD</option>
              <option value="DATA_TYPE">DATA_TYPE</option>
              <option value="IDENTIFIER">IDENTIFIER</option>
              <option value="OPERATOR">OPERATOR</option>
              <option value="DELIMITER">DELIMITER</option>
              <option value="INTEGER">INTEGER</option>
              <option value="DECIMAL">DECIMAL</option>
              <option value="STRING">STRING</option>
              <option value="BOOLEAN">BOOLEAN</option>
            </select>
          </div>
        </div>

        <button
          onClick={exportTokensCSV}
          className="ide-glass-btn flex items-center gap-1.5 px-2.5 py-1 rounded text-xs text-slate-200 cursor-pointer"
        >
          <Download className="w-3.5 h-3.5 text-[#38BDF8]" />
          <span>Export CSV</span>
        </button>
      </div>

      {/* Token Table */}
      <div className="flex-1 overflow-auto">
        <table className="w-full text-left border-collapse font-mono text-xs">
          <thead className="sticky top-0 bg-[#0E1525] border-b border-white/[0.08] text-slate-400 text-[11px] uppercase">
            <tr>
              <th className="py-2 px-3 w-14">#</th>
              <th className="py-2 px-3">Lexeme</th>
              <th className="py-2 px-3">Token Type</th>
              <th className="py-2 px-3 w-16">Line</th>
              <th className="py-2 px-3 w-16">Col</th>
              <th className="py-2 px-3 w-20">DFA</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-white/[0.04]">
            {filteredTokens.map((tok) => {
              const isSelected = selectedToken?.index === tok.index;
              return (
                <tr
                  key={tok.index}
                  onClick={() => onSelectToken(tok)}
                  className={`cursor-pointer transition-colors ${
                    isSelected
                      ? 'bg-[#8B7CFF]/15 text-white'
                      : 'hover:bg-white/[0.03] text-slate-300'
                  }`}
                >
                  <td className="py-1.5 px-3 text-slate-500">{tok.index}</td>
                  <td className="py-1.5 px-3 font-semibold text-slate-100">{tok.lexeme}</td>
                  <td className="py-1.5 px-3">
                    <span
                      className={`inline-block px-2 py-0.5 rounded border text-[10px] font-medium ${
                        TOKEN_BADGE_COLORS[tok.type] ?? 'bg-slate-800 text-slate-300 border-slate-700'
                      }`}
                    >
                      {tok.type}
                    </span>
                  </td>
                  <td className="py-1.5 px-3 text-slate-400">{tok.line}</td>
                  <td className="py-1.5 px-3 text-slate-400">{tok.column}</td>
                  <td className="py-1.5 px-3 text-[#38BDF8]">{tok.dfaState}</td>
                </tr>
              );
            })}
            {filteredTokens.length === 0 && (
              <tr>
                <td colSpan={6} className="py-8 text-center text-slate-500">
                  No tokens match the current filter.
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}
