import { useMemo, useState } from 'react';
import { BookMarked, CheckCircle2, Code2 } from 'lucide-react';
import type { Token } from '../compiler/lexer/Token';
import {
  CYRA_BOOLEAN_SPECS,
  CYRA_BUILTIN_SPECS,
  CYRA_DELIMITER_SPECS,
  CYRA_OPERATOR_SPECS,
  CYRA_RESERVED_WORD_SPECS,
  type BuiltinOrLiteralSpec,
  type OperatorCategory,
  type ReservedWordSpec,
} from '../compiler/lexer/TokenTypes';

type ActiveTab = 'reserved' | 'your-code';

interface ReservedWordsPanelProps {
  tokens?: Token[];
  id?: string;
  compactTitle?: boolean;
}

const OP_BADGE_STYLES: Record<OperatorCategory, string> = {
  ASSIGNMENT: 'border-amber-400/30 bg-amber-500/10 text-amber-200',
  ARITHMETIC: 'border-emerald-400/30 bg-emerald-500/10 text-emerald-200',
  RELATIONAL: 'border-sky-400/30 bg-sky-500/10 text-sky-200',
  LOGICAL: 'border-[#A79BFF]/35 bg-[#8B7CFF]/15 text-[#D8D2FF]',
  INC_DEC: 'border-cyan-400/30 bg-cyan-500/10 text-cyan-200',
};

