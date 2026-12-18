import { useMemo, useState } from 'react';
import { BookMarked, CheckCircle2, Code2 } from 'lucide-react';
import type { Token } from '../compiler/lexer/Token';
import {
  CYRA_BOOLEAN_SPECS,
  CYRA_BUILTIN_SPECS,
  CYRA_DELIMITER_SPECS,
  CYRA_OPERATOR_SPECS,
  CYRA_RESERVED_WORD_SPECS,
  type OperatorCategory,
} from '../compiler/lexer/TokenTypes';
import { highlightCyraCode } from '../utils/highlightCyra';

type ActiveTab = 'reserved' | 'your-code';

interface ReservedWordsPanelProps {
  tokens?: Token[];
  id?: string;
  compactTitle?: boolean;
  usedOnly?: boolean;
}

interface UnifiedSpecRow {
  key: string;
  word: string;
  matchLexeme: string;
  badge: string;
  badgeClass: string;
  cppEquivalent: string;
  whereUsed: string;
  example: string;
}

const OP_BADGE_STYLES: Record<OperatorCategory, string> = {
  ASSIGNMENT: 'border-amber-400/30 bg-amber-500/10 text-amber-200',
  ARITHMETIC: 'border-emerald-400/30 bg-emerald-500/10 text-emerald-200',
  RELATIONAL: 'border-sky-400/30 bg-sky-500/10 text-sky-200',
  LOGICAL: 'border-[#A79BFF]/35 bg-[#8B7CFF]/15 text-[#D8D2FF]',
  INC_DEC: 'border-cyan-400/30 bg-cyan-500/10 text-cyan-200',
};

const ALL_UNIFIED_ROWS: UnifiedSpecRow[] = [
  // 1. Keywords
  ...CYRA_RESERVED_WORD_SPECS.filter((r) => r.tokenType === 'KEYWORD').map((r) => ({
    key: `kw:${r.word}`,
    word: r.word,
    matchLexeme: r.word,
    badge: 'KEYWORD',
    badgeClass: 'border-[#A79BFF]/30 bg-[#8B7CFF]/12 text-[#D8D2FF]',
    cppEquivalent: r.cppEquivalent,
    whereUsed: r.whereUsed,
    example: r.example,
  })),
  // 2. Data Types
  ...CYRA_RESERVED_WORD_SPECS.filter((r) => r.tokenType === 'DATA_TYPE').map((r) => ({
    key: `dt:${r.word}`,
    word: r.word,
    matchLexeme: r.word,
    badge: 'DATA_TYPE',
    badgeClass: 'border-sky-400/30 bg-sky-500/10 text-sky-200',
    cppEquivalent: r.cppEquivalent,
    whereUsed: r.whereUsed,
    example: r.example,
  })),
  // 3. Operators & Condition Types
  ...CYRA_OPERATOR_SPECS.map((op) => ({
    key: `op:${op.operator}`,
    word: op.operator,
    matchLexeme: op.operator,
    badge: op.category,
    badgeClass: OP_BADGE_STYLES[op.category],
    cppEquivalent: op.cppSymbol,
    whereUsed: op.whereUsed,
    example: op.example,
  })),
  // 4. Boolean Literals
  ...CYRA_BOOLEAN_SPECS.map((b) => ({
    key: `bool:${b.lexeme}`,
    word: b.lexeme,
    matchLexeme: b.lexeme,
    badge: 'BOOLEAN',
    badgeClass: 'border-emerald-400/30 bg-emerald-500/10 text-emerald-200',
    cppEquivalent: b.cppEquivalent,
    whereUsed: b.whereUsed,
    example: b.example,
  })),
  // 5. Built-in Functions
  ...CYRA_BUILTIN_SPECS.map((fn) => ({
    key: `fn:${fn.lexeme}`,
    word: fn.lexeme,
    matchLexeme: fn.lexeme.endsWith('()') ? fn.lexeme.slice(0, -2) : fn.lexeme,
    badge: 'BUILT-IN',
    badgeClass: 'border-purple-400/30 bg-purple-500/10 text-purple-200',
    cppEquivalent: fn.cppEquivalent,
    whereUsed: fn.whereUsed,
    example: fn.example,
  })),
  // 6. Punctuation Delimiters
  ...CYRA_DELIMITER_SPECS.map((d) => ({
    key: `del:${d.lexeme}`,
    word: d.lexeme,
    matchLexeme: d.lexeme,
    badge: 'DELIMITER',
    badgeClass: 'border-indigo-400/30 bg-indigo-500/10 text-indigo-200',
    cppEquivalent: 'C++ Delimiter',
    whereUsed: d.whereUsed,
    example: d.example,
  })),
];