function UsageCell({ lines }: { lines?: number[] }) {
  if (!lines || lines.length === 0) {
    return <span className="text-zinc-600 font-mono">—</span>;
  }
  const preview = lines.slice(0, 3).map((l) => `L${l}`).join(', ');
  const extra = lines.length > 3 ? ` +${lines.length - 3}` : '';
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

const ALL_KEYWORD_SPECS = CYRA_RESERVED_WORD_SPECS.filter((r) => r.tokenType === 'KEYWORD');
const ALL_DATATYPE_SPECS = CYRA_RESERVED_WORD_SPECS.filter((r) => r.tokenType === 'DATA_TYPE');
const TOTAL_LANGUAGE_ITEMS =
  CYRA_RESERVED_WORD_SPECS.length +
  CYRA_OPERATOR_SPECS.length +
  CYRA_BOOLEAN_SPECS.length +
  CYRA_BUILTIN_SPECS.length +
  CYRA_DELIMITER_SPECS.length;

export function ReservedWordsPanel({
  tokens = [],
  id,
  compactTitle = false,
}: ReservedWordsPanelProps) {
  const [activeTab, setActiveTab] = useState<ActiveTab>('reserved');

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

  const getLines = (lexeme: string): number[] => {
    const normalized = lexeme.endsWith('()') ? lexeme.slice(0, -2) : lexeme;
    return usageMap.get(normalized) ?? [];
  };

  const keywordRows = useMemo(
    () =>
      activeTab === 'your-code'
        ? ALL_KEYWORD_SPECS.filter((r) => getLines(r.word).length > 0)
        : ALL_KEYWORD_SPECS,
    [activeTab, usageMap]
  );

  const dataTypeRows = useMemo(
    () =>
      activeTab === 'your-code'
        ? ALL_DATATYPE_SPECS.filter((r) => getLines(r.word).length > 0)
        : ALL_DATATYPE_SPECS,
    [activeTab, usageMap]
  );

  const operatorRows = useMemo(
    () =>
      activeTab === 'your-code'
        ? CYRA_OPERATOR_SPECS.filter((o) => getLines(o.operator).length > 0)
        : CYRA_OPERATOR_SPECS,
    [activeTab, usageMap]
  );

  const booleanRows = useMemo(
    () =>
      activeTab === 'your-code'
        ? CYRA_BOOLEAN_SPECS.filter((b) => getLines(b.lexeme).length > 0)
        : CYRA_BOOLEAN_SPECS,
    [activeTab, usageMap]
  );

  const builtinRows = useMemo(
    () =>
      activeTab === 'your-code'
        ? CYRA_BUILTIN_SPECS.filter((fn) => getLines(fn.lexeme).length > 0)
        : CYRA_BUILTIN_SPECS,
    [activeTab, usageMap]
  );

  const delimiterRows = useMemo(
    () =>
      activeTab === 'your-code'
        ? CYRA_DELIMITER_SPECS.filter((d) => getLines(d.lexeme).length > 0)
        : CYRA_DELIMITER_SPECS,
    [activeTab, usageMap]
  );

  const usedReservedCount = CYRA_RESERVED_WORD_SPECS.filter((r) => getLines(r.word).length > 0).length;
  const usedOpCount = CYRA_OPERATOR_SPECS.filter((o) => getLines(o.operator).length > 0).length;
  const usedTotalCount =
    usedReservedCount +
    usedOpCount +
    CYRA_BOOLEAN_SPECS.filter((b) => getLines(b.lexeme).length > 0).length +
    CYRA_BUILTIN_SPECS.filter((fn) => getLines(fn.lexeme).length > 0).length +
    CYRA_DELIMITER_SPECS.filter((d) => getLines(d.lexeme).length > 0).length;

  const isYourCodeEmpty =
    activeTab === 'your-code' &&
    keywordRows.length === 0 &&
    dataTypeRows.length === 0 &&
    operatorRows.length === 0 &&
    booleanRows.length === 0 &&
    builtinRows.length === 0 &&
    delimiterRows.length === 0;

  return (
    <section id={id} className="space-y-4 scroll-mt-6">
      {/* Header & 2-Tab Switcher */}
      <div className="glass-card rounded-2xl p-5 space-y-4">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="flex items-start gap-3">
            <div className="w-9 h-9 rounded-xl bg-[#8B7CFF]/15 border border-[#A79BFF]/30 flex items-center justify-center text-[#D8D2FF] shrink-0">
              <BookMarked className="w-4 h-4" />
            </div>
            <div>
              <h3 className={`${compactTitle ? 'text-sm' : 'text-base'} font-semibold text-white`}>
                CYRA Reserved Words, Operators &amp; Language Reference
              </h3>
              <p className="text-[13px] text-[#8E90A2]">
                All CYRA keywords, data types, operators &amp; condition types, booleans, built-ins, and delimiters.
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 text-xs font-mono">
            <span className="px-2.5 py-1 rounded-full bg-[#8B7CFF]/15 border border-[#A79BFF]/30 text-[#D8D2FF]">
              {usedReservedCount}/10 reserved active
            </span>
            <span className="px-2.5 py-1 rounded-full bg-cyan-500/10 border border-cyan-400/25 text-cyan-200">
              {usedOpCount}/17 ops active
            </span>
          </div>
        </div>

        {/* Clean 2-Tab Bar: Reserved Words (All Categories) | Your Code */}
        <div className="flex flex-wrap items-center gap-2 pt-1">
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
              {TOTAL_LANGUAGE_ITEMS}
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
      </div>

      {isYourCodeEmpty && (
        <div className="glass-card rounded-2xl p-6 text-center space-y-1.5">
          <p className="text-sm font-medium text-white">No CYRA language items matched in current code</p>
          <p className="text-xs text-[#8E90A2]">
            Write CYRA source code or select a sample program to inspect which keywords, operators, booleans, and delimiters your code uses.
          </p>
        </div>
      )}

      {/* 1. Keywords (Control Flow & Declarations) */}
      {(activeTab === 'reserved' || keywordRows.length > 0) && (
        <ReservedWordTableCard
          title="1. Keywords (Control Flow & Declarations)"
          subtitle="Program structure, declarations, guard/fallback conditionals, and cycle/scan loops"
          countLabel={`${keywordRows.length} keywords`}
          rows={keywordRows}
          getLines={getLines}
        />
      )}

      {/* 2. Data Types */}
      {(activeTab === 'reserved' || dataTypeRows.length > 0) && (
        <ReservedWordTableCard
          title="2. Data Types"
          subtitle="Static C++-inspired primitive types supported by CYRA declarations & functions"
          countLabel={`${dataTypeRows.length} types`}
          rows={dataTypeRows}
          getLines={getLines}
        />
      )}

      {/* 3. Operators & Condition Types */}
      {(activeTab === 'reserved' || operatorRows.length > 0) && (
        <div className="glass-card rounded-2xl p-5">
          <div className="flex items-center justify-between mb-3">
            <div>
              <h4 className="text-sm font-semibold text-white">
                3. Operators &amp; Condition Types
              </h4>
              <p className="text-xs text-[#8E90A2]">
                ASSIGNMENT, ARITHMETIC, RELATIONAL (guard/cycle/scan conditions), LOGICAL, and INC_DEC operators
              </p>
            </div>
            <span className="px-2.5 py-0.5 rounded-full bg-white/[0.04] border border-white/[0.08] text-xs font-mono text-zinc-400">
              {operatorRows.length} operators
            </span>
          </div>

          <div className="overflow-x-auto max-h-[400px] overflow-y-auto">
            <table className="w-full text-left border-collapse text-[13px]">
              <thead className="sticky top-0 bg-[#101119] border-b border-white/[0.08] text-[#8E90A2]">
                <tr>
                  <th className="py-2.5 px-3 font-medium w-10">#</th>
                  <th className="py-2.5 px-3 font-medium">Operator</th>
                  <th className="py-2.5 px-3 font-medium">Operator Type</th>
                  <th className="py-2.5 px-3 font-medium">C++ Symbol</th>
                  <th className="py-2.5 px-3 font-medium">Where &amp; Condition Used</th>
                  <th className="py-2.5 px-3 font-medium">Example</th>
                  <th className="py-2.5 px-3 font-medium">Current Code</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-white/[0.06]">
                {operatorRows.map((op, idx) => (
                  <tr key={op.operator} className="hover:bg-white/[0.025]">
                    <td className="py-2.5 px-3 font-mono text-zinc-500">{idx + 1}</td>
                    <td className="py-2.5 px-3 font-mono text-white font-semibold">
                      {op.operator}
                    </td>
                    <td className="py-2.5 px-3 font-mono">
                      <span
                        className={`inline-block px-2.5 py-0.5 rounded-full border text-[11px] ${OP_BADGE_STYLES[op.category]}`}
                      >
                        {op.category}
                      </span>
                    </td>
                    <td className="py-2.5 px-3 font-mono text-xs text-zinc-400">
                      {op.cppSymbol}
                    </td>
                    <td className="py-2.5 px-3 text-xs text-zinc-300 min-w-[220px]">
                      {op.whereUsed}
                    </td>
                    <td className="py-2.5 px-3 font-mono text-xs text-cyan-200 whitespace-nowrap">
                      {op.example}
                    </td>
                    <td className="py-2.5 px-3">
                      <UsageCell lines={getLines(op.operator)} />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* 4. Boolean Literals */}
      {(activeTab === 'reserved' || booleanRows.length > 0) && (
        <BuiltinSpecTableCard
          title="4. Boolean Literals"
          subtitle="Truth values evaluated inside bool declarations, guard branches, and cycle loops"
          countLabel={`${booleanRows.length} literals`}
          rows={booleanRows}
          getLines={getLines}
        />
      )}

      {/* 5. Built-in Functions */}
      {(activeTab === 'reserved' || builtinRows.length > 0) && (
        <BuiltinSpecTableCard
          title="5. Built-in Functions"
          subtitle="Built-in I/O, function return relay, string length, and text encoding helpers"
          countLabel={`${builtinRows.length} functions`}
          rows={builtinRows}
          getLines={getLines}
        />
      )}

      {/* 6. Punctuation Delimiters */}
      {(activeTab === 'reserved' || delimiterRows.length > 0) && (
        <div className="glass-card rounded-2xl p-5">
          <div className="flex items-center justify-between mb-3">
            <div>
              <h4 className="text-sm font-semibold text-white">6. Punctuation Delimiters</h4>
              <p className="text-xs text-[#8E90A2]">
                C++-style scopes, grouping, argument separators, and statement terminators
              </p>
            </div>
            <span className="px-2.5 py-0.5 rounded-full bg-white/[0.04] border border-white/[0.08] text-xs font-mono text-zinc-400">
              {delimiterRows.length} delimiters
            </span>
          </div>

          <div className="overflow-x-auto max-h-[300px] overflow-y-auto">
            <table className="w-full text-left border-collapse text-[13px]">
              <thead className="sticky top-0 bg-[#101119] border-b border-white/[0.08] text-[#8E90A2]">
                <tr>
                  <th className="py-2.5 px-3 font-medium w-10">#</th>
                  <th className="py-2.5 px-3 font-medium">Delimiter</th>
                  <th className="py-2.5 px-3 font-medium">Token Type</th>
                  <th className="py-2.5 px-3 font-medium">Where Used</th>
                  <th className="py-2.5 px-3 font-medium">Example</th>
                  <th className="py-2.5 px-3 font-medium">Current Code</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-white/[0.06]">
                {delimiterRows.map((delim, idx) => (
                  <tr key={delim.lexeme} className="hover:bg-white/[0.025]">
                    <td className="py-2.5 px-3 font-mono text-zinc-500">{idx + 1}</td>
                    <td className="py-2.5 px-3 font-mono text-white font-semibold">
                      {delim.lexeme}
                    </td>
                    <td className="py-2.5 px-3 font-mono">
                      <span className="inline-block px-2.5 py-0.5 rounded-full border border-indigo-400/30 bg-indigo-500/10 text-[11px] text-indigo-200">
                        DELIMITER
                      </span>
                    </td>
                    <td className="py-2.5 px-3 text-xs text-zinc-300">{delim.whereUsed}</td>
                    <td className="py-2.5 px-3 font-mono text-xs text-[#C4BBFF] whitespace-nowrap">
                      {delim.example}
                    </td>
                    <td className="py-2.5 px-3">
                      <UsageCell lines={getLines(delim.lexeme)} />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </section>
  );
}

function ReservedWordTableCard({
  title,
  subtitle,
  countLabel,
  rows,
  getLines,
}: {
  title: string;
  subtitle: string;
  countLabel: string;
  rows: ReservedWordSpec[];
  getLines: (lexeme: string) => number[];
}) {
  return (
    <div className="glass-card rounded-2xl p-5">
      <div className="flex items-center justify-between mb-3">
        <div>
          <h4 className="text-sm font-semibold text-white">{title}</h4>
          <p className="text-xs text-[#8E90A2]">{subtitle}</p>
        </div>
        <span className="px-2.5 py-0.5 rounded-full bg-white/[0.04] border border-white/[0.08] text-xs font-mono text-zinc-400">
          {countLabel}
        </span>
      </div>

      <div className="overflow-x-auto max-h-[380px] overflow-y-auto">
        <table className="w-full text-left border-collapse text-[13px]">
          <thead className="sticky top-0 bg-[#101119] border-b border-white/[0.08] text-[#8E90A2]">
            <tr>
              <th className="py-2.5 px-3 font-medium w-10">#</th>
              <th className="py-2.5 px-3 font-medium">Word</th>
              <th className="py-2.5 px-3 font-medium">Token Type</th>
              <th className="py-2.5 px-3 font-medium">Category</th>
              <th className="py-2.5 px-3 font-medium">C++ Equivalent</th>
              <th className="py-2.5 px-3 font-medium">Where Used / Condition</th>
              <th className="py-2.5 px-3 font-medium">Example</th>
              <th className="py-2.5 px-3 font-medium">Current Code</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-white/[0.06]">
            {rows.map((row, idx) => (
              <tr key={row.word} className="hover:bg-white/[0.025]">
                <td className="py-2.5 px-3 font-mono text-zinc-500">{idx + 1}</td>
                <td className="py-2.5 px-3 font-mono text-white font-semibold">{row.word}</td>
                <td className="py-2.5 px-3 font-mono">
                  <span
                    className={`inline-block px-2.5 py-0.5 rounded-full border text-[11px] ${
                      row.tokenType === 'DATA_TYPE'
                        ? 'border-sky-400/30 bg-sky-500/10 text-sky-200'
                        : 'border-[#A79BFF]/30 bg-[#8B7CFF]/12 text-[#D8D2FF]'
                    }`}
                  >
                    {row.tokenType}
                  </span>
                </td>
                <td className="py-2.5 px-3 text-zinc-300 text-xs whitespace-nowrap">
                  {row.category}
                </td>
                <td className="py-2.5 px-3 font-mono text-xs text-zinc-400 whitespace-nowrap">
                  {row.cppEquivalent}
                </td>
                <td className="py-2.5 px-3 text-xs text-zinc-300 min-w-[210px]">
                  {row.whereUsed}
                </td>
                <td className="py-2.5 px-3 font-mono text-xs text-[#C4BBFF] whitespace-nowrap">
                  {row.example}
                </td>
                <td className="py-2.5 px-3">
                  <UsageCell lines={getLines(row.word)} />
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}

function BuiltinSpecTableCard({
  title,
  subtitle,
  countLabel,
  rows,
  getLines,
}: {
  title: string;
  subtitle: string;
  countLabel: string;
  rows: BuiltinOrLiteralSpec[];
  getLines: (lexeme: string) => number[];
}) {
  return (
    <div className="glass-card rounded-2xl p-5">
      <div className="flex items-center justify-between mb-3">
        <div>
          <h4 className="text-sm font-semibold text-white">{title}</h4>
          <p className="text-xs text-[#8E90A2]">{subtitle}</p>
        </div>
        <span className="px-2.5 py-0.5 rounded-full bg-white/[0.04] border border-white/[0.08] text-xs font-mono text-zinc-400">
          {countLabel}
        </span>
      </div>

      <div className="overflow-x-auto max-h-[340px] overflow-y-auto">
        <table className="w-full text-left border-collapse text-[13px]">
          <thead className="sticky top-0 bg-[#101119] border-b border-white/[0.08] text-[#8E90A2]">
            <tr>
              <th className="py-2.5 px-3 font-medium w-10">#</th>
              <th className="py-2.5 px-3 font-medium">Lexeme</th>
              <th className="py-2.5 px-3 font-medium">Kind</th>
              <th className="py-2.5 px-3 font-medium">C++ Equivalent</th>
              <th className="py-2.5 px-3 font-medium">Purpose &amp; Usage</th>
              <th className="py-2.5 px-3 font-medium">Example</th>
              <th className="py-2.5 px-3 font-medium">Current Code</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-white/[0.06]">
            {rows.map((item, idx) => (
              <tr key={item.lexeme} className="hover:bg-white/[0.025]">
                <td className="py-2.5 px-3 font-mono text-zinc-500">{idx + 1}</td>
                <td className="py-2.5 px-3 font-mono text-white font-semibold">{item.lexeme}</td>
                <td className="py-2.5 px-3 font-mono">
                  <span
                    className={`inline-block px-2.5 py-0.5 rounded-full border text-[11px] ${
                      item.kind === 'BOOLEAN'
                        ? 'border-emerald-400/30 bg-emerald-500/10 text-emerald-200'
                        : 'border-sky-400/30 bg-sky-500/10 text-sky-200'
                    }`}
                  >
                    {item.kind}
                  </span>
                </td>
                <td className="py-2.5 px-3 font-mono text-xs text-zinc-400 whitespace-nowrap">
                  {item.cppEquivalent}
                </td>
                <td className="py-2.5 px-3 text-xs text-zinc-300 min-w-[210px]">
                  {item.whereUsed}
                </td>
                <td className="py-2.5 px-3 font-mono text-xs text-[#C4BBFF] whitespace-nowrap">
                  {item.example}
                </td>
                <td className="py-2.5 px-3">
                  <UsageCell lines={getLines(item.lexeme)} />
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