function UsageCell({ lines }: { lines?: number[] }) {
  if (!lines || lines.length === 0) {
    return <span className="text-zinc-600 font-mono">—</span>;
  }
  const preview = lines.slice(0, 2).map((l) => `L${l}`).join(', ');
  const extra = lines.length > 2 ? ` +${lines.length - 2}` : '';
  return (
    <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-emerald-500/12 border border-emerald-500/30 text-[11px] font-mono text-emerald-300 whitespace-nowrap">
      <CheckCircle2 className="w-3 h-3 shrink-0" />
      <span>
        Used · {preview}
        {extra}
      </span>
    </span>
  );
}

export function ReservedWordsPanel({
  tokens = [],
  id,
  compactTitle = false,
  usedOnly = false,
}: ReservedWordsPanelProps) {
  const [activeTab, setActiveTab] = useState<ActiveTab>('reserved');
  const showAll = !usedOnly && activeTab === 'reserved';

  const usageMap = useMemo(() => {
    const map = new Map<string, Set<number>>();
    for (const tok of tokens) {
      let set = map.get(tok.lexeme);
      if (!set) {
        set = new Set<number>();
        map.set(tok.lexeme, set);
      }
      set.add(tok.line);
    }
    const out = new Map<string, number[]>();
    for (const [k, s] of map.entries()) {
      out.set(k, Array.from(s));
    }
    return out;
  }, [tokens]);

  const visibleRows = useMemo(
    () =>
      showAll
        ? ALL_UNIFIED_ROWS
        : ALL_UNIFIED_ROWS.filter((row) => (usageMap.get(row.matchLexeme)?.length ?? 0) > 0),
    [showAll, usageMap]
  );

  const usedReservedCount = useMemo(
    () =>
      CYRA_RESERVED_WORD_SPECS.filter(
        (r) => (usageMap.get(r.word)?.length ?? 0) > 0
      ).length,
    [usageMap]
  );

  const usedOpCount = useMemo(
    () =>
      CYRA_OPERATOR_SPECS.filter(
        (o) => (usageMap.get(o.operator)?.length ?? 0) > 0
      ).length,
    [usageMap]
  );

  const usedTotalCount = useMemo(
    () =>
      ALL_UNIFIED_ROWS.filter(
        (row) => (usageMap.get(row.matchLexeme)?.length ?? 0) > 0
      ).length,
    [usageMap]
  );

  return (
    <section id={id} className="scroll-mt-6">
      <div className="glass-card rounded-2xl p-5 space-y-4">
        {/* Top Header */}
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="flex items-start gap-3">
            <div className="w-9 h-9 rounded-xl bg-[#8B7CFF]/15 border border-[#A79BFF]/30 flex items-center justify-center text-[#D8D2FF] shrink-0">
              {usedOnly ? <Code2 className="w-4 h-4" /> : <BookMarked className="w-4 h-4" />}
            </div>
            <div>
              <h3 className={`${compactTitle ? 'text-sm' : 'text-base'} font-semibold text-white`}>
                {usedOnly
                  ? 'Reserved Words & Operators Used in Current Program'
                  : 'CYRA Reserved Words, Operators & Language Reference'}
              </h3>
              <p className="text-[13px] text-[#8E90A2]">
                {usedOnly
                  ? 'Unified scrollable table of all CYRA keywords, data types, operators, booleans, built-ins, and delimiters in your active code.'
                  : 'All CYRA keywords, data types, operators & condition types, booleans, built-ins, and delimiters in one unified scroller.'}
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2 text-xs font-mono">
            <span className="px-2.5 py-1 rounded-full bg-[#8B7CFF]/15 border border-[#A79BFF]/30 text-[#D8D2FF]">
              {usedReservedCount}/10 reserved
            </span>
            <span className="px-2.5 py-1 rounded-full bg-cyan-500/10 border border-cyan-400/25 text-cyan-200">
              {usedOpCount}/17 ops
            </span>
            <span className="px-2.5 py-1 rounded-full bg-white/[0.04] border border-white/[0.08] text-zinc-300">
              {visibleRows.length} items
            </span>
          </div>
        </div>

        {/* Clean 2-Tab Bar (Reference view only) */}
        {!usedOnly && (
          <div className="flex flex-wrap items-center gap-2 pt-0.5">
            <button
              type="button"
              onClick={() => setActiveTab('reserved')}
              className={`flex items-center gap-2 px-4 py-2 rounded-full text-xs font-medium transition-all cursor-pointer ${
                activeTab === 'reserved'
                  ? 'glass-btn-purple text-white'
                  : 'glass-btn-dark text-zinc-300 hover:text-white'
              }`}
            >
              <BookMarked className="w-3.5 h-3.5" />
              <span>Reserved Words</span>
              <span className="px-2 py-0.2 rounded-full bg-white/[0.12] text-[10px] font-mono text-zinc-200">
                {ALL_UNIFIED_ROWS.length}
              </span>
            </button>

            <button
              type="button"
              onClick={() => setActiveTab('your-code')}
              className={`flex items-center gap-2 px-4 py-2 rounded-full text-xs font-medium transition-all cursor-pointer ${
                activeTab === 'your-code'
                  ? 'glass-btn-purple text-white'
                  : 'glass-btn-dark text-zinc-300 hover:text-white'
              }`}
            >
              <Code2 className="w-3.5 h-3.5" />
              <span>Your Code</span>
              <span className="px-2 py-0.2 rounded-full bg-emerald-500/20 border border-emerald-400/35 text-[10px] font-mono text-emerald-200">
                {usedTotalCount}
              </span>
            </button>
          </div>
        )}

        {/* Single Unified Scrollable Table */}
        <div className="overflow-x-auto max-h-[420px] overflow-y-auto rounded-xl border border-white/[0.06] bg-[#0B0C13]/60">
          <table className="w-full text-left border-collapse text-[13px]">
            <thead className="sticky top-0 z-10 bg-[#101119] border-b border-white/[0.08] text-[#8E90A2]">
              <tr>
                <th className="py-2.5 px-2.5 font-medium w-9">#</th>
                <th className="py-2.5 px-2.5 font-medium">Word</th>
                <th className="py-2.5 px-2.5 font-medium">Category</th>
                <th className="py-2.5 px-2.5 font-medium whitespace-nowrap">C++ Equiv.</th>
                <th className="py-2.5 px-2.5 font-medium">Where Used</th>
                <th className="py-2.5 px-2.5 font-medium">Example</th>
                <th className="py-2.5 px-2.5 font-medium">Status</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-white/[0.06]">
              {visibleRows.length === 0 ? (
                <tr>
                  <td colSpan={7} className="py-6 px-3 text-center text-xs text-[#7D7F94]">
                    {usedOnly
                      ? 'Click Tokenize & Generate DFA / Analyze Syntax to inspect reserved words and operators used in your code.'
                      : 'No CYRA language items matched in the current code.'}
                  </td>
                </tr>
              ) : (
                visibleRows.map((row, idx) => (
                  <tr key={row.key} className="hover:bg-white/[0.025]">
                    <td className="py-2.5 px-2.5 font-mono text-zinc-500">{idx + 1}</td>
                    <td className="py-2.5 px-2.5 font-mono text-white font-semibold whitespace-nowrap">
                      {row.word}
                    </td>
                    <td className="py-2.5 px-2.5 font-mono whitespace-nowrap">
                      <span
                        className={`inline-block px-2 py-0.5 rounded-full border text-[10px] tracking-wide ${row.badgeClass}`}
                      >
                        {row.badge}
                      </span>
                    </td>
                    <td className="py-2.5 px-2.5 font-mono text-xs text-zinc-400 whitespace-nowrap">
                      {row.cppEquivalent}
                    </td>
                    <td className="py-2.5 px-2.5 text-xs text-zinc-300 min-w-[180px]">
                      {row.whereUsed}
                    </td>
                    <td className="py-2.5 px-2.5 font-mono text-xs whitespace-nowrap">
                      {highlightCyraCode(row.example)}
                    </td>
                    <td className="py-2.5 px-2.5 whitespace-nowrap">
                      <UsageCell lines={usageMap.get(row.matchLexeme)} />
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>
    </section>
  );
}
